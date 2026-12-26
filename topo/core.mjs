// Handgrain Topo engine — one module, no DOM. The designer (preview), the shop (cut files) and Node (CLI/tests) all use it,
// so the board a customer sees is the board the X-Carve cuts.
//
//   order code ──► map bounds ──► elevation (Terrarium tiles) ──► board heights ──► passes per bit ──► GRBL G-code
//
// Shop rules kept: X/Y0 = jig corner (blank front-left), Z0 = spoilboard top, mm, one file per bit, router on/off by hand.
// Run order for a smooth board:  surf (surface + hog) → rgh (1/4" rest rough) → ball (1/8" ball finish) → e14 (cut out) → round
// Run order for a stepped board: surf (surface + hog) → rgh (1/4" terraces)    → d18 (1/8" corners)      → e14 (cut out) → round

import { KNOWN_LAKES } from "./lakes.mjs";
export const ENGINE = "topo-core 1.2";
const IN = 25.4;

/* ================================================================ defaults ================================================================ */
export const TOPO_DEFAULTS = {
  sizeIn: { s: [10, 7], m: [14, 10], l: [18, 12] },   // landscape inches (same as config.js)
  thickMm: 19.05,        // finished board 3/4"
  poolMm: 2,             // resin maps (opt.lakes): every lake is cut this far below its shore
  baseMm: 6.35,          // solid wood left under the deepest valley (1/4")
  maxReliefMm: 12.7,     // deepest carve; keep ≤ the ball nose's cutting length (1/2")
  roughStockMm: 25.4,    // measured stock before surfacing (shop field "rough")
  marginMm: 12,          // blank margin around the board (shop MARGIN)
  rimMm: 12.7,           // framed style: flat rim width
  cornerMm: 6,           // board corner radius
  layers: 8,             // stepped style: number of terraces
  maxExag: 10,           // never stretch heights past 10× true scale, so flat places don't turn into noise
  sourceM: 30,           // elevation source cell (SRTM ~30 m worldwide; better in the US)
  gridMm: 0.25,          // smooth style height grid (finishing resolution)
  finishStepMm: 0.5,     // ball stepover (snaps to the 0.25 mm grid): 0.5 → scallops ≈ 0.02 mm; 0.75 → 0.045 mm and ~30% faster
  steepDeg: 35,          // cross pass re-cuts slopes steeper than this
  roughAllowMm: 0.5,     // 1/4" leaves this much for the ball nose
  hogAllowMm: 0.5,       // surfacing bit leaves this much (the 1/4" then only works where the big bit couldn't reach)
  ballMaxBiteMm: 2.0,    // the ball never takes more than this in one pass (a rest pre-pass steps down deep spots first)
  contourLines: null,    // null = auto (painted smooth boards get faint guide lines); true/false to force
  contourDepthMm: 0.25,
  zMaxRate: 500,         // X-Carve $112 — Z is slow, so times include it
  xyMaxRate: 8000,       // $110/$111
  accel3D: 1.2,          // time padding for 3D passes (Z accel is only 50 mm/s²)
  tabs: { n: 4, w: 8, z: 3 },
  safeAboveMm: 5
};

// loc = cutting length (mm); shankDia = shank diameter. A 1/8" bit on a 1/4" shank can't reach deeper than loc next to a wall:
// the engine keeps the shank off the wood there (that spot is left proud) and warns. Set these to the real bits in shop.js TOOLS.
export const TOPO_TOOLS = {   // keys and numbers match shop.js TOOLS; "ball" is new
  surf:  { name: '1-3/8" surfacing bit',     dia: 34.925, feed: 1500, plunge: 400, doc: 0.8, step: 0.43, rpm: "dial 1–2" },
  e14:   { name: '1/4" flat end mill',       dia: 6.35,   feed: 1000, plunge: 300, doc: 1.5, step: 0.45, rpm: "dial 3–4", loc: 19.05, shankDia: 6.35 },
  ball:  { name: '1/8" ball nose',           dia: 3.175,  feed: 1800, plunge: 300, doc: 1.0,              rpm: "dial 2",   loc: 12.7, shankDia: 6.35 },
  d18:   { name: '1/8" flat end mill',       dia: 3.175,  feed: 700,  plunge: 250, doc: 0.8, step: 0.45, rpm: "dial 4–5", loc: 12.7, shankDia: 6.35 },
  round: { name: '1/8" roundover (1/4" tip)', dia: 6.35, radius: 3.175, feed: 800, plunge: 250, rpm: "dial 3–4" }
};
/** Shop TOOLS override per field, so bits without loc/shankDia keep the defaults above. */
export function mergeTools(t = {}) { const out = {}; for (const k of new Set([...Object.keys(TOPO_TOOLS), ...Object.keys(t || {})])) out[k] = { ...(TOPO_TOOLS[k] || {}), ...((t || {})[k] || {}) }; return out; }
export const TOPO_PASSES = ["surf", "rgh", "ball", "d18", "e14", "round"];
export const TOPO_PASS_TOOL = { surf: "surf", rgh: "e14", ball: "ball", d18: "d18", e14: "e14", round: "round" };
export const TOPO_PASS_NAME = { surf: "Surface + hog relief", rgh: "Rough relief", ball: "Finish relief", d18: "Terrace corners", e14: "Cut out", round: "Roundover" };

/* ================================================================ order code ================================================================ */
// t2_<n>_<w>_<s>_<e>_<size>_<orient>_<wood>_<style>_<edge>[_<palette>_<bands>_<colors>_<water>]
// Only letters, digits, - and _ (Stripe client_reference_id safe), ~60–110 chars. t1 (no edge field) still decodes.
export const PALETTES = {
  atlas:  ["#5a8f4e", "#a9b86a", "#e0cf8e", "#b98a55", "#8a5a3c", "#f4f1ea"],
  forest: ["#2f5d3a", "#5d8048", "#9aa27a", "#9b9b96", "#dcdcd8"],
  desert: ["#6b3a4a", "#b5523b", "#e08a3c", "#f0c45c", "#f7e7b0"],
  ink:    ["#12324f", "#2d5f8a", "#6f9cc0", "#b9d0e2", "#f3f6f8"]
};
const hex2rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const rgb2hex = c => "#" + c.map(v => Math.round(v).toString(16).padStart(2, "0")).join("");
export function samplePalette(name, n) {
  const st = (PALETTES[name] || PALETTES.atlas).map(hex2rgb), out = [];
  for (let k = 0; k < n; k++) { const u = n > 1 ? k / (n - 1) * (st.length - 1) : 0, i = Math.min(st.length - 2, Math.floor(u)), f = u - i; out.push(rgb2hex(st[i].map((v, c) => v + (st[i + 1][c] - v) * f))); }
  return out;
}
const e5 = v => Math.round(v * 1e5);
// turn: compass bearing (degrees) that points to the top of the board. 0 = north up, the same as every order made before turning existed.
export const turnOf = o => ((Math.round(+o?.turn || 0) % 360) + 360) % 360;
export function encodeOrder(o) {
  const b = o.b, f = ["t2", e5(b.n), e5(b.w), e5(b.s), e5(b.e), o.size || "m", o.orient === "p" ? "p" : "l", o.wood || "walnut", o.style === "st" ? "st" : "sm", (o.edge === "f" ? "f" : "e") + (turnOf(o) ? "r" + turnOf(o) : "")];
  if (o.paint && PALETTES[o.paint]) f.push(o.paint, o.bands, o.colors.map(c => c.slice(1)).join(""), (o.water || "#3f7fa6").slice(1));
  return f.join("_");
}
export function decodeOrder(code) {
  const f = String(code || "").trim().split("_"), v = f[0];
  if ((v !== "t1" && v !== "t2") || f.length < 9) return null;
  const [n, w, s, e] = f.slice(1, 5).map(x => parseInt(x, 10) / 1e5);
  if (![n, w, s, e].every(Number.isFinite) || n <= s || e <= w || Math.abs(n) > 85 || Math.abs(s) > 85) return null;
  const o = { b: { n, w, s, e }, size: /^[a-z]{1,3}$/.test(f[5]) ? f[5] : "m", orient: f[6] === "p" ? "p" : "l", wood: /^[a-z0-9-]+$/.test(f[7]) ? f[7] : "walnut",
    style: f[8] === "st" ? "st" : "sm", edge: "e", paint: "", bands: 5, colors: [], water: "#3f7fa6" };
  let k = 9;
  if (v === "t2") { const m = /^([ef])(?:r(\d{1,3}))?$/.exec(f[9] || ""); o.edge = m?.[1] === "f" ? "f" : "e"; const r = turnOf({ turn: m?.[2] }); if (r) o.turn = r; k = 10; }
  if (PALETTES[f[k]]) {
    const bands = Math.min(8, Math.max(2, parseInt(f[k + 1], 10) || 5)), hex = f[k + 2] || "", ok = c => /^#[0-9a-f]{6}$/i.test(c);
    const cols = Array.from({ length: bands }, (_, i) => "#" + hex.slice(i * 6, i * 6 + 6));
    Object.assign(o, { paint: f[k], bands, colors: cols.every(ok) ? cols : samplePalette(f[k], bands), water: ok("#" + f[k + 3]) ? "#" + f[k + 3] : o.water });
  }
  return o;
}

/* ================================================================ layout ================================================================ */
// Board long side always runs along machine X (along the grain, and the finishing raster runs with it).
// A tall (portrait) map is turned 90° clockwise: map north points to +X.
export function layout(order, opt = {}) {
  const o = { ...TOPO_DEFAULTS, ...opt }, [a, b] = o.sizeIn[order.size] || o.sizeIn.m;
  const mapW = (order.orient === "p" ? b : a) * IN, mapH = (order.orient === "p" ? a : b) * IN;
  const rot = o.rotate !== false && mapH > mapW, Lw = rot ? mapH : mapW, Lh = rot ? mapW : mapH, m = o.marginMm;
  return { mapW, mapH, rot, Lw, Lh, m, bw: Lw + 2 * m, bh: Lh + 2 * m, x0: m, y0: m, x1: m + Lw, y1: m + Lh,
    north: turnOf(order) ? `turned: the ${rot ? "right end (+X)" : "back edge (+Y)"} of the blank points to compass ${turnOf(order)}°` : rot ? "+X (right end of the blank)" : "+Y (back edge of the blank)" };
}
export function reliefRect(L, edge, rimMm = TOPO_DEFAULTS.rimMm) {
  const r = edge === "f" ? rimMm : 0;
  return { x0: L.x0 + r, y0: L.y0 + r, x1: L.x1 - r, y1: L.y1 - r };
}

