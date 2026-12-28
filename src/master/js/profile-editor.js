(function () {
  "use strict";

  var VALID_HANDLE_RE = /^@[a-zA-Z0-9._-]{2,39}$/;
  var MIN_FOLLOWERS_FOR_PAGE = 5000;
  var COMMERCIAL_KEY = "sousa_sphere_commercial_mode_v1";
  var AFFILIATE_TAG = "ELIASPEREIRADESOUSA";
  function getApi() { return window.SousaSphereAPI || null; }
  function getFollowersCount(u) { return Math.max(0, Number(u && u.followersCount) || 0); }

  function sanitizeText(raw, maxLen) {
    return String(raw || "").replace(/<[^>]*>/g, "").replace(/[<>]/g, "").replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim().slice(0, maxLen || 240);
  }

  function sanitizeHandle(raw) {
    var cleaned = sanitizeText(raw, 40).replace(/\s+/g, "");
    var prefixed = cleaned.charAt(0) === "@" ? cleaned : "@" + cleaned;
    return "@" + prefixed.slice(1).replace(/[^a-zA-Z0-9._-]/g, "").slice(0, 39);
  }

  function validateWebsite(raw) {
    var clean = sanitizeText(raw, 150);
    if (!clean) return { ok: true, value: "" };
    if (/^(javascript|data|vbscript):/i.test(clean)) return { ok: false, error: "URL bloqueada por segurança (use apenas https://)." };
    var candidate = /^https?:\/\//i.test(clean) ? clean.replace(/^http:\/\//i, "https://") : "https://" + clean;
    try {
      var u = new URL(candidate);
      if (u.protocol !== "https:" || !u.hostname || u.hostname.indexOf(".") === -1) return { ok: false, error: "Informe um site válido (ex.: https://sousasphere.com)." };
      return { ok: true, value: u.toString().slice(0, 150) };
    } catch (_e) { return { ok: false, error: "URL de site inválida." }; }
  }

  function postProfileToFirestore(userObj) {
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({
          source: "sousa-sphere-preview",
          type: "save-profile-firestore",
          payload: {
            displayName: userObj.name, username: userObj.username, bio: userObj.bio, city: userObj.city,
            website: userObj.website, profileMode: userObj.profileMode, accountKind: userObj.accountKind || "personal", photoUrl: userObj.photoDataUrl || ""
          }
        }, window.location.origin);
      }
    } catch (_e) {}
  }

  function ensureExtendedUserFields() {
    var api = getApi();
    if (!api) return null;
    var u = api.state.activeUser;
    if (typeof u.username !== "string" || !u.username) u.username = "@eliassousa";
    if (typeof u.website !== "string") u.website = "https://sousasphere.com";
    if (!u.accountKind) u.accountKind = "personal";
    if (typeof u.followersCount !== "number" || !isFinite(u.followersCount)) u.followersCount = 0;
    if (u.accountKind === "page" && getFollowersCount(u) < MIN_FOLLOWERS_FOR_PAGE) u.accountKind = "personal";
    if (typeof u.verifiedGold !== "boolean") u.verifiedGold = true;
    if (!Array.isArray(u.interests) || u.interests.length === 0) u.interests = ["Tecnologia", "Negócios", "Cultura"];
    if (!Array.isArray(api.state.savedPostIds)) api.state.savedPostIds = [];
    return u;
  }

  function setStatusMessage(elId, msg, isError) {
    var el = document.getElementById(elId);
    if (!el) return;
    el.textContent = msg || "";
    el.className = msg ? "sc-alert " + (isError ? "is-error" : "is-ok") : "sc-alert";
  }

  function getRolePrefix(u) {
    if (u && u.accountKind === "page") return "Página Oficial · ";
    var isFounder = !(window.SousaSessionGuard && typeof window.SousaSessionGuard.isUser01Session === "function" && !window.SousaSessionGuard.isUser01Session());
    return isFounder ? "Fundador #001 · " : "Membro Verificado · ";
  }

  function syncBioAndIdentity() {
    var api = getApi(), u = ensureExtendedUserFields();
    if (!api || !u) return;
    [["sidebarUserBio", u.bio || "Adicione uma bio no seu perfil."], ["profileShowcaseBio", u.bio || ""]].forEach(function (p) {
      var el = document.getElementById(p[0]); if (el) el.textContent = p[1];
    });
    var showcaseHandle = document.getElementById("profileShowcaseHandle");
    if (showcaseHandle) {
      var kindLbl = u.accountKind === "page" ? "Página Oficial Verificada" : "Perfil Pessoal Verificado";
      showcaseHandle.textContent = (u.username || "@membro") + " · " + kindLbl + (u.website ? " · " + u.website : "");
    }
    var convertTitle = document.getElementById("profileConvertTitle"), convertBtn = document.getElementById("btnTogglePageMode");
    if (convertTitle && convertBtn) {
      var followers = getFollowersCount(u);
      var unlocked = followers >= MIN_FOLLOWERS_FOR_PAGE;
      if (u.accountKind === "page" && unlocked) {
        convertTitle.textContent = "Página Profissional Ativa (Selo Dourado Corporativo)";
        convertBtn.textContent = "Voltar para Perfil Pessoal";
      } else if (unlocked) {
        convertTitle.textContent = "Converter Perfil em Página Profissional (Meta de 5.000 atingida)";
        convertBtn.textContent = "Ativar Página Profissional";
      } else {
        convertTitle.textContent = "Converter Perfil em Página (Meta: 5.000 seguidores)";
        convertBtn.textContent = followers.toLocaleString("pt-BR") + " / 5.000 seguidores";
      }
    }
    [
      ["profileNameInput", u.name || ""], ["profileHandleInput", u.username || "@membro"],
      ["profileWebsiteInput", u.website || ""], ["profileCityInput", u.city || ""],
      ["profileBioInput", u.bio || ""], ["profileModeSelect", u.profileMode || "hybrid"]
    ].forEach(function (item) { var el = document.getElementById(item[0]); if (el) el.value = item[1]; });
    api.renderAvatarElement(document.getElementById("editProfileAvatarPreview"), u.photoDataUrl, u.name);
    api.renderAvatarElement(document.getElementById("onbAvatarPreview"), u.photoDataUrl, u.name);
    if (window.SousaUxOnboarding && typeof window.SousaUxOnboarding.renderShowcasePanels === "function") window.SousaUxOnboarding.renderShowcasePanels();
  }

  function applyValidatedProfile(raw, feedbackId, closeModalOnOk) {
    var api = getApi(), u = ensureExtendedUserFields();
    if (!api || !u) return false;
    var cleanName = sanitizeText(raw.name, 100);
    if (cleanName.length < 2) { setStatusMessage(feedbackId, "Informe um nome de exibição com pelo menos 2 caracteres.", true); return false; }
    var cleanHandle = sanitizeHandle(raw.username || u.username);
    if (!VALID_HANDLE_RE.test(cleanHandle)) { setStatusMessage(feedbackId, "Use um @usuário válido (2 a 39 caracteres).", true); return false; }
    var webCheck = validateWebsite(raw.website);
    if (!webCheck.ok) { setStatusMessage(feedbackId, webCheck.error, true); return false; }
    u.name = cleanName; u.fullName = cleanName; u.username = cleanHandle;
    u.bio = sanitizeText(raw.bio, 240);
    u.city = api.normalizeCityText(sanitizeText(raw.city, 90) || "Comunidade Global");
    u.website = webCheck.value;
    u.profileMode = raw.profileMode === "human" || raw.profileMode === "ai" ? raw.profileMode : "hybrid";
    u.role = getRolePrefix(u) + u.city;
    api.persistState(); api.syncProfileUi(); syncBioAndIdentity(); api.renderFeed();
    document.dispatchEvent(new CustomEvent("sousa:profile-updated"));
    postProfileToFirestore(u);
    setStatusMessage(feedbackId, "Perfil salvo e sanitizado com sucesso! Sincronizando na nuvem...", false);
    if (closeModalOnOk) closeEditProfileModal();
    api.showToast("Perfil e bio atualizados com sucesso!");
    return true;
  }

  function updateBioCounter() {
    var bioEl = document.getElementById("editProfileBioInput"), countEl = document.getElementById("editProfileBioCount");
    if (bioEl && countEl) countEl.textContent = String(bioEl.value.length) + "/240";
  }

  function openEditProfileModal() {
    var api = getApi(), u = ensureExtendedUserFields(), modal = document.getElementById("editProfileModal");
    if (!api || !u || !modal) return;
    [
      ["editProfileNameInput", u.name || ""], ["editProfileHandleInput", u.username || "@membro"],
      ["editProfileBioInput", u.bio || ""], ["editProfileCityInput", u.city || ""],
      ["editProfileWebsiteInput", u.website || ""], ["editProfileModeSelect", u.profileMode || "hybrid"]
    ].forEach(function (pair) { var el = document.getElementById(pair[0]); if (el) el.value = pair[1]; });
    setStatusMessage("editProfileFeedback", "", false);
    api.renderAvatarElement(document.getElementById("editProfileAvatarPreview"), u.photoDataUrl, u.name);
    updateBioCounter();
    modal.classList.add("is-open");
  }

  function closeEditProfileModal() { var m = document.getElementById("editProfileModal"); if (m) m.classList.remove("is-open"); }

  /* Fase2: conversao absorvida da vitrine (SSOT aqui). Perfil #1 preservado. */
  function activeUser() { var api = getApi(); return api && api.state ? api.state.activeUser : null; }
  function followersCount() { return getFollowersCount(activeUser()); }
  function isCommercialMode() {
    if (followersCount() < MIN_FOLLOWERS_FOR_PAGE) return false;
    var u = activeUser();
    if (u && u.accountKind) return u.accountKind === "page";
    try { return window.localStorage.getItem(COMMERCIAL_KEY) === "1"; } catch (_e) { return false; }
  }
  function conversionState() {
    var followers = followersCount();
    return { followers: followers, minFollowers: MIN_FOLLOWERS_FOR_PAGE,
      remaining: Math.max(0, MIN_FOLLOWERS_FOR_PAGE - followers),
      unlocked: followers >= MIN_FOLLOWERS_FOR_PAGE, commercial: isCommercialMode(),
      affiliateTag: AFFILIATE_TAG };
  }
  function toggleCommercialMode() {
    var api = getApi(); var state = conversionState();
    if (!state.commercial && !state.unlocked) {
      if (api && typeof api.showToast === "function") api.showToast("Transformar perfil em p\u00e1gina s\u00f3 \u00e9 liberado ap\u00f3s 5.000 seguidores (faltam " + state.remaining.toLocaleString("pt-BR") + ").");
      return state;
    }
    var next = !state.commercial;
    try { window.localStorage.setItem(COMMERCIAL_KEY, next ? "1" : "0"); } catch (_e) {}
    var u = activeUser();
    if (u) {
      u.accountKind = next ? "page" : "personal";
      u.role = next ? "P\u00e1gina Comercial Verificada \u00b7 AfiliadosPro (" + AFFILIATE_TAG + ")" : "Fundador #001 \u00b7 " + (u.city || "Itinga do Par\u00e1 - PA");
      if (api && typeof api.persistState === "function") api.persistState();
      if (api && typeof api.syncProfileUi === "function") api.syncProfileUi();
      syncBioAndIdentity();
    }
    if (api && typeof api.showToast === "function") api.showToast(next ? "Perfil convertido em P\u00e1gina Comercial (Tag " + AFFILIATE_TAG + ")." : "Perfil retornado para o modo Pessoal em bloco \u00fanico.");
    if (window.SousaVitrineSoberana && typeof window.SousaVitrineSoberana.render === "function") window.SousaVitrineSoberana.render();
    return conversionState();
  }
  function initProfileEditor() {
    var api = getApi();
    if (!api) return;
    syncBioAndIdentity();
    ["btnSidebarEditProfile", "btnHeroEditProfile", "btnMenuEditProfile", "btnSettingsEditProfile"].forEach(function (id) {
      var el = document.getElementById(id); if (el) el.addEventListener("click", openEditProfileModal);
    });
    ["btnCloseEditProfile", "btnCancelEditProfile"].forEach(function (id) {
      var el = document.getElementById(id); if (el) el.addEventListener("click", closeEditProfileModal);
    });
    var btnOpenMsgr = document.getElementById("btnHeroOpenMessenger");
    if (btnOpenMsgr) btnOpenMsgr.addEventListener("click", function () { api.switchView("mensagens"); });

    function readFields(ids) {
      return {
        name: (document.getElementById(ids[0]) || {}).value, username: (document.getElementById(ids[1]) || {}).value,
        bio: (document.getElementById(ids[2]) || {}).value, city: (document.getElementById(ids[3]) || {}).value,
        website: (document.getElementById(ids[4]) || {}).value, profileMode: (document.getElementById(ids[5]) || {}).value
      };
    }

    var editForm = document.getElementById("editProfileForm");
    if (editForm) {
      editForm.addEventListener("submit", function (ev) {
        ev.preventDefault();
        applyValidatedProfile(readFields(["editProfileNameInput", "editProfileHandleInput", "editProfileBioInput", "editProfileCityInput", "editProfileWebsiteInput", "editProfileModeSelect"]), "editProfileFeedback", true);
      });
    }
    var inlineSaveBtn = document.getElementById("btnSaveProfileSettings");
    if (inlineSaveBtn) {
      inlineSaveBtn.addEventListener("click", function () {
        applyValidatedProfile(readFields(["profileNameInput", "profileHandleInput", "profileBioInput", "profileCityInput", "profileWebsiteInput", "profileModeSelect"]), "profileSyncStatus", false);
      });
    }
    var editBio = document.getElementById("editProfileBioInput");
    if (editBio) editBio.addEventListener("input", updateBioCounter);
    ["btnEditProfilePhoto", "btnHeroChangePhoto"].forEach(function (id) {
      var btn = document.getElementById(id);
      if (btn) btn.addEventListener("click", function () { var inp = document.getElementById("profilePhotoInput"); if (inp) inp.click(); });
    });
    var btnCover = document.getElementById("btnEditProfileCover");
    if (btnCover) btnCover.addEventListener("click", function () { var inp = document.getElementById("profileCoverInput"); if (inp) inp.click(); });
    var btnTogglePage = document.getElementById("btnTogglePageMode");
    if (btnTogglePage) {
      btnTogglePage.addEventListener("click", function () {
        var u = ensureExtendedUserFields();
        if (!u) return;
        var followers = getFollowersCount(u);
        if (u.accountKind !== "page" && followers < MIN_FOLLOWERS_FOR_PAGE) {
          var remaining = MIN_FOLLOWERS_FOR_PAGE - followers;
          api.showToast("Transformar perfil em página só é liberado ao completar 5.000 seguidores (faltam " + remaining.toLocaleString("pt-BR") + ").");
          return;
        }
        u.accountKind = u.accountKind === "page" ? "personal" : "page";
        u.verifiedGold = true;
        u.role = getRolePrefix(u) + (u.city || "Comunidade Global");
        api.persistState(); api.syncProfileUi(); syncBioAndIdentity(); postProfileToFirestore(u);
        if (window.SousaVitrineSoberana && typeof window.SousaVitrineSoberana.render === "function") window.SousaVitrineSoberana.render();
        api.showToast(u.accountKind === "page" ? "Página Profissional ativada com Selo Dourado!" : "Retornado para Perfil Pessoal.");
      });
    }

    window.addEventListener("message", function (ev) {
      var data = ev && ev.data;
      if (!data || data.source !== "sousa-sphere-host") return;
      var p = data.payload || {};
      if (data.type === "profile-firestore-synced") {
        var u = ensureExtendedUserFields();
        if (!u) return;
        if (p.displayName) { u.name = sanitizeText(p.displayName, 100); u.fullName = u.name; }
        if (p.username) u.username = sanitizeHandle(p.username);
        if (typeof p.bio === "string" && p.bio) u.bio = sanitizeText(p.bio, 240);
        if (p.city) u.city = api.normalizeCityText(sanitizeText(p.city, 90));
        if (typeof p.website === "string") u.website = validateWebsite(p.website).value || "";
        if (p.profileMode) u.profileMode = p.profileMode;
        if (p.accountKind) u.accountKind = p.accountKind;
        var remotePhoto = typeof p.photoUrl === "string" ? p.photoUrl.trim() : "";
        var hasLocalDataImg = typeof u.photoDataUrl === "string" && /^data:image\//i.test(u.photoDataUrl.trim());
        if (remotePhoto && (!hasLocalDataImg || /^data:image\//i.test(remotePhoto) || !p.hydrated)) u.photoDataUrl = remotePhoto;
        u.role = getRolePrefix(u) + (u.city || "Comunidade Global");
        api.persistState(); api.syncProfileUi(); syncBioAndIdentity(); api.renderFeed();
        setStatusMessage("profileSyncStatus", "Sincronizado no Firestore com segurança (XSS sanitizado).", false);
        if (!p.hydrated) api.showToast("Perfil persistido no Firestore com sucesso!");
      } else if (data.type === "profile-firestore-error") {
        setStatusMessage("profileSyncStatus", String(p.message || "Salvo localmente no dispositivo."), false);
      }
    });

    document.addEventListener("sousa:profile-updated", syncBioAndIdentity);
    try {
      if (window.parent && window.parent !== window) window.parent.postMessage({ source: "sousa-sphere-preview", type: "request-profile-hydration" }, window.location.origin);
    } catch (_e) {}

    window.SousaProfileEditor = {
      MIN_FOLLOWERS_FOR_PAGE: MIN_FOLLOWERS_FOR_PAGE,
      canConvertToPage: function () { var u = ensureExtendedUserFields(); return getFollowersCount(u) >= MIN_FOLLOWERS_FOR_PAGE; },
      openEditProfileModal: openEditProfileModal,
      syncBioAndIdentity: syncBioAndIdentity,
      persistPhotoToCloud: function () { var u = ensureExtendedUserFields(); if (u) postProfileToFirestore(u); }
    };
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initProfileEditor);
  else initProfileEditor();
})();
