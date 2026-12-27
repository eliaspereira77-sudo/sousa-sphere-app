/* scanHub v1.0.0 — peca unica plug-and-play (Regra 0800, Lei SSOT).
   Centraliza a leitura de botoes/textos (social/Messenger/Radar/busca)
   numa varredura Lite >=15s com cache diff/hash. Loops individuais
   viram callbacks: SCAN_HUB.on('scan', fn) / registerLoop(nome, fn).
   Hiberna com document.hidden; pausa com login/ponte ocupados.
   Nao le valores de input/senha, nao grava nada, nao toca login/ponte.
   Encaixar: <script src="scan_hub.js?v=1" defer></script> apos o plug.
   Remover: apagar essa tag (host) e a injecao equivalente (iframe). */
(function () {
  'use strict';
  var VERSION = '1.0.0';
  if (window.SCAN_HUB && window.SCAN_HUB.version === VERSION) return;
  var cfg = window.SCAN_HUB_CONFIG || {};
  var TICK_MS = Math.max(15000, Number(cfg.tickMs) || 15000); /* Lite: minimo 15s */
  var MAX_NODES = Math.max(50, Number(cfg.maxNodes) || 400);
  var paused = false; var locks = {}; /* lock('login')/lock('ponte') */
  var timer = null;
  var listeners = {};
  var loops = {}; /* nome -> {fn, everyMs, last} substitui setInterval solto */
  var cache = {}; /* chave -> hash (diff: callback so quando muda) */
  var stats = { scans: 0, skipped: 0, emitted: 0, lastAt: 0, lastHash: '' }; var signatures = {};
  var CATS = [
    ['messenger', /messenger|mensage|conversa|chat/i],
    ['radar', /radar|online|presenca|perto/i],
    ['busca', /buscar|busca|pesquis|search/i],
    ['metrics', /metrica|metrics|seguidores|seguindo|notifica/i], ['social', /seguidor|seguindo|amigo|curtir|compartilh|notifica|sino|perfil|sousa ia|maps/i]
  ];
  function hash(s) {
    var h = 5381;
    for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return (h >>> 0).toString(36);
  }
  function label(el) {
    var t = el.getAttribute && (el.getAttribute('aria-label') || el.getAttribute('title') || el.getAttribute('placeholder'));
    if (!t) { t = ''; for (var k = 0; k < el.childNodes.length && t.length < 80; k++) if (el.childNodes[k].nodeType === 3) t += el.childNodes[k].nodeValue; if (!t && el.firstElementChild) t = el.firstElementChild.textContent.slice(0, 80); }
    return String(t).replace(/\s+/g, ' ').trim().slice(0, 80);
  }
  function busy() {
    if (paused || document.hidden || locks.login || locks.ponte) return true; /* hiberna oculto */
    if (window.__SOUSA_BRIDGE_BUSY__ || window.__SOUSA_LOGIN_BUSY__) return true;
    var d = document.documentElement && document.documentElement.dataset;
    if (d && (d.bridgeBusy === '1' || d.loginBusy === '1')) return true;
    return false;
  }
  function loginVisible(items) {
    for (var i = 0; i < items.length; i++) {
      if (/continuar com o google|entrar na sua conta/i.test(items[i].text)) return true;
    }
    return false;
  }
  function emit(type, payload) {
    var hs = (listeners[type] || []).slice();
    for (var i = 0; i < hs.length; i++) { try { hs[i](payload); } catch (e) {} }
    /* USB isolado: nenhum modulo depende de outro */ if (false) {
      try { window.SOUSA_PLUG.send('scan_hub:' + type, { hash: payload.hash, counts: payload.counts }); } catch (e) {}
    }
  }
  function scan(force) {
    if (busy()) { stats.skipped++; return null; }
    var nodes;
    try { nodes = document.querySelectorAll('button,a,[role="button"],input[placeholder]'); }
    catch (e) { return null; }
    var items = [], counts = { messenger: 0, radar: 0, busca: 0, metrics: 0, social: 0, outros: 0 };
    var n = Math.min(nodes.length, MAX_NODES);
    for (var i = 0; i < n; i++) {
      var text = label(nodes[i]);
      if (!text) continue;
      var cat = 'outros';
      for (var c = 0; c < CATS.length; c++) if (CATS[c][1].test(text)) { cat = CATS[c][0]; break; }
      counts[cat]++;
      items.push({ cat: cat, text: text });
    }
    if (loginVisible(items)) { stats.skipped++; return null; } /* login ocupado: nao varre */
    var fingerprint = items.map(function (it) { return it.cat + ':' + it.text; }).join('|');
    var h = hash(fingerprint);
    stats.scans++; stats.lastAt = Date.now(); CATS.forEach(function (c) { signatures[c[0]] = hash(items.filter(function (it) { return it.cat === c[0]; }).map(function (it) { return it.text; }).join('|')); });
    var changed = [];
    var next = {};
    items.forEach(function (it) {
      var key = it.cat + ':' + it.text;
      next[key] = hash(key);
      if (cache[key] !== next[key]) changed.push(it);
    });
    var removed = Object.keys(cache).filter(function (k) { return !(k in next); }).length;
    cache = next;
    var payload = { at: stats.lastAt, timestamp: stats.lastAt, force: !!force, active: true, hash: h, counts: counts, total: items.length, changed: changed, removed: removed };
    if (h !== stats.lastHash) { stats.lastHash = h; stats.emitted++; emit('scan', payload); }
    runLoops(payload);
    return payload;
  }
  function runLoops(payload) {
    var now = Date.now();
    Object.keys(loops).forEach(function (name) {
      var lp = loops[name];
      if (now - lp.last < lp.everyMs) return;
      lp.last = now;
      try { var r = lp.fn({ force: !!payload.force, timestamp: now, area: name, signature: signatures[name] || '', active: true }, payload); if (r && r.catch) r.catch(function () {}); } catch (e) {}
    });
  }
  function on(type, fn) {
    (listeners[type] = listeners[type] || []).push(fn);
    return function off() {
      var hs = listeners[type] || [], i = hs.indexOf(fn);
      if (i >= 0) hs.splice(i, 1);
    };
  }
  function registerLoop(name, fn, everyMs) {
    var key = String(name).toLowerCase(); loops[key] = { fn: fn, everyMs: Math.max(TICK_MS, Number(everyMs) || TICK_MS), last: 0, active: true };
    return function unregister() { delete loops[key]; };
  }
  function start() {
    if (timer) return;
    var idle = window.requestIdleCallback || function (fn) { return setTimeout(fn, 800); };
    /* primeira varredura so no tick Lite: carga/login livres */
    timer = setInterval(scan, TICK_MS);
  }
  function pause() { paused = true; }
  function resume() { paused = false; }
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && !paused) scan(); /* acorda 1x ao voltar, sem rajada */
  });
  window.SOUSA_SCAN = window.SCAN_HUB = {
    version: VERSION, tickMs: TICK_MS, stats: stats,
    on: on, registerLoop: registerLoop, scanNow: scan, active: true, getSignature: function (n) { return signatures[String(n).toLowerCase()] || stats.lastHash; },
    pause: pause, resume: resume, register: registerLoop, unregister: function (n) { delete loops[String(n)]; }, lock: function (n) { locks[String(n)] = true; }, unlock: function (n) { delete locks[String(n)]; },
    isPaused: function () { return busy(); }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
