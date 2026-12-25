// handgrain-mail: newsletter signups, contact + return messages, and sending, for handgrain.com.
// Cloudflare Worker + D1. Bindings: DB. Vars: SITE, MAIL_FROM, MAIL_HOST, MAIL_ADDRESS, PER_HOUR. Secrets: MAIL_PASS (mailbox password), ADMIN_PASS (opens Admin → Newsletter).
import { renderEmail } from "./newsletter-template.mjs";
import { smtpSession, buildMime } from "./smtp.js";

const OK_ORIGIN = /^(https:\/\/(www\.)?handgrain\.com|http:\/\/localhost:\d+)$/;
const EMAIL = /^[^\s@<>"',;:\\()[\]]{1,64}@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i;
const now = () => Date.now(), HOUR = 36e5;
const token = () => [...crypto.getRandomValues(new Uint8Array(20))].map(b => b.toString(16).padStart(2, "0")).join("");
const clip = (s, n) => String(s ?? "").replace(/\r/g, "").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").trim().slice(0, n);
const line = (s, n) => clip(s, n).replace(/\s+/g, " ");
const sha = async s => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, "0")).join("");
const same = async (a, b) => { const [x, y] = await Promise.all([sha(a), sha(b)]); let d = 0; for (let i = 0; i < x.length; i++) d |= x.charCodeAt(i) ^ y.charCodeAt(i); return d === 0; };

async function tooMany(env, req, what, max) {   // the visitor's address is hashed with the day, never stored
  const who = (await sha((req.headers.get("cf-connecting-ip") || "?") + new Date().toISOString().slice(0, 10) + "handgrain")).slice(0, 24);
  const r = await env.DB.prepare("SELECT COUNT(*) n FROM hits WHERE who=? AND what=? AND at>?").bind(who, what, now() - HOUR).first();
  if (r.n >= max) return true;
  await env.DB.prepare("INSERT INTO hits(who,what,at) VALUES(?,?,?)").bind(who, what, now()).run(); return false;
}
const queue = (env, kind, rcpt, payload, sub = null, issue = null) => env.DB.prepare("INSERT OR IGNORE INTO outbox(kind,rcpt,payload,sub_id,issue_id,created) VALUES(?,?,?,?,?,?)").bind(kind, rcpt, payload ? JSON.stringify(payload) : null, sub, issue, now());

