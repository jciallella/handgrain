// Handgrain game boards: geometry + per-bit G-code. Pure JS, no DOM, so the browser builder,
// the tests and (later) the server all make the same files.
// Units: mm. Origin: front-left corner of the finished part. Z0 = spoilboard top.

export const THICK = { "0.5": 12.7, "0.75": 19.05, "0.875": 22.225 };
export const PIECE_T = 9.525;   // 3/8" stock for meeples, hex tiles, letter tiles, tokens
export const TOOLS = {
  e18:   { n: '1/8" 2-flute flat end mill',       d: 3.175, f: 600,  p: 200, doc: 1,   rpm: "DeWalt dial 4–5" },
  v90:   { n: "90° V-bit",                        d: 12.7,  f: 900,  p: 200, doc: 1.5, rpm: "DeWalt dial 4–5" },
  e14:   { n: '1/4" 2-flute upcut flat end mill', d: 6.35,  f: 1100, p: 300, doc: 2,   so: 0.4, rpm: "DeWalt dial 3–4 (~20–22k RPM)" },
  surf:  { n: '1-3/8" surfacing bit',             d: 34.925, f: 1500, p: 400, doc: 1.5, so: 0.43, rpm: "DeWalt dial 1–2" },
  round: { n: '1/8" roundover bit (1/4" tip)',    d: 6.35,  tip: 6.35, rad: 3.175, f: 800, p: 250, rpm: "DeWalt dial 3–4" }
};
export const JOBS = [{ k: "e18", n: "Peg holes" }, { k: "v90", n: "Chamfer edges + engrave" }, { k: "e14", n: "Pockets, then cut out" }, { k: "round", n: "Roundover edges" }];
const R14 = TOOLS.e14.d / 2, TIP = TOOLS.round.tip / 2, RAD = TOOLS.round.rad;

/* ---------- geometry helpers ---------- */
export const area = P => { let a = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };
const ccw = P => (area(P) < 0 ? P.slice().reverse() : P);
export function rrect(x, y, w, h, r, n = 8) {
  r = Math.min(r, w / 2, h / 2); const P = [], arc = (cx, cy, a0) => { for (let i = 0; i <= n; i++) { const a = (a0 + 90 * i / n) * Math.PI / 180; P.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } };
  arc(x + w - r, y + r, 270); arc(x + w - r, y + h - r, 0); arc(x + r, y + h - r, 90); arc(x + r, y + r, 180); return P;
}
export const circle = (cx, cy, r, n = 48) => Array.from({ length: n }, (_, i) => [cx + r * Math.cos(i / n * 2 * Math.PI), cy + r * Math.sin(i / n * 2 * Math.PI)]);
const closed = P => [...P, P[0]];
// offset a simple polygon: d>0 grows it. Round joins on the outside of corners, mitres on the inside.
export function offsetPoly(P0, d) {
  const P = ccw(P0), n = P.length, out = [];
  const nrm = (a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1; return [dy / L, -dx / L]; };
  for (let i = 0; i < n; i++) {
    const a = P[(i - 1 + n) % n], b = P[i], c = P[(i + 1) % n], n1 = nrm(a, b), n2 = nrm(b, c);
    const cr = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    if (Math.abs(cr) < 1e-9 && n1[0] * n2[0] + n1[1] * n2[1] > 0) { out.push([b[0] + d * n1[0], b[1] + d * n1[1]]); continue; }
    if ((cr > 0) === (d > 0)) {         // round join
      let a1 = Math.atan2(n1[1], n1[0]), a2 = Math.atan2(n2[1], n2[0]), da = a2 - a1;
      while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
      const k = Math.max(1, Math.ceil(Math.abs(da) / (Math.PI / 12)));
      for (let j = 0; j <= k; j++) { const t = a1 + da * j / k; out.push([b[0] + Math.abs(d) * Math.cos(t) * Math.sign(d), b[1] + Math.abs(d) * Math.sin(t) * Math.sign(d)]); }
    } else {                             // mitre
      const p1 = [a[0] + d * n1[0], a[1] + d * n1[1]], p2 = [b[0] + d * n2[0], b[1] + d * n2[1]], e1 = [b[0] - a[0], b[1] - a[1]], e2 = [c[0] - b[0], c[1] - b[1]];
      const den = e1[0] * e2[1] - e1[1] * e2[0]; if (Math.abs(den) < 1e-9) { out.push([b[0] + d * n1[0], b[1] + d * n1[1]]); continue; }
      const t = ((p2[0] - p1[0]) * e2[1] - (p2[1] - p1[1]) * e2[0]) / den; out.push([p1[0] + e1[0] * t, p1[1] + e1[1] * t]);
    }
  }
  return cleanLoops(out);
}
function segX(a, b, c, d) {
  const r = [b[0] - a[0], b[1] - a[1]], q = [d[0] - c[0], d[1] - c[1]], den = r[0] * q[1] - r[1] * q[0]; if (Math.abs(den) < 1e-12) return null;
  const t = ((c[0] - a[0]) * q[1] - (c[1] - a[1]) * q[0]) / den, u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den;
  return t > 1e-9 && t < 1 - 1e-9 && u > 1e-9 && u < 1 - 1e-9 ? [a[0] + r[0] * t, a[1] + r[1] * t] : null;
}
// cut out the little inside-out loops an offset makes at tight inside corners
function cleanLoops(P) {
  for (let guard = 0; guard < 400; guard++) {
    const n = P.length; let hit = null;
    for (let i = 0; i < n && !hit; i++) for (let k = 2; k < n / 2 && !hit; k++) { const j = (i + k) % n, X = segX(P[i], P[(i + 1) % n], P[j], P[(j + 1) % n]); if (X) hit = [i, k, X]; }
    if (!hit) return P;
    const [i, k, X] = hit, nP = [X]; for (let t = 1; t <= n - k; t++) nP.push(P[(i + k + t) % n]); P = nP;
  }
  return P;
}
// shrink a CONVEX polygon by r (half-plane clipping)
function erodeConvex(P0, r) {
  const P = ccw(P0); let Q = P.slice();
  for (let i = 0; i < P.length && Q.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy); if (L < 1e-9) continue;
    const nx = -dy / L, ny = dx / L, side = p => (p[0] - a[0]) * nx + (p[1] - a[1]) * ny - r, R = [];
    for (let j = 0; j < Q.length; j++) { const p = Q[j], q = Q[(j + 1) % Q.length], sp = side(p), sq = side(q);
      if (sp >= 0) R.push(p); if ((sp >= 0) !== (sq >= 0)) { const t = sp / (sp - sq); R.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } }
    Q = R;
  }
  return Q.length >= 3 && Math.abs(area(Q)) > 0.05 ? Q : null;
}
function spanAt(Q, y) { let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < Q.length; i++) { const p = Q[i], q = Q[(i + 1) % Q.length]; if ((p[1] - y) * (q[1] - y) > 0 || p[1] === q[1]) continue; const x = p[0] + (q[0] - p[0]) * (y - p[1]) / (q[1] - p[1]); lo = Math.min(lo, x); hi = Math.max(hi, x); }
  return lo <= hi ? [lo, hi] : null; }
// any (non-convex) pocket, e.g. a coastline: raster rows split into spans, spans chained into zig-zags where they overlap, then a finishing contour
function spansAt(Q, y) { const xs = []; for (let i = 0; i < Q.length; i++) { const p = Q[i], q = Q[(i + 1) % Q.length]; if ((p[1] - y) * (q[1] - y) > 0 || p[1] === q[1]) continue; xs.push(p[0] + (q[0] - p[0]) * (y - p[1]) / (q[1] - p[1])); }
  xs.sort((a, b) => a - b); const o = []; for (let i = 0; i + 1 < xs.length; i += 2) if (xs[i + 1] - xs[i] > 0.05) o.push([xs[i], xs[i + 1]]); return o; }
export function pocketPathsFree(poly, tool = TOOLS.e14) {
  const r = tool.d / 2, Q = offsetPoly(poly, -r); if (!Q || Q.length < 3 || Math.abs(area(Q)) < 1) return null;
  const ys = Q.map(p => p[1]), y0 = Math.min(...ys), y1 = Math.max(...ys), step = tool.d * (tool.so || 0.4), chains = [];
  for (let y = y0 + 0.05; y < y1; y += step) { const used = new Set();
    for (const [a, b] of spansAt(Q, y)) {
      const c = chains.find(c => !used.has(c) && c.y < y && c.y > y - step * 1.5 && a < c.b - 0.5 && b > c.a + 0.5);
      if (c) { c.pts.push(...(c.flip ? [[b, y], [a, y]] : [[a, y], [b, y]])); c.flip = !c.flip; c.a = a; c.b = b; c.y = y; used.add(c); }
      else { const n = { pts: [[a, y], [b, y]], flip: true, a, b, y }; chains.push(n); used.add(n); } } }
  return [...chains.map(c => c.pts), closed(Q)];
}
// tool-centre paths that clear a convex pocket with a flat end mill
export function pocketPaths(poly, tool = TOOLS.e14) {
  const r = tool.d / 2, Q = erodeConvex(poly, r); if (!Q) return null;
  const ys = Q.map(p => p[1]), y0 = Math.min(...ys), y1 = Math.max(...ys), step = tool.d * (tool.so || 0.4), zz = []; let flip = false;
  for (let y = y0 + 0.01; y < y1; y += step) { const s = spanAt(Q, y); if (!s) continue; zz.push(...(flip ? [[s[1], y], [s[0], y]] : [[s[0], y], [s[1], y]])); flip = !flip; }
  return [zz.length ? zz : [Q[0]], closed(Q)];
}
const bbox = P => { const xs = P.map(p => p[0]), ys = P.map(p => p[1]); return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) }; };
const mir = half => [...half, ...half.slice().reverse().filter(p => p[0] > 1e-6).map(p => [-p[0], p[1]])];

