// Handgrain pricing: the one place prices live.
// Used by the storefront (app.js) and by the checkout server (functions/api/checkout.js),
// so a customer can never change the price they pay by editing the page.

// Shipping is free on everything (US). The cost is rolled into the prices.
export const SHIP = { flat: 0, freeOver: 0 };
// House rule: every price is a round $5 and all-in (shipping + tax included). No .99s, no fees at checkout.
// Tables below are normalized at the bottom of this file and every computed line is rounded with r5, so edits can't break it.
// Retail gear we stock for you (lighters, papers, grinders…) is the one exception: whole dollars.
export const r5 = v => (v > 0 ? Math.max(5, Math.round(v / 5) * 5) : v < 0 ? -Math.max(5, Math.round(-v / 5) * 5) : 0);
const whole = v => Math.max(1, Math.round(v));
export const ship = () => 0;

/* ---------- simple boards (charcuterie, game boards) ---------- */
export const BOARD = {
  base:     { tray: 35, charcuterie: 50, cutting: 45, game: 60 },
  upcharge: { tray: 20, charcuterie: 25, cutting: 20, game: 35 },      // carved / chef's / designed vs the plain version
  sizeAdd:  { s: 0, m: 15, l: 40 },   // large includes its heavier shipping
  thickAdd: { "0.5": -5, "0.75": 0, "0.875": 10 },
  woodAdd:  { maple: 0, oak: 5, cherry: 5, walnut: 15, spalted: 20, purple: 20, shedua: 25, burl: 75 },
  // knife/knives/slicer/opener/pizza: stainless hardware, handles cut from the board's wood. coastersN: N round 4" coasters in the board's wood.
  extras:   { pocket: 10, magnet: 15, groove: 5, handles: 10, knife: 45, knives: 115, slicer: 30, opener: 25, pizza: 35, coasters4: 30, coasters6: 40, coasters8: 50 },
  textAdd: 10,
  shapeAdd: { rect: 0, round: 0, oval: 5, paddle: 10, hex: 5, pebble: 10 }   // charcuterie + cutting boards (outlines live in shapes.mjs)
};
export function priceBoard(d) {
  const t = BOARD.base[d.type] != null ? d.type : "charcuterie";
  let p = BOARD.base[t] + (BOARD.sizeAdd[d.size] ?? 0) + (BOARD.woodAdd[d.wood] ?? 0) + (BOARD.thickAdd[d.thick] ?? 0);
  if (d.tier === "specific") p += BOARD.upcharge[t];
  if (t === "charcuterie" || t === "cutting") p += BOARD.shapeAdd[d.shape] || 0;
  if (String(d.text || "").trim()) p += BOARD.textAdd;
  if (d.art && d.type !== "game") p += 15;   // engraved art (engrave-art.mjs ART_PRICE)
  for (const e of d.extra || []) p += BOARD.extras[e] || 0;
  return p;
}

