// Pet portrait builder: photo → cut-out → height map → shaded wood preview → checkout.
// The height map is what the shop carves (topo engine, portraitJob), so the preview is honest.
import { PET, cleanPet, quotePet, encodeHM, petCode } from "./pets.mjs";
import { TRAY, r5 } from "./pricing.mjs";

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const C = window.HG_CONFIG || {}, money = v => "$" + (+v).toFixed(2).replace(/\.00$/, "");
const WOOD = id => (C.woods || []).find(w => w.id === id) || { base: "#c9a676", dark: "#8a6a45" };
let X = cleanPet({}), img = null, pan = { x: 0, y: 0, z: 1 }, tol = 34, brush = "keep", bsize = 18;
let N = { w: 0, h: 0 }, photo = null, mask = null, manual = null, HM = null, sliders = { vol: 0.7, det: 0.6, smooth: 0.6 };
const RIM_IN = 0.315;   // 8 mm rim (PET_CUT.rimMm)

/* ---------- sizes / aspect ---------- */
function boardIn() { const s = PET.sizes[X.size]; return X.orient === "p" ? [s[2], s[1]] : [s[1], s[2]]; }
function reliefAspect() { const [a, b] = boardIn(), r = X.edge === "f" ? RIM_IN * 2 : 0; return (a - r) / (b - r); }

/* ---------- options ---------- */
function renderOpts() {
  $("#oSize").innerHTML = Object.entries(PET.sizes).map(([k, v]) => `<button class="chip${X.size === k ? " on" : ""}" data-k="size" data-v="${k}">${v[0]}<small>${money(r5(v[3] * (window.HGW?.[X.wood] || 1)))}</small></button>`).join("");
  $("#oOri").innerHTML = "";
  $("#oEdge").innerHTML = Object.entries(PET.edges).map(([k, v]) => `<button class="chip${X.edge === k ? " on" : ""}" data-k="edge" data-v="${k}">${v[0]}</button>`).join("");
  $("#oWood").innerHTML = PET.woods.map(k => { const w = WOOD(k); return `<button class="sw${X.wood === k ? " on" : ""}" data-k="wood" data-v="${k}"><i style="background:${w.img ? `url(img/wood/${w.img}.jpg) center/cover` : `linear-gradient(135deg,${w.base},${w.dark})`}"></i><span>${w.name}</span></button>`; }).join("");
  $$("[data-k]").forEach(b => b.onclick = () => { const k = b.dataset.k; X = cleanPet({ ...X, [k]: b.dataset.v }); renderOpts(); if (k === "size" || k === "orient" || k === "edge") { fitPhoto(); } else render3(); summary(); });
}
function summary() { const q = quotePet(X), box = document.querySelector(".opts");
  const opts = HGCheckout.readOpts(box).filter(o => !/photo|frame/i.test(o.k));
  const fin = [[`Handgrain Sweep brush ${HGSite.tip("A tiny brush for the corners of your carving. Firm bristles on one end, a walnut scraper on the other.", "img/store/sweep-brush.jpg")}`, `<span style="color:var(--ok)">Free</span>`], ["Shipping + tax", `<span style="color:var(--ok)">Included</span>`]];
  const L = $("#lines"); L.innerHTML = HGCheckout.summaryHTML({ title: "Pet portrait", price: q.total, opts, fin, total: q.total });
  HGCheckout.bindSummary(L, i => HGCheckout.goCard(box, i), () => {}); $("#grand").textContent = money(q.total); $("#mTot").textContent = money(q.total);
  const [a, b] = boardIn(); $("#dims").textContent = `Size: ~${Math.round(a*2)/2}″ × ${Math.round(b*2)/2}″  ·  Thickness: 3/4″`; }

/* ---------- photo in ---------- */
function loadFile(f) {
  if (!f || !/^image\//.test(f.type)) return toast("Pick a photo (JPG, PNG or HEIC saved as JPG)");
  const u = URL.createObjectURL(f), im = new Image(); im.onload = () => { img = im; pan = { x: 0, y: 0, z: 1 }; document.body.classList.add("has-photo"); fitPhoto(); $("#step2").scrollIntoView({ behavior: "smooth", block: "start" }); }; im.src = u;
}
$("#file").onchange = e => loadFile(e.target.files[0]);
const drop = $("#drop");
["dragenter", "dragover"].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add("over"); }));
["dragleave", "drop"].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.remove("over"); }));
drop.addEventListener("drop", e => loadFile(e.dataTransfer.files[0]));
$("#sample")?.addEventListener("click", () => { const im = new Image(); im.onload = () => { img = im; pan = { x: 0, y: 0, z: 1 }; document.body.classList.add("has-photo"); fitPhoto(); }; im.src = "img/make/pet-sample.jpg"; });