/* ================================================================ elevation ================================================================ */
export const TERRARIUM = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png";
export const lon2x = lon => (lon + 180) / 360 * 256;                       // Web Mercator, zoom-0 pixels
export const lat2y = lat => { const p = lat * Math.PI / 180; return (1 - Math.log(Math.tan(p) + 1 / Math.cos(p)) / Math.PI) / 2 * 256; };
export const x2lon = x => x / 256 * 360 - 180;
export const y2lat = y => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / 256))) * 180 / Math.PI;

function machineToMerc(order, L) {
  const b = order.b, X0 = lon2x(b.w), X1 = lon2x(b.e), Y0 = lat2y(b.n), Y1 = lat2y(b.s);
  const sx = (X1 - X0) / L.mapW, sy = (Y1 - Y0) / L.mapH;
  const f0 = L.rot ? (X, Y) => [X0 + (L.m + L.Lh - Y) * sx, Y0 + (L.m + L.Lw - X) * sy]
                  : (X, Y) => [X0 + (X - L.m) * sx, Y0 + (L.m + L.Lh - Y) * sy];
  // a turned map: same box, spun about its centre (Web Mercator keeps angles, so nothing stretches)
  const t = turnOf(order) * Math.PI / 180, c = Math.cos(t), s = Math.sin(t), mx = (X0 + X1) / 2, my = (Y0 + Y1) / 2;
  const f = t ? (X, Y) => { const [a, b2] = f0(X, Y), dx = a - mx, dy = b2 - my; return [mx + dx * c - dy * s, my + dx * s + dy * c]; } : f0;
  return { f, sx, sy, latc: (b.n + b.s) / 2 };
}
const cr = t => { const t2 = t * t, t3 = t2 * t; return [(-t3 + 2 * t2 - t) / 2, (3 * t3 - 5 * t2 + 2) / 2, (-3 * t3 + 4 * t2 + t) / 2, (t3 - t2) / 2]; };

/** getTile(z, x, y) → Promise<Uint8Array|Uint8ClampedArray> RGBA 256×256. Returns heights in metres on a g-mm grid over the whole blank. */
export async function sampleElevation(order, L, gridMm, getTile, opt = {}) {
  const g = gridMm, nx = Math.max(2, Math.ceil(L.bw / g - 1e-9)), ny = Math.max(2, Math.ceil(L.bh / g - 1e-9));
  const M = machineToMerc(order, L), pxPerMm = Math.min(M.sx, M.sy);
  const z = Math.min(opt.maxZoom ?? 15, Math.max(1, Math.ceil(Math.log2(1 / ((opt.dataMm ?? 0.75) * pxPerMm)))));
  const sc = 2 ** z, n = sc;
  let mx0 = Infinity, mx1 = -Infinity, my0 = Infinity, my1 = -Infinity;
  for (const [X, Y] of [[0, 0], [nx * g, 0], [0, ny * g], [nx * g, ny * g]]) { const [a, b] = M.f(X, Y); mx0 = Math.min(mx0, a * sc); mx1 = Math.max(mx1, a * sc); my0 = Math.min(my0, b * sc); my1 = Math.max(my1, b * sc); }
  const tx0 = Math.floor((mx0 - 3) / 256), tx1 = Math.floor((mx1 + 3) / 256), ty0 = Math.max(0, Math.floor((my0 - 3) / 256)), ty1 = Math.min(n - 1, Math.floor((my1 + 3) / 256));
  const cw = (tx1 - tx0 + 1) * 256, ch = (ty1 - ty0 + 1) * 256, mos = new Float32Array(cw * ch), jobs = [];
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) jobs.push((async () => {
    const d = await getTile(z, ((tx % n) + n) % n, ty), ox = (tx - tx0) * 256, oy = (ty - ty0) * 256;
    for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) { const p = (y * 256 + x) * 4; mos[(oy + y) * cw + ox + x] = d[p] * 256 + d[p + 1] + d[p + 2] / 256 - 32768; }
  })());
  await Promise.all(jobs);
  const out = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const [a, b] = M.f((i + 0.5) * g, (j + 0.5) * g), px = a * sc - tx0 * 256 - 0.5, py = b * sc - ty0 * 256 - 0.5;
    const ix = Math.floor(px), iy = Math.floor(py), wx = cr(px - ix), wy = cr(py - iy);
    let v = 0;
    for (let q = 0; q < 4; q++) {
      const yy = Math.min(ch - 1, Math.max(0, iy - 1 + q)) * cw; let r = 0;
      for (let p = 0; p < 4; p++) r += wx[p] * mos[yy + Math.min(cw - 1, Math.max(0, ix - 1 + p))];
      v += wy[q] * r;
    }
    out[j * nx + i] = v;
  }
  return { m: out, nx, ny, g, zoom: z, metersPerMm: 156543.03392 * Math.cos(M.latc * Math.PI / 180) * pxPerMm };
}

/* ================================================================ heights ================================================================ */
function gaussBlur(a, nx, ny, sigmaPx) {
  if (sigmaPx < 0.3) return a;
  const r = Math.ceil(sigmaPx * 3), k = new Float32Array(2 * r + 1); let s = 0;
  for (let i = -r; i <= r; i++) s += k[i + r] = Math.exp(-i * i / (2 * sigmaPx * sigmaPx));
  for (let i = 0; i < k.length; i++) k[i] /= s;
  const tmp = new Float32Array(a.length), out = new Float32Array(a.length);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { let v = 0; for (let q = -r; q <= r; q++) v += k[q + r] * a[j * nx + Math.min(nx - 1, Math.max(0, i + q))]; tmp[j * nx + i] = v; }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { let v = 0; for (let q = -r; q <= r; q++) v += k[q + r] * tmp[Math.min(ny - 1, Math.max(0, j + q)) * nx + i]; out[j * nx + i] = v; }
  return out;
}

/** Inland water, for resin. Lakes are dead flat in the elevation data, so: find flat patches, then grow each one out to its shore.
    Where we know the shoreline (topo/lakes.mjs) that outline is used instead. Returns 0 = land, n = lake number, and each lake's level (m). */
const LAKE_GROW_MM = 0.8, LAKE_FLAT_M = 0.1, LAKE_MIN_MM2 = 12, LAKE_SHORE_M = 0.5;
export function findLakes(elev, order, L) {
  const { m, nx, ny, g } = elev, id = new Uint8Array(nx * ny), level = [0], M = machineToMerc(order, L);
  for (const [, P] of KNOWN_LAKES) {
    const Q = P.map(([lo, la]) => [lon2x(lo), lat2y(la)]), xs = Q.map(q => q[0]), ys = Q.map(q => q[1]), gr = LAKE_GROW_MM * Math.min(M.sx, M.sy), x0 = Math.min(...xs) - gr, x1 = Math.max(...xs) + gr, y0 = Math.min(...ys) - gr, y1 = Math.max(...ys) + gr, hit = [];   // grown 0.8 mm all round, so the 1/8" ball fits into the narrow ones
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const [x, y] = M.f((i + 0.5) * g, (j + 0.5) * g); if (x < x0 || x > x1 || y < y0 || y > y1) continue;
      let c = false; for (let a = 0, b = Q.length - 1; a < Q.length; b = a++) if ((Q[a][1] > y) !== (Q[b][1] > y) && x < (Q[b][0] - Q[a][0]) * (y - Q[a][1]) / (Q[b][1] - Q[a][1]) + Q[a][0]) c = !c;
      for (let a = 0, b = Q.length - 1; a < Q.length && !c; b = a++) { const dx = Q[b][0] - Q[a][0], dy = Q[b][1] - Q[a][1], t = Math.max(0, Math.min(1, ((x - Q[a][0]) * dx + (y - Q[a][1]) * dy) / (dx * dx + dy * dy || 1))); if (Math.hypot(x - Q[a][0] - t * dx, y - Q[a][1] - t * dy) < gr) c = true; }
      if (c) hit.push(j * nx + i); }
    if (hit.length * g * g < 6) continue; level.push(hit.map(k => m[k]).sort((a, b) => a - b)[hit.length >> 1]); for (const k of hit) id[k] = level.length - 1;
  }
  if (level.length > 1) return { id, level };
  const pxMm = 156543.03392 * Math.cos(M.latc * Math.PI / 180) / 2 ** elev.zoom / elev.metersPerMm, d = Math.max(1, Math.round(pxMm / g)), flat = new Uint8Array(nx * ny);
  for (let j = d; j < ny - d; j++) for (let i = d; i < nx - d; i++) { let a = Infinity, b = -Infinity; for (let q = -d; q <= d; q += d) for (let p = -d; p <= d; p += d) { const v = m[(j + q) * nx + i + p]; if (v < a) a = v; if (v > b) b = v; } if (a > 0 && b - a < LAKE_FLAT_M) flat[j * nx + i] = 1; }
  const seen = new Uint8Array(nx * ny);
  for (let k0 = 0; k0 < nx * ny && level.length < 200; k0++) { if (!flat[k0] || seen[k0]) continue;
    const cells = [k0]; seen[k0] = 1; let s = 0; for (let h = 0; h < cells.length; h++) { const k = cells[h]; s += m[k]; for (const w of [k - 1, k + 1, k - nx, k + nx]) if (flat[w] && !seen[w]) { seen[w] = 1; cells.push(w); } }
    if (cells.length * g * g < LAKE_MIN_MM2) continue; const lv = s / cells.length, n = level.push(lv) - 1; let ring = cells; for (const k of cells) id[k] = n;
    for (let r = 0; r < 2 * d + 1; r++) { const nxt = []; for (const k of ring) { const i = k % nx; for (const w of [i ? k - 1 : -1, i < nx - 1 ? k + 1 : -1, k - nx, k + nx]) if (w >= 0 && w < nx * ny && !id[w] && Math.abs(m[w] - lv) < LAKE_SHORE_M) { id[w] = n; nxt.push(w); } } ring = nxt; } }
  return { id, level };
}

