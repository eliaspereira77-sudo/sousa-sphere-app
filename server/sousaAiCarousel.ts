import fs from 'fs';
import path from 'path';
import { GoogleGenAI } from '@google/genai';

export interface CarouselChatTurn { role: 'user' | 'assistant'; text: string; }
export interface CarouselRunInput { prompt: string; history: CarouselChatTurn[]; systemInstruction: string; }
export interface CarouselRunResult { reply: string; layer: 'gemini' | 'freellmapi' | 'ollama'; providerLabel: string; }

const GEMINI_KEY_NAMES = ['GEMINI_API_KEYS', 'GEMINI_API_KEY', 'API_KEY', 'GOOGLE_API_KEY', 'GOOGLE_GENERATIVE_AI_API_KEY'];
const PLACEHOLDER_RE = /^(?:MY_|YOUR_|CHANGE_?ME|PLACEHOLDER|TEST_KEY|EXAMPLE|NONE|NULL|<[^>]+>)/i;
const keyCooldownUntil = new Map<string, number>();
const ollamaModelCache = new Map<string, { model: string; expiresAt: number }>();

function stripQuotesAndSpace(raw: string): string {
  let v = String(raw || '').trim();
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1).trim();
  return v;
}

function isValidCandidateKey(raw: string): boolean {
  const v = stripQuotesAndSpace(raw);
  return v.length >= 16 && !PLACEHOLDER_RE.test(v) && !/\s/.test(v);
}

function readEnvFilesMap(): Record<string, string> {
  const out: Record<string, string> = {};
  const cwd = process.cwd();
  for (const name of ['.env', '.env.local', '.env.production', '.env.development']) {
    const filePath = path.resolve(cwd, name);
    if (!filePath.startsWith(cwd + path.sep) || !fs.existsSync(filePath)) continue;
    try {
      for (const line of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const eq = trimmed.indexOf('=');
        if (eq <= 0) continue;
        const k = trimmed.slice(0, eq).trim();
        const val = stripQuotesAndSpace(trimmed.slice(eq + 1));
        if (k && val && !(k in out)) out[k] = val;
      }
    } catch { /* ignore unreadable env files */ }
  }
  return out;
}

function collectEnvValues(varNames: string[]): string[] {
  const fileEnv = readEnvFilesMap();
  const values: string[] = [];
  for (const name of varNames) {
    if (process.env[name]) values.push(process.env[name]!);
    if (fileEnv[name]) values.push(fileEnv[name]);
  }
  return values;
}

export function collectGeminiApiKeys(): string[] {
  const seen = new Set<string>(), keys: string[] = [];
  for (const rawBlock of collectEnvValues(GEMINI_KEY_NAMES)) {
    for (const part of String(rawBlock).split(/[\s,;]+/)) {
      const clean = stripQuotesAndSpace(part);
      if (isValidCandidateKey(clean) && !seen.has(clean)) { seen.add(clean); keys.push(clean); }
    }
  }
  return keys;
}

export function createAutoGeminiClient(): GoogleGenAI | null {
  const now = Date.now(), keys = collectGeminiApiKeys();
  const activeKey = keys.find((k) => (keyCooldownUntil.get(k) ?? 0) <= now) || keys[0];
  if (!activeKey) return null;
  return new GoogleGenAI({ apiKey: activeKey, httpOptions: { headers: { 'User-Agent': 'aistudio-build' } } });
}

function isPrivateHost(h: string): boolean {
  return h === 'localhost' || h === '127.0.0.1' || h === '::1' || h.startsWith('10.') ||
    h.startsWith('192.168.') || h.startsWith('169.254.') || /^172\.(1[6-9]|2\d|3[01])\./.test(h);
}

function isSafeHttpsUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl);
    return u.protocol === 'https:' && !isPrivateHost(u.hostname.toLowerCase());
  } catch { return false; }
}

function isSafeOllamaUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl);
    const h = u.hostname.toLowerCase();
    if (u.protocol === 'https:') return !isPrivateHost(h);
    return u.protocol === 'http:' && (h === '127.0.0.1' || h === 'localhost') && u.port === '11434';
  } catch { return false; }
}

function cleanExternalReply(raw: unknown): string {
  const txt = String(raw || '').trim();
  if (!txt || /^<!doctype|^<html/i.test(txt) || /^\{\s*"error"\s*:/i.test(txt)) return '';
  return txt;
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`${label}:timeout`)), ms);
    promise.then((val) => { clearTimeout(t); resolve(val); }).catch((err) => { clearTimeout(t); reject(err); });
  });
}

async function tryGeminiCarousel(input: CarouselRunInput): Promise<CarouselRunResult | null> {
  const now = Date.now();
  const keys = collectGeminiApiKeys().filter((k) => (keyCooldownUntil.get(k) ?? 0) <= now);
  if (keys.length === 0) return null;

  const contents = [
    ...input.history.map((turn) => ({
      role: turn.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: turn.text }],
    })),
    { role: 'user', parts: [{ text: input.prompt }] },
  ];

  for (const apiKey of keys.slice(0, 6)) {
    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });
      const response = await withTimeout(
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents,
          config: { systemInstruction: input.systemInstruction },
        }),
        8500,
        'gemini'
      );
      const reply = cleanExternalReply(response.text);
      if (reply) {
        keyCooldownUntil.delete(apiKey);
        return { reply, layer: 'gemini', providerLabel: 'Gemini 4 Flash' };
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err || '');
      const isAuthErr = /\b(400|401|403|API_KEY_INVALID|PERMISSION_DENIED|expired)\b/i.test(msg);
      keyCooldownUntil.set(apiKey, Date.now() + (isAuthErr ? 30 * 60_000 : 3 * 60_000));
    }
  }
  return null;
}

