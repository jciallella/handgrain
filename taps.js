// Tap handle builder (taps.html). Price comes from make.mjs, same as the checkout server.
import { MAKE, quoteMake, cleanMake, makeSummary } from "./make.mjs";
import { r5 } from "./pricing.mjs";

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const C = window.HG_CONFIG || {}, KIND = "tap", M = MAKE.tap;
const money = v => "$" + (+v).toFixed(2).replace(/\.00$/, "");
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const WOOD = id => (C.woods || []).find(w => w.id === id) || { base: "#c9a676", dark: "#8a6a45", name: id };
const enc = o => btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/=+$/, "");
const dec = s => { try { return JSON.parse(decodeURIComponent(escape(atob(s)))); } catch { return null; } };
const SAVE_KEY = "hg_make_tap";
let D = cleanMake(KIND, (location.hash.startsWith("#d=") && dec(location.hash.slice(3))) || {});
if (!location.hash.startsWith("#d=")) { try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); if (s) D = cleanMake(KIND, s); } catch {} }
const CO = {};
const each = () => r5((M.heights[D.height][1] + M.shapes[D.shape][1]) * (1 + (M.woods[D.wood][1] - 1) * 0.6));

/* ---------- profile drawing: half-profiles mirrored, like a lathe would cut them ---------- */
// r(t): radius in px for t in 0 (bottom, ferrule end) .. 1 (top)
const PROFILES = {
  classic: t => 15 + t * 13 + Math.sin(t * Math.PI) * 2,
  barrel:  t => 17 + Math.sin(t * Math.PI) * 13,
  spindle: t => 17 + 7 * Math.sin(t * Math.PI * 1.1) + 6 * Math.max(0, Math.cos((t - 0.22) * 28)) * (t > 0.12 && t < 0.32) + 6 * Math.max(0, Math.cos((t - 0.86) * 24)) * (t > 0.76),
  bat:     t => 12 + Math.pow(t, 1.6) * 16
};
function handleSVG() {
  const w = WOOD(D.wood), H = { s: 230, m: 330, l: 430 }[D.height], cx = 160, y0 = 500, top = y0 - H, cnc = M.shapes[D.shape][2] === "cnc";
  const id = "g" + D.wood, defs = `<defs><linearGradient id="${id}" x1="0" x2="1"><stop offset="0" stop-color="${w.dark}"/><stop offset=".35" stop-color="${w.base}"/><stop offset=".55" stop-color="${w.base}"/><stop offset="1" stop-color="${w.dark}"/></linearGradient>
    ${w.img ? `<pattern id="p${id}" patternUnits="userSpaceOnUse" width="160" height="600"><image href="img/wood/${w.img}.jpg" width="160" height="600" preserveAspectRatio="xMidYMid slice"/></pattern>` : ""}
    <linearGradient id="shade" x1="0" x2="1"><stop offset="0" stop-color="#000" stop-opacity=".45"/><stop offset=".3" stop-color="#fff" stop-opacity=".18"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".5"/></linearGradient>
    <radialGradient id="sh"><stop offset="0" stop-color="#000" stop-opacity=".28"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient></defs>`;
  let body;
  if (cnc) {
    const hw = D.shape === "paddle" ? 52 : 40, r = D.shape === "paddle" ? 40 : 6;
    body = D.shape === "paddle"
      ? `M${cx - 20} ${y0} L${cx - 20} ${y0 - 40} Q${cx - hw} ${y0 - 60} ${cx - hw} ${y0 - 90} L${cx - hw} ${top + r} Q${cx - hw} ${top} ${cx} ${top} Q${cx + hw} ${top} ${cx + hw} ${top + r} L${cx + hw} ${y0 - 90} Q${cx + hw} ${y0 - 60} ${cx + 20} ${y0 - 40} L${cx + 20} ${y0} Z`
      : `M${cx - 20} ${y0} L${cx - 30} ${y0 - 50} L${cx - hw} ${top + 40} L${cx - 20} ${top} L${cx + 20} ${top} L${cx + hw} ${top + 40} L${cx + 30} ${y0 - 50} L${cx + 20} ${y0} Z`;
  } else {
    const f = PROFILES[D.shape], N = 80, L = [], R = [];
    for (let i = 0; i <= N; i++) { const t = i / N, y = y0 - t * H, r = 1.55 * f(t) * (t > 0.97 ? Math.sqrt(Math.max(0, 1 - ((t - 0.97) / 0.03) ** 2)) * 0.6 + 0.4 : 1); L.push([cx - r, y]); R.push([cx + r, y]); }
    body = "M" + L.map(p => p.map(v => v.toFixed(1)).join(" ")).join(" L") + ` Q${cx} ${top - 10} ` + R.reverse().map(p => p.map(v => v.toFixed(1)).join(" ")).join(" L") + " Z";
  }
  const tp = D.toppers, mid = y0 - H * 0.55;
  let extra = "";
  if (tp.includes("cap") && !cnc) extra += `<path d="M${cx - 40} ${top + 34} Q${cx} ${top - 18} ${cx + 40} ${top + 34} Z" fill="${D.wood === "maple" ? "#4a2e1c" : "#e6cf9e"}" opacity=".95"/>`;
  if (tp.includes("chalk")) extra += `<rect x="${cx - 24}" y="${mid - 50}" width="48" height="84" rx="6" fill="#2b2f2c" stroke="#1d201e" stroke-width="1.5"/><text x="${cx}" y="${mid - 2}" text-anchor="middle" font-family="Caveat, 'Segoe Print', cursive" font-size="17" fill="#eee" transform="rotate(-90 ${cx} ${mid - 7})">${esc(D.text || "IPA")}</text>`;
  else if (tp.includes("engrave")) extra += `<text x="${cx}" y="${mid}" text-anchor="middle" font-family="Fraunces, Georgia, serif" font-weight="600" font-size="19" fill="#2a1609" opacity=".8" transform="rotate(-90 ${cx} ${mid - 6})">${esc(D.text || "Your name")}</text>`;
  if (tp.includes("band")) extra += `<rect x="${cx - 36}" y="${y0 - 70}" width="72" height="11" rx="3" fill="#c9a24c"/><rect x="${cx - 36}" y="${y0 - 70}" width="72" height="3" fill="#f0d88c" opacity=".8"/>`;
  const ferrule = D.thread === "metal" ? `<rect x="${cx - 18}" y="${y0}" width="36" height="22" rx="2" fill="#bfa45a"/><rect x="${cx - 18}" y="${y0}" width="36" height="6" fill="#e5cf88"/>` : `<rect x="${cx - 18}" y="${y0}" width="36" height="22" rx="2" fill="${w.dark}"/>`;
  const fill = w.img ? `url(#p${id})` : `url(#${id})`;
  return `<svg viewBox="0 30 320 530" style="height:100%;max-height:520px">${defs}<ellipse cx="${cx}" cy="540" rx="80" ry="12" fill="url(#sh)"/>
    ${ferrule}<rect x="${cx - 9}" y="${y0 + 22}" width="18" height="16" fill="#9aa0a4"/>
    <path d="${body}" fill="${fill}"/><path d="${body}" fill="url(#shade)"/>${extra}</svg>`;
}

