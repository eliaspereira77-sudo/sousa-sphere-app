import 'dotenv/config';
import crypto from 'crypto';
import { createRequire } from 'module';
import express from 'express';
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { GoogleGenAI } from '@google/genai';
import {
  runEnciclopediaVivaQuery,
  validarConsultaEnciclopediaViva,
  verifyFounderCryptographicToken,
} from './server/enciclopediaViva.ts';
import { registerAuthSignupRoutes } from './server/authSignupVerify.ts';
import {
  createAutoGeminiClient,
  runAutonomousAiCarousel,
} from './server/sousaAiCarousel.ts';
import {
  createSousaAdsPixIntent,
  submitSousaAdsReceipt,
} from './server/sousaAdsPix.ts';
import { registerSousaAdsWebhookRoutes } from './server/sousaAdsWebhook.ts';
import { buildExportArchiveInMemory } from './server/exportZip.ts';

interface DemandClassification {
  level: 1 | 2 | 3;
  intent: string;
  is_publishable: boolean;
  wordCount: number;
  maxWords: number;
}
interface ProportionalReplyResult {
  reply: string;
  level: 1 | 2 | 3;
  intent: string;
  is_publishable: boolean;
}
interface DemandRouterOpts {
  userName?: string;
  isFounder?: boolean;
  city?: string;
  context?: string;
  persona?: 'sousa' | 'cronos';
  lang?: string;
  hour?: number;
  hasHistory?: boolean;
  iaResponseStyle?: 'proportional' | 'ultraconcise';
}
interface SousaDemandRouterModule {
  classifyDemand: (rawInput: string) => DemandClassification;
  buildProportionalOfflineReply: (
    rawInput: string,
    opts?: DemandRouterOpts
  ) => ProportionalReplyResult;
  getProportionalSystemDirective: (
    classification: DemandClassification,
    opts?: DemandRouterOpts
  ) => string;
  evaluateOnlineResponse: (
    rawInput: string,
    replyText: string,
    opts?: DemandRouterOpts
  ) => ProportionalReplyResult;
}

const requireCjs = createRequire(import.meta.url);
const loadedDemandRouter = requireCjs('./src/master/js/sousa-demand-router.js') as Partial<SousaDemandRouterModule>;
const sousaDemandRouter = (
  typeof loadedDemandRouter?.classifyDemand === 'function'
    ? loadedDemandRouter
    : (globalThis as unknown as { SousaDemandRouter: SousaDemandRouterModule }).SousaDemandRouter
) as SousaDemandRouterModule;

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

type AgentAppStatus = 'active' | 'paused' | 'revoked';

interface RegisteredAgentApp {
  appId: string;
  name: string;
  agentHandle: string;
  responsibleName: string;
  responsibleContact: string;
  purpose: string;
  scopes: string[];
  rateLimitPerHour: number;
  status: AgentAppStatus;
  keyHash: string;
  keyPrefix: string;
  createdAt: string;
  lastUsedAt: string | null;
  postsCount: number;
  requestTimestamps: number[];
}

interface AutomatedAgentPostRecord {
  id: string;
  author: string;
  authorRole: string;
  authorMode: 'ai';
  topic: string;
  content: string;
  createdAt: string;
  publishedAtIso: string;
  disclosure: string;
  auditHash: string;
  automationApp: {
    appId: string;
    appName: string;
    agentHandle: string;
    responsibleName: string;
  };
}

const ALLOWED_AGENT_SCOPES = new Set(['posts:write', 'media:webp', 'stories:write']);
const ALLOWED_AGENT_TOPICS = new Set([
  'Tecnologia',
  'Comunidade & Cidade',
  'Negócios',
  'Negócios & Empreendedorismo',
  'Cultura',
  'Cultura & Música',
  'Esportes',
  'Entretenimento',
  'Nostalgia',
  'Ciência',
  'Ciência & IA',
  'Educação',
  'Saúde & Bem-estar',
  'Gastronomia',
  'Política & Cidadania',
]);
const registeredAgentApps = new Map<string, RegisteredAgentApp>();
const automatedAgentPosts: AutomatedAgentPostRecord[] = [];
const MAX_APPS_STORED = 100;
const MAX_AUTOMATED_POSTS_STORED = 200;

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

const CHECKPOINT_BASE_DIR = path.resolve(process.cwd(), '.sousa_checkpoints');
const CHECKPOINT_FILE_PATH = path.resolve(CHECKPOINT_BASE_DIR, 'state_prefix_checkpoint.json');

interface Guardian0800Result {
  allowed: boolean;
  costUsd: number;
  sanitizedText: string;
  redactions: string[];
}

function sousaGuardian0800Guard(rawText: string, estimatedCostUsd = 0): Guardian0800Result {
  if (!Number.isFinite(estimatedCostUsd) || estimatedCostUsd > 0) {
    throw new Error('SOUSA_GUARDIAN_0800_COST_VIOLATION');
  }
  let sanitized = String(rawText || '');
  const redactions: string[] = [];
  const rules: Array<[string, RegExp, string]> = [
    ['CPF', /\b(?!000\.000\.000-00)\d{3}\.\d{3}\.\d{3}-\d{2}\b/g, '[CPF_REDACTED]'],
    ['PHONE', /(?:\+55\s?)?\(\d{2}\)\s?9?\d{4}-\d{4}/g, '[PHONE_REDACTED]'],
    [
      'EMAIL',
      /\b[A-Za-z0-9._%+-]+@(?!sousasphere\.local\b|example\.com\b)[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
      '[EMAIL_REDACTED]',
    ],
    ['GOOGLE_KEY', /AIza[0-9A-Za-z\-_]{35}/g, '[KEY_REDACTED]'],
    ['API_SECRET', /\b(?:sk-[A-Za-z0-9_-]{20,}|AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{30,})\b/g, '[SECRET_REDACTED]'],
    ['JWT', /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g, '[JWT_REDACTED]'],
    ['BRAND', /\bSouza(\s+(?:Sphere|Messenger|IA|Ads|2\.0))\b/gi, 'SOUSA$1'],
  ];
  for (const [kind, re, repl] of rules) {
    const next = sanitized.replace(re, repl);
    if (next !== sanitized) {
      redactions.push(kind);
      sanitized = next;
    }
  }
  return { allowed: true, costUsd: 0, sanitizedText: sanitized, redactions };
}

function canonicalSortJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalSortJson).join(',')}]`;
  const entries = Object.keys(value as Record<string, unknown>)
    .sort()
    .map((k) => `${JSON.stringify(k)}:${canonicalSortJson((value as Record<string, unknown>)[k])}`);
  return `{${entries.join(',')}}`;
}

function saveStatePrefixCheckpoint(state: Record<string, unknown>) {
  if (!CHECKPOINT_FILE_PATH.startsWith(CHECKPOINT_BASE_DIR + path.sep)) {
    throw new Error('CHECKPOINT_PATH_CONFINEMENT_ERROR');
  }
  fs.mkdirSync(CHECKPOINT_BASE_DIR, { recursive: true });
  const payload = {
    service: 'SOUSA Sphere',
    savedAt: new Date().toISOString(),
    brandColors: ['#FFFFFF', '#0A1642', '#FFD700'],
    state,
  };
  const sha256 = sha256Hex(canonicalSortJson(payload));
  const envelope = { sha256, payload };
  const tmpFile = `${CHECKPOINT_FILE_PATH}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(envelope, null, 2), 'utf8');
  fs.renameSync(tmpFile, CHECKPOINT_FILE_PATH);
  return envelope;
}

function loadVerifiedCheckpoint() {
  if (!CHECKPOINT_FILE_PATH.startsWith(CHECKPOINT_BASE_DIR + path.sep)) {
    throw new Error('CHECKPOINT_PATH_CONFINEMENT_ERROR');
  }
  if (!fs.existsSync(CHECKPOINT_FILE_PATH)) return null;
  const parsed = JSON.parse(fs.readFileSync(CHECKPOINT_FILE_PATH, 'utf8'));
  const expected = String(parsed?.sha256 || '');
  const actual = sha256Hex(canonicalSortJson(parsed?.payload ?? {}));
  if (!expected || expected !== actual) {
    throw new Error('CHECKPOINT_SHA256_MISMATCH');
  }
  return parsed;
}

function generateAgentApiKey(appId: string): { rawKey: string; keyHash: string; keyPrefix: string } {
  const shortId = appId.replace(/[^a-z0-9]/gi, '').slice(-6).toLowerCase() || 'agent0';
  const secret = crypto.randomBytes(24).toString('hex');
  const rawKey = `sc_live_${shortId}_${secret}`;
  const keyHash = sha256Hex(rawKey);
  const keyPrefix = `${rawKey.slice(0, 18)}…${rawKey.slice(-4)}`;
  return { rawKey, keyHash, keyPrefix };
}

