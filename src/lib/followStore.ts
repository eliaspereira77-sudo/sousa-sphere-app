import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from './firebase';

export type SocialProfileKind = 'personal' | 'page';
export type SocialRelation = 'follower' | 'following';

export interface SocialConnectionRecord {
  id: string;
  ownerId: string;
  profileKind: SocialProfileKind;
  relation: SocialRelation;
  targetId: string;
  displayName: string;
  handle: string;
  subtitle: string;
  accountKind: SocialProfileKind;
}

export interface SocialConnectionMutation {
  action: 'upsert' | 'delete';
  profileKind: SocialProfileKind;
  relation: SocialRelation;
  targetId: string;
  displayName?: string;
  handle?: string;
  subtitle?: string;
  accountKind?: SocialProfileKind;
}

const VALID_TARGET_RE = /^[a-zA-Z0-9._-]{1,64}$/;
const VALID_CONN_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;
const VALID_HANDLE_RE = /^@[a-zA-Z0-9._-]{1,39}$/;

function cleanText(raw: unknown, maxLen: number): string {
  return String(raw ?? '')
    .replace(/<[^>]*>/g, '')
    .replace(/[<>]/g, '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function sanitizeTargetId(raw: unknown): string {
  const cleaned = String(raw ?? '')
    .trim()
    .replace(/[^a-zA-Z0-9._-]/g, '-')
    .slice(0, 64);
  return VALID_TARGET_RE.test(cleaned) ? cleaned : '';
}

function sanitizeHandle(raw: unknown, fallbackName: string): string {
  const candidate = cleanText(raw, 40).replace(/\s+/g, '');
  const withAt = candidate.startsWith('@') ? candidate : `@${candidate}`;
  const cleaned = '@' + withAt.slice(1).replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 39);
  if (VALID_HANDLE_RE.test(cleaned)) return cleaned;
  const slug = fallbackName
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 24);
  return `@${slug || 'membro'}`;
}

export function buildConnectionDocId(
  profileKind: SocialProfileKind,
  relation: SocialRelation,
  targetId: string
): string {
  const safeTarget = targetId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
  const id = `${profileKind}_${relation}_${safeTarget}`.slice(0, 128);
  return VALID_CONN_ID_RE.test(id) ? id : `${profileKind}_${relation}_item`;
}

export async function fetchUserSocialConnections(userId: string): Promise<SocialConnectionRecord[]> {
  if (!db || !userId) return [];
  const path = `users/${userId}/socialConnections`;
  try {
    const q = query(collection(db, path), where('ownerId', '==', userId), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: docSnap.id,
        ownerId: String(d.ownerId ?? userId),
        profileKind: d.profileKind === 'page' ? 'page' : 'personal',
        relation: d.relation === 'follower' ? 'follower' : 'following',
        targetId: String(d.targetId ?? ''),
        displayName: String(d.displayName ?? ''),
        handle: String(d.handle ?? '@membro'),
        subtitle: String(d.subtitle ?? ''),
        accountKind: d.accountKind === 'page' ? 'page' : 'personal',
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function applySocialConnectionMutation(
  user: User,
  mutation: SocialConnectionMutation
): Promise<void> {
  if (!db || !user.emailVerified) return;
  const profileKind: SocialProfileKind = mutation.profileKind === 'page' ? 'page' : 'personal';
  const relation: SocialRelation = mutation.relation === 'follower' ? 'follower' : 'following';
  const targetId = sanitizeTargetId(mutation.targetId);
  if (!targetId) return;

  const connId = buildConnectionDocId(profileKind, relation, targetId);
  const path = `users/${user.uid}/socialConnections/${connId}`;
  const docRef = doc(db, 'users', user.uid, 'socialConnections', connId);

  try {
    if (mutation.action === 'delete') {
      await deleteDoc(docRef);
      return;
    }
    const displayName = cleanText(mutation.displayName || targetId, 100) || targetId;
    const handle = sanitizeHandle(mutation.handle, displayName);
    const subtitle = cleanText(mutation.subtitle || '', 120);
    const accountKind: SocialProfileKind = mutation.accountKind === 'page' ? 'page' : 'personal';

    const existingSnap = await getDoc(docRef);
    if (!existingSnap.exists()) {
      await setDoc(docRef, {
        ownerId: user.uid,
        profileKind,
        relation,
        targetId,
        displayName,
        handle,
        subtitle,
        accountKind,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(docRef, {
        displayName,
        handle,
        subtitle,
        accountKind,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export interface PublicActor { uid: string; displayName: string; handle: string; photoURL?: string; }
export async function registerPublicProfile(actor: PublicActor, alias?: string): Promise<void> {
  if (!db || !actor.uid) return;
  const data = { uid: actor.uid, displayName: actor.displayName, handle: actor.handle, photoURL: actor.photoURL || '', updatedAt: serverTimestamp() };
  try { await setDoc(doc(db, 'public_profiles', actor.uid), data, { merge: true }); if (alias && alias !== actor.uid) await setDoc(doc(db, 'public_profiles', alias), data, { merge: true }); } catch {}
}
export async function syncFollowNotification(targetId: string, actor: PublicActor, following: boolean): Promise<void> {
  if (!db || !targetId || !actor.uid) return;
  try {
    const snap = await getDoc(doc(db, 'public_profiles', targetId));
    const targetUid = snap.exists() ? String((snap.data() as any).uid || '') : '';
    if (!targetUid || targetUid === actor.uid) return;
    const mirror = doc(db, 'users', targetUid, 'socialConnections', 'follower_' + actor.uid);
    if (!following) { await deleteDoc(mirror); return; }
    await setDoc(mirror, { ownerId: targetUid, profileKind: 'personal', relation: 'follower', targetId: actor.uid, displayName: actor.displayName, handle: actor.handle, subtitle: 'Seguidor', accountKind: 'personal', createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    await setDoc(doc(db, 'users', targetUid, 'notifications', 'follow_' + actor.uid), { type: 'follow', actorUid: actor.uid, actorName: actor.displayName, actorHandle: actor.handle, actorPhoto: actor.photoURL || '', targetId, read: false, createdAt: serverTimestamp() });
  } catch {}
}
export interface FollowNotification { id: string; actorName: string; actorHandle: string; actorPhoto: string; read: boolean; createdAtMs: number; }
export function subscribeFollowNotifications(uid: string, cb: (items: FollowNotification[]) => void): () => void {
  if (!db || !uid) return () => {};
  return onSnapshot(collection(db, 'users', uid, 'notifications'), (snap) => {
    const items: FollowNotification[] = [];
    snap.forEach((d) => { const v: any = d.data(); if (v.type !== 'follow') return; items.push({ id: d.id, actorName: String(v.actorName || 'Alguem'), actorHandle: String(v.actorHandle || ''), actorPhoto: String(v.actorPhoto || ''), read: !!v.read, createdAtMs: v.createdAt && v.createdAt.toMillis ? v.createdAt.toMillis() : Date.now() }); });
    items.sort((a, b) => b.createdAtMs - a.createdAtMs); cb(items);
  }, () => {});
}
export async function markFollowNotificationsRead(uid: string, ids: string[]): Promise<void> {
  if (!db || !uid || !ids.length) return;
  try { await Promise.all(ids.map((id) => updateDoc(doc(db, 'users', uid, 'notifications', id), { read: true }))); } catch {}
}
