(function () {
  "use strict";

  var PROFILES_KEY = "sousa_sphere_perfis";
  var CURRENT_KEY = "sousa_sphere_usuario_atual";
  var LEGAL_VERSION = "1.0-US-BR-2026";

  function toHex(buf) {
    var bytes = new Uint8Array(buf), out = "";
    for (var i = 0; i < bytes.length; i += 1) {
      out += bytes[i].toString(16).padStart(2, "0");
    }
    return out;
  }

  function randomSaltHex() {
    var arr = new Uint8Array(16);
    if (window.crypto && typeof window.crypto.getRandomValues === "function") {
      window.crypto.getRandomValues(arr);
      return toHex(arr.buffer);
    }
    return String(Date.now()) + "-" + String(Math.random()).slice(2);
  }

  function hashPasswordSalted(password) {
    if (!password || !window.crypto || !window.crypto.subtle || typeof TextEncoder !== "function") {
      return Promise.resolve(null);
    }
    var salt = randomSaltHex();
    var bytes = new TextEncoder().encode(salt + ":" + password);
    return window.crypto.subtle.digest("SHA-256", bytes).then(function (digest) {
      return { passwordAlgo: "SHA-256-salted", passwordSalt: salt, passwordHash: toHex(digest) };
    }).catch(function () { return null; });
  }

  function makeUsername(fullName) {
    var slug = String(fullName || "membro")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]/g, "")
      .slice(0, 18);
    return "@" + (slug.length >= 2 ? slug : "membro" + String(Date.now()).slice(-4));
  }

  function readProfiles() {
    try {
      var parsed = JSON.parse(window.localStorage.getItem(PROFILES_KEY) || "[]");
      return Array.isArray(parsed) ? parsed : [];
    } catch (_e) { return []; }
  }

  function saveProfile(input) {
    if (!window.localStorage) {
      return Promise.resolve({ ok: false, error: "Armazenamento local indisponível neste navegador." });
    }
    var email = String((input && input.email) || "").trim().toLowerCase();
    var fullName = String((input && input.fullName) || "").trim();
    if (!email || !fullName) {
      return Promise.resolve({ ok: false, error: "Nome completo e e-mail são obrigatórios." });
    }
    return hashPasswordSalted(String((input && input.password) || "")).then(function (pwMeta) {
      var nowIso = new Date().toISOString();
      var profiles = readProfiles();
      var idx = profiles.findIndex(function (p) { return p && String(p.email || "").toLowerCase() === email; });
      var publicProfile = {
        id: idx >= 0 && profiles[idx].id ? profiles[idx].id : "local-" + Date.now().toString(36),
        fullName: fullName,
        username: makeUsername(fullName),
        email: email,
        recoveryEmail: String(input.recoveryEmail || "").trim().toLowerCase(),
        phone: String(input.phone || "").trim(),
        whatsapp: String(input.whatsapp || input.phone || "").trim(),
        sameWhatsapp: Boolean(input.sameWhatsapp),
        birthDateIso: String(input.birthDateIso || "").trim(),
        age: Number(input.age || 0),
        gender: String(input.gender || "").trim(),
        telegram: String(input.telegram || "").trim(),
        city: String(input.city || "Comunidade Global").trim(),
        profileMode: String(input.profileMode || "human").trim(),
        termos_aceitos: true,
        versao_termos: String(input.versao_termos || LEGAL_VERSION),
        data_aceite_utc: String(input.data_aceite_utc || nowIso),
        createdAt: idx >= 0 && profiles[idx].createdAt ? profiles[idx].createdAt : nowIso,
        updatedAt: nowIso,
        source: "localStorage"
      };
      var storedRecord = Object.assign({}, publicProfile, pwMeta || {});
      if (idx >= 0) profiles[idx] = storedRecord; else profiles.push(storedRecord);
      try {
        window.localStorage.setItem(PROFILES_KEY, JSON.stringify(profiles));
        window.localStorage.setItem(CURRENT_KEY, JSON.stringify(publicProfile));
      } catch (_e) {
        return { ok: false, error: "Não foi possível gravar no localStorage (espaço insuficiente ou bloqueado)." };
      }
      return { ok: true, profile: publicProfile, updated: idx >= 0, totalProfiles: profiles.length };
    });
  }

  function applyToSphere(profile) {
    var api = window.SousaSphereAPI;
    if (!api || !api.state || !api.state.activeUser || !profile) return;
    var u = api.state.activeUser;
    u.name = profile.fullName;
    u.fullName = profile.fullName;
    u.username = profile.username;
    u.city = profile.city;
    u.role = "Membro · " + profile.city;
    u.profileMode = profile.profileMode;
    u.termos_aceitos = true;
    u.versao_termos = u.termos_versao = profile.versao_termos;
    u.data_aceite_utc = u.termos_aceito_em = profile.data_aceite_utc;
    u.verifiedChannel = "local";
    if (typeof api.persistState === "function") api.persistState();
    if (typeof api.syncProfileUi === "function") api.syncProfileUi();
    if (typeof api.showToast === "function") api.showToast("Cadastro salvo localmente com sucesso!");
    document.dispatchEvent(new CustomEvent("sousa:profile-updated"));
    document.dispatchEvent(new CustomEvent("sousa:signup-completed"));
  }

  function handleFallback(payload, fb, btn) {
    saveProfile(payload).then(function (saved) {
      if (!saved || !saved.ok) {
        if (fb) { fb.className = "sc-alert is-error"; fb.textContent = (saved && saved.error) || "Erro ao salvar cadastro local."; }
      } else {
        if (fb) { fb.className = "sc-alert is-ok"; fb.textContent = "Cadastro salvo localmente com sucesso (" + saved.profile.username + ") em " + PROFILES_KEY + " e " + CURRENT_KEY + "!"; }
        applyToSphere(saved.profile);
      }
      if (btn) btn.disabled = false;
    });
  }

  window.SousaSignupLocalStore = {
    PROFILES_KEY: PROFILES_KEY,
    CURRENT_KEY: CURRENT_KEY,
    saveProfile: saveProfile,
    applyToSphere: applyToSphere,
    handleFallback: handleFallback,
    readProfiles: readProfiles
  };
})();
