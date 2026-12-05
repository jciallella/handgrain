/* Handgrain — Topo Map designer.
   Customer picks an area on the map -> live carved-wood preview -> share / checkout.
   The whole order lives in one short code (#t=...), which is also what Stripe receives.
   Open the same link with ?maker=1 to download the shop files (STL, layer SVG, heightmap, paint guide). */
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

const C = window.HG_CONFIG, TC = C.topo;
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const IN = 25.4, FT = 3.28084;
const MAKER = new URLSearchParams(location.search).has("maker");

/* ---------- order state + short code ---------- */
const PALETTES = {
  atlas:  ["#5a8f4e", "#a9b86a", "#e0cf8e", "#b98a55", "#8a5a3c", "#f4f1ea"],
  forest: ["#2f5d3a", "#5d8048", "#9aa27a", "#9b9b96", "#dcdcd8"],
  desert: ["#6b3a4a", "#b5523b", "#e08a3c", "#f0c45c", "#f7e7b0"],
  ink:    ["#12324f", "#2d5f8a", "#6f9cc0", "#b9d0e2", "#f3f6f8"]
};
const T = { b: null, size: "m", orient: "l", wood: "walnut", style: "sm", paint: "", bands: 5, colors: [], water: "#3f7fa6", place: "" };

const deg = v => Math.round(v * 1e5);
function encode() {
  const f = ["t1", deg(T.b.n), deg(T.b.w), deg(T.b.s), deg(T.b.e), T.size, T.orient, T.wood, T.style];
  if (T.paint) f.push(T.paint, T.bands, T.colors.map(c => c.slice(1)).join(""), T.water.slice(1));
  return f.join("_");                                   // letters, digits, - and _ only; well under Stripe's 200 chars
}
function decode(code) {
  const f = code.split("_"); if (f[0] !== "t1" || f.length < 9) return null;
  const [n, w, s, e] = f.slice(1, 5).map(v => parseInt(v, 10) / 1e5);
  if (![n, w, s, e].every(isFinite) || n <= s || e <= w || Math.abs(n) > 85 || Math.abs(s) > 85) return null;
  const o = { b: { n, w, s, e }, size: C.sizeIn[f[5]] ? f[5] : "m", orient: f[6] === "p" ? "p" : "l",
    wood: C.woods.some(x => x.id === f[7]) ? f[7] : "walnut", style: f[8] === "st" ? "st" : "sm", paint: "" };
  if (PALETTES[f[9]]) {
    const bands = Math.min(8, Math.max(2, parseInt(f[10], 10) || 5)), hex = f[11] || "";
    const cols = Array.from({ length: bands }, (_, i) => "#" + hex.slice(i * 6, i * 6 + 6));
    const ok = c => /^#[0-9a-f]{6}$/i.test(c);
    Object.assign(o, { paint: f[9], bands, colors: cols.every(ok) ? cols : samplePalette(f[9], bands), water: ok("#" + f[12]) ? "#" + f[12] : T.water });
  }
  return o;
}
const shareUrl = () => `${location.origin}${location.pathname}#t=${encode()}`;

function boardIn() { const [a, b] = C.sizeIn[T.size]; return T.orient === "p" ? [b, a] : [a, b]; }
function price() {
  const w = C.woods.find(x => x.id === T.wood);
  return TC.base + C.sizeAdd[T.size] + (w?.add || 0) + (T.paint ? TC.paintAdd : 0);
}
/* everything the geometry needs, in mm */
function spec() {
  const [wi, hi] = boardIn();
  return { W: wi * IN, H: hi * IN, relief: TC.reliefIn * IN, base: TC.baseIn * IN, stepped: T.style === "st",
    layers: TC.layers, smooth: TC.smooth, detail: MAKER ? +$("#detail").value : TC.detail };
}

/* ---------- map ---------- */
const lon2x = (lon, z) => (lon + 180) / 360 * 256 * 2 ** z;
const lat2y = (lat, z) => { const p = lat * Math.PI / 180; return (1 - Math.log(Math.tan(p) + 1 / Math.cos(p)) / Math.PI) / 2 * 256 * 2 ** z; };
const x2lon = x => x / 256 * 360 - 180;
const y2lat = y => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / 256))) * 180 / Math.PI;

const map = L.map("map", { zoomSnap: 0, zoomDelta: .5, worldCopyJump: true }).setView(TC.start.center, TC.start.zoom);
const layers = {
  street: L.tileLayer(TC.streetTiles, { maxZoom: 19, attribution: "© OpenStreetMap" }),
  topo: L.tileLayer(TC.contourTiles, { maxZoom: 17, attribution: "© OpenStreetMap, SRTM | © OpenTopoMap" })
};
let basemap = "street"; layers.street.addTo(map);
let programmatic = false;