/* ---------- crop: the photo framed to the board's relief area ---------- */
function fitPhoto() {
  if (!img) { summary(); return; }
  const asp = reliefAspect(), L = PET.maxCells; N = asp >= 1 ? { w: L, h: Math.round(L / asp) } : { w: Math.round(L * asp), h: L };
  const cv = $("#crop"); cv.width = N.w * 2; cv.height = N.h * 2; drawCrop(); autoMask(); summary();
}
function drawCrop() {
  const cv = $("#crop"), g = cv.getContext("2d"), W = cv.width, H = cv.height, s = Math.max(W / img.width, H / img.height) * pan.z;
  g.fillStyle = "#ddd"; g.fillRect(0, 0, W, H);
  g.drawImage(img, (W - img.width * s) / 2 + pan.x * W, (H - img.height * s) / 2 + pan.y * H, img.width * s, img.height * s);
  // grab the working pixels at grid size
  const t = document.createElement("canvas"); t.width = N.w; t.height = N.h; const tg = t.getContext("2d", { willReadFrequently: true }); tg.drawImage(cv, 0, 0, N.w, N.h); photo = tg.getImageData(0, 0, N.w, N.h).data;
}
{ const cv = $("#crop"); let d = null;
  cv.addEventListener("pointerdown", e => { if (document.body.classList.contains("mode-brush")) return paint(e, true); d = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y }; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener("pointermove", e => { if (document.body.classList.contains("mode-brush")) { if (e.buttons) paint(e); return; } if (!d) return; const r = cv.getBoundingClientRect(); pan.x = d.px + (e.clientX - d.x) / r.width; pan.y = d.py + (e.clientY - d.y) / r.height; drawCrop(); showMask(); });
  cv.addEventListener("pointerup", () => { if (d) { d = null; autoMask(); } else if (document.body.classList.contains("mode-brush")) build(); });
  cv.addEventListener("wheel", e => { if (document.body.classList.contains("mode-brush")) return; e.preventDefault(); pan.z = Math.max(1, Math.min(4, pan.z * (e.deltaY < 0 ? 1.08 : 1 / 1.08))); $("#zoom").value = pan.z; drawCrop(); clearTimeout(cv.t); cv.t = setTimeout(autoMask, 250); }, { passive: false }); }
$("#zoom").oninput = e => { pan.z = +e.target.value; drawCrop(); clearTimeout(drawCrop.t); drawCrop.t = setTimeout(autoMask, 200); };

/* ---------- cut-out: flood the background in from the edges, then brush fixes ---------- */
/* ---------- depth cut-out (opt-in: pets.html?depth=1) ----------
   Depth Anything v2 (small, runs in the browser) estimates how close each pixel is. Near = the pet.
   Mask = near pixels (Otsu threshold) kept to the biggest blob; relief = the depth itself + fine detail from the photo. */
const AI = !new URLSearchParams(location.search).has("basic"); let DEPTH = null, depthP = null, depthFor = null;   // smart depth cut-out by default; ?basic=1 forces the old one
async function depthMap() {
  if (!AI || !img) return null; const key = img.src + "|" + pan.x + "|" + pan.y + "|" + pan.z + "|" + N.w; if (depthFor === key && DEPTH) return DEPTH;
  $("#aiNote")?.removeAttribute("hidden");
  const T = await (depthP ||= import("https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.1.2").then(async m => ({ m, pipe: await m.pipeline("depth-estimation", "onnx-community/depth-anything-v2-small", { dtype: "q8" }) })));
  const cv = $("#crop"), r = await T.pipe(await T.m.RawImage.fromCanvas(cv));
  const d = r.depth, c = document.createElement("canvas"); c.width = N.w; c.height = N.h; const g = c.getContext("2d");
  const src = document.createElement("canvas"); src.width = d.width; src.height = d.height; const sg = src.getContext("2d"), id = sg.createImageData(d.width, d.height);
  for (let i = 0; i < d.width * d.height; i++) { const v = d.data[i * d.channels]; id.data[i * 4] = id.data[i * 4 + 1] = id.data[i * 4 + 2] = v; id.data[i * 4 + 3] = 255; } sg.putImageData(id, 0, 0);
  g.drawImage(src, 0, 0, N.w, N.h); const px = g.getImageData(0, 0, N.w, N.h).data, out = new Float32Array(N.w * N.h); for (let i = 0; i < out.length; i++) out[i] = px[i * 4] / 255;
  $("#aiNote")?.setAttribute("hidden", ""); depthFor = key; return (DEPTH = out);
}
function otsu(a) { const h = new Array(64).fill(0); for (const v of a) h[Math.min(63, v * 64 | 0)]++; let tot = a.length, sum = 0; for (let i = 0; i < 64; i++) sum += i * h[i];
  let sB = 0, wB = 0, best = 0, th = 32; for (let i = 0; i < 64; i++) { wB += h[i]; if (!wB) continue; const wF = tot - wB; if (!wF) break; sB += i * h[i]; const mB = sB / wB, mF = (sum - sB) / wF, v = wB * wF * (mB - mF) ** 2; if (v > best) { best = v; th = i; } } return (th + 0.5) / 64; }
async function aiMask() {
  const D0 = await depthMap(); if (!D0) return false; const W = N.w, H = N.h, n = W * H;
  // floors and walls get nearer toward the camera too: per row, subtract what the side edges of the photo say the background depth is
  const D = new Float32Array(n), band = Math.max(3, Math.round(W * 0.07));
  for (let y = 0; y < H; y++) { const v = []; for (let x = 0; x < band; x++) v.push(D0[y * W + x], D0[y * W + W - 1 - x]); v.sort((a, b) => a - b); const bg = v[Math.floor(v.length * 0.5)];
    for (let x = 0; x < W; x++) D[y * W + x] = Math.max(0, D0[y * W + x] - bg * 0.9); }
  let mx = 0; for (let i = 0; i < n; i++) mx = Math.max(mx, D[i]); for (let i = 0; i < n; i++) D[i] /= mx || 1;
  const th = otsu(D) + (tol - 34) / 300;
  mask = new Float32Array(n); for (let i = 0; i < n; i++) mask[i] = D[i] > th ? 1 : 0;
  // keep the biggest blob, fill its holes
  const lbl = new Int32Array(n), q = new Int32Array(n); let best = 0, bestN = 0, id = 0;
  for (let s0 = 0; s0 < n; s0++) { if (!mask[s0] || lbl[s0]) continue; id++; let qh = 0, qt = 0, c = 0; q[qt++] = s0; lbl[s0] = id;
    while (qh < qt) { const i = q[qh++], x = i % W, y = (i / W) | 0; c++; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const j = yy * W + xx; if (mask[j] && !lbl[j]) { lbl[j] = id; q[qt++] = j; } } }
    if (c > bestN) { bestN = c; best = id; } }
  for (let i = 0; i < n; i++) mask[i] = lbl[i] === best ? 1 : 0;
  if (!manual || manual.length !== n) manual = new Int8Array(n); else manual.fill(0);
  return true;
}
function autoMask() {
  if (AI) { aiMask().then(ok => { if (ok) build(); else autoMaskClassic(); }).catch(e => { console.error(e); toast("The smart cut-out couldn't load. Using the basic one."); autoMaskClassic(); }); return; }
  autoMaskClassic();
}
function autoMaskClassic() {
  if (!photo) return; const W = N.w, H = N.h, n = W * H, bg = new Uint8Array(n), q = new Int32Array(n); let qh = 0, qt = 0;
  const lab = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const r = photo[i * 4], g = photo[i * 4 + 1], b = photo[i * 4 + 2]; lab[i * 3] = 0.299 * r + 0.587 * g + 0.114 * b; lab[i * 3 + 1] = (r - g) * 0.9; lab[i * 3 + 2] = (g + r) / 2 - b; }
  const push = i => { if (!bg[i]) { bg[i] = 1; q[qt++] = i; } };
  // seed only border pixels that look like the background (the pet often touches the bottom edge)
  const border = []; for (let x = 0; x < W; x++) border.push(x, (H - 1) * W + x); for (let y = 1; y < H - 1; y++) border.push(y * W, y * W + W - 1);
  const med = [0, 1, 2].map(c => { const v = border.map(i => lab[i * 3 + c]).sort((a, b) => a - b); return v[v.length >> 1]; });
  const toBg = i => Math.hypot(lab[i * 3] - med[0], lab[i * 3 + 1] - med[1], lab[i * 3 + 2] - med[2]);
  // a second background color (e.g. floor vs wall): median of the border pixels far from the first
  const far = border.filter(i => toBg(i) > tol * 1.4), med2 = far.length > border.length * 0.2 ? [0, 1, 2].map(c => { const v = far.map(i => lab[i * 3 + c]).sort((a, b) => a - b); return v[v.length >> 1]; }) : null;
  const toBg2 = i => med2 ? Math.hypot(lab[i * 3] - med2[0], lab[i * 3 + 1] - med2[1], lab[i * 3 + 2] - med2[2]) : 1e9;
  const near = i => Math.min(toBg(i), toBg2(i));
  for (const i of border) if (near(i) < tol * 1.1) push(i);
  const dist = (a, b) => Math.hypot(lab[a * 3] - lab[b * 3], lab[a * 3 + 1] - lab[b * 3 + 1], lab[a * 3 + 2] - lab[b * 3 + 2]);
  while (qh < qt) { const i = q[qh++], x = i % W, y = (i / W) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const j = yy * W + xx; if (!bg[j] && dist(i, j) < tol * 0.5 && near(j) < tol * 2.2) push(j); } }
  mask = new Float32Array(n); for (let i = 0; i < n; i++) mask[i] = bg[i] ? 0 : 1;
  // keep the biggest blob (the pet), drop specks
  const lbl = new Int32Array(n), sizes = [0]; let best = 0, bestN = 0;
  for (let s = 0; s < n; s++) { if (!mask[s] || lbl[s]) continue; const id = sizes.length; let c = 0; qh = qt = 0; q[qt++] = s; lbl[s] = id;
    while (qh < qt) { const i = q[qh++], x = i % W, y = (i / W) | 0; c++; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const j = yy * W + xx; if (mask[j] && !lbl[j]) { lbl[j] = id; q[qt++] = j; } } }
    sizes.push(c); if (c > bestN) { bestN = c; best = id; } }
  for (let i = 0; i < n; i++) if (lbl[i] !== best) mask[i] = 0;
  if (bestN < n * 0.04) { mask.fill(1); toast("Couldn't find the edges of your pet — showing the whole photo. Use the brush to erase the background."); }
  if (!manual || manual.length !== n) manual = new Int8Array(n); else manual.fill(0);
  build();
}
function paint(e, first) {
  const cv = $("#crop"), r = cv.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * N.w, y = (e.clientY - r.top) / r.height * N.h, R = bsize / 2 * N.w / 260;
  if (first) cv.setPointerCapture(e.pointerId);
  for (let j = Math.max(0, Math.floor(y - R)); j < Math.min(N.h, y + R); j++) for (let i = Math.max(0, Math.floor(x - R)); i < Math.min(N.w, x + R); i++) if ((i - x) ** 2 + (j - y) ** 2 < R * R) manual[j * N.w + i] = brush === "keep" ? 1 : -1;
  showMask();
}
const finalMask = () => { const m = new Float32Array(mask.length); for (let i = 0; i < m.length; i++) m[i] = manual[i] > 0 ? 1 : manual[i] < 0 ? 0 : mask[i]; return m; };
function showMask() {
  const ov = $("#maskov"); ov.width = N.w; ov.height = N.h; const g = ov.getContext("2d"), im = g.createImageData(N.w, N.h), m = finalMask();
  for (let i = 0; i < m.length; i++) { im.data[i * 4] = 30; im.data[i * 4 + 1] = 22; im.data[i * 4 + 2] = 16; im.data[i * 4 + 3] = m[i] ? 0 : 150; } g.putImageData(im, 0, 0);
}

