// SOUSA Sphere — grafo social: amizade, métricas e visualizações (conceito próprio).
import { collection, deleteDoc, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where } from 'firebase/firestore';
import { db } from './firebase';
import { sendInteractionNotification } from './socialDiscovery';
type Actor = { uid: string; displayName?: string; handle?: string; photoURL?: string };
const slug = (h: string) => String(h || '').replace(/^@/, '').trim().toLowerCase();
export async function resolveUid(handleOrUid: string): Promise<string> {
  if (!db) return '';
  const s = slug(handleOrUid);
  const snap = await getDoc(doc(db, 'public_profiles', s)).catch(() => null);
  return snap?.exists() ? String(snap.data().uid || '') : handleOrUid;
}
export async function sendFriendRequest(actor: Actor, targetHandleOrUid: string) {
  if (!db || !actor?.uid) return false;
  const targetUid = await resolveUid(targetHandleOrUid);
  if (!targetUid || targetUid === actor.uid) return false;
  await setDoc(doc(db, 'users', targetUid, 'friendRequests', actor.uid), {
    fromUid: actor.uid, fromName: actor.displayName || 'Usuário SOUSA', fromHandle: actor.handle || '',
    fromPhoto: actor.photoURL || '', status: 'pending', createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  }, { merge: true });
  await sendInteractionNotification({ type: 'friend_request', actor, targetUid } as any).catch(() => {});
  return true;
}
export async function respondFriendRequest(actor: Actor, fromUid: string, accept: boolean) {
  if (!db || !actor?.uid || !fromUid) return false;
  const ref = doc(db, 'users', actor.uid, 'friendRequests', fromUid);
  if (!accept) { await updateDoc(ref, { status: 'declined', updatedAt: serverTimestamp() }).catch(() => {}); return true; }
  await updateDoc(ref, { status: 'accepted', updatedAt: serverTimestamp() }).catch(() => {});
  const now = serverTimestamp();
  await setDoc(doc(db, 'users', actor.uid, 'friends', fromUid), { uid: fromUid, since: now }, { merge: true });
  await setDoc(doc(db, 'users', fromUid, 'friends', actor.uid), { uid: actor.uid, since: now }, { merge: true }).catch(() => {});
  await sendInteractionNotification({ type: 'friend_accept', actor, targetUid: fromUid } as any).catch(() => {});
  return true;
}
export async function profileMetrics(handleOrUid: string) {
  const empty = { followers: 0, following: 0, friends: 0, views: 0, recommendationViews: 0 };
  if (!db) return empty;
  const uid = await resolveUid(handleOrUid);
  const s = slug(handleOrUid);
  const count = async (path: string[], type?: string) => {
    try {
      const col = collection(db!, ...(path as [string, ...string[]]));
      const snap = await getDocs(type ? query(col, where('relation', '==', type)) : col);
      return snap.size;
    } catch { return 0; }
  };
  const [followers, following, friends, views, recommendationViews] = await Promise.all([
    count(['users', uid, 'socialConnections'], 'follower'),
    count(['users', uid, 'socialConnections'], 'following'),
    count(['users', uid, 'friends']),
    count(['public_profiles', s, 'profileViews']), (async()=>{try{return (await getDocs(query(collection(db!,'public_profiles',s,'profileViews'),where('source','==','radar-recommendation')))).size}catch{return 0}})(),
  ]);
  return { followers, following, friends, views: Math.max(0, views - recommendationViews), recommendationViews };
}
export async function recordProfileView(actor: Actor, handle: string) {
  if (!db || !actor?.uid || !handle) return;
  const s = slug(handle);
  if (s && actor.handle && slug(actor.handle) === s) return;
  await setDoc(doc(db, 'public_profiles', s, 'profileViews', actor.uid), {
    viewerUid: actor.uid, viewedAt: serverTimestamp(),
  }, { merge: true }).catch(() => {});
}

window.addEventListener('message',async(ev)=>{const d:any=ev.data||{};if(d.type==='social-login'&&d.payload?.provider==='microsoft'){const {getAuth,signInWithPopup,OAuthProvider}=await import('firebase/auth');await signInWithPopup(getAuth(),new OAuthProvider('microsoft.com')).catch(()=>{});}});

