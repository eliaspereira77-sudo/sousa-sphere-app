/* metrics_hub.js - metricas reais SOUSA Sphere (<100 linhas, zero ficticio).
   Colecoes reais (host le Firestore, este modulo so exibe):
   public_profiles (total perfis), users/{uid}/socialConnections
   (relation follower|following), users/{uid}/notifications (read),
   recomendacoes = radar-results reais. Sem dado do host = nao inventa:
   contadores top/menu ficam com o valor real ja hidratado. */
(function () {
  'use strict';
  if (window.SOUSA_METRICS) return;
  var state = { profiles: null, followers: null, following: null,
    notifications: null, unread: null, recommendations: null };
  var started = false;
  function num(v) { var n = Number(v); return isFinite(n) && n >= 0 ? n : null; }
  function setText(id, v) {
    var el = document.getElementById(id);
    if (el && v !== null) el.textContent = String(v);
  }
  function render() {
    setText('topProfileFollowersCounter', state.followers);
    setText('menuFollowersCount', state.followers);
    setText('menuFollowingCount', state.following);
    setText('metricsProfilesCount', state.profiles);
    setText('metricsNotificationsCount', state.notifications);
    setText('metricsRecommendationsCount', state.recommendations);
    window.SOUSA_METRICS.state = state;
    document.dispatchEvent(new CustomEvent('sousa:metrics', { detail: state }));
  }
  function apply(p) {
    if (!p || typeof p !== 'object') return;
    ['profiles', 'followers', 'following', 'notifications', 'unread',
     'recommendations'].forEach(function (k) {
      var v = num(p[k]); if (v !== null) state[k] = v;
    });
    render();
  }
  function fromRecords(records) {
    if (!Array.isArray(records)) return;
    apply({
      followers: records.filter(function (r) { return r && r.relation === 'follower'; }).length,
      following: records.filter(function (r) { return r && r.relation === 'following'; }).length
    });
  }
  function request() {
    try { window.parent.postMessage(
      { source: 'sousa-sphere-iframe', type: 'request-metrics' }, '*'); } catch (e) {}
  }
  function onMessage(ev) {
    var d = ev && ev.data;
    if (!d || d.source !== 'sousa-sphere-host') return;
    if (d.type === 'metrics-data') apply(d.payload);
    else if (d.type === 'social-connections-hydrated')
      fromRecords(d.payload && d.payload.records);
    else if (d.type === 'notifications-data' && d.payload)
      apply({ notifications: (d.payload.items || []).length,
              unread: d.payload.unread });
    else if (d.type === 'radar-results' && d.payload)
      apply({ recommendations: (d.payload.profiles || []).length });
  }
  function init() {
    if (started) { request(); return; }
    started = true;
    window.addEventListener('message', onMessage);
    if (window.SCAN_HUB && window.SCAN_HUB.registerLoop)
      window.SCAN_HUB.registerLoop('metrics', function () { render(); });
    if (window.SCAN_HUB && window.SCAN_HUB.on)
      window.SCAN_HUB.on('metrics', function () { request(); });
    request();
  }
  window.SOUSA_METRICS = { init: init, apply: apply, state: state,
    collections: ['public_profiles', 'users/{uid}/socialConnections',
      'users/{uid}/notifications'] };
  if (document.readyState === 'loading')
    document.addEventListener('DOMContentLoaded', function () {
      window.SOUSA_METRICS.init();
    });
  else window.SOUSA_METRICS.init();
})();
