import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { priceBoard, BOARD, ship } from "./pricing.mjs";
import { boardOutline, offsetPoly, SHAPES } from "./shapes.mjs";
import { drawEngrave } from "./engrave-fonts.mjs";
import { ART, ART_PRICE, artOnOffer, artSVG, artLines, seasonOf } from "./engrave-art.mjs";
const FONT_MAP = { serif: "classic", sans: "modern", script: "script", italic: "italic" };

const C = window.HG_CONFIG;
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];

/* ---------- state (shareable via URL hash) ---------- */
const defaults = { type: "charcuterie", tier: "generic", game: "chess", size: "m", thick: "0.75", corner: "soft", shape: "rect",
  wood: "walnut", text: "", art: "", font: "serif", extra: [], seed: Math.floor(Math.random() * 1e6) };
let S = { ...defaults };

function encode() { return btoa(unescape(encodeURIComponent(JSON.stringify(S)))); }
function decode(h) { try { return { ...defaults, ...JSON.parse(decodeURIComponent(escape(atob(h)))) }; } catch { return null; } }
const shareUrl = () => `${location.origin}${location.pathname}#d=${encode()}`;

const price = () => priceBoard(S);

/* ---------- procedural wood texture (seeded = every board unique) ---------- */
function rng(seed) { let s = seed >>> 0; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32; }

// real wood photos: each board gets its own crop/flip of the photo, so every preview is different
const WIMG = {};
C.woods.forEach(w => { if (!w.img) return; const im = new Image(); im.src = `img/wood/${w.img}.jpg`; im.onload = () => { WIMG[w.id] = im; window.hgRefresh && window.hgRefresh(); }; });
function woodCanvas(wood, seed, w = 1024, h = 720) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const g = c.getContext("2d"), r = rng(seed);
  const im = WIMG[wood.id];
  if (im) {
    const z = 1 + r() * 0.4, sw = Math.min(im.naturalWidth, im.naturalWidth / z), sh = Math.min(im.naturalHeight, sw * h / w);
    const sx = r() * (im.naturalWidth - sw), sy = r() * (im.naturalHeight - sh);
    g.save(); if (r() < 0.5) { g.translate(w, 0); g.scale(-1, 1); } if (r() < 0.5) { g.translate(0, h); g.scale(1, -1); }
    g.drawImage(im, sx, sy, sw, sh, 0, 0, w, h); g.restore(); return c;
  }
  g.fillStyle = wood.base; g.fillRect(0, 0, w, h);
  const knots = Array.from({ length: 1 + Math.floor(r() * 3) }, () => ({ x: r() * w, y: r() * h, s: 20 + r() * 50 }));
  for (let i = 0; i < 140; i++) {
    const y0 = (i / 140) * h * 1.3 - h * 0.15, amp = 4 + r() * 10, f = 0.002 + r() * 0.004, ph = r() * 9;
    g.beginPath();
    for (let x = 0; x <= w; x += 8) {
      let y = y0 + Math.sin(x * f + ph) * amp + Math.sin(x * f * 3.1 + ph) * amp * 0.3;
      knots.forEach(k => { const d = Math.hypot(x - k.x, y - k.y); if (d < k.s * 3) y += (y - k.y) / (d + 1) * k.s * 0.9 * (1 - d / (k.s * 3)); });
      x ? g.lineTo(x, y) : g.moveTo(x, y);
    }
    g.strokeStyle = wood.dark; g.globalAlpha = 0.08 + r() * 0.22; g.lineWidth = 0.6 + r() * 2.4; g.stroke();
  }
  knots.forEach(k => { g.globalAlpha = 0.5; const gr = g.createRadialGradient(k.x, k.y, 0, k.x, k.y, k.s * 0.5);
    gr.addColorStop(0, wood.dark); gr.addColorStop(1, "transparent"); g.fillStyle = gr; g.beginPath(); g.arc(k.x, k.y, k.s * 0.5, 0, 7); g.fill(); });
  g.globalAlpha = 1;
  return c;
}

