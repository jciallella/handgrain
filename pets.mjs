// Pet portraits: a photo becomes a height map, carved by the topo engine like a map relief.
// Shared by pets.html, the checkout server and the admin. Heights travel as a small 8-bit grid (0 = background floor).
import { TRAY, r5 } from "./pricing.mjs";
export const PET = {
  // small + detailed: 2 passes (1/4" rough, tapered 1/32" ball finish). Max 8×8 until the bigger machine.
  sizes: { s5: ["5×5\"", 5, 5, 110], s6: ["6×6\"", 6, 6, 135], p68: ["6×8\" portrait", 8, 6, 160], s8: ["8×8\"", 8, 8, 185] },   // [label, long, short, price]
  woods: ["maple", "cherry", "walnut", "oak"],
  edges: { f: ["Framed (flat rim)", 0], e: ["Edge to edge", 0] },
  orient: { p: "Portrait", l: "Landscape" },
  maxCells: 400
};
export const petSizeIn = Object.fromEntries(Object.entries(PET.sizes).map(([k, v]) => [k, [v[1], v[2]]]));
const pick = (v, ok, def) => (ok.includes(v) ? v : def);
export function cleanPet(x = {}) {
  const size = pick(x.size, Object.keys(PET.sizes), "s6");
  return { size, orient: size === "p68" ? "p" : "l", edge: pick(x.edge, ["f", "e"], "f"), wood: pick(x.wood, PET.woods, "walnut"), name: String(x.name || "").replace(/[^\p{L}\p{N} .,'&!-]/gu, "").slice(0, 20) };
}
export function quotePet(x0) {
  const x = cleanPet(x0), s = PET.sizes[x.size], w = TRAY.woods[x.wood];
  const lines = [[`Pet portrait relief · ${s[0]} · ${w[0]}`, r5(s[3] * w[1])]];
  return { x, lines, total: lines.reduce((a, l) => a + l[1], 0) };
}
// height grid <-> compact string. hm: { w, h, data: Uint8Array (row 0 = top of the photo) }
export function encodeHM(hm) { let s = ""; const d = hm.data; for (let i = 0; i < d.length; i += 0x8000) s += String.fromCharCode.apply(null, d.subarray(i, i + 0x8000)); return { w: hm.w, h: hm.h, b64: btoa(s) }; }
export function decodeHM(o) {
  if (!o || !(o.w > 8 && o.w <= PET.maxCells && o.h > 8 && o.h <= PET.maxCells) || typeof o.b64 !== "string") return null;
  let s; try { s = atob(o.b64); } catch { return null; } if (s.length !== o.w * o.h) return null;
  const d = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) d[i] = s.charCodeAt(i); return { w: o.w, h: o.h, data: d };
}
// order code shaped like a topo code so the admin's topo plumbing (size/orient/wood/style/edge at the same slots) just works
export const petCode = x => `pet_0_0_0_0_${x.size}_${x.orient}_${x.wood}_sm_${x.edge}`;

// shop settings for carving a portrait (topo engine portraitJob): 2 passes, fine finish
export const PET_CUT = { gridMm: 0.15, finishStepMm: 0.3, steepDeg: 90, maxReliefMm: 6, hog: false, ballMaxBiteMm: 0.8, smoothMm: 0.12, rimMm: 8, marginMm: 10 };
export const PET_FINE = { name: 'Tapered ball nose, 1/32" tip (1/8" shank)', dia: 1.0, feed: 2000, plunge: 300, doc: 0.6, rpm: "dial 4–5", loc: 22, shankDia: 3.175, color: "#b8862f" };