/* ---------- flat chess pieces (half profiles in units of half the base width) ---------- */
const arcPts = (cx, cy, r, a0, a1, n = 10) => Array.from({ length: n + 1 }, (_, i) => { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
const BASE = [[1, 0], [1, 0.25], [0.75, 0.45], [0.45, 0.6]];
const PIECE = {
  P: mir([...BASE, [0.4, 1.25], ...arcPts(0, 1.75, 0.55, -50, 90)]),
  R: mir([...BASE.slice(0, 3), [0.66, 0.6], [0.66, 1.9], [0.85, 2.1], [0.85, 2.75], [0.3, 2.75], [0.3, 2.45], [0, 2.45]]),
  N: [[1, 0], [1, 0.25], [0.75, 0.45], [0.7, 0.9], [0.95, 1.5], [1.05, 2.05], [0.95, 2.35], [0.45, 2.45], [0.35, 2.85], [0.1, 2.6], [-0.3, 2.5], [-0.75, 2.0], [-0.85, 1.4], [-0.75, 0.9], [-0.75, 0.45], [-1, 0.25], [-1, 0]],
  B: mir([...BASE, [0.4, 1.7], [0.65, 1.85], [0.45, 2.0], [0.55, 2.3], [0.5, 2.6], [0.3, 2.85], [0, 3.0]]),
  Q: mir([...BASE, [0.42, 1.9], [0.7, 2.05], [0.5, 2.2], [0.85, 3.15], [0.55, 2.9], [0.3, 3.3], [0, 3.05]]),
  K: mir([...BASE, [0.42, 2.0], [0.72, 2.15], [0.5, 2.3], [0.62, 2.95], [0.2, 3.05], [0.2, 3.2], [0.45, 3.2], [0.45, 3.42], [0.2, 3.42], [0.2, 3.7], [0, 3.7]])
};
const PIECE_LINES = { B: [[0.12, 2.25], [0.38, 2.62]] };
export const PIECE_NAMES = { P: "Pawn", R: "Rook", N: "Knight", B: "Bishop", Q: "Queen", K: "King" };

/* ---------- the games ---------- */
export const GAMES = {
  crib:       { n: "Cribbage", sizes: { duo: { n: "Duo", d: '14×3¼"', tracks: 2, H: 83 }, trio: { n: "Trio", d: '14×4¼"', tracks: 3, H: 108 } }, def: "trio", pieces: [], fill: false, blurb: "The classic card-game scoreboard. 120 holes per player.", why: { duo: "Two players. Slim enough for a back pocket of a cooler.", trio: "Up to three players. The standard tournament layout." } },
  chess:      { n: "Chess & checkers", sizes: { travel: { n: "Travel", d: '13½"', sq: 38, b: 18 }, standard: { n: "Classic", d: '15½"', sq: 44, b: 22 }, grand: { n: "Grand", d: '17¾"', sq: 50, b: 25 } }, def: "standard", pieces: ["chess", "checkers"], fill: true, blurb: "One board, two games. Carved squares, flat modern pieces.", why: { travel: '1½" squares. Coffee-table and travel friendly.', standard: '1¾" squares. Fits most standard pieces too.', grand: '2" tournament-size squares. A statement piece.' } },
  backgammon: { n: "Backgammon", sizes: { travel: { n: "Travel", d: '12½×9"', pw: 22, m: 16 }, standard: { n: "Classic", d: '17×12¼"', pw: 30, m: 22 } }, def: "standard", pieces: ["bg"], fill: true, blurb: "Carved points and a center bar. The heirloom game.", why: { travel: "Packs into a weekend bag.", standard: "Full-size points that hold a stack of five." } },
  mancala:    { n: "Mancala", sizes: { travel: { n: "Travel", d: '14×4½"', cup: 32, pitch: 40, sw: 46, sh: 86, W: 360, H: 112 }, classic: { n: "Classic", d: '17½×5½"', cup: 40, pitch: 48, sw: 60, sh: 106, W: 441, H: 140 } }, def: "classic", pieces: [], fill: false, blurb: "Twelve cups, two stores, rounded rims. Easy to learn.", why: { travel: "Smaller cups, same game. Great for kids.", classic: "Deep cups that hold a big handful of stones." } },
  go:         { n: "Go", sizes: { g9: { n: "9×9", d: '10¼"', lines: 9, s: 25 }, g13: { n: "13×13", d: '13½"', lines: 13, s: 24 }, g19: { n: "19×19", d: '17¾"', lines: 19, s: 22 } }, def: "g13", pieces: [], fill: true, blurb: "A V-carved grid with star points. Quiet and timeless.", why: { g9: "Quick games and learning the rules.", g13: "Medium games in under an hour.", g19: "The full board the pros play on." } },
  tafl:       { n: "Tafl", sizes: { compact: { n: "Compact", d: '11"', c: 22 }, standard: { n: "Classic", d: '14"', c: 28 } }, def: "standard", pieces: ["tafl"], fill: true, blurb: "Viking chess: a king and his defenders against the raiders.", why: { compact: "Small and quick to set up.", standard: "Roomy squares, easy to grab pieces." } },
  morris:     { n: "Nine Men's Morris", sizes: { compact: { n: "Compact", d: '10"', side: 220, W: 250 }, standard: { n: "Classic", d: '12½"', side: 280, W: 320 } }, def: "standard", pieces: ["morris"], fill: true, blurb: "Roman strategy game. Three squares, eighteen pieces.", why: { compact: "A pocket-sized gift.", standard: "Comfortable to play across a table." } },
  solitaire:  { n: "Marble solitaire", sizes: { compact: { n: "Compact", d: '8" round', D: 203, s: 21, r: 5 }, standard: { n: "Classic", d: '10½" round', D: 267, s: 28, r: 5.5 } }, def: "standard", pieces: [], fill: false, rib: "New", blurb: "33 marbles, one player. Jump them all and leave one in the middle.", why: { compact: "Desk or coffee-table size. Uses 14 mm marbles.", standard: "Room for full 16 mm marbles and an engraved name." } },
  star:       { n: "Star checkers", sizes: { compact: { n: "Compact", d: '12½" round', D: 317, s: 20, r: 4.6 }, standard: { n: "Classic", d: '15" round', D: 381, s: 24, r: 5 } }, def: "standard", pieces: [], fill: false, rib: "New", blurb: "Six-point star, 121 seats, two to six players. A family-night favorite.", why: { compact: "Easy to shelf. Uses 14 mm marbles.", standard: "Big seats for 16 mm marbles. Everyone can reach." } }
};

// part skeleton
const part = (key, label, wood, W, H, T) => ({ key, label, wood, W: +W.toFixed(2), H: +H.toFixed(2), T, holes: [], holeDepth: 0, pockets: [], lines: [], dots: [], rims: [], outlines: [], pieces: [], textBox: null, textTop: null, cutTool: "e14" });
const addOutline = (p, poly, tabs) => p.outlines.push({ poly: ccw(poly), tabs });
const sideTabs = (W, H) => [[W / 2, -R14], [W / 2, H + R14], [-R14, H / 2], [W + R14, H / 2]];
const fillDepth = d => (d.fill && d.fill !== "none" ? 1.6 : 1.0);

function boardPart(d) {
  const G = GAMES[d.game], S = G.sizes[d.size], T = THICK[d.thick] || 19.05;
  let p;
  if (d.game === "crib") {
    const W = 356, H = S.H, pch = 4.8, gap = 3, L = 59 * pch + 11 * gap, x0 = (W - L) / 2 + 5, X = i => x0 + i * pch + Math.floor(i / 5) * gap;
    p = part("board", "Board", d.wood, W, H, T); p.holeDepth = Math.min(10, T - 3);
    for (let t = 0; t < S.tracks; t++) {
      const yo = H - 14 - t * 17, yi = yo - 6.5;
      for (let i = 0; i < 60; i++) p.holes.push([X(i), yo], [X(i), yi]);
      p.holes.push([x0 - pch - gap - pch, yo], [x0 - pch - gap, yo], [x0 - pch - gap, yi]);   // 2 start holes + finish hole
      [x0 - (pch + gap) / 2, (X(29) + X(30)) / 2, X(59) + 3.6].forEach(x => p.lines.push({ pts: [[x, yi - 3.2], [x, yo + 3.2]], depth: 0.7 }));
    }
    const bandTop = H - 14 - (S.tracks - 1) * 17 - 6.5 - 8;
    if (T >= 19) p.pockets.push({ poly: rrect(W - 84, 14, 64, Math.min(13, bandTop - 18), 6), depth: 6, label: "Peg trough" });
    p.textBox = { x: 22, y: 12, w: W - 120, h: Math.min(20, bandTop - 14) };
    addOutline(p, rrect(0, 0, W, H, 10), sideTabs(W, H));
  } else if (d.game === "chess") {
    const W = S.sq * 8 + S.b * 2; p = part("board", "Board", d.wood, W, W, T);
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) if ((i + j) % 2 === 0) p.pockets.push({ poly: rrect(S.b + i * S.sq, S.b + j * S.sq, S.sq, S.sq, 0.01, 1), depth: fillDepth(d), label: "Dark squares", fillable: true });
    const f = S.b - 7; p.lines.push({ pts: closed(rrect(f, f, W - 2 * f, W - 2 * f, 0.01, 1)), depth: 0.6 });
    p.textBox = { x: S.b, y: 2, w: W - 2 * S.b, h: f - 3 };
    addOutline(p, rrect(0, 0, W, W, 10), sideTabs(W, W));
  } else if (d.game === "backgammon") {
    const { pw, m } = S, W = 13 * pw + 2 * m, L = 3.8 * pw, g = 1.3 * pw, H = 2 * L + g + 2 * m; p = part("board", "Board", d.wood, W, H, T);
    for (let i = 0; i < 12; i++) { const x = m + pw * i + (i > 5 ? pw : 0);
      const bot = [[x, m], [x + pw, m], [x + pw / 2, m + L]], top = [[x, H - m], [x + pw / 2, H - m - L], [x + pw, H - m]];
      [[bot, i % 2 === 0], [top, i % 2 === 1]].forEach(([tri, dark]) => dark ? p.pockets.push({ poly: tri, depth: fillDepth(d), label: "Dark points", fillable: true }) : p.lines.push({ pts: closed(tri), depth: 0.5 }));
    }
    p.lines.push({ pts: closed(rrect(m, m, W - 2 * m, H - 2 * m, 0.01, 1)), depth: 0.6 });
    [m + 6 * pw, m + 7 * pw].forEach(x => p.lines.push({ pts: [[x, m], [x, H - m]], depth: 0.6 }));
    p.textBox = { x: m + 6, y: H / 2 - g * 0.32, w: 6 * pw - 12, h: g * 0.64 };
    addOutline(p, rrect(0, 0, W, H, 10), sideTabs(W, H));
  } else if (d.game === "mancala") {
    const { W, H, cup, pitch, sw, sh } = S, x0 = (W - 5 * pitch) / 2, cr = cup / 2, dy = cr + 5, depth = Math.max(6, +(T - 7.5).toFixed(1));
    p = part("board", "Board", d.wood, W, H, T);
    for (let i = 0; i < 6; i++) [H / 2 - dy, H / 2 + dy].forEach(y => { p.pockets.push({ poly: circle(x0 + i * pitch, y, cr), depth, label: "Cups" }); });
    [x0 - cr - 8 - sw, x0 + 5 * pitch + cr + 8].forEach(x => { const st = rrect(x, (H - sh) / 2, sw, sh, sw / 2 - 0.01, 10); p.pockets.push({ poly: st, depth, label: "Stores" }); });
    p.textBox = { x: x0 - cr, y: H / 2 + dy + cr + 3, w: 5 * pitch + cup, h: Math.min(13, H - (H / 2 + dy + cr) - 6) };
    addOutline(p, rrect(0, 0, W, H, 12), sideTabs(W, H));
  } else if (d.game === "go") {
    const n = S.lines, s = S.s, m = s * 1.2, W = (n - 1) * s + 2 * m; p = part("board", "Board", d.wood, W, W, T);
    for (let i = 0; i < n; i++) { p.lines.push({ pts: [[m + i * s, m], [m + i * s, W - m]], depth: 0.5 }); p.lines.push({ pts: [[m, m + i * s], [W - m, m + i * s]], depth: 0.5 }); }
    const stars = n === 9 ? [2, 6] : n === 13 ? [3, 9] : [3, 9, 15]; const pts = [];
    stars.forEach(a => stars.forEach(b => pts.push([a, b]))); if (n !== 19) pts.push([(n - 1) / 2, (n - 1) / 2]);
    pts.forEach(([a, b]) => p.dots.push({ x: m + a * s, y: m + b * s, depth: 1.4 }));
    p.textBox = { x: m, y: 3, w: W - 2 * m, h: m - 8 };
    addOutline(p, rrect(0, 0, W, W, 10), sideTabs(W, W));
  } else if (d.game === "tafl") {
    const c = S.c, m = c * 0.8, W = 11 * c + 2 * m; p = part("board", "Board", d.wood, W, W, T);
    for (let i = 0; i <= 11; i++) { p.lines.push({ pts: [[m + i * c, m], [m + i * c, W - m]], depth: 0.5 }); p.lines.push({ pts: [[m, m + i * c], [W - m, m + i * c]], depth: 0.5 }); }
    [[0, 0], [10, 0], [0, 10], [10, 10], [5, 5]].forEach(([i, j]) => p.pockets.push({ poly: rrect(m + i * c + 2, m + j * c + 2, c - 4, c - 4, 0.01, 1), depth: fillDepth(d), label: "Corner + throne squares", fillable: true }));
    p.textBox = { x: m, y: 2, w: W - 2 * m, h: m - 5 };
    addOutline(p, rrect(0, 0, W, W, 10), sideTabs(W, W));
  } else if (d.game === "morris") {
    const W = S.W, sides = [S.side, S.side * 0.68, S.side * 0.36]; p = part("board", "Board", d.wood, W, W, T); const c = W / 2;
    sides.forEach(sd => { p.lines.push({ pts: closed(rrect(c - sd / 2, c - sd / 2, sd, sd, 0.01, 1)), depth: 0.8 });
      [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => p.pockets.push({ poly: circle(c + a * sd / 2, c + b * sd / 2, 7, 24), depth: fillDepth(d) + 0.4, label: "Points", fillable: true })); });
    [[0, -1], [0, 1], [-1, 0], [1, 0]].forEach(([a, b]) => p.lines.push({ pts: [[c + a * sides[2] / 2, c + b * sides[2] / 2], [c + a * sides[0] / 2, c + b * sides[0] / 2]], depth: 0.8 }));
    p.textBox = { x: c - sides[2] * 0.4, y: c - 9, w: sides[2] * 0.8, h: 18 };
    addOutline(p, rrect(0, 0, W, W, 12), sideTabs(W, W));
  } else if (d.game === "solitaire" || d.game === "star") {   // marble boards: round, a seat for every marble, a channel at the rim for the captured ones
    const D = S.D, c = D / 2, seat = (x, y) => p.pockets.push({ poly: circle(x, y, S.r, 28), depth: 3.6, label: "Marble seats" }); p = part("board", "Board", d.wood, D, D, T); p.chamfer = 0.6;
    if (d.game === "solitaire") { for (let i = -3; i <= 3; i++) for (let k = -3; k <= 3; k++) if (Math.abs(i) < 2 || Math.abs(k) < 2) seat(c + i * S.s, c + k * S.s);
      p.lines.push({ pts: closed(circle(c, c, c - 14, 96)), depth: 3.4 }); p.textBox = { x: c - S.s * 1.7, y: c - S.s * 3 - S.r - 15, w: S.s * 3.4, h: 11 }; }
    else { const q = S.s * Math.sqrt(3) / 2; [1, 2, 3, 4, 13, 12, 11, 10, 9, 10, 11, 12, 13, 4, 3, 2, 1].forEach((n, r) => { for (let i = 0; i < n; i++) seat(c + (i - (n - 1) / 2) * S.s, c + (8 - r) * q); });
      const R = 8 * q + S.r + 6, tri = o => closed([0, 1, 2].map(k => [c + R * Math.sin(o + k * 2 * Math.PI / 3), c + R * Math.cos(o + k * 2 * Math.PI / 3)])); p.lines.push({ pts: tri(0), depth: 0.7 }, { pts: tri(Math.PI), depth: 0.7 }); p.textBox = null; }
    addOutline(p, circle(c, c, c, 120), sideTabs(D, D));
  }
  p.outlines.forEach(o => p.rims.push(closed(offsetPoly(o.poly, TIP))));
  return p;
}

// lay pieces out on a blank (shelf packing).
// items: [{poly, label, tabs:'base'|'side', lines?:[pts | {pts,depth}], dots?:[{x,y,depth}], pockets?:[{poly,depth,label}]}]
function packPart(key, label, wood, T, items, o = {}) {
  const maxW = o.maxW || 420, gap = o.gap || 12, tool = o.tool || "e14", r = TOOLS[tool].d / 2, rim = o.rim !== false;
  const p = part(key, label, wood, 0, 0, T); p.cutTool = tool; let x = gap / 2, y = gap / 2, rowH = 0, W = 0;
  for (const it of items) {
    const b = bbox(it.poly), w = b.x1 - b.x0, h = b.y1 - b.y0;
    if (x + w + gap / 2 > maxW) { x = gap / 2; y += rowH + gap; rowH = 0; }
    const dx = x - b.x0, dy = y - b.y0, mv = P => P.map(q => [q[0] + dx, q[1] + dy]), poly = mv(it.poly);
    const tabs = it.tabs === "base" ? [[x + w * 0.3, y - r], [x + w * 0.7, y - r]] : [[x - r, y + h / 2], [x + w + r, y + h / 2]];
    addOutline(p, poly, tabs); if (rim) p.rims.push(closed(offsetPoly(poly, TIP)));
    const lines = (it.lines || []).map(l => Array.isArray(l) ? { pts: mv(l), depth: 1.2 } : { pts: mv(l.pts), depth: l.depth });
    lines.forEach(l => p.lines.push(l));
    (it.dots || []).forEach(d => p.dots.push({ x: d.x + dx, y: d.y + dy, depth: d.depth }));
    (it.pockets || []).forEach(k => p.pockets.push({ ...k, poly: mv(k.poly) }));
    p.pieces.push({ label: it.label, poly, lines: lines.map(l => l.pts), pockets: (it.pockets || []).map(k => mv(k.poly)) });
    x += w + gap; rowH = Math.max(rowH, h); W = Math.max(W, x - gap / 2);
  }
  p.W = +(W + gap / 2).toFixed(2); p.H = +(y + rowH + gap / 2).toFixed(2); return p;
}
const disc = (dia, label, lines) => ({ poly: circle(0, 0, dia / 2, 40), label, tabs: "side", lines });
function chessSet(u, color) {
  const order = ["R", "N", "B", "Q", "K", "B", "N", "R", "P", "P", "P", "P", "P", "P", "P", "P"];
  return order.map(k => ({ poly: PIECE[k].map(([x, y]) => [x * u, y * u]), label: (color === "light" ? "White " : "Black ") + PIECE_NAMES[k], tabs: "base", lines: (PIECE_LINES[k] ? [PIECE_LINES[k].map(([x, y]) => [x * u, y * u])] : []) }));
}
export const PIECE_SETS = {
  chess:    { n: "Flat chess set", sub: "32 pieces", games: ["chess"], T: "0.75" },
  checkers: { n: "Checkers", sub: "24 pieces", games: ["chess"], T: "0.5" },
  bg:       { n: "Backgammon checkers", sub: "30 pieces", games: ["backgammon"], T: "0.5" },
  tafl:     { n: "Tafl pieces", sub: "24 raiders, 12 defenders, 1 king", games: ["tafl"], T: "0.5" },
  morris:   { n: "Morris pieces", sub: "9 + 9", games: ["morris"], T: "0.5" }
};
function pieceParts(d) {
  const G = GAMES[d.game], S = G.sizes[d.size], out = [], lw = d.lightWood || "maple", dw = d.darkWood || "walnut";
  for (const k of (d.pieces || []).filter(k => G.pieces.includes(k))) {
    const T = THICK[PIECE_SETS[k].T], mk = (color, items) => out.push(packPart(k + "-" + color, PIECE_SETS[k].n + " · " + (color === "light" ? "light" : "dark"), color === "light" ? lw : dw, T, items));
    if (k === "chess") ["light", "dark"].forEach(c => mk(c, chessSet(S.sq * 0.31, c)));
    if (k === "checkers") ["light", "dark"].forEach(c => mk(c, Array.from({ length: 12 }, () => disc(S.sq * 0.7, "Checker"))));
    if (k === "bg") ["light", "dark"].forEach(c => mk(c, Array.from({ length: 15 }, () => disc(S.pw * 0.9, "Checker"))));
    if (k === "morris") ["light", "dark"].forEach(c => mk(c, Array.from({ length: 9 }, () => disc(S.side * 0.085, "Piece"))));
    if (k === "tafl") {
      const dd = S.c * 0.78, kd = S.c * 0.88, kr = kd * 0.28;
      mk("light", [disc(kd, "King", [[[-kr, 0], [kr, 0]], [[0, -kr], [0, kr]]]), ...Array.from({ length: 12 }, () => disc(dd, "Defender"))]);
      mk("dark", Array.from({ length: 24 }, () => disc(dd, "Raider")));
    }
  }
  return out;
}
// text strokes are made in the browser (font → V-carve centre lines) and passed in, already in board mm
export function plan(d, textStrokes = []) {
  const M = MODERN[d.game]; let board, parts, sceneFn = null, noBox = false;
  if (M) { const m = M(d); board = m.board || null; parts = m.parts || []; sceneFn = m.scene || null; noBox = !!m.noBox; }
  else { board = boardPart(d); parts = pieceParts(d); }
  if (board) { board.text = (textStrokes || []).filter(s => Array.isArray(s) && s.length > 1).slice(0, 4000); parts = [board, ...parts]; }
  return { game: d.game, parts, board, scene: sceneFn ? sceneFn(board) : null, noBox };
}

/* ---------- G-code ---------- */
const gf = v => String(Math.round(v * 1000) / 1000);
export class Job {
  constructor(tk, title, P) { this.t = TOOLS[tk]; this.T = P.T; this.safe = P.T + 5; this.L = [`( Handgrain · ${title} )`, `( Tool: ${this.t.n} · router speed: ${this.t.rpm} )`, "( Z zero = SPOILBOARD surface · XY zero = front-left corner of the part )", `( Board ${gf(P.W)} x ${gf(P.H)} mm · stock ${gf(P.T)} mm )`, "G21 G90 G17", "M3 S18000", `G0 Z${gf(this.safe)}`]; this.z = this.safe; this.x = 0; this.y = 0; this.dist = 0; this.n = 0; }
  Z(z, rapid) { if (this.z === z) return; this.L.push(rapid ? `G0 Z${gf(z)}` : `G1 Z${gf(z)} F${this.t.p}`); this.dist += rapid ? Math.abs(this.z - z) * 0.08 : Math.abs(this.z - z) * (this.t.f / this.t.p); this.z = z; }
  go(x, y) { this.L.push(`G0 X${gf(x)} Y${gf(y)}`); this.x = x; this.y = y; }
  cut(x, y, z) { let s = `G1 X${gf(x)} Y${gf(y)}`; if (z != null && z !== this.z) { s += ` Z${gf(z)}`; this.z = z; } this.L.push(s + ` F${this.t.f}`); this.dist += Math.hypot(x - this.x, y - this.y); this.x = x; this.y = y; this.n++; }
  path(pts, z) { this.Z(this.T + 1, true); this.go(pts[0][0], pts[0][1]); this.Z(z, false); for (const q of pts.slice(1)) this.cut(q[0], q[1], q[2] != null ? +q[2].toFixed(3) : undefined); }
  end() { this.L.push(`G0 Z${gf(this.safe)}`, "M5", "G0 X0 Y0", "M2"); return { code: this.L.join("\n"), min: Math.max(1, Math.round(this.dist / this.t.f + this.L.length * 0.003)), lines: this.L.length, skip: this.n === 0 && !this.plunges }; }
}
const dense = (P, step = 2) => { const out = []; for (let i = 0; i < P.length - 1; i++) { const a = P[i], b = P[i + 1], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step)); for (let k = 0; k < n; k++) out.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); } out.push(P[P.length - 1]); return out; };