/* ---------- custom-fit rolling trays (tray.html) ---------- */
export const TRAY = {
  sizes:  { pocket: ["Pocket 9×6\"", 45], small: ["Small 12×8\"", 65], medium: ["Medium 16×10\"", 95], large: ["Large 18×12\"", 125], xl: ["XL 18×15\"", 150] },   // big pieces include their (heavier) shipping
  woods:  { maple: ["Hard maple", 1], oak: ["White oak", 1], cherry: ["Cherry", 1.1], walnut: ["Black walnut", 1.25], spalted: ["Spalted maple", 1.3], purple: ["Purpleheart", 1.35], shedua: ["Shedua", 1.4], burl: ["Burl", 2.2] },
  thick:  { "0.5": ["1/2\"", 0.9], "0.75": ["3/4\"", 1], "0.875": ["7/8\"", 1.08] },
  styles: { classic: ["Classic", 0], butcher: ["Butcher block", 20], river: ["Resin river", 40] },
  rivers: { teal: "Ocean", purple: "Galaxy", green: "Moss" },
  freePockets: 6, pocketAdd: 5, tracedAdd: 5, engrave: 10,
  // matching lid: a second piece cut beside the tray from the same board (bookmatched when the wood allows), magnets to close
  lid: { share: 0.5, magnets: 10, engrave: 10 },
  // Collector box: 2nd 3/4" layer (0.8), 1" recessed lid (0.75), 1/4" bottom, magnets, glue-up + fitting time
  box: { layer2: 0.7, lid: 0.6, bottom: 10, magnets: 10, glue: 20 },
  gear: {   // catalog id -> [product, price]  (placeholder prices: set your real ones)
    bic: ["BIC Classic lighter", 2.49], bicmini: ["BIC Mini lighter", 1.99], clipper: ["Clipper lighter", 2.99],
    rawsw: ["RAW Classic Single Wide", 1.99], raw114: ["RAW Classic 1¼", 2.29], rawkss: ["RAW Classic King Size Slim", 2.79],
    rawblk114: ["RAW Black 1¼", 2.49], rawblkkss: ["RAW Black King Size Slim", 2.99], rawhemp: ["RAW Organic Hemp 1¼", 2.49],
    zzsw: ["Zig-Zag Original White", 1.79], zz114: ["Zig-Zag 1¼ Orange", 2.19], zzkss: ["Zig-Zag King Size Slim", 2.69],
    zzut: ["Zig-Zag Ultra Thin 1¼", 2.29], zzhemp: ["Zig-Zag Organic Hemp 1¼", 2.49],
    rawcones: ["RAW Classic King cones, 3 pack", 3.99], zzcones: ["Zig-Zag King cones, 3 pack", 3.99],
    rawtips: ["RAW Original tips booklet", 1.49], zztips: ["Zig-Zag tips booklet", 1.49],
    g15: ["1.5\" mini 4-piece grinder", 11.99], g2: ["2\" 4-piece grinder", 14.99], g25: ["2.5\" 4-piece grinder", 24.99], g3: ["3\" 4-piece grinder", 34.99], g4: ["4\" 4-piece grinder", 44.99],
    tin: ["Slim stainless stash tin (1.2\" tall)", 19.99], gslim: ["Slim 3\" 2-piece grinder (1.1\" tall)", 34.99], cvs: ["CVault Small", 17.99], cvm: ["CVault Medium", 24.99], cvl: ["CVault Large", 31.99], cv2l: ["CVault 2 Liter (7\")", 54.99],
    pokers: ["Bamboo pokers, 3 pack", 1.49], scissors: ["Stainless steel scissors", 12.99], wick: ["Hemp wick spool", 4.99], chika: ["Large stainless shears", 19.99]
  },
  photoGear: { lighter: "bic", grinder: "g25", container: "cvs", scissors: "scissors", poker: "pokers" },
  extras: { stash: ["Matching stash box, stainless-lined", 55], grinderWood: ["Stainless grinder, matching wood cap", 45], cardEng: ["Engraved steel scraper card", 14.99], card: ["Stainless steel scraper card", 4.99], chika: ["Large stainless shears", 19.99], scissors: ["Stainless steel scissors", 12.99], pok3: ["Bamboo pokers, 3 pack", 1.49], cones32: ["RAW Classic King cones, 32 pack", 11.99], raw3: ["RAW Classic 1¼, 3 booklets", 5.99], zz3: ["Zig-Zag 1¼, 3 booklets", 5.49], tips3: ["RAW tips, 3 booklets", 3.99], wick20: ["Hemp wick, 20 ft", 4.99], oil: ["Board care oil", 8.99], sweep: ["Extra Handgrain Sweep brush", 9.99] }
};
// input: { size, wood, thick, style, river, engrave, items:[{kind:'cat'|'photo', cat?, type?, buy}], extras:{id:qty} }
export function quoteTray(d) {
  const T = TRAY, sz = T.sizes[d.size], wd = T.woods[d.wood], th = T.thick[d.thick], sty = T.styles[d.style];
  if (!sz || !wd || !th || !sty) throw new Error("Unknown tray option");
  const items = (d.items || []).slice(0, 40), board = [];
  board.push([`${sz[0]} · ${th[0]} ${wd[0]}`, r5(sz[1] * wd[1] * th[1])]);
  if (sty[1]) board.push([sty[0] + (d.style === "river" ? " · " + (T.rivers[d.river] || "") : ""), sty[1]]);
  const extraP = Math.max(0, items.length - T.freePockets);
  if (extraP) board.push([`${extraP} extra pocket${extraP > 1 ? "s" : ""} · $${T.pocketAdd} ea`, extraP * T.pocketAdd]);
  const traced = items.filter(i => i.kind === "photo").length;
  if (traced) board.push([`Custom-fit tracing · ${traced} pocket${traced > 1 ? "s" : ""}`, traced * T.tracedAdd]);
  if (String(d.engrave || "").trim()) board.push(["Engraving", T.engrave]);
  if (d.lid === "box") { const B = r5(sz[1] * wd[1] * th[1]), X = T.box; board.push(["Collector box: second layer, 1/4\" bottom, 1\" lid hollowed for tall gear · magnet close", r5(B * X.layer2) + r5(B * X.lid) + X.bottom + X.magnets + X.glue]);
    if (String(d.lidText || "").trim()) board.push(["Lid engraving", T.lid.engrave]); }
  else if (d.lid) { board.push([`Matching lid, cut beside your tray from the same board${d.bookmatch ? " (bookmatched when the wood allows)" : ""} · magnet close`, r5(r5(sz[1] * wd[1] * th[1]) * T.lid.share) + T.lid.magnets]);
    if (String(d.lidText || "").trim()) board.push(["Lid engraving", T.lid.engrave]); }
  const gear = items.filter(i => i.buy).map(i => T.gear[i.kind === "photo" ? T.photoGear[i.type] : i.cat]).filter(Boolean).map(g => [g[0], g[1]]);
  const extras = Object.entries(d.extras || {}).filter(([k, q]) => T.extras[k] && q > 0).map(([k, q]) => [T.extras[k][0], Math.min(20, q | 0), +(T.extras[k][1] * Math.min(20, q | 0)).toFixed(2)]);
  const boardTotal = board.reduce((a, b) => a + b[1], 0);
  const gearT = +(gear.reduce((a, b) => a + b[1], 0) + extras.reduce((a, b) => a + b[2], 0)).toFixed(2);
  const sub = +(boardTotal + gearT).toFixed(2), sh = ship(sub);
  return { board, boardTotal, gear, extras, gearT, sub, ship: sh, total: +(sub + sh).toFixed(2) };
}

