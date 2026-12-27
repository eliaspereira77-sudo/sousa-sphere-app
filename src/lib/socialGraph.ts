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
      const snap = await getDocs(type ? query(col, where('ownerId', '==', uid)) : col);
      return type ? snap.docs.filter((d) => d.data().relation === type).length : snap.size;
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

// Sininho: nao lidas gravadas na nuvem.
if(typeof window!=='undefined'){
window.addEventListener('message',async(ev)=>{if(((ev.origin!==window.location.origin&&ev.origin!=='null')&&ev.origin!=='null'))return;
const d:any=ev.data||{};
if(d.type!=='notifications-request')return;
const actor=(window as any).__sousaActor as Actor;
if(!db||!actor?.uid){(ev.source as any)?.postMessage({type:'notifications-result',unread:0,items:[]},'*');return;}
try{
const snap=await getDocs(collection(db,'users',actor.uid,'notifications'));
const items=snap.docs.map((x)=>({id:x.id,...x.data()})).filter((x:any)=>x.read!==true);
(ev.source as any)?.postMessage({type:'notifications-result',unread:items.length,items:items.slice(0,20)}, '*');
}catch{(ev.source as any)?.postMessage({type:'notifications-result',unread:0,items:[]}, '*');}
});
}

// @usuario automatico unico a partir do nome, com troca posterior.
export function normalizeHandle(raw:string){
const base=String(raw||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'')
.toLowerCase().replace(/^@/,'').replace(/[^a-z0-9._]+/g,'')
.replace(/^[._]+|[._]+$/g,'').slice(0,24);
return base.length>=3?base:(base+'sousa').slice(0,24);
}
export async function claimHandle(actor:Actor,desired?:string){
if(!db||!actor?.uid)return'';
const base=normalizeHandle(desired||actor.handle||actor.displayName||'usuario');
for(let i=0;i<100;i++){
const cand=i===0?base:(base.slice(0,24-String(i).length)+i);
const ref=doc(db,'public_profiles',cand);
const snap=await getDoc(ref).catch(()=>null);
const owner=snap?.exists()?String(snap.data().uid||''):'';
if(owner&&owner!==actor.uid)continue;
const old=slug(actor.handle||'');
const prev=old&&old!==cand?await getDoc(doc(db,'public_profiles',old)).catch(()=>null):null;
const data=prev?.exists()&&String(prev.data().uid||'')===actor.uid?prev.data():{};
await setDoc(ref,{...data,uid:actor.uid,handle:cand,
displayName:actor.displayName||data.displayName||'Usuario SOUSA',
photoURL:actor.photoURL||data.photoURL||'',updatedAt:serverTimestamp()},{merge:true});
await setDoc(doc(db,'users',actor.uid),{handle:cand,updatedAt:serverTimestamp()},{merge:true}).catch(()=>{});
if(old&&old!==cand&&prev?.exists()&&String(prev.data().uid||'')===actor.uid){
await deleteDoc(doc(db,'public_profiles',old)).catch(()=>{});}
actor.handle=cand;return cand;
}
return'';
}
if(typeof window!=='undefined'){
window.addEventListener('message',async(ev)=>{if(((ev.origin!==window.location.origin&&ev.origin!=='null')&&ev.origin!=='null'))return;
const d:any=ev.data||{};
if(d.type!=='handle-change'&&d.type!=='handle-ensure')return;
const actor=(window as any).__sousaActor as Actor;
if(!actor?.uid)return;
try{
let handle=slug(actor.handle||'');
if(d.type==='handle-change'||!handle){handle=await claimHandle(actor,d.handle);}
else{
const snap=db?await getDoc(doc(db,'public_profiles',handle)).catch(()=>null):null;
const owner=snap?.exists()?String(snap.data().uid||''):'';
if(!snap?.exists()||(owner&&owner!==actor.uid))handle=await claimHandle(actor,handle);
}
(ev.source as any)?.postMessage({type:'handle-result',ok:!!handle,handle}, '*');
}catch{(ev.source as any)?.postMessage({type:'handle-result',ok:false,handle:''}, '*');}
});
}

window.addEventListener('message',async(ev)=>{if(((ev.origin!==window.location.origin&&ev.origin!=='null')&&ev.origin!=='null'))return;const d:any=ev.data||{};if(d.type==='social-login'&&d.payload?.provider==='microsoft'){const {getAuth,signInWithRedirect,OAuthProvider}=await import('firebase/auth');await signInWithRedirect(getAuth(),new OAuthProvider('microsoft.com')).catch(()=>{});}});

window.addEventListener('message',async(ev)=>{if(((ev.origin!==window.location.origin&&ev.origin!=='null')&&ev.origin!=='null'))return;const d:any=ev.data||{};if(d.type==='password-reset'){const c=String(d.payload?.contact||'');if(c.includes('@')){const {getAuth,sendPasswordResetEmail}=await import('firebase/auth');await sendPasswordResetEmail(getAuth(),c).catch(()=>{});}}if(d.type==='verify-code'&&db){const a:any=(window as any).__sousaActor;if(a?.uid)await setDoc(doc(db,'users',a.uid,'verification','code'),{status:'submitted',updatedAt:serverTimestamp()},{merge:true}).catch(()=>{});}});

