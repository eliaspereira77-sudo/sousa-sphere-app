(function () {
  "use strict";

  var AFFECT_KEY = "sousa_sphere_affections_v1";
  var CITY_KEY = "sousa_sphere_weather_city_v1";
  var AFFECTIONS = [
    { key: "love", paths: ["M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"], label: "Amei", toast: "Carinho enviado com sucesso!" },
    { key: "hug", paths: ["M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2", "M12 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z", "M22 21v-2a4 4 0 0 0-3-3.87", "M16 3.13a4 4 0 0 1 0 7.75"], label: "Abraço", toast: "Abraço caloroso registrado na rede!" },
    { key: "inspire", paths: ["M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3Z"], label: "Inspirador", toast: "Ideia marcada como inspiradora!" },
    { key: "bright", paths: ["M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5", "M9 18h6", "M10 22h4"], label: "Brilhante", toast: "Reconhecimento intelectual registrado!" },
    { key: "clap", paths: ["M7 10v12", "M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z"], label: "Aplausos", toast: "Aplausos enviados para o autor!" }
  ];
  var KNOWLEDGE_AREAS = ["Ciências", "Filosofia", "História", "Tecnologia", "Direito", "Economia", "Artes & Literatura", "Saúde", "Natureza"];
  var pulseMode = "news", pulseData = { news: [], knowledge: [] }, searchDebounce = null, lastQueried = "";

  function getApi() { return window.SousaSphereAPI || null; }
  function isFounder() { return !(window.SousaSessionGuard && typeof window.SousaSessionGuard.isUser01Session === "function" && !window.SousaSessionGuard.isUser01Session()); }
  function clearNode(n) { while (n && n.firstChild) n.removeChild(n.firstChild); }
  function mk(tag, cls, txt) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    if (txt !== undefined) el.textContent = txt;
    return el;
  }
  function mkSvgIcon(paths, size) {
    var s = String(size || 13), ns = "http://www.w3.org/2000/svg";
    var svg = document.createElementNS(ns, "svg");
    svg.setAttribute("width", s); svg.setAttribute("height", s); svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none"); svg.setAttribute("stroke", "currentColor"); svg.setAttribute("stroke-width", "1.9");
    svg.setAttribute("stroke-linecap", "round"); svg.setAttribute("stroke-linejoin", "round"); svg.setAttribute("aria-hidden", "true");
    (paths || []).forEach(function (d) { var p = document.createElementNS(ns, "path"); p.setAttribute("d", d); svg.appendChild(p); });
    return svg;
  }
  function loadAffectStore() {
    try { var raw = JSON.parse(window.localStorage.getItem(AFFECT_KEY) || "{}"); return raw && typeof raw === "object" ? raw : {}; }
    catch (_e) { return {}; }
  }
  function saveAffectStore(st) { try { window.localStorage.setItem(AFFECT_KEY, JSON.stringify(st)); } catch (_e) {} }
  var affectStore = loadAffectStore();

  function renderWeather(data) {
    var cityEl = document.getElementById("localWeatherCity"), condEl = document.getElementById("localWeatherCondition");
    var tempEl = document.getElementById("localWeatherTemp"), metaEl = document.getElementById("localWeatherMetrics");
    if (!cityEl || !condEl || !tempEl || !metaEl) return;
    cityEl.textContent = data.city || "Itinga do Pará - PA";
    condEl.textContent = data.condition || "Tempo estável";
    tempEl.textContent = typeof data.temperatureC === "number" ? Math.round(data.temperatureC) + "°C" : "--°C";
    clearNode(metaEl);
    [
      "Sensação " + (typeof data.feelsLikeC === "number" ? Math.round(data.feelsLikeC) + "°C" : "--"),
      "Umidade " + (typeof data.humidity === "number" ? data.humidity + "%" : "--"),
      "Vento " + (typeof data.windKmh === "number" ? Math.round(data.windKmh) + " km/h" : "--")
    ].forEach(function (txt, i) { if (i > 0) metaEl.appendChild(mk("span", "", "·")); metaEl.appendChild(mk("span", "", txt)); });
  }

  function fetchLocalWeather(opts) {
    var params = [];
    if (opts && typeof opts.lat === "number" && typeof opts.lon === "number") {
      params.push("lat=" + encodeURIComponent(String(opts.lat)), "lon=" + encodeURIComponent(String(opts.lon)));
    } else {
      var savedCity = (opts && opts.city) || "";
      if (!savedCity) { try { savedCity = window.localStorage.getItem(CITY_KEY) || ""; } catch (_e) {} }
      var api = getApi(), fallback = (api && api.state && api.state.activeUser && api.state.activeUser.city) || "Itinga do Pará - PA";
      params.push("city=" + encodeURIComponent(savedCity || fallback));
    }
    var condEl = document.getElementById("localWeatherCondition");
    if (condEl) condEl.textContent = "Atualizando tempo local...";
    window.fetch("/api/local-weather?" + params.join("&"))
      .then(function (r) { return r.ok ? r.json() : Promise.reject(new Error("weather")); })
      .then(function (d) { renderWeather(d); if (d && d.city) { try { window.localStorage.setItem(CITY_KEY, d.city); } catch (_e) {} } })
      .catch(function () { renderWeather({ city: "Itinga do Pará - PA", icon: "", condition: "Clima amazônico · Referência local", temperatureC: 29, feelsLikeC: 31, humidity: 68, windKmh: 11 }); });
  }

  function sendDraftToComposer(text, topic, asAi) {
    var api = getApi(), inp = document.getElementById("postContentInput");
    var topicSel = document.getElementById("postTopicSelect"), modeSel = document.getElementById("postAuthorMode");
    if (api) api.switchView("inicio");
    if (topicSel && topic) {
      for (var i = 0; i < topicSel.options.length; i++) {
        if (topicSel.options[i].value.toLowerCase().indexOf(topic.toLowerCase()) === 0) { topicSel.value = topicSel.options[i].value; break; }
      }
    }
    if (modeSel && asAi) modeSel.value = "ai";
    if (inp) inp.value = text;
    if (window.SousaUxShell && typeof window.SousaUxShell.openComposer === "function") {
      window.SousaUxShell.openComposer("");
    } else if (inp) {
      inp.focus();
      inp.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    if (api) api.showToast("Rascunho pronto no compositor! Revise e clique em Publicar.");
  }

  function renderSaberResult(res, isLoading) {
    var box = document.getElementById("saberResultBox");
    if (!box) return;
    clearNode(box);
    box.classList.add("is-visible");
    if (isLoading) {
      box.appendChild(mk("div", "sc-saber-res-title", "Agente Saber & Conhecimento consultando fontes verificadas..."));
      box.appendChild(mk("div", "sc-saber-res-body", isFounder() ? "Buscando síntese precisa e referências auditáveis (Regra 0800)." : "Buscando síntese precisa e referências auditáveis."));
      return;
    }
    if (!res) { box.classList.remove("is-visible"); return; }
    box.appendChild(mk("div", "sc-saber-res-title", (res.area ? res.area + " · " : "") + (res.title || "Enciclopédia Viva")));
    box.appendChild(mk("div", "sc-saber-res-body", res.summary || res.mensagem || "Informação disponível para consulta."));
    var srcRow = mk("div", "sc-saber-res-source");
    srcRow.appendChild(mk("span", "", "Enciclopédia Viva · Fonte:"));
    if (res.sourceUrl && /^https:\/\//i.test(res.sourceUrl)) {
      var a = mk("a", "", res.sourceName || "Referência verificada");
      a.href = res.sourceUrl; a.target = "_blank"; a.rel = "noopener noreferrer";
      srcRow.appendChild(a);
    } else srcRow.appendChild(mk("span", "", res.sourceName || "Acervo Verificado SOUSA"));
    box.appendChild(srcRow);

    if (res.cronosSuggestion && res.cronosSuggestion.show && /^https:\/\//i.test(res.cronosSuggestion.url || "")) {
      var crBox = mk("div", "sc-encyc-cronos-box");
      crBox.appendChild(mk("div", "sc-encyc-cronos-title", res.cronosSuggestion.title + " · " + res.cronosSuggestion.badge));
      crBox.appendChild(mk("div", "sc-encyc-cronos-desc", res.cronosSuggestion.reason));
      var crA = mk("a", "sc-encyc-cronos-link", "Abrir Sousa 20 Cronos");
      crA.href = res.cronosSuggestion.url; crA.target = "_blank"; crA.rel = "noopener noreferrer";
      crBox.appendChild(crA);
      box.appendChild(crBox);
    }

    var acts = mk("div", "sc-saber-res-actions");
    if (res.autorizado !== false) {
      var pubBtn = mk("button", "sc-soft-btn is-primary", "Compartilhar no Feed");
      pubBtn.type = "button";
      pubBtn.addEventListener("click", function () {
        var tag = "#" + String(res.area || "Conhecimento").replace(/[^\p{L}\p{N}]+/gu, "");
        var snippet = res.title + ": " + String(res.summary || "").slice(0, 320) + (res.sourceName ? " (Fonte: " + res.sourceName + ")" : "") + " " + tag + " #EnciclopediaViva #SOUSASphere";
        sendDraftToComposer(snippet, res.area || "Educação", true);
      });
      acts.appendChild(pubBtn);
      if (window.SousaEnciclopediaViva && typeof window.SousaEnciclopediaViva.open === "function") {
        var drwBtn = mk("button", "sc-soft-btn", "Abrir Enciclopédia Viva");
        drwBtn.type = "button";
        drwBtn.addEventListener("click", function () { window.SousaEnciclopediaViva.open(res.title || "", res.area || ""); });
        acts.appendChild(drwBtn);
      }
    }
    if (Array.isArray(res.related)) {
      res.related.slice(0, 2).forEach(function (term) {
        var relBtn = mk("button", "sc-soft-btn", "Explorar: " + term); relBtn.type = "button";
        relBtn.addEventListener("click", function () { querySaberAgent(term, res.area || ""); });
        acts.appendChild(relBtn);
      });
    }
    var closeBtn = mk("button", "sc-soft-btn", "Fechar"); closeBtn.type = "button";
    closeBtn.addEventListener("click", function () { box.classList.remove("is-visible"); });
    acts.appendChild(closeBtn);
    box.appendChild(acts);
  }

  function querySaberAgent(rawQuery, area) {
    var q = String(rawQuery || "").trim();
    if (q.length < 2) return;
    lastQueried = q.toLowerCase();
    var saberInp = document.getElementById("saberQueryInput");
    if (saberInp && saberInp.value !== q) saberInp.value = q;
    renderSaberResult(null, true);
    window.fetch("/api/saber-conhecimento/query?q=" + encodeURIComponent(q) + (area ? "&area=" + encodeURIComponent(area) : ""))
      .then(function (r) { return r.ok ? r.json() : Promise.reject(new Error("saber")); })
      .then(function (data) { renderSaberResult(data, false); })
      .catch(function () {
        renderSaberResult({
          title: q, area: area || "Conhecimento Geral",
          summary: "O Agente Saber & Conhecimento está operando em modo econômico local. Aprofunde este tema com a SOUSA IA ou abra um debate construtivo com a comunidade.",
          sourceName: isFounder() ? "Acervo Verificado SOUSA · Regra 0800" : "Acervo Verificado SOUSA", related: ["Filosofia Grega", "Direito Romano"]
        }, false);
      });
  }

  function renderPulseList() {
    var list = document.getElementById("spherePulseList");
    if (!list) return;
    clearNode(list);
    var items = pulseMode === "knowledge" ? pulseData.knowledge : pulseData.news;
    if (!items || items.length === 0) { list.appendChild(mk("li", "sc-pulse-item", "Carregando assuntos em alta e saberes verificados...")); return; }
    items.slice(0, 5).forEach(function (it) {
      var li = mk("li", "sc-pulse-item");
      li.appendChild(mk("div", "sc-pulse-kicker", (it.category || "Em Alta") + (it.tag ? " · " + it.tag : "")));
      li.appendChild(mk("div", "sc-pulse-headline", it.title));
      if (it.summary) li.appendChild(mk("div", "sc-pulse-desc", it.summary));
      var row = mk("div", "sc-pulse-item-actions");
      var askBtn = mk("button", "sc-soft-btn is-primary", "Saber mais"); askBtn.type = "button";
      askBtn.addEventListener("click", function () {
        var api = getApi();
        if (api) api.switchView("inicio");
        querySaberAgent(it.query || it.title, it.category || "");
        var card = document.getElementById("saberConhecimentoCard");
        if (card) card.scrollIntoView({ behavior: "smooth", block: "start" });
      });
      var debBtn = mk("button", "sc-soft-btn", "Debater"); debBtn.type = "button";
      debBtn.addEventListener("click", function () {
        sendDraftToComposer(it.title + " — O que você pensa sobre isso? " + (it.tag || "#Conhecimento") + " #SOUSASphere", it.category || "Educação", false);
      });
      row.appendChild(askBtn); row.appendChild(debBtn); li.appendChild(row); list.appendChild(li);
    });
  }

  function loadPulseHighlights() {
    window.fetch("/api/pulse/highlights")
      .then(function (r) { return r.ok ? r.json() : Promise.reject(new Error("pulse")); })
      .then(function (data) {
        pulseData = { news: Array.isArray(data.news) ? data.news : [], knowledge: Array.isArray(data.knowledge) ? data.knowledge : [] };
        renderPulseList();
      })
      .catch(function () { renderPulseList(); });
  }

  function enhanceFeedAffections() {
    var api = getApi(), list = document.getElementById("feedList");
    if (!api || !list) return;
    list.querySelectorAll("article.sc-post").forEach(function (art, idx) {
      var post = api.state.posts[idx];
      if (!post) return;
      var oldBar = art.querySelector(".sc-affection-bar");
      if (oldBar) oldBar.remove();
      var bar = mk("div", "sc-affection-bar");
      bar.setAttribute("role", "group"); bar.setAttribute("aria-label", "Reações afetivas e reconhecimento");
      var postRec = affectStore[post.id] || {};
      AFFECTIONS.forEach(function (af) {
        var cur = postRec[af.key] || { count: (idx === 0 && af.key === "love" ? 5 : idx === 0 && af.key === "clap" ? 3 : 0), active: false };
        var btn = mk("button", "sc-affect-btn" + (cur.active ? " is-active" : ""));
        btn.type = "button"; btn.setAttribute("aria-pressed", String(Boolean(cur.active)));
        function paintAffect() {
          clearNode(btn); btn.appendChild(mkSvgIcon(af.paths, 13));
          btn.appendChild(mk("span", "", af.label + (cur.count > 0 ? " " + cur.count : "")));
        }
        paintAffect();
        btn.addEventListener("click", function () {
          cur.active = !cur.active;
          cur.count = Math.max(0, (cur.count || 0) + (cur.active ? 1 : -1));
          postRec[af.key] = cur; affectStore[post.id] = postRec; saveAffectStore(affectStore);
          btn.classList.toggle("is-active", cur.active); btn.setAttribute("aria-pressed", String(cur.active));
          paintAffect();
          btn.classList.remove("is-pop"); void btn.offsetWidth; btn.classList.add("is-pop");
          if (cur.active) api.showToast(af.toast);
        });
        bar.appendChild(btn);
      });
      var actions = art.querySelector(".sc-post-actions");
      if (actions) art.insertBefore(bar, actions); else art.appendChild(bar);
    });
  }

  function initSpherePulse() {
    var areasBox = document.getElementById("saberAreaChips");
    if (areasBox) {
      clearNode(areasBox);
      KNOWLEDGE_AREAS.forEach(function (area) {
        var b = mk("button", "sc-soft-btn", area); b.type = "button";
        b.addEventListener("click", function () { querySaberAgent(area, area); });
        areasBox.appendChild(b);
      });
    }
    var saberForm = document.getElementById("saberSearchForm");
    if (saberForm) saberForm.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var inp = document.getElementById("saberQueryInput");
      if (inp && inp.value.trim()) querySaberAgent(inp.value.trim(), "");
    });
    var globalSearch = document.getElementById("globalSearchInput");
    if (globalSearch) {
      globalSearch.addEventListener("input", function () {
        var q = String(globalSearch.value || "").trim();
        window.clearTimeout(searchDebounce);
        if (q.length < 3) return;
        searchDebounce = window.setTimeout(function () { if (q.toLowerCase() !== lastQueried) querySaberAgent(q, ""); }, 520);
      });
      globalSearch.addEventListener("keydown", function (ev) {
        if (ev.key === "Enter") {
          var q = String(globalSearch.value || "").trim();
          if (q.length >= 2) {
            ev.preventDefault();
            var api = getApi();
            if (api) api.switchView("inicio");
            querySaberAgent(q, "");
            var saberCard = document.getElementById("saberConhecimentoCard");
            if (saberCard) saberCard.scrollIntoView({ behavior: "smooth", block: "nearest" });
          }
        }
      });
    }
    var btnGps = document.getElementById("btnWeatherUseGps");
    if (btnGps) btnGps.addEventListener("click", function () {
      var api = getApi();
      if (!navigator.geolocation) { if (api) api.showToast("Geolocalização indisponível neste navegador."); return; }
      if (api) api.showToast("Consultando sua localização para o tempo local...");
      navigator.geolocation.getCurrentPosition(
        function (pos) { fetchLocalWeather({ lat: pos.coords.latitude, lon: pos.coords.longitude }); },
        function () { fetchLocalWeather({ city: "Itinga do Pará - PA" }); },
        { timeout: 6000 }
      );
    });
    var btnCity = document.getElementById("btnWeatherSwitchCity"), cities = ["Itinga do Pará - PA", "Dom Eliseu - PA", "Belém - PA", "Imperatriz - MA", "São Paulo - SP"], cityIdx = 0;
    if (btnCity) btnCity.addEventListener("click", function () { cityIdx = (cityIdx + 1) % cities.length; fetchLocalWeather({ city: cities[cityIdx] }); });
    var btnWarmth = document.getElementById("btnSendNetworkWarmth");
    if (btnWarmth) btnWarmth.addEventListener("click", function () {
      var notes = [
        "Passando para desejar um dia cheio de paz, sabedoria e boas realizações a todos na SOUSA Sphere! #Gratidão #Afetividade #SOUSASphere",
        "Que o nosso diálogo hoje inspire coragem, respeito e prosperidade na comunidade! Um abraço caloroso a cada membro. #Comunidade #SOUSASphere",
        "Quem merece um elogio sincero hoje? Deixe nos comentários uma palavra de incentivo para alguém especial! #Afetividade #SOUSASphere"
      ];
      sendDraftToComposer(notes[Math.floor(Math.random() * notes.length)], "Comunidade & Cidade", false);
    });
    document.querySelectorAll(".sc-pulse-tab[data-pulse-tab]").forEach(function (tab) {
      tab.addEventListener("click", function () {
        pulseMode = tab.getAttribute("data-pulse-tab") || "news";
        document.querySelectorAll(".sc-pulse-tab[data-pulse-tab]").forEach(function (t) { var act = t === tab; t.classList.toggle("is-active", act); t.setAttribute("aria-selected", String(act)); });
        renderPulseList();
      });
    });
    fetchLocalWeather(); loadPulseHighlights(); enhanceFeedAffections();
    document.addEventListener("sousa:feed-rendered", function () { window.setTimeout(enhanceFeedAffections, 25); });
    window.SousaSpherePulse = { querySaber: querySaberAgent, refreshWeather: fetchLocalWeather, refreshPulse: loadPulseHighlights };
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initSpherePulse);
  else initSpherePulse();
})();
