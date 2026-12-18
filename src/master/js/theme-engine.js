(function () {
  "use strict";

  var THEME_KEY = "sousa_sphere_theme_v1";
  var LANG_KEY = "sousa_sphere_lang_v1";

  var I18N_DICT = {
    "pt-BR": {
      nav_home: "Início", nav_profile: "Perfil", nav_pages: "Páginas", nav_saved: "Salvos",
      nav_stories: "Histórias (24h)", nav_messenger: "Sousa Messenger", nav_communities: "Comunidades",
      nav_ads: "SOUSA Sphere Ads", nav_settings: "Configurações", nav_signup: "Cadastro 13+",
      btn_edit_profile: "Editar Perfil & Bio", btn_publish: "Publicar",
      composer_placeholder: "O que você quer compartilhar com o mundo hoje?",
      composer_placeholder_named: "O que você quer compartilhar com o mundo hoje, {name}?",
      greeting_kicker: "SOUSA Sphere · Praça digital e conhecimento verificado",
      greeting_cta_onb: "Personalizar em 3 passos",
      sync_whatsapp: "Sincronizar contatos do WhatsApp", sync_facebook: "Sincronizar contatos do Facebook",
      sync_tiktok: "Sincronizar contatos do TikTok", sync_kwai: "Sincronizar contatos do Kwai",
      ads_kicker: "SOUSA SPHERE ADS & PATROCINADORES · SOUSASPHERE.COM",
      ads_headline: "Sua marca no centro de conversas reais, com transparência absoluta, ROI claro e alcance orgânico real.",
      ads_sub: "Anuncie na SOUSA Sphere: ambiente institucional de alta confiança com Brand Safety nativo, selo de transparência de IA e métricas auditáveis.",
      ads_cta_primary: "Solicitar Mídia Kit e Proposta", ads_cta_secondary: "Simular Formato Ideal",
      footer_terms: "Termos de Uso (PF e PJ)", footer_privacy: "Política de Privacidade (LGPD/GDPR)",
      footer_security: "Política de Segurança", footer_dmca: "Canal DMCA (Direitos Autorais)",
      legal_center_title: "Central Legal, Privacidade e Segurança — SOUSA Sphere",
      legal_tab_terms: "1. Termos de Uso (PF e PJ)", legal_tab_privacy: "2. Política de Privacidade (LGPD/GDPR)",
      legal_tab_security: "3. Política de Segurança",
      legal_accept_btn: "Li e aceito Termos, Privacidade e Segurança", legal_close_btn: "Fechar",
      signup_terms_label: "Li e concordo com os Termos de Uso e a Política de Privacidade da SOUSA Sphere, autorizando o armazenamento e o processamento seguro dos meus dados em infraestrutura de nuvem nos Estados Unidos, em conformidade com a LGPD.",
      signup_recovery_label: "E-mail de recuperação redundante (obrigatório · SMS desativado)",
      theme_light: "Claro Soberano", theme_dark: "Noturno Cosmos",
      hello_m: "Bom dia", hello_a: "Boa tarde", hello_e: "Boa noite",
      welcome: "Bem-vindo à SOUSA Sphere."
    },
    en: {
      nav_home: "Home", nav_profile: "Profile", nav_pages: "Pages", nav_saved: "Saved",
      nav_stories: "Stories (24h)", nav_messenger: "Sousa Messenger", nav_communities: "Communities",
      nav_ads: "SOUSA Sphere Ads", nav_settings: "Settings", nav_signup: "Sign Up 13+",
      btn_edit_profile: "Edit Profile & Bio", btn_publish: "Publish",
      composer_placeholder: "What do you want to share with the world today?",
      composer_placeholder_named: "What do you want to share with the world today, {name}?",
      greeting_kicker: "SOUSA Sphere · Digital plaza & verified knowledge",
      greeting_cta_onb: "Customize in 3 steps",
      sync_whatsapp: "Sync WhatsApp contacts", sync_facebook: "Sync Facebook contacts",
      sync_tiktok: "Sync TikTok contacts", sync_kwai: "Sync Kwai contacts",
      ads_kicker: "SOUSA SPHERE ADS & SPONSORS · SOUSASPHERE.COM",
      ads_headline: "Your brand at the center of real conversations, with total transparency, clear ROI, and genuine organic reach.",
      ads_sub: "Advertise on SOUSA Sphere: native Brand Safety, AI transparency seal, auditable metrics, and direct access to engaged communities.",
      ads_cta_primary: "Request Media Kit & Proposal", ads_cta_secondary: "Simulate Ideal Format",
      footer_terms: "Terms of Use (Individual & Business)", footer_privacy: "Privacy Policy (LGPD/GDPR)",
      footer_security: "Security Policy", footer_dmca: "DMCA Copyright Channel",
      legal_center_title: "Legal, Privacy & Security Center — SOUSA Sphere",
      legal_tab_terms: "1. Terms of Use (PF & PJ)", legal_tab_privacy: "2. Privacy Policy (LGPD/GDPR)",
      legal_tab_security: "3. Security Policy",
      legal_accept_btn: "I accept Terms, Privacy & Security", legal_close_btn: "Close",
      signup_terms_label: "I have read and agree to the Terms of Use and Privacy Policy of SOUSA Sphere, authorizing the secure storage and processing of my data on cloud infrastructure in the United States, in compliance with LGPD.",
      signup_recovery_label: "Redundant Recovery Email (mandatory · SMS disabled)",
      theme_light: "Sovereign Light", theme_dark: "Night Cosmos",
      hello_m: "Good morning", hello_a: "Good afternoon", hello_e: "Good evening",
      welcome: "Welcome to SOUSA Sphere."
    },
    es: {
      nav_home: "Inicio", nav_profile: "Perfil", nav_pages: "Páginas", nav_saved: "Guardados",
      nav_stories: "Historias (24h)", nav_messenger: "Sousa Messenger", nav_communities: "Comunidades",
      nav_ads: "SOUSA Sphere Ads", nav_settings: "Configuración", nav_signup: "Registro 13+",
      btn_edit_profile: "Editar Perfil y Bio", btn_publish: "Publicar",
      composer_placeholder: "¿Qué quieres compartir con el mundo hoy?",
      composer_placeholder_named: "¿Qué quieres compartir con el mundo hoy, {name}?",
      greeting_kicker: "SOUSA Sphere · Plaza digital y conocimiento verificado",
      greeting_cta_onb: "Personalizar en 3 pasos",
      sync_whatsapp: "Sincronizar contactos de WhatsApp", sync_facebook: "Sincronizar contactos de Facebook",
      sync_tiktok: "Sincronizar contactos de TikTok", sync_kwai: "Sincronizar contactos de Kwai",
      ads_kicker: "SOUSA SPHERE ADS Y PATROCINADORES · SOUSASPHERE.COM",
      ads_headline: "Tu marca en el centro de conversaciones reales, con transparencia absoluta y alcance orgánico real.",
      ads_sub: "Anuncia en SOUSA SPHERE: Brand Safety nativo, sello de transparencia de IA y telemetría en tiempo real.",
      ads_cta_primary: "Solicitar Media Kit", ads_cta_secondary: "Simular Formato Ideal",
      footer_terms: "Términos de Uso (PF y PJ)", footer_privacy: "Política de Privacidad (LGPD/GDPR)",
      footer_security: "Política de Seguridad", footer_dmca: "Canal DMCA (Derechos de Autor)",
      legal_center_title: "Central Legal, Privacidad y Seguridad — SOUSA SPHERE",
      legal_tab_terms: "1. Términos de Uso (PF y PJ)", legal_tab_privacy: "2. Política de Privacidad (LGPD/GDPR)",
      legal_tab_security: "3. Política de Seguridad",
      legal_accept_btn: "Acepto Términos, Privacidad y Seguridad", legal_close_btn: "Cerrar",
      signup_terms_label: "He leído y acepto los Términos de Uso y la Política de Privacidad de SOUSA Sphere, autorizando el almacenamiento y procesamiento seguro de mis datos en infraestructura en la nube en Estados Unidos, conforme a la LGPD.",
      signup_recovery_label: "Correo de recuperación redundante (obligatorio · SMS desactivado)",
      theme_light: "Claro Soberano", theme_dark: "Nocturno Cosmos",
      hello_m: "Buenos días", hello_a: "Buenas tardes", hello_e: "Buenas noches",
      welcome: "Bienvenido a SOUSA SPHERE."
    },
    fr: {
      nav_home: "Accueil", nav_profile: "Profil", nav_pages: "Pages", nav_saved: "Enregistrés",
      nav_stories: "Stories (24h)", nav_messenger: "Sousa Messenger", nav_communities: "Communautés",
      nav_ads: "SOUSA Sphere Ads", nav_settings: "Paramètres", nav_signup: "Inscription 13+",
      btn_edit_profile: "Modifier Profil & Bio", btn_publish: "Publier",
      composer_placeholder: "Que voulez-vous partager avec le monde aujourd'hui ?",
      composer_placeholder_named: "Que voulez-vous partager avec le monde aujourd'hui, {name} ?",
      greeting_kicker: "SOUSA Sphere · Place numérique et savoir vérifié",
      greeting_cta_onb: "Personnaliser en 3 étapes",
      sync_whatsapp: "Synchroniser contacts WhatsApp", sync_facebook: "Synchroniser contacts Facebook",
      sync_tiktok: "Synchroniser contacts TikTok", sync_kwai: "Synchroniser contacts Kwai",
      ads_kicker: "SOUSA SPHERE ADS & SPONSORS · SOUSASPHERE.COM",
      ads_headline: "Votre marque au cœur de vraies conversations, avec transparence totale et portée organique réelle.",
      ads_sub: "Annoncez sur SOUSA SPHERE : Brand Safety natif, sceau de transparence IA et télémétrie en temps réel.",
      ads_cta_primary: "Demander le Media Kit", ads_cta_secondary: "Simuler un Format",
      footer_terms: "Conditions d'Utilisation (PF/PJ)", footer_privacy: "Politique de Confidentialité (LGPD/RGPD)",
      footer_security: "Politique de Sécurité",
      legal_center_title: "Centre Juridique, Confidentialité et Sécurité — SOUSA SPHERE",
      legal_tab_terms: "1. Conditions d'Utilisation", legal_tab_privacy: "2. Confidentialité (LGPD/RGPD)",
      legal_tab_security: "3. Politique de Sécurité",
      legal_accept_btn: "J'accepte Conditions, Confidentialité et Sécurité", legal_close_btn: "Fermer",
      signup_terms_label: "J'ai lu et j'accepte expressément les Conditions d'Utilisation, la Politique de Confidentialité (LGPD/RGPD) et la Politique de Sécurité de SOUSA SPHERE, et je confirme avoir 13 ans ou plus.",
      signup_recovery_label: "E-mail de récupération redondant (obligatoire · SMS désactivé)",
      theme_light: "Clair Souverain", theme_dark: "Nuit Cosmos",
      hello_m: "Bonjour", hello_a: "Bon après-midi", hello_e: "Bonsoir",
      welcome: "Bienvenue sur SOUSA SPHERE."
    },
    de: {
      nav_home: "Startseite", nav_profile: "Profil", nav_pages: "Seiten", nav_saved: "Gespeichert",
      nav_stories: "Stories (24h)", nav_messenger: "Sousa Messenger", nav_communities: "Communities",
      nav_ads: "SOUSA Sphere Ads", nav_settings: "Einstellungen", nav_signup: "Registrieren 13+",
      btn_edit_profile: "Profil & Bio bearbeiten", btn_publish: "Veröffentlichen",
      composer_placeholder: "Was möchten Sie heute mit der Welt teilen?",
      composer_placeholder_named: "Was möchten Sie heute mit der Welt teilen, {name}?",
      greeting_kicker: "SOUSA Sphere · Digitaler Platz & geprüftes Wissen",
      greeting_cta_onb: "In 3 Schritten anpassen",
      sync_whatsapp: "WhatsApp-Kontakte synchronisieren", sync_facebook: "Facebook-Kontakte synchronisieren",
      sync_tiktok: "TikTok-Kontakte synchronisieren", sync_kwai: "Kwai-Kontakte synchronisieren",
      ads_kicker: "SOUSA SPHERE ADS & SPONSOREN · SOUSASPHERE.COM",
      ads_headline: "Ihre Marke im Zentrum echter Gespräche mit voller Transparenz und organischer Reichweite.",
      ads_sub: "Werben auf SOUSA SPHERE: Natives Brand Safety, KI-Transparenzsiegel und Echtzeit-Telemetrie.",
      ads_cta_primary: "Media Kit anfordern", ads_cta_secondary: "Format simulieren",
      footer_terms: "Nutzungsbedingungen (Privat & Geschäft)", footer_privacy: "Datenschutz (LGPD/DSGVO)",
      footer_security: "Sicherheitsrichtlinie",
      legal_center_title: "Rechts-, Datenschutz- & Sicherheitszentrum — SOUSA SPHERE",
      legal_tab_terms: "1. Nutzungsbedingungen", legal_tab_privacy: "2. Datenschutz (LGPD/DSGVO)",
      legal_tab_security: "3. Sicherheitsrichtlinie",
      legal_accept_btn: "Bedingungen, Datenschutz & Sicherheit akzeptieren", legal_close_btn: "Schließen",
      signup_terms_label: "Ich akzeptiere die Nutzungsbedingungen, die Datenschutzrichtlinie (LGPD/DSGVO) und die Sicherheitsrichtlinie von SOUSA SPHERE und bestätige, mindestens 13 Jahre alt zu sein.",
      signup_recovery_label: "Redundante Wiederherstellungs-E-Mail (Pflicht · SMS deaktiviert)",
      theme_light: "Souverän Hell", theme_dark: "Kosmos Nacht",
      hello_m: "Guten Morgen", hello_a: "Guten Tag", hello_e: "Guten Abend",
      welcome: "Willkommen bei SOUSA SPHERE."
    },
    ja: {
      nav_home: "ホーム", nav_profile: "プロフィール", nav_pages: "ページ", nav_saved: "保存済み",
      nav_stories: "ストーリー (24h)", nav_messenger: "Sousa Messenger", nav_communities: "コミュニティ",
      nav_ads: "SOUSA Sphere Ads", nav_settings: "設定", nav_signup: "13歳以上登録",
      btn_edit_profile: "プロフィール編集", btn_publish: "投稿",
      composer_placeholder: "今日は世界に何を共有したいですか？",
      composer_placeholder_named: "{name}さん、今日は世界に何を共有したいですか？",
      greeting_kicker: "SOUSA Sphere · デジタル広場と検証済み知識",
      greeting_cta_onb: "3ステップで設定",
      sync_whatsapp: "WhatsApp連絡先を同期", sync_facebook: "Facebook連絡先を同期",
      sync_tiktok: "TikTok連絡先を同期", sync_kwai: "Kwai連絡先を同期",
      ads_kicker: "SOUSA SPHERE ADS & スポンサー · SOUSASPHERE.COM",
      ads_headline: "完全な透明性と本物のリーチで、ブランドの対話を中心へ。",
      ads_sub: "SOUSA SPHERE広告：ネイティブなブランド安全性、AI透明性シール、リアルタイム計測。",
      ads_cta_primary: "メディアキット請求", ads_cta_secondary: "形式をシミュレート",
      footer_terms: "利用規約（個人・法人）", footer_privacy: "プライバシーポリシー (LGPD/GDPR)",
      footer_security: "セキュリティポリシー",
      legal_center_title: "法務・プライバシー・セキュリティセンター — SOUSA SPHERE",
      legal_tab_terms: "1. 利用規約（個人・法人）", legal_tab_privacy: "2. プライバシー (LGPD/GDPR)",
      legal_tab_security: "3. セキュリティポリシー",
      legal_accept_btn: "規約・プライバシー・セキュリティに同意", legal_close_btn: "閉じる",
      signup_terms_label: "SOUSA SPHEREの利用規約、プライバシーポリシー（LGPD/GDPR）、セキュリティポリシーに同意し、満13歳以上であることを確認します。",
      signup_recovery_label: "予備リカバリ用メール（必須・SMS無効）",
      theme_light: "ライトモード", theme_dark: "コスモスダーク",
      hello_m: "おはようございます", hello_a: "こんにちは", hello_e: "こんばんは",
      welcome: "SOUSA SPHEREへようこそ。"
    },
    zh: {
      nav_home: "首页", nav_profile: "个人资料", nav_pages: "主页", nav_saved: "已保存",
      nav_stories: "动态 (24h)", nav_messenger: "Sousa Messenger", nav_communities: "社区",
      nav_ads: "SOUSA Sphere Ads", nav_settings: "设置", nav_signup: "13+ 注册",
      btn_edit_profile: "编辑资料与简介", btn_publish: "发布",
      composer_placeholder: "今天想和世界分享什么？",
      composer_placeholder_named: "{name}，今天想和世界分享什么？",
      greeting_kicker: "SOUSA Sphere · 数字广场与权威知识",
      greeting_cta_onb: "3步快速定制",
      sync_whatsapp: "同步 WhatsApp 联系人", sync_facebook: "同步 Facebook 联系人",
      sync_tiktok: "同步 TikTok 联系人", sync_kwai: "同步 Kwai 联系人",
      ads_kicker: "SOUSA SPHERE ADS 广告与赞助 · SOUSASPHERE.COM",
      ads_headline: "让您的品牌置身真实对话核心，兼具绝对透明与自然触达。",
      ads_sub: "在 SOUSA SPHERE 投放广告：原生品牌安全、AI透明标识与实时数据遥测。",
      ads_cta_primary: "获取媒体方案", ads_cta_secondary: "模拟广告形式",
      footer_terms: "使用条款（个人与企业）", footer_privacy: "隐私政策 (LGPD/GDPR)",
      footer_security: "安全政策",
      legal_center_title: "法律、隐私与安全中心 — SOUSA SPHERE",
      legal_tab_terms: "1. 使用条款（个人/企业）", legal_tab_privacy: "2. 隐私政策 (LGPD/GDPR)",
      legal_tab_security: "3. 安全政策",
      legal_accept_btn: "我同意条款、隐私与安全政策", legal_close_btn: "关闭",
      signup_terms_label: "我已阅读并明确同意 SOUSA SPHERE 的使用条款、隐私政策（LGPD/GDPR）及安全政策，并确认本人已满 13 周岁。",
      signup_recovery_label: "冗余恢复邮箱（必填 · 已停用短信验证）",
      theme_light: "尊享浅色", theme_dark: "宇宙深色",
      hello_m: "早上好", hello_a: "下午好", hello_e: "晚上好",
      welcome: "欢迎来到 SOUSA SPHERE。"
    }
  };

  function getSaved(key, fallback) {
    try { return window.localStorage.getItem(key) || fallback; } catch (_e) { return fallback; }
  }
  function setSaved(key, val) {
    try { window.localStorage.setItem(key, val); } catch (_e) { /* noop */ }
  }
  function detectInitialLanguage() {
    var stored = getSaved(LANG_KEY, "");
    if (stored && I18N_DICT[stored]) return stored;
    var nav = String((navigator.languages && navigator.languages[0]) || navigator.language || "pt-BR").toLowerCase();
    var map = [["pt", "pt-BR"], ["es", "es"], ["fr", "fr"], ["de", "de"], ["ja", "ja"], ["zh", "zh"], ["en", "en"]];
    for (var i = 0; i < map.length; i++) if (nav.indexOf(map[i][0]) === 0) return map[i][1];
    return "pt-BR";
  }
  function getGreetingPrefix(lang) {
    var dict = I18N_DICT[lang] || I18N_DICT["pt-BR"], h = new Date().getHours();
    return h < 12 ? dict.hello_m : (h < 18 ? dict.hello_a : dict.hello_e);
  }
  function applyTheme(theme) {
    var mode = theme === "dark" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", mode);
    setSaved(THEME_KEY, mode);
    var dict = I18N_DICT[getSaved(LANG_KEY, "pt-BR")] || I18N_DICT["pt-BR"];
    var label = mode === "dark" ? dict.theme_dark : dict.theme_light;
    ["btnThemeToggle", "btnSettingsThemeToggle"].forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      var lbl = el.querySelector(".sc-theme-label");
      if (lbl) lbl.textContent = label;
      else el.textContent = label;
      el.setAttribute("aria-pressed", String(mode === "dark"));
    });
  }

  function resolveSessionFirstName() {
    var isGuest = Boolean(window.SousaGuestAccount && window.SousaGuestAccount.isGuestMode());
    if (!isGuest) {
      try { isGuest = document.documentElement.getAttribute("data-guest-mode") === "true" || window.localStorage.getItem("sousa_sphere_guest_mode_v1") === "1"; } catch (_e) {}
    }
    if (isGuest) return "";
    var api = window.SousaSphereAPI;
    var u = api && api.state && api.state.activeUser;
    var raw = u ? String(u.fullName || u.name || "").trim() : "";
    if (!raw || /^(?:visitante|convidado)$/i.test(raw)) return "";
    return raw.split(/\s+/)[0] || "";
  }

  var VISITOR_NAMES = { "pt-BR": "Visitante", en: "Visitor", es: "Visitante", fr: "Visiteur", de: "Gast", ja: "ゲスト", zh: "访客" };

  function updateGreeting() {
    var lang = getSaved(LANG_KEY, "pt-BR");
    var dict = I18N_DICT[lang] || I18N_DICT["pt-BR"];
    var firstName = resolveSessionFirstName();
    var greetingText = getGreetingPrefix(lang) + ", " + (firstName || VISITOR_NAMES[lang] || "Visitante");
    var titleEl = document.getElementById("greetingDynamicTitle");
    if (titleEl) titleEl.textContent = greetingText;
    var onbGreeting = document.getElementById("onbGreetingHeadline");
    if (onbGreeting) onbGreeting.textContent = greetingText + "! " + dict.welcome;
    var prompt = (firstName && dict.composer_placeholder_named) ? dict.composer_placeholder_named.replace("{name}", firstName) : dict.composer_placeholder;
    var composer = document.getElementById("postContentInput");
    if (composer && prompt) { composer.placeholder = prompt; composer.setAttribute("aria-label", prompt); }
    var triggerTxt = document.getElementById("composerTriggerText");
    if (triggerTxt && prompt) triggerTxt.textContent = prompt;
    if (window.SousaUxShell && typeof window.SousaUxShell.syncComposerTrigger === "function") {
      window.SousaUxShell.syncComposerTrigger();
    }
    var topPub = document.getElementById("btnTopPublish");
    if (topPub && prompt) { topPub.setAttribute("title", prompt); topPub.setAttribute("aria-label", prompt); }
  }

  function applyLanguage(lang) {
    var code = I18N_DICT[lang] ? lang : "pt-BR";
    var dict = I18N_DICT[code];
    document.documentElement.lang = code;
    setSaved(LANG_KEY, code);

    document.querySelectorAll("[data-i18n]").forEach(function (el) {
      var key = el.getAttribute("data-i18n");
      if (key && dict[key]) el.textContent = dict[key];
    });

    ["langSwitcher", "settingsLangSelect"].forEach(function (id) {
      var sel = document.getElementById(id);
      if (sel && sel.value !== code) sel.value = code;
    });

    applyTheme(getSaved(THEME_KEY, "light"));
    updateGreeting();
  }

  function initThemeEngine() {
    applyTheme(getSaved(THEME_KEY, "light"));
    applyLanguage(detectInitialLanguage());
    ["btnThemeToggle", "btnSettingsThemeToggle", "btnTopThemeToggle"].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.addEventListener("click", function () {
        var next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
        applyTheme(next);
        if (window.SousaSphereAPI) window.SousaSphereAPI.showToast(next === "dark" ? "Modo Noturno Cosmos ativado." : "Modo Claro Soberano ativado.");
      });
    });
    ["langSwitcher", "settingsLangSelect"].forEach(function (id) {
      var sel = document.getElementById(id);
      if (sel) sel.addEventListener("change", function () {
        applyLanguage(sel.value);
        if (window.SousaSphereAPI) window.SousaSphereAPI.showToast("Idioma atualizado: " + sel.value);
      });
    });
    document.addEventListener("sousa:profile-updated", updateGreeting);
    document.addEventListener("sousa:auth-synced", updateGreeting);
    document.addEventListener("sousa:signup-completed", updateGreeting);
    window.I18N_DICT = I18N_DICT;
    window.SousaThemeEngine = { I18N_DICT: I18N_DICT, applyTheme: applyTheme, applyLanguage: applyLanguage, updateGreeting: updateGreeting };
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initThemeEngine);
  else initThemeEngine();
})();
