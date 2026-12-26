// Handgrain "made to order" products that share one engine: address plaques, serving trays, beer flight trays.
// Pure JS (no DOM): the builder pages, the checkout server and the admin all get the same price and the same cut files.
// Units: mm. Origin: front-left corner of the finished part, Y up. Z0 = spoilboard top (gamekit conventions).
import { TRAY, r5 } from "./pricing.mjs";
import { rrect, circle, offsetPoly, area, jobsFor, partMinutes, tabsOn, closed, Job, TOOLS, pocketPaths } from "./gamekit.mjs";
import { engraveLines } from "./engrave-fonts.mjs";
import { STATES } from "./states.mjs";
import { ART, ART_PRICE, artLines } from "./engrave-art.mjs";
import { CLIMB, cleanClimb, quoteClimb, climbSummary, climbPart } from "./climb.mjs";
export const STATE_NAMES = Object.keys(STATES);

const IN = 25.4, TIP = 3.175;
// The X-Carve moves 500 mm each way and the shop leaves a 15 mm margin around every blank, so 470 mm (18.5") is the longest finished piece.
export const BED = 470;
const woodsOf = ids => Object.fromEntries(ids.map(k => [k, TRAY.woods[k]]));

export const MAKE = {
  plaque: {
    name: "Address plaque",
    sizes:  { s: ["Small 12×6\"", 12, 6, 60], m: ["Medium 15×7\"", 15, 7, 80], l: ["Large 17×8\"", 17, 8, 95], xl: ["Extra large 18×10\"", 18, 10, 120] },
    woods:  woodsOf(["oak", "walnut", "cherry", "purple"]),
    shapes: { rect: ["Clean rectangle", 0], soft: ["Soft corners", 0], arch: ["Arch top", 10], oval: ["Oval", 10] },
    orient: { h: "Horizontal", v: "Vertical" },
    fonts:  { modern: "Modern", classic: "Classic", script: "Script", italic: "Italic" },
    weight: { bold: ["Bold strokes", 0], reg: ["Fine strokes", 0] },
    fills:  { none: ["Natural (no paint)", 0, null], black: ["Black", 10, "#1d1a17"], white: ["White", 10, "#f4efe6"], gold: ["Gold", 15, "#c9a14a"], sage: ["Sage", 10, "#7e8f74"] },
    icons:  { none: ["None", 0], mountain: ["Mountains", 5], wave: ["Wave", 5], leaf: ["Leaf", 5], sun: ["Sun", 5], paw: ["Paw", 5], star: ["Star", 5] },
    border: 5,
    mounts: { keyhole: ["Hidden keyhole slots + screws", 0], standoff: ["Floating stainless standoffs", 15], stake: ["Yard stake post (cedar)", 25] }
  },
  serving: {
    name: "Serving tray",
    sizes:   { s: ["Small 14×9\"", 14, 9, 55], m: ["Medium 16×11\"", 16, 11, 75], l: ["Large 18×13\"", 18, 13, 95] },
    woods:   woodsOf(["maple", "oak", "cherry", "walnut", "spalted", "purple", "shedua"]),
    shapes:  { rect: ["Rounded rectangle", 0], oval: ["Oval", 5], stadium: ["Stadium", 5], state: ["Your state", 20] },
    handles: { cut: ["Carved hand-holds", 0], brass: ["Brass bar handles", 20], none: ["No handles", 0] },
    depth:   { low: ["Shallow 5/16\"", 0, 8], deep: ["Deep 1/2\"", 5, 12.5] },
    divide:  { none: ["One open well", 0], two: ["Two wells", 5] },
    textAdd: 10
  },
  valet: {
    name: "Valet tray",
    sizes:   { s: ["Compact 9×6\"", 9, 6, 40], m: ["Classic 11×7\"", 11, 7, 50], l: ["Large 13×8\"", 13, 8, 60] },
    woods:   woodsOf(["maple", "oak", "cherry", "walnut", "spalted", "purple", "shedua"]),
    layouts: { dock: ["Nightstand dock", 0], catchall: ["Catch-all", 0], desk: ["Desk set", 0] },
    textAdd: 10
  },
  ornament: {
    name: "Ornament",
    shapes:  { round: ["Round", 0], star: ["Star", 0], tree: ["Tree", 0], heart: ["Heart", 0] },
    woods:   woodsOf(["maple", "cherry", "walnut"]),
    counts:  { 1: 20, 2: 30, 4: 50, 6: 65 },
    icons:   { none: ["None", 0], snow: ["Snowflake", 0], tree: ["Pine tree", 0], heart: ["Heart", 0], paw: ["Paw", 0], star: ["Star", 0], house: ["House", 0] }
  },
  sign: {
    name: "Name sign",
    sizes:  { s: ["Small 12×4\"", 12, 4, 45], m: ["Medium 16×5\"", 16, 5, 65], l: ["Large 18×6\"", 18, 6, 80] },
    woods:  woodsOf(["maple", "oak", "cherry", "walnut", "spalted", "purple", "shedua"]),
    shapes: { rect: ["Clean rectangle", 0], soft: ["Soft corners", 0], round: ["Round ends", 0], arch: ["Arch top", 10] },
    fills:  { none: ["Natural (no paint)", 0, null], black: ["Black", 10, "#1d1a17"], white: ["White", 10, "#f4efe6"], gold: ["Gold", 15, "#c9a14a"], sage: ["Sage", 10, "#7e8f74"] },
    icons:  { none: ["None", 0], mountain: ["Mountains", 5], tree: ["Pine tree", 5], leaf: ["Leaf", 5], heart: ["Heart", 5], house: ["House", 5], paw: ["Paw", 5], star: ["Star", 5] },
    border: 5,
    mounts: { keyhole: ["Hidden keyhole slots + screws", 0], rope: ["Natural rope hanger", 5], easel: ["Stands on a shelf", 0] }
  },
  knife: {
    name: "Magnetic knife rack",
    sizes:  { s: ["12\", holds 4", 12, 3, 45], m: ["16\", holds 6", 16, 3, 55], l: ["18\", holds 7", 18, 3, 65] },
    woods:  woodsOf(["maple", "oak", "cherry", "walnut", "spalted", "purple", "shedua"]),
    shapes: { soft: ["Soft corners", 0], round: ["Round ends", 0], rect: ["Square ends", 0] },
    mounts: { keyhole: ["Hidden keyhole slots + screws", 0], screws: ["Brass screws, through the front", 5] },
    face: 3.2, textAdd: 10          // wood left in front of the magnets, mm
  },
  coaster: {
    name: "Coaster set",
    counts: { 4: 30, 6: 40, 8: 50 },
    shapes: { round: ["Round", 0], square: ["Square", 0], hex: ["Hexagon", 0] },
    rims:   { flat: ["Flat", 0], well: ["Shallow well", 5] },
    woods:  woodsOf(["maple", "oak", "cherry", "walnut", "spalted", "purple", "shedua"]),
    artAdd: 10, textAdd: 10
  },
  tap: {   // turned by hand on the lathe (or cut whole on the CNC for flat/faceted ones), never split between the two
    name: "Tap handle",
    shapes:  { classic: ["Classic taper", 0, "lathe"], barrel: ["Barrel", 5, "lathe"], spindle: ["Bead & cove", 10, "lathe"], bat: ["Slim bat", 0, "lathe"], faceted: ["Faceted", 5, "cnc"], paddle: ["Flat paddle", 0, "cnc"] },
    heights: { s: ["6\" short", 40], m: ["9\" standard", 50], l: ["12\" tall", 65] },
    woods:   woodsOf(["maple", "oak", "cherry", "walnut", "spalted", "purple", "shedua", "burl"]),
    threads: { wood: ["Threaded hardwood", 0, "3/8\"-16 threads cut straight into the wood. Fine for home kegerators."], metal: ["Brass threaded insert", 10, "A brass 3/8\"-16 insert set in epoxy. Won't strip, ever. Best for bars."] },
    toppers: { chalk: ["Chalkboard face", 10], band: ["Brass band", 10], cap: ["Contrast wood cap", 10], engrave: ["Name or logo, burned in", 10] },
    maxQty: 12
  },
  flight: {
    name: "Beer flight tray",
    counts:  { 4: 40, 5: 45, 6: 50, 8: 60 },
    woods:   woodsOf(["maple", "oak", "cherry", "walnut", "spalted", "purple", "shedua"]),
    glasses: { taster: ["5 oz taster", 54], pilsner: ["4 oz mini pilsner", 46], snifter: ["6 oz snifter", 62] },
    layouts: { sig: ["Jack's Signature carrier", 20], row: ["Straight row", 0], paddle: ["Paddle with handle", 5], arc: ["Gentle arc", 5], grid: ["Two rows", 0] },
    seats:   { fit: ["Fitted rings", 0, "Snug ring sized to your glass"], through: ["Drop-through", 5, "Glass hangs in a hole cut all the way through. Spill-free carry."], rest: ["Shallow rest", 0, "Glass sits on top in a shallow seat. Fits most glasses."] },
    restD: 70, restDepth: 3.5,
    packs:   { taster: ["5 oz taster glasses", 35], pilsner: ["4 oz mini pilsner glasses", 40], snifter: ["6 oz snifter glasses", 50] },   // per dozen, shipped in their own box
    packMax: 3,
    chalk: 5, glassEach: 5, textAdd: 10
  }
};