/** Elevation (m) → part surface Z (mm above the spoilboard) + 0..1 heights for previews and paint. */
export function prepare(elev, order, L, opt = {}) {
  const o = { ...TOPO_DEFAULTS, ...opt }, { nx, ny, g } = elev, N = nx * ny;
  let a = new Float32Array(N); const sea = new Uint8Array(N);
  for (let i = 0; i < N; i++) { let v = elev.m[i]; if (v <= 0) { sea[i] = 1; v = 0; } a[i] = v; }   // oceans (and below-sea basins) sit flat at sea level
  const water = o.lakes ? findLakes(elev, order, L) : null, pool = water ? o.poolMm : 0;
  const dataMm = o.sourceM / elev.metersPerMm, stepped = order.style === "st";
  const sigmaMm = o.smoothMm ?? Math.max(stepped ? 0.8 : 0.35, 0.35 * dataMm);
  a = gaussBlur(a, nx, ny, sigmaMm / g);
  const R = reliefRect(L, order.edge, o.rimMm), inR = (i, j) => { const x = (i + 0.5) * g, y = (j + 0.5) * g; return x >= R.x0 && x <= R.x1 && y >= R.y0 && y <= R.y1; };
  let lo = Infinity, hi = -Infinity;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (inR(i, j)) { const v = a[j * nx + i]; if (v < lo) lo = v; if (v > hi) hi = v; }
  if (!Number.isFinite(lo)) { lo = 0; hi = 0; }
  const T = o.thickMm, Dmax = Math.max(0, Math.min(T - o.baseMm, o.maxReliefMm) - pool), trueMm = (hi - lo) / elev.metersPerMm;
  let D = Dmax, exag = trueMm > 1e-6 ? Dmax / trueMm : Infinity, capped = false;
  if (exag > o.maxExag) { D = Math.min(Dmax, o.maxExag * trueMm); exag = trueMm > 1e-6 ? o.maxExag : 0; capped = true; }
  const span = hi - lo || 1, Ls = Math.max(2, o.layers), t = new Float32Array(N), Z = new Float32Array(N), rim = new Uint8Array(N);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i; let tv = Math.min(1, Math.max(0, (a[k] - lo) / span));
    if (stepped) tv = Math.min(Ls - 1, Math.floor(tv * Ls)) / (Ls - 1);
    t[k] = tv;
    if (order.edge === "f" && !inR(i, j)) { Z[k] = T; rim[k] = 1; } else Z[k] = T - D + tv * D;
  }
  if (water) for (let k = 0; k < N; k++) { if (rim[k]) { water.id[k] = 0; continue; } const w = sea[k] ? 0 : water.level[water.id[k]]; if (!sea[k] && !water.id[k]) continue;
    let tv = Math.min(1, Math.max(0, (w - lo) / span)); if (stepped) tv = Math.min(Ls - 1, Math.floor(tv * Ls)) / (Ls - 1); t[k] = tv; if (sea[k]) water.id[k] = 255; Z[k] = T - D + tv * D - pool; }
  const levels = stepped ? Array.from({ length: Ls }, (_, q) => T - D + q * D / (Ls - 1)) : null;
  if (levels && water) { for (const z of new Set(Z.filter((_, k) => water.id[k]))) if (!levels.some(v => Math.abs(v - z) < 1e-4)) levels.push(z); levels.sort((a, b) => a - b); }   // pool floors get crisp corners too
  return { Z, t, sea, lake: water?.id || null, pool, rim, lo, hi, D, exag, capped, trueMm, dataMm, sigmaMm, T, R, nx, ny, g, metersPerMm: elev.metersPerMm, levels, zoom: elev.zoom };   // rim = framed border cells (bare wood)
}

/** Heights for the designer's 3D preview: board only (no margin), north up, same smoothing/scaling as the cut. */
export async function previewHeights(order, getTile, opt = {}) {
  const L = layout(order, { ...opt, marginMm: 0, rotate: false }), g = Math.max(L.bw, L.bh) / (opt.cells || 220);
  const prep = prepare(await sampleElevation(order, L, g, getTile), order, L, opt);
  return { ...prep, L };
}

/* ================================================================ grid helpers ================================================================ */
let DQ = new Int32Array(4096);
function slide(src, off, n, w, out, max) {           // out[i] = max|min of src[off + clamp(i-w .. i+w)]
  if (w <= 0) { for (let i = 0; i < n; i++) out[i] = src[off + i]; return; }
  if (DQ.length < n) DQ = new Int32Array(n * 2);
  let h = 0, t = 0, nxt = 0;
  for (let i = 0; i < n; i++) {
    const top = Math.min(n - 1, i + w);
    while (nxt <= top) { const v = src[off + nxt]; if (max) { while (t > h && src[off + DQ[t - 1]] <= v) t--; } else { while (t > h && src[off + DQ[t - 1]] >= v) t--; } DQ[t++] = nxt++; }
    while (DQ[h] < i - w) h++;
    out[i] = src[off + DQ[h]];
  }
}
/** Flat-tool obstruction: out = max of A over a disc of radius r px (cells off the grid don't count). */
function dilateFlat(A, nx, ny, r) {
  const R = Math.floor(r), out = new Float32Array(nx * ny).fill(-Infinity), tmp = new Float32Array(nx);
  for (let dy = -R; dy <= R; dy++) {
    const w = Math.floor(Math.sqrt(Math.max(0, r * r - dy * dy)) + 1e-9);
    for (let js = 0; js < ny; js++) {
      const jo = js - dy; if (jo < 0 || jo >= ny) continue;
      slide(A, js * nx, nx, w, tmp, true);
      const o = jo * nx; for (let i = 0; i < nx; i++) if (tmp[i] > out[o + i]) out[o + i] = tmp[i];
    }
  }
  return out;
}
/** Allowance per cell: 0 where the ground under the tool is dead flat (lakes, sea, flat floors — a flat end mill finishes those perfectly), else `allow`. */
function allowMap(Z, nx, ny, rp, allow) {
  const hi = dilateFlat(Z, nx, ny, rp), neg = new Float32Array(Z.length); for (let k = 0; k < Z.length; k++) neg[k] = -Z[k];
  const lo = dilateFlat(neg, nx, ny, rp), out = new Float32Array(Z.length);
  for (let k = 0; k < Z.length; k++) out[k] = hi[k] + lo[k] <= 0.02 ? 0 : allow;
  return out;
}
function pool2(a, nx, ny) {                           // 2×2 max-pool: coarse cell never lower than any fine cell under it
  const mx = Math.ceil(nx / 2), my = Math.ceil(ny / 2), out = new Float32Array(mx * my).fill(-Infinity);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = (j >> 1) * mx + (i >> 1); if (a[j * nx + i] > out[k]) out[k] = a[j * nx + i]; }
  return { a: out, nx: mx, ny: my };
}
function unpool2(a, mx, my, nx, ny) { const out = new Float32Array(nx * ny); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) out[j * nx + i] = a[(j >> 1) * mx + (i >> 1)]; return out; }
/** Carve a flat tool along a run (constant y, one point per grid cell) into stock S. */
/** Carve a flat tool (radius r mm) moving along a run at constant y into stock S. exact = samples sit on cell centres;
 *  otherwise the chord is shrunk by half a cell so the model never shows more removal than really happens. */
function stampFlatRun(G, S, pts, r, exact = true) {
  const { nx, ny, g } = G, P = pts[0][0] <= pts[pts.length - 1][0] ? pts : [...pts].reverse(), y = P[0][1];
  const ia = Math.round(P[0][0] / g - 0.5), len = Math.round(P[P.length - 1][0] / g - 0.5) - ia + 1;
  const zr = new Float32Array(len).fill(Infinity);
  for (const p of P) { const k = Math.round(p[0] / g - 0.5) - ia; if (k >= 0 && k < len && p[2] < zr[k]) zr[k] = p[2]; }
  for (let k = 1; k < len; k++) if (zr[k] === Infinity) { let n = k; while (n < len && zr[n] === Infinity) n++; const v = Math.max(zr[k - 1], n < len ? zr[n] : zr[k - 1]); for (let q = k; q < n; q++) zr[q] = v; k = n; }
  const jA = Math.max(0, Math.ceil((y - r) / g - 0.5)), jB = Math.min(ny - 1, Math.floor((y + r) / g - 0.5));
  for (let j = jA; j <= jB; j++) {
    const dy = (j + 0.5) * g - y, half = Math.sqrt(Math.max(0, r * r - dy * dy)) - (exact ? 0 : g / 2); if (half < 0) continue;
    const w = Math.floor(half / g + 1e-9), n = len + 2 * w, ext = new Float32Array(n).fill(Infinity), out = new Float32Array(n);
    ext.set(zr, w); slide(ext, 0, n, w, out, false);
    for (let q = 0; q < n; q++) { const i = ia - w + q; if (i < 0 || i >= nx) continue; const k = j * nx + i; if (out[q] < S[k]) S[k] = out[q]; }
  }
}
/** Carve a flat tool at one spot (any x, y). */
function stampDisk(G, S, x, y, z, r) {
  const { nx, ny, g } = G, jA = Math.max(0, Math.ceil((y - r) / g - 0.5)), jB = Math.min(ny - 1, Math.floor((y + r) / g - 0.5));
  for (let j = jA; j <= jB; j++) { const dy = (j + 0.5) * g - y, h = Math.sqrt(Math.max(0, r * r - dy * dy)); if (h <= 0) continue;
    const iA = Math.max(0, Math.ceil((x - h) / g - 0.5)), iB = Math.min(nx - 1, Math.floor((x + h) / g - 0.5));
    for (let i = iA; i <= iB; i++) { const k = j * nx + i; if (z < S[k]) S[k] = z; } }
}
/* ball nose: tip Z that touches but never cuts the surface; stock above the ball; carve the ball into stock */
function ballOffsets(R, g, ring = 0) {                 // ring > 0: also cells just past the ball's edge (treated as its side) — used for no-gouge tests
  const n = Math.ceil((R + ring) / g), di = [], dj = [], sub = [];
  for (let b = -n; b <= n; b++) for (let a = -n; a <= n; a++) { const d = g * Math.hypot(a, b); if (d <= R + ring + 1e-9) { di.push(a); dj.push(b); sub.push(d <= R ? R - Math.sqrt(Math.max(0, R * R - d * d)) : R); } }
  return { di: Int32Array.from(di), dj: Int32Array.from(dj), sub: Float32Array.from(sub), n: di.length };
}
function ballTip(Z, nx, ny, i, j, B) { let m = -Infinity; for (let k = 0; k < B.n; k++) { const a = i + B.di[k], b = j + B.dj[k]; if (a < 0 || b < 0 || a >= nx || b >= ny) continue; const v = Z[b * nx + a] - B.sub[k]; if (v > m) m = v; } return m; }
function ballBite(S, nx, ny, i, j, tip, B) { let e = -Infinity; for (let k = 0; k < B.n; k++) { const a = i + B.di[k], b = j + B.dj[k]; if (a < 0 || b < 0 || a >= nx || b >= ny) continue; const v = S[b * nx + a] - tip - B.sub[k]; if (v > e) e = v; } return e; }
function stampBall(S, nx, ny, i, j, tip, B) { for (let k = 0; k < B.n; k++) { const a = i + B.di[k], b = j + B.dj[k]; if (a < 0 || b < 0 || a >= nx || b >= ny) continue; const v = tip + B.sub[k], q = b * nx + a; if (v < S[q]) S[q] = v; } }
function rdp(pts, ax, tol) {                          // Ramer–Douglas–Peucker on (axis, z): keeps the path within tol of every sample
  const n = pts.length; if (n < 3) return pts;
  const keep = new Uint8Array(n); keep[0] = keep[n - 1] = 1; const st = [[0, n - 1]];
  while (st.length) {
    const [a, b] = st.pop(), xa = pts[a][ax], za = pts[a][2], xb = pts[b][ax], zb = pts[b][2]; let worst = -1, wd = tol;
    for (let k = a + 1; k < b; k++) { const u = xb === xa ? 0 : (pts[k][ax] - xa) / (xb - xa), d = Math.abs(pts[k][2] - (za + u * (zb - za))); if (d > wd) { wd = d; worst = k; } }
    if (worst > 0) { keep[worst] = 1; st.push([a, worst], [worst, b]); }
  }
  return pts.filter((_, k) => keep[k]);
}
/** Runs of true in a boolean row → [[a, b], ...], padded and merged across short gaps. */
function runsOf(flags, i0, i1, pad, gap) {
  const out = []; let s = -1;
  for (let i = i0; i <= i1; i++) { if (flags[i] && s < 0) s = i; if (!flags[i] && s >= 0) { out.push([s, i - 1]); s = -1; } }
  if (s >= 0) out.push([s, i1]);
  const m = [];
  for (const [a, b] of out) { const A = Math.max(i0, a - pad), Bb = Math.min(i1, b + pad); if (m.length && A - m[m.length - 1][1] <= gap) m[m.length - 1][1] = Bb; else m.push([A, Bb]); }
  return m;
}

