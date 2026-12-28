/* SOUSA SPHERE — Vitrine Soberana, Prévia Interativa Sousa Messenger & Fluidez de Mídia (SSOT <= 350 linhas) */
(function () {
  "use strict";

  var AFFILIATE_TAG = "ELIASPEREIRADESOUSA";

  function getApi() { return window.SousaSphereAPI || null; }
  function isFounderSession() {
    return !(window.SousaSessionGuard && typeof window.SousaSessionGuard.isUser01Session === "function" && !window.SousaSessionGuard.isUser01Session());
  }

  function mk(tag, cls, text) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text !== undefined && text !== null) el.textContent = text;
    return el;
  }

  function clearNode(node) {
    while (node && node.firstChild) node.removeChild(node.firstChild);
  }

  /* Fase2: conversao delegada ao profile-editor (duplicata removida). */
  function profileEditor() { return window.SousaProfileEditor || null; }
  function minFollowers() { var p = profileEditor(); return p && p.minFollowers() ? p.minFollowers() : 5000; }
  function getFollowersCount() { var p = profileEditor(); return p && typeof p.getFollowersCount === "function" ? p.getFollowersCount() : 0; }
  function isCommercialMode() { var p = profileEditor(); return !!(p && typeof p.isCommercialMode === "function" && p.isCommercialMode()); }
  function toggleCommercialMode() { var p = profileEditor(); if (p && typeof p.toggleCommercialMode === "function") p.toggleCommercialMode(); else renderVitrine(); }
  function openSaberQuick(query) {
    if (window.SousaEnciclopediaViva && typeof window.SousaEnciclopediaViva.open === "function") {
      window.SousaEnciclopediaViva.open(query || "", "");
      return;
    }
    var btn = document.getElementById("btnTopEnciclopediaViva");
    if (btn) btn.click();
  }

  function openContactsSync() {
    if (window.SousaContactsSync && typeof window.SousaContactsSync.openModal === "function") {
      window.SousaContactsSync.openModal("whatsapp");
      return;
    }
    var api = getApi();
    if (api && typeof api.switchView === "function") api.switchView("comunidades");
  }

  function openMessengerWithDraft(text) {
    var api = getApi();
    var clean = String(text || "").trim();
    if (window.SousaMessengerPro && typeof window.SousaMessengerPro.openOrCreateThread === "function") {
      window.SousaMessengerPro.openOrCreateThread("SOUSA IA & Enciclopédia Viva", isFounderSession() ? "Oficial · @Saber · saber_guard" : "Assistente Oficial · @Saber", clean);
    }
    if (api && typeof api.switchView === "function") api.switchView("mensagens");
    if (clean) {
      var input = document.getElementById("messageInput");
      if (input) { input.value = clean; input.focus(); }
      if (api && typeof api.showToast === "function") {
        api.showToast("Mensagem preparada no Sousa Messenger com SOUSA IA & Enciclopédia Viva.");
      }
    }
  }

  function launchWebRtcCall(kind) {
    var api = getApi();
    if (window.SousaMessengerDock && typeof window.SousaMessengerDock.openCall === "function") {
      window.SousaMessengerDock.openCall(kind === "video" ? "video" : "audio");
      return;
    }
    if (api && typeof api.switchView === "function") api.switchView("mensagens");
    if (api && typeof api.showToast === "function") {
      api.showToast(kind === "video" ? "Chamada de vídeo WebRTC pronta no Sousa Messenger." : "Chamada de áudio WebRTC pronta no Sousa Messenger.");
    }
  }

  function buildActionButton(opts) {
    var btn = mk("button", "sc-vitrine-action-btn" + (opts.variant ? " " + opts.variant : ""));
    btn.type = "button";
    if (opts.id) btn.id = opts.id;
    btn.appendChild(mk("span", "sc-vitrine-action-title", opts.title));
    btn.appendChild(mk("span", "sc-vitrine-action-sub", opts.sub));
    btn.addEventListener("click", opts.onClick);
    return btn;
  }

  function renderVitrine() {
    var mount = document.getElementById("vitrineSoberanaMount");
    if (!mount) return;
    clearNode(mount);

    var founder = isFounderSession();
    var commercial = isCommercialMode();
    var followers = getFollowersCount();
    var unlocked = followers >= minFollowers();
    var card = mk("div", "sc-vitrine-card");
    var grid = mk("div", "sc-vitrine-grid");

    var main = mk("div", "sc-vitrine-main");
    var headWrap = mk("div", "sc-vitrine-crest-row");
    var crestBox = mk("div", "sc-vitrine-crest-box");
    var crestImg = mk("img", "sc-vitrine-crest-img");
    crestImg.src = "assets/images/sousa_2_0_brasao_oficial.svg";
    crestImg.alt = "Brasão Oficial SOUSA 2.0";
    crestImg.width = 84;
    crestImg.height = 90;
    crestImg.setAttribute("decoding", "async");
    crestImg.setAttribute("referrerpolicy", "no-referrer");
    crestBox.appendChild(crestImg);
    headWrap.appendChild(crestBox);

    var headCopy = mk("div", "sc-vitrine-head-copy");
    var eyebrow = mk("div", "sc-vitrine-eyebrow");
    eyebrow.appendChild(mk("span", "sc-vitrine-seal-dot"));
    eyebrow.appendChild(document.createTextNode(founder
      ? "Brasão Oficial · SOUSA 2.0 · 10 redes em experiência unificada · Standby Local 0800"
      : "Brasão Oficial · SOUSA 2.0 · Rede social, mensagens e conhecimento"));
    headCopy.appendChild(eyebrow);
    headCopy.appendChild(mk("h2", "sc-vitrine-title", "Convivência real, comunidades regionais e negócios sem algoritmo hostil."));
    headCopy.appendChild(mk("p", "sc-vitrine-desc", founder
      ? "Perfil em bloco único (conversão para Página ao completar 5.000 seguidores), feed cronológico leve com selo transparente de IA, Sousa Messenger WebRTC e Enciclopédia Viva (@Saber) isolada pelo saber_guard."
      : "Seu perfil em bloco único (converta em Página ao completar 5.000 seguidores), feed cronológico leve, Sousa Messenger para conversas e chamadas, além da SOUSA IA e Saber / Conhecimento."));
    headWrap.appendChild(headCopy);
    main.appendChild(headWrap);

    var actions = mk("div", "sc-vitrine-actions");
    actions.appendChild(buildActionButton({
      id: "btnVitrineCommercialToggle",
      variant: commercial ? "is-gold" : "is-primary",
      title: commercial
        ? "Página Comercial Ativa"
        : unlocked
          ? "Converter em Página Comercial"
          : "Página Comercial (5.000 seguidores)",
      sub: commercial
        ? "Clique para voltar ao perfil pessoal"
        : unlocked
          ? "Meta de 5.000 seguidores atingida · Liberado"
          : followers.toLocaleString("pt-BR") + " / 5.000 seguidores · Faltam " + (minFollowers() - followers).toLocaleString("pt-BR"),
      onClick: toggleCommercialMode
    }));
    actions.appendChild(buildActionButton({
      id: "btnVitrineEnciclopedia",
      variant: "is-gold",
      title: founder ? "Enciclopédia Viva (@Saber)" : "Saber / Conhecimento",
      sub: founder ? "Conhecimento mundial · saber_guard ativo" : "Pesquisa rápida com fontes verificadas",
      onClick: function () { openSaberQuick(""); }
    }));
    actions.appendChild(buildActionButton({
      id: "btnVitrineComunidadesUsb",
      title: founder ? "Comunidades & Contatos USB" : "Comunidades & Contatos",
      sub: founder ? "Grupos regionais e sincronia local" : "Grupos da sua região e amigos",
      onClick: openContactsSync
    }));
    actions.appendChild(buildActionButton({
      id: "btnVitrineAdsAfiliados",
      title: founder ? "Sousa Ads & AfiliadosPro" : "Divulgar & Selo Dourado",
      sub: founder ? ("Selo Dourado · Tag " + AFFILIATE_TAG) : "Anúncios locais e verificação de conta",
      onClick: function () { var api = getApi(); if (api && typeof api.switchView === "function") api.switchView("sousa-ads"); }
    }));
    main.appendChild(actions);

    var foot = mk("div", "sc-vitrine-foot");
    var links = mk("div", "sc-vitrine-links");
    var linkCronos = mk("a", "sc-vitrine-link", "Sousa 20 Cronos");
    linkCronos.href = "https://www.sousa20cronos.com.br/?ref=" + AFFILIATE_TAG;
    linkCronos.target = "_blank";
    linkCronos.rel = "noopener noreferrer";

    var linkBlog = mk("a", "sc-vitrine-link", "� Tecnologia Viva ↗");
    linkBlog.href = "https://eliaspereiradesousa77.blogspot.com/?ref=" + AFFILIATE_TAG;
    linkBlog.target = "_blank";
    linkBlog.rel = "noopener noreferrer";

    var btnAuth = mk("button", "sc-footer-link", "Cadastro & Verificação Multi-Canal");
    btnAuth.type = "button";
    btnAuth.addEventListener("click", function () { var api = getApi(); if (api && typeof api.switchView === "function") api.switchView("cadastro"); });

    links.appendChild(linkCronos);
    links.appendChild(mk("span", "", "·"));
    links.appendChild(linkBlog);
    links.appendChild(mk("span", "", "·"));
    links.appendChild(btnAuth);
    foot.appendChild(links);
    if (founder) foot.appendChild(mk("span", "sc-mono", "Tag: " + AFFILIATE_TAG));
    main.appendChild(foot);

    var msgr = mk("div", "sc-vitrine-msgr");
    var mHead = mk("div", "sc-vitrine-msgr-head");
    var mWho = mk("div", "sc-vitrine-msgr-who");
    mWho.appendChild(mk("span", "sc-vitrine-msgr-avatar", "IA"));
    var mInfo = mk("div");
    mInfo.appendChild(mk("div", "sc-vitrine-msgr-name", "Sousa Messenger · SOUSA IA"));
    mInfo.appendChild(mk("div", "sc-vitrine-msgr-meta", founder
      ? "Fixado no topo · Chat, Áudio e Vídeo WebRTC"
      : "Chat, Áudio e Vídeo · SOUSA IA"));
    mWho.appendChild(mInfo);

    var callRow = mk("div", "sc-vitrine-call-row");
    var btnAudio = mk("button", "sc-vitrine-call-btn", "Áudio");
    btnAudio.type = "button";
    btnAudio.setAttribute("aria-label", "Iniciar chamada de áudio WebRTC no Sousa Messenger");
    btnAudio.addEventListener("click", function () { launchWebRtcCall("audio"); });

    var btnVideo = mk("button", "sc-vitrine-call-btn", "Vídeo");
    btnVideo.type = "button";
    btnVideo.setAttribute("aria-label", "Iniciar chamada de vídeo WebRTC no Sousa Messenger");
    btnVideo.addEventListener("click", function () { launchWebRtcCall("video"); });

    callRow.appendChild(btnAudio);
    callRow.appendChild(btnVideo);
    mHead.appendChild(mWho);
    mHead.appendChild(callRow);
    msgr.appendChild(mHead);

    var bubbles = mk("div", "sc-vitrine-msgr-bubbles");
    bubbles.appendChild(mk("div", "sc-vitrine-bubble is-ai", "Olá! Sou a SOUSA IA & Enciclopédia Viva. Mencione @Saber no feed ou envie uma mensagem aqui para conversar com fontes verificadas."));
    bubbles.appendChild(mk("div", "sc-vitrine-bubble is-user", "Quero abrir o Sousa Messenger e explorar minha rede com segurança."));
    msgr.appendChild(bubbles);

    var form = mk("form", "sc-vitrine-msgr-form");
    var input = mk("input", "sc-vitrine-msgr-input");
    input.type = "text";
    input.maxLength = 240;
    input.placeholder = founder
      ? "Pergunte ao @Saber ou inicie no Sousa Messenger..."
      : "Escreva uma mensagem para o Sousa Messenger...";
    input.setAttribute("aria-label", "Mensagem rápida para o Sousa Messenger");

    var sendBtn = mk("button", "sc-vitrine-msgr-send", "Enviar");
    sendBtn.type = "submit";
    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var val = input.value.trim();
      if (/^@(saber|enciclopedia)\b/i.test(val)) openSaberQuick(val.replace(/^@(saber|enciclopedia)\s*/i, ""));
      else openMessengerWithDraft(val);
      input.value = "";
    });
    form.appendChild(input);
    form.appendChild(sendBtn);
    msgr.appendChild(form);

    var mFoot = mk("div", "sc-vitrine-msgr-foot");
    mFoot.appendChild(mk("span", "", founder ? "Proteção SOUSA_GUARDIAN · LGPD & ECA" : "Conversa segura no Sousa Messenger"));
    var btnFullMsgr = mk("button", "sc-footer-link", "Abrir Messenger completo");
    btnFullMsgr.type = "button";
    btnFullMsgr.addEventListener("click", function () { openMessengerWithDraft(""); });
    mFoot.appendChild(btnFullMsgr);
    msgr.appendChild(mFoot);

    grid.appendChild(main);
    grid.appendChild(msgr);
    card.appendChild(grid);
    mount.appendChild(card);
  }

  function applyLightweightMediaAttrs(root) {
    var imgs = (root || document).querySelectorAll("img");
    for (var i = 0; i < imgs.length; i++) {
      var img = imgs[i];
      if (!img.getAttribute("decoding")) img.setAttribute("decoding", "async");
      if (!img.getAttribute("loading") && !img.closest(".sc-topbar, .sc-global-cover-wrap")) {
        img.setAttribute("loading", "lazy");
      }
    }
  }

  function startMediaFluidityObserver() {
    applyLightweightMediaAttrs(document);
    if (typeof MutationObserver !== "function" || !document.body) return;
    var scheduled = false;
    var observer = new MutationObserver(function () {
      if (scheduled) return;
      scheduled = true;
      window.requestAnimationFrame(function () {
        scheduled = false;
        applyLightweightMediaAttrs(document);
      });
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  function initVitrineSoberana() {
    try { renderVitrine(); } catch (_e) {}
    try { startMediaFluidityObserver(); } catch (_e) {}
    window.SousaVitrineSoberana = {
      MIN_FOLLOWERS_FOR_PAGE: minFollowers(),
      render: renderVitrine,
      toggleCommercialMode: toggleCommercialMode,
      affiliateTag: AFFILIATE_TAG
    };
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initVitrineSoberana);
  else initVitrineSoberana();
})();
/* Plug marketplace-usb-bridge: opcional e removível. Sem bridge ou sem
   produtos, a vitrine segue exatamente como antes (fallback soberano). */
(function () {
  "use strict";
  var tentativas = 0;
  function precoBR(centavos) {
    return (centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  }
  function renderizar(mount, itens) {
    if (document.getElementById("vitrineMarketplaceUsb")) return; // trava duplicidade
    var secao = document.createElement("section");
    secao.id = "vitrineMarketplaceUsb";
    secao.className = "vitrine-marketplace-usb";
    var titulo = document.createElement("h3");
    titulo.textContent = "Ofertas dos marketplaces";
    secao.appendChild(titulo);
    var frag = document.createDocumentFragment(); itens.forEach(function (p) {
      var a = document.createElement("a");
      a.href = p.afiliadoUrl; a.target = "_blank"; a.rel = "noopener sponsored";
      a.className = "vitrine-marketplace-usb-item";
      a.dataset.fonte = p.fonte; a.dataset.produtoId = p.id;
      a.textContent = p.titulo + " — " + precoBR(p.precoCentavos);
      frag.appendChild(a);
    });
    secao.appendChild(frag); mount.appendChild(secao);
  }
  function tentar() {
    tentativas += 1;
    var bridge = window.SousaMarketplaceUsbBridge;
    var mount = document.getElementById("vitrineSoberanaMount");
    if (bridge && mount && !document.getElementById("vitrineMarketplaceUsb")) {
      bridge.listar({ limite: 9 }).then(function (env) {
        if (env && env.itens && env.itens.length) renderizar(mount, env.itens);
      }).catch(function () { /* fallback: vitrine intacta */ });
      return;
    }
    if (tentativas < 20) setTimeout(tentar, 500);
  }
  function agendar() { if ("requestIdleCallback" in window) requestIdleCallback(tentar, { timeout: 2000 }); else setTimeout(tentar, 0); } if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", agendar);
  else agendar();
})();
