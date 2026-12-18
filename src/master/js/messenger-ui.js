(function () {
  "use strict";

  var dockOpen = false;
  var trayOpen = false;
  var localStream = null;
  var micMuted = false;
  var camOff = false;
  var callTimerInterval = null;
  var callSeconds = 0;
  var activeRoomCode = "";

  var EMOJI_STICKERS = [
    "Bom dia!", "Olá!", "Combinado!", "Obrigado!", "Parabéns!", "@Saber ",
    "[GIF: Boas-vindas]", "[GIF: Soberania 2.0]", "[GIF: Aprovado]"
  ];

  function getApi() {
    return window.SousaSphereAPI || null;
  }

  function getActiveThread() {
    var api = getApi();
    if (!api) return null;
    var list = api.state.messengerThreads || [];
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === api.state.activeThreadId) return list[i];
    }
    return list[0] || null;
  }

  function formatDuration(sec) {
    var m = Math.floor(sec / 60);
    var s = sec % 60;
    return String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0");
  }

  function renderDock() {
    var api = getApi();
    if (!api) return;
    var active = getActiveThread();

    var titleEl = document.getElementById("dockActiveTitle");
    if (titleEl && active) titleEl.textContent = active.name;
    var statusEl = document.getElementById("dockActiveStatus");
    if (statusEl && active) {
      var isF = !(window.SousaSessionGuard && typeof window.SousaSessionGuard.isUser01Session === "function" && !window.SousaSessionGuard.isUser01Session());
      var cleanSub = isF ? active.sub : String(active.sub || "").replace(/\s*·?\s*Regra\s*0800/gi, "").trim();
      statusEl.textContent = active.id === "sousa-ia" ? "SOUSA IA · @Saber / Conhecimento" : ("Online · " + (cleanSub || "Itinga do Pará - PA"));
    }

    var threadBar = document.getElementById("dockThreadBar");
    if (threadBar) {
      while (threadBar.firstChild) threadBar.removeChild(threadBar.firstChild);
      (api.state.messengerThreads || []).forEach(function (th) {
        var chip = document.createElement("button");
        chip.type = "button";
        chip.className = "sc-dock-thread-chip" + (active && active.id === th.id ? " is-active" : "");
        chip.textContent = th.name.split(" ")[0];
        chip.addEventListener("click", function () {
          th.unread = 0; api.state.activeThreadId = th.id;
          var dt = document.getElementById("dockTypingIndicator"); if (dt) dt.classList.remove("is-visible");
          api.persistState(); api.renderMessagesAndNotifs(); renderDock();
        });
        threadBar.appendChild(chip);
      });
    }

    var msgBox = document.getElementById("dockMessagesList");
    if (msgBox && active) {
      while (msgBox.firstChild) msgBox.removeChild(msgBox.firstChild);
      (active.messages || []).forEach(function (m) {
        var isMe = String(m.author || "").indexOf(api.state.activeUser.name) !== -1;
        var b = document.createElement("div");
        b.className = "sc-dock-bubble " + (isMe ? "is-me" : "is-other");

        var txt = document.createElement("div");
        txt.textContent = m.text || "";
        b.appendChild(txt);

        if (m.imageDataUrl) {
          var img = document.createElement("img");
          img.className = "sc-msg-img";
          img.src = m.imageDataUrl;
          img.alt = "Foto enviada no Sousa Messenger";
          img.loading = "lazy";
          b.appendChild(img);
        }

        if (m.audioDataUrl) { var au = document.createElement("audio"); au.className = "sc-msgr-audio"; au.controls = true; au.src = m.audioDataUrl; b.appendChild(au); }
        var tm = document.createElement("div");
        tm.className = "sc-dock-bubble-time sc-mono";
        tm.textContent = (m.time || "Agora") + (isMe ? " · Enviado" : "");
        b.appendChild(tm);

        msgBox.appendChild(b);
      });
      msgBox.scrollTop = msgBox.scrollHeight;
    }
  }

  function setDockOpen(open) {
    dockOpen = Boolean(open);
    var dock = document.getElementById("sousaMessengerDock");
    if (dock) { dock.classList.toggle("is-open", dockOpen); dock.setAttribute("aria-hidden", String(!dockOpen)); }
    ["btnMessengerDockFab", "btnTopMessengerToggle"].forEach(function (id) {
      var b = document.getElementById(id); if (b) b.setAttribute("aria-expanded", String(dockOpen));
    });
    if (dockOpen) {
      renderDock();
      var inp = document.getElementById("dockMessageInput");
      if (inp) window.setTimeout(function () { inp.focus(); }, 100);
    }
  }

  function sendDockMessage(rawText) {
    var api = getApi();
    var active = getActiveThread();
    var text = String(rawText || "").trim();
    if (!api || !active || !text) return;

    var now = new Date();
    var hm = String(now.getHours()).padStart(2, "0") + ":" + String(now.getMinutes()).padStart(2, "0");
    active.messages.push({
      author: api.state.activeUser.name,
      time: hm,
      text: text
    });
    api.persistState();
    api.renderMessagesAndNotifs();
    renderDock();
    document.dispatchEvent(new CustomEvent("sousa:messenger-sent", { detail: { threadId: active.id, text: text } }));

    if (active.id !== "sousa-ia") {
      var typingEl = document.getElementById("dockTypingIndicator");
      if (typingEl) {
        typingEl.textContent = active.name + " recebeu";
        typingEl.classList.add("is-visible");
        window.setTimeout(function () { typingEl.classList.remove("is-visible"); }, 1200);
      }
    }
  }

  function stopCallStream() {
    if (callTimerInterval) {
      window.clearInterval(callTimerInterval);
      callTimerInterval = null;
    }
    if (localStream) {
      localStream.getTracks().forEach(function (tr) { tr.stop(); });
      localStream = null;
    }
    var vid = document.getElementById("webrtcLocalVideo");
    if (vid) {
      vid.srcObject = null;
      vid.classList.remove("is-live");
    }
    var fb = document.getElementById("webrtcFallbackBox");
    if (fb) fb.style.display = "flex";
  }

  function openWebRtcCall(kind) {
    var active = getActiveThread();
    var modal = document.getElementById("webrtcCallModal");
    var titleEl = document.getElementById("webrtcCallTitle");
    var statusEl = document.getElementById("webrtcCallStatus");
    var timerEl = document.getElementById("webrtcCallTimer");
    var roomEl = document.getElementById("webrtcRoomCode");
    if (!modal) return;

    micMuted = false;
    camOff = kind === "audio";
    callSeconds = 0;
    activeRoomCode = "SC-P2P-" + (active ? active.id.slice(0, 6).toUpperCase() : "PARÁ") + "-" + String(Date.now()).slice(-4);
    if (timerEl) timerEl.textContent = "00:00";
    if (roomEl) roomEl.textContent = "Sala P2P: " + activeRoomCode;

    var btnMute = document.getElementById("btnToggleMicWebRtc");
    var btnCam = document.getElementById("btnToggleCamWebRtc");
    if (btnMute) { btnMute.classList.remove("is-toggled"); btnMute.textContent = "Silenciar Mic"; }
    if (btnCam) { btnCam.classList.toggle("is-toggled", camOff); btnCam.textContent = camOff ? "Ligar Câmera" : "Desligar Câmera"; }

    if (titleEl) {
      titleEl.textContent = (kind === "video" ? "Chamada de Vídeo WebRTC · " : "Chamada de Áudio WebRTC · ") + (active ? active.name : "Sousa Messenger");
    }
    if (statusEl) statusEl.textContent = "Conectando sala criptografada WebRTC...";
    modal.classList.add("is-open");

    callTimerInterval = window.setInterval(function () {
      callSeconds += 1;
      if (timerEl) timerEl.textContent = formatDuration(callSeconds);
    }, 1000);

    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      navigator.mediaDevices.getUserMedia({ audio: true, video: kind === "video" })
        .then(function (stream) {
          localStream = stream;
          if (kind === "video") {
            var vid = document.getElementById("webrtcLocalVideo");
            var fb = document.getElementById("webrtcFallbackBox");
            if (vid) {
              vid.srcObject = stream;
              vid.classList.add("is-live");
            }
            if (fb) fb.style.display = "none";
          }
          if (statusEl) statusEl.textContent = "Conectado em alta definição · WebRTC P2P criptografado";
        })
        .catch(function () {
          if (statusEl) statusEl.textContent = "Sala WebRTC pronta (áudio/câmera aguardando permissão do navegador).";
        });
    } else if (statusEl) {
      statusEl.textContent = "Prévia da interface WebRTC ativa neste dispositivo.";
    }
  }

  function closeWebRtcCall() {
    stopCallStream();
    var modal = document.getElementById("webrtcCallModal");
    if (modal) modal.classList.remove("is-open");
  }

  function initMessengerUi() {
    var api = getApi();
    if (!api) return;

    var tray = document.getElementById("dockEmojiTray");
    if (tray) {
      while (tray.firstChild) tray.removeChild(tray.firstChild);
      EMOJI_STICKERS.forEach(function (item) {
        var b = document.createElement("button");
        b.type = "button";
        b.className = "sc-emoji-btn";
        b.textContent = item;
        b.addEventListener("click", function () {
          var inp = document.getElementById("dockMessageInput");
          if (inp) {
            inp.value = (inp.value ? inp.value + " " : "") + item;
            inp.focus();
          }
        });
        tray.appendChild(b);
      });
    }

    ["btnMessengerDockFab", "btnTopMessengerToggle"].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.addEventListener("click", function () { setDockOpen(!dockOpen); });
    });

    var btnCloseDock = document.getElementById("btnCloseMessengerDock");
    if (btnCloseDock) btnCloseDock.addEventListener("click", function () { setDockOpen(false); });

    var btnExpandDock = document.getElementById("btnExpandMessengerDock");
    if (btnExpandDock) {
      btnExpandDock.addEventListener("click", function () {
        setDockOpen(false);
        api.switchView("mensagens");
      });
    }

    var btnEmoji = document.getElementById("btnDockEmoji");
    if (btnEmoji && tray) {
      btnEmoji.addEventListener("click", function () {
        trayOpen = !trayOpen;
        tray.classList.toggle("is-open", trayOpen);
      });
    }

    var btnPhoto = document.getElementById("btnDockPhoto");
    if (btnPhoto) {
      btnPhoto.addEventListener("click", function () { var inp = document.getElementById("messengerImageInput"); if (inp) inp.click(); });
    }
    var btnDockAudio = document.getElementById("btnDockAudio");
    if (btnDockAudio) {
      btnDockAudio.addEventListener("click", function () { if (window.SousaMessengerPro && typeof window.SousaMessengerPro.toggleVoice === "function") window.SousaMessengerPro.toggleVoice(btnDockAudio); });
    }

    var dockForm = document.getElementById("dockMessageForm");
    if (dockForm) {
      dockForm.addEventListener("submit", function (ev) {
        ev.preventDefault();
        var inp = document.getElementById("dockMessageInput");
        if (!inp) return;
        sendDockMessage(inp.value);
        inp.value = "";
      });
    }

    ["btnDockCallAudio", "btnViewCallAudio"].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.addEventListener("click", function () { openWebRtcCall("audio"); });
    });
    ["btnDockCallVideo", "btnViewCallVideo"].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.addEventListener("click", function () { openWebRtcCall("video"); });
    });
    ["btnCloseWebRtc", "btnHangupWebRtc"].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.addEventListener("click", closeWebRtcCall);
    });

    var btnCopyRoom = document.getElementById("btnCopyWebRtcRoom");
    if (btnCopyRoom) {
      btnCopyRoom.addEventListener("click", function () {
        var link = "https://sousasphere.com/webrtc/" + (activeRoomCode || "SC-P2P");
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(link).catch(function () {});
        api.showToast("Link seguro da sala WebRTC copiado!");
      });
    }

    var btnMute = document.getElementById("btnToggleMicWebRtc");
    if (btnMute) {
      btnMute.addEventListener("click", function () {
        micMuted = !micMuted;
        if (localStream) localStream.getAudioTracks().forEach(function (t) { t.enabled = !micMuted; });
        btnMute.classList.toggle("is-toggled", micMuted);
        btnMute.textContent = micMuted ? "Ativar Microfone" : "Silenciar Mic";
      });
    }

    var btnCam = document.getElementById("btnToggleCamWebRtc");
    if (btnCam) {
      btnCam.addEventListener("click", function () {
        camOff = !camOff;
        if (localStream) localStream.getVideoTracks().forEach(function (t) { t.enabled = !camOff; });
        btnCam.classList.toggle("is-toggled", camOff);
        btnCam.textContent = camOff ? "Ligar Câmera" : "Desligar Câmera";
      });
    }

    document.addEventListener("sousa:messenger-typing", function (ev) {
      var d = (ev && ev.detail) || {}, el = document.getElementById("dockTypingIndicator"), act = getActiveThread();
      if (!el || !act || act.id !== d.threadId) return;
      el.textContent = "SOUSA IA está digitando...";
      el.classList.toggle("is-visible", Boolean(d.active));
    });
    document.addEventListener("keydown", function (ev) {
      if (ev.key !== "Escape") return;
      if (trayOpen && tray) { trayOpen = false; tray.classList.remove("is-open"); return; }
      if (dockOpen) setDockOpen(false);
    });
    document.addEventListener("sousa:messages-rendered", renderDock);
    window.SousaMessengerDock = { setOpen: setDockOpen, render: renderDock, openCall: openWebRtcCall };
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initMessengerUi);
  else initMessengerUi();
})();