Object.assign(MAKE, CLIMB);   // the climbing line lives in climb.mjs

/* ---------- clean anything a page or a customer sends ---------- */
const pick = (v, ok, def) => (Object.prototype.hasOwnProperty.call(ok, v) ? v : def);
const txt = (v, n, re = /[^\p{L}\p{N} .,'&!?:#-]/gu) => String(v || "").replace(re, "").replace(/\s+/g, " ").trimStart().slice(0, n);
function cleanFlight(d, M) {
  return {
    count: d.layout === "sig" || d.layout == null ? (String(d.count) === "4" ? "4" : "5") : String(pick(String(d.count), M.counts, "5")), wood: pick(d.wood, M.woods, "walnut"), glass: pick(d.glass, M.glasses, "taster"), layout: pick(d.layout, M.layouts, "sig"),
    chalk: !!d.chalk, glasses: false, text: txt(d.text, 24), font: pick(d.font, MAKE.plaque.fonts, "classic"),
    seat: pick(d.seat, M.seats, "fit"), packs: cleanPacks(d.packs, M)
  };
}
/* glasses that fit one board on a 500 mm machine: the gap between rings closes up a little before a count is ruled out */
const ringD = (d, M) => { const b = M.glasses[d.glass][1]; return d.seat === "rest" ? M.restD : d.seat === "through" ? b + 6 : b + 2.5; };
function flightFit(d, n, M = MAKE.flight) {   // → { gap, edge, handle } or null
  const D = ringD(d, M), cols = d.layout === "grid" ? Math.ceil(n / 2) : n, shift = d.layout === "grid" && n % 2 ? 0 : 0, base = d.seat === "rest" ? 16 : 22;
  for (const [edge, handle] of [[26, d.layout === "paddle" ? 120 : 0], [18, d.layout === "paddle" ? 105 : 0]]) { const gap = Math.min(base, (BED - handle - 2 * edge - cols * D) / Math.max(1, cols - 1)); if (gap >= (edge === 26 ? base : 9)) return { gap, edge, handle }; }
  return null;
}
export const flightCounts = d => Object.keys(MAKE.flight.counts).filter(n => flightFit(d, +n));
function packNote(d, M) { const e = Object.entries(d.packs || {}); return e.length ? "Ship glasses in their own padded box: " + e.map(([k, n]) => `${n * 12} × ${M.packs[k][0]}`).join(", ") : ""; }
function packLines(d, M, L) { for (const [k, n] of Object.entries(d.packs || {})) L.push([`${n * 12} × ${M.packs[k][0]} (${n} dozen)`, n * M.packs[k][1], "packs"]); }
function cleanPacks(v, M) { const o = {}; let left = M.packMax; for (const k of Object.keys(M.packs)) { const n = Math.max(0, Math.min(left, (v && +v[k]) | 0)); if (n) { o[k] = n; left -= n; } } return o; }
export function cleanMake(kind, d = {}) {
  const M = MAKE[kind]; if (!M) return null;
  if (CLIMB[kind]) return cleanClimb(kind, d || {});
  if (kind === "plaque") return {
    size: pick(d.size, M.sizes, "m"), wood: pick(d.wood, M.woods, "walnut"), shape: pick(d.shape, M.shapes, "soft"), orient: pick(d.orient, M.orient, "h"),
    num: txt(d.num, 6, /[^0-9A-Za-z -]/g).toUpperCase() || "1847", street: txt(d.street, 26), font: pick(d.font, M.fonts, "modern"), streetFont: pick(d.streetFont, M.fonts, "classic"),
    weight: pick(d.weight, M.weight, "bold"), fill: pick(d.fill, M.fills, "black"), icon: pick(d.icon, M.icons, "none"), border: !!d.border, mount: pick(d.mount, M.mounts, "keyhole")
  };
  if (kind === "serving") return {
    size: pick(d.size, M.sizes, "m"), wood: pick(d.wood, M.woods, "walnut"), shape: pick(d.shape, M.shapes, "rect"), handles: d.shape === "state" && d.handles === "cut" ? "none" : pick(d.handles, M.handles, d.shape === "state" ? "none" : "cut"),
    depth: pick(d.depth, M.depth, "low"), divide: d.shape === "state" ? "none" : pick(d.divide, M.divide, "none"), text: txt(d.text, 24), font: pick(d.font, MAKE.plaque.fonts, "script"),
    state: STATES[d.state] ? d.state : "New York", art: d.shape !== "state" && ART[d.art] ? d.art : ""
  };
  if (kind === "tap") { const sh = pick(d.shape, M.shapes, "classic"), tp = [...new Set([].concat(d.toppers || []))].filter(k => M.toppers[k] && !(k === "cap" && M.shapes[sh][2] === "cnc"));
    return { shape: sh, height: pick(d.height, M.heights, "m"), wood: pick(d.wood, M.woods, "walnut"), thread: pick(d.thread, M.threads, "metal"), toppers: tp,
      text: tp.includes("engrave") || tp.includes("chalk") ? txt(d.text, 18) : "", qty: String(Math.max(1, Math.min(M.maxQty, (+d.qty) | 0 || 1))) }; }
  if (kind === "flight") { const f = cleanFlight(d, M); if (f.layout === "sig") { if (f.seat !== "fit") f.count = "4"; } else { const ok = flightCounts(f); if (!ok.includes(f.count)) f.count = ok[ok.length - 1]; } return f; }
  if (kind === "sign") return { name: txt(d.name, 18) || "The Millers", sub: d.sub == null ? "Est. 2027" : txt(d.sub, 28), size: pick(d.size, M.sizes, "m"), wood: pick(d.wood, M.woods, "oak"), shape: pick(d.shape, M.shapes, "soft"), font: pick(d.font, MAKE.plaque.fonts, "classic"), fill: pick(d.fill, M.fills, "black"), icon: pick(d.icon, M.icons, "none"), border: !!d.border, mount: pick(d.mount, M.mounts, "keyhole") };
  if (kind === "knife") return { size: pick(d.size, M.sizes, "m"), wood: pick(d.wood, M.woods, "walnut"), shape: pick(d.shape, M.shapes, "soft"), mount: pick(d.mount, M.mounts, "keyhole"), text: txt(d.text, 18), font: pick(d.font, MAKE.plaque.fonts, "classic") };
  if (kind === "coaster") return { count: String(pick(String(d.count), M.counts, "4")), shape: pick(d.shape, M.shapes, "round"), rim: pick(d.rim, M.rims, "flat"), wood: pick(d.wood, M.woods, "walnut"), art: ART[d.art] ? d.art : "", text: txt(d.text, 14), font: pick(d.font, MAKE.plaque.fonts, "classic") };
  if (kind === "valet") return { size: pick(d.size, M.sizes, "m"), wood: pick(d.wood, M.woods, "walnut"), layout: pick(d.layout, M.layouts, "dock"), text: txt(d.text, 22), font: pick(d.font, MAKE.plaque.fonts, "classic") };
  if (kind === "ornament") return { shape: pick(d.shape, M.shapes, "round"), wood: pick(d.wood, M.woods, "maple"), count: String(pick(String(d.count), M.counts, "1")), icon: pick(d.icon, M.icons, "snow"),
    l1: txt(d.l1, 14) || "The Millers", l2: txt(d.l2, 16) || "Christmas 2027", font: pick(d.font, MAKE.plaque.fonts, "script") };
  return null;
}

/* ---------- price: the only place it's worked out ---------- */
export function quoteMake(kind, d0) {
  const d = cleanMake(kind, d0); if (!d) throw new Error("Unknown product");
  if (CLIMB[kind]) return quoteClimb(kind, d);
  const M = MAKE[kind], L = [], wood = M.woods[d.wood];
  if (kind === "plaque") {
    const s = M.sizes[d.size]; L.push([`${s[0]} plaque · ${wood[0]}`, r5(s[3] * wood[1])]);
    if (M.shapes[d.shape][1]) L.push([M.shapes[d.shape][0], M.shapes[d.shape][1], "shape"]);
    if (M.weight[d.weight][1]) L.push([M.weight[d.weight][0], M.weight[d.weight][1], "weight"]);
    if (M.fills[d.fill][1]) L.push([`${M.fills[d.fill][0]} paint fill`, M.fills[d.fill][1], "fill"]);
    if (M.icons[d.icon][1]) L.push([`${M.icons[d.icon][0]} icon`, M.icons[d.icon][1], "icon"]);
    if (d.border) L.push(["Carved border", M.border, "border"]);
    if (M.mounts[d.mount][1]) L.push([M.mounts[d.mount][0], M.mounts[d.mount][1], "mount"]);
  } else if (kind === "serving") {
    const s = M.sizes[d.size]; L.push([`${s[0]} serving tray · ${wood[0]}`, r5(s[3] * wood[1])]);
    for (const [k, t] of [["shape", "shapes"], ["handles", "handles"], ["depth", "depth"], ["divide", "divide"]]) { const o = M[t][d[k]]; if (o[1]) L.push([k === "shape" && d.shape === "state" ? `Shaped like ${d.state}` : o[0], o[1], k]); }
    if (d.text.trim()) L.push(["Engraving", M.textAdd, "text"]);
    if (d.art) L.push([`Engraved art: ${ART[d.art].n}`, ART_PRICE, "art"]);
  } else if (kind === "tap") {
    const n = +d.qty, each = r5((M.heights[d.height][1] + M.shapes[d.shape][1]) * (1 + (wood[1] - 1) * 0.6));
    L.push([`${n} × ${M.shapes[d.shape][0]} tap handle${n > 1 ? "s" : ""} · ${M.heights[d.height][0]} · ${wood[0]}`, n * each]);
    if (M.threads[d.thread][1]) L.push([`${M.threads[d.thread][0]} × ${n}`, n * M.threads[d.thread][1], "thread"]);
    for (const k of d.toppers) L.push([`${M.toppers[k][0]}${k === "engrave" && d.text ? ` "${d.text}"` : ""} × ${n}`, n * M.toppers[k][1], "toppers"]);
  } else if (kind === "valet") {
    const s = M.sizes[d.size]; L.push([`${s[0]} valet tray · ${M.layouts[d.layout][0]} · ${wood[0]}`, r5(s[3] * wood[1])]);
    if (d.text.trim()) L.push(["Engraving", M.textAdd, "text"]);
  } else if (kind === "sign") {
    const s = M.sizes[d.size]; L.push([`${s[0]} name sign · ${wood[0]}`, r5(s[3] * wood[1])]);
    if (M.shapes[d.shape][1]) L.push([M.shapes[d.shape][0], M.shapes[d.shape][1], "shape"]);
    if (M.fills[d.fill][1]) L.push([`${M.fills[d.fill][0]} paint fill`, M.fills[d.fill][1], "fill"]);
    if (M.icons[d.icon][1]) L.push([`${M.icons[d.icon][0]} icon`, M.icons[d.icon][1], "icon"]);
    if (d.border) L.push(["Carved border", M.border, "border"]);
    if (M.mounts[d.mount][1]) L.push([M.mounts[d.mount][0], M.mounts[d.mount][1], "mount"]);
  } else if (kind === "knife") {
    const s = M.sizes[d.size]; L.push([`Magnetic knife rack ${s[0]} · ${wood[0]}`, r5(s[3] * wood[1])]);
    if (M.mounts[d.mount][1]) L.push([M.mounts[d.mount][0], M.mounts[d.mount][1], "mount"]);
    if (d.text.trim()) L.push(["Engraving", M.textAdd, "text"]);
  } else if (kind === "coaster") {
    const n = +d.count; L.push([`${n} ${M.shapes[d.shape][0].toLowerCase()} coasters · ${wood[0]}`, r5(M.counts[d.count] * wood[1])]);
    if (M.rims[d.rim][1]) L.push([M.rims[d.rim][0], M.rims[d.rim][1], "rim"]);
    if (d.art) L.push([`Engraved art: ${ART[d.art].n}`, M.artAdd, "art"]);
    if (d.text.trim()) L.push(["Engraving", M.textAdd, "text"]);
  } else if (kind === "ornament") {
    const n = +d.count; L.push([`${n} × ${M.shapes[d.shape][0].toLowerCase()} ornament${n > 1 ? "s" : ""} · ${wood[0]}`, r5(M.counts[d.count] * (1 + (wood[1] - 1) * 0.5))]);
  } else {
    const n = +d.count; if (d.layout === "sig") { L.push([`Signature carrier · 4 glasses${n === 5 ? " + bonus center" : ""} · ${wood[0]}`, r5((M.counts[4] + M.layouts.sig[1]) * wood[1])]);
      if (M.seats[d.seat][1]) L.push([M.seats[d.seat][0] + " glass holes", M.seats[d.seat][1], "seat"]);
      if (d.chalk) L.push(["Chalkboard labels", M.chalk, "chalk"]); if (d.text.trim()) L.push(["Engraving", M.textAdd, "text"]); packLines(d, M, L);
      return { d, lines: L, total: L.reduce((a, l) => a + l[1], 0) }; }
    L.push([`${n}-glass flight tray · ${wood[0]}`, r5(M.counts[d.count] * wood[1])]);
    if (M.layouts[d.layout][1]) L.push([M.layouts[d.layout][0], M.layouts[d.layout][1], "layout"]);
    if (d.chalk) L.push(["Chalkboard labels", M.chalk, "chalk"]);
    if (M.seats[d.seat][1]) L.push([M.seats[d.seat][0] + " glass holes", M.seats[d.seat][1], "seat"]);
    if (d.text.trim()) L.push(["Engraving", M.textAdd, "text"]);
    packLines(d, M, L);
  }
  return { d, lines: L, total: L.reduce((a, l) => a + l[1], 0) };
}
export function makeSummary(kind, d) {
  const M = MAKE[kind]; if (!M) return {};
  if (CLIMB[kind]) return climbSummary(kind, d);
  if (kind === "plaque") return { product: M.name, size: M.sizes[d.size][0], wood: M.woods[d.wood][0], shape: M.shapes[d.shape][0], text: `${d.num}${d.street ? " · " + d.street : ""}`,
    fill: M.fills[d.fill][0], icon: M.icons[d.icon][0], mount: M.mounts[d.mount][0] };
  if (kind === "serving") return { product: M.name, size: M.sizes[d.size][0], wood: M.woods[d.wood][0], shape: d.shape === "state" ? `State: ${d.state}` : M.shapes[d.shape][0], handles: M.handles[d.handles][0], wells: M.divide[d.divide][0], text: d.text, art: d.art ? ART[d.art].n : "" };
  if (kind === "tap") return { product: `${d.qty} × tap handle`, size: `${M.shapes[d.shape][0]} · ${M.heights[d.height][0]}`, wood: M.woods[d.wood][0], text: [M.threads[d.thread][0], ...d.toppers.map(k => M.toppers[k][0])].join(" · ") + (d.text ? ` · "${d.text}"` : ""), method: M.shapes[d.shape][2] === "cnc" ? "CNC" : "Lathe (by hand)" };
  if (kind === "valet") return { product: M.name, size: M.sizes[d.size][0], wood: M.woods[d.wood][0], layout: M.layouts[d.layout][0], text: d.text };
  if (kind === "sign") return { product: M.name, size: M.sizes[d.size][0], wood: M.woods[d.wood][0], shape: M.shapes[d.shape][0], text: `${d.name}${d.sub ? " · " + d.sub : ""}`, fill: M.fills[d.fill][0], icon: M.icons[d.icon][0], mount: M.mounts[d.mount][0] };
  if (kind === "knife") return { product: M.name, size: M.sizes[d.size][0], wood: M.woods[d.wood][0], shape: M.shapes[d.shape][0], text: d.text, mount: M.mounts[d.mount][0] };
  if (kind === "coaster") return { product: `${d.count} coasters`, size: `${M.shapes[d.shape][0]} 4" · ${M.rims[d.rim][0]}`, wood: M.woods[d.wood][0], text: d.text, art: d.art ? ART[d.art].n : "" };
  if (kind === "ornament") return { product: `${d.count} × ornament`, size: `${M.shapes[d.shape][0]} 3"`, wood: M.woods[d.wood][0], text: `${d.l1} · ${d.l2}`, icon: M.icons[d.icon][0] };
  return { product: M.name, size: `${d.count} glasses · ${M.layouts[d.layout][0]}`, wood: M.woods[d.wood][0], glass: M.seats[d.seat][0] + (d.seat === "rest" ? "" : " · " + M.glasses[d.glass][0]), text: d.text, chalk: d.chalk ? "yes" : "no", packs: packNote(d, M) };
}

/* ---------- small single-stroke icons in a -1..1 box ---------- */
const arc = (cx, cy, r, a0, a1, n = 16) => Array.from({ length: n + 1 }, (_, i) => { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
const ICONS = {
  mountain: () => [[[-1, -0.7], [-0.35, 0.45], [-0.05, 0.05], [0.3, 0.75], [1, -0.7]], [[0.12, 0.42], [0.3, 0.3], [0.45, 0.45]]],
  wave: () => [0, 1].map(k => Array.from({ length: 33 }, (_, i) => { const x = -1 + i / 16; return [x, (k ? -0.35 : 0.25) + 0.28 * Math.sin(x * Math.PI * 1.5)]; })),
  leaf: () => [[...arc(0.9, -0.9, 1.7, 110, 160, 14)], [...arc(-0.9, 0.9, 1.7, -70, -20, 14)], [[-0.75, -0.75], [0.8, 0.8]]],
  sun: () => [closed(circle(0, 0, 0.42, 28)), ...Array.from({ length: 8 }, (_, i) => { const a = i * Math.PI / 4; return [[0.62 * Math.cos(a), 0.62 * Math.sin(a)], [0.95 * Math.cos(a), 0.95 * Math.sin(a)]]; })],
  paw: () => [closed(circle(0, -0.35, 0.42, 24)), ...[[-0.62, 0.2], [-0.22, 0.6], [0.22, 0.6], [0.62, 0.2]].map(([x, y]) => closed(circle(x, y, 0.2, 14)))],
  snow: () => [0, 1, 2].flatMap(i => { const a = i * Math.PI / 3, c = Math.cos(a), sn = Math.sin(a), R = (x, y) => [x * c - y * sn, x * sn + y * c];
    return [[R(-1, 0), R(1, 0)], ...[1, -1].flatMap(e => [[R(e * 0.55, 0.22), R(e * 0.72, 0), R(e * 0.55, -0.22)]])]; }),
  tree: () => [closed([[0, 1], [0.5, 0.3], [0.25, 0.3], [0.7, -0.4], [0.15, -0.4], [0.15, -0.8], [-0.15, -0.8], [-0.15, -0.4], [-0.7, -0.4], [-0.25, 0.3], [-0.5, 0.3]])],
  heart: () => [closed(Array.from({ length: 40 }, (_, i) => { const t = i / 40 * 2 * Math.PI; return [Math.sin(t) ** 3, (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 16 + 0.1]; }))],
  house: () => [closed([[-0.75, -0.8], [-0.75, 0.15], [0, 0.85], [0.75, 0.15], [0.75, -0.8]]), closed([[-0.2, -0.8], [-0.2, -0.25], [0.2, -0.25], [0.2, -0.8]])],
  star: () => [closed(Array.from({ length: 10 }, (_, i) => { const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 0.42 : 1; return [r * Math.cos(a), r * Math.sin(a)]; }))]
};
const iconLines = (k, cx, cy, s) => (ICONS[k] ? ICONS[k]() : []).map(l => l.map(([x, y]) => [cx + x * s, cy + y * s]));

/* ---------- outlines ---------- */
const ellipse = (cx, cy, rx, ry, n = 72) => Array.from({ length: n }, (_, i) => [cx + rx * Math.cos(i / n * 2 * Math.PI), cy + ry * Math.sin(i / n * 2 * Math.PI)]);
function archRect(W, H, r0 = 8) {   // flat bottom with small corners, arched top (rise = ~W/4)
  const rise = Math.min(H * 0.45, W * 0.28), low = rrect(0, 0, W, H - rise, r0).filter(p => p[1] < (H - rise) / 2), P = [...low.filter(p => p[0] < W / 2), ...low.filter(p => p[0] > W / 2)];   // bottom-left corner, then bottom-right, so the outline runs one way round
  const R = (W * W / 4 + rise * rise) / (2 * rise), cy = H - R, a = Math.asin((W / 2) / R) * 180 / Math.PI;
  P.push([W, H - rise]); for (let i = 1; i < 40; i++) { const t = (90 - a) + (2 * a) * i / 40; P.push([W / 2 + R * Math.cos(t * Math.PI / 180), cy + R * Math.sin(t * Math.PI / 180)]); } P.push([0, H - rise]);
  return P;
}
const ccw = P => (area(P) < 0 ? P.slice().reverse() : P);
const part = (label, wood, W, H, T) => ({ key: "board", label, wood, W: +W.toFixed(2), H: +H.toFixed(2), T, holes: [], holeDepth: 0, pockets: [], hogs: [], lines: [], dots: [], rims: [], outlines: [], grooves: [], text: [], textTop: null, cutTool: "e14" });
function finish(p, poly) { const Q = ccw(poly); p.outlines.push({ poly: Q, tabs: tabsOn(Q, 4) }); p.rims.push(closed(offsetPoly(Q, TIP))); p.outline = Q; return p; }

/* ---------- geometry ---------- */
export function makePart(kind, d0) {
  const d = cleanMake(kind, d0), M = MAKE[kind];
  if (CLIMB[kind]) return climbPart(kind, d);
  if (kind === "plaque") {
    const s = M.sizes[d.size]; let W = s[1] * IN, H = s[2] * IN; if (d.orient === "v") [W, H] = [H, W];
    const T = 19.05, p = part("Plaque", d.wood, W, H, T), m = Math.min(W, H);
    const poly = d.shape === "oval" ? ellipse(W / 2, H / 2, W / 2, H / 2) : d.shape === "arch" ? archRect(W, H) : rrect(0, 0, W, H, d.shape === "soft" ? m * 0.16 : 5, 10);
    finish(p, poly);
    const inset = d.shape === "oval" ? 0.17 : 0.11, bx0 = W * inset, bx1 = W - W * inset, by0 = H * (d.shape === "oval" ? 0.18 : 0.12);
    const byTop = d.shape === "arch" ? H - Math.min(H * 0.45, W * 0.28) * 0.35 - H * 0.08 : H - H * (d.shape === "oval" ? 0.18 : 0.12);
    const boxW = bx1 - bx0, boxH = byTop - by0, hasSt = !!d.street.trim(), icon = d.icon !== "none";
    const stH = hasSt ? Math.min(22, Math.max(10, boxH * 0.16)) : 0, gap = hasSt ? stH * 0.7 : 0;
    let numH = Math.min(boxH - stH - gap, 140), iconS = 0, iconAt = null;
    const vert = d.orient === "v";
    if (icon && vert) { iconS = Math.min(boxW * 0.22, numH * 0.22); numH -= iconS * 2 + gap; }
    const grooveR = (d.weight === "bold" ? 9.5 : 6.35) / 2, numW = icon && !vert ? boxW - numH * 0.95 : boxW;
    const NL = engraveLines(d.num, d.font, 0, 0, numH, numW - grooveR * 2);
    const realH = NL.h, blockH = realH + (hasSt ? gap + stH : 0) + (icon && vert ? iconS * 2 + gap : 0);
    let y = by0 + (boxH - blockH) / 2;
    const stY = hasSt ? y + stH / 2 : 0; if (hasSt) y += stH + gap;
    const numCy = y + realH / 2; y += realH;
    const numCx = icon && !vert ? W / 2 + numH * 0.45 : W / 2;
    if (icon) { if (vert) iconAt = [W / 2, y + gap + iconS, iconS]; else { iconS = Math.min(realH * 0.42, 60); iconAt = [numCx - NL.w / 2 - iconS - grooveR - 10, numCy, iconS]; } }
    const off = d.weight === "bold" ? [[0, 0], [1.6, 0], [-1.6, 0], [0, 1.6], [0, -1.6]] : [[0, 0]];
    for (const l of NL.lines) if (l.pts.length > 1) for (const [ox, oy] of off) p.grooves.push({ pts: l.pts.map(([x, yy]) => [numCx + x + ox, numCy + yy + oy]), depth: 4 });
    if (hasSt) { const SL = engraveLines(d.street, d.streetFont, W / 2, stY, stH, boxW); for (const l of SL.lines) if (l.pts.length > 1) p.lines.push({ pts: l.pts, depth: Math.min(1.6, stH * 0.08) }); }
    if (iconAt) for (const l of iconLines(d.icon, ...iconAt)) p.lines.push({ pts: l, depth: 1.5 });
    if (d.border) p.lines.push({ pts: closed(offsetPoly(p.outline, -Math.max(9, m * 0.055))), depth: 1.0 });
    p.fill = M.fills[d.fill][2]; p.layout = { numCx, numCy, numH: realH, grooveW: grooveR * 2 };
    p.pack = [`Mount: ${M.mounts[d.mount][0]}`, d.fill !== "none" ? `Paint the carved number + street ${M.fills[d.fill][0].toLowerCase()} sand face after it dries` : "Natural: no paint",
      "Finish: natural oil (no chemical sealers), edges and back too", d.mount === "keyhole" ? "Route 2 keyhole slots on the back by hand, 1/3 in from each end" : ""].filter(Boolean);
    return p;
  }
  if (kind === "serving" && d.shape === "state") return statePart(d, M);
  if (kind === "serving") {
    const s = M.sizes[d.size], W = s[1] * IN, H = s[2] * IN, T = 19.05, p = part("Serving tray", d.wood, W, H, T), dep = M.depth[d.depth][2];
    const poly = d.shape === "oval" ? ellipse(W / 2, H / 2, W / 2, H / 2) : d.shape === "stadium" ? rrect(0, 0, W, H, H / 2 - 0.01, 18) : rrect(0, 0, W, H, 22, 10);
    finish(p, poly);
    const rim = 20, hz = d.handles === "cut" ? 52 : 0;          // hand-hold zone at each short end
    let inner;
    if (d.shape === "oval") inner = ellipse(W / 2, H / 2, W / 2 - rim - hz * 0.8, H / 2 - rim);
    else if (d.shape === "stadium") inner = rrect(rim + hz, rim, W - 2 * (rim + hz), H - 2 * rim, (H - 2 * rim) / 2 - 0.01, 16);
    else inner = rrect(rim + hz, rim, W - 2 * (rim + hz), H - 2 * rim, 20, 10);
    const wells = [];
    if (d.divide === "two") { const xs = inner.map(q => q[0]), x0 = Math.min(...xs), x1 = Math.max(...xs), mid = (x0 + x1) / 2, wall = 16;
      if (d.shape === "rect") { const r = 20; wells.push(rrect(x0, rim, mid - wall / 2 - x0, H - 2 * rim, r, 10), rrect(mid + wall / 2, rim, x1 - mid - wall / 2, H - 2 * rim, r, 10)); }
      else { const h = H - 2 * rim, r = Math.min(h / 2 - 0.01, (mid - wall / 2 - x0) / 2 - 0.01); wells.push(rrect(x0, rim, mid - wall / 2 - x0, h, r, 14), rrect(mid + wall / 2, rim, x1 - mid - wall / 2, h, r, 14)); } }
    else wells.push(inner);
    for (const w of wells) { p.hogs.push({ poly: ccw(w), depth: dep, label: "Tray well" }); }
    if (d.handles === "cut") { const sw = 92, sh = 26; for (const cx of [rim + hz / 2 - 2, W - rim - hz / 2 + 2]) { const sl = rrect(cx - sh / 2, H / 2 - sw / 2, sh, sw, sh / 2 - 0.01, 10); p.pockets.push({ poly: ccw(sl), depth: T + 0.3, label: "Hand-hold" }); } }
    if (d.handles === "brass") { for (const x of [7.5, W - 7.5]) for (const yy of [H / 2 - 48, H / 2 + 48]) p.holes.push([x, yy]); p.holeDepth = 10; }
    if (d.text.trim()) { const w0 = wells[wells.length - 1], xs = w0.map(q => q[0]), cx = (Math.min(...xs) + Math.max(...xs)) / 2, EL = engraveLines(d.text, d.font, wells.length > 1 ? W / 2 : cx, rim / 2 + 0.5, Math.min(11, rim * 0.55), W * 0.5);
      for (const l of EL.lines) if (l.pts.length > 1) p.lines.push({ pts: l.pts, depth: 0.9 }); }
    if (d.art) { const w0 = wells[0], xs = w0.map(q => q[0]), ys = w0.map(q => q[1]), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2, sz = Math.min(140, (Math.max(...ys) - Math.min(...ys)) * 0.55);
      for (const l of artLines(d.art, cx, cy, sz)) p.lines.push({ pts: l, depth: 1.0, top: T - dep }); }   // on the well floor: the well is hogged before the V-bit runs
    p.pack = [d.handles === "brass" ? "Fit 2 brass bar handles over the pilot holes at each end" : "", "Finish: food-safe mineral oil + beeswax"].filter(Boolean);
    return p;
  }
  if (kind === "valet") return valetPart(d, M);
  if (kind === "ornament") return ornamentPart(d, M);
  if (kind === "sign") return signPart(d, M);
  if (kind === "knife") return knifePart(d, M);
  if (kind === "coaster") return coasterPart(d, M);
  // flight
  if (d.layout === "sig") return sigFlight(d, M);
  const n = +d.count, T = 19.05, base = M.glasses[d.glass][1];
  const D = d.seat === "rest" ? M.restD : d.seat === "through" ? base + 6 : base + 2.5, depth = d.seat === "rest" ? M.restDepth : d.seat === "through" ? T + 0.3 : 9, fit = flightFit(d, n, M), gap = fit.gap, edge = fit.edge;
  let cols = d.layout === "grid" ? Math.ceil(n / 2) : n, rows = d.layout === "grid" ? 2 : 1;
  const pitch = D + gap, chalkH = d.chalk ? 14 : 0, rowH = D + (d.chalk ? chalkH + 8 : 0);
  const handle = fit.handle, rise = d.layout === "arc" ? Math.min(30, pitch * 0.45) : 0;
  const bodyW = cols * pitch - gap + 2 * edge, H = rows * rowH + (rows - 1) * gap + 2 * edge + rise, W = bodyW + handle;
  const p = part("Flight tray", d.wood, W, H, T);
  let poly;
  if (d.layout === "paddle") { const r = 18, hw = 40, hy0 = H / 2 - hw / 2;
    poly = ccw([...arc(r, r, r, 180, 270, 8), ...arc(bodyW - r, r, r, 270, 360, 8), [bodyW, hy0 - 6], ...arc(bodyW + 6, hy0 - 6, 6, 180, 90, 5).slice(1), [W - hw / 2, hy0],
      ...arc(W - hw / 2, H / 2, hw / 2, -90, 90, 16).slice(1, -1), [W - hw / 2, hy0 + hw], ...arc(bodyW + 6, hy0 + hw + 6, 6, 270, 180, 5), [bodyW, hy0 + hw + 6],
      ...arc(bodyW - r, H - r, r, 0, 90, 8), ...arc(r, H - r, r, 90, 180, 8)]);
  } else poly = rrect(0, 0, W, H, d.layout === "arc" ? H * 0.3 : 18, 10);
  finish(p, poly);
  const spots = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const k = r * cols + c; if (k >= n) break;
    const shift = rows === 2 && r === 1 && n % 2 ? pitch / 2 : 0, x = edge + D / 2 + c * pitch + shift, t = cols > 1 ? c / (cols - 1) : 0.5;
    const yTop = H - edge - rise * (1 - 4 * (t - 0.5) ** 2) * 0 - r * (rowH + gap), y = yTop - D / 2 - (d.layout === "arc" ? rise * 4 * (t - 0.5) ** 2 : 0);
    spots.push([x, y]); }
  for (const [x, y] of spots) { const c = circle(x, y, D / 2, 48); p.pockets.push({ poly: c, depth, label: "Glass rings" });
    if (d.chalk) p.pockets.push({ poly: rrect(x - D / 2 + 2, y - D / 2 - 8 - chalkH, D - 4, chalkH, 3, 6), depth: 1.2, label: "Chalk labels" }); }
  if (d.text.trim()) { const EL = d.layout === "paddle" ? engraveLines(d.text, d.font, bodyW + (handle - 20) / 2, H / 2, 12, handle - 34) : engraveLines(d.text, d.font, bodyW / 2, edge / 2 + 1, Math.min(12, edge * 0.5), bodyW * 0.7);
    for (const l of EL.lines) if (l.pts.length > 1) p.lines.push({ pts: l.pts, depth: 0.9 }); }
  p.spots = spots; p.glassD = d.seat === "rest" ? base : d.seat === "through" ? base + 9 : D - 2.5; p.seat = d.seat;
  p.pack = [packNote(d, M), d.chalk ? "Chalkboard paint in the label strips (2 coats), cure 24 h, include a chalk pencil" : "", "Finish: food-safe oil + wax"].filter(Boolean);
  return p;
}

/* ---------- state-shaped serving tray: north up, fit inside the size's box, one well inset 24 mm ---------- */
function statePart(d, M) {
  const S = STATES[d.state], s = M.sizes[d.size], BW = s[1] * IN, BH = Math.max(s[2], s[1] * 0.8) * IN, k = Math.min(BW / S.w, BH / S.h);
  const xs = S.pts.map(q => q[0]), ys = S.pts.map(q => q[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), tr = P => P.map(([x, y]) => [(x - x0) * k, (y - y0) * k]);
  const W = S.w * k, H = S.h * k, T = 19.05, p = part(`${d.state} serving tray`, d.wood, W, H, T); finish(p, tr(S.pts));
  if (S.well) p.pockets.push({ poly: ccw(tr(S.well)), depth: M.depth[d.depth][2], label: "Tray well", free: true });
  if (d.handles === "brass") { const cy = H / 2; for (const x of [9, W - 9]) for (const yy of [cy - 40, cy + 40]) p.holes.push([x, yy]); p.holeDepth = 10; }
  if (d.text.trim()) { const EL = engraveLines(d.text, d.font, W / 2, H * 0.5, Math.min(14, W * 0.03), W * 0.5); for (const l of EL.lines) if (l.pts.length > 1) p.lines.push({ pts: l.pts, depth: 0.9 }); }
  p.pack = [d.handles === "brass" ? "Brass handles: check the pilot holes land on solid rim" : "", S.multi ? `${d.state}: main landmass only` : "", "Finish: food-safe mineral oil + beeswax"].filter(Boolean);
  return p;
}

/* ---------- valet / nightstand dock: one slab, wells sized for real things ---------- */
function valetPart(d, M) {
  const s = M.sizes[d.size], W = s[1] * IN, H = s[2] * IN, T = 19.05, p = part("Valet tray", d.wood, W, H, T), m = 14, dep = 12;
  finish(p, rrect(0, 0, W, H, 16, 10));
  const well = (x, y, w, h, r, label, depth = dep) => p.pockets.push({ poly: rrect(x, y, w, h, Math.min(r, w / 2 - 0.01, h / 2 - 0.01), 10), depth, label });
  const iw = W - 2 * m, ih = H - 2 * m;
  if (d.layout === "dock") {   // phone slot along the back, watch dish, keys/wallet well, coin dish
    well(m, H - m - 16, iw, 16, 8, "Phone slot", 15);
    const r = Math.min(30, (ih - 16 - 10) / 2 - 2); p.pockets.push({ poly: circle(m + r + 2, m + r + 2, r, 48), depth: 10, label: "Watch dish" });
    well(m + 2 * r + 14, m, iw - 2 * r - 14 - 70, ih - 16 - 10, 12, "Keys + wallet");
    p.pockets.push({ poly: circle(W - m - 32, m + (ih - 26) / 2, Math.min(30, (ih - 26) / 2), 48), depth: 8, label: "Coin dish" });
  } else if (d.layout === "desk") {   // pen trough, card well, phone slot, clip dish
    well(m, H - m - 16, iw, 16, 8, "Phone slot", 15);
    well(m, m, 26, ih - 26, 13, "Pen trough");
    well(m + 38, m, iw * 0.45, ih - 26, 10, "Notes + cards");
    p.pockets.push({ poly: circle(W - m - 30, m + (ih - 26) / 2, Math.min(28, (ih - 26) / 2), 48), depth: 8, label: "Clip dish" });
  } else p.hogs.push({ poly: ccw(rrect(m, m, iw, ih, 14, 10)), depth: 12, label: "Catch-all well" });
  if (d.text.trim()) { const EL = engraveLines(d.text, d.font, W / 2, m / 2 + 0.5, Math.min(8, m * 0.55), W * 0.6); for (const l of EL.lines) if (l.pts.length > 1) p.lines.push({ pts: l.pts, depth: 0.8 }); }
  p.pack = ["Finish: natural oil + wax", "Felt dots on the bottom"];
  return p;
}

/* ---------- name signs: one big V-carved name, a small line under it, maybe a little picture ---------- */
const hexPts = (cx, cy, F) => { const r = F / Math.sqrt(3); return Array.from({ length: 6 }, (_, k) => [cx + r * Math.cos(k * Math.PI / 3), cy + r * Math.sin(k * Math.PI / 3)]); };
function signPart(d, M) {
  const s = M.sizes[d.size], W = s[1] * IN, T = 19.05, arch = d.shape === "arch", H = s[2] * IN * (arch ? 1.35 : 1), p = part("Name sign", d.wood, W, H, T);
  finish(p, d.shape === "round" ? rrect(0, 0, W, H, H / 2 - 0.01, 20) : arch ? archRect(W, H) : rrect(0, 0, W, H, d.shape === "soft" ? H * 0.14 : 4, 10));
  const mx = d.shape === "round" ? H * 0.34 : W * 0.06, top = arch ? H - Math.min(H * 0.45, W * 0.28) * 0.45 : H, sub = d.sub.trim(), icon = d.icon !== "none";
  const subH = sub ? Math.min(13, Math.max(8.5, H * 0.1)) : 0, gap = sub ? H * 0.13 : 0, icS = icon ? Math.min(H * 0.19, 24) : 0, icW = icon ? icS * 2 + 12 : 0;
  const N = engraveLines(d.name, d.font, 0, 0, H * (sub ? 0.38 : 0.48), W - 2 * mx - icW), dep = Math.min(3.6, Math.max(1.3, N.h * 0.055));
  const block = N.h + (sub ? gap + subH : 0), y0 = (top - block) / 2, cy = y0 + (sub ? subH + gap : 0) + N.h / 2, cx = W / 2 + icW / 2;
  for (const l of N.lines) if (l.pts.length > 1) p.lines.push({ pts: l.pts.map(([x, y]) => [cx + x, cy + y]), depth: dep });
  if (sub) for (const l of engraveLines(sub, "modern", W / 2, y0 + subH / 2, subH, W - 2 * mx).lines) if (l.pts.length > 1) p.lines.push({ pts: l.pts, depth: 0.9 });
  if (icon) for (const l of iconLines(d.icon, cx - N.w / 2 - 12 - icS, cy, icS)) p.lines.push({ pts: l, depth: 1.4 });
  if (d.border) p.lines.push({ pts: closed(offsetPoly(p.outline, -Math.max(7, H * 0.06))), depth: 1.0 });
  if (d.mount === "rope") { p.holes.push([W * 0.06 + (d.shape === "round" ? H * 0.2 : 0), arch ? H - Math.min(H * 0.45, W * 0.28) - 12 : H - 12], [W - W * 0.06 - (d.shape === "round" ? H * 0.2 : 0), arch ? H - Math.min(H * 0.45, W * 0.28) - 12 : H - 12]); p.holeDepth = T + 0.3; }
  p.fill = M.fills[d.fill][2]; p.mark = "On the back";
  p.pack = [`Mount: ${M.mounts[d.mount][0]}`, d.mount === "keyhole" ? "Route 2 keyhole slots on the back by hand, 1/3 in from each end" : d.mount === "rope" ? "Open the 2 pilot holes to 1/4\", tie a natural rope hanger" : "Sand the bottom edge dead flat so it stands", d.fill !== "none" ? `Paint the carving ${M.fills[d.fill][0].toLowerCase()}, sand the face after it dries` : "", "Finish: natural oil + wax"].filter(Boolean);
  return p;
}

/* ---------- magnetic knife rack: magnets hide in a channel milled from the back, 1/8" of wood in front ---------- */
function knifePart(d, M) {
  const s = M.sizes[d.size], W = s[1] * IN, H = s[2] * IN, T = 19.05, p = part("Knife rack (front)", d.wood, W, H, T);
  finish(p, rrect(0, 0, W, H, d.shape === "round" ? H / 2 - 0.01 : d.shape === "soft" ? 12 : 3, d.shape === "round" ? 20 : 10));
  const end = d.shape === "round" ? 34 : 22;
  if (d.mount === "screws") { p.holes.push([end * 0.62, H / 2], [W - end * 0.62, H / 2]); p.holeDepth = T + 0.3; }
  if (d.text.trim()) for (const l of engraveLines(d.text, d.font, W / 2, 11, 8, W * 0.5).lines) if (l.pts.length > 1) p.lines.push({ pts: l.pts, depth: 0.8 });
  const b = part("Knife rack (back)", d.wood, W, H, T); b.outline = p.outline; b.chamfer = 0;
  b.pockets.push({ poly: rrect(end, H / 2 - 13.5, W - 2 * end, 27, 6, 8), depth: +(T - M.face).toFixed(2), label: "Magnet channel", noChamfer: true });
  p.back = b; p.knives = +s[0].match(/holds (\d)/)[1];
  p.pack = ["Back first: clamp the blank face down, cut the magnet channel, then flip it end for end against the same corner stop",
    `Magnets: lay 1" wide neodymium bars end to end in the channel (alternate poles), flood with epoxy, let it cure 24 h, sand flush`, d.mount === "screws" ? "Open the 2 end holes and countersink for the brass screws" : "Route 2 keyhole slots by hand in the 1\" band above the magnet channel, 2\" in from each end", "Finish: food-safe mineral oil + beeswax"];
  return p;
}

/* ---------- coasters: 4" pieces from 3/8" stock, up to 8 on one blank ---------- */
function coasterPart(d, M) {
  const n = +d.count, S = 101.6, gap = 14, cols = n === 6 ? 3 : 4, rows = Math.ceil(n / cols), T = 9.525, W = cols * S + (cols - 1) * gap + 2, H = rows * S + (rows - 1) * gap + 2;
  const p = part(`${n} coasters`, d.wood, W, H, T), well = d.rim === "well" ? 2.2 : 0;
  for (let k = 0; k < n; k++) { const cx = 1 + S / 2 + (k % cols) * (S + gap), cy = H - 1 - S / 2 - Math.floor(k / cols) * (S + gap);
    const Q = ccw(d.shape === "round" ? circle(cx, cy, S / 2, 72) : d.shape === "hex" ? hexPts(cx, cy, S * 0.866) : rrect(cx - S / 2, cy - S / 2, S, S, 12, 10));
    p.outlines.push({ poly: Q, tabs: tabsOn(Q, 3) }); p.rims.push(closed(offsetPoly(Q, TIP)));
    if (well) p.pockets.push({ poly: ccw(d.shape === "round" ? circle(cx, cy, S / 2 - 8, 60) : d.shape === "hex" ? hexPts(cx, cy, S * 0.866 - 16) : rrect(cx - S / 2 + 8, cy - S / 2 + 8, S - 16, S - 16, 7, 8)), depth: well, label: "Coaster well" });
    const txtv = d.text.trim(), aS = txtv ? 40 : 54, ay = txtv && d.art ? cy + 9 : cy;
    if (d.art) for (const l of artLines(d.art, cx, ay, aS)) p.lines.push({ pts: l, depth: 0.8, top: T - well });
    if (txtv) for (const l of engraveLines(txtv, d.font, cx, d.art ? cy - 24 : cy, d.art ? 8 : 15, 72).lines) if (l.pts.length > 1) p.lines.push({ pts: l.pts, depth: d.art ? 0.7 : 1, top: T - well });
  }
  p.outline = p.outlines[0].poly; p.chamfer = 0;
  p.pack = ["Stamp the Handgrain mark by hand on the back of one coaster", `${n} coasters: 4 cork dots under each`, "Finish: natural oil + 2 coats of wax so rings wipe off"];
  return p;
}

/* ---------- ornaments: 3" pieces from 3/8" stock, laid out on one blank, each with a ribbon hole ---------- */
function ornShape(k, cx, cy, R) {
  if (k === "star") return Array.from({ length: 10 }, (_, i) => { const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? R * 0.5 : R; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
  if (k === "tree") return [[cx, cy + R], [cx + R * 0.45, cy + R * 0.35], [cx + R * 0.25, cy + R * 0.35], [cx + R * 0.7, cy - R * 0.35], [cx + R * 0.15, cy - R * 0.35], [cx + R * 0.15, cy - R], [cx - R * 0.15, cy - R], [cx - R * 0.15, cy - R * 0.35], [cx - R * 0.7, cy - R * 0.35], [cx - R * 0.25, cy + R * 0.35], [cx - R * 0.45, cy + R * 0.35]];
  if (k === "heart") return Array.from({ length: 64 }, (_, i) => { const t = i / 64 * 2 * Math.PI, x = 16 * Math.sin(t) ** 3, y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t); return [cx + x * R / 17, cy + y * R / 17 + R * 0.12]; });
  return circle(cx, cy, R, 72);
}
function ornamentPart(d, M) {
  const n = +d.count, R = 38.1, gap = 18, cols = Math.min(n, 3), rows = Math.ceil(n / cols), T = 9.525;
  const W = cols * 2 * R + (cols - 1) * gap + 2, H = rows * 2 * R + (rows - 1) * gap + 2, p = part(`${n} ornament${n > 1 ? "s" : ""}`, d.wood, W, H, T);
  p.holeDepth = T + 0.3; p.spotsOrn = [];
  for (let k = 0; k < n; k++) { const c = k % cols, r = Math.floor(k / cols), cx = 1 + R + c * (2 * R + gap), cy = H - 1 - R - r * (2 * R + gap);
    const poly = ornShape(d.shape, cx, cy, R); const Q = ccw(poly); p.outlines.push({ poly: Q, tabs: tabsOn(Q, 3) }); p.rims.push(closed(offsetPoly(Q, TIP)));
    const hy = d.shape === "star" ? cy + R * 0.72 : d.shape === "tree" ? cy + R * 0.78 : d.shape === "heart" ? cy + R * 0.55 : cy + R - 7; p.holes.push([cx, hy]);
    const inner = d.shape === "star" ? 0.45 : d.shape === "tree" ? 0.5 : 0.78, tw = R * 2 * inner;
    if (d.icon !== "none") for (const l of iconLines(d.icon, cx, cy + R * 0.32, R * 0.2)) p.lines.push({ pts: l, depth: 0.7 });
    for (const [txtv, yy, hh, f] of [[d.l1, cy - R * 0.05, R * 0.24, d.font], [d.l2, cy - R * 0.38, R * 0.15, "classic"]]) { if (!String(txtv).trim()) continue;
      const EL = engraveLines(txtv, f, cx, yy, hh, tw); for (const l of EL.lines) if (l.pts.length > 1) p.lines.push({ pts: l.pts, depth: 0.6 }); }
    p.spotsOrn.push([cx, cy]);
  }
  if (p.outlines.length) p.outline = p.outlines[0].poly;
  p.cutTool = "e14"; p.chamfer = 0;
  p.pack = [`${n} ornament${n > 1 ? "s" : ""}: tie a natural twine loop through each hole`, "Finish: natural oil, buff"];
  return p;
}

/* ---------- Jack's Signature flight carrier (traced from his Easel design, curves smoothed) ----------
   4 glasses + a bonus 5th in the middle, all inside a spill well. Beer-card slot with 1–4 dots so the card maps to the glasses.
   Left: hang hole inside a finger-grip indent. Right: thumb hole for one-hand carry. */
function sigFlight(d, M) {
  const W = 300, H = 188, T = 19.05, p = part("Flight carrier (signature)", d.wood, W, H, T);
  const rc = 14, tabX = 15, bx = 28, hx0 = 236, hR = 284, hy0 = 40, hy1 = 150;
  const P = [
    ...arc(bx + rc, rc, rc, 180, 270, 8),                                  // bottom-left
    [hx0 - 18, 0], ...arc(hx0 - 18, 18, 18, 270, 300, 4).slice(1),          // into the waist
    ...cubic([hx0 - 9, 2.4], [hx0 + 14, 9], [hR - 6, hy0 - 22], [hR, hy0], 14).slice(1),
    [hR, hy1], ...cubic([hR, hy1], [hR - 6, hy1 + 22], [hx0 + 14, H - 9], [hx0 - 9, H - 2.4], 14).slice(1),
    ...arc(hx0 - 18, H - 18, 18, 60, 90, 4).slice(1), [bx + rc, H],
    ...arc(bx + rc, H - rc, rc, 90, 180, 8).slice(1),
    [bx, 134], ...arc(bx - 7, 134, 7, 0, -90, 5).slice(1), [tabX + 7, 127], ...arc(tabX + 7, 120, 7, 90, 180, 5).slice(1),
    [tabX, 70], ...arc(tabX + 7, 70, 7, 180, 270, 5).slice(1), [bx - 7, 63], ...arc(bx - 7, 56, 7, 90, 0, 5).slice(1), [bx, 56]
  ];
  finish(p, P.filter((q, i, a) => i === 0 || Math.hypot(q[0] - a[i - 1][0], q[1] - a[i - 1][1]) > 0.05));
  const wx0 = 50, wy0 = 17, ww = 166, wh = 156, well = rrect(wx0, wy0, ww, wh, 10, 8);
  p.hogs.push({ poly: ccw(well), depth: 3.5, label: "Spill well" });
  const D = 54, cx = wx0 + ww / 2, cy = wy0 + wh / 2, dx = 42, dy = 39;   // rings fit 2-1/8" taster bases (Jack's glasses); 4 mm wall to the bonus ring
  const spots = [[cx - dx, cy + dy], [cx + dx, cy + dy], [cx - dx, cy - dy], [cx + dx, cy - dy]];
  const sD = d.seat === "rest" ? M.restD : d.seat === "through" ? D + 4 : D, sDep = d.seat === "rest" ? M.restDepth : d.seat === "through" ? T + 0.3 : 13;
  for (const [x, y] of spots) p.pockets.push({ poly: circle(x, y, sD / 2, 48), depth: sDep, label: "Glass rings" });
  if (d.count === "5" && d.seat === "fit") { p.pockets.push({ poly: circle(cx, cy, D / 2 - 1, 48), depth: 8, label: "Glass rings" }); spots.push([cx, cy]); }
  // dots: 1 and 2 at the top, 3 and 4 at the bottom, next to their glasses (V-bit cones)
  const dot = (x, y) => p.dots.push({ x, y, depth: 2.4 });
  dot(40, 168); [168, 160].forEach(y => dot(226, y)); [36, 28, 20].forEach(y => dot(40, y)); [44, 36, 28, 20].forEach(y => dot(226, y));
  p.pockets.push({ poly: rrect(228, 120, 46, 7.2, 3.5, 6), depth: 9, label: "Beer card slot" });
  p.pockets.push({ poly: rrect(234, 54, 30, 42, 13, 10), depth: T + 0.3, label: "Thumb hole" });
  p.pockets.push({ poly: rrect(25, 72, 9, 46, 4.4, 8), depth: 2.5, label: "Grip indent" });
  p.pockets.push({ poly: circle(29.5, 95, 4.2, 24), depth: T + 0.3, label: "Hang hole" });
  if (d.text.trim()) { const EL = engraveLines(d.text, d.font, 252, 148, 9, 52); for (const l of EL.lines) if (l.pts.length > 1) p.lines.push({ pts: l.pts, depth: 0.8 }); }
  p.spots = spots; p.glassD = d.seat === "through" ? D + 9 : D - 2.5; p.seat = d.seat;
  p.pack = ["Beer card: 4 rows marked with 1–4 dots, stands in the slot", packNote(d, M), "Finish: food-safe oil + wax, extra coat in the spill well"].filter(Boolean);
  return p;
}
const cubic = (a, b, c, e, n = 12) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, u = 1 - t; return [u * u * u * a[0] + 3 * u * u * t * b[0] + 3 * u * t * t * c[0] + t * t * t * e[0], u * u * u * a[1] + 3 * u * u * t * b[1] + 3 * u * t * t * c[1] + t * t * t * e[1]]; });

/* ---------- cut files: gamekit jobs + a surfacing-bit hog for big tray wells ---------- */
function hogJob(p, title) {
  const j = new Job("surf", `${title} · Hog the tray well (surfacing bit)`, p), t = j.t, T = p.T, warn = [];
  for (const h of p.hogs) { const paths = pocketPaths(h.poly, t); if (!paths) { warn.push(h.label + " too small for the surfacing bit"); continue; }
    let lv = 0; while (lv < h.depth - 1e-6) { lv = Math.min(h.depth, lv + t.doc); for (const pp of paths) j.path(pp, T - lv); } }
  if (p.hogs.length) j.L.push(`( ${p.hogs.length} well${p.hogs.length > 1 ? "s" : ""} · walls finish straight, corners = bit radius ${(t.d / 2).toFixed(1)} mm or the drawn radius, whichever is bigger )`);
  return { ...j.end(), warn };
}
export function makeJobs(kind, d, id = "") {
  const p = makePart(kind, d), title = `${id} ${MAKE[kind].name}`.trim(), J = jobsFor(p, title);
  if (p.back) J.back = { ...jobsFor(p.back, `${title} · BACK FACE, cut this first`).e14 };
  if (p.hogs.length) J.surf = hogJob(p, title);
  return { part: p, jobs: J, minutes: partMinutes(J) };
}
export const MAKE_JOB_NAMES = { back: "Magnet channel (back face, first)", surf: "Hog the tray well", e18: "Pilot holes", v90: "Engrave lines + text", e14: "Carve, pockets, then cut out", round: "Roundover edges" };

/* ---------- plain shop preview (admin): outline, wells, pockets, carving ---------- */
export function partSVG(p) {
  const y = v => p.H - v, pth = P => "M" + P.map(q => `${q[0].toFixed(1)} ${y(q[1]).toFixed(1)}`).join("L"), Z = P => pth(P) + "Z";
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-6 -6 ${p.W + 12} ${p.H + 12}">${(p.outlines?.length ? p.outlines.map(o => o.poly) : [p.outline]).map(o => `<path d="${Z(o)}" fill="#d9b98c" stroke="#7a5a3a" stroke-width="1.2"/>`).join("")}`;
  for (const h of p.hogs) s += `<path d="${Z(h.poly)}" fill="#c4a274" stroke="#8a6a45" stroke-width=".8"/>`;
  for (const k of p.pockets) s += `<path d="${Z(k.poly)}" fill="${k.depth >= p.T ? "#fff" : "#a9865b"}" stroke="#6b4a2e" stroke-width=".8"/>`;
  if (p.grooves.length) s += `<g fill="none" stroke="#3b2717" stroke-width="${p.layout?.grooveW || 6.35}" stroke-linecap="round" stroke-linejoin="round">${p.grooves.map(g => `<path d="${pth(g.pts)}"/>`).join("")}</g>`;
  s += `<g fill="none" stroke="#3b2717" stroke-linecap="round">${p.lines.map(l => `<path d="${pth(l.pts)}" stroke-width="${Math.max(1, l.depth * 1.8)}"/>`).join("")}</g>`;
  for (const d of p.dots) s += `<circle cx="${d.x}" cy="${y(d.y)}" r="${d.depth}" fill="#3b2717"/>`;
  for (const [hx, hy] of p.holes) s += `<circle cx="${hx}" cy="${y(hy)}" r="1.8" fill="#3b2717"/>`;
  return s + "</svg>";
}

/* ---------- matching lid for a rolling tray: the second piece, cut from the same board ---------- */
export function lidPart(W, H, T, text = "", font = "classic", recess = 0) {
  const p = part("Matching lid", "", W, H, T); finish(p, rrect(0, 0, W, H, 12, 10));
  if (recess > 0) { const m = 16; p.hogs.push({ poly: ccw(rrect(m, m, W - 2 * m, H - 2 * m, 10, 10)), depth: recess, label: "Underside hollow (cut first, lid face down)" }); }
  if (String(text).trim()) { const EL = engraveLines(text, font, W / 2, H / 2, Math.min(18, H * 0.12), W * 0.7); for (const l of EL.lines) if (l.pts.length > 1) p.lines.push({ pts: l.pts, depth: 1.0 }); }
  p.pack = ["Lid: cut from the same board as the tray (bookmatch if the customer asked and the wood allows)", "Magnets: drill 4 × 10 mm holes, 3 mm deep, in the tray's top corners and the lid's underside so they line up; epoxy in, poles opposite"];
  return p;
}
export function lidJobs(W, H, T, text, font, id = "", recess = 0) { const p = lidPart(W, H, T, text, font, recess), J = jobsFor(p, `${id} Matching lid`.trim()); if (p.hogs.length) J.surf = hogJob(p, `${id} Lid underside hollow`.trim()); return { part: p, jobs: J, minutes: partMinutes(J) }; }
