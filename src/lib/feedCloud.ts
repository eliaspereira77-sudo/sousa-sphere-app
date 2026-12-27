/* SOUSA Sphere — Feed na nuvem (fim da bolha localStorage).
   Lei SSOT: módulo único, <= 350 linhas, zero duplicidade.
   Identidade: Azul Soberano #0A1642 · Branco #FFFFFF · Dourado #FFD700.
   Regra 0800: coleção `posts` no Firestore já existente; vídeo continua
   no Supabase Free (URL permanente), imagem continua otimizada WebP.
   Abas: Global (cronológico), Seguindo (filtro por autores seguidos),
   Destaques (mesma base, ordenação por interação no cliente).
   Otimizado para realme Note 50: limite de 50, sem leitura infinita. */
import {
  addDoc, collection, doc, getDoc, getDocs, increment, limit, onSnapshot,
  orderBy, query, serverTimestamp, setDoc, updateDoc, deleteDoc,
} from 'firebase/firestore';
import { db } from './firebase';
import { sendInteractionNotification } from './socialDiscovery';

export type FeedTab = 'global' | 'seguindo' | 'destaques';
export type ReactionKind = 'like' | 'dislike';

export interface CloudPost {
  id: string;
  authorUid: string;
  authorName: string;
  authorHandle: string;
  authorPhoto: string;
  content: string;
  mediaKind: 'none' | 'image' | 'video';
  mediaUrl: string; mediaDataUrl?: string; mediaChunks?: number; localId?: string;
  likes: number;
  dislikes: number;
  comments: number;
  shares: number;
  createdAtMs: number;
}

export interface CloudComment {
  id: string;
  authorUid: string;
  authorName: string;
  authorHandle: string;
  text: string;
  createdAtMs: number;
}

export interface PostAuthor {
  uid: string; displayName: string; handle: string; photoURL?: string;
}

const FEED_LIMIT = 50;

function text(raw: unknown, max: number): string {
  return String(raw ?? '').replace(/<[^>]*>/g, '').trim().slice(0, max);
}

function toMs(raw: unknown): number {
  const v = raw as { toMillis?: () => number } | number | undefined;
  if (typeof v === 'number') return v;
  return v && typeof v.toMillis === 'function' ? v.toMillis() : Date.now();
}

function toPost(id: string, v: Record<string, unknown>): CloudPost {
  const mediaUrl = text(v.mediaUrl, 2000);
  return {
    id,
    authorUid: text(v.authorUid, 128),
    authorName: text(v.authorName, 100) || 'Membro SOUSA Sphere',
    authorHandle: text(v.authorHandle, 40),
    authorPhoto: text(v.authorPhoto, 500000),
    content: text(v.content, 5000),
    mediaKind: mediaUrl
      ? (v.mediaKind === 'video' ? 'video' : 'image') : 'none',
    mediaUrl: mediaUrl.startsWith('https://') ? mediaUrl : '',
    likes: Number(v.likes ?? 0) || 0,
    dislikes: Number(v.dislikes ?? 0) || 0,
    comments: Number(v.comments ?? 0) || 0,
    shares: Number(v.shares ?? 0) || 0,
    createdAtMs: toMs(v.createdAt),
  };
}

/* Publicar grava na base compartilhada: todo visitante logado vê,
   não só o aparelho de quem publicou. */
