/* Handgrain — Topo Map designer.
   Customer frames an area on the map → live carved-wood preview → share / checkout.
   Heights come from topo/core.mjs — the same engine the shop uses for the cut files — so the preview is the board that gets cut.
   The whole order is one short code (#t=…), which is also what checkout and the shop receive. */
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { encodeOrder, decodeOrder, samplePalette, previewHeights, lon2x, lat2y, x2lon, y2lat, TOPO_DEFAULTS } from "./topo/core.mjs";
import { rimStrokes } from "./topoextras.mjs";
import { getTile, bandOf, bandRange } from "./topo/browser.mjs";
import * as P from "./pricing.mjs";

const C = window.HG_CONFIG, TC = { ...TOPO_DEFAULTS, sizeIn: C.sizeIn, ...TOPO_SITE(), ...(C.topo || {}) };
function TOPO_SITE() {          // site-level defaults; override any of them with HG_CONFIG.topo
  return {
    start: { center: [37.742, -119.575], zoom: 11.5 },     // where the map opens (Yosemite Valley)
    // Free public servers: fine for testing. Swap for a paid/self-hosted provider before real traffic.
    streetTiles: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    contourTiles: "https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png",
    geocoder: "https://nominatim.openstreetmap.org/search?format=json&limit=1&q=",
    previewCells: 240
  };
}
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const IN = 25.4, FT = 3.28084;

/* ---------- order ---------- */
const T = { b: null, size: "m", orient: "l", wood: "walnut", style: "sm", edge: "e", paint: "", bands: 5, colors: [], water: "#3f7fa6", place: "", turn: 0 };
const encode = () => encodeOrder(T);
// site-side extras (thickness, finish, lakes, engraving) ride next to the engine code as &x=<base64 json>
const X = { thick: "t19", finish: "natural", resin: "", eng: { where: "", l1: "", l2: "", coords: false } };
const xDefault = () => X.thick === "t19" && X.finish !== "shaded" && !X.resin && !X.eng.where;
const xEnc = () => xDefault() ? "" : "&x=" + btoa(unescape(encodeURIComponent(JSON.stringify(P.cleanTopoX(X, T))))).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
function xDec(str) { try { return JSON.parse(decodeURIComponent(escape(atob(str.replace(/-/g, "+").replace(/_/g, "/"))))); } catch { return null; } }
const hashOf = () => "#t=" + encode() + xEnc();
const shareUrl = () => `${location.origin}${location.pathname}${hashOf()}`;
const thickOf = () => P.TOPO.thick[X.thick] || P.TOPO.thick.t19;
function boardIn() { const [a, b] = TC.sizeIn[T.size]; return T.orient === "p" ? [b, a] : [a, b]; }
// Topo prices belong in pricing.mjs (shared with checkout). Until priceTopo() exists there, this placeholder keeps the page working.
const price = (o = T, x = X) => P.priceTopo({ ...o, x });

/* ---------- map ---------- */
const map = L.map("map", { zoomSnap: 0, zoomDelta: .5, worldCopyJump: true }).setView(TC.start.center, TC.start.zoom);
const layers = {
  street: L.tileLayer(TC.streetTiles, { maxZoom: 19, attribution: "© OpenStreetMap" }),
  topo: L.tileLayer(TC.contourTiles, { maxZoom: 17, attribution: "© OpenStreetMap, SRTM | © OpenTopoMap" }),
  sat: L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", { maxZoom: 18, attribution: "Imagery © Esri, Maxar, Earthstar Geographics" })
};
let basemap = "topo"; layers.topo.addTo(map);          // contours first: it shows the mountains you are about to carve
let programmatic = false;
const quiet = fn => { programmatic = true; try { fn(); } finally { programmatic = false; } };