/* ================================================================ G-code writer ================================================================ */
const fm = v => (Math.round(v * 1000) / 1000).toString();
class Writer {
  constructor(o) { this.o = o; this.lines = []; this.x = null; this.y = null; this.z = null; this.f = null; this.min = 0; this.marks = []; }
  comment(s) { this.lines.push("; " + s); }
  move(g, x, y, z, f) {
    const X = x ?? this.x, Y = y ?? this.y, Z = z ?? this.z, w = [g ? "G1" : "G0"];
    if (X !== this.x && X != null) w.push("X" + fm(X)); if (Y !== this.y && Y != null) w.push("Y" + fm(Y)); if (Z !== this.z && Z != null) w.push("Z" + fm(Z));
    if (w.length === 1) return;
    if (g && f !== this.f) { w.push("F" + f); this.f = f; }
    const dx = this.x == null ? 0 : X - this.x, dy = this.y == null ? 0 : Y - this.y, dz = this.z == null ? 0 : Z - this.z, xy = Math.hypot(dx, dy);
    this.min += g ? Math.max(Math.hypot(xy, dz) / f, Math.abs(dz) / this.o.zMaxRate) : Math.max(xy / this.o.xyMaxRate, Math.abs(dz) / this.o.zMaxRate);
    this.lines.push(w.join(" ")); this.x = X; this.y = Y; this.z = Z;
  }
  rapid(x, y, z) { this.move(0, x, y, z); }
  feed(x, y, z, f) { this.move(1, x, y, z, f); }
  mark(start) { this.marks.push({ at: this.lines.length, start }); }     // safe split point: before a transit…
  cut() { const m = this.marks[this.marks.length - 1]; if (m) m.cutAt = this.lines.length; this.f = null; }   // …and where its cut begins
}
/** Move from the current spot to `to` without gouging the part or plowing stock deeper than one bite. */
function transit(w, to, c) {
  if (w.z == null) { w.rapid(null, null, c.safeZ); w.rapid(to[0], to[1], null); w.rapid(null, null, Math.min(c.safeZ, Math.max(to[2], c.obst(to[0], to[1]) + 0.5))); w.feed(null, null, to[2], c.plunge); return; }
  const xa = w.x, ya = w.y, za = w.z, [xb, yb, zb] = to, L = Math.hypot(xb - xa, yb - ya), n = Math.max(1, Math.ceil(L / c.g));
  let mo = -Infinity, mf = -Infinity;
  for (let k = 0; k <= n; k++) { const x = xa + (xb - xa) * k / n, y = ya + (yb - ya) * k / n; mo = Math.max(mo, c.obst(x, y)); mf = Math.max(mf, c.floor(x, y)); }
  const zt = Math.max(za, zb, mf);
  if (L <= c.direct && mo <= zt + c.bite + 0.01) {           // short stepover: stay down, it's a legal cut
    if (zt > za + 1e-4) w.feed(null, null, zt, c.feed);
    w.feed(xb, yb, zt, c.feed);
    if (zb < zt - 1e-4) w.feed(null, null, zb, c.plunge);
    return;
  }
  const zh = Math.min(c.safeZ, Math.max(zt, mo) + 1);       // hop just over whatever is in the way
  w.rapid(null, null, zh); w.rapid(xb, yb, null);
  const zr = Math.max(zb, c.obst(xb, yb) + 0.5); if (zr < zh - 1e-4) w.rapid(null, null, zr);
  w.feed(null, null, zb, c.plunge);
}
/** Where the safe height jumps between neighbouring samples (next to a wall), a straight line would dip below it — go up first / drop last instead. */
function stairs(pts, jump = 0.3) {
  const out = [pts[0]];
  for (let k = 1; k < pts.length; k++) { const a = pts[k - 1], b = pts[k];
    if (b[2] - a[2] > jump) out.push([a[0], a[1], b[2]]); else if (a[2] - b[2] > jump) out.push([b[0], b[1], a[2]]);
    out.push(b); }
  return out;
}
function cutRun(w, pts, ax, feed, tol) { const p = rdp(stairs(pts), ax, tol); for (let k = 1; k < p.length; k++) w.feed(p[k][0], p[k][1], p[k][2], feed); }

/* ================================================================ passes ================================================================ */
/** Layered (waterline) raster roughing with a flat tool. Only cuts where stock is left (rest machining), never below Z + allow. */
function roughPass(w, G, S, Z, tool, o) {
  const { nx, ny, g } = G, r = tool.dia / 2, rS = (r + 0.71 * g) / g, Tr = o.Tr ? Float32Array.from(o.Tr) : dilateFlat(Z, nx, ny, rS);
  for (let k = 0; k < Tr.length; k++) Tr[k] += typeof o.allow === "number" ? o.allow : o.allow[k];
  const i0 = Math.max(0, Math.ceil(o.region.x0 / g - 0.5)), i1 = Math.min(nx - 1, Math.floor(o.region.x1 / g - 0.5));
  const j0 = Math.max(0, Math.ceil(o.region.y0 / g - 0.5)), j1 = Math.min(ny - 1, Math.floor(o.region.y1 / g - 0.5));
  if (i1 < i0 || j1 < j0) return 0;
  let zmin = Infinity; for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) zmin = Math.min(zmin, Tr[j * nx + i]);
  const levels = [];
  if (o.levels) { const want = [...o.levels].filter(z => z < o.zTop - 1e-6 && z > zmin - 1e-6).sort((a, b) => b - a); let prev = o.zTop;
    for (const z of [...want, zmin].sort((a, b) => b - a)) { while (prev - z > tool.doc + 1e-6) { prev -= tool.doc; levels.push(prev); } if (prev - z > 1e-6) { levels.push(z); prev = z; } } }
  else for (let z = o.zTop - tool.doc; ; z -= tool.doc) { const zz = Math.max(z, zmin); levels.push(zz); if (zz <= zmin + 1e-9) break; }
  const lineStep = Math.max(1, Math.round(tool.dia * tool.step / g)), flags = new Uint8Array(nx), gap = Math.round(6 / g);
  let cuts = 0;
  for (const z of levels) {
    const Ds = dilateFlat(S, nx, ny, r / g), Dsafe = dilateFlat(S, nx, ny, rS), runs = []; let flip = false;
    for (let j = j0; j <= j1 + lineStep - 1; j += lineStep) {
      const jj = Math.min(j, j1), row = jj * nx, y = (jj + 0.5) * g;
      for (let i = i0; i <= i1; i++) flags[i] = Ds[row + i] > Math.max(z, Tr[row + i]) + 0.02 ? 1 : 0;
      const lr = runsOf(flags, i0, i1, 1, gap).map(([a, b]) => { const p = []; for (let i = a; i <= b; i++) p.push([(i + 0.5) * g, y, Math.max(z, Tr[row + i])]); return p; });
      if (flip) { lr.reverse(); lr.forEach(p => p.reverse()); }
      runs.push(...lr); flip = !flip;
      if (jj === j1) break;
    }
    if (!runs.length) continue;
    w.comment(`${o.label} — Z ${fm(z)}`);
    const cell = (x, y) => Math.min(ny - 1, Math.max(0, Math.round(y / g - 0.5))) * nx + Math.min(nx - 1, Math.max(0, Math.round(x / g - 0.5)));
    const ctx = { g, safeZ: o.safeZ, feed: tool.feed, plunge: tool.plunge, bite: tool.doc, direct: tool.dia * 1.5, obst: (x, y) => Dsafe[cell(x, y)], floor: (x, y) => Tr[cell(x, y)] };
    for (const p of runs) { w.mark(p[0]); transit(w, p[0], ctx); w.cut(); cutRun(w, p, 0, tool.feed, o.tol); cuts++; }
    for (const p of runs) stampFlatRun(G, S, p, r, true);
  }
  return cuts;
}

function surfacingPass(w, L, tool, rough, T) {           // same moves as shop.js surfaceOp: whole blank, rough → finished thickness
  if (rough - T < 0.01) return;
  const step = tool.dia * tool.step;
  for (let z = rough - tool.doc; ; z -= tool.doc) {
    z = Math.max(z, T); w.comment(`Surface — Z ${fm(z)}`); let flip = false;
    w.rapid(null, null, rough + 5); w.rapid(0, 0, null); w.feed(null, null, z, tool.plunge);
    for (let y = 0; y <= L.bh + 0.01; y += step) { const yy = Math.min(y, L.bh), xs = flip ? [L.bw, 0] : [0, L.bw]; w.feed(null, yy, null, tool.feed); w.feed(xs[0], yy, null, tool.feed); w.feed(xs[1], yy, null, tool.feed); flip = !flip; }
    if (z <= T) break;
  }
  w.rapid(null, null, rough + 5);
}

