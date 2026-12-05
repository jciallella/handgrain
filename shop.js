// Handgrain Shop — orders → 3-bit G-code for a manual-tool-change X-Carve (GRBL, mm).
// Setup assumption: blanks sit against a corner jig (XY0 = jig corner, bottom-left),
// Z0 = SPOILBOARD top. Stock thickness lives in the code, so re-zero Z once per bit, not per board.
const C = window.HG_CONFIG;
const $ = s => document.querySelector(s);
const IN = 25.4, MARGIN = 12, WORK = 500;

/* ---------- tools (edit to match your bits) ---------- */
const TOOLS = {
  surf:  { key: "surf",  name: '1" surfacing bit',        dia: 25.4,  feed: 1500, plunge: 300, doc: 1.0, step: 0.7, color: "#c89b6a" },
  end14: { key: "end14", name: '1/4" flat end mill',       dia: 6.35,  feed: 1000, plunge: 300, doc: 1.5, step: 0.45, color: "#3f5a40" },
  round: { key: "round", name: '1/8" roundover (1/4" tip)', dia: 6.35, radius: 3.175, feed: 800, plunge: 300, color: "#8a4b2a" },
  end18: { key: "end18", name: '1/8" downcut (detail)',    dia: 3.175, feed: 700,  plunge: 250, doc: 0.8, step: 0.45, color: "#2b5d8a" }
};

/* ---------- orders ---------- */
const SAMPLE = [
  { id: "HG-1001", name: "Maya R.",   date: "2026-12-03", status: "new", stock: 19, d: { type: "game", tier: "specific", game: "chess", size: "l", corner: "soft", wood: "walnut", text: "", font: "serif", extra: [] } },
  { id: "HG-1002", name: "Derek P.",  date: "2026-12-04", status: "new", stock: 16, d: { type: "tray", tier: "specific", size: "m", corner: "round", wood: "cherry", text: "Sunday Club", font: "script", extra: ["pocket"] } },
  { id: "HG-1003", name: "Lena K.",   date: "2026-12-04", status: "cutting", stock: 19, d: { type: "charcuterie", tier: "specific", size: "l", corner: "round", wood: "maple", text: "The Kowalskis", font: "serif", extra: ["groove", "handles"] } },
  { id: "HG-1004", name: "Sam T.",    date: "2026-12-05", status: "new", stock: 19, d: { type: "game", tier: "specific", game: "cribbage", size: "m", corner: "square", wood: "oak", text: "", font: "sans", extra: [] } },
  { id: "HG-1005", name: "Jo B.",     date: "2026-12-05", status: "new", stock: 13, d: { type: "tray", tier: "generic", size: "s", corner: "soft", wood: "walnut", text: "", font: "sans", extra: [] } }
];
function loadOrders() {
  let local = []; try { local = JSON.parse(localStorage.getItem("hg_orders") || "[]"); } catch {}
  let st = {}; try { st = JSON.parse(localStorage.getItem("hg_status") || "{}"); } catch {}
  return [...local, ...SAMPLE].map(o => ({ ...o, status: st[o.id] || o.status }));
}
let ORDERS = loadOrders(), CUR = ORDERS[0]?.id, SEL = new Set();
const setStatus = (id, s) => { let st = {}; try { st = JSON.parse(localStorage.getItem("hg_status") || "{}"); } catch {} st[id] = s; try { localStorage.setItem("hg_status", JSON.stringify(st)); } catch {} ORDERS = loadOrders(); render(); };

