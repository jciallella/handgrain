// Admin › Inventory: the ready-to-ship catalog (store-items.mjs) with what has sold so far.
import { STORE, STORE_CATS } from "./store-items.mjs";
const $ = s => document.querySelector(s), C = window.HG_CONFIG || {};
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const money = v => "$" + (+v).toLocaleString("en-US", { minimumFractionDigits: +v % 1 ? 2 : 0, maximumFractionDigits: 2 });
const CAT = Object.fromEntries(STORE_CATS);

async function storeOrders() {
  let list = []; try { list = JSON.parse(localStorage.getItem("hg_orders") || "[]"); } catch {}
  if (C.api) { try { const t = sessionStorage.getItem("hg_admin") || ""; const r = await fetch(C.api + "/orders", { headers: { authorization: "Bearer " + t } }); if (r.ok) { const j = await r.json(); list = list.concat(j.orders || []); } } catch {} }
  return list.filter(o => o.kind === "store" && o.status !== "pending");
}
/* ---------- Stock inventory: what's on hand to make things with ---------- */
const STOCK_KEY = "hg_stock";
const STOCK_DEFAULT = [
  ["Lumber (board feet)", [["Hard maple", "bf"], ["White oak", "bf"], ["Cherry", "bf"], ["Black walnut", "bf"], ["Spalted maple", "bf"], ["Purpleheart", "bf"], ["Shedua", "bf"], ["Burl", "bf"], ["Cedar (yard stakes)", "bf"]]],
  ["Bits", [['1-3/8" surfacing bit', "ea"], ['1/4" flat end mill', "ea"], ['1/8" flat end mill', "ea"], ['1/8" ball nose', "ea"], ["90° V-bit", "ea"], ['1/8" roundover', "ea"], ["Spare DeWalt brushes", "set"]]],
  ["Hardware", [["Stainless stash box cups", "ea"], ["Stainless grinders (for wood caps)", "ea"], ["Brass bar handles", "pair"], ["Stainless standoffs", "set of 4"], ["Lid magnets", "ea"], ["Cheese knife blades", "ea"], ["Knife set blades", "set"], ["Slicer heads", "ea"], ["Bottle opener inserts", "ea"], ["Pizza wheels", "ea"], ["Keyhole screws + anchors", "kit"], ["Rubber feet", "ea"], ["Taster glasses 5 oz", "ea"]]],
  ["Finishing", [["Mineral oil", "bottle"], ["Beeswax / board butter", "jar"], ["Pure tung oil (outdoor)", "can"], ["Paint fill: black", "jar"], ["Paint fill: white", "jar"], ["Paint fill: gold", "jar"], ["Chalkboard paint", "jar"], ["Epoxy (fills)", "kit"], ["Resin (topo lakes)", "kit"], ["Sandpaper 120", "sheet"], ["Sandpaper 180", "sheet"], ["Sandpaper 220", "sheet"]]],
  ["Packing", [["Boxes small", "ea"], ["Boxes medium", "ea"], ["Boxes large", "ea"], ["Kraft paper", "roll"], ["Care cards", "ea"], ["Thank-you notes", "ea"], ["Tape", "roll"]]],
  ["Tray gear (resale)", [["BIC lighters", "ea"], ["Rolling papers (assorted)", "pack"], ["Cones 3-pack", "pack"], ["Grinders 2.5\"", "ea"], ["CVault small", "ea"], ["Bamboo pokers", "pack"], ["Scissors", "ea"]]]
];
const stockLoad = () => { try { const s = JSON.parse(localStorage.getItem(STOCK_KEY)); if (s?.groups) return s; } catch {} return { groups: STOCK_DEFAULT.map(([g, items]) => ({ g, items: items.map(([n, u]) => ({ n, u, have: 0, min: 0, note: "" })) })) }; };
const stockSave = s => localStorage.setItem(STOCK_KEY, JSON.stringify(s));
const WOODNAME = { maple: "Hard maple", oak: "White oak", cherry: "Cherry", walnut: "Black walnut", spalted: "Spalted maple", purple: "Purpleheart", shedua: "Shedua", burl: "Burl" };
function woodOf(o) { const raw = o.d?.wood || o.px?.wood || o.priceInput?.wood || (o.parts && o.parts[0]?.wood) || String(o.code || "").split("_")[7] || ""; return WOODNAME[raw] || o.summary?.wood || raw; }
function demand() {   // board feet the open (not shipped) orders need, by wood
  const out = {}; let list = []; try { list = allOrders(); } catch { return out; }
  for (const o of list) { if (["shipped", "pending"].includes(o.status) || o.kind === "store") continue;
    let g; try { g = geom(o); } catch { continue; } if (!g?.bw) continue;
    const bf = g.bw * g.bh * Math.max(g.rough || 25.4, g.T || 19) / 16387.064 / 144 * 1.15;   // +15% waste
    const w = woodOf(o) || "Unknown"; (out[w] ||= { bf: 0, n: 0 }); out[w].bf += bf; out[w].n++; }
  return out;
}
function renderStock(box) {
  const S = stockLoad(), need = demand(), have = {}; S.groups[0]?.items.forEach(i => have[i.n] = +i.have || 0);
  const low = S.groups.flatMap(g => g.items.filter(i => +i.min > 0 && +i.have <= +i.min).map(i => i.n));
  const short = Object.entries(need).map(([w, v]) => [w, v, Math.max(0, v.bf - (have[w] || 0))]).sort((a, b) => b[2] - a[2]);
  box.innerHTML = `<div class="stats"><div class="stat"><b>${low.length}</b><span>items at or below reorder level</span></div><div class="stat"><b>${short.filter(x => x[2] > 0.05).length}</b><span>woods short for open orders</span></div>
      <div class="stat"><b>${Object.values(need).reduce((a, v) => a + v.n, 0)}</b><span>open orders counted</span></div><div class="stat"><b>${Object.values(need).reduce((a, v) => a + v.bf, 0).toFixed(1)}</b><span>board feet needed (incl. 15% waste)</span></div></div>
    ${short.length ? `<h3>Wood for open orders</h3><div class="tablewrap"><table><thead><tr><th>Wood</th><th class="n">Orders</th><th class="n">Need (bf)</th><th class="n">On hand (bf)</th><th class="n">To buy</th></tr></thead><tbody>
      ${short.map(([w, v, s]) => `<tr><td><b>${esc(w)}</b></td><td class="n">${v.n}</td><td class="n">${v.bf.toFixed(1)}</td><td class="n">${(have[w] || 0).toFixed(1)}</td><td class="n ${s > 0.05 ? "out" : ""}">${s > 0.05 ? s.toFixed(1) + " bf" : "✓ enough"}</td></tr>`).join("")}</tbody></table></div>` : ""}
    ${low.length ? `<p class="buy"><b>Shopping list:</b> ${low.map(esc).join(" · ")}</p>` : ""}
    ${S.groups.map((g, gi) => `<h3>${esc(g.g)}</h3><div class="tablewrap"><table class="stock"><thead><tr><th>Item</th><th>Unit</th><th class="n">On hand</th><th class="n">Reorder at</th><th>Notes</th><th></th></tr></thead><tbody>
      ${g.items.map((it, ii) => `<tr class="${+it.min > 0 && +it.have <= +it.min ? "lowrow" : ""}"><td><input class="nm" data-g="${gi}" data-i="${ii}" data-f="n" value="${esc(it.n)}"></td><td><input class="un" data-g="${gi}" data-i="${ii}" data-f="u" value="${esc(it.u)}"></td>
        <td class="n"><span class="qty"><button data-step="-1" data-g="${gi}" data-i="${ii}" aria-label="Less">−</button><input type="number" step="any" data-g="${gi}" data-i="${ii}" data-f="have" value="${+it.have || 0}"><button data-step="1" data-g="${gi}" data-i="${ii}" aria-label="More">+</button></span></td>
        <td class="n"><input type="number" step="any" class="mn" data-g="${gi}" data-i="${ii}" data-f="min" value="${+it.min || 0}"></td><td><input class="nt" data-g="${gi}" data-i="${ii}" data-f="note" value="${esc(it.note)}" placeholder="supplier, size…"></td>
        <td><button class="x" data-del="${gi}:${ii}" aria-label="Remove">×</button></td></tr>`).join("")}
      <tr><td colspan="6"><button class="add" data-add="${gi}">+ Add item</button></td></tr></tbody></table></div>`).join("")}
    <p class="tools"><button class="btn ghost" data-exp>Export stock (JSON)</button> <label class="btn ghost">Import<input type="file" accept="application/json" data-imp hidden></label> <small>Saved in this browser. Export it to back up or send to Claude.</small></p>`;
  const S2 = () => stockLoad();
  box.querySelectorAll("input[data-f]").forEach(el => el.onchange = () => { const s = S2(), it = s.groups[el.dataset.g].items[el.dataset.i]; it[el.dataset.f] = el.type === "number" ? +el.value : el.value; stockSave(s); renderStock(box); });
  box.querySelectorAll("[data-step]").forEach(b => b.onclick = () => { const s = S2(), it = s.groups[b.dataset.g].items[b.dataset.i]; it.have = Math.max(0, (+it.have || 0) + +b.dataset.step); stockSave(s); renderStock(box); });
  box.querySelectorAll("[data-add]").forEach(b => b.onclick = () => { const s = S2(); s.groups[b.dataset.add].items.push({ n: "New item", u: "ea", have: 0, min: 0, note: "" }); stockSave(s); renderStock(box); });
  box.querySelectorAll("[data-del]").forEach(b => b.onclick = () => { const [g, i] = b.dataset.del.split(":"); const s = S2(); s.groups[g].items.splice(i, 1); stockSave(s); renderStock(box); });
  box.querySelector("[data-exp]").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(stockLoad(), null, 1)], { type: "application/json" })); a.download = "handgrain-stock.json"; a.click(); };
  box.querySelector("[data-imp]").onchange = async e => { try { const s = JSON.parse(await e.target.files[0].text()); if (s.groups) { stockSave(s); renderStock(box); } } catch { alert("That file isn't a stock export."); } };
}
let INV_TAB = location.hash === "#stock" ? "stock" : "store";
async function render() {
  const v = $("#invView");
  v.innerHTML = `<h2>Inventory</h2><div class="invtabs"><button data-inv="store" class="${INV_TAB === "store" ? "on" : ""}">Store inventory <small>ready-to-ship pieces</small></button><button data-inv="stock" class="${INV_TAB === "stock" ? "on" : ""}">Stock inventory <small>wood, bits, hardware, supplies</small></button></div><div id="invBody"></div>`;
  v.querySelectorAll("[data-inv]").forEach(b => b.onclick = () => { INV_TAB = b.dataset.inv; history.replaceState(null, "", "#" + (INV_TAB === "stock" ? "stock" : "inventory")); render(); });
  if (INV_TAB === "stock") { const b = $("#invBody"); b.innerHTML = `<p class="lede">What you have on hand to make things with. Set a reorder level and anything at or below it lands on the shopping list. The wood table compares open orders with the lumber you have.</p><div id="stockBox"></div>`; renderStock($("#stockBox")); return; }
  await renderStore($("#invBody"));
}
async function renderStore(box) {
  const sold = {}; (await storeOrders()).forEach(o => (o.items || []).forEach(l => { sold[l.id] = (sold[l.id] || 0) + (+l.qty || 0); }));
  const rows = STORE.map(p => ({ p, sold: sold[p.id] || 0, left: Math.max(0, p.stock - (sold[p.id] || 0)) }));
  const units = rows.reduce((a, r) => a + r.left, 0), value = rows.reduce((a, r) => a + r.left * r.p.price, 0), soldN = rows.reduce((a, r) => a + r.sold, 0), out = rows.filter(r => !r.left).length;
  box.innerHTML = `
    <p class="lede">Ready-to-ship pieces in the Shop. To add a piece or change a price or stock count, edit <code>store-items.mjs</code> (or tell Claude). "Sold" counts paid Shop orders${C.api ? "" : " placed in this browser (preview mode)"}.</p>
    <div class="stats"><div class="stat"><b>${units}</b><span>pieces on the shelf</span></div><div class="stat"><b>${money(value)}</b><span>shelf value at list price</span></div>
      <div class="stat"><b>${soldN}</b><span>sold</span></div><div class="stat"><b>${out}</b><span>sold out</span></div></div>
    <div class="tablewrap"><table><thead><tr><th></th><th>Piece</th><th>Category</th><th>Wood</th><th class="n">Price</th><th class="n">Stocked</th><th class="n">Sold</th><th class="n">Left</th></tr></thead><tbody>
    ${rows.map(({ p, sold, left }) => `<tr><td><img src="img/store/${esc(p.photos[0])}" alt=""></td><td><a href="store.html#p=${esc(p.id)}" target="_blank" rel="noopener"><b>${esc(p.name)}</b></a><br><small style="color:var(--muted)">${esc(p.size)}</small></td>
      <td><span class="cat">${esc(CAT[p.cat] || p.cat)}</span></td><td>${esc(p.wood)}</td><td class="n">${money(p.price)}</td><td class="n">${p.stock}</td><td class="n">${sold}</td>
      <td class="n ${left === 0 ? "out" : left <= 1 ? "low" : ""}">${left === 0 ? "Sold out" : left}</td></tr>`).join("")}</tbody></table></div>`;
}
function show(v) {
  document.querySelectorAll(".adtabs [data-view]").forEach(b => b.classList.toggle("on", b.dataset.view === v));
  $("#ordersView").hidden = v !== "orders"; $("#invView").hidden = v !== "inventory"; $("#mailView").hidden = v !== "mail";
  if (v === "inventory") render(); if (v === "mail") import("./admin-mail.js").then(m => m.open());
  history.replaceState(null, "", v === "orders" ? location.pathname : v === "mail" ? "#newsletter" : INV_TAB === "stock" ? "#stock" : "#inventory");
}
document.querySelectorAll(".adtabs [data-view]").forEach(b => b.addEventListener("click", () => show(b.dataset.view)));
if (location.hash === "#inventory" || location.hash === "#stock") show("inventory"); if (location.hash === "#newsletter") show("mail");
