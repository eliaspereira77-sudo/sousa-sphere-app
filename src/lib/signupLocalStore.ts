import { safeLocalGet, safeLocalRemove, safeLocalSet } from './safeStorage';

export const SOUSA_PROFILES_KEY = 'sousa_sphere_perfis';
export const SOUSA_CURRENT_USER_KEY = 'sousa_sphere_usuario_atual';

export interface LocalSignupInput {
  fullName: string;
  email: string;
  recoveryEmail?: string;
  phone: string;
  whatsapp: string;
  sameWhatsapp: boolean;
  birthDateIso: string;
  age: number;
  password: string;
  gender?: string;
  city: string;
  profileMode: 'hybrid' | 'human' | 'ai';
  versao_termos: string;
  data_aceite_utc: string;
}

export interface LocalPublicProfile {
  id: string;
  fullName: string;
  username: string;
  email: string;
  recoveryEmail: string;
  phone: string;
  whatsapp: string;
  sameWhatsapp: boolean;
  birthDateIso: string;
  age: number;
  gender: string;
  city: string;
  profileMode: 'hybrid' | 'human' | 'ai';
  termos_aceitos: true;
  versao_termos: string;
  data_aceite_utc: string;
  createdAt: string;
  updatedAt: string;
  source: 'localStorage';
}

interface StoredProfileRecord extends LocalPublicProfile {
  passwordAlgo?: 'SHA-256-salted';
  passwordSalt?: string;
  passwordHash?: string;
}

function toHex(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

function createSaltHex(): string {
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
    return toHex(bytes.buffer);
  }
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

async function computeSaltedDigest(password: string, salt: string): Promise<string | null> {
  if (!password || !salt || typeof crypto === 'undefined' || !crypto.subtle || typeof TextEncoder === 'undefined') {
    return null;
  }
  try {
    const encoded = new TextEncoder().encode(`${salt}:${password}`);
    const digest = await crypto.subtle.digest('SHA-256', encoded);
    return toHex(digest);
  } catch {
    return null;
  }
}

async function hashPasswordSalted(
  password: string
): Promise<{ passwordAlgo: 'SHA-256-salted'; passwordSalt: string; passwordHash: string } | null> {
  const salt = createSaltHex();
  const hash = await computeSaltedDigest(password, salt);
  if (!hash) return null;
  return { passwordAlgo: 'SHA-256-salted', passwordSalt: salt, passwordHash: hash };
}

function safeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length || a.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function stripPasswordMeta(record: StoredProfileRecord): LocalPublicProfile {
  const publicCopy: StoredProfileRecord = { ...record };
  delete publicCopy.passwordAlgo;
  delete publicCopy.passwordSalt;
  delete publicCopy.passwordHash;
  return publicCopy;
}

function buildUsername(fullName: string): string {
  const slug = fullName
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 18);
  return `@${slug.length >= 2 ? slug : `membro${String(Date.now()).slice(-4)}`}`;
}

export function readLocalSignupProfiles(): StoredProfileRecord[] {
  try {
    const parsed = JSON.parse(safeLocalGet(SOUSA_PROFILES_KEY, '[]'));
    return Array.isArray(parsed) ? (parsed as StoredProfileRecord[]) : [];
  } catch {
    return [];
  }
}

export function readCurrentLocalUser(): LocalPublicProfile | null {
  try {
    const raw = safeLocalGet(SOUSA_CURRENT_USER_KEY, '');
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredProfileRecord | null;
    if (!parsed || typeof parsed !== 'object' || !parsed.fullName) return null;
    return stripPasswordMeta(parsed);
  } catch {
    return null;
  }
}

export function setCurrentLocalUser(profile: LocalPublicProfile): void {
  safeLocalSet(SOUSA_CURRENT_USER_KEY, JSON.stringify(stripPasswordMeta(profile)));
}

export function clearCurrentLocalUser(): void {
  safeLocalRemove(SOUSA_CURRENT_USER_KEY);
}

