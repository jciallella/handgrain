// Handgrain Shop — orders → per-bit G-code for a manual-tool-change X-Carve (GRBL, mm).
// ONE zero rule for every file: X/Y0 = jig corner = front-left corner of the BLANK. Z0 = SPOILBOARD top.
// Every file knows its stock thickness, so you only re-zero Z when you change bits.
const C = window.HG_CONFIG;
const $ = s => document.querySelector(s);
const IN = 25.4, MARGIN = 12, TRAY_MARGIN = 15, WORK = 500;
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };

/* ---------- bits (edit to match yours) ---------- */
const TOOLS = {
  surf:  { name: '1-3/8" surfacing bit',         dia: 34.925, feed: 1500, plunge: 400, doc: 0.8, step: 0.43, rpm: "dial 1–2", color: "#c89b6a" },
  // loc = cutting (flute) length, shankDia = shank. The topo engine keeps shanks off the wood and warns what it can't reach.
  d18:   { name: '1/8" flat end mill',            dia: 3.175,  feed: 700,  plunge: 250, doc: 0.8, step: 0.45, rpm: "dial 4–5", color: "#2b5d8a", loc: 12.7, shankDia: 6.35 },
  v90:   { name: "90° V-bit",                     dia: 12.7,   feed: 900,  plunge: 200, rpm: "dial 4–5", color: "#7b4d9e" },
  e14:   { name: '1/4" flat end mill',            dia: 6.35,   feed: 1000, plunge: 300, doc: 1.5, step: 0.45, rpm: "dial 3–4", color: "#3f5a40", loc: 19.05, shankDia: 6.35 },
  round: { name: '1/8" roundover (1/4" tip)',     dia: 6.35,   radius: 3.175, feed: 800, plunge: 250, rpm: "dial 3–4", color: "#8a4b2a" },
  ball:  { name: '1/8" ball nose',                dia: 3.175,  feed: 1800, plunge: 300, doc: 1.0, rpm: "dial 2", color: "#b8862f", loc: 12.7, shankDia: 6.35 }   // TODO Jack: real flute length / shank
};
TOOLS.rgh = TOOLS.back = TOOLS.e14; TOOLS.hog = TOOLS.surf;   // "hog" = big tray wells (serving + flight trays) cleared with the surfacing bit   // topo "rough relief" pass runs on the 1/4" end mill
const PASS_ORDER = ["surf", "back", "hog", "rgh", "ball", "d18", "v90", "e14", "round"];
const PASS_NAME = { back: "Back face first: magnet channel, then flip", hog: "Hog tray wells (surfacing bit)", rgh: "Rough relief", ball: "Finish relief", surf: "Surface to thickness", d18: "Detail / slots", v90: "Chamfer + engrave", e14: "Pockets & cut out", round: "Roundover" };
const TRAY_KEY = { surf: "hog", back: "back", e18: "d18", v90: "v90", e14: "e14", round: "round" };   // tray builder job keys → shop passes
const TRAY_LABEL = { e18: "Paper slots + card dock", v90: "Chamfer pocket edges + engraving", e14: "Pockets, rolling station, then cut out with 4 tabs", round: "Roundover outer edge, 2 light passes (rides the cutout slot)" };

/* ---------- orders ---------- */
const SAMPLE = [
  { id: "HG-1001", name: "Maya R.",  date: "2026-12-03", status: "new",     thick: 19.05,  d: { type: "game", tier: "specific", game: "chess", size: "l", corner: "soft", wood: "walnut", text: "", font: "serif", extra: [] } },
  { id: "HG-1003", name: "Lena K.",  date: "2026-12-04", status: "cutting", thick: 19.05,  d: { type: "charcuterie", tier: "specific", size: "l", corner: "round", wood: "maple", text: "The Kowalskis", font: "serif", extra: ["groove", "handles"] } },
  { id: "HG-1004", name: "Sam T.",   date: "2026-12-05", status: "new",     thick: 22.225, d: { type: "game", tier: "specific", game: "cribbage", size: "m", corner: "square", wood: "oak", text: "", font: "sans", extra: [] } },
  { id: "HG-1007", name: "Jo P.",   date: "2026-12-05", status: "new",     thick: 19.05,  d: { type: "charcuterie", tier: "specific", shape: "paddle", size: "l", corner: "soft", wood: "walnut", text: "Est. 2026", font: "script", extra: ["groove"] } },
  { id: "HG-1008", name: "Lu C.",   date: "2026-12-05", status: "new",     thick: 19.05,  d: { type: "cutting", tier: "generic", shape: "round", size: "m", corner: "soft", wood: "maple", text: "", font: "serif", extra: ["groove"] } },
  { id: "HG-1006", name: "Ana V.",   date: "2026-12-05", status: "new",     thick: 12.7,   d: { type: "charcuterie", tier: "generic", size: "s", corner: "soft", wood: "cherry", text: "", font: "serif", extra: [] } }
];
// Topo orders carry only their order code; the cut files are rebuilt here by topo/worker.mjs (same engine as topo.html).
const TOPO_SAMPLES = [
  ["HG-T101", "Yosemite · M smooth", "t2_3779273_-11968223_3767723_-11947777_m_l_walnut_sm_e"],
  ["HG-T102", "Mt Rainier · L framed + painted", "t2_4690089_-12186509_4680507_-12165491_l_l_maple_sm_f_atlas_5_5a8f4eb7be73cdad72966642f4f1ea_3f7fa6"],
  ["HG-T103", "Grand Canyon · M stepped", "t2_3614414_-11223115_3601581_-11200885_m_l_cherry_st_e"],
  ["HG-T104", "Big Sur · M tall", "t2_3635799_-12188799_3618192_-12173201_m_p_walnut_sm_e"]
].map(([id, place, code]) => ({ id, name: "Topo sample", date: "2026-12-05", status: "new", kind: "topo", thick: 19.05, code, summary: { place } }));
TOPO_SAMPLES.push({ id: "HG-T105", name: "Topo sample", date: "2026-12-05", status: "new", kind: "topo", thick: 25.4, rough: 31.75, code: "t2_4299500_-12219000_4288500_-12201000_m_l_walnut_sm_f",
  x: { thick: "t25", finish: "shaded", resin: "teal", eng: { where: "rim", l1: "CRATER LAKE", l2: "OREGON", coords: true } },
  summary: { place: "Crater Lake · 1\" framed, shaded, teal resin, frame words", finish: "Shaded (stained valleys, bright peaks)", lakes: "Lagoon teal resin", engrave: "On the frame: CRATER LAKE / OREGON / + coordinates" } });
SAMPLE.push(...TOPO_SAMPLES);
// pet portrait sample: a simple dome-shaped "pet" so the carving pipeline can be checked without a customer photo
{ const w = 120, h = 150, d = new Uint8Array(w * h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const head = ((i - 60) / 40) ** 2 + ((j - 62) / 46) ** 2, earL = ((i - 26) / 14) ** 2 + ((j - 40) / 30) ** 2, earR = ((i - 94) / 14) ** 2 + ((j - 40) / 30) ** 2, eye = Math.min(((i - 46) / 6) ** 2 + ((j - 55) / 6) ** 2, ((i - 74) / 6) ** 2 + ((j - 55) / 6) ** 2), nose = ((i - 60) / 9) ** 2 + ((j - 80) / 7) ** 2;
    let v = head < 1 ? 70 + 150 * Math.sqrt(1 - head) : earL < 1 || earR < 1 ? 90 : j > 100 && Math.abs(i - 60) < 34 ? 110 : 0; if (eye < 1 && v) v -= 60; if (nose < 1) v += 30; d[j * w + i] = Math.max(0, Math.min(255, v)); }
  let b = ""; for (const v of d) b += String.fromCharCode(v);
  SAMPLE.push({ id: "HG-D204", name: "Pet sample", date: "2026-12-05", status: "new", kind: "topo", pet: { w, h, b64: btoa(b) }, px: { size: "s6", orient: "l", edge: "f", wood: "walnut" }, x: {}, code: "pet_0_0_0_0_s6_l_walnut_sm_f", thick: 19.05, rough: 19.05,
    summary: { place: "Pet portrait · Biscuit", size: '6×6"', wood: "Black walnut", edge: "Framed (flat rim)" } }); }
// made-to-order samples: only the design is stored; make.mjs rebuilds the cut files (same code as the pages and checkout)
SAMPLE.push({ id: "HG-P201", name: "Dana W.", date: "2026-12-05", status: "new", kind: "make", product: "plaque", thick: 19.05, d: { num: "1847", street: "Birch Lane", size: "m", wood: "walnut", shape: "soft", fill: "black", icon: "mountain" } },
  { id: "HG-S202", name: "Rob M.", date: "2026-12-05", status: "new", kind: "make", product: "serving", thick: 19.05, d: { size: "m", wood: "cherry", shape: "rect", handles: "cut", divide: "two", text: "The Mellos" } },
  { id: "HG-F203", name: "Kai L.", date: "2026-12-05", status: "new", kind: "make", product: "flight", thick: 19.05, d: { layout: "sig", count: "5", wood: "walnut", text: "Tap Room" } },
  { id: "HG-N204", name: "Erin P.", date: "2026-12-24", status: "new", kind: "make", product: "sign", thick: 19.05, d: { name: "The Parkers", sub: "Est. 2019", size: "m", wood: "oak", fill: "black", shape: "soft" } },
  { id: "HG-K205", name: "Theo B.", date: "2026-12-24", status: "new", kind: "make", product: "knife", thick: 19.05, d: { size: "m", wood: "walnut", shape: "round", mount: "keyhole" } },
  { id: "HG-C206", name: "Mia S.", date: "2026-12-24", status: "new", kind: "make", product: "coaster", thick: 9.525, rough: 12.7, d: { count: "4", shape: "round", rim: "well", wood: "cherry", art: "mountain" } });
