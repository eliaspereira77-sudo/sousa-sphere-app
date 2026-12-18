(function () {
  "use strict";

  var STORY_THEMES = [
    { id: "navy", label: "Azul-Marinho SOUSA", bg: "#0A1642", fg: "#FFFFFF" },
    { id: "gold", label: "Dourado Real", bg: "#FFD700", fg: "#0A1642" },
    { id: "editorial", label: "Branco Editorial", bg: "#FFFFFF", fg: "#0A1642" },
    { id: "amazonia", label: "Noite Amazônia", bg: "#0F2942", fg: "#FFFFFF" },
    { id: "esmeralda", label: "Pará Esmeralda", bg: "#0D4A3E", fg: "#FFFFFF" }
  ];

  var selectedTheme = STORY_THEMES[0];
  var viewerIdx = 0;
  var viewerPaused = false;

  function getApi() {
    return window.SousaSphereAPI || null;
  }

  function clearEl(el) {
    while (el && el.firstChild) el.removeChild(el.firstChild);
  }

  function mountStoryStudio() {
    var modalBody = document.querySelector("#storyModal .sc-modal-body");
    var captionInput = document.getElementById("storyCaptionInput");
    if (!modalBody || !captionInput || document.getElementById("storyStudioControls")) return;

    var studio = document.createElement("div");
    studio.id = "storyStudioControls";
    studio.className = "sc-story-studio-controls";

    var lbl = document.createElement("div");
    lbl.style.cssText = "font-size:0.76rem;font-weight:700;color:#0A1642;";
    lbl.textContent = "Tema visual do Story (cartão de texto ou destaque):";
    studio.appendChild(lbl);

    var pal = document.createElement("div");
    pal.className = "sc-story-palette";
    STORY_THEMES.forEach(function (th, idx) {
      var sw = document.createElement("button");
      sw.type = "button";
      sw.className = "sc-story-swatch" + (idx === 0 ? " is-active" : "");
      sw.style.background = th.bg;
      sw.title = th.label;
      sw.setAttribute("aria-label", th.label);
      sw.addEventListener("click", function () {
        selectedTheme = th;
        pal.querySelectorAll(".sc-story-swatch").forEach(function (b) { b.classList.remove("is-active"); });
        sw.classList.add("is-active");
        updateLivePreview();
      });
      pal.appendChild(sw);
    });
    studio.appendChild(pal);

    var tagRow = document.createElement("div");
    tagRow.style.cssText = "display:grid;grid-template-columns:1fr 1fr;gap:8px;";
    var tagSel = document.createElement("select");
    tagSel.id = "storyStickerSelect";
    tagSel.className = "sc-input";
    ["Sem etiqueta", "#SOUSA Sphere", "#ItingaDoPará", "Vídeo Curto", "Destaque Oficial", "Comunidade"].forEach(function (t) {
      var o = document.createElement("option");
      o.value = t === "Sem etiqueta" ? "" : t;
      o.textContent = "Etiqueta: " + t;
      tagSel.appendChild(o);
    });
    var audSel = document.createElement("select");
    audSel.id = "storyAudienceSelect";
    audSel.className = "sc-input";
    ["Público", "Amigos", "Família"].forEach(function (a) {
      var o = document.createElement("option");
      o.value = a;
      o.textContent = "Audiência: " + a;
      audSel.appendChild(o);
    });
    tagRow.appendChild(tagSel);
    tagRow.appendChild(audSel);
    studio.appendChild(tagRow);

    var pinWrap = document.createElement("label");
    pinWrap.style.cssText = "display:flex;align-items:center;gap:8px;font-size:0.78rem;color:#0A1642;font-weight:700;";
    var pinCb = document.createElement("input");
    pinCb.type = "checkbox";
    pinCb.id = "storyPinToCollectionCheck";
    pinWrap.appendChild(pinCb);
    pinWrap.appendChild(document.createTextNode("Salvar também na coleção Destaques de Stories"));
    studio.appendChild(pinWrap);

    var liveBox = document.createElement("div");
    liveBox.id = "storyLiveCardPreview";
    liveBox.className = "sc-story-live-card";
    studio.appendChild(liveBox);

    function updateLivePreview() {
      clearEl(liveBox);
      liveBox.style.background = selectedTheme.bg;
      liveBox.style.color = selectedTheme.fg;
      var txt = document.createElement("div");
      txt.textContent = captionInput.value.trim() || "Prévia ao vivo do seu Story SOUSA Sphere";
      liveBox.appendChild(txt);
      if (tagSel.value) {
        var tg = document.createElement("div");
        tg.className = "sc-story-tag-line";
        tg.textContent = tagSel.value + " · " + audSel.value;
        liveBox.appendChild(tg);
      }
    }

    captionInput.addEventListener("input", updateLivePreview);
    tagSel.addEventListener("change", updateLivePreview);
    audSel.addEventListener("change", updateLivePreview);
    updateLivePreview();

    var saveBtn = document.getElementById("btnSaveStory");
    if (saveBtn) {
      saveBtn.addEventListener("click", function () {
        var api = getApi();
        var shouldPin = pinCb.checked;
        var chosenAccent = selectedTheme.bg;
        var chosenTag = tagSel.value;
        var chosenAud = audSel.value;
        window.setTimeout(function () {
          if (!api || !api.state || !api.state.stories || !api.state.stories[0]) return;
          var latest = api.state.stories[0];
          latest.accent = chosenAccent;
          latest.sticker = chosenTag;
          latest.audience = chosenAud;
          if (chosenTag && latest.caption.indexOf(chosenTag) === -1) latest.caption += " " + chosenTag;
          api.persistState();
          api.renderStories();
          if (shouldPin && window.SousaVideoCollections) {
            window.SousaVideoCollections.saveItem({
              id: "story-" + latest.id,
              sourceId: latest.id,
              mediaType: latest.mediaKind === "video" ? "video" : latest.mediaKind === "image" ? "image" : "story",
              title: latest.caption.slice(0, 72),
              author: latest.author,
              summary: "Story Destaque · " + chosenAud,
              videoUrl: latest.videoUrl || "",
              posterUrl: latest.posterUrl || "",
              imageUrl: latest.dataUrl || "",
              accent: chosenAccent
            }, "stories");
          }
        }, 40);
      });
    }

    var draftPrev = document.getElementById("storyDraftPreview");
    if (draftPrev && draftPrev.parentNode) draftPrev.parentNode.insertBefore(studio, draftPrev.nextSibling);
  }

  function mountStoryViewer() {
    var modalBody = document.querySelector("#storyViewerModal .sc-modal-body");
    if (!modalBody || document.getElementById("storyViewerControls")) return;

    var prog = document.createElement("div");
    prog.id = "storyViewerProgress";
    prog.className = "sc-story-viewer-progress";
    modalBody.insertBefore(prog, modalBody.firstChild);

    var ctrl = document.createElement("div");
    ctrl.id = "storyViewerControls";
    ctrl.className = "sc-story-viewer-controls";

    var navGroup = document.createElement("div");
    navGroup.style.cssText = "display:flex;gap:6px;";
    var btnPrev = document.createElement("button");
    btnPrev.type = "button";
    btnPrev.className = "sc-btn-secondary";
    btnPrev.textContent = "Anterior";
    var btnPause = document.createElement("button");
    btnPause.type = "button";
    btnPause.className = "sc-btn-secondary";
    btnPause.textContent = "Pausar";
    var btnNext = document.createElement("button");
    btnNext.type = "button";
    btnNext.className = "sc-btn-secondary";
    btnNext.textContent = "Próximo";
    navGroup.appendChild(btnPrev);
    navGroup.appendChild(btnPause);
    navGroup.appendChild(btnNext);

    var actGroup = document.createElement("div");
    actGroup.style.cssText = "display:flex;gap:6px;";
    var btnGold = document.createElement("button");
    btnGold.type = "button";
    btnGold.className = "sc-btn-gold";
    btnGold.textContent = "Reagir Ouro";
    var btnPin = document.createElement("button");
    btnPin.type = "button";
    btnPin.className = "sc-btn-primary";
    btnPin.textContent = "+ Salvar em Coleção";
    actGroup.appendChild(btnGold);
    actGroup.appendChild(btnPin);
    ctrl.appendChild(navGroup);
    ctrl.appendChild(actGroup);

    var replyRow = document.createElement("div");
    replyRow.className = "sc-story-reply-row";
    var replyIn = document.createElement("input");
    replyIn.type = "text";
    replyIn.className = "sc-input";
    replyIn.placeholder = "Responder este Story no Sousa Messenger...";
    var btnReply = document.createElement("button");
    btnReply.type = "button";
    btnReply.className = "sc-btn-primary";
    btnReply.textContent = "Enviar";
    replyRow.appendChild(replyIn);
    replyRow.appendChild(btnReply);

    modalBody.appendChild(ctrl);
    modalBody.appendChild(replyRow);

    var progressTimer = null;
    var progressElapsed = 0;
    var STORY_DURATION_MS = 5200;

    function stopProgressTimer() {
      if (progressTimer) { window.clearInterval(progressTimer); progressTimer = null; }
    }

    function syncProgress(pctOverride) {
      var api = getApi();
      clearEl(prog);
      if (!api || !api.state) return;
      var total = Math.max(1, api.state.stories.length);
      for (var i = 0; i < total; i++) {
        var seg = document.createElement("div");
        seg.className = "sc-story-prog-seg" + (i < viewerIdx ? " is-done" : "");
        var fill = document.createElement("div");
        fill.className = "sc-story-prog-fill";
        if (i === viewerIdx) fill.style.width = (typeof pctOverride === "number" ? pctOverride : 0) + "%";
        seg.appendChild(fill);
        prog.appendChild(seg);
      }
    }

    function startProgressTimer() {
      stopProgressTimer();
      progressElapsed = 0;
      syncProgress(0);
      progressTimer = window.setInterval(function () {
        var modal = document.getElementById("storyViewerModal");
        if (!modal || !modal.classList.contains("is-open")) { stopProgressTimer(); return; }
        if (viewerPaused || document.activeElement === replyIn) return;
        progressElapsed += 100;
        var pct = Math.min(100, (progressElapsed / STORY_DURATION_MS) * 100);
        var activeFill = prog.children[viewerIdx] && prog.children[viewerIdx].firstChild;
        if (activeFill) activeFill.style.width = pct + "%";
        if (progressElapsed >= STORY_DURATION_MS) step(1);
      }, 100);
    }

    function step(delta) {
      var api = getApi();
      if (!api || !api.state || !api.state.stories.length) return;
      viewerIdx = (viewerIdx + delta + api.state.stories.length) % api.state.stories.length;
      if (typeof api.openStoryViewer === "function") api.openStoryViewer(api.state.stories[viewerIdx]);
      startProgressTimer();
    }

    btnPrev.addEventListener("click", function () { step(-1); });
    btnNext.addEventListener("click", function () { step(1); });
    btnPause.addEventListener("click", function () {
      viewerPaused = !viewerPaused;
      btnPause.textContent = viewerPaused ? "Retomar" : "Pausar";
    });
    btnGold.addEventListener("click", function () {
      var api = getApi();
      btnGold.classList.remove("is-pop"); void btnGold.offsetWidth; btnGold.classList.add("is-pop");
      if (api) api.showToast("Reação Dourada enviada ao autor do Story!");
    });
    btnPin.addEventListener("click", function () {
      var api = getApi();
      var st = api && api.state && api.state.stories[viewerIdx];
      if (!st || !window.SousaVideoCollections) return;
      window.SousaVideoCollections.saveItem({
        id: "story-" + st.id, sourceId: st.id,
        mediaType: st.mediaKind === "video" ? "video" : st.mediaKind === "image" ? "image" : "story",
        title: (st.caption || "Story 24h").slice(0, 72), author: st.author,
        summary: "Story salvo · " + (st.time || "Agora"),
        videoUrl: st.videoUrl || "", posterUrl: st.posterUrl || "", imageUrl: st.dataUrl || "",
        accent: st.accent || "#0A1642"
      }, "stories");
    });
    function sendStoryReply() {
      var api = getApi(), txt = replyIn.value.trim();
      if (!txt || !api) return;
      var th = api.state.messengerThreads && api.state.messengerThreads[0];
      if (th) {
        th.messages.push({ author: api.state.activeUser.name, time: "Agora", text: "[Resposta ao Story] " + txt });
        api.persistState(); api.renderMessagesAndNotifs();
      }
      replyIn.value = "";
      api.showToast("Resposta enviada no Sousa Messenger!");
    }
    btnReply.addEventListener("click", sendStoryReply);
    replyIn.addEventListener("keydown", function (ev) {
      if (ev.key === "Enter") { ev.preventDefault(); sendStoryReply(); }
    });
    document.addEventListener("keydown", function (ev) {
      var modal = document.getElementById("storyViewerModal");
      if (!modal || !modal.classList.contains("is-open") || document.activeElement === replyIn) return;
      if (ev.key === "ArrowRight") { ev.preventDefault(); step(1); }
      else if (ev.key === "ArrowLeft") { ev.preventDefault(); step(-1); }
    });

    var strip = document.getElementById("storiesStrip");
    if (strip) {
      strip.addEventListener("click", function (ev) {
        var btn = ev.target && ev.target.closest ? ev.target.closest(".sc-story-item") : null;
        if (!btn) return;
        var idx = Array.prototype.indexOf.call(strip.children, btn) - 1;
        if (idx >= 0) { viewerIdx = idx; viewerPaused = false; btnPause.textContent = "Pausar"; window.setTimeout(startProgressTimer, 30); }
      });
    }
  }

  function init() {
    mountStoryStudio();
    mountStoryViewer();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
