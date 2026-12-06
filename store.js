// Handgrain Store: ready-to-ship pieces. Catalog lives in store-items.mjs (shared with the server, which re-prices every order).
import { STORE, STORE_CATS, storeItem, quoteStore } from "./store-items.mjs";

const C = window.HG_CONFIG || {}, $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const money = v => "$" + (+v).toFixed(2).replace(/\.00$/, "");
const img = f => "img/store/" + f;
const CAT_NAME = Object.fromEntries(STORE_CATS);
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };

let CAT = "all";
let BAG = store.get("hg_bag", []).filter(b => storeItem(b.id));          // [{id, qty}]
const CO = {};
const left = p => p.stock;                                                 // live stock comes from the server later

function tagOf(p) { return p.stock <= 0 ? '<span class="tag sold">Sold</span>' : p.stock === 1 ? '<span class="tag">One of a kind</span>' : p.stock <= 3 ? `<span class="tag">${p.stock} left</span>` : ""; }
function card(p) {
  return `<a class="pc${p.stock <= 0 ? " soldout" : ""}" href="#p=${p.id}" data-id="${p.id}">
    <div class="ph"><img src="${img(p.photos[0])}" alt="${esc(p.name)}" loading="lazy">${p.photos[1] ? `<img class="alt" src="${img(p.photos[1])}" alt="" loading="lazy">` : ""}${tagOf(p)}</div>
    <div class="meta"><h3>${esc(p.name)}</h3><span class="price">${money(p.price)}</span></div>
    <div class="sub">${esc(p.wood)} · ${esc(p.size)}</div></a>`;
}
function renderList() {
  $("#cats").innerHTML = STORE_CATS.filter(([k]) => k === "all" || STORE.some(p => p.cat === k)).map(([k, n]) => `<button data-cat="${k}" class="${k === CAT ? "on" : ""}">${n}</button>`).join("");
  $("#grid").innerHTML = STORE.filter(p => CAT === "all" || p.cat === CAT).map(card).join("");
}

