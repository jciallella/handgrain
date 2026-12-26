// Builder for plaques.html, serving.html, flight.html. The page sets <body data-kind="plaque|serving|flight">.
// Price and geometry come from make.mjs (the same code the checkout server and the admin use).
import { STATE_NAMES, MAKE, quoteMake, makePart, cleanMake, makeSummary, flightCounts } from "./make.mjs";
import { r5 } from "./pricing.mjs";
import { parseList } from "./climb.mjs";
import { ART, ART_PRICE, artOnOffer, artSVG, seasonOf } from "./engrave-art.mjs";

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const C = window.HG_CONFIG || {}, KIND = document.body.dataset.kind, M = MAKE[KIND];
const money = v => "$" + (+v).toFixed(2).replace(/\.00$/, "");
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const WOOD = id => (C.woods || []).find(w => w.id === id) || { base: "#c9a676", dark: "#8a6a45", name: id };
const enc = o => btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/=+$/, "");
const dec = s => { try { return JSON.parse(decodeURIComponent(escape(atob(s)))); } catch { return null; } };
// links from other places (the Tie In app): #send?route=High%20Exposure&grade=5.6&area=The%20Trapps&date=2026-10-12&partner=Sam&wood=walnut&size=s&src=tiein
const LINK = /^#(send|pegs|charm|lakes)\?(.*)$/.exec(location.hash), QS = LINK && LINK[1] === KIND ? Object.fromEntries(new URLSearchParams(LINK[2])) : null;
if (QS && KIND === "send") for (const k of ["route", "grade", "area", "date", "partner"]) QS[k] ??= "";      // a field the link leaves out stays empty, never the sample text
if (QS?.src) try { sessionStorage.setItem("hg_src", String(QS.src).replace(/[^a-z0-9_-]/gi, "").slice(0, 24)); } catch {}
let D = cleanMake(KIND, QS || (location.hash.startsWith("#d=") && dec(location.hash.slice(3))) || {});
const SAVE_KEY = "hg_make_" + KIND;
if (!QS && !location.hash.startsWith("#d=")) { try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); if (s) D = cleanMake(KIND, s); } catch {} }

