// Live 3D + "Real look" views for the builder pages, made from the exact part the shop cuts (make.mjs).
// The top face is a displaced, normal-mapped surface baked from the cut geometry (pockets, grooves, V-lines,
// roundovers), so every option combination renders correctly with no pre-made images.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

const TIP = 3.175;
const BEERS = [0xf2b233, 0xd88a1a, 0x5a1e0c, 0xb4481c, 0xf3d27a, 0x1c0d06, 0xe3a63c, 0x8f3412];

/* ---------- textures baked from the part ---------- */
function poly(g, P, k, H) { g.beginPath(); P.forEach((q, i) => { const x = q[0] * k, y = (H - q[1]) * k; i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.closePath(); }
function line(g, P, k, H) { g.beginPath(); P.forEach((q, i) => { const x = q[0] * k, y = (H - q[1]) * k; i ? g.lineTo(x, y) : g.moveTo(x, y); }); }
const gray = v => { const c = Math.round(Math.max(0, Math.min(1, v)) * 255); return `rgb(${c},${c},${c})`; };

function bake(p, woodImg, wood, k) {
  const W = Math.ceil(p.W * k), H = Math.ceil(p.H * k), mk = () => Object.assign(document.createElement("canvas"), { width: W, height: H });
  const thru = p.pockets.filter(q => q.depth >= p.T), blind = p.pockets.filter(q => q.depth < p.T);
  const maxD = Math.max(4, ...blind.map(q => q.depth), ...p.hogs.map(q => q.depth), ...(p.grooves.length ? [p.grooves[0].depth] : [0]));
  const val = d => 1 - d / maxD;
  // depth (white = top face)
  const dc = mk(), dg = dc.getContext("2d"); dg.fillStyle = "#fff"; dg.fillRect(0, 0, W, H);
  // roundover on the outline and on the edges of through holes / wells / glass rings: quarter round of radius TIP
  const round = (P, inside) => { for (let i = 8; i >= 1; i--) { const dEdge = TIP * (i / 8), drop = TIP - Math.sqrt(Math.max(0, TIP * TIP - (TIP - dEdge) ** 2)); dg.strokeStyle = gray(val(Math.min(maxD, drop))); dg.lineWidth = 2 * (TIP - dEdge) * k; poly(dg, P, k, p.H); dg.stroke(); } };
  for (const h of p.hogs) { dg.fillStyle = gray(val(h.depth)); poly(dg, h.poly, k, p.H); dg.fill(); }
  for (const q of blind) { dg.fillStyle = gray(val(q.depth)); poly(dg, q.poly, k, p.H); dg.fill(); }
  dg.lineCap = dg.lineJoin = "round";
  for (const q of p.grooves) { dg.strokeStyle = gray(val(q.depth)); dg.lineWidth = (p.layout?.grooveW || 6.35) * k; line(dg, q.pts, k, p.H); dg.stroke(); }
  for (const l of p.lines) { dg.strokeStyle = gray(val(l.depth)); dg.lineWidth = Math.max(1.2, l.depth * 2) * k; line(dg, l.pts, k, p.H); dg.stroke(); }
  for (const d of p.dots) { dg.fillStyle = gray(val(d.depth)); dg.beginPath(); dg.arc(d.x * k, (p.H - d.y) * k, d.depth * k, 0, 7); dg.fill(); }
  // soften edges a hair so walls aren't razor steps, then the roundovers on top
  const soft = mk(), sg = soft.getContext("2d"); sg.filter = `blur(${Math.max(0.8, k * 0.6)}px)`; sg.drawImage(dc, 0, 0); dg.drawImage(soft, 0, 0);
  dg.save(); poly(dg, p.outline, k, p.H); dg.clip(); round(p.outline); dg.restore();
  for (const q of p.hogs) round(q.poly); for (const q of p.pockets.filter(q => q.label === "Glass rings")) round(q.poly);
  for (const q of thru) round(q.poly);
  // alpha: board minus through holes
  const ac = mk(), ag = ac.getContext("2d"); ag.fillStyle = "#000"; ag.fillRect(0, 0, W, H); ag.fillStyle = "#fff"; poly(ag, p.outline, k, p.H); ag.fill(); ag.fillStyle = "#000"; for (const q of thru) { poly(ag, q.poly, k, p.H); ag.fill(); }
  // normals + ambient occlusion from the depth
  const D = dg.getImageData(0, 0, W, H).data, hgt = new Float32Array(W * H); for (let i = 0; i < W * H; i++) hgt[i] = (D[i * 4] / 255 - 1) * maxD;
  const nc = mk(), ng = nc.getContext("2d"), N = ng.createImageData(W, H), s = 1 / k;
  const bl = mk(), bg = bl.getContext("2d"); bg.filter = `blur(${3 * k}px)`; bg.drawImage(dc, 0, 0); const B = bg.getImageData(0, 0, W, H).data;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x, dx = (hgt[y * W + Math.min(W - 1, x + 1)] - hgt[y * W + Math.max(0, x - 1)]) / (2 * s), dy = (hgt[Math.max(0, y - 1) * W + x] - hgt[Math.min(H - 1, y + 1) * W + x]) / (2 * s);
    const L = Math.hypot(dx, dy, 1); N.data[i * 4] = (-dx / L * 0.5 + 0.5) * 255; N.data[i * 4 + 1] = (-dy / L * 0.5 + 0.5) * 255; N.data[i * 4 + 2] = (1 / L * 0.5 + 0.5) * 255; N.data[i * 4 + 3] = 255; }
  ng.putImageData(N, 0, 0);
  // color: wood + cut-floor tint + paint/chalk + AO
  const cc = mk(), cg = cc.getContext("2d");
  if (woodImg) { const r = Math.max(W / woodImg.width, H / woodImg.height); cg.drawImage(woodImg, 0, 0, woodImg.width * r, woodImg.height * r); }
  else { const gr = cg.createLinearGradient(0, 0, W, H * 0.3); gr.addColorStop(0, wood.base); gr.addColorStop(0.5, wood.dark); gr.addColorStop(1, wood.base); cg.fillStyle = gr; cg.fillRect(0, 0, W, H);
    cg.globalAlpha = 0.12; for (let i = 0; i < 140; i++) { cg.strokeStyle = i % 2 ? wood.dark : "#fff"; cg.lineWidth = 1 + Math.random() * 3; cg.beginPath(); const y0 = Math.random() * H; cg.moveTo(0, y0); cg.bezierCurveTo(W * 0.3, y0 + 20, W * 0.6, y0 - 20, W, y0 + 10); cg.stroke(); } cg.globalAlpha = 1; }
  const C = cg.getImageData(0, 0, W, H);
  for (let i = 0; i < W * H; i++) { const dep = 1 - D[i * 4] / 255, ao = Math.max(0.5, 1 - Math.max(0, B[i * 4] - D[i * 4]) / 255 * 1.8), cut = dep > 0.02 ? 0.88 : 1, f = ao * cut;
    C.data[i * 4] *= f; C.data[i * 4 + 1] *= f; C.data[i * 4 + 2] *= f; }
  cg.putImageData(C, 0, 0);
  cg.lineCap = cg.lineJoin = "round";
  if (p.fill) { cg.strokeStyle = p.fill; cg.lineWidth = (p.layout?.grooveW || 6.35) * k * 0.92; for (const q of p.grooves) { line(cg, q.pts, k, p.H); cg.stroke(); } cg.lineWidth = 1; for (const l of p.lines) { cg.lineWidth = Math.max(1, l.depth * 1.8) * k; line(cg, l.pts, k, p.H); cg.stroke(); } }
  else { cg.strokeStyle = "rgba(40,22,10,.35)"; for (const l of p.lines) { cg.lineWidth = Math.max(1, l.depth * 1.6) * k; line(cg, l.pts, k, p.H); cg.stroke(); } }
  for (const q of blind.filter(q => q.label === "Chalk labels")) { cg.fillStyle = "#2c302d"; poly(cg, q.poly, k, p.H); cg.fill(); }
  const tex = c => { const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t; };
  const color = tex(cc); color.colorSpace = THREE.SRGBColorSpace;
  return { color, depth: tex(dc), normal: tex(nc), alpha: tex(ac), maxD, W, H };
}

/* ---------- board mesh ---------- */
function boardMesh(p, T, woodImg, wood, sideImg) {
  const g = new THREE.Group(), k = Math.min(4, 1800 / Math.max(p.W, p.H)), tx = bake(p, woodImg, wood, k);
  const thru = p.pockets.filter(q => q.depth >= p.T);
  const shape = new THREE.Shape(p.outline.map(([x, y]) => new THREE.Vector2(x, y)));
  shape.holes = thru.map(q => new THREE.Path(q.poly.map(([x, y]) => new THREE.Vector2(x, y)).reverse()));
  const side = new THREE.MeshStandardMaterial({ color: new THREE.Color(wood.dark).lerp(new THREE.Color(wood.base), 0.45), roughness: 0.6 });
  if (sideImg) { const st = new THREE.Texture(sideImg); st.needsUpdate = true; st.colorSpace = THREE.SRGBColorSpace; st.wrapS = st.wrapT = THREE.RepeatWrapping; st.repeat.set(0.004, 0.02); side.map = st; side.color.set(0xd8d0c6); }
  const body = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: T - 0.05, bevelEnabled: false, curveSegments: 4 }), [new THREE.MeshBasicMaterial({ visible: false }), side]);
  body.castShadow = true; body.receiveShadow = true; g.add(body);
  const seg = Math.min(560, Math.round(p.W / 0.6)), segY = Math.max(2, Math.round(seg * p.H / p.W));
  const top = new THREE.PlaneGeometry(p.W, p.H, seg, segY); top.translate(p.W / 2, p.H / 2, T);
  const mat = new THREE.MeshStandardMaterial({ map: tx.color, normalMap: tx.normal, normalScale: new THREE.Vector2(1, 1), displacementMap: tx.depth, displacementScale: tx.maxD, displacementBias: -tx.maxD,
    alphaMap: tx.alpha, alphaTest: 0.5, roughness: 0.55, metalness: 0, envMapIntensity: 0.55 });
  const tm = new THREE.Mesh(top, mat); tm.castShadow = true; tm.receiveShadow = true; g.add(tm);
  g.userData.dispose = () => { [tx.color, tx.depth, tx.normal, tx.alpha].forEach(t => t.dispose()); top.dispose(); body.geometry.dispose(); mat.dispose(); };
  return g;
}

