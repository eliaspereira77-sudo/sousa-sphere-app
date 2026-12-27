(function () {
  "use strict"; window.addEventListener("message", function (ev) { if (ev.source !== window.parent) return; var d = ev.data || {}; if (d.type !== "presence-data" || !Array.isArray(d.people)) return; var on = d.people.filter(function (p) { return p.online; }); window.__sousaPresence = d.people; var el = document.getElementById("messengerOnlineSummary"); if (el) el.textContent = on.length ? ("● " + on.length + " online agora · " + on.map(function (p) { return "@" + p.handle; }).join(" · ")) : "○ Ninguém online agora"; }); function __askPresence() { try { window.parent.postMessage({ type: "presence-request" }, window.location.origin); } catch (e) {} } function __ensureMessengerVisible() { document.querySelectorAll('button').forEach(function (b) { var t = (b.textContent || '') + ' ' + (b.getAttribute('aria-label') || ''); if (/Messenger/.test(t) && b.closest('nav,header') === null) { b.style.cssText += ';position:fixed!important;right:16px!important;bottom:96px!important;z-index:9999!important;display:flex!important;visibility:visible!important;opacity:1!important;'; b.setAttribute('aria-label', 'Abrir Sousa Messenger'); if (!/Messenger/.test(b.textContent || '')) b.textContent = '💬 Messenger'; } }); } function __ensureMapsVisible() { return; /* Maps fica so na lista de recursos abaixo do perfil */ var a = document.createElement('a'); a.id = 'sousa-google-maps-entry'; a.href = 'https://www.google.com/maps'; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = '🗺️ Google Maps'; a.setAttribute('aria-label', 'Abrir Google Maps (localização só com sua autorização)'); a.style.cssText = 'position:fixed;right:16px;bottom:152px;z-index:9999;display:flex;align-items:center;padding:10px 14px;border-radius:999px;background:#fff;color:#111;font:600 14px system-ui;text-decoration:none;box-shadow:0 4px 18px rgba(0,0,0,.35)'; document.body.appendChild(a); } __ensureMessengerVisible(); setInterval(__ensureMessengerVisible, 2000); __ensureMapsVisible(); setInterval(__ensureMapsVisible, 2000); __askPresence(); setInterval(__askPresence, 20000);

  var SYNC_KEY = "sousa_sphere_social_contacts_v1";
  var EMOJIS = ["Bom dia!", "Olá!", "Combinado!", "Obrigado!", "Parabéns!", "@Saber ", "[GIF: Boas-vindas!]", "[GIF: Soberania 2.0]"];
  var REACTIONS = [{ k: "curtir", l: "Curtir", d: "M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3zM7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3" }, { k: "apoiar", l: "Apoiar", d: "M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" }, { k: "destaque", l: "Destaque", d: "M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" }];
  var filterMode = "all", searchQuery = "", emojiOpen = false, recorder = null, recChunks = [], recTimer = null, recSec = 0;

  function getApi() { return window.SousaSphereAPI || null; }
  function clearNode(n) { while (n && n.firstChild) n.removeChild(n.firstChild); }
  function mk(tag, cls, txt) { var el = document.createElement(tag); if (cls) el.className = cls; if (txt !== undefined) el.textContent = txt; return el; }
  function svgIcon(d) {
    var ns = "http://www.w3.org/2000/svg", s = document.createElementNS(ns, "svg"), p = document.createElementNS(ns, "path");
    s.setAttribute("width", "12"); s.setAttribute("height", "12"); s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("fill", "none"); s.setAttribute("stroke", "currentColor"); s.setAttribute("stroke-width", "1.9"); s.setAttribute("aria-hidden", "true");
    p.setAttribute("d", d); s.appendChild(p); return s;
  }
  var OFFICIAL_AVATAR = "assets/aistudio/foto_de_perfil_3aa38756.jpg";
  var BLOCKED_AV_RE = /elias_sousa_ia_avatar\.(?:webp|jpg|png)/i;
  function normAv(s) { var v = String(s || "").trim(); return (!v || BLOCKED_AV_RE.test(v)) ? "" : v; }
  function initials(n) { var p = String(n || "SS").replace(/^@+/, "").trim().split(/\s+/); return ((p[0] ? p[0][0] : "S") + (p[1] ? p[1][0] : "")).toUpperCase(); }
  function resolveAiAvatarSrc() {
    var api = getApi(), rx = /^(https?:\/\/|data:image\/|\/)/i, v = "";
    try { v = normAv(window.localStorage.getItem("sousa_ia_chat_avatar_v1")); } catch (_e) {}
    if (rx.test(v)) return v;
    v = normAv(api && api.state && api.state.activeUser && api.state.activeUser.photoDataUrl);
    if (rx.test(v)) return v;
    try { v = normAv(window.localStorage.getItem("sousa_sphere_avatar_backup_v1")); } catch (_e) {}
    return rx.test(v) ? v : OFFICIAL_AVATAR;
  }
  function attachAiAvatarImg(host, fallbackTxt) {
    var src = resolveAiAvatarSrc() || OFFICIAL_AVATAR;
    clearNode(host);
    var img = document.createElement("img");
    img.className = "sc-msgr-avatar-img"; img.src = src;
    img.alt = "Foto de perfil no Sousa Messenger"; img.referrerPolicy = "no-referrer"; img.decoding = "async";
    img.onerror = function () {
      if (!img.dataset.fb && img.src.indexOf(OFFICIAL_AVATAR) === -1) { img.dataset.fb = "1"; img.src = OFFICIAL_AVATAR; return; }
      clearNode(host); host.textContent = fallbackTxt;
    };
    host.appendChild(img);
  }
  function nowHm() { var d = new Date(); return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); }
  function getActiveThread(api) { var l = (api && api.state && api.state.messengerThreads) || []; for (var i = 0; i < l.length; i++) if (l[i].id === api.state.activeThreadId) return l[i]; return l[0] || null; }
  function loadSyncedByNet() {
    try {
      var p = JSON.parse(window.localStorage.getItem(SYNC_KEY) || "null");
      return (p && p.contactsByPlatform) ? p.contactsByPlatform : { whatsapp: [], facebook: [], tiktok: [], kwai: [] };
    } catch (_e) { return { whatsapp: [], facebook: [], tiktok: [], kwai: [] }; }
  }

  function updateUnreadBadges(api) {
    var list = (api && api.state && api.state.messengerThreads) || [];
    var total = list.reduce(function (sum, th) { return sum + (Number(th.unread) || 0); }, 0);
    ["messengerNavBadge", "messengerHeaderBadge"].forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      el.textContent = total > 0 ? String(total) : "0";
      el.style.display = total > 0 ? "inline-flex" : "none";
    });
    var dockBadge = document.querySelector("#btnMessengerDockFab .sc-dock-badge");
    if (dockBadge) dockBadge.textContent = total > 0 ? String(total) : String(list.length);
    var sumEl = document.getElementById("messengerOnlineSummary");
    if (sumEl) sumEl.textContent = list.length + " conversas ativas";
  }

  function renderRichThreads(api) {
    var box = document.getElementById("messengerThreads");
    if (!box || !api || !Array.isArray(api.state.messengerThreads)) return;
    clearNode(box);
    var active = getActiveThread(api), q = searchQuery.toLowerCase();
    var filtered = api.state.messengerThreads.filter(function (th) {
      var last = (th.messages && th.messages[th.messages.length - 1]) ? th.messages[th.messages.length - 1].text || "" : "";
      var hitQ = !q || (th.name + " " + th.sub + " " + last).toLowerCase().indexOf(q) !== -1;
      var hitF = filterMode === "all" || (filterMode === "unread" && (Number(th.unread) || 0) > 0) || (filterMode === "contacts" && Boolean(th.syncedFrom));
      return hitQ && hitF;
    }).sort(function (a, b) { return (b.id === "sousa-ia" || b.pinned ? 1 : 0) - (a.id === "sousa-ia" || a.pinned ? 1 : 0); });
    if (filtered.length === 0) {
      box.appendChild(mk("div", "sc-stat-box", "Nenhuma conversa encontrada neste filtro. Clique em + Nova Conversa."));
      return;
    }
    filtered.forEach(function (th) {
      var isAi = th.id === "sousa-ia" || /SOUSA IA/i.test(th.name);
      var lastMsg = (th.messages && th.messages[th.messages.length - 1]) || null;
      var card = mk("button", "sc-msgr-thread-card" + (active && active.id === th.id ? " is-active" : ""));
      card.type = "button";
      card.addEventListener("click", function () {
        th.unread = 0; api.state.activeThreadId = th.id; api.persistState(); api.renderMessagesAndNotifs();
        var inp = document.getElementById("messageInput"); if (inp) inp.focus();
      });
      var av = mk("span", "sc-msgr-avatar", isAi ? "" : initials(th.name));
      if (isAi) attachAiAvatarImg(av, "SI");
      av.appendChild(mk("span", "sc-msgr-online-dot" + (isAi ? " is-ai" : "")));
      var meta = mk("div", "sc-msgr-thread-meta"), top = mk("div", "sc-msgr-thread-top");
      var nmEl = mk("span", "sc-msgr-thread-name", th.name);
      if (isAi || th.pinned) nmEl.appendChild(mk("span", "sc-msgr-pin-label", "Fixado"));
      top.appendChild(nmEl);
      top.appendChild(mk("span", "sc-msgr-thread-time sc-mono", lastMsg ? (lastMsg.time || "") : ""));
      meta.appendChild(top);
      var prev = lastMsg ? (lastMsg.audioDataUrl ? "Mensagem de voz" : (lastMsg.imageDataUrl ? "Foto enviada" : (lastMsg.text || th.sub))) : th.sub;
      meta.appendChild(mk("div", "sc-msgr-thread-preview", prev));
      card.appendChild(av); card.appendChild(meta);
      if (Number(th.unread) > 0) card.appendChild(mk("span", "sc-msgr-unread-dot sc-mono", String(th.unread)));
      box.appendChild(card);
    });
  }

  function renderAiStarters(banner, api) {
    if (!banner || banner.querySelector(".sc-msgr-ai-starters")) return;
    var row = mk("div", "sc-msgr-ai-starters");
    ["Anunciar grátis", "Ver métricas", "Palavra do Fundador"].forEach(function (label) {
      var btn = mk("button", "sc-msgr-starter-chip", label);
      btn.type = "button";
      btn.addEventListener("click", function () {
        var th = (api.state.messengerThreads || []).filter(function (t) { return t && t.id === "sousa-ia"; })[0];
        if (!th) return;
        api.state.activeThreadId = th.id;
        th.messages.push({ author: api.state.activeUser.name, time: nowHm(), text: label });
        api.persistState(); api.renderMessagesAndNotifs();
        document.dispatchEvent(new CustomEvent("sousa:messenger-sent", { detail: { threadId: "sousa-ia", text: label } }));
      });
      row.appendChild(btn);
    });
    banner.appendChild(row);
  }

  function renderRichMessages(api) {
    var box = document.getElementById("messagesList"), active = getActiveThread(api);
    if (!box || !active) return;
    clearNode(box);
    var isAiThread = active.id === "sousa-ia" || /SOUSA IA/i.test(active.name);
    var avEl = document.getElementById("activeThreadAvatar"), stEl = document.getElementById("activeThreadStatus"), aiBanner = document.getElementById("messengerAiBanner");
    if (avEl) {
      if (isAiThread) attachAiAvatarImg(avEl, "SI");
      else { clearNode(avEl); avEl.textContent = initials(active.name); }
    }
    if (stEl) stEl.textContent = isAiThread ? "SOUSA IA · @Saber / Conhecimento" : "Presenca real no resumo · " + (active.sub || "Itinga do Pará - PA");
    if (aiBanner) { aiBanner.classList.toggle("is-visible", isAiThread); if (isAiThread) renderAiStarters(aiBanner, api); }
    (active.messages || []).forEach(function (m) {
      var isMe = String(m.author || "").indexOf(api.state.activeUser.name) !== -1;
      var wrap = mk("div", "sc-msgr-bubble-wrap " + (isMe ? "is-me" : "is-other"));
      var authorRow = mk("div", "sc-msgr-bubble-author");
      if (isMe || isAiThread) { var bAv = mk("span", "sc-msgr-bubble-av"); attachAiAvatarImg(bAv, isMe ? "ES" : "SI"); authorRow.appendChild(bAv); }
      authorRow.appendChild(mk("span", "", m.author || active.name));
      wrap.appendChild(authorRow);
      var bubble = mk("div", "sc-msgr-bubble");
      if (m.text) bubble.appendChild(mk("div", "", m.text));
      if (m.imageDataUrl) { var img = mk("img", "sc-msg-img"); img.src = m.imageDataUrl; img.alt = "Foto otimizada no Sousa Messenger"; img.loading = "lazy"; bubble.appendChild(img); }
      if (m.audioDataUrl) { var aud = mk("audio", "sc-msgr-audio"); aud.controls = true; aud.src = m.audioDataUrl; bubble.appendChild(aud); }
      bubble.appendChild(mk("div", "sc-msgr-bubble-meta sc-mono", (m.time || "Agora") + (isMe ? " · Enviado" : "")));
      wrap.appendChild(bubble);
      var reacts = mk("div", "sc-msgr-reactions");
      m.reactions = m.reactions && typeof m.reactions === "object" ? m.reactions : {};
      REACTIONS.forEach(function (rx) {
        var cnt = Number(m.reactions[rx.k] || 0);
        var rb = mk("button", "sc-msgr-react-btn" + (cnt > 0 ? " has-votes" : ""));
        rb.type = "button"; rb.appendChild(svgIcon(rx.d)); rb.appendChild(mk("span", "", cnt > 0 ? rx.l + " " + cnt : rx.l));
        rb.addEventListener("click", function () { m.reactions[rx.k] = cnt > 0 ? 0 : 1; api.persistState(); renderRichMessages(api); });
        reacts.appendChild(rb);
      });
      if ((m.isAi || (isAiThread && !isMe)) && m.text) {
        var cp = mk("button", "sc-msgr-copy-btn", "Copiar"); cp.type = "button";
        cp.addEventListener("click", function () {
          if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(m.text).catch(function () {});
          cp.textContent = "Copiado"; window.setTimeout(function () { cp.textContent = "Copiar"; }, 1600);
        });
        reacts.appendChild(cp);
      }
      wrap.appendChild(reacts);
      box.appendChild(wrap);
    });
    box.scrollTop = box.scrollHeight;
  }

  function openOrCreateThread(name, sub, syncedFrom) {
    var api = getApi(), cleanName = String(name || "").trim();
    if (!api || !cleanName) return;
    var slug = cleanName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || ("chat-" + Date.now());
    var found = api.state.messengerThreads.filter(function (t) { return t.id === slug || t.name.toLowerCase() === cleanName.toLowerCase(); })[0];
    if (!found) {
      found = { id: slug, name: cleanName, sub: String(sub || "Itinga do Pará - PA"), syncedFrom: syncedFrom || "", unread: 0, messages: [{ author: cleanName, time: nowHm(), text: "Canal direto iniciado no Sousa Messenger!" }] };
      var hasPin = api.state.messengerThreads[0] && (api.state.messengerThreads[0].id === "sousa-ia" || api.state.messengerThreads[0].pinned);
      api.state.messengerThreads.splice(hasPin ? 1 : 0, 0, found);
    }
    found.unread = 0;
    api.state.activeThreadId = found.id;
    api.persistState();
    api.renderMessagesAndNotifs();
    var drw = document.getElementById("messengerNewChatDrawer");
    if (drw) drw.classList.remove("is-open");
    api.showToast("Conversa aberta com " + found.name + "!");
  }

  function renderNewChatLists() {
    var sugBox = document.getElementById("messengerNewChatSuggestions"), synBox = document.getElementById("messengerNewChatSynced");
    if (sugBox) {
      clearNode(sugBox);
      [{ name: "Elias Pereira de Sousa", sub: "Fundador #001 · Itinga do Pará - PA" }, { name: "Praça Comunitária PA", sub: "Itinga do Pará & Dom Eliseu" }, { name: "@SOUSASphere · SOUSA IA", sub: "SOUSA IA · @Saber / Conhecimento" }].forEach(function (p) {
        var b = mk("button", "sc-btn-secondary", "+ " + p.name);
        b.type = "button";
        b.style.height = "28px";
        b.addEventListener("click", function () { openOrCreateThread(p.name, p.sub, ""); });
        sugBox.appendChild(b);
      });
    }
    if (synBox) {
      clearNode(synBox);
      var byNet = loadSyncedByNet(), any = false;
      [["whatsapp", "WhatsApp"], ["facebook", "Facebook"], ["tiktok", "TikTok"], ["kwai", "Kwai"]].forEach(function (pair) {
        (byNet[pair[0]] || []).slice(0, 6).forEach(function (c) {
          any = true;
          var b = mk("button", "sc-btn-secondary", pair[1] + ": " + c.handle);
          b.type = "button";
          b.style.height = "28px";
          b.addEventListener("click", function () { openOrCreateThread(c.handle, "Contato do " + pair[1], pair[0]); });
          synBox.appendChild(b);
        });
      });
      if (!any) synBox.appendChild(mk("span", "sc-field-hint", "Nenhum contato externo sincronizado ainda."));
    }
  }

  function emitTyping(active) {
    document.dispatchEvent(new CustomEvent("sousa:messenger-typing", { detail: { active: Boolean(active), threadId: "sousa-ia" } }));
  }

  function handleAiMessengerReply(threadId, userText) {
    var api = getApi(), cleanText = String(userText == null ? "" : userText).trim();
    if (!api || !cleanText || threadId !== "sousa-ia" || /@(?:saber|enciclop[eé]dia)\b/i.test(cleanText)) return;
    var th = (api.state.messengerThreads || []).filter(function (t) { return t && t.id === "sousa-ia"; })[0];
    if (!th) return;
    var typing = document.getElementById("messengerTypingIndicator");
    if (typing) { typing.textContent = "SOUSA IA está digitando..."; typing.classList.add("is-visible"); }
    emitTyping(true);
    var history = (th.messages || []).slice(0, -1)
      .filter(function (m) { return m && typeof m.text === "string" && m.text.trim(); }).slice(-6)
      .map(function (m) { return { role: /SOUSA IA|@SOUSASphere/i.test(m.author || "") ? "assistant" : "user", text: m.text.trim() }; });
    var uName = (api.state.activeUser && (api.state.activeUser.name || api.state.activeUser.fullName)) || "";
    var iaStyle = (document.documentElement && document.documentElement.getAttribute("data-ia-style")) === "ultraconcise" ? "ultraconcise" : "proportional";
    var opts = { persona: "sousa", userName: uName, isFounder: /elias/i.test(uName) && /sousa/i.test(uName), city: api.state.activeUser && api.state.activeUser.city, lang: document.documentElement.lang || "pt-BR", hour: new Date().getHours(), hasHistory: history.some(function (h) { return h.role === "user"; }), iaResponseStyle: iaStyle };
    var dr = window.SousaDemandRouter;
    var endpoint = typeof window.__SOUSA_IA_RESOLVE_ENDPOINT__ === "function" ? window.__SOUSA_IA_RESOLVE_ENDPOINT__() : "/api/sousa-ia/chat";
    window.fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(Object.assign({ prompt: cleanText, history: history }, opts)) })
      .then(function (r) { return r.ok ? r.json().catch(function () { return null; }) : Promise.reject(new Error("offline")); })
      .then(function (d) { return (d && d.reply) ? String(d.reply) : Promise.reject(new Error("empty")); })
      .catch(function () {
        try { if (dr && typeof dr.buildProportionalOfflineReply === "function") return dr.buildProportionalOfflineReply(cleanText, opts).reply; } catch (_err) {}
        return "À sua disposição — em que posso ajudar?";
      })
      .then(function (replyText) {
        if (typing) typing.classList.remove("is-visible");
        emitTyping(false);
        th.messages.push({ author: "SOUSA IA", time: nowHm(), text: String(replyText || "À sua disposição — em que posso ajudar?"), isAi: true });
        api.persistState(); api.renderMessagesAndNotifs();
      })
      .catch(function () { if (typing) typing.classList.remove("is-visible"); emitTyping(false); });
  }

  function toggleVoiceRecording(triggerBtn) {
    var api = getApi(), btn = triggerBtn || document.getElementById("btnMsgVoice");
    if (!api || !btn) return;
    var lbl = btn.querySelector(".sc-msgr-voice-label");
    if (recorder && recorder.state === "recording") { recorder.stop(); return; }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === "undefined") {
      var th = getActiveThread(api);
      if (th) { th.messages.push({ author: api.state.activeUser.name, time: nowHm(), text: "Nota de voz rápida (prévia sem microfone neste navegador)" }); api.persistState(); api.renderMessagesAndNotifs(); }
      return;
    }
    navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
      recChunks = []; recSec = 0; recorder = new MediaRecorder(stream);
      btn.classList.add("is-recording"); if (lbl) lbl.textContent = "Parar 00:00";
      recTimer = window.setInterval(function () { recSec += 1; if (lbl) lbl.textContent = "Parar 00:" + String(recSec).padStart(2, "0"); }, 1000);
      recorder.ondataavailable = function (ev) { if (ev.data && ev.data.size > 0) recChunks.push(ev.data); };
      recorder.onstop = function () {
        window.clearInterval(recTimer); btn.classList.remove("is-recording"); if (lbl) lbl.textContent = "Áudio";
        stream.getTracks().forEach(function (t) { t.stop(); });
        var reader = new FileReader();
        reader.onload = function () {
          var th = getActiveThread(api);
          if (th) { th.messages.push({ author: api.state.activeUser.name, time: nowHm(), text: "Áudio (" + Math.max(1, recSec) + "s)", audioDataUrl: String(reader.result || "") }); api.persistState(); api.renderMessagesAndNotifs(); api.showToast("Mensagem de voz enviada no Sousa Messenger!"); }
        };
        reader.readAsDataURL(new Blob(recChunks, { type: recChunks[0] ? recChunks[0].type : "audio/webm" }));
      };
      recorder.start();
    }).catch(function () { api.showToast("Permissão de microfone negada para gravação de áudio."); });
  }

  function renderAll() { var api = getApi(); if (!api) return; renderRichThreads(api); renderRichMessages(api); updateUnreadBadges(api); }

  function initSousaMessengerPro() {
    var api = getApi();
    if (!api) return;
    var on = function (id, ev, fn) { var e = document.getElementById(id); if (e) e.addEventListener(ev, fn); };
    var tray = document.getElementById("msgEmojiTray");
    if (tray) {
      clearNode(tray);
      EMOJIS.forEach(function (em) {
        var b = mk("button", "sc-emoji-btn", em);
        b.type = "button";
        b.addEventListener("click", function () { var i = document.getElementById("messageInput"); if (i) { i.value = (i.value ? i.value + " " : "") + em; i.focus(); } });
        tray.appendChild(b);
      });
    }
    on("btnMsgEmoji", "click", function () { emojiOpen = !emojiOpen; if (tray) tray.classList.toggle("is-open", emojiOpen); });
    on("btnMsgVoice", "click", function () { toggleVoiceRecording(document.getElementById("btnMsgVoice")); });
    on("messengerThreadSearch", "input", function (ev) { searchQuery = String(ev.target.value || "").trim(); renderRichThreads(api); });
    document.querySelectorAll(".sc-msgr-filter-chip[data-msgr-filter]").forEach(function (chip) {
      chip.addEventListener("click", function () {
        filterMode = chip.getAttribute("data-msgr-filter") || "all";
        document.querySelectorAll(".sc-msgr-filter-chip[data-msgr-filter]").forEach(function (c) { c.classList.toggle("is-active", c === chip); });
        renderRichThreads(api);
      });
    });
    var drw = document.getElementById("messengerNewChatDrawer");
    on("btnMessengerNewChat", "click", function () { if (drw) { drw.classList.toggle("is-open"); if (drw.classList.contains("is-open")) renderNewChatLists(); } });
    on("btnCloseNewChatDrawer", "click", function () { if (drw) drw.classList.remove("is-open"); });
    on("btnCreateNewChatThread", "click", function () {
      var n = document.getElementById("newChatNameInput"), c = document.getElementById("newChatCityInput");
      if (!n || !n.value.trim()) { api.showToast("Informe o nome ou @handle do contato."); return; }
      openOrCreateThread(n.value.trim(), c && c.value.trim() ? c.value.trim() : "Itinga do Pará - PA", "");
      n.value = "";
    });
    document.addEventListener("keydown", function (ev) {
      if (ev.key !== "Escape") return;
      if (emojiOpen && tray) { emojiOpen = false; tray.classList.remove("is-open"); }
      if (drw && drw.classList.contains("is-open")) drw.classList.remove("is-open");
    });
    document.addEventListener("sousa:messages-rendered", renderAll);
    document.addEventListener("sousa:profile-updated", renderAll);
    document.addEventListener("sousa:messenger-sent", function (ev) { var d = (ev && ev.detail) || {}; handleAiMessengerReply(d.threadId, d.text || ""); });
    renderAll();
    window.SousaMessengerPro = { render: renderAll, openOrCreateThread: openOrCreateThread, toggleVoice: toggleVoiceRecording };
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initSousaMessengerPro);
  else initSousaMessengerPro();
})();
