(function () {
  "use strict";

  var MONTHS = [
    "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
    "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"
  ];
  var WEEKDAYS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

  function pad2(n) {
    return n < 10 ? "0" + n : String(n);
  }

  function daysInMonth(year, monthIndex) {
    return new Date(year, monthIndex + 1, 0).getDate();
  }

  function computeAge(day, monthIndex, year) {
    var b = new Date(year, monthIndex, day);
    if (b.getFullYear() !== year || b.getMonth() !== monthIndex || b.getDate() !== day) return -1;
    var now = new Date();
    var age = now.getFullYear() - year;
    var dm = now.getMonth() - monthIndex;
    if (dm < 0 || (dm === 0 && now.getDate() < day)) age--;
    return age;
  }

  function clearEl(el) {
    while (el && el.firstChild) el.removeChild(el.firstChild);
  }

  function mk(tag, cls, txt) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    if (txt !== undefined) el.textContent = txt;
    return el;
  }

  function createDobCalendar(container, opts) {
    if (!container) return null;
    var currentYear = new Date().getFullYear();
    var minYear = currentYear - 120;
    var maxYear = currentYear;
    var state = {
      day: (opts && opts.day) || 15,
      month: opts && typeof opts.month === "number" ? opts.month : 5,
      year: (opts && opts.year) || 1995,
      gridOpen: false
    };
    var onChange = opts && typeof opts.onChange === "function" ? opts.onChange : function () {};

    function clampDate() {
      if (state.year < minYear) state.year = minYear;
      if (state.year > maxYear) state.year = maxYear;
      if (state.month < 0) { state.month = 11; state.year = Math.max(minYear, state.year - 1); }
      if (state.month > 11) { state.month = 0; state.year = Math.min(maxYear, state.year + 1); }
      var maxD = daysInMonth(state.year, state.month);
      if (state.day < 1) state.day = maxD;
      if (state.day > maxD) state.day = maxD;
    }

    function getValue() {
      clampDate();
      var age = computeAge(state.day, state.month, state.year);
      var valid = age >= 13 && age <= 120;
      var iso = state.year + "-" + pad2(state.month + 1) + "-" + pad2(state.day);
      var reason = valid
        ? age + " anos · Elegível (ECA & LGPD)"
        : age < 13
          ? "Bloqueio SOUSA_GUARDIAN (ECA / Lei 15.211): mínimo 13 anos"
          : "Data fora da faixa válida (13 a 120 anos)";
      return { day: state.day, month: state.month, year: state.year, iso: iso, age: age, valid: valid, reason: reason };
    }

    var root = mk("div", "sc-dob-widget");
    var summary = mk("div", "sc-dob-summary");
    var readout = mk("span", "sc-dob-readout");
    var status = mk("span", "sc-dob-status");
    summary.appendChild(readout);
    summary.appendChild(status);
    root.appendChild(summary);

    var steppers = mk("div", "sc-dob-steppers");

    function buildUnit(label, ariaPrefix, onPrev, onNext, selectEl) {
      var unit = mk("div", "sc-dob-unit");
      unit.appendChild(mk("span", "sc-dob-unit-lbl", label));
      var bar = mk("div", "sc-dob-arrow-bar");
      var prevBtn = mk("button", "sc-dob-arrow-btn", "<");
      prevBtn.type = "button";
      prevBtn.setAttribute("aria-label", ariaPrefix + " anterior");
      prevBtn.addEventListener("click", onPrev);
      var nextBtn = mk("button", "sc-dob-arrow-btn", ">");
      nextBtn.type = "button";
      nextBtn.setAttribute("aria-label", "Próximo " + ariaPrefix.toLowerCase());
      nextBtn.addEventListener("click", onNext);
      bar.appendChild(prevBtn);
      bar.appendChild(selectEl);
      bar.appendChild(nextBtn);
      unit.appendChild(bar);
      return unit;
    }

    var daySel = mk("select", "sc-dob-select");
    daySel.id = "signupBirthDay";
    daySel.setAttribute("aria-label", "Dia de nascimento");
    daySel.addEventListener("change", function () {
      state.day = parseInt(daySel.value, 10) || 1;
      sync(true);
    });

    var monthSel = mk("select", "sc-dob-select");
    monthSel.id = "signupBirthMonth";
    monthSel.setAttribute("aria-label", "Mês de nascimento");
    MONTHS.forEach(function (mName, idx) {
      var opt = document.createElement("option");
      opt.value = String(idx);
      opt.textContent = mName;
      monthSel.appendChild(opt);
    });
    monthSel.addEventListener("change", function () {
      state.month = parseInt(monthSel.value, 10) || 0;
      sync(true);
    });

    var yearSel = mk("select", "sc-dob-select");
    yearSel.id = "signupBirthYear";
    yearSel.setAttribute("aria-label", "Ano de nascimento");
    for (var y = maxYear; y >= minYear; y--) {
      var optY = document.createElement("option");
      optY.value = String(y);
      optY.textContent = String(y);
      yearSel.appendChild(optY);
    }
    yearSel.addEventListener("change", function () {
      state.year = parseInt(yearSel.value, 10) || 1995;
      sync(true);
    });

    steppers.appendChild(buildUnit(
      "DIA (< >)",
      "Dia",
      function () {
        var maxD = daysInMonth(state.year, state.month);
        state.day = state.day <= 1 ? maxD : state.day - 1;
        sync(true);
      },
      function () {
        var maxD = daysInMonth(state.year, state.month);
        state.day = state.day >= maxD ? 1 : state.day + 1;
        sync(true);
      },
      daySel
    ));

    steppers.appendChild(buildUnit(
      "MÊS (< >)",
      "Mês",
      function () { state.month -= 1; sync(true); },
      function () { state.month += 1; sync(true); },
      monthSel
    ));

    steppers.appendChild(buildUnit(
      "ANO (< >)",
      "Ano",
      function () { state.year -= 1; sync(true); },
      function () { state.year += 1; sync(true); },
      yearSel
    ));
    root.appendChild(steppers);

    var decRow = mk("div", "sc-dob-decades");
    [
      { lbl: "« -10 anos", delta: -10 },
      { lbl: "-5 anos", delta: -5 },
      { lbl: "+5 anos", delta: 5 },
      { lbl: "+10 anos »", delta: 10 }
    ].forEach(function (item) {
      var b = mk("button", "sc-dob-decade-btn", item.lbl);
      b.type = "button";
      b.addEventListener("click", function () {
        state.year += item.delta;
        sync(true);
      });
      decRow.appendChild(b);
    });
    var gridToggle = mk("button", "sc-dob-grid-toggle", "Abrir grade do mês");
    gridToggle.type = "button";
    gridToggle.addEventListener("click", function () {
      state.gridOpen = !state.gridOpen;
      renderGrid();
    });
    decRow.appendChild(gridToggle);
    root.appendChild(decRow);

    var gridWrap = mk("div", "sc-dob-grid-wrap");
    gridWrap.style.display = "none";
    root.appendChild(gridWrap);

    function renderGrid() {
      gridToggle.textContent = state.gridOpen ? "Ocultar grade" : "Abrir grade do mês";
      gridWrap.style.display = state.gridOpen ? "block" : "none";
      if (!state.gridOpen) return;
      clearEl(gridWrap);
      var wdRow = mk("div", "sc-dob-weekdays");
      WEEKDAYS.forEach(function (w) { wdRow.appendChild(mk("span", "sc-dob-weekday", w)); });
      gridWrap.appendChild(wdRow);
      var daysEl = mk("div", "sc-dob-days");
      var firstDow = new Date(state.year, state.month, 1).getDay();
      for (var blank = 0; blank < firstDow; blank++) {
        daysEl.appendChild(mk("span", "", ""));
      }
      var maxD = daysInMonth(state.year, state.month);
      for (var d = 1; d <= maxD; d++) {
        (function (dayNum) {
          var db = mk("button", "sc-dob-day-btn" + (dayNum === state.day ? " is-selected" : ""), String(dayNum));
          db.type = "button";
          db.addEventListener("click", function () {
            state.day = dayNum;
            sync(true);
          });
          daysEl.appendChild(db);
        })(d);
      }
      gridWrap.appendChild(daysEl);
    }

    function sync(emit) {
      clampDate();
      var maxD = daysInMonth(state.year, state.month);
      clearEl(daySel);
      for (var d = 1; d <= maxD; d++) {
        var optD = document.createElement("option");
        optD.value = String(d);
        optD.textContent = pad2(d);
        daySel.appendChild(optD);
      }
      daySel.value = String(state.day);
      monthSel.value = String(state.month);
      yearSel.value = String(state.year);

      var val = getValue();
      readout.textContent = pad2(val.day) + " / " + MONTHS[val.month] + " / " + val.year;
      status.className = "sc-dob-status " + (val.valid ? "is-ok" : "is-blocked");
      status.textContent = val.reason;
      renderGrid();
      if (emit) onChange(val);
    }

    clearEl(container);
    container.appendChild(root);
    sync(false);

    return {
      getValue: getValue,
      setDate: function (d, m, y) {
        state.day = d;
        state.month = m;
        state.year = y;
        sync(true);
      }
    };
  }

  window.SousaDobCalendar = { create: createDobCalendar };
})();