function layoutFrame() {
  const wrap = $("#mapwrap"), f = $("#frame"), [wi, hi] = boardIn(), a = wi / hi;
  const mw = wrap.clientWidth, mh = wrap.clientHeight;
  let w = mw * .76, h = w / a; if (h > mh * .6) { h = mh * .6; w = h * a; }
  Object.assign(f.style, { width: w + "px", height: h + "px", left: (mw - w) / 2 + "px", top: Math.max(34, (mh - h) * .25) + "px" });   // sits high, clear of the corner preview
  f.firstElementChild.textContent = `Your board · ${wi} × ${hi}"`;
}
function frameBounds() {
  const f = $("#frame"), x = f.offsetLeft, y = f.offsetTop;
  const nw = map.containerPointToLatLng([x, y]), se = map.containerPointToLatLng([x + f.offsetWidth, y + f.offsetHeight]);
  return { n: nw.lat, w: nw.lng, s: se.lat, e: se.lng };
}
/* put the map so the frame sits exactly on bounds b */
function showBounds(b) {
  const f = $("#frame"), wrap = $("#mapwrap"), fw = f.offsetWidth; if (!fw) return;
  const z = Math.log2(fw / (lon2x(b.e, 0) - lon2x(b.w, 0)));
  const lat = y2lat((lat2y(b.n, 0) + lat2y(b.s, 0)) / 2), lng = (b.w + b.e) / 2;
  const off = L.point(wrap.clientWidth / 2 - (f.offsetLeft + fw / 2), wrap.clientHeight / 2 - (f.offsetTop + f.offsetHeight / 2));   // frame is not at the map centre
  programmatic = true; map.setView(map.unproject(map.project([lat, lng], z).add(off), z), z, { animate: false }); programmatic = false;
}
/* same centre and ground area, new board shape */
function reshape(b) {
  const [wi, hi] = boardIn(), a = wi / hi;
  const x0 = lon2x(b.w, 0), x1 = lon2x(b.e, 0), y0 = lat2y(b.n, 0), y1 = lat2y(b.s, 0);
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, w = Math.sqrt((x1 - x0) * (y1 - y0) * a), h = w / a;
  return { n: y2lat(cy - h / 2), s: y2lat(cy + h / 2), w: x2lon(cx - w / 2), e: x2lon(cx + w / 2) };
}
map.on("moveend", () => { if (programmatic || document.body.dataset.step !== "0") return; T.b = frameBounds(); T.place = ""; later(); });

$("#search").addEventListener("submit", async ev => {
  ev.preventDefault();
  const q = $("#q").value.trim(); if (!q) return;
  status("Searching…");
  try {
    const j = await (await fetch(TC.geocoder + encodeURIComponent(q))).json();
    if (!j.length) { status(`Couldn't find “${q}”. Try a nearby town or the full name.`, true); return; }
    const bb = j[0].boundingbox.map(Number);
    programmatic = true; map.fitBounds([[bb[0], bb[2]], [bb[1], bb[3]]], { maxZoom: 13, animate: false }); programmatic = false;
    T.b = frameBounds(); T.place = q; rebuild();
  } catch { status("Search isn't responding. Drag the map instead.", true); }
});

/* ---------- elevation (Terrarium tiles -> metres) ---------- */
const tileCache = new Map();
function loadTile(z, x, y) {
  const n = 2 ** z; x = ((x % n) + n) % n;
  const key = `${z}/${x}/${y}`;
  if (!tileCache.has(key)) tileCache.set(key, new Promise((res, rej) => {
    const im = new Image(); im.crossOrigin = "anonymous";
    im.onload = () => res(im); im.onerror = () => { tileCache.delete(key); rej(new Error("tile " + key)); };
    im.src = TC.elevationTiles.replace("{z}", z).replace("{x}", x).replace("{y}", y);
  }));
  return tileCache.get(key);
}
async function fetchElevation(b, nx, ny) {              // Float32Array(nx*ny), row 0 = north edge
  let z = 1; while (z < 14 && lon2x(b.e, z) - lon2x(b.w, z) < nx) z++;
  const x0 = lon2x(b.w, z), x1 = lon2x(b.e, z), y0 = lat2y(b.n, z), y1 = lat2y(b.s, z), maxT = 2 ** z - 1;
  const tx0 = Math.floor(x0 / 256), tx1 = Math.floor(x1 / 256);
  const ty0 = Math.max(0, Math.floor(y0 / 256)), ty1 = Math.min(maxT, Math.floor(y1 / 256));
  const cw = (tx1 - tx0 + 1) * 256, ch = (ty1 - ty0 + 1) * 256;
  const cv = document.createElement("canvas"); cv.width = cw; cv.height = ch;
  const cx = cv.getContext("2d", { willReadFrequently: true }), jobs = [];
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++)
    jobs.push(loadTile(z, tx, ty).then(im => cx.drawImage(im, (tx - tx0) * 256, (ty - ty0) * 256)));
  await Promise.all(jobs);
  const d = cx.getImageData(0, 0, cw, ch).data, el = new Float32Array(cw * ch);
  for (let i = 0, p = 0; i < el.length; i++, p += 4) el[i] = d[p] * 256 + d[p + 1] + d[p + 2] / 256 - 32768;
  const out = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++) {
    let py = y0 + (y1 - y0) * j / (ny - 1) - ty0 * 256 - .5; py = Math.min(ch - 1.001, Math.max(0, py));
    const iy = Math.floor(py), fy = py - iy;
    for (let i = 0; i < nx; i++) {
      let px = x0 + (x1 - x0) * i / (nx - 1) - tx0 * 256 - .5; px = Math.min(cw - 1.001, Math.max(0, px));
      const ix = Math.floor(px), fx = px - ix, k = iy * cw + ix;
      out[j * nx + i] = (el[k] * (1 - fx) + el[k + 1] * fx) * (1 - fy) + (el[k + cw] * (1 - fx) + el[k + cw + 1] * fx) * fy;
    }
  }
  return out;
}