/* ---------- surfaces behind the preview ("real look") ---------- */
const BRICK = "data:image/svg+xml," + encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='120' height='60'><rect width='120' height='60' fill='#7c3a2a'/><g fill='#9a4b36'><rect x='1' y='1' width='58' height='27' rx='2'/><rect x='61' y='1' width='58' height='27' rx='2'/><rect x='-29' y='31' width='58' height='27' rx='2'/><rect x='31' y='31' width='58' height='27' rx='2'/><rect x='91' y='31' width='58' height='27' rx='2'/></g><g fill='#000' opacity='.08'><rect x='10' y='6' width='20' height='10'/><rect x='75' y='38' width='25' height='12'/></g></svg>`);
const SURF = {
  plaque: [["siding", "Grey siding", "repeating-linear-gradient(90deg,#8f9893 0 3px,#a3aca7 3px 92px)", "#a3aca7"], ["brick", "Red brick", `url("${BRICK}") 0 0/120px 60px`, "#8b4330"],
    ["stucco", "Warm stucco", "radial-gradient(circle at 30% 20%,#efe4d2,#dccbb0)", "#e7dac4"], ["white", "White board & batten", "repeating-linear-gradient(90deg,#e9e6e0 0 6px,#f7f5f0 6px 120px)", "#f4f2ed"],
    ["dark", "Charcoal", "linear-gradient(160deg,#3c3f41,#2a2c2d)", "#323435"]],
  wall: [["plaster", "Warm plaster", "radial-gradient(circle at 30% 20%,#f3ebdf,#e3d6c3)", "#ebe0d0"], ["shiplap", "White shiplap", "repeating-linear-gradient(0deg,#dfdcd5 0 2px,#f6f4ef 2px 62px)", "#f3f1ec"], ["sage", "Sage", "linear-gradient(160deg,#a3ae9c,#87937f)", "#95a08c"],
    ["cedar", "Cedar siding", "repeating-linear-gradient(0deg,#7c4a2b 0 3px,#a0633b 3px 60px)", "#96592f"], ["dark", "Charcoal", "linear-gradient(160deg,#3c3f41,#2a2c2d)", "#323435"]],
  kitchen: [["tile", "White tile", "repeating-linear-gradient(0deg,#d9d5cd 0 2px,transparent 2px 48px),repeating-linear-gradient(90deg,#d9d5cd 0 2px,#f7f5f1 2px 96px)", "#f4f2ed"], ["green", "Deep green", "linear-gradient(160deg,#3c5148,#2a3b34)", "#33463e"], ["plaster", "Warm plaster", "radial-gradient(circle at 30% 20%,#f3ebdf,#e3d6c3)", "#ebe0d0"],
    ["blue", "Blue", "linear-gradient(160deg,#3f586b,#2e4252)", "#374d5e"], ["dark", "Charcoal", "linear-gradient(160deg,#3c3f41,#2a2c2d)", "#323435"]],
  table: [["studio", "Studio", "radial-gradient(120% 90% at 50% 35%,#fff 0,#efe6d8 75%,#e6dac7 100%)", "#efe6d8"], ["linen", "Linen", "repeating-linear-gradient(0deg,#e9e2d6 0 2px,#efe9df 2px 4px),#ece5da", "#ece5da"],
    ["slate", "Slate", "radial-gradient(circle at 40% 30%,#5b6066,#3d4146)", "#474b50"], ["marble", "Marble", "linear-gradient(115deg,#f3f1ee 0,#e6e3df 40%,#f6f4f1 41%,#ebe8e4 70%,#f4f2ef 100%)", "#efede9"],
    ["oak", "Oak table", "repeating-linear-gradient(92deg,#b98d5c 0 7px,#c69a68 7px 19px,#b48756 19px 23px)", "#bf935f"]]
};
const surfs = { plaque: SURF.plaque, sign: SURF.wall, send: SURF.wall, pegs: SURF.wall, knife: SURF.kitchen }[KIND] || SURF.table;
let surf = surfs[0][0];

/* ---------- controls per product ---------- */
const svgShape = (kind, k) => {
  const P = { rect: '<rect x="6" y="10" width="52" height="24" rx="2"/>', soft: '<rect x="6" y="10" width="52" height="24" rx="8"/>', arch: '<path d="M6 34V20Q32 0 58 20V34Z"/>', oval: '<ellipse cx="32" cy="22" rx="27" ry="13"/>',
    state: '<path d="M14 10l20-2 4 6 12 1 4 10-6 9-14 2-4 4-12-4-6-10z"/>',
    stadium: '<rect x="6" y="10" width="52" height="24" rx="12"/>', row: '<rect x="4" y="13" width="56" height="18" rx="4"/><g class="h">' + [12, 24, 36, 48].map(x => `<circle cx="${x}" cy="22" r="4.4"/>`).join("") + "</g>",
    paddle: '<path d="M4 13h40v5h14a4 4 0 0 1 0 8H44v5H4z"/><g class="h">' + [11, 22, 33].map(x => `<circle cx="${x}" cy="22" r="4.4"/>`).join("") + "</g>",
    arc: '<rect x="4" y="9" width="56" height="26" rx="10"/><g class="h">' + [[12, 26], [24, 20], [36, 20], [48, 26]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4.4"/>`).join("") + "</g>",
    sig: '<path d="M10 4h34q4 0 7 6v24q-3 6-7 6H10a3 3 0 0 1-3-3V26H4v-8h3V7a3 3 0 0 1 3-3z"/><rect x="47" y="18" width="6" height="9" rx="3" fill="#efe6d8"/><rect x="12" y="7" width="28" height="30" rx="3" fill="#c9a676" stroke="none"/><g class="h">' + [[19, 15], [33, 15], [19, 29], [33, 29]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5"/>`).join("") + '<circle cx="26" cy="22" r="4" opacity=".6"/></g>',
    dock: '<rect x="4" y="8" width="56" height="28" rx="5"/><g class="h"><rect x="8" y="11" width="48" height="4" rx="2"/><circle cx="16" cy="26" r="6"/><rect x="26" y="19" width="16" height="13" rx="3"/><circle cx="50" cy="26" r="5"/></g>',
    catchall: '<rect x="4" y="8" width="56" height="28" rx="5"/><g class="h"><rect x="9" y="13" width="46" height="18" rx="4"/></g>',
    desk: '<rect x="4" y="8" width="56" height="28" rx="5"/><g class="h"><rect x="8" y="11" width="48" height="4" rx="2"/><rect x="8" y="19" width="5" height="13" rx="2.5"/><rect x="17" y="19" width="20" height="13" rx="3"/><circle cx="50" cy="26" r="5"/></g>',
    star: '<path d="M32 4l6 12 13 2-9 9 2 13-12-6-12 6 2-13-9-9 13-2z"/>', tree: '<path d="M32 4l12 14h-6l10 12h-12v8h-8v-8H16l10-12h-6z"/>', heart: '<path d="M32 40C18 30 10 23 10 15a9 9 0 0 1 22-3 9 9 0 0 1 22 3c0 8-8 15-22 25z"/>', round: '<circle cx="32" cy="22" r="17"/>',
    square: '<rect x="15" y="5" width="34" height="34" rx="6"/>', hex: '<path d="M22 5h20l10 17-10 17H22L12 22z"/>', ends: '<rect x="4" y="13" width="56" height="18" rx="9"/>', bar: '<rect x="4" y="14" width="56" height="16" rx="2"/>', barsoft: '<rect x="4" y="14" width="56" height="16" rx="5"/>',
    grid: '<rect x="12" y="6" width="40" height="32" rx="5"/><g class="h">' + [[22, 15], [32, 15], [42, 15], [27, 29], [37, 29]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4.4"/>`).join("") + "</g>" };
  return `<svg viewBox="0 0 64 44"><g fill="#d9b98c" stroke="#8a6a45" stroke-width="1.4">${P[k] || P.rect}</g><style>.h circle{fill:#6b4a2e;stroke:none}</style></svg>`;
};
const ICON_SVG = { none: "", house: "M6 30V18L22 6l16 12v12H28V22h-12v8z", mountain: "M4 30 15 12 21 20 28 8 40 30", wave: "M4 18q6-8 12 0t12 0 12 0M4 28q6-8 12 0t12 0 12 0", leaf: "M8 32C8 14 22 8 36 8 36 22 30 32 8 32ZM8 32 30 12",
  sun: "M22 13a7 7 0 1 0 .1 0M22 3v5M22 36v5M3 22h5M36 22h5M9 9l3 3M32 32l3 3M9 35l3-3M32 12l3-3", paw: "M16 30a6 5 0 1 0 12 0a6 5 0 1 0-12 0M10 20a2.6 3 0 1 0 .1 0M17 14a2.6 3 0 1 0 .1 0M27 14a2.6 3 0 1 0 .1 0M34 20a2.6 3 0 1 0 .1 0",
  star: "M22 4l5 12 13 1-10 8 3 13-11-7-11 7 3-13-10-8 13-1z", tree: "M22 4l11 14h-6l9 11H25v8h-6v-8H8l9-11h-6z", heart: "M22 37C10 28 5 22 5 15a8 8 0 0 1 17-4 8 8 0 0 1 17 4c0 7-5 13-17 22z" };
const rIn = v => { const r = Math.round(+v * 2) / 2; return Number.isInteger(r) ? r : r.toFixed(1); };
const iconTile = k => (k === "snow" ? `<svg viewBox="0 0 44 44"><path d="M22 4v36M6 13l32 18M6 31l32-18M18 6l4 4 4-4M18 38l4-4 4 4" fill="none" stroke="#5a3d26" stroke-width="2.2" stroke-linecap="round"/></svg>` : iconTileB(k));
const iconTileB = k => `<svg viewBox="0 0 44 44"><path d="${ICON_SVG[k]}" fill="none" stroke="#5a3d26" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>${k === "none" ? '<circle cx="22" cy="22" r="11" fill="none" stroke="#b9a994" stroke-width="2"/><path d="M14.5 29.5l15-15" stroke="#b9a994" stroke-width="2"/>' : ""}</svg>`;
const SHIPDOT = ` <i class="tipdot" tabindex="0" data-tip="Shipping is built into every price. Bigger pieces cost a little more because they&#39;re heavier to ship, and we use our own discounted rates to keep it as low as we can. One number, all in." aria-label="About shipping">?</i>`;
const priceTag = v => v ? `+${money(v)}` : "";

const UI = {
  plaque: [
    ["Your number", () => `<label class="f" for="fNum">House number</label><input id="fNum" class="big" type="text" maxlength="6" inputmode="text" autocomplete="off" value="${esc(D.num)}">
      <label class="f" for="fSt" style="margin-top:12px">Street or family name <small>(optional)</small></label><input id="fSt" type="text" maxlength="26" placeholder="Birch Lane" value="${esc(D.street)}">`,
      () => { $("#fNum").oninput = e => set({ num: e.target.value }, true); $("#fSt").oninput = e => set({ street: e.target.value }, true); }],
    ["Size", () => chips("size", Object.entries(M.sizes).map(([k, v]) => [k, v[0], money(r5(v[3] * M.woods[D.wood][1]))])) + `<div class="chips" style="margin-top:8px">${chipRow("orient", Object.entries(M.orient).map(([k, v]) => [k, v]))}</div>`],
    ["Shape|shape", () => tiles("shape", Object.entries(M.shapes).map(([k, v]) => [k, v[0], priceTag(v[1]), svgShape("plaque", k)]))],
    ["Lettering|weight", () => `<div class="row2"><div><label class="f">Number font</label>${select("font", M.fonts)}</div><div><label class="f">Street font</label>${select("streetFont", M.fonts)}</div></div>
      <div class="chips" style="margin-top:10px">${chipRow("weight", Object.entries(M.weight).map(([k, v]) => [k, v[0], priceTag(v[1])]))}</div>`],
    ["Paint fill|fill", () => fillChips() + `<p class="note">Sanded flush after painting so the edges stay crisp.</p>`],
    ["Wood", () => woods() + `<p class="note">White oak and walnut weather best outside.</p>`],
    ["Extras|icon,border", () => tiles("icon", Object.entries(M.icons).map(([k, v]) => [k, v[0], priceTag(v[1]), iconTile(k)])) +
      `<label class="tog" style="margin-top:10px"><input type="checkbox" data-t="border" ${D.border ? "checked" : ""}> Carved border line <small>+${money(M.border)}</small></label>`],
    ["Mounting|mount", () => chips("mount", Object.entries(M.mounts).map(([k, v]) => [k, v[0], priceTag(v[1])]))]
  ],
  serving: [
    ["Size", () => chips("size", Object.entries(M.sizes).map(([k, v]) => [k, v[0], money(r5(v[3] * M.woods[D.wood][1]))]))],
    ["Shape|shape", () => tiles("shape", Object.entries(M.shapes).map(([k, v]) => [k, v[0], priceTag(v[1]), svgShape("serving", k)]))
      + (D.shape === "state" ? `<label class="f" for="fSt" style="margin-top:12px">Pick your state</label><select id="fSt" class="stsel">${STATE_NAMES.map(n => `<option${n === D.state ? " selected" : ""}>${n}</option>`).join("")}</select>
        <p class="note">Cut to the real outline, smoothed just enough for the bit to follow. States with islands get their main landmass.</p>` : ""),
      () => { const s = $("#fSt"); if (s) s.onchange = () => set({ state: s.value }); }],
    ["Handles|handles", () => chips("handles", Object.entries(M.handles).filter(([k]) => !(D.shape === "state" && k === "cut")).map(([k, v]) => [k, v[0], priceTag(v[1])]))],
    ["Well|depth,divide", () => chips("depth", Object.entries(M.depth).map(([k, v]) => [k, v[0], priceTag(v[1])])) + `<div class="chips" style="margin-top:8px">${chipRow("divide", Object.entries(M.divide).map(([k, v]) => [k, v[0], priceTag(v[1])]))}</div>`],
    ["Wood", () => woods()],
    ["Engraved art|art", () => D.shape === "state" ? `<p class="note" style="margin:0">Art isn't offered on state trays: the well follows the coastline.</p>` : artPicker(),
      () => bindArt()],
    ["Engraving|text", () => `<div class="row2"><input id="fTx" type="text" maxlength="24" placeholder="The Millers · Est. 2026" value="${esc(D.text)}">${select("font", MAKE.plaque.fonts)}</div><p class="note">Engraved on the front rim. +${money(M.textAdd)}</p>`,
      () => { $("#fTx").oninput = e => set({ text: e.target.value }, true); }]
  ],
  valet: [
    ["Layout", () => tiles("layout", Object.entries(M.layouts).map(([k, v]) => [k, v[0], { dock: "Phone, watch, keys, coins", catchall: "One big well", desk: "Phone, pens, cards, clips" }[k], svgShape("valet", k)]))],
    ["Size", () => chips("size", Object.entries(M.sizes).map(([k, v]) => [k, v[0], money(r5(v[3] * M.woods[D.wood][1]))]))],
    ["Wood", () => woods()],
    ["Engraving|text", () => `<div class="row2"><input id="fTx" type="text" maxlength="22" placeholder="Initials, a name, a date" value="${esc(D.text)}">${select("font", MAKE.plaque.fonts)}</div><p class="note">Engraved along the front edge. +${money(M.textAdd)}</p>`,
      () => { $("#fTx").oninput = e => set({ text: e.target.value }, true); }]
  ],
  ornament: [
    ["Shape", () => tiles("shape", Object.entries(M.shapes).map(([k, v]) => [k, v[0], '3" across', svgShape("ornament", k)]))],
    ["Your words", () => `<label class="f" for="fL1">Big line (a name)</label><input id="fL1" type="text" maxlength="14" value="${esc(D.l1)}">
      <label class="f" for="fL2" style="margin-top:10px">Small line (a year, "Baby's first Christmas")</label><input id="fL2" type="text" maxlength="16" value="${esc(D.l2)}">
      <div style="margin-top:10px">${select("font", MAKE.plaque.fonts)}</div>`, () => { $("#fL1").oninput = e => set({ l1: e.target.value }, true); $("#fL2").oninput = e => set({ l2: e.target.value }, true); }],
    ["Little picture", () => tiles("icon", Object.entries(M.icons).map(([k, v]) => [k, v[0], "", iconTile(k)]))],
    ["How many", () => chips("count", Object.entries(M.counts).map(([k, v]) => [k, k === "1" ? "1 ornament" : `${k} ornaments`, money(r5(v * (1 + (M.woods[D.wood][1] - 1) * 0.5)))])) + `<p class="note">Same design on each. Want different names? Add another set to your order.</p>`],
    ["Wood", () => woods()]
  ],
  sign: [
    ["Your words", () => `<label class="f" for="fNm">Big line</label><input id="fNm" class="big" type="text" maxlength="18" autocomplete="off" value="${esc(D.name)}">
      <label class="f" for="fSb" style="margin-top:12px">Small line <small>(optional)</small></label><input id="fSb" type="text" maxlength="28" placeholder="Est. 2027" value="${esc(D.sub)}">
      <label class="f" style="margin-top:12px">Lettering</label>${select("font", MAKE.plaque.fonts)}`,
      () => { $("#fNm").oninput = e => set({ name: e.target.value }, true); $("#fSb").oninput = e => set({ sub: e.target.value }, true); }],
    ["Size", () => chips("size", Object.entries(M.sizes).map(([k, v]) => [k, v[0], money(r5(v[3] * M.woods[D.wood][1]))]))],
    ["Shape|shape", () => tiles("shape", Object.entries(M.shapes).map(([k, v]) => [k, v[0], priceTag(v[1]), svgShape("sign", k === "round" ? "stadium" : k)]))],
    ["Paint fill|fill", () => fillChips() + `<p class="note">Natural leaves the bare V-carve. Paint makes it pop from across the room.</p>`],
    ["Wood", () => woods()],
    ["Extras|icon,border", () => tiles("icon", Object.entries(M.icons).map(([k, v]) => [k, v[0], priceTag(v[1]), iconTile(k)])) + `<label class="tog" style="margin-top:10px"><input type="checkbox" data-t="border" ${D.border ? "checked" : ""}> Carved border line <small>+${money(M.border)}</small></label>`],
    ["Hanging|mount", () => chips("mount", Object.entries(M.mounts).map(([k, v]) => [k, v[0], priceTag(v[1])]))]
  ],
  knife: [
    ["Size", () => chips("size", Object.entries(M.sizes).map(([k, v]) => [k, v[0], money(r5(v[3] * M.woods[D.wood][1]))])) + `<p class="note">Counts are for full-size knives. Mix in shears or a steel and it still works.</p>`],
    ["Ends|shape", () => tiles("shape", Object.entries(M.shapes).map(([k, v]) => [k, v[0], priceTag(v[1]), svgShape("knife", { soft: "barsoft", round: "ends", rect: "bar" }[k])]))],
    ["Wood", () => woods()],
    ["Mounting|mount", () => chips("mount", Object.entries(M.mounts).map(([k, v]) => [k, v[0], priceTag(v[1])]))],
    ["Engraving|text", () => `<div class="row2"><input id="fTx" type="text" maxlength="18" placeholder="Jack's Kitchen" value="${esc(D.text)}">${select("font", MAKE.plaque.fonts)}</div><p class="note">Small, along the bottom edge. +${money(M.textAdd)}</p>`,
      () => { $("#fTx").oninput = e => set({ text: e.target.value }, true); }]
  ],
  send: [
    ["The climb", () => `<label class="f" for="fRt">Route or problem</label><input id="fRt" class="big" type="text" maxlength="48" autocomplete="off" value="${esc(D.route)}">
      <div class="row2" style="margin-top:12px"><div><label class="f" for="fGr">Grade</label><input id="fGr" type="text" maxlength="8" placeholder="5.10a, V4" value="${esc(D.grade)}"></div><div><label class="f" for="fAr">Area</label><input id="fAr" type="text" maxlength="28" placeholder="The Trapps" value="${esc(D.area)}"></div></div>
      <div class="row2" style="margin-top:12px"><div><label class="f" for="fDt">Date</label><input id="fDt" type="date" value="${esc(D.date)}"></div><div><label class="f" for="fPt">Partner <small>(optional)</small></label><input id="fPt" type="text" maxlength="24" placeholder="Sam" value="${esc(D.partner)}"></div></div>
      <label class="f" style="margin-top:12px">Lettering</label>${select("font", M.fonts)}`,
      () => { for (const [i, k] of [["#fRt", "route"], ["#fGr", "grade"], ["#fAr", "area"], ["#fDt", "date"], ["#fPt", "partner"]]) $(i).oninput = e => set({ [k]: e.target.value }, true); }],
    ["Size", () => chips("size", Object.entries(M.sizes).map(([k, v]) => [k, v[0], money(r5(v[3] * M.woods[D.wood][1]))]))],
    ["The cliff|cliff", () => chips("cliff", Object.entries(M.cliffs).map(([k, v]) => [k, v])) + `<p class="note">The Gunks skylines come from real elevation data. "Any crag" suits everywhere else.</p>`],
    ["Wood", () => woods()],
    ["Paint fill|fill", () => fillChips()],
    ["Display|mount", () => chips("mount", Object.entries(M.mounts).map(([k, v]) => [k, v[0], priceTag(v[1])]))]
  ],
  pegs: [
    ["Title", () => `<input id="fTl" class="big" type="text" maxlength="24" value="${esc(D.title)}"><label class="f" style="margin-top:12px">Lettering</label>${select("font", M.fonts)}`, () => { $("#fTl").oninput = e => set({ title: e.target.value }, true); }],
    ["Size", () => chips("size", Object.entries(M.sizes).map(([k, v]) => [k, v[0], money(r5(v[3] * M.woods[D.wood][1]))])) + `<p class="note">Fits up to ${M.max[D.size]} climbs.</p>`],
    ["Your climbs|list", () => `<textarea id="fLs" rows="12" spellcheck="false" aria-label="One climb per line">${esc(D.list.map(e => e.filter(Boolean).join(", ")).join("\n"))}</textarea><p class="note"><b id="nLs">${D.list.length}</b> of ${M.max[D.size]} · one per line, name then grade. Up to 12 included, 18 is +${money(M.more[1][1])}, 24 is +${money(M.more[2][1])}.</p>`,
      () => { $("#fLs").oninput = e => { set({ list: e.target.value }, true); $("#nLs").textContent = Math.min(M.max[D.size], parseList(e.target.value).length); }; }],
    ["Wood", () => woods()],
    ["Paint fill|fill", () => fillChips()]
  ],
  charm: [
    ["Shape", () => tiles("shape", Object.entries(M.shapes).map(([k, v]) => [k, v[0], k === "set" ? "All 6 shapes" : "", charmSVG(k)]))],
    ["Grade", () => D.shape === "set" || D.shape === "tag" ? `<input id="fGr" type="text" maxlength="6" value="${esc(D.grade)}"><p class="note">Carved on the grade tag.</p>` : `<p class="note">Only the grade tag has words on it.</p>`, () => { const i = $("#fGr"); if (i) i.oninput = e => set({ grade: e.target.value }, true); }],
    ["How many", () => D.shape === "set" ? `<p class="note">One of each shape, ${money(quoteMake(KIND, D).total)} for all 6.</p>` : chips("count", Object.entries(M.counts).map(([k, v]) => [k, k === "1" ? "1 ornament" : `${k} ornaments`, money(r5(v * (1 + (M.woods[D.wood][1] - 1) * 0.5)))]))],
    ["Wood", () => woods()]
  ],
  lakes: [
    ["How many", () => chips("count", Object.entries(M.counts).map(([k, v]) => [k, k === "5" ? "The 5 lakes" : "5 lakes + the ridge", money(r5(v * M.woods[D.wood][1]))]))],
    ["Water|fill", () => chips("fill", Object.entries(M.fills).map(([k, v]) => [k, v[0], priceTag(v[1])])) + `<p class="note">Resin is poured into each lake and sanded flush, so a glass sits flat.</p>`],
    ["Wood", () => woods()]
  ],
  coaster: [
    ["How many", () => chips("count", Object.entries(M.counts).map(([k, v]) => [k, `Set of ${k}`, money(r5(v * M.woods[D.wood][1]))]))],
    ["Shape", () => tiles("shape", Object.entries(M.shapes).map(([k, v]) => [k, v[0], '4" across', svgShape("coaster", k)]))],
    ["Top|rim", () => chips("rim", Object.entries(M.rims).map(([k, v]) => [k, v[0], priceTag(v[1])])) + `<p class="note">${D.rim === "well" ? "A shallow well keeps the glass centered and the drips in." : "Smooth and flat, easy to stack."}</p>`],
    ["Wood", () => woods()],
    ["Engraved art|art", () => artPicker(M.artAdd, "on the whole set"), () => bindArt()],
    ["Engraving|text", () => `<div class="row2"><input id="fTx" type="text" maxlength="14" placeholder="Initials or a name" value="${esc(D.text)}">${select("font", MAKE.plaque.fonts)}</div><p class="note">Same on every coaster. +${money(M.textAdd)} for the set.</p>`,
      () => { $("#fTx").oninput = e => set({ text: e.target.value }, true); }]
  ],
  flight: [
    ["Layout|layout", () => tiles("layout", Object.entries(M.layouts).map(([k, v]) => [k, v[0], k === "sig" ? "Thumb-hole carry · spill well" : priceTag(v[1]), svgShape("flight", k)]))
      + (D.layout === "sig" ? `<p class="note">Jack's own design: thumb through the hole, fingers over the top, the tray cradles every glass. Slosh lands in the spill well, not the floor. Dots match the beer card. Hang it by the little hole.</p>` : "")],
    ["Glasses", () => (D.layout === "sig" ? chips("count", [["4", "4 glasses"], ["5", "4 + bonus center", "", D.seat !== "fit"]]) : chips("count", Object.entries(M.counts).map(([k, v]) => [k, `${k} glasses`, money(r5(v * M.woods[D.wood][1])), !flightCounts(D).includes(k)])) + (flightCounts(D).length < 4 ? `<p class="note">Greyed-out counts don't fit this shape in one piece of wood. Two rows holds up to 8.</p>` : ""))
      + (D.layout === "sig" && D.seat === "fit" ? `<p class="note">Rings fit 5 oz taster glasses with a 2-1/8″ base, deep enough that they don't tip when you carry it.</p>` : D.layout === "sig" ? `<p class="note">The bonus center glass needs fitted rings, so this one carries 4.</p>` : "")],
    ["How the glasses sit|seat", () => tiles("seat", Object.entries(M.seats).filter(([k]) => !(D.layout === "sig" && k === "rest" && false)).map(([k, v]) => [k, v[0], v[1] ? "+" + money(v[1]) : "Included", seatSvg(k)]))
      + `<p class="note">${M.seats[D.seat][2]}</p>` + (D.seat === "rest" || D.layout === "sig" ? "" : `<p class="f" style="margin:10px 0 6px;font-size:13px;color:var(--muted)">Sized for</p>${chips("glass", Object.entries(M.glasses).map(([k, v]) => [k, v[0]]))}`)],
    ["Wood", () => woods()],
    ["Make it yours|chalk,text", () => `<label class="tog"><input type="checkbox" data-t="chalk" ${D.chalk ? "checked" : ""}> Chalkboard label under each glass <small>+${money(M.chalk)}</small></label>
      <div class="row2" style="margin-top:8px"><input id="fTx" type="text" maxlength="24" placeholder="${D.layout === "paddle" ? "Name on the handle" : "Bar or family name"}" value="${esc(D.text)}">${select("font", MAKE.plaque.fonts)}</div><p class="note">Engraving +${money(M.textAdd)}.</p>`,
      () => { $("#fTx").oninput = e => set({ text: e.target.value }, true); }],
    ["Add glasses|packs", () => `<p class="note" style="margin-top:0">Sold by the dozen, packed in their own padded box. Up to ${M.packMax} dozen per order so they arrive in one piece.</p>
      <div class="packs">${Object.entries(M.packs).map(([k, v]) => { const n = (D.packs || {})[k] || 0, left = M.packMax - Object.values(D.packs || {}).reduce((a, b) => a + b, 0);
        return `<div class="pk${n ? " on" : ""}"><img src="img/make/glass-${k}.jpg" alt="" loading="lazy" onerror="this.style.visibility='hidden'"><b>${v[0].replace(" glasses", "")}</b><small>${money(v[1])} / dozen</small>
        <span class="qty"><button type="button" data-pk="${k}" data-d="-1" ${n ? "" : "disabled"} aria-label="One less dozen">−</button><span>${n}</span><button type="button" data-pk="${k}" data-d="1" ${left ? "" : "disabled"} aria-label="One more dozen">+</button></span></div>`; }).join("")}</div>`,
      () => $$("[data-pk]").forEach(b => b.onclick = () => { const k = b.dataset.pk, P = { ...(D.packs || {}) }; P[k] = Math.max(0, (P[k] || 0) + +b.dataset.d); set({ packs: P }); })]
  ]
}[KIND];
function fillChips() { return `<div class="chips">${Object.entries(M.fills).map(([k, v]) => `<button class="chip${D.fill === k ? " on" : ""}" data-k="fill" data-v="${k}"><span class="dot" style="background:${v[2] || "linear-gradient(135deg,#c9a676,#8a6a45)"}"></span>${v[0]}<small>${priceTag(v[1])}</small></button>`).join("")}</div>`; }
function artPicker(price = ART_PRICE, where = "") {
  const keys = [...new Set(["", ...artOnOffer(), ...(D.art ? [D.art] : [])])], sea = seasonOf();
  return `<div class="artgrid">${keys.map(k => `<button type="button" class="art${D.art === k ? " on" : ""}" data-art="${k}" title="${k ? ART[k].n : "No art"}">${k ? artSVG(k, "#3a2616", 2) : '<span class="none">None</span>'}${k && ART[k].set !== "core" ? '<i class="sea">Seasonal</i>' : ""}<small>${k ? ART[k].n : ""}</small></button>`).join("")}</div>
    <p class="note">V-carved ${where || "into the board"}. +${money(price)}. The 4 seasonal designs change every few months (it's ${sea} now).</p>`;
}
function bindArt() { $$("[data-art]").forEach(b => b.onclick = () => set({ art: b.dataset.art })); }
function seatSvg(k) {
  const g = k === "fit" ? '<ellipse cx="32" cy="24" rx="14" ry="4" class="h"/><path d="M20 24v-14h24v14" fill="none" stroke="currentColor" stroke-width="1.6"/>'
    : k === "through" ? '<rect x="18" y="22" width="28" height="6" class="h"/><path d="M21 34l2-26h18l2 26" fill="none" stroke="currentColor" stroke-width="1.6"/>'
    : '<ellipse cx="32" cy="25" rx="18" ry="3" class="h"/><path d="M22 23V6h20v17" fill="none" stroke="currentColor" stroke-width="1.6"/>';
  return `<svg viewBox="0 0 64 40" style="color:#5b3a22"><rect x="4" y="22" width="56" height="10" rx="3" fill="#c49a6c"/>${g.replace(/class="h"/g, `fill="#5b3a22"`)}</svg>`;
}

function chipRow(key, opts) { return opts.map(([v, l, p, off]) => `<button class="chip${String(D[key]) === String(v) ? " on" : ""}" data-k="${key}" data-v="${v}"${off ? " disabled" : ""}>${l}${p ? `<small>${p}</small>` : ""}</button>`).join(""); }
const chips = (key, opts) => `<div class="chips">${chipRow(key, opts)}</div>`;
const tiles = (key, opts) => `<div class="tiles">${opts.map(([v, l, s, svg, off]) => `<button class="tile${D[key] === v ? " on" : ""}" data-k="${key}" data-v="${v}" ${off ? "disabled" : ""}>${svg}<b>${l}</b>${s ? `<small>${s}</small>` : ""}</button>`).join("")}</div>`;
const select = (key, opts) => `<select data-s="${key}">${Object.entries(opts).map(([k, v]) => `<option value="${k}" ${D[key] === k ? "selected" : ""}>${v}</option>`).join("")}</select>`;
function woods() {
  return `<div class="swatches">${Object.entries(M.woods).map(([k, v]) => { const w = WOOD(k), base = M.sizes ? M.sizes[D.size][3] : M.counts[D.count];
    const k0 = KIND === "ornament" ? 0.5 : 1, at = m => r5(base * (1 + (m - 1) * k0)), dlt = at(v[1]) - at(M.woods[Object.keys(M.woods)[0]][1]);
    return `<button class="sw${D.wood === k ? " on" : ""}" data-k="wood" data-v="${k}"><i style="background:${w.img ? `url(img/wood/${w.img}.jpg) center/cover` : `linear-gradient(135deg,${w.base},${w.dark})`}"></i><span>${v[0]}</span><small>${dlt > 0 ? "+" + money(dlt) : "included"}</small></button>`; }).join("")}</div>`;
}

/* ---------- state ---------- */
let tq = 0;
function charmSVG(k) { const p = makePart("charm", { shape: k === "set" ? "biner" : k, count: "1" }), q = k === "set" ? makePart("charm", {}) : p, f = P => "M" + P.map(a => `${a[0].toFixed(1)} ${(q.H - a[1]).toFixed(1)}`).join("L");
  return `<svg viewBox="-3 -3 ${q.W + 6} ${q.H + 6}"><g fill="#d9b98c" fill-rule="evenodd" stroke="#8a6a45" stroke-width="${q.W / 60}">${q.outlines.map(o => `<path d="${f(o.poly)}Z"/>`).join("")}<g fill="#fff">${q.pockets.map(o => `<path d="${f(o.poly)}Z"/>`).join("")}</g></g><g fill="none" stroke="#5a3d26" stroke-width="${q.W / 70}">${q.lines.map(l => `<path d="${f(l.pts)}"/>`).join("")}</g></svg>`; }
function set(patch, soft) {
  D = cleanMake(KIND, { ...D, ...patch });
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(D)); } catch {}
  if (!soft) renderOpts(); else markOn();
  cancelAnimationFrame(tq); tq = requestAnimationFrame(() => { draw(); summary(); });
}
function markOn() { $$("[data-k]").forEach(b => b.classList.toggle("on", String(D[b.dataset.k]) === b.dataset.v)); }
function renderOpts() {
  const box = $("#opts"), y = scrollY;
  box.innerHTML = UI.map(([tk, h], i) => { const t = tk.split("|")[0]; return `<section class="card"><h3><i>${i + 1}</i>${t}${t === "Size" || t === "Glasses" || t === "Add glasses" ? SHIPDOT : ""}</h3>${h()}</section>`; }).join("");
  UI.forEach(u => u[2] && u[2]());
  box.querySelectorAll("[data-k]").forEach(b => b.onclick = () => { if (b.disabled) return; set({ [b.dataset.k]: b.dataset.v }, !["size", "wood", "count", "layout", "shape", "seat", "glass", "rim"].includes(b.dataset.k)); });
  box.querySelectorAll("[data-s]").forEach(s => s.onchange = () => set({ [s.dataset.s]: s.value }, true));
  box.querySelectorAll("[data-t]").forEach(c => c.onchange = () => set({ [c.dataset.t]: c.checked }, true));
  scrollTo(0, y);
}

/* ---------- preview: the real part geometry, drawn ---------- */
const BEERS = [["#f2c14e", "#d99a22"], ["#e8a33a", "#b86a12"], ["#8a3b1d", "#5c1f0b"], ["#c45a2a", "#8f3512"], ["#f6dc8a", "#e2b54c"], ["#2a160d", "#120804"], ["#e4b34f", "#b07f1e"], ["#a8481f", "#6e2a0d"]];
function partSVG(p, opt = {}) {
  const W = p.W, H = p.H, pad = 8, py = KIND === "knife" && opt.glasses !== false ? 150 : pad, w = WOOD(p.wood), y = v => H - v;
  const pth = P => "M" + P.map(q => `${q[0].toFixed(1)} ${y(q[1]).toFixed(1)}`).join("L") + "Z";
  const ln = P => "M" + P.map(q => `${q[0].toFixed(1)} ${y(q[1]).toFixed(1)}`).join("L");
  const bg = (surfs.find(s => s[0] === surf) || surfs[0])[3], bgc = bg;
  const woodFill = w.img ? `<pattern id="wd" patternUnits="userSpaceOnUse" width="${Math.max(W * 1.05, H * 1.55)}" height="${Math.max(W * 0.7, H * 1.04)}"><image href="img/wood/${w.img}.jpg" width="${Math.max(W * 1.05, H * 1.55)}" height="${Math.max(W * 0.7, H * 1.04)}" preserveAspectRatio="xMidYMid slice"/></pattern>`
    : `<linearGradient id="wd" x1="0" y1="0" x2="1" y2=".3"><stop offset="0" stop-color="${w.base}"/><stop offset=".5" stop-color="${w.dark}" stop-opacity=".55"/><stop offset="1" stop-color="${w.base}"/></linearGradient>`;
  const fillCol = p.fill || "rgba(38,22,10,.82)";
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-pad} ${-py + (py > pad ? 30 : 0)} ${W + 2 * pad} ${H + 2 * py}" role="img" aria-label="Preview">
  <defs>${woodFill}<filter id="in" x="-5%" y="-5%" width="110%" height="110%"><feOffset dx="0" dy="2.2"/><feGaussianBlur stdDeviation="2.4" result="o"/><feComposite in="SourceGraphic" in2="o" operator="out" result="s"/><feFlood flood-color="#1b0f06" flood-opacity=".55"/><feComposite in2="s" operator="in"/><feComposite in2="SourceGraphic" operator="over"/></filter>
  <linearGradient id="sh" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".18"/><stop offset=".4" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".16"/></linearGradient>
  <radialGradient id="foam"><stop offset=".72" stop-color="#fffdf5"/><stop offset="1" stop-color="#e9dfc9"/></radialGradient></defs>
  ${(p.outlines?.length ? p.outlines.map(o => o.poly) : [p.outline]).map(o => `<path d="${pth(o)}" fill="url(#wd)" stroke="${w.dark}" stroke-width="1.4"/><path d="${pth(o)}" fill="url(#sh)"/>`).join("")}`;
  for (const h of p.hogs || []) s += `<path d="${pth(h.poly)}" fill="url(#wd)" filter="url(#in)"/><path d="${pth(h.poly)}" fill="rgba(30,16,6,.13)"/>`;
  for (const k of p.pockets) { const through = k.depth >= p.T; s += through ? `<path d="${pth(k.poly)}" fill="${bg}" stroke="${w.dark}" stroke-width="1"/>`
    : `<path d="${pth(k.poly)}" fill="${k.label === "Chalk labels" ? "#2f3330" : "url(#wd)"}" filter="url(#in)"/>${k.label === "Glass rings" ? `<path d="${pth(k.poly)}" fill="rgba(30,16,6,.22)"/>` : ""}`; }
  if (p.grooves?.length) s += `<g fill="none" stroke="${fillCol}" stroke-width="${p.layout.grooveW}" stroke-linecap="round" stroke-linejoin="round">${p.grooves.map(g => `<path d="${ln(g.pts)}"/>`).join("")}</g>`;
  if (p.lines.length) s += `<g fill="none" stroke="${p.fill ? fillCol : "rgba(38,22,10,.78)"}" stroke-linecap="round" stroke-linejoin="round">${p.lines.map(l => `<path d="${ln(l.pts)}" stroke-width="${Math.max(1, l.depth * (KIND === "sign" ? 2 : 1.9)).toFixed(2)}"/>`).join("")}</g>`;
  for (const k of p.pockets) if (k.resin) s += `<path d="${pth(k.poly)}" fill="${k.resin}" opacity=".93"/><path d="${pth(k.poly)}" fill="none" stroke="#fff" stroke-opacity=".28" stroke-width=".7"/>`;
  for (const [hx, hy] of p.holes) s += `<circle cx="${hx}" cy="${y(hy)}" r="${KIND === "ornament" || KIND === "charm" ? 2.1 : 1.8}" fill="${KIND === "ornament" || KIND === "charm" ? bgc : "#2a1a0e"}" stroke="${w.dark}" stroke-width=".6"/>`;
  if (KIND === "knife" && opt.glasses !== false) s += knivesSVG(p, y);
  if (KIND === "serving" && D.handles === "brass") for (const x of [7.5, W - 7.5]) s += `<rect x="${x - 5}" y="${y(H / 2 + 52)}" width="10" height="104" rx="5" fill="#c9a24e" stroke="#8c6a26" stroke-width="1.2"/>`;
  for (const dt of p.dots || []) s += `<circle cx="${dt.x}" cy="${y(dt.y)}" r="${dt.depth}" fill="rgba(30,16,6,.75)"/>`;
  if (p.spots && opt.glasses !== false) p.spots.forEach(([gx, gy], i) => { const r = p.glassD / 2, [a, b] = BEERS[i % BEERS.length], cy = y(gy), id = "b" + i;
    s += `<defs><radialGradient id="${id}" cx=".38" cy=".35" r=".75"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></radialGradient></defs>
    <g><circle cx="${gx + 3}" cy="${cy + 5}" r="${r}" fill="#000" opacity=".25"/><circle cx="${gx}" cy="${cy}" r="${r}" fill="rgba(255,255,255,.55)" stroke="rgba(255,255,255,.9)" stroke-width="1.2"/>
    <circle cx="${gx}" cy="${cy}" r="${r * 0.9}" fill="url(#${id})"/><circle cx="${gx}" cy="${cy}" r="${r * 0.8}" fill="none" stroke="#fbf3df" stroke-opacity=".9" stroke-width="${r * 0.2}"/>
    <ellipse cx="${gx - r * 0.38}" cy="${cy - r * 0.42}" rx="${r * 0.26}" ry="${r * 0.09}" fill="#fff" opacity=".7" transform="rotate(-35 ${gx - r * 0.38} ${cy - r * 0.42})"/></g>`; });
  return s + "</svg>";
}
/* a few knives on the rack, so the size makes sense */
function knivesSVG(p, y) {
  const n = p.knives, x0 = 40, st = (p.W - 80) / Math.max(1, n - 1); let o = `<g opacity=".97">`;
  for (let i = 0; i < n; i++) { const x = x0 + i * st, L = [150, 128, 168, 112, 140, 96, 158][i % 7], w = [13, 10, 15, 8, 12, 7, 14][i % 7], top = y(p.H / 2) - L * 0.62, h = L * 0.62;
    o += `<path d="M${x - w} ${top + L}V${top + L * 0.34}Q${x - w} ${top + 6} ${x + w * 0.9} ${top - 8}V${top + L}Z" fill="url(#steel)" stroke="#8a9096" stroke-width=".7"/><rect x="${x - w * 0.62}" y="${top + L}" width="${w * 1.42}" height="${h}" rx="5" fill="#4a2e1f"/><circle cx="${x}" cy="${top + L + h * 0.3}" r="1.7" fill="#c9ccd0"/><circle cx="${x}" cy="${top + L + h * 0.7}" r="1.7" fill="#c9ccd0"/>`; }
  return `<defs><linearGradient id="steel" x1="0" x2="1"><stop offset="0" stop-color="#f3f5f6"/><stop offset=".55" stop-color="#b9bfc5"/><stop offset="1" stop-color="#dfe3e6"/></linearGradient></defs>` + o + "</g>";
}
let lastP = null;
let VIEW = "layout", V3 = null, v3p = null;
async function draw3() {
  if (VIEW === "layout") return; const st = $("#stage"); st.classList.add("loading");
  try { if (!V3) { const m = await (v3p ||= import("./maker3d.js")); V3 = m.createViewer($("#v3d"), { kind: KIND }); }
    V3.setMode(VIEW === "real" ? "real" : "3d"); await V3.show(lastP || makePart(KIND, D), { wood: WOOD(D.wood), surface: surf, brass: D.handles === "brass", mount: D.mount, bare: BARE }); }
  catch (e) { console.error(e); toast("3D view needs a newer browser"); } finally { st.classList.remove("loading"); }
}
$$("[data-view]").forEach(b => b.onclick = () => { VIEW = b.dataset.view; $$("[data-view]").forEach(x => x.classList.toggle("on", x === b)); const st = $("#stage");
  st.classList.toggle("m3", VIEW !== "layout"); st.classList.toggle("real", VIEW === "real"); propBtn(); if (VIEW === "layout") { V3?.stop(); paintSurf(); } else { st.style.background = VIEW === "real" ? "#1e1a16" : "radial-gradient(120% 90% at 50% 35%,#fff 0,#efe6d8 75%,#e6dac7 100%)"; draw3(); } });