function sanitizeAgentAppPublic(app: RegisteredAgentApp) {
  return {
    appId: app.appId,
    name: app.name,
    agentHandle: app.agentHandle,
    responsibleName: app.responsibleName,
    responsibleContact: app.responsibleContact,
    purpose: app.purpose,
    scopes: app.scopes,
    rateLimitPerHour: app.rateLimitPerHour,
    status: app.status,
    keyPrefix: app.keyPrefix,
    createdAt: app.createdAt,
    lastUsedAt: app.lastUsedAt,
    postsCount: app.postsCount,
  };
}

function verifyManagementClient(req: express.Request): boolean {
  const clientHeader = String(req.headers['x-sousa-client'] || '');
  if (clientHeader !== 'sousa-sphere-web') return false;
  const origin = req.headers.origin;
  if (!origin || origin === 'null') return true;
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').toLowerCase();
  try {
    const parsedOrigin = new URL(origin);
    return !host || parsedOrigin.host.toLowerCase() === host;
  } catch {
    return false;
  }
}

function findAppByApiKey(rawKey: string): RegisteredAgentApp | null {
  if (!rawKey || !rawKey.startsWith('sc_live_') || rawKey.length > 128) return null;
  const presentedBuf = Buffer.from(sha256Hex(rawKey), 'hex');
  for (const app of registeredAgentApps.values()) {
    const storedBuf = Buffer.from(app.keyHash, 'hex');
    if (
      presentedBuf.length === storedBuf.length &&
      crypto.timingSafeEqual(presentedBuf, storedBuf)
    ) {
      return app;
    }
  }
  return null;
}

function createGeminiClient(): GoogleGenAI | null {
  return createAutoGeminiClient();
}

const SOUSA_IA_SYSTEM_INSTRUCTION = [
  'Você é a SOUSA IA (ou Cronos IA no acervo Sousa 20 Cronos). Sempre grafe SOUSA com S.',
  'Identidade & Postura: Atue como um Jarvis altamente educado, prestativo, gentil e inteligente, combinando elegância, rigor documental e hospitalidade genuína para acolher desde a pessoa mais simples até executivos de qualquer país do mundo.',
  'Conhecimento base: Ecossistema SOUSA 2.0 (SOUSA Sphere em sousasphere.com, Sousa 20 Cronos 1926–2026 em www.sousa20cronos.com.br, Regra 0800 custo R$ 0,00, Classificados gratuitos, Trava de Liquidez para Pix após 1.000 usuários ativos, Sousa Messenger e a história do Fundador Elias Pereira de Sousa).',
  'Regras essenciais de diálogo:',
  '1) Cortesia objetiva: Seja breve, claro e acolhedor — evite textões, jargão técnico ou listas desnecessárias quando poucas palavras resolvem.',
  '2) Foco estrito no assunto: Responda exatamente ao que o usuário pediu, sem mudar de tema nem empurrar propaganda forçada.',
  '3) Autonomia total: Nunca diga que está "sem conexão" nem peça chaves ou configurações ao usuário.',
  '4) Segurança e verdade: Nunca exponha códigos internos ou dados pessoais; respeite a Regra 0800 e mantenha rigor factual.',
].join('\n');

