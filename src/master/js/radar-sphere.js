/* SOUSA Sphere — Radar Sphere (descoberta, fim da sala vazia).
   Lei SSOT <= 350 linhas · zero innerHTML · Regra 0800.
   Identidade: Azul Soberano #0A1642 · Branco #FFFFFF · Dourado #FFD700.
   Recomendação é convite: ninguém segue sem o clique.
   Dados vêm da nuvem (host responde "radar-results"); se o host não
   responder, os perfis oficiais aparecem — a lista nunca fica vazia. */
(function () {
  "use strict";

  var STORE_KEY = "sousa_sphere_social_connections_v1";
  var OWNER_HANDLE = "eliaspereira77";
  var FALLBACK = []; /* Não inserir perfis sintéticos como fallback. */
  var answered = false;

  function mk(tag, css, txt) {
    var n = document.createElement(tag);
    if (css) n.style.cssText = css;
    if (txt !== undefined) n.textContent = txt;
    return n;
  }
  function api() { return window.SousaSphereAPI || null; }
  function toast(msg) {
    var a = api();
    if (a && a.showToast) a.showToast(msg);
  }
  function readStore() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY) || "{}"); }
    catch (e) { return {}; }
  }
  function followingMap() {
    var s = readStore();
    return (s.personal && s.personal.following) || {};
  }
  function slug(v) {
    return String(v || "").trim().replace(/^@+/, "").toLowerCase()
      .replace(/[^a-z0-9._-]/g, "");
  }
  function isOwnerProfile(p) {
    return p && (slug(p.handle) === OWNER_HANDLE || slug(p.uid) === OWNER_HANDLE);
  }
  function isPlaceholder(p) {
    if (!p || typeof p !== "object") return true;
    if (p.isTest || p.testProfile || p.isPlaceholder || p.placeholder ||
        p.isMock || p.mock || p.fictitious) return true;
    var marker = /(^|[._\s-])(test|teste|mock|fake|ficticio|ficticia|placeholder|demo|sample)([._\s-]|$)/i;
    return [p.uid, p.handle, p.displayName, p.name, p.subtitle].some(function (v) {
      return marker.test(String(v || ""));
    });
  }
  function ownerFirst(a, b) {
    return Number(isOwnerProfile(b)) - Number(isOwnerProfile(a));
  }
  function profileUrl(handle) {
    var base = window.location.origin + window.location.pathname;
    try {
      if (window.parent && window.parent.location) {
        base = window.parent.location.origin + window.parent.location.pathname;
      }
    } catch (e) { /* iframe: usa o próprio endereço */ }
    return base + "?u=" + encodeURIComponent(slug(handle) || "eliaspereira77");
  }

  function follow(profile, card) { var _s0 = readStore(); var _f = (_s0.personal && _s0.personal.following) || {}; if (_f[profile.uid]) { delete _s0.personal.following[profile.uid]; try { localStorage.setItem(STORE_KEY, JSON.stringify(_s0)); } catch (e) {} var _a = api(); if (_a && _a.postToHost) _a.postToHost("sync-social-connection", { action: "delete", profileKind: "personal", relation: "following", targetId: profile.uid, displayName: profile.displayName || profile.handle, handle: profile.handle, subtitle: profile.subtitle || "", accountKind: profile.official ? "page" : "personal" }); document.dispatchEvent(new CustomEvent("sousa:radar-unfollowed", { detail: profile })); toast("Você deixou de seguir " + profile.handle); if (card) { var _b = card.querySelector("[data-radar-follow]"); if (_b) _b.textContent = "Seguir"; } return; }
    var s = readStore();
    s.personal = s.personal || { followers: {}, following: {} };
    s.personal.following = s.personal.following || {};
    s.personal.following[profile.uid] = {
      id: profile.uid, name: profile.displayName || profile.handle,
      handle: profile.handle, sub: profile.subtitle || "",
      accountKind: profile.official ? "page" : "personal"
    };

/* Perfil #1 visivel a todos exceto ele */
    try { localStorage.setItem(STORE_KEY, JSON.stringify(s)); } catch (e) {}
    var a = api();
    if (a && a.postToHost) {
      a.postToHost("sync-social-connection", {
        action: "upsert", profileKind: "personal", relation: "following",
        targetId: profile.uid,
        displayName: profile.displayName || profile.handle,
        handle: profile.handle, subtitle: profile.subtitle || "",
        accountKind: profile.official ? "page" : "personal"
      });
    }
    document.dispatchEvent(new CustomEvent("sousa:radar-followed", {
      detail: { uid: profile.uid, handle: profile.handle }
    }));
    toast("Agora você segue " + profile.handle + " ✓");
    if (card) { var _b2 = card.querySelector("[data-radar-follow]"); if (_b2) _b2.textContent = "Deixar de seguir"; }
  }

  function card(profile) {
    var box = mk("article",
      "background:#FFFFFF;border:1px solid #dbe3f5;border-radius:16px;" +
      "padding:14px;text-align:center;min-width:150px;flex:1 1 150px;" +
      "max-width:210px;box-shadow:0 2px 10px rgba(10,22,66,.08)");
    var avatarWrap = mk("div", "position:relative;width:64px;margin:0 auto");
    if (profile.photoURL) {
      var img = mk("img", "width:64px;height:64px;border-radius:50%;" +
        "object-fit:cover;border:2px solid #FFD700");
      img.src = profile.photoURL;
      img.alt = profile.displayName || profile.handle;
      avatarWrap.appendChild(img);
    } else {
      var initials = String(profile.displayName || "S").trim().split(/\s+/)
        .slice(0, 2).map(function (p) { return p[0]; }).join("").toUpperCase();
      avatarWrap.appendChild(mk("div",
        "width:64px;height:64px;border-radius:50%;background:#0A1642;" +
        "color:#FFD700;display:flex;align-items:center;justify-content:center;" +
        "font-weight:800;font-size:22px", initials));
    }
    var dot = mk("span",
      "position:absolute;right:2px;bottom:2px;width:14px;height:14px;" +
      "border-radius:50%;border:2px solid #FFFFFF;background:" +
      (profile.online ? "#22C55E" : "#94A3B8"));
    dot.title = profile.online ? "Online agora" : "Offline";
    avatarWrap.appendChild(dot);
    box.appendChild(avatarWrap);
    box.appendChild(mk("strong",
      "display:block;margin-top:8px;color:#0A1642;font-size:14px",
      profile.displayName || profile.handle));
    box.appendChild(mk("div", "color:#475569;font-size:12px;font-weight:700",
      (profile.handle || "") + (profile.official ? " · Oficial" : "")));
    box.appendChild(mk("div", "color:#64748B;font-size:12px;margin:4px 0 2px",
      profile.reason || profile.subtitle || "Membro da SOUSA Sphere"));
    box.appendChild(mk("div",
      "font-size:11px;font-weight:700;color:" +
      (profile.online ? "#15803D" : "#94A3B8"),
      profile.online ? "● Online agora" : "○ Offline"));
    var followBtn = mk("button",
      "margin-top:10px;background:#0A1642;color:#FFFFFF;border:0;" +
      "border-radius:999px;padding:9px 22px;font-weight:800;cursor:pointer;" +
      "width:100%", "Seguir");
    followBtn.type = "button"; followBtn.setAttribute("data-radar-follow", profile.uid); if (followingMap()[profile.uid]) followBtn.textContent = "Deixar de seguir";
    followBtn.addEventListener("click", function () { follow(profile, box); });
    box.appendChild(followBtn);
    var row = mk("div", "display:flex;gap:6px;margin-top:6px");
    var profileBtn = mk("a",
      "flex:1;text-align:center;background:#EEF3FF;color:#0A1642;" +
      "border-radius:999px;padding:7px 4px;font-weight:700;font-size:12px;" +
      "text-decoration:none", "Ver perfil");
    profileBtn.href = profileUrl(profile.handle);
    var msgBtn = mk("button",
      "flex:1;background:#FFF7D6;color:#0A1642;border:0;border-radius:999px;" +
      "padding:7px 4px;font-weight:700;font-size:12px;cursor:pointer",
      "Mensagem");
    msgBtn.type = "button";
    msgBtn.addEventListener("click", function () {
      var a = api();
      if (a && a.switchView) a.switchView("mensagens");
    });
    row.appendChild(profileBtn);
    row.appendChild(msgBtn);
    box.appendChild(row);
    return box;
  }

  function render(profiles) {
    var host = document.getElementById("radarSphere");
    if (!host) return;
    var following = followingMap();
    var visible = (profiles || []).filter(function (p) {
      return p && p.uid && (isOwnerProfile(p) ||
        (!isPlaceholder(p) && !following[p.uid]));
    }).sort(ownerFirst);
    if (!visible.length) visible = FALLBACK.filter(function (p) {
      return p && p.uid && (isOwnerProfile(p) ||
        (!isPlaceholder(p) && !following[p.uid]));
    }).sort(ownerFirst);
    while (host.firstChild) host.removeChild(host.firstChild);
    if (!visible.length) { host.style.display = ""; host.innerHTML = '<div style="background:#F8FAFC;border:1px solid #FFD700;border-radius:16px;color:#0A1642;padding:16px"><strong>Radar Sphere</strong><p style="margin:8px 0 0">Nenhuma recomendação por enquanto. Quando houver pessoas para seguir, elas aparecem aqui.</p></div>'; return; }
    host.style.display = "";
    var head = mk("div",
      "display:flex;align-items:center;gap:8px;margin-bottom:10px");
    head.appendChild(mk("h3", "margin:0;color:#0A1642;font-size:16px",
      "Radar Sphere · Pessoas para você conhecer"));
    head.appendChild(mk("span",
      "background:#FFD700;color:#0A1642;border-radius:999px;padding:2px 10px;" +
      "font-size:11px;font-weight:800", "Convite, sem imposição"));
    host.appendChild(head);
    var strip = mk("div",
      "display:flex;gap:12px;overflow-x:auto;padding-bottom:6px");
    visible.slice(0, 12).forEach(function (p) { strip.appendChild(card(p)); });
    host.appendChild(strip);
  }

  function mount() {
    if (document.getElementById("radarSphere")) return true;
    var feed = document.getElementById("feedList");
    var view = document.getElementById("view-inicio");
    var anchor = feed || view;
    if (!anchor || !anchor.parentNode) return false;
    var section = mk("section",
      "background:linear-gradient(180deg,#F4F7FF,#FFFFFF);" +
      "border:1px solid #dbe3f5;border-radius:18px;padding:16px;" +
      "margin:0 0 14px");
    section.id = "radarSphere";
    section.setAttribute("aria-label", "Radar Sphere: pessoas recomendadas");
    anchor.parentNode.insertBefore(section, anchor);
    return true;
  }

  function request() {
    try {
      window.parent.postMessage({ type: "radar-request" }, '*'); window.parent.postMessage({ type: "presence-request" }, '*');
    } catch (e) { /* sem host: fallback oficial */ }
    window.setTimeout(function () { if (!answered) render(FALLBACK); }, 4000);
  }

  window.addEventListener("message", function (event) {
    var d = event && event.data;
    if (d && d.type === "presence-data" && Array.isArray(d.people)) { var on = d.people.filter(function (p) { return p.online; }); if (on.length) render(on.map(function (p) { return { uid: p.uid, displayName: p.name || p.handle, handle: "@" + p.handle, photoURL: p.photoURL, online: true, reason: "Online agora na SOUSA Sphere" }; })); return; } if (!d || d.type !== "radar-results" || !Array.isArray(d.profiles)) return;
    answered = true;
    if (!d || d.type !== "radar-results" || !Array.isArray(d.profiles)) return; render(d.profiles);
  });

  var tries = 0;
  var timer = window.setInterval(function () {
    tries += 1;
    if (mount() || tries > 20) {
      window.clearInterval(timer);
      if (document.getElementById("radarSphere")) request();
    }
  }, 500);
})();

document.addEventListener('click',function(e){var b=e.target.closest('button');if(!b||!/Publicar/.test(b.textContent||''))return;var t=document.querySelector('textarea');var v=t&&t.value.trim();if(v)window.parent.postMessage({type:'feed-publish',content:v}, '*');},true);


/* Fim da sala isolada: Radar monta em qualquer tela e pede de novo. */
setInterval(function(){if(!document.getElementById('radarSphere')&&document.body){var s=document.createElement('section');s.id='radarSphere';s.style.cssText='background:#fff;border:1px solid #dbe3f5;border-radius:18px;padding:16px;margin:14px';(document.querySelector('main')||document.body).prepend(s);window.parent.postMessage({type:'radar-request'}, '*');}},3000);