function layoutFrame() {
  const wrap = $("#mapwrap"), f = $("#frame"), [wi, hi] = boardIn(), a = wi / hi;
  const mw = wrap.clientWidth, mh = wrap.clientHeight;
  const tr = (T.turn || 0) * Math.PI / 180, cs = Math.abs(Math.cos(tr)), sn = Math.abs(Math.sin(tr));
  let w = Math.min(mw * .76 / (cs + sn / a), mh * .6 / (cs / a + sn)), h = w / a;
  Object.assign(f.style, { width: w + "px", height: h + "px", left: (mw - w) / 2 + "px", top: Math.max(34, (mh - (w * sn + h * cs)) * .25) + (w * sn + h * cs - h) / 2 + "px" });   // sits high, clear of the corner preview
  // a turned board: the frame spins on the map, and shrinks a little so its corners stay in view
  f.style.transform = T.turn ? `rotate(${T.turn}deg)` : "";
  f.firstElementChild.textContent = `Your board · ${wi} × ${hi}"`;
}
function frameBounds() {
  const f = $("#frame"), x = f.offsetLeft, y = f.offsetTop;
  const nw = map.containerPointToLatLng([x, y]), se = map.containerPointToLatLng([x + f.offsetWidth, y + f.offsetHeight]);
  return { n: nw.lat, w: nw.lng, s: se.lat, e: se.lng };
}
function showBounds(b) {        // put the map so the frame sits exactly on bounds b
  const f = $("#frame"), wrap = $("#mapwrap"), fw = f.offsetWidth; if (!fw) return;
  const z = Math.log2(fw / (lon2x(b.e) - lon2x(b.w)));
  const lat = y2lat((lat2y(b.n) + lat2y(b.s)) / 2), lng = (b.w + b.e) / 2;
  const off = L.point(wrap.clientWidth / 2 - (f.offsetLeft + fw / 2), wrap.clientHeight / 2 - (f.offsetTop + f.offsetHeight / 2));
  quiet(() => map.setView(map.unproject(map.project([lat, lng], z).add(off), z), z, { animate: false }));
}
function reshape(b) {           // same centre and ground area, new board shape
  const [wi, hi] = boardIn(), a = wi / hi, x0 = lon2x(b.w), x1 = lon2x(b.e), y0 = lat2y(b.n), y1 = lat2y(b.s);
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, w = Math.sqrt((x1 - x0) * (y1 - y0) * a), h = w / a;
  return { n: y2lat(cy - h / 2), s: y2lat(cy + h / 2), w: x2lon(cx - w / 2), e: x2lon(cx + w / 2) };
}
map.on("moveend", () => { if (programmatic || document.body.dataset.step !== "0") return; T.b = frameBounds(); T.place = ""; later(); });
/* turn the board on the map */
const turnUI = () => { const v = ((T.turn || 0) + 180) % 360 - 180, r = $("#turn"); if (r) { r.value = v; $("#turnV").textContent = v ? `${Math.abs(v)}° ${v < 0 ? "left" : "right"}` : "North up"; } };
$("#turn")?.addEventListener("input", e => { const v = Math.abs(+e.target.value) < 3 ? 0 : +e.target.value, b = T.b; T.turn = (v + 360) % 360; turnUI(); layoutFrame(); showBounds(b); later(); });
/* ready-made places (each one is a finished order code) */
const PLACES = { ridge: { name: "Shawangunk Ridge", code: "t2_4179412_-7440163_4164680_-7410557_l_l_walnut_sm_fr328", x: { thick: "t19", finish: "natural", resin: "blue", eng: { where: "rim", l1: "SHAWANGUNK RIDGE · NEW YORK", l2: "", coords: false } } } };
function usePlace(k) { const p = PLACES[k], o = p && decodeOrder(p.code); if (!o) return; Object.assign(T, { turn: 0 }, o, { place: p.name }); const x = P.cleanTopoX(p.x, o); Object.assign(X, x); X.eng = { ...x.eng }; $("#engL1").value = X.eng.l1; $("#engL2").value = X.eng.l2; $("#engCoords").checked = X.eng.coords; turnUI(); }
$$("[data-place]").forEach(b => b.addEventListener("click", () => { usePlace(b.dataset.place); layoutFrame(); showBounds(T.b); rebuild(); sync(); }));
$("#search").addEventListener("submit", async ev => {
  ev.preventDefault();
  const q = $("#q").value.trim(); if (!q) return;
  status("Searching…");
  try {
    const j = await (await fetch(TC.geocoder + encodeURIComponent(q))).json();
    if (!j.length) { status(`Couldn't find “${q}”. Try a nearby town or the full name.`, true); return; }
    const bb = j[0].boundingbox.map(Number);
    quiet(() => map.fitBounds([[bb[0], bb[2]], [bb[1], bb[3]]], { maxZoom: 13, animate: false }));
    T.b = frameBounds(); T.place = q; rebuild();
  } catch { status("Search isn't responding. Drag the map instead.", true); }
});

/* ---------- 3D preview (same light and tone as the board builder) ---------- */
const canvas = $("#viewCanvas");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(35, 1, 0.1, 400);
scene.add(new THREE.HemisphereLight(0xfff6ea, 0x8a7560, .95));
const sun = new THREE.DirectionalLight(0xffeedd, 3.1); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; scene.add(sun);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.ShadowMaterial({ opacity: 0.18 }));
floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
// "Real look": the board sitting on a tabletop (scene units are inches)
const ground = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), new THREE.MeshStandardMaterial({ roughness: 0.92 }));
ground.rotation.x = -Math.PI / 2; ground.position.y = -0.002; ground.receiveShadow = true; ground.visible = false; scene.add(ground);
const SURF = { studio: { n: "Studio", c: "#efe6d8" }, linen: { n: "Linen", c: ["#ece3d3", "#d9cdb8"] }, slate: { n: "Slate", c: ["#3b3d40", "#26282b"] }, oak: { n: "Oak table", img: "img/wood/oak.jpg" } };
function surfCanvas(k) { const c = document.createElement("canvas"); c.width = c.height = 512; const g = c.getContext("2d"); g.fillStyle = SURF[k].c[0]; g.fillRect(0, 0, 512, 512);
  const d = g.getImageData(0, 0, 512, 512); for (let i = 0; i < d.data.length; i += 4) { const px = (i / 4) % 512, py = (i / 4 / 512) | 0, n = (Math.random() - .5) * (k === "slate" ? 22 : 14) + (k === "linen" ? (px % 3 ? 0 : -5) + (py % 3 ? 0 : -5) : 0); d.data[i] += n; d.data[i + 1] += n; d.data[i + 2] += n; }
  g.putImageData(d, 0, 0); return c; }
