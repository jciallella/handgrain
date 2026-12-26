// The climbing line, made with Tie In (the climbing app): send plaques, peg boards, ornaments, lake coasters.
// Pure JS, same rules as make.mjs (which plugs these kinds into its price, checkout and cut-file code). Units: mm, Y up.
import { TRAY, r5 } from "./pricing.mjs";
import { rrect, circle, offsetPoly, area, tabsOn, closed } from "./gamekit.mjs";
import { engraveLines } from "./engrave-fonts.mjs";
import { CLIFFS, LAKES, KNOT } from "./climb-data.mjs";
const IN = 25.4, TIP = 3.175, T34 = 19.05, T38 = 9.525;
const woodsOf = ids => Object.fromEntries(ids.map(k => [k, TRAY.woods[k]])), ALL = ["maple", "oak", "cherry", "walnut", "spalted", "purple", "shedua"];
const FONTS = { classic: "Classic", modern: "Modern", script: "Script", italic: "Italic" };
const FILLS = { none: ["Natural (no paint)", 0, null], black: ["Black", 10, "#1d1a17"], white: ["White", 10, "#f4efe6"], gold: ["Gold", 15, "#c9a14a"], sage: ["Sage", 10, "#7e8f74"] };
export const GUNKS = [["High Exposure", "5.6"], ["Shockley's Ceiling", "5.6"], ["Horseman", "5.5"], ["Bonnie's Roof", "5.9"], ["Madame G's", "5.6"], ["CCK", "5.8-"], ["Arrow", "5.8"], ["Modern Times", "5.8+"], ["Son of Easy O", "5.8"], ["Directissima", "5.9"], ["Frog's Head", "5.6"], ["Disneyland", "5.6"]];
const CLIFF_N = { ...Object.fromEntries(Object.entries(CLIFFS).map(([k, c]) => [k, c.n])), crag: "Any crag" };

export const CLIMB = {
  send: {
    name: "Send plaque", sizes: { s: ["6×8\"", 6, 8, 45], m: ["8×10\"", 8, 10, 60] }, woods: woodsOf(ALL), fonts: FONTS, fills: FILLS, cliffs: CLIFF_N,
    mounts: { keyhole: ["Hidden keyhole slot", 0], stand: ["Slotted wood stand", 10] }
  },
  pegs: {
    name: "Climbing peg board", sizes: { s: ["12×9\"", 12, 9, 65], m: ["16×12\"", 16, 12, 90] }, woods: woodsOf(ALL), fonts: FONTS, fills: { ...FILLS, black: ["Black", 0, "#1d1a17"] }, max: { s: 16, m: 24 }, more: [[12, 0], [18, 10], [24, 20]]
  },
  charm: {
    name: "Climbing ornament", woods: woodsOf(["maple", "cherry", "walnut"]), counts: { 1: 20, 2: 30, 4: 50, 6: 65 },
    shapes: { set: ["One of each", 0], biner: ["Carabiner", 0], nut: ["Nut", 0], knot: ["Figure eight", 0], ridge: ["The Trapps", 0], contour: ["Contour disc", 0], tag: ["Grade tag", 0] }
  },
  lakes: { name: "Sky lake coasters", woods: woodsOf(ALL), counts: { 5: 45, 6: 55 }, fills: { blue: ["Deep blue resin", 20, "#1f5a96"], teal: ["Lagoon teal resin", 20, "#1f8a90"], none: ["Carved, no resin", 0, null] } }
};

