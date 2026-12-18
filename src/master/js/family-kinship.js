(function () {
  "use strict";

  var KINSHIP_KEY = "sousa_sphere_kinship_v1";
  var RELATIONS = [
    ["Pai", "Filho(a)"], ["Mãe", "Filho(a)"], ["Filho(a)", "Pai / Mãe"], ["Irmão(ã)", "Irmão(ã)"],
    ["Cônjuge / Esposo(a)", "Cônjuge / Esposo(a)"], ["Avô / Avó", "Neto(a)"], ["Neto(a)", "Avô / Avó"],
    ["Tio(a)", "Sobrinho(a)"], ["Sobrinho(a)", "Tio(a)"], ["Primo(a)", "Primo(a)"],
    ["Padrinho / Madrinha", "Afilhado(a)"], ["Afilhado(a)", "Padrinho / Madrinha"],
    ["Cunhado(a)", "Cunhado(a)"], ["Sogro(a)", "Genro / Nora"], ["Genro / Nora", "Sogro(a)"], ["Outro Familiar", "Familiar"]
  ];

  function getApi() { return window.SousaSphereAPI || null; }
  function clearNode(n) { while (n && n.firstChild) n.removeChild(n.firstChild); }
  function mk(tag, cls, txt) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    if (txt !== undefined) el.textContent = txt;
    return el;
  }
  function clean(s, max) { return String(s || "").replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim().slice(0, max || 80); }
  function getReciprocal(rel) {
    for (var i = 0; i < RELATIONS.length; i++) if (RELATIONS[i][0] === rel) return RELATIONS[i][1];
    return "Familiar";
  }
  function loadKinships() {
    try { var a = JSON.parse(window.localStorage.getItem(KINSHIP_KEY) || "null"); return Array.isArray(a) ? a : []; }
    catch (_e) { return []; }
  }
  function saveKinships(list) { try { window.localStorage.setItem(KINSHIP_KEY, JSON.stringify(list)); } catch (_e) {} }

  function populateRelationSelect(sel) {
    if (!sel || sel.options.length > 0) return;
    RELATIONS.forEach(function (r) {
      var opt = document.createElement("option");
      opt.value = r[0];
      opt.textContent = r[0] + " (vínculo: " + r[1] + ")";
      sel.appendChild(opt);
    });
  }

  function collectMemberSuggestions() {
    var seen = {}, list = [];
    function push(name, handle, city) {
      var nm = clean(name, 60);
      if (!nm || seen[nm.toLowerCase()]) return;
      seen[nm.toLowerCase()] = true;
      list.push({ name: nm, handle: clean(handle, 40), city: clean(city || "Itinga do Pará - PA", 60) });
    }
    push("Elias Pereira de Sousa", "@eliassousa", "Itinga do Pará - PA");
    try {
      var sync = JSON.parse(window.localStorage.getItem("sousa_sphere_social_contacts_v1") || "null");
      var buckets = (sync && sync.contactsByPlatform) || {};
      ["whatsapp", "facebook", "tiktok", "kwai"].forEach(function (k) {
        (buckets[k] || []).slice(0, 4).forEach(function (c) { push(c.handle, c.handle, "Contato " + k); });
      });
    } catch (_e) {}
    return list;
  }

  function addKinship(data) {
    var api = getApi(), targetName = clean(data.targetName, 70);
    if (targetName.length < 2) { if (api) api.showToast("Informe o nome ou @usuário do familiar."); return false; }
    var relation = clean(data.relation, 40) || "Primo(a)";
    var list = loadKinships();
    var item = {
      id: "kin-" + Date.now() + "-" + Math.random().toString(16).slice(2, 6),
      targetName: targetName,
      targetHandle: clean(data.targetHandle, 40),
      relation: relation,
      reciprocal: getReciprocal(relation),
      visibility: data.visibility === "family" ? "family" : "public",
      note: clean(data.note, 120),
      status: "confirmed",
      createdAt: new Date().toISOString()
    };
    list.unshift(item);
    saveKinships(list);
    renderAll();
    if (api) {
      api.showToast("Parentesco salvo: " + targetName + " (" + relation + ").");
      if (api.state && Array.isArray(api.state.notifications)) {
        api.state.notifications.unshift({
          title: "Vínculo de parentesco adicionado",
          detail: targetName + " vinculado como " + relation + " (" + (item.visibility === "public" ? "Público" : "Família") + ").",
          time: "Agora"
        });
        api.persistState();
        api.renderMessagesAndNotifs();
      }
    }
    return true;
  }

  function renderQuickPicks(container, onPick) {
    if (!container) return;
    clearNode(container);
    collectMemberSuggestions().slice(0, 6).forEach(function (p) {
      var b = mk("button", "sc-btn-secondary", p.name);
      b.type = "button";
      b.style.cssText = "height:26px;font-size:0.72rem;";
      b.addEventListener("click", function () { onPick(p); });
      container.appendChild(b);
    });
  }

  function openKinshipModal(presetName, presetHandle) {
    var modal = document.getElementById("kinshipModal");
    if (!modal) return;
    populateRelationSelect(document.getElementById("kinModalRelationSelect"));
    var nameInp = document.getElementById("kinModalPersonInput"), noteInp = document.getElementById("kinModalNoteInput");
    if (nameInp) nameInp.value = presetName || "";
    if (noteInp) noteInp.value = "";
    renderQuickPicks(document.getElementById("kinModalQuickPicks"), function (p) { if (nameInp) nameInp.value = p.name; });
    modal.dataset.presetHandle = presetHandle || "";
    modal.classList.add("is-open");
  }
  function closeKinshipModal() { var m = document.getElementById("kinshipModal"); if (m) m.classList.remove("is-open"); }

  function openProfileFamilyTab() {
    var api = getApi();
    if (api) api.switchView("perfil");
    var tabBtn = document.querySelector('.sc-profile-tab-btn[data-profile-tab="profileTabFamily"]');
    if (tabBtn) tabBtn.click();
  }

  function renderProfileSummary(list) {
    var box = document.getElementById("profileKinshipSummary");
    if (!box) return;
    clearNode(box);
    box.appendChild(mk("span", "sc-kinship-summary-title", "Parentescos (" + list.length + "):"));
    var pub = list.filter(function (k) { return k.visibility === "public"; });
    if (pub.length === 0) {
      var addBtn = mk("button", "sc-btn-secondary", "+ Definir parentesco com usuários");
      addBtn.type = "button";
      addBtn.style.cssText = "height:26px;font-size:0.72rem;";
      addBtn.addEventListener("click", function () { openKinshipModal("", ""); });
      box.appendChild(addBtn);
      return;
    }
    pub.slice(0, 4).forEach(function (k) {
      var chip = mk("button", "sc-kinship-chip", k.relation + " · " + k.targetName);
      chip.type = "button";
      chip.addEventListener("click", openProfileFamilyTab);
      box.appendChild(chip);
    });
  }

  function renderProfileFamilyPanel(list) {
    var api = getApi(), panel = document.getElementById("profileTabFamily");
    if (!panel) return;
    clearNode(panel);

    var head = mk("div", "sc-kinship-panel-head"), hLeft = mk("div");
    hLeft.appendChild(mk("div", "sc-kinship-panel-title", "Família & Parentesco entre Usuários"));
    hLeft.appendChild(mk("div", "sc-kinship-panel-sub", "Conecte pais, filhos, irmãos, cônjuges, primos e familiares com reciprocidade transparente na SOUSA SPHERE."));
    var hBtn = mk("button", "sc-btn-gold", "+ Vincular Parente");
    hBtn.type = "button";
    hBtn.id = "btnOpenKinshipFromTab";
    hBtn.addEventListener("click", function () { openKinshipModal("", ""); });
    head.appendChild(hLeft);
    head.appendChild(hBtn);
    panel.appendChild(head);

    var form = mk("div", "sc-kinship-form-card");
    form.appendChild(mk("strong", "", "Adicionar parentesco rápido no Perfil"));
    var row = mk("div", "sc-fb-row-2"), row2 = mk("div", "sc-fb-row-2");
    var pInp = mk("input", "sc-input");
    pInp.id = "kinProfilePersonInput";
    pInp.type = "text";
    pInp.maxLength = 70;
    pInp.placeholder = "Nome ou @usuário do familiar";
    var relSel = mk("select", "sc-input");
    relSel.id = "kinProfileRelationSelect";
    populateRelationSelect(relSel);
    row.appendChild(pInp);
    row.appendChild(relSel);

    var visSel = mk("select", "sc-input");
    visSel.id = "kinProfileVisibilitySelect";
    [["public", "Visível no Perfil Público"], ["family", "Somente Família e Conexões"]].forEach(function (v) {
      var o = document.createElement("option");
      o.value = v[0];
      o.textContent = v[1];
      visSel.appendChild(o);
    });
    var noteInp = mk("input", "sc-input");
    noteInp.id = "kinProfileNoteInput";
    noteInp.type = "text";
    noteInp.maxLength = 120;
    noteInp.placeholder = "Observação opcional (ex.: Família em Itinga do Pará - PA)";
    row2.appendChild(visSel);
    row2.appendChild(noteInp);

    var picks = mk("div", "sc-kinship-quick-picks");
    renderQuickPicks(picks, function (p) { pInp.value = p.name; });
    var saveBtn = mk("button", "sc-btn-primary", "Salvar Parentesco");
    saveBtn.type = "button";
    saveBtn.id = "btnSaveKinshipProfile";
    saveBtn.addEventListener("click", function () {
      if (addKinship({ targetName: pInp.value, relation: relSel.value, visibility: visSel.value, note: noteInp.value })) {
        pInp.value = "";
        noteInp.value = "";
      }
    });
    form.appendChild(row);
    form.appendChild(row2);
    form.appendChild(picks);
    form.appendChild(saveBtn);
    panel.appendChild(form);

    var cards = mk("div", "sc-kinship-list");
    if (list.length === 0) {
      cards.appendChild(mk("div", "sc-stat-box", "Nenhum vínculo de parentesco cadastrado ainda. Adicione familiares acima para aparecerem no seu perfil."));
    } else {
      list.forEach(function (k) {
        var card = mk("div", "sc-kinship-card"), who = mk("div", "sc-kinship-card-who"), av = mk("span", "sc-avatar sc-avatar-sm"), info = mk("div");
        if (api) api.renderAvatarElement(av, "", k.targetName);
        info.appendChild(mk("div", "sc-kinship-name", k.targetName));
        info.appendChild(mk("div", "sc-kinship-meta", "Você é: " + k.reciprocal + (k.note ? " · " + k.note : "") + " · " + (k.visibility === "public" ? "Público" : "Restrito")));
        who.appendChild(av);
        who.appendChild(info);

        var act = mk("div", "sc-kinship-actions");
        act.appendChild(mk("span", "sc-kinship-rel-badge", k.relation));
        act.appendChild(mk("span", "sc-kinship-status " + (k.status === "confirmed" ? "is-ok" : "is-pending"), k.status === "confirmed" ? "Confirmado" : "Pendente"));
        var msgBtn = mk("button", "sc-btn-secondary", "Messenger");
        msgBtn.type = "button";
        msgBtn.style.height = "28px";
        msgBtn.addEventListener("click", function () {
          if (window.SousaMessengerPro && api) {
            api.switchView("mensagens");
            window.SousaMessengerPro.openOrCreateThread(k.targetName, k.relation + " · Família SOUSA SPHERE", "");
          }
        });
        var rmBtn = mk("button", "sc-btn-secondary", "Remover");
        rmBtn.type = "button";
        rmBtn.style.height = "28px";
        rmBtn.addEventListener("click", function () {
          saveKinships(loadKinships().filter(function (x) { return x.id !== k.id; }));
          renderAll();
          if (api) api.showToast("Parentesco com " + k.targetName + " removido.");
        });
        act.appendChild(msgBtn);
        act.appendChild(rmBtn);
        card.appendChild(who);
        card.appendChild(act);
        cards.appendChild(card);
      });
    }
    panel.appendChild(cards);
  }

  function renderRightWidget(list) {
    var api = getApi(), box = document.getElementById("rightKinshipList"), cnt = document.getElementById("rightKinshipCount");
    if (cnt) cnt.textContent = list.length > 0 ? String(list.length) + " vínculo(s)" : "Família";
    if (!box) return;
    clearNode(box);
    if (list.length === 0) {
      var li = mk("li", "sc-widget-row");
      li.appendChild(mk("div", "sc-widget-sub", "Vincule pais, irmãos, cônjuge ou primos."));
      box.appendChild(li);
    } else {
      list.slice(0, 4).forEach(function (k) {
        var li = mk("li", "sc-widget-row"), info = mk("div", "sc-widget-info"), av = mk("span", "sc-avatar sc-avatar-xs"), t = mk("div");
        if (api) api.renderAvatarElement(av, "", k.targetName);
        t.style.minWidth = "0";
        t.appendChild(mk("div", "sc-widget-name", k.targetName));
        t.appendChild(mk("div", "sc-widget-sub", k.relation));
        info.appendChild(av);
        info.appendChild(t);
        var b = mk("button", "sc-btn-secondary", "Ver");
        b.type = "button";
        b.style.cssText = "height:26px;font-size:0.7rem;";
        b.addEventListener("click", openProfileFamilyTab);
        li.appendChild(info);
        li.appendChild(b);
        box.appendChild(li);
      });
    }
    var cta = mk("button", "sc-sync-net-cta", "+ Definir Parentesco entre Usuários");
    cta.type = "button";
    cta.id = "btnRightOpenKinship";
    cta.addEventListener("click", function () { openKinshipModal("", ""); });
    box.appendChild(cta);
  }

  function renderAll() {
    var list = loadKinships();
    renderProfileSummary(list);
    renderProfileFamilyPanel(list);
    renderRightWidget(list);
  }

  function initFamilyKinship() {
    var on = function (id, ev, fn) { var e = document.getElementById(id); if (e) e.addEventListener(ev, fn); };
    populateRelationSelect(document.getElementById("kinModalRelationSelect"));
    on("btnCloseKinshipModal", "click", closeKinshipModal);
    on("btnCancelKinshipModal", "click", closeKinshipModal);
    on("kinshipModalForm", "submit", function (ev) {
      ev.preventDefault();
      var modal = document.getElementById("kinshipModal");
      var ok = addKinship({
        targetName: (document.getElementById("kinModalPersonInput") || {}).value,
        targetHandle: modal ? modal.dataset.presetHandle : "",
        relation: (document.getElementById("kinModalRelationSelect") || {}).value,
        visibility: (document.getElementById("kinModalVisibilitySelect") || {}).value,
        note: (document.getElementById("kinModalNoteInput") || {}).value
      });
      if (ok) closeKinshipModal();
    });
    document.addEventListener("sousa:profile-updated", renderAll);
    renderAll();
    window.SousaFamilyKinship = {
      openModal: openKinshipModal,
      render: renderAll,
      clearAll: function () { try { window.localStorage.removeItem(KINSHIP_KEY); } catch (_e) {} renderAll(); }
    };
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initFamilyKinship);
  else initFamilyKinship();
})();