/* ---------- options ---------- */
const chips = (key, opts) => `<div class="chips">${opts.map(([v, l, p, off]) => `<button class="chip${String(D[key]) === String(v) ? " on" : ""}" data-k="${key}" data-v="${v}"${off ? " disabled" : ""}>${l}${p ? `<small>${p}</small>` : ""}</button>`).join("")}</div>`;
const shapeIcon = k => { const f = PROFILES[k]; if (!f) return k === "paddle" ? `<svg viewBox="0 0 64 64"><path d="M28 60V50q-6-4-6-10V8q0-4 10-4t10 4v32q0 6-6 10v10z" fill="#c49a6c"/></svg>` : `<svg viewBox="0 0 64 64"><path d="M28 60l-2-10-4-38 6-8h8l6 8-4 38-2 10z" fill="#c49a6c"/></svg>`;
  const pts = []; for (let i = 0; i <= 30; i++) { const t = i / 30; pts.push([32 - f(t) * 0.5, 60 - t * 54]); } const r = pts.map(([x, y]) => [64 - x, y]).reverse();
  return `<svg viewBox="0 0 64 64"><path d="M${pts.map(p => p.join(" ")).join(" L")} L${r.map(p => p.join(" ")).join(" L")}Z" fill="#c49a6c"/></svg>`; };
