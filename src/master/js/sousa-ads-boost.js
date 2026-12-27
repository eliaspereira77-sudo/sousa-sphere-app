/* SOUSA SPHERE — Modal SOUSA Ads (Trava de Liquidez Fase 1 + Pix Mercado Pago + Webhook SSE · SSOT <= 350 linhas · zero innerHTML) */
(function () {
  "use strict";

  var PLANS = [
    { days: 1, label: "1 dia", price: "R$ 6,00" },
    { days: 3, label: "3 dias", price: "R$ 18,00" },
    { days: 7, label: "7 dias", price: "R$ 42,00" },
    { days: 30, label: "30 dias", price: "R$ 180,00" }
  ];

  var overlayEl = null, activeTarget = null, selectedDays = 1, currentIntent = null, sseRef = null, pollTimer = null;

  function getApi() { return window.SousaSphereAPI || null; }
  function clearNode(n) { while (n && n.firstChild) n.removeChild(n.firstChild); }
  function mk(tag, cls, txt) { var el = document.createElement(tag); if (cls) el.className = cls; if (txt !== undefined && txt !== null) el.textContent = String(txt); return el; }
  function toast(msg) { var api = getApi(); if (api && typeof api.showToast === "function") api.showToast(msg); }
  function isPaidAdsUnlocked() { return Boolean(window.SousaLiquidityGate && typeof window.SousaLiquidityGate.isUnlocked === "function" && window.SousaLiquidityGate.isUnlocked()); }
  function resolveApiUrl(p) {
    try { if (document.baseURI && /^https?:\/\//i.test(document.baseURI)) return new URL(p, document.baseURI).toString(); } catch (_e) {}
    return p;
  }

  function stopWatchers() {
    if (pollTimer) { window.clearInterval(pollTimer); pollTimer = null; }
    if (sseRef) { try { sseRef.close(); } catch (_e) {} sseRef = null; }
  }

  function closeModal() {
    stopWatchers();
    if (overlayEl) overlayEl.classList.remove("is-open");
  }

  function notifyHostFirestoreSync(boost) {
    if (!boost || !boost.intentId) return;
    try {
      window.parent.postMessage({ source: "sousa-sphere-preview", type: "sync-ads-boost-firestore", payload: boost }, window.location.origin);
    } catch (_e) {}
  }

  function applyApprovedBoost(boost, statusBox) {
    if (!boost || boost.status !== "approved") return;
    currentIntent = Object.assign({}, currentIntent || {}, boost);
    stopWatchers();
    var expTxt = boost.boostExpiresAt ? new Date(boost.boostExpiresAt).toLocaleString("pt-BR") : "";
    if (statusBox) {
      statusBox.className = "sc-alert is-ok";
      statusBox.textContent = "Pagamento aprovado pelo Mercado Pago! Selo \"Patrocinado\" ativo" + (expTxt ? " até " + expTxt : "") + ".";
    }
    document.dispatchEvent(new CustomEvent("sousa:ad-boosted", {
      detail: { listingId: boost.listingId, planDays: boost.planDays, boostExpiresAt: boost.boostExpiresAt || "" }
    }));
    notifyHostFirestoreSync(boost);
    toast("Impulsionamento SOUSA Ads aprovado pelo Mercado Pago!");
  }

  function startWebhookWatch(intentId, statusBox) {
    stopWatchers();
    if (!intentId) return;
    if (typeof window.EventSource === "function") {
      try {
        sseRef = new window.EventSource(resolveApiUrl("/api/sousa-ads/stream"));
        sseRef.addEventListener("boost-approved", function (ev) {
          try {
            var raw = JSON.parse(ev.data || "{}");
            var data = (raw && raw.boost) ? raw.boost : raw;
            if (data && data.intentId === intentId && data.status === "approved") applyApprovedBoost(data, statusBox);
          } catch (_e) {}
        });
      } catch (_e) {}
    }
    pollTimer = window.setInterval(function () {
      window.fetch(resolveApiUrl("/api/sousa-ads/status/" + encodeURIComponent(intentId)), { cache: "no-store" })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (d) { if (d && d.boost && d.boost.status === "approved") applyApprovedBoost(d.boost, statusBox); })
        .catch(function () {});
    }, 6000);
  }

  function ensureOverlay() {
    if (overlayEl) return overlayEl;
    overlayEl = mk("div", "sc-boost-overlay");
    overlayEl.id = "sousaAdsBoostModal";
    overlayEl.setAttribute("role", "dialog");
    overlayEl.setAttribute("aria-modal", "true");
    overlayEl.setAttribute("aria-label", "Impulsionar Anúncio SOUSA Ads via Pix Mercado Pago");
    overlayEl.addEventListener("click", function (ev) { if (ev.target === overlayEl) closeModal(); });
    document.body.appendChild(overlayEl);
    document.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape" && overlayEl && overlayEl.classList.contains("is-open")) closeModal();
    });
    return overlayEl;
  }

  function renderPhase1LiquidityModal(modal) {
    var gate = window.SousaLiquidityGate ? window.SousaLiquidityGate.getState() : { meta_usuarios_ativos: 1000, usuarios_ativos_reais: 1 };
    var meta = Number(gate.meta_usuarios_ativos) || 1000;
    var advName = (activeTarget && activeTarget.advertiserName) || "Anunciante";

    var head = mk("div", "sc-share-head");
    var hWrap = mk("div");
    hWrap.appendChild(mk("h3", "sc-share-title", "SOUSA IA · Impulsionamento Pix em Breve (Fase 1)"));
    hWrap.appendChild(mk("p", "sc-share-sub", "Transparência total com quem anuncia na SOUSA Sphere (Trava de Liquidez)."));
    var closeBtn = mk("button", "sc-share-close", "×");
    closeBtn.type = "button"; closeBtn.setAttribute("aria-label", "Fechar aviso Lista VIP");
    closeBtn.addEventListener("click", closeModal);
    head.appendChild(hWrap); head.appendChild(closeBtn); modal.appendChild(head);

    var box = mk("div", "sc-ia-coach-box");
    box.appendChild(mk("div", "sc-ia-coach-title", "Olá, " + advName + "! Seus Classificados Gratuitos já estão 100% abertos."));
    box.appendChild(mk("p", "sc-ia-coach-text", "Neste início da rede (Fase 1), mantemos os Classificados Gratuitos e divulgações da comunidade abertos sem nenhum custo para você. O impulsionamento pago via Pix Mercado Pago (a partir de R$ 6,00/dia) será liberado automaticamente assim que atingirmos nossa meta de massa crítica (" + meta.toLocaleString("pt-BR") + " usuários reais ativos na região) — garantindo retorno real e honesto para cada centavo investido."));
    modal.appendChild(box);

    var acts = mk("div", "sc-guia-action-row");
    var btnVip = mk("button", "sc-mkt-btn-navy", "Entrar na Lista VIP do Pix");
    btnVip.type = "button";
    btnVip.addEventListener("click", function () {
      if (window.SousaLiquidityGate && typeof window.SousaLiquidityGate.joinVip === "function") window.SousaLiquidityGate.joinVip(advName);
      closeModal();
    });
    var btnFree = mk("button", "sc-mkt-btn-gold", "Anunciar Grátis nos Classificados");
    btnFree.type = "button";
    btnFree.addEventListener("click", function () {
      closeModal();
      if (window.SousaGuia && typeof window.SousaGuia.showOnScreen === "function") window.SousaGuia.showOnScreen("criar_anuncio_gratuito");
    });
    acts.appendChild(btnVip); acts.appendChild(btnFree); modal.appendChild(acts);
  }

  function requestPixIntent(statusBox, pixHost) {
    if (!activeTarget) return;
    statusBox.className = "sc-alert";
    statusBox.textContent = "Gerando cobrança segura via Mercado Pago...";
    window.fetch(resolveApiUrl("/api/sousa-ads/pix-intent"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        planDays: selectedDays,
        listingId: activeTarget.listingId || "anuncio-local",
        title: activeTarget.title || "Anúncio SOUSA Sphere",
        advertiserName: activeTarget.advertiserName || "Anunciante"
      })
    })
      .then(function (r) { return r.json().catch(function () { return null; }).then(function (d) { return { ok: r.ok, data: d }; }); })
      .then(function (res) {
        if (!res.ok || !res.data || !res.data.intent) {
          statusBox.className = "sc-alert is-error";
          statusBox.textContent = (res.data && res.data.error) || "Não foi possível gerar o Pix agora.";
          return;
        }
        currentIntent = res.data.intent;
        statusBox.className = "sc-alert is-ok";
        statusBox.textContent = currentIntent.standbyMode
          ? "Plano de " + currentIntent.planDays + " dia(s) (" + currentIntent.totalFormatted + ") pronto via Mercado Pago. Aguardando aprovação do Webhook ou Comprovante Dia Zero."
          : "Pix Copia e Cola gerado com segurança pelo servidor Mercado Pago (" + currentIntent.totalFormatted + "). Aprovação automática via Webhook ativa.";
        renderPixDetails(pixHost, statusBox);
        startWebhookWatch(currentIntent.intentId, statusBox);
        notifyHostFirestoreSync(currentIntent);
      })
      .catch(function () {
        statusBox.className = "sc-alert is-error";
        statusBox.textContent = "Servidor local indisponível no momento. Tente novamente em instantes.";
      });
  }

  function renderPixDetails(host, statusBox) {
    clearNode(host);
    if (!currentIntent) return;
    var box = mk("div", "sc-boost-pix-box");
    box.appendChild(mk("strong", "", "Gateway Oficial: " + currentIntent.receiverLabel));
    box.appendChild(mk("div", "sc-mkt-ia-hint", "Plano: " + currentIntent.planDays + " dia(s) · Total: " + currentIntent.totalFormatted + " · Pedido: " + currentIntent.txid));
    box.appendChild(mk("div", "sc-mkt-ia-hint", "Conformidade: " + currentIntent.complianceNote));

    if (currentIntent.pixCopyPaste) {
      var codeInp = mk("input", "sc-boost-code");
      codeInp.type = "text"; codeInp.readOnly = true; codeInp.value = currentIntent.pixCopyPaste;
      var btnCopy = mk("button", "sc-mkt-btn-navy", "Copiar Pix Copia e Cola");
      btnCopy.type = "button";
      btnCopy.addEventListener("click", function () {
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(currentIntent.pixCopyPaste).catch(function () {});
        toast("Código Pix Copia e Cola copiado!");
      });
      box.appendChild(codeInp); box.appendChild(btnCopy);
    } else {
      box.appendChild(mk("div", "sc-mkt-ia-hint", "Chave Pix e tokens protegidos no servidor (zero exposição no navegador). Assim que o Webhook do Mercado Pago confirmar status approved, a validade do impulsionamento é atualizada automaticamente."));
    }

    var recForm = mk("form", "sc-mkt-field");
    recForm.appendChild(mk("label", "", "Fluxo Comprovante Dia Zero (ativação rápida do selo Patrocinado)"));
    var inpName = mk("input"); inpName.type = "text"; inpName.placeholder = "Seu nome completo"; inpName.value = activeTarget.advertiserName || "";
    var inpRef = mk("input"); inpRef.type = "text"; inpRef.placeholder = "ID/comprovante do Pix Mercado Pago (ex.: E12345...)";
    var btnConfirm = mk("button", "sc-mkt-btn-gold", "Confirmar Comprovante & Ativar Selo Patrocinado");
    btnConfirm.type = "submit";
    recForm.appendChild(inpName); recForm.appendChild(inpRef); recForm.appendChild(btnConfirm);

    recForm.addEventListener("submit", function (ev) {
      ev.preventDefault();
      window.fetch(resolveApiUrl("/api/sousa-ads/receipt"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ intentId: currentIntent.intentId, payerName: inpName.value.trim(), txRef: inpRef.value.trim() })
      })
        .then(function (r) { return r.json().catch(function () { return null; }).then(function (d) { return { ok: r.ok, data: d }; }); })
        .then(function (res) {
          if (!res.ok) {
            statusBox.className = "sc-alert is-error";
            statusBox.textContent = (res.data && res.data.error) || "Preencha seu nome e o identificador do comprovante.";
            return;
          }
          statusBox.className = "sc-alert is-ok";
          statusBox.textContent = "Comprovante registrado! Selo obrigatório \"Patrocinado\" (CDC/CONAR) ativado no anúncio.";
          document.dispatchEvent(new CustomEvent("sousa:ad-boosted", { detail: { listingId: currentIntent.listingId, planDays: currentIntent.planDays } }));
          notifyHostFirestoreSync(Object.assign({}, currentIntent, { status: "receipt_submitted" }));
          toast("Anúncio turbinado com selo Patrocinado no SOUSA Ads!");
        })
        .catch(function () {
          statusBox.className = "sc-alert is-error";
          statusBox.textContent = "Falha ao registrar comprovante. Tente novamente.";
        });
    });

    box.appendChild(recForm);
    host.appendChild(box);
  }

  function renderModal() {
    var root = ensureOverlay();
    clearNode(root);
    var modal = mk("div", "sc-boost-modal");
    if (!isPaidAdsUnlocked()) {
      renderPhase1LiquidityModal(modal);
      root.appendChild(modal);
      return;
    }

    var head = mk("div", "sc-share-head");
    var hWrap = mk("div");
    hWrap.appendChild(mk("h3", "sc-share-title", "Impulsionar via Pix · SOUSA Ads"));
    hWrap.appendChild(mk("p", "sc-share-sub", "Impulsione sua oferta ou serviço a partir de R$ 6,00/dia via Pix Mercado Pago com selo obrigatório \"Patrocinado\" (CDC/CONAR)."));
    var closeBtn = mk("button", "sc-share-close", "×");
    closeBtn.type = "button"; closeBtn.setAttribute("aria-label", "Fechar modal Impulsionar Anúncio");
    closeBtn.addEventListener("click", closeModal);
    head.appendChild(hWrap); head.appendChild(closeBtn); modal.appendChild(head);

    var targetBox = mk("div", "sc-share-preview");
    targetBox.appendChild(mk("div", "sc-share-preview-author", "Anúncio selecionado · Selo: Patrocinado"));
    targetBox.appendChild(mk("div", "sc-share-preview-text", (activeTarget && activeTarget.title) || "Destaque na SOUSA Sphere"));
    modal.appendChild(targetBox);

    var plansGrid = mk("div", "sc-boost-plans"), statusBox = mk("div", "sc-alert"), pixHost = mk("div");
    PLANS.forEach(function (pl) {
      var b = mk("button", "sc-boost-plan-btn" + (selectedDays === pl.days ? " is-active" : ""));
      b.type = "button"; b.appendChild(mk("span", "", pl.label)); b.appendChild(mk("span", "", pl.price));
      b.addEventListener("click", function () { selectedDays = pl.days; currentIntent = null; renderModal(); });
      plansGrid.appendChild(b);
    });
    modal.appendChild(plansGrid);

    var btnGen = mk("button", "sc-mkt-btn-navy", "Gerar Pix Mercado Pago (" + PLANS.filter(function (p) { return p.days === selectedDays; })[0].price + ")");
    btnGen.type = "button";
    btnGen.addEventListener("click", function () { requestPixIntent(statusBox, pixHost); });
    modal.appendChild(btnGen); modal.appendChild(statusBox); modal.appendChild(pixHost);

    if (currentIntent) renderPixDetails(pixHost, statusBox);
    root.appendChild(modal);
  }

  function openBoostModal(target) {
    activeTarget = target || { listingId: "anuncio-local", title: "Destaque na SOUSA Sphere", advertiserName: "Anunciante" };
    currentIntent = null;
    renderModal();
    ensureOverlay().classList.add("is-open");
  }

  function initBoost() {
    var btnAdsBoost = document.getElementById("btn-impulsionar-pix") || document.getElementById("btnAdsOpenPixBoost");
    if (btnAdsBoost) {
      btnAdsBoost.addEventListener("click", function () {
        var api = getApi();
        var adv = (api && api.state && api.state.activeUser && api.state.activeUser.name) || "Anunciante";
        openBoostModal({ listingId: "campanha-ads", title: "Impulsionamento SOUSA Ads no Feed e Classificados", advertiserName: adv });
      });
    }
    window.SousaAdsBoost = { open: openBoostModal, close: closeModal };
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initBoost);
  else initBoost();
})();
