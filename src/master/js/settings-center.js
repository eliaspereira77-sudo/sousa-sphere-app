/* SOUSA Sphere — Central de Configurações Refinada (SSOT · Regra 0800 · <= 350 linhas) */
(function () {
  "use strict";

  var PREFS_KEY = "sousa_sphere_prefs_v1";
  var DEFAULT_PREFS = {
    density: "comfortable",
    highContrast: false,
    reducedMotion: false,
    dmPolicy: "everyone",
    profileVisibility: "public",
    showOnlineStatus: true,
    readReceipts: true,
    notifInteractions: true,
    notifMessenger: true,
    notifBirthdays: true,
    iaResponseStyle: "proportional"
  };

  var ALLOWED_ENUMS = {
    density: ["comfortable", "compact"],
    dmPolicy: ["everyone", "connections", "none"],
    profileVisibility: ["public", "connections", "private"],
    iaResponseStyle: ["proportional", "ultraconcise"]
  };

  function sanitizePref(key, value) {
    if (typeof value !== typeof DEFAULT_PREFS[key]) return DEFAULT_PREFS[key];
    if (ALLOWED_ENUMS[key]) {
      return ALLOWED_ENUMS[key].indexOf(value) >= 0 ? value : DEFAULT_PREFS[key];
    }
    return value;
  }

  function loadPrefs() {
    var out = Object.assign({}, DEFAULT_PREFS);
    try {
      var raw = window.localStorage.getItem(PREFS_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          Object.keys(DEFAULT_PREFS).forEach(function (k) {
            out[k] = sanitizePref(k, parsed[k]);
          });
        }
      }
    } catch (_e) {
      // Fallback seguro aos padrões
    }
    return out;
  }

  function savePrefs(prefs) {
    try {
      window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch (_e) {
      // noop
    }
  }

  function applyPrefsToDom(prefs) {
    var root = document.documentElement;
    root.setAttribute("data-density", prefs.density === "compact" ? "compact" : "comfortable");
    root.setAttribute("data-high-contrast", prefs.highContrast ? "true" : "false");
    root.setAttribute("data-reduced-motion", prefs.reducedMotion ? "true" : "false");
    root.setAttribute("data-ia-style", prefs.iaResponseStyle === "ultraconcise" ? "ultraconcise" : "proportional");
  }

  function flashSavedStatus(msg) {
    var badge = document.getElementById("settingsSaveStatus");
    if (!badge) return;
    badge.textContent = msg || "Preferências salvas";
    window.clearTimeout(flashSavedStatus._timer);
    flashSavedStatus._timer = window.setTimeout(function () {
      badge.textContent = "Salvo automaticamente";
    }, 2200);
  }

  function syncThemeSegment() {
    var isDark = document.documentElement.getAttribute("data-theme") === "dark";
    var btnLight = document.getElementById("btnSettingsThemeLight");
    var btnDark = document.getElementById("btnSettingsThemeDark");
    if (btnLight) {
      btnLight.classList.toggle("is-selected", !isDark);
      btnLight.setAttribute("aria-pressed", String(!isDark));
    }
    if (btnDark) {
      btnDark.classList.toggle("is-selected", isDark);
      btnDark.setAttribute("aria-pressed", String(isDark));
    }
  }

  function syncDensitySegment(density) {
    var btnComf = document.getElementById("btnDensityComfortable");
    var btnComp = document.getElementById("btnDensityCompact");
    var isCompact = density === "compact";
    if (btnComf) {
      btnComf.classList.toggle("is-selected", !isCompact);
      btnComf.setAttribute("aria-pressed", String(!isCompact));
    }
    if (btnComp) {
      btnComp.classList.toggle("is-selected", isCompact);
      btnComp.setAttribute("aria-pressed", String(isCompact));
    }
  }

  function switchSettingsTab(tabKey) {
    var tabs = document.querySelectorAll(".sc-settings-tab[data-settings-tab]");
    var panels = document.querySelectorAll(".sc-settings-panel[data-settings-panel]");
    tabs.forEach(function (tab) {
      var active = tab.getAttribute("data-settings-tab") === tabKey;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-selected", String(active));
    });
    panels.forEach(function (panel) {
      var active = panel.getAttribute("data-settings-panel") === tabKey;
      panel.classList.toggle("is-active", active);
      panel.hidden = !active;
    });
  }

  function updateBrowserNotifLabel() {
    var btn = document.getElementById("btnSettingsBrowserNotif");
    var hint = document.getElementById("settingsBrowserNotifStatus");
    if (!btn || !hint) return;
    if (typeof window.Notification !== "function") {
      hint.textContent = "Este navegador não suporta notificações nativas.";
      btn.disabled = true;
      return;
    }
    var perm = window.Notification.permission;
    if (perm === "granted") {
      hint.textContent = "Permissão concedida no navegador.";
      btn.textContent = "Alertas ativos";
      btn.disabled = true;
    } else if (perm === "denied") {
      hint.textContent = "Bloqueado nas configurações do navegador.";
      btn.textContent = "Bloqueado";
      btn.disabled = true;
    } else {
      hint.textContent = "Opcional: ative alertas nativos sem uso de SMS.";
      btn.textContent = "Ativar alertas do navegador";
      btn.disabled = false;
    }
  }

  function hydrateControls(prefs) {
    var bindCheck = function (id, key) {
      var el = document.getElementById(id);
      if (el) el.checked = Boolean(prefs[key]);
    };
    var bindSelect = function (id, key) {
      var el = document.getElementById(id);
      if (el) el.value = String(prefs[key]);
    };

    bindCheck("prefHighContrast", "highContrast");
    bindCheck("prefReducedMotion", "reducedMotion");
    bindCheck("prefShowOnline", "showOnlineStatus");
    bindCheck("prefReadReceipts", "readReceipts");
    bindCheck("prefNotifInteractions", "notifInteractions");
    bindCheck("prefNotifMessenger", "notifMessenger");
    bindCheck("prefNotifBirthdays", "notifBirthdays");

    bindSelect("prefDmPolicy", "dmPolicy");
    bindSelect("prefProfileVisibility", "profileVisibility");
    bindSelect("prefIaStyle", "iaResponseStyle");

    syncDensitySegment(prefs.density);
    syncThemeSegment();
    updateBrowserNotifLabel();
  }

  function initSettingsCenter() {
    var prefs = loadPrefs();
    applyPrefsToDom(prefs);

    function setPref(key, value) {
      if (!Object.prototype.hasOwnProperty.call(DEFAULT_PREFS, key)) return;
      prefs[key] = sanitizePref(key, value);
      savePrefs(prefs);
      applyPrefsToDom(prefs);
      flashSavedStatus("Alteração salva");
      document.dispatchEvent(new CustomEvent("sousa:prefs-updated", { detail: Object.assign({}, prefs) }));
    }

    document.querySelectorAll(".sc-settings-tab[data-settings-tab]").forEach(function (tab) {
      tab.addEventListener("click", function () {
        var key = tab.getAttribute("data-settings-tab");
        if (key) switchSettingsTab(key);
      });
    });

    var btnLight = document.getElementById("btnSettingsThemeLight");
    var btnDark = document.getElementById("btnSettingsThemeDark");
    if (btnLight) {
      btnLight.addEventListener("click", function () {
        if (window.SousaThemeEngine) window.SousaThemeEngine.applyTheme("light");
        syncThemeSegment();
        flashSavedStatus("Tema Claro Soberano ativo");
      });
    }
    if (btnDark) {
      btnDark.addEventListener("click", function () {
        if (window.SousaThemeEngine) window.SousaThemeEngine.applyTheme("dark");
        syncThemeSegment();
        flashSavedStatus("Tema Noturno Cosmos ativo");
      });
    }

    var btnComf = document.getElementById("btnDensityComfortable");
    var btnComp = document.getElementById("btnDensityCompact");
    if (btnComf) {
      btnComf.addEventListener("click", function () {
        setPref("density", "comfortable");
        syncDensitySegment("comfortable");
      });
    }
    if (btnComp) {
      btnComp.addEventListener("click", function () {
        setPref("density", "compact");
        syncDensitySegment("compact");
      });
    }

    var checkboxMap = [
      ["prefHighContrast", "highContrast"],
      ["prefReducedMotion", "reducedMotion"],
      ["prefShowOnline", "showOnlineStatus"],
      ["prefReadReceipts", "readReceipts"],
      ["prefNotifInteractions", "notifInteractions"],
      ["prefNotifMessenger", "notifMessenger"],
      ["prefNotifBirthdays", "notifBirthdays"]
    ];
    checkboxMap.forEach(function (pair) {
      var el = document.getElementById(pair[0]);
      if (el) {
        el.addEventListener("change", function () {
          setPref(pair[1], Boolean(el.checked));
        });
      }
    });

    var selectMap = [
      ["prefDmPolicy", "dmPolicy"],
      ["prefProfileVisibility", "profileVisibility"],
      ["prefIaStyle", "iaResponseStyle"]
    ];
    selectMap.forEach(function (pair) {
      var el = document.getElementById(pair[0]);
      if (el) {
        el.addEventListener("change", function () {
          setPref(pair[1], el.value);
        });
      }
    });

    var btnBrowserNotif = document.getElementById("btnSettingsBrowserNotif");
    if (btnBrowserNotif) {
      btnBrowserNotif.addEventListener("click", function () {
        if (typeof window.Notification !== "function") return;
        window.Notification.requestPermission().then(function () {
          updateBrowserNotifLabel();
          flashSavedStatus("Permissão atualizada");
        });
      });
    }

    var btnResetAsk = document.getElementById("btnSettingsResetPrefs");
    var resetBox = document.getElementById("settingsResetConfirmBox");
    var btnResetConfirm = document.getElementById("btnSettingsResetConfirm");
    var btnResetCancel = document.getElementById("btnSettingsResetCancel");

    if (btnResetAsk && resetBox) {
      btnResetAsk.addEventListener("click", function () {
        resetBox.classList.add("is-open");
      });
    }
    if (btnResetCancel && resetBox) {
      btnResetCancel.addEventListener("click", function () {
        resetBox.classList.remove("is-open");
      });
    }
    if (btnResetConfirm && resetBox) {
      btnResetConfirm.addEventListener("click", function () {
        prefs = Object.assign({}, DEFAULT_PREFS);
        savePrefs(prefs);
        applyPrefsToDom(prefs);
        if (window.SousaThemeEngine) {
          window.SousaThemeEngine.applyTheme("light");
          window.SousaThemeEngine.applyLanguage("pt-BR");
        }
        hydrateControls(prefs);
        resetBox.classList.remove("is-open");
        flashSavedStatus("Padrões restaurados");
        if (window.SousaSphereAPI && typeof window.SousaSphereAPI.showToast === "function") {
          window.SousaSphereAPI.showToast("Preferências restauradas ao padrão Claro Soberano.");
        }
      });
    }

    ["btnThemeToggle", "btnSettingsThemeToggle", "btnTopThemeToggle"].forEach(function (id) {
      var btn = document.getElementById(id);
      if (btn) btn.addEventListener("click", function () { window.setTimeout(syncThemeSegment, 20); });
    });

    window.addEventListener("storage", function (ev) {
      if (ev.key === PREFS_KEY) {
        prefs = loadPrefs();
        applyPrefsToDom(prefs);
        hydrateControls(prefs);
      }
    });

    hydrateControls(prefs);
    switchSettingsTab("geral");

    window.SousaSettingsCenter = {
      getPrefs: function () { return Object.assign({}, prefs); },
      setPref: setPref,
      switchTab: switchSettingsTab
    };
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initSettingsCenter);
  } else {
    initSettingsCenter();
  }
})();