let d3t = 0;
function draw() {
  const p = makePart(KIND, D); lastP = p; if (VIEW !== "layout") { clearTimeout(d3t); d3t = setTimeout(draw3, 180); }
  $("#pv").innerHTML = partSVG(p);
  const inW = (p.W / 25.4).toFixed(1).replace(/\.0$/, ""), inH = (p.H / 25.4).toFixed(1).replace(/\.0$/, "");
  $("#dims").textContent = `Size: ${KIND === "coaster" || KIND === "lakes" ? "4″ each" : KIND === "charm" ? "about 3″ each" : `~${rIn(inW)}″ × ${rIn(inH)}″`}  ·  Thickness: ${p.T < 10 ? "3/8" : "3/4"}″`;
}
let BARE = false;
const PROP_N = { flight: "glasses", serving: "props", plaque: "hardware", knife: "knives", pegs: "pegs", lakes: "resin" };
function propBtn() {   // show / hide whatever we set on the piece (glasses, a mug, standoffs) in 3D and Real look
  let b = $("#propTog"); if (!b) { b = document.createElement("button"); b.id = "propTog"; b.type = "button"; b.className = "proptog"; $("#stage").appendChild(b);
    b.onclick = () => { BARE = !BARE; propBtn(); draw3(); }; }
  b.hidden = VIEW === "layout" || !PROP_N[KIND]; b.textContent = (BARE ? "Show " : "Hide ") + PROP_N[KIND]; b.classList.toggle("off", BARE);
}
function summary() {
  const q = quoteMake(KIND, D), box = $("#opts");
  const title = KIND === "coaster" ? `Set of ${D.count} coasters` : KIND === "charm" ? (D.shape === "set" ? "Climbing ornaments, set of 6" : M.shapes[D.shape][0] + " ornament" + (D.count > 1 ? "s" : "")) : KIND === "flight" ? M.layouts[D.layout][0] + (D.layout === "sig" ? "" : " flight tray") : M.name;
  const opts = HGCheckout.readOpts(box).map((o, i) => { const keys = (UI[+o.go][0].split("|")[1] || "").split(","), add = q.lines.slice(1).filter(l => keys.includes(l[2])).reduce((a, l) => a + l[1], 0); if (o.k === "Your climbs") o = { ...o, v: `${D.list.length} climbs`, rm: undefined };
    return add ? { ...o, pr: "+" + money(add) } : o; }).filter(o => o.v !== title);
  const fin = (["ornament", "plaque", "sign", "knife", "coaster", "send", "pegs", "charm", "lakes"].includes(KIND) ? [] : [[`Handgrain Sweep brush ${HGSite.tip("A tiny brush for the corners of your pockets. Firm bristles on one end, a walnut scraper on the other.", "img/store/sweep-brush.jpg")}`, `<span style="color:var(--ok)">Free</span>`]]).concat([["Shipping + tax", `<span style="color:var(--ok)">Included</span>`]]);
  const L = $("#lines"); L.innerHTML = HGCheckout.summaryHTML({ title, base: q.lines[0][1], opts, fin, total: q.total });
  HGCheckout.bindSummary(L, i => HGCheckout.goCard(box, i), i => HGCheckout.clearCard(box, i));
  $("#grand").textContent = money(q.total); $("#mTot").textContent = money(q.total);
}

