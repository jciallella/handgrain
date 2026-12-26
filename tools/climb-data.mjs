// Builds climb-data.mjs: real Gunks skylines, contours and lake outlines. Elevation: Terrarium tiles. Lakes: OpenStreetMap.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { decodePNG } from "./png.mjs";
const D = (process.env.LAKES || "/home/claude/tiein/data") + "/", C = "/tmp/handgrain-tiles/"; mkdirSync(C, { recursive: true });
const Zm = 14, S = 2 ** Zm * 256, tiles = new Map();
async function tile(x, y) { const k = `${Zm}_${x}_${y}`; if (tiles.has(k)) return tiles.get(k); const f = C + k + ".png";
  if (!existsSync(f)) { const r = await fetch(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${Zm}/${x}/${y}.png`); if (!r.ok) throw new Error(k); writeFileSync(f, Buffer.from(await r.arrayBuffer())); }
  const d = decodePNG(readFileSync(f)).data; tiles.set(k, d); return d; }
const px = (lat, lon) => { const p = lat * Math.PI / 180; return [(lon + 180) / 360 * S, (1 - Math.log(Math.tan(p) + 1 / Math.cos(p)) / Math.PI) / 2 * S]; };
async function raw(ix, iy) { const d = await tile(ix >> 8, iy >> 8), o = ((iy & 255) * 256 + (ix & 255)) * 4; return d[o] * 256 + d[o + 1] + d[o + 2] / 256 - 32768; }
export async function elev(lat, lon) { let [x, y] = px(lat, lon); x -= .5; y -= .5; const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j;
  return (await raw(i, j)) * (1 - u) * (1 - v) + (await raw(i + 1, j)) * u * (1 - v) + (await raw(i, j + 1)) * (1 - u) * v + (await raw(i + 1, j + 1)) * u * v; }
const M = 111320, off = (lat, lon, e, n) => [lat + n / 110574, lon + e / (M * Math.cos(lat * Math.PI / 180))];
const smooth = (a, r) => a.map((_, i) => { let s = 0, w = 0; for (let k = -r; k <= r; k++) { const j = Math.min(a.length - 1, Math.max(0, i + k)), g = Math.exp(-k * k / (r * r * .5 + 1e-9)); s += a[j] * g; w += g; } return s / w; });
/* grid → smoothed iso-lines (marching squares), returned as polylines in grid units */
export function iso(F, nx, ny, lv) { const segs = [], v = (i, j) => F[j * nx + i], L = (a, b) => { const d = (b - a) || 1e-9; return Math.min(1, Math.max(0, (lv - a) / d)); };
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = v(i, j), b = v(i + 1, j), c = v(i + 1, j + 1), d = v(i, j + 1), k = (a > lv) | (b > lv) << 1 | (c > lv) << 2 | (d > lv) << 3; if (!k || k === 15) continue;
    const B = [i + L(a, b), j], R = [i + 1, j + L(b, c)], T = [i + L(d, c), j + 1], W = [i, j + L(a, d)], P = { 1: [[W, B]], 2: [[B, R]], 3: [[W, R]], 4: [[R, T]], 5: [[W, T], [B, R]], 6: [[B, T]], 7: [[W, T]], 8: [[T, W]], 9: [[T, B]], 10: [[W, B], [R, T]], 11: [[T, R]], 12: [[R, W]], 13: [[R, B]], 14: [[B, W]] }[k]; segs.push(...P); }
  const key = p => p[0].toFixed(4) + "," + p[1].toFixed(4), at = new Map(); segs.forEach((s, i) => s.forEach(p => { const k = key(p); at.has(k) ? at.get(k).push(i) : at.set(k, [i]); }));
  const used = new Set(), out = []; const walk = (i0, end) => { const pts = []; let i = i0, p = segs[i][end], q; pts.push(p); for (;;) { used.add(i); q = key(segs[i][0]) === key(p) ? segs[i][1] : segs[i][0]; pts.push(q); const nx2 = at.get(key(q)).find(t => !used.has(t)); if (nx2 == null) return pts; i = nx2; p = q; } };
  for (const [, l] of at) if (l.length === 1 && !used.has(l[0])) { const s = segs[l[0]], e = at.get(key(s[0])).length === 1 ? 0 : 1; out.push(walk(l[0], e)); }
  segs.forEach((_, i) => { if (!used.has(i)) out.push(walk(i, 0)); }); return out; }
const simp = (P, e) => { if (P.length < 3) return P; const [a, b] = [P[0], P[P.length - 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]); let m = 0, k = 0; for (let i = 1; i < P.length - 1; i++) { const d = L < 1e-9 ? Math.hypot(P[i][0] - a[0], P[i][1] - a[1]) : Math.abs((b[0] - a[0]) * (a[1] - P[i][1]) - (a[0] - P[i][0]) * (b[1] - a[1])) / L; if (d > m) { m = d; k = i; } } return m > e ? [...simp(P.slice(0, k + 1), e).slice(0, -1), ...simp(P.slice(k), e)] : [a, b]; };
const rd = (P, q = 2) => P.map(p => p.map(v => +v.toFixed(q))), len = P => P.reduce((s, p, i) => i ? s + Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1]) : 0, 0);
const blur = (F, nx, ny, r) => { const one = (A, sx, sy) => { const o = new Float64Array(A.length); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { let s = 0, w = 0; for (let k = -Math.ceil(2.5 * r); k <= Math.ceil(2.5 * r); k++) { const a = Math.min(nx - 1, Math.max(0, i + k * sx)), b = Math.min(ny - 1, Math.max(0, j + k * sy)), g = Math.exp(-k * k / (2 * r * r)); s += A[b * nx + a] * g; w += g; } o[j * nx + i] = s / w; } return o; }; return one(one(F, 1, 0), 0, 1); };

/* ---- cliffs: look at the face square-on; the top line is the highest ground at each step along the cliff, the foot is the bottom of the steepest part ---- */
const CL = { trapps: ["The Trapps", 41.7445, -74.1765, 1500], near: ["Near Trapps", 41.7290, -74.1950, 1000], millbrook: ["Millbrook", 41.7080, -74.2220, 1100], skytop: ["Sky Top", 41.7632, -74.1525, 700] };
const cliffs = {};
for (const [id, [name, lat, lon, half]] of Object.entries(CL)) {
  // find the strike: direction whose cross-slope drop is biggest
  let best = [0, 0]; for (let az = 0; az < 360; az += 5) { const a = az * Math.PI / 180, fx = Math.sin(a), fy = Math.cos(a); let s = 0; for (let t = -half * .6; t <= half * .6; t += 60) { let mx = 0; for (let c = -260; c <= 220; c += 20) { const p = off(lat, lon, t * fy + c * fx, -t * fx + c * fy), q = off(lat, lon, t * fy + (c + 40) * fx, -t * fx + (c + 40) * fy); mx = Math.max(mx, await elev(...p) - await elev(...q)); } s += mx; } if (s > best[0]) best = [s, az]; }
  const az = best[1], a = az * Math.PI / 180, fx = Math.sin(a), fy = Math.cos(a), n = 121, top = [], foot = [];      // f = the way the cliff faces; viewer stands out there, so left on the board = viewer's left
  for (let i = 0; i < n; i++) { const t = (i / (n - 1) * 2 - 1) * half, E = []; for (let c = -320; c <= 320; c += 8) E.push(await elev(...off(lat, lon, -t * fy + c * fx, t * fx + c * fy)));
    let k = 0, d = 0; for (let j = 0; j + 4 < E.length; j++) if (E[j] - E[j + 4] > d) { d = E[j] - E[j + 4]; k = j; } top.push(Math.max(...E.slice(0, k + 4))); foot.push(Math.min(E[k + 4], E[Math.min(E.length - 1, k + 6)])); }
  const T = smooth(top, 2), F = smooth(foot, 16), lo = Math.min(...F), hi = Math.max(...T); cliffs[id] = { n: name, m: 2 * half, faces: az, rise: Math.round(hi - lo), top: T.map(v => +((v - lo) / (hi - lo)).toFixed(3)), foot: F.map(v => +((v - lo) / (hi - lo)).toFixed(3)) };
  console.log(name, "faces", az, "rise", (hi - lo).toFixed(0), "m; top", T[0].toFixed(0), Math.max(...T).toFixed(0), T.at(-1).toFixed(0));
}
/* ---- one long ridge profile for the ornament ---- */
/* ---- lakes ---- */
const LK = { mohonk: ["Mohonk", "Mohonk_Lake"], minnewaska: ["Minnewaska", "Lake_Minnewaska"], awosting: ["Awosting", "Lake_Awosting"], mud: ["Mud Pond", "Mud_Pond"], maratanza: ["Maratanza", "Lake_Maratanza"] }, lakes = {}, R = 50.8, G = 0.5, N = Math.round(2 * R / G) + 1;
async function field(lat, lon, mPerMm) { const F = new Float64Array(N * N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) F[j * N + i] = await elev(...off(lat, lon, (i * G - R) * mPerMm, (j * G - R) * mPerMm)); return F; }
function contours(F, step, sm) { const B = blur(F, N, N, sm), lo = Math.min(...B), hi = Math.max(...B), out = []; for (let l = Math.ceil(lo / step) * step; l < hi; l += step) for (const p of iso(B, N, N, l + 1e-4)) out.push(p.map(([x, y]) => [x * G - R, y * G - R])); return out; }
// where the ground is steep the lines pile up into one black smear: walk each line and lift the bit wherever another line is already within `gap` mm
function thin(L, gap = 1.5) { const cell = new Map(), k = (x, y) => Math.floor(x / gap) + "," + Math.floor(y / gap), hit = (x, y) => { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const p of cell.get(k(x + a * gap, y + b * gap)) || []) if (Math.hypot(p[0] - x, p[1] - y) < gap) return true; return false; };
  const out = []; for (const l of [...L].sort((a, b) => len(b) - len(a))) { const runs = []; let c = []; for (const p of l) { if (hit(...p)) { if (c.length) runs.push(c); c = []; } else c.push(p); } if (c.length) runs.push(c); for (const r of runs) if (len(r) > 7) { out.push(r); r.forEach(p => { const q = k(...p); cell.has(q) ? cell.get(q).push(p) : cell.set(q, [p]); }); } } return out; }
const inside = (P, x, y) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > y) !== (P[j][1] > y) && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
const distP = (P, x, y) => { let m = 1e9; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))); m = Math.min(m, Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy)); } return m; };
for (const [id, [name, f]] of Object.entries(LK)) {
  const w = JSON.parse(readFileSync(D + f + ".json")).find(x => x.category === "natural"), g = w.geojson, ring = (g.type === "Polygon" ? g.coordinates : g.coordinates.flat())[0], xs = ring.map(p => p[0]), ys = ring.map(p => p[1]), lat = (Math.min(...ys) + Math.max(...ys)) / 2, lon = (Math.min(...xs) + Math.max(...xs)) / 2;
  const k = M * Math.cos(lat * Math.PI / 180), P = ring.slice(0, -1).map(([x, y]) => [(x - lon) * k, (y - lat) * 110574]), ex = Math.max(...P.map(p => Math.abs(p[0]))), ey = Math.max(...P.map(p => Math.abs(p[1])));
  const mm = Math.max(ex / 39, ...P.map(p => Math.hypot(...p) / 34)), cy = 9, Q = P.map(([x, y]) => [x / mm, y / mm + cy]);
  // open the shape by 1.9 mm (nothing narrower than a 1/8" bit survives), then round it: signed-distance field, twice
  const g2 = .4, n2 = Math.round(80 / g2), pos = (i) => i * g2 - 40, SDF = POLYS => { const F = new Float64Array(n2 * n2); for (let j = 0; j < n2; j++) for (let i = 0; i < n2; i++) { const x = pos(i), y = pos(j) + cy; let d = -1e9; for (const p of POLYS) d = Math.max(d, (inside(p, x, y) ? 1 : -1) * distP(p, x, y)); F[j * n2 + i] = d; } return F; }, back = p => p.map(([x, y]) => [x * g2 - 40, y * g2 - 40 + cy]);
  const big = L => L.map(p => p.slice(0, -1)).filter(p => len(p) > 8), er = big(iso(SDF([Q]), n2, n2, 1.9).map(back)), op = big(iso(SDF(er), n2, n2, -1.95).map(back)).sort((a, b) => len(b) - len(a)); const lake = op[0];
  const latc = lat - cy * mm / 110574, F = await field(latc, lon, mm); let step = 10; const rng = Math.max(...F) - Math.min(...F); step = [2, 3, 5, 6, 8, 10, 12, 15, 20, 25].find(s => rng / s <= 16) || 30;
  lakes[id] = { n: name, osm: `${w.osm_type}/${w.osm_id}`, mPerMm: +mm.toFixed(2), shore: rd(simp([...lake, lake[0]], .05).slice(0, -1)), step, lines: thin(contours(F, step, 2.2)).filter(p => len(p) > 9).map(p => rd(simp(p, .06))) };
  console.log(name, "scale", mm.toFixed(1), "m/mm, parts", op.length, "pts", lakes[id].shore.length, "contour step", step, lakes[id].lines.length);
}
{ const F = await field(41.7445, -74.1765, 26); lakes.ridge = { n: "The Ridge", step: 15, shore: null, lines: thin(contours(F, 18, 2), 1.8).filter(p => len(p) > 9).map(p => rd(simp(p, .06))) }; console.log("ridge lines", lakes.ridge.lines.length); }
/* ---- knot: figure eight as one flat piece (rope 9 mm wide), from the logo's centre line ---- */
{ const bz = (a, b, c, d, n = 40) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, u = 1 - t; return [0, 1].map(k => u ** 3 * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t ** 3 * d[k]); });
  const line = [[[32, 6], [32, 14]], [[32, 50], [32, 58]], bz([32, 14], [18, 14], [18, 32], [32, 32]), bz([32, 32], [46, 32], [46, 50], [32, 50]), bz([32, 50], [18, 50], [18, 32], [32, 32]), bz([32, 32], [46, 32], [46, 14], [32, 14])];
  const s = 1.34, L = line.map(l => l.map(([x, y]) => [(x - 32) * s, (32 - y) * s])), n = 181, F = new Float64Array(n * n), seg = (x, y) => { let m = 1e9; for (const l of L) for (let i = 1; i < l.length; i++) { const a = l[i - 1], b = l[i], dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))); m = Math.min(m, Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy)); } return m; };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) F[j * n + i] = 4.4 - seg((i - 90) * .5, (j - 90) * .5);
  const P = iso(F, n, n, 0).map(p => p.slice(0, -1).map(([x, y]) => [(x - 90) * .5, (y - 90) * .5])).sort((a, b) => len(b) - len(a)); lakes.__knot = { out: rd(simp([...P[0], P[0][0]], .04).slice(0, -1)), holes: P.slice(1).filter(p => len(p) > 12).map(p => rd(simp([...p, p[0]], .04).slice(0, -1))), line: L.map(l => rd(simp(l, .03))) }; console.log("knot parts", P.map(p => len(p).toFixed(0))); }
const knot = lakes.__knot; delete lakes.__knot;
writeFileSync(new URL("../climb-data.mjs", import.meta.url), `// Real Gunks shapes for the climbing line. Made by tools/climb-data.mjs; don't edit by hand.
// Cliff profiles and contours: public elevation tiles (Terrarium: USGS 3DEP and others). Lake outlines: © OpenStreetMap contributors (ODbL).
// cliffs: top/foot = 121 heights, 0..1, left to right as you stand looking at the face. lakes: mm on a 4" coaster, centre at 0,0.
export const CLIFFS = ${JSON.stringify(cliffs)};
export const LAKES = ${JSON.stringify(lakes)};
export const KNOT = ${JSON.stringify(knot)};
`); console.log("done");