function rrPath(cx, cy, w, h, r, off = 0, seg = 10) {   // same polyline as shop.js rr()
  const W = w / 2 + off, H = h / 2 + off, R = Math.max(0.1, r + off), pts = [];
  [[W - R, H - R, 0], [-W + R, H - R, 90], [-W + R, -H + R, 180], [W - R, -H + R, 270]].forEach(([x, y, a0]) => {
    for (let i = 0; i <= seg; i++) { const a = (a0 + i * 90 / seg) * Math.PI / 180; pts.push([cx + x + R * Math.cos(a), cy + y + R * Math.sin(a)]); }
  });
  pts.push(pts[0]); return pts;
}
function contourPass(w, pts, tool, zStart, zBot, tabs, safeZ, label) {   // shop.js contour() + tab logic
  w.comment(label);
  for (let z = zStart - tool.doc; ; z -= tool.doc) {
    z = Math.max(z, zBot); const tb = tabs && z < tabs.z ? tabs : null;
    w.rapid(null, null, safeZ); w.rapid(pts[0][0], pts[0][1], null); w.feed(null, null, z, tool.plunge);
    if (!tb) for (let i = 1; i < pts.length; i++) w.feed(pts[i][0], pts[i][1], null, tool.feed);
    else {
      const rs = [[...pts[0], 0]];
      for (let i = 1; i < pts.length; i++) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], Ls = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.ceil(Ls)), s0 = rs[rs.length - 1][2];
        for (let k = 1; k <= n; k++) rs.push([x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n, s0 + Ls * k / n]); }
      const tot = rs[rs.length - 1][2], centers = Array.from({ length: tb.n }, (_, k) => tot * (k + 0.5) / tb.n); let prev = false;
      for (const [x, y, s] of rs.slice(1)) {
        const inTab = centers.some(c => Math.abs(s - c) < tb.w / 2);
        if (inTab !== prev) w.feed(null, null, inTab ? Math.max(z, tb.z) : z, tool.plunge); prev = inTab;
        w.feed(x, y, null, tool.feed);
      }
    }
    if (z <= zBot) break;
  }
  w.rapid(null, null, safeZ);
}

/** Contour loops of field f at threshold thr (marching squares). Points in grid-cell units. */
function contourLoops(f, nx, ny, thr) {
  const PX = nx + 2, v = (i, j) => (i < 1 || j < 1 || i > nx || j > ny) ? -1e9 : f[(j - 1) * nx + (i - 1)];
  const pts = new Map(), adj = new Map(), cl = (x, m) => Math.min(m, Math.max(0, x));
  const P = (vert, i, j) => { const id = 2 * (j * PX + i) + vert;
    if (!pts.has(id)) { const a = v(i, j), b = vert ? v(i, j + 1) : v(i + 1, j), fr = cl((thr - a) / (b - a), 1); pts.set(id, [cl((vert ? i : i + fr) - 1, nx - 1), cl((vert ? j + fr : j) - 1, ny - 1)]); adj.set(id, []); }
    return id; };
  const link = (a, b) => { adj.get(a).push(b); adj.get(b).push(a); };
  for (let j = 0; j < ny + 1; j++) for (let i = 0; i < nx + 1; i++) {
    const c = (v(i, j) >= thr ? 8 : 0) | (v(i + 1, j) >= thr ? 4 : 0) | (v(i + 1, j + 1) >= thr ? 2 : 0) | (v(i, j + 1) >= thr ? 1 : 0);
    if (c === 0 || c === 15) continue;
    const Tp = () => P(0, i, j), Rt = () => P(1, i + 1, j), Bt = () => P(0, i, j + 1), Lf = () => P(1, i, j);
    switch (c) { case 1: case 14: link(Lf(), Bt()); break; case 2: case 13: link(Bt(), Rt()); break; case 3: case 12: link(Lf(), Rt()); break; case 4: case 11: link(Tp(), Rt()); break;
      case 6: case 9: link(Tp(), Bt()); break; case 7: case 8: link(Tp(), Lf()); break; case 5: link(Tp(), Lf()); link(Bt(), Rt()); break; case 10: link(Tp(), Rt()); link(Lf(), Bt()); break; }
  }
  const seen = new Set(), loops = [];
  for (const s of pts.keys()) { if (seen.has(s)) continue; const lp = []; let cur = s, prev = -1;
    while (cur !== undefined && !seen.has(cur)) { seen.add(cur); lp.push(pts.get(cur)); const nb = adj.get(cur), nx2 = nb[0] !== prev ? nb[0] : nb[1]; prev = cur; cur = nx2; }
    if (lp.length > 2) loops.push(lp); }
  return loops;
}

/** Ball-nose stage on the fine grid: rest pre-pass (only where needed) → raster finish along X → cross pass on steep slopes → optional guide lines. */
/** Lowest the tool tip may go so a shank wider than the cutter stays clear of the stock (null when it can't matter). */
function shankFloor(S, G, tool, T) {
  if (!tool.loc || !(tool.shankDia > tool.dia)) return null;
  let lo = Infinity; for (let k = 0; k < S.length; k++) if (S[k] < lo) lo = S[k];
  if (T - tool.loc <= lo) return null;                      // the deepest spot is within the cutting length: shank never reaches the wood
  const D = dilateFlat(S, G.nx, G.ny, (tool.shankDia / 2 + 0.71 * G.g) / G.g);
  for (let k = 0; k < D.length; k++) D[k] = D[k] - tool.loc + 0.3;
  return D;
}
function ballStage(w, F, Sf, Z, tool, o) {
  const { nx, ny, g } = F, R = tool.dia / 2, Bt = ballOffsets(R, g, 0.5 * g), B = ballOffsets(R, g), lineStep = Math.max(1, Math.round(o.stepMm / g));
  const i0 = Math.max(0, Math.ceil(o.region.x0 / g - 0.5)), i1 = Math.min(nx - 1, Math.floor(o.region.x1 / g - 0.5));
  const j0 = Math.max(0, Math.ceil(o.region.y0 / g - 0.5)), j1 = Math.min(ny - 1, Math.floor(o.region.y1 / g - 0.5));
  const rows = []; for (let j = j0; j <= j1; j += lineStep) rows.push(j); if (rows[rows.length - 1] !== j1) rows.push(j1);
  const W = i1 - i0 + 1, tip = rows.map(j => { const a = new Float32Array(W); for (let i = i0; i <= i1; i++) a[i - i0] = ballTip(Z, nx, ny, i, j, Bt); return a; });
  const shank = shankFloor(Sf, F, tool, o.T); let shankHits = 0;       // stepped shank on a deep board: keep it 0.3 mm off the stock
  if (shank) rows.forEach((j, r) => { for (let i = i0; i <= i1; i++) { const v = shank[j * nx + i]; if (v > tip[r][i - i0]) { tip[r][i - i0] = v; shankHits++; } } });
  const ci = x => Math.min(nx - 1, Math.max(0, Math.round(x / g - 0.5))), cj = y => Math.min(ny - 1, Math.max(0, Math.round(y / g - 0.5)));
  const ctx = { g, safeZ: o.safeZ, feed: tool.feed, plunge: tool.plunge, bite: o.bite, direct: 3,
    obst: /* one cell around too: beside a sheer shore wall the nearest cell alone can sit on the low side */ (x, y) => { const i = ci(x), j = cj(y); let m = -Infinity; for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) m = Math.max(m, ballTip(Sf, nx, ny, Math.min(nx - 1, Math.max(0, i + p)), Math.min(ny - 1, Math.max(0, j + q)), Bt)); return m; }, floor: (x, y) => ballTip(Z, nx, ny, ci(x), cj(y), Bt) };
  const flags = new Uint8Array(nx), gap = Math.round(6 / g), stats = { pre: 0, finish: 0, cross: 0, lines: 0, min: {} }; let m0 = w.min;
  const lap = k => { stats.min[k] = Math.round(w.min - m0); m0 = w.min; };
  const emit = (runs, label) => { if (!runs.length) return; w.comment(label); for (const p of runs) { w.mark(p[0]); transit(w, p[0], ctx); w.cut(); cutRun(w, p, p[0][0] !== p[p.length - 1][0] ? 0 : 1, tool.feed, o.tol); } };

  // 1) rest pre-pass: where the 1/4" couldn't reach, step the ball down so it never bites more than o.bite
  const need = rows.map((j, r) => { const a = new Uint8Array(W); for (let i = i0; i <= i1; i++) a[i - i0] = ballBite(Sf, nx, ny, i, j, tip[r][i - i0], B) > o.bite ? 1 : 0; return a; });
  if (need.some(a => a.some(Boolean))) {
    let ztop = -Infinity, zlow = Infinity;
    need.forEach((a, r) => a.forEach((v, k) => { if (v) { zlow = Math.min(zlow, tip[r][k]); ztop = Math.max(ztop, ballTip(Sf, nx, ny, i0 + k, rows[r], B)); } }));
    const reach = Math.ceil((R + 0.5) / g), near = rows.map(() => new Uint8Array(W)), tmpN = new Uint8Array(W);
    need.forEach((a, r) => { let last = -1e9; for (let k = 0; k < W; k++) { if (a[k]) last = k; tmpN[k] = k - last <= reach ? 1 : 0; } last = 1e9;
      for (let k = W - 1; k >= 0; k--) { if (a[k]) last = k; if (last - k <= reach) tmpN[k] = 1; }
      for (let d = -2; d <= 2; d++) { const rr = r + d; if (rr >= 0 && rr < rows.length) for (let k = 0; k < W; k++) if (tmpN[k]) near[rr][k] = 1; } });
    for (let z = ztop - o.bite; z > zlow - o.bite + 1e-6; z -= o.bite) {
      const zz = Math.max(z, zlow), runs = []; let flip = false;
      rows.forEach((j, r) => {
        for (let i = i0; i <= i1; i++) { const k = i - i0; flags[i] = near[r][k] && ballBite(Sf, nx, ny, i, j, Math.max(zz, tip[r][k]), B) > 0.02 ? 1 : 0; }
        const lr = runsOf(flags, i0, i1, 1, Math.round(2 / g)).map(([a, b]) => { const p = []; for (let i = a; i <= b; i++) p.push([(i + 0.5) * g, (j + 0.5) * g, Math.max(zz, tip[r][i - i0])]); return p; });
        if (flip) { lr.reverse(); lr.forEach(p => p.reverse()); } runs.push(...lr); flip = !flip;
      });
      emit(runs, `Ball rest pass — Z ${fm(zz)}`); stats.pre += runs.length;
      for (const p of runs) for (const q of p) stampBall(Sf, nx, ny, ci(q[0]), cj(q[1]), q[2], B);
    }
  }
  lap("pre");
  // 2) finishing raster along X (with the grain)
  stats.stepMm = lineStep * g; w.comment(`Finish raster along X, ${fm(stats.stepMm)} mm stepover`); let flip = false;
  rows.forEach((j, r) => {
    for (let i = i0; i <= i1; i++) flags[i] = ballBite(Sf, nx, ny, i, j, tip[r][i - i0], B) > 0.003 ? 1 : 0;
    const lr = runsOf(flags, i0, i1, 2, gap).map(([a, b]) => { const p = []; for (let i = a; i <= b; i++) p.push([(i + 0.5) * g, (j + 0.5) * g, tip[r][i - i0]]); return p; });
    if (flip) { lr.reverse(); lr.forEach(p => p.reverse()); } flip = !flip;
    for (const p of lr) { w.mark(p[0]); transit(w, p[0], ctx); w.cut(); cutRun(w, p, 0, tool.feed, o.tol); for (const q of p) stampBall(Sf, nx, ny, ci(q[0]), j, q[2], B); }
    stats.finish += lr.length; stats.lines++;
  });
  lap("finish");
  // 3) cross pass along Y where the surface tilts steeply toward the front/back (X raster leaves wider scallops there)
  const tanS = Math.tan(o.steepDeg * Math.PI / 180), cols = []; for (let i = i0; i <= i1; i += lineStep) cols.push(i);
  const cflags = new Uint8Array(ny), cross = []; flip = false;
  for (const i of cols) {
    for (let j = j0; j <= j1; j++) {
      const a = Z[Math.min(ny - 1, j + 1) * nx + i], b = Z[Math.max(0, j - 1) * nx + i], slope = Math.abs(a - b) / (2 * g);
      cflags[j] = slope > tanS ? 1 : 0;
    }
    const cr2 = runsOf(cflags, j0, j1, Math.round(1 / g), Math.round(2 / g)).filter(([a, b]) => (b - a) * g >= 1.5)
      .map(([a, b]) => { const p = []; for (let j = a; j <= b; j++) p.push([(i + 0.5) * g, (j + 0.5) * g, Math.max(ballTip(Z, nx, ny, i, j, Bt), shank ? shank[j * nx + i] : -Infinity)]); return p; })
      .filter(p => p.some(q => ballBite(Sf, nx, ny, ci(q[0]), cj(q[1]), q[2], B) > 0.01));
    if (flip) { cr2.reverse(); cr2.forEach(p => p.reverse()); } flip = !flip;
    cross.push(...cr2);
  }
  if (cross.length) { emit(cross, `Cross pass along Y on slopes over ${o.steepDeg}°`); stats.cross = cross.length; for (const p of cross) for (const q of p) stampBall(Sf, nx, ny, ci(q[0]), cj(q[1]), q[2], B); }
  lap("cross"); if (o.beforeLines) o.beforeLines();
  // 4) optional faint contour lines (paint guides): ball traces band edges a hair below the finished surface
  if (o.lines && o.lines.length) {
    const lines = [];
    for (const zl of o.lines) for (const lp of contourLoops(Z, nx, ny, zl)) {
      const p = lp.map(([a, b]) => [(a + 0.5) * g, (b + 0.5) * g]).filter(([x, y]) => x >= o.region.x0 && x <= o.region.x1 && y >= o.region.y0 && y <= o.region.y1);
      let len = 0; for (let k = 1; k < p.length; k++) len += Math.hypot(p[k][0] - p[k - 1][0], p[k][1] - p[k - 1][1]);
      if (len < 10) continue;
      const q = [p[0]]; for (let k = 1; k < p.length; k++) if (Math.hypot(p[k][0] - q[q.length - 1][0], p[k][1] - q[q.length - 1][1]) >= 0.5) q.push(p[k]);
      lines.push(q.map(([x, y]) => [x, y, ballTip(Z, nx, ny, ci(x), cj(y), Bt) - o.lineDepth]).filter(([x, y, z]) => !shank || z >= shank[cj(y) * nx + ci(x)]));
    }
    if (lines.length) {
      w.comment(`Contour guide lines, ${fm(o.lineDepth)} mm deep`);
      for (const p of lines) { w.mark(p[0]); transit(w, p[0], { ...ctx, direct: 0 }); w.cut(); const sp = stairs(p); for (let k = 1; k < sp.length; k++) w.feed(sp[k][0], sp[k][1], sp[k][2], tool.feed); for (const q of p) stampBall(Sf, nx, ny, ci(q[0]), cj(q[1]), q[2], B); }
      stats.lines2 = lines.length;
    }
  }
  lap("lines");
  stats.shankPct = shank ? 100 * shankHits / (rows.length * W) : 0;
  return stats;
}