/* ---------- height map ---------- */
function blur(a, W, H, r) {
  if (r < 0.3) return a; const k = Math.ceil(r * 2.5), w = []; let s = 0; for (let i = -k; i <= k; i++) { const v = Math.exp(-i * i / (2 * r * r)); w.push(v); s += v; } w.forEach((v, i) => w[i] = v / s);
  const t = new Float32Array(a.length), o = new Float32Array(a.length);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let v = 0; for (let i = -k; i <= k; i++) v += w[i + k] * a[y * W + Math.min(W - 1, Math.max(0, x + i))]; t[y * W + x] = v; }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let v = 0; for (let i = -k; i <= k; i++) v += w[i + k] * t[Math.min(H - 1, Math.max(0, y + i)) * W + x]; o[y * W + x] = v; }
  return o;
}
function distanceT(m, W, H) {   // chamfer distance to the background, in cells
  const d = new Float32Array(W * H), INF = 1e9; for (let i = 0; i < d.length; i++) d[i] = m[i] > 0.5 ? INF : 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (!d[i]) continue; let v = d[i]; if (x) v = Math.min(v, d[i - 1] + 1); if (y) v = Math.min(v, d[i - W] + 1); if (x && y) v = Math.min(v, d[i - W - 1] + 1.414); if (y && x < W - 1) v = Math.min(v, d[i - W + 1] + 1.414); d[i] = x === 0 || y === 0 || x === W - 1 || y === H - 1 ? Math.min(v, 1) : v; }
  for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) { const i = y * W + x; if (!d[i]) continue; let v = d[i]; if (x < W - 1) v = Math.min(v, d[i + 1] + 1); if (y < H - 1) v = Math.min(v, d[i + W] + 1); if (x < W - 1 && y < H - 1) v = Math.min(v, d[i + W + 1] + 1.414); if (y < H - 1 && x) v = Math.min(v, d[i + W - 1] + 1.414); d[i] = v; }
  return d;
}
function build() {
  // Sculpted relief, not "brightness = height": a rounded body form + band-pass detail (fur, eyes, ears) from the photo.
  if (!photo || !mask) return; const W = N.w, H = N.h, n = W * H, m = finalMask(); showMask();
  const L = new Float32Array(n); for (let i = 0; i < n; i++) L[i] = (0.299 * photo[i * 4] + 0.587 * photo[i * 4 + 1] + 0.114 * photo[i * 4 + 2]) / 255;
  const k = W / 400;                                       // scale filters with resolution
  const L1 = blur(L, W, H, 0.7 * k), L2 = blur(L, W, H, 1.8 * k), L3 = blur(L, W, H, 5 * k), L4 = blur(L, W, H, 18 * k);
  const fine = new Float32Array(n), mid = new Float32Array(n), big = new Float32Array(n);
  for (let i = 0; i < n; i++) { fine[i] = L1[i] - L2[i]; mid[i] = L2[i] - L3[i]; big[i] = L3[i] - L4[i]; }
  const sd = a => { let s = 0, c = 0; for (let i = 0; i < n; i++) if (m[i]) { s += a[i] * a[i]; c++; } return Math.sqrt(s / Math.max(1, c)) || 1; };
  const sf = sd(fine), sm = sd(mid), sb = sd(big), clip = v => Math.max(-2.5, Math.min(2.5, v));
  // body form: distance from the silhouette, eased so edges roll over like a carved relief
  const dt = distanceT(m, W, H); let md = 1; for (let i = 0; i < n; i++) if (dt[i] > md && dt[i] < 1e8) md = dt[i];
  const form0 = new Float32Array(n); for (let i = 0; i < n; i++) if (m[i]) { const t = Math.min(1, dt[i] / (md * 0.9)); form0[i] = Math.sin(t * Math.PI / 2) ** 0.8; }
  const form = blur(form0, W, H, 6 * k);
  const useDepth = AI && DEPTH && DEPTH.length === n; let lo = 1, hi0 = 0; if (useDepth) for (let i = 0; i < n; i++) if (m[i]) { lo = Math.min(lo, DEPTH[i]); hi0 = Math.max(hi0, DEPTH[i]); }
  const h = new Float32Array(n), V = sliders.vol, Dt = sliders.det;
  for (let i = 0; i < n; i++) { if (!m[i]) continue;
    const base = useDepth ? 0.35 * form[i] + 0.65 * Math.pow((DEPTH[i] - lo) / ((hi0 - lo) || 1), 0.85) : form[i];
    h[i] = 0.08 + V * 0.85 * base + Dt * (0.028 * clip(fine[i] / sf) + 0.045 * clip(mid[i] / sm) + 0.04 * clip(big[i] / sb)); }
  const hs = blur(h, W, H, sliders.smooth * k), ms = blur(m, W, H, 0.8 * k);
  let hi = 0; for (let i = 0; i < n; i++) { hs[i] = ms[i] > 0.02 ? Math.max(0.02, hs[i]) * Math.min(1, ms[i] * 1.5) : 0; if (hs[i] > hi) hi = hs[i]; }
  const data = new Uint8Array(n); for (let i = 0; i < n; i++) data[i] = hs[i] > 0.004 ? Math.max(1, Math.round(hs[i] / (hi || 1) * 255)) : 0;
  HM = { w: W, h: H, data }; render3();
}
["vol", "det", "smooth"].forEach(k => { const el = $("#s-" + k); el.value = sliders[k]; el.oninput = () => { sliders[k] = +el.value; clearTimeout(el.t); el.t = setTimeout(build, 60); }; });
$("#tol").oninput = e => { tol = +e.target.value; clearTimeout(e.target.t); e.target.t = setTimeout(autoMask, 120); };
$$("[data-brush]").forEach(b => b.onclick = () => { const on = b.classList.contains("on"); $$("[data-brush]").forEach(x => x.classList.remove("on")); if (on) { document.body.classList.remove("mode-brush"); return; } b.classList.add("on"); brush = b.dataset.brush; document.body.classList.add("mode-brush"); });
$("#bsize").oninput = e => bsize = +e.target.value;
$("#reset").onclick = () => { manual?.fill(0); build(); };