/* ---------- surfaces ---------- */
function surfBar() {
  const b = $("#surfs"); b.innerHTML = `<span>${KIND === "plaque" ? "Background:" : "Background:"}</span>` + surfs.map(([k, n, css]) => `<button title="${n}" aria-label="${n}" data-sf="${k}" style="background:${css}"></button>`).join("");
  b.querySelectorAll("[data-sf]").forEach(x => x.onclick = () => { surf = x.dataset.sf; if (VIEW === "layout") paintSurf(); draw(); });
  paintSurf();
}
function paintSurf() { const s = surfs.find(x => x[0] === surf); $("#stage").style.background = s[2]; $$("[data-sf]").forEach(x => x.classList.toggle("on", x.dataset.sf === surf)); }

/* ---------- share + save ---------- */
const shareUrl = () => location.origin + location.pathname + "#d=" + enc(D);
function toast(t) { const d = document.createElement("div"); d.className = "toast"; d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), 2600); }
async function copy() { try { await navigator.clipboard.writeText(shareUrl()); toast("Link copied. Paste it anywhere."); } catch { prompt("Copy this link", shareUrl()); } }
async function share() { const data = { title: "My Handgrain " + M.name.toLowerCase(), url: shareUrl() }; if (navigator.share) { try { await navigator.share(data); } catch {} } else copy(); }
async function snapBlob() {
  if (V3 && VIEW !== "layout") return await (await fetch(V3.snapshot())).blob();
  const svg = partSVG(lastP || makePart(KIND, D)), W = 1600, H = 1200, cv = Object.assign(document.createElement("canvas"), { width: W, height: H }), g = cv.getContext("2d");
  const s = surfs.find(x => x[0] === surf); g.fillStyle = s[3]; g.fillRect(0, 0, W, H);
  // inline the wood image so the canvas isn't tainted
  let txt = svg; const m = txt.match(/href="(img\/wood\/[^"]+)"/);
  if (m) { const b = await (await fetch(m[1])).blob(); const u = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(b); }); txt = txt.replace(m[1], u); }
  const im = new Image(); im.src = URL.createObjectURL(new Blob([txt], { type: "image/svg+xml" })); await im.decode();
  const k = Math.min(W * 0.86 / im.width, H * 0.82 / im.height); g.shadowColor = "rgba(30,18,8,.35)"; g.shadowBlur = 40; g.shadowOffsetY = 18;
  g.drawImage(im, (W - im.width * k) / 2, (H - im.height * k) / 2, im.width * k, im.height * k); g.shadowColor = "transparent";
  if (window.HGSite?.stamp) HGSite.stamp(g, W, H);
  return await new Promise(r => cv.toBlob(r, "image/png"));
}
async function snap() { const a = document.createElement("a"); a.href = URL.createObjectURL(await snapBlob()); a.download = `my-handgrain-${KIND}.png`; a.click(); toast("Image saved"); }

