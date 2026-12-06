// Returns and guarantee claims.
// POST /api/returns {id, email, type, reason, details, want}  → { rma }     (public; the order number and email must match)
// GET  /api/returns                                            → { returns } (admin, for admin.html)
import { json, isAdmin, loadOrder, same } from "./_lib.js";

const ABC = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const TYPES = ["return", "damaged", "guarantee", "wrong"], WANTS = ["refund", "replacement", "repair"];
const clean = (s, n) => String(s || "").replace(/[<>]/g, "").trim().slice(0, n);

export async function onRequestPost({ request, env }) {
  const b = await request.json().catch(() => ({}));
  const id = clean(b.id, 20).toUpperCase(), email = clean(b.email, 120).toLowerCase();
  const o = id && email ? await loadOrder(env, id) : null;
  if (!o || o.status === "pending" || !same(String(o.email || "").trim().toLowerCase(), email))
    return json({ error: "We couldn't find that order. Check the number and the email you ordered with." }, 404);
  if (!TYPES.includes(b.type)) return json({ error: "Tell us what happened." }, 400);
  const d = new Date(), p = n => String(n).padStart(2, "0"), r = crypto.getRandomValues(new Uint32Array(4));
  const rma = `RT-${p(d.getUTCFullYear() % 100)}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}-${[...r].map(v => ABC[v % ABC.length]).join("")}`;
  const rec = { rma, id, email, name: o.name || "", type: b.type, want: WANTS.includes(b.want) ? b.want : "refund", reason: clean(b.reason, 80), details: clean(b.details, 1500), date: d.toISOString().slice(0, 10), status: "open", total: o.total };
  await env.ORDERS.put("return:" + rma, JSON.stringify(rec), { metadata: rec });
  return json({ rma });
}
export async function onRequestGet({ request, env }) {
  if (!isAdmin(request, env)) return json({ error: "Unauthorized" }, 401);
  const out = []; let cursor;
  do { const page = await env.ORDERS.list({ prefix: "return:", cursor }); for (const k of page.keys) if (k.metadata) out.push(k.metadata); cursor = page.list_complete ? null : page.cursor; } while (cursor);
  out.sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  return json({ returns: out });
}