/* ---------- game boards (games.html) ---------- */
export const GAME = {
  sizes: {
    crib:       { duo: ['Duo 14×3¼"', 60], trio: ['Trio 14×4¼"', 75] },
    chess:      { travel: ['Travel 13½"', 80], standard: ['Classic 15½"', 110], grand: ['Grand 17¾"', 140] },
    backgammon: { travel: ['Travel 12½×9"', 95], standard: ['Classic 17×12¼"', 135] },
    mancala:    { travel: ['Travel 14×4½"', 55], classic: ['Classic 17½×5½"', 70] },
    go:         { g9: ['9×9 · 10¼"', 60], g13: ['13×13 · 13½"', 85], g19: ['19×19 · 17¾"', 120] },
    tafl:       { compact: ['Compact 11"', 65], standard: ['Classic 14"', 80] },
    morris:     { compact: ['Compact 10"', 55], standard: ['Classic 12½"', 65] },
    solitaire:  { compact: ['Compact 8"', 45], standard: ['Classic 10½"', 60] },
    star:       { compact: ['Compact 12½"', 75], standard: ['Classic 15"', 95] },
    // modern game night. [label, price, wood-priced portion (omit = all of it)]
    meeple:     { six: ["6 per color", 8], eight: ["8 per color", 10], twelve: ["12 per color", 15] },
    island:     { tiles: ["Tiles + tokens", 130, 0], framed: ["Framed board, tiles + tokens", 220, 90] },
    hexmap:     { p12: ["12 tiles", 50, 0], p24: ["24 tiles", 85, 0], p36: ["36 tiles", 115, 0] },
    words:      { full: ["Full set: board, 100 tiles, 4 racks", 190, 110], board: ["Board only", 110], racks: ["Tile racks, set of 4", 30] },
    dice:       { round: ['Round 8"', 45], hex: ['Hex 8½"', 50], rect: ['Rectangle 10×7"', 50] },
    caddy:      { duo: ['Duo 12×7"', 55], quad: ['Quad 17×9"', 75] },
    move:       { b25: ["25 mm · 3 trays of 10", 25], b28: ["28.5 mm · 3 trays of 10", 25], b32: ["32 mm · 3 trays of 10", 30], b40: ["40 mm · 4 trays of 6", 30], cav: ["25×50 mm · 3 trays of 5", 25] },
    objectives: { six: ["Set of 6 markers", 20], ten: ["Set of 10 markers", 30] },
    rails:      { five: ["5 player caddies", 95, 0] }
  },
  perColor: ["meeple"], fixedT: ["meeple", "hexmap", "move", "objectives", "rails"],
  names: { crib: "Cribbage board", chess: "Chess & checkers board", backgammon: "Backgammon board", mancala: "Mancala board", go: "Go board", tafl: "Tafl board", morris: "Nine Men's Morris board", solitaire: "Marble solitaire", star: "Star checkers board",
    meeple: "Meeple set", island: "Island hex set", hexmap: "Hex terrain tiles", words: "Word game set", dice: "Dice tray", move: "Wargame movement trays", objectives: "Objective markers", rails: "Train-route car caddies", caddy: "Card & token caddy" },
  pieces: { chess: ["Flat chess set, 32 pieces", 80, ["chess"]], checkers: ["Checkers, 24 pieces", 30, ["chess"]], bg: ["Backgammon checkers, 30 pieces", 35, ["backgammon"]], tafl: ["Tafl pieces, 37", 40, ["tafl"]], morris: ["Morris pieces, 18", 20, ["morris"]] },
  // protective finish: game pieces don't touch food, so they can get a real, hard-wearing coat
  finishes: { wax: ["Hand-waxed (natural feel)", 0], unfinished: ["Unfinished (bare wood)", 0], lacquer: ["Satin lacquer (hard, protective)", 10] },
  fills: { none: ["Natural", 0], black: ["Black epoxy fill", 20], brown: ["Walnut-brown epoxy fill", 20], teal: ["Teal mica epoxy fill", 25] },
  fillGames: ["chess", "backgammon", "go", "tafl", "morris", "words"],
  engrave: 10,
  extras: { pegs: ["Metal cribbage pegs, 6", 8.99], cards: ["Playing cards, 2 decks", 7.99], gems: ["Glass gems, 48", 7.99], stones: ["Glass Go stones, 361", 29.99], marbles33: ["Glass marbles, 33", 7.99], marbles60: ["Glass marbles, 60 in 6 colors", 12.99], dice: ["4 dice + doubling cube", 6.99], bag: ["Cotton drawstring bag", 4.99], oil: ["Board care oil", 8.99],
    dice2: ["2 wooden dice", 3.99], felt: ["Felt liner, cut to fit", 6.99], rpg: ["Polyhedral dice set, 7", 9.99] },
  extrasFor: { crib: ["pegs", "cards", "oil"], chess: ["bag", "oil"], backgammon: ["dice", "bag", "oil"], mancala: ["gems", "bag", "oil"], go: ["stones", "oil"], tafl: ["bag", "oil"], morris: ["bag", "oil"], solitaire: ["marbles33", "bag", "oil"], star: ["marbles60", "bag", "oil"],
    meeple: ["bag"], island: ["dice2", "bag", "oil"], hexmap: ["bag", "oil"], words: ["bag", "oil"], dice: ["felt", "rpg", "oil"], caddy: ["cards", "oil"], move: ["bag"], objectives: ["bag", "dice"], rails: ["bag"] }
};
// input: { game, size, wood, thick, pieces:[], lightWood, darkWood, fill, engrave, extras:{id:qty} }
export function quoteGame(d) {
  const G = GAME, sz = G.sizes[d.game]?.[d.size], fixT = G.fixedT.includes(d.game), wd = TRAY.woods[d.wood], th = fixT ? ["", 1] : TRAY.thick[d.thick];
  if (!sz || !th || (!wd && !G.perColor.includes(d.game))) throw new Error("Unknown game option");
  let board;
  if (G.perColor.includes(d.game)) {
    const cols = [...new Set(d.colors || [])].filter(c => TRAY.woods[c]).slice(0, 6); if (!cols.length) throw new Error("Pick at least one color");
    board = [[`${G.names[d.game]} · ${sz[0]} · ${cols.length} color${cols.length > 1 ? "s" : ""} (${cols.map(c => TRAY.woods[c][0]).join(", ")})`, r5(cols.reduce((a, c) => a + sz[1] * TRAY.woods[c][1], 0))]];
  } else {
    const wp = sz[2] ?? sz[1];
    board = [[`${G.names[d.game]} · ${sz[0]}${wp ? ` · ${th[0] ? th[0] + " " : ""}${wd[0]}` : ""}`, r5(sz[1] - wp + wp * wd[1] * th[1])]];
  }
  if (G.fillGames.includes(d.game) && G.fills[d.fill] && G.fills[d.fill][1]) board.push([G.fills[d.fill][0], G.fills[d.fill][1]]);
  { const f = G.finishes[d.finish] || G.finishes.wax; if (f[1]) board.push([f[0], f[1]]); }
  if (String(d.engrave || "").trim()) board.push(["Engraving", G.engrave]);
  const lw = TRAY.woods[d.lightWood] || TRAY.woods.maple, dw = TRAY.woods[d.darkWood] || TRAY.woods.walnut, pm = (lw[1] + dw[1]) / 2;
  const pieces = [...new Set(d.pieces || [])].filter(k => G.pieces[k] && G.pieces[k][2].includes(d.game)).map(k => [`${G.pieces[k][0]} · ${lw[0]} & ${dw[0]}`, r5(G.pieces[k][1] * pm)]);
  const ok = G.extrasFor[d.game] || [];
  const extras = Object.entries(d.extras || {}).filter(([k, q]) => ok.includes(k) && q > 0).map(([k, q]) => [G.extras[k][0], Math.min(20, q | 0), +(G.extras[k][1] * Math.min(20, q | 0)).toFixed(2), k]);
  const boardTotal = board.reduce((a, b) => a + b[1], 0), piecesT = pieces.reduce((a, b) => a + b[1], 0), extrasT = +extras.reduce((a, b) => a + b[2], 0).toFixed(2);
  const sub = +(boardTotal + piecesT + extrasT).toFixed(2), sh = ship(sub);
  return { board, boardTotal, pieces, piecesT, extras, extrasT, sub, ship: sh, total: +(sub + sh).toFixed(2) };
}