function cutOut(j, P) {
  const T = P.T, t = j.t, r = t.d / 2, small = t.d < 4;
  const tabW = P.key === "board" ? 10 + t.d : (small ? 2.5 : 5) + t.d, tabTop = Math.min(3, T * 0.25), bottom = -0.3;
  for (const o of P.outlines) {
    const path = dense(closed(offsetPoly(o.poly, r))), inTab = q => o.tabs.some(c => Math.hypot(q[0] - c[0], q[1] - c[1]) < tabW / 2);
    j.Z(T + 1, true); j.go(path[0][0], path[0][1]); let lv = 0;
    while (T - lv > bottom + 1e-6) { lv = Math.min(T - bottom, lv + t.doc); const z = T - lv; j.Z(inTab(path[0]) ? Math.max(z, tabTop) : z, false); for (const q of path.slice(1)) j.cut(q[0], q[1], inTab(q) ? Math.max(z, tabTop) : z); }
  }
  if (P.outlines.length) j.L.push(`( ${P.outlines.length} part${P.outlines.length > 1 ? "s" : ""} held by tabs ${gf(tabW - t.d)} mm wide x ${gf(tabTop)} mm tall: break out and sand flush )`);
  if (small && P.outlines.length) j.L.push(`( cut-through with the 1/8" bit: use one with at least 1/2" (13 mm) cutting length )`);
}
export function jobsFor(P, title = "") {
  const out = {};
  { const j = new Job("e18", `${title} · Peg holes (1/8")`, P), T = P.T;          // peck drill
    for (const [x, y] of P.holes) { j.Z(T + 1, true); j.go(x, y); let prev = T; for (let z = T - 3; ; z -= 3) { z = Math.max(z, T - P.holeDepth); if (prev < T) j.Z(prev + 0.5, true); j.Z(z, false); j.Z(T + 0.5, true); prev = z; if (z <= T - P.holeDepth) break; } j.plunges = (j.plunges || 0) + 1; }
    if (P.holes.length) j.L.push(`( ${P.holes.length} holes, ${gf(P.holeDepth)} mm deep, pecked 3 mm at a time )`);
    for (const pk of P.pockets.filter(k => k.tool === "e18")) { const paths = pk.free ? pocketPathsFree(pk.poly, j.t) : pocketPaths(pk.poly, j.t); if (!paths) continue; let lv = 0; while (lv < pk.depth - 1e-6) { lv = Math.min(pk.depth, lv + j.t.doc); for (const pp of paths) j.path(pp, T - lv); } }   // small pockets the 1/4" bit can't reach into
    if (P.cutTool === "e18") cutOut(j, P); out.e18 = j.end(); }
  { const j = new Job("v90", `${title} · Chamfer edges, engrave lines + text (90° V-bit)`, P), T = P.T;
    // Edge breaks first, on solid wood: trace every pocket / well / hole edge before it is cut. The pocket later removes the inner
    // half of the V, leaving an even 45° chamfer on the rim, so sanding is quick and even and no big bit ever touches a thin wall.
    const CH = P.chamfer ?? 1.0; let nCh = 0;
    if (CH > 0) for (const pk of [...(P.hogs || []), ...P.pockets]) { if (pk.depth < 2 || pk.noChamfer) continue; const loop = closed(pk.poly); j.path(loop, T - CH); nCh++; }
    if (nCh) j.L.push(`( ${nCh} edge chamfers, ${gf(CH)} mm deep = ${gf(2 * CH)} mm wide, cut before the pockets so every rim gets the same bevel )`);
    for (const l of P.lines) j.path(l.pts, (l.top ?? T) - l.depth);
    for (const dt of P.dots) { j.Z(T + 1, true); j.go(dt.x, dt.y); j.Z(T - dt.depth, false); j.plunges = (j.plunges || 0) + 1; }
    const TT = P.textTop ?? T; for (const s of P.text || []) j.path(s.map(q => [q[0], q[1], TT - Math.min(1.6, Math.max(0.2, q[2] || 0.5))]), TT - Math.min(1.6, Math.max(0.2, s[0][2] || 0.5)));
    out.v90 = j.end(); }
  { const j = new Job("e14", `${title} · Pockets, then cut out with tabs`, P), T = P.T, t = j.t, warn = [];
    for (const pk of P.pockets) { if (pk.tool === "e18") continue; const paths = pk.free ? pocketPathsFree(pk.poly, t) : pocketPaths(pk.poly, t); if (!paths) { warn.push(pk.label + " too small for 1/4\""); continue; }
      let lv = 0; while (lv < pk.depth - 1e-6) { lv = Math.min(pk.depth, lv + t.doc); for (const pp of paths) j.path(pp, T - lv); } }
    for (const g of P.grooves || []) { let lv = 0; while (lv < g.depth - 1e-6) { lv = Math.min(g.depth, lv + t.doc); j.path(g.pts, T - lv); } }
    if (P.cutTool !== "e18") cutOut(j, P);
    out.e14 = { ...j.end(), warn }; }
  { const j = new Job("round", `${title} · Roundover outer edge (2 light passes, tabs still holding)`, P), T = P.T;
    for (const r of P.rims) { j.path(r, T - RAD * 0.5); j.path(r, T - RAD); }   // two light passes: half depth, then full, so the bit never bites hard
    if (P.rims.length) j.L.push("( outer edge only, two light passes; tabs still hold the part. Inner edges were chamfered with the V-bit before they were cut )");
    out.round = j.end(); }
  return out;
}
export { tabsOn, closed, dense };
export const partMinutes = J => Object.values(J).reduce((a, j) => a + (j.skip ? 0 : j.min), 0);