/* ---------- top-face artwork (game layouts, engraving, grooves) ---------- */
const shaped = () => (S.type === "charcuterie" || S.type === "cutting") && SHAPES[S.shape] && S.shape !== "rect";
function outlineMM() { const [a, b] = C.sizeIn[S.size]; return boardOutline(shaped() ? S.shape : "rect", a * 25.4, b * 25.4, S.corner); }
function topCanvas() {
  const wood = C.woods.find(w => w.id === S.wood);
  const c = woodCanvas(wood, S.seed); const g = c.getContext("2d"); const W = c.width, H = c.height;
  const O = outlineMM(), kx = W / O.w, ky = H / O.h, toPx = ([x, y]) => [(x + O.w / 2) * kx, (O.h / 2 - y) * ky];
  const polyPath = P => { g.beginPath(); P.forEach((q, i) => { const [x, y] = toPx(q); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.closePath(); };
  const groove = () => { if (shaped()) polyPath(offsetPoly(O.pts, -15)); else { g.beginPath(); g.roundRect(46, 46, W - 92, H - 92, 50); } };
  const burn = "rgba(40,22,10,.82)";
  const fonts = { serif: "600 64px Fraunces, Georgia", sans: "600 58px Inter, sans-serif", script: "italic 600 64px Georgia" };

  if (S.type === "game" && S.tier === "specific") {
    const m = 70, sz = Math.min(W, H) - m * 2, x0 = (W - sz) / 2, y0 = (H - sz) / 2;
    if (S.game === "chess" || S.game === "checkers") {
      const n = 8, q = sz / n;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if ((i + j) % 2) { g.fillStyle = "rgba(35,18,8,.55)"; g.fillRect(x0 + i * q, y0 + j * q, q, q); }
      g.strokeStyle = burn; g.lineWidth = 6; g.strokeRect(x0 - 8, y0 - 8, sz + 16, sz + 16);
    } else if (S.game === "backgammon") {
      const bw = W - m * 2, bh = H - m * 2, pw = bw / 13;
      for (let i = 0; i < 12; i++) { const x = m + pw * i + (i > 5 ? pw : 0);
        [[m, 1], [m + bh, -1]].forEach(([y, d], k) => { g.fillStyle = (i + k) % 2 ? "rgba(35,18,8,.6)" : "rgba(255,240,220,.35)";
          g.beginPath(); g.moveTo(x, y); g.lineTo(x + pw, y); g.lineTo(x + pw / 2, y + d * bh * 0.42); g.fill(); }); }
      g.strokeStyle = burn; g.lineWidth = 5; g.strokeRect(m, m, bw, bh); g.fillStyle = burn; g.fillRect(m + pw * 6, m, pw, bh);
    } else if (S.game === "cribbage") {
      g.fillStyle = burn;
      for (let t = 0; t < 3; t++) for (let i = 0; i < 60; i++) { const x = m + 40 + i * ((W - m * 2 - 80) / 59) + Math.floor(i / 5) * 2, y = H / 2 - 60 + t * 60;
        g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); }
    }
  }
  if (S.type === "tray" && S.tier === "specific") {
    g.strokeStyle = burn; g.lineWidth = 3; g.setLineDash([2, 10]); g.strokeRect(90, 90, W - 180, H - 180); g.setLineDash([]);
  }
  const chef = S.type === "cutting" && S.tier === "specific";
  if ((S.type === "charcuterie" || S.type === "cutting") && (S.extra.includes("groove") || chef)) {
    g.strokeStyle = "rgba(30,15,5,.55)"; g.lineWidth = 14; groove(); g.stroke();
  }
  const carved = S.type === "charcuterie" && S.tier === "specific", [bwIn] = C.sizeIn[S.size], k = W / (bwIn * 25.4);   // canvas px per mm
  if (carved) {                                          // same shapes the shop cuts: juice groove, dip well, cracker channel
    const well = (x, y, w, h, r) => { const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, "rgba(20,10,4,.62)"); gr.addColorStop(.35, "rgba(30,15,6,.32)"); gr.addColorStop(1, "rgba(255,235,205,.10)");
      g.fillStyle = gr; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); g.strokeStyle = "rgba(20,10,4,.5)"; g.lineWidth = 2; g.stroke(); };
    if (!S.extra.includes("groove")) { g.strokeStyle = "rgba(30,15,5,.55)"; g.lineWidth = 14; groove(); g.stroke(); }
    const mx = ((O.w - O.box[0]) / 2 + 34) * kx, my = ((O.h - O.box[1]) / 2 + 34) * ky, D = 80 * kx; well(W - mx - D, my, D, D * ky / kx, D / 2);
    const cw = Math.min(O.box[0] * 0.5, 190) * kx, chh = 34 * ky; well(mx, H - my - chh, cw, chh, chh / 2);
  }
  if (S.art && S.type !== "game" && ART[S.art]) {   // engraved art: dark V-cut lines, a little above the lettering
    const sz = Math.min(W, H) * 0.3, cy = H / 2 - (S.text.trim() ? sz * 0.42 : 0);
    g.save(); g.strokeStyle = burn; g.lineWidth = Math.max(2, 1.9 * k); g.lineCap = g.lineJoin = "round"; g.globalAlpha = 0.85;
    for (const l of artLines(S.art, W / 2, -cy, sz)) { g.beginPath(); l.forEach(([x, y], i) => i ? g.lineTo(x, -y) : g.moveTo(x, -y)); g.stroke(); }
    g.restore();
  }
  if (S.text.trim()) {
    const game = S.type === "game" && S.tier === "specific", hmm = game ? 8 : 14;
    const y = game ? H - 34 : S.type === "tray" ? H - 140 : S.art && S.type !== "game" ? H / 2 + Math.min(W, H) * 0.2 : H / 2;
    drawEngrave(g, S.text.trim(), FONT_MAP[S.font] || "classic", W / 2, y, hmm * k, { maxW: W - (carved && S.size === "s" ? 240 : 60) * k, color: burn });
  }
  return c;
}