/* ---------- checkout ---------- */
const CO = {}, srcTag = () => { try { return sessionStorage.getItem("hg_src") || undefined; } catch {} };
function mountCheckout() {
  const box = $("#co"); if (!box || !window.HGCheckout) return;
  HGCheckout.mount(box, { state: CO, total: () => quoteMake(KIND, D).total, needs21: () => false, purchase: async info => {
    if (C.api) { const r = await fetch(C.api + "/checkout", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind: "make", product: KIND, design: D, src: srcTag(), email: info.email, name: info.name, embedded: !!info.embedded }) });
      const j = await r.json(); if (j.clientSecret || j.url) return j; throw new Error(j.error || "Checkout failed"); }
    const id = HGSite.orderId(), q = quoteMake(KIND, D);
    const order = { id, kind: "make", product: KIND, d: q.d, name: info.name, email: info.email, address: [info.addr, info.city, info.zip].filter(Boolean).join(", "), date: new Date().toLocaleDateString("en-CA"),
      status: "new", thick: lastP?.T || 19.05, rough: (lastP?.T || 19.05) < 10 ? 12.7 : 25.4, total: q.total, src: srcTag(), quote: q.lines, summary: makeSummary(KIND, q.d) };
    HGSite.saveOrder(order);
    return { demo: true, id };
  } });
  const sh = $("#share"); if (sh && !sh.firstChild) { sh.innerHTML = HGCheckout.shareHTML(); HGCheckout.bindShare(sh, { share, save: snap, copy, url: shareUrl }); }
}

/* ---------- start ---------- */
renderOpts(); surfBar(); draw(); summary(); mountCheckout();
$("#mGo")?.addEventListener("click", () => $("#co").scrollIntoView({ behavior: "smooth", block: "center" }));