/* =====================================================================================
   MODERN GAME NIGHT: meeples, island hex set, hex terrain tiles, word game, dice tray, caddy
   ===================================================================================== */
const S3 = Math.sqrt(3);
export const WOOD_NAMES = { maple: "Maple", oak: "White oak", cherry: "Cherry", walnut: "Walnut", spalted: "Spalted maple", purple: "Purpleheart", shedua: "Shedua", burl: "Burl" };
// single-stroke font on a 4×6 grid, so letters and numbers V-carve as clean lines
const FONT = {
  "0": "0,1 0,5 1,6 3,6 4,5 4,1 3,0 1,0 0,1", "1": "1,5 2,6 2,0|1,0 3,0", "2": "0,5 1,6 3,6 4,5 4,4 0,0 4,0", "3": "0,5 1,6 3,6 4,5 4,4 3,3 1,3|3,3 4,2 4,1 3,0 1,0 0,1",
  "4": "3,0 3,6 0,2 4,2", "5": "4,6 0,6 0,3 3,3 4,2 4,1 3,0 0,0", "6": "4,5 3,6 1,6 0,5 0,1 1,0 3,0 4,1 4,2 3,3 0,3", "7": "0,6 4,6 1,0",
  "8": "1,3 0,4 0,5 1,6 3,6 4,5 4,4 3,3 1,3 0,2 0,1 1,0 3,0 4,1 4,2 3,3", "9": "0,1 1,0 3,0 4,1 4,5 3,6 1,6 0,5 0,4 1,3 4,3",
  A: "0,0 2,6 4,0|1,2 3,2", B: "0,0 0,6 3,6 4,5 4,4 3,3 0,3|3,3 4,2 4,1 3,0 0,0", C: "4,5 3,6 1,6 0,5 0,1 1,0 3,0 4,1", D: "0,0 0,6 2,6 4,4 4,2 2,0 0,0",
  E: "4,6 0,6 0,0 4,0|0,3 3,3", F: "4,6 0,6 0,0|0,3 3,3", G: "4,5 3,6 1,6 0,5 0,1 1,0 3,0 4,1 4,3 2,3", H: "0,0 0,6|4,0 4,6|0,3 4,3", I: "1,6 3,6|2,6 2,0|1,0 3,0",
  J: "4,6 4,1 3,0 1,0 0,1", K: "0,0 0,6|4,6 0,2|1,3 4,0", L: "0,6 0,0 4,0", M: "0,0 0,6 2,3 4,6 4,0", N: "0,0 0,6 4,0 4,6", O: "0,1 0,5 1,6 3,6 4,5 4,1 3,0 1,0 0,1",
  P: "0,0 0,6 3,6 4,5 4,4 3,3 0,3", Q: "0,1 0,5 1,6 3,6 4,5 4,1 3,0 1,0 0,1|2,2 4,0", R: "0,0 0,6 3,6 4,5 4,4 3,3 0,3|2,3 4,0",
  S: "4,5 3,6 1,6 0,5 0,4 1,3 3,3 4,2 4,1 3,0 1,0 0,1", T: "0,6 4,6|2,6 2,0", U: "0,6 0,1 1,0 3,0 4,1 4,6", V: "0,6 2,0 4,6", W: "0,6 1,0 2,3 3,0 4,6",
  X: "0,0 4,6|0,6 4,0", Y: "0,6 2,3 4,6|2,3 2,0", Z: "0,6 4,6 0,0 4,0",
  "+": "1,3 3,3|2,2 2,4", ".": "1.8,0 2.2,0", ",": "2.2,0.4 1.6,-0.8", "'": "2,6 2,4.6", "-": "1,3 3,3", "/": "0.5,0 3.5,6", ":": "1.8,1 2.2,1|1.8,4.6 2.2,4.6",
  "°": "1.3,6 2.7,6 2.7,4.6 1.3,4.6 1.3,6", "·": "1.8,3 2.2,3", "#": "1.2,0 1.8,6|2.6,0 3.2,6|0.3,2 3.9,2|0.5,4 4.1,4", "!": "2,6 2,1.8|1.8,0 2.2,0",
  "&": "4,0 1,4 1,5 1.8,6 2.6,5.2 2.6,4.2 0,1.4 0.6,0.3 1.6,0 2.6,0.6 4,2.2"
};
export function strokeText(str, cx, cy, h, depth = 0.5) {
  const w = h * 4 / 6, adv = w * 1.45, ch = [...String(str).toUpperCase()], tot = ch.length * adv - (adv - w), out = [];
  let x = cx - tot / 2;
  for (const c of ch) { const g = FONT[c]; if (g) g.split("|").forEach(sg => out.push({ pts: sg.split(" ").map(q => { const [a, b] = q.split(",").map(Number); return [x + a * w / 4, cy - h / 2 + b * h / 6]; }), depth })); x += adv; }
  return out;
}
const hexPoly = (cx, cy, F) => { const R = F / S3; return Array.from({ length: 6 }, (_, k) => { const a = (90 + 60 * k) * Math.PI / 180; return [cx + R * Math.cos(a), cy + R * Math.sin(a)]; }); };
const hexFlat = (cx, cy, F) => { const R = F / S3; return Array.from({ length: 6 }, (_, k) => { const a = (60 * k) * Math.PI / 180; return [cx + R * Math.cos(a), cy + R * Math.sin(a)]; }); };
function hull(pts) {
  const P = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], up = [];
  for (const p of P) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
  for (const p of P.slice().reverse()) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}
