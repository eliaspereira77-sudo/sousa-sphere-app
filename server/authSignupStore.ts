import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';

const requireCjs = createRequire(import.meta.url);

export const SOUSA_LEGAL_VERSION = '1.0-US-BR-2026';
export const RESEND_COOLDOWN_SECONDS = 60;
export const TOKEN_TTL_MS = 15 * 60 * 1000;
export const OTP_TTL_MS = 10 * 60 * 1000;

export interface PendingAccountRecord {
  id: string;
  fullName: string;
  email: string;
  phoneE164: string;
  whatsappE164: string;
  sameWhatsapp: boolean;
  birthDateIso: string;
  ageAtSignup: number;
  passwordSalt: string;
  passwordHash: string;
  city: string;
  recoveryEmail?: string;
  telegram?: string;
  gender?: 'feminino' | 'masculino' | 'personalizado';
  profileMode: 'hybrid' | 'human' | 'ai';
  termosAceitos: boolean;
  versaoTermos: string;
  dataAceiteUtc: string;
  verified: boolean;
  verifiedAtUtc: string | null;
  verifiedChannel: 'email' | 'whatsapp' | 'sms' | null;
  emailTokenHash: string;
  emailTokenExpiresAt: number;
  whatsappTokenHash: string;
  whatsappTokenExpiresAt: number;
  otpSalt: string;
  otpHash: string;
  otpChannel: 'whatsapp' | 'sms';
  otpExpiresAt: number;
  otpAttempts: number;
  lastDispatchAt: number;
  createdAtUtc: string;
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

let accountsDb: SqliteDb | null = null;
const memoryAccounts = new Map<string, PendingAccountRecord>();

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

export function timingSafeHashEquals(hexA: string, hexB: string): boolean {
  if (!hexA || !hexB || hexA.length !== hexB.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(hexA, 'hex'), Buffer.from(hexB, 'hex'));
  } catch {
    return false;
  }
}

export function hashPasswordScrypt(password: string): { salt: string; hash: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash };
}

export function generateActivationToken(): { raw: string; hash: string } {
  const raw = crypto.randomBytes(32).toString('hex');
  return { raw, hash: sha256Hex(raw) };
}

export function generateSixDigitOtp(): { code: string; salt: string; hash: string } {
  const code = String(crypto.randomInt(100000, 1000000));
  const salt = crypto.randomBytes(12).toString('hex');
  return { code, salt, hash: sha256Hex(`${salt}:${code}`) };
}

export function normalizeEmail(raw: unknown): string {
  return String(raw || '').trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 150;
}

const NON_NAME_RE = /[\d\s\-_.,!?;:'"()@#$%^&*+=~`|\\/<>\[\]{}]/g;

export function isValidFullName(raw: string): boolean {
  const trimmed = raw.trim();
  const words = trimmed.split(/\s+/).filter((w) => w.replace(NON_NAME_RE, '').length >= 1);
  return words.length >= 2 && trimmed.replace(NON_NAME_RE, '').length >= 2 && trimmed.length <= 100;
}

export function normalizePhoneE164(raw: unknown, defaultDdi = '55'): string {
  const trimmed = String(raw || '').trim();
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return '';
  if (trimmed.startsWith('+') && digits.length >= 8 && digits.length <= 15) {
    return `+${digits}`;
  }
  if (digits.length === 10 || digits.length === 11) {
    return `+${defaultDdi}${digits}`;
  }
  if (digits.length >= 12 && digits.length <= 15) {
    return `+${digits}`;
  }
  return '';
}

export function validateBirthDateGuardian(iso: string): { valid: boolean; age: number; reason: string } {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || '').trim());
  if (!m) return { valid: false, age: -1, reason: 'Informe uma data de nascimento válida (AAAA-MM-DD).' };
  const year = Number(m[1]);
  const month = Number(m[2]) - 1;
  const day = Number(m[3]);
  const birth = new Date(year, month, day);
  if (birth.getFullYear() !== year || birth.getMonth() !== month || birth.getDate() !== day) {
    return { valid: false, age: -1, reason: 'Data inexistente no calendário.' };
  }
  const today = new Date();
  let age = today.getFullYear() - year;
  const dm = today.getMonth() - month;
  if (dm < 0 || (dm === 0 && today.getDate() < day)) age--;
  if (age < 13) {
    return {
      valid: false,
      age,
      reason: 'Bloqueio SOUSA_GUARDIAN (ECA / Lei 15.211/2025 e LGPD): cadastro permitido apenas para 13 anos completos ou mais.',
    };
  }
  if (age > 120) {
    return { valid: false, age, reason: 'Idade fora da faixa válida (13 a 120 anos).' };
  }
  return { valid: true, age, reason: 'Elegibilidade 13+ validada (ECA & LGPD).' };
}

