(function () {
  "use strict";

  var GUEST_KEY = "sousa_sphere_guest_mode_v1";
  var USER_STORAGE_KEYS = [
    "sousa_sphere_ssot_state_v2",
    "sousa_sphere_avatar_v1",
    "sousa_sphere_social_contacts_v1",
    "sousa_sphere_onb_v1",
    "sousa_sphere_ads_leads_v1",
    "sousa_sphere_kinship_v1",
    "sousa_sphere_birthdays_v1", "sousa_sphere_hashtags_v1"
  ];
  var GUARDED_CLICK_IDS = [
    "btnPublishPost", "btnTopPublish", "btnToolStory", "btnSidebarEditProfile",
    "btnMenuEditProfile", "btnMenuChangePhoto", "btnMenuChangeCover", "btnSidebarChangePhoto",
    "btnSidebarChangeCover", "btnHeroChangePhoto", "btnSettingsEditProfile",
    "btnMessengerNewChat", "btnMsgPhoto", "btnMsgVoice", "btnDockPhoto",
    "btnViewCallAudio", "btnViewCallVideo", "btnDockCallAudio", "btnDockCallVideo",
    "btnRightOpenKinship", "btnOpenKinshipFromTab", "btnSaveKinshipProfile",
    "btnRightAddBirthday", "btnFeedBirthdayManage", "btnTopEditCover",
    "btnGlobalEditCover", "btnGlobalRepositionCover", "btnGlobalRemoveCover", "globalTopCoverHero",
    "btnOpenHashtagModal", "btnToolBoostHashtag", "btnFetchGdevBio"
  ];

  function getApi() {
    return window.SousaSphereAPI || null;
  }

  function isGuestMode() {
    try {
      return window.localStorage.getItem(GUEST_KEY) === "1";
    } catch (_e) {
      return false;
    }
  }

  function setGuestFlag(active) {
    try {
      if (active) window.localStorage.setItem(GUEST_KEY, "1");
      else window.localStorage.removeItem(GUEST_KEY);
    } catch (_e) {}
  }

  function syncGuestUi() {
    var guest = isGuestMode();
    document.documentElement.setAttribute("data-guest-mode", guest ? "true" : "false");

    var banner = document.getElementById("guestModeBanner");
    if (banner) banner.classList.toggle("is-visible", guest);

    var menuCloseBtn = document.getElementById("btnMenuCloseAccount");
    if (menuCloseBtn) menuCloseBtn.style.display = guest ? "none" : "flex";

    var settingsCloseCard = document.getElementById("settingsCloseAccountCard");
    if (settingsCloseCard) settingsCloseCard.style.display = guest ? "none" : "flex";

    var topAvatar = document.getElementById("topAvatarBox");
    var sideAvatar = document.getElementById("sidebarAvatarBox");
    var sideName = document.getElementById("sidebarUserName");
    var sideSub = document.getElementById("sidebarUserSub");
    var sideBio = document.getElementById("sidebarUserBio");
    var sideBadge = document.getElementById("sidebarModeBadge");
    var dropName = document.getElementById("dropdownUserName");
    var dropRole = document.getElementById("dropdownUserRole");

    if (guest) {
      if (topAvatar) topAvatar.textContent = "VS";
      if (sideAvatar) sideAvatar.textContent = "VS";
      if (sideName) sideName.textContent = "Visitante";
      if (sideSub) sideSub.textContent = "Modo Convidado · Somente leitura";
      if (sideBio) sideBio.textContent = "Você está explorando a SOUSA SPHERE como Visitante. Crie seu perfil gratuito (13+) para publicar, sincronizar contatos e usar o Sousa Messenger.";
      if (sideBadge) sideBadge.textContent = "Visitante (Sem cadastro)";
      if (dropName) dropName.textContent = "Visitante (Modo Convidado)";
      if (dropRole) dropRole.textContent = "Navegação pública · Crie sua conta 13+";
    } else {
      var api = getApi();
      if (api && typeof api.syncProfileUi === "function") api.syncProfileUi();
    }

    if (window.SousaThemeEngine && typeof window.SousaThemeEngine.updateGreeting === "function") window.SousaThemeEngine.updateGreeting();
    if (window.SousaTopCoverBanner && typeof window.SousaTopCoverBanner.sync === "function") window.SousaTopCoverBanner.sync();
  }

  function enterGuestMode(silent) {
    var api = getApi();
    setGuestFlag(true);
    syncGuestUi();
    if (api && typeof api.switchView === "function") api.switchView("inicio");
    window.scrollTo({ top: 0, behavior: "smooth" });
    if (!silent && api && typeof api.showToast === "function") {
      api.showToast("Modo Convidado / Visitante ativado. Explore à vontade e cadastre-se (13+) quando quiser!");
    }
  }

  function exitGuestMode(goToSignup, silent) {
    var api = getApi();
    setGuestFlag(false);
    syncGuestUi();
    if (goToSignup && api && typeof api.switchView === "function") {
      api.switchView("cadastro");
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
    if (!silent && api && typeof api.showToast === "function") {
      api.showToast(goToSignup ? "Complete seu cadastro 13+ para ativar seu perfil completo." : "Modo Visitante encerrado.");
    }
  }

  function signOutSession() {
    var dd = document.getElementById("topProfileDropdown");
    if (dd) dd.classList.remove("is-open");
    try { window.localStorage.removeItem("sousa_sphere_usuario_atual"); window.localStorage.removeItem(GUEST_KEY); } catch (_e) {}
    try { window.sessionStorage.removeItem("sousa_sphere_signup_verified_v1"); } catch (_e) {}
    var api = getApi();
    if (api && typeof api.postToHost === "function") api.postToHost("sign-out-session", { reason: "user-logout", at: new Date().toISOString() });
    if (api && typeof api.showToast === "function") api.showToast("Sessão encerrada com segurança.");
  }

  function promptGuestToRegister(actionName) {
    var api = getApi();
    if (api && typeof api.switchView === "function") api.switchView("cadastro");
    window.scrollTo({ top: 0, behavior: "smooth" });
    if (api && typeof api.showToast === "function") {
      api.showToast("Modo Visitante: crie seu perfil gratuito (13+) para " + actionName + ".");
    }
  }

  function exportUserDataJson() {
    var api = getApi();
    var snapshot = {
      platform: "SOUSA SPHERE",
      domains: ["sousasphere.com"],
      exportedAt: new Date().toISOString(),
      legalBasis: "LGPD Art. 18 — Portabilidade e Acesso aos Dados",
      dpo: "contato@sousasphere.com",
      profile: api && api.state ? api.state.activeUser : null,
      posts: api && api.state ? api.state.posts : [],
      savedIds: api && api.state ? api.state.savedPostIds : [],
      syncedContacts: null,
      kinships: null,
      birthdays: null
    };
    try {
      snapshot.syncedContacts = JSON.parse(window.localStorage.getItem("sousa_sphere_social_contacts_v1") || "null");
      snapshot.kinships = JSON.parse(window.localStorage.getItem("sousa_sphere_kinship_v1") || "null");
      snapshot.birthdays = JSON.parse(window.localStorage.getItem("sousa_sphere_birthdays_v1") || "null");
    } catch (_e) {}

    var blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: "application/json;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "sousa-sphere-meus-dados-lgpd.json";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    if (api && typeof api.showToast === "function") {
      api.showToast("Cópia dos seus dados (LGPD) exportada em JSON!");
    }
  }

  function updateCloseAccountButton() {
    var cb = document.getElementById("closeAccountConfirmCheck");
    var word = document.getElementById("closeAccountConfirmWord");
    var btn = document.getElementById("btnConfirmCloseAccount");
    if (!btn) return;
    var okCheck = Boolean(cb && cb.checked);
    var okWord = Boolean(word && String(word.value || "").trim().toUpperCase() === "ENCERRAR");
    btn.disabled = !(okCheck && okWord);
  }

  function openCloseAccountModal() {
    var modal = document.getElementById("closeAccountModal");
    if (!modal) return;
    var cb = document.getElementById("closeAccountConfirmCheck");
    var word = document.getElementById("closeAccountConfirmWord");
    var fb = document.getElementById("closeAccountFeedback");
    if (cb) cb.checked = false;
    if (word) word.value = "";
    if (fb) { fb.className = "sc-alert"; fb.textContent = ""; }
    updateCloseAccountButton();
    modal.classList.add("is-open");
  }

  function closeCloseAccountModal() {
    var modal = document.getElementById("closeAccountModal");
    if (modal) modal.classList.remove("is-open");
  }

  function confirmCloseAccount() {
    var api = getApi();
    var reasonSel = document.getElementById("closeAccountReasonSelect");
    var reason = reasonSel ? String(reasonSel.value || "decisao-pessoal") : "decisao-pessoal";
    var closedAt = new Date().toISOString();

    USER_STORAGE_KEYS.forEach(function (k) {
      try { window.localStorage.removeItem(k); } catch (_e) {}
    });

    if (window.SousaContactsSync && typeof window.SousaContactsSync.clearSyncedContacts === "function") {
      window.SousaContactsSync.clearSyncedContacts();
    }
    if (window.SousaFamilyKinship && typeof window.SousaFamilyKinship.clearAll === "function") {
      window.SousaFamilyKinship.clearAll();
    }
    if (window.SousaBirthdays && typeof window.SousaBirthdays.clearAll === "function") {
      window.SousaBirthdays.clearAll();
    }

    if (api && api.state && api.state.activeUser) {
      api.state.activeUser.name = "Visitante";
      api.state.activeUser.fullName = "Visitante";
      api.state.activeUser.handle = "@visitante";
      api.state.activeUser.bio = "";
      api.state.activeUser.avatarDataUrl = "";
      api.state.activeUser.coverDataUrl = "";
      api.state.activeUser.recoveryEmail = "";
      api.state.registeredAccounts = [];
    }

    if (api && typeof api.postToHost === "function") {
      api.postToHost("close-user-account", { reason: reason, closedAt: closedAt });
    }

    closeCloseAccountModal();
    enterGuestMode(true);

    if (api && typeof api.showToast === "function") {
      api.showToast("Conta encerrada com sucesso (LGPD Art. 18). Dados locais removidos; você agora navega como Visitante.");
    }
  }

  function bindGuestWriteGuards() {
    GUARDED_CLICK_IDS.forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      el.addEventListener("click", function (ev) {
        if (!isGuestMode()) return;
        ev.preventDefault();
        ev.stopImmediatePropagation();
        promptGuestToRegister("interagir, publicar ou editar perfil");
      }, true);
    });

    document.addEventListener("click", function (ev) {
      if (!isGuestMode()) return;
      var syncBtn = ev.target && ev.target.closest ? ev.target.closest("[data-open-sync]") : null;
      if (!syncBtn) return;
      ev.preventDefault();
      ev.stopImmediatePropagation();
      promptGuestToRegister("sincronizar contatos");
    }, true);

    ["messageForm", "dockMessageForm"].forEach(function (fid) {
      var msgForm = document.getElementById(fid);
      if (msgForm) {
        msgForm.addEventListener("submit", function (ev) {
          if (!isGuestMode()) return;
          ev.preventDefault();
          ev.stopImmediatePropagation();
          promptGuestToRegister("enviar mensagens no Sousa Messenger");
        }, true);
      }
    });
  }

  function initGuestAndAccount() {
    bindGuestWriteGuards();

    var btnEnterGuestFromSignup = document.getElementById("btnEnterGuestFromSignup");
    if (btnEnterGuestFromSignup) {
      btnEnterGuestFromSignup.addEventListener("click", function () { enterGuestMode(false); });
    }

    var btnMenuLogout = document.getElementById("btnMenuLogoutSession");
    if (btnMenuLogout) {
      btnMenuLogout.addEventListener("click", signOutSession);
    }

    var btnGuestBannerSignup = document.getElementById("btnGuestBannerSignup");
    if (btnGuestBannerSignup) {
      btnGuestBannerSignup.addEventListener("click", function () { exitGuestMode(true, false); });
    }

    var btnGuestBannerExit = document.getElementById("btnGuestBannerExit");
    if (btnGuestBannerExit) {
      btnGuestBannerExit.addEventListener("click", function () { exitGuestMode(false, false); });
    }

    ["btnMenuCloseAccount", "btnSettingsCloseAccount", "btnGovCloseAccount"].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) {
        el.addEventListener("click", function () {
          var dd = document.getElementById("topProfileDropdown");
          if (dd) dd.classList.remove("is-open");
          openCloseAccountModal();
        });
      }
    });

    ["btnExportAccountData", "btnSettingsExportData"].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.addEventListener("click", exportUserDataJson);
    });

    var btnCloseModal = document.getElementById("btnCloseAccountModalX");
    var btnCancelModal = document.getElementById("btnCancelCloseAccount");
    if (btnCloseModal) btnCloseModal.addEventListener("click", closeCloseAccountModal);
    if (btnCancelModal) btnCancelModal.addEventListener("click", closeCloseAccountModal);

    var modalBg = document.getElementById("closeAccountModal");
    if (modalBg) {
      modalBg.addEventListener("click", function (ev) {
        if (ev.target === modalBg) closeCloseAccountModal();
      });
    }

    var cb = document.getElementById("closeAccountConfirmCheck");
    var word = document.getElementById("closeAccountConfirmWord");
    if (cb) cb.addEventListener("change", updateCloseAccountButton);
    if (word) word.addEventListener("input", updateCloseAccountButton);

    var btnConfirm = document.getElementById("btnConfirmCloseAccount");
    if (btnConfirm) btnConfirm.addEventListener("click", confirmCloseAccount);

    document.addEventListener("sousa:signup-completed", function () { exitGuestMode(false, true); });
    document.addEventListener("sousa:auth-synced", function () { exitGuestMode(false, true); });

    window.SousaGuestAccount = {
      isGuestMode: isGuestMode,
      enterGuestMode: enterGuestMode,
      exitGuestMode: exitGuestMode,
      signOutSession: signOutSession,
      openCloseAccountModal: openCloseAccountModal,
      closeCloseAccountModal: closeCloseAccountModal,
      exportUserDataJson: exportUserDataJson
    };

    syncGuestUi();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initGuestAndAccount);
  } else {
    initGuestAndAccount();
  }
})();