/* ---------- 3D board ---------- */
function shape(w, h, corner) {
  if (shaped()) { const O = outlineMM(), s = new THREE.Shape(); O.pts.forEach(([x, y], i) => i ? s.lineTo(x / 25.4, y / 25.4) : s.moveTo(x / 25.4, y / 25.4)); s.closePath(); return s; }
  const r = { soft: 0.6, round: Math.min(w, h) * 0.18, square: 0.05 }[corner];
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

function buildBoard() {
  const grp = new THREE.Group();
  const O = outlineMM(), w = O.w / 25.4, h = O.h / 25.4; const t = S.type === "tray" ? 0.5 : (C.thick[S.thick]?.mm || 19) / 22;
  const wood = C.woods.find(x => x.id === S.wood);
  const sideTex = new THREE.CanvasTexture(woodCanvas(wood, S.seed + 7, 512, 256)); sideTex.colorSpace = THREE.SRGBColorSpace;
  const topTex = new THREE.CanvasTexture(topCanvas()); topTex.colorSpace = THREE.SRGBColorSpace; topTex.anisotropy = 8;
  const sideMat = new THREE.MeshStandardMaterial({ map: sideTex, roughness: 0.62 });
  const topMat = new THREE.MeshStandardMaterial({ map: topTex, roughness: 0.55 });

  const geo = new THREE.ExtrudeGeometry(shape(w, h, S.corner), { depth: t, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 3, curveSegments: 18 });
  // planar UVs for top face
  const p = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + w / 2) / w, (p.getY(i) + h / 2) / h);
  geo.groups.forEach(gr => gr.materialIndex = gr.materialIndex === 0 ? 0 : 1);
  const mesh = new THREE.Mesh(geo, [topMat, sideMat]);
  mesh.rotation.x = -Math.PI / 2; mesh.castShadow = mesh.receiveShadow = true; grp.add(mesh);

  if (S.type === "tray") { // raised rails
    const rail = 0.45, rh = 0.55, mk = (rw, rd, x, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(rw, rh, rd), sideMat); m.position.set(x, t + rh / 2, z); m.castShadow = true; grp.add(m); };
    mk(w - 0.6, rail, 0, -h / 2 + rail / 2 + 0.3); mk(w - 0.6, rail, 0, h / 2 - rail / 2 - 0.3);
    mk(rail, h - 0.6, -w / 2 + rail / 2 + 0.3, 0); mk(rail, h - 0.6, w / 2 - rail / 2 - 0.3, 0);
    if (S.extra.includes("pocket")) mk(rail * 0.7, h - 1.4, w / 2 - 2.6, 0);
  }
  if ((S.type === "charcuterie" || S.type === "cutting") && !["paddle", "round"].includes(S.shape) && (S.extra.includes("handles") || (S.type === "cutting" && S.tier === "specific"))) {
    [-1, 1].forEach(d => { const m = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.18, 10, 24, Math.PI), sideMat);
      m.rotation.set(0, d * Math.PI / 2, 0); m.position.set(d * (w / 2 + 0.05), t / 2, 0); m.rotation.z = Math.PI / 2; grp.add(m); });
  }
  return grp;
}