function tabsOn(poly, n, r = R14) {
  const P = closed(offsetPoly(poly, r)), L = [0]; for (let i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  return Array.from({ length: n }, (_, k) => { const s = L[L.length - 1] * (k + 0.5) / n; let i = 1; while (L[i] < s) i++; const t = (s - L[i - 1]) / (L[i] - L[i - 1] || 1); return [P[i - 1][0] + (P[i][0] - P[i - 1][0]) * t, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * t]; });
}
const shift = (P, dx, dy) => P.map(q => [q[0] + dx, q[1] + dy]);
function shiftPart(p, dx, dy) {
  p.outlines.forEach(o => { o.poly = shift(o.poly, dx, dy); o.tabs = shift(o.tabs, dx, dy); });
  p.pockets.forEach(k => k.poly = shift(k.poly, dx, dy)); p.lines.forEach(l => l.pts = shift(l.pts, dx, dy)); p.rims = p.rims.map(r => shift(r, dx, dy));
  p.dots.forEach(d => { d.x += dx; d.y += dy; }); if (p.textBox) { p.textBox.x += dx; p.textBox.y += dy; }
}

export const TERRAIN = {
  forest: { n: "Forest", wood: "walnut" }, fields: { n: "Fields", wood: "oak" }, pasture: { n: "Pasture", wood: "spalted" },
  hills: { n: "Hills", wood: "cherry" }, mountains: { n: "Mountains", wood: "purple" }, desert: { n: "Desert", wood: "maple" }, water: { n: "Water", wood: "shedua" }
};
function icon(type, cx, cy, s) {
  const L = a => a.map(([x, y]) => [cx + x * s, cy + y * s]), arc = (ox, oy, r, sy = 1) => L(Array.from({ length: 13 }, (_, i) => [ox + r * Math.cos(Math.PI * i / 12), oy + r * Math.sin(Math.PI * i / 12) * sy]));
  if (type === "forest") return [-0.26, 0, 0.26].flatMap((ox, i) => { const oy = i === 1 ? 0.08 : 0, t = 0.22; return [L([[ox - t / 2, oy], [ox, oy + t * 1.3], [ox + t / 2, oy], [ox - t / 2, oy]]), L([[ox, oy], [ox, oy - 0.08]])]; });
  if (type === "fields") return [-0.18, 0, 0.18].flatMap(ox => [L([[ox, -0.22], [ox, 0.24]]), ...[0, 1, 2].map(k => L([[ox - 0.06, -0.04 + k * 0.1], [ox, 0.02 + k * 0.1], [ox + 0.06, -0.04 + k * 0.1]]))]);
  if (type === "pasture") return [arc(-0.13, -0.12, 0.16, 0.8), arc(0.14, -0.12, 0.2, 0.8), L([[-0.3, -0.12], [0.36, -0.12]])];
  if (type === "hills") { const ys = [-0.2, -0.04, 0.12, 0.28], out = ys.map(y => L([[-0.26, y], [0.26, y]]));
    for (let k = 0; k < 3; k++) (k % 2 ? [-0.13, 0.13] : [0]).forEach(x => out.push(L([[x, ys[k]], [x, ys[k + 1]]]))); return out; }
  if (type === "mountains") return [L([[-0.32, -0.2], [-0.12, 0.2], [0, 0.02], [0.14, 0.26], [0.34, -0.2]]), L([[0.06, 0.14], [0.14, 0.26], [0.22, 0.14]])];
  if (type === "desert") return [L(closed(Array.from({ length: 16 }, (_, i) => [0.11 * Math.cos(i * Math.PI / 8), 0.11 * Math.sin(i * Math.PI / 8)]))),
    ...Array.from({ length: 8 }, (_, i) => { const a = i * Math.PI / 4; return L([[0.17 * Math.cos(a), 0.17 * Math.sin(a)], [0.25 * Math.cos(a), 0.25 * Math.sin(a)]]); })];
  if (type === "water") return [-0.14, 0.02, 0.18].map(y => L(Array.from({ length: 13 }, (_, i) => [-0.28 + i * 0.56 / 12, y + 0.04 * Math.sin(i * Math.PI / 3)])));
  return [];
}
const HEX_F = 76;
const hexTile = (type, F = HEX_F, label) => ({ poly: hexPoly(0, 0, F), label: label || TERRAIN[type].n, tabs: "side", lines: icon(type, 0, F * 0.2, F * 0.42).map(pts => ({ pts, depth: 0.7 })) });
function token(n, D = 30) {
  const pips = 6 - Math.abs(7 - n), big = n === 6 || n === 8;
  return { poly: circle(0, 0, D / 2, 40), label: "Token", tabs: "side", lines: strokeText(String(n), 0, 2.5, 9, big ? 0.85 : 0.55),
    dots: Array.from({ length: pips }, (_, i) => ({ x: (i - (pips - 1) / 2) * 2.6, y: -7.5, depth: 0.5 })) };
}
// one tile per wood: group a list of terrain types into blanks
function terrainParts(types, F = HEX_F) {
  const by = {}; types.forEach(t => (by[t] = by[t] || []).push(hexTile(t, F)));
  return Object.entries(by).map(([t, items]) => packPart("hex-" + t, TERRAIN[t].n + " tiles · " + items.length, TERRAIN[t].wood, PIECE_T, items));
}
const ISLAND_T = ["mountains", "pasture", "forest", "fields", "hills", "pasture", "hills", "fields", "forest", "desert", "forest", "mountains", "forest", "mountains", "fields", "pasture", "hills", "fields", "pasture"];
const ISLAND_N = [10, 2, 9, 12, 6, 4, 10, 9, 11, 3, 8, 8, 3, 4, 5, 5, 6, 11];
function islandCells(P) { const R = P / S3, out = []; for (let r = -2; r <= 2; r++) { const n = 5 - Math.abs(r); for (let i = 0; i < n; i++) out.push([(i - (n - 1) / 2) * P, -r * 1.5 * R]); } return out; }
const placed = (it, x, y, wood) => ({ poly: shift(it.poly, x, y), wood, lines: (it.lines || []).map(l => ({ pts: shift(l.pts, x, y), depth: l.depth })), dots: (it.dots || []).map(d => ({ x: d.x + x, y: d.y + y, depth: d.depth })) });
function sceneBase(W, H, T = 19.05) { const p = part("scene", "", "maple", W, H, T); return p; }

const MEEPLE_HALF = [...arcPts(0, 17.5, 4.5, 90, -38, 8), [2.6, 13.1], [6, 13.3], [9.4, 12.7], [10.9, 11.6], [11.2, 10.3], [10.4, 9.3], [6.6, 9.4], [5.6, 8.4], [7.4, 3.2], [8.9, 1], [8.6, 0], [3.8, 0], [3, 0.4], [1.7, 5.6], [0, 6.2]];
const meeplePoly = (s = 1) => mir(MEEPLE_HALF).map(([x, y]) => [x * s, y * s]);
const okWood = w => WOOD_NAMES[w] ? w : null;

const MODERN = {
  meeple(d) {
    const n = { six: 6, eight: 8, twelve: 12 }[d.size] || 8, cols = [...new Set((d.colors || []).map(okWood).filter(Boolean))].slice(0, 6);
    const C = cols.length ? cols : ["maple", "walnut"];
    const parts = C.map(c => packPart("meeple-" + c, "Meeples · " + WOOD_NAMES[c], c, PIECE_T, Array.from({ length: n }, () => ({ poly: meeplePoly(), label: "Meeple", tabs: "base" })), { tool: "e18", gap: 8, rim: false }));
    const k = Math.max(6, C.length * 2), sp = 30, base = sceneBase(k * sp, 30);
    return { parts, noBox: true, scene: () => ({ ...base, overlay: Array.from({ length: k }, (_, i) => placed({ poly: meeplePoly(1.15) }, 4 + i * sp + 9, 3, C[i % C.length])) }) };
  },
  island(d) {
    const parts = [...terrainParts(ISLAND_T), packPart("tokens", "Number tokens · 18", "maple", PIECE_T, ISLAND_N.map(n => token(n)), { rim: false, gap: 10 })];
    const P = HEX_F + 2, cells = islandCells(P); let board = null, ox = 0, oy = 0, base;
    if (d.size === "framed") {
      const T = THICK[d.thick] || 19.05, verts = cells.flatMap(([x, y]) => hexPoly(x, y, HEX_F + 1.2)), out = offsetPoly(hull(verts), 24), b = bbox(out);
      board = part("board", "Frame", d.wood, b.x1 - b.x0, b.y1 - b.y0, T);
      cells.forEach(([x, y]) => board.pockets.push({ poly: hexPoly(x, y, HEX_F + 1.2), depth: 6, label: "Tile seats" }));
      board.outlines.push({ poly: ccw(out), tabs: tabsOn(out, 4) });
      board.rims.push(closed(offsetPoly(out, TIP)));
      const ymin = Math.min(...verts.map(v => v[1]));
      board.textBox = { x: -95, y: b.y0 + 6, w: 190, h: Math.max(8, ymin - b.y0 - 12) };
      ox = -b.x0; oy = -b.y0; shiftPart(board, ox, oy); base = board;
    }
    return { board, parts, noBox: true, scene: bd => {
      const sc = bd ? { ...bd } : sceneBase(5 * P + 20, 8 * P / S3 + 20); if (!bd) { ox = sc.W / 2; oy = sc.H / 2; }
      const ov = []; let ni = 0;
      cells.forEach(([x, y], i) => { const t = ISLAND_T[i]; ov.push(placed(hexTile(t), x + ox, y + oy, TERRAIN[t].wood)); });
      cells.forEach(([x, y], i) => { if (ISLAND_T[i] !== "desert") ov.push(placed(token(ISLAND_N[ni++]), x + ox, y + oy - 6, "maple")); });
      return { ...sc, overlay: ov };
    } };
  },
  hexmap(d) {
    const n = { p12: 12, p24: 24, p36: 36 }[d.size] || 24, kinds = ["forest", "fields", "pasture", "hills", "mountains", "water"], types = Array.from({ length: n }, (_, i) => kinds[i % 6]);
    const P = HEX_F + 2, cells = islandCells(P).slice(0, Math.min(19, n)), mix = [3, 0, 4, 1, 5, 2, 0, 3, 1, 4, 2, 5, 3, 1, 0, 5, 4, 2, 0];
    return { parts: terrainParts(types), noBox: true, scene: () => { const sc = sceneBase(5 * P + 20, 8 * P / S3 + 20);
      return { ...sc, overlay: cells.map(([x, y], i) => { const t = kinds[mix[i] % 6]; return placed(hexTile(t), x + sc.W / 2, y + sc.H / 2, TERRAIN[t].wood); }) }; } };
  },
  words(d) {
    const lw = okWood(d.lightWood) || "maple", rw = okWood(d.darkWood) || "walnut", parts = []; let board = null;
    const TILE = 21, DIST = "A9B2C2D4E12F2G3H2I9J1K1L4M2N6O8P2Q1R6S4T6U4V2W2X1Y2Z1_2", VAL = { A: 1, B: 3, C: 3, D: 2, E: 1, F: 4, G: 2, H: 4, I: 1, J: 8, K: 5, L: 1, M: 3, N: 1, O: 1, P: 3, Q: 10, R: 1, S: 1, T: 1, U: 1, V: 4, W: 4, X: 8, Y: 4, Z: 10, _: 0 };
    const tile = L => ({ poly: rrect(-TILE / 2, -TILE / 2, TILE, TILE, 2.5), label: "Letter tile", tabs: "side",
      lines: L === "_" ? [] : [...strokeText(L, -1.2, 1.2, 10, 0.5), ...(VAL[L] ? strokeText(String(VAL[L]), 6.2, -6.6, 3.6, 0.3) : [])] });
    const rack = () => ({ poly: rrect(0, 0, 200, 30, 6), label: "Tile rack", tabs: "side", pockets: [{ poly: rrect(8, 10, 184, 10.6, 1, 1), depth: 9, label: "Tile slot" }] });
    if (d.size !== "racks") {
      const sq = 24, b = 22, W = sq * 15 + 2 * b, T = THICK[d.thick] || 19.05; board = part("board", "Board", d.wood, W, W, T);
      const tw = [[0, 0], [0, 7], [0, 14], [7, 0], [7, 14], [14, 0], [14, 7], [14, 14]], dw = [], tl = [[1, 5], [1, 9], [5, 1], [5, 5], [5, 9], [5, 13], [9, 1], [9, 5], [9, 9], [9, 13], [13, 5], [13, 9]];
      for (let k = 1; k <= 4; k++) dw.push([k, k], [k, 14 - k], [14 - k, k], [14 - k, 14 - k]);
      const dl = [[0, 3], [0, 11], [2, 6], [2, 8], [3, 0], [3, 7], [3, 14], [6, 2], [6, 6], [6, 8], [6, 12], [7, 3], [7, 11], [8, 2], [8, 6], [8, 8], [8, 12], [11, 0], [11, 7], [11, 14], [12, 6], [12, 8], [14, 3], [14, 11]];
      const c = (i, j) => [b + i * sq + sq / 2, b + j * sq + sq / 2], fp = (poly, label) => board.pockets.push({ poly, depth: d.fill && d.fill !== "none" ? 1.6 : 1.0, label, fillable: true });
      tw.forEach(([i, j]) => { const [x, y] = c(i, j); fp(rrect(x - sq / 2 + 2, y - sq / 2 + 2, sq - 4, sq - 4, 0.01, 1), "Triple word"); });
      dw.forEach(([i, j]) => { const [x, y] = c(i, j); fp(circle(x, y, 9, 32), "Double word"); });
      tl.forEach(([i, j]) => { const [x, y] = c(i, j); fp([[x, y - 10], [x + 10, y], [x, y + 10], [x - 10, y]], "Triple letter"); });
      dl.forEach(([i, j]) => { const [x, y] = c(i, j); fp(circle(x, y, 6, 24), "Double letter"); });
      for (let k = 0; k <= 15; k++) { board.lines.push({ pts: [[b + k * sq, b], [b + k * sq, W - b]], depth: 0.45 }); board.lines.push({ pts: [[b, b + k * sq], [W - b, b + k * sq]], depth: 0.45 }); }
      const [sx, sy] = c(7, 7); board.lines.push({ pts: closed(Array.from({ length: 10 }, (_, k) => { const a = Math.PI / 2 + k * Math.PI / 5, r = k % 2 ? 3.6 : 8.5; return [sx + r * Math.cos(a), sy + r * Math.sin(a)]; })), depth: 0.7 });
      board.textBox = { x: b, y: 3, w: W - 2 * b, h: b - 8 };
      addOutline(board, rrect(0, 0, W, W, 10), sideTabs(W, W)); board.rims.push(closed(offsetPoly(board.outlines[0].poly, TIP)));
    }
    if (d.size === "full") {
      const letters = []; DIST.match(/[A-Z_]\d+/g).forEach(m => { for (let k = 0; k < +m.slice(1); k++) letters.push(m[0]); });
      parts.push(packPart("tiles", "Letter tiles · 100", lw, PIECE_T, letters.map(tile), { rim: false }));
    }
    if (d.size !== "board") parts.push(packPart("racks", "Tile racks · 4", d.size === "racks" ? (okWood(d.wood) || "walnut") : rw, 19.05, [rack(), rack(), rack(), rack()]));
    return { board, parts, noBox: d.size !== "full", scene: bd => bd ? { ...bd, overlay: [..."HANDGRAIN"].map((L, i) => placed(tile(L), 22 + (3 + i) * 24 + 12, 22 + 7 * 24 + 12, lw)) } : null };
  },
  dice(d) {
    const T = THICK[d.thick] || 19.05, depth = +(T - 5).toFixed(2), rim = 18; let out, pk, W, H;
    if (d.size === "round") { W = H = 203; out = circle(W / 2, H / 2, W / 2, 96); pk = circle(W / 2, H / 2, W / 2 - rim, 96); }
    else if (d.size === "hex") { const F = 216; W = 2 * F / S3; H = F; out = hexFlat(W / 2, H / 2, F); pk = hexFlat(W / 2, H / 2, F - 2 * rim); }
    else { W = 254; H = 178; out = rrect(0, 0, W, H, 16); pk = rrect(rim, rim, W - 2 * rim, H - 2 * rim, 10); }
    const board = part("board", "Dice tray", d.wood, W, H, T);
    board.pockets.push({ poly: pk, depth, label: "Rolling floor" }); addOutline(board, out, tabsOn(out, 4));
    board.rims.push(closed(offsetPoly(ccw(out), TIP)), closed(offsetPoly(ccw(pk), -TIP)));
    const pb = bbox(pk); board.textBox = { x: W / 2 - 70, y: pb.y0 + 10, w: 140, h: 16 }; board.textTop = T - depth;
    return { board, parts: [] };
  },
  move(d) {   // rank-and-file movement trays: each base drops into its own shallow seat, so the whole unit moves as one
    const B = { b25: [25, 5, 2, "round"], b28: [28.5, 5, 2, "round"], b32: [32, 5, 2, "round"], b40: [40, 3, 2, "round"], cav: [[25, 50], 5, 1, "rect"] }[d.size] || [25, 5, 2, "round"];
    const [b, cols, rows, kind] = B, cl = 0.8, wall = 5, sp = 1.2, bw = kind === "rect" ? b[0] : b, bh = kind === "rect" ? b[1] : b;
    const W = cols * (bw + cl) + (cols - 1) * sp + 2 * wall, H = rows * (bh + cl) + (rows - 1) * sp + 2 * wall;
    const tray = () => { const seats = []; for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const x = -W / 2 + wall + c * (bw + cl + sp), y = -H / 2 + wall + r * (bh + cl + sp);
        seats.push({ poly: kind === "rect" ? rrect(x, y, bw + cl, bh + cl, 1.5, 4) : circle(x + (b + cl) / 2, y + (b + cl) / 2, (b + cl) / 2, 40), depth: 3.2, label: "Base seats" }); }
      return { poly: rrect(-W / 2, -H / 2, W, H, 4, 6), label: "Movement tray", tabs: "side", pockets: seats, lines: [{ pts: [[-W / 2 + 3, H / 2 - 2.2], [W / 2 - 3, H / 2 - 2.2]], depth: 0.6 }] }; };
    const n = { b40: 4 }[d.size] || 3;
    return { parts: [packPart("trays", `Movement trays · ${n}`, okWood(d.wood) || "walnut", PIECE_T, Array.from({ length: n }, tray), { gap: 12, maxW: 420 })], noBox: true };
  },
  objectives(d) {   // numbered 40 mm objective markers with a raised ring
    const n = d.size === "ten" ? 10 : 6, mk = i => ({ poly: circle(0, 0, 20, 48), label: "Objective", tabs: "side", pockets: [{ poly: circle(0, 0, 15.5, 40), depth: 1.6, label: "Ring" }],
      lines: [...strokeText(String(i + 1), 0, 0, 13, 0.9), ...[0, 1, 2, 3].map(k => { const a = k * Math.PI / 2; return { pts: [[18.5 * Math.cos(a), 18.5 * Math.sin(a)], [16.8 * Math.cos(a), 16.8 * Math.sin(a)]], depth: 0.6 }; })] });
    return { parts: [packPart("objectives", `Objective markers · ${n}`, okWood(d.wood) || "walnut", PIECE_T, Array.from({ length: n }, (_, i) => mk(i)), { gap: 10 })], noBox: true };
  },
  rails(d) {   // five player caddies for train-route games: 5 channels of 9 cars each (45 trains)
    const cols = [...new Set((d.colors || []).map(okWood).filter(Boolean))].slice(0, 5), C = cols.length ? cols : ["maple", "walnut", "cherry", "purple", "shedua"];
    const ch = 5, cw = 10.5, L = 9 * 23.5 + 4, g = 4, edge = 10, W = L + 2 * edge + 22, H = ch * cw + (ch - 1) * g + 2 * edge, T = 19.05;
    const parts = C.map(c => { const p = part("rails-" + c, "Train caddy · " + WOOD_NAMES[c], c, W, H, T);
      for (let i = 0; i < ch; i++) p.pockets.push({ poly: rrect(edge + 22, edge + i * (cw + g), L, cw, cw / 2 - 0.01, 8), depth: 9, label: "Car channels" });
      p.pockets.push({ poly: rrect(edge, edge + 4, 14, H - 2 * edge - 8, 6, 8), depth: 6, label: "Station & score bits" });
      const o = rrect(0, 0, W, H, 10); addOutline(p, o, sideTabs(W, H)); p.rims.push(closed(offsetPoly(o, TIP))); return p; });
    return { parts, noBox: true };
  },
  caddy(d) {
    const T = THICK[d.thick] || 19.05, wd = Math.min(14, T - 5), bd = T - 6, quad = d.size === "quad", W = quad ? 432 : 305, H = quad ? 229 : 178;
    const board = part("board", "Caddy", d.wood, W, H, T), well = (x, y) => { board.pockets.push({ poly: rrect(x, y, 67, 92, 3), depth: wd, label: "Card wells" }, { poly: circle(x + 33.5, y, 15, 32), depth: wd, label: "Finger scoops" }); board.rims.push(closed(offsetPoly(ccw(rrect(x, y, 67, 92, 3)), -TIP))); };
    const bowl = (x, y, r) => { board.pockets.push({ poly: circle(x, y, r, 48), depth: bd, label: "Token bowls" }); board.rims.push(closed(circle(x, y, r - TIP, 48))); };
    if (quad) { const g = (W - 4 * 67) / 5; for (let i = 0; i < 4; i++) well(g + i * (67 + g), H - 18 - 92); const gb = (W - 6 * 50) / 7; for (let i = 0; i < 6; i++) bowl(gb + 25 + i * (50 + gb), 42, 25); board.textBox = { x: 20, y: 72, w: W - 40, h: H - 18 - 92 - 80 }; }
    else { well(18, 43); well(103, 43); [[215, 63], [262, 63], [215, 115], [262, 115]].forEach(([x, y]) => bowl(x, y, 22)); board.textBox = { x: 190, y: 140, w: 100, h: 14 }; }
    addOutline(board, rrect(0, 0, W, H, 12), sideTabs(W, H)); board.rims.push(closed(offsetPoly(board.outlines[0].poly, TIP)));
    return { board, parts: [] };
  }
};

