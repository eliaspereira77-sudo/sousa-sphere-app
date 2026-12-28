/* SOUSA SPHERE - Grupos da Comunidade (Fase2, 1 arquivo <=350). Perfil #1 preservado. */
(function () {
  "use strict";
  var GROUPS_KEY = "sousa_sphere_community_groups_v1";
  var seedGroups = [
    { id: "g-fundador", name: "SOUSA SPHERE - Fundador #001", city: "Itinga do Par\u00e1 - PA", kind: "Oficial", members: 1, joined: true, locked: true, desc: "Grupo oficial do Perfil #1." },
    { id: "g-itinga", name: "Itinga do Par\u00e1 - Comunidade", city: "Itinga do Par\u00e1 - PA", kind: "Regional", members: 128, joined: false, desc: "Moradores, avisos e conviv\u00eancia local." },
    { id: "g-empreendedores", name: "Empreendedores e AfiliadosPro", city: "Regional", kind: "Neg\u00f3cios", members: 86, joined: false, desc: "Com\u00e9rcio local, divulga\u00e7\u00e3o e parcerias." },
    { id: "g-saber", name: "Enciclop\u00e9dia Viva - @Saber", city: "Online", kind: "Conhecimento", members: 214, joined: false, desc: "Estudos, fontes verificadas e d\u00favidas." },
    { id: "g-familia", name: "Fam\u00edlia e Amigos", city: "Regional", kind: "Social", members: 57, joined: false, desc: "Encontros, anivers\u00e1rios e mem\u00f3rias." }
  ];
  function getApi() { return window.SousaSphereAPI || null; }
  function mk(tag, cls, text) { var el = document.createElement(tag); if (cls) el.className = cls; if (text != null) el.textContent = text; return el; }
  function loadGroups() {
    try { var v = JSON.parse(window.localStorage.getItem(GROUPS_KEY) || "null"); if (Array.isArray(v) && v.length) return v; } catch (_e) {}
    return seedGroups.map(function (g) { return Object.assign({}, g); });
  }
  var groupsList = loadGroups();
  function saveGroups() { try { window.localStorage.setItem(GROUPS_KEY, JSON.stringify(groupsList)); } catch (_e) {} }
  function normalizeText(v) { return String(v || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""); }
  function filterGroups(query, kind) {
    var q = normalizeText(query);
    return groupsList.filter(function (g) {
      if (kind && g.kind !== kind) return false;
      if (!q) return true;
      return normalizeText(g.name + " " + g.city + " " + g.kind + " " + g.desc).indexOf(q) >= 0;
    });
  }
  function findGroup(id) { return groupsList.filter(function (g) { return String(g.id) === String(id); })[0] || null; }
  function toggleJoin(id) {
    var g = findGroup(id); if (!g) return false;
    var api = getApi();
    if (g.locked && g.joined) { if (api && api.showToast) api.showToast("Grupo oficial do Perfil #1 preservado."); return true; }
    g.joined = !g.joined;
    g.members = Math.max(0, (Number(g.members) || 0) + (g.joined ? 1 : -1));
    saveGroups(); render();
    if (api && api.showToast) api.showToast(g.joined ? "Voc\u00ea entrou no grupo." : "Voc\u00ea saiu do grupo.");
    return g.joined;
  }
  function createGroup(input) {
    input = input || {}; var name = String(input.name || "").trim();
    if (!name) return null;
    var g = { id: "g-" + Date.now().toString(36), name: name.slice(0, 80),
      city: String(input.city || "Regional").slice(0, 60), kind: String(input.kind || "Social").slice(0, 30),
      members: 1, joined: true, desc: String(input.desc || "").slice(0, 180) };
    groupsList.unshift(g); saveGroups(); render(); return g;
  }
  function groupStats() {
    return { total: groupsList.length, joined: groupsList.filter(function (g) { return g.joined; }).length,
      members: groupsList.reduce(function (n, g) { return n + (Number(g.members) || 0); }, 0) };
  }
  function ensureMount() {
    var mount = document.getElementById("communityGroupsMount");
    if (mount) return mount;
    var view = document.getElementById("view-comunidades");
    if (!view) return null;
    mount = mk("section", "sc-groups"); mount.id = "communityGroupsMount";
    view.appendChild(mount); return mount;
  }
  function render(query) {
    var mount = ensureMount(); if (!mount) return;
    while (mount.firstChild) mount.removeChild(mount.firstChild);
    var head = mk("div", "sc-groups-head");
    head.appendChild(mk("h3", "", "Grupos da Comunidade"));
    var stats = groupStats();
    head.appendChild(mk("p", "", stats.joined + " de " + stats.total + " grupos \u00b7 " + stats.members.toLocaleString("pt-BR") + " membros"));
    var search = mk("input", "sc-groups-search");
    search.type = "search"; search.placeholder = "Buscar grupo, cidade ou tema";
    search.value = query || ""; search.setAttribute("aria-label", "Buscar grupos");
    search.addEventListener("input", function () { render(search.value); var n = document.querySelector(".sc-groups-search"); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } });
    head.appendChild(search); mount.appendChild(head);
    var list = mk("div", "sc-groups-list");
    filterGroups(query).forEach(function (g) {
      var card = mk("article", "sc-group-card");
      card.appendChild(mk("h4", "", g.name));
      card.appendChild(mk("p", "", g.desc || ""));
      card.appendChild(mk("small", "", g.kind + " \u00b7 " + g.city + " \u00b7 " + (Number(g.members) || 0).toLocaleString("pt-BR") + " membros"));
      var btn = mk("button", "sc-group-btn" + (g.joined ? " is-joined" : ""), g.locked ? "Perfil #1" : g.joined ? "Membro - sair" : "Entrar no grupo");
      btn.type = "button"; btn.disabled = !!g.locked;
      btn.addEventListener("click", function () { toggleJoin(g.id); });
      card.appendChild(btn); list.appendChild(card);
    });
    if (!list.firstChild) list.appendChild(mk("p", "", "Nenhum grupo encontrado."));
    mount.appendChild(list);
  }
  function init() {
    try { render(); } catch (_e) {}
    window.SousaCommunityGroups = { render: render, filterGroups: filterGroups,
      toggleJoin: toggleJoin, createGroup: createGroup, groupStats: groupStats,
      list: function () { return groupsList.slice(); } };
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