/* ---------- heights ---------- */
function blur(a, nx, ny, passes) {
  let src = a; const tmp = new Float32Array(a.length);
  for (let p = 0; p < passes; p++) {
    const dst = new Float32Array(a.length);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const l = i > 0 ? i - 1 : i, r = i < nx - 1 ? i + 1 : i; tmp[j * nx + i] = (src[j * nx + l] + src[j * nx + i] + src[j * nx + r]) / 3; }
    for (let j = 0; j < ny; j++) { const u = j > 0 ? j - 1 : j, d = j < ny - 1 ? j + 1 : j; for (let i = 0; i < nx; i++) dst[j * nx + i] = (tmp[u * nx + i] + tmp[j * nx + i] + tmp[d * nx + i]) / 3; }
    src = dst;
  }
  return src;
}
function normalise(raw, nx, ny, s) {                    // oceans flattened to sea level, then 0..1
  let a = new Float32Array(raw.length); for (let i = 0; i < raw.length; i++) a[i] = raw[i] < 0 ? 0 : raw[i];
  if (s.smooth) a = blur(a, nx, ny, s.smooth);
  let lo = Infinity, hi = -Infinity; for (let i = 0; i < a.length; i++) { if (a[i] < lo) lo = a[i]; if (a[i] > hi) hi = a[i]; }
  const span = hi - lo || 1, t = new Float32Array(a.length); for (let i = 0; i < a.length; i++) t[i] = (a[i] - lo) / span;
  return { t, lo, hi };
}
function terrace(t, n) { const q = new Float32Array(t.length); for (let i = 0; i < t.length; i++) q[i] = Math.min(n - 1, Math.floor(t[i] * n)) / (n - 1); return q; }

/* ---------- watertight solid: 9 floats per triangle, mm, z up ---------- */
function buildTris(t, nx, ny, s) {
  const per = 2 * (nx - 1) + 2 * (ny - 1), out = new Float32Array((2 * (nx - 1) * (ny - 1) + 3 * per) * 9); let o = 0;
  const X = i => i / (nx - 1) * s.W, Y = j => (ny - 1 - j) / (ny - 1) * s.H, Z = (i, j) => s.base + t[j * nx + i] * s.relief;
  const tri = (...v) => { for (let k = 0; k < 9; k++) out[o++] = v[k]; };
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const x0 = X(i), x1 = X(i + 1), yt = Y(j), yb = Y(j + 1), a = Z(i, j), b = Z(i + 1, j), c = Z(i, j + 1), d = Z(i + 1, j + 1);
    tri(x0, yb, c, x1, yb, d, x1, yt, b); tri(x0, yb, c, x1, yt, b, x0, yt, a);
  }
  const ring = [];                                      // counter-clockwise seen from above
  for (let i = 0; i < nx - 1; i++) ring.push([i, ny - 1]);
  for (let j = ny - 1; j > 0; j--) ring.push([nx - 1, j]);
  for (let i = nx - 1; i > 0; i--) ring.push([i, 0]);
  for (let j = 0; j < ny - 1; j++) ring.push([0, j]);
  for (let k = 0; k < ring.length; k++) {
    const [pi, pj] = ring[k], [qi, qj] = ring[(k + 1) % ring.length];
    const px = X(pi), py = Y(pj), pz = Z(pi, pj), qx = X(qi), qy = Y(qj), qz = Z(qi, qj);
    tri(px, py, 0, qx, qy, 0, qx, qy, qz); tri(px, py, 0, qx, qy, qz, px, py, pz);
    tri(s.W / 2, s.H / 2, 0, qx, qy, 0, px, py, 0);
  }
  return out;
}
function stlBlob(tris) {
  const n = tris.length / 9, buf = new ArrayBuffer(84 + n * 50), dv = new DataView(buf), head = "Handgrain topo, units mm";
  for (let i = 0; i < head.length; i++) dv.setUint8(i, head.charCodeAt(i));
  dv.setUint32(80, n, true); let o = 84;
  for (let k = 0; k < n; k++) {
    const p = k * 9, ux = tris[p + 3] - tris[p], uy = tris[p + 4] - tris[p + 1], uz = tris[p + 5] - tris[p + 2], vx = tris[p + 6] - tris[p], vy = tris[p + 7] - tris[p + 1], vz = tris[p + 8] - tris[p + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz) || 1;
    dv.setFloat32(o, nx / l, true); dv.setFloat32(o + 4, ny / l, true); dv.setFloat32(o + 8, nz / l, true); o += 12;
    for (let m = 0; m < 9; m++) { dv.setFloat32(o, tris[p + m], true); o += 4; }
    o += 2;
  }
  return new Blob([buf], { type: "model/stl" });
}

