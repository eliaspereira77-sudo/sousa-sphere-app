(function () {
  "use strict";

  var USER_COMM_KEY = "sousa_sphere_user_communities_v1";
  var activeInterestFilter = "Todos";
  var pollOpen = false;
  var notifPopoverOpen = false;
  var userCommunities = ["História & Fontes Primárias", "Valores, Família & Tradição", "Comunidade & Cidade", "Tecnologia"];
  try {
    var savedComms = JSON.parse(window.localStorage.getItem(USER_COMM_KEY) || "null");
    if (Array.isArray(savedComms) && savedComms.length) userCommunities = savedComms;
  } catch (_e) {}

  function getApi() { return window.SousaSphereAPI || null; }
  function clearNode(el) { while (el && el.firstChild) el.removeChild(el.firstChild); }

  function syncUserInterests(api) {
    if (!api || !api.state || !api.state.activeUser) return;
    var ints = api.state.activeUser.interests;
    if (Array.isArray(ints) && ints.length) {
      userCommunities = ints.slice();
      try { window.localStorage.setItem(USER_COMM_KEY, JSON.stringify(userCommunities)); } catch (_e) {}
    }
  }

  function ensureChronologicalOrder(api) {
    if (!api || !api.state || !Array.isArray(api.state.posts)) return;
    var now = Date.now();
    api.state.posts.forEach(function (p, i) {
      if (p && typeof p.publishedAtMs !== "number") p.publishedAtMs = now - (i + 1) * 3600000;
    });
    if (window.SousaDossieAcademy && typeof window.SousaDossieAcademy.isMeritSortActive === "function" && window.SousaDossieAcademy.isMeritSortActive()) {
      return;
    }
    api.state.posts.sort(function (a, b) {
      var pinDiff = (b && b.pinned ? 1 : 0) - (a && a.pinned ? 1 : 0);
      return pinDiff !== 0 ? pinDiff : (Number(b.publishedAtMs) || 0) - (Number(a.publishedAtMs) || 0);
    });
  }

  function renderTransparencyBar(visibleCount, totalCount) {
    var bar = document.getElementById("feedTransparencyBar");
    var api = getApi();
    if (!bar) return;
    clearNode(bar);
    var isFounder = !(window.SousaSessionGuard && typeof window.SousaSessionGuard.isUser01Session === "function" && !window.SousaSessionGuard.isUser01Session());
    var meritMode = Boolean(window.SousaDossieAcademy && typeof window.SousaDossieAcademy.isMeritSortActive === "function" && window.SousaDossieAcademy.isMeritSortActive());
    var left = document.createElement("span");
    left.className = "sc-anti-shadowban-text";
    left.textContent = isFounder
      ? (meritMode ? "Modo Mérito & Fonte (opcional)" : "Feed Cronológico · Zero Shadowban") + " · " + visibleCount + "/" + totalCount + " publicações · Seção 230, 5ª Emenda (Due Process) & Marco Civil"
      : (meritMode ? "Ordenação por Mérito & Fonte" : "Ordem cronológica real · Zero Shadowban") + " · " + visibleCount + "/" + totalCount + " publicações · Seção 230 & Devido Processo Legal";
    bar.appendChild(left);
    if (activeInterestFilter !== "Todos") {
      var rst = document.createElement("button");
      rst.type = "button";
      rst.className = "sc-anti-shadowban-reset";
      rst.textContent = "Mostrar tudo (" + activeInterestFilter + ")";
      rst.addEventListener("click", function () {
        activeInterestFilter = "Todos";
        renderInterestFilterBar();
        if (api) { api.renderFeed(); enhanceFeedCards(); }
      });
      bar.appendChild(rst);
    }
  }

  function renderSkeletons(container) {
    if (!container) return;
    clearNode(container);
    var wrap = document.createElement("div");
    wrap.className = "sc-skeleton-wrap";
    for (var i = 0; i < 2; i++) {
      var card = document.createElement("div"); card.className = "sc-skeleton-card";
      var row = document.createElement("div"); row.className = "sc-skel-row";
      var circ = document.createElement("div"); circ.className = "sc-skel-circle";
      var col = document.createElement("div"); col.style.cssText = "flex:1;display:flex;flex-direction:column;gap:7px;";
      var l1 = document.createElement("div"); l1.className = "sc-skel-line w-40";
      var l2 = document.createElement("div"); l2.className = "sc-skel-line w-65";
      col.appendChild(l1); col.appendChild(l2); row.appendChild(circ); row.appendChild(col);
      var b1 = document.createElement("div"); b1.className = "sc-skel-line w-92 h-18";
      var b2 = document.createElement("div"); b2.className = "sc-skel-line w-65";
      card.appendChild(row); card.appendChild(b1); card.appendChild(b2); wrap.appendChild(card);
    }
    container.appendChild(wrap);
  }

  function buildPollElement(post, api) {
    if (!post.poll || !Array.isArray(post.poll.options) || post.poll.options.length < 2) return null;
    var box = document.createElement("div"); box.className = "sc-poll-card";
    var q = document.createElement("div"); q.className = "sc-poll-question";
    q.textContent = post.poll.question || "Enquete da comunidade";
    box.appendChild(q);
    var totalVotes = post.poll.options.reduce(function (acc, o) { return acc + (o.votes || 0); }, 0);
    post.poll.options.forEach(function (opt, idx) {
      var btn = document.createElement("button"); btn.type = "button";
      btn.className = "sc-poll-opt-btn" + (post.poll.votedIndex === idx ? " is-voted" : "");
      var pct = totalVotes > 0 ? Math.round(((opt.votes || 0) / totalVotes) * 100) : 0;
      var bar = document.createElement("span"); bar.className = "sc-poll-bar";
      bar.style.cssText = "width:100%;transform:scaleX(" + (pct / 100) + ");";
      var txt = document.createElement("span"); txt.className = "sc-poll-opt-text"; txt.textContent = opt.label;
      var pctEl = document.createElement("span"); pctEl.className = "sc-poll-pct"; pctEl.textContent = pct + "%";
      btn.appendChild(bar); btn.appendChild(txt); btn.appendChild(pctEl);
      btn.addEventListener("click", function () {
        if (typeof post.poll.votedIndex === "number" && post.poll.options[post.poll.votedIndex]) {
          post.poll.options[post.poll.votedIndex].votes = Math.max(0, (post.poll.options[post.poll.votedIndex].votes || 1) - 1);
        }
        post.poll.votedIndex = idx; opt.votes = (opt.votes || 0) + 1;
        api.persistState(); enhanceFeedCards();
        api.showToast("Voto registrado instantaneamente na enquete!");
      });
      box.appendChild(btn);
    });
    var meta = document.createElement("div"); meta.className = "sc-poll-meta sc-mono";
    meta.textContent = totalVotes + " voto(s) · Enquete transparente SOUSA Sphere";
    box.appendChild(meta);
    return box;
  }

  function matchesInterestFilter(post) {
    if (activeInterestFilter === "Todos") return true;
    var postTopic = post.topic || (post.poll && post.poll.theme) || "Tecnologia";
    if (activeInterestFilter === "Enquetes") {
      return Boolean(post.poll && Array.isArray(post.poll.options) && post.poll.options.length >= 2);
    }
    if (activeInterestFilter === "Minhas Comunidades") {
      return userCommunities.some(function (c) { return postTopic.indexOf(c) === 0 || c.indexOf(postTopic) === 0; });
    }
    if (activeInterestFilter === "História & Fontes") {
      return postTopic.indexOf("História") === 0 || Boolean(post.verifiedSource) || /#FonteVerificada|#HistoriaSemFiltro/i.test(post.content || "");
    }
    if (activeInterestFilter === "Valores & Família") {
      return postTopic.indexOf("Valores") === 0 || postTopic === "Cultura" || postTopic === "Política & Cidadania";
    }
    if (activeInterestFilter === "Artigos & B2B") {
      return postTopic === "Negócios" || /\[Artigo Longo\]|\[Oportunidade B2B\]|\[Parceria Local\]/i.test(post.content || "");
    }
    return postTopic === activeInterestFilter || postTopic.indexOf(activeInterestFilter) === 0;
  }

  function enhanceFeedCards() {
    var api = getApi(), list = document.getElementById("feedList");
    if (!api || !list) return;
    ensureChronologicalOrder(api);
    var savedIds = api.state.savedPostIds || [];
    var cards = list.querySelectorAll("article.sc-post");
    var visibleCount = 0;

    cards.forEach(function (art, idx) {
      var post = api.state.posts[idx];
      if (!post) return;
      var show = matchesInterestFilter(post);
      art.style.display = show ? "" : "none";
      if (show) visibleCount += 1;

      var oldPoll = art.querySelector(".sc-poll-card");
      if (oldPoll) oldPoll.remove();
      var pollEl = buildPollElement(post, api);
      if (pollEl) {
        var actionsRow = art.querySelector(".sc-post-actions");
        if (actionsRow) art.insertBefore(pollEl, actionsRow);
      }

      var saveBtn = art.querySelector('.sc-post-actions .sc-action-btn[data-action="save"]');
      var shareBtn = art.querySelector('.sc-post-actions .sc-action-btn[data-action="share"]');
      function setActionText(btn, label) {
        var sp = btn.querySelector(".sc-action-label");
        if (sp) sp.textContent = label; else btn.textContent = label;
      }
      if (saveBtn) {
        var isSaved = savedIds.indexOf(post.id) !== -1;
        saveBtn.classList.toggle("is-saved", isSaved);
        setActionText(saveBtn, isSaved ? "Salvo" : "Salvar");
        if (!saveBtn.dataset.optBound) {
          saveBtn.dataset.optBound = "1";
          saveBtn.addEventListener("click", function (ev) {
            ev.stopImmediatePropagation();
            api.state.savedPostIds = api.state.savedPostIds || [];
            var pos = api.state.savedPostIds.indexOf(post.id);
            if (pos >= 0) {
              api.state.savedPostIds.splice(pos, 1); saveBtn.classList.remove("is-saved");
              setActionText(saveBtn, "Salvar"); api.showToast("Removido dos Salvos.");
            } else {
              api.state.savedPostIds.push(post.id); saveBtn.classList.add("is-saved", "is-pop");
              setActionText(saveBtn, "Salvo"); api.showToast("Salvo na sua coleção pessoal!");
            }
            api.persistState();
            document.dispatchEvent(new CustomEvent("sousa:saved-updated"));
          }, true);
        }
      }
      if (shareBtn && !shareBtn.dataset.shareBound) {
        shareBtn.dataset.shareBound = "1";
        shareBtn.addEventListener("click", function (ev) {
          ev.stopImmediatePropagation();
          shareBtn.classList.add("is-pop");
          if (window.SousaUniversalShare && typeof window.SousaUniversalShare.open === "function") {
            window.SousaUniversalShare.open({
              postId: post.id, author: post.author || "SOUSA Sphere",
              title: (post.author || "SOUSA Sphere") + " na SOUSA Sphere",
              text: post.content || "Publicação na SOUSA Sphere",
              url: "https://sousasphere.com/#post-" + encodeURIComponent(post.id)
            });
            return;
          }
          var text = post.author + " na SOUSA Sphere: " + (post.content || "").slice(0, 140) + " — https://sousasphere.com";
          if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).catch(function () {});
          api.showToast("Link da publicação copiado para compartilhar!");
        }, true);
      }
    });
    renderTransparencyBar(visibleCount, api.state.posts.length);
  }

  function renderInterestFilterBar() {
    var api = getApi(), bar = document.getElementById("feedInterestBar");
    if (!api || !bar) return;
    clearNode(bar);
    ["Todos", "Minhas Comunidades", "História & Fontes", "Valores & Família", "Artigos & B2B", "Enquetes", "Tecnologia", "Comunidade & Cidade", "Negócios", "Educação", "Ciência", "Cultura"].forEach(function (topic) {
      var btn = document.createElement("button"); btn.type = "button";
      btn.className = "sc-interest-btn" + (activeInterestFilter === topic ? " is-active" : "");
      btn.textContent = topic;
      btn.addEventListener("click", function () {
        activeInterestFilter = topic; renderInterestFilterBar();
        var list = document.getElementById("feedList");
        var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        if (!reduce && list) {
          renderSkeletons(list);
          window.setTimeout(function () { api.renderFeed(); enhanceFeedCards(); }, 160);
        } else { api.renderFeed(); enhanceFeedCards(); }
      });
      bar.appendChild(btn);
    });
    if (window.SousaDossieAcademy && typeof window.SousaDossieAcademy.ensureSortButton === "function") {
      window.SousaDossieAcademy.ensureSortButton();
    }
  }

  /* ErrorBoundary das notificacoes: erro aqui nao derruba a Sphere; mostra fallback no popover. */ function renderSmartNotificationsPopover() { try { return renderSmartNotificationsPopoverInner(); } catch (e) { console.error('[notificacoes] fallback', e); var l = document.getElementById('notifPopoverList'); if (l) l.innerHTML = '<div style="padding:16px;color:#64748b;font-size:13px;">Nao foi possivel carregar as notificacoes. Feche e tente novamente.</div>'; } } function renderSmartNotificationsPopoverInner() {
    var api = getApi(), popList = document.getElementById("notifPopoverList");
    if (!api || !popList) return;
    clearNode(popList);
    var totalLikes = (api.state.heroLikes || 0) + api.state.posts.reduce(function (s, p) { return s + (p.likes || 0); }, 0);
    var unreadMsgs = (api.state.messengerThreads || []).reduce(function (s, t) { return s + (Number(t && t.unread) || 0); }, 0);
    var grouped = [];
    if (totalLikes > 0) {
      grouped.push({ title: totalLikes + " curtidas nas suas publicações", meta: "Interações reais registradas", view: "inicio" });
    }
    if (unreadMsgs > 0) {
      grouped.push({ title: unreadMsgs + " mensagem(ns) não lida(s) no Sousa Messenger", meta: "Abra para responder", view: "mensagens" });
    }
    (api.state.notifications || []).slice(0, 3).forEach(function (n) {
      grouped.push({ title: n.title, meta: n.detail + " · " + n.time, view: "notificacoes" });
    });
    if (grouped.length === 0) {
      var emptyRow = document.createElement("div"); emptyRow.className = "sc-notif-group-row";
      var et = document.createElement("div"); et.className = "sc-notif-group-title"; et.textContent = "Nenhuma notificação nova no momento.";
      emptyRow.appendChild(et); popList.appendChild(emptyRow);
      return;
    }
    grouped.forEach(function (g) {
      var row = document.createElement("div"); row.className = "sc-notif-group-row";
      var t = document.createElement("div"); t.className = "sc-notif-group-title"; t.textContent = g.title;
      var m = document.createElement("div"); m.className = "sc-notif-group-meta"; m.textContent = g.meta;
      row.appendChild(t); row.appendChild(m);
      row.addEventListener("click", function () { setNotifPopoverOpen(false); api.switchView(g.view); });
      popList.appendChild(row);
    });
  }

  function setNotifPopoverOpen(open) {
    notifPopoverOpen = Boolean(open);
    var pop = document.getElementById("notifPopover");
    if (pop) { pop.classList.toggle("is-open", notifPopoverOpen); if (notifPopoverOpen) renderSmartNotificationsPopover(); }
  }

  function initFeedOptimistic() {
    var api = getApi();
    if (!api) return;
    syncUserInterests(api);
    ensureChronologicalOrder(api);
    if (api.state.posts[0] && !api.state.posts[0].topic) api.state.posts[0].topic = "Comunidade & Cidade";
    if (api.state.posts[1] && !api.state.posts[1].topic) api.state.posts[1].topic = "Cultura";
    renderInterestFilterBar(); enhanceFeedCards();
    var btnToolPoll = document.getElementById("btnToolPoll"), pollBuilder = document.getElementById("composerPollBuilder"), btnClosePoll = document.getElementById("btnClosePollBuilder");
    if (btnToolPoll && pollBuilder) btnToolPoll.addEventListener("click", function () { pollOpen = !pollOpen; pollBuilder.classList.toggle("is-open", pollOpen); });
    if (btnClosePoll && pollBuilder) btnClosePoll.addEventListener("click", function () { pollOpen = false; pollBuilder.classList.remove("is-open"); });
    var btnPub = document.getElementById("btnPublishPost");
    if (btnPub) {
      btnPub.addEventListener("click", function () {
        var qEl = document.getElementById("pollQuestionInput");
        var o1 = String((document.getElementById("pollOpt1") || {}).value || "").trim();
        var o2 = String((document.getElementById("pollOpt2") || {}).value || "").trim();
        var o3 = String((document.getElementById("pollOpt3") || {}).value || "").trim();
        var chosenTopic = (document.getElementById("postTopicSelect") || {}).value || "Tecnologia";
        var pollPayload = pollOpen && o1 && o2
          ? { question: (qEl && qEl.value.trim()) || "Enquete da comunidade", votedIndex: null, options: o3 ? [{ label: o1, votes: 0 }, { label: o2, votes: 0 }, { label: o3, votes: 0 }] : [{ label: o1, votes: 0 }, { label: o2, votes: 0 }] }
          : null;
        window.setTimeout(function () {
          var targetPost = api.state.posts.filter(function (p) { return p && !p.pinned; })[0] || api.state.posts[0];
          if (targetPost) {
            targetPost.topic = chosenTopic;
            if (pollPayload) targetPost.poll = pollPayload;
            api.persistState(); enhanceFeedCards();
            var cards = document.querySelectorAll("#feedList article.sc-post");
            var idx = api.state.posts.indexOf(targetPost);
            if (cards[idx]) cards[idx].classList.add("is-optimistic-enter");
          }
          if (pollBuilder) {
            pollOpen = false; pollBuilder.classList.remove("is-open");
            ["pollQuestionInput", "pollOpt1", "pollOpt2", "pollOpt3"].forEach(function (id) { var el = document.getElementById(id); if (el) el.value = ""; });
          }
        }, 30);
      });
    }
    var btnTopNotif = document.getElementById("btnTopNotif");
    if (btnTopNotif) btnTopNotif.addEventListener("click", function (ev) { ev.stopImmediatePropagation(); setNotifPopoverOpen(!notifPopoverOpen); }, true);
    var btnAll = document.getElementById("btnNotifViewAll");
    if (btnAll) btnAll.addEventListener("click", function () { setNotifPopoverOpen(false); api.switchView("notificacoes"); });
    document.addEventListener("click", function (ev) {
      if (!notifPopoverOpen) return;
      var wrap = document.querySelector(".sc-notif-wrap");
      if (wrap && !wrap.contains(ev.target)) setNotifPopoverOpen(false);
    });
    var enhanceRaf = 0;
    function scheduleEnhanceFeedCards() {
      if (enhanceRaf) return;
      enhanceRaf = (window.requestAnimationFrame || window.setTimeout)(function () {
        enhanceRaf = 0;
        enhanceFeedCards();
      }, 16);
    }
    document.addEventListener("sousa:feed-rendered", scheduleEnhanceFeedCards);
    document.addEventListener("sousa:profile-updated", function () { syncUserInterests(api); scheduleEnhanceFeedCards(); });
    window.SousaFeedChronology = {
      setCommunityFilter: function (list) {
        if (Array.isArray(list) && list.length) {
          userCommunities = list.slice();
          try { window.localStorage.setItem(USER_COMM_KEY, JSON.stringify(userCommunities)); } catch (_e) {}
          enhanceFeedCards();
        }
      },
      getMode: function () { return activeInterestFilter; }
    };
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initFeedOptimistic);
  else initFeedOptimistic();
})();
