// Handgrain pricing: the one place prices live.
// Used by the storefront (app.js) and by the checkout server (functions/api/checkout.js),
// so a customer can never change the price they pay by editing the page.

export const SHIP = { flat: 9, freeOver: 150 };
export const ship = sub => (sub >= SHIP.freeOver ? 0 : SHIP.flat);

/* ---------- simple boards (charcuterie, game boards) ---------- */
export const BOARD = {
  base:     { tray: 45, charcuterie: 55, game: 65 },
  upcharge: { tray: 30, charcuterie: 35, game: 45 },      // "Designed" vs "Simple"
  sizeAdd:  { s: 0, m: 20, l: 45 },
  thickAdd: { "0.5": -5, "0.75": 0, "0.875": 8 },
  woodAdd:  { maple: 0, cherry: 10, walnut: 20, oak: 10, ash: 5, padauk: 30 },
  extras:   { pocket: 8, magnet: 20, groove: 6, handles: 10 },
  textAdd: 10
};
export function priceBoard(d) {
  const t = BOARD.base[d.type] != null ? d.type : "charcuterie";
  let p = BOARD.base[t] + (BOARD.sizeAdd[d.size] ?? 0) + (BOARD.woodAdd[d.wood] ?? 0) + (BOARD.thickAdd[d.thick] ?? 0);
  if (d.tier === "specific") p += BOARD.upcharge[t];
  if (String(d.text || "").trim()) p += BOARD.textAdd;
  for (const e of d.extra || []) p += BOARD.extras[e] || 0;
  return p;
}

/* ---------- custom-fit rolling trays (tray.html) ---------- */
export const TRAY = {
  sizes:  { pocket: ["Pocket 9×6\"", 49], small: ["Small 12×8\"", 69], medium: ["Medium 16×10\"", 89], large: ["Large 19×12\"", 119], xl: ["XL 19×16\"", 149] },
  woods:  { maple: ["Maple", 1], oak: ["White oak", 1], cherry: ["Cherry", 1.15], walnut: ["Walnut", 1.3], padauk: ["Padauk", 1.4], purple: ["Purpleheart", 1.45], zebra: ["Zebrawood", 1.55], charred: ["Charred oak", 1.2] },
  thick:  { "0.5": ["1/2\"", 0.9], "0.75": ["3/4\"", 1], "0.875": ["7/8\"", 1.08] },
  styles: { classic: ["Classic", 0], butcher: ["Butcher block", 25], river: ["Resin river", 45] },
  rivers: { teal: "Ocean", purple: "Galaxy", green: "Moss" },
  freePockets: 4, pocketAdd: 5, tracedAdd: 3, engrave: 12,
  gear: {   // catalog id -> [product, price]
    bic: ["Bic classic lighter", 2.49], bicmini: ["Bic mini lighter", 1.99], clipper: ["Clipper lighter", 2.99],
    pap70: ["Single wide papers", 1.99], pap114: ["1¼ papers", 2.49], papking: ["King size slim papers", 2.99],
    cones: ["King cones, 3-pack tube", 3.99], tips: ["Filter tips booklet", 1.49],
    g2: ["2\" 4-piece grinder", 14.99], g25: ["2.5\" 4-piece grinder", 24.99], g3: ["3\" 4-piece grinder", 34.99],
    cvs: ["CVault Small", 17.99], cvm: ["CVault Medium", 24.99], cvl: ["CVault Large", 31.99],
    pokers: ["Bamboo pokers (5)", 1.99], scissors: ["Trimming scissors", 7.99], wick: ["Hemp wick spool", 4.99]
  },
  photoGear: { lighter: "bic", grinder: "g25", container: "cvs", scissors: "scissors", poker: "pokers" },
  extras: { cones32: ["King cones, 32 pack", 11.99], hemp: ["Hemp papers, 3 booklets", 5.99], tips3: ["Filter tips, 3 pack", 3.99], wick20: ["Hemp wick, 20 ft", 4.99], pok10: ["Bamboo pokers, 10 pack", 2.99], oil: ["Board care oil", 8.99], card: ["Steel scraper card", 4.99] }
};
// input: { size, wood, thick, style, river, engrave, items:[{kind:'cat'|'photo', cat?, type?, buy}], extras:{id:qty} }
export function quoteTray(d) {
  const T = TRAY, sz = T.sizes[d.size], wd = T.woods[d.wood], th = T.thick[d.thick], sty = T.styles[d.style];
  if (!sz || !wd || !th || !sty) throw new Error("Unknown tray option");
  const items = (d.items || []).slice(0, 40), board = [];
  board.push([`${sz[0]} · ${th[0]} ${wd[0]}`, Math.round(sz[1] * wd[1] * th[1])]);
  if (sty[1]) board.push([sty[0] + (d.style === "river" ? " · " + (T.rivers[d.river] || "") : ""), sty[1]]);
  const extraP = Math.max(0, items.length - T.freePockets);
  if (extraP) board.push([`${extraP} extra pocket${extraP > 1 ? "s" : ""} · $${T.pocketAdd} ea`, extraP * T.pocketAdd]);
  const traced = items.filter(i => i.kind === "photo").length;
  if (traced) board.push([`Custom-fit tracing · ${traced} pocket${traced > 1 ? "s" : ""}`, traced * T.tracedAdd]);
  if (String(d.engrave || "").trim()) board.push(["Engraving", T.engrave]);
  const gear = items.filter(i => i.buy).map(i => T.gear[i.kind === "photo" ? T.photoGear[i.type] : i.cat]).filter(Boolean).map(g => [g[0], g[1]]);
  const extras = Object.entries(d.extras || {}).filter(([k, q]) => T.extras[k] && q > 0).map(([k, q]) => [T.extras[k][0], Math.min(20, q | 0), +(T.extras[k][1] * Math.min(20, q | 0)).toFixed(2)]);
  const boardTotal = board.reduce((a, b) => a + b[1], 0);
  const gearT = +(gear.reduce((a, b) => a + b[1], 0) + extras.reduce((a, b) => a + b[2], 0)).toFixed(2);
  const sub = +(boardTotal + gearT).toFixed(2), sh = ship(sub);
  return { board, boardTotal, gear, extras, gearT, sub, ship: sh, total: +(sub + sh).toFixed(2) };
}
