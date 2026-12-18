(function () {
  "use strict";

  var MENTION_RE = /@(?:saber|enciclop[eé]dia)\b/i;
  var AREAS = ["Ciências", "História", "Filosofia", "Direito", "Idiomas", "Cultura", "Tecnologia", "Economia"];
  var COMM_KEY = "sousa_sphere_comm_debates_v1";
  var HIST_KEY = "sousa_sphere_encyc_hist_v1";
  var PIN_NAME = "SOUSA IA & Enciclopédia Viva";
  var PIN_SUB = "Fixado · Assistente & Conhecimento Mundial";
  var CLIENT_BLOCKED_RE = /\b(?:tunel\s*cofre|sousa\s*2\.0|caminho\s*das\s*sutilezas|api[_\s]*key|token|senha|credencial|eliaspereira77|sousa-itinga|arquitetura\s*(?:interna|privada|do\s+sousa)|arquivos?\s*privados?|cockpit|telemetria|modo\s*h[ií]brido|saber[_\s]*guard|sousa[_\s]*guardian|wolverine|kimi\s*k3|checkpoint|master\.md|agents\.md|server\.ts|regra\s*0800)\b/i;

  function getApi() { return window.SousaSphereAPI || null; }
  function isFounder() {
    return !(window.SousaSessionGuard && typeof window.SousaSessionGuard.isUser01Session === "function" && !window.SousaSessionGuard.isUser01Session());
  }
  function clearNode(n) { while (n && n.firstChild) n.removeChild(n.firstChild); }
  function mk(tag, cls, txt) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    if (txt !== undefined) el.textContent = txt;
    return el;
  }
  function nowHm() { var d = new Date(); return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); }
  function isSafeHttps(u) { return typeof u === "string" && /^https:\/\/[^\s]+$/i.test(u.trim()); }
  function resolveApiUrl(p) {
    try { if (document.baseURI && /^https?:\/\//i.test(document.baseURI)) return new URL(p, document.baseURI).toString(); } catch (_e) {}
    return p;
  }
  function loadJson(k, fb) { try { return JSON.parse(window.localStorage.getItem(k) || "null") || fb; } catch (_e) { return fb; } }
  function saveJson(k, v) { try { window.localStorage.setItem(k, JSON.stringify(v)); } catch (_e) {} }
  function extractMentionQuery(text) {
    var s = String(text || "").trim();
    return MENTION_RE.test(s) ? s.replace(/@(?:saber|enciclop[eé]dia)\b[:,-]?\s*/gi, "").trim() : "";
  }

  function fetchEnciclopedia(prompt, area) {
    if (!isFounder() && CLIENT_BLOCKED_RE.test(String(prompt || ""))) {
      return Promise.resolve({
        autorizado: false, escopo: "BLOQUEADO_GUARDIAN", title: "Conteúdo Administrativo Restrito", area: "Acesso Público",
        mensagem: "Este recurso pertence à área administrativa restrita. Posso ajudar com qualquer tema do conhecimento mundial!",
        summary: "Este recurso pertence à área administrativa restrita. Posso ajudar com qualquer tema do conhecimento mundial!",
        sourceName: "", sourceUrl: "", fontes_primarias_verificadas: [],
        selo_verificacao: "BLOQUEADO_GUARDIAN", related: ["História", "Ciências", "Filosofia"],
        cacheHit: false, provider: "", cronosSuggestion: null
      });
    }
    return window.fetch(resolveApiUrl("/api/enciclopedia-viva/query"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: prompt, area: area || "", role: isFounder() ? "founder" : "member" })
    }).then(function (r) { return r.json(); }).catch(function () {
      return {
        autorizado: true, escopo: "ENCICLOPEDIA_VIVA_PUBLICA", title: prompt, area: area || "Conhecimento Universal",
        summary: "A Enciclopédia Viva está temporariamente indisponível. Refaça a consulta ou explore os temas principais abaixo.",
        sourceName: isFounder() ? "Enciclopédia Viva · Regra 0800" : "Enciclopédia Viva", sourceUrl: "", fontes_primarias_verificadas: [],
        selo_verificacao: "PENDENTE_AUDITORIA", related: ["História", "Ciências", "Filosofia"],
        cacheHit: false, provider: isFounder() ? "Modo Local (Regra 0800)" : "Consulta Pública", cronosSuggestion: null
      };
    });
  }

  function ensurePinnedSousaThread() {
    var api = getApi();
    if (!api || !api.state || !Array.isArray(api.state.messengerThreads)) return;
    var list = api.state.messengerThreads, idx = -1;
    for (var i = 0; i < list.length; i++) if (list[i] && list[i].id === "sousa-ia") { idx = i; break; }
    if (idx === -1) {
      list.unshift({
        id: "sousa-ia", name: PIN_NAME, sub: PIN_SUB, pinned: true, unread: 0,
        messages: [{ author: PIN_NAME, time: "Agora", text: "Olá! Sou a SOUSA IA & Enciclopédia Viva. Envie sua dúvida ou use @Saber para fontes verificadas!", isAi: true }]
      });
    } else {
      var th = list[idx];
      th.name = PIN_NAME; th.sub = PIN_SUB; th.pinned = true;
      if (idx > 0) { list.splice(idx, 1); list.unshift(th); }
    }
  }

  function formatReplyForChat(data) {
    if (!data) return "Consulta indisponível no momento.";
    if (data.autorizado === false) return String(data.mensagem || "Este recurso pertence à área administrativa restrita. Posso ajudar com qualquer tema do conhecimento mundial!");
    var out = (data.title || "Saber / Conhecimento") + ": " + String(data.summary || "");
    if (data.sourceName) out += " — Fonte: " + data.sourceName + (isSafeHttps(data.sourceUrl) ? " (" + data.sourceUrl + ")" : "");
    if (data.cronosSuggestion && data.cronosSuggestion.show) out += " | Acervo 1926–2026: Portal Sousa 20 Cronos (" + data.cronosSuggestion.url + ")";
    return out;
  }

  function openDrawer(initialQuery, area) {
    var bd = document.getElementById("enciclopediaVivaBackdrop");
    if (!bd) return;
    bd.dataset.userOpened = "1";
    bd.classList.add("is-open"); bd.setAttribute("aria-hidden", "false");
    var inp = document.getElementById("encycQueryInput");
    if (inp) { if (initialQuery) inp.value = initialQuery; window.setTimeout(function () { inp.focus(); }, 60); }
    if (initialQuery) runDrawerSearch(initialQuery, area || "");
  }

  function closeDrawer() {
    var bd = document.getElementById("enciclopediaVivaBackdrop");
    if (bd) { delete bd.dataset.userOpened; bd.classList.remove("is-open"); bd.setAttribute("aria-hidden", "true"); }
  }

  function renderRecentHistory() {
    var box = document.getElementById("encycRecentBox"), list = loadJson(HIST_KEY, []);
    if (!box) return;
    clearNode(box);
    if (!Array.isArray(list) || !list.length) return;
    box.appendChild(mk("div", "sc-encyc-sources-heading", "Consultas recentes"));
    var row = mk("div", "sc-encyc-areas");
    list.slice(0, 6).forEach(function (term) {
      var b = mk("button", "sc-encyc-area-btn", term); b.type = "button";
      b.addEventListener("click", function () { var inp = document.getElementById("encycQueryInput"); if (inp) inp.value = term; runDrawerSearch(term, ""); });
      row.appendChild(b);
    });
    box.appendChild(row);
  }

  function renderDrawerResult(data, isLoading) {
    var stage = document.getElementById("encycResultStage");
    if (!stage) return;
    clearNode(stage);
    if (isLoading) {
      var lc = mk("div", "sc-encyc-result");
      lc.appendChild(mk("h3", "sc-encyc-res-title", "Consultando conhecimento mundial verificado..."));
      lc.appendChild(mk("p", "sc-encyc-res-text", isFounder()
        ? "Verificando cache semântico local (SQLite), fontes primárias auditáveis e proteção SOUSA_GUARDIAN."
        : "Buscando fontes públicas verificadas para sua pesquisa..."));
      stage.appendChild(lc);
      return;
    }
    if (!data) return;

    var card = mk("article", "sc-encyc-result" + (data.autorizado === false ? " is-blocked" : ""));
    var meta = [data.area || "Conhecimento Universal"];
    if (isFounder()) {
      if (data.selo_verificacao) meta.push(data.selo_verificacao);
      if (data.provider) meta.push(data.provider);
      if (data.cacheHit) meta.push("Cache instantâneo");
    } else if (data.verified) {
      meta.push("Fonte Verificada");
    }
    card.appendChild(mk("div", "sc-encyc-meta-line", meta.join(" · ")));
    card.appendChild(mk("h3", "sc-encyc-res-title", data.title || (isFounder() ? "Enciclopédia Viva" : "Saber / Conhecimento")));
    card.appendChild(mk("p", "sc-encyc-res-text", data.summary || data.mensagem || ""));

    var sources = Array.isArray(data.fontes_primarias_verificadas) ? data.fontes_primarias_verificadas : [];
    if (sources.length || data.sourceName) {
      var srcBox = mk("div", "sc-encyc-sources");
      srcBox.appendChild(mk("div", "sc-encyc-sources-heading", isFounder() ? "Fontes Verificadas (Genora REA)" : "Fontes Verificadas"));
      if (sources.length) {
        sources.forEach(function (src, idx) {
          var item = mk("div", "sc-encyc-source-item");
          item.appendChild(mk("span", "", "[" + (idx + 1) + "] " + (src.autor_ou_instituicao || "Fonte") + " (" + (src.ano || "2026") + ") — "));
          if (isSafeHttps(src.referencia_auditavel)) {
            var a = mk("a", "", src.titulo_fonte || "Abrir referência");
            a.href = src.referencia_auditavel; a.target = "_blank"; a.rel = "noopener noreferrer";
            item.appendChild(a);
          } else item.appendChild(mk("span", "", src.titulo_fonte || ""));
          srcBox.appendChild(item);
        });
      } else srcBox.appendChild(mk("div", "sc-encyc-source-item", data.sourceName));
      card.appendChild(srcBox);
    }

    if (data.cronosSuggestion && data.cronosSuggestion.show && isSafeHttps(data.cronosSuggestion.url)) {
      var cr = mk("div", "sc-encyc-cronos-box");
      cr.appendChild(mk("div", "sc-encyc-cronos-title", data.cronosSuggestion.title + " · " + data.cronosSuggestion.badge));
      cr.appendChild(mk("div", "sc-encyc-cronos-desc", data.cronosSuggestion.reason));
      var cl = mk("a", "sc-encyc-cronos-link", "Explorar no Sousa 20 Cronos");
      cl.href = data.cronosSuggestion.url; cl.target = "_blank"; cl.rel = "noopener noreferrer";
      cr.appendChild(cl);
      card.appendChild(cr);
    }

    if (data.autorizado !== false) {
      var acts = mk("div", "sc-encyc-actions");
      var shareBtn = mk("button", "sc-encyc-btn-sec", "Compartilhar no Feed"); shareBtn.type = "button";
      shareBtn.addEventListener("click", function () {
        var api = getApi(), inp = document.getElementById("postContentInput");
        closeDrawer(); if (api) api.switchView("inicio");
        if (inp) inp.value = formatReplyForChat(data) + " #EnciclopediaViva #SOUSASphere";
        if (window.SousaUxShell && typeof window.SousaUxShell.openComposer === "function") window.SousaUxShell.openComposer(""); else if (inp) inp.focus();
        if (api) api.showToast("Síntese verificada levada ao compositor do Feed!");
      });
      acts.appendChild(shareBtn);

      var msgrBtn = mk("button", "sc-encyc-btn-sec", "Enviar ao Sousa Messenger"); msgrBtn.type = "button";
      msgrBtn.addEventListener("click", function () {
        var api = getApi(); ensurePinnedSousaThread();
        if (api && api.state && Array.isArray(api.state.messengerThreads) && api.state.messengerThreads[0]) {
          var th = api.state.messengerThreads[0];
          th.messages.push({ author: PIN_NAME, time: nowHm(), text: formatReplyForChat(data), isAi: true });
          api.state.activeThreadId = th.id; api.persistState(); api.renderMessagesAndNotifs();
          closeDrawer(); api.switchView("mensagens");
        }
      });
      acts.appendChild(msgrBtn);

      if (Array.isArray(data.related)) {
        data.related.slice(0, 3).forEach(function (rel) {
          var rb = mk("button", "sc-encyc-btn-sec", "Explorar: " + rel); rb.type = "button";
          rb.addEventListener("click", function () { var qi = document.getElementById("encycQueryInput"); if (qi) qi.value = rel; runDrawerSearch(rel, data.area || ""); });
          acts.appendChild(rb);
        });
      }
      card.appendChild(acts);
    }
    if (data.autorizado !== false && window.SousaHospitalitySSOT && typeof window.SousaHospitalitySSOT.matchLocalUtilityIntent === "function") {
      var mktList = window.SousaMarketplace && typeof window.SousaMarketplace.getListings === "function" ? window.SousaMarketplace.getListings() : [];
      var localHit = window.SousaHospitalitySSOT.matchLocalUtilityIntent(data.title || "", mktList);
      if (localHit) {
        var lBox = mk("div", "sc-encyc-local-box");
        lBox.appendChild(mk("strong", "", "Guia Local · " + localHit.topic));
        lBox.appendChild(mk("div", "sc-mkt-ia-hint", localHit.tip));
        localHit.matches.slice(0, 2).forEach(function (m) {
          lBox.appendChild(mk("div", "sc-mkt-ia-hint", "• " + m.itemName + (m.businessName ? " (" + m.businessName + ")" : "") + (m.address ? " — " + m.address : "")));
        });
        var lBtn = mk("button", "sc-mkt-btn-navy", "Ver ofertas em Classificados & Ofertas");
        lBtn.type = "button";
        lBtn.addEventListener("click", function () { closeDrawer(); if (window.SousaMarketplace) window.SousaMarketplace.openWithSearch(localHit.query); });
        lBox.appendChild(lBtn);
        card.appendChild(lBox);
      }
    }
    stage.appendChild(card);
  }

  function runDrawerSearch(query, area) {
    var clean = String(query || "").trim();
    if (clean.length < 2) return;
    renderDrawerResult(null, true);
    var hist = loadJson(HIST_KEY, []);
    hist = [clean].concat((Array.isArray(hist) ? hist : []).filter(function (x) { return String(x).toLowerCase() !== clean.toLowerCase(); })).slice(0, 8);
    saveJson(HIST_KEY, hist); renderRecentHistory();
    fetchEnciclopedia(clean, area).then(function (data) {
      if (data && data.autorizado !== false && !data.title) data.title = clean;
      renderDrawerResult(data, false);
    });
  }

  function handleMentionInComment(detail) {
    var api = getApi();
    if (!api || !detail || !detail.postId || !MENTION_RE.test(detail.text || "")) return;
    var q = extractMentionQuery(detail.text);
    if (q.length < 2) return;
    var post = (api.state.posts || []).filter(function (p) { return p.id === detail.postId; })[0];
    if (!post) return;
    api.showToast("Enciclopédia Viva consultando fontes verificadas para @Saber...");
    fetchEnciclopedia(q, "Checagem Factual").then(function (data) {
      post.comments = post.comments || [];
      post.comments.push({ author: "SOUSA IA · Enciclopédia Viva", text: formatReplyForChat(data), isAi: true });
      api.persistState(); api.renderFeed();
    });
  }

  function handleMentionInMessenger(detail) {
    var api = getApi();
    if (!api || !detail || !detail.threadId || !detail.text) return;
    var q = extractMentionQuery(detail.text);
    if (!q) return;
    var th = (api.state.messengerThreads || []).filter(function (t) { return t.id === detail.threadId; })[0];
    if (!th) return;
    fetchEnciclopedia(q, "Sousa Messenger").then(function (data) {
      th.messages = th.messages || [];
      th.messages.push({ author: PIN_NAME, time: nowHm(), text: formatReplyForChat(data), isAi: true });
      api.persistState(); api.renderMessagesAndNotifs();
    });
  }

  function enhanceCommunityGroups() {
    var grid = document.getElementById("communitiesGrid");
    if (!grid) return;
    var store = loadJson(COMM_KEY, {});
    grid.querySelectorAll(".sc-stat-box").forEach(function (box, idx) {
      if (box.querySelector(".sc-comm-discuss")) return;
      var groupKey = "grupo-" + idx, wrap = mk("div", "sc-comm-discuss"), list = mk("div", "");
      list.style.display = "flex"; list.style.flexDirection = "column"; list.style.gap = "5px";
      function renderMsgs() {
        clearNode(list);
        (Array.isArray(store[groupKey]) ? store[groupKey] : []).slice(-4).forEach(function (m) {
          var row = mk("div", "sc-comm-msg" + (m.isSaber ? " is-saber" : ""));
          row.appendChild(mk("strong", "", m.author + ": ")); row.appendChild(document.createTextNode(m.text)); list.appendChild(row);
        });
      }
      renderMsgs();
      var form = mk("form", "sc-comm-form"), inp = mk("input", "sc-comment-input"), btn = mk("button", "sc-btn-primary", "Enviar");
      inp.type = "text"; inp.maxLength = 260; inp.placeholder = "Debater no grupo... (use @Saber ou @Enciclopedia)";
      btn.type = "submit"; form.appendChild(inp); form.appendChild(btn);
      form.addEventListener("submit", function (ev) {
        ev.preventDefault();
        var txt = inp.value.trim(); if (!txt) return;
        var api = getApi(), author = (api && api.state && api.state.activeUser && api.state.activeUser.name) || "Membro";
        if (window.SousaHospitalitySSOT && typeof window.SousaHospitalitySSOT.validatePublicExpressionSafety === "function") {
          var chk = window.SousaHospitalitySSOT.validatePublicExpressionSafety(txt, { autoRedactPii: true });
          if (!chk.allowed) { if (api) api.showToast(chk.reason); return; }
          if (chk.piiRedacted && api) api.showToast("Proteção Anti-PII aplicada automaticamente (SOUSA_GUARDIAN).");
          txt = chk.sanitizedText || txt;
        }
        store[groupKey] = Array.isArray(store[groupKey]) ? store[groupKey] : [];
        store[groupKey].push({ author: author, text: txt, isSaber: false });
        saveJson(COMM_KEY, store); inp.value = ""; renderMsgs();
        var mq = extractMentionQuery(txt);
        if (mq.length >= 2) {
          fetchEnciclopedia(mq, "Comunidade").then(function (data) {
            store[groupKey].push({ author: "SOUSA IA · Enciclopédia Viva", text: formatReplyForChat(data), isSaber: true });
            saveJson(COMM_KEY, store); renderMsgs();
          });
        }
      });
      wrap.appendChild(list); wrap.appendChild(form); box.appendChild(wrap);
    });
  }

  function initEnciclopediaViva() {
    ensurePinnedSousaThread();
    var api = getApi();
    if (api && typeof api.renderMessagesAndNotifs === "function") api.renderMessagesAndNotifs();
    var areasBox = document.getElementById("encycAreasBar");
    if (areasBox) {
      clearNode(areasBox);
      AREAS.forEach(function (area) {
        var b = mk("button", "sc-encyc-area-btn", area); b.type = "button";
        b.addEventListener("click", function () {
          areasBox.querySelectorAll(".sc-encyc-area-btn").forEach(function (x) { x.classList.toggle("is-active", x === b); });
          var inp = document.getElementById("encycQueryInput"); if (inp) inp.value = area;
          runDrawerSearch(area, area);
        });
        areasBox.appendChild(b);
      });
    }
    var on = function (id, ev, fn) { var e = document.getElementById(id); if (e) e.addEventListener(ev, fn); };
    on("btnTopEnciclopediaViva", "click", function () { openDrawer("", ""); });
    on("btnCloseEnciclopediaViva", "click", closeDrawer);
    on("enciclopediaVivaBackdrop", "click", function (ev) { if (ev.target && ev.target.id === "enciclopediaVivaBackdrop") closeDrawer(); });
    document.addEventListener("keydown", function (ev) { if (ev.key === "Escape") closeDrawer(); });
    on("encycSearchForm", "submit", function (ev) {
      ev.preventDefault();
      var inp = document.getElementById("encycQueryInput");
      if (inp && inp.value.trim()) runDrawerSearch(inp.value.trim(), "");
    });
    document.addEventListener("sousa:comment-added", function (ev) { handleMentionInComment(ev && ev.detail); });
    document.addEventListener("sousa:messenger-sent", function (ev) { handleMentionInMessenger(ev && ev.detail); });
    document.addEventListener("sousa:messages-rendered", ensurePinnedSousaThread);
    enhanceCommunityGroups(); renderRecentHistory();
    window.SousaEnciclopediaViva = { open: openDrawer, close: closeDrawer, query: runDrawerSearch, ensurePinnedThread: ensurePinnedSousaThread };
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initEnciclopediaViva); else initEnciclopediaViva();
})();
