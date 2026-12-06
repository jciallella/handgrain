// Board outlines for charcuterie + cutting boards. Points are centered on (0,0), mm, CCW, Y up.
// The same outline drives the 3D preview (app.js), the price (pricing.mjs) and the cut files (shop.js).
export { offsetPoly } from "./gamekit.mjs";

export const SHAPES = {
  rect:   { n: "Rectangle", tip: "The classic. Pick your corners below.", add: 0 },
  round:  { n: "Round", tip: "A full circle, as wide as the board is deep. Great for cheese and pizza.", add: 0 },
  oval:   { n: "Oval", tip: "Soft and elegant, the whole board is an ellipse.", add: 5 },
  paddle: { n: "Paddle", tip: "A board with a carved handle and a hang hole. Bistro style.", add: 10 },
  hex:    { n: "Hexagon", tip: "Long hexagon with pointed ends. Modern and graphic.", add: 5 },
  pebble: { n: "Pebble", tip: "An organic, river-stone outline. No two feel alike.", add: 10 }
};
const ell = (rx, ry, n = 96) => Array.from({ length: n }, (_, i) => { const a = i / n * 2 * Math.PI; return [rx * Math.cos(a), ry * Math.sin(a)]; });
const arc = (cx, cy, r, a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
function rrect(w, h, r, n = 10) {
  r = Math.max(0.5, Math.min(r, w / 2 - 0.01, h / 2 - 0.01)); const x = w / 2 - r, y = h / 2 - r;
  return [...arc(x, -y, r, -90, 0, n), ...arc(x, y, r, 0, 90, n).slice(1), ...arc(-x, y, r, 90, 180, n).slice(1), ...arc(-x, -y, r, 180, 270, n).slice(1, -1)];
}
const CORNER = (w, h) => ({ soft: 15, round: Math.min(w, h) * 0.18, square: 1.5 });

/** outline for a w×h (mm) board. Returns { pts, w, h, box } — box = rectangle (w,h) safe for carved features */
export function boardOutline(shape, w, h, corner = "soft") {
  let pts, W = w, H = h, box = [w, h];
  switch (shape) {
    case "round": { const d = Math.min(w, h * 1.15); W = H = d; pts = ell(d / 2, d / 2, 120); box = [d * 0.68, d * 0.62]; break; }
    case "oval": pts = ell(w / 2, h / 2, 120); box = [w * 0.7, h * 0.66]; break;
    case "hex": { const p = Math.min(h * 0.45, w * 0.18); pts = [[w / 2, 0], [w / 2 - p, h / 2], [-w / 2 + p, h / 2], [-w / 2, 0], [-w / 2 + p, -h / 2], [w / 2 - p, -h / 2]];
      // soften the six corners a touch so the roundover bit can follow them
      pts = softCorners(pts, 8); box = [w - 2.2 * p, h * 0.8]; break; }
    case "paddle": { const hl = Math.min(w * 0.24, 130), hw = Math.min(h * 0.3, 44), bw = w - hl, cx = -hl / 2, x0 = cx - bw / 2, x1 = cx + bw / 2;
      const r = Math.min(CORNER(bw, h)[corner] ?? 15, h / 2 - hw / 2 - 9), e = w / 2 - hw / 2;
      pts = [...arc(x0 + r, -h / 2 + r, r, 180, 270, 8), ...arc(x1 - r, -h / 2 + r, r, 270, 360, 8), ...arc(x1 + 8, -hw / 2 - 8, 8, 180, 90, 5), ...arc(e, 0, hw / 2, -90, 90, 16),
        ...arc(x1 + 8, hw / 2 + 8, 8, 270, 180, 5), ...arc(x1 - r, h / 2 - r, r, 0, 90, 8), ...arc(x0 + r, h / 2 - r, r, 90, 180, 8)];
      pts = pts.filter((q, i, a) => i === 0 || Math.hypot(q[0] - a[i - 1][0], q[1] - a[i - 1][1]) > 0.05); box = [bw * 0.9, h * 0.9]; break; }
    case "pebble": { const n = 120; pts = Array.from({ length: n }, (_, i) => { const a = i / n * 2 * Math.PI, wob = 1 + 0.045 * Math.sin(3 * a + 0.7) + 0.03 * Math.sin(5 * a + 2.1) - 0.02 * Math.cos(2 * a);
        const se = 2.6, c = Math.cos(a), s = Math.sin(a), x = Math.sign(c) * Math.abs(c) ** (2 / se), y = Math.sign(s) * Math.abs(s) ** (2 / se); return [x * w / 2 * wob * 0.97, y * h / 2 * wob * 0.95]; });
      box = [w * 0.74, h * 0.7]; break; }
    default: { pts = rrect(w, h, CORNER(w, h)[corner] ?? 15); }
  }
  return { pts, w: W, h: H, box };
}
function softCorners(P, r) {
  const out = [], n = P.length;
  for (let i = 0; i < n; i++) { const a = P[(i - 1 + n) % n], b = P[i], c = P[(i + 1) % n];
    const u = norm([a[0] - b[0], a[1] - b[1]]), v = norm([c[0] - b[0], c[1] - b[1]]), p = [b[0] + u[0] * r, b[1] + u[1] * r], q = [b[0] + v[0] * r, b[1] + v[1] * r];
    for (let k = 0; k <= 6; k++) { const t = k / 6, m = 1 - t; out.push([m * m * p[0] + 2 * m * t * b[0] + t * t * q[0], m * m * p[1] + 2 * m * t * b[1] + t * t * q[1]]); } }
  return out;
}
const norm = v => { const L = Math.hypot(v[0], v[1]) || 1; return [v[0] / L, v[1] / L]; };
export const shapeAdd = s => (SHAPES[s] || SHAPES.rect).add;