/* ---------- clean ---------- */
const pick = (v, ok, def) => (Object.prototype.hasOwnProperty.call(ok, v) ? v : def);
// route names carry apostrophes, brackets, slashes and pluses
export const routeText = (v, n) => String(v ?? "").replace(/[‘’´`]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, "-").replace(/[^\p{L}\p{N} .,'"&!?:#()\/+·-]/gu, "").replace(/\s+/g, " ").trimStart().slice(0, n);
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export function niceDate(v) { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(String(v || "")); return m && +m[2] >= 1 && +m[2] <= 12 && +m[3] >= 1 && +m[3] <= 31 ? `${MONTHS[m[2] - 1]} ${+m[3]}, ${m[1]}` : ""; }
export const cliffFor = area => { const s = String(area || "").toLowerCase(); return /near/.test(s) ? "near" : /trapp/.test(s) ? "trapps" : /millbrook/.test(s) ? "millbrook" : /sky ?top/.test(s) ? "skytop" : "crag"; };
export function parseList(v) {   // "Name, 5.6" per line, or [[name, grade]]
  const L = Array.isArray(v) ? v : String(v ?? "").split(/\n/).map(l => { const m = /^(.*?)[\s,]+((?:5\.|V|W|M|A|C)\S{1,6}|\d{1,2}[abc]\+?)\s*$/i.exec(l.trim()); return m ? [m[1], m[2]] : [l.trim(), ""]; });
  return L.map(e => [routeText(e?.[0], 32).trim(), routeText(e?.[1], 7).trim()]).filter(e => e[0]);
}
export function cleanClimb(kind, d) {
  const M = CLIMB[kind];
  if (kind === "send") { const area = d.area == null ? "The Trapps" : routeText(d.area, 28);
    return { route: routeText(d.route, 48).trimEnd() || "High Exposure", grade: d.grade == null ? "5.6" : routeText(d.grade, 8).trim(), area, date: d.date == null ? "2026-10-12" : niceDate(d.date) ? d.date : "", partner: routeText(d.partner, 24), size: pick(d.size, M.sizes, "s"), wood: pick(d.wood, M.woods, "maple"), font: pick(d.font, FONTS, "classic"), fill: pick(d.fill, FILLS, "none"), cliff: pick(d.cliff, M.cliffs, cliffFor(area)), mount: pick(d.mount, M.mounts, "keyhole") }; }
  if (kind === "pegs") { const size = pick(d.size, M.sizes, "m"), L = parseList(d.list == null ? GUNKS : d.list).slice(0, M.max[size]);
    return { title: d.title == null ? "Gunks Classics" : routeText(d.title, 24), list: L.length ? L : GUNKS.slice(0, M.max[size]), size, wood: pick(d.wood, M.woods, "maple"), font: pick(d.font, FONTS, "classic"), fill: pick(d.fill, FILLS, "black") }; }
  if (kind === "charm") { const shape = pick(d.shape, M.shapes, "set"); return { shape, count: shape === "set" ? "6" : String(pick(String(d.count), M.counts, "1")), wood: pick(d.wood, M.woods, "cherry"), grade: routeText(d.grade, 6).trim() || "5.6" }; }
  return { count: String(pick(String(d.count), M.counts, "5")), wood: pick(d.wood, M.woods, "cherry"), fill: pick(d.fill, M.fills, "blue") };
}

/* ---------- price + summary ---------- */
export function quoteClimb(kind, d) {
  const M = CLIMB[kind], L = [], wood = M.woods[d.wood];
  if (kind === "send") { const s = M.sizes[d.size]; L.push([`${s[0]} send plaque · ${wood[0]}`, r5(s[3] * wood[1])]); if (M.fills[d.fill][1]) L.push([`${M.fills[d.fill][0]} paint fill`, M.fills[d.fill][1], "fill"]); if (M.mounts[d.mount][1]) L.push([M.mounts[d.mount][0], M.mounts[d.mount][1], "mount"]); }
  else if (kind === "pegs") { const s = M.sizes[d.size], ex = M.more.find(m => d.list.length <= m[0])[1]; L.push([`${s[0]} peg board · ${wood[0]}`, r5(s[3] * wood[1])]); if (ex) L.push([`${d.list.length} climbs`, ex, "list"]); if (M.fills[d.fill][1]) L.push([`${M.fills[d.fill][0]} paint fill`, M.fills[d.fill][1], "fill"]); }
  else if (kind === "charm") L.push([`${d.shape === "set" ? "Set of 6 climbing ornaments" : `${d.count} × ${M.shapes[d.shape][0].toLowerCase()} ornament${d.count > 1 ? "s" : ""}`} · ${wood[0]}`, r5(M.counts[d.count] * (1 + (wood[1] - 1) * 0.5))]);
  else { L.push([`${d.count} sky lake coasters · ${wood[0]}`, r5(M.counts[d.count] * wood[1])]); if (M.fills[d.fill][1]) L.push([M.fills[d.fill][0], M.fills[d.fill][1], "fill"]); }
  return { d, lines: L, total: L.reduce((a, l) => a + l[1], 0) };
}
const subLine = d => [d.grade, d.area.trim()].filter(Boolean).join(" · "), dayLine = d => [niceDate(d.date), d.partner.trim() ? "with " + d.partner.trim() : ""].filter(Boolean).join(" · ");
export function climbSummary(kind, d) {
  const M = CLIMB[kind], wood = M.woods[d.wood][0];
  if (kind === "send") return { product: M.name, size: M.sizes[d.size][0], wood, text: [d.route, subLine(d), dayLine(d)].filter(Boolean).join(" / "), art: CLIFF_N[d.cliff], fill: M.fills[d.fill][0], mount: M.mounts[d.mount][0] };
  if (kind === "pegs") return { product: M.name, size: M.sizes[d.size][0], wood, text: `${d.title}: ${d.list.map(e => e.join(" ").trim()).join(", ")}`, fill: M.fills[d.fill][0] };
  if (kind === "charm") return { product: d.shape === "set" ? "Set of 6 climbing ornaments" : `${d.count} × ${M.shapes[d.shape][0]} ornament`, size: "about 3\"", wood, text: d.shape === "set" || d.shape === "tag" ? d.grade : "" };
  return { product: `${d.count} sky lake coasters`, size: "Round 4\"", wood, fill: M.fills[d.fill][0] };
}

/* ---------- shared drawing ---------- */
const part = (label, wood, W, H, T) => ({ key: "board", label, wood, W: +W.toFixed(2), H: +H.toFixed(2), T, holes: [], holeDepth: 0, pockets: [], hogs: [], lines: [], dots: [], rims: [], outlines: [], grooves: [], text: [], textTop: null, cutTool: "e14", shade: true });
const ccw = P => (area(P) < 0 ? P.slice().reverse() : P);
const addOut = (p, poly, n = 4) => { const Q = ccw(poly); p.outlines.push({ poly: Q, tabs: tabsOn(Q, n) }); p.rims.push(closed(offsetPoly(Q, TIP))); p.outline ||= Q; };
const vtext = (p, t, font, cx, cy, h, w, dep) => { const E = engraveLines(t, font, cx, cy, h, w); for (const l of E.lines) if (l.pts.length > 1) p.lines.push({ pts: l.pts, depth: dep ?? Math.min(2.2, Math.max(0.6, E.h * 0.085)) }); return E; };
// Tie In's knot, one swappable path (KNOT.line in climb-data.mjs, 70 mm tall there)
const knot = (p, cx, cy, h, dep = 0.8, turn = 0) => { const c = Math.cos(turn), s = Math.sin(turn), k = h / 69.7; for (const l of KNOT.line) p.lines.push({ pts: l.map(([x, y]) => [cx + (x * c - y * s) * k, cy + (x * s + y * c) * k]), depth: dep }); };
const rng = seed => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const hash = s => [...String(s)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
export function wrapFit(text, font, w, hMax, boxH, lines = 3) {   // the split into 1..n lines that lets the letters be biggest
  const W = text.trim().split(" "), wid = s => engraveLines(s, font, 0, 0, 1).w; let best = null;
  const tryL = L => { const h = Math.min(hMax, w / Math.max(...L.map(wid)), boxH / (L.length + (L.length - 1) * 0.55)); if (!best || h > best.h * 1.06) best = { L, h }; };
  for (let n = 1; n <= Math.min(lines, W.length); n++) { const rec = (i, L) => { if (L.length === n - 1) return tryL([...L, W.slice(i).join(" ")]); for (let j = i + 1; j <= W.length - (n - 1 - L.length); j++) rec(j, [...L, W.slice(i, j).join(" ")]); }; rec(0, []); }
  return best;
}
/* a cliff in a box: the real skyline, the foot of the wall, cracks and roofs between them, trees along the bottom, and one dashed route */
export function cliffArt(id, x0, y0, w, h, seed = 1) {
  const R = rng(hash(id) + seed), out = { sky: null, thin: [], route: [], top: null }; let top, foot; const n = 121;
  if (CLIFFS[id]) { ({ top, foot } = CLIFFS[id]); } else { const q = rng(4242); let v = 0.62; top = Array.from({ length: n }, (_, i) => { if (i % 7 === 0) v = 0.55 + 0.4 * Math.sin(i / n * Math.PI) + (q() - .5) * .16; return Math.min(1, v + (q() - .5) * .02); }); foot = top.map((_, i) => 0.12 + 0.05 * Math.sin(i / 17)); }
  const X = i => x0 + w * i / (n - 1), wall = Math.max(...top.map((t, i) => t - foot[i])), fl = foot.map(f => f - Math.min(...foot)), k = 0.62 / Math.max(0.3, wall);   // keep the shape, stretch the wall so the face fills the art
  const lo = fl.map(f => 0.03 + f * 0.25), hi = top.map((t, i) => lo[i] + (t - foot[i]) * k), mx = Math.max(...hi), Y = v => y0 + h * v / mx;
  out.sky = hi.map((v, i) => [X(i), Y(v)]).filter((_, i) => i % 2 === 0); const at = (A, i) => { const a = Math.max(0, Math.min(n - 1.001, i)), j = Math.floor(a); return A[j] + (A[j + 1] - A[j]) * (a - j); };
  for (let i = 5; i < n - 4; i += 5 + R() * 5) { const a = at(hi, i), b = at(lo, i), t0 = R() < 0.6 ? 1 : 0.55 + R() * 0.35, t1 = R() * 0.45, P = []; let dx = 0; const m = 5; for (let q = 0; q <= m; q++) { const t = t0 + (t1 - t0) * q / m; P.push([X(i) + dx, Y(b + (a - b) * t)]); dx += (R() - .5) * w * 0.018; } out.thin.push(P); }
  for (let q = 0; q < 9; q++) { const i = 6 + R() * (n - 30), l = 7 + R() * 13, t = 0.3 + R() * 0.5; const P = []; for (let s = 0; s <= 4; s++) { const j = i + l * s / 4; if (j > n - 2) break; P.push([X(j), Y(at(lo, j) + (at(hi, j) - at(lo, j)) * (t + (R() - .5) * .03))]); } if (P.length > 2) out.thin.push(P); }
  const tree = []; for (let i = 0; i <= n - 1; i += 1.5) { const b = at(lo, i); tree.push([X(i), Y(b - 0.012 + (Math.round(i / 1.5) % 2 ? 0.05 + R() * 0.035 : 0))]); } out.thin.push(tree);
  let ri = 40, j; for (let i = 30; i <= 92; i++) if (Math.min(hi[i], hi[i - 9] + 0.02, hi[i - 4]) > Math.min(hi[ri], hi[ri - 9] + 0.02, hi[ri - 4])) ri = i; j = ri - 9;   // the tallest stretch of wall, clear of the corners
  const pts = []; for (let q = 0; q <= 14; q++) { const t = q / 14; pts.push([X(j + (ri - j) * t) + Math.sin(t * 7) * w * 0.018 * (1 - t), Y(at(lo, j) + 0.05 + (at(hi, ri) - at(lo, j) - 0.05) * t)]); }
  let run = 0, on = true, cur = [pts[0]]; const dash = h * 0.034; for (let q = 1; q < pts.length; q++) { const [a, b] = [pts[q - 1], pts[q]], L = Math.hypot(b[0] - a[0], b[1] - a[1]); let s = 0; while (s < L) { const st = Math.min(L - s, dash * (on ? 1 : 0.8) - run); s += st; run += st; const pt = [a[0] + (b[0] - a[0]) * s / L, a[1] + (b[1] - a[1]) * s / L]; if (on) cur.push(pt); if (run >= dash * (on ? 1 : 0.8) - 1e-6) { if (on) out.route.push(cur); on = !on; run = 0; cur = [pt]; } } } if (on && cur.length > 1) out.route.push(cur);
  out.top = pts[pts.length - 1]; return out;
}

/* ---------- geometry ---------- */
export function climbPart(kind, d) { return { send: sendPart, pegs: pegPart, charm: charmPart, lakes: lakePart }[kind](d, CLIMB[kind]); }
function sendPart(d, M) {
  const s = M.sizes[d.size], W = s[1] * IN, H = s[2] * IN, k = W / 152.4, p = part("Send plaque", d.wood, W, H, T34); addOut(p, rrect(0, 0, W, H, 5 * k, 10));
  p.lines.push({ pts: closed(rrect(7.5 * k, 7.5 * k, W - 15 * k, H - 15 * k, 3 * k, 6)), depth: 0.8 });
  knot(p, W - 19 * k, H - 21 * k, 17 * k, 0.8, -0.6);
  const cx = W / 2, bw = W - 30 * k; let y = H - 31 * k; const N = wrapFit(d.route, d.font, bw, 13 * k, 30 * k);
  for (const l of N.L) { vtext(p, l, d.font, cx, y - N.h / 2, N.h, bw); y -= N.h * 1.55; } y += N.h * 0.55; const s2 = subLine(d), s3 = dayLine(d);
  if (s2) { y -= 6 * k; const h = 6.4 * k; vtext(p, s2, d.font, cx, y - h / 2, h, bw); y -= h; } if (s3) { y -= 4.6 * k; const h = 4.6 * k; vtext(p, s3, d.font, cx, y - h / 2, h, bw, 0.6); y -= h; }
  const ay = 14 * k, A = cliffArt(d.cliff, 13 * k, ay, W - 26 * k, y - 8 * k - ay, hash(d.route));
  p.lines.push({ pts: A.sky, depth: 1.1 }, ...A.thin.map(pts => ({ pts, depth: 0.5 })), ...A.route.map(pts => ({ pts, depth: 1.1 }))); p.dots.push({ x: A.top[0], y: A.top[1], depth: 2.2 });
  p.fill = M.fills[d.fill][2]; p.mark = "On the back";
  p.pack = [d.mount === "stand" ? "Stand: saw a 4 × 2-1/2\" block from the same board, cut one dado 20 mm wide × 8 mm deep across the middle, ease the edges" : "Route 1 keyhole slot on the back by hand, centered, 2\" down from the top", d.fill !== "none" ? `Paint the carving ${M.fills[d.fill][0].toLowerCase()}, sand the face after it dries` : "", "Finish: natural oil + wax"].filter(Boolean);
  return p;
}
function pegPart(d, M) {
  const s = M.sizes[d.size], W = s[1] * IN, H = s[2] * IN, p = part("Peg board", d.wood, W, H, T34), k = W / 406.4; addOut(p, rrect(0, 0, W, H, 9 * k, 10));
  const mx = 20 * k, tl = d.title.trim(), tH = tl ? vtext(p, tl.toUpperCase(), d.font, W / 2, H - 31 * k, 20 * k, W - 2 * mx - 20 * k, 1.9 * k).h : 0, n = d.list.length;
  const y1 = tl ? H - 31 * k - tH / 2 - 17 * k : H - 20 * k, y0 = 45 * k, lab = d.list.map(e => e.join(" ").trim()), wid = lab.map(t => engraveLines(t, d.font, 0, 0, 1).w); let best = null;
  for (const c of [1, 2, 3]) { const rows = Math.ceil(n / c), cw = (W - 2 * mx) / c, rh = (y1 - y0) / rows, h = Math.min(10.5 * k, rh * 0.42, (cw - 24 * k) / Math.max(...wid)); if (!best || h > best.h * 1.02 || (h >= best.h * 0.98 && rows > 2 && cw > rh)) best = { c, rows, cw, rh: Math.min(rh, 40 * k), h }; }
  const { c, rows, cw, rh, h } = best, y9 = (y0 + y1) / 2 + rows * rh / 2, hole = (x, y) => p.pockets.push({ poly: circle(x, y, 3.25, 32), depth: 12, label: "Peg holes", tool: "e18" });
  p.pegs = []; lab.forEach((t, i) => { const X = mx + (i % c) * cw, Y = y9 - (Math.floor(i / c) + 0.5) * rh, w = wid[i] * h; vtext(p, t, d.font, X + 2 * k + w / 2, Y, h, Infinity, Math.min(1, h * 0.09)); hole(X + cw - 11 * k, Y); p.pegs.push([X + cw - 11 * k, Y]); });
  const st = Math.min(16 * k, (W - 2 * mx - 40 * k) / n); p.spare = []; for (let i = 0; i < n; i++) { hole(mx + 6 * k + i * st, 21 * k); p.spare.push([mx + 6 * k + i * st, 21 * k]); } knot(p, W - mx - 12 * k, 22 * k, 26 * k, 0.8, Math.PI / 2 - 0.25);
  p.fill = M.fills[d.fill][2]; p.textH = h; p.mark = "On the back";
  p.pack = [`${n} hardwood pegs: 1/4" shank, round head, about 7/8" long (turn them or buy mini Shaker pegs). They start in the bottom row`, "Route 2 keyhole slots on the back by hand, 1/3 in from each end", d.fill !== "none" ? `Paint the carving ${M.fills[d.fill][0].toLowerCase()}, sand the face after it dries` : "", "Finish: natural oil + wax. Keep oil out of the peg holes"].filter(Boolean);
  return p;
}
/* each charm around 0,0: outline, through openings, cord hole, V lines */
const roundPoly = (P, r, n = 6) => { const o = [], L = P.length; for (let i = 0; i < L; i++) { const a = P[(i + L - 1) % L], b = P[i], c = P[(i + 1) % L], rr = b[2] ?? r, u = [a[0] - b[0], a[1] - b[1]], v = [c[0] - b[0], c[1] - b[1]], lu = Math.hypot(...u), lv = Math.hypot(...v), t = Math.min(rr, lu * 0.48, lv * 0.48), A = [b[0] + u[0] / lu * t, b[1] + u[1] / lu * t], C = [b[0] + v[0] / lv * t, b[1] + v[1] / lv * t]; for (let q = 0; q <= n; q++) { const s = q / n; o.push([(1 - s) ** 2 * A[0] + 2 * s * (1 - s) * b[0] + s * s * C[0], (1 - s) ** 2 * A[1] + 2 * s * (1 - s) * b[1] + s * s * C[1]]); } } return o; };
const TEXT = (t, x, y, h, w) => engraveLines(t, "classic", x, y, h, w).lines.filter(l => l.pts.length > 1).map(l => l.pts);
const CHARM = {
  biner() { const O = ccw(roundPoly([[-17, 38, 17], [13, 38, 14], [23, 22, 14], [14, -38, 14], [-9, -38, 13], [-17, -26, 14]], 12, 10)), I = offsetPoly(O, -8.6); return { poly: O, open: [I], hole: [-5.2, 33.6], lines: [[[12.6, 18.4], [21, 17]], [[8.4, -20.6], [16.8, -21.8]], [[17, 14.5], [13.2, -17.6]]] }; },
  nut() { return { poly: roundPoly([[-11, 38], [11, 38], [20, -38], [-20, -38]], 4), open: [], hole: [0, 31.5], lines: [[[-7, 23], [-12.5, -31], [12.5, -31], [7, 23], [-7, 23]], [[-11, 38], [-7, 23]], [[11, 38], [7, 23]], [[-19.4, -37], [-12.5, -31]], [[19.4, -37], [12.5, -31]]].map((l, i) => i ? [l[0].map((v, q) => v + (l[1][q] - v) * 0.12), l[1]] : l) }; },
  knot() { return { poly: ccw(KNOT.out), open: KNOT.holes.map(ccw), hole: [0, 32.8], lines: [[[-5.4, 3.6], [-1.4, 1]], [[5.4, -3.6], [1.4, -1]], [[-4, -4.6], [4.6, 4]].map(([x, y]) => [x * 0.9, y * 0.9])] }; },
  ridge() { const t = CLIFFS.trapps.top, f = CLIFFS.trapps.foot, w = 126, up = t.map((v, i) => [w / 2 - w * i / 120, 0]).map(([x], i) => { const j = 120 - i; return [x, -9 + 25 * Math.max(0, t[j] - Math.min(...t)) / (Math.max(...t) - Math.min(...t)) + (j % 9 < 4 ? 0.7 : 0)]; }).filter((_, i) => i % 2 === 0), base = -19, R = rng(9), L = []; for (let i = 14; i < 112; i += 6 + R() * 5) { const j = Math.round(i), x = -w / 2 + w * j / 120, y = up[Math.min(up.length - 1, Math.round((120 - j) / 2))][1]; L.push([[x, y - 1.5], [x + (R() - .5) * 2, y - (y - base) * (0.35 + R() * 0.35)]]); } return { poly: ccw([[w / 2, base], ...up, [-w / 2, base]]), open: [], hole: [0, up[Math.round(up.length / 2)][1] - 6], lines: L }; },
  contour() { const sc = 38.1 / 50.8, hole = [0, 32]; return { poly: circle(0, 0, 38.1, 72), open: [], hole, lines: LAKES.ridge.lines.flatMap(l => clip(l.map(([x, y]) => [x * sc, y * sc]), (x, y) => Math.hypot(x, y) < 35 && Math.hypot(x, y - 32) > 5)) }; },
  tag(g) { return { poly: roundPoly([[-37, -9], [-27, -19], [37, -19], [37, 19], [-27, 19], [-37, 9]], 5), open: [], hole: [-29.5, 0], lines: TEXT(g, 5, 0, 19, 50) }; }
};
function clip(P, ok, step = 0.5) { const D = []; for (let i = 0; i < P.length - 1; i++) { const [a, b] = [P[i], P[i + 1]], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step)); for (let q = 0; q < n; q++) D.push([a[0] + (b[0] - a[0]) * q / n, a[1] + (b[1] - a[1]) * q / n]); } D.push(P[P.length - 1]);
  const out = []; let c = []; for (const q of D) { if (ok(q[0], q[1])) c.push(q); else { if (c.length > 8) out.push(c); c = []; } } if (c.length > 8) out.push(c); return out.map(l => l.filter((_, i) => i % 2 === 0 || i === l.length - 1)); }
const box = P => { const x = P.map(q => q[0]), y = P.map(q => q[1]); return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)]; };
function charmPart(d) {
  const ids = d.shape === "set" ? ["biner", "nut", "contour", "tag", "knot", "ridge"] : Array(+d.count).fill(d.shape), it = ids.map(k => { const c = CHARM[k](d.grade); return { ...c, b: box(c.poly) }; }), gap = 16, maxW = 330, at = []; let x = 1, y = 1, rh = 0, W = 0;
  for (const c of it) { const w = c.b[2] - c.b[0], h = c.b[3] - c.b[1]; if (x > 1 && x + w > maxW) { x = 1; y += rh + gap; rh = 0; } at.push([x - c.b[0], y - c.b[1]]); x += w + gap; rh = Math.max(rh, h); W = Math.max(W, x - gap); }
  const p = part(ids.length > 1 ? `${ids.length} climbing ornaments` : "Climbing ornament", d.wood, W + 1, y + rh + 1, T38); p.holeDepth = T38 + 0.3; p.chamfer = 0;
  it.forEach((c, i) => { const mv = P => P.map(([a, b]) => [a + at[i][0], b + at[i][1]]); addOut(p, mv(c.poly), 3); for (const o of c.open) p.pockets.push({ poly: ccw(mv(o)), depth: T38 + 0.3, label: "Openings", free: true, noChamfer: true }); p.holes.push(mv([c.hole])[0]); for (const l of c.lines) p.lines.push({ pts: mv(l), depth: 0.7 }); });
  p.pack = ["Open each cord hole from 1/8\" to 4 mm with a hand drill", `${ids.length} loop${ids.length > 1 ? "s" : ""} of red 2 mm accessory cord`, "Finish: natural oil, buff"]; return p;
}
function lakePart(d, M) {
  const n = +d.count, S = 101.6, gap = 14, cols = 3, rows = 2, W = cols * S + (cols - 1) * gap + 2, H = rows * S + gap + 2, p = part(`${n} sky lake coasters`, d.wood, W, H, T38); p.chamfer = 0;
  ["mohonk", "minnewaska", "awosting", "mud", "maratanza", "ridge"].slice(0, n).forEach((id, i) => {
    const L = LAKES[id], r = Math.floor(i / 3), c = i % 3, cx = 1 + S / 2 + c * (S + gap) + (n === 5 && r ? (S + gap) / 2 : 0), cy = H - 1 - S / 2 - r * (S + gap), mv = P => P.map(([x, y]) => [cx + x, cy + y]);
    addOut(p, circle(cx, cy, S / 2, 72), 3); const tw = engraveLines(L.n, "classic", 0, 0, 7).w; vtext(p, L.n, "classic", cx, cy - 36.5, 7, 60, 0.8);
    if (L.shore) p.pockets.push({ poly: ccw(mv(L.shore)), depth: 3, label: "Lake", free: true, tool: "e18", noChamfer: true, resin: M.fills[d.fill][2] });
    const sh = L.shore, near = (x, y) => { if (!sh) return false; let m = 1e9, o = false; for (let a = 0, b = sh.length - 1; a < sh.length; b = a++) { const P = sh[a], Q = sh[b]; if ((P[1] > y) !== (Q[1] > y) && x < (Q[0] - P[0]) * (y - P[1]) / (Q[1] - P[1]) + P[0]) o = !o; const dx = Q[0] - P[0], dy = Q[1] - P[1], t = Math.max(0, Math.min(1, ((x - P[0]) * dx + (y - P[1]) * dy) / (dx * dx + dy * dy || 1))); m = Math.min(m, Math.hypot(x - P[0] - t * dx, y - P[1] - t * dy)); } return o || m < 2; };
    for (const l of L.lines) for (const q of clip(l, (x, y) => Math.hypot(x, y) < 46.5 && !(y < -29.5 && Math.abs(x) < tw / 2 + 4) && !near(x, y))) p.lines.push({ pts: mv(q), depth: 0.5 });
  });
  p.pack = [M.fills[d.fill][2] ? `Lakes: seal the pocket with thin epoxy, pour ${M.fills[d.fill][0].toLowerCase()}, cure 24 h, sand flush before the finish` : "Lakes stay carved, no resin", "4 cork dots under each", "Finish: natural oil + 2 coats of wax so rings wipe off"]; return p;
}
