// Public order tracking.  GET /api/track?id=HG-…&email=…  → what a customer may see, only when the email matches the order.
import { json, loadOrder, same } from "./_lib.js";

export async function onRequestGet({ request, env }) {
  const u = new URL(request.url), id = String(u.searchParams.get("id") || "").toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 20);
  const email = String(u.searchParams.get("email") || "").trim().toLowerCase();
  const miss = () => json({ error: "We couldn't find that order. Check the number and the email you ordered with." }, 404);
  if (!id || !email) return miss();
  const o = await loadOrder(env, id);
  if (!o || o.status === "pending" || !same(String(o.email || "").trim().toLowerCase(), email)) return miss();
  const what = o.kind === "tray" ? "Custom rolling tray" : o.kind === "topo" ? `Topo map${o.summary?.place ? " · " + o.summary.place : ""}` : o.kind === "game" ? (o.summary?.game || "Game board")
    : o.kind === "store" ? (o.summary?.items || "Store order") : o.d?.type === "game" ? "Game board" : "Charcuterie board";
  return json({ order: { id: o.id, kind: o.kind, status: o.status, date: o.date, what, total: o.total, carrier: o.carrier || "", tracking: o.tracking || "", shippedAt: o.shippedAt || "" } });
}
