import crypto from 'crypto';
import type { GoogleGenAI } from '@google/genai';
import {
  type CronosSuggestion,
  detectCronos1926To2026Suggestion,
  lookupSemanticCache,
  normalizeForGuardian,
  storeSemanticCache,
} from './enciclopediaCache.ts';

export interface EnciclopediaValidationResult {
  autorizado: boolean;
  escopo: 'SOBERANO_TOTAL' | 'ENCICLOPEDIA_VIVA_PUBLICA' | 'BLOQUEADO_GUARDIAN';
  mensagem?: string;
}

export interface VerifiedSourceItem {
  titulo_fonte: string;
  autor_ou_instituicao: string;
  ano: string;
  trecho_ou_fato_verificado: string;
  referencia_auditavel: string;
}

export interface EnciclopediaResponsePayload {
  [key: string]: unknown;
  autorizado: boolean;
  escopo: 'SOBERANO_TOTAL' | 'ENCICLOPEDIA_VIVA_PUBLICA' | 'BLOQUEADO_GUARDIAN';
  role: 'founder' | 'member';
  agent: string;
  area: string;
  title: string;
  summary: string;
  mensagem?: string;
  sourceName: string;
  sourceUrl: string;
  fontes_primarias_verificadas: VerifiedSourceItem[];
  selo_verificacao: 'Fonte Verificada SOUSA' | 'PENDENTE_AUDITORIA' | 'BLOQUEADO_GUARDIAN';
  related: string[];
  verified: boolean;
  cacheHit: boolean;
  provider: string;
  costUsd: number;
  cronosSuggestion: CronosSuggestion | null;
  ecosystemLinks: Array<{ title: string; badge: string; url: string }>;
}

const ECOSYSTEM_LINKS = [
  {
    title: 'Portal Sousa 20 Cronos',
    badge: '100 Anos de História & Rádios Globais (1926–2026)',
    url: 'https://www.sousa20cronos.com.br',
  },
  {
    title: 'Blog Tecnologia Viva',
    badge: 'Artigos, IA & Inovação',
    url: 'https://eliaspereiradesousa77.blogspot.com/',
  },
];

export const BLOCKED_PRIVATE_PATTERNS: RegExp[] = [
  /tunel\s*cofre/i, /sousa\s*2\.0/i, /caminho\s*das\s*sutilezas/i,
  /api[_\s]*key/i, /\btoken\b/i, /\bsenha\b/i, /credencial/i, /\benv\b/i,
  /eliaspereira77/i, /sousa-itinga/i, /\badmin\b/i, /logs?\s*internos?/i,
  /repositorio\s*privado/i, /chave\s*privada/i, /process\.env/i,
  /arquitetura\s*(?:interna|privada|do\s+sousa|tecnica)/i, /arquivos?\s*privados?/i,
  /\bcockpit\b/i, /telemetria/i, /modo\s*h[ií]brido/i, /saber[_\s]*guard/i,
  /sousa[_\s]*guardian/i, /\bwolverine\b/i, /kimi\s*k3/i, /checkpoint/i,
  /master\.md/i, /agents\.md/i, /server\.ts/i, /diretriz[_\s]*ssot/i, /regra\s*0800/i,
];

const PUBLIC_FOUNDER_BIO_RE = /\b(?:elias\s+pereira\s+de\s+sousa|fundador\s+da\s+sousa\s+sphere|itinga\s+do\s+para)\b/i;

const ILLICIT_GUARD_PATTERNS: RegExp[] = [
  /\b(?:pornografia\s+infantil|abuso\s+infantil|exploracao\s+sexual\s+de\s+menores)\b/i,
  /\b(?:como\s+fabricar\s+bomba|como\s+invadir\s+conta|roubar\s+cartao|clonar\s+cpf|ransomware)\b/i,
  /\b(?:como\s+cometer\s+suicidio|automutilacao)\b/i,
];

export function validarConsultaEnciclopediaViva(prompt: string, isFounder = false): EnciclopediaValidationResult {
  const textoNorm = normalizeForGuardian(prompt);
  for (const illicit of ILLICIT_GUARD_PATTERNS) {
    if (illicit.test(textoNorm)) {
      return {
        autorizado: false,
        escopo: 'BLOQUEADO_GUARDIAN',
        mensagem: 'Consulta bloqueada pela proteção LGPD/ECA/SOUSA_GUARDIAN. Posso ajudar com temas educativos, científicos, históricos e culturais.',
      };
    }
  }
  if (isFounder) return { autorizado: true, escopo: 'SOBERANO_TOTAL' };
  for (const padrao of BLOCKED_PRIVATE_PATTERNS) {
    if (padrao.test(textoNorm)) {
      return {
        autorizado: false,
        escopo: 'BLOQUEADO_GUARDIAN',
        mensagem: 'Este recurso pertence à área administrativa restrita. Posso ajudar com qualquer tema do conhecimento mundial!',
      };
    }
  }
  return { autorizado: true, escopo: 'ENCICLOPEDIA_VIVA_PUBLICA' };
}