/* ---------- props ---------- */
function glassSet(p, real) {
  const g = new THREE.Group(); if (!p.spots) return g;
  const glassM = new THREE.MeshPhysicalMaterial({ color: 0xffffff, transmission: 1, roughness: 0.02, thickness: 0.6, ior: 1.45, envMapIntensity: 1.4, specularIntensity: 1 });
  const foamM = new THREE.MeshStandardMaterial({ color: 0xfbf3e2, roughness: 0.95 });
  p.spots.forEach(([x, y], i) => {
    const r = p.glassD / 2 - 0.6, h = r * 3.6, depth = (p.pockets.find(q => q.label === "Glass rings" && Math.hypot(q.poly[0][0] - x - (q.poly[0][0] - x), 0) >= 0 && Math.abs(avgX(q.poly) - x) < 1 && Math.abs(avgY(q.poly) - y) < 1) || { depth: 9 }).depth;
    const prof = [[0, 0], [r, 0], [r * 1.02, h * 0.1], [r * 1.18, h * 0.75], [r * 1.24, h], [r * 1.2, h], [r * 1.14, h * 0.75], [r * 0.97, h * 0.1], [0, 2.5]].map(([a, b]) => new THREE.Vector2(a, b));
    const glass = new THREE.Mesh(new THREE.LatheGeometry(prof, 48), glassM);
    const fill = 0.82, lp = [[0, 2.5], [r * 0.95, 2.5], [r * 1.12, h * 0.75 * fill / 0.75 * 0.75], [r * 1.16, h * fill], [0, h * fill]].map(([a, b]) => new THREE.Vector2(a, b));
    const beer = new THREE.Mesh(new THREE.LatheGeometry(lp, 40), new THREE.MeshPhysicalMaterial({ color: BEERS[i % BEERS.length], roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05, emissive: BEERS[i % BEERS.length], emissiveIntensity: 0.12 }));
    const foam = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.17, r * 1.16, h * 0.07, 40), foamM); foam.position.y = h * fill + h * 0.035;
    const one = new THREE.Group(); one.add(glass, beer, foam); one.rotation.x = Math.PI / 2; one.position.set(x, y, p.T - depth + 0.1);
    one.traverse(o => { if (o.isMesh) { o.castShadow = true; } }); g.add(one);
  });
  return g;
}
const avgX = P => P.reduce((a, q) => a + q[0], 0) / P.length, avgY = P => P.reduce((a, q) => a + q[1], 0) / P.length;
function mug() { const g = new THREE.Group(), r = 40, h = 85, m = new THREE.MeshPhysicalMaterial({ color: 0xece6dc, roughness: 0.35, clearcoat: 0.6 });
  const body = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [r * 0.92, 0], [r, 6], [r, h], [r - 4, h], [r - 4, 8], [0, 8]].map(([a, b]) => new THREE.Vector2(a, b)), 48), m);
  const coffee = new THREE.Mesh(new THREE.CircleGeometry(r - 4.5, 40), new THREE.MeshStandardMaterial({ color: 0x3b2314, roughness: 0.2 })); coffee.rotation.x = -Math.PI / 2; coffee.position.y = h - 12;
  const handle = new THREE.Mesh(new THREE.TorusGeometry(22, 6, 16, 32, Math.PI * 1.2), m); handle.position.set(r + 4, h * 0.55, 0); handle.rotation.z = -Math.PI * 0.6;
  g.add(body, coffee, handle); g.traverse(o => o.isMesh && (o.castShadow = true)); return g; }

