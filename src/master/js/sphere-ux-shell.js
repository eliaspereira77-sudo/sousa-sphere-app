/* SOUSA SPHERE — Orquestração UX: Modal Composer, Gavetas Mobile, Contatos Ativos & Vitrine Discreta (<= 350 linhas · zero innerHTML) */
(function () {
  "use strict";

  function getApi() { return window.SousaSphereAPI || null; }
  function mk(tag, cls, txt) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    if (txt !== undefined && txt !== null) el.textContent = String(txt);
    return el;
  }
  function clearNode(n) { while (n && n.firstChild) n.removeChild(n.firstChild); }
  function on(id, ev, fn) { var el = document.getElementById(id); if (el) el.addEventListener(ev, fn); }

  function openComposerModal(action) {
    var bd = document.getElementById("composerModalBackdrop");
    var inp = document.getElementById("postContentInput");
    if (!bd) {
      if (inp) inp.focus();
      return;
    }
    bd.classList.add("is-open");
    bd.setAttribute("aria-hidden", "false");
    window.setTimeout(function () {
      if (inp) inp.focus();
      if (action === "photo") {
        var ph = document.getElementById("btnToolPhoto");
        if (ph) ph.click();
      } else if (action === "video") {
        var vd = document.getElementById("btnToolVideo");
        if (vd) vd.click();
      } else if (action === "poll") {
        var pl = document.getElementById("btnToolPoll");
        var box = document.getElementById("composerPollBuilder");
        if (pl && box && !box.classList.contains("is-open")) pl.click();
      }
    }, 45);
  }

  function closeComposerModal() {
    var bd = document.getElementById("composerModalBackdrop");
    if (!bd) return;
    bd.classList.remove("is-open");
    bd.setAttribute("aria-hidden", "true");
  }

  function syncComposerTriggerUi() {
    var api = getApi();
    var av = document.getElementById("composerTriggerAvatar");
    if (av && api && api.state && api.state.activeUser && typeof api.renderAvatarElement === "function") {
      api.renderAvatarElement(av, api.state.activeUser.photoDataUrl, api.state.activeUser.name);
    }
    var txtEl = document.getElementById("composerTriggerText");
    var inp = document.getElementById("postContentInput");
    if (txtEl && inp && inp.placeholder) {
      txtEl.textContent = inp.placeholder;
    }
  }

  function closeMobileDrawers() {
    var left = document.querySelector(".sc-left-col");
    var right = document.querySelector(".sc-right-col");
    var scrim = document.getElementById("scDrawerScrim");
    if (left) left.classList.remove("is-drawer-open");
    if (right) right.classList.remove("is-drawer-open");
    if (scrim) scrim.classList.remove("is-open");
  }

  function openMobileDrawer(side) {
    closeMobileDrawers();
    var target = document.querySelector(side === "right" ? ".sc-right-col" : ".sc-left-col");
    var scrim = document.getElementById("scDrawerScrim");
    if (target) target.classList.add("is-drawer-open");
    if (scrim) scrim.classList.add("is-open");
  }

  function renderActiveMessengerContacts() {
    var list = document.getElementById("rightActiveContactsList");
    var api = getApi();
    if (!list || !api || !api.state || !Array.isArray(api.state.messengerThreads)) return;
    clearNode(list);
    var threads = api.state.messengerThreads.slice(0, 4);
    threads.forEach(function (th) {
      var btn = mk("button", "sc-active-contact-row");
      btn.type = "button";
      var left = mk("span", "sc-active-contact-left");
      var avWrap = mk("span", "sc-avatar-wrap");
      var av = mk("span", "sc-avatar sc-avatar-xs");
      var photo = th.id === "sousa-ia" ? (api.state.activeUser && api.state.activeUser.photoDataUrl) : "";
      if (typeof api.renderAvatarElement === "function") {
        api.renderAvatarElement(av, photo, th.name);
      } else {
        av.textContent = String(th.name || "SC").slice(0, 2).toUpperCase();
      }
      var dot = mk("span", "sc-online-dot");
      dot.setAttribute("aria-hidden", "true");
      avWrap.appendChild(av);
      avWrap.appendChild(dot);

      var info = mk("span", "");
      info.style.minWidth = "0";
      info.appendChild(mk("div", "sc-active-contact-name", th.name));
      info.appendChild(mk("div", "sc-active-contact-sub", th.sub || "Online agora"));
      left.appendChild(avWrap);
      left.appendChild(info);

      var pill = mk("span", "sc-active-contact-pill", "Chat");
      btn.appendChild(left);
      btn.appendChild(pill);
      btn.addEventListener("click", function () {
        closeMobileDrawers();
        api.state.activeThreadId = th.id;
        api.persistState();
        api.renderMessagesAndNotifs();
        if (window.SousaMessengerDock && typeof window.SousaMessengerDock.setOpen === "function") {
          window.SousaMessengerDock.setOpen(true);
        } else {
          var fab = document.getElementById("btnMessengerDockFab");
          if (fab) fab.click();
        }
      });
      list.appendChild(btn);
    });
  }

  function renderRightMarketplaceShowcase() {
    var list = document.getElementById("rightMarketplaceShowcaseList");
    if (!list) return;
    clearNode(list);
    var api = getApi();
    var raw = window.SousaMarketplace && typeof window.SousaMarketplace.getListings === "function"
      ? window.SousaMarketplace.getListings()
      : [];
    var items = Array.isArray(raw) ? raw.slice(0, 3) : [];
    var paidUnlocked = Boolean(window.SousaLiquidityGate && typeof window.SousaLiquidityGate.isUnlocked === "function" && window.SousaLiquidityGate.isUnlocked());

    if (!items.length) {
      var empty = mk("div", "sc-mkt-rail-item");
      empty.appendChild(mk("div", "sc-mkt-rail-title", "Divulgue seu comércio ou serviço"));
      empty.appendChild(mk("div", "sc-mkt-rail-meta", "Classificados abertos sem custo para membros da comunidade."));
      empty.addEventListener("click", function () {
        closeMobileDrawers();
        if (api && typeof api.switchView === "function") api.switchView("classificados");
      });
      list.appendChild(empty);
      return;
    }

    items.forEach(function (it) {
      var card = mk("div", "sc-mkt-rail-item");
      card.appendChild(mk("div", "sc-mkt-rail-title", it.itemName || "Oferta local"));
      var metaParts = [];
      if (it.price) metaParts.push(it.price);
      if (it.businessName) metaParts.push(it.businessName);
      if (paidUnlocked && it.sponsored) metaParts.push("Patrocinado");
      card.appendChild(mk("div", "sc-mkt-rail-meta", metaParts.join(" · ") || "Classificados SOUSA Sphere"));
      card.addEventListener("click", function () {
        closeMobileDrawers();
        if (window.SousaMarketplace && typeof window.SousaMarketplace.openWithSearch === "function") {
          window.SousaMarketplace.openWithSearch(it.itemName || "");
        } else if (api && typeof api.switchView === "function") {
          api.switchView("classificados");
        }
      });
      list.appendChild(card);
    });
  }

  function bindAccordions() {
    var navBtn = document.getElementById("btnNavMoreToggle");
    var navPanel = document.getElementById("scNavMorePanel");
    if (navBtn && navPanel) {
      navBtn.addEventListener("click", function () {
        var open = navPanel.classList.toggle("is-open");
        navBtn.classList.toggle("is-expanded", open);
        navBtn.setAttribute("aria-expanded", String(open));
      });
    }

    var rightBtn = document.getElementById("btnRightMoreToggle");
    var rightPanel = document.getElementById("scRightMorePanel");
    if (rightBtn && rightPanel) {
      rightBtn.addEventListener("click", function () {
        var open = rightPanel.classList.toggle("is-open");
        rightBtn.classList.toggle("is-expanded", open);
        rightBtn.setAttribute("aria-expanded", String(open));
      });
    }

    var navEnc = document.getElementById("btnNavEnciclopediaViva");
    if (navEnc) {
      navEnc.addEventListener("click", function () {
        closeMobileDrawers();
        var topEnc = document.getElementById("btnTopEnciclopediaViva");
        if (topEnc) topEnc.click();
      });
    }
  }

  function bindComposerModal() {
    on("btnComposerTrigger", "click", function () { openComposerModal(""); });
    on("btnQuickTriggerPhoto", "click", function () { openComposerModal("photo"); });
    on("btnQuickTriggerVideo", "click", function () { openComposerModal("video"); });
    on("btnQuickTriggerPoll", "click", function () { openComposerModal("poll"); });
    on("btnCloseComposerModal", "click", closeComposerModal);
    on("composerModalBackdrop", "click", function (ev) {
      if (ev.target && ev.target.id === "composerModalBackdrop") closeComposerModal();
    });

    var pubBtn = document.getElementById("btnPublishPost"), inpEl = document.getElementById("postContentInput");
    if (pubBtn) {
      pubBtn.addEventListener("click", function () {
        window.setTimeout(function () { if (inpEl && !inpEl.value.trim()) closeComposerModal(); }, 60);
      });
    }
    if (inpEl && pubBtn) {
      inpEl.addEventListener("keydown", function (ev) {
        if ((ev.ctrlKey || ev.metaKey) && ev.key === "Enter") { ev.preventDefault(); pubBtn.click(); }
      });
    }

    var topSaberPill = document.getElementById("btnTopSearchSaber");
    if (topSaberPill) {
      topSaberPill.addEventListener("click", function () {
        var q = String((document.getElementById("globalSearchInput") || {}).value || "").trim();
        if (window.SousaEnciclopediaViva && typeof window.SousaEnciclopediaViva.open === "function") window.SousaEnciclopediaViva.open(q, "");
        else { var btn = document.getElementById("btnTopEnciclopediaViva"); if (btn) btn.click(); }
      });
    }
  }

  function mountScrollTopButton() {
    if (document.getElementById("btnScrollTop")) return;
    var btn = mk("button", "sc-scroll-top-btn"), ns = "http://www.w3.org/2000/svg";
    btn.id = "btnScrollTop"; btn.type = "button"; btn.title = "Voltar ao topo"; btn.setAttribute("aria-label", "Voltar ao topo");
    var svg = document.createElementNS(ns, "svg"), p = document.createElementNS(ns, "path");
    svg.setAttribute("width", "18"); svg.setAttribute("height", "18"); svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none"); svg.setAttribute("stroke", "currentColor"); svg.setAttribute("stroke-width", "2.4");
    svg.setAttribute("stroke-linecap", "round"); svg.setAttribute("stroke-linejoin", "round"); svg.setAttribute("aria-hidden", "true");
    p.setAttribute("d", "M12 19V5M5 12l7-7 7 7"); svg.appendChild(p); btn.appendChild(svg);
    btn.addEventListener("click", function () { window.scrollTo({ top: 0, behavior: "smooth" }); });
    document.body.appendChild(btn);
    var ticking = false;
    window.addEventListener("scroll", function () {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(function () {
        btn.classList.toggle("is-visible", window.scrollY > 420);
        ticking = false;
      });
    }, { passive: true });
  }

  function bindMobileDrawersAndRoutes() {
    on("btnMobileLeftDrawer", "click", function () { openMobileDrawer("left"); });
    on("btnMobileRightDrawer", "click", function () { openMobileDrawer("right"); });
    on("btnCloseLeftDrawer", "click", closeMobileDrawers);
    on("btnCloseRightDrawer", "click", closeMobileDrawers);
    on("scDrawerScrim", "click", closeMobileDrawers);

    function syncFbTopTabs(activeView) {
      document.querySelectorAll(".sc-fb-top-tab[data-fb-nav]").forEach(function (t) {
        t.classList.toggle("is-active", t.getAttribute("data-fb-nav") === activeView);
      });
    }

    document.querySelectorAll(".sc-fb-top-tab[data-fb-nav]").forEach(function (tab) {
      tab.addEventListener("click", function () {
        var view = tab.getAttribute("data-fb-nav");
        var api = getApi();
        if (api && typeof api.switchView === "function" && view) api.switchView(view);
        syncFbTopTabs(view);
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    });

    document.querySelectorAll(".sc-nav-btn[data-nav]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        closeMobileDrawers();
        syncFbTopTabs(btn.getAttribute("data-nav"));
        var panel = document.getElementById("scNavMorePanel"), toggle = document.getElementById("btnNavMoreToggle");
        if (panel && panel.contains(btn) && !panel.classList.contains("is-open")) {
          panel.classList.add("is-open");
          if (toggle) { toggle.classList.add("is-expanded"); toggle.setAttribute("aria-expanded", "true"); }
        }
      });
    });

    on("btnMobSaber", "click", function () {
      closeMobileDrawers();
      if (window.SousaEnciclopediaViva && typeof window.SousaEnciclopediaViva.open === "function") window.SousaEnciclopediaViva.open("", "");
      else { var btn = document.getElementById("btnTopEnciclopediaViva"); if (btn) btn.click(); }
    });
    on("btnRightGoMarketplace", "click", function () {
      closeMobileDrawers();
      var api = getApi(); if (api && typeof api.switchView === "function") api.switchView("classificados");
    });
    on("btnRightOpenMessenger", "click", function () {
      closeMobileDrawers();
      if (window.SousaMessengerDock && typeof window.SousaMessengerDock.setOpen === "function") window.SousaMessengerDock.setOpen(true);
      else { var fab = document.getElementById("btnMessengerDockFab"); if (fab) fab.click(); }
    });

    document.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape") { closeComposerModal(); closeMobileDrawers(); return; }
      var tag = (document.activeElement && document.activeElement.tagName || "").toUpperCase();
      var typing = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (document.activeElement && document.activeElement.isContentEditable);
      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "k") {
        ev.preventDefault(); var gs = document.getElementById("globalSearchInput"); if (gs) { gs.focus(); gs.select(); } return;
      }
      if (typing) return;
      if (ev.key === "/") { ev.preventDefault(); var s = document.getElementById("globalSearchInput"); if (s) s.focus(); }
      else if (ev.altKey && ev.key.toLowerCase() === "p") { ev.preventDefault(); openComposerModal(""); }
      else if (ev.altKey && ev.key.toLowerCase() === "m") { ev.preventDefault(); var fab = document.getElementById("btnMessengerDockFab"); if (fab) fab.click(); }
    });
  }

  function initSphereUxShell() {
    var gs = document.getElementById("globalSearchInput");
    if (gs) {
      gs.setAttribute("aria-keyshortcuts", "Control+K /");
      gs.title = "Buscar na SOUSA Sphere ou @Saber (Atalho: / ou Ctrl+K)";
    }
    bindAccordions(); bindComposerModal(); bindMobileDrawersAndRoutes(); mountScrollTopButton();
    syncComposerTriggerUi(); renderActiveMessengerContacts(); renderRightMarketplaceShowcase();
    var railRaf = 0;
    function scheduleRailSync() {
      if (railRaf) return;
      railRaf = (window.requestAnimationFrame || window.setTimeout)(function () {
        railRaf = 0;
        syncComposerTriggerUi();
        renderActiveMessengerContacts();
      }, 16);
    }
    ["sousa:profile-updated", "sousa:auth-synced", "sousa:signup-completed", "sousa:messages-rendered"].forEach(function (evt) {
      document.addEventListener(evt, scheduleRailSync);
    });
    document.addEventListener("sousa:liquidity-updated", renderRightMarketplaceShowcase);
    window.SousaUxShell = { openComposer: openComposerModal, closeComposer: closeComposerModal, syncComposerTrigger: syncComposerTriggerUi, closeDrawers: closeMobileDrawers, renderContacts: renderActiveMessengerContacts, renderMarketplace: renderRightMarketplaceShowcase };
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initSphereUxShell);
  else initSphereUxShell();
})();
