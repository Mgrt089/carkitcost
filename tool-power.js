(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var EFF = 0.85;
  var HEADROOM = 1.2; // inverter sizing
  var SOCKET_MARGIN = 1.25; // "Fits" means at most 80% of the fuse rating
  var lastText = "";
  var SIZES = [100, 150, 300, 400, 600, 750, 1000, 1500, 2000];

  // name, typical watts, plug type (dc = 12V socket or USB, ac = needs inverter), startup surge multiplier, checked by default, qty
  var DEVICES = [
    ["Phone, fast charging", 20, "dc", 1, true, 2],
    ["Tablet", 15, "dc", 1, false, 1],
    ["Laptop, USB-C car charger", 65, "dc", 1, false, 1],
    ["Laptop, AC adapter on an inverter", 65, "ac", 1, false, 1],
    ["Dash cam", 5, "dc", 1, true, 1],
    ["Portable fan", 10, "dc", 1, false, 1],
    ["12V cooler, thermoelectric", 50, "dc", 1, false, 1],
    ["12V compressor fridge", 60, "dc", 3, false, 1],
    ["Tire inflator", 120, "dc", 1, false, 1],
    ["Handheld car vacuum", 100, "dc", 1, false, 1],
    ["Travel coffee maker", 200, "dc", 1, false, 1],
    ["Small AC appliance on an inverter", 100, "ac", 1, false, 1]
  ];
  var rows = [];
  var tracked = false;
  function track() { if (tracked) return; tracked = true; if (typeof gtag === "function") gtag("event", "tool_use", { tool: "car-power-calculator" }); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function pickSize(w) { for (var i = 0; i < SIZES.length; i++) if (SIZES[i] >= w) return SIZES[i]; return Math.ceil(w / 500) * 500; }
  function r1(x) { return Math.round(x * 10) / 10; }

  function build() {
    var list = $("dev-list");
    DEVICES.forEach(function (d, i) {
      rows.push({ name: d[0], w: d[1], type: d[2], surge: d[3], on: d[4], q: d[5] });
      var el = document.createElement("div");
      el.className = "dev";
      el.innerHTML =
        '<label class="dev-on"><input type="checkbox" data-i="' + i + '" data-k="on"' + (d[4] ? " checked" : "") + '> <span>' + esc(d[0]) + '</span></label>' +
        '<label class="dev-f">Watts<input type="number" min="0" step="1" inputmode="decimal" value="' + d[1] + '" data-i="' + i + '" data-k="w"></label>' +
        '<label class="dev-f">Qty<input type="number" min="1" max="9" step="1" inputmode="numeric" value="' + d[5] + '" data-i="' + i + '" data-k="q"></label>' +
        '<label class="dev-f">Plugs into<select data-i="' + i + '" data-k="type"><option value="dc"' + (d[2] === "dc" ? " selected" : "") + '>12V or USB</option><option value="ac"' + (d[2] === "ac" ? " selected" : "") + '>AC inverter</option></select></label>';
      list.appendChild(el);
    });
    // custom row
    rows.push({ name: "Your own device", w: 0, type: "dc", surge: 1, on: false, q: 1 });
    var ci = rows.length - 1;
    var c = document.createElement("div");
    c.className = "dev";
    c.innerHTML =
      '<label class="dev-on"><input type="checkbox" data-i="' + ci + '" data-k="on"> <input type="text" class="dev-name" maxlength="40" placeholder="Your own device (name it)" aria-label="Name of your own device" data-i="' + ci + '" data-k="name"></label>' +
      '<label class="dev-f">Watts<input type="number" min="0" step="1" inputmode="decimal" value="" placeholder="From label" data-i="' + ci + '" data-k="w"></label>' +
      '<label class="dev-f">Qty<input type="number" min="1" max="9" step="1" inputmode="numeric" value="1" data-i="' + ci + '" data-k="q"></label>' +
      '<label class="dev-f">Plugs into<select data-i="' + ci + '" data-k="type"><option value="dc">12V or USB</option><option value="ac">AC inverter</option></select></label>';
    list.appendChild(c);
  }

  function calc() {
    var amps = +$("fuse").value || 10;
    var limit = amps * 12;
    var dc = 0, ac = 0, dcSurge = 0, acSurge = 0, picked = 0, surgeNames = [];
    rows.forEach(function (r) {
      if (!r.on) return;
      var w = (+r.w || 0) * (+r.q || 1);
      if (w <= 0) return;
      picked++;
      if (r.type === "ac") { ac += w; if (r.surge > 1) { acSurge = Math.max(acSurge, w * (r.surge - 1)); surgeNames.push(r.name); } }
      else { dc += w; if (r.surge > 1) { dcSurge = Math.max(dcSurge, w * (r.surge - 1)); surgeNames.push(r.name); } }
    });
    var out = $("power-out");
    var jump = $("jump-a");
    var live = $("live");
    if (!picked) { lastText = ""; live.innerHTML = '<p class="muted small">Tick a device to see your socket verdict.</p>'; out.innerHTML = '<p class="muted">Tick the devices you plan to run at the same time.</p>'; if (jump) jump.textContent = "Tick a device, then see your result ↓"; return; }

    var acDraw = ac / EFF, total = dc + acDraw, a = total / 12;
    var status, cls, msg, spare = Math.round((limit - total) / limit * 100);
    if (total * SOCKET_MARGIN <= limit) { status = "Fits"; cls = "ok"; msg = "Your load is under the socket limit, with about " + spare + "% of it to spare."; }
    else if (total <= limit) { status = "Tight"; cls = ""; msg = "Your load is under the limit but leaves only about " + spare + "% to spare. Run fewer things at once if you can."; }
    else { status = "Too much"; cls = "bad"; msg = "Your load is above what this socket's fuse can carry, so the fuse is likely to blow."; }

    var mc = status === "Fits" ? "ok" : status === "Tight" ? "warn" : "bad", pctRaw = Math.round(total / limit * 100);
    var html = '<div class="stats">' +
      '<div class="stat"><b>' + Math.round(total) + ' W</b><span>Draw from one socket (' + r1(a) + ' A)</span></div>' +
      '<div class="stat"><b>' + limit + ' W</b><span>Socket limit (' + amps + ' A fuse)</span></div>' +
      '<div class="stat v-' + mc + '"><b>' + status + '</b><span>Socket verdict</span></div></div>' +
      '<div class="meter" role="img" aria-label="Socket load is ' + pctRaw + ' percent of the limit"><i class="' + (mc === "ok" ? "" : mc) + '" style="width:' + Math.min(100, pctRaw) + '%"></i><u></u></div>' +
      '<p class="muted small meter-cap">' + pctRaw + '% of the socket limit. The line marks 80%, the most we suggest using.</p>';
    live.innerHTML = '<div class="stat v-' + mc + '"><b>' + status + '</b><span>' + Math.round(total) + ' of ' + limit + ' W (' + pctRaw + '%)</span></div>' +
      '<div class="meter"><i class="' + (mc === "ok" ? "" : mc) + '" style="width:' + Math.min(100, pctRaw) + '%"></i><u></u></div>' +
      '<a class="small" href="#power-out">Full result ↓</a>';
    lastText = "Car power check\n" + status + ": " + Math.round(total) + " W of " + limit + " W (" + amps + " A fuse)\n" +
      rows.filter(function (r) { return r.on && +r.w > 0; }).map(function (r) { return (+r.q || 1) + " x " + r.name + ", " + r.w + " W" + (r.type === "ac" ? " (AC inverter)" : ""); }).join("\n") +
      "\nEstimated at carkitcost.com/car-power-calculator";
    html += '<div class="note ' + cls + '"><b>' + status + '.</b> ' + msg + '</div>';
    if (jump) jump.textContent = "Socket: " + status + " (" + Math.round(total) + " of " + limit + " W). See result ↓";

    var peak = total + Math.max(dcSurge, acSurge / EFF);
    if (surgeNames.length && peak > limit && total <= limit) {
      html += '<div class="note"><b>Startup surge.</b> Motors and compressors can briefly pull 2 to 3 times their running watts. With ' + esc(surgeNames.join(", ")) + ' switching on, the brief peak could reach about ' + Math.round(peak) + ' W and trip the fuse even though the steady load fits.</div>';
    }

    if (ac > 0) {
      var invSize = pickSize(ac * HEADROOM);
      var peakAC = ac + acSurge;
      var surgeSize = pickSize(peakAC);
      var invDraw = invSize; // worst case for socket
      var plugOK = (dc + (ac * HEADROOM) / EFF) <= limit;
      html += '<h3>Inverter size</h3><p>Your AC devices add up to ' + Math.round(ac) + ' W. Adding 20% headroom, look for an inverter rated at least <b>' + invSize + ' W continuous</b>' + (acSurge > 0 ? ' with a surge rating of at least <b>' + surgeSize + ' W</b>' : "") + '.</p>';
      if (plugOK) html += '<div class="note ok"><b>A plug-in inverter can work here.</b> With about 15% conversion loss, the inverter would draw roughly ' + Math.round(ac / EFF) + ' W from the socket, which still fits under the fuse alongside your other devices.</div>';
      else html += '<div class="note bad"><b>Too big for the socket.</b> An inverter loses some power as heat, so it pulls more from the socket than it delivers. Your AC load plus losses would pass the ' + limit + ' W the fuse allows. Use an inverter that connects to the battery with clamps, following its instructions, or use a portable power station.</div>';
    }

    var ah = +$("ah").value || 0, use = Math.min(80, Math.max(5, +$("use").value || 30));
    if (ah > 0 && total > 0) {
      var hrs = (ah * 12 * (use / 100)) / total;
      var hv = hrs >= 10 ? Math.round(hrs) : r1(hrs);
      var hrTxt = hv + (hv === 1 ? " hour" : " hours");
      html += '<h3>Engine off</h3><p>If you let the battery give up ' + use + '% of its capacity, a ' + ah + ' Ah battery would run this load for about <b>' + hrTxt + '</b>. Treat that as a rough ceiling. Age, cold and the battery\'s true condition all shorten it, and you need enough charge left to start the engine.</p>';
      if (hrs < 3) html += '<div class="note"><b>Not a good fit for overnight or long stops.</b> For longer use with the engine off, run the engine or use a deep cycle battery or portable power station instead of the starting battery.</div>';
    }

    var tips = [];
    tips.push("A multi-socket adapter adds plugs, not capacity. Everything on the same socket still shares one fuse.");
    tips.push("If a fuse blows, replace it with one of the same rating. A bigger fuse is not a fix, because the fuse is there to protect the wiring.");
    html += '<h3>Good to know</h3><ul>' + tips.map(function (t) { return "<li>" + t + "</li>"; }).join("") + "</ul>";

    out.innerHTML = html;
  }

  function writeURL() {
    var p = new URLSearchParams();
    if ($("fuse").value !== "10") p.set("fuse", $("fuse").value);
    if ($("ah").value !== "50") p.set("ah", $("ah").value);
    if ($("use").value !== "30") p.set("use", $("use").value);
    var on = [];
    rows.forEach(function (r, i) { if (r.on) on.push(i + ":" + (+r.w || 0) + ":" + (+r.q || 1) + ":" + r.type); });
    var def = DEVICES.map(function (d, i) { return d[4] ? i + ":" + d[1] + ":" + d[5] + ":" + d[2] : null; }).filter(Boolean).join(",");
    if (on.join(",") !== def) p.set("d", on.join(",") || "none");
    var own = rows[rows.length - 1];
    if (own.on && own.name !== "Your own device") p.set("n", own.name);
    var q = p.toString();
    try { history.replaceState(null, "", location.pathname + (q ? "?" + q : "")); } catch (e) {}
  }
  function setField(el, v) {
    if (el.tagName === "SELECT") { if ([].some.call(el.options, function (o) { return o.value === v; })) el.value = v; return; }
    el.value = v;
  }
  function readURL() {
    var p = new URLSearchParams(location.search);
    if (p.has("fuse")) setField($("fuse"), p.get("fuse"));
    if (p.has("ah")) $("ah").value = p.get("ah");
    if (p.has("use")) $("use").value = p.get("use");
    if (p.has("n")) {
      rows[rows.length - 1].name = p.get("n").slice(0, 40);
      document.querySelector("#dev-list .dev-name").value = rows[rows.length - 1].name;
    }
    if (p.has("d")) {
      rows.forEach(function (r) { r.on = false; });
      var v = p.get("d");
      if (v !== "none") v.split(",").forEach(function (s) {
        var x = s.split(":"), i = +x[0];
        if (rows[i]) { rows[i].on = true; rows[i].w = +x[1] || 0; rows[i].q = +x[2] || 1; rows[i].type = x[3] === "ac" ? "ac" : "dc"; }
      });
      document.querySelectorAll("#dev-list [data-i]").forEach(function (el) {
        var r = rows[+el.getAttribute("data-i")], k = el.getAttribute("data-k");
        if (k === "on") el.checked = r.on; else if (k === "w") el.value = r.w || ""; else if (k === "q") el.value = r.q; else if (k === "type") el.value = r.type;
      });
    }
  }
  function flash(btn, msg) { var o = btn.textContent; btn.textContent = msg; setTimeout(function () { btn.textContent = o; }, 1600); }

  document.addEventListener("DOMContentLoaded", function () {
    build(); readURL();
    var bar = document.createElement("div"); bar.className = "jump"; bar.innerHTML = '<a id="jump-a" href="#power-out">See your result ↓</a>'; document.body.appendChild(bar);
    calc();
    if ("IntersectionObserver" in window) { new IntersectionObserver(function (en) { bar.classList.toggle("hide", en[0].isIntersecting); }, { threshold: 0.05 }).observe($("power-out")); }
    function onChange(e) {
      var el = e.target, i = el.getAttribute && el.getAttribute("data-i");
      if (i !== null && i !== undefined) {
        var r = rows[+i], k = el.getAttribute("data-k");
        if (k === "on") r.on = el.checked; else if (k === "type") r.type = el.value; else if (k === "name") r.name = el.value || "Your own device"; else r[k] = +el.value || 0;
      }
      track(); calc(); writeURL();
    }
    $("power-form").addEventListener("input", onChange);
    $("power-form").addEventListener("change", onChange);
    $("copy-link").addEventListener("click", function () {
      var b = this;
      if (navigator.clipboard) navigator.clipboard.writeText(location.href).then(function () { flash(b, "Link copied"); }, function () { flash(b, "Copy failed"); });
    });
    $("copy-plan").addEventListener("click", function () {
      var b = this; if (!lastText) return;
      if (navigator.clipboard) navigator.clipboard.writeText(lastText).then(function () { flash(b, "Copied"); }, function () { flash(b, "Copy failed"); });
    });
    $("print-plan").addEventListener("click", function () { window.print(); });
  });
})();
