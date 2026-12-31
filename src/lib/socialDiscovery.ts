/* SOUSA Sphere — Radar Sphere, presença e notificações genéricas.
   Lei SSOT: módulo único, <= 350 linhas, zero duplicidade.
   Identidade: Azul Soberano #0A1642 · Branco #FFFFFF · Dourado #FFD700.
   Regra 0800: só Firestore já existente, nenhum serviço pago novo.
   Recomendação é convite: ninguém segue sem o clique (liberdade de consciência). */
import {
  collection, doc, getDoc, getDocs, limit, onSnapshot, orderBy, query,
  serverTimestamp, setDoc, updateDoc, where,
} from 'firebase/firestore';
import { db } from './firebase';
import { OFFICIAL_PUBLIC_PROFILES, findPublicProfileByHandle, normalizeHandleSlug } from './followStore';
export type NotificationType =
  | 'follow' | 'unfollow' | 'comment' | 'like' | 'dislike' | 'mention' | 'share' | 'friend_request' | 'friend_accept';
export interface DiscoveryProfile {
  uid: string;
  displayName: string;
  handle: string;
  photoURL: string;
  subtitle: string;
  city: string;
  interests: string[];
  official: boolean;
  verified?: boolean;
  online: boolean;
  lastSeenMs: number;
  createdAtMs: number;
  reason: string;
}
export interface SphereNotification {
  id: string;
  type: NotificationType;
  actorUid: string;
  actorName: string;
  actorHandle: string;
  actorPhoto: string;
  postId: string;
  excerpt: string;
  read: boolean;
  createdAtMs: number;
  message: string;
}
const ONLINE_WINDOW_MS = 2 * 60 * 1000;
const ANCHOR_HANDLE = 'eliaspereira77';
const PLACEHOLDER_RE = /(^|[^a-z0-9])(?:demouser|testuser|testeusuario|demo|test(?:e)?|placeholder|fake|ficticio|exemplo|sample)(?=$|[^a-z0-9]|\d)/;
function text(raw: unknown, max: number): string {
  return String(raw ?? '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ')
    .trim().slice(0, max);
}
function toMs(raw: unknown): number {
  const v = raw as { toMillis?: () => number } | number | undefined;
  if (typeof v === 'number') return v;
  return v && typeof v.toMillis === 'function' ? v.toMillis() : 0;
}
export function isOnline(lastSeenMs: number, nowMs = Date.now()): boolean {
  return lastSeenMs > 0 && nowMs - lastSeenMs <= ONLINE_WINDOW_MS;
}