/* ---------- contour layers for 2D pocketing (marching squares, closed loops) ---------- */
function contourLoops(f, nx, ny, thr) {
  const PX = nx + 2, v = (i, j) => (i < 1 || j < 1 || i > nx || j > ny) ? -1 : f[(j - 1) * nx + (i - 1)];
  const pts = new Map(), adj = new Map(), cl = (x, m) => Math.min(m, Math.max(0, x));
  const P = (vert, i, j) => {
    const id = 2 * (j * PX + i) + vert;
    if (!pts.has(id)) { const a = v(i, j), b = vert ? v(i, j + 1) : v(i + 1, j), fr = cl((thr - a) / (b - a), 1);
      pts.set(id, [cl((vert ? i : i + fr) - 1, nx - 1), cl((vert ? j + fr : j) - 1, ny - 1)]); adj.set(id, []); }
    return id;
  };
  const link = (a, b) => { adj.get(a).push(b); adj.get(b).push(a); };
  for (let j = 0; j < ny + 1; j++) for (let i = 0; i < nx + 1; i++) {
    const c = (v(i, j) >= thr ? 8 : 0) | (v(i + 1, j) >= thr ? 4 : 0) | (v(i + 1, j + 1) >= thr ? 2 : 0) | (v(i, j + 1) >= thr ? 1 : 0);
    if (c === 0 || c === 15) continue;
    const Tp = () => P(0, i, j), R = () => P(1, i + 1, j), B = () => P(0, i, j + 1), Lf = () => P(1, i, j);
    switch (c) {
      case 1: case 14: link(Lf(), B()); break;
      case 2: case 13: link(B(), R()); break;
      case 3: case 12: link(Lf(), R()); break;
      case 4: case 11: link(Tp(), R()); break;
      case 6: case 9: link(Tp(), B()); break;
      case 7: case 8: link(Tp(), Lf()); break;
      case 5: link(Tp(), Lf()); link(B(), R()); break;
      case 10: link(Tp(), R()); link(Lf(), B()); break;
    }
  }
  const seen = new Set(), loops = [];
  for (const start of pts.keys()) {
    if (seen.has(start)) continue;
    const loop = []; let cur = start, prev = -1;
    while (cur !== undefined && !seen.has(cur)) { seen.add(cur); loop.push(pts.get(cur)); const n = adj.get(cur), nxt = n[0] !== prev ? n[0] : n[1]; prev = cur; cur = nxt; }
    if (loop.length > 2) loops.push(loop);
  }
  return loops;
}
function svgText(t, nx, ny, s) {
  const Ln = s.layers, sx = s.W / (nx - 1), sy = s.H / (ny - 1), inch = v => (v / IN).toFixed(3), w = s.W.toFixed(2), h = s.H.toFixed(2);
  let out = `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${w}mm" height="${h}mm" viewBox="0 0 ${w} ${h}">\n`;
  out += `<!-- Handgrain topo ${encode()}. Darker = deeper. Pocket each shape to the depth in its id; lighter shapes sit on top of darker ones. -->\n`;
  out += `<rect id="layer-0_depth-${inch(s.relief)}in" width="${w}" height="${h}" fill="hsl(0,0%,12%)"/>\n`;
  for (let k = 1; k < Ln; k++) {
    const d = contourLoops(t, nx, ny, k / Ln).map(lp => "M" + lp.map(p => (p[0] * sx).toFixed(2) + " " + (p[1] * sy).toFixed(2)).join("L") + "Z").join("");
    if (d) out += `<path id="layer-${k}_depth-${inch(s.relief * (1 - k / (Ln - 1)))}in" fill="hsl(0,0%,${Math.round(12 + 83 * k / (Ln - 1))}%)" fill-rule="evenodd" d="${d}"/>\n`;
  }
  return out + "</svg>\n";
}
function heightCanvas(t, nx, ny) {
  const c = document.createElement("canvas"); c.width = nx; c.height = ny; const x = c.getContext("2d"), im = x.createImageData(nx, ny);
  for (let i = 0; i < t.length; i++) { const g = Math.round(t[i] * 255); im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = g; im.data[i * 4 + 3] = 255; }
  x.putImageData(im, 0, 0); return c;
}

