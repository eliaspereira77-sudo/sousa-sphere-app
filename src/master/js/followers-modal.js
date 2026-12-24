/* SOUSA SPHERE — Seguidores e Seguindo (Lei SSOT <= 350 linhas · zero innerHTML) */
(function () {
  "use strict";

  var STORAGE_KEY = "sousa_sphere_social_connections_v1";
  var KNOWN_PROFILES = [
    { id: "elias-sousa", name: "Elias Pereira de Sousa", handle: "@eliaspereira77", sub: "Fundador #001 · Itinga do Pará - PA", accountKind: "personal" },
    { id: "sousa-sphere-ia", name: "@SOUSASphere (SOUSA IA)", handle: "@sousasphere", sub: "Perfil IA Oficial · Regra 0800", accountKind: "page" }
  ];

  var activeProfileTab = "personal";
  var activeListTab = "followers";
  var searchTerm = "";
  var modalEl = null;

  function getApi() { return window.SousaSphereAPI || null; }
  function clearNode(n) { while (n && n.firstChild) n.removeChild(n.firstChild); }
  function mk(tag, cls, text) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text !== undefined && text !== null) el.textContent = String(text);
    return el;
  }

  function cleanKind(k) { return k === "page" ? "page" : "personal"; }
  function emptyBucket() { return { followers: {}, following: {} }; }
  function emptyStore() { return { personal: emptyBucket(), page: emptyBucket() }; }

  function sanitizeHandle(raw, fallbackName) {
    var s = String(raw || "").trim().replace(/\s+/g, "");
    if (s && s.charAt(0) !== "@") s = "@" + s;
    s = "@" + s.slice(1).replace(/[^a-zA-Z0-9._-]/g, "").slice(0, 39);
    if (s.length >= 2) return s;
    var slug = String(fallbackName || "membro").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "").slice(0, 20);
    return "@" + (slug || "membro");
  }

  function readStore() {
    var base = emptyStore();
    try {
      var parsed = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "null");
      if (parsed && typeof parsed === "object") {
        ["personal", "page"].forEach(function (pk) {
          var b = parsed[pk];
          if (b && typeof b === "object") {
            if (b.followers && typeof b.followers === "object") base[pk].followers = b.followers;
            if (b.following && typeof b.following === "object") base[pk].following = b.following;
          }
        });
      }
    } catch (_e) {}
    return base;
  }

  function writeStore(store) {
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store)); } catch (_e) {}
  }

  function getActiveUserKind() {
    var api = getApi();
    return cleanKind(api && api.state && api.state.activeUser && api.state.activeUser.accountKind);
  }

  function getSelfKnownId() { var api = getApi(); var u = api && api.state && api.state.activeUser; var h = String((u && (u.username || u.handle)) || "").toLowerCase(); if (h === "@eliaspereira77" || h === "@eliaspereira77") return "elias-sousa"; if (h === "@sousasphere") return "sousa-sphere-ia"; return ""; } function findKnown(id) {
    for (var i = 0; i < KNOWN_PROFILES.length; i++) {
      if (KNOWN_PROFILES[i].id === id) return KNOWN_PROFILES[i];
    }
    return null;
  }

  function syncLegacyFollowing(store) { var selfId = getSelfKnownId(); if (selfId) { var scrubbed = false; ["personal", "page"].forEach(function (pk) { if (store[pk].following[selfId]) { delete store[pk].following[selfId]; scrubbed = true; } if (store[pk].followers[selfId]) { delete store[pk].followers[selfId]; scrubbed = true; } }); var api0 = getApi(); if (api0 && api0.state && api0.state.following && api0.state.following[selfId]) { delete api0.state.following[selfId]; if (typeof api0.persistState === "function") api0.persistState(); } if (scrubbed) writeStore(store); }
    var api = getApi();
    if (!api || !api.state) return;
    if (!api.state.following || typeof api.state.following !== "object") api.state.following = {};
    var changed = false;
    var kind = getActiveUserKind();
    var activeBucket = store[kind];
    Object.keys(api.state.following).forEach(function (id) {
      if (api.state.following[id] && !activeBucket.following[id]) {
        var known = findKnown(id);
        activeBucket.following[id] = {
          id: id,
          name: known ? known.name : id,
          handle: known ? known.handle : sanitizeHandle("", id),
          sub: known ? known.sub : "Conexão SOUSA Sphere",
          accountKind: known ? known.accountKind : "personal"
        };
        changed = true;
      }
    });
    if (changed) writeStore(store);
    Object.keys(activeBucket.following).forEach(function (id) { api.state.following[id] = true; });
  }

  function getCounts(store, profileKind) {
    var b = store[cleanKind(profileKind)] || emptyBucket();
    return { followers: Object.keys(b.followers).length, following: Object.keys(b.following).length };
  }

  function applyCountLabels(followers, following) {
    var label = "Seguidores (" + followers + ") · Seguindo (" + following + ")";
    var menuCount = document.getElementById("menuFollowersCount");
    if (menuCount) menuCount.textContent = label;
    var topText = document.getElementById("topProfileFollowersText");
    if (topText) topText.textContent = label;
    else {
      var topBtn = document.getElementById("topProfileFollowersCounter");
      if (topBtn) topBtn.textContent = label;
    }
  }

  function pushCountsToStateAndUi(store) {
    var activeKind = getActiveUserKind(), c = getCounts(store, activeKind), api = getApi();
    if (api && api.state && api.state.activeUser) {
      api.state.activeUser.followersCount = c.followers;
      api.state.activeUser.followingCount = c.following;
    }
    applyCountLabels(c.followers, c.following);
    renderConnectionsTab(store, activeKind);
    document.dispatchEvent(new CustomEvent("sousa:follow-counts-synced", { detail: { profileKind: activeKind, followers: c.followers, following: c.following } }));
  }

  function renderConnectionsTab(store, activeKind) {
    var panel = document.getElementById("profileTabConnections");
    if (!panel) return;
    clearNode(panel);
    var c = getCounts(store, activeKind);
    var box = mk("div", "sc-stat-box sc-follow-tab-summary");
    box.appendChild(mk("strong", "sc-follow-tab-title", "Conexões do " + (activeKind === "page" ? "Perfil Comercial" : "Perfil Pessoal")));
    var btns = mk("div", "sc-follow-tab-actions");
    var b1 = mk("button", "sc-follow-btn", "Seguidores (" + c.followers + ")");
    b1.type = "button"; b1.addEventListener("click", function () { openModal("followers", activeKind); });
    var b2 = mk("button", "sc-follow-btn is-following", "Seguindo (" + c.following + ")");
    b2.type = "button"; b2.addEventListener("click", function () { openModal("following", activeKind); });
    btns.appendChild(b1); btns.appendChild(b2); box.appendChild(btns); panel.appendChild(box);
  }

  function emitHostSync(action, profileKind, relation, entry) {
    var api = getApi();
    if (!api || typeof api.postToHost !== "function") return;
    api.postToHost("sync-social-connection", {
      action: action, profileKind: cleanKind(profileKind),
      relation: relation === "follower" ? "follower" : "following",
      targetId: entry.id, displayName: entry.name, handle: entry.handle,
      subtitle: entry.sub || "", accountKind: cleanKind(entry.accountKind)
    });
  }

  function toggleFollow(profile, profileKind) {
    var pk = cleanKind(profileKind || activeProfileTab), store = readStore(), bucket = store[pk];
    var currentlyFollowing = Boolean(bucket.following[profile.id]), api = getApi();
    if (currentlyFollowing) {
      delete bucket.following[profile.id];
      if (pk === getActiveUserKind() && api && api.state && api.state.following) api.state.following[profile.id] = false;
      writeStore(store); emitHostSync("delete", pk, "following", profile);
    } else {
      var cleanEntry = {
        id: String(profile.id), name: String(profile.name || profile.id).slice(0, 100),
        handle: sanitizeHandle(profile.handle, profile.name),
        sub: String(profile.sub || "Membro SOUSA Sphere").slice(0, 120),
        accountKind: cleanKind(profile.accountKind)
      };
      bucket.following[cleanEntry.id] = cleanEntry;
      if (pk === getActiveUserKind() && api && api.state && api.state.following) api.state.following[cleanEntry.id] = true;
      writeStore(store); emitHostSync("upsert", pk, "following", cleanEntry);
    }
    if (api && typeof api.persistState === "function") api.persistState();
    pushCountsToStateAndUi(store);
    if (modalEl && modalEl.classList.contains("is-open")) renderModalBody();
    if (window.SousaSocialMetrics && typeof window.SousaSocialMetrics.refresh === "function") window.SousaSocialMetrics.refresh();
    if (api && typeof api.showToast === "function") {
      api.showToast(currentlyFollowing ? "Você deixou de seguir " + profile.name + "." : "Agora você segue " + profile.name + "!");
    }
  }

  function initials(name) {
    var parts = String(name || "SS").trim().split(/\s+/).filter(Boolean);
    return ((parts[0] ? parts[0][0] : "S") + (parts[1] ? parts[1][0] : (parts[0] && parts[0][1] ? parts[0][1] : "S"))).toUpperCase();
  }

  function buildPersonRow(item, bucket, pk) {
    var row = mk("div", "sc-follow-row"), left = mk("div", "sc-follow-row-info");
    left.appendChild(mk("span", "sc-avatar sc-avatar-xs", initials(item.name)));
    var meta = mk("div", "sc-follow-row-meta");
    meta.appendChild(mk("div", "sc-follow-row-name", item.name));
    meta.appendChild(mk("div", "sc-follow-row-handle", item.handle + " · " + (item.accountKind === "page" ? "Comercial" : "Pessoal")));
    if (item.sub) meta.appendChild(mk("div", "sc-follow-row-sub", item.sub));
    left.appendChild(meta);
    var isFol = Boolean(bucket.following[item.id]);
    var btn = mk("button", "sc-follow-btn" + (isFol ? " is-following" : ""), isFol ? "Deixar de seguir" : "Seguir");
    btn.type = "button"; btn.addEventListener("click", function () { toggleFollow(item, pk); });
    row.appendChild(left); row.appendChild(btn);
    return row;
  }

  function renderModalBody() {
    if (!modalEl) return;
    var store = readStore(), pk = cleanKind(activeProfileTab), bucket = store[pk], c = getCounts(store, pk);
    var tabP = modalEl.querySelector("[data-follow-kind='personal']"), tabC = modalEl.querySelector("[data-follow-kind='page']");
    if (tabP) tabP.classList.toggle("is-active", pk === "personal");
    if (tabC) tabC.classList.toggle("is-active", pk === "page");
    var tFol = modalEl.querySelector("[data-follow-list='followers']"), tIng = modalEl.querySelector("[data-follow-list='following']");
    if (tFol) { tFol.classList.toggle("is-active", activeListTab === "followers"); tFol.textContent = "Seguidores (" + c.followers + ")"; }
    if (tIng) { tIng.classList.toggle("is-active", activeListTab === "following"); tIng.textContent = "Seguindo (" + c.following + ")"; }
    var listBox = modalEl.querySelector(".sc-follow-modal-list");
    if (!listBox) return;
    clearNode(listBox);
    var mapObj = activeListTab === "followers" ? bucket.followers : bucket.following;
    var q = searchTerm.trim().toLowerCase();
    var items = Object.keys(mapObj).map(function (k) { return mapObj[k]; }).filter(function (it) {
      return !q || String(it.name || "").toLowerCase().indexOf(q) !== -1 || String(it.handle || "").toLowerCase().indexOf(q) !== -1;
    });
    if (items.length === 0) {
      listBox.appendChild(mk("div", "sc-follow-empty", activeListTab === "followers" ? "Nenhum seguidor registrado neste perfil ainda." : "Você ainda não segue nenhum perfil nesta conta."));
    } else {
      items.forEach(function (item) { listBox.appendChild(buildPersonRow(item, bucket, pk)); });
    }
    var selfId = getSelfKnownId(); var suggestions = KNOWN_PROFILES.filter(function (kp) { return kp.id !== selfId && !bucket.following[kp.id]; });
    if (suggestions.length > 0 && !q) {
      listBox.appendChild(mk("div", "sc-follow-sug-head", "Centro de contatos — encontrar pessoas")); listBox.appendChild(mk("div", "sc-follow-empty", "Sincronize somente com seu consentimento, por fonte, via rota oficial. Contato encontrado nao vira seguidor ate voce agir.")); [["Google", "Nao conectado — Conecte seus contatos do Google para encontrar conhecidos que ja estao na SOUSA Sphere. A permissao e somente de leitura. Voce decide quem seguir ou convidar; nada e enviado automaticamente. Voce pode desconectar e apagar os dados sincronizados quando quiser."], ["Facebook", "Nao conectado — aguardando app/revisao e ativacao no Firebase"], ["Instagram", "Nao conectado — aguardando app/revisao da Meta"]].forEach(function (src) { var row = mk("div", "sc-follow-row"); row.appendChild(mk("div", "sc-follow-info", src[0] + " — " + src[1])); var b = mk("button", "sc-follow-btn", "Conectar"); b.disabled = true; b.title = src[1]; row.appendChild(b); listBox.appendChild(row); }); listBox.appendChild(mk("div", "sc-follow-sug-head", "Perfis oficiais para seguir"));
      suggestions.forEach(function (kp) { listBox.appendChild(buildPersonRow(kp, bucket, pk)); });
    }
  }

  function ensureModal() {
    if (modalEl) return modalEl;
    var bg = mk("div", "sc-follow-modal-bg");
    bg.id = "socialFollowModal"; bg.setAttribute("role", "dialog"); bg.setAttribute("aria-modal", "true"); bg.setAttribute("aria-labelledby", "socialFollowModalTitle");
    var card = mk("div", "sc-follow-modal-card"), head = mk("div", "sc-follow-modal-head");
    var title = mk("h3", "sc-follow-modal-title", "Seguidores e Seguindo"); title.id = "socialFollowModalTitle";
    var closeBtn = mk("button", "sc-follow-modal-close", "×");
    closeBtn.type = "button"; closeBtn.setAttribute("aria-label", "Fechar Seguidores e Seguindo"); closeBtn.addEventListener("click", closeModal);
    head.appendChild(title); head.appendChild(closeBtn);
    var kindRow = mk("div", "sc-follow-kind-row");
    [["personal", "Perfil Pessoal"], ["page", "Página Comercial"]].forEach(function (pair) {
      var b = mk("button", "sc-follow-kind-btn", pair[1]);
      b.type = "button"; b.setAttribute("data-follow-kind", pair[0]);
      b.addEventListener("click", function () { activeProfileTab = pair[0]; renderModalBody(); });
      kindRow.appendChild(b);
    });
    var tabs = mk("div", "sc-follow-tabs");
    [["followers", "Seguidores (0)"], ["following", "Seguindo (0)"]].forEach(function (pair) {
      var b = mk("button", "sc-follow-tab-btn", pair[1]);
      b.type = "button"; b.setAttribute("data-follow-list", pair[0]);
      b.addEventListener("click", function () { activeListTab = pair[0]; renderModalBody(); });
      tabs.appendChild(b);
    });
    var search = mk("input", "sc-follow-search");
    search.type = "search"; search.placeholder = "Buscar por nome ou @usuário..."; search.setAttribute("aria-label", "Buscar perfis");
    search.addEventListener("input", function () { searchTerm = search.value || ""; renderModalBody(); });
    var listBox = mk("div", "sc-follow-modal-list");
    card.appendChild(head); card.appendChild(kindRow); card.appendChild(tabs); card.appendChild(search); card.appendChild(listBox);
    bg.appendChild(card); bg.addEventListener("click", function (ev) { if (ev.target === bg) closeModal(); });
    document.body.appendChild(bg); modalEl = bg;
    return bg;
  }

  function openModal(initialListTab, profileKind) {
    var dd = document.getElementById("topProfileDropdown");
    if (dd) dd.classList.remove("is-open");
    activeListTab = initialListTab === "following" ? "following" : "followers";
    activeProfileTab = cleanKind(profileKind || getActiveUserKind());
    searchTerm = "";
    var m = ensureModal(), inp = m.querySelector(".sc-follow-search");
    if (inp) inp.value = "";
    renderModalBody(); m.classList.add("is-open");
  }

  function closeModal() { if (modalEl) modalEl.classList.remove("is-open"); }

  function hydrateFromHost(records) {
    if (!Array.isArray(records)) return;
    var store = readStore();
    records.forEach(function (r) {
      if (!r || !r.targetId) return;
      var pk = cleanKind(r.profileKind), rel = r.relation === "follower" ? "followers" : "following";
      store[pk][rel][String(r.targetId)] = {
        id: String(r.targetId), name: String(r.displayName || r.targetId),
        handle: sanitizeHandle(r.handle, r.displayName || r.targetId),
        sub: String(r.subtitle || ""), accountKind: cleanKind(r.accountKind)
      };
    });
    writeStore(store); syncLegacyFollowing(store); pushCountsToStateAndUi(store);
    if (modalEl && modalEl.classList.contains("is-open")) renderModalBody();
  }

  function init() {
    var store = readStore();
    syncLegacyFollowing(store); pushCountsToStateAndUi(store);
    var btnMenu = document.getElementById("btnMenuFollowers");
    if (btnMenu) btnMenu.addEventListener("click", function () { openModal("followers", getActiveUserKind()); });
    var btnTop = document.getElementById("topProfileFollowersCounter");
    if (btnTop) btnTop.addEventListener("click", function () { window.SousaFollowers.open("followers", getActiveUserKind()); });
    window.addEventListener("message", function (event) {
      var d = event && event.data;
      if (d && d.source === "sousa-sphere-host" && d.type === "social-connections-hydrated") hydrateFromHost(d.payload && d.payload.records);
    });
    document.addEventListener("sousa:follow-counts-synced", function (ev) {
      var d = (ev && ev.detail) || {};
      if (typeof d.followers === "number" && typeof d.following === "number") applyCountLabels(d.followers, d.following);
    });
    document.addEventListener("keydown", function (ev) { if (ev.key === "Escape" && modalEl && modalEl.classList.contains("is-open")) closeModal(); });
    document.addEventListener("sousa:profile-updated", function () { pushCountsToStateAndUi(readStore()); });
    document.addEventListener("sousa:right-follow-toggled", function (ev) {
      var detail = (ev && ev.detail) || {};
      if (!detail.personId) return;
      var s = readStore(), pk = getActiveUserKind(), known = findKnown(detail.personId);
      var entry = { id: detail.personId, name: known ? known.name : detail.personId, handle: known ? known.handle : sanitizeHandle("", detail.personId), sub: known ? known.sub : "Conexão SOUSA Sphere", accountKind: known ? known.accountKind : "personal" };
      if (detail.active) { s[pk].following[entry.id] = entry; emitHostSync("upsert", pk, "following", entry); }
      else { delete s[pk].following[entry.id]; emitHostSync("delete", pk, "following", entry); }
      writeStore(s); pushCountsToStateAndUi(s);
    });
    window.SousaFollowers = { open: openModal, close: closeModal, refresh: function () { pushCountsToStateAndUi(readStore()); }, getCounts: function (pk) { return getCounts(readStore(), pk || getActiveUserKind()); } };
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();

(function () {
  "use strict";
  (function () { var STORE_KEY = "sousa_sphere_social_connections_v1";
  function slug(v) { return String(v || "").trim().replace(/^@+/, "").toLowerCase().replace(/[^a-z0-9._-]/g, ""); }
  function ownHandle() {
    try { var u = (window.SousaSphereAPI && window.SousaSphereAPI.state && window.SousaSphereAPI.state.activeUser) || {}; var h = u.handle || u.username || ""; if (h) return slug(h); } catch (e) {}
    var els = document.querySelectorAll("p,span,div");
    for (var i = 0; i < els.length; i++) { var t = (els[i].textContent || "").trim(); if (/^@[a-z0-9._-]+$/i.test(t)) return slug(t); }
    return "";
  }
  function profileLink() {
    var base = "https://eliaspereira77-sudo.github.io/sousa-sphere-app/";
    try { if (window.parent && window.parent.location && window.parent.location.origin) base = window.parent.location.origin + window.parent.location.pathname; } catch (e) {}
    return base + "?u=" + encodeURIComponent(ownHandle() || "eliaspereira77");
  }
  function toast(msg) { try { if (window.SousaSphereAPI && window.SousaSphereAPI.showToast) { window.SousaSphereAPI.showToast(msg); return; } } catch (e) {} alert(msg); }
  function injectShareButton() {
    var oldShare = document.getElementById("btnShareMyProfile"); if (oldShare && oldShare.getBoundingClientRect().width > 0) return; if (oldShare) oldShare.remove();
    var btns = document.querySelectorAll("button"); var edit = null;
    for (var i = 0; i < btns.length; i++) { if ((btns[i].textContent || "").indexOf("Editar Perfil") >= 0 && btns[i].getBoundingClientRect().width > 0) { edit = btns[i]; } }
    if (!edit || !edit.parentNode) return;
    var b = document.createElement("button");
    b.id = "btnShareMyProfile"; b.type = "button"; b.textContent = "🔗 Compartilhar meu perfil";
    b.style.cssText = "margin-top:10px;background:#0b3fa8;color:#fff;border:0;border-radius:999px;padding:10px 22px;font-weight:800;cursor:pointer";
    b.addEventListener("click", function () {
      var url = profileLink();
      if (navigator.share) { navigator.share({ title: "Meu perfil na SOUSA Sphere", text: "Siga-me na SOUSA Sphere: " + url, url: url }).catch(function () {}); }
      else if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(url).then(function () { toast("Link do seu perfil copiado: " + url); }); }
      else { window.prompt("Copie o link do seu perfil:", url); }
    });
    edit.parentNode.insertBefore(b, edit.nextSibling);
  }
  setInterval(injectShareButton, 1000);
  var searchTimer = null;
  document.addEventListener("input", function (ev) {
    var t = ev.target;
    if (!t || !t.classList || !t.classList.contains("sc-follow-search")) return;
    var q = t.value || "";
    clearTimeout(searchTimer);
    searchTimer = setTimeout(function () { try { window.parent.postMessage({ type: "search-people", query: q }, "*"); } catch (e) {} }, 350);
  });
  function readStoreRaw() { try { return JSON.parse(localStorage.getItem(STORE_KEY) || "{}"); } catch (e) { return {}; } }
  window.addEventListener("message", function (event) {
    var d = event && event.data;
    if (!d || d.type !== "people-search-results" || !Array.isArray(d.profiles)) return;
    var list = document.querySelector(".sc-follow-modal-list");
    if (!list || !String(d.query || "").trim()) return;
    var store = readStoreRaw(); var following = (store.personal && store.personal.following) || {};
    list.innerHTML = "";
    var head = document.createElement("p"); head.textContent = "Pessoas na SOUSA Sphere"; head.style.cssText = "font-weight:800;margin:8px 4px"; list.appendChild(head);
    if (!d.profiles.length) { var empty = document.createElement("p"); empty.textContent = "Nenhuma pessoa encontrada."; list.appendChild(empty); return; }
    d.profiles.forEach(function (p) {
      var row = document.createElement("div"); row.style.cssText = "display:flex;align-items:center;gap:10px;padding:8px 4px";
      var info = document.createElement("div"); info.style.cssText = "flex:1;text-align:left";
      var name = document.createElement("strong"); name.textContent = p.displayName || p.handle;
      var sub = document.createElement("div"); sub.textContent = (p.handle || "") + (p.subtitle ? " · " + p.subtitle : ""); sub.style.cssText = "font-size:12px;opacity:.75";
      info.appendChild(name); info.appendChild(sub);
      var btn = document.createElement("button"); btn.type = "button";
      var paint = function () { btn.textContent = following[p.uid] ? "Seguindo ✓" : "Seguir"; };
      btn.style.cssText = "background:#0b3fa8;color:#fff;border:0;border-radius:999px;padding:8px 18px;font-weight:800;cursor:pointer";
      paint();
      btn.addEventListener("click", function () {
        var s = readStoreRaw(); s.personal = s.personal || { followers: {}, following: {} }; s.personal.following = s.personal.following || {};
        var was = Boolean(s.personal.following[p.uid]);
        var entry = { id: p.uid, name: p.displayName || p.handle, handle: p.handle, sub: p.subtitle || "", accountKind: "personal" };
        if (was) delete s.personal.following[p.uid]; else s.personal.following[p.uid] = entry;
        try { localStorage.setItem(STORE_KEY, JSON.stringify(s)); } catch (e) {}
        following = s.personal.following; paint();
        try { var api = window.SousaSphereAPI; if (api && api.postToHost) api.postToHost("sync-social-connection", { action: was ? "delete" : "upsert", profileKind: "personal", relation: "following", targetId: p.uid, displayName: entry.name, handle: entry.handle, subtitle: entry.sub, accountKind: "personal" }); } catch (e) {}
        toast(was ? "Você deixou de seguir " + p.handle : "Agora você segue " + p.handle + " ✓");
      });
      row.appendChild(info); row.appendChild(btn); list.appendChild(row);
    });
  });
})();