/* ---------- geometry ---------- */
function geom(o) {
  const [wi, hi] = C.sizeIn[o.d.size], w = wi * IN, h = hi * IN;
  const r = { soft: 15, round: Math.min(w, h) * 0.18, square: 1.5 }[o.d.corner];
  return { w, h, r, T: o.stock, bw: w + MARGIN * 2, bh: h + MARGIN * 2, cx: w / 2 + MARGIN, cy: h / 2 + MARGIN };
}
// rounded-rect polygon, centered, offset (+out / -in)
function rr(cx, cy, w, h, r, off = 0, seg = 10) {
  const W = w / 2 + off, H = h / 2 + off, R = Math.max(0.1, r + off), pts = [];
  [[W - R, H - R, 0], [-W + R, H - R, 90], [-W + R, -H + R, 180], [W - R, -H + R, 270]].forEach(([x, y, a0]) => {
    for (let i = 0; i <= seg; i++) { const a = (a0 + i * 90 / seg) * Math.PI / 180; pts.push([cx + x + R * Math.cos(a), cy + y + R * Math.sin(a)]); }
  });
  pts.push(pts[0]); return pts;
}
// x-span of rounded rect at height y (for raster pockets)
function rrSpan(cx, cy, w, h, r, y) {
  const W = w / 2, H = h / 2, dy = Math.abs(y - cy); if (dy > H) return null;
  let dx = W; if (dy > H - r) dx = W - r + Math.sqrt(Math.max(0, r * r - (dy - (H - r)) ** 2));
  return [cx - dx, cx + dx];
}

/* ---------- toolpath ops: each op = { tool, moves:[{type:'cut'|'rapid', pts, z}] , label } ---------- */
function rasterRR(tool, cx, cy, w, h, r, zTop, zBot, label) {
  const R = tool.dia / 2, iw = w - 2 * R, ih = h - 2 * R, ir = Math.max(0, r - R), step = tool.dia * tool.step, out = [];
  if (iw <= 0 || ih <= 0) return null;
  for (let z = zTop - tool.doc; ; z -= tool.doc) {
    z = Math.max(z, zBot); let flip = false; const path = [];
    for (let y = cy - ih / 2; y <= cy + ih / 2 + 0.01; y += step) {
      const s = rrSpan(cx, cy, iw, ih, ir, Math.min(y, cy + ih / 2)); if (!s) continue;
      path.push(...(flip ? [[s[1], y], [s[0], y]] : [[s[0], y], [s[1], y]])); flip = !flip;
    }
    out.push({ pts: path, z }); if (z <= zBot) break;
  }
  return { tool, label, passes: out };
}
function contour(tool, pts, zTop, zBot, label, tabs = null) {
  const out = [];
  for (let z = zTop - (tool.doc || 99); ; z -= tool.doc || 99) { z = Math.max(z, zBot); out.push({ pts, z, tabs: tabs && z < tabs.z ? tabs : null }); if (z <= zBot) break; }
  return { tool, label, passes: out };
}
// raster any shape drawn on a mask canvas (text, game squares, points...)
function maskRaster(tool, g, draw, depth, label, zTopOverride) {
  const PX = 2, cw = Math.ceil(g.w * PX), ch = Math.ceil(g.h * PX);
  const c = document.createElement("canvas"); c.width = cw; c.height = ch; const x = c.getContext("2d");
  x.setTransform(PX, 0, 0, -PX, 0, ch); x.fillStyle = "#000"; x.strokeStyle = "#000"; draw(x, g.w, g.h);
  const data = x.getImageData(0, 0, cw, ch).data, on = (mx, my) => { const px = Math.round(mx * PX), py = Math.round(ch - my * PX); if (px < 0 || py < 0 || px >= cw || py >= ch) return false; return data[(py * cw + px) * 4 + 3] > 128; };
  const R = tool.dia / 2, step = tool.dia * tool.step, segs = [];
  for (let y = R * 0.6; y < g.h; y += step) {
    let run = null; for (let mx = 0; mx <= g.w; mx += 0.5) {
      const ok = on(mx, y) && on(mx - R * 0.6, y) && on(mx + R * 0.6, y);
      if (ok && run === null) run = mx; if (!ok && run !== null) { if (mx - run > 0.4) segs.push([[run + MARGIN, y + MARGIN], [mx - 0.5 + MARGIN, y + MARGIN]]); run = null; }
    }
    if (run !== null) segs.push([[run + MARGIN, y + MARGIN], [g.w + MARGIN, y + MARGIN]]);
  }
  if (!segs.length) return null;
  const zTop = zTopOverride ?? g.T, out = [];
  for (let z = zTop - tool.doc; ; z -= tool.doc) { z = Math.max(z, zTop - depth); out.push({ segs, z }); if (z <= zTop - depth) break; }
  return { tool, label, passes: out };
}