export async function publishCloudPost(
  author: PostAuthor,
  input: { content: string; mediaKind?: 'image' | 'video'; mediaUrl?: string },
): Promise<string> {
  if (!db || !author.uid) throw new Error('feedCloud: sem nuvem ou sem autor');
  const content = text(input.content, 5000);
  const mediaUrl = text(input.mediaUrl, 2000);
  if (!content && !mediaUrl) throw new Error('feedCloud: publicação vazia');
  const ref = await addDoc(collection(db, 'posts'), {
    authorUid: author.uid,
    authorName: text(author.displayName, 100),
    authorHandle: text(author.handle, 40),
    authorPhoto: text(author.photoURL, 500000),
    content,
    mediaKind: mediaUrl ? (input.mediaKind === 'video' ? 'video' : 'image') : 'none',
    mediaUrl: mediaUrl.startsWith('https://') ? mediaUrl : '',
    likes: 0, dislikes: 0, comments: 0, shares: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return ref.id;
}

export function sortFeed(posts: CloudPost[], tab: FeedTab,
  followingIds: string[] = []): CloudPost[] {
  const following = new Set(followingIds);
  const base = tab === 'seguindo'
    ? posts.filter((p) => following.has(p.authorUid)) : posts.slice();
  if (tab === 'destaques') {
    base.sort((a, b) =>
      (b.likes + b.comments * 2 + b.shares * 3)
      - (a.likes + a.comments * 2 + a.shares * 3)
      || b.createdAtMs - a.createdAtMs);
  } else {
    base.sort((a, b) => b.createdAtMs - a.createdAtMs);
  }
  return base;
}

/* Assinatura viva do feed global; Seguindo/Destaques derivam dela
   no cliente (sortFeed), sem custo extra de leitura. */
export function subscribeCloudFeed(
  cb: (posts: CloudPost[]) => void,
): () => void {
  if (!db) { cb([]); return () => {}; }
  const q = query(collection(db, 'posts'),
    orderBy('createdAt', 'desc'), limit(FEED_LIMIT));
  return onSnapshot(q, (snap) => {
    const posts: CloudPost[] = [];
    snap.forEach((d) => posts.push(
      toPost(d.id, d.data() as Record<string, unknown>)));
    cb(posts);
  }, (error) => console.error('[SOUSA Sphere] feed na nuvem falhou', error));
}

/* Curtir / não curtir: reação única por pessoa (reactions/{uid}),
   contador ajustado e notificação ao autor — Elias, 25/12:
   "Não esqueça a notificação de comentário curtidas não curtidas etc". */
export async function reactToPost(
  post: CloudPost, actor: PostAuthor, kind: ReactionKind,
): Promise<ReactionKind | null> {
  if (!db || !post.id || !actor.uid) return null;
  const reactionRef = doc(db, 'posts', post.id, 'reactions', actor.uid);
  const postRef = doc(db, 'posts', post.id);
  const existing = await getDoc(reactionRef);
  const previous = existing.exists()
    ? (existing.data().kind as ReactionKind) : null;
  if (previous === kind) {
    await deleteDoc(reactionRef);
    await updateDoc(postRef, {
      [kind === 'like' ? 'likes' : 'dislikes']: increment(-1),
      updatedAt: serverTimestamp(),
    });
    return null;
  }
  await setDoc(reactionRef, {
    uid: actor.uid, kind, createdAt: serverTimestamp(),
  });
  const delta: Record<string, unknown> = {
    [kind === 'like' ? 'likes' : 'dislikes']: increment(1),
    updatedAt: serverTimestamp(),
  };
  if (previous) {
    delta[previous === 'like' ? 'likes' : 'dislikes'] = increment(-1);
  }
  await updateDoc(postRef, delta);
  await sendInteractionNotification({
    targetUid: post.authorUid, type: kind, actorUid: actor.uid,
    actorName: actor.displayName, actorHandle: actor.handle,
    actorPhoto: actor.photoURL, postId: post.id,
    excerpt: post.content,
  }).catch((e) => console.error('[SOUSA Sphere] aviso de reação falhou', e));
  return kind;
}

export async function commentOnPost(
  post: CloudPost, actor: PostAuthor, rawText: string,
): Promise<string> {
  if (!db || !post.id || !actor.uid) throw new Error('feedCloud: sem nuvem');
  const body = text(rawText, 1000);
  if (!body) throw new Error('feedCloud: comentário vazio');
  const ref = await addDoc(collection(db, 'posts', post.id, 'comments'), {
    authorUid: actor.uid,
    authorName: text(actor.displayName, 100),
    authorHandle: text(actor.handle, 40),
    text: body,
    createdAt: serverTimestamp(),
  });
  await updateDoc(doc(db, 'posts', post.id), {
    comments: increment(1), updatedAt: serverTimestamp(),
  });
  await sendInteractionNotification({
    targetUid: post.authorUid, type: 'comment', actorUid: actor.uid,
    actorName: actor.displayName, actorHandle: actor.handle,
    actorPhoto: actor.photoURL, postId: post.id, excerpt: body,
  }).catch((e) => console.error('[SOUSA Sphere] aviso de comentário falhou', e));
  return ref.id;
}

export function subscribePostComments(
  postId: string, cb: (items: CloudComment[]) => void,
): () => void {
  if (!db || !postId) { cb([]); return () => {}; }
  const q = query(collection(db, 'posts', postId, 'comments'),
    orderBy('createdAt', 'asc'), limit(100));
  return onSnapshot(q, (snap) => {
    const items: CloudComment[] = [];
    snap.forEach((d) => {
      const v = d.data() as Record<string, unknown>;
      items.push({
        id: d.id, authorUid: text(v.authorUid, 128),
        authorName: text(v.authorName, 100) || 'Membro SOUSA Sphere',
        authorHandle: text(v.authorHandle, 40),
        text: text(v.text, 1000), createdAtMs: toMs(v.createdAt),
      });
    });
    cb(items);
  }, (error) => console.error('[SOUSA Sphere] comentários falharam', error));
}

export async function sharePost(post: CloudPost, actor: PostAuthor): Promise<void> {
  if (!db || !post.id || !actor.uid) return;
  await updateDoc(doc(db, 'posts', post.id), {
    shares: increment(1), updatedAt: serverTimestamp(),
  });
  await sendInteractionNotification({
    targetUid: post.authorUid, type: 'share', actorUid: actor.uid,
    actorName: actor.displayName, actorHandle: actor.handle,
    actorPhoto: actor.photoURL, postId: post.id, excerpt: post.content,
  }).catch((e) => console.error('[SOUSA Sphere] aviso de compartilhamento falhou', e));
}

if (typeof window !== 'undefined') window.addEventListener('message', async (ev) => { const d:any=ev.data||{}; const a:any=(window as any).__sousaActor; const p:any=d.payload||d; if(!a) return;
 if(d.type==='feed-publish') await publishCloudPost(a,{content:p.content||p.text||'',mediaKind:p.mediaKind,mediaUrl:p.mediaUrl}).catch(()=>{});
 if(d.type==='feed-react'&&p.post) await reactToPost(p.post,a,p.kind).catch(()=>{});
 if(d.type==='feed-comment'&&p.post) await commentOnPost(p.post,a,p.text||'').catch(()=>{}); });

const videoCache: Record<string, string> = {};
async function publishVideoPost(p: any, a: any) {
  if (!db || !a?.uid) return;
  const dataUrl = String(p.mediaDataUrl || '');
  if (!dataUrl.startsWith('data:video') || dataUrl.length > 12000000) return;
  const localId = String(p.localId || Date.now()).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80) || String(Date.now());
  const postId = 'video_' + a.uid.slice(0, 12) + '_' + localId;
  const size = 600000;
  const total = Math.ceil(dataUrl.length / size);
  const existing = await getDoc(doc(db, 'posts', postId)).catch(() => null);
  if (!existing?.exists()) {
    await setDoc(doc(db, 'posts', postId), {
      authorUid: a.uid, authorName: text(a.displayName, 100), authorHandle: text(a.handle, 40),
      authorPhoto: text(a.photoURL, 2000), content: text(p.content || 'Vídeo', 5000),
      mediaKind: 'video', mediaUrl: '', mediaChunks: total, localId,
      likes: 0, dislikes: 0, comments: 0, shares: 0,
      createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    });
  }
  for (let i = 0; i < total; i++) {
    await setDoc(doc(db, 'posts', postId, 'mediaChunks', String(i).padStart(4, '0')), {
      authorUid: a.uid, index: i, data: dataUrl.slice(i * size, (i + 1) * size),
    }, { merge: true });
  }
  videoCache[postId] = dataUrl;
}
async function assembleVideo(post: CloudPost): Promise<CloudPost> {
  if (!db || !post.mediaChunks) return post;
  if (videoCache[post.id]) return { ...post, mediaKind: 'video', mediaDataUrl: videoCache[post.id] };
  const snap = await getDocs(query(collection(db, 'posts', post.id, 'mediaChunks'), orderBy('index', 'asc'))).catch(() => null);
  if (!snap) return post;
  const parts: string[] = [];
  snap.forEach((d) => { const v: any = d.data(); parts[Number(v.index) || 0] = String(v.data || ''); });
  const joined = parts.join('');
  if (joined.startsWith('data:video')) videoCache[post.id] = joined;
  return { ...post, mediaKind: 'video', mediaDataUrl: joined };
}
let videoFeedStarted = false;
function startVideoFeed() {
  if (videoFeedStarted) return;
  const a: any = (window as any).__sousaActor;
  if (!a?.uid) return;
  videoFeedStarted = true;
  subscribeCloudFeed(async (posts) => {
    const raw = posts as any[];
    const enriched = await Promise.all(raw.map(async (post) => {
      const full = await assembleVideo(post);
      return full;
    }));
    document.querySelectorAll('iframe').forEach((f) => {
      try { f.contentWindow?.postMessage({ type: 'cloud-feed-video', posts: enriched }, window.location.origin); } catch {}
    });
  });
}
if (typeof window !== 'undefined') {
  window.addEventListener('message', async (ev) => {
    const d: any = ev.data || {};
    if (d.type !== 'feed-publish-video') return;
    const a: any = (window as any).__sousaActor;
    await publishVideoPost(d.payload || d, a).catch((e) => console.error('[video-cloud]', e));
  });
  window.setInterval(startVideoFeed, 4000);
}