const TOPO_R = {}, TOPO_PENDING = {}; let SPLIT = (() => { try { return JSON.parse(localStorage.getItem("hg_split")) || false; } catch { return false; } })();
const TOPO_RELIEF = { 19.05: 12.7, 25.4: 19.05, 38.1: 25.4 };   // finished thickness → deepest carve; > 12.7 needs a long-reach ball nose
const topoKey = o => `${o.id}|${o.thick}|${o.rough}|${SPLIT ? 1 : 0}`;
const topoRes = o => { const r = TOPO_R[topoKey(o)]; return r && r.ok ? r : null; };
function topoRun(o) {
  const key = topoKey(o); if (TOPO_R[key] || TOPO_PENDING[key]) return;
  TOPO_PENDING[key] = true;
  const w = new Worker("topo/worker.mjs", { type: "module" }), tools = Object.fromEntries(Object.entries(TOOLS).map(([k, t]) => [k, { ...t }]));
  w.onmessage = e => { TOPO_R[key] = e.data; delete TOPO_PENDING[key]; w.terminate(); render(); };
  w.onerror = e => { TOPO_R[key] = { error: e.message || "Cut job failed" }; delete TOPO_PENDING[key]; w.terminate(); render(); };
  if (o.pet) { import("./pets.mjs").then(P => { const hm = P.decodeHM(o.pet), x = o.px || {}; if (!hm) { TOPO_R[key] = { error: "Bad pet height map" }; delete TOPO_PENDING[key]; render(); return; }
      const big = !P.PET.sizes[x.size]; w.postMessage({ id: o.id, portrait: { hm, order: { size: x.size || "s6", orient: x.orient || "l", edge: x.edge || "f", style: "sm", wood: x.wood } }, opt: big ? { thickMm: o.thick, roughStockMm: o.rough, maxReliefMm: 9, sizeIn: { s: [10, 8], m: [14, 11], q: [12, 12] }, tools, maxLines: SPLIT ? 200000 : 0 } : { ...P.PET_CUT, thickMm: o.thick, roughStockMm: o.thick, sizeIn: P.petSizeIn, tools: { ...tools, ball: { ...P.PET_FINE } }, maxLines: SPLIT ? 200000 : 0 } }); }); return; }
  w.postMessage({ id: o.id, code: o.code, opt: { lakes: !!o.x?.resin, thickMm: o.thick, roughStockMm: o.rough, maxReliefMm: TOPO_RELIEF[o.thick] || Math.min(12.7, o.thick - 6.35), tools, maxLines: SPLIT ? 200000 : 0 } });
}
const PET_IN = { s: [10, 8], m: [14, 11], q: [12, 12], s5: [5, 5], s6: [6, 6], p68: [8, 6], s8: [8, 8] };
const topoSize = o => { const f = String(o.code || "").split("_"), [a, b] = (o.pet ? PET_IN[f[5]] : C.sizeIn[f[5]]) || C.sizeIn.m; return f[6] === "p" ? [b, a] : [a, b]; };
let RETURNS = []; let REMOTE = [], FULL = {}, TOKEN = sessionStorage.getItem("hg_admin") || "";
let MK = null; import("./make.mjs").then(m => { MK = m; ORDERS = allOrders(); try { render(); } catch {} });
function makeToGame(o) {
  if (!MK) return null;
  if (o.product === "tap" && o.d) { const sm = MK.makeSummary("tap", MK.cleanMake("tap", o.d)), wood = (C.woods.find(w => w.id === o.d.wood) || {}).name || o.d.wood;
    return { ...o, kind: "game", makeKind: "tap", pack: [`${o.d.qty} tap handle${+o.d.qty > 1 ? "s" : ""}: ${sm.method}`, sm.text, "Check the threads on a real tap before packing"], parts: [{ key: "board", label: sm.product + " · " + sm.size + " · " + sm.method, wood: o.d.wood, W: 50, H: 50, T: 50, jobs: [] }],
      summary: { ...(o.summary || {}), game: sm.product, size: sm.size, wood, thick: "—", fill: "Natural", engrave: o.d.text || "—" } }; }
  if (!o.d) return { ...o, kind: "game", makeKind: o.product, parts: [{ key: "board", label: o.summary?.product || "Made to order", wood: "", W: 300, H: 200, T: 19.05 }], summary: { ...(o.summary || {}), game: o.summary?.product || "Made to order" } };
  const r = MK.makeJobs(o.product, o.d, o.id), p = r.part, sm = MK.makeSummary(o.product, r.part && MK.cleanMake(o.product, o.d));
  const jobs = Object.entries(r.jobs).filter(([, j]) => !j.skip).map(([k, j]) => ({ k, n: MK.MAKE_JOB_NAMES[k], tool: k, rpm: "", min: j.min, code: j.code }));
  const wood = (C.woods.find(w => w.id === p.wood) || {}).name || p.wood;
  return { ...o, kind: "game", makeKind: o.product, pack: p.pack, parts: [{ key: "board", label: sm.product, wood: p.wood, W: p.W, H: p.H, T: p.T, jobs, svg: MK.partSVG ? MK.partSVG(p) : "" }],
    summary: { ...(o.summary || {}), game: sm.product, size: sm.size, wood, thick: p.T < 10 ? '3/8"' : '3/4"', fill: sm.fill ? (sm.fill === "Natural (no paint)" ? "Natural" : sm.fill + " paint") : "Natural", engrave: sm.text || "—" } };
}
function normalize(o) {
  if (o.kind === "make") o = makeToGame(o) || o;
  const kind = o.kind || "board", thick = o.thick ?? o.stock ?? 19.05;
  const rough = store.get("hg_rough", {})[o.id] ?? o.rough ?? 25.4;
  return { ...o, kind, thick, rough, status: store.get("hg_status", {})[o.id] || o.status || "new", sample: SAMPLE.includes(o) };
}
function allOrders() { return [...REMOTE, ...(C.api ? [] : [...store.get("hg_orders", []), ...SAMPLE])].filter(o => o.kind !== "make" || MK).map(normalize); }
let ORDERS = allOrders(), CUR = ORDERS[0]?.id, SEL = new Set(), PATHS = true, PART = 0;
// a game order is several blanks (board + piece sheets); each one is cut like a tray-builder job
const isJobs = o => o.kind === "tray" || o.kind === "part";
function view(o, i = 0) {
  if (o.kind !== "game") return o; const p = (o.parts || [])[i] || o.parts[0];
  return { ...o, kind: "part", parentKind: "game", partKey: p.key, partLabel: p.label, partIndex: i, thick: p.T, jobs: p.jobs, svg: p.svg || o.svg,
    summary: { ...o.summary, W: p.W, H: p.H, size: o.summary?.size, wood: (C.woods.find(w => w.id === p.wood) || {}).name || p.wood } };
}
const viewsOf = o => o.kind === "game" ? (o.parts || []).map((_, i) => view(o, i)) : [o];
const cur = () => ORDERS.find(x => x.id === CUR);
async function api(path, opts = {}) {
  const r = await fetch(C.api + path, { ...opts, headers: { "content-type": "application/json", authorization: "Bearer " + TOKEN, ...(opts.headers || {}) } });
  if (r.status === 401) { TOKEN = ""; sessionStorage.removeItem("hg_admin"); render(); throw new Error("Wrong password"); }
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || r.statusText);
  return r.json();
}
async function loadRemote() {
  if (!C.api || !TOKEN) return;
  try { REMOTE = (await api("/orders")).orders || []; RETURNS = (await api("/returns").catch(() => ({}))).returns || []; ORDERS = allOrders(); CUR = CUR && cur() ? CUR : ORDERS[0]?.id; render(); }
  catch (e) { $("#loginMsg") && ($("#loginMsg").textContent = e.message); }
}
async function full(o) {          // remote list is summaries; fetch the cut files when opened
  if (!C.api || o.jobs || o.d || o.parts?.[0]?.jobs || FULL[o.id]) return FULL[o.id] ? normalize({ ...o, ...FULL[o.id] }) : o;
  FULL[o.id] = (await api("/orders?id=" + encodeURIComponent(o.id))).order; return normalize({ ...o, ...FULL[o.id] });
}
async function setStatus(id, s) {
  if (C.api && REMOTE.some(r => r.id === id)) { try { await api("/orders", { method: "PATCH", body: JSON.stringify({ id, status: s }) }); REMOTE = REMOTE.map(r => r.id === id ? { ...r, status: s } : r); } catch (e) { alert(e.message); } }
  else { const st = store.get("hg_status", {}); st[id] = s; store.set("hg_status", st); if (s === "shipped") { const sh = store.get("hg_ship", {}); sh[id] = { ...(sh[id] || {}), at: (sh[id] || {}).at || new Date().toISOString().slice(0, 10) }; store.set("hg_ship", sh); } }
  ORDERS = allOrders(); render();
}
async function setShip(id, carrier, tracking) {
  if (C.api && REMOTE.some(r => r.id === id)) { try { await api("/orders", { method: "PATCH", body: JSON.stringify({ id, carrier, tracking }) }); if (FULL[id]) Object.assign(FULL[id], { carrier, tracking }); } catch (e) { alert(e.message); } }
  else { const sh = store.get("hg_ship", {}); sh[id] = { ...(sh[id] || {}), carrier, tracking }; store.set("hg_ship", sh); }
}
const shipOf = o => ({ carrier: o.carrier || "", tracking: o.tracking || "", ...(store.get("hg_ship", {})[o.id] || {}) });
const shipBox = o => { const sh = shipOf(o); return `<div class="shipbox"><b>Shipping</b><select data-carrier aria-label="Carrier">${["", "USPS", "UPS", "FedEx"].map(c => `<option value="${c}" ${c === sh.carrier ? "selected" : ""}>${c || "Carrier…"}</option>`).join("")}</select>
  <input data-tracking placeholder="Tracking number" value="${esc(sh.tracking)}" aria-label="Tracking number"><small>Customers see this on the Track Order page${o.status === "shipped" ? "" : " once the status is “shipped”"}.</small></div>`; };
function setRough(id, v) { const m = store.get("hg_rough", {}); m[id] = v; store.set("hg_rough", m); ORDERS = allOrders(); render(); }