function plan(o) {
  const g = geom(o), d = o.d, T = g.T, skim = 0.5, top = T - skim, P = { surf: [], end14: [], round: [], end18: [] };
  const S = TOOLS;
  // PASS 1 — surfacing: skim the whole top, then hog tray pocket
  P.surf.push(rasterRR(S.surf, g.cx, g.cy, g.w + S.surf.dia, g.h + S.surf.dia, g.r + S.surf.dia / 2, T, top, "Skim top flat (0.5 mm)"));
  const inset = 19, pk = { w: g.w - inset * 2, h: g.h - inset * 2, r: Math.max(6, g.r - inset) }, pkDepth = 6;
  if (d.type === "tray") {
    const regions = d.extra.includes("pocket")
      ? [{ cx: g.cx - 32, w: pk.w - 64 }, { cx: g.cx + pk.w / 2 - 22, w: 44 }]
      : [{ cx: g.cx, w: pk.w }];
    regions.forEach((rg, i) => {
      const op = rasterRR(S.surf, rg.cx, g.cy, rg.w, pk.h, pk.r, top, top - pkDepth, `Hog tray pocket${regions.length > 1 ? " " + (i + 1) : ""} (${pkDepth} mm)`); if (op) P.surf.push(op);
      P.end14.push(contour({ ...S.end14, doc: 2 }, rr(rg.cx, g.cy, rg.w, pk.h, pk.r, -S.end14.dia / 2), top, top - pkDepth, "Clean pocket walls & corners"));
    });
  }
  // PASS 2 — 1/4": details, grooves, through-slots, then outside cutout with tabs (always last in file)
  if (d.type === "charcuterie" && d.extra.includes("groove"))
    P.end14.push(contour({ ...S.end14, doc: 2 }, rr(g.cx, g.cy, g.w - 30, g.h - 30, Math.max(8, g.r - 15)), top, top - 4, "Juice groove (4 mm)"));
  if (d.type === "charcuterie" && d.extra.includes("handles"))
    [-1, 1].forEach(s => P.end14.push(rasterRR(S.end14, g.cx + s * (g.w / 2 - 28), g.cy, 22, 90, 10.9, top, -0.3, "Handle slot (through)")));
  if (d.type === "game" && d.tier === "specific" && (d.game === "chess" || d.game === "checkers")) {
    const op = maskRaster(S.end14, g, (x, W, H) => { const sz = Math.min(W, H) - 40, q = sz / 8, x0 = (W - sz) / 2, y0 = (H - sz) / 2;
      for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) if ((i + j) % 2) x.fillRect(x0 + i * q, y0 + j * q, q, q); }, 1.2, "Dark squares (1.2 mm — fill w/ stain or epoxy)", top);
    if (op) P.end14.push(op);
  }
  P.end14.push(contour(S.end14, rr(g.cx, g.cy, g.w, g.h, g.r, S.end14.dia / 2), top, -0.3, "Outside cutout (tabs hold the board)", { z: 3, w: 8, n: 4 }));
  // PASS 3 — roundover the top outside edge (rides in the cutout slot)
  P.round.push({ tool: S.round, label: "Roundover top edge", passes: [{ pts: rr(g.cx, g.cy, g.w, g.h, g.r, S.round.dia / 2), z: top - S.round.radius }] });
  if (d.type === "tray") P.round.push({ tool: S.round, label: "Soften pocket rim", passes: [{ pts: rr(g.cx, g.cy, pk.w, pk.h, pk.r, -S.round.dia / 2), z: top - 1.5 }] });
  // OPTIONAL PASS 4 — fine detail (text, cribbage, backgammon) with 1/8"
  const txt = (d.text || "").trim();
  const fine = maskRaster(S.end18, g, (x, W, H) => {
    if (d.type === "game" && d.game === "cribbage" && d.tier === "specific") for (let t = 0; t < 3; t++) for (let i = 0; i < 60; i++) { x.beginPath(); x.arc(30 + i * ((W - 60) / 59) + Math.floor(i / 5) * 0.6, H / 2 - 18 + t * 18, 1.8, 0, 7); x.fill(); }
    if (d.type === "game" && d.game === "backgammon" && d.tier === "specific") { const pw = (W - 40) / 13; for (let i = 0; i < 12; i++) { const bx = 20 + pw * i + (i > 5 ? pw : 0); [[20, 1], [H - 20, -1]].forEach(([y, s], k) => { if ((i + k) % 2) { x.beginPath(); x.moveTo(bx, y); x.lineTo(bx + pw, y); x.lineTo(bx + pw / 2, y + s * (H - 40) * 0.42); x.fill(); } }); } }
    if (txt) { x.save(); x.scale(1, -1); const fs = Math.min(W / (txt.length * 0.62), d.type === "tray" ? 26 : 22);
      x.font = `${d.font === "script" ? "italic " : ""}700 ${fs}px ${d.font === "sans" ? "Arial" : "Georgia"}`; x.textAlign = "center"; x.textBaseline = "middle";
      const ty = d.type === "tray" ? H / 2 : d.type === "game" ? 10 : H / 2; x.fillText(txt, W / 2, -ty); x.restore(); }
  }, 1.0, d.type === "tray" ? "Engrave text on pocket floor (1 mm)" : "Engrave text / detail (1 mm)", d.type === "tray" ? top - 6 : top);
  if (fine) P.end18.push(fine);
  // order passes: fine detail runs BEFORE cutout (board still rigid) → slot it between surf and end14
  return { g, P: Object.fromEntries(Object.entries(P).map(([k, v]) => [k, v.filter(Boolean)])) };
}
const PASS_ORDER = ["surf", "end18", "end14", "round"];
const PASS_NAME = { surf: "Rough / surface", end18: "Detail (optional)", end14: "Shape & cut out", round: "Roundover" };