export function validatePasswordStrength(password: string): { valid: boolean; reason: string } {
  if (password.length < 8) return { valid: false, reason: 'A senha precisa ter no mínimo 8 caracteres.' };
  if (!/[^\d\s]/.test(password) || !/\d/.test(password)) {
    return { valid: false, reason: 'Inclua ao menos 1 letra/símbolo e 1 número na senha.' };
  }
  return { valid: true, reason: 'Senha segura.' };
}

export function maskEmail(email: string): string {
  const [user, dom] = email.split('@');
  if (!user || !dom) return email;
  const keep = user.slice(0, Math.min(2, user.length));
  return `${keep}***@${dom}`;
}

export function maskPhone(e164: string): string {
  const clean = e164.replace(/[^\d+]/g, '');
  if (clean.length < 6) return clean;
  return `${clean.slice(0, 5)}••••${clean.slice(-4)}`;
}

function getAccountsDb(): SqliteDb | null {
  if (accountsDb) return accountsDb;
  try {
    const baseDir = path.resolve(process.cwd(), '.sousa_checkpoints');
    fs.mkdirSync(baseDir, { recursive: true });
    const dbFile = path.resolve(baseDir, 'sousa_accounts.sqlite');
    if (!dbFile.startsWith(baseDir + path.sep)) return null;
    const mod = requireCjs('node:sqlite') as { DatabaseSync: new (file: string) => SqliteDb };
    const db = new mod.DatabaseSync(dbFile);
    db.exec(
      'CREATE TABLE IF NOT EXISTS accounts (id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, verified INTEGER NOT NULL DEFAULT 0, payload_json TEXT NOT NULL, updated_at INTEGER NOT NULL)'
    );
    accountsDb = db;
    return db;
  } catch {
    return null;
  }
}

export function findAccountByEmail(email: string): PendingAccountRecord | null {
  const norm = normalizeEmail(email);
  const db = getAccountsDb();
  if (db) {
    try {
      const row = db.prepare('SELECT payload_json FROM accounts WHERE email = ?').get(norm);
      if (row && typeof row.payload_json === 'string') {
        return JSON.parse(row.payload_json) as PendingAccountRecord;
      }
    } catch {
      // fallback to memory
    }
  }
  for (const acc of memoryAccounts.values()) {
    if (acc.email === norm) return acc;
  }
  return null;
}

export function findAccountById(id: string): PendingAccountRecord | null {
  const db = getAccountsDb();
  if (db) {
    try {
      const row = db.prepare('SELECT payload_json FROM accounts WHERE id = ?').get(id);
      if (row && typeof row.payload_json === 'string') {
        return JSON.parse(row.payload_json) as PendingAccountRecord;
      }
    } catch {
      // fallback
    }
  }
  return memoryAccounts.get(id) || null;
}

export function findAccountByTokenHash(tokenHash: string): { account: PendingAccountRecord; channel: 'email' | 'whatsapp' } | null {
  const db = getAccountsDb();
  const list: PendingAccountRecord[] = [];
  if (db) {
    try {
      const rows = db.prepare('SELECT payload_json FROM accounts ORDER BY updated_at DESC LIMIT 200').all();
      for (const r of rows) {
        if (typeof r.payload_json === 'string') list.push(JSON.parse(r.payload_json) as PendingAccountRecord);
      }
    } catch {
      // fallback
    }
  }
  for (const mem of memoryAccounts.values()) {
    if (!list.some((a) => a.id === mem.id)) list.push(mem);
  }
  for (const acc of list) {
    if (timingSafeHashEquals(acc.emailTokenHash, tokenHash)) return { account: acc, channel: 'email' };
    if (timingSafeHashEquals(acc.whatsappTokenHash, tokenHash)) return { account: acc, channel: 'whatsapp' };
  }
  return null;
}

export function saveAccountRecord(record: PendingAccountRecord): void {
  memoryAccounts.set(record.id, record);
  const db = getAccountsDb();
  if (db) {
    try {
      db.prepare(
        'INSERT OR REPLACE INTO accounts (id, email, verified, payload_json, updated_at) VALUES (?, ?, ?, ?, ?)'
      ).run(record.id, record.email, record.verified ? 1 : 0, JSON.stringify(record), Date.now());
    } catch {
      // memory mirror remains active
    }
  }
}
