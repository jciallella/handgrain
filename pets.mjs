// Pet portraits: a photo becomes a height map, carved by the topo engine like a map relief.
// Shared by pets.html, the checkout server and the admin. Heights travel as a small 8-bit grid (0 = background floor).
import { TRAY } from "./pricing.mjs";
export const PET = {
  sizes: { s: ["8×10\"", 10, 8, 149], m: ["11×14\"", 14, 11, 219], q: ["12×12\" square", 12, 12, 199] },   // landscape inches [long, short]
  woods: ["maple", "cherry", "walnut", "oak"],
  edges: { f: ["Framed (flat rim)", 0], e: ["Edge to edge", 0] },
  orient: { p: "Portrait", l: "Landscape" },
  maxCells: 260
};
export const petSizeIn = Object.fromEntries(Object.entries(PET.sizes).map(([k, v]) => [k, [v[1], v[2]]]));
const pick = (v, ok, def) => (ok.includes(v) ? v : def);
export function cleanPet(x = {}) {
  const size = pick(x.size, Object.keys(PET.sizes), "s");
  return { size, orient: size === "q" ? "l" : pick(x.orient, ["p", "l"], "p"), edge: pick(x.edge, ["f", "e"], "f"), wood: pick(x.wood, PET.woods, "walnut"), name: String(x.name || "").replace(/[^\p{L}\p{N} .,'&!-]/gu, "").slice(0, 20) };
}
export function quotePet(x0) {
  const x = cleanPet(x0), s = PET.sizes[x.size], w = TRAY.woods[x.wood];
  const lines = [[`Pet portrait relief · ${s[0]} · ${w[0]}`, Math.round(s[3] * w[1])]];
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
