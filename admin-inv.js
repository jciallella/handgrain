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
async function render() {
  const sold = {}; (await storeOrders()).forEach(o => (o.items || []).forEach(l => { sold[l.id] = (sold[l.id] || 0) + (+l.qty || 0); }));
  const rows = STORE.map(p => ({ p, sold: sold[p.id] || 0, left: Math.max(0, p.stock - (sold[p.id] || 0)) }));
  const units = rows.reduce((a, r) => a + r.left, 0), value = rows.reduce((a, r) => a + r.left * r.p.price, 0), soldN = rows.reduce((a, r) => a + r.sold, 0), out = rows.filter(r => !r.left).length;
  $("#invView").innerHTML = `<h2>Inventory</h2>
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
  $("#ordersView").hidden = v !== "orders"; $("#invView").hidden = v !== "inventory";
  if (v === "inventory") render();
  history.replaceState(null, "", v === "orders" ? location.pathname : "#inventory");
}
document.querySelectorAll(".adtabs [data-view]").forEach(b => b.addEventListener("click", () => show(b.dataset.view)));
if (location.hash === "#inventory") show("inventory");
