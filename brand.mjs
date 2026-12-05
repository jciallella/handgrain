// Handgrain brand stamp: the thumbprint-rings mark over the "Handgrain" wordmark (Fraunces, same as the logo),
// V-carved on the back of every board. Pure JS, no DOM. Units: mm. Y up. Origin = center of the stamp.
import { WORD } from "./brand-text.mjs";
import { strokeText } from "./gamekit.mjs";

const TAU = Math.PI * 2;
// one growth ring of the mark, same curve as img/logo-mark.svg (100-unit design space, y down)
function ring(k, s, gap, rot, n = 96) {
  const a0 = rot + gap / 2, a1 = rot + TAU - gap / 2, r = (7.5 + k * 6.4) * s, cy = 50 + k * 0.9 * s, pts = [];
  for (let i = 0; i <= n; i++) {
    const t = a0 + (a1 - a0) * i / n;
    const rr = r * (1 + 0.07 * Math.sin(2 * t + k * 0.6) + 0.04 * Math.sin(3 * t + k * 1.3) + 0.02 * Math.sin(5 * t + k));
    pts.push([50 + rr * Math.cos(t), cy + rr * Math.sin(t) * 1.12]);
  }
  return pts;
}
const S = 0.95, CORE = { cx: 50 + 1.0 * S, cy: 50 + 0.5 * S, rx: 2.3 * S, ry: 3.2 * S };
const RINGS = Array.from({ length: 6 }, (_, k) => ring(k, S, k < 2 ? 0 : 0.62 - k * 0.04, Math.PI / 2 + k * 0.22));
const BOX = (() => { const P = RINGS.flat(); const xs = P.map(p => p[0]), ys = P.map(p => p[1]); return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }; })();
const unpack = a => { const o = []; for (let i = 0; i < a.length; i += 2) o.push([a[i] / 1e4, a[i + 1] / 1e4]); return o; };
const MAXZ = 0.6;

// The stamp, `width` mm wide (= wordmark width). Mark is 80% of that, centered above.
// Returns cut lines {pts, depth, closed, kind}, the wordmark outline (for previews), and size.
export function brandPaths({ width = 22, text = [] } = {}) {
  const W = width, mw = W * 0.8, sc = mw / (BOX.x1 - BOX.x0), mh = (BOX.y1 - BOX.y0) * sc;
  const th = WORD.h * W, gap = W * 0.13, H = mh + gap + th, top = H / 2;
  const mark = ([x, y]) => [(x - (BOX.x0 + BOX.x1) / 2) * sc, top - (y - BOX.y0) * sc];
  const md = Math.min(MAXZ, 1.35 * sc);              // logo stroke is 2.7 units: V half-width = depth
  const lines = RINGS.map(P => ({ pts: P.map(mark), depth: md, closed: false, kind: "mark" }));
  // core: the filled heart of the print, V-carved as a small oval pocket
  const crx = CORE.rx * sc, cry = CORE.ry * sc, cc = mark([CORE.cx, CORE.cy]);
  for (const fr of [0.5, 0.15]) {
    const pts = Array.from({ length: 21 }, (_, i) => { const t = i / 20 * TAU; return [cc[0] + crx * fr * Math.cos(t), cc[1] + cry * fr * Math.sin(t)]; });
    lines.push({ pts, depth: Math.min(MAXZ, crx * (1 - fr)), closed: true, kind: "core" });
  }
  // wordmark: true V-carve, offset loops cut at depth = offset (scales with size)
  const tx = ([x, y]) => [(x - 0.5) * W, top - mh - gap - th + y * W];
  for (const [z, loops] of WORD.levels) for (const L of loops) lines.push({ pts: unpack(L).map(tx), depth: Math.min(MAXZ, z / 1e5 * W), closed: true, kind: "text" });
  const outline = WORD.outline.map(L => unpack(L).map(tx));
  // optional customer lines under the stamp (gift notes on the back), single-stroke capitals
  const tl = (text || []).filter(Boolean); let H2 = H;
  if (tl.length) { const lh = Math.max(3, Math.min(4.5, W * 0.15)); let y = -H / 2 - lh * 1.2;
    tl.forEach(t => { strokeText(t, 0, y - lh / 2, lh, 0.5).forEach(l => lines.push({ pts: l.pts, depth: 0.5, closed: false, kind: "note" })); y -= lh * 1.7; });
    H2 = H + (tl.length * 1.7 + 0.6) * lh;
    lines.forEach(l => l.pts = l.pts.map(p => [p[0], p[1] + (H2 - H) / 2])); outline.forEach(L => L.forEach(p => p[1] += (H2 - H) / 2)); cc[1] += (H2 - H) / 2; }
  return { lines, outline, markDepth: md, core: { c: cc, rx: crx, ry: cry }, w: Math.max(W, ...lines.filter(l => l.kind === "note").flatMap(l => l.pts.map(p => Math.abs(p[0]) * 2))), h: H2 };
}