/* ---------- paint ---------- */
const hex2rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const rgb2hex = c => "#" + c.map(v => Math.round(v).toString(16).padStart(2, "0")).join("");
function samplePalette(name, n) {
  const st = PALETTES[name].map(hex2rgb), out = [];
  for (let k = 0; k < n; k++) { const u = k / (n - 1) * (st.length - 1), i = Math.min(st.length - 2, Math.floor(u)), f = u - i; out.push(rgb2hex(st[i].map((v, c) => v + (st[i + 1][c] - v) * f))); }
  return out;
}
const bandOf = (t, n) => Math.min(n - 1, Math.floor(t * n));
const bandRange = (k, n, lo, hi) => `${Math.round((lo + (hi - lo) * k / n) * FT).toLocaleString()} – ${Math.round((lo + (hi - lo) * (k + 1) / n) * FT).toLocaleString()} ft`;
let legendKey = "";
function syncLegend() {                                 // swatches are rebuilt only when their set changes, so an open colour picker survives
  $("#paintbox").hidden = !T.paint; $("#bandsv").textContent = T.bands; $("#bands").value = T.bands;
  if (!T.paint || !G.t) return;
  const key = `${T.paint}/${T.bands}/${G.hasSea ? 1 : 0}`;
  if (key !== legendKey) {
    legendKey = key;
    const rows = G.hasSea ? [`<label><input type="color" data-c="w" value="${T.water}" aria-label="Water colour"><span>Water</span></label>`] : [];
    for (let k = T.bands - 1; k >= 0; k--) rows.push(`<label><input type="color" data-c="${k}" value="${T.colors[k]}" aria-label="Colour ${k + 1}"><span data-r="${k}"></span></label>`);
    $("#legend").innerHTML = rows.join("");
  }
  for (let k = 0; k < T.bands; k++) $(`[data-r="${k}"]`).textContent = bandRange(k, T.bands, G.lo, G.hi);
}
$("#legend").addEventListener("input", e => { const c = e.target.dataset.c; if (c === "w") T.water = e.target.value; else T.colors[+c] = e.target.value; process(); });
$("#bands").addEventListener("input", e => { T.bands = +e.target.value; T.colors = samplePalette(T.paint, T.bands); process(); });

function paintGuideCanvas() {
  const { t, nx, ny, sea, lo, hi } = G, s = spec(), n = T.bands, [wi, hi2] = boardIn();
  const small = document.createElement("canvas"); small.width = nx; small.height = ny;
  const sx = small.getContext("2d"), im = sx.createImageData(nx, ny), cols = T.colors.map(hex2rgb), wc = hex2rgb(T.water);
  for (let i = 0; i < t.length; i++) { const c = sea && sea[i] ? wc : cols[bandOf(t[i], n)]; im.data[i * 4] = c[0]; im.data[i * 4 + 1] = c[1]; im.data[i * 4 + 2] = c[2]; im.data[i * 4 + 3] = 255; }
  sx.putImageData(im, 0, 0);
  const rows = []; for (let k = n - 1; k >= 0; k--) rows.push([String(k + 1), T.colors[k], bandRange(k, n, lo, hi)]);
  if (G.hasSea) rows.push(["W", T.water, "Water"]);
  const Wp = 1200, Hm = Math.round(Wp * ny / nx), pad = 40, rh = 54, head = 70;
  const c = document.createElement("canvas"); c.width = Wp + pad * 2; c.height = head + Hm + pad + rows.length * rh + pad;
  const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);
  x.fillStyle = "#2b241d"; x.font = "600 30px Arial, sans-serif"; x.textBaseline = "middle";
  x.fillText(`Paint guide  ·  ${wi} × ${hi2} in  ·  ${s.stepped ? "stepped" : "smooth"}`, pad, head / 2 + 4);
  x.imageSmoothingEnabled = false; x.drawImage(small, pad, head, Wp, Hm); x.strokeStyle = "#2b241d"; x.lineWidth = 2; x.strokeRect(pad, head, Wp, Hm);
  rows.forEach((r, i) => { const y = head + Hm + pad + i * rh;
    x.fillStyle = r[1]; x.fillRect(pad, y, 90, rh - 12); x.strokeRect(pad, y, 90, rh - 12);
    x.fillStyle = "#2b241d"; x.font = "600 26px Arial, sans-serif"; x.fillText(r[0], pad + 110, y + (rh - 12) / 2);
    x.font = "26px Arial, sans-serif"; x.fillText(r[2], pad + 160, y + (rh - 12) / 2); x.fillStyle = "#7a6d5f"; x.fillText(r[1].toUpperCase(), pad + 560, y + (rh - 12) / 2); });
  return c;
}

/* ---------- 3D preview (same light and tone as the board builder) ---------- */
const canvas = $("#viewCanvas");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene();
const cam = new THREE.PerspectiveCamera(35, 1, 0.1, 400);
scene.add(new THREE.HemisphereLight(0xfff6ea, 0x8a7560, 1.1));
const sun = new THREE.DirectionalLight(0xffeedd, 2.2); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; scene.add(sun);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.ShadowMaterial({ opacity: 0.18 }));
floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
const ctl = new OrbitControls(cam, canvas); ctl.enableDamping = true; ctl.enablePan = false; ctl.maxPolarAngle = Math.PI * 0.47;

