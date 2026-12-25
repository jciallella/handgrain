// Small SMTP client for Workers: implicit TLS (port 465), AUTH LOGIN, many messages on one connection.
import { connect } from "cloudflare:sockets";
const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = s => { const b = typeof s === "string" ? enc.encode(s) : s; let o = ""; for (let i = 0; i < b.length; i += 0x8000) o += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(o); };
const wrap = s => s.replace(/.{1,76}/g, "$&\r\n").trimEnd();
const head = s => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${b64(s)}?=`);
export function buildMime({ from, fromName, to, replyTo, subject, html, text, unsubPost }) {
  const bd = "hg_" + crypto.randomUUID().replace(/-/g, ""), dom = from.split("@")[1];
  const H = [`From: ${head(fromName)} <${from}>`, `To: <${to}>`, replyTo ? `Reply-To: <${replyTo}>` : "", `Subject: ${head(subject)}`, `Date: ${new Date().toUTCString().replace("GMT", "+0000")}`, `Message-ID: <${crypto.randomUUID()}@${dom}>`,
    unsubPost ? `List-Unsubscribe: <${unsubPost}>` : "", unsubPost ? "List-Unsubscribe-Post: List-Unsubscribe=One-Click" : "", "MIME-Version: 1.0", `Content-Type: multipart/alternative; boundary="${bd}"`].filter(Boolean);
  const part = (type, body) => `--${bd}\r\nContent-Type: ${type}; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n\r\n${wrap(b64(body))}\r\n`;
  return H.join("\r\n") + "\r\n\r\n" + part("text/plain", text) + part("text/html", html) + `--${bd}--\r\n`;
}
export async function smtpSession({ host, port = 465, user, pass }, run) {
  const sock = connect({ hostname: host, port }, { secureTransport: "on", allowHalfOpen: false });
  const w = sock.writable.getWriter(), r = sock.readable.getReader(); let buf = "";
  const timed = (p, ms, what) => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error("timeout: " + what)), ms); })]).finally(() => clearTimeout(t)); };
  async function reply(what) {   // one full reply, following "250-…" continuation lines
    for (;;) { const m = buf.match(/^(?:\d{3}-[^\n]*\n)*(\d{3})(?: [^\n]*)?\r?\n/); if (m) { buf = buf.slice(m[0].length); return { code: +m[1], text: m[0].trim() }; }
      const { value, done } = await timed(r.read(), 15000, what); if (done) throw new Error("connection closed: " + what); buf += dec.decode(value, { stream: true }); }
  }
  const cmd = async (line, ok, what) => { if (line != null) await w.write(enc.encode(line + "\r\n")); const a = await reply(what); if (!ok.includes(a.code)) { const e = new Error(`${what}: ${a.text.slice(0, 160)}`); e.code = a.code; throw e; } return a; };
  try {
    await cmd(null, [220], "greeting"); await cmd("EHLO handgrain.com", [250], "EHLO");
    await cmd("AUTH LOGIN", [334], "AUTH"); await cmd(b64(user), [334], "user"); await cmd(b64(pass), [235], "sign-in");
    const send = async (from, to, mime) => {
      try { await cmd(`MAIL FROM:<${from}>`, [250], "MAIL FROM"); await cmd(`RCPT TO:<${to}>`, [250, 251], "RCPT TO"); await cmd("DATA", [354], "DATA"); await cmd(mime.replace(/^\./gm, "..") + "\r\n.", [250], "message"); }
      catch (e) { if (e.code) await cmd("RSET", [250], "RSET").catch(() => {}); throw e; }
    };
    const out = await run(send); await w.write(enc.encode("QUIT\r\n")).catch(() => {}); return out;
  } finally { try { await sock.close(); } catch {} }
}
