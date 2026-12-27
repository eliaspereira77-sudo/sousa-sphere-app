// follow_service.js — serviço de seguir/deixar de seguir (SOUSA_SCAN).
// Coleções: public_profiles, users/{uid}/socialConnections, users/{uid}/notifications.
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import { auth, db } from '../src/lib/firebase.ts';

export const FOUNDER_HANDLE = 'eliaspereira77';
const countOf = (data, field) => Math.max(0, Number(data?.[field]) || 0);
const connectionsOf = (uid) => collection(db, 'users', uid, 'socialConnections');
const followingRef = (actorUid, targetUid) => doc(db, 'users', actorUid, 'socialConnections', `following_${targetUid}`);
const followerRef = (actorUid, targetUid) => doc(db, 'users', targetUid, 'socialConnections', `follower_${actorUid}`);
const notificationRef = (actorUid, targetUid) => doc(db, 'users', targetUid, 'notifications', `follow_${actorUid}`);

export async function resolveProfileByHandle(handle = FOUNDER_HANDLE) {
  for (const field of ['handle', 'username', 'slug']) {
    const snap = await getDocs(query(collection(db, 'public_profiles'), where(field, '==', handle), limit(1)));
    if (!snap.empty) return { uid: snap.docs[0].id, ...snap.docs[0].data() };
  }
  return null;
}

export async function isFollowing(actorUid, targetUid) {
  if (!actorUid || !targetUid || actorUid === targetUid) return false;
  return (await getDoc(followingRef(actorUid, targetUid))).exists();
}

export async function getFollowingIds(actorUid) {
  const ids = new Set();
  if (!actorUid) return ids;
  const snap = await getDocs(connectionsOf(actorUid));
  snap.forEach((item) => {
    const data = item.data();
    if ((data.relation || data.type) === 'following' && data.targetId) ids.add(data.targetId);
  });
  return ids;
}

export async function getRealConnectionCounts(uid) {
  const counts = { followers: 0, following: 0, followersCount: 0, followingCount: 0 };
  if (!uid) return counts;
  const snap = await getDocs(connectionsOf(uid));
  snap.forEach((item) => {
    const type = item.data().relation || item.data().type;
    if (type === 'follower') counts.followers += 1;
    if (type === 'following') counts.following += 1;
  });
  counts.followersCount = counts.followers;
  counts.followingCount = counts.following;
  return counts;
}

export function renderCounters(uid, counts, root = document) {
  if (!uid || !counts || !root?.querySelectorAll) return;
  root.querySelectorAll(`[data-follow-count][data-uid="${uid}"]`).forEach((el) => {
    const kind = el.getAttribute('data-follow-count');
    if (kind === 'followers' || kind === 'followersCount') el.textContent = String(counts.followersCount);
    if (kind === 'following' || kind === 'followingCount') el.textContent = String(counts.followingCount);
  });
}

export async function syncFollowCounts(uid, root = document) {
  const counts = await getRealConnectionCounts(uid);
  renderCounters(uid, counts, root);
  return counts;
}
export const sync = syncFollowCounts;

export async function toggleFollow(actorUid, targetUid) {
  if (actorUid && typeof actorUid === 'object') ({ actorUid, targetUid } = actorUid);
  if (!targetUid) { targetUid = actorUid; actorUid = auth.currentUser?.uid; }
  if (!actorUid || !targetUid) throw new Error('toggleFollow: actorUid e targetUid são obrigatórios.');
  if (actorUid === targetUid) throw new Error('toggleFollow: não é possível seguir a si mesmo.');
  const actorProfileRef = doc(db, 'public_profiles', actorUid);
  const targetProfileRef = doc(db, 'public_profiles', targetUid);
  return runTransaction(db, async (tx) => {
    const [followingSnap, actorSnap, targetSnap] = await Promise.all([
      tx.get(followingRef(actorUid, targetUid)), tx.get(actorProfileRef), tx.get(targetProfileRef),
    ]);
    const wasFollowing = followingSnap.exists();
    const delta = wasFollowing ? -1 : 1;
    const actorFollowingCount = Math.max(0, countOf(actorSnap.data(), 'followingCount') + delta);
    const targetFollowersCount = Math.max(0, countOf(targetSnap.data(), 'followersCount') + delta);
    if (wasFollowing) {
      tx.delete(followingRef(actorUid, targetUid));
      tx.delete(followerRef(actorUid, targetUid));
    } else {
      const actor = actorSnap.data() || {};
      tx.set(followingRef(actorUid, targetUid), {
        ownerId: actorUid, relation: 'following', type: 'following', targetId: targetUid, createdAt: serverTimestamp(),
      });
      tx.set(followerRef(actorUid, targetUid), {
        ownerId: targetUid, relation: 'follower', type: 'follower', targetId: actorUid, createdAt: serverTimestamp(),
      });
      tx.set(notificationRef(actorUid, targetUid), {
        type: 'follow', actorUid, targetId: targetUid, read: false,
        actorName: actor.displayName || auth.currentUser?.displayName || '',
        actorHandle: actor.handle || actor.username || actor.slug || '',
        actorPhoto: actor.photoURL || actor.avatarUrl || auth.currentUser?.photoURL || '',
        createdAt: serverTimestamp(),
      });
    }
    if (actorSnap.exists()) tx.update(actorProfileRef, { followingCount: actorFollowingCount, updatedAt: serverTimestamp() });
    if (targetSnap.exists()) tx.update(targetProfileRef, { followersCount: targetFollowersCount, updatedAt: serverTimestamp() });
    return { following: !wasFollowing, actorFollowingCount, targetFollowersCount };
  });
}

let scanRegistered = false;
export function mountFollowService(root = document) {
  const syncAll = async () => {
    const uids = new Set([...root.querySelectorAll('[data-follow-count][data-uid]')].map((el) => el.getAttribute('data-uid')));
    await Promise.all([...uids].filter(Boolean).map((uid) => syncFollowCounts(uid, root)));
  };
  root.querySelectorAll('[data-follow-toggle]').forEach((button) => {
    if (button.dataset.followBound) return;
    button.dataset.followBound = '1';
    button.addEventListener('click', async () => {
      const targetUid = button.getAttribute('data-follow-toggle');
      const actorUid = auth.currentUser?.uid;
      if (!actorUid || !targetUid) return;
      button.disabled = true;
      try {
        const { following } = await toggleFollow(actorUid, targetUid);
        button.textContent = following ? 'Deixar de seguir' : 'Seguir';
        button.setAttribute('aria-pressed', String(following));
        await Promise.all([syncFollowCounts(actorUid, root), syncFollowCounts(targetUid, root)]);
      } finally { button.disabled = false; }
    });
  });
  if (!scanRegistered && typeof window !== 'undefined' && window.SOUSA_SCAN?.registerLoop) {
    window.SOUSA_SCAN.registerLoop('follow-service', syncAll);
    scanRegistered = true;
  }
  void syncAll();
  return { sync: syncAll, toggleFollow, isFollowing, getRealConnectionCounts };
}

export default mountFollowService;
