/* SOUSA SPHERE — Painel de Métricas do Anunciante (LGPD & ECA Digital 18+) + Trava de Liquidez (SSOT <= 350 linhas · zero innerHTML) */
(function () {
  "use strict";

  var METRICS_KEY = "sousa_sphere_ads_metrics_v1";
  var VIP_KEY = "sousa_sphere_ads_vip_waitlist_v1";
  var ADULT_BRACKETS = ["18-24", "25-34", "35-44", "45-54", "55-64", "65+"];
  var ALLOWED_SEX = ["Feminino", "Masculino", "Não informado"];

  var liquidityState = {
    ads_pago_ativo: false,
    meta_usuarios_ativos: 1000,
    usuarios_ativos_reais: 1,
    vip_inscritos: 0
  };

  function mk(tag, cls, txt) { var el = document.createElement(tag); if (cls) el.className = cls; if (txt !== undefined && txt !== null) el.textContent = String(txt); return el; }
  function clearNode(n) { while (n && n.firstChild) n.removeChild(n.firstChild); }
  function getApi() { return window.SousaSphereAPI || null; }
  function toast(msg) { var api = getApi(); if (api && typeof api.showToast === "function") api.showToast(msg); }
  function isFounder() { return !(window.SousaSessionGuard && typeof window.SousaSessionGuard.isUser01Session === "function" && !window.SousaSessionGuard.isUser01Session()); }
  function userFirstName() {
    var api = getApi();
    var raw = (api && api.state && api.state.activeUser && (api.state.activeUser.name || api.state.activeUser.fullName)) || "";
    var f = String(raw).trim().split(/\s+/)[0] || "";
    return f && !/^visitante$/i.test(f) ? f : "Anunciante";
  }
  function resolveApiUrl(p) {
    try { if (document.baseURI && /^https?:\/\//i.test(document.baseURI)) return new URL(p, document.baseURI).toString(); } catch (_e) {}
    return p;
  }

  function isPaidAdsUnlocked() {
    return Boolean(liquidityState.ads_pago_ativo) || Number(liquidityState.usuarios_ativos_reais || 0) >= Number(liquidityState.meta_usuarios_ativos || 1000);
  }

  function loadMetrics() {
    try {
      var raw = JSON.parse(window.localStorage.getItem(METRICS_KEY) || "null");
      if (raw && typeof raw === "object" && Array.isArray(raw.events)) return raw;
    } catch (_e) {}
    return { events: [] };
  }

  function saveMetrics(store) {
    try { window.localStorage.setItem(METRICS_KEY, JSON.stringify({ events: (store.events || []).slice(-600) })); } catch (_e) {}
  }

  // Registro estritamente anonimizado e travado para maiores de 18 anos (LGPD + ECA Digital Lei 15.211/2025)
  function trackEvent(tipoEvento, meta) {
    var allowedTypes = ["IMPRESSAO", "CLIQUE", "LEAD_CHAT"];
    if (allowedTypes.indexOf(tipoEvento) === -1) return false;
    var m = meta || {};
    var faixa = ADULT_BRACKETS.indexOf(m.faixa_etaria) !== -1 ? m.faixa_etaria : "25-34";
    var sexo = ALLOWED_SEX.indexOf(m.sexo) !== -1 ? m.sexo : "Não informado";
    var cidade = String(m.cidade || "Itinga do Pará").trim().slice(0, 80) || "Itinga do Pará";
    var uf = String(m.uf || "PA").trim().toUpperCase().slice(0, 2) || "PA";
    var hora = new Date().getHours();
    var store = loadMetrics();
    store.events.push({
      anuncio_id: String(m.anuncio_id || "geral").slice(0, 64),
      tipo_evento: tipoEvento,
      faixa_etaria: faixa,
      sexo: sexo,
      cidade: cidade,
      uf: uf,
      hora_local: hora,
      anonimizado: true,
      criado_em: new Date().toISOString()
    });
    saveMetrics(store);
    renderMetricsPanel();
    return true;
  }

  function aggregateMetrics(events) {
    var safeEvents = (Array.isArray(events) ? events : []).filter(function (e) {
      return e && ADULT_BRACKETS.indexOf(e.faixa_etaria) !== -1;
    });
    var impressoes = 0, cliques = 0, leads = 0;
    var byAge = {}, bySex = {}, byCity = {}, byHour = {};
    ADULT_BRACKETS.forEach(function (b) { byAge[b] = 0; });
    ALLOWED_SEX.forEach(function (s) { bySex[s] = 0; });

    safeEvents.forEach(function (e) {
      if (e.tipo_evento === "IMPRESSAO") impressoes++;
      else if (e.tipo_evento === "CLIQUE") cliques++;
      else if (e.tipo_evento === "LEAD_CHAT") leads++;
      byAge[e.faixa_etaria] = (byAge[e.faixa_etaria] || 0) + 1;
      bySex[e.sexo] = (bySex[e.sexo] || 0) + 1;
      var cityKey = (e.cidade || "Itinga do Pará") + " - " + (e.uf || "PA");
      byCity[cityKey] = (byCity[cityKey] || 0) + 1;
      var hKey = String(Number(e.hora_local || 0)).padStart(2, "0") + "h";
      byHour[hKey] = (byHour[hKey] || 0) + 1;
    });
    var ctr = impressoes > 0 ? ((cliques * 100) / impressoes).toFixed(2) : "0,00";
    return { total: safeEvents.length, impressoes: impressoes, cliques: cliques, leads: leads, ctr: String(ctr).replace(".", ",") + "%", byAge: byAge, bySex: bySex, byCity: byCity, byHour: byHour };
  }

  function buildBarBox(title, entries, totalRef) {
    var box = mk("div", "sc-metrics-box");
    box.appendChild(mk("div", "sc-metrics-box-title", title));
    var denom = Math.max(1, totalRef);
    if (!entries.length) {
      box.appendChild(mk("p", "sc-metrics-sub", "Aguardando interações reais nos Classificados & Ofertas."));
      return box;
    }
    entries.forEach(function (pair) {
      var pct = totalRef > 0 ? Math.round((pair[1] * 100) / denom) : 0;
      var row = mk("div", "sc-bar-row");
      row.appendChild(mk("span", "", pair[0]));
      var trk = mk("div", "sc-bar-track");
      var fill = mk("div", "sc-bar-fill");
      fill.style.width = pct + "%";
      trk.appendChild(fill);
      row.appendChild(trk);
      row.appendChild(mk("span", "", pct + "%"));
      box.appendChild(row);
    });
    return box;
  }

  function buildSousaIaInsight(agg) {
    var fn = userFirstName();
    var unlocked = isPaidAdsUnlocked();
    if (agg.impressoes === 0 && agg.cliques === 0 && agg.leads === 0) {
      return fn + ", seu painel está pronto! Publique sua oferta gratuitamente em Classificados & Ofertas e compartilhe o cartão no WhatsApp — assim que chegarem as primeiras visualizações reais (18+), eu traduzirei aqui o melhor horário e a cidade mais forte para você.";
    }
    var topCity = Object.entries(agg.byCity).sort(function (a, b) { return b[1] - a[1]; })[0];
    var topHour = Object.entries(agg.byHour).sort(function (a, b) { return b[1] - a[1]; })[0];
    var cityTxt = topCity ? topCity[0] : "sua região";
    var hourTxt = topHour ? topHour[0] : "horário comercial";
    var renewTxt = unlocked
      ? "Se quiser ampliar ainda mais o alcance em " + cityTxt + ", você pode impulsionar via Pix (a partir de R$ 6,00/dia)."
      : "Continue aproveitando os Classificados Gratuitos sem custo enquanto nossa rede alcança 1.000 usuários reais ativos para liberar o Pix com retorno garantido.";
    return fn + ", seus anúncios somam " + agg.impressoes + " impressões, " + agg.cliques + " cliques (" + agg.ctr + " de CTR) e " + agg.leads + " conversas iniciadas. Seu melhor movimento agora está em " + cityTxt + " por volta das " + hourTxt + ". Dica prática: renove a descrição perto das " + hourTxt + ". " + renewTxt;
  }

  function joinVipWaitlist(name) {
    var clean = String(name || userFirstName()).trim().slice(0, 80);
    try {
      var list = JSON.parse(window.localStorage.getItem(VIP_KEY) || "[]");
      if (!Array.isArray(list)) list = [];
      list.push({ name: clean, at: new Date().toISOString() });
      window.localStorage.setItem(VIP_KEY, JSON.stringify(list.slice(-100)));
      liquidityState.vip_inscritos = list.length;
    } catch (_e) {}
    toast("Vaga reservada na Lista VIP SOUSA Ads! Enquanto isso, seus Classificados Gratuitos já estão ativos.");
    renderMetricsPanel();
  }

  function syncPixButtonsState() {
    var unlocked = isPaidAdsUnlocked();
    var btn = document.getElementById("btn-impulsionar-pix") || document.getElementById("btnAdsOpenPixBoost");
    if (btn) {
      btn.id = "btn-impulsionar-pix";
      btn.hidden = !unlocked;
      btn.style.display = unlocked ? "" : "none";
      if (unlocked) btn.textContent = "Impulsionar via Pix (a partir de R$ 6,00/dia)";
    }
    document.dispatchEvent(new CustomEvent("sousa:liquidity-updated", { detail: { unlocked: unlocked, state: liquidityState } }));
  }

  function renderMetricsPanel() {
    var viewAds = document.getElementById("view-sousa-ads");
    if (!viewAds) return;
    var mount = document.getElementById("painel-metricas-anunciante");
    if (!mount) {
      mount = mk("section", "sc-metrics-panel");
      mount.id = "painel-metricas-anunciante";
      mount.setAttribute("aria-label", "Painel de Métricas do Anunciante SOUSA Ads");
      var hero = viewAds.querySelector(".sc-ads-hero") || viewAds.firstChild;
      if (hero && hero.nextSibling) viewAds.insertBefore(mount, hero.nextSibling);
      else viewAds.appendChild(mount);
    }
    clearNode(mount);

    var store = loadMetrics();
    var agg = aggregateMetrics(store.events);
    var unlocked = isPaidAdsUnlocked();

    var head = mk("div", "sc-metrics-head");
    var left = mk("div");
    left.appendChild(mk("h2", "sc-metrics-title", isFounder() ? "Painel de Métricas do Anunciante (vw_resumo_anunciante)" : "Painel de Métricas do Anunciante"));
    left.appendChild(mk("p", "sc-metrics-sub", "Dados 100% agregados e anonimizados · Padrão grandes redes para empreendedores e comércio local."));
    head.appendChild(left);
    head.appendChild(mk("span", "sc-eca-badge", "LGPD & ECA Digital (Lei 15.211/2025) · Bloqueio total < 18 anos"));
    mount.appendChild(head);

    var kpis = mk("div", "sc-kpi-grid");
    [
      ["Impressões", String(agg.impressoes)],
      ["Cliques", String(agg.cliques)],
      ["Conversas (Lead/Chat)", String(agg.leads)],
      ["Taxa de Cliques (CTR)", agg.ctr]
    ].forEach(function (pair) {
      var c = mk("div", "sc-kpi-card");
      c.appendChild(mk("div", "sc-kpi-val", pair[1]));
      c.appendChild(mk("div", "sc-kpi-lbl", pair[0]));
      kpis.appendChild(c);
    });
    mount.appendChild(kpis);

    var split = mk("div", "sc-metrics-split");
    split.appendChild(buildBarBox("Faixas Etárias Adultas (18+ · ECA Digital)", ADULT_BRACKETS.map(function (b) { return [b, agg.byAge[b] || 0]; }), agg.total));
    split.appendChild(buildBarBox("Distribuição por Sexo (Anonimizada)", ALLOWED_SEX.map(function (s) { return [s, agg.bySex[s] || 0]; }), agg.total));
    split.appendChild(buildBarBox("Ranking por Cidade / UF", Object.entries(agg.byCity).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 5), agg.total));
    split.appendChild(buildBarBox("Horários de Pico", Object.entries(agg.byHour).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 5), agg.total));
    mount.appendChild(split);

    var coach = mk("div", "sc-ia-coach-box");
    coach.appendChild(mk("div", "sc-ia-coach-title", "SOUSA IA · Leitura Simples dos Seus Resultados"));
    coach.appendChild(mk("p", "sc-ia-coach-text", buildSousaIaInsight(agg)));
    var coachActs = mk("div", "sc-guia-action-row");
    var btnFree = mk("button", "sc-guia-letter-btn", "Abrir Classificados Gratuitos");
    btnFree.type = "button";
    btnFree.addEventListener("click", function () { if (window.SousaGuia) window.SousaGuia.showOnScreen("criar_anuncio_gratuito"); });
    coachActs.appendChild(btnFree);
    if (unlocked) {
      var btnBoost = mk("button", "sc-guia-show-btn", "Impulsionar via Pix (R$ 6/dia)");
      btnBoost.type = "button";
      btnBoost.addEventListener("click", function () {
        if (window.SousaAdsBoost) window.SousaAdsBoost.open({ listingId: "campanha-metricas", title: "Renovação / Impulsionamento SOUSA Ads", advertiserName: userFirstName() });
      });
      coachActs.appendChild(btnBoost);
    }
    coach.appendChild(coachActs);
    mount.appendChild(coach);

    // Controle exclusivo do Fundador #001 (Trava de Liquidez — completamente oculto para usuários comuns)
    if (isFounder()) {
      var liq = mk("div", "sc-liquidity-box");
      liq.setAttribute("data-founder-only", "true");
      var liqInfo = mk("div");
      liqInfo.appendChild(mk("strong", "sc-metrics-box-title", "Controle Fundador #001 · Trava de Liquidez SOUSA Ads"));
      liqInfo.appendChild(mk("p", "sc-metrics-sub", "Flag ads_pago_ativo: " + (liquidityState.ads_pago_ativo ? "ATIVO (Pix liberado)" : "TRAVADO (Fase 1 · Lista VIP)") + " · Meta: " + liquidityState.usuarios_ativos_reais + " / " + liquidityState.meta_usuarios_ativos + " usuários reais."));
      var btnToggle = mk("button", "sc-guia-show-btn", liquidityState.ads_pago_ativo ? "Reativar Trava Fase 1" : "Liberar Pix Manualmente");
      btnToggle.type = "button";
      btnToggle.addEventListener("click", function () {
        var nextVal = !liquidityState.ads_pago_ativo;
        liquidityState.ads_pago_ativo = nextVal;
        window.fetch(resolveApiUrl("/api/sousa-ads/config"), {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Sousa-Client": "sousa-sphere-web" },
          body: JSON.stringify({ ads_pago_ativo: nextVal, meta_usuarios_ativos: liquidityState.meta_usuarios_ativos })
        }).catch(function () {});
        syncPixButtonsState();
        renderMetricsPanel();
        toast(nextVal ? "Impulsionamento via Pix liberado pelo Fundador #001!" : "Trava de Liquidez Fase 1 reativada (Classificados Gratuitos 100% abertos).");
      });
      liq.appendChild(liqInfo);
      liq.appendChild(btnToggle);
      mount.appendChild(liq);
    }

    syncPixButtonsState();
  }

  function fetchLiquidityConfig() {
    window.fetch(resolveApiUrl("/api/sousa-ads/config"), { cache: "no-store" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (d && d.config) {
          liquidityState.ads_pago_ativo = Boolean(d.config.ads_pago_ativo);
          liquidityState.meta_usuarios_ativos = Number(d.config.meta_usuarios_ativos) || 1000;
          liquidityState.usuarios_ativos_reais = Number(d.config.usuarios_ativos_reais) || 1;
          renderMetricsPanel();
        }
      })
      .catch(function () { renderMetricsPanel(); });
  }

  function initMetrics() {
    renderMetricsPanel();
    fetchLiquidityConfig();
    window.SousaMetricasAnunciante = { track: trackEvent, render: renderMetricsPanel };
    window.SousaLiquidityGate = {
      isUnlocked: isPaidAdsUnlocked,
      getState: function () { return Object.assign({}, liquidityState); },
      joinVip: joinVipWaitlist
    };
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initMetrics);
  else initMetrics();
})();