/* ---------- geometry ---------- */
function geom(o) {
  if (o.kind === "topo") { const r = topoRes(o), [wi, hi] = topoSize(o), L = r ? r.layout : { Lw: Math.max(wi, hi) * IN, Lh: Math.min(wi, hi) * IN, m: MARGIN };
    return { w: L.Lw, h: L.Lh, r: 6, T: o.thick, rough: o.rough, m: L.m, bw: L.bw || L.Lw + 2 * L.m, bh: L.bh || L.Lh + 2 * L.m, cx: L.Lw / 2 + L.m, cy: L.Lh / 2 + L.m }; }
  if (isJobs(o)) { const w = o.summary.W, h = o.summary.H; return { w, h, r: 12, T: o.thick, rough: o.rough, m: TRAY_MARGIN, bw: w + TRAY_MARGIN * 2, bh: h + TRAY_MARGIN * 2, cx: w / 2 + TRAY_MARGIN, cy: h / 2 + TRAY_MARGIN }; }
  const [wi, hi] = C.sizeIn[o.d.size], w = wi * IN, h = hi * IN;
  const r = { soft: 15, round: Math.min(w, h) * 0.18, square: 1.5 }[o.d.corner];
  return { w, h, r, T: o.thick, rough: o.rough, m: MARGIN, bw: w + MARGIN * 2, bh: h + MARGIN * 2, cx: w / 2 + MARGIN, cy: h / 2 + MARGIN };
}
function rr(cx, cy, w, h, r, off = 0, seg = 10) {
  const W = w / 2 + off, H = h / 2 + off, R = Math.max(0.1, r + off), pts = [];
  [[W - R, H - R, 0], [-W + R, H - R, 90], [-W + R, -H + R, 180], [W - R, -H + R, 270]].forEach(([x, y, a0]) => {
    for (let i = 0; i <= seg; i++) { const a = (a0 + i * 90 / seg) * Math.PI / 180; pts.push([cx + x + R * Math.cos(a), cy + y + R * Math.sin(a)]); }
  });
  pts.push(pts[0]); return pts;
}
function rrSpan(cx, cy, w, h, r, y) {
  const W = w / 2, H = h / 2, dy = Math.abs(y - cy); if (dy > H) return null;
  let dx = W; if (dy > H - r) dx = W - r + Math.sqrt(Math.max(0, r * r - (dy - (H - r)) ** 2));
  return [cx - dx, cx + dx];
}

/* ---------- toolpath ops ---------- */
function rasterRR(tool, cx, cy, w, h, r, zTop, zBot, label) {
  const R = tool.dia / 2, iw = w - 2 * R, ih = h - 2 * R, ir = Math.max(0, r - R), step = tool.dia * tool.step, out = [];
  if (iw <= 0 || ih <= 0 || zTop - zBot < 0.01) return null;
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
function maskRaster(tool, g, draw, depth, label, zTop) {
  const PX = 2, cw = Math.ceil(g.w * PX), ch = Math.ceil(g.h * PX);
  const c = document.createElement("canvas"); c.width = cw; c.height = ch; const x = c.getContext("2d");
  x.setTransform(PX, 0, 0, -PX, 0, ch); x.fillStyle = "#000"; draw(x, g.w, g.h);
  const data = x.getImageData(0, 0, cw, ch).data, on = (mx, my) => { const px = Math.round(mx * PX), py = Math.round(ch - my * PX); if (px < 0 || py < 0 || px >= cw || py >= ch) return false; return data[(py * cw + px) * 4 + 3] > 128; };
  const R = tool.dia / 2, step = tool.dia * tool.step, segs = [];
  for (let y = R * 0.6; y < g.h; y += step) {
    let run = null; for (let mx = 0; mx <= g.w; mx += 0.5) {
      const ok = on(mx, y) && on(mx - R * 0.6, y) && on(mx + R * 0.6, y);
      if (ok && run === null) run = mx; if (!ok && run !== null) { if (mx - run > 0.4) segs.push([[run + g.m, y + g.m], [mx - 0.5 + g.m, y + g.m]]); run = null; }
    }
    if (run !== null) segs.push([[run + g.m, y + g.m], [g.w + g.m, y + g.m]]);
  }
  if (!segs.length) return null;
  const out = [];
  for (let z = zTop - tool.doc; ; z -= tool.doc) { z = Math.max(z, zTop - depth); out.push({ segs, z }); if (z <= zTop - depth) break; }
  return { tool, label, passes: out };
}
function surfaceOp(g) {   // full blank, rough → finished thickness
  const S = TOOLS.surf;
  return rasterRR(S, g.bw / 2, g.bh / 2, g.bw + S.dia, g.bh + S.dia, 1, g.rough, g.T, `Surface ${g.rough} → ${+g.T.toFixed(2)} mm`);
}

let SHP = null; import("./shapes.mjs").then(m => { SHP = m; try { render(); } catch {} });
let EF = null; import("./engrave-fonts.mjs").then(m => { EF = m; try { render(); } catch {} });
let ARTM = null; import("./engrave-art.mjs").then(m => { ARTM = m; try { render(); } catch {} });
function planBoard(o) {
  const g = geom(o), d = o.d, top = g.T, S = TOOLS, P = { surf: [], d18: [], v90: [], e14: [], round: [] };
  P.surf.push(surfaceOp(g));
  const inset = 19, pk = { w: g.w - inset * 2, h: g.h - inset * 2, r: Math.max(6, g.r - inset) }, pkDepth = Math.min(6, top * 0.4);
  if (d.type === "tray") {
    const regions = d.extra.includes("pocket") ? [{ cx: g.cx - 32, w: pk.w - 64 }, { cx: g.cx + pk.w / 2 - 22, w: 44 }] : [{ cx: g.cx, w: pk.w }];
    regions.forEach((rg, i) => {
      const op = rasterRR(S.surf, rg.cx, g.cy, rg.w, pk.h, pk.r, top, top - pkDepth, `Hog tray pocket${regions.length > 1 ? " " + (i + 1) : ""} (${pkDepth.toFixed(1)} mm)`); if (op) P.surf.push(op);
      P.e14.push(contour({ ...S.e14, doc: 2 }, rr(rg.cx, g.cy, rg.w, pk.h, pk.r, -S.e14.dia / 2), top, top - pkDepth, "Clean pocket walls & corners"));
    });
  }
  // shaped charcuterie / cutting boards: the outline comes from shapes.mjs (same as the 3D preview)
  const SO = (d.type === "charcuterie" || d.type === "cutting") && d.shape && d.shape !== "rect" && SHP ? SHP.boardOutline(d.shape, g.w, g.h, d.corner) : null;
  const at = (P0, off = 0) => { const Q = off ? SHP.offsetPoly(P0, off) : P0, R = Q.map(q => [q[0] + g.cx, q[1] + g.cy]); return [...R, R[0]]; };
  const fw = SO ? SO.box[0] : g.w, fh = SO ? SO.box[1] : g.h;   // safe rectangle for carved features
  const carved = d.type === "charcuterie" && d.tier === "specific";
  if (carved) {                                        // dip well + cracker channel (matches the preview on the site)
    const wd = Math.min(8, top * 0.45), m = 34;
    P.e14.push(rasterRR(S.e14, g.cx + fw / 2 - m - 40, g.cy + fh / 2 - m - 40, 80, 80, 40, top, top - wd, `Dip well Ø80 (${wd.toFixed(1)} mm deep)`));
    const cw = Math.min(fw * 0.5, 190);
    P.e14.push(rasterRR(S.e14, g.cx - fw / 2 + m + cw / 2, g.cy - fh / 2 + m + 17, cw, 34, 17, top, top - 6, "Cracker channel (6 mm deep)"));
  }
  const chef = d.type === "cutting" && d.tier === "specific";
  if ((d.type === "charcuterie" || d.type === "cutting") && (d.extra.includes("groove") || carved || chef))
    P.e14.push(contour({ ...S.e14, doc: 2 }, SO ? at(SO.pts, -15) : rr(g.cx, g.cy, g.w - 30, g.h - 30, Math.max(8, g.r - 15)), top, top - 4, "Juice groove (4 mm)"));
  if ((d.type === "charcuterie" || d.type === "cutting") && (d.extra.includes("handles") || chef) && !(SO && ["paddle", "round"].includes(d.shape)))
    [-1, 1].forEach(s => P.e14.push(rasterRR(S.e14, g.cx + s * (SO ? fw / 2 + 4 : g.w / 2 - 28), g.cy, 22, 90, 10.9, top, -0.3, "Handle slot (through)")));
  if (SO && d.shape === "paddle") P.e14.push(rasterRR(S.e14, g.cx + SO.w / 2 - 22, g.cy, 14, 14, 7, top, -0.3, "Hang hole Ø14 (through)"));
  if (d.type === "game" && d.tier === "specific" && (d.game === "chess" || d.game === "checkers")) {
    const op = maskRaster(S.e14, g, (x, W, H) => { const sz = Math.min(W, H) - 40, q = sz / 8, x0 = (W - sz) / 2, y0 = (H - sz) / 2;
      for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) if ((i + j) % 2) x.fillRect(x0 + i * q, y0 + j * q, q, q); }, 1.2, "Dark squares (1.2 mm — fill w/ stain or epoxy)", top);
    if (op) P.e14.push(op);
  }
  P.e14.push(contour(S.e14, SO ? at(SO.pts, S.e14.dia / 2) : rr(g.cx, g.cy, g.w, g.h, g.r, S.e14.dia / 2), top, -0.3, `Outside cutout${SO ? " · " + SHP.SHAPES[d.shape].n.toLowerCase() : ""} (tabs hold the board)`, { z: 3, w: 8, n: 4 }));
  { const rp = SO ? at(SO.pts, S.round.dia / 2) : rr(g.cx, g.cy, g.w, g.h, g.r, S.round.dia / 2); P.round.push({ tool: S.round, label: "Roundover top edge (2 light passes)", passes: [{ pts: rp, z: top - S.round.radius * 0.5 }, { pts: rp, z: top - S.round.radius }] }); }
  if (d.type === "tray") P.round.push({ tool: S.round, label: "Soften pocket rim", passes: [{ pts: rr(g.cx, g.cy, pk.w, pk.h, pk.r, -S.round.dia / 2), z: top - 1.5 }] });
  const txt = (d.text || "").trim();
  const fine = maskRaster(S.d18, g, (x, W, H) => {
    if (d.type === "game" && d.game === "cribbage" && d.tier === "specific") for (let t = 0; t < 3; t++) for (let i = 0; i < 60; i++) { x.beginPath(); x.arc(30 + i * ((W - 60) / 59) + Math.floor(i / 5) * 0.6, H / 2 - 18 + t * 18, 1.8, 0, 7); x.fill(); }
    if (d.type === "game" && d.game === "backgammon" && d.tier === "specific") { const pw = (W - 40) / 13; for (let i = 0; i < 12; i++) { const bx = 20 + pw * i + (i > 5 ? pw : 0); [[20, 1], [H - 20, -1]].forEach(([y, s], k) => { if ((i + k) % 2) { x.beginPath(); x.moveTo(bx, y); x.lineTo(bx + pw, y); x.lineTo(bx + pw / 2, y + s * (H - 40) * 0.42); x.fill(); } }); } }

  }, 1.0, d.type === "tray" ? "Engrave text on pocket floor (1 mm)" : "Engrave text / detail (1 mm)", d.type === "tray" ? top - pkDepth : top);
  if (fine) P.d18.push(fine);
  if (d.art && d.type !== "game" && ARTM && ARTM.ART[d.art]) {   // engraved art, V-bit, above the lettering
    const sz = Math.min(g.w, g.h) * 0.3, cy = g.cy + (txt ? sz * 0.42 : 0);
    P.v90.push({ tool: S.v90, label: `Engrave art: ${ARTM.ART[d.art].n} · ${sz.toFixed(0)} mm, 1 mm deep`, passes: ARTM.artLines(d.art, g.cx, cy, sz).map(l => ({ pts: l, z: top - 1.0 })) });
  }
  if (txt && EF) {                                     // single-stroke lettering, one V-bit pass per line: crisp at any size, no small bit
    const game = d.type === "game", hmm = game ? 8 : 14, zf = d.type === "tray" ? top - pkDepth : top, cy = d.art && !game ? g.cy - Math.min(g.w, g.h) * 0.2 : d.type === "tray" || !game ? g.cy : g.cy - g.h / 2 + 10;
    const { lines, h } = EF.engraveLines(txt, { serif: "classic", sans: "modern", script: "script", italic: "italic" }[d.font] || "classic", g.cx, cy, hmm, g.w - (carved && g.h < 240 ? 240 : 60));
    P.v90.push({ tool: S.v90, label: `Engrave "${txt}" · ${({ serif: "Classic", sans: "Modern", script: "Script", italic: "Italic" })[d.font] || "Classic"} · ${h.toFixed(0)} mm letters, 0.6 mm deep`, passes: lines.map(l => ({ pts: l.pts, z: zf - 0.6 })) });
  }
  return { g, P: Object.fromEntries(Object.entries(P).map(([k, v]) => [k, v.filter(Boolean)])) };
}