/** Framed boards: the 1/4" runs once around the inside of the rim, exactly one radius off the wall, stepping down to the terrain. */
function rimWallPass(w, F, Z, tool, R, o) {
  const r = tool.dia / 2, { nx, ny, g } = F, x0 = R.x0 + r, x1 = R.x1 - r, y0 = R.y0 + r, y1 = R.y1 - r, pts = [];
  const corners = [[x1, y0], [x1, y1], [x0, y1], [x0, y0], [x1, y0]];
  for (let k = 1; k < corners.length; k++) { const [ax, ay] = corners[k - 1], [bx, by] = corners[k], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 0.5)); for (let q = k === 1 ? 0 : 1; q <= n; q++) pts.push([ax + (bx - ax) * q / n, ay + (by - ay) * q / n]); }
  const floor = pts.map(([x, y]) => {                    // highest terrain under the tool — relief cells only (the rim is exactly one radius away)
    let m = -Infinity; const jA = Math.max(0, Math.ceil((y - r) / g - 0.5)), jB = Math.min(ny - 1, Math.floor((y + r) / g - 0.5));
    for (let j = jA; j <= jB; j++) { const dy = (j + 0.5) * g - y, h = Math.sqrt(Math.max(0, r * r - dy * dy)), iA = Math.max(0, Math.ceil((x - h) / g - 0.5)), iB = Math.min(nx - 1, Math.floor((x + h) / g - 0.5));
      for (let i = iA; i <= iB; i++) { const cx = (i + 0.5) * g, cy = (j + 0.5) * g; if (cx < R.x0 || cx > R.x1 || cy < R.y0 || cy > R.y1) continue; m = Math.max(m, Z[j * nx + i]); } }
    return m + (typeof o.allow === "number" ? o.allow : 0);
  });
  const zmin = Math.min(...floor), out = [];
  w.comment("Rim wall");
  let prev = null;
  for (let z = o.T - tool.doc; ; z -= tool.doc) {
    const zz = Math.max(z, zmin), path = pts.map(([x, y], k) => [x, y, Math.max(zz, floor[k])]);
    if (!prev || path.some((p, k) => prev[k][2] - p[2] > 0.01)) {
      w.mark(path[0]); transit(w, path[0], { g, safeZ: o.safeZ, feed: tool.feed, plunge: tool.plunge, bite: tool.doc, direct: 0, obst: () => o.T, floor: () => -Infinity }); w.cut();
      const simp = rdpPath(path, 0.02); for (let k = 1; k < simp.length; k++) w.feed(simp[k][0], simp[k][1], simp[k][2], tool.feed);
      out.push(...path); prev = path;
    }
    if (zz <= zmin + 1e-9) break;
  }
  w.rapid(null, null, o.safeZ);
  return out;
}
/** Polyline simplification in 3D (keeps every point within tol of the original path). */
function rdpPath(pts, tol) {
  const n = pts.length; if (n < 3) return pts; const keep = new Uint8Array(n); keep[0] = keep[n - 1] = 1; const st = [[0, n - 1]];
  while (st.length) { const [a, b] = st.pop(), A = pts[a], Bp = pts[b], d = [Bp[0] - A[0], Bp[1] - A[1], Bp[2] - A[2]], L2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2; let worst = -1, wd = tol;
    for (let k = a + 1; k < b; k++) { const P = pts[k], u = L2 ? Math.max(0, Math.min(1, ((P[0] - A[0]) * d[0] + (P[1] - A[1]) * d[1] + (P[2] - A[2]) * d[2]) / L2)) : 0;
      const e = Math.hypot(P[0] - A[0] - u * d[0], P[1] - A[1] - u * d[1], P[2] - A[2] - u * d[2]); if (e > wd) { wd = e; worst = k; } }
    if (worst > 0) { keep[worst] = 1; st.push([a, worst], [worst, b]); } }
  return pts.filter((_, k) => keep[k]);
}
/** Stepped boards: the 1/8" end mill follows every terrace edge (offset one radius), so walls are crisp and inside corners tight.
 *  Only cuts where the 1/4" left stock; stays down through short air gaps (the path is collision-free by construction). */
function terraceCorners(w, G, S, Z, tool, levels, o) {
  const { nx, ny, g } = G, r = tool.dia / 2, rS = (r + 0.71 * g + 0.1) / g, Tr = dilateFlat(Z, nx, ny, rS), Rg = o.region, rE = r / g;
  const inR = (x, y) => x >= Rg.x0 && x <= Rg.x1 && y >= Rg.y0 && y <= Rg.y1, cell = (x, y) => Math.min(ny - 1, Math.max(0, Math.round(y / g - 0.5))) * nx + Math.min(nx - 1, Math.max(0, Math.round(x / g - 0.5)));
  let traced = 0;
  const floors = [...levels].filter(z => z < o.T - 1e-6).sort((a, b) => b - a);
  for (const zq of floors) {
    const Ds = dilateFlat(S, nx, ny, rE), Dsafe = dilateFlat(S, nx, ny, rS), sh = shankFloor(S, G, tool, o.T), paths = [];
    for (const lp of contourLoops(Tr, nx, ny, zq + 0.002)) {
      let cur = [];
      const flush = () => { if (cur.length > 2) { let L = 0; for (let k = 1; k < cur.length; k++) L += Math.hypot(cur[k][0] - cur[k - 1][0], cur[k][1] - cur[k - 1][1]); if (L >= 2) paths.push(cur); } cur = []; };
      for (const [a, b] of lp) { const x = (a + 0.5) * g, y = (b + 0.5) * g; if (!inR(x, y) || Tr[cell(x, y)] > zq + 0.05 && Ds[cell(x, y)] <= zq + 0.02 || sh && sh[cell(x, y)] > zq) { flush(); continue; } if (!cur.length || Math.hypot(x - cur[cur.length - 1][0], y - cur[cur.length - 1][1]) >= 0.3) cur.push([x, y]); }
      flush();
    }
    if (!paths.length) continue;
    w.comment(`Terrace edge at Z ${fm(zq)}`);
    for (const p of paths) {
      let top = -Infinity; for (const [x, y] of p) top = Math.max(top, Ds[cell(x, y)]);
      if (top <= zq + 0.02) continue;
      traced++;
      for (let z = Math.min(top, o.T) - tool.doc; ; z -= tool.doc) {
        const zz = Math.max(z, zq), path = p.map(([x, y]) => [x, y, zz]);
        w.mark(path[0]); transit(w, path[0], { g, safeZ: o.safeZ, feed: tool.feed, plunge: tool.plunge, bite: tool.doc, direct: 2, obst: (x, y) => Dsafe[cell(x, y)], floor: (x, y) => Tr[cell(x, y)] }); w.cut();
        const simp = rdpPath(path, 0.02); for (let k = 1; k < simp.length; k++) w.feed(simp[k][0], simp[k][1], zz, tool.feed);
        for (const [x, y] of p) stampDisk(G, S, x, y, zz, r);
        if (zz <= zq + 1e-9) break;
      }
    }
  }
  w.rapid(null, null, o.safeZ);
  return traced;
}
/** How the simulated carve compares with the target: lowest gouge, and the share of open surface left > 0.5 mm proud (cells next to walls don't count). */
function checkSurface(Sx, G, Zx, R, stepped = false) {
  const { nx, ny, g } = G; let gouge = 0, deep = 0, cnt = 0, wall = Math.max(2, Math.round(0.75 / g));
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = (i + 0.5) * g, y = (j + 0.5) * g; if (x < R.x0 || x > R.x1 || y < R.y0 || y > R.y1) continue;
    const k = j * nx + i, d = Sx[k] - Zx[k]; if (d < gouge) gouge = d;
    let lo = Infinity, hi = -Infinity; for (let b = -wall; b <= wall; b++) for (let a = -wall; a <= wall; a++) { const ii = i + a, jj = j + b; if (ii < 0 || jj < 0 || ii >= nx || jj >= ny) continue; const v = Zx[jj * nx + ii]; if (v < lo) lo = v; if (v > hi) hi = v; }
    if (hi - lo > 0.3 && (stepped || (hi - lo) / (2 * wall * g) > 2)) continue;       // a wall (terrace step / rim), not open surface
    cnt++; if (d > 0.5) deep++;
  }
  return { gougeMm: gouge, proudPct: cnt ? 100 * deep / cnt : 0 };
}

