(function () {
  "use strict";

  var LANG_NOTICE_BY_CODE = {
    en: "Official governing legal text is published in Brazilian Portuguese (PT-BR), with full U.S. Section 230, Fifth Amendment Due Process, LGPD, and GDPR compliance.",
    es: "El texto legal oficial vigente se publica en portugués de Brasil (PT-BR), con plena conformidad con la Sección 230, Quinta Enmienda de EE. UU., LGPD y GDPR.",
    fr: "Le texte juridique officiel est publié en portugais du Brésil (PT-BR), en pleine conformité avec la Section 230, le Cinquième Amendement des États-Unis, la LGPD et le RGPD.",
    de: "Der amtliche Rechtstext gilt in brasilianischem Portugiesisch (PT-BR) bei voller Konformität mit Section 230, US-Fifth Amendment (Due Process), LGPD und DSGVO.",
    ja: "正式な法務文書はブラジル・ポルトガル語（PT-BR）を正文とし、米国通信品位法第230条・合衆国憲法修正第5条（適正手続）・LGPD・GDPRに完全準拠しています。",
    zh: "正式法律文本以巴西葡萄牙语（PT-BR）为准，并全面符合美国第230条、第五修正案正当程序、LGPD 与 GDPR 合规标准。"
  };

  var COMPLIANCE_CHARTER = {
    version: "1.0-US-BR-2026",
    section230: "47 U.S.C. § 230(c)(1)-(2) — Neutralidade de provedor e moderação restrita de boa-fé",
    fifthAmendment: "U.S. Const. amend. V — Devido Processo Legal (Due Process Clause)",
    nationalLaws: [
      "CF/1988 (Arts. 5º, 220 e 227)",
      "Marco Civil da Internet (Lei nº 12.965/2014)",
      "LGPD (Lei nº 13.709/2018)",
      "ECA (Lei nº 8.069/1990) & ECA Digital (Lei nº 15.211/2025)",
      "CDC (Lei nº 8.078/1990) & Direitos Autorais (Lei nº 9.610/1998)"
    ],
    usLaws: [
      "U.S. Const. 1st & 5th Amendments (Free Expression & Due Process)",
      "Section 230 CDA (47 U.S.C. § 230)",
      "DMCA (17 U.S.C. § 512)",
      "COPPA (15 U.S.C. §§ 6501–6506 · 13+)",
      "FTC Guidelines & CCPA/CPRA"
    ],
    internationalLaws: [
      "GDPR (Regulamento UE 2016/679) & UK GDPR",
      "Digital Services Act — DSA (Regulamento UE 2022/2065)",
      "ONU Declaração Universal dos Direitos Humanos (Arts. 12 e 19)",
      "WCAG 2.1 AA/AAA"
    ],
    dueProcessGuarantees: [
      "Notificação prévia clara e motivada por critério legal objetivo",
      "Zero shadowban ou censura ideológica oculta",
      "Direito pleno de contestação e exportação integral dos dados em JSON"
    ]
  };

  function normalizeLegalTab(tab) {
    var key = String(tab || "termos").toLowerCase();
    if (key === "privacidade" || key === "privacy" || key === "lgpd" || key === "gdpr") {
      return "privacidade";
    }
    if (key === "seguranca" || key === "security" || key === "guardian") {
      return "seguranca";
    }
    return "termos";
  }

  function updateLegalLangNotice() {
    var note = document.getElementById("legalLangNotice");
    if (!note) return;
    var lang = document.documentElement.lang || "pt-BR";
    var msg = LANG_NOTICE_BY_CODE[lang] || "";
    if (msg) {
      note.textContent = msg;
      note.classList.add("is-visible");
    } else {
      note.textContent = "";
      note.classList.remove("is-visible");
    }
  }

  function openLegal(tab) {
    var normalized = normalizeLegalTab(tab);
    updateLegalLangNotice();
    if (window.SousaSphereAPI && typeof window.SousaSphereAPI.openTermsModal === "function") {
      window.SousaSphereAPI.openTermsModal(normalized);
      return;
    }
    var modal = document.getElementById("termsPrivacyModal");
    if (modal) modal.classList.add("is-open");
  }

  function bindClick(id, tab) {
    var el = document.getElementById(id);
    if (!el) return;
    el.addEventListener("click", function () {
      openLegal(tab);
    });
  }

  function openDmcaChannel() {
    openLegal("termos");
    window.setTimeout(function () {
      var dmcaEl = document.getElementById("dmcaClauseItem");
      if (dmcaEl && typeof dmcaEl.scrollIntoView === "function") {
        dmcaEl.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }, 80);
  }

  function initLegalCenter() {
    /* Rodapé global fixo e clicável */
    bindClick("btnFooterTerms", "termos");
    bindClick("btnFooterPrivacy", "privacidade");
    bindClick("btnFooterSecurity", "seguranca");
    var dmcaBtn = document.getElementById("btnFooterDmca");
    if (dmcaBtn) dmcaBtn.addEventListener("click", openDmcaChannel);

    /* Fluxo de Cadastro 13+ e Onboarding */
    bindClick("btnOpenSecurityFromSignup", "seguranca");
    bindClick("btnOnbOpenTerms", "termos");
    bindClick("btnOnbOpenPrivacy", "privacidade");

    /* Governança e Configurações */
    bindClick("btnGovOpenPrivacy", "privacidade");
    bindClick("btnGovOpenSecurity", "seguranca");
    bindClick("btnSettingsOpenTerms", "termos");
    bindClick("btnSettingsOpenPrivacy", "privacidade");
    bindClick("btnSettingsOpenSecurity", "seguranca");

    /* Navegação por teclado acessível nas abas e fechamento por Escape */
    var tabIds = ["tabTermsDoc", "tabPrivacyDoc", "tabSecurityDoc"];
    var tabKeys = ["termos", "privacidade", "seguranca"];
    tabIds.forEach(function (id, index) {
      var tabEl = document.getElementById(id);
      if (!tabEl) return;
      tabEl.addEventListener("keydown", function (ev) {
        if (ev.key !== "ArrowRight" && ev.key !== "ArrowLeft") return;
        ev.preventDefault();
        var nextIdx = ev.key === "ArrowRight"
          ? (index + 1) % tabIds.length
          : (index - 1 + tabIds.length) % tabIds.length;
        var nextBtn = document.getElementById(tabIds[nextIdx]);
        if (nextBtn) {
          nextBtn.focus();
          openLegal(tabKeys[nextIdx]);
        }
      });
    });

    var backdrop = document.getElementById("termsPrivacyModal");
    if (backdrop) {
      backdrop.addEventListener("click", function (ev) {
        if (ev.target === backdrop) {
          backdrop.classList.remove("is-open");
        }
      });
    }

    document.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape" && backdrop && backdrop.classList.contains("is-open")) {
        backdrop.classList.remove("is-open");
      }
    });

    ["langSwitcher", "settingsLangSelect"].forEach(function (id) {
      var sel = document.getElementById(id);
      if (sel) sel.addEventListener("change", updateLegalLangNotice);
    });

    updateLegalLangNotice();

    window.SousaLegalCenter = {
      openLegal: openLegal,
      normalizeLegalTab: normalizeLegalTab,
      updateLegalLangNotice: updateLegalLangNotice,
      COMPLIANCE_CHARTER: COMPLIANCE_CHARTER
    };
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initLegalCenter);
  } else {
    initLegalCenter();
  }
})();