/* ---------- G-code ---------- */
const f = n => (Math.round(n * 1000) / 1000).toString();
function gcodeOps(ops, T, lines) {
  const safe = T + 5;
  ops.forEach(op => {
    lines.push(`; --- ${op.label} ---`);
    op.passes.forEach(p => {
      const zTop = Math.max(T, p.z) + 5;
      (p.segs || [p.pts]).forEach(pts => {
        lines.push(`G0 Z${f(Math.max(safe, zTop))}`, `G0 X${f(pts[0][0])} Y${f(pts[0][1])}`, `G1 Z${f(p.z)} F${op.tool.plunge}`);
        if (!p.tabs) { for (let i = 1; i < pts.length; i++) lines.push(`G1 X${f(pts[i][0])} Y${f(pts[i][1])} F${op.tool.feed}`); return; }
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
const header = (tool, title) => [`; Handgrain — ${title}`, `; TOOL: ${tool.name} (DeWalt ${tool.rpm})`, "; ZERO: X/Y = jig corner (blank front-left), Z = SPOILBOARD top", "G21 G90 G17", "M3 S18000 ; router ON (manual on X-Carve)", "G4 P3"];
const footer = T => [`G0 Z${f(T + 15)}`, "M5", "G0 X0 Y0", "M30"];
// tray builder files: strip their header/footer, move origin from board corner to blank corner
function trayBody(code, dx) {
  return code.split("\n").filter(l => !/^(G21|M3|M5|M2|M30|G0 X0 Y0$)/.test(l.trim()) && !/^\(\s*(Handgrain|Tool:|Z zero|Board )/.test(l.trim()))
    .map(l => l.replace(/([XY])(-?\d+(?:\.\d+)?)/g, (_, a, v) => a + f(+v + dx)));
}
function passesOf(o) {   // {key: {ops? , body?, label[], min}}
  const out = {};
  if (o.kind === "topo") { const r = topoRes(o); if (!r) return out; for (const k of r.runOrder) out[k] = { body: r.passes[k].body, labels: r.passes[k].labels, min: r.passes[k].min, files: r.passes[k].files }; return out; }
  if (isJobs(o)) {
    const g = geom(o), s = surfaceOp(g);
    if (s) out.surf = { ops: [s], labels: [s.label], min: estOps([s]) };
    for (const j of o.jobs || []) { const k = TRAY_KEY[j.k]; if (!k) continue; out[k] = { body: trayBody(j.code, TRAY_MARGIN), labels: [(o.kind === "part" ? j.n : TRAY_LABEL[j.k]) || j.n], min: j.min }; }
    return out;
  }
  const { P } = planBoard(o);
  for (const k of PASS_ORDER) if (P[k]?.length) out[k] = { ops: P[k], labels: P[k].map(op => op.label), min: estOps(P[k]) };
  return out;
}
function emit(o, k, lines) { const p = passesOf(o)[k]; if (!p) return false; if (p.ops) gcodeOps(p.ops, o.thick, lines); else lines.push(...p.body); return true; }
function fileFor(o, k) {
  const g = geom(o), l = header(TOOLS[k], `${o.id}${o.partLabel ? " · " + o.partLabel : ""} · ${PASS_NAME[k]}`);
  l.push(`; Blank ${Math.ceil(g.bw)} x ${Math.ceil(g.bh)} mm · rough ${g.rough} mm · finished ${f(g.T)} mm`);
  emit(o, k, l); return [...l, ...footer(Math.max(g.rough, g.T))].join("\n");
}
function batchFor(orders, k) {
  const l = header(TOOLS[k], `BATCH ${PASS_NAME[k]}`); let first = true;
  orders.filter(o => passesOf(o)[k]).forEach(o => {
    const g = geom(o);
    if (!first) l.push("G0 Z45", "M5", "G0 X0 Y350", `M0 ; >>> SWAP BLANK: load ${o.id}${o.partLabel ? " " + o.partLabel : ""} (${Math.ceil(g.bw)}x${Math.ceil(g.bh)}, rough ${g.rough} mm) into jig, router ON, resume`, "M3 S18000", "G4 P3");
    else l.push(`; Load ${o.id} first (${Math.ceil(g.bw)}x${Math.ceil(g.bh)} mm blank)`);
    first = false; l.push(`; ===== ${o.id}${o.partLabel ? " · " + o.partLabel : ""} =====`); emit(o, k, l);
  });
  return [...l, ...footer(40)].join("\n");
}
function estOps(ops) { let t = 0, n = 0; ops.forEach(op => op.passes.forEach(p => (p.segs || [p.pts]).forEach(pts => { n++; for (let i = 1; i < pts.length; i++) t += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]) / op.tool.feed; }))); return Math.max(1, Math.round(t + n * 0.05)); }
// back brand: the Handgrain mark V-carved on the back of each board (flip setup, own zero)
let BR = null; const brandMod = () => BR ? Promise.resolve(BR) : import("./brand.mjs").then(m => (BR = m));
const coordsOf = code => { const f = String(code).split("_"), n = +f[1] / 1e5, w = +f[2] / 1e5, s2 = +f[3] / 1e5, e = +f[4] / 1e5, la = (n + s2) / 2, lo = (w + e) / 2; return `${Math.abs(la).toFixed(3)}°${la >= 0 ? "N" : "S"} ${Math.abs(lo).toFixed(3)}°${lo >= 0 ? "E" : "W"}`; };
// store orders: nothing to cut, just pick, pack and ship
function renderStoreOrder(o) {
  const it = o.items || [];
  $("#detail").innerHTML = `
    <div class="dhead"><h2>${esc(o.id)} <small>${esc(o.name)} · ${esc(o.date)}</small></h2>
      <select data-status aria-label="Status">${["new", "cutting", "finishing", "shipped"].map(s => `<option ${s === o.status ? "selected" : ""}>${s}</option>`).join("")}</select></div>
    ${shipBox(o)}<p class="muted" style="margin:.2rem 0 1rem">Ready-to-ship order from the store. Nothing to cut: pull it from the shelf.</p>
    <div class="passes">${it.map((l, i) => `<div class="pass" style="--c:#3f5a40"><span class="n">${i + 1}</span><div class="pbody" style="display:flex;gap:1rem;align-items:center">
      <img src="img/store/${esc(l.id)}.jpg" alt="" style="width:64px;aspect-ratio:4/5;object-fit:cover;border-radius:8px" onerror="this.remove()"><div><b>${l.qty} × ${esc(l.name)}</b><small>${esc(l.wood || "")}</small></div></div>
      <div class="pend"><span>$${(+l.price * l.qty).toFixed(2).replace(/\.00$/, "")}</span></div></div>`).join("")}</div>
    <div class="cols"><details class="setup" open><summary>Pack &amp; ship</summary><ol class="checks">
      <li>Pull each piece, check it over in good light</li><li>Fresh coat of oil/wax on wood pieces, buff dry</li>
      <li>Care card + thank-you note <button class="btn ghost sm" data-card>Print card</button></li><li>Wrap in paper, box, ship (free shipping)</li>
      <li>Mark the piece sold in store-items.mjs (stock − ${it.reduce((a, l) => a + l.qty, 0)})</li></ol></details>
      <details class="setup" open><summary>Ship to</summary><p>${esc(o.name)}<br>${esc(o.address || "Address comes with the Stripe payment")}<br><small>${esc(o.email || "")}</small></p></details></div>`;
}
// topo: how deep each bit goes below the top vs how long it cuts (from engine 1.1's r.reach)
function reachTable(reach) {
  const rows = Object.entries(reach || {}).filter(([, v]) => v && v.depthMm > 0);
  if (!rows.length) return "";
  const necked = k => { const t = TOOLS[k] || {}; return t.shankDia > t.dia; };   // 1/8" bits on a 1/4" shank: the shank can rub
  const over = ([k, v]) => v.locMm && v.depthMm > v.locMm;
  const long = rows.some(r => over(r) && necked(r[0]));
  return `<details class="setup reach"${long ? " open" : ""}><summary>Bit reach${long ? ' <b class="warnc">· a longer bit helps</b>' : ""}</summary><table><tr><th>Pass</th><th>Bit</th><th>Deepest cut</th><th>Cutting length</th><th></th></tr>
    ${rows.map(([k, v]) => `<tr><td>${esc(PASS_NAME[k] || k)}</td><td>${esc(v.tool || TOOLS[k]?.name || "")}</td><td>${f(v.depthMm)} mm</td><td>${v.locMm ? f(v.locMm) + " mm" : "—"}</td><td>${!over([k, v]) ? "✓" : necked(k) ? `<span class="warnc">needs ${f(Math.ceil(v.depthMm + 1))} mm flute</span>` : `✓ <small class="muted">${f(Math.ceil(v.depthMm + 6))} mm+ stickout</small>`}</td></tr>`).join("")}</table>
    <small class="muted">Edit <code>loc</code> / <code>shankDia</code> in shop.js TOOLS to match your real bits; the engine plans around them.</small></details>`;
}
function brandInfo(o, g) {
  if (!BR) return null;
  if (o.kind === "part" && !(o.thick >= 12)) return null;        // 3/8" piece stock: meeples, tiles, tokens
  const w = (g.bw || 0) - 2 * MARGIN, h = (g.bh || 0) - 2 * MARGIN;
  if (!BR.brandable(w, h)) return null;
  const width = Math.round(BR.brandWidth(w, h));
  const e = o.x?.eng, text = e?.where === "back" ? [e.l1, e.l2, e.coords && o.code ? coordsOf(o.code) : ""].filter(Boolean) : [];
  return { width, text, min: BR.brandMinutes({ width, text }), svg: BR.brandSVG({ width, text }) };
}
function cardData(o) {
  const s = o.summary || {}, wid = o.d?.wood || o.wood || s.wood, w = (C.woods || []).find(x => x.id === wid);
  if (o.kind === "store") return { name: o.name, item: (o.items || []).map(l => (l.qty > 1 ? l.qty + " × " : "") + l.name).join(", ").slice(0, 60), wood: [...new Set((o.items || []).map(l => l.wood))].join(", ").slice(0, 40), id: o.id, kind: "board" };
  const item = o.kind === "tray" ? "Custom rolling tray" : o.kind === "topo" ? `${s.place || "Topo"} topo map` : o.kind === "board" ? (o.d?.type === "game" ? "Game board" : o.d?.type === "cutting" ? "Cutting board" : "Charcuterie board")
    : (o.kind === "game" || o.parentKind === "game") ? (s.game || "Game board") : "Hardwood board";
  const kind = o.kind === "board" ? (o.d?.type === "game" ? "game" : "board") : (o.kind === "game" || o.parentKind === "game") ? "game" : o.kind;
  return { name: o.name, item, wood: (w && w.name) || s.wood || "", id: o.id, kind, paint: o.kind === "topo" && !!String(o.code || "").split("_")[10],
    knife: (o.d?.extra || []).some(e => e === "knife" || e === "knives") };
}
/* ---------- files: one builder for downloads and for the Machine page (same names, same text) ---------- */
// the topo engine numbers its files 1..n in its own run order; renumber to the shop's pass numbers so extras (frame text) slot in before the cut out
const topoName = (name, k) => name.replace(new RegExp(`_(\\d+)_${k}(?=[._])`), `_${PASS_ORDER.indexOf(k) + 1}_${k}`);
const XNUM = { rim: PASS_ORDER.indexOf("v90") + 1, brand: PASS_ORDER.length + 1, coasters: PASS_ORDER.length + 2, lid: PASS_ORDER.length + 3 };   // box layer 2 = lid + 1   // frame text before the cut out, brand after everything, coasters on their own blank
// matching lid (second blank, same board): built from the tray's size by make.mjs; XY zero = the lid blank's front-left corner
function lidFiles(o) { const W = o.summary?.W, H = o.summary?.H; if (!W || !MK) return [];
  const L = o.box ? MK.lidJobs(W, H, o.box.lidT, o.lid?.text || "", "classic", o.id, o.box.recess) : MK.lidJobs(W, H, o.thick, o.lid?.text || "", "classic", o.id);
  return Object.entries(L.jobs).filter(([, j]) => !j.skip).map(([k, j], i) => ({ name: `${o.id}_${XNUM.lid}${String.fromCharCode(97 + i)}_lid-${k}.nc`, text: j.code, min: j.min })); }
async function orderFiles(which = "all") {
  const base = normalize({ ...cur(), ...(FULL[CUR] || {}) }), o = view(base, PART), out = [];
  const tag = `${o.id}${o.partKey ? "_" + o.partKey : ""}`;
  const want = k => which === "all" || which === k;
  if (base.kind === "topo") {
    const r = topoRes(cur()); if (!r) throw new Error("The topo files are still being built. Try again in a few seconds.");
    PASS_ORDER.forEach(k => { if (r.passes[k] && want(k)) out.push(...r.passes[k].files.map(f => ({ name: topoName(f.name, k), text: f.text }))); });
  } else {
    const ps = passesOf(o); PASS_ORDER.forEach(k => { if (ps[k] && want(k)) out.push({ name: `${tag}_${PASS_ORDER.indexOf(k) + 1}_${k}.nc`, text: fileFor(o, k) }); });
  }
  if (want("rim") && base.kind === "topo" && base.x?.eng?.where === "rim" && base.code) {
    const T2 = await import("./topoextras.mjs"); out.push({ name: `${o.id}_${XNUM.rim}_frame-text.nc`, text: T2.rimFile({ id: o.id, code: base.code, eng: base.x.eng, thick: base.thick, tool: TOOLS.v90 }) }); }
  if (want("coasters") && base.kind === "board" && (base.d?.extra || []).some(e => e.startsWith("coasters"))) {
    const n = +base.d.extra.find(e => e.startsWith("coasters")).slice(8); out.push({ name: `${o.id}_${XNUM.coasters}_coasters.nc`, text: coasterFile(base, n) }); }
  if (want("lid") && base.kind === "tray" && base.lid && MK) out.push(...lidFiles(base));
  if (want("box") && base.kind === "tray" && base.box) base.box.layers.forEach((j, i) => out.push({ name: `${o.id}_${XNUM.lid + 1}${String.fromCharCode(97 + i)}_layer2-${j.k}.nc`, text: j.code }));
  if (want("brand")) { const B = await brandMod(), bi = brandInfo(o, geom(o)); if (bi) out.push({ name: `${tag}_${XNUM.brand}_brand.nc`, text: B.brandFile({ id: o.id, title: o.name, width: bi.width, text: bi.text }) }); }
  return out;
}
function batchFiles() {
  const sel = ORDERS.filter(x => SEL.has(x.id)).flatMap(o => viewsOf(normalize({ ...o, ...(FULL[o.id] || {}) })));
  return PASS_ORDER.filter(k => sel.some(o => passesOf(o)[k])).map(k => ({ name: `batch_${PASS_ORDER.indexOf(k) + 1}_${k}.nc`, text: batchFor(sel, k) }));
}
// Machine page hand-off: reuse its tab if it's open (never reload it mid-job), else open it, then post the files
const HGBC = (() => { try { return new BroadcastChannel("hg-sender"); } catch { return null; } })();
let SENDER_WAIT = null;
if (HGBC) HGBC.onmessage = e => { const d = e.data || {}; if (d.type === "hg-sender-ready" && SENDER_WAIT) { const f = SENDER_WAIT; SENDER_WAIT = null; f(); }
  if (d.type === "hg-got") flash(`${d.n} file${d.n === 1 ? "" : "s"} on the Machine page ▶`); };
function flash(t) { let el = document.getElementById("flash"); if (!el) { el = document.createElement("div"); el.id = "flash"; el.className = "flash"; el.setAttribute("role", "status"); document.body.appendChild(el); }
  el.textContent = t; el.classList.add("on"); clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove("on"), 2600); }
function sendToSender(files) {
  if (!files.length) { flash("Nothing to send for this order"); return; }
  if (!HGBC) { files.forEach((f, i) => setTimeout(() => download(f.name, f.text), i * 400)); flash("This browser can't hand off: files downloaded instead"); return; }
  let w = window.open("", "hg-sender");
  if (!w) { flash("Allow pop-ups for this site to open the Machine page"); return; }
  let fresh = false; try { fresh = w.location.href === "about:blank"; } catch {}
  if (fresh) w.location.href = "sender.html";
  const msg = { type: "hg-jobs", files };
  let sent = false; const go = () => { if (sent) return; sent = true; HGBC.postMessage(msg); };
  SENDER_WAIT = go; HGBC.postMessage({ type: "hg-ping" });
  setTimeout(() => { if (!sent) { SENDER_WAIT = go; HGBC.postMessage({ type: "hg-ping" }); } }, 1500);   // slow first load: ask again
  setTimeout(() => { if (!sent) { SENDER_WAIT = null; flash("The Machine page didn't answer. Open it from the header and drop the files in."); } }, 9000);
  try { w.focus(); } catch {}
  flash(`Sending ${files.length} file${files.length === 1 ? "" : "s"}…`);
}

function download(name, text) { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: "text/plain" })); a.download = name; a.click(); }

/* ---------- drawing ---------- */
function drawPreview(cv, o) {
  if (!cv) return;
  const { g, P } = planBoard(o), wood = C.woods.find(w => w.id === o.d.wood) || C.woods[0];
  const W = cv.clientWidth, H = cv.clientHeight, dpr = devicePixelRatio || 1; cv.width = W * dpr; cv.height = H * dpr;
  const x = cv.getContext("2d"), s = Math.min((W - 30) / g.bw, (H - 30) / g.bh);
  x.setTransform(dpr * s, 0, 0, -dpr * s, dpr * (W - g.bw * s) / 2, dpr * (H + g.bh * s) / 2);
  x.fillStyle = "#e9e0d2"; x.fillRect(0, 0, g.bw, g.bh);
  const poly = pts => { x.beginPath(); pts.forEach((p, i) => i ? x.lineTo(...p) : x.moveTo(...p)); };
  poly(rr(g.cx, g.cy, g.w, g.h, g.r)); x.fillStyle = wood.base; x.fill();
  if (!PATHS) return;
  ["d18", "e14", "round"].forEach(k => P[k].forEach(op => { x.strokeStyle = op.tool.color; x.globalAlpha = 0.8; x.lineWidth = 1.4 / s;
    const p = op.passes[op.passes.length - 1]; (p.segs || [p.pts]).forEach(pts => { poly(pts); x.stroke(); }); }));
  P.v90.forEach(op => { x.strokeStyle = op.tool.color; x.globalAlpha = 0.9; x.lineWidth = 1.2 / s; op.passes.forEach(p => { x.beginPath(); p.pts.forEach((q, i) => i ? x.lineTo(...q) : x.moveTo(...q)); x.stroke(); }); });
  x.globalAlpha = 1;
}
// matching coaster sets (charcuterie add-on): N rounds, 4" across, from 3/8" stock in the board's wood
const PACK_X = { knife: "cheese knife", knives: "cheese knife set of 3", slicer: "cheese slicer", opener: "bottle opener", pizza: "pizza wheel", coasters4: "4 matching coasters", coasters6: "6 matching coasters", coasters8: "8 matching coasters" };
const COASTER = { d: 101.6, T: 9.525, gap: 12, m: 12 };
function coasterPlan(n) { const cols = Math.min(4, n), rows = Math.ceil(n / cols), p = COASTER.d + COASTER.gap;
  return { cols, rows, bw: cols * p - COASTER.gap + COASTER.m * 2, bh: rows * p - COASTER.gap + COASTER.m * 2, at: i => [COASTER.m + COASTER.d / 2 + (i % cols) * p, COASTER.m + COASTER.d / 2 + Math.floor(i / cols) * p] }; }
function coasterFile(o, n) {
  const pl = coasterPlan(n), S = TOOLS, T = COASTER.T, ops = [];
  for (let i = 0; i < n; i++) { const [cx, cy] = pl.at(i); ops.push(contour(S.e14, rr(cx, cy, COASTER.d, COASTER.d, COASTER.d / 2, S.e14.dia / 2, 24), T, -0.3, `Coaster ${i + 1} of ${n}: cut out (3 tabs)`, { z: 2.5, w: 7, n: 3 })); }
  const l = header(S.e14, `${o.id} · ${n} matching coasters · cut out`);
  l.push(`; Blank ${Math.ceil(pl.bw)} x ${Math.ceil(pl.bh)} mm · 3/8" (${T} mm) stock, same wood as the board, already surfaced · roundover by hand or with the 1/8" roundover bit`);
  gcodeOps(ops, T, l); return [...l, ...footer(T)].join("\n");
}

/* ---------- UI ---------- */
const svgSrc = svg => "data:image/svg+xml;charset=utf-8," + encodeURIComponent(String(svg || "").replace(/^<svg(?![^>]*xmlns=)/, '<svg xmlns="http://www.w3.org/2000/svg"'));
const TYPE = { tray: "Rolling Tray", charcuterie: "Charcuterie", cutting: "Cutting Board", game: "Game Board" };
const isGame = o => o.kind === "game" || o.parentKind === "game";
const thickName = mm => ({ 9.525: '3/8"', 12.7: '1/2"', 19.05: '3/4"', 22.225: '7/8"', 25.4: '1"', 38.1: '1-1/2"' }[+mm] || f(mm) + " mm");
function line(o) {
  if (o.kind === "store") return `Store · ${esc(o.summary?.items || "")}`;
  if (o.kind === "tray") return `Custom tray · ${esc(o.summary.size)} · ${esc(o.summary.wood)}`;
  if (o.kind === "topo" && o.pet) { const [a, b] = topoSize(o); return `Pet portrait · ${esc(o.summary?.wood || "")} · ${a}×${b}"`; }
  if (o.kind === "topo") { const [a, b] = topoSize(o); return `Topo map · ${esc(o.summary?.place || "")} · ${a}×${b}"`; }
  if (o.kind === "game") return `${esc(o.summary?.game)} · ${esc(o.summary?.size)} · ${esc(o.summary?.wood)}${(o.parts || []).length > 1 ? ` · ${o.parts.length} blanks` : ""}`;
  const [a, b] = C.sizeIn[o.d.size]; return `${TYPE[o.d.type]}${o.d.type === "game" ? " · " + esc(o.d.game) : ""} · ${a}×${b}" · ${esc(o.d.wood)}`;
}
function renderList() {
  $("#login").hidden = !(C.api && !TOKEN);
  $("#list").innerHTML = ORDERS.map(o => `<li class="${o.id === CUR ? "on" : ""}" data-id="${esc(o.id)}"><input type="checkbox" data-sel="${esc(o.id)}" ${SEL.has(o.id) ? "checked" : ""} aria-label="Batch ${esc(o.id)}">
    <div><b>${esc(o.id)}</b> · ${esc(o.name)}${o.sample ? ' <em class="smp">sample</em>' : ""}<br><small>${line(o)}${o.kind === "store" ? "" : " · " + thickName(o.thick)}</small></div>
    <span class="pill ${esc(o.status)}">${esc(o.status)}</span></li>`).join("") || `<li class="empty">No orders yet.</li>`;
  const counts = ORDERS.reduce((a, o) => (a[o.status] = (a[o.status] || 0) + 1, a), {});
  $("#counts").innerHTML = ["new", "cutting", "finishing", "shipped"].map(s => `<span class="pill ${s}">${counts[s] || 0} ${s}</span>`).join("");
  const rt = [...RETURNS, ...(C.api ? [] : store.get("hg_returns", []))], rb = $("#returns");
  if (rb) rb.innerHTML = rt.length ? `<h3>Returns &amp; claims <small>${rt.length}</small></h3>` + rt.map(r => `<details><summary><b>${esc(r.rma)}</b> · ${esc({ return: "Return", damaged: "Damaged", guarantee: "Guarantee", wrong: "Wrong item" }[r.type] || r.type)} · ${esc(r.id)}</summary><p>${esc(r.date)} · wants ${esc(r.want)}<br>${esc(r.email)}<br>${esc(r.details || "")}</p></details>`).join("") : "";
}
function specRows(o, g) {
  if (o.kind === "topo") { const s = o.summary || {}, f = String(o.code).split("_"), r = topoRes(o);
    return [["Board", "Topo map"], ["Place", s.place || "—"], ["Size", `${topoSize(o).join("×")}" (${Math.round(g.w)}×${Math.round(g.h)} mm)`], ["Wood", s.wood || f[7]], ["Carve", f[8] === "st" ? "Stepped" : "Smooth"],
      ["Edge", f[9] === "f" ? "Framed rim" : "Natural edge"], ["Color", f[10] ? `Hand-painted (${f[10]}, ${f[11]} colors)` : (s.finish || "Natural wood")], ...(s.lakes && s.lakes !== "No lakes" ? [["Water", s.lakes]] : []), ...(s.engrave && s.engrave !== "None" ? [["Words", s.engrave]] : []), ["Relief", r ? `${r.relief.depthMm.toFixed(1)} mm deep` : "…"]]; }
  if (isGame(o)) { const s = o.summary;
    return [[o.makeKind ? "Piece" : "Game", s.game], ["Size", s.size], ["Wood", s.wood + " · " + (s.thick || "")], [o.makeKind ? "Paint" : "Pocket fill", s.fill || "Natural"], ["Finish", s.finish || "Hand-waxed"], ["Engraving", s.engrave || "—"], ["This blank", `${o.partLabel} (${Math.round(g.w)}×${Math.round(g.h)} mm)`]]; }
  if (o.kind === "tray") { const s = o.summary;
    return [["Board", "Custom-fit rolling tray"], ["Size", s.size + ` (${Math.round(g.w)}×${Math.round(g.h)} mm)`], ["Wood", s.wood], ["Style", s.style], ["Engraving", s.engrave ? `${s.engrave} (${s.font})` : "—"]]; }
  const d = o.d, [a, b] = C.sizeIn[d.size];
  return [["Board", TYPE[d.type] + (d.type === "game" ? " · " + d.game : "")], ["Style", d.type === "cutting" ? (d.tier === "specific" ? "Chef's board (juice groove + side grips)" : "Classic slab") : d.type === "charcuterie" ? (d.tier === "specific" ? "Carved serving board (dip well, channel, groove)" : "Classic slab") : d.tier === "specific" ? "Designed" : "Simple"], ["Size", `${a}×${b}" (${Math.round(g.w)}×${Math.round(g.h)} mm)`],
    ["Wood", (C.woods.find(w => w.id === d.wood) || {}).name || d.wood], ["Shape", d.shape && d.shape !== "rect" ? (SHP?.SHAPES[d.shape]?.n || d.shape) : "Rectangle"], ["Corners", d.corner], ["Text", d.text ? `${d.text} (${({ serif: "Classic", sans: "Modern", script: "Script", italic: "Italic" })[d.font] || "Classic"})` : "—"], ["Extras", (d.extra || []).map(e => PACK_X[e] || ({ groove: "juice groove", handles: "handles", pocket: "paper pocket", magnet: "magnetic lid" })[e] || e).join(", ") || "—"]];
}
async function renderDetail() {
  await brandMod().catch(() => {});
  const TX = cur()?.kind === "topo" ? await import("./topoextras.mjs").catch(() => null) : null;
  let o = cur(); if (!o) { $("#detail").innerHTML = ""; return; }
  try { o = await full(o); if (o.kind === "topo") { topoRun(o); } if (o.kind === "game") { PART = Math.min(PART, o.parts.length - 1); o = view(o, PART); } } catch (e) { $("#detail").innerHTML = `<p class="warn">${esc(e.message)}</p>`; return; }
  if (o.kind === "store") { renderStoreOrder(o); return; }
  const g = geom(o), ps = passesOf(o), keys = PASS_ORDER.filter(k => ps[k]), total = keys.reduce((a, k) => a + ps[k].min, 0);
  const big = g.bw > WORK || g.bh > WORK, thin = g.rough < g.T, bi = brandInfo(o, g);
  const pack = [...(isJobs(o) ? (o.pack || []) : [])];
  const mk = o.makeKind || (o.kind === "make" && o.product), sweepFree = mk ? !["ornament", "plaque", "sign", "knife", "coaster", "tap", "send", "pegs", "charm", "lakes"].includes(mk) : ["tray", "game", "pet", "topo"].includes(o.kind) || o.parentKind === "game";
  if (sweepFree && !pack.some(x => /Sweep/.test(x))) pack.push("1 Handgrain Sweep brush (free, every carved piece)" + (o.d?.extras?.sweep ? ` + ${o.d.extras.sweep} extra` : ""));
  const tabs = o.parentKind === "game" ? `<div class="ptabs">${(o.parts || []).map((p, i) => `<button class="btn ${i === PART ? "" : "ghost"} sm" data-part="${i}">${i + 1}. ${esc(p.label)} <small>${Math.round(p.W)}×${Math.round(p.H)}×${p.T}</small></button>`).join("")}</div><p class="muted" style="margin:6px 0 10px">Each blank is its own setup: surface it, run its files, swap to the next.</p>` : "";
  $("#detail").innerHTML = `
    <div class="dhead"><h2>${esc(o.id)} <small>${esc(o.name)} · ${esc(o.date)}</small></h2>
      <select data-status aria-label="Status">${["new", "cutting", "finishing", "shipped"].map(s => `<option ${s === o.status ? "selected" : ""}>${s}</option>`).join("")}</select></div>
    ${shipBox(o)}
    ${tabs}
    <div class="grid2">
      <div class="prev">${o.kind === "topo" ? `<div class="svgwrap" id="topoPv">${topoRes(o) ? "" : TOPO_R[topoKey(o)]?.error ? `<p class="warn">${esc(TOPO_R[topoKey(o)].error)}</p>` : '<p class="muted">Building the cut files from the order code… (3–10 s)</p>'}</div>` : isJobs(o) ? `<div class="svgwrap"><img alt="Tray layout" src="${svgSrc(o.svg)}"></div>` : `<canvas id="pv"></canvas><label class="tog"><input type="checkbox" id="paths" ${PATHS ? "checked" : ""}> Show toolpaths</label>`}</div>
      <div class="spec">
        <dl>${specRows(o, g).map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join("")}
          <dt>Finished</dt><dd><b>${thickName(o.thick)}</b> thick</dd>
          <dt>Cut blank</dt><dd><b>${Math.ceil(g.bw)} × ${Math.ceil(g.bh)} mm</b></dd></dl>
        <label class="rough">Rough stock (measure it) <span><input type="number" step="0.1" min="${f(g.T)}" value="${g.rough}" data-rough> mm</span></label>
      </div>
    </div>
    ${o.kind === "topo" && topoRes(o)?.reach ? reachTable(topoRes(o).reach) : ""}
    ${big ? `<p class="warn">⚠ Blank is ${Math.ceil(g.bw)}×${Math.ceil(g.bh)} mm — bigger than your ${WORK} mm work area. Cut it in a tiling setup or downsize.</p>` : ""}
    ${thin ? `<p class="warn">⚠ Rough stock is thinner than the finished thickness.</p>` : ""}
    ${o.kind === "topo" ? `<div class="row" style="gap:10px;margin:10px 0"><label class="splitTog" style="display:inline-flex;gap:6px;align-items:center;font-size:.9rem"><input type="checkbox" id="splitBig" ${SPLIT ? "checked" : ""}> Split big files (200k lines)</label>${String(o.code).split("_")[10] ? '<button class="btn ghost" id="paintGuide">Paint guide</button>' : ""}${topoRes(o) ? '<button class="btn ghost" id="setupSheet">Setup sheet</button>' : ""}</div>${(topoRes(o)?.warnings || []).map(w => `<p class="warn">⚠ ${esc(w)}</p>`).join("")}` : ""}
    <h3 class="runh">Run order <small>~${total} min machine time · ${keys.length} bit${keys.length > 1 ? "s" : ""}</small><button class="btn xsend" data-sendall title="Open the Machine page with every file for this order, in run order">Send all to X-Carve ▶</button></h3>
    <div class="passes">${keys.map((k, i) => `
      <div class="pass" style="--c:${TOOLS[k].color}">
        <span class="n">${i + 1}</span><div class="pbody"><b>${PASS_NAME[k]}</b><small>${TOOLS[k].name} · DeWalt ${TOOLS[k].rpm}</small>
        <ul>${ps[k].labels.map(l => `<li>${esc(l)}</li>`).join("")}</ul></div>
        <div class="pend"><span>~${ps[k].min} min</span><button class="btn" data-dl="${k}">⬇ .nc</button><button class="btn ghost xs" data-send="${k}" title="Send this file to the Machine page">▶</button></div></div>`).join("")}${o.kind === "board" && (o.d.extra || []).some(e => e.startsWith("coasters")) ? (() => { const n = +(o.d.extra.find(e => e.startsWith("coasters")).slice(8)), pl = coasterPlan(n); return `
      <div class="pass" style="--c:${TOOLS.e14.color}">
        <span class="n">+</span><div class="pbody"><b>${n} matching coasters</b><small>${TOOLS.e14.name} · separate blank · 3/8" stock</small>
        <ul><li>Blank ${Math.ceil(pl.bw)} × ${Math.ceil(pl.bh)} mm in the same wood, surfaced to 9.5 mm</li><li>${n} rounds, 4" across, 3 tabs each. Sand, ease the edges, oil.</li></ul></div>
        <div class="pend"><span>~${n * 3} min</span><button class="btn" data-coasters="${n}">⬇ .nc</button><button class="btn ghost xs" data-send="coasters" title="Send to the Machine page">▶</button></div></div>`; })() : ""}${o.kind === "tray" && o.lid && MK ? (() => { const lf = lidFiles(o); return `
      <div class="pass" style="--c:${TOOLS.e14.color}">
        <span class="n">+</span><div class="pbody"><b>Matching lid${o.lid.bookmatch ? " · bookmatch if the wood allows" : ""}</b><small>Second blank from the same board · ${lf.length} files (${lf.map(f => f.name.split("_lid-")[1].replace(".nc", "")).join(", ")})</small>
        <ul><li>Cut a blank ${Math.ceil(o.summary.W + 24)} × ${Math.ceil(o.summary.H + 24)} mm from the same board as the tray, surfaced to the same thickness</li><li>XY zero = front-left corner of the lid blank, Z zero = spoilboard</li>${o.lid.text ? `<li>Lid engraving: “${esc(o.lid.text)}”</li>` : ""}<li>Magnets: 4 × 10 mm, 3 mm deep, tray top corners + lid underside, lined up</li></ul></div>
        <div class="pend"><span>~${lf.reduce((a, f) => a + f.min, 0)} min</span><button class="btn" data-lidfiles>⬇ .nc</button><button class="btn ghost xs" data-send="lid" title="Send to the Machine page">▶</button></div></div>`; })() : ""}${o.box ? `<div class="pass" style="--c:${TOOLS.e14.color}"><span class="n">+</span><div class="pbody"><b>Collector box: layer 2 + bottom</b><small>The tray is the top layer. This layer sits under it.</small>
        <ul><li>Cut a second 3/4" blank from the same board. Run its surface + pockets file: deep pockets cut through</li><li>Glue order: 1/4" bottom panel, then layer 2, then the tray (layer 1). Line up with 2 dowels in the corners, clamp overnight</li><li>Lid is 1" stock, hollowed ${o.box.recess} mm underneath: run the lid file face down first, then flip for the top</li><li>Sand the glued sides flush, then round the outer edge by hand</li></ul></div>
        <div class="pend"><span>~${o.box.layers.reduce((a, j) => a + j.min, 0)} min</span><button class="btn" data-boxfiles>⬇ .nc</button></div></div>` : ""}${TX && o.x?.eng?.where === "rim" && o.code ? `
      <div class="pass" style="--c:${TOOLS.v90.color}">
        <span class="n">★</span><div class="pbody"><b>Engrave the frame</b><small>${TOOLS.v90.name} · DeWalt ${TOOLS.v90.rpm} · same zero · run before the cut out</small>
        <ul>${[o.x.eng.l1 && "Bottom: " + o.x.eng.l1, (o.x.eng.l2 || o.x.eng.coords) && "Top: " + [o.x.eng.l2, o.x.eng.coords ? TX.coordsText(o.code) : ""].filter(Boolean).join(" · ")].filter(Boolean).map(t => `<li>${esc(t)}</li>`).join("")}</ul></div>
        <div class="brandPv" style="width:110px">${TX.rimSVG({ code: o.code, eng: o.x.eng, thick: o.thick })}</div>
        <div class="pend"><span>~4 min</span><button class="btn" data-rim>⬇ .nc</button><button class="btn ghost xs" data-send="rim" title="Send to the Machine page">▶</button></div></div>` : ""}${bi ? `
      <div class="pass brandp" style="--c:#2b241d">
        <span class="n">${keys.length + 1}</span><div class="pbody"><b>Brand the back <em class="flipTag">flip</em></b><small>90° V-bit · DeWalt dial 4–5 · after sanding</small>
        <ul><li>Board face down. Zero X/Y ${mk === "knife" ? "<b>centered, 1/2\" up from the bottom edge</b> (below the magnet channel)" : "at the <b>center of the back</b>"}, Z on the <b>wood</b></li><li>Handgrain mark, ${bi.width} mm wide${bi.text.length ? ` + note: ${esc(bi.text.join(" / "))}` : ""}</li></ul></div>
        <div class="brandPv">${bi.svg}</div>
        <div class="pend"><span>~${bi.min} min</span><button class="btn" data-brand="${bi.width}">⬇ .nc</button><button class="btn ghost xs" data-send="brand" title="Send to the Machine page">▶</button></div></div>` : ""}</div>
    ${o.kind === "tray" && o.pockets ? `<h3>Pocket depths</h3><div class="depths">${o.pockets.map(p => `<span>${esc(p.n)} <b>${esc(p.d)} mm</b> <em>${esc(p.bit)}</em></span>`).join("")}</div>` : ""}
    <div class="cols">
      <details class="setup" open><summary>Setup — every board</summary><ol>
        <li>Cut blank to <b>${Math.ceil(g.bw)} × ${Math.ceil(g.bh)} mm</b>, push into the corner jig, clamp outside the cut line.</li>
        <li>X/Y zero = jig corner. Set once, never changes.</li>
        <li>Every bit change: zero <b>Z on the spoilboard</b>, not the wood.</li>
        <li>Router ON when a file starts, OFF when it ends. Dust boot on.</li>
        <li>New file? Air-cut it first.</li></ol></details>
      <details class="setup" open><summary>Finish &amp; pack</summary><ol class="checks">
        <li>Break tabs, sand flush</li><li>Sand 120 → 180 → 220, ease edges</li><li>${o.kind === "board" && o.d.type === "game" ? "Fill dark squares (stain/epoxy), level" : isGame(o) && o.summary?.fill && o.summary.fill !== "Natural" ? esc(o.summary.fill) + ": fill pockets, cure, sand flush" : o.kind === "topo" ? (String(o.code).split("_")[10] ? "Paint by the paint guide (colors by elevation)" : "Soft-pad sand the relief, 220 only") : "Blow out pockets"}</li>
        ${TX ? TX.finishSteps(o.x, { paint: String(o.code).split("_")[10] }, o.summary?.lakes).map(t => `<li>${esc(t)}</li>`).join("") : ""}${bi ? `<li>Brand the back (step ${keys.length + 1}) before oiling</li>` : ""}<li>Food-safe oil, wipe off, 2 coats</li><li>Photo for the customer</li>
        ${pack.map(p => `<li>${mk ? "" : "Pack: "}${esc(p)}</li>`).join("")}${o.kind === "board" ? (o.d.extra || []).filter(e => PACK_X[e]).map(e => `<li>Pack: ${PACK_X[e]}${e.startsWith("coasters") ? "" : ", handle in " + esc((C.woods.find(w => w.id === o.d.wood) || {}).name || o.d.wood)}</li>`).join("") : ""}<li>Care card + thank-you note <button class="btn ghost sm" data-card>Print card</button></li></ol></details>
    </div>`;
  requestAnimationFrame(() => !isJobs(o) && o.kind !== "topo" && drawPreview($("#pv"), o));
  if (o.kind === "topo" && topoRes(o)) { const r = topoRes(o); import("./topo/browser.mjs").then(B => { const c = B.shadedCanvas(r.sim, r.T, r.relief.depthMm); c.style.cssText = "max-width:100%;max-height:100%;border-radius:10px;box-shadow:0 10px 18px rgba(60,40,20,.25)"; const el = $("#topoPv"); if (el) { el.innerHTML = ""; el.appendChild(c); } }); }
}
function renderBatch() {
  const sel = ORDERS.filter(x => SEL.has(x.id)).flatMap(o => viewsOf(normalize({ ...o, ...(FULL[o.id] || {}) })));
  $("#batch").hidden = sel.length < 2;
  if (sel.length < 2) return;
  const keys = PASS_ORDER.filter(k => sel.some(o => passesOf(o)[k]));
  $("#batchBody").innerHTML = `<b>${sel.length} blanks</b> → ${keys.length} files, one bit change each:
    ${keys.map((k, i) => `<button class="btn ghost" data-bdl="${k}">${i + 1}. ${PASS_NAME[k]} ⬇</button>`).join("")}
    <button class="btn xsend" data-sendbatch>Send batch to X-Carve ▶</button>`;
}
function render() { renderList(); renderDetail(); renderBatch(); }

document.addEventListener("click", e => {
  const li = e.target.closest("li[data-id]"); if (li && !e.target.matches("input")) { if (CUR !== li.dataset.id) PART = 0; CUR = li.dataset.id; render(); }
  const pt = e.target.closest("[data-part]"); if (pt) { PART = +pt.dataset.part; renderDetail(); }
  const sd = e.target.closest("[data-send],[data-sendall]"); if (sd) { orderFiles(sd.dataset.send || "all").then(sendToSender).catch(err => flash(err.message)); return; }
  if (e.target.closest("[data-sendbatch]")) { sendToSender(batchFiles()); return; }
  const dl0 = e.target.closest("[data-dl]"); if (dl0 && cur()?.kind === "topo") { const r = topoRes(cur()); if (r) r.passes[dl0.dataset.dl].files.forEach((f, i) => setTimeout(() => download(topoName(f.name, dl0.dataset.dl), f.text), i * 400)); return; }
  if (e.target.id === "setupSheet") { const r = topoRes(cur()); if (r) download(cur().id + "_setup.txt", r.setup); }
  if (e.target.id === "paintGuide") { const o = cur(); import("./topo/core.mjs").then(async Cm => { const B = await import("./topo/browser.mjs"), ord = Cm.decodeOrder(o.code), prep = await Cm.previewHeights(ord, B.getTile, { cells: 400 });
    B.paintGuideCanvas(prep, ord, `${o.id} · ${o.summary?.place || "Topo"} · paint guide`).toBlob(b => download(o.id + "_paint-guide.png", b)); }); }
  if (e.target.closest("[data-boxfiles]")) { orderFiles("box").then(fs => fs.forEach((f, i) => setTimeout(() => download(f.name, f.text), i * 400))); return; }
  if (e.target.closest("[data-lidfiles]")) { const o = normalize({ ...cur(), ...(FULL[CUR] || {}) }); lidFiles(o).forEach((f, i) => setTimeout(() => download(f.name, f.text), i * 400)); return; }
  const cb = e.target.closest("[data-coasters]"); if (cb) { const o = cur(); download(`${o.id}_${XNUM.coasters}_coasters.nc`, coasterFile(o, +cb.dataset.coasters)); return; }
  if (e.target.closest("[data-rim]")) { const o = normalize({ ...cur(), ...(FULL[CUR] || {}) }); import("./topoextras.mjs").then(T2 => download(`${o.id}_${XNUM.rim}_frame-text.nc`, T2.rimFile({ id: o.id, code: o.code, eng: o.x.eng, thick: o.thick, tool: TOOLS.v90 }))); return; }
  if (e.target.closest("[data-card]")) { window.open("card.html#" + encodeURIComponent(JSON.stringify(cardData(cur()))), "_blank"); return; }
  const bdg = e.target.closest("[data-brand]"); if (bdg) { const o = cur(); brandMod().then(B => download(`${o.id}${PART && o.kind === "game" ? "_p" + (PART + 1) : ""}_${XNUM.brand}_brand.nc`, B.brandFile({ id: o.id, title: o.name, width: +bdg.dataset.brand, text: brandInfo(normalize(o), geom(normalize(o)))?.text || [] }))); return; }
  const dl = e.target.closest("[data-dl]"); if (dl) { const o = view(normalize({ ...cur(), ...(FULL[CUR] || {}) }), PART), k = dl.dataset.dl; download(`${o.id}${o.partKey ? "_" + o.partKey : ""}_${PASS_ORDER.indexOf(k) + 1}_${k}.nc`, fileFor(o, k)); }
  const bd = e.target.closest("[data-bdl]"); if (bd) { const sel = ORDERS.filter(x => SEL.has(x.id)).flatMap(o => viewsOf(normalize({ ...o, ...(FULL[o.id] || {}) }))); download(`batch_${PASS_ORDER.indexOf(bd.dataset.bdl) + 1}_${bd.dataset.bdl}.nc`, batchFor(sel, bd.dataset.bdl)); }
});
document.addEventListener("change", e => {
  if (e.target.dataset.sel) { e.target.checked ? SEL.add(e.target.dataset.sel) : SEL.delete(e.target.dataset.sel); renderList(); renderBatch(); }
  if (e.target.matches("[data-status]")) setStatus(CUR, e.target.value);
  if (e.target.matches("[data-carrier],[data-tracking]")) { const b = e.target.closest(".shipbox"); setShip(CUR, b.querySelector("[data-carrier]").value, b.querySelector("[data-tracking]").value.trim()); }
  if (e.target.matches("[data-rough]")) setRough(CUR, Math.max(+e.target.value || 25.4, 5));
  if (e.target.id === "splitBig") { SPLIT = e.target.checked; try { localStorage.setItem("hg_split", JSON.stringify(SPLIT)); } catch {} render(); }
  if (e.target.id === "paths") { PATHS = e.target.checked; drawPreview($("#pv"), cur()); }
});
$("#loginForm")?.addEventListener("submit", e => { e.preventDefault(); TOKEN = $("#pw").value; sessionStorage.setItem("hg_admin", TOKEN); loadRemote(); });
addEventListener("resize", () => { const o = cur(); if (o && !isJobs(o) && o.kind !== "game") drawPreview($("#pv"), o); });
render(); loadRemote();