let surface = "linen";
function setSurface(k) {
  surface = k; $$("#surf button").forEach(b => b.classList.toggle("on", b.dataset.s === k));
  if (k === "studio") { ground.visible = false; floor.visible = true; return; }
  const tx = SURF[k].img ? new THREE.TextureLoader().load(SURF[k].img) : new THREE.CanvasTexture(surfCanvas(k));
  tx.wrapS = tx.wrapT = SURF[k].img ? THREE.MirroredRepeatWrapping : THREE.RepeatWrapping; tx.repeat.set(SURF[k].img ? 14 : 30, SURF[k].img ? 14 : 30); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8;
  ground.material.map = tx; ground.material.needsUpdate = true; ground.visible = true; floor.visible = false;
}
$("#surf").innerHTML = '<span>Table</span>' + Object.entries(SURF).map(([k, v]) => `<button type="button" data-s="${k}" title="${v.n}" style="${v.img ? `background-image:url(${v.img})` : `background:${Array.isArray(v.c) ? v.c[0] : v.c}`}"></button>`).join("");
$$("#surf button").forEach(b => b.addEventListener("click", e => { e.stopPropagation(); setSurface(b.dataset.s); }));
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

/** Watertight block from the engine's heights (mm): carved top, four sides down to the table, flat bottom. Row 0 = south edge. */
function buildSolid(Z, nx, ny, g) {
  const X = i => (i + 0.5) * g, Y = j => (j + 0.5) * g, per = 2 * (nx - 1) + 2 * (ny - 1);
  const pos = new Float32Array((2 * (nx - 1) * (ny - 1) + 3 * per) * 9), cell = new Int32Array(pos.length / 3).fill(-1); let o = 0;
  const v = (x, y, z, k = -1) => { cell[o / 3] = k; pos[o++] = x; pos[o++] = y; pos[o++] = z; };
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
    v(X(i), Y(j), Z[a], a); v(X(i + 1), Y(j), Z[b], b); v(X(i + 1), Y(j + 1), Z[d], d);
    v(X(i), Y(j), Z[a], a); v(X(i + 1), Y(j + 1), Z[d], d); v(X(i), Y(j + 1), Z[c], c);
  }
  const ring = [];                                      // counter-clockwise seen from above
  for (let i = 0; i < nx - 1; i++) ring.push([i, 0]);
  for (let j = 0; j < ny - 1; j++) ring.push([nx - 1, j]);
  for (let i = nx - 1; i > 0; i--) ring.push([i, ny - 1]);
  for (let j = ny - 1; j > 0; j--) ring.push([0, j]);
  const cx = (X(0) + X(nx - 1)) / 2, cy = (Y(0) + Y(ny - 1)) / 2;
  for (let k = 0; k < ring.length; k++) {
    const [pi, pj] = ring[k], [qi, qj] = ring[(k + 1) % ring.length], pz = Z[pj * nx + pi], qz = Z[qj * nx + qi];
    v(X(pi), Y(pj), 0); v(X(qi), Y(qj), 0); v(X(qi), Y(qj), qz);
    v(X(pi), Y(pj), 0); v(X(qi), Y(qj), qz); v(X(pi), Y(pj), pz);
    v(cx, cy, 0); v(X(qi), Y(qj), 0); v(X(pi), Y(pj), 0);
  }
  return { pos, cell, top: 2 * (nx - 1) * (ny - 1) * 3 };
}
let mesh = null, words = null, camFor = "";
const RESIN = { blue: "#1f5a96", green: "#2f8a6c", teal: "#1f8a90", smoke: "#5f5b55" };
function showMesh() {
  const { Z: Z0, nx, ny, g, t, sea, lake, pool, rim, L: Lb } = G.prep, wet = k => sea[k] || lake?.[k], Z = X.resin && pool ? Z0.map((v, k) => (wet(k) && !rim[k] ? v + pool - 0.15 : v)) : Z0, S = buildSolid(Z, nx, ny, g), geo = new THREE.BufferGeometry();
  const shaded = X.finish === "shaded" && !T.paint, painted = !!T.paint || shaded || !!X.resin;
  geo.setAttribute("position", new THREE.BufferAttribute(S.pos, 3));
  if (painted) {
    const lin = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; }, cols = T.colors.map(lin), col = new Float32Array(S.pos.length);
    const wd0 = C.woods.find(x => x.id === T.wood) || C.woods[0], lo = lin(wd0.dark).map(v => v * 0.45), hi = lin(wd0.base).map(v => Math.min(1, v * 1.08));
    const wc = X.resin ? lin(RESIN[X.resin]) : lin(T.water), NO = [-1, 0, 0];
    for (let q = 0; q < S.cell.length; q++) { const k = S.cell[q];
      let c = k < 0 || rim[k] ? NO : (X.resin ? wet(k) : sea[k] && T.paint) ? wc : T.paint ? cols[bandOf(t[k], T.bands)] : shaded ? (() => { const u = Math.pow(Math.min(1, Math.max(0, t[k])), 0.8); return [0, 1, 2].map(i => lo[i] + (hi[i] - lo[i]) * u); })() : NO;
      col[q * 3] = c[0]; col[q * 3 + 1] = c[1]; col[q * 3 + 2] = c[2]; }
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  }
  if (woodMat.vertexColors !== painted) { woodMat.vertexColors = painted; woodMat.needsUpdate = true; }
  U.uPainted.value = painted ? 1 : 0;
  const wd = C.woods.find(x => x.id === T.wood) || C.woods[0]; U.uLight.value.set(wd.base); U.uDark.value.set(wd.dark);
  geo.computeVertexNormals();
  if (T.style !== "st") {                               // smooth shading on the carved face, straight from the height field
    const na = geo.attributes.normal.array;
    for (let q = 0; q < S.top; q++) { const k = S.cell[q], i = k % nx, j = (k - i) / nx, il = Math.max(0, i - 1), ir = Math.min(nx - 1, i + 1), jd = Math.max(0, j - 1), ju = Math.min(ny - 1, j + 1);
      const gx = (Z[j * nx + ir] - Z[j * nx + il]) / ((ir - il) * g), gy = (Z[ju * nx + i] - Z[jd * nx + i]) / ((ju - jd) * g), l = Math.hypot(gx, gy, 1);
      na[q * 3] = -gx / l; na[q * 3 + 1] = -gy / l; na[q * 3 + 2] = 1 / l; }
  }
  geo.translate(-Lb.Lw / 2, -Lb.Lh / 2, 0);
  if (mesh) { scene.remove(mesh); mesh.geometry.dispose(); }
  mesh = new THREE.Mesh(geo, woodMat); mesh.rotation.x = -Math.PI / 2; mesh.scale.setScalar(1 / IN);   // scene is in inches, like the board builder
  mesh.castShadow = mesh.receiveShadow = true; scene.add(mesh);
  // words on the rim: the same strokes the V-bit follows
  if (words) { scene.remove(words); words.geometry.dispose(); words = null; }
  const R = X.eng.where === "rim" && T.edge === "f" ? rimStrokes(encode(), X.eng, thickOf().mm) : null;
  if (R) { const v = [], z = (G.prep.T + 0.06) / IN, q = R.L, w = 0.55; for (const l of R.lines) { const P = l.map(([x, y]) => (q.rot ? [q.y1 - y, x - q.x0] : [x - q.x0, y - q.y0]));
      for (let i = 1; i < P.length; i++) { const [a, b] = [P[i - 1], P[i]], L2 = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ex = (b[0] - a[0]) / L2 * w * .6, ey = (b[1] - a[1]) / L2 * w * .6, px = -(b[1] - a[1]) / L2 * w, py = (b[0] - a[0]) / L2 * w, c = [[a[0] - ex + px, a[1] - ey + py], [a[0] - ex - px, a[1] - ey - py], [b[0] + ex - px, b[1] + ey - py], [b[0] + ex + px, b[1] + ey + py]];
        for (const n of [0, 1, 2, 0, 2, 3]) v.push((c[n][0] - Lb.Lw / 2) / IN, z, -(c[n][1] - Lb.Lh / 2) / IN); } }
    const wg = new THREE.BufferGeometry(); wg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(v), 3)); words = new THREE.Mesh(wg, new THREE.MeshBasicMaterial({ color: 0x1d120a, transparent: true, opacity: .72, side: THREE.DoubleSide })); scene.add(words); }
  const m = Math.max(Lb.Lw, Lb.Lh) / IN, sc = sun.shadow.camera;
  sun.position.set(-m * 1.05, m * .62, -m * .5);   // low light from the north-west, the way maps are shaded, so ridges and valleys read Object.assign(sc, { left: -m, right: m, top: m, bottom: -m, near: .1, far: m * 5 }); sc.updateProjectionMatrix();
  if (camFor !== T.size + T.orient) fitCam();
}
function fitCam() {             // frame the whole board for the current viewer shape
  if (!T.b) return; const [wi, hi] = boardIn(), tan = Math.tan(cam.fov * Math.PI / 360);
  const d = 1.18 * Math.max((wi / 2) / (tan * cam.aspect) + hi * .4, (hi * .62) / tan);
  camFor = T.size + T.orient; cam.position.set(0, d * .82, d * .58); ctl.target.set(0, 0, 0); ctl.minDistance = d * .4; ctl.maxDistance = d * 2.2;
}
function sizeView() { const { clientWidth: w, clientHeight: h } = canvas; if (!w || !h) return; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); fitCam(); }
(function loop() { requestAnimationFrame(loop); ctl.update(); renderer.render(scene, cam); })();

