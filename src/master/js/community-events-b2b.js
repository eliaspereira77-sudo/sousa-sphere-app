/* SOUSA SPHERE — Eventos Locais (Facebook) & Vitrine B2B / Artigos / Oportunidades (LinkedIn) · SSOT <= 350 linhas */
(function () {
  "use strict";

  var EVENTS_KEY = "sousa_sphere_local_events_v1";
  var B2B_KEY = "sousa_sphere_b2b_items_v1";

  var DEFAULT_EVENTS = [
    { id: "ev-feira-itinga", title: "Feira de Empreendedores & Produtos Regionais", when: "Sábado · 08h00 às 13h00", where: "Praça Central — Itinga do Pará - PA", host: "Comunidade Empreendedora Local", rsvps: 28, joined: false },
    { id: "ev-leitura-saber", title: "Roda de Leitura & Fontes Históricas (@Saber)", when: "Quarta · 19h30", where: "Auditório Comunitário & Transmissão SOUSA Sphere", host: "Academia do Mérito", rsvps: 19, joined: false },
    { id: "ev-tech-domeliseu", title: "Encontro de Tecnologia, Comércio & Educação Digital", when: "Próximo Domingo · 09h30", where: "Dom Eliseu - PA · Fronteira PA–MA", host: "Rede Regional SOUSA Sphere", rsvps: 24, joined: false }
  ];

  var DEFAULT_B2B = [
    { id: "b2b-artigo-1", kind: "Artigo Longo", title: "Atendimento com Hospitalidade Genuína no Comércio Regional", author: "Rede Empreendedora PA–MA", summary: "Guia prático inspirado em princípios clássicos de relações humanas para fidelizar clientes locais pelo nome, fortalecer confiança comunitária e ampliar indicações espontâneas sem depender de anúncios invasivos." },
    { id: "b2b-vaga-1", kind: "Oportunidade B2B", title: "Parceria Aberta · Produtores Rurais, Artesãos e Logística Local", author: "Cooperativa & Comércio Itinga", summary: "Chamada transparente para fornecedores de alimentos regionais, manutenção técnica e transporte compartilhado entre Itinga do Pará - PA e Dom Eliseu - PA. Contato direto sem intermediários ocultos." }
  ];

  function getApi() { return window.SousaSphereAPI || null; }
  function isGuest() { return Boolean(window.SousaGuestAccount && typeof window.SousaGuestAccount.isGuestMode === "function" && window.SousaGuestAccount.isGuestMode()); }
  function guardGuest(action) {
    if (!isGuest()) return false;
    var api = getApi();
    if (window.SousaGuestAccount && typeof window.SousaGuestAccount.exitGuestMode === "function") {
      window.SousaGuestAccount.exitGuestMode(true, true);
    } else if (api && typeof api.switchView === "function") {
      api.switchView("cadastro");
    }
    if (api && typeof api.showToast === "function") api.showToast("Modo Visitante: crie seu perfil gratuito (13+) para " + action + ".");
    return true;
  }
  function clearNode(n) { while (n && n.firstChild) n.removeChild(n.firstChild); }
  function mk(tag, cls, txt) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    if (txt !== undefined && txt !== null) el.textContent = String(txt);
    return el;
  }
  function loadList(key, fallback) {
    try {
      var parsed = JSON.parse(window.localStorage.getItem(key) || "null");
      if (Array.isArray(parsed) && parsed.length) return parsed;
    } catch (_e) {}
    return fallback.map(function (item) { return Object.assign({}, item); });
  }
  function saveList(key, list) {
    try { window.localStorage.setItem(key, JSON.stringify(list)); } catch (_e) {}
  }
  function validateText(txt) {
    if (window.SousaHospitalitySSOT && typeof window.SousaHospitalitySSOT.validatePublicExpressionSafety === "function") {
      return window.SousaHospitalitySSOT.validatePublicExpressionSafety(txt, { autoRedactPii: true });
    }
    return { allowed: true, sanitizedText: txt, reason: "" };
  }
  function publishToFeed(topic, bodyText) {
    var api = getApi();
    if (!api || !api.state || !Array.isArray(api.state.posts)) return;
    var u = api.state.activeUser || { name: "Membro SOUSA Sphere", role: "Membro", profileMode: "human" };
    api.state.posts.unshift({
      id: "post-ceb-" + Date.now(), author: u.name, authorRole: u.role || "Membro", authorMode: u.profileMode || "human",
      topic: topic, createdAt: "Agora", publishedAtMs: Date.now(), content: bodyText,
      likes: 0, liked: false, dislikes: 0, disliked: false, views: 1, reach: 1, shares: 0, saves: 0, comments: [], media: null
    });
    if (typeof api.persistState === "function") api.persistState();
    if (typeof api.renderFeed === "function") api.renderFeed();
    if (typeof api.showToast === "function") api.showToast("Publicado no Feed principal em ordem cronológica!");
  }

  var eventsList = loadList(EVENTS_KEY, DEFAULT_EVENTS);
  var b2bList = loadList(B2B_KEY, DEFAULT_B2B);
  var eventFormOpen = false;
  var b2bFormOpen = false;

  function renderEventsCard(host) {
    var card = document.getElementById("scLocalEventsBoard") || mk("div", "sc-card sc-section-card sc-ceb-card");
    card.id = "scLocalEventsBoard";
    clearNode(card);

    var head = mk("div", "sc-ceb-head");
    var titles = mk("div");
    titles.appendChild(mk("h2", "sc-section-title", "Eventos Locais da Comunidade"));
    titles.appendChild(mk("p", "sc-section-sub", "Confirme presença com 1 clique, convide vizinhos ou organize um encontro local."));
    var toggleBtn = mk("button", "sc-btn-secondary", eventFormOpen ? "Fechar formulário" : "+ Novo Evento Local");
    toggleBtn.type = "button";
    toggleBtn.addEventListener("click", function () { if (guardGuest("criar eventos locais")) return; eventFormOpen = !eventFormOpen; renderEventsCard(host); });
    head.appendChild(titles); head.appendChild(toggleBtn); card.appendChild(head);

    if (eventFormOpen) {
      var form = mk("form", "sc-ceb-form");
      var inpTitle = mk("input", "sc-input"); inpTitle.type = "text"; inpTitle.maxLength = 100; inpTitle.placeholder = "Nome do evento comunitário..."; inpTitle.required = true;
      var row = mk("div", "sc-fb-row-2");
      var inpWhen = mk("input", "sc-input"); inpWhen.type = "text"; inpWhen.maxLength = 60; inpWhen.placeholder = "Data e horário (ex.: Sábado · 16h)"; inpWhen.required = true;
      var inpWhere = mk("input", "sc-input"); inpWhere.type = "text"; inpWhere.maxLength = 90; inpWhere.placeholder = "Local / Cidade"; inpWhere.required = true;
      row.appendChild(inpWhen); row.appendChild(inpWhere);
      var subBtn = mk("button", "sc-btn-primary", "Publicar Evento Local"); subBtn.type = "submit";
      form.appendChild(inpTitle); form.appendChild(row); form.appendChild(subBtn);
      form.addEventListener("submit", function (ev) {
        ev.preventDefault();
        if (guardGuest("criar eventos locais")) return;
        var raw = inpTitle.value.trim() + " " + inpWhen.value.trim() + " " + inpWhere.value.trim();
        var chk = validateText(raw);
        var api = getApi();
        if (!chk.allowed) { if (api) api.showToast(chk.reason); return; }
        var u = (api && api.state && api.state.activeUser && api.state.activeUser.name) || "Comunidade Local";
        var item = { id: "ev-" + Date.now(), title: inpTitle.value.trim(), when: inpWhen.value.trim(), where: inpWhere.value.trim(), host: u, rsvps: 1, joined: true };
        eventsList.unshift(item); saveList(EVENTS_KEY, eventsList); eventFormOpen = false; renderEventsCard(host);
        if (api) api.showToast("Evento local criado e aberto para confirmações!");
      });
      card.appendChild(form);
    }

    var grid = mk("div", "sc-ceb-grid");
    eventsList.forEach(function (evItem) {
      var row = mk("article", "sc-ceb-item");
      row.appendChild(mk("div", "sc-ceb-kicker", evItem.when + " · " + evItem.where));
      row.appendChild(mk("h3", "sc-ceb-item-title", evItem.title));
      row.appendChild(mk("div", "sc-ceb-meta", "Organização: " + evItem.host + " · " + evItem.rsvps + " confirmação(ões)"));
      var acts = mk("div", "sc-ceb-actions");
      var rsvpBtn = mk("button", evItem.joined ? "sc-btn-gold" : "sc-btn-primary", evItem.joined ? "Presença confirmada" : "Vou participar");
      rsvpBtn.type = "button";
      rsvpBtn.addEventListener("click", function () {
        if (guardGuest("confirmar presença em eventos")) return;
        evItem.joined = !evItem.joined;
        evItem.rsvps = Math.max(0, (evItem.rsvps || 0) + (evItem.joined ? 1 : -1));
        saveList(EVENTS_KEY, eventsList); renderEventsCard(host);
        var api = getApi(); if (api) api.showToast(evItem.joined ? "Presença confirmada no evento!" : "Confirmação removida.");
      });
      var shareBtn = mk("button", "sc-btn-secondary", "Divulgar no Feed");
      shareBtn.type = "button";
      shareBtn.addEventListener("click", function () {
        if (guardGuest("divulgar eventos no Feed")) return;
        publishToFeed("Comunidade & Cidade", "[Evento Local] " + evItem.title + " — " + evItem.when + " em " + evItem.where + ". Confirme presença na aba Comunidades!");
      });
      acts.appendChild(rsvpBtn);       var rsvpBtn = mk("button", "sc-ev-btn" + (ev.joined ? " is-joined" : ""), ev.joined ? "Presen\u00e7a confirmada" : "Confirmar presen\u00e7a");
      rsvpBtn.type = "button";
      rsvpBtn.addEventListener("click", function () { toggleRsvp(ev.id); });
      acts.appendChild(rsvpBtn);
      acts.appendChild(shareBtn); row.appendChild(acts); grid.appendChild(row);
    });
    card.appendChild(grid);
    if (!card.parentNode) host.appendChild(card);
  }

  function renderB2bCard(host) {
    var card = document.getElementById("scB2bShowcaseBoard") || mk("div", "sc-card sc-section-card sc-ceb-card");
    card.id = "scB2bShowcaseBoard";
    clearNode(card);

    var head = mk("div", "sc-ceb-head");
    var titles = mk("div");
    titles.appendChild(mk("h2", "sc-section-title", "Portfólio B2B, Artigos Longos & Oportunidades"));
    titles.appendChild(mk("p", "sc-section-sub", "Espaço profissional para artigos aprofundados, parcerias comerciais e oportunidades reais."));
    var toggleBtn = mk("button", "sc-btn-secondary", b2bFormOpen ? "Fechar editor" : "+ Publicar Artigo ou Oportunidade");
    toggleBtn.type = "button";
    toggleBtn.addEventListener("click", function () { if (guardGuest("publicar no portfólio B2B")) return; b2bFormOpen = !b2bFormOpen; renderB2bCard(host); });
    head.appendChild(titles); head.appendChild(toggleBtn); card.appendChild(head);

    if (b2bFormOpen) {
      var form = mk("form", "sc-ceb-form");
      var row = mk("div", "sc-fb-row-2");
      var selKind = mk("select", "sc-input");
      ["Artigo Longo", "Oportunidade B2B", "Parceria Local"].forEach(function (optLbl) {
        var op = mk("option", "", optLbl); op.value = optLbl; selKind.appendChild(op);
      });
      var inpTitle = mk("input", "sc-input"); inpTitle.type = "text"; inpTitle.maxLength = 120; inpTitle.placeholder = "Título do artigo ou oportunidade..."; inpTitle.required = true;
      row.appendChild(selKind); row.appendChild(inpTitle);
      var ta = mk("textarea", "sc-input"); ta.rows = 4; ta.maxLength = 900; ta.placeholder = "Descreva com clareza sua tese, portfólio ou oportunidade de parceria (até 900 caracteres)..."; ta.required = true;
      var subBtn = mk("button", "sc-btn-primary", "Publicar no Portfólio & Feed"); subBtn.type = "submit";
      form.appendChild(row); form.appendChild(ta); form.appendChild(subBtn);
      form.addEventListener("submit", function (ev) {
        ev.preventDefault();
        if (guardGuest("publicar artigos ou oportunidades B2B")) return;
        var chk = validateText(inpTitle.value.trim() + " " + ta.value.trim());
        var api = getApi();
        if (!chk.allowed) { if (api) api.showToast(chk.reason); return; }
        var u = (api && api.state && api.state.activeUser && api.state.activeUser.name) || "Profissional SOUSA Sphere";
        var item = { id: "b2b-" + Date.now(), kind: selKind.value, title: inpTitle.value.trim(), author: u, summary: ta.value.trim() };
        b2bList.unshift(item); saveList(B2B_KEY, b2bList); b2bFormOpen = false; renderB2bCard(host); renderProfileConnectionsB2b();
        publishToFeed("Negócios", "[" + item.kind + "] " + item.title + "\n\n" + item.summary);
      });
      card.appendChild(form);
    }

    var grid = mk("div", "sc-ceb-grid");
    b2bList.forEach(function (it) {
      var row = mk("article", "sc-ceb-item");
      row.appendChild(mk("span", "sc-ceb-badge", it.kind));
      row.appendChild(mk("h3", "sc-ceb-item-title", it.title));
      row.appendChild(mk("p", "sc-ceb-body", it.summary));
      row.appendChild(mk("div", "sc-ceb-meta", "Autor / Organização: " + it.author));
      var acts = mk("div", "sc-ceb-actions");
      var shareBtn = mk("button", "sc-btn-secondary", "Enviar ao Feed");
      shareBtn.type = "button";
      shareBtn.addEventListener("click", function () { if (!guardGuest("enviar publicações ao Feed")) publishToFeed("Negócios", "[" + it.kind + "] " + it.title + "\n\n" + it.summary); });
      acts.appendChild(shareBtn); row.appendChild(acts); grid.appendChild(row);
    });
    card.appendChild(grid);
    if (!card.parentNode) host.appendChild(card);
  }

  function renderProfileConnectionsB2b() {
    var tab = document.getElementById("profileTabConnections");
    if (!tab) return;
    var box = document.getElementById("profileB2bSummaryCard") || mk("div", "sc-stat-box sc-ceb-profile-box");
    box.id = "profileB2bSummaryCard";
    clearNode(box);
    box.appendChild(mk("strong", "", "Portfólio B2B, Artigos & Oportunidades (" + b2bList.length + ")"));
    box.appendChild(mk("div", "sc-ceb-meta", "Última publicação: " + (b2bList[0] ? b2bList[0].title : "Disponível em Comunidades")));
    var btn = mk("button", "sc-btn-secondary", "Abrir Portfólio & Oportunidades");
    btn.type = "button";
    btn.addEventListener("click", function () {
      var api = getApi();
      if (api && typeof api.switchView === "function") api.switchView("comunidades");
    });
    box.appendChild(btn);
    if (!box.parentNode) tab.appendChild(box);
  }

  /* Fase2: filtro, estatisticas e RSVP sincronizado de eventos. */
  function normalizeText(v) { return String(v || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""); }
  function filterEvents(query, kind) {
    var q = normalizeText(query);
    return eventsList.filter(function (ev) {
      if (kind && ev.kind !== kind) return false;
      if (!q) return true;
      return normalizeText(ev.title + " " + ev.where + " " + ev.host + " " + ev.kind).indexOf(q) >= 0;
    });
  }
  function isRsvped(id) { var ev = eventsList.filter(function (e) { return String(e.id) === String(id); })[0]; return !!(ev && ev.joined); }
  function toggleRsvp(id) {
    var ev = eventsList.filter(function (e) { return String(e.id) === String(id); })[0];
    if (!ev) return false;
    ev.joined = !ev.joined;
    ev.rsvps = Math.max(0, (Number(ev.rsvps) || 0) + (ev.joined ? 1 : -1));
    saveList(EVENTS_KEY, eventsList);
    var api = getApi();
    if (api && typeof api.showToast === "function") api.showToast(ev.joined ? "Presen\u00e7a confirmada no evento." : "Presen\u00e7a cancelada.");
    render(); return ev.joined;
  }
  function eventStats() {
    return { total: eventsList.length,
      confirmed: eventsList.filter(function (e) { return e.joined; }).length,
      rsvps: eventsList.reduce(function (n, e) { return n + (Number(e.rsvps) || 0); }, 0),
      kinds: eventsList.reduce(function (acc, e) { acc[e.kind] = (acc[e.kind] || 0) + 1; return acc; }, {}) };
  }
  function initCommunityEventsAndB2b() {
    var host = document.getElementById("view-comunidades");
    if (host) {
      renderEventsCard(host);
      renderB2bCard(host);
    }
    renderProfileConnectionsB2b();
    window.SousaCommunityEventsB2b = {
      refresh: function () {
        if (host) { renderEventsCard(host); renderB2bCard(host); }
        renderProfileConnectionsB2b();
      }
    };
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initCommunityEventsAndB2b);
  else initCommunityEventsAndB2b();
})();