/* ---------- surfaces ---------- */
function canvasTex(w, h, draw, rep = [1, 1]) { const c = Object.assign(document.createElement("canvas"), { width: w, height: h }); draw(c.getContext("2d"), w, h); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...rep); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
const SURF_TEX = {
  siding: () => canvasTex(512, 512, (g, w, h) => { g.fillStyle = "#a3aca7"; g.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 128) { g.fillStyle = "#8a938e"; g.fillRect(x, 0, 7, h); g.fillStyle = "rgba(255,255,255,.08)"; g.fillRect(x + 7, 0, 3, h); } for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.04})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 6); } }, [2, 2]),
  brick: () => canvasTex(512, 512, (g, w, h) => { g.fillStyle = "#6d3426"; g.fillRect(0, 0, w, h); const bh = 64, bw = 128; for (let r = 0; r < h / bh; r++) for (let c = -1; c < w / bw + 1; c++) { const x = c * bw + (r % 2) * bw / 2, l = 0.8 + Math.random() * 0.3; g.fillStyle = `rgb(${150 * l},${72 * l},${52 * l})`; g.fillRect(x + 4, r * bh + 4, bw - 8, bh - 8); } }, [3, 3]),
  stucco: () => canvasTex(512, 512, (g, w, h) => { g.fillStyle = "#e3d5bd"; g.fillRect(0, 0, w, h); for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? "0,0,0" : "255,255,255"},${Math.random() * 0.06})`; g.beginPath(); g.arc(Math.random() * w, Math.random() * h, Math.random() * 3, 0, 7); g.fill(); } }, [2, 2]),
  white: () => canvasTex(512, 512, (g, w, h) => { g.fillStyle = "#f2f0eb"; g.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 170) { g.fillStyle = "#dedbd4"; g.fillRect(x, 0, 14, h); } }, [2, 2]),
  dark: () => canvasTex(256, 256, (g, w, h) => { g.fillStyle = "#34373a"; g.fillRect(0, 0, w, h); for (let i = 0; i < 3000; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.03})`; g.fillRect(Math.random() * w, Math.random() * h, 1, 1); } }, [3, 3]),
  studio: () => canvasTex(64, 64, (g, w, h) => { g.fillStyle = "#efe7db"; g.fillRect(0, 0, w, h); }),
  linen: () => canvasTex(256, 256, (g, w, h) => { g.fillStyle = "#e8e1d4"; g.fillRect(0, 0, w, h); for (let i = 0; i < h; i += 3) { g.fillStyle = `rgba(0,0,0,${0.03 + Math.random() * 0.03})`; g.fillRect(0, i, w, 1); g.fillRect(i, 0, 1, h); } }, [6, 6]),
  slate: () => canvasTex(512, 512, (g, w, h) => { g.fillStyle = "#43474c"; g.fillRect(0, 0, w, h); for (let i = 0; i < 40; i++) { g.strokeStyle = `rgba(255,255,255,${Math.random() * 0.05})`; g.lineWidth = 1 + Math.random() * 6; g.beginPath(); const y = Math.random() * h; g.moveTo(0, y); g.lineTo(w, y + Math.random() * 60 - 30); g.stroke(); } }, [2, 2]),
  marble: () => canvasTex(1024, 1024, (g, w, h) => { g.fillStyle = "#f1efeb"; g.fillRect(0, 0, w, h); for (let i = 0; i < 26; i++) { g.strokeStyle = `rgba(110,110,120,${0.05 + Math.random() * 0.12})`; g.lineWidth = 0.5 + Math.random() * 2.5; g.beginPath(); let x = Math.random() * w, y = 0; g.moveTo(x, y); while (y < h) { x += Math.random() * 40 - 20; y += 20 + Math.random() * 30; g.lineTo(x, y); } g.stroke(); } }, [1, 1]),
  oak: () => canvasTex(1024, 512, (g, w, h) => { g.fillStyle = "#b98d5c"; g.fillRect(0, 0, w, h); for (let i = 0; i < 260; i++) { g.strokeStyle = `rgba(${Math.random() < 0.5 ? "90,55,25" : "230,190,140"},${0.05 + Math.random() * 0.12})`; g.lineWidth = 0.5 + Math.random() * 3; g.beginPath(); const y = Math.random() * h; g.moveTo(0, y); g.bezierCurveTo(w * 0.3, y + 8, w * 0.7, y - 8, w, y + 4); g.stroke(); } for (let x = 0; x < w; x += 256) { g.fillStyle = "rgba(40,25,10,.35)"; g.fillRect(x, 0, 2, h); } }, [2, 2])
};

