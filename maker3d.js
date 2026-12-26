// 3D + Real look for the builder pages, built from the exact part the shop cuts (make.mjs).
// 3D: crisp CSG model (real pockets, rounded top edge) you can turn.
// Real look: a fixed hero shot rendered once (soft shadows + anti-aliasing accumulated over many frames),
// staged with props, over a photo backplate when one exists (img/make/plate-<kind>.jpg), shown as a still image.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";
import { Brush, Evaluator, SUBTRACTION } from "three-bvh-csg";
import { buildBoardGeometry } from "./maker3d-geo.js";

const clipperReady = window.ClipperLib ? Promise.resolve(window.ClipperLib) : new Promise((res, rej) => { const s = document.createElement("script"); s.src = "vendor/clipper.js"; s.onload = () => res(window.ClipperLib); s.onerror = rej; document.head.appendChild(s); });
const BEERS = [0xd9a21e, 0x8c3a10, 0xe8b830, 0x1c0c05, 0xb8661a, 0x6a2008, 0xf0c440, 0x2e1208];   // pale ale, amber, pilsner, stout, IPA, red, wheat, porter
const imgCache = {};
function loadImg(src) { if (!src) return Promise.resolve(null); return imgCache[src] ||= new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; }); }

/* ---------- materials ---------- */
function woodMaterial(wood, img) {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.52, metalness: 0, clearcoat: 0.35, clearcoatRoughness: 0.45, sheen: 0.15, sheenRoughness: 0.8, envMapIntensity: 0.7 });
  if (img) { const t = new THREE.Texture(img); t.needsUpdate = true; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; t.anisotropy = 16; t.repeat.set(1.15, 1.15); m.map = t; if (wood.id === "maple") m.color.set(0xe2d3ba); }
  else m.color = new THREE.Color(wood.base);
  // paint covers the grain (without this, white paint on walnut came out walnut-colored)
  m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute float paint; varying float vPaint;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvPaint = paint;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vPaint;").replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vColor.rgb, step(0.5, vPaint));"); };
  return m;
}
function noiseTex(size = 256, k = 0.5) { const c = Object.assign(document.createElement("canvas"), { width: size, height: size }), g = c.getContext("2d"), d = g.createImageData(size, size);
  for (let i = 0; i < d.data.length; i += 4) { const v = 128 + (Math.random() - 0.5) * 255 * k; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; } g.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }

/* ---------- props ---------- */
// beer: light passes through, so it glows brighter and more saturated toward the top and the rim, darker at the base
function beerMat(c, real) {   // deep at the bottom, glowing toward the top where light passes through; fine bubble streaks
  const cv = Object.assign(document.createElement("canvas"), { width: 128, height: 256 }), g = cv.getContext("2d"), gr = g.createLinearGradient(0, 256, 0, 0);
  const hsl = {}; c.getHSL(hsl); const col = (l, s = 1, a = 1) => `hsla(${hsl.h * 360},${Math.min(100, hsl.s * 100 * s)}%,${Math.min(80, l * 100)}%,${a})`;
  gr.addColorStop(0, col(hsl.l * 0.42, 1.25)); gr.addColorStop(0.55, col(hsl.l * 0.85, 1.25)); gr.addColorStop(1, col(Math.min(0.56, hsl.l * 1.12), 1.3));
  g.fillStyle = gr; g.fillRect(0, 0, 128, 256);
  const side = g.createLinearGradient(0, 0, 128, 0); side.addColorStop(0, "rgba(0,0,0,.35)"); side.addColorStop(0.3, "rgba(0,0,0,0)"); side.addColorStop(0.7, "rgba(0,0,0,0)"); side.addColorStop(1, "rgba(0,0,0,.35)");
  g.fillStyle = side; g.fillRect(0, 0, 128, 256);
  for (let k = 0; k < 9; k++) { const x = Math.random() * 128; for (let y = 256; y > 0; y -= 4 + Math.random() * 6) { g.fillStyle = `rgba(255,246,215,${0.25 + Math.random() * 0.3})`; g.beginPath(); g.arc(x + (Math.random() - 0.5), y, 0.5 + Math.random() * 0.5, 0, 7); g.fill(); } }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping;
  return new THREE.MeshPhysicalMaterial({ color: 0xffffff, map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: real ? 0.22 : 0.16, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 0.9, transparent: true, opacity: 0.94 });
}
// a 5 oz taster: thick clear base, slight taper, thin rim; beer to about 85%, a thin domed head
function glass(r, h, beerColor, real) {
  const g = new THREE.Group(), wall = 1.1, base = 6;
  const prof = [[0, 0], [r * 0.97, 0], [r, 1.0], [r * 1.06, h * 0.5], [r * 1.12, h], [r * 1.12 - wall, h], [r * 1.06 - wall, h * 0.5], [r - wall, base], [0, base]].map(([a, b]) => new THREE.Vector2(a, b));
  const gm = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.02, metalness: 0, transmission: 1, thickness: 1.2, ior: 1.5, envMapIntensity: real ? 1.6 : 1.0, specularIntensity: 1, clearcoat: 1, clearcoatRoughness: 0, transparent: true, opacity: 1, side: THREE.DoubleSide, depthWrite: false });
  const shell = new THREE.Mesh(new THREE.LatheGeometry(prof, 72), gm); shell.castShadow = true; shell.renderOrder = 2; g.add(shell);
  // the solid glass foot catches light: a slightly visible disc
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.96, r * 0.97, base - 0.4, 64), new THREE.MeshPhysicalMaterial({ color: 0xeef4f2, roughness: 0.05, transmission: 0.9, thickness: base, ior: 1.5, transparent: true, opacity: 0.85 }));
  foot.position.y = (base - 0.4) / 2; g.add(foot);
  const fill = 0.84, lr = t => (r - wall) + r * 0.06 * Math.min(1, t / 0.5) + r * 0.06 * Math.max(0, (t - 0.5) / 0.5);
  const lp = [[0, base + 0.15], [r - wall - 0.15, base + 0.15], ...[0.1, 0.3, 0.5, fill].map(t => [lr(t) - 0.2, h * t]), [0, h * fill]].map(([a, b]) => new THREE.Vector2(a, b));
  const beer = new THREE.Mesh(new THREE.LatheGeometry(lp, 56), beerMat(new THREE.Color(beerColor), real)); beer.renderOrder = 1; g.add(beer);
  const fr = lr(fill) - 0.2, fh = Math.max(2.2, h * 0.05), fp = [new THREE.Vector2(fr, h * fill - 0.4), ...Array.from({ length: 12 }, (_, i) => { const t = i / 11; return new THREE.Vector2(fr * Math.cos(t * Math.PI / 2), h * fill + fh * Math.pow(Math.sin(t * Math.PI / 2), 0.6)); })];
  const bump = noiseTex(256, 0.9); bump.repeat.set(4, 2);
  const head = new THREE.Mesh(new THREE.LatheGeometry(fp, 56), new THREE.MeshStandardMaterial({ color: new THREE.Color(beerColor).lerp(new THREE.Color(0xfff8ea), 0.86), roughness: 0.9, bumpMap: bump, bumpScale: 0.5, envMapIntensity: 0.4 }));
  g.add(head);
  if (real) {   // a few bubbles clinging to the inside of the glass
    const n = 46, bub = new THREE.InstancedMesh(new THREE.SphereGeometry(0.22, 6, 6), new THREE.MeshStandardMaterial({ color: 0xfff6dc, roughness: 0.15, emissive: 0xfff2c8, emissiveIntensity: 0.35, transparent: true, opacity: 0.6 }), n), m = new THREE.Matrix4();
    for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, y = base + 1 + Math.random() * (h * fill - base - 3), rr = lr(y / h) - 0.1; m.makeTranslation(Math.cos(a) * rr, y, Math.sin(a) * rr); bub.setMatrixAt(i, m); }
    g.add(bub); }
  return g;
}
function mug() { const g = new THREE.Group(), r = 40, h = 82, m = new THREE.MeshPhysicalMaterial({ color: 0xece4d6, roughness: 0.42, clearcoat: 0.8, clearcoatRoughness: 0.15, bumpMap: noiseTex(256, 0.5), bumpScale: 0.25 });
  const body = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [r * 0.9, 0], [r, 7], [r * 1.02, h], [r - 4, h], [r - 4.5, 9], [0, 9]].map(([a, b]) => new THREE.Vector2(a, b)), 64), m);
  const coffee = new THREE.Mesh(new THREE.CircleGeometry(r - 4.4, 48), new THREE.MeshPhysicalMaterial({ color: 0x2c160a, roughness: 0.15, clearcoat: 1 })); coffee.rotation.x = -Math.PI / 2; coffee.position.y = h - 12;
  const crema = new THREE.Mesh(new THREE.RingGeometry(r - 10, r - 4.4, 48), new THREE.MeshStandardMaterial({ color: 0x8a5a33, roughness: 0.6 })); crema.rotation.x = -Math.PI / 2; crema.position.y = h - 11.9;
  const handle = new THREE.Mesh(new THREE.TorusGeometry(20, 5.5, 20, 40, Math.PI * 1.15), m); handle.position.set(r + 3, h * 0.55, 0); handle.rotation.z = -Math.PI * 0.58;
  g.add(body, coffee, crema, handle); g.traverse(o => o.isMesh && (o.castShadow = true)); return g; }