// Presenca no doc slug do perfil publico (quem le e o Radar): online estando dentro.
let __slugBeatAt=0;const __slugBeat=()=>{const a:any=(window as any).__sousaActor;if(!db||!a?.uid)return;const __now=Date.now();if(__now-__slugBeatAt<15000)return;__slugBeatAt=__now;const h=normalizeHandleSlug(a.handle||String(a.email||'').split('@')[0]||'');if(h)setDoc(doc(db,'public_profiles',h),{uid:a.uid,lastSeenAt:serverTimestamp(),online:true},{merge:true}).catch(()=>{});};__slugBeat();setInterval(__slugBeat,2000);
import './socialGraph';
if (typeof window !== 'undefined') window.addEventListener('message', async (ev) => { const d:any=ev.data||{}; const a:any=(window as any).__sousaActor; const p:any=d.payload||d; const reply=(m:any)=>((ev.source as any)?.postMessage(m, window.location.origin), document.querySelectorAll('iframe').forEach((f: any) => f.contentWindow?.postMessage(m, window.location.origin)));
 if(d.type==='radar-request'){const profiles=await fetchRadarRecommendations({selfUid:a?.uid||'',selfName:a?.name||a?.displayName||'',selfHandle:a?.handle||(()=>{try{for(let i=0;i<localStorage.length;i++){const v=localStorage.getItem(localStorage.key(i)||'')||'';if(a?.uid&&v.includes(a.uid)){const m=v.match(/"handle"\s*:\s*"(@?[A-Za-z0-9._-]+)"/);if(m)return m[1];}}return '';}catch{return '';}})(),city:p.city,interests:p.interests,followingIds:p.followingIds||[]}).catch(()=>[]); if(db&&a?.uid&&profiles[0]&&normalizeHandleSlug(profiles[0].handle)===ANCHOR_HANDLE&&normalizeHandleSlug(a.handle||'')!==ANCHOR_HANDLE)setDoc(doc(db,'public_profiles',ANCHOR_HANDLE,'profileViews','radar_'+a.uid),{viewerUid:a.uid,source:'radar-recommendation',position:1,lastSeenAt:serverTimestamp()},{merge:true}).catch(()=>{}); reply({type:'radar-results',profiles});}
 if(d.type==='notifications-read'&&a) await markNotificationsRead(a.uid,p.ids||[]).catch(()=>{});
 if(d.type==='contacts-sync'&&a){await syncContactsToCloud(a.uid,p.contacts||[],p.consentAt||new Date().toISOString()).catch(()=>{}); const mm=await matchContactsOnSphere((p.contacts||[]).map((c:any)=>c.handle||c.label||'')).catch(()=>new Map()); const matches=Array.from(mm.values()); reply({type:'contacts-matches',matches,inviteLink:buildInviteLink(a.handle||'')});} });
function toDiscovery(id: string, v: Record<string, unknown>): DiscoveryProfile {
  const handleRaw = text(v.handle, 40);
  const handle = handleRaw.startsWith('@')
    ? handleRaw : '@' + normalizeHandleSlug(handleRaw || id);
  const lastSeenMs = toMs(v.lastSeenAt);
  return {
    uid: text(v.uid, 128) || id,
    displayName: text(v.displayName || v.name, 100) || 'Membro SOUSA Sphere',
    handle,
    photoURL: text(v.photoURL || v.photo, 500000),
    subtitle: text(v.subtitle || v.bio, 160) || 'Membro da SOUSA Sphere',
    city: text(v.city, 90),
    interests: Array.isArray(v.interests)
      ? v.interests.map((i) => text(i, 40).toLowerCase()).filter(Boolean).slice(0, 12)
      : [],
    official: v.official === true || normalizeHandleSlug(handle) === ANCHOR_HANDLE,
    verified: v.verified === true || v.isVerified === true || v.official === true || normalizeHandleSlug(handle) === ANCHOR_HANDLE,
    online: isOnline(lastSeenMs),
    lastSeenMs,
    createdAtMs: toMs(v.createdAt),
    reason: '',
  };
}
function isPlaceholder(p: DiscoveryProfile): boolean {
  const raw = [p.uid, p.handle, p.displayName, p.subtitle].join(' ').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return PLACEHOLDER_RE.test(raw.toLowerCase()) || /(^|[^a-zA-Z0-9])(?:[Dd]emo|[Tt]este?|[Ff]ake|[Pp]laceholder|[Ee]xemplo|[Ff]icticio|[Ss]ample)[A-Z]/.test(raw);
}
function cityKey(city: string): string {
  return text(city, 90).toLowerCase().normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '').split(/[-,/]/)[0].trim();
}
/* Ranking puro e testável do Radar Sphere.
   Ordem: âncora oficial > mesma cidade > interesse comum > online >
   recém-criado/ativo. Quem já segue e o próprio usuário saem da lista.
   Fallback: outros perfis reais do Firestore (score 0 inclusive); zero seed/ficticio. */
