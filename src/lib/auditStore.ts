import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from './firebase';
import { buildMarkdownReport } from '../engine/auditor';
import type { ProjectAuditReport } from '../types/audit';

export interface SavedAuditRun {
  id: string;
  ownerId: string;
  title: string;
  fileCount: number;
  fileNames: string[];
  criticalCount: number;
  warningCount: number;
  infoCount: number;
  totalFindings: number;
  status: 'open' | 'resolved';
  notes: string;
  markdownSummary: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface UserProfileRecord {
  uid: string;
  displayName: string;
  email: string;
  username: string;
  bio: string;
  city: string;
  website: string;
  profileMode: 'hybrid' | 'human' | 'ai';
  accountKind: 'personal' | 'page';
  photoUrl: string;
}

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;
const VALID_USERNAME_REGEX = /^@[a-zA-Z0-9._-]{1,39}$/;
const VALID_PHOTO_REGEX = /^(https:\/\/|data:image\/(webp|jpeg|png);base64,)/i;

function buildSafeId(prefix: string): string {
  const raw =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  const sanitized = `${prefix}_${raw.replace(/[^a-zA-Z0-9_-]/g, '')}`.slice(0, 128);
  return VALID_ID_REGEX.test(sanitized) ? sanitized : `${prefix}_${Date.now()}`;
}

function clampString(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}

export function sanitizeProfileText(value: unknown, maxLength: number): string {
  return String(value ?? '')
    .replace(/<[^>]*>/g, '')
    .replace(/[<>]/g, '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

export function sanitizeProfileUsername(value: unknown): string {
  const raw = sanitizeProfileText(value, 40).replace(/\s+/g, '');
  const withAt = raw.startsWith('@') ? raw : `@${raw}`;
  const cleaned = '@' + withAt.slice(1).replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 39);
  return VALID_USERNAME_REGEX.test(cleaned) ? cleaned : '@membro';
}

export function sanitizeWebsiteUrl(value: unknown): string {
  const raw = sanitizeProfileText(value, 150);
  if (!raw) return '';
  if (/^(javascript|data|vbscript):/i.test(raw)) return '';
  const candidate = /^https?:\/\//i.test(raw) ? raw.replace(/^http:\/\//i, 'https://') : `https://${raw}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:') return '';
    return parsed.toString().slice(0, 150);
  } catch {
    return '';
  }
}

export function sanitizePhotoUrl(value: unknown): string {
  const raw = String(value ?? '').trim();
  if (!raw || raw.length > 180000) return '';
  return VALID_PHOTO_REGEX.test(raw) ? raw : '';
}

function timestampToMs(ts: unknown): number {
  if (ts && typeof (ts as Timestamp).toMillis === 'function') {
    return (ts as Timestamp).toMillis();
  }
  return Date.now();
}

export async function syncUserProfile(user: User): Promise<void> {
  if (!db || !user.emailVerified || !user.email) return;
  const userPath = `users/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);
  const displayName = sanitizeProfileText(user.displayName || user.email.split('@')[0] || 'Usuário', 100);
  const email = clampString(user.email, 254);
  const photoUrl = sanitizePhotoUrl(user.photoURL || '');

  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      await setDoc(userRef, {
        uid: user.uid,
        displayName,
        email,
        username: sanitizeProfileUsername(user.email.split('@')[0] || 'membro'),
        bio: 'Membro ativo da SOUSA SPHERE · Itinga do Pará - PA',
        city: 'Itinga do Pará - PA',
        website: 'https://sousasphere.com',
        profileMode: 'hybrid',
        accountKind: 'personal',
        photoUrl,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existingData = snap.data();
      const nextPhoto = existingData.photoUrl ? String(existingData.photoUrl) : photoUrl;
      await updateDoc(userRef, {
        displayName: existingData.displayName ? String(existingData.displayName) : displayName,
        email,
        photoUrl: sanitizePhotoUrl(nextPhoto),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export async function saveUserProfileToFirestore(
  user: User,
  payload: Partial<UserProfileRecord>
): Promise<UserProfileRecord> {
  if (!db) {
    throw new Error('Armazenamento em nuvem indisponível neste navegador.');
  }
  if (!user.emailVerified || !user.email) {
    throw new Error('Verifique sua conta Google para persistir alterações no Firestore.');
  }
  const userPath = `users/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);

  const displayName = sanitizeProfileText(
    payload.displayName || user.displayName || user.email.split('@')[0] || 'Usuário',
    100
  );
  if (!displayName) {
    throw new Error('Informe um nome de exibição válido.');
  }

