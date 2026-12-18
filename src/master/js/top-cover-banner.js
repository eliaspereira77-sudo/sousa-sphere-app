(function () {
  "use strict";

  var POSITIONS = [
    { key: "50%", label: "Centro" },
    { key: "18%", label: "Topo" },
    { key: "82%", label: "Base" }
  ];

  function getApi() {
    return window.SousaSphereAPI || null;
  }

  function isGuest() {
    return Boolean(window.SousaGuestAccount && typeof window.SousaGuestAccount.isGuestMode === "function" && window.SousaGuestAccount.isGuestMode());
  }

  function getCoverPos(u) {
    var val = u && typeof u.coverPosition === "string" ? u.coverPosition : "50%";
    for (var i = 0; i < POSITIONS.length; i++) {
      if (POSITIONS[i].key === val) return POSITIONS[i];
    }
    return POSITIONS[0];
  }

  function syncTopCoverBanner() {
    var api = getApi();
    if (!api || !api.state || !api.state.activeUser) return;
    var u = api.state.activeUser;
    var guest = isGuest();
    var pos = getCoverPos(u);

    var hero = document.getElementById("globalTopCoverHero");
    var side = document.getElementById("sidebarCoverBox");
    var prof = document.getElementById("profileCoverHero");

    [hero, side, prof].forEach(function (el) {
      if (!el) return;
      if (u.coverDataUrl && !guest) {
        el.style.backgroundImage = 'url("' + u.coverDataUrl + '")';
        el.style.backgroundPosition = "center " + pos.key;
      } else {
        el.style.backgroundImage = "";
        el.style.backgroundPosition = "center 50%";
      }
    });

    var av = document.getElementById("globalTopCoverAvatar");
    if (av) {
      if (guest) {
        av.textContent = "VS";
      } else {
        api.renderAvatarElement(av, u.photoDataUrl, u.name);
      }
    }

    var nameEl = document.getElementById("globalTopCoverName");
    if (nameEl) nameEl.textContent = guest ? "Visitante · Modo Convidado" : (u.fullName || u.name || "Elias Pereira de Sousa");

    var subEl = document.getElementById("globalTopCoverSub");
    if (subEl) {
      subEl.textContent = guest
        ? "Navegação pública · Crie sua conta 13+ para personalizar sua capa superior"
        : (u.role || "Fundador #001 · Itinga do Pará - PA");
    }

    var posBtn = document.getElementById("btnGlobalRepositionCover");
    if (posBtn) {
      posBtn.style.display = u.coverDataUrl && !guest ? "inline-flex" : "none";
      posBtn.textContent = "Enquadrar: " + pos.label;
    }

    var rmBtn = document.getElementById("btnGlobalRemoveCover");
    if (rmBtn) {
      rmBtn.style.display = u.coverDataUrl && !guest ? "inline-flex" : "none";
    }

    var hintEl = document.getElementById("globalTopCoverHint");
    if (hintEl) {
      hintEl.textContent = u.coverDataUrl && !guest
        ? "Capa ativa (WebP) · Clique em qualquer área superior para editar"
        : "Clique em qualquer área da capa superior para personalizar (WebP <= 150 KB)";
    }
  }

  function triggerGlobalCoverPick() {
    var inp = document.getElementById("profileCoverInput");
    if (inp) inp.click();
  }

  function cycleCoverPosition() {
    var api = getApi();
    if (!api || !api.state || !api.state.activeUser) return;
    var u = api.state.activeUser;
    var cur = getCoverPos(u);
    var idx = 0;
    for (var i = 0; i < POSITIONS.length; i++) {
      if (POSITIONS[i].key === cur.key) {
        idx = (i + 1) % POSITIONS.length;
        break;
      }
    }
    u.coverPosition = POSITIONS[idx].key;
    api.persistState();
    syncTopCoverBanner();
    api.showToast("Enquadramento da capa ajustado para: " + POSITIONS[idx].label + ".");
  }

  function restoreDefaultCover() {
    var api = getApi();
    if (!api || !api.state || !api.state.activeUser) return;
    api.state.activeUser.coverDataUrl = "";
    api.state.activeUser.coverPosition = "50%";
    api.persistState();
    api.syncProfileUi();
    syncTopCoverBanner();
    api.showToast("Capa superior restaurada para o padrão oficial SOUSA SPHERE.");
  }

  function initTopCoverBanner() {
    var on = function (id, ev, fn) {
      var el = document.getElementById(id);
      if (el) el.addEventListener(ev, fn);
    };

    on("btnTopEditCover", "click", triggerGlobalCoverPick);
    on("btnGlobalEditCover", "click", function (ev) {
      ev.stopPropagation();
      triggerGlobalCoverPick();
    });
    on("btnGlobalRepositionCover", "click", function (ev) {
      ev.stopPropagation();
      cycleCoverPosition();
    });
    on("btnGlobalRemoveCover", "click", function (ev) {
      ev.stopPropagation();
      restoreDefaultCover();
    });

    var hero = document.getElementById("globalTopCoverHero");
    if (hero) {
      hero.addEventListener("click", function (ev) {
        var t = ev.target;
        if (t && t.closest && (t.closest("button") || t.closest(".sc-global-cover-identity"))) return;
        triggerGlobalCoverPick();
      });
    }

    var coverInput = document.getElementById("profileCoverInput");
    if (coverInput) {
      coverInput.addEventListener("change", function () {
        window.setTimeout(syncTopCoverBanner, 320);
        window.setTimeout(syncTopCoverBanner, 1200);
      });
    }

    ["sousa:profile-updated", "sousa:cover-updated", "sousa:auth-synced", "sousa:signup-completed"].forEach(function (evt) {
      document.addEventListener(evt, syncTopCoverBanner);
    });

    syncTopCoverBanner();
    window.SousaTopCoverBanner = {
      sync: syncTopCoverBanner,
      pickCover: triggerGlobalCoverPick
    };
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initTopCoverBanner);
  } else {
    initTopCoverBanner();
  }
})();