/* ---------- topo maps (topo.html) ---------- */
// Machine time (Topo lane): S ~2 h, M ~5.4 h, L framed + painted ~8 h. Prices: Jack's call (these are a starting point).
export const TOPO = {
  base: { s: 110, m: 185, l: 275 },   // large includes its heavier shipping            // hard maple, smooth carve, natural edge, 3/4", unpainted
  sizes: { s: 'Small 10×7"', m: 'Medium 14×10"', l: 'Large 18×12"' },
  woodShare: 0.35,                              // wood upcharge applies to this share of the price
  framed: 20, stepped: 0,
  // thickness: finished mm, deepest carve mm, price add by size
  thick: { t19: { n: '3/4"', mm: 19.05, relief: 12.7, add: { s: 0, m: 0, l: 0 } },
           t25: { n: '1"', mm: 25.4, relief: 19.05, add: { s: 15, m: 25, l: 40 } },
           t38: { n: '1-1/2"', mm: 38.1, relief: 25.4, add: { s: 40, m: 60, l: 85 } } },
  finish: { natural: { n: "Natural wood", add: { s: 0, m: 0, l: 0 } },
            shaded: { n: "Shaded (stained valleys, bright peaks)", add: { s: 25, m: 35, l: 45 } },
            painted: { n: "Hand-painted by elevation", add: { s: 95, m: 140, l: 185 } } },
  resin: { "": "No lakes", blue: "Deep blue resin", green: "Glacier green resin", teal: "Lagoon teal resin", smoke: "Smoked clear resin" },
  resinAdd: { s: 40, m: 55, l: 75 },
  engrave: { "": 0, rim: 20, back: 15 },
  painted: 140                                  // legacy (older codes with a palette and no extras): medium hand-paint
};
// engraving text: the single-stroke V-carve font has capitals, digits and a few marks
export const TOPO_CHARS = /[^A-Z0-9 .,'&\/:#!°·+-]/g;
export const cleanTopoText = t => String(t || "").toUpperCase().replace(/[‘’]/g, "'").replace(/[–—]/g, "-").replace(TOPO_CHARS, "").replace(/\s+/g, " ").trim().slice(0, 34);
// site-side extras that ride next to the engine's order code: thickness, finish, lakes, engraving
export function cleanTopoX(x, ord) {
  x = x && typeof x === "object" ? x : {};
  const out = { thick: TOPO.thick[x.thick] ? x.thick : "t19", finish: TOPO.finish[x.finish] ? x.finish : (ord?.paint ? "painted" : "natural"),
    resin: TOPO.resin[x.resin] !== undefined ? x.resin : "", eng: { where: "", l1: "", l2: "", coords: false } };
  if (out.finish === "painted" && ord && !ord.paint) out.finish = "natural";   // painting needs a palette in the code
  if (out.finish !== "painted" && ord?.paint) out.finish = "painted";
  const e = x.eng || {}, where = e.where === "rim" || e.where === "back" ? e.where : "";
  if (where === "rim" && ord && ord.edge !== "f") out.eng.where = "back"; else out.eng.where = where;
  if (out.eng.where) { out.eng.l1 = cleanTopoText(e.l1); out.eng.l2 = cleanTopoText(e.l2); out.eng.coords = !!e.coords; }
  if (out.eng.where && !out.eng.l1 && !out.eng.l2 && !out.eng.coords) out.eng.where = "";
  return out;
}
// base (size + wood) and what each choice adds, so the summary can show it the same way as every other builder
export function topoParts(o) {
  const b = TOPO.base[o?.size], w = TRAY.woods[o?.wood]; if (!b || !w) return null;
  const x = cleanTopoX(o.x, o), sz = o.size;
  return { base: r5(b + b * TOPO.woodShare * (w[1] - 1)), edge: o.edge === "f" ? TOPO.framed : 0, style: o.style === "st" ? TOPO.stepped : 0, thick: TOPO.thick[x.thick].add[sz], finish: TOPO.finish[x.finish].add[sz], resin: x.resin ? TOPO.resinAdd[sz] : 0, eng: TOPO.engrave[x.eng.where] };
}
export function priceTopo(o) {
  const b = TOPO.base[o?.size], w = TRAY.woods[o?.wood];
  if (!b || !w) return null;
  const x = cleanTopoX(o.x, o), sz = o.size;
  return r5(b + b * TOPO.woodShare * (w[1] - 1) + (o.edge === "f" ? TOPO.framed : 0) + (o.style === "st" ? TOPO.stepped : 0)
    + TOPO.thick[x.thick].add[sz] + TOPO.finish[x.finish].add[sz] + (x.resin ? TOPO.resinAdd[sz] : 0) + TOPO.engrave[x.eng.where]);
}
export function topoSummary(o, place = "") {
  const x = cleanTopoX(o.x, o), w = TRAY.woods[o.wood];
  const eng = x.eng.where ? `${x.eng.where === "rim" ? "On the frame" : "On the back"}: ${[x.eng.l1, x.eng.l2, x.eng.coords ? "+ coordinates" : ""].filter(Boolean).join(" / ")}` : "None";
  return { place, size: TOPO.sizes[o.size], thick: TOPO.thick[x.thick].n, wood: w ? w[0] : o.wood, style: o.style === "st" ? "Stepped" : "Smooth", edge: o.edge === "f" ? "Framed rim" : "Natural edge",
    finish: TOPO.finish[x.finish].n + (x.finish === "painted" ? ` (${o.paint}, ${o.bands} colors)` : ""), paint: x.finish === "painted" ? `Hand-painted (${o.paint}, ${o.bands} colors)` : TOPO.finish[x.finish].n,
    lakes: TOPO.resin[x.resin], engrave: eng };
}

export const TRAY_OURS = ["stash", "grinderWood", "cardEng", "card", "sweep"];
/* ---------- normalize every table to the house rule (round $5; retail gear whole dollars) ---------- */
{ const fix = (o, i, f = r5) => { for (const v of Object.values(o)) if (Array.isArray(v) && typeof v[i] === "number" && v[i] !== 0) v[i] = f(v[i]); };
  const fixNums = (o, f = r5) => { for (const k of Object.keys(o)) if (typeof o[k] === "number") o[k] = f(o[k]); };
  fix(TRAY.sizes, 1); fix(TRAY.styles, 1); fix(TRAY.gear, 1, whole);
  for (const [k, v] of Object.entries(TRAY.extras)) v[1] = TRAY_OURS.includes(k) ? r5(v[1]) : whole(v[1]);   // our pieces round $5, retail add-ons whole dollars
  fixNums(BOARD.base); fixNums(BOARD.upcharge); fixNums(BOARD.sizeAdd); fixNums(BOARD.thickAdd); fixNums(BOARD.woodAdd); fixNums(BOARD.extras);
  for (const [k, g] of Object.entries(GAME.sizes)) { if (GAME.perColor.includes(k)) continue; fix(g, 1); fix(g, 2); }   // per-color prices stay exact, the total is rounded
  fix(GAME.pieces, 1); fix(GAME.fills, 1); fix(GAME.finishes, 1); fix(GAME.extras, 1);
  for (const t of Object.values(TOPO.thick)) fixNums(t.add); for (const t of Object.values(TOPO.finish)) fixNums(t.add); fixNums(TOPO.base); fixNums(TOPO.resinAdd); }