/* Solid wood: growth rings run through the whole block, so carved slopes cut across the grain like a real board. */
const U = { uLight: { value: new THREE.Color() }, uDark: { value: new THREE.Color() }, uPainted: { value: 0 }, uSeed: { value: Math.random() * 40 } };
const woodMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, metalness: 0 });
woodMat.onBeforeCompile = sh => {
  Object.assign(sh.uniforms, U);
  sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vPos;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvPos = position;");
  sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
varying vec3 vPos; uniform vec3 uLight; uniform vec3 uDark; uniform float uPainted; uniform float uSeed;
float h3(vec3 p){ p = fract(p*0.3183099+0.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float n3(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.0-2.0*f);
  return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x), mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x), mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }`)
  .replace("#include <color_fragment>", `#include <color_fragment>
{
  vec3 p = vPos + vec3(uSeed*7.0, uSeed, 0.0);
  float wob = n3(vec3(p.x*0.006, p.y*0.03, p.z*0.03))*2.0 + n3(vec3(p.x*0.02, p.y*0.1, p.z*0.1));
  float r = length(vec2(p.y*0.55 + 18.0, p.z + 70.0)) + wob*5.0;
  float ring = fract(r/3.2);
  float late = pow(ring,2.5)*(1.0-smoothstep(0.88,1.0,ring));
  float fiber = n3(vec3(p.x*0.05, p.y*2.2, p.z*2.2));
  vec3 w = mix(uLight, uDark, late*0.6 + 0.12*wob) * (0.9+0.2*fiber);
  #ifdef USE_COLOR
  if (uPainted > 0.5 && vColor.r >= 0.0) diffuseColor.rgb = vColor * (0.84+0.16*(1.0-late)) * (0.94+0.12*fiber);
  else diffuseColor.rgb = w;
  #else
  diffuseColor.rgb = w;
  #endif
}`);
};
let mesh = null, camFor = "";
function showMesh(tris, s) {
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(tris.slice(), 3));   // copy: the shop STL keeps its corner origin
  const top = 2 * (G.nx - 1) * (G.ny - 1) * 3, nx = G.nx, ny = G.ny, painted = !!T.paint;
  const idx = v => (ny - 1 - Math.round(tris[v * 3 + 1] / s.H * (ny - 1))) * nx + Math.round(tris[v * 3] / s.W * (nx - 1));
  if (painted) {
    const nv = tris.length / 3, col = new Float32Array(nv * 3), lin = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
    const cols = T.colors.map(lin), wc = lin(T.water);
    for (let v = 0; v < nv; v++) { let c = [-1, 0, 0];   // -1 = leave as bare wood (edges, underside)
      if (v < top) { const k = idx(v); c = G.sea && G.sea[k] ? wc : cols[bandOf(G.t[k], T.bands)]; }
      col[v * 3] = c[0]; col[v * 3 + 1] = c[1]; col[v * 3 + 2] = c[2]; }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  }
  if (woodMat.vertexColors !== painted) { woodMat.vertexColors = painted; woodMat.needsUpdate = true; }
  U.uPainted.value = painted ? 1 : 0;
  const wd = C.woods.find(x => x.id === T.wood) || C.woods[0]; U.uLight.value.set(wd.base); U.uDark.value.set(wd.dark);
  g.computeVertexNormals();
  if (!s.stepped) {                                     // smooth shading on the carved face, straight from the height field
    const na = g.attributes.normal.array, h = G.h, dx = s.W / (nx - 1), dy = s.H / (ny - 1);
    for (let v = 0; v < top; v++) {
      const k = idx(v), i = k % nx, j = (k - i) / nx, il = Math.max(0, i - 1), ir = Math.min(nx - 1, i + 1), ju = Math.max(0, j - 1), jd = Math.min(ny - 1, j + 1);
      const gx = (h[j * nx + ir] - h[j * nx + il]) * s.relief / ((ir - il) * dx), gy = (h[ju * nx + i] - h[jd * nx + i]) * s.relief / ((jd - ju) * dy), l = Math.hypot(gx, gy, 1);
      na[v * 3] = -gx / l; na[v * 3 + 1] = -gy / l; na[v * 3 + 2] = 1 / l;
    }
  }
  g.translate(-s.W / 2, -s.H / 2, 0);
  if (mesh) { scene.remove(mesh); mesh.geometry.dispose(); }
  mesh = new THREE.Mesh(g, woodMat); mesh.rotation.x = -Math.PI / 2; mesh.scale.setScalar(1 / IN);   // scene is in inches, like the board builder
  mesh.castShadow = mesh.receiveShadow = true; scene.add(mesh);
  const m = Math.max(s.W, s.H) / IN, sc = sun.shadow.camera;
  sun.position.set(-m * .7, m * 1.2, m * .55); Object.assign(sc, { left: -m, right: m, top: m, bottom: -m, near: .1, far: m * 5 }); sc.updateProjectionMatrix();
  if (camFor !== T.size + T.orient) fitCam();
}
/* frame the whole board for the current viewer shape */
function fitCam() {
  if (!T.b) return; const [wi, hi] = boardIn(), tan = Math.tan(cam.fov * Math.PI / 360);
  const d = 1.18 * Math.max((wi / 2) / (tan * cam.aspect) + hi * .4, (hi * .62) / tan);
  camFor = T.size + T.orient; cam.position.set(0, d * .6, d * .8); ctl.target.set(0, 0, 0); ctl.minDistance = d * .4; ctl.maxDistance = d * 2.2;
}
function sizeView() { const { clientWidth: w, clientHeight: h } = canvas; if (!w || !h) return; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); fitCam(); }
(function loop() { requestAnimationFrame(loop); ctl.update(); renderer.render(scene, cam); })();

/* ---------- pipeline ---------- */
const G = { raw: null, nx: 0, ny: 0, t: null, h: null, tris: null, sea: null, hasSea: false, lo: 0, hi: 0, seq: 0, area: "" };
function status(msg, err) { const e = $("#status"); e.hidden = !msg; e.textContent = msg || ""; e.classList.toggle("err", !!err); if (err) setTimeout(() => { if (e.textContent === msg) e.hidden = true; }, 5000); }
function process() {
  if (!G.raw) return;
  const s = spec(), { t, lo, hi } = normalise(G.raw, G.nx, G.ny, s);
  Object.assign(G, { t, lo, hi, sea: null, hasSea: false });
  const m = new Uint8Array(G.raw.length); for (let i = 0; i < m.length; i++) if (G.raw[i] <= 0) { m[i] = 1; G.hasSea = true; }
  if (G.hasSea) G.sea = m;
  G.h = s.stepped ? terrace(t, s.layers) : t; G.tris = buildTris(G.h, G.nx, G.ny, s);
  showMesh(G.tris, s);
  const mid = (T.b.n + T.b.s) / 2 * Math.PI / 180, wm = Math.abs(T.b.e - T.b.w) * 111320 * Math.cos(mid) / 1609.344, hm = Math.abs(T.b.n - T.b.s) * 110540 / 1609.344;
  const f1 = v => v >= 10 ? Math.round(v).toLocaleString() : v.toFixed(1);
  G.area = `${f1(wm)} × ${f1(hm)} mi`;
  $("#f-area").textContent = G.area; $("#f-elev").textContent = `${Math.round(lo * FT).toLocaleString()} – ${Math.round(hi * FT).toLocaleString()} ft`;
  syncLegend(); sync();
}
async function rebuild() {
  if (!T.b) return;
  const seq = ++G.seq, s = spec(), a = s.W / s.H, b = { ...T.b };
  const nx = a >= 1 ? s.detail : Math.max(2, Math.round(s.detail * a)), ny = a >= 1 ? Math.max(2, Math.round(s.detail / a)) : s.detail;
  status("Reading the terrain…");
  try { const raw = await fetchElevation(b, nx, ny); if (seq !== G.seq) return; Object.assign(G, { raw, nx, ny }); process(); status(""); }
  catch { if (seq === G.seq) status("Couldn't load the terrain here. Check your connection, then nudge the map.", true); }
}
let timer = 0; const later = () => { clearTimeout(timer); timer = setTimeout(rebuild, 400); };

/* ---------- wizard ---------- */
const steps = $$(".step"); let step = 0;
$(".woods").innerHTML = C.woods.map(w => `<button type="button" data-v="${w.id}"><i style="background:repeating-linear-gradient(95deg,${w.base} 0 6px,${w.dark} 6px 8px,${w.base} 8px 14px)"></i>${w.name}<br><small>${w.add ? "+$" + w.add : "included"}</small></button>`).join("");
$$("[data-size]").forEach(el => { const [a, b] = C.sizeIn[el.dataset.size]; el.textContent = `${a}×${b}"`; });
$("[data-paintadd]").textContent = TC.paintAdd;
$("#maker").hidden = !MAKER;