/* ---------- sending: everything goes through the outbox, within the mailbox's hourly limit ---------- */
async function drain(env) {
  if (!env.MAIL_PASS) return { off: true };
  // one sender at a time, so a cron run and a signup can't both send the same row
  const lock = await env.DB.prepare("SELECT at FROM hits WHERE who='lock' AND what='drain' AND at>?").bind(now() - 9e4).first(); if (lock) return { busy: true };
  await env.DB.batch([env.DB.prepare("DELETE FROM hits WHERE who='lock'"), env.DB.prepare("INSERT INTO hits(who,what,at) VALUES('lock','drain',?)").bind(now())]);
  let sent = 0, failed = 0, error = "";
  try {
    const used = (await env.DB.prepare("SELECT COUNT(*) n FROM outbox WHERE sent>?").bind(now() - HOUR).first()).n, room = Math.max(0, (+env.PER_HOUR || 18) - used);
    const { results: rows } = await env.DB.prepare("SELECT o.*, s.token, s.status sub_status, i.content FROM outbox o LEFT JOIN subscribers s ON s.id=o.sub_id LEFT JOIN issues i ON i.id=o.issue_id WHERE o.status='queued' AND o.tries<4 ORDER BY (o.kind='issue'), o.id LIMIT ?").bind(Math.min(25, room)).all();
    if (!rows.length) return { sent, room };
    const self = env.SELF_URL;
    await smtpSession({ host: env.MAIL_HOST, user: env.MAIL_FROM, pass: env.MAIL_PASS }, async send => {
      for (const o of rows) {
        const skip = o.kind === "issue" && o.sub_status !== "active" || o.kind === "confirm" && o.sub_status !== "pending";
        if (skip) { await env.DB.prepare("UPDATE outbox SET status='skipped' WHERE id=?").bind(o.id).run(); continue; }
        const unsub = o.token ? `${env.SITE}/newsletter.html#bye=${o.token}` : "", one = o.token && o.kind !== "confirm" ? `${self}/unsubscribe?t=${o.token}` : "";
        let m, why;
        if (o.kind === "confirm") { m = { subject: "Confirm your Handgrain newsletter signup", preheader: "One tap and you're in.", heading: "One quick tap.", body: "You asked to get the Handgrain newsletter: new pieces, one-of-a-kind boards and shop news, about once a month.\n\nTap the button to confirm. If this wasn't you, ignore this email and you won't hear from us.", button: "Yes, sign me up", buttonUrl: `${self}/confirm?t=${o.token}` }; why = "Someone entered this address at handgrain.com."; }
        else if (o.kind === "welcome") m = { subject: "Welcome to Handgrain", preheader: "Good to have you.", image: `${env.SITE}/img/photos/life-workshop.jpg`, heading: "Good to have you.", body: "You're on the list. About once a month you'll get new pieces, one-of-a-kind boards before they go in the Shop, and what's on the bench.\n\nQuestions, or an idea for a piece? Just reply. It comes straight to us.\n\nJack", button: "See what's in the Shop", buttonUrl: `${env.SITE}/store.html` };
        else if (o.kind === "issue" || o.kind === "test") m = JSON.parse(o.content || o.payload);
        else { const p = JSON.parse(o.payload); m = { subject: p.subject, heading: p.subject, body: p.body }; why = "Sent by the form on handgrain.com. Reply to answer them."; }
        const e = renderEmail(m, { unsub: o.kind === "confirm" || o.kind === "note" ? "" : unsub, address: env.MAIL_ADDRESS, site: env.SITE, why });
        const rt = o.kind === "note" ? JSON.parse(o.payload).replyTo : "";
        try { await send(env.MAIL_FROM, o.rcpt, buildMime({ from: env.MAIL_FROM, fromName: "Handgrain", to: o.rcpt, replyTo: rt, unsubPost: one, ...e })); sent++;
          await env.DB.prepare("UPDATE outbox SET status='sent', sent=?, tries=tries+1, error=NULL WHERE id=?").bind(now(), o.id).run(); }
        catch (x) { failed++; error = String(x.message).slice(0, 200); const dead = x.code >= 550 && x.code <= 554 && /RCPT/.test(x.message);
          await env.DB.prepare("UPDATE outbox SET tries=tries+1, error=?, status=CASE WHEN ? OR tries>=3 THEN 'failed' ELSE 'queued' END WHERE id=?").bind(error, dead ? 1 : 0, o.id).run();
          if (dead && o.sub_id) await env.DB.prepare("UPDATE subscribers SET status='bounced', ended=? WHERE id=?").bind(now(), o.sub_id).run();
          if (!x.code) throw x; }
      }
    });
  } catch (x) { error = String(x.message).slice(0, 200); }
  finally { await env.DB.prepare("DELETE FROM hits WHERE who='lock' OR at<?").bind(now() - 2 * 864e5).run(); }
  if (error) { console.log("drain", error); await env.DB.batch([env.DB.prepare("DELETE FROM hits WHERE who='mailerr'"), env.DB.prepare("INSERT INTO hits(who,what,at) VALUES('mailerr',?,?)").bind(error, now())]); }
  else if (sent) await env.DB.prepare("DELETE FROM hits WHERE who='mailerr'").run();
  return { sent, failed, error };
}