/* ---------- pipeline: map frame → engine heights → mesh ---------- */
const G = { prep: null, seq: 0, area: "" };
function status(msg, err) { const e = $("#status"); e.hidden = !msg; e.textContent = msg || ""; e.classList.toggle("err", !!err); if (err) setTimeout(() => { if (e.textContent === msg) e.hidden = true; }, 5000); }
function process() {
  if (!G.prep) return;
  showMesh();
  const p = G.prep, mid = (T.b.n + T.b.s) / 2 * Math.PI / 180, wm = Math.abs(T.b.e - T.b.w) * 111320 * Math.cos(mid) / 1609.344, hm = Math.abs(T.b.n - T.b.s) * 110540 / 1609.344;
  const f1 = v => v >= 10 ? Math.round(v).toLocaleString() : v.toFixed(1);
  G.area = `${f1(wm)} × ${f1(hm)} mi`;
  $("#f-area").textContent = G.area; $("#f-elev").textContent = `${Math.round(p.lo * FT).toLocaleString()} – ${Math.round(p.hi * FT).toLocaleString()}\u00a0ft`;
  const notes = [];
  if (p.capped) notes.push(p.D < 0.5 ? "This spot is basically flat, so the board will be almost flat. Try framing some hills." : "This area is fairly flat, so the carving will be gentle.");
  if (p.dataMm > 2.5) notes.push("You're zoomed in past the elevation data, so detail will look soft. Zoom out a little for crisper terrain.");
  $("#topoNote").hidden = !notes.length; $("#topoNote").textContent = notes.join(" ");
  syncLegend(); sync();
}
async function rebuild() {
  if (!T.b) return;
  const seq = ++G.seq, order = { ...T, b: { ...T.b } };
  status("Reading the terrain…");
  try { const prep = await previewHeights(order, getTile, { sizeIn: TC.sizeIn, cells: X.resin ? Math.round(TC.previewCells * 1.6) : TC.previewCells, thickMm: thickOf().mm, maxReliefMm: thickOf().relief, lakes: !!X.resin }); if (seq !== G.seq) return; G.prep = prep; process(); status(""); }
  catch (e) { console.error(e); if (seq === G.seq) status("Couldn't load the terrain here. Check your connection, then nudge the map.", true); }
}
let timer = 0; const later = () => { clearTimeout(timer); timer = setTimeout(rebuild, 400); };