// UI hints per game (which controls the builder shows)
const UI = {
  meeple: () => ({ wood: "colors", thick: false, text: false, fill: false }),
  island: s => ({ wood: s === "framed" ? "frame" : "terrain", woodLabel: "Frame wood", thick: s === "framed", thicks: ["0.75", "0.875"], text: s === "framed", fill: false }),
  hexmap: () => ({ wood: "terrain", thick: false, text: false, fill: false }),
  words: s => ({ wood: "board", woodLabel: s === "racks" ? "Rack wood" : "Board wood", pw: s === "full" ? ["Tiles", "Racks"] : null, thick: s !== "racks", thicks: ["0.75", "0.875"], text: s !== "racks", fill: s !== "racks" }),
  dice: () => ({ wood: "board", thick: true, thicks: ["0.75", "0.875"], text: true, fill: false }),
  caddy: () => ({ wood: "board", thick: true, thicks: ["0.75", "0.875"], text: true, fill: false }),
  move: () => ({ wood: "board", woodLabel: "Tray wood", thick: false, text: false, fill: false }),
  objectives: () => ({ wood: "board", woodLabel: "Marker wood", thick: false, text: false, fill: false }),
  rails: () => ({ wood: "colors", thick: false, text: false, fill: false }),
  star: () => ({ wood: "board", thick: true, text: false, fill: false })
};
export function uiFor(game, size) { const G = GAMES[game]; return UI[game] ? UI[game](size) : { wood: "board", thick: true, text: true, fill: !!G.fill }; }
Object.values(GAMES).forEach(g => g.cat = "classic");
Object.assign(GAMES, {
  meeple: { cat: "fans", for: "Tile-laying games", n: "Meeple sets", sizes: { six: { n: "6 per color", d: '7/8" tall' }, eight: { n: "8 per color", d: '7/8" tall' }, twelve: { n: "12 per color", d: '7/8" tall' } }, def: "eight", pieces: [], fill: false, rib: "New",
    blurb: "The little wooden people, in real hardwood. Each color is a different wood.", why: { six: "A small set for quick games.", eight: "The usual count for tile-laying games.", twelve: "Enough for big-box games and expansions." } },
  island: { cat: "fans", for: "Island-settling trading games", n: "Island hex set", sizes: { tiles: { n: "Tiles + tokens", d: '19 hexes, 3" across' }, framed: { n: "Framed board", d: '17½×16"' } }, def: "framed", pieces: [], fill: false, rib: "Most popular",
    blurb: "Six-wood terrain hexes, number tokens and a carved frame for island-settling games.", why: { tiles: "Drop-in hexes and tokens for the game you already own.", framed: "Tiles sit in a carved frame, so the island never drifts." } },
  hexmap: { cat: "modern", n: "Hex terrain tiles", sizes: { p12: { n: "12 tiles", d: '3" hexes' }, p24: { n: "24 tiles", d: '3" hexes' }, p36: { n: "36 tiles", d: '3" hexes' } }, def: "p24", pieces: [], fill: false,
    blurb: "A modular hex map for RPGs and war games. Build the world as big as your table.", why: { p12: "A starter skirmish map.", p24: "A full encounter map.", p36: "Big campaigns. Mix with more packs any time." } },
  words: { cat: "fans", for: "Crossword tile games", n: "Word game set", sizes: { full: { n: "Full set", d: "board, 100 tiles, 4 racks" }, board: { n: "Board only", d: '16"' }, racks: { n: "Tile racks", d: "set of 4" } }, def: "full", pieces: [], fill: true,
    blurb: "Board, 100 letter tiles and four racks for the classic crossword tile game.", why: { full: "Everything to play, all in hardwood.", board: "Use your own tiles on a carved board.", racks: "Solid wood racks that hold your tiles upright." } },
  dice: { cat: "modern", n: "Dice tray", sizes: { round: { n: "Round", d: '8"' }, hex: { n: "Hex", d: '8½"' }, rect: { n: "Rectangle", d: '10×7"' } }, def: "hex", pieces: [], fill: false,
    blurb: "A deep, rounded tray that keeps every roll on the table.", why: { round: "Classic and compact.", hex: "The tabletop favorite.", rect: "Room to roll a fistful of dice." } },
  caddy: { cat: "modern", for: "Card-heavy strategy games", n: "Card & token caddy", sizes: { duo: { n: "Duo", d: '12×7"' }, quad: { n: "Quad", d: '17×9"' } }, def: "duo", pieces: [], fill: false,
    blurb: "Card wells and token bowls that set up any game in seconds.", why: { duo: "Two decks and four bowls of bits.", quad: "Four decks and six bowls for big-box games." } },
  move: { cat: "fans", n: "Wargame movement trays", sizes: { b25: { n: "25 mm rounds", d: "3 trays of 10" }, b28: { n: "28.5 mm rounds", d: "3 trays of 10" }, b32: { n: "32 mm rounds", d: "3 trays of 10" }, b40: { n: "40 mm rounds", d: "4 trays of 6" }, cav: { n: "25×50 mm", d: "3 trays of 5" } }, def: "b32", pieces: [], fill: false, rib: "New",
    for: "28–32 mm miniature wargames", blurb: "Hardwood rank-and-file trays. Every base drops into its own seat, so a whole unit moves in one go.", why: { b25: "Classic infantry bases.", b28: "Newer infantry bases.", b32: "Today's standard infantry base.", b40: "Elites, terminators, big infantry.", cav: "Cavalry and bikes." } },
  objectives: { cat: "fans", n: "Objective markers", sizes: { six: { n: "Set of 6", d: '40 mm, numbered' }, ten: { n: "Set of 10", d: '40 mm, numbered' } }, def: "six", pieces: [], fill: false,
    for: "Miniature wargames", blurb: "Numbered 40 mm markers with a raised ring. Heavy enough to stay put when the table gets bumped.", why: { six: "The usual count for a match.", ten: "Room for narrative and big games." } },
  rails: { cat: "fans", n: "Train-route car caddies", sizes: { five: { n: "5 player caddies", d: "45 cars each" } }, def: "five", pieces: [], fill: false,
    for: "Train-route board games", blurb: "One caddy per player, each a different wood. Five channels hold all 45 train cars, plus a well for stations.", why: { five: "A matching set for 5 players." } }
});
