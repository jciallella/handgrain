// The Handgrain email look. Shared by the mail worker (what gets sent) and admin.html (the live preview), so they always match.
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const safeUrl = u => (/^https:\/\/[^\s"'<>]+$/i.test(String(u || "").trim()) ? String(u).trim() : "");
// body text: blank line = new paragraph, "- " = list item, **bold**, [words](https://link)
const inline = t => esc(t).replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>").replace(/\[([^\]]+)\]\((https:\/\/[^\s)]+)\)/g, '<a href="$2" style="color:#5d3c25;font-weight:600">$1</a>');
const P = 'margin:0 0 16px;font:400 16px/1.6 Arial,Helvetica,sans-serif;color:#4d4237';
function bodyHTML(text) {
  return String(text || "").replace(/\r/g, "").split(/\n{2,}/).map(b => b.trim()).filter(Boolean).map(b => {
    const L = b.split("\n");
    if (L.every(l => /^- /.test(l))) return `<ul style="margin:0 0 16px;padding:0 0 0 20px;font:400 16px/1.6 Arial,Helvetica,sans-serif;color:#4d4237">${L.map(l => `<li style="margin:0 0 6px">${inline(l.slice(2))}</li>`).join("")}</ul>`;
    return `<p style="${P}">${L.map(inline).join("<br>")}</p>`;
  }).join("");
}
const bodyText = t => String(t || "").replace(/\r/g, "").replace(/\*\*([^*]+)\*\*/g, "$1").replace(/\[([^\]]+)\]\((https:\/\/[^\s)]+)\)/g, "$1 ($2)").trim();

// m: { subject, preheader, image, heading, body, button, buttonUrl }   o: { unsub, address, site, why }
export function renderEmail(m, o = {}) {
  const site = o.site || "https://handgrain.com", img = safeUrl(m.image), bu = safeUrl(m.buttonUrl), un = safeUrl(o.unsub);
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(m.subject)}</title></head>
<body style="margin:0;padding:0;background:#f6f1e9">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(m.preheader || "")}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f6f1e9"><tr><td align="center" style="padding:28px 14px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:580px">
<tr><td align="center" style="padding:0 0 20px"><a href="${site}" style="text-decoration:none;color:#2b241d;font:600 24px/1 Georgia,'Times New Roman',serif"><img src="${site}/img/logo-512.png" width="30" height="30" alt="" style="vertical-align:-6px;border:0"> Handgrain</a></td></tr>
<tr><td style="background:#ffffff;border:1px solid #e3d8c7;border-radius:16px;overflow:hidden">
${img ? `<img src="${esc(img)}" width="578" alt="" style="display:block;width:100%;height:auto;border:0;border-radius:15px 15px 0 0">` : ""}
<div style="padding:30px 30px 18px">
${m.heading ? `<h1 style="margin:0 0 14px;font:600 28px/1.2 Georgia,'Times New Roman',serif;color:#2b241d">${esc(m.heading)}</h1>` : ""}
${bodyHTML(m.body)}
${m.button && bu ? `<p style="margin:22px 0 14px"><a href="${esc(bu)}" style="display:inline-block;background:#2b241d;color:#f6f1e9;text-decoration:none;border-radius:999px;padding:14px 26px;font:700 15px/1 Arial,Helvetica,sans-serif">${esc(m.button)}</a></p>` : ""}
</div></td></tr>
<tr><td align="center" style="padding:20px 20px 0;font:400 12.5px/1.6 Arial,Helvetica,sans-serif;color:#7a6d5f">
${esc(o.why || "You're getting this because you signed up at handgrain.com.")}<br>
Handgrain${o.address ? " · " + esc(o.address) : ""}${un ? `<br><a href="${esc(un)}" style="color:#7a6d5f">Unsubscribe</a>` : ""}
</td></tr></table></td></tr></table></body></html>`;
  const text = [m.heading, bodyText(m.body), m.button && bu ? `${m.button}: ${bu}` : "", "—", o.why || "You're getting this because you signed up at handgrain.com.", "Handgrain" + (o.address ? " · " + o.address : ""), un ? "Unsubscribe: " + un : ""].filter(Boolean).join("\n\n");
  return { subject: String(m.subject || "").replace(/[\r\n]+/g, " ").slice(0, 150), html, text };
}