/* ---------- paint legend ---------- */
let legendKey = "";
function syncLegend() {         // swatches are rebuilt only when their set changes, so an open colour picker survives
  const hasSea = !!G.prep && G.prep.sea.some((v, k) => v && !G.prep.rim[k]);
  $("#paintbox").hidden = !T.paint; $("#bandsv").textContent = T.bands; $("#bands").value = T.bands;
  if (!T.paint || !G.prep) return;
  const key = `${T.paint}/${T.bands}/${hasSea ? 1 : 0}`;
  if (key !== legendKey) {
    legendKey = key;
    const rows = hasSea ? [`<label><input type="color" data-c="w" value="${T.water}" aria-label="Water colour"><span>Water</span></label>`] : [];
    for (let k = T.bands - 1; k >= 0; k--) rows.push(`<label><input type="color" data-c="${k}" value="${T.colors[k]}" aria-label="Colour ${k + 1}"><span data-r="${k}"></span></label>`);
    $("#legend").innerHTML = rows.join("");
  }
  for (let k = 0; k < T.bands; k++) $(`[data-r="${k}"]`).textContent = bandRange(k, T.bands, G.prep.lo, G.prep.hi);
}
$("#legend").addEventListener("input", e => { const c = e.target.dataset.c; if (c === "w") T.water = e.target.value; else T.colors[+c] = e.target.value; process(); });
$("#bands").addEventListener("input", e => { T.bands = +e.target.value; T.colors = samplePalette(T.paint, T.bands); process(); });