export function rankRecommendations(
  candidates: DiscoveryProfile[],
  opts: { selfUid: string; selfHandle?: string; selfName?: string; city?: string;
          interests?: string[]; followingIds?: string[]; max?: number },
): DiscoveryProfile[] {
  const following = new Set((opts.followingIds ?? []).flatMap((id) => [String(id), normalizeHandleSlug(id)]));
  const myCity = cityKey(opts.city ?? '');
  const myInterests = new Set((opts.interests ?? []).map((i) => i.toLowerCase()));
  const seen = new Set<string>();
  const seenUids = new Set<string>();
  const scored: Array<{ p: DiscoveryProfile; score: number }> = [];
  for (const p of candidates) {
    const slug = normalizeHandleSlug(p.handle);
    if (!p.uid || p.uid === opts.selfUid || isPlaceholder(p)) continue;
    if (following.has(p.uid) || following.has(slug)) continue;
    if (opts.selfHandle && slug === normalizeHandleSlug(opts.selfHandle)) continue; const selfSlug=normalizeHandleSlug(opts.selfHandle||''); if(selfSlug.length>=8&&(slug.startsWith(selfSlug)||selfSlug.startsWith(slug)))continue; const nt=cityKey(p.displayName).split(' ').filter(Boolean); const st=cityKey(opts.selfName||'').split(' ').filter(Boolean); if(st.length>=2&&nt.slice(0,2).join(' ')===st.slice(0,2).join(' '))continue;
    if (seen.has(slug) || seenUids.has(p.uid)) continue;
    seen.add(slug); seenUids.add(p.uid);
    let score = 0;
    let reason = 'Membro ativo da SOUSA Sphere';
    if (slug === ANCHOR_HANDLE) { score += 100000; reason = 'Fundador da SOUSA Sphere'; }
    else if (p.official) { score += 800; reason = 'Página oficial SOUSA Sphere'; }
    if (myCity && cityKey(p.city) === myCity) {
      const reg = /itinga.*(pará|para|pa\b)/i.test(p.city) ? 700 : /itinga.*(maranhão|maranhao|ma\b)/i.test(p.city) ? 650 : /dom eliseu/i.test(p.city) ? 600 : /tucuruí|tucurui|marabá|maraba|açailândia|acailandia|imperatriz|rondon do pará|ulpianópolis/i.test(p.city) ? 450 : /pará|para|maranhão|maranhao/i.test(p.city) ? 350 : /goiânia|goiania|caldas novas|goiás|goias/i.test(p.city) ? 200 : 100; score += reg; reason = 'Perto de você · ' + p.city;
    }
    const shared = p.interests.filter((i) => myInterests.has(i));
    if (shared.length) {
      score += 120 * shared.length;
      if (score < 800) reason = 'Interesse em comum: ' + shared[0];
    }
    if (p.online) score += 60;
    if (p.createdAtMs) score += Math.max(0, 40 - (Date.now() - p.createdAtMs) / 86400000);
    scored.push({ p: { ...p, reason }, score });
  }
  scored.sort((a, b) => b.score - a.score
    || b.p.lastSeenMs - a.p.lastSeenMs || b.p.createdAtMs - a.p.createdAtMs);
  return scored.slice(0, opts.max ?? 12).map((s) => s.p);
}
/* Busca a base compartilhada na nuvem (public_profiles) e monta o Radar.
   Sem termo de busca: é descoberta, não pesquisa. */