/* ---------- requests ---------- */
export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url), org = req.headers.get("origin") || "", cors = { "access-control-allow-origin": OK_ORIGIN.test(org) ? org : env.SITE, "vary": "Origin" };
    env = { ...env, SELF_URL: url.origin };
    const json = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { "content-type": "application/json", "cache-control": "no-store", ...cors } });
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: { ...cors, "access-control-allow-methods": "GET,POST,OPTIONS", "access-control-allow-headers": "content-type,authorization", "access-control-max-age": "86400" } });
    const p = url.pathname, post = req.method === "POST";
    try {
      if (p === "/confirm") { const s = await env.DB.prepare("SELECT * FROM subscribers WHERE token=?").bind(url.searchParams.get("t") || "").first();
        if (s && s.status === "pending") { await env.DB.batch([env.DB.prepare("UPDATE subscribers SET status='active', confirmed=? WHERE id=?").bind(now(), s.id), queue(env, "welcome", s.email, null, s.id)]); ctx.waitUntil(drain(env)); }
        return Response.redirect(`${env.SITE}/newsletter.html#${s && s.status !== "unsub" ? "in" : "gone"}`, 302); }
      if (p === "/unsubscribe") { const t = url.searchParams.get("t") || "";
        if (!post) return Response.redirect(`${env.SITE}/newsletter.html#bye=${encodeURIComponent(t)}`, 302);
        await env.DB.prepare("UPDATE subscribers SET status='unsub', ended=? WHERE token=?").bind(now(), t).run(); return json({ ok: true }); }
      if (p === "/subscribe" && post) {
        const b = await req.json().catch(() => ({})), email = line(b.email, 254).toLowerCase();
        if (b.website) return json({ ok: true });   // hidden field only bots fill in
        if (!EMAIL.test(email)) return json({ error: "That email doesn't look right." }, 400);
        if (await tooMany(env, req, "sub", 8)) return json({ error: "Too many tries. Give it an hour." }, 429);
        const s = await env.DB.prepare("SELECT * FROM subscribers WHERE email=?").bind(email).first(); let id = s?.id;
        if (s?.status === "active") return json({ ok: true });   // same answer either way, so nobody can test who's on the list
        if (s) await env.DB.prepare("UPDATE subscribers SET status='pending', source=?, ended=NULL WHERE id=?").bind(line(b.source, 40), id).run();
        else id = (await env.DB.prepare("INSERT INTO subscribers(email,token,source,created) VALUES(?,?,?,?) RETURNING id").bind(email, token(), line(b.source, 40), now()).first()).id;
        const recent = await env.DB.prepare("SELECT id FROM outbox WHERE sub_id=? AND kind='confirm' AND (status='queued' OR sent>?)").bind(id, now() - HOUR).first();
        if (!recent) await queue(env, "confirm", email, null, id).run();
        ctx.waitUntil(drain(env)); return json({ ok: true });
      }
      if (p === "/message" && post) {
        const b = await req.json().catch(() => ({})), email = line(b.email, 254).toLowerCase(), body = clip(b.body, 4000), kind = b.kind === "return" ? "return" : "contact", name = line(b.name, 80), order = line(b.order, 24);
        if (b.website) return json({ ok: true });
        if (!EMAIL.test(email)) return json({ error: "That email doesn't look right." }, 400);
        if (body.length < 3) return json({ error: "Tell us a little more." }, 400);
        if (await tooMany(env, req, "msg", 6)) return json({ error: "Too many messages. Give it an hour, or email us." }, 429);
        const r = await env.DB.prepare("INSERT INTO messages(kind,name,email,order_no,body,created) VALUES(?,?,?,?,?,?) RETURNING id").bind(kind, name, email, order, body, now()).first();
        await queue(env, "note", env.MAIL_FROM, { subject: `${kind === "return" ? "Return or claim" : "Message"} from ${name || email}${order ? " · " + order : ""}`, body: `${name ? name + "\n" : ""}${email}${order ? "\nOrder " + order : ""}\n\n${body}`, replyTo: email }).run();
        ctx.waitUntil(drain(env)); return json({ ok: true, id: r.id });
      }
      if (p.startsWith("/admin/")) {
        if (!env.ADMIN_PASS) return json({ error: "setup" }, 503);
        const pw = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
        if (!(await same(pw, env.ADMIN_PASS))) { if (await tooMany(env, req, "login", 10)) return json({ error: "Too many tries. Give it an hour." }, 429); return json({ error: "Wrong password." }, 401); }
        if (p === "/admin/summary") {
          const [c, subs, iss, msg, q, err] = await env.DB.batch([env.DB.prepare("SELECT status, COUNT(*) n FROM subscribers GROUP BY status"), env.DB.prepare("SELECT id,email,status,source,created,confirmed FROM subscribers ORDER BY id DESC LIMIT 200"),
            env.DB.prepare("SELECT i.id,i.subject,i.created,i.total,(SELECT COUNT(*) FROM outbox o WHERE o.issue_id=i.id AND o.status='sent') sent,(SELECT COUNT(*) FROM outbox o WHERE o.issue_id=i.id AND o.status='failed') failed FROM issues i ORDER BY i.id DESC LIMIT 20"),
            env.DB.prepare("SELECT * FROM messages ORDER BY (done IS NOT NULL), id DESC LIMIT 100"), env.DB.prepare("SELECT COUNT(*) n FROM outbox WHERE status='queued'"), env.DB.prepare("SELECT what,at FROM hits WHERE who='mailerr'")]);
          return json({ counts: Object.fromEntries(c.results.map(r => [r.status, r.n])), subs: subs.results, issues: iss.results, messages: msg.results, queued: q.results[0].n, mail: !!env.MAIL_PASS, mailError: err.results[0]?.what || "", perHour: +env.PER_HOUR || 18, address: env.MAIL_ADDRESS || "", from: env.MAIL_FROM });
        }
        if (p === "/admin/export") { const { results } = await env.DB.prepare("SELECT email,status,source,created,confirmed FROM subscribers WHERE status='active' ORDER BY id").all(); return json({ rows: results }); }
        const b = post ? await req.json().catch(() => ({})) : {};
        if (p === "/admin/message" && post) { await env.DB.prepare("UPDATE messages SET done=? WHERE id=?").bind(b.done ? now() : null, +b.id).run(); return json({ ok: true }); }
        if (p === "/admin/remove" && post) { await env.DB.prepare("UPDATE subscribers SET status='unsub', ended=? WHERE id=?").bind(now(), +b.id).run(); return json({ ok: true }); }
        if (p === "/admin/drain" && post) return json(await drain(env));
        if ((p === "/admin/send" || p === "/admin/test") && post) {
          const m = { subject: line(b.subject, 150), preheader: line(b.preheader, 150), image: line(b.image, 300), heading: line(b.heading, 120), body: clip(b.body, 12000), button: line(b.button, 40), buttonUrl: line(b.buttonUrl, 300) };
          if (!m.subject || !m.body) return json({ error: "Add a subject and some words first." }, 400);
          if (!env.MAIL_PASS) return json({ error: "Email isn't connected yet." }, 400);
          if (p === "/admin/test") { await queue(env, "test", env.MAIL_FROM, { ...m, subject: "[Test] " + m.subject }).run(); return json(await drain(env)); }
          if (!env.MAIL_ADDRESS) return json({ error: "Add a mailing address first. US law needs one on every newsletter." }, 400);
          const iss = await env.DB.prepare("INSERT INTO issues(subject,content,created) VALUES(?,?,?) RETURNING id").bind(m.subject, JSON.stringify(m), now()).first();
          await env.DB.prepare("INSERT OR IGNORE INTO outbox(kind,rcpt,sub_id,issue_id,created) SELECT 'issue', email, id, ?, ? FROM subscribers WHERE status='active'").bind(iss.id, now()).run();
          const n = (await env.DB.prepare("SELECT COUNT(*) n FROM outbox WHERE issue_id=?").bind(iss.id).first()).n; await env.DB.prepare("UPDATE issues SET total=? WHERE id=?").bind(n, iss.id).run();
          ctx.waitUntil(drain(env)); return json({ ok: true, total: n });
        }
      }
      if (p === "/") return json({ ok: true, service: "handgrain-mail" });
      return json({ error: "Not found" }, 404);
    } catch (e) { console.log(p, e.stack || e.message); return json({ error: "Something went wrong. Try again in a minute." }, 500); }
  },
  async scheduled(_, env, ctx) { ctx.waitUntil(drain({ ...env, SELF_URL: env.SELF_URL || "https://handgrain-mail.jackartisan.workers.dev" })); }
};