// Confirmar e-mail/WhatsApp: aviso no app, consentimento LGPD, sem expor numero.
window.addEventListener('message',async(ev)=>{if(((ev.origin!==window.location.origin&&ev.origin!=='null')&&ev.origin!=='null'))return;const d:any=ev.data||{};if(d.type==='verify-email-resend'){const {getAuth,sendEmailVerification}=await import('firebase/auth');const u=getAuth().currentUser;if(u&&!u.emailVerified)await sendEmailVerification(u).catch(()=>{});}if(d.type==='verify-whatsapp'&&db){const a:any=(window as any).__sousaActor;if(a?.uid)await setDoc(doc(db,'users',a.uid,'verification','whatsapp'),{channel:'whatsapp',consent:true,status:'pending',updatedAt:serverTimestamp()},{merge:true}).catch(()=>{});}});

// Metricas sempre respondem e marcam perfil proprio (sem auto-recomendacao).
window.addEventListener('message',async(ev)=>{if(((ev.origin!==window.location.origin&&ev.origin!=='null')&&ev.origin!=='null'))return;const d=ev.data||{};if(d.type!=='profile-metrics')return;const h=d.payload?.handle||d.handle||'eliaspereira77';const a=(window as any).__sousaActor;const metrics=await profileMetrics(h).catch(()=>({followers:0,following:0,friends:0,views:0}));const uid=await resolveUid(h).catch(()=> '');const self=!!a&&(a.uid===uid||slug(a.handle||'')===slug(h));(ev.source as Window)?.postMessage({type:'profile-metrics-result',metrics,self}, '*');});
if (typeof window !== 'undefined') window.addEventListener('message', async (ev) => {
  const d: any = ev.data || {}; const a: any = (window as any).__sousaActor; const p: any = d.payload || d;
  const reply = (m: any) => { (ev.source as any)?.postMessage(m, '*'); document.querySelectorAll('iframe').forEach((f: any) => f.contentWindow?.postMessage(m, '*')); };
  if (!a && d.type !== 'profile-metrics') return;
  if (d.type === 'friend-request') reply({ type: 'friend-request-result', ok: await sendFriendRequest(a, p.target || p.handle || '').catch(() => false) });
  if (d.type === 'friend-respond') reply({ type: 'friend-respond-result', ok: await respondFriendRequest(a, p.fromUid || '', !!p.accept).catch(() => false) });
  if (d.type === 'profile-view') await recordProfileView(a, p.handle || '');
  if (d.type === 'profile-metrics') reply({ type: 'profile-metrics-result', handle: p.handle || '', metrics: await Promise.race([profileMetrics(p.handle || p.uid || ''), new Promise((r) => setTimeout(() => r({ followers: 0, following: 0, friends: 0, views: 0, recommendationViews: 0 }), 6000))]).catch(() => ({ followers: 0, following: 0, friends: 0, views: 0, recommendationViews: 0 })) });
});

// Presenca unica Firestore (public_profiles.lastSeen) para Radar e Messenger: so perfil publico.
let __presTimer: any = null;
async function __sendPresence() { try { if (!db) return; const s = await getDocs(collection(db, 'public_profiles')); const now = Date.now(); const seen = new Set<string>(); const people = s.docs.map((x: any) => { const v: any = x.data() || {}; const ms = v.lastSeen?.toMillis ? v.lastSeen.toMillis() : (v.lastSeen?.seconds ? v.lastSeen.seconds * 1000 : 0); return { uid: v.uid || x.id, name: v.displayName || v.name || '', handle: String(v.handle || '').replace(/^@/, '').toLowerCase(), photoURL: v.photoURL || '', online: v.online === true || (!!ms && now - ms < 150000), lastSeenMs: ms }; }).filter((p: any) => p.handle && !seen.has(p.handle) && seen.add(p.handle)).sort((a: any, b: any) => Number(b.online) - Number(a.online) || b.lastSeenMs - a.lastSeenMs); document.querySelectorAll('iframe').forEach((f: any) => f.contentWindow?.postMessage({ type: 'presence-data', people }, '*')); } catch {} }
if (typeof window !== 'undefined') window.addEventListener('message', (ev) => { if ((ev.origin !== window.location.origin && ev.origin !== 'null')) return; const d: any = ev.data || {}; if (d.type !== 'presence-request') return; void __sendPresence(); if (!__presTimer) __presTimer = setInterval(() => void __sendPresence(), 20000); });
// Grau de parentesco: so quem informa grava, no proprio espaco (LGPD).
window.addEventListener('message',async(ev)=>{if(((ev.origin!==window.location.origin&&ev.origin!=='null')&&ev.origin!=='null'))return;const d:any=ev.data||{};if(d.type!=='kinship-set'||!db)return;const a:any=(window as any).__sousaActor;const p=d.payload||{};if(!a?.uid||!p.relation)return;const t=await resolveUid(p.handle||'');if(t&&t!==a.uid)await setDoc(doc(db,'users',a.uid,'kinships',t),{targetUid:t,targetHandle:slug(p.handle||''),relation:String(p.relation).slice(0,30),updatedAt:serverTimestamp()},{merge:true}).catch(()=>{});});

window.addEventListener('message',async(ev)=>{if(((ev.origin!==window.location.origin&&ev.origin!=='null')&&ev.origin!=='null'))return;const d:any=ev.data||{};if(d.type!=='social-login')return;const {getAuth,signInWithRedirect,GoogleAuthProvider,FacebookAuthProvider,TwitterAuthProvider}=await import('firebase/auth');const p=d.payload?.provider;const prov=p==='facebook'?new FacebookAuthProvider():p==='twitter'?new TwitterAuthProvider():new GoogleAuthProvider();await signInWithRedirect(getAuth(),prov).catch(()=>{});});
