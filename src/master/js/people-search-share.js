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
  function injectShareButton() { var seenShare=false; document.querySelectorAll('button').forEach(function(x){ if((x.textContent||'').indexOf('Compartilhar meu perfil')>=0){ if(seenShare) x.remove(); else seenShare=true; } }); if(seenShare) return;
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
    searchTimer = setTimeout(function () { try { window.parent.postMessage({ type: "search-people", query: q }, window.location.origin); } catch (e) {} }, 350);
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
})();