const UI = [
  ["Shape|shape", () => `<div class="tiles">${Object.entries(M.shapes).map(([k, v]) => `<button class="tile${D.shape === k ? " on" : ""}" data-k="shape" data-v="${k}">${shapeIcon(k)}<b>${v[0]}</b><small>${v[2] === "cnc" ? "Cut on the CNC" : "Turned on the lathe"}${v[1] ? " · +" + money(v[1]) : ""}</small></button>`).join("")}</div>`],
  ["Height", () => chips("height", Object.entries(M.heights).map(([k, v]) => [k, v[0]]))],
  ["Wood", () => `<div class="swatches">${Object.entries(M.woods).map(([k, v]) => { const w = WOOD(k), base = M.heights[D.height][1] + M.shapes[D.shape][1], dlt = r5(base * (1 + (v[1] - 1) * 0.6)) - r5(base);
    return `<button class="sw${D.wood === k ? " on" : ""}" data-k="wood" data-v="${k}"><i style="background:${w.img ? `url(img/wood/${w.img}.jpg) center/cover` : `linear-gradient(135deg,${w.base},${w.dark})`}"></i><span>${v[0]}</span><small>${dlt > 0 ? "+" + money(dlt) : "included"}</small></button>`; }).join("")}</div>`],
  ["Thread|thread", () => chips("thread", Object.entries(M.threads).map(([k, v]) => [k, v[0], v[1] ? "+" + money(v[1]) + " each" : "Included"])) + `<p class="note">${M.threads[D.thread][2]}</p>`],
  ["Make it yours|toppers", () => Object.entries(M.toppers).map(([k, v]) => { const off = k === "cap" && M.shapes[D.shape][2] === "cnc";
      return `<label class="tog"${off ? ' style="opacity:.45"' : ""}><input type="checkbox" data-tp="${k}" ${D.toppers.includes(k) ? "checked" : ""} ${off ? "disabled" : ""}> ${v[0]} <small>+${money(v[1])} each</small></label>`; }).join("")
    + (D.toppers.includes("engrave") || D.toppers.includes("chalk") ? `<input id="fTx" type="text" maxlength="18" style="margin-top:8px" placeholder="${D.toppers.includes("engrave") ? "Name or brewery (burned in)" : "What's on tap (chalk, you can change it)"}" value="${esc(D.text)}">` : "")
    + `<p class="note">Everything glued on is set with food-safe epoxy and left to cure a full day.</p>`,
    () => { const t = $("#fTx"); if (t) t.oninput = e => set({ text: e.target.value }, true); }],
  ["How many", () => `<div class="qtyrow"><button type="button" data-q="-1" aria-label="One fewer">−</button><b>${D.qty}</b><button type="button" data-q="1" aria-label="One more">+</button><span>${money(each() + (M.threads[D.thread][1]) + D.toppers.reduce((a, k) => a + M.toppers[k][1], 0))} each</span></div><p class="note">Every handle in the set matches. Up to ${M.maxQty} per order.</p>`]
];