// sized to the board: ~10% of the short side, 16–25 mm wide (5/8"–1")
export const brandWidth = (bw, bh) => Math.round(Math.max(16, Math.min(25, Math.min(bw, bh) * 0.1)));
// skip tiny parts (meeples, tiles, tokens): nowhere to sign them
export const brandable = (bw, bh) => Math.min(bw, bh) >= 70;

const f = n => (Math.round(n * 1000) / 1000).toString();
export const BRAND_TOOL = { name: "90° V-bit", feed: 600, plunge: 120, rpm: "dial 4–5" };
// G-code body (no header): origin = stamp center, Z0 = the board's back face
export function brandBody(opts = {}, safe = 2) {
  const { lines } = brandPaths(opts), T = BRAND_TOOL, out = [];
  const left = lines.map(l => ({ ...l, pts: l.closed ? [...l.pts, l.pts[0]] : l.pts }));
  let at = [0, 0];
  while (left.length) {                               // nearest-neighbor order keeps rapids short
    let bi = 0, bd = Infinity, rev = false;
    left.forEach((l, i) => { const a = l.pts[0], b = l.pts[l.pts.length - 1];
      const da = Math.hypot(a[0] - at[0], a[1] - at[1]), db = Math.hypot(b[0] - at[0], b[1] - at[1]);
      if (da < bd) { bd = da; bi = i; rev = false; } if (!l.closed && db < bd) { bd = db; bi = i; rev = true; } });
    const l = left.splice(bi, 1)[0], P = rev ? l.pts.slice().reverse() : l.pts;
    out.push(`G0 Z${safe}`, `G0 X${f(P[0][0])} Y${f(P[0][1])}`, `G1 Z${f(-l.depth)} F${T.plunge}`);
    for (let i = 1; i < P.length; i++) out.push(`G1 X${f(P[i][0])} Y${f(P[i][1])} F${T.feed}`);
    at = P[P.length - 1];
  }
  out.push(`G0 Z${safe}`);
  return out;
}
export function brandMinutes(opts = {}) {
  const { lines } = brandPaths(opts); let mm = 0;
  lines.forEach(l => { for (let i = 1; i < l.pts.length; i++) mm += Math.hypot(l.pts[i][0] - l.pts[i - 1][0], l.pts[i][1] - l.pts[i - 1][1]); });
  return Math.max(2, Math.round(mm / BRAND_TOOL.feed + lines.length * 0.03 + 1));
}
export function brandFile({ id = "", title = "", width = 22, text = [] } = {}) {
  const p = brandPaths({ width, text }), tz = Math.max(...p.lines.filter(l => l.kind === "text").map(l => l.depth));
  return [
    `; Handgrain — ${id}${title ? " · " + title : ""} · Brand the back`,
    `; TOOL: ${BRAND_TOOL.name}, sharp tip (DeWalt ${BRAND_TOOL.rpm})`,
    "; SETUP: finished board FACE DOWN on the spoilboard (carpet tape or a non-slip router mat; clamp only the edges)",
    "; ZERO: X/Y = CENTER of the board's back. Z = TOP OF THE WOOD (back face), not the spoilboard",
    `; Stamp ${f(p.w)} x ${f(p.h)} mm · mark ${f(p.markDepth)} mm deep · wordmark V-carved (Fraunces), max ${f(tz)} mm`,
    "G21 G90 G17", "M3 S18000 ; router ON (manual on X-Carve)", "G4 P3",
    ...brandBody({ width, text }),
    "G0 Z10", "M5", "G0 X0 Y0", "M30"
  ].join("\n");
}
// SVG preview: mark as strokes (V width = 2 × depth), core and wordmark filled
export function brandSVG({ width = 22, ink = "#2b241d", pad = 1.2, text = [] } = {}) {
  const { lines, outline, markDepth, core, w, h } = brandPaths({ width, text }), W = w + pad * 2, H = h + pad * 2;
  const P = p => `${f(p[0] + W / 2)} ${f(H / 2 - p[1])}`;
  const rings = lines.filter(l => l.kind === "mark").map(l => "M" + l.pts.map(P).join(" L")).join(" ");
  const txt = outline.map(L => "M" + L.map(P).join(" L") + "Z").join(" ");
  const notes = lines.filter(l => l.kind === "note").map(l => "M" + l.pts.map(P).join(" L")).join(" ");
  const [cx, cy] = P(core.c).split(" ");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${f(W)} ${f(H)}"><path d="${rings}" fill="none" stroke="${ink}" stroke-width="${f(markDepth * 2)}" stroke-linecap="round"/><ellipse cx="${cx}" cy="${cy}" rx="${f(core.rx)}" ry="${f(core.ry)}" fill="${ink}"/><path d="${txt}" fill="${ink}" fill-rule="evenodd"/>${notes ? `<path d="${notes}" fill="none" stroke="${ink}" stroke-width="1" stroke-linecap="round" stroke-linejoin="round"/>` : ""}</svg>`;
}
