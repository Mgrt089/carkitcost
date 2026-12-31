(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var FIELDS = ["fuel", "dist", "eff", "price", "tank", "buf", "ppl", "nights", "days", "lodge", "food", "tolls", "park", "act", "other", "cont"];
  var tracked = false;
  var DEF = {};
  function track() { if (tracked) return; tracked = true; if (typeof gtag === "function") gtag("event", "tool_use", { tool: "road-trip-cost-calculator" }); }
  function n(id) { var v = parseFloat($(id).value); return isFinite(v) && v > 0 ? v : 0; }
  var jumpEl;
  function setJump(txt) { if (jumpEl) jumpEl.textContent = txt; }
  function initJump(target) {
    var bar = document.createElement("div"); bar.className = "jump"; bar.innerHTML = '<a href="#' + target + '">See your result ↓</a>'; document.body.appendChild(bar); jumpEl = bar.firstChild;
    if ("IntersectionObserver" in window) new IntersectionObserver(function (en) { bar.classList.toggle("hide", en[0].isIntersecting); }, { threshold: 0.05 }).observe(document.getElementById(target));
  }
  function money(x) { return "$" + Math.round(x).toLocaleString("en-US"); }
  function moneyCents(x) { return "$" + (Math.round(x * 100) / 100).toFixed(2); }
  var lastText = "";
  var mode = "gas", mem = { gas: { eff: "", price: "" }, ev: { eff: "", price: "" } };

  function syncLabels() {
    var ev = $("fuel").value === "ev";
    $("eff-label").firstChild.nodeValue = ev ? "Miles per kWh" : "Miles per gallon (mpg)";
    $("price-label").firstChild.nodeValue = ev ? "Electricity price per kWh" : "Fuel price per gallon";
    $("buf-label").firstChild.nodeValue = ev ? "Extra energy for detours, cold and weather" : "Extra fuel for detours and weather";
    $("eff-hint").textContent = ev ? "Use your own recent figure if you know it. Cold weather and highway speeds lower it." : "Use your own recent figure if you know it.";
    $("price-hint").innerHTML = ev ? "Charging prices vary by charger. Use what you expect to pay most." : 'Check <a href="https://gasprices.aaa.com/" target="_blank" rel="noopener">AAA\'s gas prices</a> for averages.';
    $("tank-wrap").style.display = ev ? "none" : "";
  }
  function switchMode() {
    var next = $("fuel").value === "ev" ? "ev" : "gas";
    if (next === mode) return;
    mem[mode] = { eff: $("eff").value, price: $("price").value };
    mode = next;
    $("eff").value = mem[mode].eff; $("price").value = mem[mode].price;
  }

  function calc() {
    syncLabels();
    var out = $("cost-out");
    var ev = $("fuel").value === "ev";
    var one = n("dist"), trip = $("round").checked ? one * 2 : one;
    var eff = n("eff"), price = n("price"), buf = +$("buf").value || 0, ppl = Math.max(1, Math.round(n("ppl")) || 1);
    var nights = Math.round(n("nights"));
    var days = n("days") || (nights + 1);
    var items = [];

    var fuelCost = 0, units = 0, fills = 0, fuelReady = trip > 0 && eff > 0 && price > 0;
    if (fuelReady) {
      units = trip * (1 + buf / 100) / eff;
      fuelCost = units * price;
      var tank = n("tank");
      if (!ev && tank > 0) fills = Math.ceil(units / tank);
    }
    items.push({ k: "Fuel or charging", v: fuelCost, c: "#e96a3a" });
    items.push({ k: "Lodging", v: nights * n("lodge"), c: "#173f35" });
    items.push({ k: "Food", v: ppl * days * n("food"), c: "#7aa18f" });
    items.push({ k: "Tolls", v: n("tolls"), c: "#cdeb72" });
    items.push({ k: "Parking", v: nights * n("park"), c: "#8fb7c4" });
    items.push({ k: "Activities", v: n("act"), c: "#b5a07a" });
    items.push({ k: "Other", v: n("other"), c: "#9aa39e" });
    var sub = items.reduce(function (s, i) { return s + i.v; }, 0);
    var cont = sub * ((+$("cont").value || 0) / 100);
    if (cont > 0) items.push({ k: "Contingency", v: cont, c: "#d8ded7" });
    var total = sub + cont;

    if (total <= 0) {
      out.innerHTML = '<p class="muted">Enter your distance, your vehicle\'s efficiency and a fuel price to see the total. Add lodging, food and tolls to see the full trip cost.</p>';
      lastText = ""; setJump("Enter your numbers, then see the total ↓"); return;
    }

    var html = '<div class="stats">' +
      '<div class="stat"><b>' + money(total) + '</b><span>Estimated total</span></div>' +
      '<div class="stat"><b>' + money(total / ppl) + '</b><span>Per person (' + ppl + ')</span></div>' +
      (trip > 0 ? '<div class="stat"><b>' + moneyCents(total / trip) + '</b><span>Per mile driven</span></div>' : "") +
      '</div>';
    if (!fuelReady) html += '<div class="note"><b>Fuel is not counted yet.</b> Add your distance, ' + (ev ? "miles per kWh and electricity price" : "mpg and fuel price") + ' to include it.</div>';

    html += '<div class="bar" role="img" aria-label="Cost breakdown">' + items.filter(function (i) { return i.v > 0; }).map(function (i) { return '<i style="width:' + (i.v / total * 100) + '%;background:' + i.c + '" title="' + i.k + '"></i>'; }).join("") + '</div>';
    html += '<ul class="legend">' + items.filter(function (i) { return i.v > 0; }).map(function (i) { return '<li><span style="background:' + i.c + '"></span>' + i.k + '<b>' + money(i.v) + '</b><em>' + Math.round(i.v / total * 100) + '%</em></li>'; }).join("") + '</ul>';

    if (fuelReady) {
      html += '<p class="muted small">' + (ev ? Math.round(units) + " kWh" : (Math.round(units * 10) / 10) + " gallons") + ' for ' + Math.round(trip) + ' miles' + (buf ? ' plus a ' + buf + '% ' + (ev ? "energy" : "fuel") + ' buffer' : "") + (fills ? ', about ' + fills + ' fill-up' + (fills > 1 ? "s" : "") : "") + '.</p>';
    }
    var tips = [];
    if (fuelCost / total > 0.45) tips.push("Fuel is your biggest cost here. Correct tire pressure and a lighter load both help mileage.");
    if (n("tolls") === 0 && trip > 150) tips.push("You have no tolls entered. Check your route in a maps app, since tolls are one of the costs people forget.");
    if (n("park") === 0 && nights > 0) tips.push("Hotels in cities often charge for parking. Ask when you book.");
    if (!tips.length) tips.push("Compare your estimate with what you actually spend. It makes the next trip's estimate better.");
    html += '<ul class="tips">' + tips.map(function (t) { return "<li>" + t + "</li>"; }).join("") + '</ul>';
    out.innerHTML = html;
    setJump(money(total) + " total, " + money(total / ppl) + " per person ↓");

    lastText = "Road trip cost estimate\nTotal " + money(total) + " for " + ppl + " people (" + money(total / ppl) + " each)\n" +
      items.filter(function (i) { return i.v > 0; }).map(function (i) { return i.k + ": " + money(i.v); }).join("\n") + "\nEstimated at carkitcost.com/road-trip-cost-calculator";
  }

  function writeURL() {
    var p = new URLSearchParams();
    FIELDS.forEach(function (f) { var el = $(f); if (f === "tank" && $("fuel").value === "ev") return; if (el.value !== "" && el.value !== DEF[f]) p.set(f, el.value); });
    if ($("round").checked !== $("round").defaultChecked) p.set("round", $("round").checked ? "1" : "0");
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
    if (p.has("round")) $("round").checked = p.get("round") === "1";
  }
  var SAMPLES = {
    weekend: { fuel: "gas", dist: "150", eff: "28", price: "3.50", tank: "14", ppl: "2", nights: "2", lodge: "120", food: "40", act: "60" },
    family: { fuel: "gas", dist: "600", eff: "22", price: "3.50", tank: "20", ppl: "4", nights: "4", lodge: "130", food: "35", tolls: "30", act: "200" },
    ev: { fuel: "ev", dist: "90", eff: "3.5", price: "0.45", ppl: "2", nights: "0", food: "30", act: "20" }
  };
  function loadSample(name) {
    var s = SAMPLES[name];
    FIELDS.forEach(function (f) { $(f).value = s[f] !== undefined ? s[f] : DEF[f]; });
    $("round").checked = true;
    mode = s.fuel; mem = { gas: { eff: "", price: "" }, ev: { eff: "", price: "" } };
    track(); calc(); writeURL();
  }
  function flash(btn, msg) { var o = btn.textContent; btn.textContent = msg; setTimeout(function () { btn.textContent = o; }, 1600); }

  document.addEventListener("DOMContentLoaded", function () {
    FIELDS.forEach(function (k) { DEF[k] = $(k).value; });
    initJump("cost-out"); readURL(); mode = $("fuel").value === "ev" ? "ev" : "gas"; calc();
    function on(e) { if (e && e.target && e.target.id === "fuel") switchMode(); track(); calc(); writeURL(); }
    $("cost-form").addEventListener("input", on);
    $("cost-form").addEventListener("change", on);
    document.querySelectorAll("[data-sample]").forEach(function (b) { b.addEventListener("click", function () { loadSample(b.getAttribute("data-sample")); }); });
    $("copy-plan").addEventListener("click", function () {
      var b = this; if (!lastText) return;
      if (navigator.clipboard) navigator.clipboard.writeText(lastText).then(function () { flash(b, "Copied"); }, function () { flash(b, "Copy failed"); });
    });
    $("copy-link").addEventListener("click", function () {
      var b = this;
      if (navigator.clipboard) navigator.clipboard.writeText(location.href).then(function () { flash(b, "Link copied"); }, function () { flash(b, "Copy failed"); });
    });
    $("print-plan").addEventListener("click", function () { window.print(); });
  });
})();
