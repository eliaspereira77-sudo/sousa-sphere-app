// recommendations_hub.js — recomendações a partir de public_profiles.
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { auth, db } from '../src/lib/firebase.ts';
import { FOUNDER_HANDLE, resolveProfileByHandle, toggleFollow } from './follow_service.js';

const handleOf = (profile) => profile.handle || profile.username || profile.slug || '';
const isFounder = (profile) => handleOf(profile) === FOUNDER_HANDLE;

function normalize(uid, data, followingIds) {
  const profile = { uid, ...data };
  profile.handle = handleOf(profile) || (data?.isFounder ? FOUNDER_HANDLE : '');
  profile.displayName = profile.displayName || profile.name || profile.handle || 'Usuário';
  profile.followersCount = Math.max(0, Number(profile.followersCount) || 0);
  profile.following = followingIds.has(uid);
  profile.isFollowing = profile.following;
  return profile;
}

export async function fetchRecommendations(actorUid = auth.currentUser?.uid, { limitCount = 20 } = {}) {
  const [profilesSnap, followingSnap, founder] = await Promise.all([
    getDocs(query(collection(db, 'public_profiles'), limit(100))),
    actorUid
      ? getDocs(query(collection(db, 'socialConnections'), where('ownerId', '==', actorUid), where('type', '==', 'following')))
      : Promise.resolve(null),
    resolveProfileByHandle(FOUNDER_HANDLE).catch(() => null),
  ]);
  const followingIds = new Set();
  followingSnap?.forEach((item) => { if (item.data().targetId) followingIds.add(item.data().targetId); });
  const byUid = new Map();
  profilesSnap.forEach((item) => byUid.set(item.id, normalize(item.id, item.data(), followingIds)));
  if (founder?.uid && !byUid.has(founder.uid)) byUid.set(founder.uid, normalize(founder.uid, founder, followingIds));
  return [...byUid.values()]
    .filter((profile) => profile.uid !== actorUid)
    .filter((profile) => isFounder(profile) || !followingIds.has(profile.uid))
    .sort((a, b) => Number(isFounder(b)) - Number(isFounder(a)) || b.followersCount - a.followersCount)
    .slice(0, limitCount);
}

export function renderRecommendations(container, recommendations, actorUid = auth.currentUser?.uid) {
  if (!container) return;
  container.replaceChildren();
  recommendations.forEach((profile) => {
    const card = document.createElement('article');
    card.className = 'recommendation-card';
    card.dataset.uid = profile.uid;
    card.dataset.handle = profile.handle || '';
    const name = document.createElement('strong');
    name.textContent = profile.displayName;
    const handle = document.createElement('span');
    handle.textContent = profile.handle ? `@${profile.handle}` : '';
    const button = document.createElement('button');
    button.type = 'button';
    const paint = () => {
      button.textContent = profile.following ? 'Deixar de seguir' : 'Seguir';
      button.setAttribute('aria-pressed', String(Boolean(profile.following)));
    };
    paint();
    button.addEventListener('click', async () => {
      const currentActorUid = actorUid || auth.currentUser?.uid;
      if (!currentActorUid) return;
      button.disabled = true;
      try {
        const result = await toggleFollow(currentActorUid, profile.uid);
        profile.following = result.following;
        profile.isFollowing = result.following;
        paint();
      } finally { button.disabled = false; }
    });
    card.append(name, handle, button);
    container.append(card);
  });
}

let scanRegistered = false;
export async function mountRecommendationsHub(container, options = {}) {
  const root = typeof container === 'string'
    ? document.querySelector(container)
    : container || document.querySelector('[data-recommendations-hub], #recommendations-hub');
  if (!root) return null;
  const refresh = async () => {
    const actorUid = options.actorUid || auth.currentUser?.uid;
    const recommendations = await fetchRecommendations(actorUid, options);
    renderRecommendations(root, recommendations, actorUid);
    return recommendations;
  };
  if (!scanRegistered && typeof window !== 'undefined' && window.SOUSA_SCAN?.registerLoop) {
    window.SOUSA_SCAN.registerLoop('recommendations-hub', refresh);
    scanRegistered = true;
  }
  await refresh();
  return { refresh };
}

export default mountRecommendationsHub;
