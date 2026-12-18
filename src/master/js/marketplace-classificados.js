/* SOUSA SPHERE — Classificados & Ofertas + Guia Comercial + Redator SOUSA IA (SSOT <= 350 linhas · zero innerHTML) */
(function () {
  "use strict";

  var STORE_KEY = "sousa_sphere_marketplace_v1";
  var SUGGESTED_CATS = ["Todos", "Comércio Local & Lojas", "Profissionais & Serviços", "Produção Caseira & Rural", "Utilidade Prática & Imposto de Renda", "Veículos & Imóveis", "Produtos em Geral"];
  var activeCat = "Todos", searchQuery = "", composerOpen = false;

  function getApi() { return window.SousaSphereAPI || null; }
  function getHosp() { return window.SousaHospitalitySSOT || null; }
  function isFounder() { return !(window.SousaSessionGuard && typeof window.SousaSessionGuard.isUser01Session === "function" && !window.SousaSessionGuard.isUser01Session()); }
  function clearNode(n) { while (n && n.firstChild) n.removeChild(n.firstChild); }
  function mk(tag, cls, txt) { var el = document.createElement(tag); if (cls) el.className = cls; if (txt !== undefined && txt !== null) el.textContent = String(txt); return el; }
  function mkSvgIcon(paths, size) {
    var s = String(size || 13), ns = "http://www.w3.org/2000/svg";
    var svg = document.createElementNS(ns, "svg");
    svg.setAttribute("width", s); svg.setAttribute("height", s); svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none"); svg.setAttribute("stroke", "currentColor"); svg.setAttribute("stroke-width", "1.9");
    svg.setAttribute("stroke-linecap", "round"); svg.setAttribute("stroke-linejoin", "round"); svg.setAttribute("aria-hidden", "true");
    (paths || []).forEach(function (d) { var p = document.createElementNS(ns, "path"); p.setAttribute("d", d); svg.appendChild(p); });
    return svg;
  }
  function toast(msg) { var api = getApi(); if (api && typeof api.showToast === "function") api.showToast(msg); }
  function digitsOnly(raw) { return String(raw || "").replace(/\D+/g, ""); }
  function loadListings() { try { var p = JSON.parse(window.localStorage.getItem(STORE_KEY) || "[]"); return Array.isArray(p) ? p : []; } catch (_e) { return []; } }
  function saveListings(list) { try { window.localStorage.setItem(STORE_KEY, JSON.stringify(list.slice(0, 80))); } catch (_e) {} }
  function getActiveUserName() { var api = getApi(); return (api && api.state && api.state.activeUser && (api.state.activeUser.name || api.state.activeUser.fullName)) || ""; }
  function getFollowersCount() { var api = getApi(); return Math.max(0, Number(api && api.state && api.state.activeUser && api.state.activeUser.followersCount) || 0); }
  function isPaidAdsUnlocked() { return Boolean(window.SousaLiquidityGate && typeof window.SousaLiquidityGate.isUnlocked === "function" && window.SousaLiquidityGate.isUnlocked()); }
  function trackAdEvent(tipo, item) {
    if (!window.SousaMetricasAnunciante || typeof window.SousaMetricasAnunciante.track !== "function") return;
    var addr = String((item && item.address) || "Itinga do Pará - PA");
    var ufMatch = addr.match(/\b([A-Z]{2})\b/);
    window.SousaMetricasAnunciante.track(tipo, { anuncio_id: (item && item.id) || "geral", cidade: addr.split("—").pop().split("-")[0].trim() || "Itinga do Pará", uf: ufMatch ? ufMatch[1] : "PA" });
  }
  function fmtExpiryBr(iso) {
    if (!iso) return "";
    var d = new Date(iso);
    return isNaN(d.getTime()) ? "" : " · até " + String(d.getDate()).padStart(2, "0") + "/" + String(d.getMonth() + 1).padStart(2, "0");
  }

  function buildWhatsAppHref(rawPhone, itemName, businessName) {
    var digits = digitsOnly(rawPhone);
    if (digits.length < 10) return "";
    if (digits.length <= 11 && digits.indexOf("55") !== 0) digits = "55" + digits;
    var label = businessName ? itemName + " (" + businessName + ")" : itemName;
    return "https://wa.me/" + digits + "?text=" + encodeURIComponent("Olá! Vi seu anúncio de " + label + " na SOUSA Sphere e gostaria de mais informações.");
  }

  function openShareListing(item) {
    var txt = (item.businessName ? item.businessName + " — " : "") + item.itemName + (item.price ? " (" + item.price + ")" : "") + (item.address ? " · " + item.address : "") + ". Confira nos Classificados da SOUSA Sphere!";
    if (window.SousaUniversalShare && typeof window.SousaUniversalShare.open === "function") {
      window.SousaUniversalShare.open({ postId: item.id, author: item.businessName || item.advertiserName || "SOUSA Sphere", title: item.itemName + " — Classificados SOUSA Sphere", text: txt, url: "https://sousasphere.com/#oferta-" + encodeURIComponent(item.id) });
      return;
    }
    toast("Cartão pronto para compartilhar no WhatsApp, Facebook e Telegram!");
  }

  function renderListingCard(item, allList) {
    var card = mk("article", "sc-mkt-card" + (item.sponsored ? " is-sponsored" : ""));
    var top = mk("div", "sc-mkt-card-top");
    top.appendChild(mk("span", "sc-mkt-cat-tag", item.category || "Oferta Aberta"));
    if (item.sponsored) {
      var sp = mk("span", "sc-mkt-sponsored-tag", "Patrocinado" + fmtExpiryBr(item.boostExpiresAt));
      sp.title = "Anúncio impulsionado pelo SOUSA Ads (conformidade CDC/CONAR)";
      top.appendChild(sp);
    }
    card.appendChild(top);
    card.appendChild(mk("h3", "sc-mkt-card-title", item.itemName));
    card.appendChild(mk("div", "sc-mkt-card-biz", item.businessName ? item.businessName + " · por " + item.advertiserName : "Anunciado por " + item.advertiserName));
    if (item.price) card.appendChild(mk("div", "sc-mkt-card-price", item.price));
    card.appendChild(mk("p", "sc-mkt-card-desc", item.description));

    var meta = mk("div", "sc-mkt-card-meta");
    if (item.address) {
      var addrRow = mk("span", "sc-mkt-meta-row");
      addrRow.style.display = "inline-flex"; addrRow.style.alignItems = "center"; addrRow.style.gap = "5px";
      addrRow.appendChild(mkSvgIcon(["M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z", "M12 10m-3 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0"], 13));
      addrRow.appendChild(mk("span", "", item.address + (item.reference ? " · Ref.: " + item.reference : "")));
      meta.appendChild(addrRow);
    }
    if (item.hours) {
      var hrRow = mk("span", "sc-mkt-meta-row");
      hrRow.style.display = "inline-flex"; hrRow.style.alignItems = "center"; hrRow.style.gap = "5px";
      hrRow.appendChild(mkSvgIcon(["M12 6v6l4 2", "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Z"], 13));
      hrRow.appendChild(mk("span", "", "Horário: " + item.hours));
      meta.appendChild(hrRow);
    }
    if (meta.childNodes.length) card.appendChild(meta);

    var revBox = mk("div", "sc-mkt-reviews"), reviews = Array.isArray(item.reviews) ? item.reviews : [];
    revBox.appendChild(mk("strong", "sc-mkt-review-item", "Depoimentos verificados da comunidade (" + reviews.length + ")"));
    reviews.slice(-2).forEach(function (r) {
      var rv = mk("div", "sc-mkt-review-item");
      rv.style.display = "flex"; rv.style.alignItems = "flex-start"; rv.style.gap = "5px";
      rv.appendChild(mkSvgIcon(["M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2Z"], 12));
      rv.appendChild(mk("span", "", r.author + ": \"" + r.text + "\""));
      revBox.appendChild(rv);
    });
    var rForm = mk("form", "sc-mkt-review-form"), rInp = mk("input"), rBtn = mk("button", "sc-mkt-mini-btn", "Avaliar");
    rInp.type = "text"; rInp.maxLength = 140; rInp.placeholder = "Deixar depoimento sobre este serviço ou comércio..."; rBtn.type = "submit";
    rForm.appendChild(rInp); rForm.appendChild(rBtn);
    rForm.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var txt = rInp.value.trim(); if (txt.length < 3) return;
      var hosp = getHosp();
      if (hosp) { var chk = hosp.validateMarketplaceSafety(txt); if (!chk.allowed) { toast(chk.reason); return; } }
      item.reviews = Array.isArray(item.reviews) ? item.reviews : [];
      item.reviews.push({ author: getActiveUserName() || "Visitante da Comunidade", text: txt, at: new Date().toISOString() });
      saveListings(allList); toast("Depoimento registrado com sucesso!"); renderMarketplace();
    });
    revBox.appendChild(rForm); card.appendChild(revBox);

    var acts = mk("div", "sc-mkt-card-actions"), waHref = buildWhatsAppHref(item.whatsapp, item.itemName, item.businessName);
    if (waHref) {
      var aWa = mk("a", "sc-mkt-wa-btn", "Chamar no WhatsApp");
      aWa.href = waHref; aWa.target = "_blank"; aWa.rel = "noopener noreferrer";
      aWa.addEventListener("click", function () { trackAdEvent("LEAD_CHAT", item); });
      acts.appendChild(aWa);
    }
    var btnShare = mk("button", "sc-mkt-mini-btn", "Compartilhar"); btnShare.type = "button";
    btnShare.addEventListener("click", function () { trackAdEvent("CLIQUE", item); openShareListing(item); }); acts.appendChild(btnShare);
    var unlocked = isPaidAdsUnlocked();
    if (unlocked) {
      var boostLabel = item.sponsored ? "Impulsionado" : "Impulsionar via Pix (R$ 6/dia)";
      var btnBoost = mk("button", "sc-mkt-mini-btn is-boost", boostLabel); btnBoost.type = "button";
      btnBoost.addEventListener("click", function () {
        trackAdEvent("CLIQUE", item);
        if (window.SousaAdsBoost && typeof window.SousaAdsBoost.open === "function") window.SousaAdsBoost.open({ listingId: item.id, title: item.itemName, advertiserName: item.businessName || item.advertiserName });
      });
      acts.appendChild(btnBoost);
    }
    card.appendChild(acts);
    return card;
  }

  function buildComposerSection(listings) {
    var form = mk("form", "sc-mkt-composer" + (composerOpen ? "" : " is-collapsed")); form.id = "mktPublishForm";
    form.appendChild(mk("h3", "sc-mkt-card-title", "Publicar Oferta, Comércio ou Serviço Gratuito"));
    var grid = mk("div", "sc-mkt-form-grid");
    function addField(id, label, ph, full, isTa, def) {
      var w = mk("div", "sc-mkt-field" + (full ? " is-full" : "")), l = mk("label", "", label), i = mk(isTa ? "textarea" : "input");
      l.setAttribute("for", id); i.id = id; i.placeholder = ph; if (!isTa) i.type = "text"; else i.rows = 4; if (def) i.value = def;
      w.appendChild(l); w.appendChild(i); grid.appendChild(w); return i;
    }

    var inpItem = addField("mktItemName", "Produto ou serviço (nome exato) *", "Ex.: Ovos de codorna frescos, Manicure a domicílio, Auxílio Imposto de Renda, Farmácia 24h...", false, false, "");
    var inpBiz = addField("mktBusinessName", "Nome oficial da loja, salão ou profissional", "Ex.: Salão Beleza Real, Farmácia Central, Oficina do João...", false, false, "");
    var inpCat = addField("mktCategory", "Categoria livre (qualquer item ou serviço lícito)", "Ex.: Comércio Local, Beleza, Produção Rural, Imposto de Renda, Veículos...", false, false, "Comércio Local & Lojas");
    var inpPrice = addField("mktPrice", "Preço ou faixa (opcional)", "Ex.: R$ 25,00 / A combinar / Sob consulta", false, false, "");
    var inpAddr = addField("mktAddress", "Endereço / Bairro / Cidade", "Ex.: Rua Principal, Centro — Itinga do Pará - PA", false, false, "Itinga do Pará - PA");
    var inpRef = addField("mktReference", "Ponto de referência e horário de atendimento", "Ex.: Próximo à praça · Seg a Sáb, 08h às 19h", false, false, "");
    var inpWa = addField("mktWhatsapp", "WhatsApp para contato direto (DDD + número)", "Ex.: 91999999999 (usado apenas no botão deste anúncio)", true, false, "");
    var inpDesc = addField("mktDescription", "Descrição envolvente do anúncio *", "Descreva os detalhes ou clique abaixo para a SOUSA IA redigir para você.", true, true, "");
    form.appendChild(grid);

    var iaBar = mk("div", "sc-mkt-ia-bar");
    iaBar.appendChild(mk("span", "sc-mkt-ia-hint", "Redator SOUSA IA: escreve anúncios acolhedores chamando você e seu cliente pelo nome, destacando o produto e sua loja."));
    var btnIaDraft = mk("button", "sc-mkt-btn-gold", isFounder() ? "Criar Anúncio Envolvente com SOUSA IA (0800)" : "Criar Anúncio Envolvente com SOUSA IA"); btnIaDraft.type = "button";
    btnIaDraft.addEventListener("click", function () {
      var hosp = getHosp(); if (!hosp) return;
      var adv = getActiveUserName() || "Anunciante";
      var res = hosp.buildEngagingAdCopy({ advertiserName: adv, visitorName: adv, itemName: inpItem.value, businessName: inpBiz.value, address: inpAddr.value, reference: inpRef.value, price: inpPrice.value, details: inpDesc.value });
      if (res.blocked) { toast(res.reason); return; }
      inpDesc.value = res.copy; toast("Texto envolvente criado pela SOUSA IA! Revise e publique quando quiser.");
    });
    iaBar.appendChild(btnIaDraft); form.appendChild(iaBar);

    var statusEl = mk("div", "sc-alert"); statusEl.setAttribute("role", "status"); form.appendChild(statusEl);
    var submitRow = mk("div", "sc-mkt-hero-actions");
    var btnPub = mk("button", "sc-mkt-btn-navy", "Publicar gratuitamente nos Classificados"); btnPub.type = "submit";
    var btnCancel = mk("button", "sc-mkt-mini-btn", "Fechar formulário"); btnCancel.type = "button";
    btnCancel.addEventListener("click", function () { composerOpen = false; renderMarketplace(); });
    submitRow.appendChild(btnPub); submitRow.appendChild(btnCancel); form.appendChild(submitRow);

    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var itemName = inpItem.value.trim(), desc = inpDesc.value.trim();
      if (itemName.length < 3 || desc.length < 8) { statusEl.className = "sc-alert is-error"; statusEl.textContent = "Informe o nome do produto ou serviço e uma breve descrição."; return; }
      var hosp = getHosp();
      if (hosp) {
        var safety = hosp.validateMarketplaceSafety([itemName, inpBiz.value, inpCat.value, desc, inpAddr.value].join(" "));
        if (!safety.allowed) { statusEl.className = "sc-alert is-error"; statusEl.textContent = safety.reason; toast(safety.reason); return; }
      }
      listings.unshift({
        id: "mkt-" + Date.now(), itemName: itemName, businessName: inpBiz.value.trim(), advertiserName: getActiveUserName() || "Membro da Comunidade",
        category: inpCat.value.trim() || "Oferta Aberta", price: inpPrice.value.trim(), address: inpAddr.value.trim(), reference: inpRef.value.trim(),
        hours: "", whatsapp: digitsOnly(inpWa.value), description: desc, sponsored: false, reviews: [], createdAt: new Date().toISOString()
      });
      saveListings(listings); composerOpen = false; toast("Oferta publicada gratuitamente em Classificados & Ofertas!"); renderMarketplace();
    });
    return form;
  }

  function renderMarketplace() {
    var mount = document.getElementById("classificadosMount"); if (!mount) return;
    clearNode(mount);
    var listings = loadListings(), founder = isFounder(), shell = mk("div", "sc-mkt-shell");

    var hero = mk("div", "sc-mkt-hero"), hText = mk("div");
    hText.appendChild(mk("div", "sc-mkt-kicker", "CLASSIFICADOS & OFERTAS · GUIA COMERCIAL ABERTO E GRATUITO"));
    hText.appendChild(mk("h1", "sc-mkt-title", "Divulgue qualquer produto, comércio local ou serviço do dia a dia."));
    hText.appendChild(mk("p", "sc-mkt-sub", "Lojas, farmácias, salões, barbearias, manicures, diaristas, oficinas, produção rural/caseira, veículos, imóveis e serviços práticos como Imposto de Renda, guias e currículos — com WhatsApp direto e proteção contra itens ilícitos."));
    hero.appendChild(hText);

    var hActs = mk("div", "sc-mkt-hero-actions");
    var btnNew = mk("button", "sc-mkt-btn-gold", composerOpen ? "Ocultar formulário" : "+ Anunciar Grátis"); btnNew.type = "button"; btnNew.id = "btn-criar-anuncio";
    btnNew.addEventListener("click", function () { composerOpen = !composerOpen; renderMarketplace(); });
    var unlockedTop = isPaidAdsUnlocked();
    hActs.appendChild(btnNew);
    var btnExecAds = mk("button", "sc-mkt-btn-outline", "Mídia Kit Corporativo"); btnExecAds.type = "button";
    btnExecAds.addEventListener("click", function () { var api = getApi(); if (api && typeof api.switchView === "function") api.switchView("sousa-ads"); });
    hActs.appendChild(btnExecAds);
    if (unlockedTop) {
      var btnBoostTop = mk("button", "sc-mkt-btn-outline", "Impulsionar via Pix (a partir de R$ 6,00/dia)"); btnBoostTop.type = "button";
      btnBoostTop.addEventListener("click", function () { if (window.SousaAdsBoost) window.SousaAdsBoost.open({ listingId: "destaque-local", title: "Destaque na SOUSA Sphere", advertiserName: getActiveUserName() || "Anunciante" }); });
      hActs.appendChild(btnBoostTop);
    }
    hero.appendChild(hActs); shell.appendChild(hero);
    shell.appendChild(buildComposerSection(listings));

    var tb = mk("div", "sc-mkt-toolbar"), sRow = mk("div", "sc-mkt-search-row"), sInp = mk("input", "sc-mkt-search-input");
    sInp.type = "search"; sInp.value = searchQuery; sInp.placeholder = "Buscar farmácia, manicure, ovos de codorna, oficina, Imposto de Renda, loja...";
    sInp.addEventListener("input", function () { searchQuery = sInp.value.trim(); renderListOnly(); });
    sRow.appendChild(sInp); tb.appendChild(sRow);

    var catRow = mk("div", "sc-mkt-cats");
    SUGGESTED_CATS.forEach(function (cat) {
      var b = mk("button", "sc-mkt-cat-btn" + (activeCat === cat ? " is-active" : ""), cat); b.type = "button";
      b.addEventListener("click", function () { activeCat = cat; renderMarketplace(); }); catRow.appendChild(b);
    });
    tb.appendChild(catRow); shell.appendChild(tb);

    var listHost = mk("div", "sc-mkt-grid");
    function renderListOnly() {
      clearNode(listHost);
      var q = searchQuery.toLowerCase();
      var filtered = listings.filter(function (it) {
        var catOk = activeCat === "Todos" || String(it.category || "").toLowerCase().indexOf(activeCat.split(" ")[0].toLowerCase()) !== -1;
        var hay = [it.itemName, it.businessName, it.category, it.address, it.description, it.advertiserName].join(" ").toLowerCase();
        return catOk && (!q || hay.indexOf(q) !== -1);
      });
      if (!filtered.length) {
        var empty = mk("div", "sc-mkt-card"); empty.style.gridColumn = "1 / -1";
        empty.appendChild(mk("h3", "sc-mkt-card-title", listings.length ? "Nenhuma oferta encontrada para essa busca" : "Espaço aberto e gratuito para os primeiros anunciantes reais"));
        empty.appendChild(mk("p", "sc-mkt-card-desc", "Clique em \"+ Anunciar Grátis\" acima e use a SOUSA IA para divulgar sua loja, serviço autônomo ou produção local."));
        listHost.appendChild(empty); return;
      }
      filtered.forEach(function (it) { listHost.appendChild(renderListingCard(it, listings)); });
      if (filtered.length && !mount.dataset.impTracked) { mount.dataset.impTracked = "1"; trackAdEvent("IMPRESSAO", filtered[0]); }
    }
    renderListOnly(); shell.appendChild(listHost);

    var followers = getFollowersCount(), pBox = mk("div", "sc-mkt-page-box");
    pBox.appendChild(mk("strong", "sc-mkt-card-title", "Conversão Gratuita para Página Comercial (5.000 seguidores orgânicos)"));
    pBox.appendChild(mk("p", "sc-mkt-card-desc", "Seu progresso atual: " + followers.toLocaleString("pt-BR") + " / 5.000 seguidores. Ao atingir a meta, a conversão gratuita para Página Comercial é liberada automaticamente no seu Perfil."));
    shell.appendChild(pBox);

    var aff = mk("div", "sc-mkt-aff-box");
    aff.appendChild(mk("strong", "sc-mkt-card-title", "Vitrine Automática de Afiliados · Mercado Livre, Shopee e Amazon"));
    aff.appendChild(mk("p", "sc-mkt-card-desc", founder
      ? "Integrada ao AfiliadosPro + Robô SOUSAILEON · Links de afiliado em espera (Standby Local) até o deploy oficial e cadastro do domínio sousasphere.com."
      : "Seleção de ofertas parceiras em preparação — será ativada automaticamente no lançamento oficial da SOUSA Sphere."));
    var aGrid = mk("div", "sc-mkt-aff-grid");
    [
      { badge: "Mercado Livre · Em breve", title: "Ofertas Selecionadas Mercado Livre", note: "Vitrine sincronizada em preparação para o catálogo oficial." },
      { badge: "Shopee · Em breve", title: "Achados & Cupons Shopee", note: "Curadoria de utilidades do cotidiano para a comunidade." },
      { badge: "Amazon · Em breve", title: "Livros, Tecnologia & Casa Amazon", note: "Seleção de ofertas e leituras recomendadas em preparação." }
    ].forEach(function (p) {
      var c = mk("div", "sc-mkt-aff-card");
      c.appendChild(mk("span", "sc-mkt-aff-badge", p.badge)); c.appendChild(mk("div", "sc-mkt-aff-title", p.title)); c.appendChild(mk("div", "sc-mkt-aff-note", p.note));
      aGrid.appendChild(c);
    });
    aff.appendChild(aGrid); shell.appendChild(aff); mount.appendChild(shell);
  }

  function markListingSponsored(listingId, boostExpiresAt) {
    var list = loadListings(), changed = false;
    for (var i = 0; i < list.length; i++) if (list[i].id === listingId) { list[i].sponsored = true; if (boostExpiresAt) list[i].boostExpiresAt = boostExpiresAt; changed = true; break; }
    if (changed) { saveListings(list); renderMarketplace(); }
  }

  function initMarketplace() {
    renderMarketplace();
    document.addEventListener("sousa:ad-boosted", function (ev) { if (ev && ev.detail && ev.detail.listingId) markListingSponsored(ev.detail.listingId, ev.detail.boostExpiresAt || ""); });
    document.addEventListener("sousa:profile-updated", renderMarketplace);
    document.addEventListener("sousa:liquidity-updated", renderMarketplace);
    window.SousaMarketplace = {
      render: renderMarketplace, getListings: loadListings,
      openWithSearch: function (q) { searchQuery = String(q || ""); activeCat = "Todos"; var api = getApi(); if (api && typeof api.switchView === "function") api.switchView("classificados"); renderMarketplace(); }
    };
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initMarketplace);
  else initMarketplace();
})();
