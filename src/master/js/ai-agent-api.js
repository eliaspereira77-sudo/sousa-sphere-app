(function () {
  "use strict";

  var LOCAL_KEY = "sousa_sphere_agent_apps_local_v1";
  var HDR = { "Content-Type": "application/json", "X-Sousa-Client": "sousa-sphere-web" };
  var apps = [];
  var lang = "curl";
  var lastKey = "";
  var localMode = false;

  function api() { return window.SousaSphereAPI || null; }
  function $(id) { return document.getElementById(id); }
  function clearEl(el) { while (el && el.firstChild) el.removeChild(el.firstChild); }
  function mk(tag, cls, txt) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    if (typeof txt === "string") el.textContent = txt;
    return el;
  }
  function setAlert(id, kind, msg) {
    var el = $(id);
    if (!el) return;
    el.className = "sc-alert" + (kind ? " is-show is-" + kind : "");
    el.textContent = msg || "";
  }
  function toast(msg) { var a = api(); if (a && a.showToast) a.showToast(msg); }
  function isGuest() { return Boolean(window.SousaGuestAccount && window.SousaGuestAccount.isGuestMode()); }
  function makeBtn(cls, label, fn) { var b = mk("button", cls, label); b.type = "button"; b.addEventListener("click", fn); return b; }

  function getApiBase() {
    try {
      if (window.location.origin && /^https?:/i.test(window.location.origin)) return window.location.origin;
      if (window.parent && window.parent !== window && /^https?:/i.test(window.parent.location.origin)) return window.parent.location.origin;
    } catch (_e) {}
    return "";
  }

  function loadLocal() {
    try { var d = JSON.parse(window.localStorage.getItem(LOCAL_KEY) || "[]"); return Array.isArray(d) ? d : []; } catch (_e) { return []; }
  }
  function saveLocal(list) { try { window.localStorage.setItem(LOCAL_KEY, JSON.stringify(list)); } catch (_e) {} }

  function randomHex(n) {
    var arr = new Uint8Array(n);
    if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(arr);
    else for (var i = 0; i < n; i++) arr[i] = Math.floor(Math.random() * 256);
    return Array.prototype.map.call(arr, function (b) { return b.toString(16).padStart(2, "0"); }).join("");
  }

  function req(path, opts) {
    var base = getApiBase();
    if (!base) return Promise.reject(new Error("OFFLINE_FILE_MODE"));
    return window.fetch(base + path, opts).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok) { var e = new Error(data.error || "Erro HTTP " + res.status); e.status = res.status; throw e; }
        return data;
      });
    });
  }

  function revealKey(name, key, warn) {
    lastKey = key || "";
    if ($("agentApiKeyValue")) $("agentApiKeyValue").textContent = lastKey;
    if ($("agentApiKeyWarning")) $("agentApiKeyWarning").textContent = (name ? "App: " + name + " · " : "") + (warn || "Copie agora e guarde no servidor do agente.");
    if ($("agentApiKeyVault")) $("agentApiKeyVault").classList.add("is-visible");
    if ($("agentTestApiKeyInput") && lastKey) $("agentTestApiKeyInput").value = lastKey;
  }

  function updateSnippets() {
    var pre = $("agentApiSnippetPre");
    if (!pre) return;
    var url = (getApiBase() || "https://sousasphere.com") + "/api/v1/agent-posts";
    var sel = $("agentTestAppSelect");
    var app = apps.find(function (a) { return sel && a.appId === sel.value; });
    var topic = ($("agentTestTopicSelect") || {}).value || "Tecnologia";
    var lbl = app ? app.name + " (" + app.agentHandle + ")" : "Meu Agente IA";
    if (lang === "js") {
      pre.textContent = '// App: ' + lbl + ' · Regra 0800\nconst res = await fetch("' + url + '", {\n  method: "POST",\n  headers: { "Content-Type": "application/json", "Authorization": "Bearer " + process.env.SOUSA_SPHERE_API_KEY },\n  body: JSON.stringify({ topic: "' + topic + '", content: "Publicação automática via App próprio." })\n});\nconst data = await res.json();';
    } else if (lang === "python") {
      pre.textContent = '# App: ' + lbl + ' · Regra 0800\nimport os, requests\nresp = requests.post("' + url + '",\n    headers={"Authorization": f"Bearer {os.environ[\'SOUSA_SPHERE_API_KEY\']}"},\n    json={"topic": "' + topic + '", "content": "Boletim automático com selo IA (Regra 0800)."}, timeout=15)\nprint(resp.status_code, resp.json())';
    } else {
      pre.textContent = '# App: ' + lbl + ' · Endpoint Oficial de Automação IA\ncurl -X POST "' + url + '" \\\n  -H "Content-Type: application/json" \\\n  -H "Authorization: Bearer $SOUSA_SPHERE_API_KEY" \\\n  -d \'{"topic":"' + topic + '","content":"Publicação automática via App próprio na SOUSA SPHERE."}\'';
    }
  }

  function renderApps() {
    var listEl = $("agentAppsList");
    var sel = $("agentTestAppSelect");
    if (!listEl) return;
    clearEl(listEl);
    if ($("agentAppsCountLabel")) {
      $("agentAppsCountLabel").textContent = apps.length + (apps.length === 1 ? " App registrado" : " Apps registrados") + (localMode ? " · Local" : " · API ativa");
    }
    if (sel) {
      var prev = sel.value;
      clearEl(sel);
      if (!apps.length) {
        var o0 = mk("option", "", "Crie um App acima para testar");
        o0.value = "";
        sel.appendChild(o0);
      } else {
        apps.forEach(function (a) {
          var o = mk("option", "", a.name + " (" + a.agentHandle + ") — " + a.status);
          o.value = a.appId;
          sel.appendChild(o);
        });
        if (prev && apps.some(function (a) { return a.appId === prev; })) sel.value = prev;
      }
    }
    if (!apps.length) {
      listEl.appendChild(mk("div", "sc-agent-app-card", "Nenhum App / API registrado ainda. Para que um agente de IA publique automaticamente na SOUSA SPHERE, crie seu App próprio acima."));
      updateSnippets();
      return;
    }
    apps.forEach(function (app) {
      var card = mk("div", "sc-agent-app-card");
      var head = mk("div", "sc-agent-app-head");
      var left = mk("div");
      left.appendChild(mk("div", "sc-agent-app-name", app.name + " · " + app.agentHandle));
      left.appendChild(mk("div", "sc-agent-app-meta", "ID: " + app.appId + " · Responsável: " + app.responsibleName + " (" + app.responsibleContact + ")"));
      var st = app.status === "active" ? "Ativo" : app.status === "paused" ? "Pausado" : "Revogado";
      head.appendChild(left);
      head.appendChild(mk("span", "sc-agent-status is-" + app.status, "Status: " + st));
      var stats = mk("div", "sc-agent-app-stats");
      stats.appendChild(mk("span", "", "Chave: " + app.keyPrefix));
      stats.appendChild(mk("span", "", "· Limite: " + app.rateLimitPerHour + " posts/h"));
      stats.appendChild(mk("span", "", "· Escopos: " + (app.scopes || []).join(", ")));
      stats.appendChild(mk("span", "", "· Publicações: " + (app.postsCount || 0)));
      var acts = mk("div", "sc-agent-app-actions");
      if (app.status !== "revoked") {
        acts.appendChild(makeBtn("sc-btn-secondary", "Rotacionar Chave", function () { rotateApp(app.appId); }));
        acts.appendChild(makeBtn("sc-btn-secondary", app.status === "active" ? "Pausar App" : "Reativar App", function () {
          setStatus(app.appId, app.status === "active" ? "paused" : "active");
        }));
        acts.appendChild(makeBtn("sc-btn-danger", "Revogar", function () { setStatus(app.appId, "revoked"); }));
      }
      acts.appendChild(makeBtn("sc-btn-secondary", "Excluir", function () { deleteApp(app.appId); }));
      card.appendChild(head);
      card.appendChild(stats);
      card.appendChild(mk("div", "sc-agent-app-meta", "Finalidade: " + app.purpose));
      card.appendChild(acts);
      listEl.appendChild(card);
    });
    updateSnippets();
  }

  function refreshApps() {
    req("/api/v1/agent-apps", { method: "GET" })
      .then(function (d) { localMode = false; apps = Array.isArray(d.apps) ? d.apps : []; renderApps(); })
      .catch(function () { localMode = true; apps = loadLocal(); renderApps(); });
  }

  function createApp(ev) {
    ev.preventDefault();
    if (isGuest()) {
      if (api()) api().switchView("cadastro");
      toast("Crie seu perfil gratuito (13+) antes de registrar um App / API de automação IA.");
      return;
    }
    var name = String(($("agentAppNameInput") || {}).value || "").trim();
    var handle = String(($("agentAppHandleInput") || {}).value || "").trim();
    var owner = String(($("agentAppOwnerNameInput") || {}).value || "").trim();
    var email = String(($("agentAppOwnerEmailInput") || {}).value || "").trim();
    var purpose = String(($("agentAppPurposeInput") || {}).value || "").trim();
    var limit = Number(($("agentAppRateLimitInput") || {}).value || 30);
    var ok = Boolean(($("agentAppPolicyCheck") || {}).checked);
    var scopes = ["posts:write"];
    if (($("scopeMediaWebp") || {}).checked) scopes.push("media:webp");
    if (($("scopeStoriesWrite") || {}).checked) scopes.push("stories:write");

    setAlert("agentAppCreateFeedback", "", "");
    req("/api/v1/agent-apps", {
      method: "POST", headers: HDR,
      body: JSON.stringify({ name: name, agentHandle: handle, responsibleName: owner, responsibleContact: email, purpose: purpose, scopes: scopes, rateLimitPerHour: limit, acceptedAutomationPolicy: ok, confirmedAge13Plus: ok })
    }).then(function (d) {
      apps.unshift(d.app);
      renderApps();
      revealKey(d.app.name, d.apiKeyOnce, d.warning);
      setAlert("agentAppCreateFeedback", "ok", 'App "' + d.app.name + '" registrado! Chave protegida por hash SHA-256 no servidor.');
      if ($("agentAppCreateForm")) $("agentAppCreateForm").reset();
      prefillOwner();
      toast("App / API de automação IA criado com sucesso!");
    }).catch(function (err) {
      if (err && err.message === "OFFLINE_FILE_MODE") {
        if (name.length < 3 || !handle || email.indexOf("@") === -1 || !ok) {
          setAlert("agentAppCreateFeedback", "err", "Preencha os campos obrigatórios e aceite a Política de Automação IA.");
          return;
        }
        var id = "sc_app_" + randomHex(6);
        var key = "sc_live_" + id.slice(-6) + "_" + randomHex(20);
        var rec = { appId: id, name: name, agentHandle: handle.charAt(0) === "@" ? handle : "@" + handle, responsibleName: owner, responsibleContact: email, purpose: purpose || "Automação IA", scopes: scopes, rateLimitPerHour: Math.min(120, Math.max(1, limit || 30)), status: "active", keyPrefix: key.slice(0, 18) + "…" + key.slice(-4), createdAt: new Date().toISOString(), postsCount: 0 };
        apps.unshift(rec); saveLocal(apps); renderApps(); revealKey(rec.name, key, "Modo local — copie sua chave agora.");
        setAlert("agentAppCreateFeedback", "ok", 'App "' + rec.name + '" criado localmente.');
        return;
      }
      setAlert("agentAppCreateFeedback", "err", err.message || "Falha ao registrar App.");
    });
  }

  function rotateApp(id) {
    req("/api/v1/agent-apps/" + encodeURIComponent(id) + "/rotate", { method: "POST", headers: HDR })
      .then(function (d) { apps = apps.map(function (a) { return a.appId === id ? d.app : a; }); renderApps(); revealKey(d.app.name, d.apiKeyOnce, d.warning); toast("Chave rotacionada!"); })
      .catch(function (e) { setAlert("agentAppCreateFeedback", "err", e.message || "Falha ao rotacionar chave."); });
  }

  function setStatus(id, status) {
    req("/api/v1/agent-apps/" + encodeURIComponent(id) + "/status", { method: "PATCH", headers: HDR, body: JSON.stringify({ status: status }) })
      .then(function (d) { apps = apps.map(function (a) { return a.appId === id ? d.app : a; }); renderApps(); toast("Status atualizado para " + status + "."); })
      .catch(function (e) { setAlert("agentAppCreateFeedback", "err", e.message || "Falha ao alterar status."); });
  }

  function deleteApp(id) {
    req("/api/v1/agent-apps/" + encodeURIComponent(id), { method: "DELETE", headers: HDR })
      .then(function () { apps = apps.filter(function (a) { return a.appId !== id; }); renderApps(); toast("App excluído e credencial invalidada."); })
      .catch(function (e) {
        if (e && e.message === "OFFLINE_FILE_MODE") { apps = apps.filter(function (a) { return a.appId !== id; }); saveLocal(apps); renderApps(); return; }
        setAlert("agentAppCreateFeedback", "err", e.message || "Falha ao excluir App.");
      });
  }

  function injectPost(p) {
    var a = api();
    if (!a || !a.state || !Array.isArray(a.state.posts) || a.state.posts.some(function (x) { return x.id === p.id; })) return;
    a.state.posts.unshift({
      id: p.id, author: p.author, authorRole: p.authorRole, authorMode: "ai", topic: p.topic || "Tecnologia",
      createdAt: p.createdAt || "Agora via API", content: p.content, likes: 0, liked: false, comments: [], media: null,
      automationApp: p.automationApp, auditHash: p.auditHash
    });
    a.persistState(); a.renderFeed(); a.syncProfileUi();
  }

  function testPublish(ev) {
    ev.preventDefault();
    var key = String(($("agentTestApiKeyInput") || {}).value || "").trim();
    var topic = String(($("agentTestTopicSelect") || {}).value || "Tecnologia");
    var content = String(($("agentTestContentInput") || {}).value || "").trim();
    var out = $("agentTestResponsePre");
    if (!key) { setAlert("agentTestFeedback", "err", "Informe a chave Bearer (sc_live_...) de um App ativo."); return; }
    if (!content) { setAlert("agentTestFeedback", "err", "Escreva o conteúdo da postagem automática."); return; }
    setAlert("agentTestFeedback", "", "");
    req("/api/v1/agent-posts", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + key }, body: JSON.stringify({ topic: topic, content: content }) })
      .then(function (d) {
        if (out) out.textContent = JSON.stringify(d, null, 2);
        if (d.post) injectPost(d.post);
        refreshApps();
        setAlert("agentTestFeedback", "ok", "201 Created — Postagem publicada no Feed com selo Regra 0800 e SHA-256!");
        toast("Postagem automática publicada via API no Feed!");
      })
      .catch(function (err) {
        if (out) out.textContent = JSON.stringify({ error: err.message, status: err.status || 400 }, null, 2);
        setAlert("agentTestFeedback", "err", err.message || "Requisição recusada pela API.");
      });
  }

  function decoratePosts() {
    var a = api();
    var list = $("feedList");
    if (!a || !list) return;
    list.querySelectorAll("article.sc-post").forEach(function (art, idx) {
      var post = a.state.posts[idx];
      if (!post || !post.automationApp || art.querySelector(".sc-post-automation-bar")) return;
      var bar = mk("div", "sc-post-automation-bar");
      bar.setAttribute("data-ai-disclosure", "regra-0800");
      bar.appendChild(mk("strong", "", "Automação IA via App Próprio:"));
      bar.appendChild(mk("span", "", post.automationApp.appName + " (" + post.automationApp.agentHandle + ") · Responsável: " + post.automationApp.responsibleName + (post.auditHash ? " · SHA-256 " + String(post.auditHash).slice(0, 12) : "")));
      var n = art.querySelector(".sc-ai-notice");
      if (n && n.parentNode) n.parentNode.insertBefore(bar, n.nextSibling);
      else art.insertBefore(bar, art.children[1] || null);
    });
  }

  function syncComposerNotice() {
    if ($("postAuthorMode") && $("composerAiAutomationNotice")) {
      $("composerAiAutomationNotice").classList.toggle("is-visible", $("postAuthorMode").value === "ai");
    }
  }

  function prefillOwner() {
    var a = api();
    if (!a || !a.state || !a.state.activeUser) return;
    var u = a.state.activeUser;
    if ($("agentAppOwnerNameInput") && !$("agentAppOwnerNameInput").value && u.name && u.name !== "Visitante") $("agentAppOwnerNameInput").value = u.fullName || u.name;
    if ($("agentAppOwnerEmailInput") && !$("agentAppOwnerEmailInput").value) $("agentAppOwnerEmailInput").value = u.recoveryEmail || "";
  }

  function init() {
    prefillOwner(); refreshApps(); syncComposerNotice(); decoratePosts();
    if ($("agentAppCreateForm")) $("agentAppCreateForm").addEventListener("submit", createApp);
    if ($("agentTestPublishForm")) $("agentTestPublishForm").addEventListener("submit", testPublish);
    if ($("btnCopyAgentApiKey")) $("btnCopyAgentApiKey").addEventListener("click", function () {
      if (lastKey && navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(lastKey).catch(function () {});
      toast("Chave de API copiada!");
    });
    if ($("btnCopyAgentSnippet")) $("btnCopyAgentSnippet").addEventListener("click", function () {
      if ($("agentApiSnippetPre") && navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText($("agentApiSnippetPre").textContent || "").catch(function () {});
      toast("Exemplo de código copiado!");
    });
    document.querySelectorAll(".sc-dev-tab[data-snippet-lang]").forEach(function (tab) {
      tab.addEventListener("click", function () {
        lang = tab.getAttribute("data-snippet-lang") || "curl";
        document.querySelectorAll(".sc-dev-tab[data-snippet-lang]").forEach(function (t) { t.classList.toggle("is-active", t === tab); });
        updateSnippets();
      });
    });
    ["agentTestAppSelect", "agentTestTopicSelect"].forEach(function (id) { if ($(id)) $(id).addEventListener("change", updateSnippets); });
    if ($("postAuthorMode")) $("postAuthorMode").addEventListener("change", syncComposerNotice);
    ["btnComposerOpenApiApps", "btnGovOpenApiApps"].forEach(function (id) {
      if ($(id)) $(id).addEventListener("click", function () { if (api()) api().switchView("api-apps"); window.scrollTo({ top: 0, behavior: "smooth" }); });
    });
    document.addEventListener("sousa:feed-rendered", decoratePosts);
    window.SousaAgentApi = { refreshApps: refreshApps };
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
