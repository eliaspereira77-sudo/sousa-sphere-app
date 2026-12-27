import { collection, getDocs } from 'firebase/firestore';
import { auth, db } from '../src/lib/firebase.ts';
import { getRealConnectionCounts } from './follow_service.js';

// Metrics Hub: contadores reais e isolados.
// Cada fonte (perfis, conexões do target, notificações) falha sozinha:
// o contador indisponível fica null e os demais continuam renderizando.
// Nenhum número é inventado e nenhum contador de outro usuário é exibido
// como se fosse do usuário autenticado.

const COLLECTIONS = { publicProfiles: 'public_profiles', users: 'users', notifications: 'notifications' };
const COUNTER_IDS = {
  profiles: ['metricsProfilesCount', 'profilesCount'],
  followers: ['topProfileFollowersCounter', 'menuFollowersCount', 'metricsFollowersCount', 'followersCount'],
  following: ['menuFollowingCount', 'metricsFollowingCount', 'followingCount'],
  notifications: ['metricsNotificationsCount', 'notificationsCount'],
  unreadNotifications: ['metricsUnreadNotificationsCount', 'unreadNotificationsCount', 'notificationsUnreadCount'],
};

function settledValue(result, fallback = null) {
  return result?.status === 'fulfilled' ? result.value : fallback;
}

async function fetchProfilesCount() {
  const snap = await getDocs(collection(db, COLLECTIONS.publicProfiles));
  return snap.size;
}

async function fetchNotifications(targetUid) {
  if (!targetUid) return { notifications: null, unreadNotifications: null };
  const snap = await getDocs(collection(db, COLLECTIONS.users, targetUid, COLLECTIONS.notifications));
  let unreadNotifications = 0;
  snap.forEach((item) => { if (item.data()?.read !== true) unreadNotifications += 1; });
  return { notifications: snap.size, unreadNotifications };
}

// targetUid: perfil cujos seguidores/seguindo serão contados.
// Sem target, usa o usuário autenticado (auth.currentUser).
// Notificações são privadas: se o target não for o autenticado e as
// regras negarem a leitura, só esse contador fica null.
export async function fetchRealMetrics(targetUid = auth.currentUser?.uid || null) {
  const authUid = auth.currentUser?.uid || null;
  const target = targetUid || authUid;
  const [profilesResult, connectionsResult, notificationsResult] = await Promise.allSettled([
    fetchProfilesCount(),
    target ? getRealConnectionCounts(target) : Promise.resolve(null),
    fetchNotifications(target),
  ]);
  const profiles = settledValue(profilesResult);
  const connections = settledValue(connectionsResult);
  const notificationCounts = settledValue(notificationsResult, { notifications: null, unreadNotifications: null });
  return {
    authUid,
    targetUid: target,
    uid: target,
    profiles,
    profilesCount: profiles,
    followers: connections?.followers ?? null,
    followersCount: connections?.followers ?? null,
    following: connections?.following ?? null,
    followingCount: connections?.following ?? null,
    notifications: notificationCounts.notifications,
    notificationsCount: notificationCounts.notifications,
    unread: notificationCounts.unreadNotifications,
    unreadNotifications: notificationCounts.unreadNotifications,
  };
}

function setCounter(root, key, value) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return;
  const text = String(Number(value));
  (COUNTER_IDS[key] || []).forEach((id) => {
    const el = root.getElementById ? root.getElementById(id) : root.querySelector?.(`#${id}`);
    if (el) el.textContent = text;
  });
  root.querySelectorAll?.(`[data-metric="${key}"]`).forEach((el) => { el.textContent = text; });
}

// Renderiza cada contador de forma isolada: valor null não apaga nem
// bloqueia os outros contadores já exibidos.
export function renderMetrics(root = document, metrics = {}) {
  const scope = root && typeof root.querySelectorAll === 'function' ? root : document;
  ['profiles', 'followers', 'following', 'notifications', 'unreadNotifications'].forEach((key) => {
    try { setCounter(scope, key, metrics[key]); } catch (error) { console.warn('[metrics_hub] contador', key, error); }
  });
  if (typeof document !== 'undefined') {
    document.dispatchEvent(new CustomEvent('sousa:metrics', { detail: metrics }));
  }
  return metrics;
}

export const renderMetricCounters = renderMetrics;

function resolveRoot(container) {
  if (!container) return document;
  if (typeof container === 'string') return document.querySelector(container) || document;
  return container;
}

export async function refreshMetricsHub(container, targetUid) {
  const root = resolveRoot(container);
  const target = targetUid ?? root?.dataset?.metricsTargetUid ?? undefined;
  const metrics = await fetchRealMetrics(target);
  return renderMetrics(root, metrics);
}

export const refresh = refreshMetricsHub;

let mounted = false;

export function mountMetricsHub(container, options = {}) {
  const root = resolveRoot(container);
  const run = () => refreshMetricsHub(root, options.targetUid).catch((error) => {
    console.warn('[metrics_hub] refresh', error);
    return null;
  });
  if (!mounted) {
    mounted = true;
    window.SOUSA_SCAN?.registerLoop?.('metrics-hub', run);
  }
  run();
  return { root, refresh: run };
}

export default { fetchRealMetrics, renderMetrics, renderMetricCounters, refreshMetricsHub, refresh, mountMetricsHub };
