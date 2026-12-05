// POST /api/webhook  ← Stripe (event: checkout.session.completed). Marks the order paid → "new" in the shop.
import { json, verifyStripe, loadOrder, saveOrder } from "./_lib.js";

export async function onRequestPost({ request, env }) {
  const raw = await request.text();
  if (!(await verifyStripe(raw, request.headers.get("stripe-signature"), env.STRIPE_WEBHOOK_SECRET))) return json({ error: "Bad signature" }, 400);
  const evt = JSON.parse(raw);
  if (evt.type !== "checkout.session.completed" && evt.type !== "checkout.session.async_payment_succeeded") return json({ ok: true, ignored: evt.type });
  const s = evt.data.object, id = s.metadata?.order_id || s.client_reference_id;
  const o = id && (await loadOrder(env, id));
  if (!o) return json({ ok: true, missing: id });
  if (s.payment_status !== "paid" && evt.type === "checkout.session.completed") return json({ ok: true, waiting: s.payment_status });
  const ship = s.collected_information?.shipping_details || s.shipping_details || {};
  Object.assign(o, {
    status: o.status === "pending" ? "new" : o.status, paid: true, paidAt: new Date().toISOString(),
    name: ship.name || s.customer_details?.name || o.name || "Customer",
    email: s.customer_details?.email || "", phone: s.customer_details?.phone || "",
    address: ship.address || s.customer_details?.address || null,
    amountPaid: (s.amount_total || 0) / 100
  });
  await saveOrder(env, o);
  return json({ ok: true });
}
