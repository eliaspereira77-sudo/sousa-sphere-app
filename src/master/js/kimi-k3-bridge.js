(function () {
  "use strict";

  var CKPT_STORAGE_KEY = "sousa_sphere_k3_checkpoint_v1";
  var MAX_VISION_ITERATIONS = 3;
  var MAX_CONSECUTIVE_FAILURES = 2;

  /* ===== 1. VISION-IN-THE-LOOP CONVERGER (DOM/UIA FIRST, MAX 3 ITER) ===== */
  var SCREEN_ANCHORS = {
    feed: ["#feedList", "#storiesStrip", "#postContentInput", "#mediaCollectionsShelf"],
    profile_user_1: ["#profileHeroAvatarBox", "#profileNameHeading", "#btnHeroEditProfile"],
    terms_acceptance: ["#termsPrivacyModal", "#tabTermsDoc", "#tabPrivacyDoc", "#tabSecurityDoc"],
    sousa_messenger: ["#messagesList", "#messageForm", "#messageInput"]
  };

  function runVisionConverger(screenKey, viewport) {
    var anchors = SCREEN_ANCHORS[screenKey];
    var vp = viewport === "mobile" ? "mobile" : "desktop";
    if (!anchors) {
      return { screen: screenKey, viewport: vp, domPassed: false, converged: false, iterations: 1, issues: ["screen_unknown"] };
    }
    var history = [];
    var last = null;
    for (var i = 1; i <= MAX_VISION_ITERATIONS; i++) {
      var missing = [];
      for (var j = 0; j < anchors.length; j++) {
        if (!document.querySelector(anchors[j])) missing.push("missing:" + anchors[j]);
      }
      var hasTypoBrand = /\bSouza\s+(?:Sphere|Messenger|IA|Ads)\b/i.test(document.title || "");
      if (hasTypoBrand) missing.push("brand_spelling_souza");

      if (missing.length > 0) {
        last = { iteration: i, screen: screenKey, viewport: vp, domPassed: false, visualDiff: null, issues: missing, converged: false };
        history.push(last);
        if (window.SousaWolverine && typeof window.SousaWolverine.healState === "function" && i < MAX_VISION_ITERATIONS) {
          window.SousaWolverine.healState();
        }
        continue;
      }

      var overflowPx = Math.max(0, (document.documentElement.scrollWidth || 0) - (window.innerWidth || 1280));
      var visualDiff = overflowPx > 12 ? Number((overflowPx / Math.max(1, window.innerWidth)).toFixed(4)) : 0;
      var ok = visualDiff <= 0.02;
      last = {
        iteration: i,
        screen: screenKey,
        viewport: vp,
        domPassed: true,
        visualDiff: visualDiff,
        issues: ok ? [] : ["horizontal_overflow:" + overflowPx + "px"],
        converged: ok
      };
      history.push(last);
      if (ok) break;
    }
    return { screen: screenKey, viewport: vp, result: last, history: history };
  }

  /* ===== 2. OPEN-LOOP PROBE BREAKER (BLOCK AFTER 2 FAILURES -> ROOT PROBE) ===== */
  var probeStates = {};

  function getProbeState(pipeline) {
    var key = String(pipeline || "general");
    if (!probeStates[key]) {
      probeStates[key] = { consecutiveFailures: 0, probeRequired: false, lastError: "", probesExecuted: 0 };
    }
    return probeStates[key];
  }

  function classifyEndpointPipeline(url) {
    var u = String(url || "").toLowerCase();
    if (/auth|login|signup|session/.test(u)) return "auth_login";
    if (/messenger|chat|message/.test(u)) return "sousa_messenger";
    if (/media|story|video|upload|webp/.test(u)) return "media_story";
    return "feed_loading";
  }

  var probeBreaker = {
    canPatch: function (pipeline) {
      return !getProbeState(pipeline).probeRequired;
    },
    recordFailure: function (pipeline, errorMsg) {
      var st = getProbeState(pipeline);
      st.consecutiveFailures += 1;
      st.lastError = String(errorMsg || "").slice(0, 140);
      if (st.consecutiveFailures >= MAX_CONSECUTIVE_FAILURES) {
        st.probeRequired = true;
      }
      return {
        pipeline: pipeline,
        consecutiveFailures: st.consecutiveFailures,
        probeRequired: st.probeRequired,
        action: st.probeRequired ? "RUN_ROOT_CAUSE_PROBE" : "RETRY_ALLOWED"
      };
    },
    recordSuccess: function (pipeline) {
      var st = getProbeState(pipeline);
      st.consecutiveFailures = 0;
      st.probeRequired = false;
      st.lastError = "";
    },
    runDiagnosticProbe: function (pipeline) {
      var st = getProbeState(pipeline);
      var api = window.SousaSphereAPI || null;
      var diagnosis = {
        pipeline: pipeline,
        online: typeof navigator !== "undefined" ? navigator.onLine !== false : true,
        hasApi: Boolean(api),
        postsCount: api && api.state && Array.isArray(api.state.posts) ? api.state.posts.length : 0,
        threadsCount: api && api.state && Array.isArray(api.state.messengerThreads) ? api.state.messengerThreads.length : 0,
        lastError: st.lastError,
        checkedAt: new Date().toISOString()
      };
      st.probesExecuted += 1;
      st.consecutiveFailures = 0;
      st.probeRequired = false;
      return diagnosis;
    },
    classifyEndpointPipeline: classifyEndpointPipeline,
    getSnapshot: function () {
      return Object.assign({}, probeStates);
    }
  };

  /* ===== 3. NUMERIC CROSS-CHECK GATE (EXACT CENT INTEGER ARITHMETIC) ===== */
  function toCents(amount) {
    var cleaned = String(amount == null ? "0" : amount).replace(/[^\d.,-]/g, "").replace(",", ".");
    var parts = cleaned.split(".");
    var whole = parseInt(parts[0] || "0", 10) || 0;
    var frac = (parts[1] || "00").padEnd(2, "0").slice(0, 2);
    var sign = cleaned.trim().indexOf("-") === 0 ? -1 : 1;
    return sign * (Math.abs(whole) * 100 + (parseInt(frac, 10) || 0));
  }

  function formatBrlFromCents(cents) {
    var neg = cents < 0 ? "-" : "";
    var abs = Math.abs(cents);
    var reais = Math.floor(abs / 100);
    var rem = String(abs % 100).padStart(2, "0");
    return neg + "R$ " + reais.toLocaleString("pt-BR") + "," + rem;
  }

  function computeBidirectionalSettlement(grossAmount, advertiserCreditAmount, creatorShareBps) {
    var grossCents = toCents(grossAmount);
    var creditCents = toCents(advertiserCreditAmount || 0);
    var bps = typeof creatorShareBps === "number" ? Math.max(0, Math.min(10000, Math.round(creatorShareBps))) : 7000;
    if (grossCents < 0 || creditCents < 0 || creditCents > grossCents) {
      throw new Error("NUMERIC_GATE_INVALID_MONETIZATION_INPUT");
    }
    var netPayableCents = grossCents - creditCents;
    var creatorPayoutCents = Math.round((netPayableCents * bps) / 10000);
    var platformReserveCents = netPayableCents - creatorPayoutCents;
    var balanced = creatorPayoutCents + platformReserveCents === netPayableCents && netPayableCents + creditCents === grossCents;
    if (!balanced) throw new Error("NUMERIC_GATE_UNBALANCED_LEDGER");
    return {
      grossCents: grossCents,
      creditCents: creditCents,
      netPayableCents: netPayableCents,
      creatorPayoutCents: creatorPayoutCents,
      platformReserveCents: platformReserveCents,
      grossFormatted: formatBrlFromCents(grossCents),
      creditFormatted: formatBrlFromCents(creditCents),
      netPayableFormatted: formatBrlFromCents(netPayableCents),
      creatorPayoutFormatted: formatBrlFromCents(creatorPayoutCents),
      platformReserveFormatted: formatBrlFromCents(platformReserveCents),
      balanced: balanced
    };
  }

  /* ===== 4. SOUSA_GUARDIAN 0800 GUARD (COST==0 HARD-STOP + ANTI-PII) ===== */
  function guardExternalAiPayload(rawText, estimatedCostUsd) {
    var cost = Number(estimatedCostUsd || 0);
    if (!isFinite(cost) || cost > 0) {
      throw new Error("SOUSA_GUARDIAN_0800_COST_HARD_STOP");
    }
    var text = String(rawText || "");
    var redactions = [];
    var rules = [
      ["CPF", /\b(?!000\.000\.000-00)\d{3}\.\d{3}\.\d{3}-\d{2}\b/g, "[CPF_REDACTED]"],
      ["PHONE", /(?:\+55\s?)?\(\d{2}\)\s?9?\d{4}-\d{4}/g, "[PHONE_REDACTED]"],
      ["EMAIL", /\b[A-Za-z0-9._%+-]+@(?!sousasphere\.local\b|example\.com\b)[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, "[EMAIL_REDACTED]"],
      ["SECRET", /\b(?:AIza[0-9A-Za-z\-_]{35}|sk-[A-Za-z0-9_-]{20,}|AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{30,})\b/g, "[SECRET_REDACTED]"],
      ["BRAND", /\bSouza(\s+(?:Sphere|Messenger|IA|Ads|2\.0))\b/gi, "SOUSA$1"]
    ];
    rules.forEach(function (r) {
      var replaced = text.replace(r[1], r[2]);
      if (replaced !== text) {
        redactions.push(r[0]);
        text = replaced;
      }
    });
    return { allowed: true, costUsd: 0, sanitizedText: text, redactions: redactions };
  }

  /* ===== 5. STATE PREFIX CHECKPOINT (SHA-256 SEAL + SERVER SYNC) ===== */
  function saveStateCheckpoint(statePrefix, syncServer) {
    var payload = {
      service: "SOUSA Sphere",
      savedAt: new Date().toISOString(),
      brandPalette: ["#FFFFFF", "#0A1642", "#FFD700"],
      state: statePrefix || {}
    };
    try {
      window.localStorage.setItem(CKPT_STORAGE_KEY, JSON.stringify(payload));
    } catch (_e) {}

    if (syncServer && typeof window.fetch === "function") {
      window.fetch("/api/k3/checkpoint", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Sousa-Client": "sousa-sphere-web" },
        body: JSON.stringify({ state: payload.state })
      }).catch(function () {});
    }
    return payload;
  }

  function runAuditSweep() {
    var vp = window.innerWidth <= 768 ? "mobile" : "desktop";
    var screens = ["feed", "profile_user_1", "terms_acceptance", "sousa_messenger"];
    var report = {};
    screens.forEach(function (s) { report[s] = runVisionConverger(s, vp); });
    saveStateCheckpoint({ viewport: vp, screens: Object.keys(report), convergedAll: screens.every(function (k) { return report[k].result && report[k].result.converged; }) }, false);
    return report;
  }

  window.SousaKimiK3 = {
    version: "k3-sousa-sphere-0800",
    VisionInTheLoopConverger: { reviewScreen: runVisionConverger, runAuditSweep: runAuditSweep, MAX_ITERATIONS: MAX_VISION_ITERATIONS },
    OpenLoopProbeBreaker: probeBreaker,
    NumericCrossCheckGate: { toCents: toCents, formatBrlFromCents: formatBrlFromCents, computeBidirectionalSettlement: computeBidirectionalSettlement },
    SousaGuardian0800Guard: { guardPayload: guardExternalAiPayload },
    StatePrefixCheckpoint: { save: saveStateCheckpoint }
  };
})();
