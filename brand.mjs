// Handgrain brand stamp: the thumbprint-rings mark + "HANDGRAIN", V-carved on the back of every board.
// Pure JS, no DOM. Units: mm. Y up (G-code convention). Origin = center of the stamp.
import { strokeText } from "./gamekit.mjs";

const TAU = Math.PI * 2;
// one growth ring of the mark, same curve as the logo (img/logo-mark.svg); 100-unit design space, y down
function ring(k, s, gap, rot, n = 96) {
  const a0 = rot + gap / 2, a1 = rot + TAU - gap / 2, r = (7.5 + k * 6.4) * s, cy = 50 + k * 0.9 * s, pts = [];
  for (let i = 0; i <= n; i++) {
    const t = a0 + (a1 - a0) * i / n;
    const rr = r * (1 + 0.07 * Math.sin(2 * t + k * 0.6) + 0.04 * Math.sin(3 * t + k * 1.3) + 0.02 * Math.sin(5 * t + k));
    pts.push([50 + rr * Math.cos(t), cy + rr * Math.sin(t) * 1.12]);
  }
  return pts;
}
// the mark as open/closed polylines in the 100-unit space (y down)
export function markLines(s = 0.95) {
  const L = [];
  for (let k = 0; k < 6; k++) L.push(ring(k, s, k < 2 ? 0 : 0.62 - k * 0.04, Math.PI / 2 + k * 0.22));
  // the core: a small closed oval, carved a touch deeper so it reads as the filled heart of the print
  const core = Array.from({ length: 25 }, (_, i) => { const t = i / 24 * TAU; return [50 + 1.0 * s + 2.3 * s * Math.cos(t), 50.5 * 1 + 3.2 * s * Math.sin(t)]; });
  L.push(core);
  return L;
}

// stamp paths in mm, centered on (0,0), Y up. width = mark width in mm.
export function brandPaths({ width = 34, text = true, depth = 0.6 } = {}) {
  const raw = markLines(), xs = raw.flat().map(p => p[0]), ys = raw.flat().map(p => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const sc = width / (x1 - x0), mh = (y1 - y0) * sc, th = text ? width * 0.95 / 12.6 * 1.5 : 0, gapT = th * 0.9;
  const total = mh + (text ? gapT + th : 0), top = total / 2;
  const out = raw.map((P, i) => ({ pts: P.map(([x, y]) => [(x - (x0 + x1) / 2) * sc, top - (y - y0) * sc]), depth: i === raw.length - 1 ? depth * 1.5 : depth, kind: "mark" }));
  if (text) strokeText("HANDGRAIN", 0, top - mh - gapT - th / 2, th, depth * 0.7).forEach(l => out.push({ ...l, kind: "text" }));
  return { lines: out, w: width, h: total };
}

// size the stamp to the board: about 30% of the short side, 22–45 mm
export const brandWidth = (bw, bh) => Math.max(22, Math.min(45, Math.min(bw, bh) * 0.3));
// skip tiny parts (meeples, tiles, tokens): nowhere to sign them
export const brandable = (bw, bh) => Math.min(bw, bh) >= 70;

const f = n => (Math.round(n * 1000) / 1000).toString();
export const BRAND_TOOL = { name: "90° V-bit", feed: 700, plunge: 150, rpm: "dial 4–5" };
// G-code body (no header): origin = stamp center, Z0 = the board's back face
export function brandBody(opts = {}, cx = 0, cy = 0, safe = 3) {
  const { lines } = brandPaths(opts), T = BRAND_TOOL, out = [];
  // nearest-neighbor order keeps rapids short
  const left = lines.slice(); let at = [cx, cy];
  while (left.length) {
    let bi = 0, bd = Infinity, rev = false;
    left.forEach((l, i) => { const a = l.pts[0], b = l.pts[l.pts.length - 1];
      const da = Math.hypot(a[0] + cx - at[0], a[1] + cy - at[1]), db = Math.hypot(b[0] + cx - at[0], b[1] + cy - at[1]);
      if (da < bd) { bd = da; bi = i; rev = false; } if (db < bd) { bd = db; bi = i; rev = true; } });
    const l = left.splice(bi, 1)[0], P = rev ? l.pts.slice().reverse() : l.pts;
    out.push(`G0 Z${safe}`, `G0 X${f(P[0][0] + cx)} Y${f(P[0][1] + cy)}`, `G1 Z${f(-l.depth)} F${T.plunge}`);
    for (let i = 1; i < P.length; i++) out.push(`G1 X${f(P[i][0] + cx)} Y${f(P[i][1] + cy)} F${T.feed}`);
    at = [P[P.length - 1][0] + cx, P[P.length - 1][1] + cy];
  }
  out.push(`G0 Z${safe}`);
  return out;
}
export function brandMinutes(opts = {}) {
  const { lines } = brandPaths(opts); let mm = 0;
  lines.forEach(l => { for (let i = 1; i < l.pts.length; i++) mm += Math.hypot(l.pts[i][0] - l.pts[i - 1][0], l.pts[i][1] - l.pts[i - 1][1]); });
  return Math.max(2, Math.round(mm / BRAND_TOOL.feed + lines.length * 0.05 + 1));
}
export function brandFile({ id = "", title = "", width = 34 } = {}) {
  return [
    `; Handgrain — ${id}${title ? " · " + title : ""} · Brand the back`,
    `; TOOL: ${BRAND_TOOL.name} (DeWalt ${BRAND_TOOL.rpm})`,
    "; SETUP: finished board FACE DOWN on the spoilboard (carpet tape or a non-slip router mat; clamp only the edges)",
    "; ZERO: X/Y = CENTER of the board's back. Z = TOP OF THE WOOD (back face), not the spoilboard",
    `; Stamp ${f(width)} mm wide, ${f(brandPaths({ width }).h)} mm tall · lines 0.6 mm deep (~1.2 mm wide)`,
    "G21 G90 G17", "M3 S18000 ; router ON (manual on X-Carve)", "G4 P3",
    ...brandBody({ width }),
    "G0 Z15", "M5", "G0 X0 Y0", "M30"
  ].join("\n");
}
// SVG preview (y flipped back to screen space); ink/burn colors are caller's choice
export function brandSVG({ width = 34, stroke = "#2b241d", sw = 0.9, pad = 2 } = {}) {
  const { lines, w, h } = brandPaths({ width }), W = w + pad * 2, H = h + pad * 2;
  const d = lines.map(l => "M" + l.pts.map(p => `${f(p[0] + W / 2)} ${f(H / 2 - p[1])}`).join(" L")).join(" ");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${f(W)} ${f(H)}"><path d="${d}" fill="none" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}