/* ---------- wizard ---------- */
const steps = $$(".step"); let step = 0;
function renderWoods() {
  const base = price({ ...T, wood: "maple" });
  $(".woods").innerHTML = C.woods.map(w => { const add = price({ ...T, wood: w.id }) - base;
    return `<button type="button" data-v="${w.id}"><i style="${w.img ? `background-image:url(img/wood/${w.img}.jpg)` : `background:linear-gradient(135deg,${w.base},${w.dark})`}"></i>${w.name}<small>${add ? "+$" + add : "included"}</small></button>`; }).join("");
}
renderWoods();
const WHY = { maple: "Pale and tight-grained. Shadows in the valleys read beautifully.", oak: "Warm and open-grained, a classic cabin look.", cherry: "Starts pink and deepens to red-brown over the years.", walnut: "Deep chocolate brown. The one most people pick.", spalted: "Natural dark lines run through the maple, like rivers on a map.", purple: "Turns deep purple in the light. A conversation piece.", shedua: "Golden-brown with a ribbon grain.", burl: "Rare, swirling grain. No two alike." };
const SIZE_WHY = { s: "A desk or shelf piece. Great for a favorite trail or a lake.", m: "The most popular. Room for a whole mountain range or a national park.", l: "A wall or coffee-table statement with the most detail." };
const STEP_TXT = [["Your place, carved in wood.", "Frame any spot on Earth. We carve its mountains into solid hardwood."], ["Pick a size", "Same place, bigger board, more detail."], ["Pick your wood", "Every piece has its own grain."], ["Finish it", "Thickness, color and water. Make it really yours."], ["Make it yours", "Carve the place, the climbs you did, your names or a date."], ["Ready for the bench.", "Check it over. Cut, sanded and finished by hand."]];
$$("[data-size]").forEach(el => { const [a, b] = TC.sizeIn[el.dataset.size]; el.textContent = `${a}×${b}"`; });