function buildOpenAiMessages(input: CarouselRunInput) {
  return [
    { role: 'system', content: input.systemInstruction },
    ...input.history.slice(-6).map((t) => ({ role: t.role, content: t.text })),
    { role: 'user', content: input.prompt },
  ];
}

async function tryFreeLlmCarousel(input: CarouselRunInput): Promise<CarouselRunResult | null> {
  const configuredKeys = collectEnvValues(['FREELLMAPI_KEY']);
  const freeKey = configuredKeys[0] ? stripQuotesAndSpace(configuredKeys[0]) : '';
  const candidates: Array<{ url: string; model: string; label: string }> = [];

  for (const rawBlock of collectEnvValues(['FREELLMAPI_URLS', 'FREELLMAPI_URL', 'FREELM_API_URL'])) {
    for (const part of String(rawBlock).split(/[\s,;]+/)) {
      const url = stripQuotesAndSpace(part);
      if (isSafeHttpsUrl(url)) candidates.push({ url, model: 'free-default', label: 'FreeLLMAPI' });
    }
  }

  if (process.env.SOUSA_DISABLE_PUBLIC_LLM !== '1') {
    candidates.push({
      url: 'https://text.pollinations.ai/openai',
      model: 'openai',
      label: 'FreeLLM Router 0800',
    });
  }

  const messages = buildOpenAiMessages(input);
  for (const ep of candidates.slice(0, 4)) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'User-Agent': 'SOUSA-Sphere-Router/2.0',
      };
      if (freeKey && !ep.url.includes('pollinations.ai')) {
        headers.Authorization = `Bearer ${freeKey}`;
      }
      const res = await fetch(ep.url, {
        method: 'POST',
        signal: controller.signal,
        headers,
        body: JSON.stringify({ model: ep.model, messages, stream: false }),
      });
      if (!res.ok) continue;
      const data = (await res.json().catch(() => null)) as {
        choices?: Array<{ message?: { content?: string }; text?: string }>;
        reply?: string;
        text?: string;
      } | null;
      const reply = cleanExternalReply(
        data?.choices?.[0]?.message?.content ?? data?.choices?.[0]?.text ?? data?.reply ?? data?.text
      );
      if (reply) {
        return { reply, layer: 'freellmapi', providerLabel: ep.label };
      }
    } catch {
      // Rotate silently to next provider
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

function normalizeOllamaBase(raw: string): string {
  const clean = stripQuotesAndSpace(raw)
    .replace(/\/api\/chat\/?$/i, '')
    .replace(/\/+$/, '');
  if (!clean) return '';
  return /^https?:\/\//i.test(clean) ? clean : `https://${clean}`;
}

async function discoverOllamaModel(baseUrl: string): Promise<string> {
  const now = Date.now();
  const cached = ollamaModelCache.get(baseUrl);
  if (cached && cached.expiresAt > now) return cached.model;

  const fallbackModel = stripQuotesAndSpace(process.env.OLLAMA_MODEL || '') || 'llama3.2';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1400);
  try {
    const res = await fetch(`${baseUrl}/api/tags`, { method: 'GET', signal: controller.signal });
    if (!res.ok) return fallbackModel;
    const data = (await res.json().catch(() => null)) as { models?: Array<{ name?: string }> } | null;
    const found = String(data?.models?.[0]?.name || '').trim();
    if (found) {
      ollamaModelCache.set(baseUrl, { model: found, expiresAt: now + 60_000 });
      return found;
    }
  } catch {
    // Use fallback model name
  } finally {
    clearTimeout(timer);
  }
  return fallbackModel;
}

async function tryOllamaCarousel(input: CarouselRunInput): Promise<CarouselRunResult | null> {
  const rawUrls = collectEnvValues([
    'OLLAMA_CLOUD_URL', 'OLLAMA_TUNNEL_URL', 'CLOUDFLARE_OLLAMA_URL', 'NGROK_OLLAMA_URL', 'OLLAMA_URL', 'OLLAMA_HOST',
  ]);
  const seen = new Set<string>(), bases: string[] = [];
  for (const rawBlock of rawUrls) {
    for (const part of String(rawBlock).split(/[\s,;]+/)) {
      const base = normalizeOllamaBase(part);
      if (base && isSafeOllamaUrl(base) && !seen.has(base)) { seen.add(base); bases.push(base); }
    }
  }
  if (process.env.SOUSA_DISABLE_LOCAL_OLLAMA !== '1' && !seen.has('http://127.0.0.1:11434')) {
    bases.push('http://127.0.0.1:11434');
  }

  const messages = buildOpenAiMessages(input);
  for (const base of bases.slice(0, 4)) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    try {
      const model = await discoverOllamaModel(base);
      const res = await fetch(`${base}/api/chat`, {
        method: 'POST', signal: controller.signal, headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model, stream: false, messages }),
      });
      if (!res.ok) continue;
      const data = (await res.json().catch(() => null)) as { message?: { content?: string }; response?: string } | null;
      const reply = cleanExternalReply(data?.message?.content ?? data?.response);
      if (reply) return { reply, layer: 'ollama', providerLabel: `Clone Ollama (${model})` };
    } catch { /* rotate silently */ } finally { clearTimeout(timer); }
  }
  return null;
}

export async function runAutonomousAiCarousel(input: CarouselRunInput): Promise<CarouselRunResult | null> {
  return (await tryGeminiCarousel(input)) || (await tryFreeLlmCarousel(input)) || (await tryOllamaCarousel(input));
}