window.addEventListener('message',async(ev)=>{const d:any=ev.data||{};if(d.type==='password-reset'){const c=String(d.payload?.contact||'');if(c.includes('@')){const {getAuth,sendPasswordResetEmail}=await import('firebase/auth');await sendPasswordResetEmail(getAuth(),c).catch(()=>{});}}if(d.type==='verify-code'&&db){const a:any=(window as any).__sousaActor;if(a?.uid)await setDoc(doc(db,'users',a.uid,'verification','code'),{status:'submitted',updatedAt:serverTimestamp()},{merge:true}).catch(()=>{});}});

// Confirmar e-mail/WhatsApp: aviso no app, consentimento LGPD, sem expor numero.
window.addEventListener('message',async(ev)=>{const d:any=ev.data||{};if(d.type==='verify-email-resend'){const {getAuth,sendEmailVerification}=await import('firebase/auth');const u=getAuth().currentUser;if(u&&!u.emailVerified)await sendEmailVerification(u).catch(()=>{});}if(d.type==='verify-whatsapp'&&db){const a:any=(window as any).__sousaActor;if(a?.uid)await setDoc(doc(db,'users',a.uid,'verification','whatsapp'),{channel:'whatsapp',consent:true,status:'pending',updatedAt:serverTimestamp()},{merge:true}).catch(()=>{});}});

// Metricas sempre respondem e marcam perfil proprio (sem auto-recomendacao).
window.addEventListener('message',async(ev)=>{const d=ev.data||{};if(d.type!=='profile-metrics')return;const h=d.payload?.handle||d.handle||'eliaspereira77';const a=(window as any).__sousaActor;const metrics=await profileMetrics(h).catch(()=>({followers:0,following:0,friends:0,views:0}));const uid=await resolveUid(h).catch(()=> '');const self=!!a&&(a.uid===uid||slug(a.handle||'')===slug(h));(ev.source as Window)?.postMessage({type:'profile-metrics-result',metrics,self},'*');});
if (typeof window !== 'undefined') window.addEventListener('message', async (ev) => {
  const d: any = ev.data || {}; const a: any = (window as any).__sousaActor; const p: any = d.payload || d;
  const reply = (m: any) => document.querySelector('iframe')?.contentWindow?.postMessage(m, '*');
  if (!a) return;
  if (d.type === 'friend-request') reply({ type: 'friend-request-result', ok: await sendFriendRequest(a, p.target || p.handle || '').catch(() => false) });
  if (d.type === 'friend-respond') reply({ type: 'friend-respond-result', ok: await respondFriendRequest(a, p.fromUid || '', !!p.accept).catch(() => false) });
  if (d.type === 'profile-view') await recordProfileView(a, p.handle || '');
  if (d.type === 'profile-metrics') reply({ type: 'profile-metrics-result', handle: p.handle || '', metrics: await profileMetrics(p.handle || p.uid || '').catch(() => null) });
});

// Grau de parentesco: so quem informa grava, no proprio espaco (LGPD).
window.addEventListener('message',async(ev)=>{const d:any=ev.data||{};if(d.type!=='kinship-set'||!db)return;const a:any=(window as any).__sousaActor;const p=d.payload||{};if(!a?.uid||!p.relation)return;const t=await resolveUid(p.handle||'');if(t&&t!==a.uid)await setDoc(doc(db,'users',a.uid,'kinships',t),{targetUid:t,targetHandle:slug(p.handle||''),relation:String(p.relation).slice(0,30),updatedAt:serverTimestamp()},{merge:true}).catch(()=>{});});

window.addEventListener('message',async(ev)=>{const d:any=ev.data||{};if(d.type!=='social-login')return;const {getAuth,signInWithPopup,GoogleAuthProvider,FacebookAuthProvider,TwitterAuthProvider}=await import('firebase/auth');const p=d.payload?.provider;const prov=p==='facebook'?new FacebookAuthProvider():p==='twitter'?new TwitterAuthProvider():new GoogleAuthProvider();await signInWithPopup(getAuth(),prov).catch(()=>{});});
