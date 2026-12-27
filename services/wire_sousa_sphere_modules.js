// wire_sousa_sphere_modules.js — pluga os 3 módulos de services no principal pós-login.
// Não altera login, ponte (LivePreviewFrame/postMessage) nem Perfil #1: só monta
// follow/metrics/recommendations no documento principal (iframe) já autenticado,
// criando os IDs top/menu (e demais contadores) apenas se faltarem.
import { mountFollowService } from './follow_service.js';
import { mountMetricsHub } from './metrics_hub.js';
import { mountRecommendationsHub } from './recommendations_hub.js';

const COUNTER_IDS = [
  'metricsFollowers',
  'metricsFollowing',
  'metricsNotifications',
  'topProfileFollowersCounter',
  'topProfileFollowersText',
  'menuFollowersCount',
  'menuFollowingCount',
];

function principalDocument() {
  const frames = document.querySelectorAll('iframe');
  for (const frame of frames) {
    try {
      const doc = frame.contentDocument;
      if (doc && (doc.getElementById('menuFollowersCount') || doc.getElementById('topProfileFollowersCounter'))) {
        return doc;
      }
    } catch {
      // iframe de outra origem: ignora e tenta o próximo.
    }
  }
  return null;
}

function ensureIds(doc) {
  const missing = COUNTER_IDS.filter((id) => !doc.getElementById(id));
  if (missing.length) {
    const holder = doc.createElement('div');
    holder.id = 'sousa-sphere-modules-counters';
    holder.hidden = true;
    holder.setAttribute('aria-hidden', 'true');
    for (const id of missing) {
      const span = doc.createElement('span');
      span.id = id;
      span.textContent = '0';
      holder.append(span);
    }
    (doc.body || doc.documentElement).append(holder);
  }
  let recommendations = doc.getElementById('recommendations-hub');
  if (!recommendations) {
    recommendations = doc.createElement('section');
    recommendations.id = 'recommendations-hub';
    recommendations.setAttribute('data-recommendations-hub', '');
    recommendations.setAttribute('aria-label', 'Recomendações');
    (doc.body || doc.documentElement).append(recommendations);
  }
  return recommendations;
}

export function wireSousaSphereModules({ db, user, targetUid } = {}) {
  const actorUid = user && user.uid;
  const profileUid = targetUid || actorUid;
  if (!db || !actorUid || !profileUid) {
    return { destroy() {} };
  }
  let destroyed = false;
  let timer = null;
  let tries = 0;
  const mounted = [];
  const mount = (doc) => {
    const recommendations = ensureIds(doc);
    mounted.push(mountFollowService(doc));
    mounted.push(mountMetricsHub(doc, { targetUid: profileUid }));
    // mountRecommendationsHub é async; guarda a promise para refresh futuro.
    mounted.push(mountRecommendationsHub(recommendations, { actorUid }));
  };
  const attempt = () => {
    if (destroyed) return;
    const doc = principalDocument();
    if (doc) {
      mount(doc);
      return;
    }
    tries += 1;
    if (tries >= 60) {
      // Sem iframe principal: monta no documento atual, criando os IDs que faltam.
      mount(document);
      return;
    }
    timer = setTimeout(attempt, 500);
  };
  attempt();
  return {
    destroy() {
      destroyed = true;
      if (timer) clearTimeout(timer);
    },
    refresh() {
      for (const item of mounted) {
        if (item && typeof item.refresh === 'function') item.refresh();
        if (item && typeof item.then === 'function') item.then((m) => m && m.refresh && m.refresh());
      }
    },
  };
}

export default wireSousaSphereModules;