function sync() {
  document.body.dataset.step = step;
  steps.forEach((el, i) => el.classList.toggle("on", i === step));
  $(".progress i").style.width = `${(step / (steps.length - 1)) * 100}%`;
  $$(".opts[data-field], .woods").forEach(box => { const f = box.dataset.field, cur = f === "basemap" ? basemap : T[f];
    $$("button", box).forEach(b => b.classList.toggle("sel", cur === b.dataset.v)); });
  $$(".price-live").forEach(el => el.textContent = "$" + price());
  $$(".tsteps button").forEach(b => { const k = +b.dataset.go; b.classList.toggle("on", k === step); b.classList.toggle("done", k < step); });
  $("#tTitle").textContent = STEP_TXT[step][0]; $("#tSub").textContent = STEP_TXT[step][1];
  $("#sizeWhy").textContent = SIZE_WHY[T.size] || ""; $("#woodWhy").textContent = WHY[T.wood] || "";
  const fr = price({ ...T, edge: "f" }) - price({ ...T, edge: "e" }), pa = price({ ...T, paint: "atlas" }) - price({ ...T, paint: "" });
  if (X.eng.where === "rim" && T.edge !== "f") { X.eng.where = "back"; toast("Moved your words to the back (the frame needs the Framed rim edge)"); }
  $$("[data-xfield]").forEach(box => { const f = box.dataset.xfield, cur = f === "where" ? X.eng.where : X[f]; $$("button", box).forEach(b => b.classList.toggle("sel", cur === b.dataset.v)); });
  const dx = (patch, xp) => price(T, { ...X, ...patch, eng: { ...X.eng, ...(xp || {}) } }) - price(T, { ...X, ...Object.fromEntries(Object.keys(patch).map(k => [k, k === "thick" ? "t19" : k === "finish" ? "natural" : ""])), eng: { ...X.eng, ...(xp ? { where: "" } : {}) } });
  $$("[data-xp]").forEach(el => { const [k, v] = el.dataset.xp.split(":"); const d = k === "eng" ? price({ ...T, edge: "f" }, { ...X, eng: { ...X.eng, where: v, l1: X.eng.l1 || "X" } }) - price({ ...T, edge: "f" }, { ...X, eng: { ...X.eng, where: "" } }) : k === "finish" && v === "painted" ? price({ ...T, paint: T.paint || "atlas" }, { ...X, finish: "painted" }) - price({ ...T, paint: "" }, { ...X, finish: "natural" }) : dx({ [k]: v }); el.textContent = d > 0 ? "+$" + d : k === "thick" && v === "t19" ? "included" : ""; });
  $("#palettes").hidden = X.finish !== "painted";
  const ra = price(T, { ...X, resin: "blue" }) - price(T, { ...X, resin: "" }); $("#resinNote").textContent = `Lakes, rivers and ocean get poured with tinted resin: glassy, deep, and flush with the shore. +$${ra}`;
  $("#engFields").hidden = !X.eng.where; $("#rimHint").hidden = T.edge === "f";
  $("#l1hint").textContent = X.eng.where === "rim" ? "bottom of the frame" : "first line"; $("#l2hint").textContent = X.eng.where === "rim" ? "top of the frame" : "second line";
  if (!$("#engL1").value && T.b) $("#engL1").placeholder = P.cleanTopoText(T.place || "Your place") || "YOUR PLACE";
  $$("[data-tp=framed]").forEach(el => el.textContent = "+$" + fr); $$("[data-tp=painted]").forEach(el => el.textContent = `Hand-painting adds $${pa}.`);
  if (step === 2) renderWoods(); if (step >= 1) { if (!ground.visible && surface !== "studio" && !ground.material.map) setSurface(surface); }
  $("[data-back]").style.visibility = step ? "visible" : "hidden";
  $("[data-next]").style.display = step === steps.length - 1 ? "none" : "";
  if (step === steps.length - 1) { summary(); mountCheckout(); }
  if (T.b) history.replaceState(null, "", location.pathname + location.search + hashOf());
}
function placeLabel() {
  if (T.place) return T.place;
  const la = (T.b.n + T.b.s) / 2, lo = (T.b.w + T.b.e) / 2;
  return `${Math.abs(la).toFixed(3)}°${la >= 0 ? "N" : "S"}, ${Math.abs(lo).toFixed(3)}°${lo >= 0 ? "E" : "W"}`;
}
function summary() {
  const w = C.woods.find(x => x.id === T.wood), [a, b] = boardIn(), r = v => Math.round(v * 2) / 2;
  const Q = P.topoParts({ ...T, x: X }), pr = v => (v ? "+$" + v : undefined);
  const opts = [{ k: "Place", v: placeLabel(), go: "0" }, { k: "Covers", v: G.area || "—", go: "0" }, { k: "Size", v: `~${r(a)}″ × ${r(b)}″`, go: "1" }, { k: "Thickness", v: thickOf().n.replace('"', "″"), pr: pr(Q.thick), go: "1" }, { k: "Wood", v: w.name, go: "2" },
    { k: "Carve", v: T.style === "st" ? "Stepped" : "Smooth", go: "3" }, { k: "Edge", v: T.edge === "f" ? "Framed rim" : "Natural edge", pr: pr(Q.edge), go: "3" },
    { k: "Color", v: T.paint ? `Hand-painted, ${T.bands} colors` : P.TOPO.finish[X.finish].n, pr: pr(Q.finish), go: "3" },
    ...(X.resin ? [{ k: "Water", v: P.TOPO.resin[X.resin], pr: pr(Q.resin), go: "3", rm: "resin" }] : []), ...(X.eng.where ? [{ k: "Words", v: P.topoSummary({ ...T, x: X }).engrave, pr: pr(Q.eng), go: "4", rm: "eng" }] : [])];
  const el = $(".summary"), t = price();
  el.innerHTML = HGCheckout.summaryHTML({ title: "Topo map", base: Q.base, opts, fin: [[`Handgrain Sweep brush`, `<span style="color:#3f7a46">Free</span>`], ["Shipping + tax", `<span style="color:#3f7a46">Included</span>`]], total: t });
  HGCheckout.bindSummary(el, n => go(+n), k => { if (k === "resin") X.resin = ""; if (k === "eng") X.eng.where = ""; rebuild(); sync(); });
}
function go(n) {
  const was = step; step = Math.min(Math.max(n, 0), steps.length - 1); if (CO.stage === "done" && step !== steps.length - 1) { CO.stage = null; CO.open = false; } sync(); window.scrollTo({ top: 0, behavior: "smooth" });
  requestAnimationFrame(() => { sizeView(); if (step === 0 && was !== 0) { quiet(() => map.invalidateSize({ animate: false })); layoutFrame(); showBounds(T.b); } });
}
$$(".tsteps button").forEach(b => b.addEventListener("click", () => go(+b.dataset.go)));
$(".wizard").addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return;
  const box = b.closest("[data-field]");
  if (box && b.dataset.v !== undefined) {
    const f = box.dataset.field, v = b.dataset.v;
    if (f === "basemap") { if (v !== basemap) { map.removeLayer(layers[basemap]); basemap = v; layers[v].addTo(map); } sync(); return; }
    T[f] = v;
    if (f === "paint" && v) T.colors = samplePalette(v, T.bands);
    if (f === "size" || f === "orient") { T.b = reshape(T.b); layoutFrame(); rebuild(); sync(); return; }
    if (f === "style" || f === "edge") { rebuild(); sync(); return; }      // these change the carved heights
    process(); return;
  }
  const xb = b.closest("[data-xfield]");
  if (xb && b.dataset.v !== undefined) {
    const f = xb.dataset.xfield, v = b.dataset.v;
    if (f === "thick") { X.thick = v; rebuild(); sync(); return; }
    if (f === "finish") { X.finish = v; if (v === "painted") { if (!T.paint) { T.paint = "atlas"; T.colors = samplePalette("atlas", T.bands); } } else T.paint = ""; process(); return; }
    if (f === "resin") { X.resin = v; rebuild(); sync(); return; }
    if (f === "where") { X.eng.where = v; if (v === "rim" && T.edge !== "f") { T.edge = "f"; toast("Switched to the Framed rim so the words have a home (+$" + P.TOPO.framed + ")"); rebuild(); } sync(); if (v) setTimeout(() => $("#engL1").focus(), 50); return; }
  }
  if (b.matches("[data-next]")) go(step + 1);
  if (b.matches("[data-back]")) go(step - 1);
});

