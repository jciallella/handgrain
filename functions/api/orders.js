// Admin API for admin.html.  Authorization: Bearer <ADMIN_PASSWORD>
// GET  /api/orders          → { orders: [summary…] }   (paid orders, newest first)
// GET  /api/orders?id=HG-…  → { order }                 (full order incl. cut files)
// PATCH /api/orders {id, status?, tracking?, carrier?}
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
  const { id, status, tracking, carrier } = await request.json().catch(() => ({}));
  if (status !== undefined && !STATUSES.includes(status)) return json({ error: "Bad status" }, 400);
  const o = await loadOrder(env, id); if (!o) return json({ error: "Not found" }, 404);
  if (status) { if (status === "shipped" && o.status !== "shipped") o.shippedAt = new Date().toISOString().slice(0, 10); o.status = status; }
  if (tracking !== undefined) o.tracking = String(tracking).replace(/[^A-Za-z0-9 -]/g, "").slice(0, 40);
  if (carrier !== undefined) o.carrier = ["USPS", "UPS", "FedEx", ""].includes(carrier) ? carrier : "";
  await saveOrder(env, o);
  return json({ ok: true });
}
