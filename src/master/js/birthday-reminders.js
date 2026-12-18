(function () {
  "use strict";

  var BDAY_KEY = "sousa_sphere_birthdays_v1";
  var MONTHS = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

  function getApi() { return window.SousaSphereAPI || null; }
  function clearNode(n) { while (n && n.firstChild) n.removeChild(n.firstChild); }
  function mk(tag, cls, txt) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    if (txt !== undefined) el.textContent = txt;
    return el;
  }
  function clean(s, max) {
    return String(s || "").replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim().slice(0, max || 80);
  }
  function daysUntil(day, month) {
    var now = new Date();
    var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var target = new Date(now.getFullYear(), month - 1, day);
    if (target.getTime() < today.getTime()) target = new Date(now.getFullYear() + 1, month - 1, day);
    return Math.round((target.getTime() - today.getTime()) / 86400000);
  }
  function defaultStore() {
    return {
      notifyBrowser: false,
      notifiedTodayKey: "",
      items: []
    };
  }
  function loadStore() {
    try {
      var parsed = JSON.parse(window.localStorage.getItem(BDAY_KEY) || "null");
      if (!parsed || !Array.isArray(parsed.items)) return defaultStore();
      return parsed;
    } catch (_e) { return defaultStore(); }
  }
  function saveStore(st) {
    try { window.localStorage.setItem(BDAY_KEY, JSON.stringify(st)); } catch (_e) {}
  }

  function formatDateLabel(day, month) {
    return String(day).padStart(2, "0") + "/" + (MONTHS[month - 1] || String(month).padStart(2, "0"));
  }
  function countdownText(days) {
    if (days === 0) return "Hoje!";
    if (days === 1) return "Amanhã";
    return "Em " + days + " dias";
  }

  function congratulateInMessenger(name) {
    var api = getApi();
    if (!api) return;
    if (window.SousaMessengerPro) {
      api.switchView("mensagens");
      window.SousaMessengerPro.openOrCreateThread(name, "Aniversariante · SOUSA SPHERE", "");
      var inp = document.getElementById("messageInput");
      if (inp) {
        inp.value = "Feliz aniversário, " + name + "! Desejo saúde, alegria e muitas conquistas na SOUSA SPHERE!";
        inp.focus();
      }
    }
  }

  function congratulateInFeed(name) {
    var api = getApi();
    if (!api) return;
    api.switchView("inicio");
    var inp = document.getElementById("postContentInput");
    if (inp) {
      inp.value = "Parabéns para " + name + " hoje aqui na praça digital de Itinga do Pará - PA! Muitas alegrias e realizações na SOUSA SPHERE!";
      inp.focus();
    }
    api.showToast("Mensagem de parabéns preparada no compositor!");
  }

  function triggerTodayNotifications(sorted) {
    var store = loadStore(), api = getApi();
    var todayKey = new Date().toISOString().slice(0, 10);
    var todays = sorted.filter(function (i) { return i.days === 0; });
    if (todays.length === 0 || store.notifiedTodayKey === todayKey) return;
    store.notifiedTodayKey = todayKey;
    saveStore(store);
    var names = todays.map(function (t) { return t.name; }).join(", ");
    if (api && api.state && Array.isArray(api.state.notifications)) {
      api.state.notifications.unshift({
        title: "Aniversário hoje na SOUSA SPHERE",
        detail: "Deseje parabéns para: " + names + ".",
        time: "Hoje"
      });
      api.persistState();
      api.renderMessagesAndNotifs();
    }
    if (store.notifyBrowser && typeof window.Notification === "function" && window.Notification.permission === "granted") {
      try { new window.Notification("SOUSA SPHERE · Aniversário Hoje", { body: "Hoje é aniversário de " + names + "!" }); } catch (_e) {}
    }
  }

  function renderFeedBanner(sorted) {
    var box = document.getElementById("feedBirthdayBanner");
    if (!box) return;
    clearNode(box);
    var upcoming = sorted.filter(function (i) { return i.days <= 7; });
    if (upcoming.length === 0) {
      box.classList.remove("is-visible");
      return;
    }
    box.classList.add("is-visible");
    var head = mk("div", "sc-bday-head");
    var hLeft = mk("div");
    var hasToday = upcoming.some(function (i) { return i.days === 0; });
    hLeft.appendChild(mk("div", "sc-bday-title", hasToday ? "Lembrete de Aniversário Hoje!" : "Próximos Aniversários na Rede"));
    hLeft.appendChild(mk("div", "sc-bday-sub", "Celebre com amigos, conexões e familiares em Itinga do Pará - PA e Dom Eliseu - PA."));
    var hBtn = mk("button", "sc-btn-gold", "+ Gerenciar Lembretes");
    hBtn.type = "button";
    hBtn.id = "btnFeedBirthdayManage";
    hBtn.addEventListener("click", openBirthdayModal);
    head.appendChild(hLeft);
    head.appendChild(hBtn);
    box.appendChild(head);

    var row = mk("div", "sc-bday-pill-row");
    upcoming.slice(0, 3).forEach(function (it) {
      var card = mk("div", "sc-bday-today-item");
      var info = mk("div");
      info.appendChild(mk("div", "", it.name + " · " + formatDateLabel(it.day, it.month)));
      var sub = mk("div", "", countdownText(it.days) + (it.relation ? " · " + it.relation : ""));
      sub.style.fontSize = "0.71rem";
      sub.style.color = "#FFE680";
      info.appendChild(sub);
      var btns = mk("div");
      btns.style.cssText = "display:flex;gap:5px;";
      var mBtn = mk("button", "sc-btn-gold", "Messenger");
      mBtn.type = "button";
      mBtn.style.height = "26px";
      mBtn.addEventListener("click", function () { congratulateInMessenger(it.name); });
      var fBtn = mk("button", "sc-btn-secondary", "Postar");
      fBtn.type = "button";
      fBtn.style.height = "26px";
      fBtn.addEventListener("click", function () { congratulateInFeed(it.name); });
      btns.appendChild(mBtn);
      btns.appendChild(fBtn);
      card.appendChild(info);
      card.appendChild(btns);
      row.appendChild(card);
    });
    box.appendChild(row);
  }

  function renderRightWidget(sorted) {
    var box = document.getElementById("rightBirthdaysList"), cnt = document.getElementById("rightBirthdaysCount");
    var todayCnt = sorted.filter(function (i) { return i.days === 0; }).length;
    if (cnt) cnt.textContent = todayCnt > 0 ? todayCnt + " hoje!" : sorted.length + " salvos";
    if (!box) return;
    clearNode(box);
    sorted.slice(0, 4).forEach(function (it) {
      var li = mk("li", "sc-widget-row");
      var info = mk("div", "sc-widget-info");
      var badge = mk("span", "sc-bday-badge" + (it.days === 0 ? "" : " is-soon"), formatDateLabel(it.day, it.month));
      var t = mk("div");
      t.style.minWidth = "0";
      t.appendChild(mk("div", "sc-widget-name", it.name));
      t.appendChild(mk("div", "sc-widget-sub", countdownText(it.days) + (it.relation ? " · " + it.relation : "")));
      info.appendChild(badge);
      info.appendChild(t);
      var b = mk("button", "sc-btn-secondary", it.days === 0 ? "Parabenizar" : "Chat");
      b.type = "button";
      b.style.height = "26px";
      b.style.fontSize = "0.7rem";
      b.addEventListener("click", function () { congratulateInMessenger(it.name); });
      li.appendChild(info);
      li.appendChild(b);
      box.appendChild(li);
    });
    var cta = mk("button", "sc-sync-net-cta", "+ Adicionar Lembrete de Aniversário");
    cta.type = "button";
    cta.id = "btnRightAddBirthday";
    cta.addEventListener("click", openBirthdayModal);
    box.appendChild(cta);
  }

  function renderModalList(sorted) {
    var box = document.getElementById("birthdayModalList"), store = loadStore(), api = getApi();
    if (!box) return;
    clearNode(box);
    var notifyCb = document.getElementById("birthdayNotifyCheck");
    if (notifyCb) notifyCb.checked = Boolean(store.notifyBrowser);
    if (sorted.length === 0) {
      box.appendChild(mk("div", "sc-stat-box", "Nenhum lembrete cadastrado ainda."));
      return;
    }
    sorted.forEach(function (it) {
      var row = mk("div", "sc-bday-row");
      var left = mk("div");
      left.appendChild(mk("div", "sc-bday-row-name", it.name + " · " + formatDateLabel(it.day, it.month) + " (" + countdownText(it.days) + ")"));
      if (it.relation) left.appendChild(mk("div", "sc-bday-row-meta", it.relation));
      var actions = mk("div");
      actions.style.cssText = "display:flex;gap:6px;";
      var rm = mk("button", "sc-btn-secondary", "Remover");
      rm.type = "button";
      rm.style.height = "26px";
      rm.addEventListener("click", function () {
        var st = loadStore();
        st.items = st.items.filter(function (x) { return x.id !== it.id; });
        saveStore(st);
        renderAll();
        if (api) api.showToast("Lembrete de " + it.name + " removido.");
      });
      actions.appendChild(rm);
      row.appendChild(left);
      row.appendChild(actions);
      box.appendChild(row);
    });
  }

  function populateDayMonth() {
    var daySel = document.getElementById("birthdayDaySelect"), monthSel = document.getElementById("birthdayMonthSelect");
    if (daySel && daySel.options.length === 0) {
      for (var d = 1; d <= 31; d++) {
        var od = document.createElement("option");
        od.value = String(d);
        od.textContent = String(d).padStart(2, "0");
        daySel.appendChild(od);
      }
    }
    if (monthSel && monthSel.options.length === 0) {
      MONTHS.forEach(function (lbl, idx) {
        var om = document.createElement("option");
        om.value = String(idx + 1);
        om.textContent = lbl + " (" + String(idx + 1).padStart(2, "0") + ")";
        monthSel.appendChild(om);
      });
    }
  }

  function openBirthdayModal() {
    populateDayMonth();
    renderAll();
    var m = document.getElementById("birthdayModal");
    if (m) m.classList.add("is-open");
  }
  function closeBirthdayModal() {
    var m = document.getElementById("birthdayModal");
    if (m) m.classList.remove("is-open");
  }

  function renderAll() {
    var store = loadStore();
    var sorted = store.items.map(function (i) {
      return Object.assign({}, i, { days: daysUntil(Number(i.day) || 1, Number(i.month) || 1) });
    }).sort(function (a, b) { return a.days - b.days; });
    renderFeedBanner(sorted);
    renderRightWidget(sorted);
    renderModalList(sorted);
    triggerTodayNotifications(sorted);
  }

  function initBirthdayReminders() {
    var api = getApi(), on = function (id, ev, fn) { var e = document.getElementById(id); if (e) e.addEventListener(ev, fn); };
    populateDayMonth();
    on("btnCloseBirthdayModal", "click", closeBirthdayModal);
    on("btnCancelBirthdayModal", "click", closeBirthdayModal);
    on("birthdayNotifyCheck", "change", function (ev) {
      var st = loadStore();
      st.notifyBrowser = Boolean(ev.target.checked);
      saveStore(st);
      if (st.notifyBrowser && typeof window.Notification === "function" && window.Notification.permission === "default") {
        window.Notification.requestPermission().catch(function () {});
      }
    });
    on("birthdayModalForm", "submit", function (ev) {
      ev.preventDefault();
      var nm = clean((document.getElementById("birthdayNameInput") || {}).value, 70);
      var day = parseInt((document.getElementById("birthdayDaySelect") || {}).value || "1", 10);
      var month = parseInt((document.getElementById("birthdayMonthSelect") || {}).value || "1", 10);
      var rel = clean((document.getElementById("birthdayRelationInput") || {}).value, 60);
      if (nm.length < 2) { if (api) api.showToast("Informe o nome do aniversariante."); return; }
      var st = loadStore();
      st.items.push({ id: "bday-" + Date.now(), name: nm, day: day, month: month, relation: rel });
      saveStore(st);
      var nmEl = document.getElementById("birthdayNameInput"), relEl = document.getElementById("birthdayRelationInput");
      if (nmEl) nmEl.value = "";
      if (relEl) relEl.value = "";
      renderAll();
      if (api) api.showToast("Lembrete de aniversário salvo para " + nm + " (" + formatDateLabel(day, month) + ")!");
    });
    renderAll();
    window.SousaBirthdays = {
      openModal: openBirthdayModal,
      render: renderAll,
      clearAll: function () { try { window.localStorage.removeItem(BDAY_KEY); } catch (_e) {} renderAll(); }
    };
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initBirthdayReminders);
  else initBirthdayReminders();
})();