function sync() {
  document.body.dataset.step = step;
  steps.forEach((el, i) => el.classList.toggle("on", i === step));
  $(".progress i").style.width = `${(step / (steps.length - 1)) * 100}%`;
  $$(".opts[data-field], .woods").forEach(box => { const f = box.dataset.field, cur = f === "basemap" ? basemap : T[f];
    $$("button", box).forEach(b => b.classList.toggle("sel", cur === b.dataset.v)); });
  $$(".price-live").forEach(el => el.textContent = "$" + price());
  $("[data-back]").style.visibility = step ? "visible" : "hidden";
  $("[data-next]").style.display = step === steps.length - 1 ? "none" : "";
  if (step === steps.length - 1) summary();
  if (T.b) history.replaceState(null, "", location.pathname + location.search + "#t=" + encode());
}
function placeLabel() {
  if (T.place) return T.place;
  const la = (T.b.n + T.b.s) / 2, lo = (T.b.w + T.b.e) / 2;
  return `${Math.abs(la).toFixed(3)}°${la >= 0 ? "N" : "S"}, ${Math.abs(lo).toFixed(3)}°${lo >= 0 ? "E" : "W"}`;
}
function summary() {
  const w = C.woods.find(x => x.id === T.wood), [a, b] = boardIn(), s = spec();
  const rows = [["Board", "Topo Map"], ["Place", placeLabel()], ["Covers", G.area || "—"], ["Size", `${a}×${b}" · ${+((s.base + s.relief) / IN).toFixed(2)}" thick`], ["Wood", w.name],
    ["Carve", T.style === "st" ? "Stepped" : "Smooth"], ["Color", T.paint ? `Hand-painted, ${T.bands} colors` : "Natural wood"]];
  const esc = v => String(v).replace(/[&<>"]/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));
  $(".summary").innerHTML = rows.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join("");
  if (MAKER) $("#makernote").textContent = `Order code: ${encode()} · relief ${TC.reliefIn}" over a ${TC.baseIn}" base · STL in mm`;
}
function go(n) {
  const was = step; step = Math.min(Math.max(n, 0), steps.length - 1); sync();
  requestAnimationFrame(() => { sizeView(); if (step === 0 && was !== 0) { programmatic = true; map.invalidateSize({ animate: false }); programmatic = false; layoutFrame(); showBounds(T.b); } });
}

$(".wizard").addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return;
  const box = b.closest("[data-field]");
  if (box && b.dataset.v !== undefined) {
    const f = box.dataset.field, v = b.dataset.v;
    if (f === "basemap") { if (v !== basemap) { map.removeLayer(layers[basemap]); basemap = v; layers[v].addTo(map); } sync(); return; }
    T[f] = v;
    if (f === "paint" && v) T.colors = samplePalette(v, T.bands);
    if (f === "size" || f === "orient") { T.b = reshape(T.b); layoutFrame(); rebuild(); sync(); return; }
    process(); return;
  }
  if (b.matches("[data-next]")) go(step + 1);
  if (b.matches("[data-back]")) go(step - 1);
  if (b.matches("[data-share]")) share();
  if (b.matches("[data-copy]")) copy();
  if (b.matches("[data-snap]")) snap();
  if (b.matches("[data-checkout]")) checkout();
  if (b.dataset.dl) download(b.dataset.dl);
});
$("#detail").addEventListener("change", rebuild);