/* ================================================================ plan ================================================================ */
/** Build every pass for one order. Returns G-code bodies per pass key (no header/footer) + simulation + warnings. */
export function planCut(prep, L, order, opt = {}) {
  const o = { ...TOPO_DEFAULTS, ...opt }, tools = mergeTools(opt.tools), T = prep.T, rough = Math.max(o.roughStockMm, T);
  const safeZ = T + o.safeAboveMm, stepped = order.style === "st", R = prep.R, warnings = [], passes = {};
  const writer = () => new Writer(o);
  const finishPass = (key, w, labels, threeD) => { if (!w.lines.length) return; passes[key] = { key, tool: TOPO_PASS_TOOL[key], name: TOPO_PASS_NAME[key], labels, lines: w.lines, minutes: Math.max(1, Math.round(w.min * (threeD ? o.accel3D : 1.05))), marks: w.marks }; };
  const regionFor = r => order.edge === "f" ? { ...R } : { x0: Math.max(r, R.x0 - r - 1), x1: Math.min(L.bw - r, R.x1 + r + 1), y0: Math.max(r, R.y0 - r - 1), y1: Math.min(L.bh - r, R.y1 + r + 1) };

  // grids: fine F = prep grid; coarse C (0.5 mm) for flat-tool roughing; H (1 mm) for the surfacing bit
  const F = { nx: prep.nx, ny: prep.ny, g: prep.g };
  let C, ZC;
  if (prep.g < 0.4) { const p = pool2(prep.Z, F.nx, F.ny); C = { nx: p.nx, ny: p.ny, g: prep.g * 2 }; ZC = p.a; } else { C = { ...F }; ZC = prep.Z; }
  const S = new Float32Array(C.nx * C.ny).fill(T);
  const levels = prep.levels;

  // 1) surf: surface the blank, then hog the bulk of the relief with the same bit (no bit change)
  { const w = writer(), t = tools.surf, labels = [];
    if (rough - T >= 0.01) { surfacingPass(w, L, t, rough, T); labels.push(`Surface ${fm(rough)} → ${fm(T)} mm`); }
    const ph = pool2(ZC, C.nx, C.ny), Hg = { nx: ph.nx, ny: ph.ny, g: C.g * 2 }, SH = pool2(S, C.nx, C.ny).a, hw = writer();
    const n = o.hog === false ? 0 : roughPass(hw, Hg, SH, ph.a, t, { allow: allowMap(ph.a, Hg.nx, Hg.ny, (t.dia / 2 + 1) / Hg.g, o.hogAllowMm), region: regionFor(t.dia / 2), zTop: T, levels, safeZ, tol: 0.05, label: "Hog relief" });
    if (n) {
      // replay the hog moves into the fine stock model: carve each hog run into S at 0.5 mm
      w.lines.push(...hw.lines); w.min += hw.min; w.marks.push(...hw.marks.map(m => ({ ...m, at: m.at + w.lines.length - hw.lines.length })));
      replayFlat(hw.lines, C, S, t.dia / 2, safeZ);
      labels.push(`Hog the bulk of the relief (leaves ${fm(o.hogAllowMm)} mm; flat water/floors cut to size)`);
    }
    finishPass("surf", w, labels, false);
  }
  // 2) rgh: 1/4" rest roughing (smooth: leaves roughAllow for the ball; stepped: cuts terraces to size)
  let wallPts = [];
  { const w = writer(), t = tools.e14, r = t.dia / 2, allow = stepped ? 0 : o.roughAllowMm, labels = [];
    const Tr = prep.g < 0.4 ? pool2(dilateFlat(prep.Z, F.nx, F.ny, (r + 0.71 * F.g) / F.g), F.nx, F.ny).a : null;
    const n = roughPass(w, C, S, ZC, t, { Tr, allow: allow ? allowMap(ZC, C.nx, C.ny, (r + 0.5) / C.g, allow) : 0, region: regionFor(r), zTop: T, levels, safeZ, tol: stepped ? 0.01 : 0.05, label: stepped ? "Terraces" : "Rough relief" });
    if (n) labels.push(stepped ? `Cut ${levels.length - 1} terraces to depth` : `Rough the relief to ${fm(allow)} mm over the surface (flat areas cut to size)`);
    if (order.edge === "f") { wallPts = rimWallPass(w, F, prep.Z, t, R, { allow, safeZ, T }); labels.push("Clean the inside of the rim wall"); }
    if (labels.length) finishPass("rgh", w, labels, true);
  }
  // 3) finish
  let sim, simG, check, guide = { levels: [], depth: 0 };
  if (!stepped) {
    const w = writer(), t = tools.ball, Sf = prep.g < 0.4 ? unpool2(S, C.nx, C.ny, F.nx, F.ny) : S.slice();
    for (const [x, y, z] of wallPts) stampDisk(F, Sf, x, y, z, tools.e14.dia / 2);
    const lines = (o.contourLines ?? !!order.paint) ? bandLevels(prep, order) : [];
    const st = ballStage(w, F, Sf, prep.Z, t, { T, region: regionFor(t.dia / 2), stepMm: o.finishStepMm, steepDeg: o.steepDeg, bite: o.ballMaxBiteMm, safeZ, tol: 0.01, lines, lineDepth: o.contourDepthMm,
      beforeLines: () => { check = checkSurface(Sf, F, prep.Z, R); } });
    const labels = [];
    if (st.pre) labels.push(`Rest pass where the 1/4" couldn't reach (${st.pre} runs, ≤ ${fm(o.ballMaxBiteMm)} mm bites)`);
    labels.push(`Finish raster along the grain, ${fm(st.stepMm)} mm stepover`);
    if (st.cross) labels.push(`Cross pass on slopes steeper than ${o.steepDeg}°`);
    if (st.lines2) labels.push(`${st.lines2} contour guide lines for painting`);
    if (st.shankPct > 0.05) warnings.push(`The 1/8" ball's ${fm(t.shankDia)} mm shank would rub on ${st.shankPct.toFixed(1)}% of the surface (cutting length ${fm(t.loc)} mm, carve ${fm(prep.D)} mm deep): those spots are left proud. Use a long-reach ball nose and set its loc/shankDia in TOOLS.`);
    guide = { levels: lines, depth: o.contourDepthMm };
    finishPass("ball", w, labels, true); sim = Sf; simG = F; if (passes.ball) passes.ball.stageMin = st.min;
  } else {
    const w = writer(), t = tools.d18;
    const n = terraceCorners(w, C, S, ZC, t, levels, { region: regionFor(t.dia / 2), safeZ, T });
    if (n) finishPass("d18", w, [`Trace ${n} terrace edges: crisp walls, tight inside corners`], true);
    sim = S; simG = C; check = checkSurface(S, C, ZC, R, true);
  }
  // 4) cut out (stock along the kerf decides where the first layer starts)
  { const w = writer(), t = tools.e14, r = t.dia / 2, cx = L.x0 + L.Lw / 2, cy = L.y0 + L.Lh / 2, pts = rrPath(cx, cy, L.Lw, L.Lh, o.cornerMm, r);
    let top = -Infinity; for (const [x, y] of pts) for (const [dx, dy] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) { const i = Math.round((x + dx) / simG.g - 0.5), j = Math.round((y + dy) / simG.g - 0.5); if (i >= 0 && j >= 0 && i < simG.nx && j < simG.ny) top = Math.max(top, sim[j * simG.nx + i]); }
    top = Math.min(T, Number.isFinite(top) ? top + 0.2 : T);
    contourPass(w, pts, t, top, -0.3, o.tabs, safeZ, `Outside cut out, ${o.tabs.n} tabs hold the board`);
    finishPass("e14", w, [`Cut out ${fm(L.Lw)} × ${fm(L.Lh)} mm with ${o.tabs.n} tabs`], false);
  }
  // 5) roundover: framed boards only (natural-edge boards have a carved top edge — ease it by hand)
  if (order.edge === "f") { const w = writer(), t = tools.round, pts = rrPath(L.x0 + L.Lw / 2, L.y0 + L.Lh / 2, L.Lw, L.Lh, o.cornerMm, t.dia / 2);
    w.comment("Roundover top edge"); w.rapid(null, null, safeZ); w.rapid(pts[0][0], pts[0][1], null); w.feed(null, null, T - t.radius, t.plunge);
    for (let i = 1; i < pts.length; i++) w.feed(pts[i][0], pts[i][1], null, t.feed); w.rapid(null, null, safeZ);
    finishPass("round", w, ["Roundover the top edge"], false); }

  // warnings
  if (prep.capped) warnings.push(prep.D < 0.5 ? "This area is basically flat — the board will carve almost flat." : `This area is fairly flat, so the carve is ${fm(prep.D)} mm deep instead of ${fm(Math.min(T - o.baseMm, o.maxReliefMm))} mm (heights capped at ${o.maxExag}× true scale).`);
  if (prep.dataMm > 2.5) warnings.push(`Zoomed in past the elevation data (~${o.sourceM} m per sample ≈ ${fm(prep.dataMm)} mm on the board): expect soft detail.`);
  if (L.bw > 500 || L.bh > 500) warnings.push(`Blank ${Math.ceil(L.bw)} × ${Math.ceil(L.bh)} mm is bigger than the 500 mm work area.`);
  if (check.proudPct > 1) warnings.push(`${check.proudPct.toFixed(1)}% of the surface has detail finer than the ${stepped ? '1/8" end mill' : '1/8" ball'} can reach (left a little proud — sand it).`);
  const runOrder = TOPO_PASSES.filter(k => passes[k]);
  // how far below the top of the board each bit must reach (cutting length + stickout clear of the collet nut)
  let zlo = Infinity; for (let k = 0; k < prep.Z.length; k++) if (prep.Z[k] < zlo) zlo = prep.Z[k];
  const reach = {};
  for (const k of runOrder) { const t = tools[TOPO_PASS_TOOL[k]], d = k === "e14" ? T + 0.3 : k === "round" ? t.radius : k === "surf" ? Math.max(0, rough - T, T - zlo - o.hogAllowMm) : T - zlo;
    reach[k] = { tool: t.name, depthMm: Math.round(d * 10) / 10, locMm: t.loc || null }; }
  for (const k of ["rgh", "e14"]) if (reach[k] && reach[k].locMm && reach[k].depthMm > reach[k].locMm + 1) warnings.push(`${reach[k].tool}: cuts ${fm(reach[k].depthMm)} mm below the top but its cutting length is ${fm(reach[k].locMm)} mm. Fine if the shank is the same diameter; give it at least ${Math.ceil(reach[k].depthMm + 6)} mm of stickout so the collet nut stays clear.`);
  return { engine: ENGINE, order, layout: L, T, rough, safeZ, passes, runOrder, warnings, reach, guide,
    sim: { a: sim, nx: simG.nx, ny: simG.ny, g: simG.g }, target: { a: prep.Z, nx: prep.nx, ny: prep.ny, g: prep.g }, check,
    relief: { depthMm: prep.D, exag: prep.exag, capped: prep.capped, loM: prep.lo, hiM: prep.hi, trueMm: prep.trueMm, dataMm: prep.dataMm, metersPerMm: prep.metersPerMm, zoom: prep.zoom },
    minutes: runOrder.reduce((a, k) => a + passes[k].minutes, 0) };
}
function bandLevels(prep, order) {
  const n = order.paint ? order.bands : 6, out = [];
  for (let k = 1; k < n; k++) out.push(prep.T - prep.D + prep.D * k / n);
  if (order.paint && prep.sea.some((v, k) => v && !prep.rim[k])) out.push(prep.T - prep.D + 0.05);
  return prep.D > 0.5 ? out : [];
}
/** Carve recorded flat-tool G1 moves into stock (used to hand the hog result from the 1 mm grid to the 0.5 mm grid). */
function replayFlat(lines, G, S, r, safeZ) {
  let x = 0, y = 0, z = safeZ, run = null; const flush = () => { if (run && run.length > 1) stampFlatRun(G, S, run, r, false); run = null; };
  for (const l of lines) {
    if (l[0] !== "G") continue;
    const g1 = l.startsWith("G1"), m = {}; for (const t of l.split(" ").slice(1)) m[t[0]] = +t.slice(1);
    const nx2 = m.X ?? x, ny2 = m.Y ?? y, nz = m.Z ?? z;
    if (g1 && ny2 === y && nx2 !== x) {                   // constant-y cutting move → resample onto grid cells
      if (!run) run = [];
      const n = Math.max(1, Math.ceil(Math.abs(nx2 - x) / G.g));
      for (let k = run.length ? 1 : 0; k <= n; k++) { const u = k / n; run.push([x + (nx2 - x) * u, y, z + (nz - z) * u]); }
    } else flush();
    x = nx2; y = ny2; z = nz;
  }
  flush();
  // runs from the replay are sampled every grid step but may land between cells — snap to cells
}

