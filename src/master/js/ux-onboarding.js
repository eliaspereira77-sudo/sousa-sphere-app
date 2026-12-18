(function () {
  "use strict";

  var TOPICS = [
    { id: "Tecnologia", sub: "Inovação, Web, IA & Apps" },
    { id: "Nostalgia", sub: "Memórias, música e clássicos" },
    { id: "Negócios", sub: "Empreendedorismo e comércio local" },
    { id: "Cultura", sub: "Eventos, arte e identidade regional" },
    { id: "Ciência", sub: "Descobertas, natureza e Amazônia" },
    { id: "Educação", sub: "Cursos, carreira e aprendizado" }
  ];

  var TESTIMONIALS_KEY = "sousa_sphere_testimonials_v1";
  var currentOnbStep = 1;
  function getApi() { return window.SousaSphereAPI || null; }
  function loadTestimonials() {
    try {
      var list = JSON.parse(window.localStorage.getItem(TESTIMONIALS_KEY) || "null");
      if (Array.isArray(list) && list.length) return list;
    } catch (_e) { /* noop */ }
    return [{ author: "SOUSA IA · Anfitriã Oficial", tag: "Hospitalidade & Integridade", text: "Espaço dedicado a elogios sinceros e reconhecimento real — celebrando talentos, caráter e vínculos verdadeiros." }];
  }
  function renderTestimonialsPane(api) {
    var pane = document.getElementById("profileTabTestimonials");
    if (!pane) return;
    clearNode(pane);
    var form = document.createElement("form");
    form.style.cssText = "display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;";
    var inp = document.createElement("input");
    inp.type = "text"; inp.maxLength = 220; inp.className = "sc-input"; inp.style.flex = "1";
    inp.placeholder = "Escreva um depoimento sincero ou reconhecimento positivo...";
    var btn = document.createElement("button");
    btn.type = "submit"; btn.className = "sc-btn-primary"; btn.textContent = "Registrar Depoimento";
    form.appendChild(inp); form.appendChild(btn);
    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var txt = String(inp.value || "").replace(/[<>]/g, "").trim();
      if (!txt) return;
      var items = loadTestimonials();
      items.unshift({ author: (api && api.state && api.state.activeUser && api.state.activeUser.name) || "Membro Verificado", tag: "Depoimento Real · Agora", text: txt });
      try { window.localStorage.setItem(TESTIMONIALS_KEY, JSON.stringify(items.slice(0, 20))); } catch (_e) { /* noop */ }
      inp.value = "";
      renderTestimonialsPane(api);
      if (api) api.showToast("Depoimento registrado com carinho na SOUSA Sphere!");
    });
    pane.appendChild(form);
    loadTestimonials().forEach(function (t) {
      var box = document.createElement("div"); box.className = "sc-stat-box";
      var h = document.createElement("div"); h.style.cssText = "font-weight:800;font-size:0.82rem;color:var(--navy);";
      h.textContent = t.author + " · " + t.tag;
      var b = document.createElement("p"); b.style.cssText = "font-size:0.81rem;color:var(--text-body);margin-top:4px;line-height:1.48;";
      b.textContent = t.text;
      box.appendChild(h); box.appendChild(b); pane.appendChild(box);
    });
  }

  function clearNode(el) {
    while (el && el.firstChild) el.removeChild(el.firstChild);
  }

  function mk(tag, cls, txt, css) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    if (txt !== undefined) el.textContent = txt;
    if (css) el.style.cssText = css;
    return el;
  }

  function renderSavedListInto(container) {
    var api = getApi();
    if (!api || !container) return;
    clearNode(container);
    var ids = api.state.savedPostIds || [];
    var savedPosts = api.state.posts.filter(function (p) { return ids.indexOf(p.id) !== -1; });
    if (savedPosts.length === 0) {
      container.appendChild(mk("div", "sc-stat-box", "Nenhuma publicação salva ainda. Toque em 'Salvar' em qualquer post do Feed."));
      return;
    }
    savedPosts.forEach(function (p) {
      var box = mk("div", "sc-stat-box");
      box.appendChild(mk("div", "", p.author + " · " + (p.createdAt || "Salvo"), "font-weight:800;font-size:0.83rem;color:var(--navy);"));
      box.appendChild(mk("p", "", p.content || "Mídia salva", "font-size:0.81rem;color:var(--text-body);margin-top:4px;"));
      container.appendChild(box);
    });
  }

  function renderShowcasePanels() {
    var api = getApi();
    if (!api) return;
    var postsPane = document.getElementById("profileTabPosts");
    if (postsPane) {
      clearNode(postsPane);
      var isFounderPostOwner = !(window.SousaSessionGuard && typeof window.SousaSessionGuard.isUser01Session === "function" && !window.SousaSessionGuard.isUser01Session());
      var myPosts = api.state.posts.filter(function (p) {
        return p.author === api.state.activeUser.name || (isFounderPostOwner && (p.author === "Elias Pereira de Sousa" || p.author === "Elias Sousa"));
      });
      if (myPosts.length === 0) {
        postsPane.appendChild(mk("div", "sc-stat-box", "Nenhuma publicação própria ainda. Crie seu primeiro post no Feed!"));
      } else {
        myPosts.slice(0, 6).forEach(function (p) {
          var item = mk("div", "sc-stat-box");
          item.appendChild(mk("div", "", p.author + " · " + (p.createdAt || "Agora"), "font-weight:800;font-size:0.82rem;color:var(--navy);"));
          item.appendChild(mk("p", "", p.content || "Publicação com mídia", "font-size:0.81rem;color:var(--text-body);margin-top:4px;"));
          postsPane.appendChild(item);
        });
      }
    }

    var mediaPane = document.getElementById("profileTabMedia");
    if (mediaPane) {
      clearNode(mediaPane);
      var grid = mk("div", "sc-media-grid"), found = 0;
      api.state.posts.forEach(function (p) {
        var src = p.media && (p.media.dataUrl || p.media.posterUrl);
        if (src) {
          found++;
          var box = mk("div", "sc-media-grid-item"), img = document.createElement("img");
          img.src = src; img.alt = "Mídia publicada na SOUSA Sphere"; img.loading = "lazy";
          box.appendChild(img); grid.appendChild(box);
        }
      });
      mediaPane.appendChild(found === 0 ? mk("div", "sc-stat-box", "As fotos WebP e capas de vídeo publicadas no Feed aparecerão automaticamente aqui.") : grid);
    }

    var commPane = document.getElementById("profileTabCommunities");
    if (commPane) {
      clearNode(commPane);
      var userCity = (api.state.activeUser && api.state.activeUser.city) || "Comunidade Global";
      (api.state.activeUser.interests || ["Tecnologia", "Negócios", "Cultura"]).forEach(function (topic) {
        commPane.appendChild(mk("div", "sc-stat-box", "Comunidade ativa: " + topic + " · " + userCity + " & Rede Global"));
      });
    }

    renderTestimonialsPane(api);
    renderSavedListInto(document.getElementById("profileTabSaved"));
    renderSavedListInto(document.getElementById("savedPostsList"));

    var pagesBox = document.getElementById("pagesShowcaseList");
    if (pagesBox) {
      clearNode(pagesBox);
      var u = api.state.activeUser;
      var isFounderSession = isFounderPostOwner;
      [
        { name: u.accountKind === "page" ? u.name : "SOUSA 2.0 Oficial", cat: u.accountKind === "page" ? "Sua Página Profissional · Selo Dourado" : "Tecnologia & Ecossistema Global", desc: u.accountKind === "page" ? u.bio : (isFounderSession ? "Canal corporativo verificado com transparência Regra 0800 e integração SOUSA Sphere Ads." : "Canal oficial da SOUSA Sphere com notícias, utilidades e integrações da comunidade.") },
        { name: "Sousa 20 Cronos — Rádio Global", cat: "Mídia & Cultura · 80 Países", desc: "Portal oficial conectado ao ecossistema SOUSA Sphere e campanhas SOUSA Sphere Ads." },
        { name: "Vitrine AfiliadosPro & Parceiros", cat: "Comércio & Ofertas Verificadas", desc: "Ofertas e serviços locais e globais com suporte direto a empreendedores da comunidade." }
      ].forEach(function (pg) {
        var card = mk("div", "sc-stat-box");
        card.appendChild(mk("div", "", pg.name, "font-weight:800;color:var(--navy);"));
        card.appendChild(mk("div", "", pg.cat, "font-size:0.73rem;color:var(--gold-dark);font-weight:700;margin-top:2px;"));
        card.appendChild(mk("div", "", pg.desc, "font-size:0.8rem;color:var(--text-body);margin-top:4px;"));
        pagesBox.appendChild(card);
      });
    }
  }

  function renderOnbTopics() {
    var api = getApi();
    var grid = document.getElementById("onbTopicsGrid");
    if (!api || !grid) return;
    if (!Array.isArray(api.state.activeUser.interests)) {
      api.state.activeUser.interests = ["Tecnologia", "Negócios", "Cultura"];
    }
    var selected = api.state.activeUser.interests;
    clearNode(grid);

    TOPICS.forEach(function (tp) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "sc-topic-card" + (selected.indexOf(tp.id) !== -1 ? " is-selected" : "");
      var t = document.createElement("span");
      t.className = "sc-topic-title";
      t.textContent = tp.id;
      var s = document.createElement("span");
      s.className = "sc-topic-sub";
      s.textContent = tp.sub;
      btn.appendChild(t);
      btn.appendChild(s);

      btn.addEventListener("click", function () {
        var idx = selected.indexOf(tp.id);
        if (idx >= 0) {
          if (selected.length > 1) selected.splice(idx, 1);
        } else if (selected.length < 5) {
          selected.push(tp.id);
        } else {
          api.showToast("Selecione entre 3 e 5 temas para um feed sob medida.");
          return;
        }
        api.state.activeUser.interests = selected;
        api.persistState();
        renderOnbTopics();
        renderShowcasePanels();
      });
      grid.appendChild(btn);
    });
  }

  function setOnbStep(step) {
    currentOnbStep = Math.max(1, Math.min(3, step));
    document.querySelectorAll(".sc-onb-pane").forEach(function (pane) {
      pane.classList.toggle("is-active", pane.getAttribute("data-onb-step") === String(currentOnbStep));
    });
    document.querySelectorAll(".sc-onb-step-ind").forEach(function (ind) {
      var s = parseInt(ind.getAttribute("data-onb-ind"), 10);
      ind.classList.toggle("is-active", s === currentOnbStep);
      ind.classList.toggle("is-done", s < currentOnbStep);
    });
    var btnBack = document.getElementById("btnOnbBack");
    var btnNext = document.getElementById("btnOnbNext");
    if (btnBack) btnBack.style.display = currentOnbStep > 1 ? "inline-flex" : "none";
    if (btnNext) btnNext.textContent = currentOnbStep === 3 ? "Concluir e Ir ao Feed" : "Próximo passo";
    if (currentOnbStep === 2) renderOnbTopics();
    if (currentOnbStep === 3 && window.SousaThemeEngine) window.SousaThemeEngine.updateGreeting();
  }

  var LEGAL_VERSION = "1.0-US-BR-2026";
  function ensureOnbLegalAcceptance(api) {
    var chk = document.getElementById("onbTermsCheck");
    if (chk && !chk.checked) {
      api.showToast("Confirme o aceite dos Termos de Uso e Política de Privacidade (LGPD / EUA) para continuar.");
      return false;
    }
    var u = api.state.activeUser;
    if (!u.termos_aceitos || u.versao_termos !== LEGAL_VERSION || !u.data_aceite_utc) {
      var ts = new Date().toISOString();
      u.termos_aceitos = true;
      u.versao_termos = LEGAL_VERSION;
      u.data_aceite_utc = ts;
      u.termos_versao = LEGAL_VERSION;
      u.termos_aceito_em = ts;
      api.persistState();
      api.syncProfileUi();
    }
    return true;
  }

  function openOnboardingModal() {
    var api = getApi();
    var modal = document.getElementById("onboardingModal");
    if (!api || !modal) return;
    var u = api.state.activeUser;
    api.renderAvatarElement(document.getElementById("onbAvatarPreview"), u.photoDataUrl, u.name);
    var nameInp = document.getElementById("onbDisplayNameInput");
    if (nameInp) nameInp.value = u.name || "";
    var bioInp = document.getElementById("onbBioInput");
    if (bioInp) bioInp.value = u.bio || "";
    var onbChk = document.getElementById("onbTermsCheck");
    if (onbChk) onbChk.checked = Boolean(u.termos_aceitos && u.versao_termos === LEGAL_VERSION);
    setOnbStep(1);
    modal.classList.add("is-open");
  }

  function closeOnboardingModal() {
    var modal = document.getElementById("onboardingModal");
    if (modal) modal.classList.remove("is-open");
  }

  function initUxOnboarding() {
    var api = getApi();
    if (!api) return;
    renderShowcasePanels();

    ["btnOpenOnboarding", "btnSettingsOpenOnboarding"].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.addEventListener("click", openOnboardingModal);
    });
    var btnClose = document.getElementById("btnCloseOnboarding");
    if (btnClose) btnClose.addEventListener("click", closeOnboardingModal);
    var btnPick = document.getElementById("btnOnbPickPhoto");
    if (btnPick) btnPick.addEventListener("click", function () {
      var inp = document.getElementById("profilePhotoInput");
      if (inp) inp.click();
    });
    var btnBack = document.getElementById("btnOnbBack");
    if (btnBack) btnBack.addEventListener("click", function () { setOnbStep(currentOnbStep - 1); });

    var btnNext = document.getElementById("btnOnbNext");
    if (btnNext) {
      btnNext.addEventListener("click", function () {
        if (currentOnbStep === 1) {
          var n = String((document.getElementById("onbDisplayNameInput") || {}).value || "").replace(/[<>]/g, "").trim();
          var b = String((document.getElementById("onbBioInput") || {}).value || "").replace(/[<>]/g, "").trim();
          if (n) { api.state.activeUser.name = n; api.state.activeUser.fullName = n; }
          if (b) api.state.activeUser.bio = b;
          api.persistState();
          api.syncProfileUi();
          document.dispatchEvent(new CustomEvent("sousa:profile-updated"));
          if (window.SousaProfileEditor) window.SousaProfileEditor.persistPhotoToCloud();
        }
        if (currentOnbStep < 3) setOnbStep(currentOnbStep + 1);
        else if (ensureOnbLegalAcceptance(api)) {
          closeOnboardingModal();
          api.switchView("inicio");
          api.showToast("Experiência SOUSA Sphere personalizada com aceite legal (" + LEGAL_VERSION + ")!");
        }
      });
    }

    var btnFirstPost = document.getElementById("btnOnbFirstPost");
    if (btnFirstPost) btnFirstPost.addEventListener("click", function () {
      if (!ensureOnbLegalAcceptance(api)) return;
      closeOnboardingModal();
      api.switchView("inicio");
      var inp = document.getElementById("postContentInput");
      if (inp) inp.focus();
    });
    var btnTryMsg = document.getElementById("btnOnbTryMessenger");
    if (btnTryMsg) btnTryMsg.addEventListener("click", function () {
      if (!ensureOnbLegalAcceptance(api)) return;
      closeOnboardingModal();
      if (window.SousaMessengerDock) window.SousaMessengerDock.setOpen(true);
    });

    document.querySelectorAll(".sc-profile-tab-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var target = btn.getAttribute("data-profile-tab");
        document.querySelectorAll(".sc-profile-tab-btn").forEach(function (b) { b.classList.toggle("is-active", b === btn); });
        document.querySelectorAll(".sc-profile-tab-panel").forEach(function (p) { p.classList.toggle("is-active", p.id === target); });
        renderShowcasePanels();
      });
    });

    document.addEventListener("sousa:signup-completed", function () { window.setTimeout(openOnboardingModal, 350); });
    document.addEventListener("sousa:saved-updated", renderShowcasePanels);
    document.addEventListener("sousa:profile-updated", renderShowcasePanels);

    window.SousaUxOnboarding = {
      openOnboardingModal: openOnboardingModal,
      renderShowcasePanels: renderShowcasePanels
    };
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initUxOnboarding);
  } else {
    initUxOnboarding();
  }
})();
