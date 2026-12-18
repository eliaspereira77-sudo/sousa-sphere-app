(function () {
  "use strict";

  var COLLECTIONS_KEY = "sousa_sphere_media_collections_v1";
  var activeColFilter = "Todas", activeCollectionId = null, activePlaylistIdx = 0;
  var pendingColCoverUrl = "", pendingColUploadItem = null;

  function getApi() { return window.SousaSphereAPI || null; }
  function clearEl(el) { while (el && el.firstChild) el.removeChild(el.firstChild); }
  function mk(tag, cls, txt) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    if (txt !== undefined) el.textContent = txt;
    return el;
  }

  function defaultCollections() {
    return [
      {
        id: "col-videos-feed-01",
        title: "Vídeos em Destaque do Feed",
        description: "Coletânea curada de vídeos comunitários e bastidores técnicos de Itinga do Pará - PA.",
        kind: "videos_feed",
        theme: "Tecnologia",
        privacy: "Pública",
        coverUrl: "",
        createdAt: "Hoje",
        items: [
          { id: "vid-seed-1", mediaType: "video_card", title: "Tour Rápido: SOUSA Sphere & Mídia WebP", author: "Elias Pereira de Sousa", summary: "Vídeo do Feed · 0:45 · Regra 0800", accent: "#0A1642" },
          { id: "vid-seed-2", mediaType: "video_card", title: "Bastidores: Praça Digital de Itinga do Pará - PA", author: "Elias Pereira de Sousa", summary: "Vídeo do Feed · 1:12 · Comunidade", accent: "#0F2942" }
        ]
      },
      {
        id: "col-stories-highlights-02",
        title: "Destaques de Stories (24h)",
        description: "Stories salvos para permanecerem visíveis no perfil além de 24 horas.",
        kind: "stories",
        theme: "Comunidade & Cidade",
        privacy: "Pública",
        coverUrl: "",
        createdAt: "Hoje",
        items: [{ id: "st-seed-1", mediaType: "story", title: "Soberania Digital · SOUSA Sphere ativa!", author: "Elias Pereira de Sousa", summary: "Story salvo · Híbrido Humano/IA", accent: "#0A1642" }]
      }
    ];
  }

  function loadCollections() {
    try {
      var parsed = JSON.parse(window.localStorage.getItem(COLLECTIONS_KEY) || "null");
      if (Array.isArray(parsed) && parsed.length) return parsed;
    } catch (_e) {}
    return defaultCollections();
  }

  var collections = loadCollections();
  function saveCollections() { try { window.localStorage.setItem(COLLECTIONS_KEY, JSON.stringify(collections)); } catch (_e) {} }
  function kindLabel(k) { return k === "videos_feed" ? "Vídeos do Feed" : k === "photos" ? "Fotos & Álbuns" : k === "stories" ? "Destaques de Stories" : "Coleção Mista"; }

  function buildCatalogFromState() {
    var api = getApi(), catalog = [];
    if (!api || !api.state) return catalog;
    (api.state.posts || []).forEach(function (post) {
      var hasVid = post.media && post.media.kind === "video", hasImg = post.media && post.media.kind === "image";
      catalog.push({
        id: "feed-" + post.id, sourceId: post.id, mediaType: hasVid ? "video" : hasImg ? "image" : "video_card",
        title: (post.content || "Publicação do Feed").slice(0, 72), author: post.author || "Comunidade SOUSA",
        summary: hasVid ? "Vídeo do Feed" : hasImg ? "Foto do Feed" : "Destaque do Feed",
        videoUrl: hasVid ? post.media.videoUrl : "", posterUrl: hasVid ? post.media.posterUrl : "", imageUrl: hasImg ? post.media.dataUrl : "", accent: "#0A1642"
      });
    });
    (api.state.stories || []).forEach(function (st) {
      catalog.push({
        id: "story-" + st.id, sourceId: st.id, mediaType: st.mediaKind === "video" ? "video" : st.mediaKind === "image" ? "image" : "story",
        title: (st.caption || "Story 24h").slice(0, 72), author: st.author || "Comunidade SOUSA",
        summary: "Story 24h · " + (st.time || "Agora"), videoUrl: st.videoUrl || "", posterUrl: st.posterUrl || "", imageUrl: st.dataUrl || "", accent: st.accent || "#0A1642"
      });
    });
    return catalog;
  }

  function renderCollectionsShelf() {
    var shelf = document.getElementById("mediaCollectionsShelf");
    if (!shelf) return;
    clearEl(shelf);

    var head = mk("div", "sc-collections-head"), tg = mk("div", "sc-collections-title-group");
    tg.appendChild(mk("h2", "sc-collections-title", "Coleções de Vídeo e Mídia do Feed"));
    tg.appendChild(mk("p", "sc-collections-sub", "Organize vídeos do Feed, fotos WebP e destaques de Stories em playlists temáticas."));
    var actions = mk("div", "sc-collections-actions");
    var btnStory = mk("button", "sc-btn-secondary", "+ Criar Story");
    btnStory.type = "button";
    btnStory.addEventListener("click", function () { var t = document.getElementById("btnToolStory"); if (t) t.click(); });
    var btnNewCol = mk("button", "sc-btn-primary", "+ Criar Coleção de Vídeo/Mídia");
    btnNewCol.type = "button";
    btnNewCol.id = "btnOpenNewCollectionModal";
    btnNewCol.addEventListener("click", function () { openCollectionModal(null); });
    actions.appendChild(btnStory); actions.appendChild(btnNewCol);
    head.appendChild(tg); head.appendChild(actions);
    shelf.appendChild(head);

    var tabs = mk("div", "sc-collections-tabs");
    ["Todas", "Vídeos do Feed", "Fotos & Álbuns", "Destaques de Stories"].forEach(function (label) {
      var tBtn = mk("button", "sc-col-tab" + (activeColFilter === label ? " is-active" : ""), label);
      tBtn.type = "button";
      tBtn.addEventListener("click", function () { activeColFilter = label; renderCollectionsShelf(); });
      tabs.appendChild(tBtn);
    });
    shelf.appendChild(tabs);

    var row = mk("div", "sc-collections-row");
    collections.filter(function (c) { return activeColFilter === "Todas" || kindLabel(c.kind) === activeColFilter; }).forEach(function (col) {
      var card = mk("button", "sc-col-card");
      card.type = "button";
      card.addEventListener("click", function () { openCollectionViewer(col.id); });
      var cov = mk("div", "sc-col-cover");
      var thumb = col.coverUrl || (col.items[0] && (col.items[0].posterUrl || col.items[0].imageUrl)) || "";
      if (thumb) {
        var img = document.createElement("img");
        img.src = thumb; img.alt = "Capa da coleção " + col.title; img.loading = "lazy";
        cov.appendChild(img);
      }
      cov.appendChild(mk("span", "sc-col-cover-scrim"));
      cov.appendChild(mk("span", "sc-col-cover-label", kindLabel(col.kind) + " · " + col.items.length + " item(ns)"));
      var body = mk("div", "sc-col-body");
      body.appendChild(mk("span", "sc-col-name", col.title));
      body.appendChild(mk("span", "sc-col-meta", col.theme + " · " + col.privacy + " · " + col.createdAt));
      card.appendChild(cov); card.appendChild(body);
      row.appendChild(card);
    });
    shelf.appendChild(row);
  }

  function openCollectionModal(preselectPostId) {
    var modal = document.getElementById("mediaCollectionModal");
    if (!modal) return;
    pendingColCoverUrl = ""; pendingColUploadItem = null;
    ["colTitleInput", "colDescInput"].forEach(function (id) { var el = document.getElementById(id); if (el) el.value = ""; });
    var st = document.getElementById("colMediaUploadStatus");
    if (st) st.textContent = "Opcional: envie um vídeo ou foto direto para esta coleção";
    var picker = document.getElementById("colFeedPickerList");
    if (picker) {
      clearEl(picker);
      buildCatalogFromState().forEach(function (item, idx) {
        var lbl = mk("label", "sc-col-pick-item");
        var cb = document.createElement("input");
        cb.type = "checkbox"; cb.value = String(idx); cb.dataset.catalogJson = JSON.stringify(item);
        if (preselectPostId && item.sourceId === preselectPostId) cb.checked = true;
        var txt = mk("span", "", "[" + item.summary + "] " + item.title);
        txt.style.fontSize = "0.78rem";
        lbl.appendChild(cb); lbl.appendChild(txt);
        picker.appendChild(lbl);
      });
    }
    modal.classList.add("is-open");
  }

  function closeCollectionModal() { var m = document.getElementById("mediaCollectionModal"); if (m) m.classList.remove("is-open"); }

  function renderViewerStage() {
    var col = collections.find(function (c) { return c.id === activeCollectionId; });
    var stage = document.getElementById("colPlaylistStage"), listEl = document.getElementById("colPlaylistItems");
    if (!col || !stage || !listEl) return;
    var titleEl = document.getElementById("colViewerTitle"), metaEl = document.getElementById("colViewerMeta");
    if (titleEl) titleEl.textContent = col.title;
    if (metaEl) metaEl.textContent = kindLabel(col.kind) + " · " + col.theme + " · " + col.privacy + " · " + col.items.length + " mídia(s)";
    clearEl(stage); clearEl(listEl);
    if (!col.items.length) { stage.appendChild(mk("p", "", "Coleção vazia. Salve vídeos do Feed ou Stories para montar sua playlist.")); return; }
    if (activePlaylistIdx >= col.items.length) activePlaylistIdx = 0;
    var item = col.items[activePlaylistIdx];
    if (item.videoUrl) {
      var v = document.createElement("video");
      v.controls = true; v.playsInline = true; if (item.posterUrl) v.poster = item.posterUrl; v.src = item.videoUrl;
      stage.appendChild(v);
    } else if (item.imageUrl) {
      var im = document.createElement("img");
      im.src = item.imageUrl; im.alt = item.title;
      stage.appendChild(im);
    } else {
      var cap = mk("div", "", item.title);
      cap.style.cssText = "padding:14px;font-weight:800;font-size:1rem;color:#FFD700;";
      var sub = mk("div", "", item.author + " · " + item.summary);
      sub.style.cssText = "font-size:0.8rem;color:#E2E8F0;";
      stage.appendChild(cap); stage.appendChild(sub);
    }
    col.items.forEach(function (entry, idx) {
      var row = mk("div", "sc-col-playlist-row" + (idx === activePlaylistIdx ? " is-current" : ""));
      var info = mk("span", "", (idx + 1) + ". " + entry.title + " (" + entry.summary + ")");
      info.style.fontSize = "0.78rem";
      row.addEventListener("click", function () { activePlaylistIdx = idx; renderViewerStage(); });
      var delBtn = mk("button", "sc-btn-secondary", "Remover");
      delBtn.type = "button";
      delBtn.addEventListener("click", function (ev) {
        ev.stopPropagation(); col.items.splice(idx, 1); saveCollections(); renderCollectionsShelf(); renderViewerStage();
      });
      row.appendChild(info); row.appendChild(delBtn);
      listEl.appendChild(row);
    });
  }

  function openCollectionViewer(colId) {
    activeCollectionId = colId; activePlaylistIdx = 0; renderViewerStage();
    var m = document.getElementById("collectionViewerModal");
    if (m) m.classList.add("is-open");
  }

  function saveItem(item, preferredKind) {
    var api = getApi();
    var target = collections.find(function (c) { return c.kind === (preferredKind || "videos_feed"); }) || collections[0];
    if (!target) { collections = defaultCollections(); target = collections[0]; }
    if (!target.items.some(function (it) { return it.id === item.id; })) {
      target.items.unshift(item); saveCollections(); renderCollectionsShelf();
    }
    if (api) api.showToast("Salvo na coleção \"" + target.title + "\"!");
  }

  function enhanceFeedButtons() {
    var api = getApi(), list = document.getElementById("feedList");
    if (!api || !list) return;
    list.querySelectorAll("article.sc-post").forEach(function (art, idx) {
      var post = api.state.posts[idx], actions = art.querySelector(".sc-post-actions");
      if (!post || !actions || actions.querySelector(".sc-post-col-btn")) return;
      var btn = mk("button", "sc-action-btn sc-post-col-btn", post.media && post.media.kind === "video" ? "+ Coleção de Vídeo" : "+ Coleção");
      btn.type = "button";
      btn.addEventListener("click", function () {
        saveItem({
          id: "feed-" + post.id, sourceId: post.id, mediaType: post.media ? post.media.kind : "video_card",
          title: (post.content || "Mídia do Feed").slice(0, 72), author: post.author || "SOUSA Sphere",
          summary: post.media && post.media.kind === "video" ? "Vídeo do Feed" : "Mídia do Feed",
          videoUrl: (post.media && post.media.videoUrl) || "", posterUrl: (post.media && post.media.posterUrl) || "",
          imageUrl: (post.media && post.media.dataUrl) || "", accent: "#0A1642"
        }, "videos_feed");
      });
      actions.appendChild(btn);
    });
  }

  function bindEvents() {
    var on = function (id, ev, fn) { var e = document.getElementById(id); if (e) e.addEventListener(ev, fn); };
    on("btnToolCollection", "click", function () { openCollectionModal(null); });
    on("btnCloseCollectionModal", "click", closeCollectionModal);
    on("btnCancelCollection", "click", closeCollectionModal);

    var fileIn = document.getElementById("colDirectMediaInput");
    on("btnPickCollectionMedia", "click", function () { if (fileIn) fileIn.click(); });
    if (fileIn) {
      fileIn.addEventListener("change", function (ev) {
        var file = ev.target.files && ev.target.files[0]; ev.target.value = "";
        var api = getApi(), st = document.getElementById("colMediaUploadStatus");
        if (!file || !api) return;
        var isVid = String(file.type || "").indexOf("video/") === 0;
        var task = isVid && api.optimizeVideoFile ? api.optimizeVideoFile(file, "feed") : api.optimizeImageFile ? api.optimizeImageFile(file, "feed") : null;
        if (!task) return;
        if (st) st.textContent = "Otimizando mídia leve (Regra 0800)...";
        task.then(function (res) {
          pendingColUploadItem = { id: "col-up-" + Date.now(), mediaType: res.kind, title: file.name.replace(/\.[^.]+$/, "").slice(0, 60), author: api.state.activeUser.name, summary: res.summary, videoUrl: res.videoUrl || "", posterUrl: res.posterUrl || "", imageUrl: res.dataUrl || "", accent: "#0A1642" };
          if (!pendingColCoverUrl) pendingColCoverUrl = res.posterUrl || res.dataUrl || "";
          if (st) st.textContent = "Anexado · " + res.summary;
        }).catch(function (err) { if (st) st.textContent = (err && err.message) || "Erro ao otimizar."; });
      });
    }

    on("btnSaveCollection", "click", function () {
      var api = getApi(), val = function (id, d) { return String((document.getElementById(id) || {}).value || d || "").trim(); };
      var title = val("colTitleInput", ""), desc = val("colDescInput", ""), kind = val("colKindSelect", "videos_feed"), theme = val("colThemeSelect", "Tecnologia"), privacy = val("colPrivacySelect", "Pública");
      var share = Boolean((document.getElementById("colShareToFeedCheck") || {}).checked);
      if (title.length < 2) { if (api) api.showToast("Informe um título para a coleção."); return; }
      var items = [];
      document.querySelectorAll("#colFeedPickerList input[type='checkbox']:checked").forEach(function (cb) {
        try { items.push(JSON.parse(cb.dataset.catalogJson || "{}")); } catch (_e) {}
      });
      if (pendingColUploadItem) items.unshift(pendingColUploadItem);
      if (!items.length) items.push({ id: "col-card-" + Date.now(), mediaType: "video_card", title: title, author: api ? api.state.activeUser.name : "Elias Pereira de Sousa", summary: kindLabel(kind) + " · " + theme, accent: "#0A1642" });
      collections.unshift({ id: "col-" + Date.now(), title: title, description: desc || "Coleção SOUSA Sphere.", kind: kind, theme: theme, privacy: privacy, coverUrl: pendingColCoverUrl, createdAt: "Agora", items: items });
      saveCollections(); renderCollectionsShelf(); closeCollectionModal();
      if (share && api && api.state) {
        api.state.posts.unshift({ id: "post-col-" + Date.now(), author: api.state.activeUser.name, authorRole: api.state.activeUser.role, authorMode: api.state.activeUser.profileMode, topic: theme, createdAt: "Agora", content: "Nova coleção de vídeo/mídia: \"" + title + "\" (" + items.length + " item(ns)). " + desc + " #SOUSA Sphere #ColecoesDeVideo", likes: 0, liked: false, comments: [], media: null });
        api.persistState(); api.renderFeed();
      }
      if (api) api.showToast("Coleção \"" + title + "\" criada com sucesso!");
    });

    on("btnCloseCollectionViewer", "click", function () {
      var m = document.getElementById("collectionViewerModal"), v = m ? m.querySelector("video") : null;
      if (v) v.pause(); if (m) m.classList.remove("is-open");
    });
    on("btnColPrevItem", "click", function () {
      var c = collections.find(function (x) { return x.id === activeCollectionId; });
      if (c && c.items.length) { activePlaylistIdx = (activePlaylistIdx - 1 + c.items.length) % c.items.length; renderViewerStage(); }
    });
    on("btnColNextItem", "click", function () {
      var c = collections.find(function (x) { return x.id === activeCollectionId; });
      if (c && c.items.length) { activePlaylistIdx = (activePlaylistIdx + 1) % c.items.length; renderViewerStage(); }
    });
    on("btnColShareFeed", "click", function () {
      var api = getApi(), c = collections.find(function (x) { return x.id === activeCollectionId; });
      if (!api || !c) return;
      api.state.posts.unshift({ id: "post-colshare-" + Date.now(), author: api.state.activeUser.name, authorRole: api.state.activeUser.role, authorMode: api.state.activeUser.profileMode, topic: c.theme, createdAt: "Agora", content: "Compartilhando a coleção \"" + c.title + "\" (" + c.items.length + " item(ns) · " + kindLabel(c.kind) + ") na SOUSA Sphere! #SOUSA Sphere", likes: 0, liked: false, comments: [], media: null });
      api.persistState(); api.renderFeed(); api.showToast("Coleção compartilhada no Feed!");
    });
  }

  function init() {
    renderCollectionsShelf(); bindEvents(); enhanceFeedButtons();
    document.addEventListener("sousa:feed-rendered", enhanceFeedButtons);
  }

  window.SousaVideoCollections = { openModal: openCollectionModal, openViewer: openCollectionViewer, saveItem: saveItem, refresh: renderCollectionsShelf };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