/* ================================================================ files ================================================================ */
export function header(tool, title, plan) {
  const L = plan.layout;
  return [`; Handgrain — ${title}`, `; TOOL: ${tool.name} (DeWalt ${tool.rpm})`, "; ZERO: X/Y = jig corner (blank front-left), Z = SPOILBOARD top",
    `; Blank ${Math.ceil(L.bw)} x ${Math.ceil(L.bh)} mm · rough ${fm(plan.rough)} mm · finished ${fm(plan.T)} mm · map north = ${L.north}`, `; ${ENGINE}`,
    "G21 G90 G17", "M3 S18000 ; router ON (manual on X-Carve)", "G4 P3"];
}
export const footer = plan => [`G0 Z${fm(Math.max(plan.rough, plan.T) + 15)}`, "M5", "G0 X0 Y0", "M30"];
/** Full files for one pass, split into parts of ≤ maxLines lines if asked (each part is safe to run on its own, same bit). */
export function passFiles(plan, key, id, opt = {}) {
  const p = plan.passes[key]; if (!p) return [];
  const tools = mergeTools(opt.tools), tool = tools[p.tool], n = plan.runOrder.indexOf(key) + 1, base = `${id}_${n}_${key}`;
  const max = opt.maxLines || Infinity;
  if (p.lines.length <= max) return [{ name: `${base}.nc`, text: [...header(tool, `${id} · ${p.name}`, plan), ...p.lines, ...footer(plan)].join("\n") }];
  const parts = [], cuts = p.marks.filter(m => m.at > 0 && m.cutAt != null); let from = 0, entry = null;
  while (from < p.lines.length) {
    let to = p.lines.length; const lim = from + max, c = [...cuts].reverse().find(m => m.at <= lim && m.at > from + 50);
    if (lim < p.lines.length && c) to = c.at;
    const pre = entry ? [`G0 Z${fm(plan.safeZ)}`, `G0 X${fm(entry.start[0])} Y${fm(entry.start[1])}`, `G0 Z${fm(Math.min(plan.safeZ, entry.start[2] + tool.doc + 1))}`, `G1 Z${fm(entry.start[2])} F${tool.plunge}`] : [];
    parts.push({ lines: [...pre, ...p.lines.slice(entry ? entry.cutAt : from, to), `G0 Z${fm(plan.safeZ)}`] });
    entry = to < p.lines.length ? c : null; from = to;
  }
  return parts.map((q, k) => ({ name: `${base}_part${k + 1}of${parts.length}.nc`, text: [...header(tool, `${id} · ${p.name} · part ${k + 1} of ${parts.length}`, plan), ...q.lines, ...footer(plan)].join("\n") }));
}
/** Shop setup sheet, plain text. */
export function setupSheet(plan, id, opt = {}) {
  const L = plan.layout, tools = mergeTools(opt.tools), o = plan.order, r = plan.relief;
  const L1 = [`HANDGRAIN TOPO — ${id}`, `${o.style === "st" ? "Stepped" : "Smooth"} · ${o.edge === "f" ? "framed rim" : "natural edge"} · ${o.wood}${o.paint ? ` · hand-painted (${o.bands} colors)` : ""}`,
    `Board ${fm(L.Lw)} × ${fm(L.Lh)} mm, ${fm(plan.T)} mm thick · blank ${Math.ceil(L.bw)} × ${Math.ceil(L.bh)} mm · rough stock ${fm(plan.rough)} mm`,
    `Carve ${fm(r.depthMm)} mm deep (${r.capped ? "capped " : ""}${fm(r.exag)}× vertical) · terrain ${Math.round(r.loM * 3.28084)}–${Math.round(r.hiM * 3.28084)} ft · map north = ${L.north}`, "",
    "SETUP", "  1. Cut the blank, push it into the corner jig, clamp outside the cut line.", "  2. X/Y zero = jig corner. Z zero = spoilboard top — re-zero Z after every bit change.", "  3. Router ON when a file starts, OFF when it ends. Dust boot on. Vacuum chips between files.", "",
    `RUN ORDER (~${plan.minutes} min machine time)`];
  plan.runOrder.forEach((k, i) => { const p = plan.passes[k], t = tools[p.tool]; L1.push(`  ${i + 1}. ${p.name} — ${t.name} (DeWalt ${t.rpm}) — ~${p.minutes} min — ${id}_${i + 1}_${k}.nc`); p.labels.forEach(l => L1.push(`       · ${l}`)); });
  if (plan.reach) { L1.push("", "BIT REACH (below the top of the board)"); plan.runOrder.forEach(k => { const r = plan.reach[k]; L1.push(`  · ${r.tool}: ${fm(r.depthMm)} mm${r.locMm ? ` (cutting length ${fm(r.locMm)} mm)` : ""}`); }); }
  L1.push("", "FINISH", "  · Break tabs, sand the edges flush.", o.style === "st" ? "  · Sand terrace tops lightly (180 → 220); keep the step edges crisp." : "  · Sand the relief with a soft pad: 220 only — scallops are ~0.02 mm.",
    o.edge === "f" ? `  · Rim is rounded over by file ${plan.runOrder.indexOf("round") + 1}.` : "  · Ease the carved top edge by hand.", o.paint ? "  · Paint by the paint guide (colors by elevation), then oil." : "  · Food-safe oil, wipe off, 2 coats.");
  if (plan.warnings.length) { L1.push("", "NOTES"); plan.warnings.forEach(wn => L1.push("  ! " + wn)); }
  return L1.join("\n");
}

/** One call: order → files. getTile(z,x,y) → RGBA. */
/** Photo relief (pet portraits). hm = { w, h, data } heights 0..255, row 0 = top of the photo, 0 = flat background floor.
 *  Same layout, smoothing and passes as a map; the photo stands in for elevation. */
export function portraitJob(hm, order, opt = {}) {
  const o = { ...TOPO_DEFAULTS, maxReliefMm: 9, ...opt, maxExag: 1e9, sourceM: 0.4 }, L = layout(order, o), g = o.gridMm, R = reliefRect(L, order.edge, o.rimMm);
  const nx = Math.max(2, Math.ceil(L.bw / g - 1e-9)), ny = Math.max(2, Math.ceil(L.bh / g - 1e-9)), m = new Float32Array(nx * ny), Rw = R.x1 - R.x0, Rh = R.y1 - R.y0;
  const at = (u, v) => { const x = Math.min(hm.w - 1.001, Math.max(0, u * hm.w - 0.5)), y = Math.min(hm.h - 1.001, Math.max(0, v * hm.h - 0.5)), i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, d = hm.data, W = hm.w;
    return (d[j * W + i] * (1 - fx) + d[j * W + i + 1] * fx) * (1 - fy) + (d[(j + 1) * W + i] * (1 - fx) + d[(j + 1) * W + i + 1] * fx) * fy; };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = (i + 0.5) * g, y = (j + 0.5) * g; if (x < R.x0 || x > R.x1 || y < R.y0 || y > R.y1) continue;
    const rx = (x - R.x0) / Rw, ry = (y - R.y0) / Rh;
    m[j * nx + i] = at(L.rot ? 1 - ry : rx, L.rot ? 1 - rx : 1 - ry) / 255 * 100;      // rotated boards: photo "up" points to +X
  }
  const prep = prepare({ m, nx, ny, g, zoom: 0, metersPerMm: 1 }, order, L, { ...o, smoothMm: o.smoothMm ?? 0.4 });
  return planCut(prep, L, order, o);
}

export async function cutJob(order, getTile, opt = {}) {
  const o = { ...TOPO_DEFAULTS, ...opt }, L = layout(order, o), g = order.style === "st" ? 0.5 : o.gridMm;
  const elev = await sampleElevation(order, L, g, getTile, o), prep = prepare(elev, order, L, o);
  return planCut(prep, L, order, o);
}