function makeScene(canvas, { auto = false, interactive = true } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(35, 1, 0.1, 200); cam.position.set(0, 16, 20);
  scene.add(new THREE.HemisphereLight(0xfff6ea, 0x8a7560, 1.1));
  const sun = new THREE.DirectionalLight(0xffeedd, 2.2); sun.position.set(8, 18, 10); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 15, bottom: -15 }); scene.add(sun);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.ShadowMaterial({ opacity: 0.18 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const ctl = new OrbitControls(cam, canvas); ctl.enableDamping = true; ctl.enablePan = false; ctl.enabled = interactive;
  ctl.minDistance = 12; ctl.maxDistance = 45; ctl.zoomSpeed = 0.35; ctl.rotateSpeed = 0.7; ctl.maxPolarAngle = Math.PI * 0.47; ctl.autoRotate = auto; ctl.autoRotateSpeed = 1.2;
  let board;
  const api = {
    renderer, refresh() { if (board) { scene.remove(board); board.traverse(o => { o.geometry?.dispose(); }); } board = buildBoard(); scene.add(board);
      if (api.lastSize !== S.size) { const m = Math.max(...C.sizeIn[S.size]) * (cam.aspect < 1 ? 1.9 : cam.aspect < 1.4 ? 1.6 : 1.35); cam.position.set(0, m * 0.85, m * 1.05); ctl.target.set(0, 0.4, 0); api.lastSize = S.size; } },
    resize() { const { clientWidth: w, clientHeight: h } = canvas; if (!w) return; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
  };
  (function loop() { requestAnimationFrame(loop); ctl.update(); renderer.render(scene, cam); })();
  addEventListener("resize", api.resize);
  return api;
}

/* ---------- hero ---------- */
const heroCv = $("#heroCanvas");
const hero = heroCv ? makeScene(heroCv, { auto: true, interactive: false }) : { refresh() {}, resize() {} };
S = { ...defaults, type: "game", tier: "specific", game: "chess", wood: "walnut", text: "" };
hero.resize(); hero.refresh();
// cycle hero boards
const heroSet = [
  { type: "game", tier: "specific", game: "chess", wood: "walnut" },
  { type: "charcuterie", tier: "specific", wood: "spalted", extra: ["groove"], corner: "soft" },
  { type: "charcuterie", tier: "specific", wood: "cherry", extra: ["groove", "handles"], corner: "round" },
  { type: "game", tier: "specific", game: "chess", wood: "shedua" }
];
let hi = 0;
if (heroCv) setInterval(() => { if (!$("#wizard").hidden) return; hi = (hi + 1) % heroSet.length; S = { ...defaults, ...heroSet[hi] }; hero.refresh(); }, 5000);

/* ---------- wizard ---------- */
const wiz = $("#wizard"); const steps = $$(".step"); let step = 0; let view;
$(".woods").innerHTML = C.woods.map(w => `<button data-v="${w.id}"><i style="background:${w.img ? `url(img/wood/${w.img}.jpg)` : `repeating-linear-gradient(95deg,${w.base} 0 6px,${w.dark} 6px 8px,${w.base} 8px 14px)`}"></i>${w.name}<br><small>${BOARD.woodAdd[w.id] ? "+$" + BOARD.woodAdd[w.id] : "included"}</small></button>`).join("");

const TIER_TXT = {
  charcuterie: ["Classic or carved?", "Classic slab", "One clean, flat board. Your size, your wood.", "Carved serving board", "A dip well, a cracker channel and a juice groove, carved right in."],
  cutting: ["Classic or chef's?", "Classic slab", "One clean, flat board for everyday chopping.", "Chef's board", "A deep juice groove all the way around and grips cut into both ends."],
  game: ["Simple or designed?", "Simple", "A plain board, ready for your own pieces.", "Designed", "The playing surface carved and engraved in."],
  tray: ["Simple or designed?", "Simple", "A flat tray with raised rails.", "Designed", "Pockets and a rolling station cut in."] };
function open(type, keep = false) {
  if (type === "tray") { location.href = "tray.html"; return; }
  if (type === "game") { location.href = "games.html"; return; }
  if (type === "topo") { location.href = "topo.html"; return; }
  if (!keep && !type) S = { ...defaults, seed: Math.floor(Math.random() * 1e6) };
  wiz.hidden = false; document.body.style.overflow = "hidden";
  if (!view) view = makeScene($("#viewCanvas"));
  if (type) S = { ...defaults, seed: Math.floor(Math.random() * 1e6), type };
  step = type ? 1 : 0; sync(); requestAnimationFrame(() => { view.resize(); view.refresh(); });
}
function close() { wiz.hidden = true; document.body.style.overflow = ""; history.replaceState(null, "", location.pathname); }

function sync() {
  renderArt();
  steps.forEach((el, i) => el.classList.toggle("on", i === step));
  $(".progress i").style.width = `${(step / (steps.length - 1)) * 100}%`;
  $$(".opts[data-field], .woods, .addon-grid[data-field]").forEach(box => { const f = box.dataset.field;
    $$("button", box).forEach(b => b.classList.toggle("sel", Array.isArray(S[f]) ? S[f].includes(b.dataset.v) : S[f] === b.dataset.v)); });
  $$(".sub[data-show]").forEach(el => el.classList.toggle("on", el.dataset.show.split(" ").includes(S.type)));
  { const T = TIER_TXT[S.type] || TIER_TXT.charcuterie; $("#tierH").textContent = T[0]; $$("[data-field=tier] button").forEach((b, i) => { b.querySelector("b").textContent = T[1 + i * 2]; b.querySelector("span").textContent = T[2 + i * 2]; }); }
  $("[data-upcharge]").textContent = "+$" + BOARD.upcharge[S.type];
  $("[data-field=text]").value = S.text;
  { const showC = !shaped() || S.shape === "paddle"; $("[data-corner]").style.display = $("[data-field=corner]").style.display = showC ? "" : "none";
    const noH = shaped() && ["paddle", "round"].includes(S.shape); if (noH && S.extra.includes("handles")) S.extra = S.extra.filter(e => e !== "handles");
    $$('[data-field=extra] [data-v=handles]').forEach(b => { b.disabled = noH; b.title = noH ? "This shape has its own handle" : ""; }); }
  $$(".price-live").forEach(el => el.textContent = "$" + price());
  $("[data-back]").style.visibility = step ? "visible" : "hidden";
  $("[data-next]").style.display = step === steps.length - 1 ? "none" : "";
  if (step === steps.length - 1) { summary(); mountCheckout(); }
  if (location.hash.startsWith("#d=") || !wiz.hidden) history.replaceState(null, "", "#d=" + encode());
}
const EXTRA_NAMES = { groove: "Juice groove", handles: "Handles", knife: "Handmade cheese knife", knives: "Cheese knife set of 3", slicer: "Cheese slicer", opener: "Bottle opener", pizza: "Pizza wheel", coasters4: "4 matching coasters", coasters6: "6 matching coasters", coasters8: "8 matching coasters", pocket: "Paper pocket", magnet: "Magnetic lid" };
function summary() {
  const w = C.woods.find(x => x.id === S.wood), [a, b] = C.sizeIn[S.size];
  const rows = [["Board", { tray: "Rolling Tray", charcuterie: "Charcuterie", cutting: "Cutting Board", game: "Game Board" }[S.type] + (S.type === "game" && S.tier === "specific" ? ` · ${S.game}` : "")],
    ["Style", S.type === "cutting" ? (S.tier === "specific" ? "Chef's board" : "Classic slab") : S.type === "charcuterie" ? (S.tier === "specific" ? "Carved serving board" : "Classic slab") : S.tier === "specific" ? "Designed" : "Simple"], ...(S.type === "charcuterie" || S.type === "cutting" ? [["Shape", (SHAPES[S.shape] || SHAPES.rect).n]] : []), ["Size", `${a}×${b}" · ${C.thick[S.thick].n} thick`], ["Wood", w.name],
    ["Art", S.art && S.type !== "game" && ART[S.art] ? ART[S.art].n : "—"], ["Text", S.text ? `${S.text} (${{ serif: "Classic", sans: "Modern", script: "Script", italic: "Italic" }[S.font] || "Classic"})` : "—"], ["Extras", S.extra.map(e => EXTRA_NAMES[e] || e).join(", ") || "—"], ["Grain #", S.seed]];
  const goOf = { Board: 0, Style: 1, Shape: 2, Size: 2, Wood: 3, Art: 4, Text: 4, Extras: 4 }, r = v => Math.round(v * 2) / 2, t = price() + ship(price());
  const opts = rows.filter(([k, v]) => k !== "Board" && k !== "Grain #" && v !== "—").map(([k, v]) => ({ k, v: k === "Size" ? `~${r(a)}″ × ${r(b)}″ · ${C.thick[S.thick].n.replace('"', "″")} thick` : String(v).replace(/<[^>]+>/g, ""), go: String(goOf[k] ?? 4), rm: k === "Text" ? "text" : k === "Art" ? "art" : k === "Extras" ? "extra" : null }));
  // base = size + wood + thickness; every other choice shows what it adds
  const bare = { ...S, tier: "generic", shape: "rect", text: "", art: "", extra: [] }, add = patch => priceBoard({ ...bare, ...patch }) - priceBoard(bare);
  const dl = { Style: add({ tier: S.tier }), Shape: add({ shape: S.shape }), Art: add({ art: S.art }), Text: add({ text: S.text }), Extras: add({ extra: S.extra }) };
  opts.forEach(o => { if (dl[o.k] > 0) o.pr = "+$" + dl[o.k]; });
  const base = t - Object.values(dl).reduce((x, y) => x + y, 0);
  const el = $(".summary"); el.innerHTML = HGCheckout.summaryHTML({ title: rows[0][1], base, opts, fin: [["Handgrain Sweep brush", `<span style="color:#3f7a46">Free</span>`], ["Shipping + tax", `<span style="color:#3f7a46">Included</span>`]], total: t });
  HGCheckout.bindSummary(el, n => { step = +n; sync(); }, k => { if (k === "text") { S.text = ""; $("[data-field=text]").value = ""; } else if (k === "art") { S.art = ""; renderArt(); } else S.extra = []; sync(); view.refresh(); });
}

wiz.addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return;
  const box = b.closest("[data-field]");
  if (box && b.dataset.v) {
    const f = box.dataset.field;
    if (box.hasAttribute("data-multi")) { const one = box.dataset.one, had = S[f].includes(b.dataset.v);
      S[f] = (one ? S[f].filter(x => !x.startsWith(one)) : S[f].filter(x => x !== b.dataset.v)); if (!had) S[f] = [...S[f], b.dataset.v]; }
    else { if (f === "type" && b.dataset.v === "tray") { location.href = "tray.html"; return; } if (f === "type" && b.dataset.v === "game") { location.href = "games.html"; return; } if (f === "type" && b.dataset.v === "topo") { location.href = "topo.html"; return; } S[f] = b.dataset.v; if (f === "type") S.extra = []; }
    if (f === "game") S.tier = "specific";
    sync(); view.refresh(); return;
  }
  if (b.matches("[data-next]")) { step = Math.min(step + 1, steps.length - 1); sync(); }
  if (b.matches("[data-back]")) { step = Math.max(step - 1, 0); sync(); }
  if (b.matches("[data-close]")) close();
  if (b.matches("[data-share]")) share();
  if (b.matches("[data-copy]")) copy();
  if (b.matches("[data-snap]")) snap();
});
function renderArt() {
  const box = $("[data-artbox]"); if (!box) return; if (S.type === "game") { box.innerHTML = ""; return; }
  const keys = [...new Set(["", ...artOnOffer(), ...(S.art ? [S.art] : [])])];
  box.innerHTML = `<h4>Engraved art <small>(optional, +$${ART_PRICE})</small></h4><div class="artgrid">${keys.map(k => `<button type="button" class="art${(S.art || "") === k ? " on" : ""}" data-art="${k}" title="${k ? ART[k].n : "No art"}">${k ? artSVG(k, "#3a2616", 2) : '<span class="none">None</span>'}${k && ART[k].set !== "core" ? '<i class="sea">Seasonal</i>' : ""}<small>${k ? ART[k].n : ""}</small></button>`).join("")}</div><p style="font-size:12px;color:#8a7a68;margin:6px 0 16px">The 4 seasonal designs change every few months (it's ${seasonOf()} now).</p>`;
  box.querySelectorAll("[data-art]").forEach(b => b.onclick = () => { S.art = b.dataset.art; renderArt(); sync(); view.refresh(); });
}
$("[data-field=text]").addEventListener("input", e => { S.text = e.target.value; sync(); view.refresh(); });
$$("[data-start]").forEach(el => el.addEventListener("click", () => open(el.dataset.start || null)));
// deep links from the nav: index.html#design=charcuterie | cutting
function designLink() { const m = location.hash.match(/^#design=(charcuterie|cutting)$/); if (m) open(m[1]); }
addEventListener("hashchange", designLink); setTimeout(designLink, 0);

/* ---------- share ---------- */
function toast(m) { const t = $("#toast"); t.textContent = m; t.hidden = false; clearTimeout(t._t); t._t = setTimeout(() => t.hidden = true, 2200); }
async function snapBlob() {
  const src = view.renderer.domElement, c = document.createElement("canvas"); c.width = 1080; c.height = 1350; // Instagram 4:5
  const g = c.getContext("2d"); g.fillStyle = "#f6f1e9"; g.fillRect(0, 0, 1080, 1350);
  const s = Math.min(1080 / src.width, 1080 / src.height); const dw = src.width * s, dh = src.height * s;
  g.drawImage(src, (1080 - dw) / 2, 80 + (1080 - dh) / 2, dw, dh);
  g.fillStyle = "#2b241d"; g.font = "600 52px Fraunces, Georgia"; g.textAlign = "center";
  g.fillText("I designed this.", 540, 1220); g.font = "500 30px Inter, sans-serif"; g.fillStyle = "#7a6d5f";
  g.fillText(`Make yours at ${C.siteUrl.replace(/^https?:\/\//, "")}`, 540, 1275);
  HGSite.stamp(g, 1080, 1350);
  return new Promise(r => c.toBlob(r, "image/png"));
}
async function share() {
  const url = shareUrl(), blob = await snapBlob(), file = new File([blob], "my-handgrain-board.png", { type: "image/png" });
  const data = { title: "My Handgrain board", text: "Look what I designed 👀", url };
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ ...data, files: [file] }); } catch {} }
  else if (navigator.share) { try { await navigator.share(data); } catch {} }
  else copy();
}
async function copy() { await navigator.clipboard.writeText(shareUrl()); toast("Link copied — paste it anywhere"); }
async function snap() { const a = document.createElement("a"); a.href = URL.createObjectURL(await snapBlob()); a.download = "my-handgrain-board.png"; a.click(); toast("Image saved — ready for Insta"); }

