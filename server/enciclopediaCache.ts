import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';

const requireCjs = createRequire(import.meta.url);

export interface CronosSuggestion {
  show: boolean;
  title: string;
  badge: string;
  url: string;
  reason: string;
}

const STOPWORDS = new Set([
  'o', 'a', 'os', 'as', 'de', 'da', 'do', 'das', 'dos', 'em', 'no', 'na', 'nos', 'nas',
  'um', 'uma', 'para', 'por', 'com', 'sem', 'sobre', 'que', 'quem', 'qual', 'quais',
  'como', 'onde', 'quando', 'porque', 'foi', 'sao', 'ser', 'esta', 'este', 'essa', 'esse',
  'me', 'explique', 'fale', 'conte', 'diga', 'quero', 'saber', 'the', 'of', 'and', 'in', 'to',
]);

export function normalizeForGuardian(text: string): string {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function detectCronos1926To2026Suggestion(query: string, summary = ''): CronosSuggestion | null {
  const combined = normalizeForGuardian(`${query} ${summary}`);
  const yearMatch = combined.match(/\b(192[6-9]|19[3-9]\d|20[01]\d|202[0-6])\b/);
  const topicMatch =
    /\b(historia|historico|seculo\s*xx|seculo\s*20|anos\s*[2-9]0|decada\s*de|musica|musical|radio|radios|cultura|cultural|cinema|jazz|rock|samba|bossa\s*nova|mpb|forro|tecnobrega|carimbo|guerra\s*mundial|guerra\s*fria|independencia|revolucao|patrimonio|cronos|efemeride|memorias)\b/i.test(
      combined
    );
  if (!yearMatch && !topicMatch) return null;
  const detail = yearMatch
    ? `Sua pesquisa menciona o período de ${yearMatch[1]}, presente no acervo 1926–2026.`
    : 'Este tema de história, cultura ou música dialoga diretamente com o acervo 1926–2026.';
  return {
    show: true,
    title: 'Portal Sousa 20 Cronos',
    badge: '100 Anos de História & Rádios Globais (1926–2026)',
    url: 'https://www.sousa20cronos.com.br',
    reason: `${detail} Explore a linha do tempo histórica e as rádios globais ao vivo.`,
  };
}

export function extractSemanticTokens(text: string): string[] {
  return Array.from(
    new Set(
      normalizeForGuardian(text)
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length >= 3 && !STOPWORDS.has(w))
    )
  ).slice(0, 16);
}

function jaccardScore(a: string[], b: string[]): number {
  if (!a.length || !b.length) return 0;
  const setB = new Set(b);
  let inter = 0;
  for (const t of a) if (setB.has(t)) inter += 1;
  return inter / (a.length + b.length - inter);
}

interface SqliteStatement {
  get: (...params: unknown[]) => Record<string, unknown> | undefined;
  all: (...params: unknown[]) => Array<Record<string, unknown>>;
  run: (...params: unknown[]) => unknown;
}
interface SqliteDb {
  exec: (sql: string) => void;
  prepare: (sql: string) => SqliteStatement;
}

let sqliteDb: SqliteDb | null = null;
const memoryCache = new Map<string, { tokens: string[]; exp: number; payload: Record<string, unknown> }>();

function getSemanticCacheDb(): SqliteDb | null {
  if (sqliteDb) return sqliteDb;
  try {
    const baseDir = path.resolve(process.cwd(), '.sousa_checkpoints');
    fs.mkdirSync(baseDir, { recursive: true });
    const dbFile = path.resolve(baseDir, 'enciclopedia_cache.sqlite');
    if (!dbFile.startsWith(baseDir + path.sep)) return null;
    const mod = requireCjs('node:sqlite') as { DatabaseSync: new (file: string) => SqliteDb };
    const db = new mod.DatabaseSync(dbFile);
    db.exec(
      'CREATE TABLE IF NOT EXISTS semantic_cache (query_hash TEXT PRIMARY KEY, norm_query TEXT NOT NULL, tokens_json TEXT NOT NULL, area TEXT NOT NULL, payload_json TEXT NOT NULL, hits INTEGER NOT NULL DEFAULT 1, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL)'
    );
    sqliteDb = db;
    return db;
  } catch {
    return null;
  }
}

export function lookupSemanticCache<T extends Record<string, unknown>>(cleanQuery: string): T | null {
  const now = Date.now();
  const norm = normalizeForGuardian(cleanQuery);
  const hash = crypto.createHash('sha256').update(norm, 'utf8').digest('hex');
  const queryTokens = extractSemanticTokens(cleanQuery);
  const db = getSemanticCacheDb();

  if (db) {
    try {
      const exact = db
        .prepare('SELECT payload_json FROM semantic_cache WHERE query_hash = ? AND expires_at > ?')
        .get(hash, now);
      if (exact && typeof exact.payload_json === 'string') {
        db.prepare('UPDATE semantic_cache SET hits = hits + 1 WHERE query_hash = ?').run(hash);
        return {
          ...(JSON.parse(exact.payload_json) as T),
          cacheHit: true,
          provider: 'Cache Semântico Local (SQLite · Regra 0800)',
        };
      }
      if (queryTokens.length >= 2) {
        const rows = db
          .prepare('SELECT query_hash, tokens_json, payload_json FROM semantic_cache WHERE expires_at > ? ORDER BY hits DESC LIMIT 80')
          .all(now);
        let bestScore = 0;
        let bestRow: Record<string, unknown> | null = null;
        for (const row of rows) {
          const score = jaccardScore(queryTokens, JSON.parse(String(row.tokens_json || '[]')) as string[]);
          if (score > bestScore) {
            bestScore = score;
            bestRow = row;
          }
        }
        if (bestRow && bestScore >= 0.55 && typeof bestRow.payload_json === 'string') {
          db.prepare('UPDATE semantic_cache SET hits = hits + 1 WHERE query_hash = ?').run(String(bestRow.query_hash));
          return {
            ...(JSON.parse(bestRow.payload_json) as T),
            cacheHit: true,
            provider: 'Cache Semântico Local (SQLite · Regra 0800)',
          };
        }
      }
    } catch {
      // fallback below
    }
  }

  const mem = memoryCache.get(hash);
  if (mem && mem.exp > now) {
    return { ...(mem.payload as T), cacheHit: true, provider: 'Cache Semântico Local (Memória · Regra 0800)' };
  }
  return null;
}

export function storeSemanticCache(cleanQuery: string, area: string, payload: Record<string, unknown>) {
  const now = Date.now();
  const expiresAt = now + 24 * 60 * 60_000;
  const norm = normalizeForGuardian(cleanQuery);
  const hash = crypto.createHash('sha256').update(norm, 'utf8').digest('hex');
  const tokens = extractSemanticTokens(cleanQuery);
  memoryCache.set(hash, { tokens, exp: expiresAt, payload });

  const db = getSemanticCacheDb();
  if (db) {
    try {
      db.prepare(
        'INSERT OR REPLACE INTO semantic_cache (query_hash, norm_query, tokens_json, area, payload_json, hits, created_at, expires_at) VALUES (?, ?, ?, ?, ?, 1, ?, ?)'
      ).run(hash, norm, JSON.stringify(tokens), area, JSON.stringify(payload), now, expiresAt);
    } catch {
      // memory cache active
    }
  }
}
