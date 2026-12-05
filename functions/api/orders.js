// Admin API for shop.html.  Authorization: Bearer <ADMIN_PASSWORD>
// GET  /api/orders          → { orders: [summary…] }   (paid orders, newest first)
// GET  /api/orders?id=HG-…  → { order }                 (full order incl. cut files)
// PATCH /api/orders {id, status}
import { json, isAdmin, loadOrder, saveOrder } from "./_lib.js";

const STATUSES = ["new", "cutting", "finishing", "shipped"];

export async function onRequestGet({ request, env }) {
  if (!isAdmin(request, env)) return json({ error: "Unauthorized" }, 401);
  const id = new URL(request.url).searchParams.get("id");
  if (id) { const o = await loadOrder(env, id); return o ? json({ order: o }) : json({ error: "Not found" }, 404); }
  const orders = []; let cursor;
  do {
    const page = await env.ORDERS.list({ prefix: "order:", cursor });
    for (const k of page.keys) if (k.metadata && k.metadata.status !== "pending") orders.push(k.metadata);
    cursor = page.list_complete ? null : page.cursor;
  } while (cursor);
  orders.sort((a, b) => (b.date || "").localeCompare(a.date || "") || (b.id > a.id ? 1 : -1));
  return json({ orders });
}

export async function onRequestPatch({ request, env }) {
  if (!isAdmin(request, env)) return json({ error: "Unauthorized" }, 401);
  const { id, status } = await request.json().catch(() => ({}));
  if (!STATUSES.includes(status)) return json({ error: "Bad status" }, 400);
  const o = await loadOrder(env, id); if (!o) return json({ error: "Not found" }, 404);
  o.status = status; await saveOrder(env, o);
  return json({ ok: true });
}
