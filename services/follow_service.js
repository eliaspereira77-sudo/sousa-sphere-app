// follow_service.js — serviço de seguir/deixar de seguir (SOUSA_SCAN).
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
const PROFILES = 'public_profiles';
const CONNECTIONS = 'socialConnections';
const NOTIFICATIONS = 'notifications';

const followingId = (actorUid, targetUid) => `following_${actorUid}_${targetUid}`;
const followerId = (actorUid, targetUid) => `follower_${targetUid}_${actorUid}`;
const followNotificationId = (actorUid, targetUid) => `follow_${actorUid}_${targetUid}`;
const countOf = (data, field) => Math.max(0, Number(data?.[field]) || 0);

export async function resolveProfileByHandle(handle = FOUNDER_HANDLE) {
  for (const field of ['handle', 'username', 'slug']) {
    const snap = await getDocs(query(collection(db, PROFILES), where(field, '==', handle), limit(1)));
    if (!snap.empty) return { uid: snap.docs[0].id, ...snap.docs[0].data() };
  }
  return null;
}

export async function isFollowing(actorUid, targetUid) {
  if (!actorUid || !targetUid || actorUid === targetUid) return false;
  const snap = await getDoc(doc(db, CONNECTIONS, followingId(actorUid, targetUid)));
  return snap.exists();
}

export async function getRealConnectionCounts(uid) {
  const counts = { followers: 0, following: 0, followersCount: 0, followingCount: 0 };
  if (!uid) return counts;
  const snap = await getDocs(query(collection(db, CONNECTIONS), where('ownerId', '==', uid)));
  snap.forEach((item) => {
    const { type } = item.data();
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
  const followingRef = doc(db, CONNECTIONS, followingId(actorUid, targetUid));
  const followerRef = doc(db, CONNECTIONS, followerId(actorUid, targetUid));
  const actorRef = doc(db, PROFILES, actorUid);
  const targetRef = doc(db, PROFILES, targetUid);
  const notificationRef = doc(db, NOTIFICATIONS, followNotificationId(actorUid, targetUid));
  return runTransaction(db, async (tx) => {
    const [followingSnap, actorSnap, targetSnap] = await Promise.all([
      tx.get(followingRef), tx.get(actorRef), tx.get(targetRef),
    ]);
    const wasFollowing = followingSnap.exists();
    const delta = wasFollowing ? -1 : 1;
    const actorFollowingCount = Math.max(0, countOf(actorSnap.data(), 'followingCount') + delta);
    const targetFollowersCount = Math.max(0, countOf(targetSnap.data(), 'followersCount') + delta);
    if (wasFollowing) {
      tx.delete(followingRef);
      tx.delete(followerRef);
    } else {
      tx.set(followingRef, { ownerId: actorUid, type: 'following', targetId: targetUid, createdAt: serverTimestamp() });
      tx.set(followerRef, { ownerId: targetUid, type: 'follower', targetId: actorUid, createdAt: serverTimestamp() });
      tx.set(notificationRef, {
        recipientId: targetUid, actorId: actorUid, type: 'follow', read: false, createdAt: serverTimestamp(),
      });
    }
    if (actorSnap.exists()) tx.update(actorRef, { followingCount: actorFollowingCount });
    if (targetSnap.exists()) tx.update(targetRef, { followersCount: targetFollowersCount });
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
