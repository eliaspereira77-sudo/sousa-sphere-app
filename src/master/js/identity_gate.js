/* SOUSA Sphere - identity_gate.js: fonte unica de identidade.
   getViewedHandle: perfil visualizado via ?u=, sem fallback.
   getSessionUser: usuario logado da sessao, nunca derivado de ?u=.
   Cache sempre por id: sousa:cache:<id>:<chave> em sessionStorage. */
(function () {
  var HANDLE_RE = /^[A-Za-z0-9_.-]{1,64}$/;
  function validHandle(v) { return typeof v === 'string' && HANDLE_RE.test(v) ? v : null; }
  function getViewedHandle() {
    var q = new URLSearchParams(location.search);
    try { q = new URLSearchParams(window.parent.location.search); } catch (e) {}
    return validHandle(q.get('u'));
  }
  function getSessionUser() {
    try {
      var raw = sessionStorage.getItem('sousa:session-user');
      if (raw) { var u = JSON.parse(raw); if (u && u.id) return u; }
    } catch (e) {}
    return window.__sousaCurrentUser || null;
  }
  function clearOtherCaches(id) {
    try {
      Object.keys(sessionStorage).forEach(function (k) {
        if (k.indexOf('sousa:cache:') === 0 && k.indexOf('sousa:cache:' + id + ':') !== 0) sessionStorage.removeItem(k);
        if (k.indexOf('sousa:metrics:') === 0 && k !== 'sousa:metrics:' + id) sessionStorage.removeItem(k);
      });
    } catch (e) {}
  }
  function setSessionUser(user) {
    if (!user || !(user.id || user.uid || user.handle)) return null;
    var u = { id: user.id || user.uid || user.handle, handle: validHandle(user.handle) };
    clearOtherCaches(u.id);
    try { sessionStorage.setItem('sousa:session-user', JSON.stringify(u)); } catch (e) {}
    window.__sousaCurrentUser = u;
    return u;
  }
  function cacheKey(id, key) { return 'sousa:cache:' + id + ':' + key; }
  function getCache(id, key) {
    if (!id) return null;
    try { var raw = sessionStorage.getItem(cacheKey(id, key)); return raw ? JSON.parse(raw) : null; } catch (e) { return null; }
  }
  function setCache(id, key, value) {
    if (!id) return false;
    try { sessionStorage.setItem(cacheKey(id, key), JSON.stringify(value)); return true; } catch (e) { return false; }
  }
  window.addEventListener('message', function (ev) {
    if (ev.source !== window.parent || ev.origin !== window.location.origin) return;
    var d = ev.data || {};
    if (d.type === 'handle-result' && d.handle) setSessionUser({ id: d.id || d.uid || d.handle, handle: d.handle });
  });
  window.SousaIdentityGate = { getViewedHandle: getViewedHandle, getSessionUser: getSessionUser, setSessionUser: setSessionUser, getCache: getCache, setCache: setCache };
  window.getViewedHandle = getViewedHandle;
  window.getSessionUser = getSessionUser;
})();