/* ---------- the viewer ---------- */
export function createViewer(el, { kind, wallKinds }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
  el.appendChild(renderer.domElement); renderer.domElement.className = "v3";
  const scene = new THREE.Scene(), pm = new THREE.PMREMGenerator(renderer), env = pm.fromScene(new RoomEnvironment(renderer), 0.04).texture; scene.environment = env;
  const cam = new THREE.PerspectiveCamera(30, 1, 5, 20000), ctl = new OrbitControls(cam, renderer.domElement);
  ctl.enableDamping = true; ctl.enablePan = false; ctl.rotateSpeed = 0.6; ctl.zoomSpeed = 0.5;
  const hemi = new THREE.HemisphereLight(0xfff4e6, 0x6b5a48, 0.6), sun = new THREE.DirectionalLight(0xfff0dc, 2.4); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.6;
  const fill = new THREE.DirectionalLight(0xdfe8ff, 0.35); scene.add(hemi, sun, sun.target, fill);
  let root = null, ground = null, mode = "3d", raf = 0, last = null, imgs = {};
  const isWall = kind === "plaque";
  function size() { const r = el.getBoundingClientRect(); renderer.setSize(r.width, r.height, false); cam.aspect = r.width / Math.max(1, r.height); cam.updateProjectionMatrix(); }
  new ResizeObserver(() => { size(); }).observe(el);
  function loop() { raf = requestAnimationFrame(loop); ctl.update(); renderer.render(scene, cam); }
  function clear() { if (root) { scene.remove(root); root.traverse(o => o.userData.dispose?.()); root = null; } if (ground) { scene.remove(ground); ground.geometry.dispose(); ground.material.map?.dispose(); ground = null; } }
  async function img(src) { if (!src) return null; if (imgs[src]) return imgs[src]; const i = new Image(); i.src = src; try { await i.decode(); } catch { return null; } return (imgs[src] = i); }
  async function show(p, ctx) {
    last = [p, ctx]; const wood = ctx.wood, woodImg = await img(wood.img ? `img/wood/${wood.img}.jpg` : null);
    if (last[0] !== p) return;
    clear(); root = new THREE.Group();
    const board = boardMesh(p, p.T, woodImg, wood, woodImg); board.position.set(-p.W / 2, -p.H / 2, 0); root.add(board);
    if (mode === "real") { { const gs = glassSet(p, true); gs.position.set(-p.W / 2, -p.H / 2, 0); root.add(gs); }
      if (kind === "serving" && p.hogs.length) { const m = mug(), h = p.hogs[0].poly, cx = avgX(h) - p.W / 2 + (Math.max(...h.map(q => q[0])) - avgX(h)) * 0.45, cy = avgY(h) - p.H / 2; m.rotation.x = Math.PI / 2; m.position.set(cx, cy, p.T - p.hogs[0].depth); root.add(m); }
      if (kind === "serving" && ctx.brass) for (const sx of [-1, 1]) { const bar = new THREE.Mesh(new THREE.CapsuleGeometry(4, 96, 6, 16), new THREE.MeshStandardMaterial({ color: 0xc9a24e, metalness: 1, roughness: 0.28 })); bar.position.set(sx * (p.W / 2 - 7.5), 0, p.T + 6); bar.castShadow = true; root.add(bar); }
      if (isWall && ctx.mount === "standoff") for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const so = new THREE.Mesh(new THREE.CylinderGeometry(6, 6, 20, 24), new THREE.MeshStandardMaterial({ color: 0xc8ccd0, metalness: 1, roughness: 0.2 })); so.rotation.x = Math.PI / 2; so.position.set(sx * (p.W / 2 - 18), sy * (p.H / 2 - 18), -10); root.add(so); } }
    // orientation: tables lie flat (Z up -> world Y up); plaques hang on a wall facing the camera
    if (isWall && mode === "real") { root.position.z = ctx.mount === "standoff" ? 20 : 0; }
    else root.rotation.x = -Math.PI / 2;
    scene.add(root);
    const R = Math.max(p.W, p.H);
    let surf = ctx.surface && SURF_TEX[ctx.surface] ? ctx.surface : (isWall ? "siding" : "studio");
    if (mode === "real" && surf === "studio") surf = kind === "serving" ? "linen" : "oak";
    if (mode === "real") {
      const t = SURF_TEX[surf](); t.repeat.multiplyScalar(R / 300);
      ground = new THREE.Mesh(new THREE.PlaneGeometry(R * 8, R * 8), new THREE.MeshStandardMaterial({ map: t, roughness: surf === "marble" ? 0.25 : 0.85 }));
      ground.receiveShadow = true; if (!isWall) ground.rotation.x = -Math.PI / 2; scene.add(ground); scene.background = null;
      if (isWall) { sun.position.set(-R * 1.6, R * 1.3, R * 0.9); sun.intensity = 3.2; hemi.intensity = 0.45; fill.intensity = 0.2; cam.position.set(R * 0.35, -R * 0.12, R * 2.1); ctl.target.set(0, 0, 0); ctl.minPolarAngle = 0.6; ctl.maxPolarAngle = 2.5; ctl.minAzimuthAngle = -0.9; ctl.maxAzimuthAngle = 0.9; }
      else { sun.position.set(-R * 1.1, R * 1.6, R * 0.7); sun.intensity = 2.6; hemi.intensity = 0.55; fill.position.set(R, R * 0.4, -R); fill.intensity = 0.3; cam.position.set(R * 0.62, R * (p.spots ? 1.05 : 0.95), R * (p.spots ? 1.55 : 1.3)); ctl.target.set(0, p.spots ? p.glassD * 0.7 : p.T * 0.5, 0); ctl.minPolarAngle = 0.15; ctl.maxPolarAngle = 1.35; ctl.minAzimuthAngle = -Infinity; ctl.maxAzimuthAngle = Infinity; }
      renderer.toneMappingExposure = 1.05;
    } else {
      const sh = new THREE.Mesh(new THREE.PlaneGeometry(R * 6, R * 6), new THREE.ShadowMaterial({ opacity: 0.22 })); sh.rotation.x = -Math.PI / 2; sh.receiveShadow = true; ground = sh; scene.add(sh);
      sun.position.set(-R * 0.8, R * 2, R * 0.9); sun.intensity = 2.2; hemi.intensity = 0.8; fill.position.set(R, R * 0.5, -R); fill.intensity = 0.4;
      cam.position.set(R * 0.6, R * 1.15, R * 1.35); ctl.target.set(0, 0, 0); ctl.minPolarAngle = 0.05; ctl.maxPolarAngle = 1.45; ctl.minAzimuthAngle = -Infinity; ctl.maxAzimuthAngle = Infinity;
      renderer.toneMappingExposure = 1;
    }
    const sc = sun.shadow.camera; sc.left = sc.bottom = -R * 1.2; sc.right = sc.top = R * 1.2; sc.near = 1; sc.far = R * 8; sc.updateProjectionMatrix();
    ctl.minDistance = R * 0.6; ctl.maxDistance = R * 4; ctl.update();
    if (!raf) loop();
  }
  return {
    show, setMode(m) { mode = m; if (last) show(...last); },
    stop() { cancelAnimationFrame(raf); raf = 0; },
    snapshot() { renderer.render(scene, cam); return renderer.domElement.toDataURL("image/png"); }
  };
}
