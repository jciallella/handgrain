// Copies prices from pricing.mjs / make.mjs into the places that can't import them:
//   tray.html (classic script), index.html cards + wizard labels, llms-friendly meta.
// Run after any price change:  node tools/sync-prices.mjs   (add --check to only report drift)
import fs from "fs";
import { TRAY, BOARD, GAME, TOPO, quoteTray, priceBoard, r5 } from "../pricing.mjs";
import { MAKE, quoteMake } from "../make.mjs";
const root = new URL("../", import.meta.url).pathname, check = process.argv.includes("--check"), money = v => "$" + (+v).toFixed(2).replace(/\.00$/, "");
let drift = 0;
function save(f, a, b) { if (a === b) return; drift++; console.log((check ? "OUT OF DATE: " : "updated ") + f); if (!check) fs.writeFileSync(root + f, b); }

/* tray.html */
{ const f = "tray.html", a = fs.readFileSync(root + f, "utf8"); let s = a;
  const PRX = { lidShare: TRAY.lid.share, lidMag: TRAY.lid.magnets, lidText: TRAY.lid.engrave, boxLayer: TRAY.box.layer2, boxLid: TRAY.box.lid, boxAdd: TRAY.box.bottom + TRAY.box.magnets + TRAY.box.glue, pocket: TRAY.pocketAdd, traced: TRAY.tracedAdd, engrave: TRAY.engrave };
  s = s.replace(/const PRX=\{[^}]*\};/, "const PRX=" + JSON.stringify(PRX) + ";");
  const line = (name, fn) => { const re = new RegExp("(^const " + name + "=\\{)([\\s\\S]*?)(\\n?\\};$)", "m"); if (!re.test(s)) throw new Error("tray.html: " + name); s = s.replace(re, (m, x, body, z) => x + fn(body) + z); };
  line("SIZES", b => { for (const [k, v] of Object.entries(TRAY.sizes)) b = b.replace(new RegExp("(\\b" + k + ":\\{.*?,p:)[\\d.]+"), "$1" + v[1]); return b; });
  line("WOODS", b => { for (const [k, v] of Object.entries(TRAY.woods)) b = b.replace(new RegExp("(\\b" + k + ":\\{[^\\n]*?,m:)[\\d.]+"), "$1" + v[1]); return b; });
  line("STYLES", b => { for (const [k, v] of Object.entries(TRAY.styles)) b = b.replace(new RegExp("(\\b" + k + ":\\{.*?p:)[\\d.]+"), "$1" + v[1]); return b; });
  line("EXTRAS", b => { for (const [k, v] of Object.entries(TRAY.extras)) b = b.replace(new RegExp("(\\b" + k + ":\\{n:'[^']*',p:)[\\d.]+"), "$1" + v[1]); return b; });
  line("CAT", b => { for (const [k, v] of Object.entries(TRAY.gear)) b = b.replace(new RegExp("(\\n  " + k + ":\\{[^\\n]*?prod:\\{n:'[^']*',p:)[\\d.]+"), "$1" + v[1]); return b; });
  save(f, a, s); }

/* index.html: <… data-from="key"> gets the lowest price, wizard buttons get their add-on price */
const kit = (size, wood, thick, o = {}) => quoteTray({ size, wood, thick, style: "classic", items: [], extras: {}, ...o }).total;
const min = o => Math.min(...o);
const low = (kind, f) => min(Object.values(MAKE[kind].sizes).map(v => v[3]));
export const FROM = {
  tray: min(Object.values(TRAY.sizes).map(v => v[1])), kitlow: kit("small", "maple", "0.75"),
  essential: kit("small", "maple", "0.75"), signature: kit("medium", "walnut", "0.75"), heirloom: kit("large", "burl", "0.875", { items: Array(9).fill({ kind: "cat", cat: "clipper" }) }),
  collector: kit("medium", "walnut", "0.75", { lid: "box", items: ["clipper", "rawkss", "zzkss", "gslim", "tin"].map(k => ({ kind: "cat", cat: k, buy: true })), extras: { stash: 1, cardEng: 1 } }),
  charcuterie: BOARD.base.charcuterie, cutting: BOARD.base.cutting, topo: TOPO.base.s,
  game: min(Object.entries(GAME.sizes).flatMap(([g, o]) => Object.values(o).map(s => r5(GAME.perColor.includes(g) ? s[1] * 2 : s[1])))),
  flight: r5(MAKE.flight.counts[4]), tap: MAKE.tap.heights.s[1], ornament: MAKE.ornament.counts[1]
};
for (const k of Object.keys(MAKE)) if (MAKE[k].sizes && !FROM[k]) FROM[k] = min(Object.values(MAKE[k].sizes).map(v => r5(v[3])));
for (const k of Object.keys(MAKE)) if (MAKE[k].counts && !FROM[k]) FROM[k] = min(Object.values(MAKE[k].counts).map(Number));
{ const f = "index.html", a = fs.readFileSync(root + f, "utf8"); let s = a;
  s = s.replace(/(data-from="(\w+)"[^>]*>[^<$]*)\$[\d.]+/g, (m, x, k) => { if (FROM[k] == null) throw new Error("no price for " + k); return x + money(FROM[k]); });
  const B = BOARD, lab = { groove: B.extras.groove, handles: B.extras.handles, pocket: B.extras.pocket, magnet: B.extras.magnet, coasters4: B.extras.coasters4, coasters6: B.extras.coasters6, coasters8: B.extras.coasters8, knife: B.extras.knife, knives: B.extras.knives, slicer: B.extras.slicer, opener: B.extras.opener, pizza: B.extras.pizza, oval: B.shapeAdd.oval, paddle: B.shapeAdd.paddle, hex: B.shapeAdd.hex, pebble: B.shapeAdd.pebble };
  for (const [k, v] of Object.entries(lab)) s = s.replace(new RegExp('(<button data-v="' + k + '"(?:(?!</button>)[\\s\\S])*?\\+\\$)\\d+'), "$1" + v);
  save(f, a, s); }
if (check && drift) process.exit(1);
console.log(drift ? "" : "prices in sync", JSON.stringify(FROM));