let QTY = 1;
function renderItem(id) {
  const p = storeItem(id); if (!p) { location.hash = ""; return; }
  QTY = 1;
  const signed = p.cat !== "small" ? [["Signed", "Handgrain mark on the back"]] : [];
  const finish = p.cat === "small" ? (p.id.startsWith("pen") ? "Friction-polished, waxed" : p.id === "scraper-card" ? "Brushed stainless" : "Oil and wax") : "Food-safe oil and wax";
  const rows = [["Wood", p.wood], ["Size", p.size], ["Finish", finish], ...signed, ["Ships", "Free, in 1–2 days"], ["Guarantee", "Lifetime"]];
  const more = STORE.filter(q => q.cat === p.cat && q.id !== p.id).slice(0, 3);
  $("#item").innerHTML = `<a class="st-back" href="#">← All pieces</a>
    <div class="pv">
      <div><div class="main"><img id="pvMain" src="${img(p.photos[0])}" alt="${esc(p.name)}"></div>
        ${p.photos.length > 1 ? `<div class="thumbs">${p.photos.map((f, i) => `<button data-ph="${f}" class="${i ? "" : "on"}" aria-label="Photo ${i + 1}"><img src="${img(f)}" alt=""></button>`).join("")}</div>` : ""}</div>
      <div class="info">
        <p class="eyebrow">${esc(CAT_NAME[p.cat] || "")}</p>
        <h1>${esc(p.name)}</h1>
        <p class="pp">${money(p.price)}</p>
        ${p.stock === 1 ? `<p class="unique"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z"/></svg><span><b>One of a kind.</b> This item is one of a kind and you will receive this exact item when you buy it.</span></p>`
          : `<p class="stock">${p.stock <= 0 ? "Sold. Want one made? Design your own." : `${p.stock} in stock`}</p>`}
        <p class="blurb">${esc(p.blurb)}</p>
        <dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join("")}</dl>
        <div class="acts">${p.stock > 1 ? `<span class="qty"><button data-q="-1" aria-label="Fewer">−</button><span id="qtyV">1</span><button data-q="1" aria-label="More">+</button></span>` : ""}
          <button class="btn" data-add="${p.id}" ${p.stock <= 0 ? "disabled" : ""}>Add to bag</button>
          <button class="btn ghost" data-buy="${p.id}" ${p.stock <= 0 ? "disabled" : ""}>Buy now</button></div>
      </div>
    </div>
    ${more.length ? `<section class="st-more"><h2>More like this</h2><div class="st-grid">${more.map(card).join("")}</div></section>` : ""}`;
}
function route() {
  const id = location.hash.startsWith("#p=") ? decodeURIComponent(location.hash.slice(3)) : "";
  $("#list").hidden = !!id; $("#item").hidden = !id;
  if (id) { renderItem(id); document.title = (storeItem(id)?.name || "Shop") + " · Handgrain"; window.scrollTo({ top: 0 }); }
  else { renderList(); document.title = "Ready to Ship · Handgrain Shop"; }
}

/* ---------- bag ---------- */
function saveBag() { store.set("hg_bag", BAG); }
function bagTotal() { return BAG.reduce((a, b) => a + (storeItem(b.id)?.price || 0) * b.qty, 0); }
function addToBag(id, q = 1) {
  const p = storeItem(id); if (!p || p.stock <= 0) return;
  const cur = BAG.find(b => b.id === id), want = Math.min(p.stock, (cur ? cur.qty : 0) + q);
  if (cur) cur.qty = want; else BAG.push({ id, qty: want });
  if (CO.stage === "done") { delete CO.stage; CO.open = false; }
  saveBag(); renderBag(); toast(cur && cur.qty === p.stock && p.stock === 1 ? "Already in your bag" : `Added: ${p.name}`);
}
function renderBag() {
  $("#bagN").textContent = BAG.reduce((a, b) => a + b.qty, 0);
  $("#bagItems").innerHTML = BAG.length ? BAG.map(b => { const p = storeItem(b.id);
    return `<div class="it"><img src="${img(p.photos[0])}" alt=""><div><b>${esc(p.name)}</b><small>${esc(p.wood)}${b.qty > 1 ? ` · ${b.qty} ×` : ""}</small></div>
      <div class="r">${money(p.price * b.qty)}<button data-rm="${p.id}">Remove</button></div></div>`; }).join("")
    : (CO.stage === "done" ? "" : '<p class="empty">Your bag is empty.<br>Find something you love.</p>');
  $("#bagTot").textContent = money(bagTotal());
  $("#bagFoot").hidden = !BAG.length && CO.stage !== "done";
  if (BAG.length || CO.stage === "done") mountCo();
}
function mountCo() {
  if (!window.HGCheckout) return;
  HGCheckout.mount($("#bagCo"), { state: CO, total: () => bagTotal(), needs21: () => BAG.some(b => storeItem(b.id)?.cat === "trays"),
    purchase: async info => {
      const items = BAG.map(b => ({ id: b.id, qty: b.qty })), q = quoteStore(items);
      if (q.error) throw new Error(q.error);
      if (C.api) { const r = await fetch(C.api + "/checkout", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind: "store", items, email: info.email, name: info.name, embedded: !!info.embedded }) });
        const j = await r.json(); if (j.clientSecret || j.url) return j; throw new Error(j.error || "Checkout failed"); }
      const id = HGSite.orderId();
      const order = { id, kind: "store", name: info.name, email: info.email, address: [info.addr, info.city, info.zip].filter(Boolean).join(", "), date: new Date().toLocaleDateString("en-CA"), status: "new",
        total: q.total, items: q.lines, summary: { items: q.lines.map(l => `${l.qty} × ${l.name}`).join(", ") } };
      const list = store.get("hg_orders", []); list.unshift(order); store.set("hg_orders", list.slice(0, 30));
      return { demo: true, id };
    },
    onDone: () => { BAG = []; saveBag(); setTimeout(renderBag, 50); } });
}
function openBag(on = true) { $("#bag").classList.toggle("on", on); $("#scrim").classList.toggle("on", on); if (on) renderBag(); }
function toast(m) { const t = $("#toast"); t.textContent = m; t.classList.add("on"); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove("on"), 1800); }

document.addEventListener("click", e => {
  const c = e.target.closest("[data-cat]"); if (c) { CAT = c.dataset.cat; renderList(); return; }
  const ph = e.target.closest("[data-ph]"); if (ph) { $("#pvMain").src = img(ph.dataset.ph); document.querySelectorAll("[data-ph]").forEach(b => b.classList.toggle("on", b === ph)); return; }
  const q = e.target.closest("[data-q]"); if (q) { const p = storeItem(location.hash.slice(3)); QTY = Math.max(1, Math.min(p.stock, QTY + +q.dataset.q)); $("#qtyV").textContent = QTY; return; }
  const a = e.target.closest("[data-add]"); if (a) { addToBag(a.dataset.add, QTY); return; }
  const b = e.target.closest("[data-buy]"); if (b) { addToBag(b.dataset.buy, QTY); CO.open = false; openBag(true); return; }
  const rm = e.target.closest("[data-rm]"); if (rm) { BAG = BAG.filter(x => x.id !== rm.dataset.rm); saveBag(); renderBag(); return; }
  if (e.target.closest("#bagBtn")) { openBag(true); return; }
  if (e.target.closest("#bagX") || e.target.id === "scrim") openBag(false);
});
document.addEventListener("keydown", e => { if (e.key === "Escape") openBag(false); });
addEventListener("hashchange", route);
route(); renderBag();
