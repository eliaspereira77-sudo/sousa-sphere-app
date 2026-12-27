/* SOUSA PLUG v1.0.0 — modulo unico encaixavel/removivel (USB).
   Ponte tela<->host/servidor + Guardiao Lite. Fonte unica: este arquivo.
   Encaixar: <script src="sousa-plug.js?v=1"></script> no <head>, antes do app.
   Remover: apagar essa tag (host) e a injecao equivalente (iframe). Nada mais muda.
   Atualizar: editar so este arquivo e subir o ?v= nas duas tags.
   Sem segredos, sem apagar dados: so disciplina timers pesados e oferece canal. */
(function () {
  'use strict';
  var VERSION = '1.0.0';
  if (window.SOUSA_PLUG && window.SOUSA_PLUG.version === VERSION) return;
  var cfg = window.SOUSA_PLUG_CONFIG || {};
  var HEAVY_MS = Math.max(5000, Number(cfg.heavyMs) || 15000);
  var VITAL_MS = Math.max(2000, Number(cfg.vitalMs) || 5000);
  var nativeSetInterval = window.setInterval;
  var cache = typeof WeakMap === 'function' ? new WeakMap() : null;
  var heavyRe = /querySelector(All)?|getElementById|getElementsBy|innerHTML|outerHTML|insertAdjacentHTML|document\.write/;
  var vitalRe = /messenger|notif|online|presence|follow|bell|sino/i;
  /* 0=leve 1=pesado 2=pesado vital. Classifica 1x por funcao (WeakMap):
     registrar timer nao re-varre o codigo-fonte a cada chamada. */
  function classify(fn) {
    if (typeof fn !== 'function') return 0;
    if (cache) { var hit = cache.get(fn); if (hit !== undefined) return hit; }
    var kind = 0;
    try {
      var s = String(fn).slice(0, 4000);
      if (heavyRe.test(s)) kind = vitalRe.test(s) ? 2 : 1;
    } catch (e) { kind = 0; }
    if (cache) cache.set(fn, kind);
    return kind;
  }
  function guarded(fn, delay) {
    var args = Array.prototype.slice.call(arguments, 2);
    var kind = classify(fn);
    if (kind === 0) return nativeSetInterval.apply(window, [fn, delay].concat(args));
    var floor = kind === 2 ? VITAL_MS : HEAVY_MS;
    var every = Math.max(Number(delay) || 0, floor);
    return nativeSetInterval.call(window, function () {
      if (kind === 1 && document.hidden) return; /* pesado pausa oculto; vital segue */
      return fn.apply(this, args);
    }, every);
  }
  /* Ponte: canal unico same-origin, sem segredo no payload por contrato. */
  var listeners = {};
  function send(type, payload) {
    var msg = { channel: 'sousa-plug', version: VERSION, type: String(type || ''), payload: payload == null ? null : payload, at: Date.now() };
    try { if (window.parent && window.parent !== window) window.parent.postMessage(msg, window.location.origin); } catch (e) {}
    return msg;
  }
  function on(type, handler) {
    (listeners[type] = listeners[type] || []).push(handler);
    return function off() {
      var hs = listeners[type] || [];
      var i = hs.indexOf(handler);
      if (i >= 0) hs.splice(i, 1);
    };
  }
  function onMessage(ev) {
    if (ev.origin !== window.location.origin) return;
    var d = ev.data;
    if (!d || d.channel !== 'sousa-plug' || !d.type) return;
    var hs = (listeners[d.type] || []).slice();
    for (var i = 0; i < hs.length; i++) { try { hs[i](d.payload, d); } catch (e) {} }
  }
  function install() {
    window.setInterval = guarded;
    window.addEventListener('message', onMessage);
  }
  function uninstall() {
    if (window.setInterval === guarded) window.setInterval = nativeSetInterval;
    window.removeEventListener('message', onMessage);
  }
  window.SOUSA_PLUG = {
    version: VERSION, heavyMs: HEAVY_MS, vitalMs: VITAL_MS,
    install: install, uninstall: uninstall, send: send, on: on, classify: classify
  };
  install();
  send('ready', { href: window.location.href });
})();