/* ---------- share ---------- */
function toast(m) { const t = $("#toast"); t.textContent = m; t.hidden = false; clearTimeout(t._t); t._t = setTimeout(() => t.hidden = true, 2200); }
function snapBlob() {
  renderer.render(scene, cam);
  const c = document.createElement("canvas"); c.width = 1080; c.height = 1350;                       // Instagram 4:5
  const g = c.getContext("2d"); g.fillStyle = "#f6f1e9"; g.fillRect(0, 0, 1080, 1350);
  const s = Math.min(1080 / canvas.width, 1080 / canvas.height), dw = canvas.width * s, dh = canvas.height * s;
  g.drawImage(canvas, (1080 - dw) / 2, 80 + (1080 - dh) / 2, dw, dh);
  g.fillStyle = "#2b241d"; g.font = "600 52px Fraunces, Georgia"; g.textAlign = "center"; g.fillText("My place, carved in wood.", 540, 1220);
  g.font = "500 30px Inter, sans-serif"; g.fillStyle = "#7a6d5f"; g.fillText(`Make yours at ${C.siteUrl.replace(/^https?:\/\//, "")}`, 540, 1275);
  return new Promise(r => c.toBlob(r, "image/png"));
}
function save(blob, name) { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
async function share() {
  const url = shareUrl(), file = new File([await snapBlob()], "my-handgrain-topo.png", { type: "image/png" });
  const data = { title: "My Handgrain topo board", text: "Look what I designed 👀", url };
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ ...data, files: [file] }); } catch {} }
  else if (navigator.share) { try { await navigator.share(data); } catch {} }
  else copy();
}
async function copy() { try { await navigator.clipboard.writeText(shareUrl()); toast("Link copied — paste it anywhere"); } catch { toast("Copy the link from the address bar"); } }
async function snap() { save(await snapBlob(), "my-handgrain-topo.png"); toast("Image saved — ready for Insta"); }
function download(kind) {
  if (!G.tris) return; const base = "handgrain-" + encode().split("_").slice(0, 9).join("_"), s = spec();
  if (kind === "stl") save(stlBlob(G.tris), base + ".stl");
  if (kind === "svg") save(new Blob([svgText(G.t, G.nx, G.ny, s)], { type: "image/svg+xml" }), base + "_layers.svg");
  if (kind === "png") heightCanvas(G.t, G.nx, G.ny).toBlob(b => save(b, base + "_heightmap.png"));
  if (kind === "paint") { if (!T.paint) { toast("This order is natural wood — no paint guide"); return; } paintGuideCanvas().toBlob(b => save(b, base + "_paint-guide.png")); }
}

/* ---------- checkout ---------- */
const co = $("#checkout");
function checkout() {
  if (C.stripePaymentLink) { location.href = `${C.stripePaymentLink}?client_reference_id=${encodeURIComponent(encode())}`; return; }
  $(".co-line").textContent = `Topo Map · ${placeLabel()} · $${price()}`; co.hidden = false;
}
co.addEventListener("click", e => { if (e.target === co || e.target.matches("[data-close-co]")) co.hidden = true; });
co.querySelector("form").addEventListener("submit", e => { e.preventDefault(); co.hidden = true; toast("Order received! (demo — connect Stripe to take payment)"); });

/* ---------- start ---------- */
const shared = location.hash.startsWith("#t=") ? decode(location.hash.slice(3)) : null;
if (shared) Object.assign(T, shared);
programmatic = true; map.invalidateSize({ animate: false }); programmatic = false;
layoutFrame();
if (T.b) showBounds(T.b); else T.b = frameBounds();
new ResizeObserver(() => { if (document.body.dataset.step !== "0") return; programmatic = true; map.invalidateSize({ animate: false }); programmatic = false; layoutFrame(); showBounds(T.b); }).observe($("#mapwrap"));
new ResizeObserver(sizeView).observe($(".pv3d"));
sizeView(); sync(); rebuild();
if (shared) go(steps.length - 1);
window.__topo = { T, G, encode, decode, spec, price };