  const record: UserProfileRecord = {
    uid: user.uid,
    displayName,
    email: clampString(user.email, 254),
    username: sanitizeProfileUsername(payload.username || user.email.split('@')[0] || 'membro'),
    bio: sanitizeProfileText(payload.bio ?? '', 240),
    city: sanitizeProfileText(payload.city || 'Itinga do Pará - PA', 90) || 'Itinga do Pará - PA',
    website: sanitizeWebsiteUrl(payload.website ?? ''),
    profileMode:
      payload.profileMode === 'human' || payload.profileMode === 'ai' ? payload.profileMode : 'hybrid',
    accountKind: payload.accountKind === 'page' ? 'page' : 'personal',
    photoUrl: sanitizePhotoUrl(payload.photoUrl ?? user.photoURL ?? ''),
  };

  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      await setDoc(userRef, {
        ...record,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(userRef, {
        displayName: record.displayName,
        username: record.username,
        bio: record.bio,
        city: record.city,
        website: record.website,
        profileMode: record.profileMode,
        accountKind: record.accountKind,
        photoUrl: record.photoUrl,
        updatedAt: serverTimestamp(),
      });
    }
    return record;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export async function deleteUserProfileFromFirestore(user: User): Promise<void> {
  if (!db || !user.emailVerified) return;
  const userPath = `users/${user.uid}`;
  try {
    await deleteDoc(doc(db, 'users', user.uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, userPath);
  }
}

export function subscribeUserProfile(
  userId: string,
  onData: (profile: UserProfileRecord | null) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  if (!db) {
    onData(null);
    return () => {};
  }
  const path = `users/${userId}`;
  return onSnapshot(
    doc(db, 'users', userId),
    (docSnap) => {
      if (!docSnap.exists()) {
        onData(null);
        return;
      }
      const d = docSnap.data();
      onData({
        uid: String(d.uid ?? userId),
        displayName: String(d.displayName ?? ''),
        email: String(d.email ?? ''),
        username: String(d.username ?? '@membro'),
        bio: String(d.bio ?? ''),
        city: String(d.city ?? 'Itinga do Pará - PA'),
        website: String(d.website ?? ''),
        profileMode: d.profileMode === 'human' || d.profileMode === 'ai' ? d.profileMode : 'hybrid',
        accountKind: d.accountKind === 'page' ? 'page' : 'personal',
        photoUrl: String(d.photoUrl ?? ''),
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) {
          onError(wrapped);
        }
      }
    }
  );
}

export function subscribeUserAuditRuns(
  userId: string,
  onData: (runs: SavedAuditRun[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  if (!db) {
    onData([]);
    return () => {};
  }
  const path = 'auditRuns';
  const q = query(
    collection(db, path),
    where('ownerId', '==', userId),
    limit(25)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: SavedAuditRun[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          ownerId: String(d.ownerId ?? ''),
          title: String(d.title ?? 'Auditoria sem título'),
          fileCount: Number(d.fileCount ?? 0),
          fileNames: Array.isArray(d.fileNames) ? d.fileNames.map(String) : [],
          criticalCount: Number(d.criticalCount ?? 0),
          warningCount: Number(d.warningCount ?? 0),
          infoCount: Number(d.infoCount ?? 0),
          totalFindings: Number(d.totalFindings ?? 0),
          status: d.status === 'resolved' ? 'resolved' : 'open',
          notes: String(d.notes ?? ''),
          markdownSummary: String(d.markdownSummary ?? ''),
          createdAtMs: timestampToMs(d.createdAt),
          updatedAtMs: timestampToMs(d.updatedAt),
        };
      });
      items.sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) {
          onError(wrapped);
        }
      }
    }
  );
}

export async function saveAuditSnapshot(
  user: User,
  report: ProjectAuditReport,
  titleInput: string,
  notesInput: string
): Promise<string> {
  if (!db) {
    throw new Error('Armazenamento em nuvem indisponível neste navegador.');
  }
  if (!user.emailVerified) {
    throw new Error('Verifique seu e-mail antes de salvar snapshots na nuvem.');
  }
  const runId = buildSafeId('audit');
  const path = `auditRuns/${runId}`;

  const boundedFileNames = report.files
    .slice(0, 50)
    .map((f) => clampString(f.fileName || 'arquivo.html', 200))
    .filter((name) => name.length > 0);
  if (boundedFileNames.length === 0) {
    boundedFileNames.push('sousa_sphere_v2_1_local.html');
  }

  const title = clampString(
    titleInput || `Auditoria SOUSA Sphere (${boundedFileNames[0]})`,
    120
  );
  const notes = clampString(notesInput, 2000);
  const markdownSummary = buildMarkdownReport(report).slice(0, 20000);

  try {
    await setDoc(doc(db, 'auditRuns', runId), {
      ownerId: user.uid,
      title,
      fileCount: boundedFileNames.length,
      fileNames: boundedFileNames,
      criticalCount: Math.max(0, Math.trunc(report.counts.critical)),
      warningCount: Math.max(0, Math.trunc(report.counts.warning)),
      infoCount: Math.max(0, Math.trunc(report.counts.optional)),
      totalFindings: Math.max(0, Math.trunc(report.counts.total)),
      status: 'open',
      notes,
      markdownSummary,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return runId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function resolveAuditSnapshot(runId: string, notesInput: string): Promise<void> {
  if (!db) return;
  const path = `auditRuns/${runId}`;
  try {
    await updateDoc(doc(db, 'auditRuns', runId), {
      status: 'resolved',
      notes: clampString(notesInput, 2000),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAuditSnapshot(runId: string): Promise<void> {
  if (!db) return;
  const path = `auditRuns/${runId}`;
  try {
    await deleteDoc(doc(db, 'auditRuns', runId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
