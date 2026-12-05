// Handgrain game boards: geometry + per-bit G-code. Pure JS, no DOM, so the browser builder,
// the tests and (later) the server all make the same files.
// Units: mm. Origin: front-left corner of the finished part. Z0 = spoilboard top.

export const THICK = { "0.5": 12.7, "0.75": 19.05, "0.875": 22.225 };
export const TOOLS = {
  e18:   { n: '1/8" 2-flute flat end mill',       d: 3.175, f: 600,  p: 200, doc: 1,   rpm: "DeWalt dial 4–5" },
  v90:   { n: "90° V-bit",                        d: 12.7,  f: 900,  p: 200, doc: 1.5, rpm: "DeWalt dial 4–5" },
  e14:   { n: '1/4" 2-flute upcut flat end mill', d: 6.35,  f: 1100, p: 300, doc: 2,   so: 0.4, rpm: "DeWalt dial 3–4 (~20–22k RPM)" },
  round: { n: '1/8" roundover bit (1/4" tip)',    d: 6.35,  tip: 6.35, rad: 3.175, f: 800, p: 250, rpm: "DeWalt dial 3–4" }
};
export const JOBS = [{ k: "e18", n: "Peg holes" }, { k: "v90", n: "Engrave lines + text" }, { k: "e14", n: "Pockets, then cut out" }, { k: "round", n: "Roundover edges" }];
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
  morris:     { n: "Nine Men's Morris", sizes: { compact: { n: "Compact", d: '10"', side: 220, W: 250 }, standard: { n: "Classic", d: '12½"', side: 280, W: 320 } }, def: "standard", pieces: ["morris"], fill: true, blurb: "Roman strategy game. Three squares, eighteen pieces.", why: { compact: "A pocket-sized gift.", standard: "Comfortable to play across a table." } }
};

// part skeleton
const part = (key, label, wood, W, H, T) => ({ key, label, wood, W: +W.toFixed(2), H: +H.toFixed(2), T, holes: [], holeDepth: 0, pockets: [], lines: [], dots: [], rims: [], outlines: [], pieces: [], textBox: null });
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
    for (let i = 0; i < 6; i++) [H / 2 - dy, H / 2 + dy].forEach(y => { p.pockets.push({ poly: circle(x0 + i * pitch, y, cr), depth, label: "Cups" }); p.rims.push(closed(circle(x0 + i * pitch, y, cr - TIP))); });
    [x0 - cr - 8 - sw, x0 + 5 * pitch + cr + 8].forEach(x => { const st = rrect(x, (H - sh) / 2, sw, sh, sw / 2 - 0.01, 10); p.pockets.push({ poly: st, depth, label: "Stores" }); p.rims.push(closed(offsetPoly(st, -TIP))); });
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
  }
  p.outlines.forEach(o => p.rims.push(closed(offsetPoly(o.poly, TIP))));
  return p;
}

// lay pieces out on a blank (shelf packing). items: [{poly, lines?, label, tabs:'base'|'side'}]
function packPart(key, label, wood, T, items, maxW = 420) {
  const gap = 12, p = part(key, label, wood, 0, 0, T); let x = gap / 2, y = gap / 2, rowH = 0, W = 0;
  for (const it of items) {
    const b = bbox(it.poly), w = b.x1 - b.x0, h = b.y1 - b.y0;
    if (x + w + gap / 2 > maxW) { x = gap / 2; y += rowH + gap; rowH = 0; }
    const dx = x - b.x0, dy = y - b.y0, mv = P => P.map(q => [q[0] + dx, q[1] + dy]), poly = mv(it.poly);
    const tabs = it.tabs === "base" ? [[x + w * 0.3, y - R14], [x + w * 0.7, y - R14]] : [[x - R14, y + h / 2], [x + w + R14, y + h / 2]];
    addOutline(p, poly, tabs); p.rims.push(closed(offsetPoly(poly, TIP)));
    (it.lines || []).forEach(l => p.lines.push({ pts: mv(l), depth: 1.2 }));
    p.pieces.push({ label: it.label, poly, lines: (it.lines || []).map(mv) });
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
  const board = boardPart(d);
  board.text = (textStrokes || []).filter(s => Array.isArray(s) && s.length > 1).slice(0, 4000);
  return { game: d.game, parts: [board, ...pieceParts(d)] };
}

/* ---------- G-code ---------- */
const gf = v => String(Math.round(v * 1000) / 1000);
class Job {
  constructor(tk, title, P) { this.t = TOOLS[tk]; this.T = P.T; this.safe = P.T + 5; this.L = [`( Handgrain · ${title} )`, `( Tool: ${this.t.n} · router speed: ${this.t.rpm} )`, "( Z zero = SPOILBOARD surface · XY zero = front-left corner of the part )", `( Board ${gf(P.W)} x ${gf(P.H)} mm · stock ${gf(P.T)} mm )`, "G21 G90 G17", "M3 S18000", `G0 Z${gf(this.safe)}`]; this.z = this.safe; this.x = 0; this.y = 0; this.dist = 0; this.n = 0; }
  Z(z, rapid) { if (this.z === z) return; this.L.push(rapid ? `G0 Z${gf(z)}` : `G1 Z${gf(z)} F${this.t.p}`); this.dist += rapid ? Math.abs(this.z - z) * 0.08 : Math.abs(this.z - z) * (this.t.f / this.t.p); this.z = z; }
  go(x, y) { this.L.push(`G0 X${gf(x)} Y${gf(y)}`); this.x = x; this.y = y; }
  cut(x, y, z) { let s = `G1 X${gf(x)} Y${gf(y)}`; if (z != null && z !== this.z) { s += ` Z${gf(z)}`; this.z = z; } this.L.push(s + ` F${this.t.f}`); this.dist += Math.hypot(x - this.x, y - this.y); this.x = x; this.y = y; this.n++; }
  path(pts, z) { this.Z(this.T + 1, true); this.go(pts[0][0], pts[0][1]); this.Z(z, false); for (const q of pts.slice(1)) this.cut(q[0], q[1], q[2] != null ? +q[2].toFixed(3) : undefined); }
  end() { this.L.push(`G0 Z${gf(this.safe)}`, "M5", "G0 X0 Y0", "M2"); return { code: this.L.join("\n"), min: Math.max(1, Math.round(this.dist / this.t.f + this.L.length * 0.003)), lines: this.L.length, skip: this.n === 0 && !this.plunges }; }
}
const dense = (P, step = 2) => { const out = []; for (let i = 0; i < P.length - 1; i++) { const a = P[i], b = P[i + 1], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step)); for (let k = 0; k < n; k++) out.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); } out.push(P[P.length - 1]); return out; };