/* ---------- G-code ---------- */
const f = n => n.toFixed(3);
function gcodeOps(ops, T, lines) {
  const safe = T + 5;
  ops.forEach(op => {
    lines.push(`; --- ${op.label} ---`);
    op.passes.forEach(p => {
      const strokes = p.segs || [p.pts];
      strokes.forEach(pts => {
        lines.push(`G0 Z${f(safe)}`, `G0 X${f(pts[0][0])} Y${f(pts[0][1])}`, `G1 Z${f(p.z)} F${op.tool.plunge}`);
        if (!p.tabs) { for (let i = 1; i < pts.length; i++) lines.push(`G1 X${f(pts[i][0])} Y${f(pts[i][1])} F${op.tool.feed}`); return; }
        // resample at 1 mm, lift to tab height inside n evenly spaced tabs
        const rs = [[...pts[0], 0]];
        for (let i = 1; i < pts.length; i++) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], L = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.ceil(L)), s0 = rs[rs.length - 1][2];
          for (let j = 1; j <= n; j++) rs.push([x0 + (x1 - x0) * j / n, y0 + (y1 - y0) * j / n, s0 + L * j / n]); }
        const tot = rs[rs.length - 1][2], { n, w, z: tz } = p.tabs; let prev = false;
        rs.slice(1).forEach(([x, y, s]) => {
          const inTab = Array.from({ length: n }, (_, k) => tot * (k + 0.5) / n).some(c => Math.abs(s - c) < w / 2);
          if (inTab !== prev) lines.push(`G1 Z${f(inTab ? Math.max(p.z, tz) : p.z)} F${op.tool.plunge}`); prev = inTab;
          lines.push(`G1 X${f(x)} Y${f(y)} F${op.tool.feed}`);
        });
      });
    });
    lines.push(`G0 Z${f(safe)}`);
  });
}
function header(tool, title) {
  return [`; Handgrain — ${title}`, `; TOOL: ${tool.name}`, "; ZERO: X/Y = jig corner, Z = SPOILBOARD top", "G21 G90 G17", "M3 S18000 ; turn router ON (manual on X-Carve)", "G4 P3"];
}
function footer(T) { return [`G0 Z${f(T + 15)}`, "M5", "G0 X0 Y0", "M30"]; }
function fileFor(o, key) { const { g, P } = plan(o); const l = header(TOOLS[key], `${o.id} ${PASS_NAME[key]}`); l.push(`; Board ${f(g.w)}x${f(g.h)} mm, stock ${g.T} mm`); gcodeOps(P[key], g.T, l); return [...l, ...footer(g.T)].join("\n"); }
function batchFor(orders, key) {
  const l = header(TOOLS[key], `BATCH ${PASS_NAME[key]} (${orders.length} boards)`);
  orders.forEach((o, i) => { const { g, P } = plan(o); if (!P[key].length) return;
    if (i) l.push(`G0 Z${f(40)}`, "M5", "G0 X0 Y300", `M0 ; >>> SWAP BLANK: load ${o.id} (${g.T} mm) into jig, press resume`, "M3 S18000", "G4 P3");
    else l.push(`; Load ${o.id} first`);
    gcodeOps(P[key], g.T, l); });
  return [...l, ...footer(30)].join("\n");
}
function est(ops) { let len = 0, n = 0; ops.forEach(op => op.passes.forEach(p => (p.segs || [p.pts]).forEach(pts => { n++; for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]) / op.tool.feed; }))); return Math.round(len + n * 0.05); }
function download(name, text) { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: "text/plain" })); a.download = name; a.click(); }

