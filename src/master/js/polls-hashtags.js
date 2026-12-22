(function () {
  "use strict";

  var HASHTAG_KEY = "sousa_sphere_hashtags_v1";
  var POLL_THEMES = [
    "Tecnologia", "Comunidade & Cidade", "Esportes", "Cultura & Música",
    "Educação", "Negócios & Empreendedorismo", "Política & Cidadania",
    "Entretenimento", "Saúde & Bem-estar", "Gastronomia", "Ciência & IA", "Nostalgia"
  ];
  var activeHashtag = "", filterPollsOnly = false, extraOptionCount = 0;

  function getApi() { return window.SousaSphereAPI || null; }
  function isGuest() { return Boolean(window.SousaGuestAccount && window.SousaGuestAccount.isGuestMode()); }
  function guardGuest(action) {
    if (!isGuest()) return false;
    var api = getApi();
    if (api) api.showToast("Modo Visitante: cadastre-se (13+) para " + action + ".");
    if (window.SousaGuestAccount) window.SousaGuestAccount.exitGuestMode(true, false);
    return true;
  }
  function clearNode(el) { while (el && el.firstChild) el.removeChild(el.firstChild); }
  function mk(tag, cls, txt) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    if (txt !== undefined) el.textContent = txt;
    return el;
  }
  function normalizeTag(raw) {
    var clean = String(raw || "").trim().replace(/^#+/, "").replace(/[^\p{L}\p{N}_]/gu, "");
    return clean.length >= 2 ? "#" + clean.slice(0, 36) : "";
  }
  function extractTagsFromText(text) {
    var out = [], re = /#([\p{L}\p{N}_]{2,36})/gu, m;
    while ((m = re.exec(String(text || ""))) !== null) {
      var t = "#" + m[1];
      if (out.indexOf(t) === -1) out.push(t);
    }
    return out;
  }
  function defaultHashtagStore() {
    return {
      tags: {
        "#SOUSASphere": { tag: "#SOUSASphere", theme: "Tecnologia", note: "Praça digital soberana de Itinga do Pará - PA", boosts: 0 },
        "#ItingaDoPará": { tag: "#ItingaDoPará", theme: "Comunidade & Cidade", note: "Notícias, eventos e empreendedores locais", boosts: 0 },
        "#SoberaniaDigital": { tag: "#SoberaniaDigital", theme: "Política & Cidadania", note: "Transparência Regra 0800 e dados sob controle", boosts: 0 },
        "#CulturaParaense": { tag: "#CulturaParaense", theme: "Cultura & Música", note: "Música, culinária e tradições do Pará", boosts: 0 },
        "#DomEliseu": { tag: "#DomEliseu", theme: "Comunidade & Cidade", note: "Conexões regionais Pará & Maranhão", boosts: 0 },
        "#EducaçãoLivre": { tag: "#EducaçãoLivre", theme: "Educação", note: "Grupos de estudo e aprendizado colaborativo", boosts: 0 }
      }
    };
  }
  function loadStore() {
    try {
      var parsed = JSON.parse(window.localStorage.getItem(HASHTAG_KEY) || "null");
      if (parsed && typeof parsed.tags === "object") { if (!parsed.seededBoostsCleaned) { var seeded = { "#sousasphere": 18, "#itingadopara": 15, "#soberaniadigital": 12, "#culturaparaense": 9, "#domeliseu": 7, "#educacaolivre": 6 }; Object.keys(parsed.tags).forEach(function (k) { var nk = k.toLowerCase().normalize("NFD").replace(/[^a-z0-9#]/g, ""); if (seeded[nk]) parsed.tags[k].boosts = Math.max(0, (Number(parsed.tags[k].boosts) || 0) - seeded[nk]); }); parsed.seededBoostsCleaned = true; saveStore(parsed); } return parsed; } return defaultHashtagStore();
    } catch (_e) { return defaultHashtagStore(); }
  }
  function saveStore(st) { try { window.localStorage.setItem(HASHTAG_KEY, JSON.stringify(st)); } catch (_e) {} }

  function getRankedHashtags() {
    var api = getApi(), store = loadStore(), map = {};
    Object.keys(store.tags).forEach(function (k) {
      var it = store.tags[k];
      map[it.tag.toLowerCase()] = { tag: it.tag, theme: it.theme || "Comunidade & Cidade", note: it.note || "", boosts: Number(it.boosts) || 0, postCount: 0 };
    });
    if (api && Array.isArray(api.state.posts)) {
      api.state.posts.forEach(function (post) {
        extractTagsFromText((post.content || "") + " " + (post.poll ? (post.poll.question || "") : "")).forEach(function (t) {
          var key = t.toLowerCase();
          if (!map[key]) map[key] = { tag: t, theme: post.topic || "Comunidade & Cidade", note: "", boosts: 1, postCount: 0 };
          map[key].postCount += 1;
        });
      });
    }
    return Object.keys(map).map(function (k) {
      map[k].score = map[k].boosts * 2 + map[k].postCount * 3;
      return map[k];
    }).sort(function (a, b) { return b.score - a.score; });
  }

  function boostHashtag(rawTag, theme, note, alsoPublish) {
    if (guardGuest("subir hashtags na SOUSA Sphere")) return false;
    var tag = normalizeTag(rawTag), api = getApi();
    if (!tag) { if (api) api.showToast("Digite uma hashtag válida com pelo menos 2 letras ou números."); return false; }
    var store = loadStore();
    var key = Object.keys(store.tags).find(function (k) { return k.toLowerCase() === tag.toLowerCase(); }) || tag;
    if (!store.tags[key]) store.tags[key] = { tag: tag, theme: theme || "Comunidade & Cidade", note: String(note || "").trim().slice(0, 140), boosts: 1 };
    else {
      store.tags[key].boosts = (Number(store.tags[key].boosts) || 0) + 1;
      if (theme) store.tags[key].theme = theme;
      if (note && String(note).trim()) store.tags[key].note = String(note).trim().slice(0, 140);
    }
    saveStore(store);
    if (alsoPublish && api) {
      var u = api.state.activeUser;
      api.state.posts.unshift({
        id: "post-tag-" + Date.now(), author: u.name, authorRole: u.role, authorMode: u.profileMode || "hybrid",
        topic: theme || "Comunidade & Cidade", createdAt: "Agora",
        content: (note ? String(note).trim() + " " : "Subindo agora na praça digital: ") + store.tags[key].tag + " #SOUSASphere",
        likes: 0, liked: false, comments: [], media: null
      });
      api.persistState(); api.renderFeed();
    }
    renderTrendingWidget(); renderComposerHashtagBar();
    if (api) api.showToast("Hashtag " + store.tags[key].tag + " impulsionada no ranking! (" + store.tags[key].boosts + " impulsos)");
    return true;
  }

  function insertHashtagIntoComposer(tag) {
    var api = getApi(), input = document.getElementById("postContentInput");
    if (!input) return;
    if (api) api.switchView("inicio");
    var val = input.value || "";
    if (val.toLowerCase().indexOf(tag.toLowerCase()) === -1) input.value = (val ? val.trim() + " " : "") + tag + " ";
    input.focus();
  }
  function setActiveHashtagFilter(tag) {
    activeHashtag = tag || "";
    var api = getApi();
    if (api && activeHashtag) api.switchView("inicio");
    renderTrendingWidget(); applyFeedFiltersAndFormatting();
  }
  function renderComposerHashtagBar() {
    var bar = document.getElementById("composerHashtagBar");
    if (!bar) return;
    clearNode(bar);
    bar.appendChild(mk("span", "sc-composer-hashtag-lbl", "Subir / Inserir #tag:"));
    getRankedHashtags().slice(0, 6).forEach(function (item) {
      var btn = mk("button", "sc-hashtag-insert-btn", item.tag);
      btn.type = "button";
      btn.addEventListener("click", function () { insertHashtagIntoComposer(item.tag); });
      bar.appendChild(btn);
    });
  }
  function renderTrendingWidget() {
    var list = document.getElementById("rightTrendingHashtagsList"), countEl = document.getElementById("rightTrendingCount");
    if (!list) return;
    clearNode(list);
    var ranked = getRankedHashtags();
    if (countEl) countEl.textContent = ranked.length + " em alta";
    ranked.slice(0, 7).forEach(function (item, idx) {
      var li = mk("li", "sc-trend-item" + (activeHashtag.toLowerCase() === item.tag.toLowerCase() ? " is-active" : ""));
      var main = mk("button", "sc-trend-main"); main.type = "button";
      var row = mk("div", "sc-trend-tag-row");
      row.appendChild(mk("span", "sc-trend-rank", "#" + (idx + 1)));
      row.appendChild(mk("span", "sc-trend-tag", item.tag));
      main.appendChild(row);
      main.appendChild(mk("div", "sc-trend-meta", item.theme + " · " + item.postCount + " post(s) · " + item.boosts + " impulsos"));
      main.addEventListener("click", function () { setActiveHashtagFilter(activeHashtag.toLowerCase() === item.tag.toLowerCase() ? "" : item.tag); });
      var boostBtn = document.createElement("button");
      boostBtn.className = "sc-trend-boost-btn";
      boostBtn.type = "button";
      var upSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      upSvg.setAttribute("width", "12"); upSvg.setAttribute("height", "12"); upSvg.setAttribute("viewBox", "0 0 24 24");
      upSvg.setAttribute("fill", "none"); upSvg.setAttribute("stroke", "currentColor"); upSvg.setAttribute("stroke-width", "2.4");
      upSvg.setAttribute("aria-hidden", "true");
      var upPath = document.createElementNS("http://www.w3.org/2000/svg", "path");
      upPath.setAttribute("d", "M12 19V5M5 12l7-7 7 7");
      upSvg.appendChild(upPath);
      boostBtn.appendChild(upSvg);
      boostBtn.appendChild(document.createTextNode(" Subir"));
      boostBtn.title = "Impulsionar " + item.tag + " no ranking";
      boostBtn.addEventListener("click", function (ev) { ev.stopPropagation(); boostHashtag(item.tag, item.theme, "", false); });
      li.appendChild(main); li.appendChild(boostBtn); list.appendChild(li);
    });
  }
  function linkifyHashtagsInNode(pEl, rawText) {
    clearNode(pEl);
    var re = /(#[\p{L}\p{N}_]{2,36})/gu, last = 0, m;
    while ((m = re.exec(rawText)) !== null) {
      if (m.index > last) pEl.appendChild(document.createTextNode(rawText.slice(last, m.index)));
      var tag = m[1], btn = mk("button", "sc-hashtag-link", tag); btn.type = "button";
      btn.addEventListener("click", (function (t) { return function () { setActiveHashtagFilter(t); }; })(tag));
      pEl.appendChild(btn); last = m.index + tag.length;
    }
    if (last < rawText.length) pEl.appendChild(document.createTextNode(rawText.slice(last)));
  }

  function applyFeedFiltersAndFormatting() {
    var api = getApi(), list = document.getElementById("feedList"), banner = document.getElementById("feedHashtagBanner");
    if (!api || !list) return;
    var matched = 0;
    list.querySelectorAll("article.sc-post").forEach(function (art, idx) {
      var post = api.state.posts[idx];
      if (!post) return;
      var bodyEl = art.querySelector(".sc-post-body");
      if (bodyEl && post.content) linkifyHashtagsInNode(bodyEl, post.content);
      var pollCard = art.querySelector(".sc-poll-card");
      if (pollCard && post.poll) {
        if (!pollCard.querySelector(".sc-poll-theme-line")) {
          var line = mk("div", "sc-poll-theme-line");
          line.appendChild(mk("span", "sc-poll-theme-tag", "Enquete · Tema: " + (post.poll.theme || post.topic || "Comunidade & Cidade")));
          line.appendChild(mk("span", "sc-poll-duration-txt", "Duração: " + (post.poll.duration || "7 dias")));
          pollCard.insertBefore(line, pollCard.firstChild);
        }
        pollCard.querySelectorAll(".sc-poll-opt-btn").forEach(function (b, bIdx) {
          if (!b.dataset.guestGuard) {
            b.dataset.guestGuard = "1";
            b.addEventListener("click", function (ev) { if (guardGuest("votar em enquetes")) { ev.preventDefault(); ev.stopImmediatePropagation(); } }, true);
          }
          var opt = post.poll.options && post.poll.options[bIdx], pctSpan = b.querySelector(".sc-poll-pct");
          if (opt && pctSpan && !pctSpan.dataset.votesShown) { pctSpan.dataset.votesShown = "1"; pctSpan.textContent = pctSpan.textContent + " (" + (opt.votes || 0) + ")"; }
        });
      }
      var matchesTag = !activeHashtag || String(post.content || "").toLowerCase().indexOf(activeHashtag.toLowerCase()) !== -1;
      var matchesPoll = !filterPollsOnly || Boolean(post.poll && Array.isArray(post.poll.options) && post.poll.options.length >= 2);
      if (activeHashtag || filterPollsOnly) art.style.display = matchesTag && matchesPoll ? "" : "none";
      if (art.style.display !== "none") matched++;
    });
    if (banner) {
      clearNode(banner);
      if (activeHashtag || filterPollsOnly) {
        banner.classList.add("is-visible");
        var info = mk("div", "sc-hashtag-filter-info");
        info.appendChild(mk("div", "sc-hashtag-filter-title", activeHashtag ? "Hashtag em destaque: " + activeHashtag : "Exibindo apenas Enquetes da Comunidade"));
        info.appendChild(mk("div", "sc-hashtag-filter-meta", matched + " publicação(ões) encontrada(s) no feed."));
        var acts = mk("div", "sc-hashtag-filter-actions");
        if (activeHashtag) {
          var pubBtn = mk("button", "sc-btn-gold", "Publicar com " + activeHashtag); pubBtn.type = "button";
          pubBtn.addEventListener("click", function () { insertHashtagIntoComposer(activeHashtag); });
          acts.appendChild(pubBtn);
        }
        var clearBtn = mk("button", "sc-btn-secondary", "Limpar filtro"); clearBtn.type = "button";
        clearBtn.addEventListener("click", function () { activeHashtag = ""; filterPollsOnly = false; renderTrendingWidget(); api.renderFeed(); });
        acts.appendChild(clearBtn); banner.appendChild(info); banner.appendChild(acts);
      } else banner.classList.remove("is-visible");
    }
  }

  function addExtraPollOptionInput() {
    var box = document.getElementById("pollExtraOptions");
    if (!box || extraOptionCount >= 3) return;
    extraOptionCount++;
    var row = mk("div", "sc-poll-extra-row"), inp = document.createElement("input");
    inp.type = "text"; inp.className = "sc-input sc-poll-extra-input"; inp.maxLength = 70; inp.placeholder = "Opção " + (3 + extraOptionCount) + " (opcional)";
    var rem = mk("button", "sc-poll-remove-opt", "Remover"); rem.type = "button";
    rem.addEventListener("click", function () { row.remove(); extraOptionCount = Math.max(0, extraOptionCount - 1); });
    row.appendChild(inp); row.appendChild(rem); box.appendChild(row);
  }
  function wirePollPublishingCapture() {
    var btnPub = document.getElementById("btnPublishPost");
    if (!btnPub) return;
    btnPub.addEventListener("click", function () {
      var pollBuilder = document.getElementById("composerPollBuilder");
      if (!pollBuilder || !pollBuilder.classList.contains("is-open")) return;
      var q = String((document.getElementById("pollQuestionInput") || {}).value || "").trim();
      var baseOpts = ["pollOpt1", "pollOpt2", "pollOpt3"].map(function (id) { return String((document.getElementById(id) || {}).value || "").trim(); });
      document.querySelectorAll(".sc-poll-extra-input").forEach(function (el) { baseOpts.push(String(el.value || "").trim()); });
      var validOpts = baseOpts.filter(Boolean).slice(0, 6);
      var theme = String((document.getElementById("pollThemeSelect") || {}).value || "Tecnologia");
      var duration = String((document.getElementById("pollDurationSelect") || {}).value || "7 dias");
      var input = document.getElementById("postContentInput");
      if (validOpts.length >= 2 && input && !input.value.trim()) input.value = "Enquete (" + theme + "): " + (q || "Participe da votação!") + " #Enquete #SOUSASphere";
      window.setTimeout(function () {
        var api = getApi();
        var targetPost = api && Array.isArray(api.state.posts) ? (api.state.posts.filter(function (p) { return p && !p.pinned; })[0] || api.state.posts[0]) : null;
        if (api && targetPost && validOpts.length >= 2) {
          targetPost.topic = theme;
          targetPost.poll = { question: q || "Enquete da comunidade", theme: theme, duration: duration, votedIndex: null, options: validOpts.map(function (label) { return { label: label, votes: 0 }; }) };
          api.persistState(); api.renderFeed(); renderTrendingWidget();
          var extraBox = document.getElementById("pollExtraOptions");
          if (extraBox) clearNode(extraBox);
          extraOptionCount = 0;
        }
      }, 60);
    }, true);
  }
  function wireGoogleDevBioSync() {
    var fetchBtn = document.getElementById("btnFetchGdevBio"), urlInput = document.getElementById("gdevProfileUrlInput"), statusEl = document.getElementById("gdevBioSyncStatus");
    if (!fetchBtn || !urlInput) return;
    fetchBtn.addEventListener("click", function () {
      if (guardGuest("sincronizar a bio oficial do Fundador #001")) return;
      var rawUrl = urlInput.value.trim();
      if (!rawUrl) { if (statusEl) { statusEl.textContent = "Informe seu link público g.dev/... ou developers.google.com/profile/..."; statusEl.className = "sc-alert is-error"; } return; }
      if (statusEl) { statusEl.textContent = "Consultando Área Dev do Google..."; statusEl.className = "sc-alert"; }
      fetch("/api/google-dev-bio?url=" + encodeURIComponent(rawUrl))
        .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, data: d }; }); })
        .then(function (res) {
          if (!res.ok || !res.data || !res.data.bio) throw new Error((res.data && res.data.error) || "Bio pública indisponível. Cole o texto diretamente no campo Bio abaixo.");
          var bioInput = document.getElementById("profileBioInput"), api = getApi();
          if (bioInput) bioInput.value = res.data.bio;
          if (api && api.state && api.state.activeUser) {
            api.state.activeUser.bio = res.data.bio; api.state.activeUser.googleDevUrl = res.data.url || rawUrl;
            api.persistState();
            if (window.SousaProfileEditor) window.SousaProfileEditor.syncBioAndIdentity();
            api.showToast("Bio oficial da Área Dev do Google aplicada ao Fundador #001!");
          }
          if (statusEl) { statusEl.textContent = "Bio sincronizada da Área Dev do Google! Clique em 'Salvar perfil e bio' para salvar também na nuvem."; statusEl.className = "sc-alert is-ok"; }
        })
        .catch(function (err) { if (statusEl) { statusEl.textContent = err.message || "Falha ao consultar Área Dev do Google."; statusEl.className = "sc-alert is-error"; } });
    });
  }

  function initPollsAndHashtags() {
    var api = getApi();
    if (!api) return;
    ["pollThemeSelect", "hashtagThemeSelect"].forEach(function (id) {
      var sel = document.getElementById(id);
      if (!sel || sel.options.length > 0) return;
      POLL_THEMES.forEach(function (t) { var o = document.createElement("option"); o.value = t; o.textContent = t; sel.appendChild(o); });
    });
    var btnAddOpt = document.getElementById("btnAddPollOption");
    if (btnAddOpt) btnAddOpt.addEventListener("click", addExtraPollOptionInput);
    var modal = document.getElementById("hashtagBoostModal");
    var openModal = function () { if (!guardGuest("subir uma nova hashtag") && modal) { modal.classList.add("is-open"); var i = document.getElementById("hashtagNameInput"); if (i) i.focus(); } };
    var closeModal = function () { if (modal) modal.classList.remove("is-open"); };
    ["btnOpenHashtagModal", "btnToolBoostHashtag"].forEach(function (id) { var el = document.getElementById(id); if (el) el.addEventListener("click", openModal); });
    ["btnCloseHashtagModal", "btnCancelHashtagModal"].forEach(function (id) { var el = document.getElementById(id); if (el) el.addEventListener("click", closeModal); });
    if (modal) modal.addEventListener("click", function (ev) { if (ev.target === modal) closeModal(); });
    var form = document.getElementById("hashtagBoostForm");
    if (form) form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      if (boostHashtag((document.getElementById("hashtagNameInput") || {}).value, (document.getElementById("hashtagThemeSelect") || {}).value, (document.getElementById("hashtagNoteInput") || {}).value, Boolean((document.getElementById("hashtagPublishCheck") || {}).checked))) {
        form.reset(); closeModal();
      }
    });
    var btnFilterPolls = document.getElementById("btnQuickFilterPolls");
    if (btnFilterPolls) btnFilterPolls.addEventListener("click", function () { filterPollsOnly = !filterPollsOnly; api.switchView("inicio"); applyFeedFiltersAndFormatting(); });
    wirePollPublishingCapture(); wireGoogleDevBioSync(); renderTrendingWidget(); renderComposerHashtagBar(); applyFeedFiltersAndFormatting();
    document.addEventListener("sousa:feed-rendered", function () { renderTrendingWidget(); renderComposerHashtagBar(); window.setTimeout(applyFeedFiltersAndFormatting, 15); });
    window.SousaPollsHashtags = { boostHashtag: boostHashtag, filterByHashtag: setActiveHashtagFilter, refresh: function () { renderTrendingWidget(); renderComposerHashtagBar(); applyFeedFiltersAndFormatting(); } };
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initPollsAndHashtags);
  else initPollsAndHashtags();
})();
