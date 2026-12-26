// POST /api/checkout  → { url } of a Stripe Checkout page.
// The price is ALWAYS recomputed here from pricing.mjs; whatever price the page shows is ignored.
import { ART } from "../../engrave-art.mjs";
import { priceBoard, quoteTray, quoteGame, priceTopo, TOPO, BOARD, TRAY, GAME, ship, cleanTopoX, topoSummary } from "../../pricing.mjs";
import { decodeOrder } from "../../topo/core.mjs";
import { quoteStore } from "../../store-items.mjs";
import { quoteMake, makeSummary, MAKE } from "../../make.mjs";
import { quotePet, decodeHM, encodeHM, petCode, PET } from "../../pets.mjs";
import { json, newId, stripe, saveOrder, checkGcode } from "./_lib.js";

const THICK_MM = { "0.5": 12.7, "0.75": 19.05, "0.875": 22.225 };
const SIZE_IN = { s: [10, 7], m: [14, 10], l: [18, 12] };
const cents = v => Math.round(v * 100);

function cleanBoard(d = {}) {
  const pick = (v, ok, def) => (ok.includes(v) ? v : def);
  return {
    type: pick(d.type, ["charcuterie", "cutting", "game"], null),
    tier: pick(d.tier, ["generic", "specific"], "generic"),
    game: pick(d.game, ["chess", "checkers", "backgammon", "cribbage"], "chess"),
    size: pick(d.size, Object.keys(SIZE_IN), "m"),
    thick: pick(d.thick, Object.keys(THICK_MM), "0.75"),
    corner: pick(d.corner, ["soft", "round", "square"], "soft"),
    shape: pick(d.shape, Object.keys(BOARD.shapeAdd), "rect"),
    wood: pick(d.wood, Object.keys(BOARD.woodAdd), "maple"),
    art: d.type !== "game" && ART[d.art] ? d.art : "",
    text: String(d.text || "").replace(/[^\p{L}\p{N} .,'&!?:-]/gu, "").slice(0, 24),
    font: pick(d.font, ["serif", "sans", "script", "italic"], "serif"),
    extra: (Array.isArray(d.extra) ? d.extra : []).filter((e, i, a) => ["groove", "handles", "knife", "knives", "slicer", "opener", "pizza", "coasters4", "coasters6", "coasters8"].includes(e) && a.indexOf(e) === i)
      .filter((e, i, a) => !e.startsWith("coasters") || a.findIndex(x => x.startsWith("coasters")) === i),
    seed: Math.abs(parseInt(d.seed) || 0) % 1e6
  };
}

export async function onRequestPost({ request, env }) {
  if (!env.STRIPE_SECRET_KEY || !env.ORDERS) return json({ error: "Checkout isn't set up yet" }, 503);
  let body; try { body = await request.json(); } catch { return json({ error: "Bad request" }, 400); }
  const origin = new URL(request.url).origin, id = newId(), date = new Date().toISOString().slice(0, 10);
  let order, lines, shipping;

  if (body.kind === "board") {
    const d = cleanBoard(body.design);
    if (!d.type) return json({ error: "Unknown board type" }, 400);
    const price = priceBoard(d), [a, b] = SIZE_IN[d.size];
    const title = `${d.type === "game" ? "Game board" + (d.tier === "specific" ? " · " + d.game : "") : "Charcuterie board"} · ${a}×${b}" ${d.wood}`;
    lines = [{ name: title, amount: price, qty: 1 }];
    shipping = ship(price);
    order = { id, kind: "board", status: "pending", date, thick: THICK_MM[d.thick], rough: 25.4, d, total: price + shipping };
  } else if (body.kind === "tray") {
    const o = body.order || {};
    let q; try { q = quoteTray(o.priceInput || {}); } catch (e) { return json({ error: e.message }, 400); }
    if (q.gearT > 0 && body.age21 !== true && o.age21 !== true) return json({ error: "Please confirm you're 21 or older to order gear." }, 400);
    const W = +o.summary?.W, H = +o.summary?.H, T = THICK_MM[o.priceInput.thick];
    if (!(W > 50 && W < 600 && H > 50 && H < 600)) return json({ error: "Bad board size" }, 400);
    const jobs = (Array.isArray(o.jobs) ? o.jobs : []).slice(0, 6);
    for (const j of jobs) { const bad = checkGcode(j.code, W, H, Math.max(T, +o.rough || 25.4)); if (bad) return json({ error: "Cut file rejected: " + bad }, 400); }
    lines = [{ name: "Custom-fit rolling tray · " + q.board[0][0], amount: q.boardTotal, qty: 1 },
      ...q.gear.map(g => ({ name: g[0], amount: g[1], qty: 1 })),
      ...q.extras.map(e => ({ name: e[0], amount: +(e[2] / e[1]).toFixed(2), qty: e[1] }))];
    shipping = q.ship;
    order = {
      id, kind: "tray", status: "pending", date, thick: T, rough: Math.min(40, Math.max(T, +o.rough || 25.4)), total: q.total,
      summary: { size: TRAY.sizes[o.priceInput.size][0], wood: TRAY.woods[o.priceInput.wood][0], thick: TRAY.thick[o.priceInput.thick][0],
        style: TRAY.styles[o.priceInput.style][0], engrave: String(o.priceInput.engrave || "").slice(0, 24), font: o.summary?.font, W, H },
      lid: o.priceInput.lid ? { text: String(o.priceInput.lidText || "").replace(/[^\p{L}\p{N} .,'&!?-]/gu, "").slice(0, 24), bookmatch: !!o.priceInput.bookmatch } : null,
      quote: q, design: o.design, svg: String(o.svg || "").slice(0, 400_000).replace(/<script[\s\S]*?<\/script>/gi, "").replace(/\son\w+=/gi, " data-x="),
      pockets: (o.pockets || []).slice(0, 60).map(p => ({ n: String(p.n).slice(0, 40), d: String(p.d).slice(0, 12), bit: String(p.bit).slice(0, 6) })),
      jobs: jobs.map(j => ({ k: String(j.k), n: String(j.n).slice(0, 40), tool: String(j.tool).slice(0, 60), rpm: String(j.rpm).slice(0, 40), min: +j.min || 0, code: j.code })),
      cardText: String(o.cardText || "").replace(/[^\p{L}\p{N} .,'&!?-]/gu, "").slice(0, 20),
      cardStyle: { font: ["serif", "script", "block"].includes(o.cardStyle?.font) ? o.cardStyle.font : "serif", mark: ["none", "mountains", "leaf", "star", "wave"].includes(o.cardStyle?.mark) ? o.cardStyle.mark : "none" },
      pack: [...q.gear.map(g => g[0]), ...q.extras.map(e => e[1] + "× " + e[0]), ...(o.priceInput?.extras?.cardEng && o.cardText ? ["Card engraving: \"" + String(o.cardText).replace(/[^\p{L}\p{N} .,'&!?-]/gu, "").slice(0, 20) + "\" · " + (["serif", "script", "block"].includes(o.cardStyle?.font) ? o.cardStyle.font : "serif") + " · mark: " + (["none", "mountains", "leaf", "star", "wave"].includes(o.cardStyle?.mark) ? o.cardStyle.mark : "none")] : [])]
    };
  } else if (body.kind === "game") {
    const o = body.order || {}, pi = o.priceInput || {};
    let q; try { q = quoteGame(pi); } catch (e) { return json({ error: e.message }, 400); }
    const parts = (Array.isArray(o.parts) ? o.parts : []).slice(0, 8);
    if (!parts.length) return json({ error: "Missing cut files" }, 400);
    const keys = { e18: 1, v90: 1, e14: 1, round: 1 }, cleanParts = [];
    for (const p of parts) {
      const W = +p.W, H = +p.H, T = +p.T;
      if (!(W > 20 && W < 480 && H > 20 && H < 480)) return json({ error: "Part too big for the machine" }, 400);
      if (![9.525, 12.7, 19.05, 22.225].includes(T)) return json({ error: "Bad stock thickness" }, 400);
      const jobs = (Array.isArray(p.jobs) ? p.jobs : []).slice(0, 4).filter(j => keys[j.k]);
      for (const j of jobs) { const bad = checkGcode(j.code, W, H, T); if (bad) return json({ error: "Cut file rejected: " + bad }, 400); }
      cleanParts.push({ key: String(p.key).slice(0, 24), label: String(p.label).slice(0, 60), wood: String(p.wood).slice(0, 12), W, H, T, svg: p.svg ? String(p.svg).slice(0, 200_000).replace(/<script[\s\S]*?<\/script>/gi, "").replace(/\son\w+=/gi, " data-x=") : undefined,
        jobs: jobs.map(j => ({ k: j.k, n: String(j.n).slice(0, 40), tool: String(j.tool).slice(0, 60), rpm: String(j.rpm).slice(0, 40), min: +j.min || 0, code: j.code })) });
    }
    const name = GAME.names[pi.game] || "Game board";
    lines = [{ name: q.board[0][0], amount: q.board[0][1], qty: 1 }, ...q.board.slice(1).map(b => ({ name: b[0], amount: b[1], qty: 1 })),
      ...q.pieces.map(p => ({ name: p[0], amount: p[1], qty: 1 })), ...q.extras.map(e => ({ name: e[0], amount: +(e[2] / e[1]).toFixed(2), qty: e[1] }))];
    shipping = q.ship;
    const txt = v => String(v || "").replace(/[^\p{L}\p{N} .,'&!?:-]/gu, "").slice(0, 28);
    order = { id, kind: "game", status: "pending", date, thick: cleanParts[0].T, rough: 25.4, total: q.total, quote: q, priceInput: pi,
      summary: { finish: (GAME.finishes[pi.finish] || GAME.finishes.wax)[0], game: name.replace(/ board$/, ""), size: GAME.sizes[pi.game][pi.size][0], wood: TRAY.woods[pi.wood][0], thick: TRAY.thick[pi.thick][0], fill: (GAME.fills[pi.fill] || GAME.fills.none)[0], engrave: txt(pi.engrave), W: cleanParts[0].W, H: cleanParts[0].H },
      parts: cleanParts, svg: String(o.svg || "").slice(0, 400_000).replace(/<script[\s\S]*?<\/script>/gi, "").replace(/\son\w+=/gi, " data-x="),
      pack: [...q.pieces.map(p => p[0]), ...q.extras.map(e => e[1] + "× " + e[0])] };
  } else if (body.kind === "topo") {
    // Only the order code travels. The shop rebuilds the cut files from it, so no G-code is uploaded here.
    const code = String(body.order?.code || "").trim().slice(0, 160), ord = decodeOrder(code);
    if (!ord || !/^[A-Za-z0-9_-]+$/.test(code)) return json({ error: "That topo design didn't come through. Please go back and try again." }, 400);
    const x = cleanTopoX(body.order?.x, ord), price = priceTopo({ ...ord, x }); if (!price) return json({ error: "Unknown topo option" }, 400);
    const place = String(body.order?.place || "").replace(/[<>]/g, "").slice(0, 80), woodName = TRAY.woods[ord.wood][0];
    const summary = topoSummary({ ...ord, x }, place), th = TOPO.thick[x.thick];
    lines = [{ name: `Topo map · ${place || "custom area"} · ${summary.size} · ${th.n} ${woodName}`.slice(0, 120), amount: price, qty: 1 }];
    shipping = 0;
    order = { id, kind: "topo", status: "pending", date, code, x, thick: th.mm, rough: +(th.mm + 6.35).toFixed(2), total: price, summary };
  } else if (body.kind === "pet") {
    // pet portrait: the height grid (8-bit, ≤260×260) travels with the order; the shop carves it with the topo engine
    const hm = decodeHM(body.order?.hm); if (!hm) return json({ error: "Your pet's carving didn't come through. Please go back and try again." }, 400);
    let lit = 0; for (const v of hm.data) if (v) lit++; if (lit < hm.data.length * 0.03) return json({ error: "We couldn't find your pet in that photo." }, 400);
    const q = quotePet(body.order?.x || {}), s = PET.sizes[q.x.size], [a, b] = q.x.orient === "p" ? [s[2], s[1]] : [s[1], s[2]];
    lines = q.lines.map(l => ({ name: l[0], amount: l[1], qty: 1 })); shipping = 0;
    order = { id, kind: "topo", status: "pending", date, pet: encodeHM(hm), px: q.x, code: petCode(q.x), x: {}, thick: 19.05, rough: 25.4, total: q.total,
      summary: { place: `Pet portrait${q.x.name ? " · " + q.x.name : ""}`, size: `${a}×${b}"`, wood: TRAY.woods[q.x.wood][0], edge: PET.edges[q.x.edge][0] } };
  } else if (body.kind === "make") {
    // plaques, serving trays, flight trays: only the design travels; the shop rebuilds the cut files from it (make.mjs)
    if (!MAKE[body.product]) return json({ error: "Unknown product" }, 400);
    let q; try { q = quoteMake(body.product, body.design || {}); } catch (e) { return json({ error: e.message }, 400); }
    lines = q.lines.map(l => ({ name: String(l[0]).slice(0, 120), amount: l[1], qty: 1 }));
    shipping = 0;
    order = { id, kind: "make", product: body.product, status: "pending", date, d: q.d, thick: ["ornament", "coaster", "charm", "lakes"].includes(body.product) ? 9.525 : 19.05, rough: ["ornament", "coaster", "charm", "lakes"].includes(body.product) ? 12.7 : 25.4, total: q.total, quote: q.lines, summary: makeSummary(body.product, q.d) };
  } else if (body.kind === "store") {
    // ready-to-ship pieces: priced from the shared catalog, never from the client
    const q = quoteStore(body.items); if (q.error) return json({ error: q.error }, 400);
    lines = q.lines.map(l => ({ name: `${l.name} · ${l.wood}`.slice(0, 120), amount: l.price, qty: l.qty }));
    shipping = 0;
    order = { id, kind: "store", status: "pending", date, total: q.total, items: q.lines, summary: { items: q.lines.map(l => `${l.qty} × ${l.name}`).join(", ") } };
  } else return json({ error: "Unknown order type" }, 400);

  if (/^[a-z0-9_-]{1,24}$/i.test(String(body.src || ""))) order.src = String(body.src);   // which partner link the order came from
  const email = /^[^\s@<>]{1,64}@[^\s@<>]{1,190}\.[a-z]{2,24}$/i.test(String(body.email || "")) ? String(body.email) : undefined;
  if (body.name) order.name = String(body.name).replace(/[<>]/g, "").slice(0, 80);
  const embedded = body.embedded === true;
  const params = {
    mode: "checkout",
    ...(embedded ? { ui_mode: "embedded", return_url: `${origin}/thanks.html?o=${id}&session_id={CHECKOUT_SESSION_ID}` }
      : { success_url: `${origin}/thanks.html?o=${id}`, cancel_url: `${origin}/${body.kind === "tray" ? "tray.html" : body.kind === "game" ? "games.html" : body.kind === "store" ? "store.html" : body.kind === "pet" ? "pets.html" : body.kind === "make" ? ({ plaque: "plaques.html", serving: "serving.html", flight: "flight.html", valet: "valet.html", ornament: "ornaments.html", tap: "taps.html", sign: "signs.html", knife: "knives.html", coaster: "coasters.html", send: "send.html", pegs: "pegboard.html", charm: "climb-ornaments.html", lakes: "sky-lakes.html" }[body.product] || "") : body.kind === "topo" ? "topo.html#t=" + order.code + "&x=" + btoa(unescape(encodeURIComponent(JSON.stringify(order.x)))).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_") : ""}` }),
    customer_email: email,
    client_reference_id: id,
    metadata: { order_id: id },
    payment_intent_data: { metadata: { order_id: id } },
    shipping_address_collection: { allowed_countries: { 0: "US" } },
    phone_number_collection: { enabled: "true" },
    shipping_options: { 0: { shipping_rate_data: { type: "fixed_amount", display_name: shipping ? "Standard shipping" : "Free shipping", fixed_amount: { amount: cents(shipping), currency: "usd" } } } },
    line_items: Object.fromEntries(lines.map((l, i) => [i, { quantity: l.qty, price_data: { currency: "usd", unit_amount: cents(l.amount), product_data: { name: l.name.slice(0, 120) } } }]))
  };
  try {
    const session = await stripe(env, "checkout/sessions", params);
    order.stripeSession = session.id;
    await saveOrder(env, order);
    return json(embedded ? { clientSecret: session.client_secret, id } : { url: session.url, id });
  } catch (e) { return json({ error: e.message }, 502); }
}