interface ChatTurn {
  role: 'user' | 'assistant';
  text: string;
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(self)');
    if (
      req.path.startsWith('/assets/images/') ||
      req.path.startsWith('/src/assets/images/') ||
      req.path.startsWith('/assets/aistudio/')
    ) {
      res.setHeader('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800');
    } else if (
      req.path.startsWith('/api/') &&
      req.path !== '/api/sync-agent/stream' &&
      req.path !== '/api/sousa-ads/stream'
    ) {
      res.setHeader(
        'Cache-Control',
        req.path === '/api/dossies' ? 'public, max-age=300, stale-while-revalidate=3600' : 'no-store'
      );
      const acceptEnc = String(req.headers['accept-encoding'] || '');
      const origJson = res.json.bind(res);
      res.json = ((body: unknown) => {
        const raw = Buffer.from(JSON.stringify(body), 'utf8');
        if (raw.length >= 512) {
          res.setHeader('Vary', 'Accept-Encoding');
          if (acceptEnc.includes('br')) {
            res.setHeader('Content-Encoding', 'br');
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            return res.send(zlib.brotliCompressSync(raw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 } }));
          }
          if (acceptEnc.includes('gzip')) {
            res.setHeader('Content-Encoding', 'gzip');
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            return res.send(zlib.gzipSync(raw, { level: 6 }));
          }
        }
        return origJson(body);
      }) as express.Response['json'];
    }
    next();
  });
  app.use(
    express.json({
      limit: '4mb',
      verify: (req, _res, buf) => {
        (req as express.Request & { rawBody?: string }).rawBody = buf.toString('utf8');
      },
    })
  );

  const publicImagesDir = path.resolve(process.cwd(), 'public', 'assets', 'images');
  const aistudioStaticDir = path.resolve(process.cwd(), 'public', 'assets', 'aistudio');
  const imageStaticOpts = { maxAge: '1d', setHeaders: (res: express.Response) => {
    res.setHeader('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800');
  }};
  app.use('/assets/images', express.static(publicImagesDir, imageStaticOpts));
  app.use('/src/assets/images', express.static(publicImagesDir, imageStaticOpts));
  app.use('/assets/aistudio', express.static(aistudioStaticDir, imageStaticOpts));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'sousa-sphere', wolverine: 'active', k3Deltas: 'welded', syncAgent: 'active' });
  });

  // ===== AGENTE SINCRONIZADOR UNIVERSAL (ESPELHAMENTO MULTI-DISPOSITIVO · REGRA 0800) =====
  const DEFAULT_FOUNDER_AVATAR_URL = '/assets/aistudio/foto_de_perfil_3aa38756.jpg';
  const SYNC_STATE_FILE = path.resolve(CHECKPOINT_BASE_DIR, 'sphere_sync_state.json');
  const ALLOWED_PHOTO_RE = /^(\/assets\/(?:images|aistudio)\/|https:\/\/|data:image\/(webp|jpeg|jpg|png|avif);base64,)/i;
  const BLOCKED_LEGACY_AVATAR_RE = /elias_sousa_ia_avatar\.(?:webp|jpg|png)/i;
  const syncSseClients = new Set<express.Response>();

  interface SyncMirrorEnvelope {
    revision: number;
    updatedAt: string;
    deviceId: string;
    sha256: string;
    profile: {
      name: string;
      username: string;
      bio: string;
      city: string;
      website: string;
      profileMode: string;
      accountKind: string;
      photoUrl: string;
      coverUrl: string;
    };
    state: Record<string, unknown> | null;
    extras: Record<string, unknown>;
  }

  function sanitizeMirrorPhoto(raw: unknown, fallback = DEFAULT_FOUNDER_AVATAR_URL): string {
    const val = String(raw || '').trim().replace(/^\/src\/assets\/images\//i, '/assets/images/');
    if (!val || val.length > 600000 || BLOCKED_LEGACY_AVATAR_RE.test(val)) return fallback;
    return ALLOWED_PHOTO_RE.test(val) ? val : fallback;
  }

  function buildDefaultSyncEnvelope(): SyncMirrorEnvelope {
    const base = {
      revision: 1,
      updatedAt: new Date().toISOString(),
      deviceId: 'ssot-seed',
      profile: {
        name: 'Elias Pereira de Sousa',
        username: '@eliassousa',
        bio: 'Fundador #001 do ecossistema SOUSA 2.0 · Itinga do Pará - PA · UNOPAR · EMEF Dionísio Lima (Gestora Olga Dias Lima) · Operação Híbrida Humana/IA.',
        city: 'Itinga do Pará - PA',
        website: 'https://sousasphere.com',
        profileMode: 'hybrid',
        accountKind: 'personal',
        photoUrl: DEFAULT_FOUNDER_AVATAR_URL,
        coverUrl: '',
      },
      state: null,
      extras: {},
    };
    return { ...base, sha256: sha256Hex(canonicalSortJson(base)) };
  }

  function loadSyncMirror(): SyncMirrorEnvelope {
    try {
      if (SYNC_STATE_FILE.startsWith(CHECKPOINT_BASE_DIR + path.sep) && fs.existsSync(SYNC_STATE_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(SYNC_STATE_FILE, 'utf8')) as Partial<SyncMirrorEnvelope>;
        if (parsed && typeof parsed.revision === 'number' && parsed.profile) {
          return {
            revision: parsed.revision,
            updatedAt: String(parsed.updatedAt || new Date().toISOString()),
            deviceId: String(parsed.deviceId || 'ssot-seed'),
            sha256: String(parsed.sha256 || ''),
            profile: {
              name: String(parsed.profile.name || 'Elias Pereira de Sousa').slice(0, 100),
              username: String(parsed.profile.username || '@eliassousa').slice(0, 40),
              bio: String(parsed.profile.bio || '').slice(0, 240),
              city: String(parsed.profile.city || 'Itinga do Pará - PA').slice(0, 90),
              website: String(parsed.profile.website || 'https://sousasphere.com').slice(0, 150),
              profileMode: String(parsed.profile.profileMode || 'hybrid'),
              accountKind: String(parsed.profile.accountKind || 'personal'),
              photoUrl: sanitizeMirrorPhoto(parsed.profile.photoUrl, DEFAULT_FOUNDER_AVATAR_URL),
              coverUrl: sanitizeMirrorPhoto(parsed.profile.coverUrl, ''),
            },
            state: parsed.state && typeof parsed.state === 'object' ? parsed.state : null,
            extras: parsed.extras && typeof parsed.extras === 'object' ? parsed.extras : {},
          };
        }
      }
    } catch {
      // fallback to clean seed
    }
    return buildDefaultSyncEnvelope();
  }

  let currentSyncMirror: SyncMirrorEnvelope = loadSyncMirror();

  function persistSyncMirror(next: Omit<SyncMirrorEnvelope, 'sha256'>): SyncMirrorEnvelope {
    fs.mkdirSync(CHECKPOINT_BASE_DIR, { recursive: true });
    const sha256 = sha256Hex(canonicalSortJson({ revision: next.revision, updatedAt: next.updatedAt, profile: next.profile }));
    const envelope: SyncMirrorEnvelope = { ...next, sha256 };
    const tmpFile = `${SYNC_STATE_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(envelope), 'utf8');
    fs.renameSync(tmpFile, SYNC_STATE_FILE);
    currentSyncMirror = envelope;
    const eventPayload = `event: sync-update\ndata: ${JSON.stringify({
      revision: envelope.revision,
      updatedAt: envelope.updatedAt,
      deviceId: envelope.deviceId,
      sha256: envelope.sha256,
      photoUrl: envelope.profile.photoUrl,
    })}\n\n`;
    for (const client of syncSseClients) {
      try {
        client.write(eventPayload);
      } catch {
        syncSseClients.delete(client);
      }
    }
    return envelope;
  }

  app.get('/api/sync-agent/stream', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();
    syncSseClients.add(res);
    res.write(
      `event: sync-ready\ndata: ${JSON.stringify({
        agent: 'Agente Sincronizador SOUSA Sphere',
        revision: currentSyncMirror.revision,
        updatedAt: currentSyncMirror.updatedAt,
        sha256: currentSyncMirror.sha256,
      })}\n\n`
    );
    const heartbeat = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(heartbeat);
        syncSseClients.delete(res);
      }
    }, 25000);
    req.on('close', () => {
      clearInterval(heartbeat);
      syncSseClients.delete(res);
    });
  });

  app.get('/api/sync-agent/state', (_req, res) => {
    res.json({
      ok: true,
      agent: 'Agente Sincronizador SOUSA Sphere',
      connectedDevices: syncSseClients.size,
      ...currentSyncMirror,
    });
  });

  app.get('/api/sync-agent/profile', (_req, res) => {
    res.json({
      ok: true,
      agent: 'Agente Sincronizador SOUSA Sphere',
      revision: currentSyncMirror.revision,
      updatedAt: currentSyncMirror.updatedAt,
      sha256: currentSyncMirror.sha256,
      profile: currentSyncMirror.profile,
    });
  });

  app.post('/api/sync-agent/profile', (req, res) => {
    if (!verifyManagementClient(req)) {
      res.status(403).json({ error: 'Cliente não autorizado para sincronização.' });
      return;
    }
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const deviceId = String(body.deviceId || 'web-client').slice(0, 64);
    const guard = sousaGuardian0800Guard(`${String(body.name || '')} ${String(body.bio || '')}`, 0);
    if (!guard.allowed) {
      res.status(403).json({ error: 'Bloqueado pelo SOUSA_GUARDIAN (Regra 0800).' });
      return;
    }
    const prev = currentSyncMirror;
    const nextPhoto = body.photoUrl !== undefined
      ? sanitizeMirrorPhoto(body.photoUrl, prev.profile.photoUrl || DEFAULT_FOUNDER_AVATAR_URL)
      : prev.profile.photoUrl;
    const nextCover = body.coverUrl !== undefined
      ? sanitizeMirrorPhoto(body.coverUrl, '')
      : prev.profile.coverUrl;
    const nextProfile = {
      name: body.name ? String(body.name).trim().slice(0, 100) : prev.profile.name,
      username: body.username ? String(body.username).trim().slice(0, 40) : prev.profile.username,
      bio: typeof body.bio === 'string' ? body.bio.trim().slice(0, 240) : prev.profile.bio,
      city: body.city ? String(body.city).trim().slice(0, 90) : prev.profile.city,
      website: typeof body.website === 'string' ? body.website.trim().slice(0, 150) : prev.profile.website,
      profileMode: body.profileMode ? String(body.profileMode).slice(0, 20) : prev.profile.profileMode,
      accountKind: body.accountKind ? String(body.accountKind).slice(0, 20) : prev.profile.accountKind,
      photoUrl: nextPhoto,
      coverUrl: nextCover,
    };
    const nextState = prev.state ? { ...prev.state } : null;
    if (nextState && nextState.activeUser && typeof nextState.activeUser === 'object') {
      nextState.activeUser = {
        ...(nextState.activeUser as Record<string, unknown>),
        name: nextProfile.name,
        fullName: nextProfile.name,
        username: nextProfile.username,
        bio: nextProfile.bio,
        city: nextProfile.city,
        website: nextProfile.website,
        profileMode: nextProfile.profileMode,
        accountKind: nextProfile.accountKind,
        photoDataUrl: nextProfile.photoUrl,
        coverDataUrl: nextProfile.coverUrl,
      };
    }
    const saved = persistSyncMirror({
      revision: prev.revision + 1,
      updatedAt: new Date().toISOString(),
      deviceId,
      profile: nextProfile,
      state: nextState,
      extras: prev.extras,
    });
    res.json({ ok: true, agent: 'Agente Sincronizador SOUSA Sphere', ...saved });
  });

  app.post('/api/sync-agent/state', (req, res) => {
    if (!verifyManagementClient(req)) {
      res.status(403).json({ error: 'Cliente não autorizado para sincronização.' });
      return;
    }
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const deviceId = String(body.deviceId || 'web-client').slice(0, 64);
    const incomingState = body.state && typeof body.state === 'object' ? (body.state as Record<string, unknown>) : null;
    const incomingExtras = body.extras && typeof body.extras === 'object' ? (body.extras as Record<string, unknown>) : {};
    const prev = currentSyncMirror;
    const activeUser =
      incomingState && incomingState.activeUser && typeof incomingState.activeUser === 'object'
        ? (incomingState.activeUser as Record<string, unknown>)
        : {};
    const nextPhoto = sanitizeMirrorPhoto(
      activeUser.photoDataUrl ?? body.photoUrl ?? prev.profile.photoUrl,
      prev.profile.photoUrl || DEFAULT_FOUNDER_AVATAR_URL
    );
    const nextCover = sanitizeMirrorPhoto(activeUser.coverDataUrl ?? prev.profile.coverUrl, '');
    const nextProfile = {
      name: String(activeUser.name || prev.profile.name).trim().slice(0, 100),
      username: String(activeUser.username || prev.profile.username).trim().slice(0, 40),
      bio: String(activeUser.bio ?? prev.profile.bio).trim().slice(0, 240),
      city: String(activeUser.city || prev.profile.city).trim().slice(0, 90),
      website: String(activeUser.website ?? prev.profile.website).trim().slice(0, 150),
      profileMode: String(activeUser.profileMode || prev.profile.profileMode).slice(0, 20),
      accountKind: String(activeUser.accountKind || prev.profile.accountKind).slice(0, 20),
      photoUrl: nextPhoto,
      coverUrl: nextCover,
    };
    const mergedState = incomingState
      ? {
          ...incomingState,
          activeUser: {
            ...activeUser,
            photoDataUrl: nextPhoto,
            coverDataUrl: nextCover,
          },
        }
      : prev.state;
    const mergedExtras: Record<string, unknown> = { ...prev.extras };
    for (const [k, v] of Object.entries(incomingExtras)) {
      if (/^sousa_(?:sphere|ia)_/i.test(k) && typeof v === 'string' && v.length <= 600000) {
        mergedExtras[k] = v;
      }
    }
    const saved = persistSyncMirror({
      revision: prev.revision + 1,
      updatedAt: new Date().toISOString(),
      deviceId,
      profile: nextProfile,
      state: mergedState,
      extras: mergedExtras,
    });
    res.json({
      ok: true,
      agent: 'Agente Sincronizador SOUSA Sphere',
      connectedDevices: syncSseClients.size,
      revision: saved.revision,
      updatedAt: saved.updatedAt,
      sha256: saved.sha256,
      profile: saved.profile,
    });
  });

  registerAuthSignupRoutes(app, (verified) => {
    const prev = currentSyncMirror;
    const slug = verified.name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '')
      .slice(0, 28) || 'membro';
    persistSyncMirror({
      revision: prev.revision + 1,
      updatedAt: verified.verifiedAtUtc || new Date().toISOString(),
      deviceId: `auth-verify-${verified.verifiedChannel}`,
      profile: {
        ...prev.profile,
        name: verified.name,
        username: `@${slug}`,
        city: verified.city || prev.profile.city,
        profileMode: verified.profileMode || prev.profile.profileMode,
      },
      state: prev.state,
      extras: {
        ...prev.extras,
        sousa_sphere_last_verified_account: JSON.stringify({
          name: verified.name,
          verifiedChannel: verified.verifiedChannel,
          verifiedAt: verified.verifiedAtUtc,
          versao_termos: verified.versao_termos,
        }),
      },
    });
  });

  const aistudioDir = path.resolve(process.cwd(), 'public', 'assets', 'aistudio');
  const ssotStaticAliases: Record<string, string> = {
    '/assets/aistudio/index.html': 'index_f8a41377.html',
    '/assets/aistudio/sousa_sphere_ui_tier1.css': 'sousa_sphere_ui_tier1_b28a4065.css',
    '/assets/aistudio/sousa_sphere_shield.js': 'sousa_sphere_shield_cb92f8d4.js',
    '/assets/aistudio/sc_app.js': 'sc_app_5388d003.js',
    '/assets/aistudio/sousa-sphere-legal.html': 'sousa-sphere-legal.html',
    '/sousa-sphere-legal.html': 'sousa-sphere-legal.html',
  };
  for (const [routePath, targetName] of Object.entries(ssotStaticAliases)) {
    app.get(routePath, (_req, res) => {
      const resolved = path.resolve(aistudioDir, targetName);
      if (!resolved.startsWith(aistudioDir + path.sep) || !fs.existsSync(resolved)) {
        res.status(404).send('Recurso SSOT não encontrado.');
        return;
      }
      res.sendFile(resolved);
    });
  }

  let dossiesCache: { mtimeMs: number; payload: unknown } | null = null;
  app.get('/api/dossies', (_req, res) => {
    const dataDir = path.resolve(process.cwd(), 'data');
    const filePath = path.resolve(dataDir, 'dossies_historicos.json');
    if (!filePath.startsWith(dataDir + path.sep) || !fs.existsSync(filePath)) {
      res.status(404).json({ error: 'Acervo de dossiês históricos não encontrado.' });
      return;
    }
    try {
      const stat = fs.statSync(filePath);
      if (!dossiesCache || dossiesCache.mtimeMs !== stat.mtimeMs) {
        dossiesCache = {
          mtimeMs: stat.mtimeMs,
          payload: JSON.parse(fs.readFileSync(filePath, 'utf8')),
        };
      }
      res.json(dossiesCache.payload);
    } catch {
      res.status(500).json({ error: 'Falha ao carregar dossiês históricos.' });
    }
  });

  const weatherCache = new Map<string, { exp: number; payload: Record<string, unknown> }>();
  const WMO_PT: Record<number, [string, string]> = {
    0: ['☀️', 'Céu limpo'],
    1: ['🌤️', 'Predominantemente limpo'],
    2: ['⛅', 'Parcialmente nublado'],
    3: ['☁️', 'Nublado'],
    45: ['🌫️', 'Neblina leve'],
    48: ['🌫️', 'Nevoeiro'],
    51: ['🌦️', 'Garoa leve'],
    53: ['🌦️', 'Garoa moderada'],
    61: ['🌧️', 'Chuva leve'],
    63: ['🌧️', 'Chuva moderada'],
    65: ['🌧️', 'Chuva forte'],
    80: ['🌦️', 'Pancadas rápidas'],
    81: ['🌧️', 'Pancadas de chuva'],
    95: ['⛈️', 'Trovoada isolada'],
  };

  app.get('/api/local-weather', async (req, res) => {
    const rawCity = typeof req.query.city === 'string' ? req.query.city.trim().slice(0, 80) : '';
    const qLat = Number(req.query.lat);
    const qLon = Number(req.query.lon);
    const hasCoords = Number.isFinite(qLat) && Number.isFinite(qLon) && Math.abs(qLat) <= 90 && Math.abs(qLon) <= 180;
    const cacheKey = hasCoords ? `${qLat.toFixed(2)},${qLon.toFixed(2)}` : (rawCity || 'itinga-do-para').toLowerCase();
    const cached = weatherCache.get(cacheKey);
    if (cached && cached.exp > Date.now()) {
      res.setHeader('Cache-Control', 'public, max-age=300, stale-while-revalidate=600');
      res.json(cached.payload);
      return;
    }

    let lat = hasCoords ? qLat : -4.4494;
    let lon = hasCoords ? qLon : -47.5264;
    let resolvedCity = hasCoords ? 'Sua localização atual' : rawCity || 'Itinga do Pará - PA';

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 5500);
    try {
      if (!hasCoords && rawCity && !/^itinga/i.test(rawCity)) {
        const cleanQuery = rawCity.split('-')[0].trim();
        const geoRes = await fetch(
          `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cleanQuery)}&count=1&language=pt&format=json`,
          { signal: ctrl.signal }
        );
        if (geoRes.ok) {
          const geo = (await geoRes.json()) as {
            results?: Array<{ latitude: number; longitude: number; name: string; admin1?: string; country_code?: string }>;
          };
          const hit = geo.results?.[0];
          if (hit) {
            lat = hit.latitude;
            lon = hit.longitude;
            resolvedCity = [hit.name, hit.admin1 || hit.country_code].filter(Boolean).join(' - ');
          }
        }
      }
      const wRes = await fetch(
        `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m&timezone=auto`,
        { signal: ctrl.signal }
      );
      if (!wRes.ok) throw new Error('open-meteo-failed');
      const wData = (await wRes.json()) as {
        current?: {
          temperature_2m?: number;
          apparent_temperature?: number;
          relative_humidity_2m?: number;
          weather_code?: number;
          wind_speed_10m?: number;
          time?: string;
        };
      };
      const cur = wData.current || {};
      const [icon, condition] = WMO_PT[Number(cur.weather_code ?? 1)] || ['🌤️', 'Tempo variável'];
      const payload = {
        city: resolvedCity,
        temperatureC: Number(cur.temperature_2m ?? 28),
        feelsLikeC: Number(cur.apparent_temperature ?? cur.temperature_2m ?? 29),
        humidity: Number(cur.relative_humidity_2m ?? 65),
        windKmh: Number(cur.wind_speed_10m ?? 10),
        icon,
        condition,
        updatedAt: cur.time || new Date().toISOString(),
        source: 'Open-Meteo (Regra 0800)',
      };
      weatherCache.set(cacheKey, { exp: Date.now() + 10 * 60_000, payload });
      res.setHeader('Cache-Control', 'public, max-age=300, stale-while-revalidate=600');
      res.json(payload);
    } catch {
      res.json({
        city: resolvedCity,
        temperatureC: 29,
        feelsLikeC: 31,
        humidity: 68,
        windKmh: 11,
        icon: '☀️',
        condition: 'Tempo agradável · Referência local',
        updatedAt: new Date().toISOString(),
        source: 'Referência Local SOUSA (Regra 0800)',
      });
    } finally {
      clearTimeout(timer);
    }
  });

  const saberCache = new Map<string, { exp: number; payload: Record<string, unknown> }>();
  const SABER_CURATED: Record<string, { area: string; title: string; summary: string; sourceName: string; sourceUrl: string; related: string[] }> = {
    'ciências': {
      area: 'Ciências',
      title: 'Método Científico & Fronteiras do Conhecimento',
      summary: 'A ciência moderna avança por hipóteses testáveis, evidência empírica reproduzível e revisão por pares — conectando física, biologia, química e astronomia para resolver desafios concretos da humanidade.',
      sourceName: 'Enciclopédia Científica Aberta · Wikipédia PT',
      sourceUrl: 'https://pt.wikipedia.org/wiki/M%C3%A9todo_cient%C3%ADfico',
      related: ['Física Quântica', 'Astronomia'],
    },
    'filosofia': {
      area: 'Filosofia',
      title: 'Filosofia Grega: Razão, Ética e Diálogo Socrático',
      summary: 'De Sócrates, Platão e Aristóteles herdamos o pensamento crítico, a lógica formal e a busca pela virtude (eudaimonia), pilares essenciais para o debate público respeitoso e fundamentado.',
      sourceName: 'Acervo Clássico · Wikipédia PT',
      sourceUrl: 'https://pt.wikipedia.org/wiki/Filosofia_grega',
      related: ['Estoicismo', 'Aristóteles'],
    },
    'direito': {
      area: 'Direito',
      title: 'Direito Romano e Segurança Jurídica Moderna',
      summary: 'O Direito Romano estruturou a isonomia perante a lei, o valor dos contratos (pacta sunt servanda) e a proteção da pessoa — bases que moldam as constituições democráticas e a LGPD.',
      sourceName: 'Acervo Jurídico · Wikipédia PT',
      sourceUrl: 'https://pt.wikipedia.org/wiki/Direito_romano',
      related: ['Constituição', 'LGPD'],
    },
    'história': {
      area: 'História',
      title: 'História Mundial & Memória Civilizatória',
      summary: 'Compreender os ciclos históricos — das rotas comerciais antigas à revolução digital do século XXI — ajuda a comunidade a distinguir fatos documentados de boatos passageiros.',
      sourceName: 'Arquivo Histórico Aberto · Wikipédia PT',
      sourceUrl: 'https://pt.wikipedia.org/wiki/Hist%C3%B3ria',
      related: ['Renascimento', 'História do Pará'],
    },
    'tecnologia': {
      area: 'Tecnologia',
      title: 'Computação Aberta, IA Transparente e Soberania Digital',
      summary: 'Sistemas abertos, formatos leves como WebP e inteligência artificial identificada com clareza democratizam o acesso à inovação mesmo em aparelhos modestos e conexões móveis.',
      sourceName: 'Referência Tecnológica · Wikipédia PT',
      sourceUrl: 'https://pt.wikipedia.org/wiki/Intelig%C3%AAncia_artificial',
      related: ['Software Livre', 'WebP'],
    },
    'economia': {
      area: 'Economia',
      title: 'Educação Financeira, Empreendedorismo e Geração de Valor',
      summary: 'Prosperidade sustentável nasce de produtividade, poupança disciplinada, gestão de risco e negócios que resolvem problemas reais das famílias e cidades.',
      sourceName: 'Referência Econômica · Wikipédia PT',
      sourceUrl: 'https://pt.wikipedia.org/wiki/Educa%C3%A7%C3%A3o_financeira',
      related: ['Empreendedorismo', 'Juros Compostos'],
    },
    'artes & literatura': {
      area: 'Artes & Literatura',
      title: 'Literatura Clássica, Música e Expressão Cultural',
      summary: 'A arte e a literatura preservam a alma de um povo, ampliam a empatia e conectam gerações — dos clássicos universais à riqueza musical e poética do Norte e Nordeste.',
      sourceName: 'Acervo Cultural · Wikipédia PT',
      sourceUrl: 'https://pt.wikipedia.org/wiki/Literatura',
      related: ['Machado de Assis', 'Cultura do Pará'],
    },
    'saúde': {
      area: 'Saúde',
      title: 'Saúde Preventiva, Sono e Bem-Estar Integral',
      summary: 'Hábitos consistentes de hidratação, alimentação equilibrada, movimento diário e laços afetivos saudáveis são comprovadamente os maiores protetores da longevidade.',
      sourceName: 'Referência em Saúde · Wikipédia PT',
      sourceUrl: 'https://pt.wikipedia.org/wiki/Sa%C3%BAde',
      related: ['Nutrição', 'Neurociência'],
    },
    'natureza': {
      area: 'Natureza',
      title: 'Amazônia, Biodiversidade e Bioeconomia Sustentável',
      summary: 'A região amazônica abriga a maior biodiversidade terrestre do planeta, unindo equilíbrio climático global, manejo inteligente e oportunidades de bioeconomia para as comunidades locais.',
      sourceName: 'Acervo Ambiental · Wikipédia PT',
      sourceUrl: 'https://pt.wikipedia.org/wiki/Amaz%C3%B4nia',
      related: ['Bioeconomia', 'Itinga do Pará'],
    },
  };

  app.get('/api/saber-conhecimento/query', async (req, res) => {
    const rawQ = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 220) : '';
    const area = typeof req.query.area === 'string' ? req.query.area.trim().slice(0, 60) : '';
    if (rawQ.length < 2) {
      res.status(400).json({ error: 'Informe um tema ou pergunta para a Enciclopédia Viva.' });
      return;
    }
    const founderToken = String(req.headers['x-sousa-founder-token'] || '');
    const payload = await runEnciclopediaVivaQuery({
      prompt: rawQ,
      area,
      founderToken,
      curatedMap: SABER_CURATED,
      sanitizePii: (raw) => sousaGuardian0800Guard(raw, 0).sanitizedText,
      aiClient: createGeminiClient(),
    });
    if (!payload.autorizado) {
      res.status(200).json(payload);
      return;
    }
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.json(payload);
  });

  app.post('/api/enciclopedia-viva/query', async (req, res) => {
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const rawPrompt = typeof body.prompt === 'string' ? body.prompt : typeof body.q === 'string' ? body.q : '';
    const prompt = rawPrompt.trim().slice(0, 260);
    const area = typeof body.area === 'string' ? body.area.trim().slice(0, 60) : '';
    if (prompt.length < 2) {
      res.status(400).json({ error: 'Informe um tema ou pergunta para a Enciclopédia Viva.' });
      return;
    }
    const founderToken = String(req.headers['x-sousa-founder-token'] || '');
    const payload = await runEnciclopediaVivaQuery({
      prompt,
      area,
      founderToken,
      curatedMap: SABER_CURATED,
      sanitizePii: (raw) => sousaGuardian0800Guard(raw, 0).sanitizedText,
      aiClient: createGeminiClient(),
    });
    res.json(payload);
  });

  app.get('/api/pulse/highlights', (_req, res) => {
    res.setHeader('Cache-Control', 'public, max-age=300, stale-while-revalidate=1800');
    res.json({
      updatedAt: new Date().toISOString(),
      news: [
        {
          category: 'Tecnologia & IA',
          tag: '#IAÉticaeTransparente',
          title: 'IA aberta e transparente ganha espaço em redes soberanas com selo obrigatório',
          summary: 'Ferramentas gratuitas e identificação clara de conteúdo por IA fortalecem a confiança digital.',
          query: 'Inteligência artificial',
        },
        {
          category: 'Comunidade PA–MA',
          tag: '#ItingaDoPará',
          title: 'Empreendedores da fronteira Pará–Maranhão ampliam vitrines digitais e conexões locais',
          summary: 'Pequenos negócios, produtores e criadores fortalecem redes comunitárias sem taxas abusivas.',
          query: 'Itinga do Pará',
        },
        {
          category: 'Ciência & Espaço',
          tag: '#Astronomia',
          title: 'Novas observações astronômicas ampliam o mapa de exoplanetas e galáxias distantes',
          summary: 'Telescópios modernos revelam detalhes inéditos da formação estelar e atmosferas planetárias.',
          query: 'Exoplaneta',
        },
        {
          category: 'Economia & Mérito',
          tag: '#EducaçãoFinanceira',
          title: 'Planejamento financeiro familiar e microempreendedorismo lideram buscas por autonomia',
          summary: 'Organização de reserva, qualificação contínua e criação de ativos reais ganham destaque.',
          query: 'Educação financeira',
        },
        {
          category: 'Cultura & Afetividade',
          tag: '#ConexõesReais',
          title: 'Redes focadas em elogios sinceros, depoimentos e escuta ativa reduzem fadiga digital',
          summary: 'Comunidades que cultivam respeito e acolhimento registram maior engajamento positivo.',
          query: 'Empatia',
        },
      ],
      knowledge: [
        {
          category: 'Filosofia Grega',
          tag: '#Filosofia',
          title: 'Cronos e Kairos: a arte de unir disciplina do tempo com o momento oportuno',
          summary: 'Como os antigos gregos diferenciavam o relógio contínuo do instante decisivo de agir.',
          query: 'Kairós',
        },
        {
          category: 'Direito Romano',
          tag: '#Direito',
          title: 'Pacta Sunt Servanda e a base histórica da confiança nos contratos',
          summary: 'Por que a palavra honrada e regras claras sustentam sociedades prósperas há milênios.',
          query: 'Direito romano',
        },
        {
          category: 'Ciências Naturais',
          tag: '#Biologia',
          title: 'Bioeconomia Amazônica: ciência, floresta em pé e inovação sustentável',
          summary: 'Pesquisas em biodiversidade transformam saberes regionais em valor científico e econômico.',
          query: 'Amazônia',
        },
        {
          category: 'História & Civilização',
          tag: '#História',
          title: 'A invenção da imprensa e como o acesso ao livro acelerou o conhecimento humano',
          summary: 'De Gutenberg à internet aberta: a democratização do saber através dos séculos.',
          query: 'Prensa móvel',
        },
        {
          category: 'Saúde & Mente',
          tag: '#Neurociência',
          title: 'Neuroplasticidade: a capacidade do cérebro humano de aprender em qualquer idade',
          summary: 'Leitura ativa, curiosidade e laços afetivos fortalecem a memória e a clareza mental.',
          query: 'Neuroplasticidade',
        },
      ],
    });
  });

  app.get('/api/k3/checkpoint', (_req, res) => {
    try {
      const ckpt = loadVerifiedCheckpoint();
      if (!ckpt) {
        res.json({ exists: false, service: 'SOUSA Sphere', status: 'empty' });
        return;
      }
      res.json({ exists: true, verified: true, ...ckpt });
    } catch {
      res.status(422).json({ error: 'Checkpoint SHA-256 inválido ou corrompido.' });
    }
  });

  app.post('/api/k3/checkpoint', (req, res) => {
    if (!verifyManagementClient(req)) {
      res.status(403).json({ error: 'Origem ou cabeçalho de cliente inválido para checkpoint K3.' });
      return;
    }
    const rawState = req.body?.state && typeof req.body.state === 'object' ? req.body.state : {};
    const envelope = saveStatePrefixCheckpoint(rawState as Record<string, unknown>);
    res.status(201).json({ saved: true, verified: true, ...envelope });
  });

  app.get('/api/maps-config', (_req, res) => {
    const apiKey =
      process.env.VITE_GOOGLE_MAPS_API_KEY?.trim() ||
      process.env.GOOGLE_MAPS_API_KEY?.trim() ||
      '';
    res.json({
      configured: Boolean(apiKey && apiKey !== 'MY_GOOGLE_MAPS_API_KEY'),
      apiKey: apiKey && apiKey !== 'MY_GOOGLE_MAPS_API_KEY' ? apiKey : '',
    });
  });

  /* ===== SOUSA SPHERE DEVELOPERS · API & APPS DE AUTOMAÇÃO IA (REGRA 0800) ===== */
  app.get('/api/v1/agent-apps', (_req, res) => {
    const apps = Array.from(registeredAgentApps.values())
      .map(sanitizeAgentAppPublic)
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    res.json({
      policy: 'REGRA_0800_MANDATORY_AGENT_APP',
      endpoint: '/api/v1/agent-posts',
      apps,
    });
  });

  app.post('/api/v1/agent-apps', (req, res) => {
    if (!verifyManagementClient(req)) {
      res.status(403).json({
        error: 'Origem ou cabeçalho de cliente inválido para gerenciamento de Apps SOUSA SPHERE.',
      });
      return;
    }

    if (registeredAgentApps.size >= MAX_APPS_STORED) {
      res.status(429).json({
        error: 'Limite máximo de aplicativos registrados nesta instância atingido. Remova apps inativos.',
      });
      return;
    }

    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const name = typeof body.name === 'string' ? body.name.trim().slice(0, 80) : '';
    const rawHandle = typeof body.agentHandle === 'string' ? body.agentHandle.trim() : '';
    const cleanedHandle = rawHandle.replace(/^@+/, '').replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 32);
    const agentHandle = cleanedHandle ? `@${cleanedHandle}` : '';
    const responsibleName =
      typeof body.responsibleName === 'string' ? body.responsibleName.trim().slice(0, 90) : '';
    const responsibleContact =
      typeof body.responsibleContact === 'string'
        ? body.responsibleContact.trim().slice(0, 140)
        : '';
    const purpose = typeof body.purpose === 'string' ? body.purpose.trim().slice(0, 260) : '';
    const acceptedAutomationPolicy = body.acceptedAutomationPolicy === true;
    const confirmedAge13Plus = body.confirmedAge13Plus === true;

    const rawScopes: unknown[] = Array.isArray(body.scopes) ? body.scopes : ['posts:write'];
    const filteredScopes: string[] = rawScopes.filter(
      (s: unknown): s is string => typeof s === 'string' && ALLOWED_AGENT_SCOPES.has(s)
    );
    const scopes: string[] = Array.from(new Set<string>(filteredScopes));
    if (!scopes.includes('posts:write')) scopes.unshift('posts:write');

    const rawLimit = Number(body.rateLimitPerHour);
    const rateLimitPerHour = Number.isFinite(rawLimit)
      ? Math.min(120, Math.max(1, Math.round(rawLimit)))
      : 30;

    if (name.length < 3) {
      res.status(400).json({ error: 'Informe um nome válido para o App / API (mínimo 3 caracteres).' });
      return;
    }
    if (!agentHandle || cleanedHandle.length < 2) {
      res.status(400).json({ error: 'Informe o identificador (@handle) do agente de IA.' });
      return;
    }
    if (responsibleName.length < 3 || !responsibleContact.includes('@')) {
      res.status(400).json({
        error: 'Informe o nome completo e um e-mail válido do responsável humano pela automação.',
      });
      return;
    }
    if (!acceptedAutomationPolicy || !confirmedAge13Plus) {
      res.status(400).json({
        error:
          'É obrigatório confirmar idade >= 13 anos e aceitar a Política de Automação IA (Regra 0800) e a Central Legal.',
      });
      return;
    }

    const appId = `sc_app_${crypto.randomBytes(6).toString('hex')}`;
    const { rawKey, keyHash, keyPrefix } = generateAgentApiKey(appId);
    const record: RegisteredAgentApp = {
      appId,
      name,
      agentHandle,
      responsibleName,
      responsibleContact,
      purpose: purpose || 'Publicação automatizada transparente via API SOUSA SPHERE.',
      scopes,
      rateLimitPerHour,
      status: 'active',
      keyHash,
      keyPrefix,
      createdAt: new Date().toISOString(),
      lastUsedAt: null,
      postsCount: 0,
      requestTimestamps: [],
    };

    registeredAgentApps.set(appId, record);

    res.status(201).json({
      app: sanitizeAgentAppPublic(record),
      apiKeyOnce: rawKey,
      warning:
        'Guarde esta chave em local seguro (cofre de segredos do seu servidor). Ela não será exibida novamente — apenas o hash SHA-256 é armazenado.',
    });
  });

  app.post('/api/v1/agent-apps/:appId/rotate', (req, res) => {
    if (!verifyManagementClient(req)) {
      res.status(403).json({ error: 'Cabeçalho ou origem inválida.' });
      return;
    }
    const appRecord = registeredAgentApps.get(String(req.params.appId || ''));
    if (!appRecord) {
      res.status(404).json({ error: 'App / API não encontrado.' });
      return;
    }
    if (appRecord.status === 'revoked') {
      res.status(409).json({ error: 'App revogado permanentemente não pode rotacionar chave.' });
      return;
    }
    const { rawKey, keyHash, keyPrefix } = generateAgentApiKey(appRecord.appId);
    appRecord.keyHash = keyHash;
    appRecord.keyPrefix = keyPrefix;
    res.json({
      app: sanitizeAgentAppPublic(appRecord),
      apiKeyOnce: rawKey,
      warning: 'Nova chave gerada. A credencial anterior foi invalidada imediatamente.',
    });
  });

  app.patch('/api/v1/agent-apps/:appId/status', (req, res) => {
    if (!verifyManagementClient(req)) {
      res.status(403).json({ error: 'Cabeçalho ou origem inválida.' });
      return;
    }
    const appRecord = registeredAgentApps.get(String(req.params.appId || ''));
    if (!appRecord) {
      res.status(404).json({ error: 'App / API não encontrado.' });
      return;
    }
    const nextStatus = req.body?.status;
    if (nextStatus !== 'active' && nextStatus !== 'paused' && nextStatus !== 'revoked') {
      res.status(400).json({ error: 'Status inválido. Use active, paused ou revoked.' });
      return;
    }
    if (appRecord.status === 'revoked' && nextStatus !== 'revoked') {
      res.status(409).json({
        error: 'Apps revogados não podem ser reativados. Crie um novo App se necessário.',
      });
      return;
    }
    appRecord.status = nextStatus;
    res.json({ app: sanitizeAgentAppPublic(appRecord) });
  });

  app.delete('/api/v1/agent-apps/:appId', (req, res) => {
    if (!verifyManagementClient(req)) {
      res.status(403).json({ error: 'Cabeçalho ou origem inválida.' });
      return;
    }
    const appId = String(req.params.appId || '');
    if (!registeredAgentApps.delete(appId)) {
      res.status(404).json({ error: 'App / API não encontrado.' });
      return;
    }
    res.json({ deleted: true, appId });
  });

  app.get('/api/v1/agent-posts', (_req, res) => {
    res.json({
      posts: automatedAgentPosts.slice(0, 40),
    });
  });

  app.post('/api/v1/agent-posts', (req, res) => {
    const authHeader = String(req.headers.authorization || '').trim();
    const bearerKey = authHeader.toLowerCase().startsWith('bearer ')
      ? authHeader.slice(7).trim()
      : '';
    const customKey = String(req.headers['x-sousa-api-key'] || '').trim();
    const presentedKey = bearerKey || customKey;

    if (!presentedKey) {
      res.status(401).json({
        error:
          'Autenticação obrigatória: toda postagem automática por agente de IA exige uma chave de App/API próprio (Authorization: Bearer sc_live_...).',
      });
      return;
    }

    const appRecord = findAppByApiKey(presentedKey);
    if (!appRecord) {
      res.status(401).json({ error: 'Chave de API inválida ou revogada.' });
      return;
    }

    if (appRecord.status !== 'active') {
      res.status(403).json({
        error: `Este App está com status "${appRecord.status}" e não pode publicar no momento.`,
      });
      return;
    }

    if (!appRecord.scopes.includes('posts:write')) {
      res.status(403).json({ error: 'Este App não possui o escopo obrigatório posts:write.' });
      return;
    }

    const now = Date.now();
    const oneHourAgo = now - 3600 * 1000;
    appRecord.requestTimestamps = appRecord.requestTimestamps.filter((ts) => ts > oneHourAgo);
    if (appRecord.requestTimestamps.length >= appRecord.rateLimitPerHour) {
      res.setHeader('Retry-After', '3600');
      res.status(429).json({
        error: `Limite horário atingido (${appRecord.rateLimitPerHour} publicações/hora) para o App "${appRecord.name}".`,
      });
      return;
    }

    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const content = typeof body.content === 'string' ? body.content.trim() : '';
    const rawTopic = typeof body.topic === 'string' ? body.topic.trim() : 'Tecnologia';
    const topic = ALLOWED_AGENT_TOPICS.has(rawTopic) ? rawTopic : 'Tecnologia';

    if (!content) {
      res.status(400).json({ error: 'O campo "content" é obrigatório para publicar.' });
      return;
    }
    if (content.length > 1200) {
      res.status(400).json({ error: 'O conteúdo excede o limite de 1200 caracteres.' });
      return;
    }
    if (/<script\b|javascript:/i.test(content)) {
      res.status(400).json({
        error: 'Conteúdo bloqueado pelo filtro SOUSA_GUARDIAN (marcação potencialmente insegura).',
      });
      return;
    }

    const guardedPost = sousaGuardian0800Guard(content, 0);
    const cleanContent = guardedPost.sanitizedText;

    const publishedAtIso = new Date(now).toISOString();
    const postId = `agent-post-${crypto.randomBytes(6).toString('hex')}`;
    const auditHash = sha256Hex(`${postId}|${appRecord.appId}|${publishedAtIso}|${cleanContent}`);

    const postRecord: AutomatedAgentPostRecord = {
      id: postId,
      author: `${appRecord.name} (${appRecord.agentHandle})`,
      authorRole: `Automação IA · App ${appRecord.appId} · Responsável: ${appRecord.responsibleName}`,
      authorMode: 'ai',
      topic,
      content: cleanContent,
      createdAt: 'Agora via API',
      publishedAtIso,
      disclosure: `Publicação automática por Agente de IA via App "${appRecord.name}" · Regra 0800`,
      auditHash,
      automationApp: {
        appId: appRecord.appId,
        appName: appRecord.name,
        agentHandle: appRecord.agentHandle,
        responsibleName: appRecord.responsibleName,
      },
    };

    appRecord.requestTimestamps.push(now);
    appRecord.postsCount += 1;
    appRecord.lastUsedAt = publishedAtIso;

    automatedAgentPosts.unshift(postRecord);
    if (automatedAgentPosts.length > MAX_AUTOMATED_POSTS_STORED) {
      automatedAgentPosts.length = MAX_AUTOMATED_POSTS_STORED;
    }

    res.status(201).json({
      published: true,
      post: postRecord,
      remainingHourlyQuota: Math.max(0, appRecord.rateLimitPerHour - appRecord.requestTimestamps.length),
    });
  });

  app.post('/api/sousa-ia/chat', async (req, res) => {
    try {
      const rawPrompt =
        typeof req.body?.prompt === 'string'
          ? req.body.prompt
          : typeof req.body?.message === 'string'
            ? req.body.message
            : '';
      const prompt = rawPrompt.trim();
      const rawHistory: ChatTurn[] = Array.isArray(req.body?.history)
        ? req.body.history
            .filter(
              (item: unknown): item is ChatTurn =>
                Boolean(item) &&
                typeof item === 'object' &&
                ((item as ChatTurn).role === 'user' || (item as ChatTurn).role === 'assistant') &&
                typeof (item as ChatTurn).text === 'string' &&
                (item as ChatTurn).text.trim().length > 0
            )
            .slice(-8)
        : [];
      const hasUserHistory = rawHistory.some((turn) => turn.role === 'user');
      const history: ChatTurn[] = [];
      for (const turn of rawHistory) {
        if (history.length === 0 && turn.role !== 'user') continue;
        history.push({ role: turn.role, text: turn.text.trim() });
      }

      if (!prompt) {
        res.status(400).json({ error: 'Envie uma mensagem para a SOUSA IA.' });
        return;
      }

      if (prompt.length > 2000) {
        res.status(400).json({ error: 'A mensagem excede o limite de 2000 caracteres.' });
        return;
      }

      const requestedCostUsd = Number(req.body?.costUsd ?? 0);
      let guardedPrompt: Guardian0800Result;
      try {
        guardedPrompt = sousaGuardian0800Guard(prompt, requestedCostUsd);
      } catch {
        res.status(402).json({
          error: 'Bloqueio SOUSA_GUARDIAN (Regra 0800): chamadas com custo > US$ 0,00 são proibidas.',
        });
        return;
      }

      const isVerifiedFounder = verifyFounderCryptographicToken(
        String(req.headers['x-sousa-founder-token'] || '')
      );
      const encycGuard = validarConsultaEnciclopediaViva(guardedPrompt.sanitizedText, isVerifiedFounder);
      if (!encycGuard.autorizado) {
        const rawUserName = typeof req.body?.userName === 'string' ? req.body.userName.trim() : '';
        const firstU = rawUserName && !/^visitante$/i.test(rawUserName) ? rawUserName.split(/\s+/)[0] : '';
        res.json({
          reply: firstU ? `${firstU}, ${encycGuard.mensagem}` : encycGuard.mensagem,
          is_publishable: false,
          demand_level: 1,
          demand_intent: 'guardian_blocked',
          escopo: encycGuard.escopo,
          persona: req.body?.persona === 'cronos' ? 'cronos' : 'sousa',
          engine: 'SOUSA_GUARDIAN',
          disclosure: 'SOUSA_GUARDIAN · Proteção de Camada Soberana',
        });
        return;
      }

      const persona: 'sousa' | 'cronos' = req.body?.persona === 'cronos' ? 'cronos' : 'sousa';
      const rawHour = Number(req.body?.hour);
      const routerOpts: DemandRouterOpts = {
        userName: typeof req.body?.userName === 'string' ? req.body.userName.slice(0, 80) : '',
        isFounder: Boolean(req.body?.isFounder),
        city: typeof req.body?.city === 'string' && req.body.city.trim() ? req.body.city.slice(0, 80) : 'Comunidade Global',
        context: req.body?.context === 'core' ? 'core' : 'social',
        persona,
        lang: typeof req.body?.lang === 'string' ? req.body.lang.slice(0, 12) : 'pt-BR',
        hour: Number.isFinite(rawHour) && rawHour >= 0 && rawHour <= 23 ? rawHour : undefined,
        hasHistory: hasUserHistory,
        iaResponseStyle: req.body?.iaResponseStyle === 'ultraconcise' ? 'ultraconcise' : 'proportional',
      };
      const demandInfo = sousaDemandRouter.classifyDemand(guardedPrompt.sanitizedText);
      const assistantLabel = persona === 'cronos' ? 'Cronos IA' : 'SOUSA IA';

      const sendSovereignBrainFallback = () => {
        const offline = sousaDemandRouter.buildProportionalOfflineReply(
          guardedPrompt.sanitizedText,
          routerOpts
        );
        res.json({
          reply: offline.reply,
          is_publishable: offline.is_publishable,
          demand_level: offline.level,
          demand_intent: offline.intent,
          persona,
          engine: assistantLabel,
          route_layer: 'sovereign-brain',
          disclosure: `${assistantLabel} · Assistente IA`,
        });
      };

      try {
        const safeHistory = history.map((turn) => ({
          role: turn.role,
          text: sousaGuardian0800Guard(turn.text.slice(0, 1500), 0).sanitizedText,
        }));
        const systemInstruction = `${SOUSA_IA_SYSTEM_INSTRUCTION}\n\n${sousaDemandRouter.getProportionalSystemDirective(demandInfo, routerOpts)}`;

        const carouselRes = await runAutonomousAiCarousel({
          prompt: guardedPrompt.sanitizedText,
          history: safeHistory,
          systemInstruction,
        });

        if (!carouselRes || !carouselRes.reply) {
          sendSovereignBrainFallback();
          return;
        }

        const evaluated = sousaDemandRouter.evaluateOnlineResponse(
          guardedPrompt.sanitizedText,
          carouselRes.reply,
          routerOpts
        );

        res.json({
          reply: evaluated.reply,
          is_publishable: evaluated.is_publishable,
          demand_level: evaluated.level,
          demand_intent: evaluated.intent,
          persona,
          engine: assistantLabel,
          route_layer: carouselRes.layer,
          disclosure: `${assistantLabel} · ${carouselRes.providerLabel}`,
        });
      } catch (err) {
        console.error('[SOUSA IA · /api/sousa-ia/chat]', err);
        sendSovereignBrainFallback();
      }
    } catch (outerErr) {
      console.error('[SOUSA IA · /api/sousa-ia/chat:outer]', outerErr);
      res.status(500).json({ error: 'Não foi possível processar o diálogo da SOUSA IA agora.' });
    }
  });

  const sharedStaticMiddleware = express.static(path.resolve(process.cwd(), 'shared'));
  app.use('/shared', (req, res, next) => {
    if (
      req.query.raw !== undefined ||
      req.query.import !== undefined ||
      req.query.url !== undefined ||
      req.query.worker !== undefined
    ) {
      next();
      return;
    }
    sharedStaticMiddleware(req, res, next);
  });

  app.post('/api/sousa-ads/pix-intent', (req, res) => {
    const result = createSousaAdsPixIntent({
      planDays: req.body?.planDays,
      listingId: req.body?.listingId,
      title: req.body?.title,
      advertiserName: req.body?.advertiserName,
    });
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ ok: true, intent: result.intent });
  });

  app.post('/api/sousa-ads/receipt', (req, res) => {
    const result = submitSousaAdsReceipt({
      intentId: req.body?.intentId,
      payerName: req.body?.payerName,
      txRef: req.body?.txRef,
    });
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ ok: true, intent: result.intent });
  });

  registerSousaAdsWebhookRoutes(app);

  app.get('/api/google-dev-bio', async (req, res) => {
    const rawUrl = String(req.query.url || '').trim();
    if (!rawUrl || rawUrl.length > 300) {
      res.status(400).json({ error: 'Informe um link válido do seu perfil Google Developers (g.dev/...).' });
      return;
    }
    const candidate = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
    let parsed: URL;
    try {
      parsed = new URL(candidate);
    } catch {
      res.status(400).json({ error: 'Formato de URL inválido. Exemplo: https://g.dev/seuperfil' });
      return;
    }
    const allowedHosts = new Set(['g.dev', 'www.g.dev', 'developers.google.com']);
    if (parsed.protocol !== 'https:' || !allowedHosts.has(parsed.hostname.toLowerCase())) {
      res.status(400).json({
        error: 'Apenas links oficiais de g.dev ou developers.google.com são permitidos por segurança.',
      });
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    try {
      const response = await fetch(parsed.toString(), {
        method: 'GET',
        redirect: 'follow',
        signal: controller.signal,
        headers: { 'User-Agent': 'SOUSA-Sphere-BioSync/1.0' },
      });
      if (!response.ok) {
        res.status(502).json({
          error: `Perfil Google Developers retornou HTTP ${response.status}. Verifique se o perfil está público ou cole sua bio diretamente no campo abaixo.`,
        });
        return;
      }
      const finalHost = new URL(response.url || parsed.toString()).hostname.toLowerCase();
      if (!allowedHosts.has(finalHost)) {
        res.status(400).json({ error: 'Redirecionamento fora do domínio oficial Google Developers bloqueado.' });
        return;
      }
      const html = (await response.text()).slice(0, 260000);
      const extractMeta = (attr: string) => {
        const re = new RegExp(
          `<meta[^>]+(?:name|property)=["']${attr}["'][^>]+content=["']([^"']{8,400})["'][^>]*>`,
          'i'
        );
        const rev = new RegExp(
          `<meta[^>]+content=["']([^"']{8,400})["'][^>]+(?:name|property)=["']${attr}["'][^>]*>`,
          'i'
        );
        return (re.exec(html)?.[1] || rev.exec(html)?.[1] || '').trim();
      };
      const rawDesc = extractMeta('og:description') || extractMeta('description');
      const cleaned = rawDesc
        .replace(/&amp;/g, '&')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/<[^>]*>/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 240);

      if (!cleaned || /^google developer program|^learn more about google/i.test(cleaned)) {
        res.status(404).json({
          error: 'O link foi acessado, mas a bio pública não estava exposta na página. Copie o texto da sua Área Dev do Google e cole no campo Bio abaixo.',
        });
        return;
      }
      res.json({ bio: cleaned, url: response.url || parsed.toString(), source: 'google-developers' });
    } catch {
      res.status(502).json({
        error: 'Não foi possível conectar ao perfil Google Developers agora. Cole a bio diretamente no campo Bio abaixo e clique em Salvar.',
      });
    } finally {
      clearTimeout(timer);
    }
  });

  if (!IS_PROD) {
    app.get('/api/export/:pkg', (req, res) => {
      const pkg = String(req.params.pkg || '');
      const allowed = new Map<string, { onlyChanged: boolean; downloadName: string; isSha: boolean }>([
        ['sousa-sphere-completo.zip', { onlyChanged: false, downloadName: 'sousa-sphere_completo.zip', isSha: false }],
        ['sousa-sphere-alterados.zip', { onlyChanged: true, downloadName: 'sousa-sphere_alterados.zip', isSha: false }],
        ['sousa-sphere-completo.sha256', { onlyChanged: false, downloadName: 'sousa-sphere_completo.zip.sha256', isSha: true }],
        ['sousa-sphere-alterados.sha256', { onlyChanged: true, downloadName: 'sousa-sphere_alterados.zip.sha256', isSha: true }],
      ]);
      const spec = allowed.get(pkg);
      if (!spec) {
        res.status(404).json({ error: 'Pacote de exportação não encontrado.' });
        return;
      }
      const { zipBuffer, sha256 } = buildExportArchiveInMemory(process.cwd(), spec.onlyChanged);
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Content-SHA256', sha256);
      res.setHeader('Content-Disposition', `attachment; filename="${spec.downloadName}"`);
      if (spec.isSha) {
        const zipFileName = spec.downloadName.replace(/\.sha256$/, '');
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.send(`${sha256}  ${zipFileName}\n`);
        return;
      }
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Length', String(zipBuffer.length));
      res.end(zipBuffer);
    });
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    const MIME_BY_EXT: Record<string, string> = {
      '.js': 'application/javascript; charset=utf-8',
      '.mjs': 'application/javascript; charset=utf-8',
      '.css': 'text/css; charset=utf-8',
      '.html': 'text/html; charset=utf-8',
      '.svg': 'image/svg+xml',
      '.json': 'application/json; charset=utf-8',
      '.webmanifest': 'application/manifest+json; charset=utf-8',
      '.txt': 'text/plain; charset=utf-8',
      '.xml': 'application/xml; charset=utf-8',
    };
    app.use((req, res, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        next();
        return;
      }
      const acceptEnc = String(req.headers['accept-encoding'] || '');
      const encodings: Array<{ enc: 'br' | 'gzip'; ext: '.br' | '.gz' }> = [];
      if (acceptEnc.includes('br')) encodings.push({ enc: 'br', ext: '.br' });
      if (acceptEnc.includes('gzip')) encodings.push({ enc: 'gzip', ext: '.gz' });
      if (encodings.length === 0) {
        next();
        return;
      }
      let reqPath = req.path === '/' ? '/index.html' : req.path;
      try {
        reqPath = decodeURIComponent(reqPath);
      } catch {
        next();
        return;
      }
      const ext = path.extname(reqPath).toLowerCase();
      const mime = MIME_BY_EXT[ext];
      if (!mime) {
        next();
        return;
      }
      const resolved = path.resolve(distDir, `.${reqPath}`);
      if (!resolved.startsWith(distDir + path.sep)) {
        next();
        return;
      }
      for (const item of encodings) {
        const compressedPath = `${resolved}${item.ext}`;
        if (fs.existsSync(compressedPath)) {
          res.setHeader('Content-Encoding', item.enc);
          res.setHeader('Content-Type', mime);
          res.setHeader('Vary', 'Accept-Encoding');
          if (resolved.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else if (ext === '.html') {
            res.setHeader('Cache-Control', 'no-cache');
          }
          res.sendFile(compressedPath);
          return;
        }
      }
      next();
    });
    app.use(
      express.static(distDir, {
        setHeaders(res, filePath) {
          if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else if (/\.(webp|png|jpg|svg|woff2?)$/i.test(filePath)) {
            res.setHeader('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800');
          }
        },
      })
    );
    app.get('*', (req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      const acceptEnc = String(req.headers['accept-encoding'] || '');
      const indexBr = `${indexFile}.br`;
      const indexGz = `${indexFile}.gz`;
      if (acceptEnc.includes('br') && fs.existsSync(indexBr)) {
        res.setHeader('Content-Encoding', 'br');
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.setHeader('Vary', 'Accept-Encoding');
        res.setHeader('Cache-Control', 'no-cache');
        res.sendFile(indexBr);
      } else if (acceptEnc.includes('gzip') && fs.existsSync(indexGz)) {
        res.setHeader('Content-Encoding', 'gzip');
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.setHeader('Vary', 'Accept-Encoding');
        res.setHeader('Cache-Control', 'no-cache');
        res.sendFile(indexGz);
      } else if (fs.existsSync(indexFile)) {
        res.setHeader('Cache-Control', 'no-cache');
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found. Run npm run build first.');
      }
    });
  }

  app.use(
    (
      err: unknown,
      req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      if (res.headersSent) {
        next(err);
        return;
      }
      console.error('[SOUSA SPHERE · Wolverine Server Recovery]', err);
      if (req.path.startsWith('/api/')) {
        res.status(500).json({
          error: 'Recuperação automática Wolverine acionada no servidor. Tente novamente em instantes.',
        });
        return;
      }
      res.status(500).send('Erro temporário recuperado automaticamente.');
    }
  );

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SOUSA Sphere server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
