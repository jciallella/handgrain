// Admin → Newsletter: subscribers, messages, and a composer with a live preview of the real email.
// Talks to the mail worker (config.js mailApi). The password is checked there and kept only for this browser tab.
import { renderEmail } from "./newsletter-template.mjs";
const API = (window.HG_CONFIG || {}).mailApi || "", el = document.getElementById("mailView"), $ = (s, r = el) => r.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const day = t => t ? new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "";
let S = null, pw = sessionStorage.getItem("hg_mail_pw") || "", tab = "write";
let D = (() => { try { return JSON.parse(localStorage.getItem("hg_nl_draft")) || {}; } catch { return {}; } })();
D = { subject: "", preheader: "", image: "https://handgrain.com/img/make/sign-hero.jpg", heading: "", body: "", button: "", buttonUrl: "https://handgrain.com/store.html", ...D };
const PHOTOS = ["make/sign-hero", "make/knife-hero", "make/coaster-hero", "make/serving-4", "make/valet-hero", "make/flight-hero", "make/tap-hero", "make/plaque-hero", "photos/life-workshop", "about/cnc", "about/lumber", "photos/tier-signature", "games/island", "games/star"];

async function api(path, body) {
  const r = await fetch(API + "/admin/" + path, { method: body ? "POST" : "GET", headers: { authorization: "Bearer " + pw, ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({})); if (!r.ok) { const e = new Error(j.error || "Something went wrong"); e.status = r.status; throw e; } return j;
}
export async function open() {
  if (!API) { el.innerHTML = `<h2>Newsletter</h2><p class="lede">Set <code>mailApi</code> in config.js first.</p>`; return; }
  if (!pw) return login(); el.innerHTML = `<p class="lede">Loading…</p>`;
  try { S = await api("summary"); render(); } catch (e) { if (e.status === 401) { pw = ""; sessionStorage.removeItem("hg_mail_pw"); } login(e.message === "setup" ? "setup" : e.message); }
}
function login(msg = "") {
  el.innerHTML = `<h2>Newsletter</h2><p class="lede">Subscribers, messages from the site, and writing the next issue.</p>
    ${msg === "setup" ? `<div class="buy"><b>One step left.</b> In Cloudflare, open <b>handgrain-mail → Settings → Variables and Secrets</b> and add a secret named <code>ADMIN_PASS</code> with a password you pick. Then sign in here with it.</div>` : ""}
    <form class="login" style="max-width:360px;margin-top:1rem"><b>Newsletter password</b><input type="password" autocomplete="current-password" required><button class="btn small">Open</button><small class="low">${msg && msg !== "setup" ? esc(msg) : ""}</small></form>`;
  $("form").onsubmit = e => { e.preventDefault(); pw = $("input").value; sessionStorage.setItem("hg_mail_pw", pw); open(); };
}
function render() {
  const c = S.counts, open_ = S.messages.filter(m => !m.done).length;
  el.innerHTML = `<h2>Newsletter</h2><p class="lede">${S.mail ? `Sending as <b>${esc(S.from)}</b>, up to ${S.perHour} an hour.` : "Email isn't connected yet. Signups are being saved."}</p>
    ${S.mail ? "" : `<div class="buy" style="margin-bottom:1.2rem"><b>Connect email:</b> in Cloudflare, open handgrain-mail → Settings → Variables and Secrets and add a secret named <code>MAIL_PASS</code> with the ${esc(S.from)} mailbox password.</div>`}
    ${S.mailError ? `<div class="warn" style="margin-bottom:1.2rem"><b>Last send failed:</b> ${esc(S.mailError)}</div>` : ""}
    <div class="stats"><div class="stat"><b>${c.active || 0}</b><span>subscribers</span></div><div class="stat"><b>${c.pending || 0}</b><span>waiting to confirm</span></div><div class="stat"><b>${S.queued}</b><span>emails in line</span></div><div class="stat"><b>${open_}</b><span>open messages</span></div></div>
    <div class="invtabs">${[["write", "Write an issue", "Compose, preview, send"], ["subs", "Subscribers", "List and export"], ["msgs", "Messages", "From the contact and return forms"], ["sent", "Sent", "Past issues"]].map(([k, a, b]) => `<button data-mt="${k}" class="${tab === k ? "on" : ""}">${a}<small>${b}</small></button>`).join("")}</div><div id="mt"></div>`;
  el.querySelectorAll("[data-mt]").forEach(b => b.onclick = () => { tab = b.dataset.mt; render(); });
  ({ write, subs, msgs, sent })[tab]();
}
function write() {
  const f = (k, l, ph, n) => `<label>${l}<input data-f="${k}" value="${esc(D[k])}" placeholder="${esc(ph)}" maxlength="${n}"></label>`;
  $("#mt").innerHTML = `<div class="nlw"><div class="nlf">${f("subject", "Subject", "New this month: name signs", 150)}${f("preheader", "Preview text <small>(shows after the subject)</small>", "Your name, V-carved into one solid board", 150)}
    <div><span class="lb">Photo</span><div class="nlp">${PHOTOS.map(p => { const u = `https://handgrain.com/img/${p}.jpg`; return `<button type="button" data-ph="${u}" class="${D.image === u ? "on" : ""}" aria-label="${p.split("/")[1]}"><img src="img/${p}.jpg" alt="" loading="lazy"></button>`; }).join("")}<button type="button" data-ph="" class="${D.image ? "" : "on"}">None</button></div></div>
    ${f("heading", "Headline", "Your name, cut to last.", 120)}<label>Message<textarea data-f="body" rows="9" placeholder="Write like you talk. Blank line = new paragraph.&#10;&#10;- a dash makes a list&#10;**bold**  [a link](https://handgrain.com)">${esc(D.body)}</textarea></label>
    <div class="two">${f("button", "Button <small>(optional)</small>", "Design yours", 40)}${f("buttonUrl", "Button link", "https://handgrain.com/signs.html", 300)}</div>
    <div class="tools"><button class="btn ghost small" id="nlTest">Send me a test</button><button class="btn small" id="nlSend">Send to ${S.counts.active || 0} subscriber${S.counts.active === 1 ? "" : "s"}</button><small id="nlMsg" role="status"></small></div></div>
    <div class="nlv"><span class="lb">Preview</span><iframe title="Email preview" sandbox></iframe></div></div>`;
  const pv = () => { localStorage.setItem("hg_nl_draft", JSON.stringify(D)); $("iframe").srcdoc = renderEmail({ ...D, heading: D.heading || "Your headline", body: D.body || "Your message shows up here." }, { unsub: "https://handgrain.com/newsletter.html", address: S.address }).html; };
  let t; el.querySelectorAll("[data-f]").forEach(i => i.oninput = () => { D[i.dataset.f] = i.value; clearTimeout(t); t = setTimeout(pv, 200); disarm(); });
  el.querySelectorAll("[data-ph]").forEach(b => b.onclick = () => { D.image = b.dataset.ph; el.querySelectorAll("[data-ph]").forEach(x => x.classList.toggle("on", x === b)); pv(); disarm(); }); pv();
  const say = (m, bad) => { $("#nlMsg").textContent = m; $("#nlMsg").className = bad ? "out" : ""; }, send = $("#nlSend"), label = send.textContent; let armed = false;
  const disarm = () => { armed = false; send.textContent = label; };
  $("#nlTest").onclick = async e => { e.target.disabled = true; say("Sending…"); try { const r = await api("test", D); r.error ? say(r.error, 1) : say(r.sent ? `Test sent to ${S.from}.` : "In line. It goes out within the hour."); } catch (x) { say(x.message, 1); } e.target.disabled = false; };
  send.onclick = async () => { if (!D.subject.trim() || !D.body.trim()) return say("Add a subject and some words first.", 1); if (!(S.counts.active > 0)) return say("No confirmed subscribers yet.", 1);
    if (!armed) { armed = true; send.textContent = "Sure? Tap again to send"; say(`"${D.subject}" goes to ${S.counts.active} people. This can't be undone.`); return; }
    send.disabled = true; say("Sending…"); try { const r = await api("send", D); D = { ...D, subject: "", preheader: "", heading: "", body: "", button: "" }; localStorage.setItem("hg_nl_draft", JSON.stringify(D)); tab = "sent"; await open(); flash(`On its way to ${r.total}.`); } catch (x) { send.disabled = false; disarm(); say(x.message, 1); } };
}
function subs() {
  $("#mt").innerHTML = `<div class="tools" style="margin:0 0 1rem"><button class="btn ghost small" id="csv">Download list (CSV)</button><small>Newest 200 shown. The download has everyone who confirmed.</small></div>
    <div class="tablewrap"><table><thead><tr><th>Email</th><th>Status</th><th>Signed up on</th><th>Date</th><th></th></tr></thead><tbody>${S.subs.map(s => `<tr><td>${esc(s.email)}</td><td><span class="cat">${{ active: "Subscribed", pending: "Not confirmed", unsub: "Left", bounced: "Bad address" }[s.status] || esc(s.status)}</span></td><td>${esc(s.source || "")}</td><td>${day(s.created)}</td><td>${["active", "pending"].includes(s.status) ? `<button class="x" data-rm="${s.id}" aria-label="Remove ${esc(s.email)}">×</button>` : ""}</td></tr>`).join("") || `<tr><td colspan="5">Nobody yet. The signup is at the bottom of every page.</td></tr>`}</tbody></table></div>`;
  el.querySelectorAll("[data-rm]").forEach(b => b.onclick = async () => { if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = "Sure?"; b.style.width = "auto"; return; } await api("remove", { id: b.dataset.rm }); open(); });
  $("#csv").onclick = async () => { const { rows } = await api("export"), q = v => { v = String(v ?? ""); if (/^[=+\-@]/.test(v)) v = "'" + v; return `"${v.replace(/"/g, '""')}"`; }; const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([["email,source,signed_up,confirmed", ...rows.map(r => [q(r.email), q(r.source), q(day(r.created)), q(day(r.confirmed))].join(","))].join("\n")], { type: "text/csv" })); a.download = "handgrain-subscribers.csv"; a.click(); };
}
function msgs() {
  $("#mt").innerHTML = S.messages.map(m => `<div class="setup" style="margin:0 0 .8rem${m.done ? ";opacity:.6" : ""}"><b>${esc(m.name || m.email)}</b> <span class="cat">${m.kind === "return" ? "Return or claim" : "Message"}</span>${m.order_no ? ` <small>${esc(m.order_no)}</small>` : ""} <small style="color:var(--muted)">${day(m.created)}</small>
    <p style="white-space:pre-wrap;margin:.6rem 0">${esc(m.body)}</p><a class="btn small" href="mailto:${encodeURIComponent(m.email)}?subject=${encodeURIComponent("Re: your note to Handgrain")}">Reply</a> <button class="btn ghost small" data-dn="${m.id}" data-v="${m.done ? 0 : 1}">${m.done ? "Reopen" : "Mark done"}</button></div>`).join("") || `<p class="lede">Nothing yet. Notes from the contact page and return form land here.</p>`;
  el.querySelectorAll("[data-dn]").forEach(b => b.onclick = async () => { await api("message", { id: b.dataset.dn, done: b.dataset.v === "1" }); open(); });
}
function sent() {
  $("#mt").innerHTML = `<div class="tablewrap"><table><thead><tr><th>Subject</th><th>Date</th><th>Delivered</th><th>Failed</th></tr></thead><tbody>${S.issues.map(i => `<tr><td>${esc(i.subject)}</td><td>${day(i.created)}</td><td>${i.sent} of ${i.total}</td><td>${i.failed || ""}</td></tr>`).join("") || `<tr><td colspan="4">No issues sent yet.</td></tr>`}</tbody></table></div>`;
}
function flash(t) { const d = document.createElement("div"); d.className = "flash on"; d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), 3500); }