["engL1", "engL2"].forEach(id => $("#" + id).addEventListener("input", e => { const el = e.target, at = el.selectionStart, v = el.value.toUpperCase().replace(/[‘’]/g, "'").replace(P.TOPO_CHARS, "").slice(0, 34);
  if (v !== el.value) { el.value = v; try { el.setSelectionRange(at, at); } catch {} }
  X.eng[id === "engL1" ? "l1" : "l2"] = P.cleanTopoText(v); sync(); }));
$("#engCoords").addEventListener("change", e => { X.eng.coords = e.target.checked; sync(); });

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
  HGSite.stamp(g, 1080, 1350);
  return new Promise(r => c.toBlob(r, "image/png"));
}
function save(blob, name) { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
async function share() {
  const url = shareUrl(), file = new File([await snapBlob()], "my-handgrain-topo.png", { type: "image/png" });
  const data = { title: "My Handgrain topo board", text: "Look what I designed", url };
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ ...data, files: [file] }); } catch {} }
  else if (navigator.share) { try { await navigator.share(data); } catch {} }
  else copy();
}
async function copy() { try { await navigator.clipboard.writeText(shareUrl()); toast("Link copied — paste it anywhere"); } catch { toast("Copy the link from the address bar"); } }
async function snap() { save(await snapBlob(), "my-handgrain-topo.png"); toast("Image saved — ready for Insta"); }

/* ---------- checkout: inline under the button (HGCheckout), the order is just the code ---------- */
const CO = {};
function mountCheckout() {
  const box = $("#topoCo"); if (!box || !window.HGCheckout) return;
  HGCheckout.mount(box, { state: CO, total: () => price(), needs21: () => false, purchase: async info => {
    const code = encode(), place = placeLabel();
    if (C.api) { const r = await fetch(C.api + "/checkout", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind: "topo", order: { code, place, x: P.cleanTopoX(X, T) }, email: info.email, name: info.name, embedded: !!info.embedded }) });
      const j = await r.json(); if (j.clientSecret || j.url) return j; throw new Error(j.error || "Checkout failed"); }
    const id = HGSite.orderId(), w = C.woods.find(x => x.id === T.wood), [a, b] = boardIn();
    const order = { id, kind: "topo", code, name: info.name, email: info.email, address: [info.addr, info.city, info.zip].filter(Boolean).join(", "), date: new Date().toLocaleDateString("en-CA"), status: "new", thick: thickOf().mm, rough: +(thickOf().mm + 6.35).toFixed(2), total: price(), x: P.cleanTopoX(X, T),
      summary: { ...P.topoSummary({ ...T, x: X }, place), size: `${a}×${b}"` } };
    HGSite.saveOrder(order);
    return { demo: true, id };
  } });
  const sh = $("#topoShare"); if (sh && !sh.firstChild) { sh.innerHTML = HGCheckout.shareHTML(); HGCheckout.bindShare(sh, { share, save: snap, copy, url: shareUrl }); }
}

/* ---------- start ---------- */
const [hCode, hX] = location.hash.startsWith("#t=") ? location.hash.slice(3).split("&x=") : [];
const shared = hCode ? decodeOrder(hCode) : null;
if (shared) { Object.assign(T, shared); const x = P.cleanTopoX(hX ? xDec(hX) : null, shared); Object.assign(X, x); X.eng = { ...x.eng };
  $("#engL1").value = X.eng.l1; $("#engL2").value = X.eng.l2; $("#engCoords").checked = X.eng.coords; }
if (location.hash === "#ridge") usePlace("ridge");
turnUI();
quiet(() => map.invalidateSize({ animate: false }));
layoutFrame();
if (T.b) showBounds(T.b); else T.b = frameBounds();
new ResizeObserver(() => { if (document.body.dataset.step !== "0") return; quiet(() => map.invalidateSize({ animate: false })); layoutFrame(); showBounds(T.b); }).observe($("#mapwrap"));
new ResizeObserver(sizeView).observe($(".pv3d"));
sizeView(); sync(); rebuild();
if (shared) go(steps.length - 1);
window.__topo = { T, X, G, encode, price, hashOf };