const avg = (P, i) => P.reduce((a, q) => a + q[i], 0) / P.length;

/* ---------- surfaces when there's no photo backplate ---------- */
function surfaceTex(kind, R) {
  const c = Object.assign(document.createElement("canvas"), { width: 1024, height: 1024 }), g = c.getContext("2d");
  if (kind === "wall") { g.fillStyle = "#a6aea9"; g.fillRect(0, 0, 1024, 1024); for (let x = 0; x < 1024; x += 170) { const gr = g.createLinearGradient(x, 0, x + 14, 0); gr.addColorStop(0, "#7f8883"); gr.addColorStop(1, "#b9c1bc"); g.fillStyle = gr; g.fillRect(x, 0, 14, 1024); }
    for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.035})`; g.fillRect(Math.random() * 1024, Math.random() * 1024, 1.5, 8); } }
  else if (kind === "plaster") { g.fillStyle = "#cdbda4"; g.fillRect(0, 0, 1024, 1024); for (let i = 0; i < 5200; i++) { const r = 6 + Math.random() * 46, a = Math.random() * 6.3; g.strokeStyle = `rgba(${Math.random() < 0.5 ? "120,95,65" : "255,250,240"},${0.012 + Math.random() * 0.03})`; g.lineWidth = 1 + Math.random() * 5; g.beginPath(); g.arc(Math.random() * 1024, Math.random() * 1024, r, a, a + 1.1); g.stroke(); } }
  else if (kind === "tile") { g.fillStyle = "#9d968a"; g.fillRect(0, 0, 1024, 1024); for (let y = 0, k = 0; y < 1024; y += 128, k++) for (let x = -128; x < 1024; x += 256) { const v = 205 + Math.random() * 12 | 0; g.fillStyle = `rgb(${v},${v - 3},${v - 9})`; g.fillRect(x + (k % 2 ? 128 : 0) + 2, y + 2, 252, 124); } }
  else if (kind === "linen") { g.fillStyle = "#e7e0d3"; g.fillRect(0, 0, 1024, 1024); for (let i = 0; i < 1024; i += 2) { g.fillStyle = `rgba(80,60,40,${0.02 + Math.random() * 0.035})`; g.fillRect(0, i, 1024, 1); g.fillRect(i, 0, 1, 1024); } }
  else { g.fillStyle = "#5a3a22"; g.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i < 520; i++) { g.strokeStyle = `rgba(${Math.random() < 0.5 ? "30,16,8" : "140,90,50"},${0.05 + Math.random() * 0.14})`; g.lineWidth = 0.6 + Math.random() * 3; g.beginPath(); const y = Math.random() * 1024; g.moveTo(0, y); g.bezierCurveTo(300, y + 10 * Math.random(), 700, y - 10 * Math.random(), 1024, y + 4); g.stroke(); }
    for (let y = 0; y < 1024; y += 205) { g.fillStyle = "rgba(15,8,4,.55)"; g.fillRect(0, y, 1024, 3); } }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; const rp = R / 350 * (kind === "tile" ? 6 : kind === "plaster" ? 3 : 1); t.repeat.set(rp, rp); return t;
}

/* ---------- viewer ---------- */
export function createViewer(el, { kind }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
  el.appendChild(renderer.domElement); renderer.domElement.className = "v3";
  const still = document.createElement("img"); still.className = "v3still"; still.alt = "Real look render"; el.appendChild(still);
  const scene = new THREE.Scene(), pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(renderer), 0.04).texture;
  const cam = new THREE.PerspectiveCamera(32, 1, 5, 20000), ctl = new OrbitControls(cam, renderer.domElement);
  ctl.enableDamping = true; ctl.enablePan = false; ctl.rotateSpeed = 0.6; ctl.zoomSpeed = 0.5;
  const hemi = new THREE.HemisphereLight(0xfff4e6, 0x5f5040, 0.55), sun = new THREE.DirectionalLight(0xfff0dc, 2.6), fill = new THREE.DirectionalLight(0xdfe8ff, 0.35);
  sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -0.0002; sun.shadow.normalBias = 0.4; sun.shadow.radius = 4;
  scene.add(hemi, sun, sun.target, fill);
  let root = null, ground = null, raf = 0, mode = "3d", last = null, deps = null, token = 0, framed = false;
  const isWall = ["plaque", "sign", "knife", "send", "pegs"].includes(kind);
  function size() { const r = el.getBoundingClientRect(); renderer.setSize(r.width, r.height, false); cam.aspect = r.width / Math.max(1, r.height); cam.updateProjectionMatrix(); }
  size(); new ResizeObserver(() => size()).observe(el);
  function loop() { raf = requestAnimationFrame(loop); ctl.update(); renderer.render(scene, cam); }
  function clear() { for (const o of [root, ground]) if (o) { scene.remove(o); o.traverse(m => m.geometry?.dispose()); } root = ground = null; }

  async function boardMesh(p, wood) {
    deps ||= { THREE, CSG: { Brush, Evaluator, SUBTRACTION }, Clipper: await clipperReady, toCreasedNormals };
    const img = await loadImg(wood.img ? `img/wood/${wood.img}.jpg` : null), { geometry } = buildBoardGeometry(p, deps);
    const m = new THREE.Mesh(geometry, woodMaterial(wood, img)); m.castShadow = m.receiveShadow = true; return m;
  }
  function props(p, ctx, real) {
    const g = new THREE.Group(); if (ctx.bare) return g;
    // resin lakes: flat glossy pours, level with the wood
    for (const k of p.pockets) if (k.resin) { const s = new THREE.Shape(k.poly.map(q => new THREE.Vector2(q[0], q[1]))), m = new THREE.Mesh(new THREE.ShapeGeometry(s), new THREE.MeshPhysicalMaterial({ color: new THREE.Color(k.resin).multiplyScalar(0.42), roughness: 0.22, clearcoat: 0.6, clearcoatRoughness: 0.12, envMapIntensity: 0.45 })); m.position.z = p.T - 0.12; m.receiveShadow = true; g.add(m); }
    // turned pegs: half in the spare row, half beside climbs already sent
    if (p.pegs) { const mat = new THREE.MeshStandardMaterial({ color: p.wood === "maple" || p.wood === "spalted" || p.wood === "oak" ? 0x6b432a : 0xe2c79c, roughness: 0.5 }), n = p.pegs.length, up = Math.ceil(n * 0.4), spots = [...p.pegs.filter((_, i) => (i * 5) % n < up), ...p.spare.slice(0, n - up)];
      for (const [x, y] of spots) { const a = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.1, 9, 24), mat), b = new THREE.Mesh(new THREE.SphereGeometry(4.6, 32, 20), mat); a.rotation.x = Math.PI / 2; a.position.set(x, y, p.T + 3); b.position.set(x, y, p.T + 9.5); b.scale.z = 0.85; a.castShadow = b.castShadow = true; g.add(a, b); } }
    if (p.spots) p.spots.forEach(([x, y], i) => { const ring = p.pockets.find(q => q.label === "Glass rings" && Math.abs(avg(q.poly, 0) - x) < 1 && Math.abs(avg(q.poly, 1) - y) < 1), depth = ring ? ring.depth : 9;
      const r = p.glassD / 2 - 0.8, gl = glass(r, r * 3.3, BEERS[i % BEERS.length], real), z = depth >= p.T ? p.T - 16 : p.T - depth + 0.05; gl.rotation.x = Math.PI / 2; gl.position.set(x, y, z); g.add(gl); });
    if (kind === "serving" && p.hogs.length && real) { const h = p.hogs[p.hogs.length - 1].poly, m = mug(); m.rotation.x = Math.PI / 2; m.position.set(avg(h, 0) + (Math.max(...h.map(q => q[0])) - avg(h, 0)) * 0.4, avg(h, 1) + 8, p.T - p.hogs[0].depth); g.add(m); }
    if (kind === "serving" && ctx.brass) for (const x of [7.5, p.W - 7.5]) { const bar = new THREE.Mesh(new THREE.CapsuleGeometry(4, 96, 8, 24), new THREE.MeshPhysicalMaterial({ color: 0xd2a94f, metalness: 1, roughness: 0.22, clearcoat: 0.5 })); bar.rotation.x = Math.PI / 2; bar.position.set(x, p.H / 2, p.T + 7); bar.castShadow = true; g.add(bar); }
    if (kind === "knife" && p.knives) { const n = p.knives, x0 = 40, st = (p.W - 80) / Math.max(1, n - 1), steel = new THREE.MeshPhysicalMaterial({ color: 0xcfd4d8, metalness: 1, roughness: 0.28 }), hand = new THREE.MeshStandardMaterial({ color: 0x4a2e1f, roughness: 0.5 });
      for (let i = 0; i < n; i++) { const L = [150, 128, 168, 112, 140, 96, 158][i % 7], w = [13, 10, 15, 8, 12, 7, 14][i % 7], x = x0 + i * st, y0 = p.H / 2 - L * 0.38, sh = new THREE.Shape(); sh.moveTo(-w, 0); sh.lineTo(-w, L * 0.66); sh.quadraticCurveTo(-w, L - 6, w * 0.9, L + 8); sh.lineTo(w, 0); sh.closePath();
        const bl = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 1.8, bevelEnabled: true, bevelThickness: 0.4, bevelSize: 0.4, bevelSegments: 2 }), steel); bl.position.set(x, y0, p.T + 0.6); bl.castShadow = true;
        const ha = new THREE.Mesh(new THREE.CapsuleGeometry(w * 0.72, L * 0.5, 8, 24), hand); ha.scale.z = 0.7; ha.position.set(x, y0 - L * 0.275 - w * 0.5, p.T + 1.6); ha.castShadow = true; g.add(bl, ha); } }
    if (isWall && ctx.mount === "standoff") for (const [sx, sy] of [[18, 18], [p.W - 18, 18], [18, p.H - 18], [p.W - 18, p.H - 18]]) { const so = new THREE.Mesh(new THREE.CylinderGeometry(6, 6, 20, 32), new THREE.MeshPhysicalMaterial({ color: 0xc8ccd0, metalness: 1, roughness: 0.18 })); so.rotation.x = Math.PI / 2; so.position.set(sx, sy, -10); so.castShadow = true; g.add(so); }
    return g;
  }

  async function show(p, ctx) {
    last = [p, ctx]; const my = ++token;
    const board = await boardMesh(p, ctx.wood); if (my !== token) return;
    clear(); root = new THREE.Group();
    const inner = new THREE.Group(); inner.add(board, props(p, ctx, mode === "real")); inner.position.set(-p.W / 2, -p.H / 2, 0); root.add(inner);
    const R = Math.max(p.W, p.H);
    if (isWall && mode === "real") root.position.z = ctx.mount === "standoff" ? 20 : 0; else root.rotation.x = -Math.PI / 2;
    scene.add(root);
    const sc = sun.shadow.camera; sc.left = sc.bottom = -R * 1.3; sc.right = sc.top = R * 1.3; sc.near = 1; sc.far = R * 10; sc.updateProjectionMatrix();
    if (mode === "3d") {
      still.classList.remove("on"); el.classList.remove("rendering"); renderer.domElement.style.visibility = "visible";
      const sh = new THREE.Mesh(new THREE.PlaneGeometry(R * 6, R * 6), new THREE.ShadowMaterial({ opacity: 0.2 })); sh.rotation.x = -Math.PI / 2; sh.receiveShadow = true; ground = sh; scene.add(sh);
      sun.position.set(-R * 0.7, R * 2.2, R * 1.0); sun.intensity = 2.4; hemi.intensity = 0.75; fill.position.set(R, R * 0.6, -R); fill.intensity = 0.45; renderer.toneMappingExposure = 1;
      if (!framed) { const z = p.W / p.H > 2.4 ? 0.8 : 1; isWall ? cam.position.set(R * 0.16, R * (kind === "knife" ? 1.75 : 1.4), R * 0.62) : cam.position.set(R * 0.62 * z, R * 1.12 * z, R * 1.45 * z); ctl.target.set(0, 0, 0); framed = true; }
      ctl.enabled = true; ctl.minDistance = R * 0.5; ctl.maxDistance = R * 4; ctl.maxPolarAngle = 1.45; ctl.update();
      if (!raf) loop(); return;
    }
    // ---- Real look: fixed hero camera, rendered once with accumulated soft shadows + anti-aliasing ----
    cancelAnimationFrame(raf); raf = 0; ctl.enabled = false; framed = false;
    const pk = { valet: "serving", ornament: "serving", coaster: "serving", charm: "serving", lakes: "serving" }[kind] || kind;
    const plate = ["sign", "knife", "send", "pegs"].includes(kind) ? null : await loadImg(`img/make/plate-${pk}.jpg`); if (my !== token) return;
    const surf = ["sign", "send", "pegs"].includes(kind) ? "plaster" : kind === "knife" ? "tile" : isWall ? "wall" : pk === "serving" ? "linen" : "bar";
    if (plate) { ground = new THREE.Mesh(new THREE.PlaneGeometry(R * 10, R * 10), new THREE.ShadowMaterial({ opacity: 0.42 })); ground.receiveShadow = true; }
    else { ground = new THREE.Mesh(new THREE.PlaneGeometry(R * 10, R * 10), new THREE.MeshPhysicalMaterial({ map: surfaceTex(surf, R), roughness: surf === "bar" ? 0.35 : 0.9, clearcoat: surf === "bar" ? 0.6 : 0, clearcoatRoughness: 0.3 })); ground.receiveShadow = true; }
    if (!isWall) ground.rotation.x = -Math.PI / 2; scene.add(ground);
    let S;
    if (isWall && plate) { S = new THREE.Vector3(-R * 2.4, R * 1.4, R * 1.1); cam.fov = 30; cam.updateProjectionMatrix(); cam.position.set(R * 0.04, R * 0.02, R * 2.6); ctl.target.set(0, 0, 0); root.position.set(R * 0.02, R * 0.12, root.position.z); hemi.intensity = 0.55; hemi.color.set(0xffe2bf); fill.position.set(R, 0, R); fill.intensity = 0.3; renderer.toneMappingExposure = 1.1; }
    else if (isWall) { S = new THREE.Vector3(-R * 1.8, R * 1.5, R * 1.15); cam.position.set(R * 0.36, -R * 0.06, R * (kind === "knife" ? 1.9 : kind === "send" ? 2.35 : 1.72)); ctl.target.set(0, kind === "knife" ? -R * 0.06 : 0, 0); hemi.intensity = 0.42; hemi.color.set(0xfff0dc); fill.intensity = 0.15; renderer.toneMappingExposure = 0.98; }
    else if (plate && pk === "serving") { S = new THREE.Vector3(-R * 1.6, R * 1.4, -R * 0.4); cam.fov = 36; cam.updateProjectionMatrix(); { const z = kind === "charm" ? 1.1 : 1; cam.position.set(R * 0.05, R * 0.95 * z, R * 1.15 * z); } ctl.target.set(0, 0, R * 0.06); root.position.set(R * 0.06, 0, R * 0.12); root.rotation.z = 0; hemi.intensity = 0.85; hemi.color.set(0xfff0dc); fill.position.set(R, R * 0.4, R); fill.intensity = 0.5; fill.color.set(0xfff2e0); renderer.toneMappingExposure = 1.18; }
    else if (plate && kind === "flight") { S = new THREE.Vector3(-R * 2.2, R * 1.3, -R * 0.6); cam.fov = 34; cam.updateProjectionMatrix(); cam.position.set(R * 0.18, R * 0.7, R * 1.6); ctl.target.set(0, p.glassD * 0.35, R * 0.02); root.position.set(R * 0.02, 0, R * 0.08); hemi.intensity = 0.9; hemi.color.set(0xffd4a0); fill.position.set(R, R * 0.3, -R); fill.intensity = 0.8; fill.color.set(0xffc58a); renderer.toneMappingExposure = 1.22; }
    else { S = new THREE.Vector3(-R * 1.2, R * 1.7, R * 0.6); const gl = !!p.spots; cam.position.set(R * 0.5, R * (gl ? 0.62 : 0.8), R * (gl ? 1.25 : 1.15)); ctl.target.set(0, gl ? p.glassD * 0.9 : 0, R * 0.02); hemi.intensity = 0.5; fill.position.set(R, R * 0.5, -R); fill.intensity = 0.3; renderer.toneMappingExposure = surf === "bar" ? 1.12 : 1.02; }
    cam.lookAt(ctl.target); sun.intensity = isWall ? (plate ? 2.8 : 2.7) : plate ? 2.2 : 2.8; sun.color.set(plate ? (pk === "serving" ? 0xffeacc : 0xffd9a8) : 0xfff0dc);
    el.classList.add("rendering"); still.classList.remove("on");
    const w = renderer.domElement.width, h = renderer.domElement.height, acc = Object.assign(document.createElement("canvas"), { width: w, height: h }), ag = acc.getContext("2d");
    const N = 36, jit = R * 0.05;
    renderer.domElement.style.visibility = "hidden";
    for (let i = 0; i < N; i++) {
      if (my !== token) return;
      const a = i * 2.39996, rr = Math.sqrt((i + 0.5) / N) * jit;
      sun.position.set(S.x + Math.cos(a) * rr, S.y + Math.sin(a) * rr * 0.6, S.z + Math.sin(a) * rr);
      cam.setViewOffset(w, h, (Math.random() - 0.5), (Math.random() - 0.5), w, h);
      renderer.render(scene, cam);
      ag.globalAlpha = 1 / (i + 1); ag.drawImage(renderer.domElement, 0, 0);
      if (i % 6 === 5) { el.style.setProperty("--prog", `${Math.round((i + 1) / N * 100)}%`); await new Promise(r => requestAnimationFrame(r)); }
    }
    cam.clearViewOffset();
    const out = Object.assign(document.createElement("canvas"), { width: w, height: h }), og = out.getContext("2d");
    if (plate) { const s = Math.max(w / plate.width, h / plate.height); og.drawImage(plate, (w - plate.width * s) / 2, (h - plate.height * s) / 2, plate.width * s, plate.height * s); }
    og.drawImage(acc, 0, 0);
    const vg = og.createRadialGradient(w / 2, h * 0.48, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.75); vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(20,10,4,0.38)"); og.fillStyle = vg; og.fillRect(0, 0, w, h);
    og.globalCompositeOperation = "soft-light"; og.fillStyle = "rgba(255,200,140,0.12)"; og.fillRect(0, 0, w, h); og.globalCompositeOperation = "source-over";
    still.src = out.toDataURL("image/jpeg", 0.92); await still.decode().catch(() => {});
    if (my !== token) return; el.classList.remove("rendering"); still.classList.add("on");
  }
  return {
    show, setMode(m) { mode = m; },
    stop() { cancelAnimationFrame(raf); raf = 0; token++; },
    snapshot() { return mode === "real" && still.src ? still.src : (renderer.render(scene, cam), renderer.domElement.toDataURL("image/png")); }
  };
}
