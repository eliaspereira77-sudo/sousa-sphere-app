/* SOUSA Sphere — amizade e métricas no perfil (conceito próprio). */
(function () {
  var handle = new URLSearchParams(location.search).get('u') || 'eliaspereira77';
  function send(m) { window.parent.postMessage(m, '*'); }
  function bar() {
    if (document.getElementById('sousa-social-graph')) return;
    var host = document.querySelector('main') || document.body;
    var el = document.createElement('div');
    el.id = 'sousa-social-graph';
    el.style.cssText = 'display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin:12px;padding:12px;border:1px solid #FFD700;border-radius:16px;background:#0A1642;color:#fff;font:600 14px system-ui';
    el.innerHTML = '<span id="ssg-metrics">Seguidores … · Seguindo … · Amigos … · Visualizações …</span>' +
      '<button id="ssg-friend" style="background:#FFD700;color:#0A1642;border:0;border-radius:999px;padding:8px 16px;font-weight:800;cursor:pointer">Adicionar amigo</button>' +
      '<span id="ssg-status"></span>';
    host.prepend(el);
    document.getElementById('ssg-friend').onclick = function () {
      send({ type: 'friend-request', handle: handle });
      document.getElementById('ssg-status').textContent = 'Solicitação enviada…';
    };
    send({ type: 'profile-view', handle: handle });
    send({ type: 'profile-metrics', handle: handle });
  }
  window.addEventListener('message', function (ev) {
    var d = ev.data || {};
    if (d.type === 'profile-metrics-result' && d.metrics) {
      var m = d.metrics, el = document.getElementById('ssg-metrics');
      if (el) el.textContent = 'Seguidores ' + m.followers + ' · Seguindo ' + m.following + ' · Amigos ' + m.friends + ' · Visualizações ' + m.views;
    }
    if (d.type === 'friend-request-result') {
      var s = document.getElementById('ssg-status');
      if (s) s.textContent = d.ok ? 'Solicitação de amizade enviada ✓' : 'Não foi possível enviar agora';
    }
  });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bar); else bar();
  setInterval(bar, 3000);
})();