/* ---------- drawing ---------- */
function drawPreview(cv, o, showPaths) {
  const { g, P } = plan(o), wood = C.woods.find(w => w.id === o.d.wood) || C.woods[0];
  const W = cv.clientWidth, H = cv.clientHeight, dpr = devicePixelRatio || 1; cv.width = W * dpr; cv.height = H * dpr;
  const x = cv.getContext("2d"), s = Math.min((W - 30) / g.bw, (H - 30) / g.bh);
  x.setTransform(dpr * s, 0, 0, -dpr * s, dpr * (W - g.bw * s) / 2, dpr * (H + g.bh * s) / 2);
  x.fillStyle = "#e9e0d2"; x.fillRect(0, 0, g.bw, g.bh); // blank
  const poly = pts => { x.beginPath(); pts.forEach((p, i) => i ? x.lineTo(...p) : x.moveTo(...p)); };
  poly(rr(g.cx, g.cy, g.w, g.h, g.r)); x.fillStyle = wood.base; x.fill();
  if (!showPaths) return;
  PASS_ORDER.forEach(k => P[k].forEach(op => { x.strokeStyle = op.tool.color; x.globalAlpha = 0.75; x.lineWidth = k === "surf" ? 1.2 / s * 2 : 1.4 / s;
    const p = op.passes[op.passes.length - 1]; (p.segs || [p.pts]).forEach(pts => { poly(pts); x.stroke(); }); }));
  x.globalAlpha = 1;
}