export async function fetchRadarRecommendations(opts: {
  selfUid: string; selfHandle?: string; selfName?: string; city?: string;
  interests?: string[]; followingIds?: string[]; max?: number;
}): Promise<DiscoveryProfile[]> {
  const byHandle = new Map<string, DiscoveryProfile>();
  for (const o of OFFICIAL_PUBLIC_PROFILES) {
    byHandle.set(normalizeHandleSlug(o.handle), {
      uid: o.uid, displayName: o.displayName, handle: o.handle,
      photoURL: o.photoURL, subtitle: o.subtitle, city: '',
      interests: [], official: true, verified: true, online: false, lastSeenMs: 0,
      createdAtMs: 0, reason: '',
    });
  }
  if (db) {
    try {
      const snap = await getDocs(query(collection(db, 'public_profiles'), limit(100)));
      snap.forEach((d) => {
        const p = toDiscovery(d.id, d.data() as Record<string, unknown>);
        const prev = byHandle.get(normalizeHandleSlug(p.handle));
        byHandle.set(normalizeHandleSlug(p.handle),
          prev ? { ...prev, ...p, official: prev.official || p.official } : p);
      });
    } catch (error) {
      console.error('[SOUSA Sphere] Radar: leitura de public_profiles falhou', error);
    }
  }
  if (!byHandle.has(ANCHOR_HANDLE)) { const p = await findPublicProfileByHandle(ANCHOR_HANDLE).catch(() => null); byHandle.set(ANCHOR_HANDLE, p ? toDiscovery(p.id || p.uid, { uid: p.uid, displayName: p.displayName, handle: '@' + ANCHOR_HANDLE, photoURL: p.photoURL, subtitle: p.subtitle, official: true, verified: true }) : { uid: 'jHdrU5XqBNat8MivNO8XV8cZ5uH3', displayName: 'Elias Pereira de Sousa', handle: '@eliaspereira77', photoURL: '', subtitle: 'Fundador da SOUSA Sphere', city: '', interests: [], official: true, verified: true, online: false, lastSeenMs: 0, createdAtMs: 0, reason: 'Fundador da SOUSA Sphere' }); }
  const ranked = rankRecommendations(Array.from(byHandle.values()), opts);
  const anchor = byHandle.get(ANCHOR_HANDLE)!;
  const anchorEligible = opts.selfUid !== anchor.uid && normalizeHandleSlug(opts.selfHandle || '') !== ANCHOR_HANDLE && !(opts.followingIds ?? []).some((id) => String(id) === anchor.uid || normalizeHandleSlug(id) === ANCHOR_HANDLE); return (anchorEligible ? [{ ...anchor, reason: 'Fundador da SOUSA Sphere' }, ...ranked.filter((p) => normalizeHandleSlug(p.handle) !== ANCHOR_HANDLE && p.uid !== anchor.uid)] : ranked).slice(0, Math.max(1, opts.max ?? 12));
}
/* Presença: batimento leve no próprio perfil público (1 escrita/min).
   Só grava lastSeenAt; nenhum dado novo de localização. */
export function startPresenceHeartbeat(uid: string): () => void {
  if (!db || !uid) return () => {};
  const ref = doc(db, 'public_profiles', uid);
  const beat = () => {
    void setDoc(ref, { uid, lastSeenAt: serverTimestamp() }, { merge: true })
      .catch(() => {});
  };
  beat();
  const timer = window.setInterval(beat, 60000);
  const onHide = () => { if (document.hidden) window.clearInterval(timer); };
  document.addEventListener('visibilitychange', onHide);
  return () => {
    window.clearInterval(timer);
    document.removeEventListener('visibilitychange', onHide);
  };
}
const NOTIFICATION_TEXT: Record<NotificationType, string> = {
  follow: 'começou a seguir você',
  unfollow: 'deixou de seguir você',
  comment: 'comentou na sua publicação',
  like: 'curtiu sua publicação',
  dislike: 'não curtiu sua publicação',
  mention: 'mencionou você',
  share: 'compartilhou sua publicação',
  friend_request: 'enviou uma solicitação de amizade',
  friend_accept: 'aceitou seu convite para a SOUSA Sphere',
};
/* Notificação genérica para o dono do conteúdo (comentário, curtida,
   não curtida, menção, compartilhamento). Seguidor continua no
   syncFollowNotification existente; aqui o id é único por ação. */
