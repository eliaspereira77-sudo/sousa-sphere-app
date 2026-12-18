/* SOUSA SPHERE — Compartilhamento Universal Multi-Redes (Lei SSOT <= 350 linhas · zero innerHTML) */
(function () {
  "use strict";

  var BASE_URL = "https://sousasphere.com";
  var currentPayload = null;
  var overlayEl = null;

  function getApi() { return window.SousaSphereAPI || null; }
  function clearNode(n) { while (n && n.firstChild) n.removeChild(n.firstChild); }
  function mk(tag, cls, text) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text !== undefined && text !== null) el.textContent = String(text);
    return el;
  }
  function showMsg(msg) {
    var api = getApi();
    if (api && typeof api.showToast === "function") api.showToast(msg);
  }

  function legacyCopy(str) {
    try {
      var ta = document.createElement("textarea");
      ta.value = str;
      ta.setAttribute("readonly", "readonly");
      ta.style.cssText = "position:fixed;opacity:0;";
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return Boolean(ok);
    } catch (_e) { return false; }
  }

  function copyTextSafe(text) {
    var str = String(text || "");
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      return navigator.clipboard.writeText(str).then(function () { return true; }).catch(function () { return legacyCopy(str); });
    }
    return Promise.resolve(legacyCopy(str));
  }

  function normalizePayload(raw) {
    var r = raw || {};
    var postId = String(r.postId || "sphere");
    var author = String(r.author || "SOUSA Sphere");
    var text = String(r.text || "Conheça a SOUSA Sphere — Praça Digital Soberana.").trim();
    var shortText = text.length > 220 ? text.slice(0, 217) + "..." : text;
    var title = String(r.title || (author + " na SOUSA Sphere"));
    var url = String(r.url || (BASE_URL + "/#post-" + encodeURIComponent(postId)));
    return { postId: postId, author: author, title: title, text: shortText, url: url };
  }

  function buildShareUrl(channelId, payload) {
    var p = normalizePayload(payload);
    var u = encodeURIComponent(p.url);
    var t = encodeURIComponent(p.author + " na SOUSA Sphere: " + p.text);
    var ti = encodeURIComponent(p.title);
    var combined = encodeURIComponent(p.author + " na SOUSA Sphere: " + p.text + " " + p.url);
    var map = {
      telegram: "https://t.me/share/url?url=" + u + "&text=" + t,
      whatsapp: "https://api.whatsapp.com/send?text=" + combined,
      x: "https://twitter.com/intent/tweet?text=" + t + "&url=" + u + "&hashtags=SOUSASphere",
      facebook: "https://www.facebook.com/sharer/sharer.php?u=" + u + "&quote=" + t,
      linkedin: "https://www.linkedin.com/sharing/share-offsite/?url=" + u,
      threads: "https://www.threads.net/intent/post?text=" + combined,
      bluesky: "https://bsky.app/intent/compose?text=" + combined,
      reddit: "https://www.reddit.com/submit?url=" + u + "&title=" + ti,
      pinterest: "https://pinterest.com/pin/create/button/?url=" + u + "&description=" + t,
      gettr: "https://gettr.com/share?text=" + t + "&url=" + u,
      truth: "https://truthsocial.com/share?text=" + t + "&url=" + u,
      gab: "https://gab.com/compose?url=" + u + "&text=" + t,
      email: "mailto:?subject=" + ti + "&body=" + encodeURIComponent(p.author + " na SOUSA Sphere:\n\n" + p.text + "\n\n" + p.url),
      sms: "sms:?body=" + combined
    };
    return map[channelId] || p.url;
  }

  function recordShare(channelId) {
    if (!currentPayload) return;
    document.dispatchEvent(new CustomEvent("sousa:share-completed", {
      detail: { postId: currentPayload.postId, channel: channelId }
    }));
  }

  function closeModal() {
    if (overlayEl) overlayEl.classList.remove("is-open");
  }

  function shareViaNativeOrCopy(label, channelId) {
    if (!currentPayload) return;
    var p = currentPayload;
    var formatted = p.author + " na SOUSA Sphere:\n" + p.text + "\n" + p.url;
    if (navigator.share && typeof navigator.share === "function") {
      navigator.share({ title: p.title, text: p.author + " na SOUSA Sphere: " + p.text, url: p.url })
        .then(function () { recordShare(channelId); showMsg("Compartilhado via " + label + "!"); closeModal(); })
        .catch(function () {
          copyTextSafe(formatted).then(function () { recordShare(channelId); showMsg("Texto e link prontos para colar no " + label + "!"); });
        });
      return;
    }
    copyTextSafe(formatted).then(function () {
      recordShare(channelId);
      showMsg("Texto e link copiados para colar diretamente no " + label + "!");
    });
  }

  function shareToSousaMessenger() {
    var api = getApi();
    if (!api || !api.state || !currentPayload) return;
    var p = currentPayload, convs = api.state.conversations || {}, keys = Object.keys(convs);
    var targetKey = keys[0] || "sousa-ia";
    if (!Array.isArray(convs[targetKey])) convs[targetKey] = [];
    var now = new Date();
    var hm = String(now.getHours()).padStart(2, "0") + ":" + String(now.getMinutes()).padStart(2, "0");
    convs[targetKey].push({ sender: "me", time: hm, text: "Compartilhado da SOUSA Sphere (" + p.author + "): " + p.text + " — " + p.url });
    if (typeof api.persistState === "function") api.persistState();
    if (typeof api.renderMessagesAndNotifs === "function") api.renderMessagesAndNotifs();
    recordShare("sousa-messenger");
    showMsg("Enviado para o Sousa Messenger!");
    closeModal();
  }

  function repostToSphereFeed(quoteText) {
    var api = getApi();
    if (!api || !api.state || !currentPayload) return;
    var p = currentPayload;
    var comment = String(quoteText || "").trim().slice(0, 260);
    if (comment && window.SousaHospitalitySSOT && typeof window.SousaHospitalitySSOT.validatePublicExpressionSafety === "function") {
      var chk = window.SousaHospitalitySSOT.validatePublicExpressionSafety(comment, { autoRedactPii: true });
      if (!chk.allowed) { showMsg(chk.reason); return; }
      comment = chk.sanitizedText || comment;
    }
    var u = api.state.activeUser || { name: "Membro SOUSA Sphere", role: "Membro", profileMode: "human" };
    var body = comment
      ? comment + "\n\n\"" + p.text + "\" — " + p.author + " · " + p.url
      : "Repostando " + p.author + ": \"" + p.text + "\" · " + p.url;
    api.state.posts.unshift({
      id: "post-repost-" + Date.now(), author: u.name, authorRole: u.role || "Membro", authorMode: u.profileMode || "human",
      topic: "Comunidade & Cidade", createdAt: "Agora", publishedAtMs: Date.now(), content: body,
      likes: 0, liked: false, dislikes: 0, disliked: false, views: 1, reach: 1, shares: 0, saves: 0, comments: [], media: null
    });
    if (typeof api.persistState === "function") api.persistState();
    if (typeof api.renderFeed === "function") api.renderFeed();
    recordShare("sousa-repost");
    showMsg(comment ? "Republicado com seu comentário no Feed!" : "Republicado no seu Feed da SOUSA Sphere!");
    closeModal();
  }

  var EXTERNAL_CHANNELS = [
    { id: "telegram", label: "Telegram", badge: "TG", cls: "is-telegram", featured: true },
    { id: "whatsapp", label: "WhatsApp", badge: "WA", cls: "is-whatsapp", featured: true },
    { id: "x", label: "X / Twitter", badge: "X", cls: "is-x" },
    { id: "facebook", label: "Facebook", badge: "f", cls: "is-facebook" },
    { id: "linkedin", label: "LinkedIn", badge: "in", cls: "is-linkedin" },
    { id: "threads", label: "Threads", badge: "@", cls: "is-threads" },
    { id: "bluesky", label: "Bluesky", badge: "BS", cls: "is-bluesky" },
    { id: "reddit", label: "Reddit", badge: "r/", cls: "is-reddit" },
    { id: "pinterest", label: "Pinterest", badge: "P", cls: "is-pinterest" },
    { id: "gettr", label: "Gettr", badge: "GT", cls: "is-gettr" },
    { id: "truth", label: "Truth Social", badge: "TS", cls: "is-truth" },
    { id: "gab", label: "Gab", badge: "gb", cls: "is-gab" }
  ];

  var APP_CHANNELS = [
    { id: "instagram", label: "Instagram", badge: "IG", cls: "is-instagram", mode: "app" },
    { id: "tiktok", label: "TikTok", badge: "TT", cls: "is-tiktok", mode: "app" },
    { id: "kwai", label: "Kwai", badge: "KW", cls: "is-kwai", mode: "app" },
    { id: "email", label: "E-mail", badge: "@", cls: "is-email", mode: "href" },
    { id: "sms", label: "SMS", badge: "SMS", cls: "is-sms", mode: "href" },
    { id: "messenger", label: "Sousa Messenger", badge: "SM", cls: "is-messenger", mode: "messenger" },
    { id: "repost", label: "Repostar Feed", badge: "RP", cls: "is-repost", mode: "repost" },
    { id: "native", label: "Mais Apps", badge: "++", cls: "is-native", mode: "app" }
  ];

  function ensureModal() {
    if (overlayEl) return overlayEl;
    overlayEl = mk("div", "sc-share-overlay");
    overlayEl.id = "sousaUniversalShareModal";
    overlayEl.setAttribute("role", "dialog");
    overlayEl.setAttribute("aria-modal", "true");
    overlayEl.setAttribute("aria-label", "Compartilhar publicação em todas as redes sociais");
    overlayEl.addEventListener("click", function (ev) { if (ev.target === overlayEl) closeModal(); });
    document.body.appendChild(overlayEl);
    document.addEventListener("keydown", function (ev) { if (ev.key === "Escape" && overlayEl && overlayEl.classList.contains("is-open")) closeModal(); });
    return overlayEl;
  }

  function renderModalContent() {
    var root = ensureModal(), p = currentPayload;
    clearNode(root);
    if (!p) return;

    var modal = mk("div", "sc-share-modal");
    var head = mk("div", "sc-share-head"), hWrap = mk("div");
    hWrap.appendChild(mk("h3", "sc-share-title", "Compartilhar em qualquer rede social"));
    hWrap.appendChild(mk("p", "sc-share-sub", "Compatível com Telegram, WhatsApp, X, Facebook, LinkedIn, Instagram, TikTok, Kwai, Threads, Reddit, Bluesky e mais."));
    var btnClose = mk("button", "sc-share-close", "×");
    btnClose.type = "button"; btnClose.setAttribute("aria-label", "Fechar janela de compartilhamento");
    btnClose.addEventListener("click", closeModal);
    head.appendChild(hWrap); head.appendChild(btnClose); modal.appendChild(head);

    var prev = mk("div", "sc-share-preview");
    prev.appendChild(mk("div", "sc-share-preview-author", p.author));
    prev.appendChild(mk("div", "sc-share-preview-text", p.text));
    modal.appendChild(prev);

    var quoteInp = mk("input", "sc-share-quote-input");
    quoteInp.type = "text";
    quoteInp.maxLength = 260;
    quoteInp.placeholder = "Adicione um comentário ao repostar no Feed (opcional)...";
    quoteInp.setAttribute("aria-label", "Comentário opcional para republicação no Feed");
    modal.appendChild(quoteInp);

    var sec1 = mk("div"), grid1 = mk("div", "sc-share-grid");
    sec1.appendChild(mk("div", "sc-share-section-label", "Redes Sociais & Mensageiros Diretos"));
    EXTERNAL_CHANNELS.forEach(function (ch) {
      var a = mk("a", "sc-share-net" + (ch.featured ? " is-featured" : ""));
      a.href = buildShareUrl(ch.id, p); a.target = "_blank"; a.rel = "noopener noreferrer";
      a.setAttribute("data-share-channel", ch.id);
      a.appendChild(mk("span", "sc-share-badge " + ch.cls, ch.badge));
      a.appendChild(mk("span", "", ch.label));
      a.addEventListener("click", function () { recordShare(ch.id); showMsg("Abrindo compartilhamento no " + ch.label + "!"); });
      grid1.appendChild(a);
    });
    sec1.appendChild(grid1); modal.appendChild(sec1);

    var sec2 = mk("div"), grid2 = mk("div", "sc-share-grid");
    sec2.appendChild(mk("div", "sc-share-section-label", "Apps Móveis, E-mail, SMS & SOUSA Sphere"));
    APP_CHANNELS.forEach(function (ch) {
      var el = mk(ch.mode === "href" ? "a" : "button", "sc-share-net");
      el.setAttribute("data-share-channel", ch.id);
      el.appendChild(mk("span", "sc-share-badge " + ch.cls, ch.badge));
      el.appendChild(mk("span", "", ch.label));
      if (ch.mode === "href") {
        el.href = buildShareUrl(ch.id, p);
        el.addEventListener("click", function () { recordShare(ch.id); showMsg("Preparando envio por " + ch.label + "!"); });
      } else {
        el.type = "button";
        el.addEventListener("click", function () {
          if (ch.mode === "messenger") shareToSousaMessenger();
          else if (ch.mode === "repost") repostToSphereFeed(quoteInp.value);
          else shareViaNativeOrCopy(ch.label, ch.id);
        });
      }
      grid2.appendChild(el);
    });
    sec2.appendChild(grid2); modal.appendChild(sec2);

    var linkRow = mk("div", "sc-share-link-row"), linkInp = mk("input", "sc-share-link-input");
    linkInp.type = "text"; linkInp.readOnly = true; linkInp.value = p.url;
    linkInp.setAttribute("aria-label", "Link direto da publicação");
    var copyBtn = mk("button", "sc-share-copy-btn", "Copiar link");
    copyBtn.type = "button";
    copyBtn.addEventListener("click", function () {
      copyTextSafe(p.url).then(function () {
        recordShare("copy-link"); copyBtn.textContent = "Copiado!";
        showMsg("Link direto copiado para compartilhar em qualquer rede!");
        window.setTimeout(function () { copyBtn.textContent = "Copiar link"; }, 1800);
      });
    });
    linkRow.appendChild(linkInp); linkRow.appendChild(copyBtn); modal.appendChild(linkRow);

    var foot = mk("div", "sc-share-footer");
    foot.appendChild(mk("span", "sc-share-note", "Links com pré-visualização compatível (OpenGraph / Telegram / WhatsApp / X)."));
    var nativeBtn = mk("button", "sc-share-native-btn", "Compartilhar via sistema");
    nativeBtn.type = "button";
    nativeBtn.addEventListener("click", function () { shareViaNativeOrCopy("sistema do dispositivo", "native-os"); });
    foot.appendChild(nativeBtn); modal.appendChild(foot);
    root.appendChild(modal);
  }

  function openShareModal(rawPayload) {
    currentPayload = normalizePayload(rawPayload);
    renderModalContent();
    ensureModal().classList.add("is-open");
  }

  function resolvePostPayloadFromButton(btn) {
    var api = getApi();
    if (btn && btn.id === "btnHeroShare") {
      var heroTextEl = document.querySelector("#view-inicio > article.sc-post .sc-post-body");
      return {
        postId: "hero-welcome", author: "SOUSA Sphere Oficial", title: "SOUSA Sphere — Praça Digital Soberana",
        text: heroTextEl ? heroTextEl.textContent.trim().slice(0, 220) : "Bem-vindo à SOUSA Sphere — Praça Digital Soberana.",
        url: BASE_URL + "/#bem-vindo"
      };
    }
    var art = btn && btn.closest ? btn.closest("#feedList article.sc-post") : null;
    if (art && api && api.state && Array.isArray(api.state.posts)) {
      var cards = Array.prototype.slice.call(document.querySelectorAll("#feedList article.sc-post"));
      var post = api.state.posts[cards.indexOf(art)];
      if (post) {
        return {
          postId: post.id, author: post.author || "SOUSA Sphere",
          title: (post.author || "SOUSA Sphere") + " na SOUSA Sphere",
          text: post.content || "Publicação na SOUSA Sphere",
          url: BASE_URL + "/#post-" + encodeURIComponent(post.id)
        };
      }
    }
    return { postId: "sphere", author: "SOUSA Sphere", title: "SOUSA Sphere", text: "Conheça a SOUSA Sphere.", url: BASE_URL };
  }

  function initUniversalShare() {
    try {
      document.addEventListener("click", function (ev) {
        var btn = ev.target && ev.target.closest ? ev.target.closest('.sc-action-btn[data-action="share"], #btnHeroShare') : null;
        if (!btn) return;
        ev.preventDefault(); ev.stopImmediatePropagation();
        btn.classList.add("is-pop");
        openShareModal(resolvePostPayloadFromButton(btn));
      }, true);
      window.SousaUniversalShare = { open: openShareModal, close: closeModal, buildShareUrl: buildShareUrl };
    } catch (_e) {}
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initUniversalShare);
  else initUniversalShare();
})();
