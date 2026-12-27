(function () {
  "use strict";

  var OFFICIAL_AVATAR = "assets/aistudio/foto_de_perfil_3aa38756.jpg";
  var BLOCKED_AVATAR_RE = /elias_sousa_ia_avatar\.(?:webp|jpg|png)/i;
  var HDR = { "Content-Type": "application/json", "X-Sousa-Client": "sousa-sphere-web" };
  var EXTRA_KEYS = [
    "sousa_sphere_avatar_v1",
    "sousa_ia_chat_avatar_v1",
    "sousa_sphere_theme_v1",
    "sousa_sphere_lang_v1",
    "sousa_sphere_prefs_v1",
    "sousa_sphere_hashtags_v1",
    "sousa_sphere_media_collections_v1",
    "sousa_sphere_merit_tracks_v1",
    "sousa_sphere_birthdays_v1",
    "sousa_sphere_kinship_v1",
    "sousa_sphere_pulse_reactions_v1"
  ];

  var deviceId = (function () {
    try {
      var saved = window.sessionStorage.getItem("sousa_sphere_device_id");
      if (saved) return saved;
      var next = "dev-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
      window.sessionStorage.setItem("sousa_sphere_device_id", next);
      return next;
    } catch (_e) {
      return "dev-" + Date.now().toString(36);
    }
  })();

  var lastRevision = 0;
  var applyingRemote = false;
  var pushTimer = null;
  var eventSource = null;
  var syncHooked = false;

  function getApi() { return window.SousaSphereAPI || null; }

  function getOrigin() {
    try {
      if (window.location.origin && /^https?:/i.test(window.location.origin)) return window.location.origin;
    } catch (_e) { /* noop */ }
    try {
      if (document.baseURI && /^https?:/i.test(document.baseURI)) {
        return new URL(document.baseURI).origin;
      }
    } catch (_e) { /* noop */ }
    try {
      if (window.parent && window.parent !== window && /^https?:/i.test(window.parent.location.origin)) {
        return window.parent.location.origin;
      }
    } catch (_e) { /* noop */ }
    return "";
  }

  function apiUrl(path) {
    var base = getOrigin();
    return base ? base + path : path;
  }

  function normalizePhoto(raw) {
    var val = typeof raw === "string" ? raw.trim().replace(/^\/src\/assets\/images\//i, "/assets/images/") : "";
    if (!val || BLOCKED_AVATAR_RE.test(val)) return "";
    return /^(https?:\/\/|data:image\/|\/)/i.test(val) ? val : "";
  }

  function getBestLocalPhoto(api) {
    var p = normalizePhoto(api && api.state && api.state.activeUser && api.state.activeUser.photoDataUrl);
    if (p) return p;
    try {
      var b1 = normalizePhoto(window.localStorage.getItem("sousa_sphere_avatar_v1"));
      if (b1) return b1;
      var b2 = normalizePhoto(window.localStorage.getItem("sousa_ia_chat_avatar_v1"));
      if (b2) return b2;
    } catch (_e) { /* noop */ }
    return "";
  }

  function collectExtras() {
    var out = {};
    try {
      EXTRA_KEYS.forEach(function (k) {
        var v = window.localStorage.getItem(k);
        if (typeof v === "string" && v.length > 0 && v.length <= 550000 && !BLOCKED_AVATAR_RE.test(v)) out[k] = v;
      });
    } catch (_e) { /* noop */ }
    return out;
  }

  function buildCleanStateClone(state) {
    var clone = JSON.parse(JSON.stringify(state));
    if (clone.activeUser) {
      clone.activeUser.photoDataUrl = normalizePhoto(clone.activeUser.photoDataUrl);
    }
    if (Array.isArray(clone.posts)) {
      clone.posts.forEach(function (p) {
        if (p && p.media && p.media.kind === "video") { p.media.dataUrl = ""; if (!p.media.videoUrl || p.media.videoUrl.indexOf("https://") !== 0) p.media.videoUrl = ""; }
      });
    }
    if (Array.isArray(clone.stories)) {
      clone.stories.forEach(function (s) {
        if (s && s.mediaKind === "video" && (!s.videoUrl || s.videoUrl.indexOf("https://") !== 0)) s.videoUrl = "";
      });
    }
    return clone;
  }

  function notifyHostPhoto(photoUrl) {
    if (!photoUrl) return;
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({
          source: "sousa-sphere-preview",
          type: "user-photo-updated",
          payload: { photoUrl: photoUrl }
        }, window.location.origin);
      }
    } catch (_e) { /* noop */ }
  }

  function refreshAllUi(api) {
    if (!api) return;
    if (typeof api.syncProfileUi === "function") api.syncProfileUi();
    if (typeof api.renderFeed === "function") api.renderFeed();
    if (typeof api.renderStories === "function") api.renderStories();
    if (typeof api.renderRightWidgets === "function") api.renderRightWidgets();
    if (typeof api.renderMessenger === "function") api.renderMessenger();
    if (window.SousaProfileEditor && typeof window.SousaProfileEditor.syncBioAndIdentity === "function") {
      window.SousaProfileEditor.syncBioAndIdentity();
    }
    document.dispatchEvent(new CustomEvent("sousa:profile-updated"));
    document.dispatchEvent(new CustomEvent("sousa:cover-updated"));
    document.dispatchEvent(new CustomEvent("sousa:sync-applied", { detail: { revision: lastRevision } }));
  }

  function applyRemoteEnvelope(data, announce) {
    var api = getApi();
    if (!api || !api.state || !data) return false;
    var remoteRev = Number(data.revision || 0);
    var localPhoto = getBestLocalPhoto(api);
    var remotePhoto = normalizePhoto(
      (data.profile && data.profile.photoUrl) ||
      (data.state && data.state.activeUser && data.state.activeUser.photoDataUrl) ||
      ""
    );

    // If this device has a real photo while server has none yet, preserve & push up!
    var needBackfillPush = Boolean(localPhoto && !remotePhoto);
    if (remoteRev && remoteRev < lastRevision && !remotePhoto) return false;

    applyingRemote = true;
    try {
      var chosenPhoto = remotePhoto || localPhoto || OFFICIAL_AVATAR;
      if (data.state && typeof data.state === "object" && data.state.activeUser) {
        var rs = data.state;
        var mergedUser = Object.assign({}, api.state.activeUser, rs.activeUser);
        mergedUser.photoDataUrl = chosenPhoto;
        if (data.profile && typeof data.profile.coverUrl === "string" && data.profile.coverUrl) {
          mergedUser.coverDataUrl = normalizePhoto(data.profile.coverUrl) || mergedUser.coverDataUrl;
        }
        api.state.activeUser = mergedUser;
        if (Array.isArray(rs.posts) && rs.posts.length) api.state.posts = rs.posts;
        if (Array.isArray(rs.stories) && rs.stories.length) api.state.stories = rs.stories;
        if (Array.isArray(rs.messengerThreads) && rs.messengerThreads.length) api.state.messengerThreads = rs.messengerThreads;
        if (Array.isArray(rs.messages) && rs.messages.length) api.state.messages = rs.messages;
        if (rs.following && typeof rs.following === "object") api.state.following = rs.following;
        if (Array.isArray(rs.notifications)) api.state.notifications = rs.notifications;
        if (typeof rs.heroLikes === "number") api.state.heroLikes = rs.heroLikes;
        if (typeof rs.heroLiked === "boolean") api.state.heroLiked = rs.heroLiked;
        if (Array.isArray(rs.savedPostIds)) api.state.savedPostIds = rs.savedPostIds;
      } else if (data.profile && typeof data.profile === "object") {
        var pr = data.profile;
        api.state.activeUser.photoDataUrl = chosenPhoto;
        if (pr.name) { api.state.activeUser.name = pr.name; api.state.activeUser.fullName = pr.name; }
        if (pr.username) api.state.activeUser.username = pr.username;
        if (typeof pr.bio === "string" && pr.bio) api.state.activeUser.bio = pr.bio;
        if (pr.city) api.state.activeUser.city = pr.city;
        if (typeof pr.website === "string") api.state.activeUser.website = pr.website;
        if (pr.profileMode) api.state.activeUser.profileMode = pr.profileMode;
        if (pr.accountKind) api.state.activeUser.accountKind = pr.accountKind;
        if (typeof pr.coverUrl === "string" && pr.coverUrl) api.state.activeUser.coverDataUrl = pr.coverUrl;
      }

      api.state.activeUser.photoDataUrl = chosenPhoto;
      try {
        if (chosenPhoto) {
          window.localStorage.setItem("sousa_sphere_avatar_v1", chosenPhoto);
          window.localStorage.setItem("sousa_ia_chat_avatar_v1", chosenPhoto);
        }
        if (data.extras && typeof data.extras === "object") {
          Object.keys(data.extras).forEach(function (k) {
            if (EXTRA_KEYS.indexOf(k) !== -1 && typeof data.extras[k] === "string" && !BLOCKED_AVATAR_RE.test(data.extras[k])) {
              if ((k === "sousa_sphere_avatar_v1" || k === "sousa_ia_chat_avatar_v1") && !data.extras[k]) return;
              window.localStorage.setItem(k, data.extras[k]);
            }
          });
        }
        window.localStorage.setItem("sousa_sphere_ssot_state_v2", JSON.stringify(buildCleanStateClone(api.state)));
      } catch (_e) { /* noop */ }

      if (remoteRev > lastRevision) lastRevision = remoteRev;
      if (chosenPhoto) notifyHostPhoto(chosenPhoto);
      refreshAllUi(api);
      if (announce && typeof api.showToast === "function") {
        api.showToast("Agente Sincronizador: tudo espelhado (rev. " + lastRevision + ")!");
      }
    } finally {
      applyingRemote = false;
    }

    if (needBackfillPush) {
      pushNow(false);
    }
    return true;
  }

  function pullNow(announce) {
    return window.fetch(apiUrl("/api/sync-agent/state"), { cache: "no-store" })
      .then(function (res) { return res.ok ? res.json() : null; })
      .then(function (data) {
        if (!data || !data.ok) return false;
        return applyRemoteEnvelope(data, Boolean(announce));
      })
      .catch(function () { return false; });
  }

  function pushNow(announce) {
    var api = getApi();
    if (!api || !api.state || applyingRemote) return Promise.resolve(false);
    var cleanState = buildCleanStateClone(api.state);
    var bestPhoto = getBestLocalPhoto(api);
    if (cleanState.activeUser && bestPhoto) cleanState.activeUser.photoDataUrl = bestPhoto;
    var payload = {
      deviceId: deviceId,
      photoUrl: bestPhoto,
      state: cleanState,
      extras: collectExtras()
    };
    return window.fetch(apiUrl("/api/sync-agent/state"), {
      method: "POST",
      headers: HDR,
      body: JSON.stringify(payload)
    })
      .then(function (res) { return res.ok ? res.json() : null; })
      .then(function (data) {
        if (data && data.ok && typeof data.revision === "number") {
          lastRevision = Math.max(lastRevision, data.revision);
          if (announce && typeof api.showToast === "function") {
            api.showToast("Espelhado em todos os equipamentos (rev. " + lastRevision + ")!");
          }
          return true;
        }
        return false;
      })
      .catch(function () { return false; });
  }

  function schedulePush() {
    if (applyingRemote) return;
    if (pushTimer) window.clearTimeout(pushTimer);
    pushTimer = window.setTimeout(function () {
      pushTimer = null;
      pushNow(false);
    }, 300);
  }

  function connectLiveStream() {
    var url = apiUrl("/api/sync-agent/stream");
    if (!/^https?:/i.test(url) || typeof window.EventSource !== "function") return;
    try {
      if (eventSource) eventSource.close();
      eventSource = new window.EventSource(url);
      eventSource.addEventListener("sync-update", function (ev) {
        try {
          var info = JSON.parse(ev.data || "{}");
          if (info.deviceId === deviceId) return;
          if (!info.revision || info.revision > lastRevision) pullNow(false);
        } catch (_e) { /* noop */ }
      });
      eventSource.onerror = function () {
        if (eventSource) { eventSource.close(); eventSource = null; }
        window.setTimeout(connectLiveStream, 8000);
      };
    } catch (_e) { /* noop */ }
  }

  function hookPersistence() {
    var api = getApi();
    if (!api || syncHooked) return;
    syncHooked = true;
    if (typeof api.persistState === "function") {
      var origPersist = api.persistState;
      api.persistState = function () {
        var res = origPersist.apply(this, arguments);
        schedulePush();
        return res;
      };
    }
    try {
      var origSetItem = Storage.prototype.setItem;
      Storage.prototype.setItem = function (k, v) {
        origSetItem.call(this, k, v);
        try {
          if (!applyingRemote && this === window.localStorage && EXTRA_KEYS.indexOf(String(k)) !== -1) schedulePush();
        } catch (_stErr) { /* noop */ }
      };
    } catch (_e) { /* noop */ }

    window.addEventListener("message", function (ev) {
      var d = ev && ev.data;
      if (!d || d.source !== "sousa-sphere-host") return;
      if (d.type === "sync-agent-remote-update") pullNow(false);
    });
    document.addEventListener("sousa:profile-updated", schedulePush);
    document.addEventListener("sousa:cover-updated", schedulePush);
    window.addEventListener("storage", function (ev) {
      if (ev && ev.key && /^sousa_(?:sphere|ia)_/i.test(ev.key)) pullNow(false);
    });
    document.addEventListener("visibilitychange", function () {
      if (!document.hidden) pullNow(false);
    });
    var btn = document.getElementById("btnSyncAgentNow");
    if (btn) {
      btn.addEventListener("click", function () {
        pushNow(false).then(function () { return pullNow(true); });
      });
    }
  }

  function bootSyncAgent() {
    try { hookPersistence(); } catch (_e) {}
    window.SousaSyncAgent = {
      pullNow: pullNow,
      pushNow: pushNow,
      getStatus: function () { return { active: true, deviceId: deviceId, revision: lastRevision }; }
    };
    window.setTimeout(function () {
      try { pullNow(false); } catch (_e) {}
      try { connectLiveStream(); } catch (_e) {}
    }, 0);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bootSyncAgent);
  else bootSyncAgent();
})();