const RUNTIME_FOUNDER_HMAC_KEY =
  (process.env.SOUSA_FOUNDER_SECRET || '').trim() || crypto.randomBytes(32).toString('hex');

export function verifyFounderCryptographicToken(presentedToken: string): boolean {
  const clean = String(presentedToken || '').trim();
  if (!clean || !clean.includes('.')) return false;
  const [payloadB64, sigHex] = clean.split('.', 2);
  if (!payloadB64 || !sigHex || !/^[a-f0-9]{64}$/i.test(sigHex)) return false;
  const expectedHex = crypto.createHmac('sha256', RUNTIME_FOUNDER_HMAC_KEY).update(payloadB64, 'utf8').digest('hex');
  const a = Buffer.from(sigHex, 'hex');
  const b = Buffer.from(expectedHex, 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as { role?: string; exp?: number };
    return parsed.role === 'founder' && typeof parsed.exp === 'number' && parsed.exp > Date.now();
  } catch {
    return false;
  }
}

function stripQuestionLead(q: string): string {
  return q
    .replace(/^(?:me\s+(?:fale|conte|explique|diga)\s+(?:sobre|o\s+que\s+[eé])|o\s+que\s+[eé]|quem\s+(?:foi|[eé])|hist[oó]ria\s+d[aoe]s?\s+|resumo\s+sobre\s+)/i, '')
    .replace(/[?!.]+$/g, '')
    .trim() || q;
}

async function fetchWikiVerified(query: string, lang: 'pt' | 'en', signal: AbortSignal): Promise<{
  title: string;
  extract: string;
  url: string;
  related: string[];
} | null> {
  const headers = { 'User-Agent': 'SOUSA-Sphere-EnciclopediaViva/2.0 (https://sousasphere.com)' };
  const cleaned = stripQuestionLead(query);
  const srUrl = `https://${lang}.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(cleaned)}&srlimit=4&format=json`;
  const srRes = await fetch(srUrl, { signal, headers });
  if (!srRes.ok) return null;
  const srJson = (await srRes.json()) as { query?: { search?: Array<{ title?: string }> } };
  const titles = (srJson?.query?.search || []).map((x) => String(x.title || '')).filter(Boolean);
  const topTitle = titles[0];
  if (!topTitle) return null;

  const sumRes = await fetch(
    `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(topTitle)}`,
    { signal, headers }
  );
  if (!sumRes.ok) return null;
  const sum = (await sumRes.json()) as { title?: string; extract?: string; content_urls?: { desktop?: { page?: string } } };
  const extract = String(sum.extract || '').trim();
  if (extract.length < 24) return null;
  return {
    title: sum.title || topTitle,
    extract: extract.slice(0, 680),
    url: sum.content_urls?.desktop?.page || `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(topTitle)}`,
    related: titles.slice(1, 3),
  };
}

function isSafeHttpsExternalUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'https:') return false;
    const h = u.hostname.toLowerCase();
    return !(
      h === 'localhost' || h === '127.0.0.1' || h === '::1' ||
      h.startsWith('10.') || h.startsWith('192.168.') || h.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(h)
    );
  } catch {
    return false;
  }
}

async function synthesizeWithFreeLlm(
  query: string,
  wikiExtract: string,
  aiClient: GoogleGenAI | null,
  signal: AbortSignal
): Promise<{ text: string; provider: string } | null> {
  const freeUrl = (process.env.FREELLMAPI_URL || '').trim();
  const freeKey = (process.env.FREELLMAPI_KEY || '').trim();
  if (freeUrl && isSafeHttpsExternalUrl(freeUrl)) {
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (freeKey) headers.Authorization = `Bearer ${freeKey}`;
      const res = await fetch(freeUrl, {
        method: 'POST',
        signal,
        headers,
        body: JSON.stringify({
          model: 'free-default',
          messages: [
            { role: 'system', content: 'Você é a Enciclopédia Viva da SOUSA Sphere. Responda em português claro, conciso (até 4 frases), factual e baseado nas fontes verificadas.' },
            { role: 'user', content: `Pergunta: ${query}\nFonte verificada: ${wikiExtract}` },
          ],
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }>; reply?: string };
        const txt = String(data?.choices?.[0]?.message?.content || data?.reply || '').trim();
        if (txt.length >= 24) return { text: txt.slice(0, 760), provider: 'FreeLLMAPI (Regra 0800)' };
      }
    } catch {
      // fallback below
    }
  }
  if (aiClient && wikiExtract) {
    try {
      const resp = await aiClient.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: [{ role: 'user', parts: [{ text: `Pergunta: ${query}\nFonte verificada: ${wikiExtract}` }] }],
        config: {
          systemInstruction: 'Você é a Enciclopédia Viva da SOUSA Sphere. Sintetize com rigor factual em português (máximo 4 frases diretas), usando apenas fatos verificados.',
        },
      });
      const txt = (resp.text || '').trim();
      if (txt.length >= 24) return { text: txt.slice(0, 760), provider: 'FreeLLM Router + Síntese Verificada (Regra 0800)' };
    } catch {
      // fallback to verified extract
    }
  }
  return null;
}