export function jobsFor(P, title = "") {
  const out = {};
  { const j = new Job("e18", `${title} · Peg holes (1/8")`, P), T = P.T;          // peck drill
    for (const [x, y] of P.holes) { j.Z(T + 1, true); j.go(x, y); let prev = T; for (let z = T - 3; ; z -= 3) { z = Math.max(z, T - P.holeDepth); if (prev < T) j.Z(prev + 0.5, true); j.Z(z, false); j.Z(T + 0.5, true); prev = z; if (z <= T - P.holeDepth) break; } j.plunges = (j.plunges || 0) + 1; }
    if (P.holes.length) j.L.push(`( ${P.holes.length} holes, ${gf(P.holeDepth)} mm deep, pecked 3 mm at a time )`); out.e18 = j.end(); }
  { const j = new Job("v90", `${title} · Engrave lines + text (90° V-bit)`, P), T = P.T;
    for (const l of P.lines) j.path(l.pts, T - l.depth);
    for (const dt of P.dots) { j.Z(T + 1, true); j.go(dt.x, dt.y); j.Z(T - dt.depth, false); j.plunges = (j.plunges || 0) + 1; }
    for (const s of P.text || []) j.path(s.map(q => [q[0], q[1], T - Math.min(1.6, Math.max(0.2, q[2] || 0.5))]), T - Math.min(1.6, Math.max(0.2, s[0][2] || 0.5)));
    out.v90 = j.end(); }
  { const j = new Job("e14", `${title} · Pockets, then cut out with tabs`, P), T = P.T, t = j.t, warn = [];
    for (const pk of P.pockets) { const paths = pocketPaths(pk.poly, t); if (!paths) { warn.push(pk.label + " too small for 1/4\""); continue; }
      let lv = 0; while (lv < pk.depth - 1e-6) { lv = Math.min(pk.depth, lv + t.doc); for (const pp of paths) j.path(pp, T - lv); } }
    const tabW = P.key === "board" ? 10 + t.d : 5 + t.d, tabTop = Math.min(3, T * 0.25), bottom = -0.3;
    for (const o of P.outlines) {
      const path = dense(closed(offsetPoly(o.poly, R14))), inTab = q => o.tabs.some(c => Math.hypot(q[0] - c[0], q[1] - c[1]) < tabW / 2);
      j.Z(T + 1, true); j.go(path[0][0], path[0][1]); let lv = 0;
      while (T - lv > bottom + 1e-6) { lv = Math.min(T - bottom, lv + t.doc); const z = T - lv; j.Z(inTab(path[0]) ? Math.max(z, tabTop) : z, false); for (const q of path.slice(1)) j.cut(q[0], q[1], inTab(q) ? Math.max(z, tabTop) : z); }
    }
    if (P.outlines.length) j.L.push(`( ${P.outlines.length} part${P.outlines.length > 1 ? "s" : ""} held by tabs ${gf(tabW - t.d)} mm wide x ${gf(tabTop)} mm tall: break out and sand flush )`);
    out.e14 = { ...j.end(), warn }; }
  { const j = new Job("round", `${title} · Roundover (rides the cutout slot, tabs still holding)`, P), T = P.T;
    for (const r of P.rims) j.path(r, T - RAD); out.round = j.end(); }
  return out;
}
export const partMinutes = J => Object.values(J).reduce((a, j) => a + (j.skip ? 0 : j.min), 0);