/* ---------- shaded wood preview of what gets carved ---------- */
let woodImg = {}, light = -0.8;
function woodTex(id) { const w = WOOD(id); if (!w.img) return null; if (!woodImg[id]) { woodImg[id] = new Image(); woodImg[id].onload = render3; woodImg[id].src = `img/wood/${w.img}.jpg`; } return woodImg[id].complete ? woodImg[id] : null; }
function render3() {
  const cv = $("#relief"); if (!HM) return; const [a, b] = boardIn(), PX = Math.min(110, Math.round(560 / Math.max(a, b))), W = Math.round(a * PX), H = Math.round(b * PX); cv.width = W; cv.height = H;
  const g = cv.getContext("2d"), w = WOOD(X.wood), tex = woodTex(X.wood);
  if (tex) { g.drawImage(tex, 0, 0, W, H); } else { const gr = g.createLinearGradient(0, 0, W, H); gr.addColorStop(0, w.base); gr.addColorStop(1, w.dark); g.fillStyle = gr; g.fillRect(0, 0, W, H); }
  g.fillStyle = w.base; g.globalAlpha = 0.45; g.fillRect(0, 0, W, H); g.globalAlpha = 1;
  const base = g.getImageData(0, 0, W, H), out = g.createImageData(W, H), rim = X.edge === "f" ? RIM_IN * PX : 0, rw = W - 2 * rim, rh = H - 2 * rim, D = 6 / 25.4 * PX;  // 6 mm relief in px
  const hAt = (x, y) => { if (x < rim || y < rim || x >= W - rim || y >= H - rim) return D; const u = (x - rim) / rw * HM.w, v = (y - rim) / rh * HM.h, i = Math.min(HM.w - 2, Math.max(0, u | 0)), j = Math.min(HM.h - 2, Math.max(0, v | 0)), fx = Math.min(1, Math.max(0, u - i)), fy = Math.min(1, Math.max(0, v - j)), d = HM.data, Wd = HM.w;
    return ((d[j * Wd + i] * (1 - fx) + d[j * Wd + i + 1] * fx) * (1 - fy) + (d[(j + 1) * Wd + i] * (1 - fx) + d[(j + 1) * Wd + i + 1] * fx) * fy) / 255 * D; };
  const Hm = new Float32Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) Hm[y * W + x] = hAt(x, y);
  const lx = light, ly = -0.75, lz = 0.55, ll = Math.hypot(lx, ly, lz);
  const Hb = new Float32Array(W * H); { const k = 6; const t = new Float32Array(W * H); for (let y = 0; y < H; y++) { let acc = 0; for (let x = -k; x < W + k; x++) { acc += Hm[y * W + Math.min(W - 1, Math.max(0, x + k))] - Hm[y * W + Math.min(W - 1, Math.max(0, x - k - 1))]; if (x >= 0 && x < W) t[y * W + x] = acc / (2 * k + 1); } }
    for (let x = 0; x < W; x++) { let acc = 0; for (let y = -k; y < H + k; y++) { acc += t[Math.min(H - 1, Math.max(0, y + k)) * W + x] - t[Math.min(H - 1, Math.max(0, y - k - 1)) * W + x]; if (y >= 0 && y < H) Hb[y * W + x] = acc / (2 * k + 1); } } }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x, hx = (Hm[y * W + Math.min(W - 1, x + 1)] - Hm[y * W + Math.max(0, x - 1)]) / 2, hy = (Hm[Math.min(H - 1, y + 1) * W + x] - Hm[Math.max(0, y - 1) * W + x]) / 2;
    const nl = Math.hypot(hx * 1.6, hy * 1.6, 1), dot = Math.max(0, (-hx * 1.6 * lx - hy * 1.6 * ly + lz) / (nl * ll)), depth = Hm[i] / D, ao = Math.max(0.55, 1 - Math.max(0, Hb[i] - Hm[i]) / D * 2.2), sh = (0.22 + 1.0 * dot) * (0.7 + 0.3 * depth) * ao;
    for (let c = 0; c < 3; c++) out.data[i * 4 + c] = Math.min(255, base.data[i * 4 + c] * sh); out.data[i * 4 + 3] = 255; }
  g.putImageData(out, 0, 0);
  if (rim) { g.strokeStyle = "rgba(0,0,0,.25)"; g.lineWidth = 1.5; g.strokeRect(rim, rim, rw, rh); }
}
{ const st = $("#rstage"); st.addEventListener("pointermove", e => { const r = st.getBoundingClientRect(); light = ((e.clientX - r.left) / r.width - 0.5) * 2.2; clearTimeout(st.t); st.t = setTimeout(render3, 16); }); }

