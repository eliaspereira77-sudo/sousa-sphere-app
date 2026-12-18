(function () {
  "use strict";

  var STORAGE_KEYS = [
    "sousa_sphere_ssot_state_v2",
    "sousa_sphere_social_contacts_v1",
    "sousa_sphere_onb_v1",
    "sousa_sphere_ads_leads_v1",
    "sousa_sphere_kinship_v1",
    "sousa_sphere_birthdays_v1",
    "sousa_sphere_hashtags_v1",
    "sousa_sphere_agent_apps_local_v1"
  ];
  var FALLBACK_SVG =
    "data:image/svg+xml;charset=utf-8," +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180">' +
        '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">' +
        '<stop offset="0%" stop-color="#0B1F3A"/><stop offset="100%" stop-color="#1E3A8A"/>' +
        "</linearGradient></defs><rect width=\"320\" height=\"180\" fill=\"url(#g)\"/>" +
        '<text x="50%" y="52%" dominant-baseline="middle" text-anchor="middle" fill="#FFD700" font-family="sans-serif" font-weight="700" font-size="18">SOUSA SPHERE</text></svg>'
    );

  var stats = {
    networkHeals: 0,
    retriesSucceeded: 0,
    mixedContentBlocked: 0,
    storageHeals: 0,
    mediaHeals: 0,
    runtimeHeals: 0,
    lastHealedAt: null,
    events: []
  };
  var circuits = {};
  var nativeFetch = typeof window.fetch === "function" ? window.fetch.bind(window) : null;

  function recordEvent(kind, detail) {
    stats.lastHealedAt = new Date().toLocaleTimeString("pt-BR");
    stats.events.unshift({ time: stats.lastHealedAt, kind: kind, detail: String(detail || "").slice(0, 140) });
    if (stats.events.length > 25) stats.events.length = 25;
  }

  function resolveHostOrigin() {
    try {
      if (window.location && /^https?:/i.test(window.location.origin || "")) return window.location.origin;
    } catch (_e) {}
    try {
      if (window.parent && window.parent !== window && /^https?:/i.test(window.parent.location.origin || "")) {
        return window.parent.location.origin;
      }
    } catch (_e2) {}
    try {
      var base = document.baseURI || "";
      if (/^https?:/i.test(base)) return new URL(base).origin;
    } catch (_e3) {}
    return "";
  }

  function resolveApiUrl(rawUrl) {
    var s = String(rawUrl || "").trim();
    if (!s) return s;
    if (/^\/(?!\/)/.test(s)) {
      var origin = resolveHostOrigin();
      if (origin) {
        stats.networkHeals++;
        return origin + s;
      }
    }
    return s;
  }

  function isBlockedLocalHttp(url) {
    var origin = resolveHostOrigin();
    if (!/^https:/i.test(origin)) return false;
    return /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//i.test(url);
  }

  function circuitKey(url) {
    try {
      var u = new URL(url, resolveHostOrigin() || "https://sousasphere.local");
      return u.origin + u.pathname;
    } catch (_e) {
      return String(url || "").split("?")[0];
    }
  }

  function isCircuitOpen(key) {
    var c = circuits[key];
    if (!c) return false;
    if (c.openUntil && Date.now() < c.openUntil) return true;
    if (c.openUntil && Date.now() >= c.openUntil) { c.failures = 0; c.openUntil = 0; }
    return false;
  }

  function markFailure(key) {
    var c = circuits[key] || { failures: 0, openUntil: 0 };
    c.failures += 1;
    if (c.failures >= 3) c.openUntil = Date.now() + 25000;
    circuits[key] = c;
    var k3 = window.SousaKimiK3 && window.SousaKimiK3.OpenLoopProbeBreaker;
    if (k3) {
      var pipe = k3.classifyEndpointPipeline(key);
      if (k3.recordFailure(pipe, "endpoint_failure:" + key).probeRequired) {
        k3.runDiagnosticProbe(pipe);
        recordEvent("k3-probe-breaker", "Sonda diagnostica K3 acionada (" + pipe + ").");
      }
    }
  }

  function markSuccess(key) {
    if (circuits[key]) { circuits[key].failures = 0; circuits[key].openUntil = 0; }
    var k3 = window.SousaKimiK3 && window.SousaKimiK3.OpenLoopProbeBreaker;
    if (k3) k3.recordSuccess(k3.classifyEndpointPipeline(key));
  }

  function sleep(ms) { return new Promise(function (resolve) { window.setTimeout(resolve, ms); }); }
  function shouldRetryStatus(s) { return s === 408 || s === 429 || s === 502 || s === 503 || s === 504; }

  function resilientFetch(input, init) {
    if (!nativeFetch) return Promise.reject(new Error("FETCH_UNAVAILABLE"));
    var rawUrl = typeof input === "string" ? input : (input && input.url) || "";
    var resolvedUrl = resolveApiUrl(rawUrl);

    if (isBlockedLocalHttp(resolvedUrl)) {
      stats.mixedContentBlocked++;
      recordEvent("network-guard", "Bloqueado mixed-content local: " + resolvedUrl);
      return Promise.reject(new Error("WOLVERINE_LOCAL_HTTP_BLOCKED"));
    }

    var key = circuitKey(resolvedUrl);
    if (isCircuitOpen(key)) {
      recordEvent("circuit-open", "Circuito temporariamente isolado para " + key);
      return Promise.reject(new Error("WOLVERINE_CIRCUIT_OPEN"));
    }

    var opts = Object.assign({}, init || {});
    var method = String(opts.method || "GET").toUpperCase();
    var maxAttempts = method === "GET" || method === "HEAD" ? 3 : 2;
    var timeoutMs = Number(opts._wolverineTimeoutMs) || 9500;
    delete opts._wolverineTimeoutMs;

    function attempt(n) {
      var ctrl = typeof AbortController !== "undefined" && !opts.signal ? new AbortController() : null;
      var callOpts = ctrl ? Object.assign({}, opts, { signal: ctrl.signal }) : opts;
      var timer = ctrl ? window.setTimeout(function () { ctrl.abort(); }, timeoutMs) : null;
      var target = typeof input === "string" ? resolvedUrl : (resolvedUrl !== rawUrl ? new Request(resolvedUrl, input) : input);

      return nativeFetch(target, callOpts)
        .then(function (res) {
          if (timer) window.clearTimeout(timer);
          if (shouldRetryStatus(res.status) && n < maxAttempts) {
            stats.networkHeals++;
            return sleep(n === 1 ? 400 : 1000).then(function () { return attempt(n + 1); });
          }
          if (res.ok || res.status < 500) {
            markSuccess(key);
            if (n > 1) {
              stats.retriesSucceeded++;
              recordEvent("network-retry", "Recuperado na tentativa " + n + ": " + key);
            }
          } else {
            markFailure(key);
          }
          return res;
        })
        .catch(function (err) {
          if (timer) window.clearTimeout(timer);
          if (n < maxAttempts && (!err || err.name !== "AbortError" || method === "GET")) {
            stats.networkHeals++;
            return sleep(n === 1 ? 450 : 1100).then(function () { return attempt(n + 1); });
          }
          markFailure(key);
          recordEvent("network-fallback", "Fallback acionado após falha em " + key);
          throw err;
        });
    }

    return attempt(1);
  }

  function installGlobalFetchHealer() {
    if (!nativeFetch || window.__sousaWolverineFetchInstalled) return;
    window.__sousaWolverineFetchInstalled = true;
    window.fetch = function (input, init) {
      return resilientFetch(input, init);
    };
  }

  function healStorageCorruption() {
    var repaired = 0;
    STORAGE_KEYS.forEach(function (k) {
      try {
        var raw = window.localStorage.getItem(k);
        if (!raw) return;
        JSON.parse(raw);
      } catch (_err) {
        try {
          window.localStorage.removeItem(k);
          repaired++;
          stats.storageHeals++;
          recordEvent("storage-heal", "Chave corrompida restaurada: " + k);
        } catch (_e2) {}
      }
    });
    return repaired;
  }

  function installQuotaAutoHealer() {
    try {
      if (!window.Storage || window.__sousaWolverineStorageInstalled) return;
      window.__sousaWolverineStorageInstalled = true;
      var origSet = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        try {
          return origSet.call(this, key, value);
        } catch (err) {
          if (err && err.name === "SecurityError") return;
          if (err && (err.name === "QuotaExceededError" || err.code === 22)) {
            try {
              var raw = this.getItem("sousa_sphere_ssot_state_v2");
              if (raw) {
                var parsed = JSON.parse(raw);
                if (parsed && Array.isArray(parsed.posts) && parsed.posts.length > 20) {
                  parsed.posts = parsed.posts.slice(0, 20);
                  origSet.call(this, "sousa_sphere_ssot_state_v2", JSON.stringify(parsed));
                }
              }
              stats.storageHeals++;
              recordEvent("quota-heal", "Espaço de armazenamento liberado automaticamente.");
              return origSet.call(this, key, value);
            } catch (_e2) {}
          }
        }
      };
    } catch (_eInit) {}
  }

  function healApplicationState() {
    var api = window.SousaSphereAPI;
    if (!api || !api.state) return false;
    var s = api.state;
    var changed = false;

    if (!s.activeUser || typeof s.activeUser !== "object") {
      s.activeUser = { name: "Elias Pereira de Sousa", fullName: "Elias Pereira de Sousa", role: "Fundador #001 · Itinga do Pará - PA", city: "Itinga do Pará - PA", profileMode: "hybrid" };
      changed = true;
    }
    if (!Array.isArray(s.posts)) { s.posts = []; changed = true; }
    else {
      var seen = {};
      var deduped = s.posts.filter(function (p) {
        if (!p || typeof p !== "object") return false;
        var pid = String(p.id || "");
        if (pid && seen[pid]) return false;
        if (pid) seen[pid] = true;
        return true;
      });
      if (deduped.length !== s.posts.length) { s.posts = deduped; changed = true; }
    }
    if (!Array.isArray(s.notifications)) { s.notifications = []; changed = true; }
    if (!Array.isArray(s.messengerThreads)) { s.messengerThreads = []; changed = true; }
    if (!Array.isArray(s.savedPostIds)) { s.savedPostIds = []; changed = true; }

    if (changed) {
      stats.runtimeHeals++;
      recordEvent("state-heal", "Integridade de estado e posts deduplicados restaurada.");
      try { api.persistState(); } catch (_e) {}
    }
    return changed;
  }

  function installMediaAndRuntimeHealers() {
    window.addEventListener("error", function (ev) {
      var target = ev && ev.target;
      if (target && target.tagName === "IMG" && target.dataset.wolverineHealed !== "1") {
        target.dataset.wolverineHealed = "1";
        target.src = FALLBACK_SVG;
        stats.mediaHeals++;
        recordEvent("media-heal", "Imagem quebrada substituída por fallback SOUSA SPHERE.");
        return;
      }
      if (ev && ev.message) {
        stats.runtimeHeals++;
        recordEvent("runtime-guard", ev.message);
        healApplicationState();
      }
    }, true);

    window.addEventListener("unhandledrejection", function (ev) {
      var reason = ev && ev.reason ? String(ev.reason.message || ev.reason) : "";
      if (/WOLVERINE_LOCAL_HTTP_BLOCKED|WOLVERINE_CIRCUIT_OPEN|AbortError/i.test(reason)) {
        if (ev.preventDefault) ev.preventDefault();
        stats.networkHeals++;
        recordEvent("promise-heal", "Rejeição transitória absorvida: " + reason);
      }
    });

    window.addEventListener("online", function () {
      circuits = {};
      recordEvent("online-recovery", "Conexão restaurada — circuitos reabertos e sincronizados.");
      if (window.SousaAgentApi && typeof window.SousaAgentApi.refreshApps === "function") {
        window.SousaAgentApi.refreshApps();
      }
    });
  }

  function runFullSelfHeal() {
    healStorageCorruption();
    healApplicationState();
    var api = window.SousaSphereAPI;
    if (api) {
      try {
        if (typeof api.syncProfileUi === "function") api.syncProfileUi();
        if (typeof api.renderFeed === "function") api.renderFeed();
      } catch (_e) {}
    }
    if (window.SousaTopCoverBanner && typeof window.SousaTopCoverBanner.sync === "function") window.SousaTopCoverBanner.sync();
    if (window.SousaPollsHashtags && typeof window.SousaPollsHashtags.refresh === "function") window.SousaPollsHashtags.refresh();
    recordEvent("full-heal", "Ciclo completo de autocura Wolverine executado.");
    return getReport();
  }

  function getReport() {
    return Object.assign({}, stats, {
      hostOrigin: resolveHostOrigin() || "local",
      openCircuits: Object.keys(circuits).filter(isCircuitOpen).length
    });
  }

  installGlobalFetchHealer();
  installQuotaAutoHealer();
  healStorageCorruption();
  installMediaAndRuntimeHealers();

  window.SousaWolverine = {
    resolveApiUrl: resolveApiUrl,
    resilientFetch: resilientFetch,
    healState: healApplicationState,
    runFullSelfHeal: runFullSelfHeal,
    getReport: getReport
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () { window.setTimeout(healApplicationState, 120); });
  } else {
    window.setTimeout(healApplicationState, 120);
  }
})();
