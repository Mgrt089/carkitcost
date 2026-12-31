(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var FIELDS = ["h", "m", "mi", "start", "drv", "intv", "blen", "mealmin", "range"];
  var CHECKS = ["kids", "baby", "dog", "meal"];
  var tracked = false;
  var DEF = {};

  function track() {
    if (tracked) return;
    tracked = true;
    if (typeof gtag === "function") gtag("event", "tool_use", { tool: "road-trip-stops-planner" });
  }

  var jumpEl;
  function setJump(txt) { if (jumpEl) jumpEl.textContent = txt; }
  function initJump(target) {
    var bar = document.createElement("div"); bar.className = "jump"; bar.innerHTML = '<a href="#' + target + '">See your result ↓</a>'; document.body.appendChild(bar); jumpEl = bar.firstChild;
    if ("IntersectionObserver" in window) new IntersectionObserver(function (en) { bar.classList.toggle("hide", en[0].isIntersecting); }, { threshold: 0.05 }).observe(document.getElementById(target));
  }
  function isNight(t) { return ((t % 1440) + 1440) % 1440 < 300; }
  function nt(t) { return isNight(t) ? '<span class="tag nt">Late night</span>' : ""; }
  function clock(t) {
    var d = Math.floor(t / 1440);
    var mm = ((t % 1440) + 1440) % 1440;
    var h = Math.floor(mm / 60), n = Math.round(mm % 60);
    if (n === 60) { n = 0; h = (h + 1) % 24; }
    var h12 = h % 12 || 12;
    return h12 + ":" + (n < 10 ? "0" : "") + n + " " + (h >= 12 ? "PM" : "AM") + (d > 0 ? " (+" + d + " day" + (d > 1 ? "s" : "") + ")" : "");
  }
  function dur(min) {
    min = Math.round(min);
    var h = Math.floor(min / 60), m = min % 60;
    if (!h) return m + " min";
    return h + " h" + (m ? " " + m + " min" : "");
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function overlapsNight(a, b) {
    for (var d = 0; d < 6; d++) { var s = d * 1440, e = s + 300; if (a < e && b > s) return true; }
    return false;
  }

  var lastText = "";

  function calc() {
    var out = $("stops-out");
    var drive = Math.min(72 * 60, Math.max(0, (+$("h").value || 0) * 60 + (+$("m").value || 0)));
    if (drive <= 0) {
      out.innerHTML = '<p class="muted">Enter your drive time from your maps app to see the plan.</p>'; setJump("Enter your drive time, then see the plan ↓");
      lastText = "";
      return;
    }
    var miles = +$("mi").value || 0;
    var mph = miles > 0 ? miles / (drive / 60) : 0;
    var startParts = ($("start").value || "08:00").split(":");
    var start = (+startParts[0]) * 60 + (+startParts[1] || 0);
    var drivers = Math.max(1, +$("drv").value || 1);
    var kids = $("kids").checked, baby = $("baby").checked, dog = $("dog").checked, wantMeal = $("meal").checked;

    var intvSel = $("intv").value, interval = 120, intvWhy = "every 2 hours";
    if (intvSel === "auto") {
      if (mph > 0 && 100 / mph * 60 < 120) { interval = 100 / mph * 60; intvWhy = "every 100 miles"; }
    } else { interval = (+intvSel) * 60; intvWhy = "your choice"; }
    interval = Math.max(30, interval);

    var blenSel = $("blen").value, blen;
    var blenWhy = "";
    if (blenSel === "auto") {
      blen = 15 + (kids ? 10 : 0) + (baby ? 15 : 0) + (dog ? 5 : 0);
      blenWhy = " = 15 base" + (kids ? " + 10 kids" : "") + (baby ? " + 15 baby" : "") + (dog ? " + 5 dog" : "");
    } else blen = +blenSel;
    var mealLen = +$("mealmin").value || 45;
    var range = +$("range").value || 0;

    // pass 1: legs
    var legs = [], R = drive;
    while (R > 0) {
      var leg = Math.min(interval, R);
      if (R - leg > 0 && R - leg < 20) leg = R;
      legs.push(leg); R -= leg;
    }
    var nStops = legs.length - 1;

    // provisional arrival times, used to place the meal stop
    var prov = [], tt = start;
    for (var i = 0; i < nStops; i++) { tt += legs[i]; prov.push(tt); tt += blen; }
    var mealIdx = -1;
    if (wantMeal && nStops > 0) {
      var best = 1e9;
      prov.forEach(function (a, i2) {
        [750, 1110].forEach(function (tg) {
          for (var d = 0; d < 3; d++) { var dist = Math.abs(a - (tg + d * 1440)); if (dist < best) { best = dist; mealIdx = i2; } }
        });
      });
    }

    // fuel stops
    var fuelIdx = {}, sinceFill = 0, driven = 0, fuelWarn = false;
    if (range > 0 && miles > 0) {
      for (var j = 0; j < nStops; j++) {
        var legMiles = miles * legs[j] / drive; sinceFill += legMiles; driven += legMiles;
        if (sinceFill >= 0.75 * range) { fuelIdx[j] = true; sinceFill = 0; }
      }
      if (sinceFill + miles * legs[legs.length - 1] / drive > 0.9 * range && sinceFill > 0) fuelWarn = true;
      if (miles * interval / drive > 0.75 * range) fuelWarn = true;
    }

    // pass 2: real times
    var t = start, rows = [], tdrive = 0, nightDrive = false;
    rows.push({ k: "depart", t: t });
    for (var s = 0; s < legs.length; s++) {
      if (overlapsNight(t, t + legs[s])) nightDrive = true;
      t += legs[s]; tdrive += legs[s];
      if (s < nStops) {
        var isMeal = s === mealIdx, isFuel = !!fuelIdx[s];
        var len = isMeal ? mealLen : blen;
        if (isFuel && !isMeal) len += 10;
        rows.push({ k: "stop", n: s + 1, arrive: t, leave: t + len, len: len, driven: tdrive, meal: isMeal, fuel: isFuel,
          driver: drivers > 1 ? String.fromCharCode(65 + ((s + 1) % drivers)) : null });
        t += len;
      }
    }
    rows.push({ k: "arrive", t: t });
    var total = t - start, added = total - drive;

    var html = '<div class="stats">' +
      '<div class="stat"><b>' + dur(drive) + '</b><span>Driving time from your maps app</span></div>' +
      '<div class="stat"><b>+' + dur(added) + '</b><span>Added by ' + nStops + ' stop' + (nStops === 1 ? "" : "s") + '</span></div>' +
      '<div class="stat"><b>' + dur(total) + '</b><span>Door to door</span></div>' +
      '<div class="stat"><b>' + clock(t) + '</b><span>Arrival time</span></div></div>';

    html += '<p class="muted small">Stops spaced ' + intvWhy + (intvSel === "auto" && intvWhy === "every 2 hours" && miles > 0 ? " (100 miles would take longer than 2 hours at your pace)" : "") + '. Break length ' + blen + ' min' + (blenSel === "auto" ? blenWhy + ", our planning allowance" : "") + '.</p>';

    var notes = [];
    if (drive > 480) {
      var half = drive / 2, bi = 0, bd = 1e9, c = 0;
      rows.forEach(function (r) { if (r.k === "stop") { var dd = Math.abs(r.driven - half); if (dd < bd) { bd = dd; bi = r.n; } } });
      notes.push('<div class="note"><b>Consider splitting this drive.</b> That is ' + dur(drive) + ' of driving. Our planning guideline is to look at an overnight stop past about 8 hours' + (bi ? ", for example around stop " + bi + " (" + dur(rows.filter(function (r) { return r.n === bi; })[0].driven) + " in)" : "") + '. This is a planning rule of ours, not a safety standard.</div>');
    }
    if (nightDrive) notes.push('<div class="note"><b>Part of this drive falls between midnight and 5 AM.</b> AAA advises traveling at times of day when you are normally awake. Consider leaving earlier or later.</div>');
    if (drivers === 1 && drive > 240) notes.push('<div class="note ok"><b>Driving alone for ' + dur(drive) + '?</b> AAA suggests traveling with an alert passenger and taking turns driving on longer trips.</div>');
    if (fuelWarn) notes.push('<div class="note"><b>Check your range.</b> At your pace, the gaps between stops use a large share of a tank. Add a fuel stop if the gauge drops below a quarter.</div>');
    html += notes.join("");

    html += '<ol class="tl">';
    var text = ["Road trip stops plan", "Depart " + clock(start)];
    rows.forEach(function (r) {
      if (r.k === "depart") html += '<li class="end' + (isNight(r.t) ? " night" : "") + '"><time>' + clock(r.t) + '</time><div><b>Depart</b>' + nt(r.t) + '</div></li>';
      else if (r.k === "arrive") { html += '<li class="end' + (isNight(r.t) ? " night" : "") + '"><time>' + clock(r.t) + '</time><div><b>Arrive</b>' + nt(r.t) + '</div></li>'; text.push("Arrive " + clock(r.t)); }
      else {
        var tags = (r.meal ? '<span class="tag">Meal</span>' : "") + (r.fuel ? '<span class="tag">Fuel</span>' : "");
        html += '<li' + (isNight(r.arrive) ? ' class="night"' : "") + '><time>' + clock(r.arrive) + '</time><div><b>Stop ' + r.n + '</b> ' + tags + nt(r.arrive) + '<br><span class="muted small">' + dur(r.len) + ' break, back on the road at ' + clock(r.leave) + '. ' + dur(r.driven) + ' driven so far.' + (r.driver ? ' Driver ' + r.driver + ' takes over.' : "") + '</span></div></li>';
        text.push("Stop " + r.n + " " + clock(r.arrive) + " (" + dur(r.len) + (r.meal ? ", meal" : "") + (r.fuel ? ", fuel" : "") + ")");
      }
    });
    html += '</ol>';
    out.innerHTML = html;
    setJump("Arrive " + clock(t) + ", " + dur(total) + " door to door ↓");
    lastText = text.join("\n") + "\nPlanned at carkitcost.com/road-trip-stops-planner";
  }

  function writeURL() {
    var p = new URLSearchParams();
    FIELDS.forEach(function (f) { var el = $(f); if (el.value !== "" && el.value !== DEF[f]) p.set(f, el.value); });
    CHECKS.forEach(function (f) { var el = $(f); if (el.checked !== el.defaultChecked) p.set(f, el.checked ? "1" : "0"); });
    var q = p.toString();
    try { history.replaceState(null, "", location.pathname + (q ? "?" + q : "")); } catch (e) {}
  }
  function setField(el, v) {
    if (el.tagName === "SELECT") { if ([].some.call(el.options, function (o) { return o.value === v; })) el.value = v; return; }
    el.value = v;
  }
  function readURL() {
    var p = new URLSearchParams(location.search);
    FIELDS.forEach(function (f) { if (p.has(f)) setField($(f), p.get(f)); });
    CHECKS.forEach(function (f) { if (p.has(f)) $(f).checked = p.get(f) === "1"; });
  }

  function flash(btn, msg) { var o = btn.textContent; btn.textContent = msg; setTimeout(function () { btn.textContent = o; }, 1600); }

  document.addEventListener("DOMContentLoaded", function () {
    FIELDS.forEach(function (k) { DEF[k] = $(k).value; });
    initJump("stops-out"); readURL(); calc();
    $("stops-form").addEventListener("input", function () { track(); calc(); writeURL(); });
    $("stops-form").addEventListener("change", function () { track(); calc(); writeURL(); });
    $("copy-plan").addEventListener("click", function () {
      var b = this;
      if (!lastText) return;
      if (navigator.clipboard) navigator.clipboard.writeText(lastText).then(function () { flash(b, "Copied"); }, function () { flash(b, "Copy failed"); });
    });
    $("copy-link").addEventListener("click", function () {
      var b = this;
      if (navigator.clipboard) navigator.clipboard.writeText(location.href).then(function () { flash(b, "Link copied"); }, function () { flash(b, "Copy failed"); });
    });
    $("print-plan").addEventListener("click", function () { window.print(); });
  });
})();