export async function sendInteractionNotification(opts: {
  targetUid: string; type: Exclude<NotificationType, 'follow'>;
  actorUid: string; actorId?: string; recipientId?: string; actorName: string; actorHandle: string;
  actorPhoto?: string; postId?: string; excerpt?: string;
}): Promise<void> {
  if (!db || !opts.targetUid || !opts.actorUid) return;
  if (opts.targetUid === opts.actorUid) return;
  const id = opts.type + '_' + opts.actorUid + '_' + (opts.type === 'unfollow' ? Date.now() + '_' : '')
    + (opts.postId ? opts.postId.slice(0, 40) : 'geral');
  if ((await getDoc(doc(db, 'users', opts.targetUid, 'notifications', id))).exists()) return; await setDoc(doc(db, 'users', opts.targetUid, 'notifications', id), {
    type: opts.type,
    actorUid: opts.actorUid, actorId: opts.actorUid, recipientId: opts.targetUid,
    actorName: text(opts.actorName, 100),
    actorHandle: text(opts.actorHandle, 40),
    actorPhoto: text(opts.actorPhoto, 500000),
    targetId: opts.targetUid,
    postId: text(opts.postId, 80),
    excerpt: text(opts.excerpt, 160),
    read: false,
    createdAt: serverTimestamp(),
  });
}
/* Sininho/banner: todas as interações, não só seguidor. */
export function subscribeNotifications(
  uid: string, cb: (items: SphereNotification[]) => void,
): () => void {
  if (!db || !uid) return () => {};
  const q = query(collection(db, 'users', uid, 'notifications'),
    orderBy('createdAt', 'desc'), limit(50));
  return onSnapshot(q, (snap) => {
    const items: SphereNotification[] = [];
    snap.forEach((d) => {
      const v = d.data() as Record<string, unknown>;
      const type = (Object.keys(NOTIFICATION_TEXT).includes(String(v.type))
        ? v.type : 'follow') as NotificationType;
      const actorName = text(v.actorName, 100) || 'Alguém';
      items.push({
        id: d.id, type, actorUid: text(v.actorUid, 128), actorId: text(v.actorId, 128) || text(v.actorUid, 128), recipientId: text(v.recipientId, 128) || uid, actorName,
        actorHandle: text(v.actorHandle, 40),
        actorPhoto: text(v.actorPhoto, 500000),
        postId: text(v.postId, 80), excerpt: text(v.excerpt, 160),
        read: v.read === true, createdAtMs: toMs(v.createdAt) || Date.now(),
        message: actorName + ' ' + NOTIFICATION_TEXT[type],
      });
    });
    cb(items.filter((n) => n.recipientId === uid));
  }, (error) => console.error('[SOUSA Sphere] notificações falharam', error));
}
export async function markNotificationsRead(uid: string, ids: string[]): Promise<void> {
  if (!db || !uid || !ids.length) return;
  await Promise.all(ids.slice(0, 50).map((id) =>
    updateDoc(doc(db, 'users', uid, 'notifications', id), { read: true })
      .catch(() => {})));
}
/* Contatos sincronizados: grava na nuvem só o vínculo autorizado
   (plataforma, nome/@, consentimento). Telefone cru NUNCA sobe (LGPD);
   quem já tem conta recebe Seguir, quem não tem recebe convite. */
