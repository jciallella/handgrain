// Shared helpers for the Handgrain API (Cloudflare Pages Functions).
// Env: STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, ADMIN_PASSWORD, KV binding ORDERS.

export const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

// order numbers: HG-YYMMDD-XXXX (same shape as site.js)
const ID_ABC = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const newId = (d = new Date()) => { const p = n => String(n).padStart(2, "0"), r = crypto.getRandomValues(new Uint32Array(4));
  return `HG-${p(d.getUTCFullYear() % 100)}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}-${[...r].map(v => ID_ABC[v % ID_ABC.length]).join("")}`; };

// constant-time string compare
export function same(a = "", b = "") {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  let d = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) d |= (x[i] || 0) ^ (y[i] || 0);
  return d === 0;
}
export function isAdmin(request, env) {
  const h = request.headers.get("authorization") || "";
  return !!env.ADMIN_PASSWORD && same(h.replace(/^Bearer\s+/i, ""), env.ADMIN_PASSWORD);
}

// Stripe REST call with form encoding (no SDK needed on Workers)
function form(obj, prefix = "", out = []) {
  for (const [k, v] of Object.entries(obj)) {
    if (v == null) continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (typeof v === "object") form(v, key, out); else out.push(encodeURIComponent(key) + "=" + encodeURIComponent(v));
  }
  return out.join("&");
}
export async function stripe(env, path, params) {
  const r = await fetch("https://api.stripe.com/v1/" + path, {
    method: "POST",
    headers: { authorization: "Bearer " + env.STRIPE_SECRET_KEY, "content-type": "application/x-www-form-urlencoded" },
    body: form(params)
  });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error?.message || "Stripe error");
  return j;
}

// Stripe webhook signature check: header "t=...,v1=..."; HMAC-SHA256 over `${t}.${body}`
export async function verifyStripe(raw, header, secret, toleranceSec = 300, now = Date.now() / 1000) {
  if (!header || !secret) return false;
  const parts = Object.fromEntries(header.split(",").map(p => p.split("=")).map(([k, ...v]) => [k, v.join("=")]));
  const sigs = header.split(",").filter(p => p.startsWith("v1=")).map(p => p.slice(3));
  const t = +parts.t;
  if (!t || !sigs.length || Math.abs(now - t) > toleranceSec) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${t}.${raw}`));
  const hex = [...new Uint8Array(mac)].map(b => b.toString(16).padStart(2, "0")).join("");
  return sigs.some(s => same(s, hex));
}

// Orders live in KV as order:<id>; a small summary rides in the key metadata for fast listing.
export const summaryOf = o => ({
  id: o.id, kind: o.kind, status: o.status, name: o.name, date: o.date, thick: o.thick, total: o.total,
  ...(o.kind === "tray" ? { summary: { size: o.summary?.size, wood: o.summary?.wood, W: o.summary?.W, H: o.summary?.H, style: o.summary?.style, engrave: o.summary?.engrave, font: o.summary?.font } }
    : o.kind === "topo" ? { code: o.code, x: o.x, summary: o.summary }
    : o.kind === "store" ? { items: o.items, summary: o.summary }
    : o.kind === "game" ? { summary: o.summary, parts: (o.parts || []).map(p => ({ key: p.key, label: p.label, wood: p.wood, W: p.W, H: p.H, T: p.T })) } : { d: o.d })
});
export async function saveOrder(env, o) {
  await env.ORDERS.put("order:" + o.id, JSON.stringify(o), { metadata: summaryOf(o) });
}
export async function loadOrder(env, id) {
  const v = await env.ORDERS.get("order:" + id);
  return v ? JSON.parse(v) : null;
}

/* ---------- safety: tray cut files are made in the customer's browser, so check them
   before they can ever reach the machine. Only plain moves, inside the blank, never deeper
   than 0.5 mm into the spoilboard, sane feeds. ---------- */
const OK_LINE = /^(G0|G1|G4|G17|G21|G90|M2|M3|M5|M30)(\s|$)/;
export function checkGcode(code, W, H, T) {
  if (typeof code !== "string" || code.length > 4_000_000) return "file too large";
  const lines = code.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i].trim();
    if (!l || /^\(.*\)$/.test(l) || l.startsWith(";")) continue;
    if (!OK_LINE.test(l)) return `line ${i + 1}: command not allowed`;
    const n = k => { const m = l.match(new RegExp(k + "(-?\\d+(?:\\.\\d+)?)")); return m ? +m[1] : null; };
    const x = n("X"), y = n("Y"), z = n("Z"), f = n("F");
    if (x != null && (x < -40 || x > W + 40)) return `line ${i + 1}: X out of bounds`;
    if (y != null && (y < -40 || y > H + 40)) return `line ${i + 1}: Y out of bounds`;
    if (z != null && (z < -0.5 || z > T + 60)) return `line ${i + 1}: Z out of bounds`;
    if (f != null && (f <= 0 || f > 3000)) return `line ${i + 1}: feed out of range`;
  }
  return null;
}