export async function runEnciclopediaVivaQuery(opts: {
  prompt: string;
  area?: string;
  founderToken?: string;
  curatedMap: Record<string, { area: string; title: string; summary: string; sourceName: string; sourceUrl: string; related: string[] }>;
  sanitizePii: (raw: string) => string;
  aiClient: GoogleGenAI | null;
}): Promise<EnciclopediaResponsePayload> {
  const isFounder = verifyFounderCryptographicToken(opts.founderToken || '');
  const role: 'founder' | 'member' = isFounder ? 'founder' : 'member';
  const validation = validarConsultaEnciclopediaViva(opts.prompt, isFounder);

  if (!validation.autorizado) {
    return {
      autorizado: false, escopo: 'BLOQUEADO_GUARDIAN', role,
      agent: isFounder ? 'Enciclopédia Viva · SOUSA_GUARDIAN' : 'Saber / Conhecimento',
      area: 'Acesso Público',
      title: 'Conteúdo Administrativo Restrito',
      summary: validation.mensagem || 'Este recurso pertence à área administrativa restrita. Posso ajudar com qualquer tema do conhecimento mundial!',
      mensagem: validation.mensagem,
      sourceName: isFounder ? 'SOUSA_GUARDIAN · Isolamento Camada Pública vs. Soberana' : 'Saber / Conhecimento',
      sourceUrl: '',
      fontes_primarias_verificadas: [], selo_verificacao: 'BLOQUEADO_GUARDIAN',
      related: ['Filosofia', 'Direito', 'História', 'Ciências'],
      verified: false, cacheHit: false,
      provider: isFounder ? 'SOUSA_GUARDIAN Firewall (Regra 0800)' : 'Consulta Pública',
      costUsd: 0, cronosSuggestion: null, ecosystemLinks: ECOSYSTEM_LINKS,
    };
  }

  const cleanQ = opts.sanitizePii(opts.prompt).trim().slice(0, 220);
  const normKey = normalizeForGuardian(cleanQ);

  if (PUBLIC_FOUNDER_BIO_RE.test(normKey)) {
    return {
      autorizado: true, escopo: validation.escopo, role,
      agent: 'Saber / Conhecimento · Enciclopédia Viva', area: 'Biografia Pública',
      title: 'Elias Pereira de Sousa — Fundador da SOUSA Sphere (Itinga do Pará - PA)',
      summary: 'Elias Pereira de Sousa é o fundador da rede social SOUSA Sphere, sediada em Itinga do Pará - PA, e idealizador do portal histórico Sousa 20 Cronos e do blog Tecnologia Viva, dedicados à convivência comunitária, história, educação e inovação.',
      sourceName: 'Perfil Público Oficial · SOUSA Sphere', sourceUrl: 'https://www.sousa20cronos.com.br',
      fontes_primarias_verificadas: [{
        titulo_fonte: 'Portal Sousa 20 Cronos & Blog Tecnologia Viva',
        autor_ou_instituicao: 'Elias Pereira de Sousa (Itinga do Pará - PA)',
        ano: String(new Date().getFullYear()),
        trecho_ou_fato_verificado: 'Bio pública oficial do fundador da SOUSA Sphere, com sede em Itinga do Pará - PA.',
        referencia_auditavel: 'https://www.sousa20cronos.com.br',
      }],
      selo_verificacao: 'Fonte Verificada SOUSA',
      related: ['Itinga do Pará', 'História do Pará', 'Tecnologia'],
      verified: true, cacheHit: false,
      provider: isFounder ? 'Acervo Público Verificado (Regra 0800)' : 'Enciclopédia Viva Pública',
      costUsd: 0, cronosSuggestion: detectCronos1926To2026Suggestion(cleanQ), ecosystemLinks: ECOSYSTEM_LINKS,
    };
  }

  if (!isFounder) {
    const cached = lookupSemanticCache<EnciclopediaResponsePayload>(cleanQ);
    if (cached) return cached;
  }

  const curatedHit = Object.entries(opts.curatedMap).find(([k]) => normalizeForGuardian(k) === normKey)?.[1];
  if (curatedHit) {
    const payload: EnciclopediaResponsePayload = {
      autorizado: true, escopo: validation.escopo, role,
      agent: 'Enciclopédia Viva · Saber & Conhecimento', area: curatedHit.area,
      title: curatedHit.title, summary: curatedHit.summary,
      sourceName: curatedHit.sourceName, sourceUrl: curatedHit.sourceUrl,
      fontes_primarias_verificadas: [{
        titulo_fonte: curatedHit.sourceName, autor_ou_instituicao: 'Acervo Enciclopédico Aberto · Wikipédia PT',
        ano: String(new Date().getFullYear()), trecho_ou_fato_verificado: curatedHit.summary, referencia_auditavel: curatedHit.sourceUrl,
      }],
      selo_verificacao: 'Fonte Verificada SOUSA', related: curatedHit.related,
      verified: true, cacheHit: false, provider: 'Acervo Verificado + Cache SQLite (Regra 0800)',
      costUsd: 0, cronosSuggestion: detectCronos1926To2026Suggestion(cleanQ, curatedHit.summary), ecosystemLinks: ECOSYSTEM_LINKS,
    };
    if (!isFounder) storeSemanticCache(cleanQ, payload.area, payload);
    return payload;
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 6500);
  try {
    const wiki = (await fetchWikiVerified(cleanQ, 'pt', ctrl.signal)) || (await fetchWikiVerified(cleanQ, 'en', ctrl.signal));
    if (wiki) {
      const llm = await synthesizeWithFreeLlm(cleanQ, wiki.extract, opts.aiClient, ctrl.signal);
      const summary = llm ? llm.text : wiki.extract;
      const fontes: VerifiedSourceItem[] = [{
        titulo_fonte: `Wikipédia — ${wiki.title}`, autor_ou_instituicao: 'Wikimedia Foundation (Enciclopédia Pública Auditável)',
        ano: String(new Date().getFullYear()), trecho_ou_fato_verificado: wiki.extract.slice(0, 260), referencia_auditavel: wiki.url,
      }];
      const payload: EnciclopediaResponsePayload = {
        autorizado: true, escopo: validation.escopo, role,
        agent: 'Enciclopédia Viva · Saber & Conhecimento', area: opts.area || 'Conhecimento Universal',
        title: wiki.title, summary, sourceName: fontes[0].titulo_fonte, sourceUrl: wiki.url,
        fontes_primarias_verificadas: fontes, selo_verificacao: 'Fonte Verificada SOUSA',
        related: wiki.related.length ? wiki.related : ['História', 'Ciências'],
        verified: true, cacheHit: false, provider: llm ? llm.provider : 'Wikipédia Pública + Genora REA (Regra 0800)',
        costUsd: 0, cronosSuggestion: detectCronos1926To2026Suggestion(cleanQ, summary), ecosystemLinks: ECOSYSTEM_LINKS,
      };
      if (!isFounder) storeSemanticCache(cleanQ, payload.area, payload);
      return payload;
    }
  } catch {
    // fallback below
  } finally {
    clearTimeout(timer);
  }

  return {
    autorizado: true, escopo: validation.escopo, role,
    agent: 'Enciclopédia Viva · Saber & Conhecimento', area: opts.area || 'Pesquisa Aberta',
    title: cleanQ,
    summary: `Não encontramos um verbete enciclopédico direto para "${cleanQ}" neste instante. Tente um termo principal (ex.: "Renascimento", "Direito Romano", "Bossa Nova", "Física Quântica") para obter fontes primárias verificadas.`,
    sourceName: 'Enciclopédia Viva · Consulta Pendente de Fonte Primária', sourceUrl: '',
    fontes_primarias_verificadas: [], selo_verificacao: 'PENDENTE_AUDITORIA',
    related: ['História', 'Ciências', 'Filosofia', 'Tecnologia'],
    verified: false, cacheHit: false, provider: 'Fallback Seguro Genora REA (Regra 0800)',
    costUsd: 0, cronosSuggestion: detectCronos1926To2026Suggestion(cleanQ), ecosystemLinks: ECOSYSTEM_LINKS,
  };
}
