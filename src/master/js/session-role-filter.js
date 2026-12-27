/* SOUSA SPHERE — Governança de Sessão Usuário 01 vs. Usuário Comum & Limpeza Go-Live (Lei SSOT <= 350 linhas) */
(function () {
  "use strict";

  var FOUNDER_HANDLE = "@eliassousa";
  var FOUNDER_NAME_RE = /^elias\s+pereira\s+de\s+sousa$/i;
  var MOCK_USER_RE = /^(ana\s+clara|carlos\s+mendes|uno\s+pardo|usu[aá]rio\s+teste|teste\b|demo\b|mock\b|seed\b)/i;
  var MOCK_EMAIL_RE = /(?:^test|^demo|^mock|^seed|@example\.com$|@test\.local$)/i;
  var TECH_TEXT_RE = /\b(regra\s*0800|modo\s+h[ií]brido|opera[cç][aã]o\s+h[ií]brida|sousa\s*2\.0|saber_guard|sousa_guardian|wolverine|kimi\s*k3|checkpoint|ssot|standby\s+local|sha-256|developers?\b|github|api\/app|manual\s+de\s+opera[cç][aã]o)\b/i;

  var hostAuthRole = "";

  function isFounderEmail(raw) {
    var s = String(raw || "").trim().toLowerCase();
    if (s.length !== 24) return false;
    var fnv = 2166136261, djb = 5381;
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      fnv = Math.imul(fnv ^ c, 16777619) >>> 0;
      djb = ((((djb << 5) + djb) | 0) ^ c) >>> 0;
    }
    return fnv === 0xa4500d72 && djb === 0xecaa0f8e;
  }

  function getApi() { return window.SousaSphereAPI || null; }

  function isGuestActive() {
    if (document.documentElement.getAttribute("data-guest-mode") === "true") return true;
    try {
      if (window.SousaGuestAccount && typeof window.SousaGuestAccount.isGuestMode === "function") {
        return Boolean(window.SousaGuestAccount.isGuestMode());
      }
      return window.localStorage.getItem("sousa_sphere_guest_mode_v1") === "1";
    } catch (_e) {
      return false;
    }
  }

  function isProtectedUser01Record(rec) {
    if (!rec || typeof rec !== "object") return false;
    var email = String(rec.email || "").trim().toLowerCase();
    var handle = String(rec.username || rec.handle || "").trim().toLowerCase();
    var name = String(rec.fullName || rec.name || rec.author || "").trim();
    return isFounderEmail(email) || handle === FOUNDER_HANDLE || FOUNDER_NAME_RE.test(name);
  }

  function isPublicProductionHost() {
    try {
      var h = (window.parent && window.parent.location && window.parent.location.hostname) || window.location.hostname || "";
      return Boolean(h && !/^(?:localhost|127\.0\.0\.1)$/i.test(h) && /(?:sousasphere\.com|\.pages\.dev)$/i.test(h));
    } catch (_e) { return false; }
  }

  function isUser01Session() {
    if (isGuestActive() || hostAuthRole === "__public__") return false;
    if (isPublicProductionHost() && hostAuthRole !== "__founder__") return false;
    if (hostAuthRole && hostAuthRole !== "__founder__") return false;
    var api = getApi();
    var u = api && api.state && api.state.activeUser;
    if (!u) return hostAuthRole === "" || hostAuthRole === "__founder__";
    return isProtectedUser01Record(u);
  }

  function setSwappableText(el, publicText, isFounder) {
    if (!el) return;
    if (el.dataset.founderOrigText === undefined) {
      el.dataset.founderOrigText = el.textContent || "";
    }
    el.textContent = isFounder ? el.dataset.founderOrigText : publicText;
  }

  function markFounderOnlyField(inputId, active) {
    var inp = document.getElementById(inputId);
    if (!inp) return;
    var box = inp.closest(".sc-field, .sc-settings-row, .sc-card");
    if (box) {
      if (active) box.setAttribute("data-founder-only", "true");
      else box.removeAttribute("data-founder-only");
    }
  }

  function filterSettingsTechnicalBlocks(isPublic) {
    var settings = document.getElementById("view-configuracoes");
    if (!settings) return;
    var blocks = settings.querySelectorAll(".sc-settings-group, .sc-settings-row, .sc-card");
    for (var i = 0; i < blocks.length; i++) {
      var b = blocks[i];
      var txt = (b.textContent || "").trim();
      var hasTech = /\b(regra\s*0800|wolverine|k3|checkpoint|sousa\s*2\.0|manual\s+t[eé]cnico|diagn[oó]stico|api\s+de\s+agentes|sincronizador\s+universal|operacionalidade\s+h[ií]brida)\b/i.test(txt);
      var hasSafeSetting = /\b(tema|idioma|privacidade|notifica[cç]|encerrar\s+conta|editar\s+perfil|senha|seguran[cç]a)\b/i.test(txt);
      if (hasTech && !hasSafeSetting) {
        if (isPublic) b.setAttribute("data-founder-only", "true");
        else b.removeAttribute("data-founder-only");
      }
    }
  }

  function setSwappableAttr(el, attr, publicVal, isFounder) {
    if (!el) return;
    var key = "founderOrig_" + attr;
    if (el.dataset[key] === undefined) el.dataset[key] = el.getAttribute(attr) || "";
    el.setAttribute(attr, isFounder ? el.dataset[key] : publicVal);
  }

  function ensurePublicFounderBioCard() {
    if (document.getElementById("publicFounderBioCard")) return;
    var rail = document.querySelector(".sc-right-col");
    if (!rail) return;
    var card = document.createElement("section");
    card.id = "publicFounderBioCard";
    card.className = "sc-public-founder-bio";
    card.setAttribute("aria-label", "Sobre o Fundador da SOUSA Sphere");

    var kicker = document.createElement("div");
    kicker.className = "sc-public-founder-kicker";
    kicker.textContent = "Fundador da SOUSA Sphere";

    var p = document.createElement("p");
    p.className = "sc-public-founder-text";
    p.textContent = "Elias Pereira de Sousa — nascido e sediado em Itinga do Pará - PA, criador da rede social SOUSA Sphere, do portal histórico Sousa 20 Cronos e do blog Tecnologia Viva.";

    var links = document.createElement("div");
    links.className = "sc-public-founder-links";
    var aCronos = document.createElement("a");
    aCronos.href = "https://www.sousa20cronos.com.br";
    aCronos.target = "_blank";
    aCronos.rel = "noopener noreferrer";
    aCronos.textContent = "Sousa 20 Cronos";

    var aBlog = document.createElement("a");
    aBlog.href = "https://eliaspereiradesousa77.blogspot.com/?ref=ELIASPEREIRADESOUSA";
    aBlog.target = "_blank";
    aBlog.rel = "noopener noreferrer";
    aBlog.textContent = "� Tecnologia Viva ↗";

    var btnTerms = document.createElement("button");
    btnTerms.type = "button";
    btnTerms.textContent = "Termos e Privacidade";
    btnTerms.addEventListener("click", function () {
      var trigger = document.getElementById("btnSidebarOpenTerms");
      if (trigger) trigger.click();
    });

    links.appendChild(aCronos);
    links.appendChild(aBlog);
    links.appendChild(btnTerms);
    card.appendChild(kicker);
    card.appendChild(p);
    card.appendChild(links);
    rail.insertBefore(card, rail.firstChild);
  }

  function collapseDrawersForPublic(isPublic) {
    if (!isPublic) return;
    var iaDrawer = document.getElementById("sousaIaDrawer");
    if (iaDrawer && iaDrawer.classList.contains("is-open") && !iaDrawer.dataset.userOpened) {
      iaDrawer.classList.remove("is-open");
      iaDrawer.setAttribute("aria-hidden", "true");
    }
    var encDrawer = document.getElementById("enciclopediaVivaBackdrop");
    if (encDrawer && encDrawer.classList.contains("is-open") && !encDrawer.dataset.userOpened) {
      encDrawer.classList.remove("is-open");
      encDrawer.setAttribute("aria-hidden", "true");
    }
  }

  function sanitizePublicSurfaceText(isFounder) {
    var isPublic = !isFounder;
    var btnEnc = document.getElementById("btnTopEnciclopediaViva");
    var btnIa = document.getElementById("btnTopSousaIA");
    setSwappableText(document.querySelector("#btnTopEnciclopediaViva span:last-child"), "Saber / Conhecimento", isFounder);
    setSwappableAttr(btnEnc, "title", "Saber / Conhecimento — Enciclopédia Viva com fontes verificadas", isFounder);
    setSwappableText(document.querySelector("#btnTopSousaIA span:last-child"), "SOUSA IA", isFounder);
    setSwappableAttr(btnIa, "title", "SOUSA IA", isFounder);

    setSwappableText(document.getElementById("encycDrawerTitle"), "Saber / Conhecimento", isFounder);
    setSwappableText(document.querySelector("#enciclopediaVivaBackdrop .sc-encyc-sub"), "Enciclopédia Viva pública com fontes verificadas", isFounder);
    setSwappableText(document.querySelector("#encycResultStage .sc-encyc-meta-line"), "Enciclopédia Viva · Consulta Pública", isFounder);
    setSwappableText(document.querySelector("#encycResultStage .sc-encyc-res-title"), "Pesquise qualquer tema do conhecimento mundial", isFounder);
    setSwappableText(document.querySelector("#encycResultStage .sc-encyc-res-text"), "Digite sua pergunta acima ou selecione uma área do conhecimento para consultar fontes públicas verificadas.", isFounder);

    setSwappableText(document.querySelector(".sc-greeting-kicker"), "SOUSA Sphere · Praça digital e conhecimento verificado", isFounder);
    setSwappableAttr(document.getElementById("globalSearchInput"), "placeholder", "Pesquisar no @Saber, temas, pessoas e publicações...", isFounder);
    var api = getApi(), activeU = api && api.state && api.state.activeUser;
    var memberCity = activeU && activeU.city && !/^Itinga do Pará/i.test(activeU.city) ? activeU.city : "Comunidade Global";
    setSwappableText(document.getElementById("dropdownUserRole"), "Membro da SOUSA Sphere · " + memberCity, isFounder);
    setSwappableText(document.getElementById("sidebarUserBio"), "Elias Pereira de Sousa · Fundador da SOUSA Sphere · Itinga do Pará - PA", isFounder);
    setSwappableText(document.getElementById("profileShowcaseBio"), "Elias Pereira de Sousa — Fundador da SOUSA Sphere em Itinga do Pará - PA. Criador do portal Sousa 20 Cronos e do blog Tecnologia Viva.", isFounder);
    setSwappableText(document.querySelector(".sc-footer-brand-meta"), "SOUSA Sphere · Controlador: Elias Pereira de Sousa (Itinga do Pará - PA) · Termos de Uso, Política de Privacidade e conformidade LGPD.", isFounder);
    setSwappableText(document.querySelector("#view-mensagens .sc-msgr-shell-sub"), "Converse em tempo real por texto, áudio, foto e vídeo com seus contatos e com a SOUSA IA.", isFounder);
    setSwappableText(document.getElementById("messengerOnlineSummary"), "4 conversas · Áudio, Vídeo & Fotos", isFounder);
    setSwappableText(document.getElementById("activeThreadStatus"), "SOUSA IA · Disponível", isFounder);
    setSwappableText(document.querySelector("#btnMenuOpenAuth span"), "Entrar / Cadastrar (Google, X, E-mail)", isFounder);
    setSwappableText(document.querySelector("#view-cadastro .sc-section-sub"), "Crie sua conta gratuita na SOUSA Sphere em qualquer lugar do mundo com verificação por E-mail e WhatsApp.", isFounder);
    setSwappableText(document.querySelector("#view-comunidades .sc-section-sub"), "Participe de comunidades da sua cidade, do seu país e dos temas que você acompanha no mundo todo.", isFounder);
    setSwappableText(document.querySelector("#view-perfil .sc-section-sub"), "Atualize seu nome, @usuário, bio, cidade, site e foto de perfil.", isFounder);
    setSwappableText(document.querySelector("#view-perfil .sc-page-convert-desc"), "A conversão gratuita para Página Comercial com Selo Dourado é liberada ao completar 5.000 seguidores.", isFounder);
    setSwappableText(document.getElementById("profileTermsRecord"), "Cadastro ativo em conformidade com os Termos de Uso e LGPD.", isFounder);
    setSwappableText(document.querySelector("#view-inicio .sc-ai-badge"), "Publicado com apoio de IA", isFounder);
    setSwappableText(document.querySelector("#view-inicio .sc-ai-notice strong"), "Transparência de IA:", isFounder);
    setSwappableText(document.querySelector("#view-inicio .sc-ai-notice span"), "Praça pública da SOUSA Sphere com apoio transparente de Inteligência Artificial e fontes verificadas.", isFounder);

    markFounderOnlyField("profileModeSelect", isPublic);
    markFounderOnlyField("signupAccountType", isPublic);
    markFounderOnlyField("editProfileModeSelect", isPublic);
    filterSettingsTechnicalBlocks(isPublic);
    ensurePublicFounderBioCard();

    var aboutItems = document.querySelectorAll("#view-perfil .sc-profile-about-item, #view-inicio .sc-hero-tile");
    for (var i = 0; i < aboutItems.length; i++) {
      var item = aboutItems[i];
      if (TECH_TEXT_RE.test(item.textContent || "")) {
        if (isPublic) item.setAttribute("data-founder-only", "true");
        else item.removeAttribute("data-founder-only");
      }
    }

    var heroCity = document.getElementById("profileHeroCity");
    if (heroCity) {
      if (heroCity.dataset.founderOrigText === undefined) heroCity.dataset.founderOrigText = heroCity.textContent || "";
      if (isPublic) {
        heroCity.textContent = (heroCity.dataset.founderOrigText || "").replace(/\s*·\s*(H[ií]brido\s+Humano\/IA|Opera[cç][aã]o\s+H[ií]brida|Regra\s*0800)[^·]*/gi, "").trim();
      } else {
        heroCity.textContent = heroCity.dataset.founderOrigText;
      }
    }
    collapseDrawersForPublic(isPublic);
  }

  function notifyHostSession(isFounder) {
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({
          source: "sousa-sphere-preview",
          type: "session-role-changed",
          payload: { isFounder: isFounder, role: isFounder ? "founder" : "public" }
        }, window.location.origin);
      }
    } catch (_e) {}
  }

  function guardRestrictedViews(isFounder) {
    if (isFounder) return;
    var gov = document.getElementById("view-governanca");
    var dev = document.getElementById("view-api-apps");
    var api = getApi();
    if (((gov && gov.classList.contains("is-active")) || (dev && dev.classList.contains("is-active"))) && api && typeof api.switchView === "function") {
      api.switchView("inicio");
    }
  }

  function syncSessionRole() {
    var founder = isUser01Session();
    document.documentElement.setAttribute("data-sousa-session", founder ? "founder" : "public");
    sanitizePublicSurfaceText(founder);
    guardRestrictedViews(founder);
    notifyHostSession(founder);
    if (window.SousaVitrineSoberana && typeof window.SousaVitrineSoberana.render === "function") {
      window.SousaVitrineSoberana.render();
    }
    return founder;
  }

  function isFictitiousTestRecord(rec) {
    if (!rec || typeof rec !== "object" || isProtectedUser01Record(rec)) return false;
    var name = String(rec.fullName || rec.name || rec.author || "").trim();
    var email = String(rec.email || "").trim().toLowerCase();
    var handle = String(rec.username || "").trim().toLowerCase();
    return Boolean(rec.isMock || rec.isSeed || MOCK_USER_RE.test(name) || MOCK_EMAIL_RE.test(email) || /^@(?:test|mock|seed|demo)/i.test(handle));
  }

  function runGoLiveSeedCleanup() {
    var api = getApi();
    if (!api || !api.state) return { removedAccounts: 0, removedPosts: 0, preservedUser01: true };
    var beforeAcc = Array.isArray(api.state.registeredAccounts) ? api.state.registeredAccounts.length : 0;
    if (Array.isArray(api.state.registeredAccounts)) {
      api.state.registeredAccounts = api.state.registeredAccounts.filter(function (acc) {
        return isProtectedUser01Record(acc) || !isFictitiousTestRecord(acc);
      });
    }
    var beforePosts = Array.isArray(api.state.posts) ? api.state.posts.length : 0;
    if (Array.isArray(api.state.posts)) {
      api.state.posts = api.state.posts.filter(function (post) {
        return isProtectedUser01Record(post) || !isFictitiousTestRecord(post);
      });
    }
    var removedAccounts = beforeAcc - (api.state.registeredAccounts ? api.state.registeredAccounts.length : 0);
    var removedPosts = beforePosts - (api.state.posts ? api.state.posts.length : 0);
    if (removedAccounts > 0 || removedPosts > 0) {
      if (typeof api.persistState === "function") api.persistState();
      if (typeof api.renderFeed === "function") api.renderFeed();
    }
    return { removedAccounts: removedAccounts, removedPosts: removedPosts, preservedUser01: true };
  }

  function initSessionRoleFilter() {
    var api = getApi();
    if (api && typeof api.switchView === "function" && !api.__sessionRoleHooked) {
      api.__sessionRoleHooked = true;
      var origSwitch = api.switchView;
      api.switchView = function (viewId) {
        if (!isUser01Session() && (viewId === "governanca" || viewId === "api-apps")) {
          return origSwitch.call(this, "inicio");
        }
        var res = origSwitch.apply(this, arguments);
        syncSessionRole();
        return res;
      };
    }

    document.addEventListener("sousa:profile-updated", syncSessionRole);
    window.addEventListener("message", function (ev) {
      var d = ev && ev.data;
      if (!d || d.source !== "sousa-sphere-host") return;
      if (d.type === "auth-profile-synced" || d.type === "profile-firestore-synced") {
        var em = String((d.payload && d.payload.email) || "").trim().toLowerCase();
        hostAuthRole = !em ? "__public__" : (isFounderEmail(em) ? "__founder__" : "__member__");
        syncSessionRole();
      } else if (d.type === "enter-guest-mode") {
        hostAuthRole = "__public__";
        window.setTimeout(syncSessionRole, 30);
      }
    });

    if (typeof MutationObserver === "function") {
      var obs = new MutationObserver(function () { syncSessionRole(); });
      obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-guest-mode"] });
    }

    window.SousaSessionGuard = {
      isFounderEmail: isFounderEmail,
      FOUNDER_HANDLE: FOUNDER_HANDLE,
      isUser01Session: isUser01Session,
      isProtectedUser01Record: isProtectedUser01Record,
      syncSessionRole: syncSessionRole,
      runGoLiveSeedCleanup: runGoLiveSeedCleanup
    };

    try { syncSessionRole(); } catch (_e) {}
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initSessionRoleFilter);
  else initSessionRoleFilter();
})();