/* ---------- UI ---------- */
const TYPE = { tray: "Rolling Tray", charcuterie: "Charcuterie", game: "Game Board" };
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
function render() {
  $("#list").innerHTML = ORDERS.map(o => { const [a, b] = C.sizeIn[o.d.size];
    return `<li class="${o.id === CUR ? "on" : ""}" data-id="${esc(o.id)}"><input type="checkbox" data-sel="${esc(o.id)}" ${SEL.has(o.id) ? "checked" : ""}>
      <div><b>${esc(o.id)}</b> · ${esc(o.name)}<br><small>${TYPE[o.d.type]}${o.d.game && o.d.type === "game" ? " · " + esc(o.d.game) : ""} · ${a}×${b}" · ${esc(o.d.wood)}</small></div>
      <span class="pill ${o.status}">${o.status}</span></li>`; }).join("");
  const o = ORDERS.find(x => x.id === CUR); if (!o) return;
  const { g, P } = plan(o), [a, b] = C.sizeIn[o.d.size];
  $("#detail").innerHTML = `
    <div class="dhead"><div><h2>${esc(o.id)} <small>${esc(o.name)} · ${esc(o.date)}</small></h2></div>
      <select data-status>${["new", "cutting", "finishing", "shipped"].map(s => `<option ${s === o.status ? "selected" : ""}>${s}</option>`).join("")}</select></div>
    <div class="grid2">
      <div class="prev"><canvas id="pv"></canvas><label class="tog"><input type="checkbox" id="paths" checked> Show toolpaths</label></div>
      <dl class="spec">
        <dt>Board</dt><dd>${TYPE[o.d.type]}${o.d.type === "game" ? " · " + esc(o.d.game) : ""}</dd>
        <dt>Style</dt><dd>${o.d.tier === "specific" ? "Designed" : "Simple"}</dd>
        <dt>Finished</dt><dd>${a}×${b}" (${Math.round(g.w)}×${Math.round(g.h)} mm)</dd>
        <dt>Cut blank</dt><dd><b>${Math.ceil(g.bw)}×${Math.ceil(g.bh)} mm</b>, ${g.T} mm thick</dd>
        <dt>Wood</dt><dd>${esc(o.d.wood)}</dd><dt>Corners</dt><dd>${esc(o.d.corner)}</dd>
        <dt>Text</dt><dd>${esc(o.d.text || "—")}</dd><dt>Extras</dt><dd>${esc(o.d.extra.join(", ") || "—")}</dd>
        ${o.d.extra.includes("magnet") ? "<dt>Note</dt><dd>Magnetic lid — make separately</dd>" : ""}
      </dl>
    </div>
    ${g.bw > WORK || g.bh > WORK ? `<p class="warn">⚠ Blank is bigger than your 500 mm work area.</p>` : ""}
    <h3>Run order</h3>
    <div class="passes">${PASS_ORDER.filter(k => P[k].length).map((k, i) => `
      <div class="pass" style="--c:${TOOLS[k].color}">
        <span class="n">${i + 1}</span><div class="pbody"><b>${PASS_NAME[k]}</b><small>${TOOLS[k].name}</small>
        <ul>${P[k].map(op => `<li>${esc(op.label)}</li>`).join("")}</ul></div>
        <div class="pend"><span>~${est(P[k])} min</span><button class="btn" data-dl="${k}">⬇ .nc</button></div></div>`).join("")}</div>
    <details class="setup"><summary>Setup checklist</summary><ol>
      <li>Cut blank to <b>${Math.ceil(g.bw)}×${Math.ceil(g.bh)} mm</b>, push into corner jig, clamp.</li>
      <li>Zero X/Y on the jig corner (once — never changes).</li>
      <li>Each bit change: zero <b>Z on the spoilboard</b>, not the wood.</li>
      <li>Router ON when the file starts; OFF when it ends.</li></ol></details>`;
  requestAnimationFrame(() => drawPreview($("#pv"), o, $("#paths").checked));
  // batch bar
  const sel = ORDERS.filter(x => SEL.has(x.id));
  $("#batch").hidden = sel.length < 2;
  if (sel.length >= 2) $("#batchBody").innerHTML = `<b>${sel.length} boards selected</b> — one bit change per pass:
    ${PASS_ORDER.filter(k => sel.some(o => plan(o).P[k].length)).map((k, i) => `<button class="btn ghost" data-bdl="${k}">${i + 1}. ${PASS_NAME[k]} ⬇</button>`).join("")}`;
}
document.addEventListener("click", e => {
  const li = e.target.closest("li[data-id]"); if (li && !e.target.matches("input")) { CUR = li.dataset.id; render(); }
  const dl = e.target.closest("[data-dl]"); if (dl) { const o = ORDERS.find(x => x.id === CUR); download(`${o.id}_${PASS_ORDER.indexOf(dl.dataset.dl) + 1}_${dl.dataset.dl}.nc`, fileFor(o, dl.dataset.dl)); }
  const bd = e.target.closest("[data-bdl]"); if (bd) { const sel = ORDERS.filter(x => SEL.has(x.id)); download(`batch_${PASS_ORDER.indexOf(bd.dataset.bdl) + 1}_${bd.dataset.bdl}.nc`, batchFor(sel, bd.dataset.bdl)); }
});
document.addEventListener("change", e => {
  if (e.target.dataset.sel) { e.target.checked ? SEL.add(e.target.dataset.sel) : SEL.delete(e.target.dataset.sel); render(); }
  if (e.target.matches("[data-status]")) setStatus(CUR, e.target.value);
  if (e.target.id === "paths") drawPreview($("#pv"), ORDERS.find(x => x.id === CUR), e.target.checked);
});
addEventListener("resize", () => { const o = ORDERS.find(x => x.id === CUR); if (o && $("#pv")) drawPreview($("#pv"), o, $("#paths").checked); });
render();
