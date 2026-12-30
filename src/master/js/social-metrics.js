/* SOUSA SPHERE — Motor de Métricas Sociais Nativas (Lei SSOT <= 350 linhas · zero innerHTML) */
(function () {
  "use strict";

  var MIN_FOLLOWERS_FOR_PAGE = 5000;
  var viewedSessionIds = {};
  var io = null;

  function getApi() { return window.SousaSphereAPI || null; }
  function clearNode(n) { while (n && n.firstChild) n.removeChild(n.firstChild); }
  function mk(tag, cls, text) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text !== undefined && text !== null) el.textContent = String(text);
    return el;
  }

  function fmtNum(n) {
    var v = Math.max(0, Math.round(Number(n) || 0));
    if (v >= 1000000) return (v / 1000000).toFixed(1).replace(".", ",") + " mi";
    if (v >= 10000) return (v / 1000).toFixed(1).replace(".", ",") + " mil";
    return v.toLocaleString("pt-BR");
  }

  function fmtPct(rate) {
    return (Math.max(0, Number(rate) || 0)).toFixed(1).replace(".", ",") + "%";
  }

  function ensurePostMetrics(post) {
    if (!post || typeof post !== "object") return;
    if (typeof post.likes !== "number") post.likes = 0;
    if (typeof post.dislikes !== "number") post.dislikes = 0;
    if (typeof post.shares !== "number") post.shares = 0;
    if (typeof post.saves !== "number") post.saves = 0;
    post.views = 0;
    post.reach = 0;
  }

  function ensureStateMetrics(api) {
    if (!api || !api.state) return;
    var st = api.state, u = st.activeUser || {};
    if (typeof u.followersCount !== "number" || !Number.isFinite(u.followersCount)) u.followersCount = Math.max(0, Number(u.followersCount) || 0);
    if (typeof u.followingCount !== "number" || !Number.isFinite(u.followingCount)) u.followingCount = Math.max(0, Number(u.followingCount) || 0);
    if (typeof u.profileViews !== "number" || !Number.isFinite(u.profileViews)) u.profileViews = Math.max(0, Number(u.profileViews) || 0);
    st.heroViews = 0; st.heroReach = 0; st.heroShares = 0; st.heroSaves = 0; st.heroDislikes = 0;
    if (typeof st.heroReach !== "number") st.heroReach = 0;
    if (typeof st.heroShares !== "number") st.heroShares = 0;
    if (typeof st.heroSaves !== "number") st.heroSaves = 0;
    if (typeof st.heroDislikes !== "number") st.heroDislikes = 0;
    if (Array.isArray(st.posts)) {
      for (var i = 0; i < st.posts.length; i++) ensurePostMetrics(st.posts[i]);
    }
  }

  function calcEngagementRate(views, likes, dislikes, comments, shares, saves) {
    var denom = Math.max(1, Number(views) || 1);
    var total = (Number(likes) || 0) + (Number(dislikes) || 0) + (Number(comments) || 0) + (Number(shares) || 0) + (Number(saves) || 0);
    return Math.min(100, (total / denom) * 100);
  }

  function buildMetricsStrip(stats) {
    var bar = mk("div", "sc-post-metrics-bar");
    bar.setAttribute("aria-label", "Métricas da publicação");
    var left = mk("div", "sc-post-metrics-group");
    [
      { label: "visualizações", val: fmtNum(stats.views), title: "Visualizações (impressões)" },
      { label: "alcance", val: fmtNum(stats.reach), title: "Contas únicas alcançadas" },
      { label: "compart.", val: fmtNum(stats.shares), title: "Compartilhamentos" },
      { label: "salvos", val: fmtNum(stats.saves), title: "Publicação salva nos favoritos" }
    ].forEach(function (it) {
      var sp = mk("span", "sc-post-metric-item");
      sp.title = it.title;
      sp.appendChild(mk("strong", "", it.val));
      sp.appendChild(document.createTextNode(" " + it.label));
      left.appendChild(sp);
    });
    var rate = calcEngagementRate(stats.views, stats.likes, stats.dislikes, stats.comments, stats.shares, stats.saves);
    var rateEl = mk("span", "sc-post-metric-rate", "Engajamento " + fmtPct(rate));
    rateEl.title = "Taxa de engajamento: interações totais divididas pelas visualizações";
    bar.appendChild(left);
    bar.appendChild(rateEl);
    return bar;
  }

  function injectStrip(card, stats, postId) {
    if (!card) return;
    var oldBar = card.querySelector(".sc-post-metrics-bar");
    if (oldBar) oldBar.remove();
    var actions = card.querySelector(".sc-post-actions");
    if (actions) card.insertBefore(buildMetricsStrip(stats), actions);
    observeCardView(card, postId);
  }

  function mountPostMetricsBars() {
    var api = getApi();
    if (!api || !api.state) return;
    ensureStateMetrics(api);
    var st = api.state;

    injectStrip(document.querySelector("#view-inicio > article.sc-post"), {
      views: st.heroViews, reach: st.heroReach, likes: st.heroLikes || 0,
      dislikes: st.heroDislikes || 0, comments: 0, shares: st.heroShares || 0, saves: st.heroSaves || 0
    }, "hero-welcome");

    var feedList = document.getElementById("feedList");
    if (!feedList) return;
    var cards = feedList.querySelectorAll("article.sc-post");
    for (var i = 0; i < cards.length; i++) {
      var post = st.posts[i];
      if (!post) continue;
      ensurePostMetrics(post, i);
      injectStrip(cards[i], {
        views: post.views, reach: post.reach, likes: post.likes || 0, dislikes: post.dislikes || 0,
        comments: Array.isArray(post.comments) ? post.comments.length : 0, shares: post.shares || 0, saves: post.saves || 0
      }, post.id);
    }
  }

  function observeCardView(el, postId) {
    if (!el || !postId || viewedSessionIds[postId] || typeof IntersectionObserver !== "function") return;
    el.dataset.metricPostId = postId;
    if (!io) {
      io = new IntersectionObserver(function (entries) {
        var api = getApi(), dirty = false;
        if (!api || !api.state) return;
        for (var i = 0; i < entries.length; i++) {
          if (!entries[i].isIntersecting) continue;
          var pid = entries[i].target.dataset.metricPostId;
          if (!pid || viewedSessionIds[pid]) continue;
          viewedSessionIds[pid] = true;
          io.unobserve(entries[i].target);
          if (pid === "hero-welcome") {
            api.state.heroViews = 0;
            api.state.heroReach = 0;
            dirty = true;
          } else if (Array.isArray(api.state.posts)) {
            for (var j = 0; j < api.state.posts.length; j++) {
              if (api.state.posts[j] && api.state.posts[j].id === pid) {
                api.state.posts[j].views = 0;
                api.state.posts[j].reach = 0;
                dirty = true;
                break;
              }
            }
          }
        }
        if (dirty) {
          if (typeof api.persistState === "function") api.persistState();
          refreshAll();
        }
      }, { threshold: 0.45 });
    }
    io.observe(el);
  }

  function aggregateMetrics(api) {
    ensureStateMetrics(api);
    var st = api.state, u = st.activeUser || {}, posts = Array.isArray(st.posts) ? st.posts : [];
    var m = {
      views: st.heroViews || 0, reach: st.heroReach || 0, likes: st.heroLikes || 0,
      dislikes: st.heroDislikes || 0, comments: 0, shares: st.heroShares || 0, saves: st.heroSaves || 0
    };
    for (var i = 0; i < posts.length; i++) {
      var p = posts[i];
      m.views += p.views || 0; m.reach += p.reach || 0; m.likes += p.likes || 0;
      m.dislikes += p.dislikes || 0; m.shares += p.shares || 0; m.saves += p.saves || 0;
      m.comments += Array.isArray(p.comments) ? p.comments.length : 0;
    }
    var appTotal = m.likes + m.dislikes;
    return {
      followers: Math.max(0, Number(u.followersCount) || 0),
      following: Math.max(0, Number(u.followingCount) || 0),
      postsCount: posts.length + 1,
      profileViews: Math.max(0, Number(u.profileViews) || 0),
      totalViews: m.views, totalReach: m.reach, totalLikes: m.likes, totalDislikes: m.dislikes,
      totalComments: m.comments, totalShares: m.shares, totalSaves: m.saves,
      engagementRate: calcEngagementRate(m.views, m.likes, m.dislikes, m.comments, m.shares, m.saves),
      approvalRate: appTotal > 0 ? (m.likes / appTotal) * 100 : 100,
      posts: posts
    };
  }

  function renderProfileMetrics() {
    var api = getApi();
    if (!api || !api.state) return;
    var agg = aggregateMetrics(api);

    var strip = document.getElementById("profileSocialMetricsStrip");
    if (strip) {
      clearNode(strip);
      [
        { v: fmtNum(agg.followers), l: "Seguidores", tab: "followers" },
        { v: fmtNum(agg.following), l: "Seguindo", tab: "following" },
        { v: fmtNum(agg.postsCount), l: "Publicações", tab: "" },
        { v: fmtNum(agg.totalViews), l: "Visualizações", tab: "" },
        { v: fmtPct(agg.engagementRate), l: "Engajamento", tab: "" }
      ].forEach(function (q) {
        var pill = q.tab ? mk("button", "sc-profile-metric-pill sc-profile-metric-btn") : mk("div", "sc-profile-metric-pill");
        if (q.tab) {
          pill.type = "button";
          pill.setAttribute("data-open-follow-tab", q.tab);
          pill.addEventListener("click", function () {
            if (window.SousaFollowers && typeof window.SousaFollowers.open === "function") {
              window.SousaFollowers.open(q.tab);
            }
          });
        }
        pill.appendChild(mk("div", "sc-profile-metric-val", q.v));
        pill.appendChild(mk("div", "sc-profile-metric-lbl", q.l));
        strip.appendChild(pill);
      });
    }

    var panel = document.getElementById("profileTabMetrics");
    if (!panel) return;
    clearNode(panel);

    var wrap = mk("div", "sc-metrics-panel");
    var head = mk("div", "sc-metrics-head");
    var hText = mk("div");
    hText.appendChild(mk("h3", "sc-metrics-title", "Métricas Sociais do Perfil"));
    hText.appendChild(mk("p", "sc-metrics-sub", "Alcance, visualizações, curtidas, descurtidas, comentários, compartilhamentos, salvos e engajamento em tempo real."));
    head.appendChild(hText);
    wrap.appendChild(head);

    var grid = mk("div", "sc-metrics-grid");
    [
      { l: "Seguidores", v: fmtNum(agg.followers), h: agg.followers >= MIN_FOLLOWERS_FOR_PAGE || (api.state.activeUser || {}).pageStatus === "PAGINA" ? "PAGINA · Selo/status ativo" : "Meta Página: 5.000", g: true },
      { l: "Seguindo", v: fmtNum(agg.following), h: "Conexões seguidas" },
      { l: "Visualizações (Impressões)", v: fmtNum(agg.totalViews), h: "Visitas no perfil: " + fmtNum(agg.profileViews) },
      { l: "Alcance Total", v: fmtNum(agg.totalReach), h: "Contas únicas alcançadas" },
      { l: "Curtidas", v: fmtNum(agg.totalLikes), h: "Aprovação: " + fmtPct(agg.approvalRate), g: true },
      { l: "Descurtidas", v: fmtNum(agg.totalDislikes), h: "Feedback negativo" },
      { l: "Comentários", v: fmtNum(agg.totalComments), h: "Conversas geradas" },
      { l: "Compartilhamentos & Salvos", v: fmtNum(agg.totalShares) + " / " + fmtNum(agg.totalSaves), h: "Engajamento: " + fmtPct(agg.engagementRate), g: true }
    ].forEach(function (k) {
      var card = mk("div", "sc-metrics-kpi" + (k.g ? " is-gold" : ""));
      card.appendChild(mk("span", "sc-metrics-kpi-label", k.l));
      card.appendChild(mk("span", "sc-metrics-kpi-value", k.v));
      card.appendChild(mk("span", "sc-metrics-kpi-hint", k.h));
      grid.appendChild(card);
    });
    wrap.appendChild(grid);

    var pctGoal = Math.min(100, (agg.followers / MIN_FOLLOWERS_FOR_PAGE) * 100);
    var rem = Math.max(0, MIN_FOLLOWERS_FOR_PAGE - agg.followers);
    var isPage = agg.followers >= MIN_FOLLOWERS_FOR_PAGE || (api.state.activeUser || {}).pageStatus === "PAGINA" || (api.state.activeUser || {}).accountKind === "page";
    var goal = mk("div", "sc-metrics-goal-box");
    var gHead = mk("div", "sc-metrics-goal-head");
    gHead.appendChild(mk("span", "", "Elegibilidade para Página Comercial (5.000 seguidores)"));
    gHead.appendChild(mk("span", "", fmtNum(agg.followers) + " / 5.000 (" + fmtPct(pctGoal) + ")"));
    var track = mk("div", "sc-metrics-progress-track");
    var fill = mk("div", "sc-metrics-progress-fill");
    fill.style.width = pctGoal.toFixed(1) + "%";
    track.appendChild(fill);
    goal.appendChild(gHead); goal.appendChild(track);
    goal.appendChild(mk("div", "sc-metrics-goal-sub", isPage
      ? "PAGINA · Selo/status ativo. Meta de 5.000 seguidores atingida."
      : "Faltam " + fmtNum(rem) + " seguidores para liberar a conversão para Página Comercial."));
    wrap.appendChild(goal);

    var topBox = mk("div", "sc-metrics-top-box");
    topBox.appendChild(mk("h4", "sc-metrics-top-title", "Desempenho por Publicação"));
    var topList = mk("div", "sc-metrics-top-list");
    agg.posts.slice().sort(function (a, b) {
      return ((b.likes || 0) + (b.shares || 0) + (b.saves || 0)) - ((a.likes || 0) + (a.shares || 0) + (a.saves || 0));
    }).slice(0, 5).forEach(function (p) {
      var cLen = Array.isArray(p.comments) ? p.comments.length : 0;
      var pRate = calcEngagementRate(p.views, p.likes, p.dislikes, cLen, p.shares, p.saves);
      var row = mk("div", "sc-metrics-top-row");
      row.appendChild(mk("span", "sc-metrics-top-excerpt", String(p.content || "Publicação com mídia").slice(0, 88)));
      var nums = mk("div", "sc-metrics-top-nums");
      [fmtNum(p.views) + " views", fmtNum(p.likes) + " curtidas", fmtNum(p.dislikes) + " descurt.", fmtNum(cLen) + " coment.", fmtNum(p.shares) + " compart.", fmtPct(pRate) + " engaj."].forEach(function (t) {
        nums.appendChild(mk("span", "", t));
      });
      row.appendChild(nums);
      topList.appendChild(row);
    });
    topBox.appendChild(topList);
    wrap.appendChild(topBox);
    panel.appendChild(wrap);
  }

  function bindLiveActionCounters() {
    document.addEventListener("click", function (ev) {
      var btn = ev.target && ev.target.closest ? ev.target.closest(".sc-action-btn[data-action]") : null;
      var api = getApi();
      if (!btn || !api || !api.state) return;
      var action = btn.getAttribute("data-action");
      if (btn.id === "btnHeroSave") { api.state.heroSaves = (api.state.heroSaves || 0) + 1; api.persistState(); }
      else if (action === "save") {
        var art = btn.closest("#feedList article.sc-post");
        var cards = art ? Array.prototype.slice.call(document.querySelectorAll("#feedList article.sc-post")) : [];
        var post = art ? api.state.posts[cards.indexOf(art)] : null;
        if (post) {
          post.saves = Math.max(0, (post.saves || 0) + ((api.state.savedPostIds || []).indexOf(post.id) !== -1 ? 1 : -1));
          api.persistState();
        }
      }
      window.setTimeout(refreshAll, 20);
    }, false);

    document.addEventListener("sousa:share-completed", function (ev) {
      var api = getApi();
      var detail = (ev && ev.detail) || {};
      if (!api || !api.state) return;
      if (detail.postId === "hero-welcome") {
        api.state.heroShares = (api.state.heroShares || 0) + 1;
        api.persistState();
      } else if (detail.postId && Array.isArray(api.state.posts)) {
        for (var i = 0; i < api.state.posts.length; i++) {
          if (api.state.posts[i] && api.state.posts[i].id === detail.postId) {
            api.state.posts[i].shares = (api.state.posts[i].shares || 0) + 1;
            api.persistState();
            break;
          }
        }
      }
      refreshAll();
    });
  }

  function refreshAll() { mountPostMetricsBars(); renderProfileMetrics(); }

  function initSocialMetrics() {
    try {
      bindLiveActionCounters();
      refreshAll();
      document.addEventListener("sousa:feed-rendered", refreshAll);
      document.addEventListener("sousa:comment-added", refreshAll);
      document.addEventListener("sousa:saved-updated", refreshAll);
      document.addEventListener("sousa:profile-updated", renderProfileMetrics);
      document.addEventListener("sousa:follow-counts-synced", renderProfileMetrics);
      window.SousaSocialMetrics = { refresh: refreshAll, getSummary: function () { var api = getApi(); return api ? aggregateMetrics(api) : null; } };
    } catch (_e) {}
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initSocialMetrics);
  else initSocialMetrics();
})();