export async function saveSignupProfileLocally(
  input: LocalSignupInput
): Promise<{ ok: true; profile: LocalPublicProfile; updated: boolean } | { ok: false; error: string }> {
  const email = input.email.trim().toLowerCase();
  const fullName = input.fullName.trim();
  if (!email || !fullName) {
    return { ok: false, error: 'Nome completo e e-mail são obrigatórios.' };
  }

  const pwMeta = await hashPasswordSalted(input.password);
  const nowIso = new Date().toISOString();
  const profiles = readLocalSignupProfiles();
  const existingIdx = profiles.findIndex((p) => String(p?.email || '').toLowerCase() === email);
  const prev = existingIdx >= 0 ? profiles[existingIdx] : null;

  const publicProfile: LocalPublicProfile = {
    id: prev?.id || `local-${Date.now().toString(36)}`,
    fullName,
    username: buildUsername(fullName),
    email,
    recoveryEmail: (input.recoveryEmail || '').trim().toLowerCase(),
    phone: input.phone.trim(),
    whatsapp: (input.whatsapp || input.phone).trim(),
    sameWhatsapp: Boolean(input.sameWhatsapp),
    birthDateIso: input.birthDateIso.trim(),
    age: Number(input.age || 0),
    gender: (input.gender || '').trim(),
    city: input.city.trim() || 'Comunidade Global',
    profileMode: input.profileMode,
    termos_aceitos: true,
    versao_termos: input.versao_termos,
    data_aceite_utc: input.data_aceite_utc || nowIso,
    createdAt: prev?.createdAt || nowIso,
    updatedAt: nowIso,
    source: 'localStorage',
  };

  const record: StoredProfileRecord = pwMeta ? { ...publicProfile, ...pwMeta } : { ...publicProfile };
  if (existingIdx >= 0) {
    profiles[existingIdx] = record;
  } else {
    profiles.push(record);
  }

  safeLocalSet(SOUSA_PROFILES_KEY, JSON.stringify(profiles));
  setCurrentLocalUser(publicProfile);

  return { ok: true, profile: publicProfile, updated: existingIdx >= 0 };
}

export async function verifyLocalSignupLogin(
  identifier: string,
  password: string
): Promise<{ ok: true; profile: LocalPublicProfile } | { ok: false; error: string }> {
  const trimmed = identifier.trim();
  if (!trimmed || !password) {
    return { ok: false, error: 'Informe seu e-mail ou telefone e sua senha.' };
  }

  const lower = trimmed.toLowerCase();
  const inputDigits = trimmed.replace(/\D/g, '');
  const profiles = readLocalSignupProfiles();

  const matched = profiles.find((p) => {
    const emailMatch = String(p?.email || '').trim().toLowerCase() === lower;
    if (emailMatch) return true;
    if (inputDigits.length >= 8) {
      const phoneDigits = String(p?.phone || '').replace(/\D/g, '');
      const waDigits = String(p?.whatsapp || '').replace(/\D/g, '');
      return (
        (phoneDigits && (phoneDigits === inputDigits || phoneDigits.endsWith(inputDigits))) ||
        (waDigits && (waDigits === inputDigits || waDigits.endsWith(inputDigits)))
      );
    }
    return false;
  });

  if (!matched || matched.passwordAlgo !== 'SHA-256-salted' || !matched.passwordSalt || !matched.passwordHash) {
    return {
      ok: false,
      error: 'E-mail/telefone ou senha inválidos. Confira seus dados ou clique em "Criar nova conta".',
    };
  }

  const candidateHash = await computeSaltedDigest(password, matched.passwordSalt);
  if (!candidateHash || !safeEqualHex(candidateHash, matched.passwordHash)) {
    return {
      ok: false,
      error: 'E-mail/telefone ou senha inválidos. Confira seus dados ou clique em "Criar nova conta".',
    };
  }

  const publicProfile = stripPasswordMeta(matched);
  setCurrentLocalUser(publicProfile);
  return { ok: true, profile: publicProfile };
}