/* ---------- checkout: inline under the button, no pop-up ---------- */
const CO = {};
function mountCheckout() {
  const box = $("#wizCo"); if (!box) return;
  HGCheckout.mount(box, { state: CO, total: () => { const p = price(); return p + ship(p); }, needs21: () => false, purchase: async info => {
    if (C.api) { const r = await fetch(C.api + "/checkout", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind: "board", design: S, email: info.email, name: info.name, embedded: !!info.embedded }) });
      const j = await r.json(); if (j.clientSecret || j.url) return j; throw new Error(j.error || "Checkout failed"); }
    const list = JSON.parse(localStorage.getItem("hg_orders") || "[]"), id = HGSite.orderId();
    list.unshift({ id, kind: "board", name: info.name, email: info.email, address: [info.addr, info.city, info.zip].join(", "), date: new Date().toLocaleDateString("en-CA"), status: "new", thick: C.thick[S.thick].mm, rough: 25.4, d: { ...S } });
    localStorage.setItem("hg_orders", JSON.stringify(list.slice(0, 30))); return { demo: true, id };
  } });
  const sh = $("#wizShare"); if (sh && !sh.firstChild) { sh.innerHTML = HGCheckout.shareHTML(); HGCheckout.bindShare(sh, { share, save: snap, copy, url: shareUrl }); }
}

/* ---------- open shared design ---------- */
if (location.hash.startsWith("#d=")) { const d = decode(location.hash.slice(3)); if (d) { S = d; open(null, true); step = 5; sync(); } }
window.hgRefresh = () => { hero.refresh(); if (view && !wiz.hidden) view.refresh(); };
document.querySelectorAll("[data-renders]").forEach(el => el.hidden = C.rendersNote === false);

/* ---------- footer contact ---------- */
document.querySelectorAll("[data-mail]").forEach(el => el.textContent = C.contactEmail || "");

/* reveal on scroll (the photo viewer lives in site.js: any [data-gallery]) */
$$(".section").forEach(el => { el.classList.add("reveal"); new IntersectionObserver((es, ob) => { if (es[0].isIntersecting) { el.classList.add("in"); ob.disconnect(); } }, { threshold: 0.06 }).observe(el); });
// compact gallery: first 12, rest behind "Show more"
{ const figs = $$("#masonry figure"), more = $("#galMore");
  figs.forEach((f, i) => i >= 12 && f.classList.add("more"));
  if (more) { more.hidden = figs.length <= 12; more.onclick = () => { const all = $("#masonry").classList.toggle("all"); more.textContent = all ? "Show less" : "Show more"; }; } }
