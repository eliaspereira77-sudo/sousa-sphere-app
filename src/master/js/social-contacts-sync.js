(function () {
  "use strict";

  var SYNC_KEY = "sousa_sphere_social_contacts_v1";
  var ORDER = ["whatsapp", "facebook", "tiktok", "kwai"];
  var activePlatform = "whatsapp";
  var PLATFORMS = {
    whatsapp: { label: "WhatsApp", title: "Sincronizar contatos do WhatsApp", accept: ".vcf,.csv,.txt", placeholder: "Seu WhatsApp (ex.: +55 99 99999-0000)", help: "WhatsApp: importe apenas contatos do seu WhatsApp pela agenda do aparelho (Android), arquivo .vcf/.csv/.txt ou colando nomes e telefones abaixo.", paste: "Maria Silva - +55 99 99123-4567\nJoão Pará - (91) 98888-1122" },
    facebook: { label: "Facebook", title: "Sincronizar contatos do Facebook", accept: ".json,.csv,.txt", placeholder: "Seu perfil do Facebook (ex.: facebook.com/elias.sousa)", help: "Facebook: importe apenas sua lista do Facebook (friends.json da Meta, .csv/.txt) ou cole os nomes e links de amigos do Facebook.", paste: "facebook.com/ana.itinga, Carlos Dom Eliseu, @loja_para" },
    tiktok: { label: "TikTok", title: "Sincronizar contatos do TikTok", accept: ".json,.csv,.txt", placeholder: "Seu @ no TikTok (ex.: @elias.sousa)", help: "TikTok: importe apenas sua lista do TikTok (user_data_tiktok.json / Following.txt) ou cole os @perfis que você acompanha no TikTok.", paste: "@amigo_itinga, @criador_pa, @loja_eliseu" },
    kwai: { label: "Kwai", title: "Sincronizar contatos do Kwai", accept: ".json,.csv,.txt", placeholder: "Seu @ no Kwai (ex.: @elias.kwai)", help: "Kwai: importe apenas sua lista exportada do Kwai (.json, .csv ou .txt) ou cole os @perfis/IDs do Kwai.", paste: "@kwai_parceiro, @criador_domeliseu" }
  };

  function getApi() { return window.SousaSphereAPI || null; }
  function clearNode(n) { while (n && n.firstChild) n.removeChild(n.firstChild); }
  function mk(tag, cls, txt) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (txt !== undefined) node.textContent = txt;
    return node;
  }
  function emptyMap(val) {
    return { whatsapp: Array.isArray(val) ? [] : val, facebook: Array.isArray(val) ? [] : val, tiktok: Array.isArray(val) ? [] : val, kwai: Array.isArray(val) ? [] : val };
  }
  function defaultStore() {
    return { linkedHandles: emptyMap(""), consentByPlatform: emptyMap(""), contactsByPlatform: emptyMap([]) };
  }
  function loadSyncStore() {
    try {
      var p = JSON.parse(window.localStorage.getItem(SYNC_KEY) || "null");
      if (!p || typeof p !== "object") return defaultStore();
      var buckets = emptyMap([]);
      if (p.contactsByPlatform && typeof p.contactsByPlatform === "object") {
        ORDER.forEach(function (k) { buckets[k] = Array.isArray(p.contactsByPlatform[k]) ? p.contactsByPlatform[k] : []; });
      } else if (Array.isArray(p.contacts)) {
        p.contacts.forEach(function (c) { buckets[ORDER.indexOf(c && c.platform) !== -1 ? c.platform : "whatsapp"].push(c); });
      }
      var consents = Object.assign(emptyMap(""), p.consentByPlatform || {});
      if (p.consentAt) ORDER.forEach(function (k) { if (!consents[k] && buckets[k].length > 0) consents[k] = p.consentAt; });
      return { linkedHandles: Object.assign(emptyMap(""), p.linkedHandles || {}), consentByPlatform: consents, contactsByPlatform: buckets };
    } catch (_e) { return defaultStore(); }
  }
  function saveSyncStore(s) { try { window.localStorage.setItem(SYNC_KEY, JSON.stringify(s)); } catch (_e) {} }
  var store = loadSyncStore();

  function cleanHandle(raw) {
    var c = String(raw || "").trim().replace(/^https?:\/\/(?:www\.|m\.)?[^/]+\//i, "").replace(/^@+/, "");
    c = (c.split(/[/?#,\s;]+/)[0] || "").replace(/[^a-zA-Z0-9._-]/g, "");
    return c.length >= 2 ? "@" + c.slice(0, 36) : "";
  }
  function cleanPhone(raw) { var d = String(raw || "").replace(/\D/g, ""); return d.length >= 8 && d.length <= 15 ? d : ""; }
  function cleanName(raw) { return String(raw || "").replace(/<[^>]*>/g, "").replace(/[\r\n\t]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 56); }

  function extractContacts(platform, text) {
    var found = [], seen = {};
    function pushItem(label, phone) {
      var lbl = (platform === "whatsapp" || platform === "facebook") ? (cleanName(label) || (phone ? "+" + phone : "")) : cleanHandle(label);
      if (!lbl || lbl.length < 2) return;
      var key = (phone || lbl).toLowerCase();
      if (!seen[key]) { seen[key] = true; found.push({ handle: lbl, phone: phone || "" }); }
    }
    if (/BEGIN:VCARD/i.test(text)) {
      String(text || "").split(/BEGIN:VCARD/i).forEach(function (card) {
        if (!/END:VCARD/i.test(card)) return;
        var fn = card.match(/^FN(?:;[^:]*)?:(.+)$/im), tel = card.match(/^TEL(?:;[^:]*)?:(.+)$/im);
        pushItem(fn ? fn[1] : "", tel ? cleanPhone(tel[1]) : "");
      });
      return found.slice(0, 150);
    }
    try {
      (function walk(node) {
        if (!node) return;
        if (Array.isArray(node)) { node.forEach(walk); }
        else if (typeof node === "object") {
          var ph = cleanPhone(node.phone || node.tel || node.telefone || node.whatsapp || "");
          ["UserName", "username", "handle", "uniqueId", "kwaiId", "user_name", "name", "full_name", "displayName"].forEach(function (k) {
            if (typeof node[k] === "string") pushItem(node[k], ph);
          });
          if (ph && !node.name && !node.username) pushItem("+" + ph, ph);
          Object.keys(node).forEach(function (k) { walk(node[k]); });
        }
      })(JSON.parse(text));
    } catch (_notJson) {
      String(text || "").split(/[\r\n;]+/).forEach(function (line) {
        line.split(",").forEach(function (part) {
          var t = part.trim();
          if (!t || /^(date|data|timestamp|link)$/i.test(t)) return;
          if (platform === "whatsapp") {
            var p = cleanPhone(t);
            pushItem(cleanName(t.replace(/\+?\d[\d\s().-]{6,}\d/g, "").replace(/[-–:|]+/g, " ")) || (p ? "+" + p : ""), p);
          } else if (platform === "facebook") {
            var fb = t.match(/facebook\.com\/(?:profile\.php\?id=)?([a-zA-Z0-9._-]{2,40})/i);
            pushItem(fb ? "@" + fb[1] : t, "");
          } else {
            var m = t.match(/(?:username|user|perfil|kwai|tiktok)\s*[:=]\s*@?([a-zA-Z0-9._-]{2,36})/i);
            if (m) pushItem(m[1], "");
            else if (/^@?[a-zA-Z0-9._-]{2,36}$/.test(t) && !/^http/i.test(t)) pushItem(t, "");
          }
        });
      });
    }
    return found.slice(0, 150);
  }

  function addImportedContacts(platform, items) {
    var bucket = store.contactsByPlatform[platform] || [], added = 0;
    items.forEach(function (it) {
      var id = platform + ":" + (it.phone || it.handle).toLowerCase();
      if (!bucket.some(function (c) { return c.id === id; })) {
        bucket.unshift({ id: id, handle: it.handle, phone: it.phone || "", platform: platform, following: false, invited: false, importedAt: new Date().toISOString() });
        added++;
      }
    });
    store.contactsByPlatform[platform] = bucket;
    saveSyncStore(store);
    renderSyncList();
    renderSyncedWidgetSection();
    return added;
  }

  function setPlatform(plat) {
    activePlatform = PLATFORMS[plat] ? plat : "whatsapp";
    var cfg = PLATFORMS[activePlatform];
    var titleEl = document.getElementById("socialSyncModalTitle");
    if (titleEl) titleEl.textContent = cfg.title;
    document.querySelectorAll(".sc-plat-tab[data-sync-plat]").forEach(function (btn) {
      var key = btn.getAttribute("data-sync-plat"), act = key === activePlatform;
      btn.classList.toggle("is-active", act);
      btn.setAttribute("aria-selected", String(act));
      btn.textContent = (PLATFORMS[key] ? PLATFORMS[key].label : key) + " (" + (store.contactsByPlatform[key] || []).length + ")";
    });
    var setVal = function (id, prop, v) { var e = document.getElementById(id); if (e) e[prop] = v; };
    setVal("syncOwnHandleInput", "value", store.linkedHandles[activePlatform] || "");
    setVal("syncOwnHandleInput", "placeholder", cfg.placeholder);
    setVal("syncPlatformHelp", "textContent", cfg.help);
    setVal("syncLgpdConsentLabel", "textContent", "Autorizo a leitura local apenas dos contatos do " + cfg.label + " selecionados aqui, para encontrar conexões e gerar convites na SOUSA Sphere (LGPD, sem misturar redes e sem SMS).");
    setVal("syncLgpdConsentCheck", "checked", Boolean(store.consentByPlatform[activePlatform]));
    setVal("syncBatchTextarea", "placeholder", cfg.paste);
    setVal("btnImportPastedHandles", "textContent", cfg.title);
    setVal("btnClearPlatformContacts", "textContent", "Limpar lista do " + cfg.label);
    var fileInp = document.getElementById("syncExportFileInput");
    if (fileInp) fileInp.setAttribute("accept", cfg.accept);
    var btnDev = document.getElementById("btnPickDeviceContacts");
    if (btnDev) btnDev.style.display = activePlatform === "whatsapp" ? "inline-flex" : "none";
    renderSyncList();
  }

  function makeFollowBtn(contact) {
    var btn = mk("button", "sc-follow-btn" + (contact.following ? " is-following" : ""), contact.following ? "Seguindo" : "+ Seguir");
    btn.type = "button";
    btn.addEventListener("click", function () {
      contact.following = !contact.following;
      saveSyncStore(store);
      renderSyncList();
      renderSyncedWidgetSection();
    });
    return btn;
  }

  function renderSyncList() {
    var api = getApi(), box = document.getElementById("syncContactsList");
    if (!box) return;
    clearNode(box);
    var cfg = PLATFORMS[activePlatform] || PLATFORMS.whatsapp, list = store.contactsByPlatform[activePlatform] || [];
    var countEl = document.getElementById("syncContactsCount");
    if (countEl) countEl.textContent = list.length + " contato(s) sincronizado(s) exclusivamente do " + cfg.label;
    if (list.length === 0) {
      var empty = mk("div", "sc-stat-box", "Nenhum contato do " + cfg.label + " sincronizado ainda. Use a importação acima.");
      empty.style.fontSize = "0.78rem";
      box.appendChild(empty);
      return;
    }
    list.forEach(function (contact) {
      var row = mk("div", "sc-sync-contact-row"), left = mk("div"), actions = mk("div");
      left.appendChild(mk("div", "sc-widget-name", contact.handle));
      left.appendChild(mk("div", "sc-sync-source-lbl", cfg.label + (contact.phone ? " · +" + contact.phone : "") + (contact.invited ? " · Convite pronto" : " · Separado por rede")));
      actions.style.cssText = "display:flex;gap:6px;align-items:center;";
      actions.appendChild(makeFollowBtn(contact));
      if (activePlatform === "whatsapp") {
        var wa = mk("a", "sc-btn-secondary", "Convidar no WhatsApp");
        var txt = encodeURIComponent("Oi " + contact.handle + "! Estou na SOUSA Sphere (Itinga do Pará - PA): https://sousasphere.com");
        wa.style.cssText = "height:26px;font-size:0.71rem;display:inline-flex;align-items:center;text-decoration:none;";
        wa.href = contact.phone ? "https://wa.me/" + contact.phone + "?text=" + txt : "https://wa.me/?text=" + txt;
        wa.target = "_blank";
        wa.rel = "noopener noreferrer";
        wa.addEventListener("click", function () {
          contact.invited = true;
          saveSyncStore(store);
          if (api) api.showToast("Abrindo convite no WhatsApp para " + contact.handle + ".");
        });
        actions.appendChild(wa);
      } else {
        var inv = mk("button", "sc-btn-secondary", "Convidar (" + cfg.label + ")");
        inv.type = "button";
        inv.style.cssText = "height:26px;font-size:0.71rem;";
        inv.addEventListener("click", function () {
          var msg = "Oi " + contact.handle + "! Te convidei do " + cfg.label + " para a SOUSA Sphere: https://sousasphere.com";
          if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(msg).catch(function () {});
          contact.invited = true;
          saveSyncStore(store);
          renderSyncList();
          if (api) api.showToast("Convite do " + cfg.label + " para " + contact.handle + " copiado!");
        });
        actions.appendChild(inv);
      }
      row.appendChild(left);
      row.appendChild(actions);
      box.appendChild(row);
    });
  }

  function renderSyncedWidgetSection() {
    var box = document.getElementById("rightSyncedContactsList"), badge = document.getElementById("rightSyncedCount");
    var total = ORDER.reduce(function (s, k) { return s + (store.contactsByPlatform[k] || []).length; }, 0);
    if (badge) badge.textContent = total > 0 ? total + " total" : "Separado por rede";
    if (!box) return;
    clearNode(box);
    ORDER.forEach(function (plat) {
      var cfg = PLATFORMS[plat], list = store.contactsByPlatform[plat] || [], blk = mk("li", "sc-sync-net-block"), head = mk("div", "sc-sync-net-head");
      head.appendChild(mk("span", "sc-sync-net-title", cfg.label));
      head.appendChild(mk("span", "sc-sync-net-count", list.length + (list.length === 1 ? " contato" : " contatos")));
      blk.appendChild(head);
      list.slice(0, 2).forEach(function (c) {
        var r = mk("div", "sc-widget-row"), info = mk("div", "sc-widget-info"), nm = mk("div", "sc-widget-name", c.handle);
        r.style.padding = "2px 0";
        nm.style.fontSize = "0.75rem";
        info.appendChild(nm);
        r.appendChild(info);
        r.appendChild(makeFollowBtn(c));
        blk.appendChild(r);
      });
      var cta = mk("button", "sc-sync-net-cta", cfg.title);
      cta.type = "button";
      cta.setAttribute("data-open-sync", plat);
      blk.appendChild(cta);
      box.appendChild(blk);
    });
  }

  function openSyncModal(plat) {
    var m = document.getElementById("socialSyncModal");
    if (!m) return;
    setPlatform(plat || "whatsapp");
    m.classList.add("is-open");
  }
  function closeSyncModal() { var m = document.getElementById("socialSyncModal"); if (m) m.classList.remove("is-open"); }
  function clearSyncedContacts(plat) {
    if (plat && PLATFORMS[plat]) {
      store.contactsByPlatform[plat] = [];
      store.consentByPlatform[plat] = "";
      saveSyncStore(store);
      if (activePlatform === plat) setPlatform(plat);
    } else {
      store = defaultStore();
      try { window.localStorage.removeItem(SYNC_KEY); } catch (_e) {}
      renderSyncList();
    }
    renderSyncedWidgetSection();
  }
  function requireLgpd(api) {
    var cb = document.getElementById("syncLgpdConsentCheck");
    if (cb && cb.checked) {
      store.consentByPlatform[activePlatform] = new Date().toISOString();
      saveSyncStore(store);
      return true;
    }
    if (api) api.showToast("Marque o consentimento LGPD para sincronizar contatos do " + PLATFORMS[activePlatform].label + ".");
    return false;
  }

  function initSocialContactsSync() {
    var api = getApi(), on = function (id, ev, fn) { var e = document.getElementById(id); if (e) e.addEventListener(ev, fn); };
    renderSyncedWidgetSection();
    document.addEventListener("click", function (ev) {
      var trg = ev.target && ev.target.closest ? ev.target.closest("[data-open-sync]") : null;
      if (!trg) return;
      var onb = document.getElementById("onboardingModal");
      if (onb && onb.classList.contains("is-open")) onb.classList.remove("is-open");
      openSyncModal(trg.getAttribute("data-open-sync") || "whatsapp");
    });
    on("btnCloseSocialSync", "click", closeSyncModal);
    document.querySelectorAll(".sc-plat-tab[data-sync-plat]").forEach(function (btn) {
      btn.addEventListener("click", function () { setPlatform(btn.getAttribute("data-sync-plat") || "whatsapp"); });
    });
    on("syncLgpdConsentCheck", "change", function (ev) {
      store.consentByPlatform[activePlatform] = ev.target.checked ? new Date().toISOString() : "";
      saveSyncStore(store);
    });
    on("btnClearPlatformContacts", "click", function () {
      clearSyncedContacts(activePlatform);
      if (api) api.showToast("Lista de contatos do " + PLATFORMS[activePlatform].label + " removida.");
    });
    on("btnSaveOwnSocialHandle", "click", function () {
      var inp = document.getElementById("syncOwnHandleInput"), raw = inp ? inp.value.trim() : "";
      var cleaned = activePlatform === "whatsapp" ? (cleanPhone(raw) ? "+" + cleanPhone(raw) : cleanName(raw)) : (activePlatform === "facebook" ? cleanName(raw) : cleanHandle(raw));
      if (!cleaned || cleaned.length < 2) { if (api) api.showToast("Digite um contato válido."); return; }
      store.linkedHandles[activePlatform] = cleaned;
      saveSyncStore(store);
      if (inp) inp.value = cleaned;
      if (api) api.showToast("Conta " + PLATFORMS[activePlatform].label + " (" + cleaned + ") vinculada!");
    });
    on("btnPickDeviceContacts", "click", function () {
      if (!requireLgpd(api)) return;
      if (navigator.contacts && typeof navigator.contacts.select === "function") {
        navigator.contacts.select(["name", "tel"], { multiple: true }).then(function (picked) {
          var items = (picked || []).map(function (e) {
            var nm = Array.isArray(e.name) ? cleanName(e.name[0]) : "", ph = Array.isArray(e.tel) ? cleanPhone(e.tel[0]) : "";
            return { handle: nm || (ph ? "+" + ph : ""), phone: ph };
          }).filter(function (i) { return i.handle; });
          if (api) api.showToast(addImportedContacts("whatsapp", items) + " contato(s) do WhatsApp sincronizado(s)!");
        }).catch(function () { if (api) api.showToast("Seleção cancelada. Você pode importar um arquivo .vcf."); });
      } else if (api) api.showToast("Agenda nativa disponível no Android Chrome. Neste navegador, importe .vcf ou cole abaixo.");
    });
    var fileInp = document.getElementById("syncExportFileInput");
    on("btnPickSyncExportFile", "click", function () { if (requireLgpd(api) && fileInp) fileInp.click(); });
    on("syncExportFileInput", "change", function () {
      var f = fileInp && fileInp.files && fileInp.files[0];
      if (!f) return;
      var reader = new FileReader();
      reader.onload = function () {
        var added = addImportedContacts(activePlatform, extractContacts(activePlatform, String(reader.result || "")));
        setPlatform(activePlatform);
        if (api) api.showToast(added > 0 ? added + " contato(s) do " + PLATFORMS[activePlatform].label + " sincronizado(s)!" : "Nenhum novo contato encontrado.");
      };
      reader.readAsText(f, "utf-8");
      fileInp.value = "";
    });
    on("btnImportPastedHandles", "click", function () {
      if (!requireLgpd(api)) return;
      var area = document.getElementById("syncBatchTextarea"), items = extractContacts(activePlatform, area ? area.value : "");
      if (items.length === 0) { if (api) api.showToast("Cole pelo menos um contato do " + PLATFORMS[activePlatform].label + "."); return; }
      var added = addImportedContacts(activePlatform, items);
      if (area) area.value = "";
      setPlatform(activePlatform);
      if (api) api.showToast(added + " contato(s) do " + PLATFORMS[activePlatform].label + " adicionado(s)!");
    });
    on("btnCopySocialInviteLink", "click", function () {
      var txt = "Venha para a SOUSA Sphere (Itinga do Pará - PA): https://sousasphere.com/?ref=" + activePlatform;
      if (navigator.share) navigator.share({ title: "SOUSA Sphere", text: txt, url: "https://sousasphere.com" }).catch(function () {});
      else if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).catch(function () {});
      if (api) api.showToast("Link de convite para " + PLATFORMS[activePlatform].label + " copiado!");
    });
    window.SousaContactsSync = { openModal: openSyncModal, closeModal: closeSyncModal, clearSyncedContacts: clearSyncedContacts };
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initSocialContactsSync);
  else initSocialContactsSync();
})();
