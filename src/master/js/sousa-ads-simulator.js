(function () {
  "use strict";

  var ADS_LEADS_KEY = "sousa_sphere_ads_leads_v1";

  var OBJECTIVES = {
    vendas: {
      formatId: "fmt-native-feed",
      label: "Mais Vendas",
      recommendedTitle: "Card Nativo no Feed (SOUSA Sphere Ads) + Integração AfiliadosPro",
      summary:
        "Ideal para conversão direta e retorno mensurável (ROI): publicação patrocinada nativa com botão de ação, rastreamento UTM limpo e ligação direta à vitrine ou página de checkout."
    },
    reconhecimento: {
      formatId: "fmt-verified-brand",
      label: "Reconhecimento de Marca",
      recommendedTitle: "Pacote Marca Verificada + Vitrine (Selo Dourado Corporativo)",
      summary:
        "Ideal para autoridade institucional: perfil oficial com Selo Dourado Corporativo, destaque na busca e vitrine fixa de produtos e serviços."
    },
    trafego: {
      formatId: "fmt-communities",
      label: "Tráfego para Site / Loja",
      recommendedTitle: "Patrocínio de Comunidades & Tendências",
      summary:
        "Ideal para cliques qualificados: presença contextual nos temas certos (Tecnologia, Negócios, Cultura, Educação) levando público segmentado ao seu site."
    },
    master: {
      formatId: "fmt-ecosystem-combo",
      label: "Patrocínio Master",
      recommendedTitle: "Combo Ecossistema (SOUSA Sphere + Sousa 20 Cronos — 80 Países)",
      summary:
        "Máxima escala e prestígio: campanha integrada na SOUSA Sphere, destaque em Lives ('Oferecimento') e inserções na Rádio Global / Portal Sousa 20 Cronos."
    }
  };

  var selectedObj = "vendas";

  var OBJECTIVE_BUDGETS = {
    vendas: { gross: "1200.00", credit: "100.00", creatorShareBps: 7000 },
    reconhecimento: { gross: "2500.00", credit: "250.00", creatorShareBps: 7000 },
    trafego: { gross: "850.50", credit: "50.50", creatorShareBps: 7000 },
    master: { gross: "5000.00", credit: "500.00", creatorShareBps: 7200 }
  };

  function computeExactSettlement(objKey) {
    var cfg = OBJECTIVE_BUDGETS[objKey] || OBJECTIVE_BUDGETS.vendas;
    var gate = window.SousaKimiK3 && window.SousaKimiK3.NumericCrossCheckGate;
    if (gate && typeof gate.computeBidirectionalSettlement === "function") {
      return gate.computeBidirectionalSettlement(cfg.gross, cfg.credit, cfg.creatorShareBps);
    }
    var grossCents = Math.round(Number(cfg.gross) * 100);
    var creditCents = Math.round(Number(cfg.credit) * 100);
    var netCents = grossCents - creditCents;
    var creatorCents = Math.round((netCents * cfg.creatorShareBps) / 10000);
    var platformCents = netCents - creatorCents;
    var fmt = function (c) { return "R$ " + Math.floor(c / 100).toLocaleString("pt-BR") + "," + String(c % 100).padStart(2, "0"); };
    return {
      grossFormatted: fmt(grossCents),
      creditFormatted: fmt(creditCents),
      netPayableFormatted: fmt(netCents),
      creatorPayoutFormatted: fmt(creatorCents),
      platformReserveFormatted: fmt(platformCents),
      balanced: creatorCents + platformCents === netCents
    };
  }

  function isFounderSession() {
    return !(window.SousaSessionGuard && typeof window.SousaSessionGuard.isUser01Session === "function" && !window.SousaSessionGuard.isUser01Session());
  }

  function applyObjectiveSelection(objKey) {
    var cfg = OBJECTIVES[objKey] || OBJECTIVES.vendas;
    selectedObj = objKey;
    var settlement = computeExactSettlement(objKey);

    document.querySelectorAll(".sc-ads-obj-btn").forEach(function (btn) {
      btn.classList.toggle("is-active", btn.getAttribute("data-ads-obj") === objKey);
    });

    document.querySelectorAll(".sc-ads-format").forEach(function (card) {
      card.classList.toggle("is-recommended", card.id === cfg.formatId);
    });

    var resEl = document.getElementById("adsSimResult");
    if (resEl) {
      while (resEl.firstChild) resEl.removeChild(resEl.firstChild);
      var strong = document.createElement("strong");
      strong.textContent = "Formato recomendado para " + cfg.label + ": " + cfg.recommendedTitle + " — ";
      var span = document.createElement("span");
      var execTail = isFounderSession()
        ? " | Liquidação Exata: Anunciante " + settlement.netPayableFormatted + " (bônus " + settlement.creditFormatted + ") · Criador " + settlement.creatorPayoutFormatted + " · Ecossistema " + settlement.platformReserveFormatted + "."
        : " | Investimento líquido estimado: " + settlement.netPayableFormatted + " (bônus de boas-vindas " + settlement.creditFormatted + ") · Métricas auditáveis, Brand Safety 24/7 e conformidade CDC, CONAR, FTC e Seção 230.";
      span.textContent = cfg.summary + execTail;
      resEl.appendChild(strong);
      resEl.appendChild(span);

      var actRow = document.createElement("div");
      actRow.className = "sc-ads-sim-actions";
      var copyBtn = document.createElement("button");
      copyBtn.type = "button";
      copyBtn.className = "sc-ads-copy-brief-btn";
      copyBtn.textContent = "Copiar Resumo Executivo";
      copyBtn.addEventListener("click", function () {
        var brief = "SOUSA Sphere Ads — Mídia Kit Executivo\nObjetivo: " + cfg.label + "\nFormato Recomendado: " + cfg.recommendedTitle + "\nInvestimento Líquido Estimado: " + settlement.netPayableFormatted + " (bônus inicial " + settlement.creditFormatted + ")\nGovernança: Brand Safety 24/7, métricas reais 18+, conformidade CDC/CONAR/FTC/LGPD/Seção 230.\nPortal: https://sousasphere.com";
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(brief).catch(function () {});
        }
        copyBtn.textContent = "Resumo copiado!";
        if (window.SousaSphereAPI && typeof window.SousaSphereAPI.showToast === "function") {
          window.SousaSphereAPI.showToast("Resumo executivo pronto para enviar à diretoria!");
        }
        window.setTimeout(function () { copyBtn.textContent = "Copiar Resumo Executivo"; }, 1800);
      });
      actRow.appendChild(copyBtn);
      resEl.appendChild(actRow);
    }

    var hiddenObj = document.getElementById("adsLeadObjective");
    if (hiddenObj) hiddenObj.value = cfg.label + " · " + cfg.recommendedTitle;
  }

  function updateAdsSubmitGate() {
    var cb = document.getElementById("adsLegalCheck");
    var btn = document.getElementById("btnSubmitAdsLead");
    if (btn) btn.disabled = !(cb && cb.checked);
  }

  function openBrandSafetyModal() {
    var modal = document.getElementById("adsBrandSafetyModal");
    if (modal) modal.classList.add("is-open");
  }

  function closeBrandSafetyModal() {
    var modal = document.getElementById("adsBrandSafetyModal");
    if (modal) modal.classList.remove("is-open");
  }

  function initSousaAds() {
    applyObjectiveSelection("vendas");
    updateAdsSubmitGate();

    document.querySelectorAll(".sc-ads-obj-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        applyObjectiveSelection(btn.getAttribute("data-ads-obj") || "vendas");
      });
    });

    var btnScrollForm = document.getElementById("btnAdsScrollProposal");
    if (btnScrollForm) {
      btnScrollForm.addEventListener("click", function () {
        var form = document.getElementById("adsProposalForm");
        if (form) form.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    }

    var btnScrollSim = document.getElementById("btnAdsScrollSim");
    if (btnScrollSim) {
      btnScrollSim.addEventListener("click", function () {
        var sim = document.getElementById("adsSimulatorCard");
        if (sim) sim.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    }

    var legalCb = document.getElementById("adsLegalCheck");
    if (legalCb) legalCb.addEventListener("change", updateAdsSubmitGate);

    var btnOpenBrandSafety = document.getElementById("btnOpenBrandSafetyTerms");
    if (btnOpenBrandSafety) btnOpenBrandSafety.addEventListener("click", openBrandSafetyModal);

    var btnCloseBrandSafety = document.getElementById("btnCloseBrandSafetyModal");
    if (btnCloseBrandSafety) btnCloseBrandSafety.addEventListener("click", closeBrandSafetyModal);

    var btnOpenPrivacyFromAds = document.getElementById("btnOpenPrivacyFromAds");
    if (btnOpenPrivacyFromAds) {
      btnOpenPrivacyFromAds.addEventListener("click", function () {
        if (window.SousaSphereAPI) window.SousaSphereAPI.openTermsModal("privacy");
      });
    }

    var form = document.getElementById("adsProposalForm");
    if (form) {
      form.addEventListener("submit", function (ev) {
        ev.preventDefault();
        var feedback = document.getElementById("adsLeadFeedback");
        var company = String((document.getElementById("adsCompanyInput") || {}).value || "").trim();
        var contact = String((document.getElementById("adsContactInput") || {}).value || "").trim();
        var budget = String((document.getElementById("adsBudgetSelect") || {}).value || "");
        var cb = document.getElementById("adsLegalCheck");

        if (!cb || !cb.checked) {
          if (feedback) {
            feedback.className = "sc-alert is-error";
            feedback.textContent = "Confirme o aceite dos Termos de Publicidade (Brand Safety) e da Política de Privacidade.";
          }
          return;
        }
        if (!company || !contact) {
          if (feedback) {
            feedback.className = "sc-alert is-error";
            feedback.textContent = "Informe o nome da marca/empresa e um e-mail ou WhatsApp comercial.";
          }
          return;
        }

        var acceptedAt = new Date().toISOString();
        var record = {
          id: "ads-" + Date.now(),
          company: company,
          contact: contact,
          objective: OBJECTIVES[selectedObj].label,
          recommendedFormat: OBJECTIVES[selectedObj].recommendedTitle,
          budget: budget,
          brandSafetyAccepted: true,
          acceptedAt: acceptedAt
        };

        try {
          var prev = JSON.parse(window.localStorage.getItem(ADS_LEADS_KEY) || "[]");
          prev.unshift(record);
          window.localStorage.setItem(ADS_LEADS_KEY, JSON.stringify(prev.slice(0, 20)));
        } catch (_e) {
          // noop
        }

        if (feedback) {
          feedback.className = "sc-alert is-ok";
          feedback.textContent =
            "Proposta & Mídia Kit registrados para " + company + " (" + record.recommendedFormat + "). Aceite Brand Safety/LGPD gravado em " + acceptedAt + ".";
        }
        if (window.SousaSphereAPI) {
          window.SousaSphereAPI.showToast("Solicitação SOUSA Sphere Ads registrada com sucesso!");
        }
        form.reset();
        updateAdsSubmitGate();
        applyObjectiveSelection(selectedObj);
      });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initSousaAds);
  } else {
    initSousaAds();
  }
})();
