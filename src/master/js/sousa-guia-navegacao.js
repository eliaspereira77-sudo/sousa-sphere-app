/* SOUSA SPHERE — Guia Mão na Mão, Efeito [Mostrar na tela] & Uma Palavra do Fundador (SSOT <= 350 linhas · zero innerHTML) */
(function () {
  "use strict";

  var WELCOME_KEY = "sousa_sphere_founder_letter_seen_v1";
  var HIGHLIGHT_CLASS = "sousa-guia-destaque";
  var activeTimer = null;

  var FOUNDER_LETTER_TITLE = "Uma Palavra do Fundador";
  var FOUNDER_LETTER_PARAGRAPHS = [
    "Seja muito bem-vindo! Que alegria ter você aqui.",
    "Eu sou Elias Pereira de Sousa (com S). Nasci em Barra do Corda, no Maranhão, e cresci desde os quatro anos em Itinga do Pará, onde vivo e trabalho.",
    "Sou gente da gente: passei pela fábrica, pela oficina mecânica, pelo balcão do comércio e hoje atuo na portaria e vigilância da EMEF Dionísio Lima, aqui em Itinga do Pará. Aos quase 50 anos, decidi estudar Análise e Desenvolvimento de Sistemas — uma caminhada de muita luta e dedicação, na qual registro minha profunda gratidão e menção honrosa à nossa gestora, Olga Dias Lima, pelo apoio e incentivo aos meus estudos e ao meu trabalho.",
    "Criei o SOUSA Sphere para ser uma casa aberta, segura e acolhedora — onde qualquer pessoa, do trabalhador simples da nossa terra a um executivo ou autoridade de qualquer lugar do planeta, seja recebida com respeito, transparência e calor humano. Se precisar de ajuda, o SOUSA IA pega na sua mão e guia você passo a passo.",
    "Sinta-se em casa!"
  ];
  var FOUNDER_LETTER_SIGNATURE = "Com gratidão e amizade,\nElias Pereira de Sousa\nFundador da SOUSA Sphere";

  var GUIDE_ROUTES = [
    { id: "editar_perfil", rota: "/perfil/editar", view: "perfil", selector: "#btn-editar-perfil, #btnHeroEditProfile", label: "Editar Perfil", re: /\b(editar\s+perfil|meu\s+perfil|trocar\s+foto|mudar\s+bio|alterar\s+nome|capa)\b/i, steps: "1) Abra Meu Perfil no menu lateral.\n2) Clique no botão Editar Perfil.\n3) Atualize nome, foto ou bio e salve." },
    { id: "configuracoes_privacidade", rota: "/configuracoes", view: "configuracoes", selector: '#menu-configuracoes, .sc-nav-btn[data-nav="configuracoes"]', label: "Configurações e Privacidade", re: /\b(configura[cç][oõ]es|privacidade|lgpd|senha|seguran[cç]a\s+da\s+conta)\b/i, steps: "1) Acesse Configurações no menu lateral.\n2) Ajuste privacidade, notificações ou dados da conta com proteção LGPD." },
    { id: "sousa_messenger", rota: "/messenger", view: "mensagens", selector: '#btn-sousa-messenger, .sc-nav-btn[data-nav="mensagens"]', label: "Sousa Messenger", re: /\b(messenger|mensagens|chat|conversar|enviar\s+mensagem)\b/i, steps: "1) Abra o Sousa Messenger no menu lateral.\n2) Escolha um contato e envie texto, foto otimizada ou áudio." },
    { id: "criar_anuncio_gratuito", rota: "/classificados/novo", view: "classificados", selector: "#btn-criar-anuncio", label: "Criar Anúncio Gratuito", re: /\b(criar\s+an[uú]ncio|anunciar|classificados|vender|divulgar|redigir\s+an[uú]ncio|oferta\s+gratuita)\b/i, steps: "1) Entre em Classificados & Ofertas.\n2) Clique em + Anunciar Grátis.\n3) Use a SOUSA IA para redigir seu anúncio. Itens ilícitos são bloqueados automaticamente." },
    { id: "impulsionar_pix", rota: "/anuncios/impulsionar", view: "sousa-ads", selector: "#btn-impulsionar-pix", label: "Anúncios e Destaque", re: /\b(impulsionar|turbinar|pix|mercado\s+pago|patrocinado|an[uú]ncio\s+pago|sousa\s+ads|diferen[cç]a\s+entre\s+an[uú]ncio)\b/i, steps: "Anúncio Gratuito fica nos Classificados sem custo. Os recursos de destaque pago entram em operação gradual conforme o crescimento da comunidade." },
    { id: "metricas_anunciante", rota: "/anuncios/metricas", view: "sousa-ads", selector: "#painel-metricas-anunciante", label: "Painel de Métricas", re: /\b(m[eé]tricas|cliques|impress[oõ]es|ctr|desempenho|relat[oó]rio\s+do\s+an[uú]ncio)\b/i, steps: "1) Abra o Painel de Métricas do Anunciante em SOUSA Ads.\n2) Acompanhe Impressões, Cliques e Conversas com privacidade LGPD." }
  ];

  function mk(tag, cls, txt) { var el = document.createElement(tag); if (cls) el.className = cls; if (txt !== undefined && txt !== null) el.textContent = String(txt); return el; }
  function clearNode(n) { while (n && n.firstChild) n.removeChild(n.firstChild); }
  function getApi() { return window.SousaSphereAPI || null; }
  function userFirstName() {
    var api = getApi();
    var raw = (api && api.state && api.state.activeUser && (api.state.activeUser.name || api.state.activeUser.fullName)) || "";
    var first = String(raw).trim().split(/\s+/)[0] || "";
    return first && !/^visitante$/i.test(first) ? first : "";
  }

  function highlightSelector(selector) {
    var prev = document.querySelectorAll("." + HIGHLIGHT_CLASS);
    prev.forEach(function (n) { n.classList.remove(HIGHLIGHT_CLASS); });
    if (activeTimer) { window.clearTimeout(activeTimer); activeTimer = null; }

    var target = document.querySelector(selector);
    if (!target) return false;
    if (typeof target.scrollIntoView === "function") {
      target.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    target.classList.add(HIGHLIGHT_CLASS);
    activeTimer = window.setTimeout(function () {
      target.classList.remove(HIGHLIGHT_CLASS);
      activeTimer = null;
    }, 4000);
    return true;
  }

  function showOnScreen(routeIdOrSelector) {
    var api = getApi();
    var route = null;
    for (var i = 0; i < GUIDE_ROUTES.length; i++) {
      if (GUIDE_ROUTES[i].id === routeIdOrSelector || GUIDE_ROUTES[i].rota === routeIdOrSelector || GUIDE_ROUTES[i].selector === routeIdOrSelector) {
        route = GUIDE_ROUTES[i]; break;
      }
    }
    if (routeIdOrSelector === "palavra_do_fundador" || routeIdOrSelector === "#card-palavra-fundador") {
      if (api && typeof api.switchView === "function") api.switchView("inicio");
      window.setTimeout(function () { highlightSelector("#card-palavra-fundador"); }, 140);
      return true;
    }
    var view = route ? route.view : null;
    var selector = route ? route.selector : routeIdOrSelector;
    if (view && api && typeof api.switchView === "function") api.switchView(view);
    if (route && route.id === "criar_anuncio_gratuito" && window.SousaMarketplace && typeof window.SousaMarketplace.render === "function") {
      window.SousaMarketplace.render();
    }
    var drawer = document.getElementById("sousaIaDrawer");
    if (drawer) drawer.classList.remove("is-open");
    window.setTimeout(function () {
      if (!highlightSelector(selector) && view) {
        highlightSelector("#view-" + view);
      }
      if (api && typeof api.showToast === "function" && route) {
        api.showToast("Guia SOUSA IA: destacando \"" + route.label + "\" na tela!");
      }
    }, 180);
    return true;
  }

  function matchGuideIntent(text) {
    var q = String(text || "").trim();
    if (!q) return null;
    if (/\b(quem\s+criou|quem\s+[eé]\s+o\s+fundador|palavra\s+do\s+fundador|elias\s+pereira)\b/i.test(q)) {
      return { id: "palavra_do_fundador", isFounderLetter: true };
    }
    for (var i = 0; i < GUIDE_ROUTES.length; i++) {
      if (GUIDE_ROUTES[i].re.test(q)) return GUIDE_ROUTES[i];
    }
    return null;
  }

  function buildLetterBody(compact) {
    var wrap = mk("div", "sc-founder-letter-body" + (compact ? " is-compact" : ""));
    FOUNDER_LETTER_PARAGRAPHS.forEach(function (p) { wrap.appendChild(mk("p", "", p)); });
    return wrap;
  }

  function renderFounderCardInFeed() {
    var viewInicio = document.getElementById("view-inicio");
    if (!viewInicio || document.getElementById("card-palavra-fundador")) return;
    var card = mk("section", "sc-founder-letter-card");
    card.id = "card-palavra-fundador";
    card.setAttribute("aria-label", FOUNDER_LETTER_TITLE);

    var head = mk("div", "sc-founder-letter-head");
    var left = mk("div");
    left.appendChild(mk("span", "sc-founder-seal", "Carta Oficial · Itinga do Pará - PA"));
    left.appendChild(mk("h2", "sc-founder-letter-title", FOUNDER_LETTER_TITLE));
    head.appendChild(left);
    card.appendChild(head);

    var body = buildLetterBody(true);
    card.appendChild(body);

    var sig = mk("div", "sc-founder-sig", "Com gratidão e amizade, Elias Pereira de Sousa");
    sig.appendChild(mk("span", "", "Fundador da SOUSA Sphere"));
    card.appendChild(sig);

    var actions = mk("div", "sc-founder-actions");
    var expanded = false;
    var btnToggle = mk("button", "sc-guia-letter-btn", "Ler carta completa");
    btnToggle.type = "button";
    btnToggle.addEventListener("click", function () {
      expanded = !expanded;
      body.classList.toggle("is-compact", !expanded);
      btnToggle.textContent = expanded ? "Recolher carta" : "Ler carta completa";
    });
    var btnTour = mk("button", "sc-guia-show-btn", "Conhecer a plataforma passo a passo");
    btnTour.type = "button";
    btnTour.addEventListener("click", function () { openStepByStepGuide(); });
    actions.appendChild(btnToggle);
    actions.appendChild(btnTour);
    card.appendChild(actions);

    var vitrineMount = document.getElementById("vitrineSoberanaMount");
    if (vitrineMount && vitrineMount.parentNode === viewInicio) {
      viewInicio.insertBefore(card, vitrineMount.nextSibling);
    } else {
      viewInicio.appendChild(card);
    }
  }

  function openWelcomeLetterModal(force) {
    if (!force) {
      try { if (window.localStorage.getItem(WELCOME_KEY) === "1") return; } catch (_e) {}
    }
    var overlay = document.getElementById("sousaWelcomeLetterModal");
    if (!overlay) {
      overlay = mk("div", "sc-welcome-overlay");
      overlay.id = "sousaWelcomeLetterModal";
      overlay.setAttribute("role", "dialog");
      overlay.setAttribute("aria-modal", "true");
      overlay.setAttribute("aria-label", FOUNDER_LETTER_TITLE);
      var dlg = mk("div", "sc-welcome-dialog");
      dlg.appendChild(mk("span", "sc-founder-seal", "Boas-vindas · SOUSA Sphere"));
      dlg.appendChild(mk("h2", "sc-founder-letter-title", FOUNDER_LETTER_TITLE));
      dlg.appendChild(buildLetterBody(false));
      var sig = mk("div", "sc-founder-sig", "Com gratidão e amizade, Elias Pereira de Sousa");
      sig.appendChild(mk("span", "", "Fundador da SOUSA Sphere"));
      dlg.appendChild(sig);

      var row = mk("div", "sc-founder-actions");
      var btnStep = mk("button", "sc-guia-show-btn", "Conhecer a plataforma passo a passo");
      btnStep.type = "button";
      btnStep.addEventListener("click", function () {
        closeWelcome();
        openStepByStepGuide();
      });
      var btnOk = mk("button", "sc-guia-letter-btn", "Entrar na SOUSA Sphere");
      btnOk.type = "button";
      btnOk.addEventListener("click", closeWelcome);
      row.appendChild(btnStep);
      row.appendChild(btnOk);
      dlg.appendChild(row);
      overlay.appendChild(dlg);
      overlay.addEventListener("click", function (ev) { if (ev.target === overlay) closeWelcome(); });
      document.body.appendChild(overlay);
    }
    function closeWelcome() {
      overlay.classList.remove("is-open");
      try { window.localStorage.setItem(WELCOME_KEY, "1"); } catch (_e) {}
    }
    overlay.classList.add("is-open");
  }

  function appendGuideBubbleToDrawer(title, text, actionButtons) {
    var drawer = document.getElementById("sousaIaDrawer");
    if (drawer) drawer.classList.add("is-open");
    if (window.SousaIaDrawerBridge && typeof window.SousaIaDrawerBridge.appendBubble === "function") {
      window.SousaIaDrawerBridge.appendBubble((title ? title + "\n\n" : "") + text, actionButtons || []);
      return;
    }
    var list = document.getElementById("sousaIaMessages");
    if (!list) return;
    var bubble = mk("div", "sc-ia-msg is-ai");
    var strong = mk("strong", "", "SOUSA IA · " + title);
    var body = mk("p", "", text);
    body.style.whiteSpace = "pre-wrap";
    body.style.marginTop = "4px";
    bubble.appendChild(strong);
    bubble.appendChild(body);
    if (actionButtons && actionButtons.length) {
      var row = mk("div", "sc-guia-action-row");
      actionButtons.forEach(function (btnCfg) {
        var b = mk("button", btnCfg.secondary ? "sc-guia-letter-btn" : "sc-guia-show-btn", btnCfg.label);
        b.type = "button";
        b.addEventListener("click", btnCfg.onClick);
        row.appendChild(b);
      });
      bubble.appendChild(row);
    }
    list.appendChild(bubble);
    list.scrollTop = list.scrollHeight;
  }

  function presentFounderLetterInChat() {
    var fn = userFirstName();
    var intro = (fn ? fn + ", que alegria contar nossa história para você!\n\n" : "Que alegria contar nossa história para você!\n\n") +
      FOUNDER_LETTER_TITLE + "\n\n" + FOUNDER_LETTER_PARAGRAPHS.join("\n\n") + "\n\n" + FOUNDER_LETTER_SIGNATURE;
    appendGuideBubbleToDrawer(FOUNDER_LETTER_TITLE, intro, [
      { label: "Conhecer a plataforma passo a passo", onClick: function () { openStepByStepGuide(); } },
      { label: "Mostrar na tela", secondary: true, onClick: function () { showOnScreen("palavra_do_fundador"); } }
    ]);
  }

  function openStepByStepGuide() {
    var fn = userFirstName();
    var msg = (fn ? "Com prazer, " + fn + "! " : "") + "Vou pegar na sua mão e guiar você clique a clique pela SOUSA Sphere. Escolha por onde deseja começar:";
    appendGuideBubbleToDrawer("Guia Mão na Mão", msg, [
      { label: "Mostrar na tela: Editar Perfil", onClick: function () { showOnScreen("editar_perfil"); } },
      { label: "Mostrar na tela: Sousa Messenger", onClick: function () { showOnScreen("sousa_messenger"); } },
      { label: "Mostrar na tela: Criar Anúncio Grátis", onClick: function () { showOnScreen("criar_anuncio_gratuito"); } },
      { label: "Mostrar na tela: Métricas", secondary: true, onClick: function () { showOnScreen("metricas_anunciante"); } }
    ]);
  }

  function injectDrawerGuideButtons() {
    var chips = document.querySelector("#sousaIaDrawer .sc-ia-chips, #sousaIaDrawer .sc-ia-shortcuts");
    if (chips && !document.getElementById("btnGuiaPalavraFundador")) {
      var b1 = mk("button", "sc-ia-chip", "Palavra do Fundador");
      b1.id = "btnGuiaPalavraFundador"; b1.type = "button";
      b1.addEventListener("click", presentFounderLetterInChat);
      var b2 = mk("button", "sc-ia-chip", "Guiar passo a passo");
      b2.type = "button";
      b2.addEventListener("click", openStepByStepGuide);
      chips.insertBefore(b2, chips.firstChild);
      chips.insertBefore(b1, chips.firstChild);
    }

    if (!document.body.dataset.guiaPromptBound) {
      document.body.dataset.guiaPromptBound = "1";
      document.addEventListener("sousa:ia-user-prompt", function (ev) {
        var txt = String((ev && ev.detail && ev.detail.text) || "").trim();
        var hit = matchGuideIntent(txt);
        if (!hit || hit.isFounderLetter) return;
        var wantsNav = /\b(como|onde|mostrar|abrir|ir\s+para|acessar|encontrar|achar|caminho|passo\s+a\s+passo|editar|configurar|criar\s+an[uú]ncio|impulsionar)\b/i.test(txt);
        if (!wantsNav) return;
        var shortcutActions = [{ label: "Mostrar na tela", onClick: function () { showOnScreen(hit.id); } }];
        if (window.SousaIaDrawerBridge && typeof window.SousaIaDrawerBridge.setPendingGuideActions === "function") {
          window.SousaIaDrawerBridge.setPendingGuideActions(shortcutActions);
        } else {
          window.setTimeout(function () {
            appendGuideBubbleToDrawer("Atalho", "Posso abrir \"" + hit.label + "\" direto na tela para você:", shortcutActions);
          }, 260);
        }
      });
    }
  }

  function handleLocalPrompt(text) {
    var q = String(text || "").trim();
    if (!q) return false;
    var hit = matchGuideIntent(q);
    if (hit && hit.isFounderLetter) {
      presentFounderLetterInChat();
      return true;
    }
    if (/\b(conhecer\s+a\s+plataforma|passo\s+a\s+passo|guiar)\b/i.test(q)) {
      openStepByStepGuide();
      return true;
    }
    return false;
  }

  function ensureRequiredDomAliases() {
    var map = [
      { query: '.sc-nav-btn[data-nav="configuracoes"]', id: "menu-configuracoes" },
      { query: '.sc-nav-btn[data-nav="mensagens"]', id: "btn-sousa-messenger" },
      { query: '#btnEditProfilePhoto', fallbackQuery: '#view-perfil .sc-btn-primary', id: "btn-editar-perfil" }
    ];
    map.forEach(function (item) {
      if (document.getElementById(item.id)) return;
      var el = document.querySelector(item.query) || (item.fallbackQuery ? document.querySelector(item.fallbackQuery) : null);
      if (el && !el.id) el.id = item.id;
    });
  }

  /* Fonte unica: GUIDE_ROUTES define rotas; contador do feed vem do DOM real, sem placeholder. */   function sincronizarNavegacao() {     var porView = {}; GUIDE_ROUTES.forEach(function (r) { porView[r.view] = r; });     document.querySelectorAll('[data-nav]').forEach(function (el) {       var r = porView[el.getAttribute('data-nav')]; if (r) el.setAttribute('data-rota', r.rota);     });     var total = document.querySelectorAll('#feed .post-card, #feed [data-post-id]').length;     document.querySelectorAll('[data-feed-counter]').forEach(function (el) {       el.textContent = total ? String(total) : ''; el.hidden = !total;     });     var vazio = function (id, txt, sempre) { var v = document.getElementById(id); if (v && !v.querySelector('[data-estado-vazio]') && (sempre || v.textContent.trim().length < 40)) { var d = document.createElement('div'); d.setAttribute('data-estado-vazio', '1'); d.style.cssText = 'padding:24px;color:#64748b;font-size:14px;text-align:center;'; d.textContent = txt; v.appendChild(d); } }; if (!total) vazio('feed', 'Nenhuma publicação no feed ainda.', true); vazio('view-eventos', 'Eventos em breve.'); vazio('view-configuracoes', 'Configurações em breve.'); var cacheMidia = window.__sousaMidiaCache || (window.__sousaMidiaCache = {}); document.querySelectorAll('img:not([data-midia-otimizada])').forEach(function (im) { im.setAttribute('data-midia-otimizada', '1'); if (!im.hasAttribute('data-eager')) im.loading = 'lazy'; im.decoding = 'async'; var s = im.currentSrc || im.src; if (s) cacheMidia[s] = 1; im.addEventListener('error', function () { if (im.dataset.erro) return; im.dataset.erro = '1'; console.error('[midia] fallback', s); im.style.display = 'none'; }, { once: true }); }); document.querySelectorAll('video:not([data-midia-otimizada])').forEach(function (v) { v.setAttribute('data-midia-otimizada', '1'); v.preload = 'metadata'; v.addEventListener('error', function () { console.error('[midia] fallback video'); v.style.display = 'none'; }, { once: true }); }); window.SousaSphereNav = { rotas: GUIDE_ROUTES, feedTotal: total, midiaCache: Object.keys(cacheMidia).length, sincronizar: sincronizarNavegacao };   }   function initGuia() {
    ensureRequiredDomAliases();
    renderFounderCardInFeed();
    injectDrawerGuideButtons(); sincronizarNavegacao();
    window.addEventListener("message", function (ev) {
      var d = ev && ev.data;
      if (!d || d.source !== "sousa-sphere-host") return;
      if (d.type === "guia-mostrar-na-tela" && d.payload && d.payload.target) {
        showOnScreen(String(d.payload.target));
      }
    });
    window.SousaGuia = {
      showOnScreen: showOnScreen,
      openFounderLetter: function () { openWelcomeLetterModal(true); },
      presentFounderLetterInChat: presentFounderLetterInChat,
      openStepByStepGuide: openStepByStepGuide,
      handleLocalPrompt: handleLocalPrompt,
      matchGuideIntent: matchGuideIntent,
      routes: GUIDE_ROUTES,
      letter: { title: FOUNDER_LETTER_TITLE, paragraphs: FOUNDER_LETTER_PARAGRAPHS, signature: FOUNDER_LETTER_SIGNATURE }
    };
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initGuia);
  else initGuia();
})();