/* ---------- checkout ---------- */
function toast(t) { const d = document.createElement("div"); d.className = "toast"; d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), 3200); }
const CO = {};
function mountCheckout() {
  const box = $("#co"); if (!box || !window.HGCheckout) return;
  HGCheckout.mount(box, { state: CO, total: () => quotePet(X).total, needs21: () => false, purchase: async info => {
    if (!HM) throw new Error("Add your pet's photo first");
    const hm = encodeHM(HM), q = quotePet(X);
    if (C.api) { const r = await fetch(C.api + "/checkout", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind: "pet", order: { x: X, hm }, email: info.email, name: info.name, embedded: !!info.embedded }) });
      const j = await r.json(); if (j.clientSecret || j.url) return j; throw new Error(j.error || "Checkout failed"); }
    const id = HGSite.orderId(), s = PET.sizes[X.size], [a, b] = boardIn();
    const order = { id, kind: "topo", pet: hm, x: {}, px: q.x, code: petCode(q.x), name: info.name, email: info.email, address: [info.addr, info.city, info.zip].filter(Boolean).join(", "), date: new Date().toLocaleDateString("en-CA"), status: "new", thick: 19.05, rough: 25.4, total: q.total,
      summary: { place: `Pet portrait${X.name ? " · " + X.name : ""}`, size: `${a}×${b}"`, wood: WOOD(X.wood).name, edge: PET.edges[X.edge][0] } };
    const list = JSON.parse(localStorage.getItem("hg_orders") || "[]"); list.unshift(order); try { localStorage.setItem("hg_orders", JSON.stringify(list.slice(0, 30))); } catch { list.length = 10; localStorage.setItem("hg_orders", JSON.stringify(list)); }
    return { demo: true, id };
  } });
}
window.HGW = Object.fromEntries(PET.woods.map(k => [k, TRAY.woods[k][1]]));
renderOpts(); summary(); mountCheckout();
$("#mGo")?.addEventListener("click", () => $("#co").scrollIntoView({ behavior: "smooth", block: "center" }));
$$(".reveal").forEach(el => new IntersectionObserver((es, ob) => { if (es[0].isIntersecting) { el.classList.add("in"); ob.disconnect(); } }, { threshold: 0.08 }).observe(el));
