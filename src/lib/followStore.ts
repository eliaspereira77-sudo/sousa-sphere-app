import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getCountFromServer, getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import { carregarPerfilSemLoop } from './profileLoaderGuard';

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

function toConnectionRecord(id: string, ownerId: string, v: any): SocialConnectionRecord {
  return { id, ownerId: String(v.ownerId ?? ownerId), profileKind: v.profileKind === 'page' ? 'page' : 'personal', relation: v.relation === 'follower' ? 'follower' : 'following', targetId: String(v.targetId ?? ''), displayName: String(v.displayName ?? ''), handle: String(v.handle ?? '@membro'), subtitle: String(v.subtitle ?? ''), accountKind: v.accountKind === 'page' ? 'page' : 'personal' };
}
function uniqueConnections(rows: SocialConnectionRecord[]): SocialConnectionRecord[] {
  const seen = new Set<string>();
  return rows.filter((r) => { const key = r.relation + ':' + (r.targetId || r.id); if (seen.has(key)) return false; seen.add(key); return true; });
}
function countUniqueFollowers(rows: SocialConnectionRecord[]): number { return uniqueConnections(rows).filter((r) => r.relation === 'follower').length; }

function promotePageIfEligible(uid: string, rows: SocialConnectionRecord[]): void {
  if (!db || auth?.currentUser?.uid !== uid || countUniqueFollowers(rows) < 5000) return;
  void getDocs(query(collection(db, 'public_profiles'), where('uid', '==', uid), limit(1))).then(async (snap) => {
    if (snap.empty) return;
    const profile = snap.docs[0], current = profile.data();
    if (current.accountKind === 'page' && current.pageStatus === 'PAGINA' && current.badge === 'PAGINA') return;
    await setDoc(doc(db, 'public_profiles', profile.id), { accountKind: 'page', pageStatus: 'PAGINA', status: 'PAGINA', badge: 'PAGINA', updatedAt: serverTimestamp() }, { merge: true });
  }).catch((error) => console.warn('[SOUSA Sphere] promoção PAGINA pendente de permissão', error));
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

function sanitizeHandle(raw: unknown, fallbackName: string): string {  const candidate = cleanText(raw, 40).replace(/\s+/g, '');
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
  try { const snap = await getDocs(query(collection(db, path), where('ownerId', '==', userId))); return uniqueConnections(snap.docs.map((d) => toConnectionRecord(d.id, userId, d.data()))); }
  catch (error) { handleFirestoreError(error, OperationType.LIST, path); return []; }
}
export function subscribeUserSocialConnections(userId: string, cb: (r: SocialConnectionRecord[]) => void): () => void {
  if (!db || !userId) return () => {};
  const q = query(collection(db, 'users', userId, 'socialConnections'), where('ownerId', '==', userId));
  return onSnapshot(q, (snap) => { const rows = uniqueConnections(snap.docs.map((d) => toConnectionRecord(d.id, userId, d.data()))); promotePageIfEligible(userId, rows); cb(rows); }, (e) => console.error('[socialConnections onSnapshot]', e));
}
export interface RealMetrics { profiles: number; followers: number; following: number; notifications: number; unread: number; }
export async function fetchRealMetrics(uid: string): Promise<RealMetrics | null> {
  if (!db || !uid) return null;
  try {
    const [profiles, conns, notifs] = await Promise.all([getCountFromServer(collection(db, 'public_profiles')), getDocs(query(collection(db, 'users', uid, 'socialConnections'), where('ownerId', '==', uid))), getDocs(collection(db, 'users', uid, 'notifications'))]);
    const rows = uniqueConnections(conns.docs.map((d) => toConnectionRecord(d.id, uid, d.data())));
    return { profiles: profiles.data().count, followers: countUniqueFollowers(rows), following: rows.filter((r) => r.relation === 'following').length, notifications: notifs.size, unread: notifs.docs.filter((d) => !d.data().read).length };
  } catch (e) { console.error('[metrics reais]', e); return null; }
}
export async function applySocialConnectionMutation(
  user: User,
  mutation: SocialConnectionMutation
): Promise<void> {
  if (!db || !user) return;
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
  try {  const slug = normalizeHandleSlug(actor.handle); for (const id of [slug]) { if (!id || id === actor.uid) continue; try { const ex = await getDoc(doc(db, 'public_profiles', id)); if (!ex.exists() || ex.data()?.uid === actor.uid) await setDoc(doc(db, 'public_profiles', id), data, { merge: true }); } catch {} } } catch {}
}
export async function syncFollowNotification(targetId: string, actor: PublicActor, following: boolean): Promise<void> {
  if (!db || !targetId || !actor.uid) return;
  try {
    let targetUid = ''; for (const candidateId of (targetId === 'elias-sousa' || targetId === 'eliaspereira77' ? [targetId, 'eliaspereira77', 'elias-sousa'] : [targetId])) { const snap = await getDoc(doc(db, 'public_profiles', candidateId)); if (snap.exists() && (snap.data() as any).uid) { targetUid = String((snap.data() as any).uid); break; } } if (!targetUid) { const byHandle = await getDocs(query(collection(db, 'public_profiles'), where('handle', '==', '@' + canonicalHandleSlug(targetId)), limit(1))); if (!byHandle.empty) targetUid = String((byHandle.docs[0].data() as any).uid || ''); }
    // targetUid resolvido acima (slug, alias oficial ou handle)
    if (!targetUid) throw new Error('syncFollowNotification: perfil alvo nao resolvido para UID (' + targetId + ')'); if (targetUid === actor.uid) return;
    const mirror = doc(db, 'users', targetUid, 'socialConnections', 'follower_' + actor.uid);
    if (!following) { await deleteDoc(mirror); await setDoc(doc(db, 'users', targetUid, 'notifications', `unfollow_${actor.uid}`), { type: 'unfollow', actorUid: actor.uid, actorId: actor.uid, recipientId: targetUid, actorId: actor.uid, recipientId: targetUid, actorId: actor.uid, recipientId: targetUid, actorId: actor.uid, recipientId: targetUid, actorId: actor.uid, recipientId: targetUid, actorHandle: actor.handle ? `@${normalizeHandle(actor.handle)}` : '', actorName: actor.displayName || '', targetId, actorPhoto: '', read: false, createdAt: serverTimestamp() }, { merge: true });
    try { await setDoc(mirror, { ownerId: targetUid, profileKind: 'personal', relation: 'follower', targetId: actor.uid, displayName: actor.displayName, handle: actor.handle, subtitle: 'Seguidor', accountKind: 'personal', createdAt: serverTimestamp(), updatedAt: serverTimestamp() }); } catch (error) { console.error('[SOUSA Sphere] syncFollowNotification: espelho follower_ falhou (notificacao segue separada)', error); }
    try { await setDoc(doc(db, 'users', targetUid, 'notifications', 'follow_' + actor.uid), { type: 'follow', actorUid: actor.uid, actorId: actor.uid, recipientId: targetUid, actorId: actor.uid, recipientId: targetUid, actorId: actor.uid, recipientId: targetUid, actorId: actor.uid, recipientId: targetUid, actorId: actor.uid, recipientId: targetUid, actorName: actor.displayName, actorHandle: actor.handle, actorPhoto: actor.photoURL || '', targetId: targetUid, read: false, createdAt: serverTimestamp() }); } catch (error) { console.error('[SOUSA Sphere] syncFollowNotification: falha ao gravar notificacao de seguidor', error); throw error; } } catch (error) { console.error('[SOUSA Sphere] syncFollowNotification falhou', error); throw error; }
}
export interface FollowNotification { id: string; actorName: string; actorHandle: string; actorPhoto: string; read: boolean; createdAtMs: number; }
export function subscribeFollowNotifications(uid: string, cb: (items: FollowNotification[]) => void): () => void {
  if (!db || !uid) return () => {};
  return onSnapshot(collection(db, 'users', uid, 'notifications'), (snap) => {
    const items: FollowNotification[] = [];
    snap.forEach((d) => { const v: any = d.data(); if (v.type !== 'follow' && v.type !== 'unfollow') return; items.push({ id: d.id, actorName: String(v.actorName || 'Alguem'), actorHandle: String(v.actorHandle || ''), actorPhoto: String(v.actorPhoto || ''), read: !!v.read, createdAtMs: v.createdAt && v.createdAt.toMillis ? v.createdAt.toMillis() : Date.now() }); });
    items.sort((a, b) => b.createdAtMs - a.createdAtMs); cb(items);
  }, (error) => { console.error('[SOUSA Sphere] subscribeFollowNotifications falhou', error); });
}
export async function markFollowNotificationsRead(uid: string, ids: string[]): Promise<void> {
  if (!db || !uid || !ids.length) return;
  try { await Promise.all(ids.map((id) => updateDoc(doc(db, 'users', uid, 'notifications', id), { read: true }))); } catch (error) { console.error('[SOUSA Sphere] markFollowNotificationsRead falhou', error); }
}


export interface PublicProfile { uid: string; displayName: string; handle: string; photoURL: string; subtitle: string; id?: string; official?: boolean; accountKind?: SocialProfileKind; pageStatus?: string; badge?: string; }
export const OFFICIAL_PUBLIC_PROFILES: PublicProfile[] = []; /* zero seed/IA: so perfis reais do Firestore (public_profiles) */ /* seed removido */
export function normalizeHandleSlug(value: string): string {
  return String(value || '').trim().replace(/^@+/, '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9._-]/g, '');
}
function canonicalHandleSlug(value: string): string {
  const slug = normalizeHandleSlug(value);
  if (slug === 'eliassousa' || slug === 'elias-sousa' || slug === 'eliaspereira') return 'eliaspereira77';
  return slug;
}
export function buildProfileLink(handle: string): string {
  const slug = canonicalHandleSlug(handle);
  return window.location.origin + window.location.pathname + '?u=' + encodeURIComponent(slug);
}
export function readPendingProfileHandle(): string {
  try {
    const fromUrl = new URLSearchParams(window.location.search).get('u') || '';
    const slug = canonicalHandleSlug(fromUrl);
    if (slug) { sessionStorage.setItem('sousa_pending_profile', slug); return slug; }
    return canonicalHandleSlug(sessionStorage.getItem('sousa_pending_profile') || '');
  } catch { return ''; }
}
export function clearPendingProfileHandle(): void { try { sessionStorage.removeItem('sousa_pending_profile'); } catch {} }
function toPublicProfile(id: string, v: any): PublicProfile {
  const handle = String(v?.handle || '');
  return { id, uid: String(v?.uid || id), displayName: String(v?.displayName || v?.name || 'Membro SOUSA Sphere'), handle: handle.startsWith('@') ? handle : '@' + normalizeHandleSlug(handle || id), photoURL: String(v?.photoURL || v?.photo || ''), subtitle: String(v?.subtitle || v?.bio || 'Membro da SOUSA Sphere'), accountKind: v?.accountKind === 'page' ? 'page' : 'personal', pageStatus: String(v?.pageStatus || v?.status || ''), badge: String(v?.badge || '') };
}
export async function findPublicProfileByHandle(rawHandle: string): Promise<PublicProfile | null> {
  const slug = canonicalHandleSlug(rawHandle);
  if (!slug) return null;
  const official = OFFICIAL_PUBLIC_PROFILES.find((p) => canonicalHandleSlug(p.handle) === slug) || null;
  if (db) {
    const ids = slug === 'eliaspereira77' ? [slug, 'elias-sousa'] : [slug];
    for (const id of ids) {
      try { const snap = await getDoc(doc(db, 'public_profiles', id)); if (snap.exists()) { const p = toPublicProfile(snap.id, snap.data()); return official ? { ...official, ...p, handle: official.handle, official: true } : p; } } catch {}
    }
    try {
      const snap = await getDocs(query(collection(db, 'public_profiles'), where('handle', '==', '@' + slug), limit(1)));
      if (!snap.empty) { const d = snap.docs[0]; const p = toPublicProfile(d.id, d.data()); return official ? { ...official, ...p, handle: official.handle, official: true } : p; }
    } catch {}
  }
  return official;
}
export async function searchPublicProfiles(term: string): Promise<PublicProfile[]> {
  const q = String(term || '').trim().toLowerCase();
  const found = new Map<string, PublicProfile>();
  OFFICIAL_PUBLIC_PROFILES.forEach((p) => { if (!q || p.displayName.toLowerCase().includes(q) || p.handle.toLowerCase().includes(q)) found.set(p.handle, p); });
  if (db && q) {
    try {
      const snap = await getDocs(query(collection(db, 'public_profiles'), limit(50)));
      snap.forEach((d) => { const p = toPublicProfile(d.id, d.data()); if (p.displayName.toLowerCase().includes(q) || p.handle.toLowerCase().includes(q)) found.set(p.handle, p); });
    } catch {}
    const exact = await findPublicProfileByHandle(q);
    if (exact) found.set(exact.handle, exact);
  }
  return Array.from(found.values()).slice(0, 20);
}
const SOCIAL_STORE_KEY = 'sousa_sphere_social_connections_v1';
function readLocalFollowing(): any[] {
  try { const s = JSON.parse(localStorage.getItem(SOCIAL_STORE_KEY) || '{}'); const f = s?.personal?.following; return Array.isArray(f) ? f : Object.values(f || {}); } catch { return []; }
}
function writeLocalFollowing(list: any[]): void {
  try { const s = JSON.parse(localStorage.getItem(SOCIAL_STORE_KEY) || '{}'); s.personal = s.personal || { followers: {}, following: {} }; s.personal.following = Object.fromEntries(list.map((p: any) => [p.id, p])); localStorage.setItem(SOCIAL_STORE_KEY, JSON.stringify(s)); } catch {}
}
export async function openPublicProfileOverlay(opts: { handle: string; actor: PublicActor | null; onFollowMutation: (m: SocialConnectionMutation) => void }): Promise<void> {
  document.getElementById('sousa-public-profile-overlay')?.remove();
  const overlay = document.createElement('div'); overlay.id = 'sousa-public-profile-overlay'; overlay.setAttribute('role', 'dialog');
  overlay.style.cssText = 'position:fixed;inset:0;z-index:2147483000;background:rgba(3,10,30,.72);display:flex;align-items:center;justify-content:center;padding:16px';
  const card = document.createElement('div'); card.style.cssText = 'background:#fff;color:#0b1e4b;max-width:420px;width:100%;border-radius:20px;padding:28px;text-align:center;box-shadow:0 24px 60px rgba(0,0,0,.35);font-family:system-ui,sans-serif';
  card.textContent = 'Carregando perfil…'; overlay.appendChild(card); document.body.appendChild(overlay);
  const close = () => overlay.remove(); overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
  let profile: PublicProfile | null = null;
  try { profile = await carregarPerfilSemLoop(opts.handle, (h) => findPublicProfileByHandle(h), { timeoutMs: 4500 }); }
  finally { if (!profile) { const msg = document.createElement('p'); msg.textContent = 'Perfil indisponível no momento. Tente novamente mais tarde.'; const b = document.createElement('button'); b.textContent = 'Fechar'; b.onclick = close; card.replaceChildren(msg, b); } }
  if (!profile) return;
  const isSelf = Boolean((auth?.currentUser?.uid && profile.uid === auth.currentUser.uid) || (canonicalHandleSlug(profile.handle) === 'eliaspereira77' && auth?.currentUser?.uid === 'jHdrU5XqBNat8MivNO8XV8cZ5uH3') || (opts.actor && (opts.actor.uid === profile.uid || canonicalHandleSlug(opts.actor.handle) === canonicalHandleSlug(profile.handle))));
  const followingNow = () => readLocalFollowing().some((p: any) => p && (p.id === profile!.uid || canonicalHandleSlug(p.handle || '') === canonicalHandleSlug(profile!.handle)));
  const title = document.createElement('h2'); title.textContent = profile.displayName; title.style.cssText = 'margin:10px 0 2px;font-size:24px';
  const handleEl = document.createElement('p'); handleEl.textContent = profile.handle + (profile.official ? ' · Perfil oficial' : ''); handleEl.style.cssText = 'margin:0;color:#345;font-weight:700';
  const sub = document.createElement('p'); sub.style.cssText = 'color:#456'; sub.textContent = canonicalHandleSlug(profile.handle) === 'eliaspereira77' ? 'Fundador #001 · Selo oficial · Itinga do Pará-PA' : profile.subtitle;
  card.replaceChildren(); if (profile.photoURL) { const img = document.createElement('img'); img.src = profile.photoURL; img.alt = profile.displayName; img.style.cssText = 'width:96px;height:96px;border-radius:50%;object-fit:cover'; card.appendChild(img); } card.append(title, handleEl, sub);
  const status = document.createElement('p'); status.style.cssText = 'min-height:20px;color:#0a6b2d;font-weight:700';
  const refreshFollowerCount = async () => {
    if (!db || !profile) return;
    try {
      const snap = await getDocs(query(collection(db, 'users', profile.uid, 'socialConnections'), where('ownerId', '==', profile.uid)));
      const totalReal = countUniqueFollowers(snap.docs.map((d) => toConnectionRecord(d.id, profile!.uid, d.data())));
      const remaining = Math.max(0, 5000 - totalReal);
      const isPage = totalReal >= 5000 || profile!.accountKind === 'page' || profile!.pageStatus === 'PAGINA' || profile!.badge === 'PAGINA';
      sub.textContent += ' · Seguidores ' + totalReal + (isPage ? ' · PAGINA · Selo ativo' : ' · Faltam ' + remaining);
      if (totalReal >= 5000 && auth?.currentUser?.uid === profile!.uid && profile!.id && !isPage) {
        void setDoc(doc(db, 'public_profiles', profile!.id), { accountKind: 'page', pageStatus: 'PAGINA', status: 'PAGINA', badge: 'PAGINA', updatedAt: serverTimestamp() }, { merge: true }).catch((e) => console.warn('[SOUSA Sphere] promoção PAGINA pendente de permissão', e));
      }
    } catch (e) { console.warn('[SOUSA Sphere] contagem real de seguidores indisponível', e); }
  };
  void refreshFollowerCount();
  const followBtn = document.createElement('button'); followBtn.style.cssText = 'background:#0b3fa8;color:#fff;border:0;border-radius:999px;padding:12px 34px;font-size:16px;font-weight:800;cursor:pointer;margin:6px';
  const paint = () => { followBtn.textContent = isSelf ? 'Este é o seu perfil' : (followingNow() ? 'Seguindo ✓' : 'Seguir'); followBtn.disabled = isSelf; }; paint();
  followBtn.onclick = () => {
    const was = followingNow(); const list = readLocalFollowing().filter((p: any) => p && p.id !== profile!.uid && canonicalHandleSlug(p.handle || '') !== canonicalHandleSlug(profile!.handle));
    if (!was) list.push({ id: profile!.uid, name: profile!.displayName, handle: profile!.handle, sub: profile!.subtitle, accountKind: profile!.accountKind || 'personal' });
    writeLocalFollowing(list);
    opts.onFollowMutation({ action: was ? 'delete' : 'upsert', profileKind: profile!.accountKind || 'personal', relation: 'following', targetId: profile!.uid, displayName: profile!.displayName, handle: profile!.handle, subtitle: profile!.subtitle, accountKind: profile!.accountKind || 'personal' });
    status.textContent = was ? 'Você deixou de seguir ' + profile!.handle : 'Agora você segue ' + profile!.handle + ' ✓'; paint();
  };
  const shareBtn = document.createElement('button'); shareBtn.textContent = 'Compartilhar perfil'; shareBtn.style.cssText = 'background:#eef3ff;color:#0b3fa8;border:1px solid #b9ccff;border-radius:999px;padding:12px 22px;font-weight:800;cursor:pointer;margin:6px';
  shareBtn.onclick = async () => { const url = buildProfileLink(profile!.handle); try { if (navigator.share) await navigator.share({ title: profile!.displayName + ' na SOUSA Sphere', url }); else { await navigator.clipboard.writeText(url); status.textContent = 'Link copiado: ' + url; } } catch {} };
  const closeBtn = document.createElement('button'); closeBtn.textContent = 'Fechar'; closeBtn.style.cssText = 'background:transparent;border:0;color:#456;font-weight:700;cursor:pointer;margin:6px;padding:12px'; closeBtn.onclick = close;
  card.append(followBtn, shareBtn, closeBtn, status);
}