export interface SyncedContact {
  platform: string; label: string; handle: string;
  sphereUid: string; invited: boolean;
}
export async function syncContactsToCloud(
  uid: string, contacts: SyncedContact[], consentAtIso: string,
): Promise<number> {
  if (!db || !uid || !consentAtIso) return 0;
  let saved = 0;
  for (const c of contacts.slice(0, 150)) {
    const slug = normalizeHandleSlug(c.handle || c.label);
    if (!slug) continue;
    const id = text(c.platform, 24).toLowerCase() + '_' + slug;
    try {
      await setDoc(doc(db, 'users', uid, 'syncedContacts', id), {
        ownerId: uid,
        platform: text(c.platform, 24).toLowerCase(),
        label: text(c.label, 80),
        handle: c.handle ? '@' + slug : '',
        sphereUid: text(c.sphereUid, 128),
        invited: c.invited === true,
        consentAt: consentAtIso,
        updatedAt: serverTimestamp(),
      }, { merge: true });
      saved += 1;
    } catch (error) {
      console.error('[SOUSA Sphere] contato não salvo na nuvem', id, error);
    }
  }
  return saved;
}
/* Contatos que já estão na Sphere: casa pelo @ público, sem telefone. */
export async function matchContactsOnSphere(
  handles: string[],
): Promise<Map<string, DiscoveryProfile>> {
  const found = new Map<string, DiscoveryProfile>();
  if (!db) return found;
  const slugs = Array.from(new Set(handles.map(normalizeHandleSlug).filter(Boolean)))
    .slice(0, 30);
  for (const slug of slugs) {
    try {
      const snap = await getDocs(query(collection(db, 'public_profiles'),
        where('handle', '==', '@' + slug), limit(1)));
      if (!snap.empty) {
        const d = snap.docs[0];
        found.set(slug, toDiscovery(d.id, d.data() as Record<string, unknown>));
      }
    } catch { /* contato sem conta: vira convite, não erro */ }
  }
  return found;
}
export function buildInviteLink(inviterHandle: string): string {
  const slug = normalizeHandleSlug(inviterHandle) || ANCHOR_HANDLE;
  return window.location.origin + window.location.pathname
    + '?u=' + encodeURIComponent(slug);
}
import { getAuth, onAuthStateChanged } from 'firebase/auth';
async function notifyInviteAccepted(actor: any, inviterSlug: string): Promise<boolean> {
  if (!db) return false;
  const snap = await getDocs(query(collection(db, 'public_profiles'), where('handle', '==', '@' + inviterSlug), limit(1)));
  const targetUid = String(snap.docs[0]?.data().uid || '');
  if (!targetUid || targetUid === actor.uid) return false;
  await sendInteractionNotification({ targetUid, type: 'friend_accept', actorUid: actor.uid, actorName: actor.displayName || 'Membro SOUSA', actorHandle: actor.handle || '', excerpt: 'Entrou pelo seu convite na SOUSA Sphere' });
  return true;
}
if (typeof window !== 'undefined') {
  let stopPresence: (() => void) | null = null, stopNotifications: (() => void) | null = null;
  onAuthStateChanged(getAuth(), (u) => {
    stopPresence?.(); stopNotifications?.();
    if (!u) { (window as any).__sousaActor = null; return; }
    const prev: any = (window as any).__sousaActor || {};
    (window as any).__sousaActor = { uid: u.uid, displayName: prev.displayName || u.displayName || 'Usuário SOUSA', handle: prev.handle || ('@' + (u.email || 'sousa').split('@')[0]), photoURL: prev.photoURL || u.photoURL || '' };
    stopPresence = startPresenceHeartbeat(u.uid);
    stopNotifications = subscribeNotifications(u.uid, (items) => {
      const payload = { uid: u.uid, items };
      window.dispatchEvent(new CustomEvent('sousa:notifications-updated', { detail: payload }));
      document.querySelectorAll('iframe').forEach((f: any) => f.contentWindow?.postMessage({ type: 'notifications-updated', payload }, window.location.origin));
    });
    if (db) getDocs(query(collection(db, 'public_profiles'), where('uid', '==', u.uid), limit(1))).then((snap) => {
      const d: any = snap.docs[0]?.data(), cur: any = (window as any).__sousaActor;
      if (d?.handle && cur?.uid === u.uid) cur.handle = '@' + String(d.handle).replace(/^@/, '').toLowerCase();
    }).catch(() => {});
  });
}
setInterval(async () => {
  const a: any = (window as any).__sousaActor, inv = normalizeHandleSlug(new URLSearchParams(location.search).get('u') || '');
  if (!a?.uid || !inv || inv === normalizeHandleSlug(a.handle || '')) return;
  const key = 'sousa-invite-notified-' + a.uid + '-' + inv;
  if (localStorage.getItem(key)) return;
  if (await notifyInviteAccepted(a, inv).catch(() => false)) localStorage.setItem(key, '1');
}, 5000);