function set(patch, soft) {
  D = cleanMake(KIND, { ...D, ...patch });
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(D)); } catch {}
  if (!soft) renderOpts();
  draw(); summary();
}
function renderOpts() {
  const box = $("#opts"), y = scrollY;
  box.innerHTML = UI.map(([t, h], i) => `<section class="card"><h3><i>${i + 1}</i>${t.split("|")[0]}</h3>${h()}</section>`).join("");
  UI.forEach(u => u[2] && u[2]());
  box.querySelectorAll("[data-k]").forEach(b => b.onclick = () => { if (!b.disabled) set({ [b.dataset.k]: b.dataset.v }); });
  box.querySelectorAll("[data-tp]").forEach(c => c.onchange = () => { const k = c.dataset.tp, t = new Set(D.toppers); c.checked ? t.add(k) : t.delete(k); set({ toppers: [...t] }); });
  box.querySelectorAll("[data-q]").forEach(b => b.onclick = () => set({ qty: +D.qty + +b.dataset.q }));
  scrollTo(0, y);
}
function draw() { $("#pv").innerHTML = handleSVG(); $("#dims").textContent = `Height: ~${{ s: 6, m: 9, l: 12 }[D.height]}″  ·  ${M.shapes[D.shape][2] === "cnc" ? "Cut on the CNC" : "Turned by hand"}`; }
function summary() {
  const q = quoteMake(KIND, D), box = $("#opts");
  const opts = HGCheckout.readOpts(box).map(o => { const keys = (UI[+o.go][0].split("|")[1] || "").split(","), add = q.lines.slice(1).filter(l => keys.includes(l[2])).reduce((a, l) => a + l[1], 0); return add ? { ...o, pr: "+" + money(add) } : o; });
  const L = $("#lines"); L.innerHTML = HGCheckout.summaryHTML({ title: `${M.shapes[D.shape][0]} tap handle${+D.qty > 1 ? "s" : ""}`, base: q.lines[0][1], opts,
    fin: [["Shipping + tax", `<span style="color:var(--ok)">Included</span>`]], total: q.total });
  HGCheckout.bindSummary(L, i => HGCheckout.goCard(box, i), i => HGCheckout.clearCard(box, i));
  $("#grand").textContent = money(q.total); $("#mTot").textContent = money(q.total);
}
const shareUrl = () => location.origin + location.pathname + "#d=" + enc(D);
async function copy() { try { await navigator.clipboard.writeText(shareUrl()); } catch {} }
async function share() { if (navigator.share) { try { await navigator.share({ title: "My Handgrain tap handle", url: shareUrl() }); } catch {} } else copy(); }
async function snap() { const svg = handleSVG().replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="1120" ');
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" })); a.download = "my-handgrain-tap-handle.svg"; a.click(); }
function mountCheckout() {
  HGCheckout.mount($("#co"), { state: CO, total: () => quoteMake(KIND, D).total, needs21: () => false, purchase: async info => {
    if (C.api) { const r = await fetch(C.api + "/checkout", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind: "make", product: KIND, design: D, email: info.email, name: info.name, embedded: !!info.embedded }) });
      const j = await r.json(); if (j.clientSecret || j.url) return j; throw new Error(j.error || "Checkout failed"); }
    const id = HGSite.orderId(), q = quoteMake(KIND, D);
    const order = { id, kind: "make", product: KIND, d: q.d, name: info.name, email: info.email, address: [info.addr, info.city, info.zip].filter(Boolean).join(", "), date: new Date().toLocaleDateString("en-CA"),
      status: "new", total: q.total, quote: q.lines, summary: makeSummary(KIND, q.d) };
    HGSite.saveOrder(order);
    return { demo: true, id };
  } });
  const sh = $("#share"); if (sh && !sh.firstChild) { sh.innerHTML = HGCheckout.shareHTML(); HGCheckout.bindShare(sh, { share, save: snap, copy, url: shareUrl }); }
}
$("#mGo").onclick = () => $("#co").scrollIntoView({ behavior: "smooth", block: "center" });
renderOpts(); draw(); summary(); mountCheckout();
