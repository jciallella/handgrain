// Handgrain inline checkout + share bar, shared by the homepage wizard, tray.html and games.html.
// Checkout never pops up: the button opens a form right under itself and turns into "Purchase now".
// With a Stripe publishable key (config.js stripePk) and the API on, Stripe's embedded checkout
// (address + card) mounts in the same spot. Without it, the page runs in demo mode.
(function () {
  const C = window.HG_CONFIG || {}, money = v => "$" + (+v).toFixed(2).replace(/\.00$/, "");
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const css = `
  .hgco{margin-top:12px}
  @keyframes hgpulse{0%{box-shadow:0 0 0 0 #c89b6a88}100%{box-shadow:0 0 0 14px #c89b6a00}}.hgpulse{animation:hgpulse 1.2s ease-out 1}
  .hgco-hr{border:0;border-top:1px solid #e3d8c7;margin:18px 0 14px}
  .hgsum .eyebrow{margin-top:6px!important;font-size:11px;letter-spacing:.16em;text-transform:uppercase;color:#8a7a68;margin:0 0 8px;font-weight:600}
  .hgsum .it-h{display:flex;justify-content:space-between;align-items:baseline;gap:10px;padding:0 0 8px;border-bottom:1px solid #e3d8c7;margin-bottom:4px}
  .hgsum .it-h b{font-family:var(--serif,Georgia);font-size:21px;font-weight:600;color:#2b241d}.hgsum .it-h span{font-weight:600;font-size:15px}
  .hgsum .hgo{display:grid;grid-template-columns:auto 1fr auto;align-items:center;gap:8px;padding:6px 0;font-size:13.5px;border-bottom:1px dashed #e8dfd2}
  .hgsum .hgo .k{color:#8a7a68;min-width:72px}.hgsum .hgo .v{color:#2b241d;font-weight:500;overflow-wrap:break-word;min-width:0}
  .hgsum .hgo .pr.inc{color:#3f7a46;font-weight:500}.hgsum .hgo .acts{display:flex;gap:4px;align-items:center}.hgsum .hgo .pr{font-size:12.5px;color:#5d5144;margin-right:4px;white-space:nowrap}
  .hgsum .hgo button{font:inherit;font-size:11.5px;font-weight:600;cursor:pointer;border:1px solid #e3d8c7;background:#fbf8f3;color:#5d4630;border-radius:999px;padding:3px 9px;transition:.15s}
  .hgsum .hgo button:hover{border-color:#c89b6a;background:#fff}.hgsum .hgo button.rm{padding:3px 7px;color:#9a5a45}
  .hgsum .fin{display:flex;justify-content:space-between;gap:10px;padding:7px 0;font-size:14px;border-bottom:1px dashed #e3d8c7}
  .hgsum .fin.last{border-bottom:1px solid #e3d8c7;padding-bottom:14px}
  .hgsum .tot2{display:flex;justify-content:space-between;align-items:baseline;margin:16px 0 4px;font-family:var(--serif,Georgia);font-weight:600;font-size:36px;color:#2b241d;line-height:1}
  .hgsum .tot2 small{display:block;font:500 12.5px Inter,sans-serif;color:#3f7a46;margin-top:6px;letter-spacing:0}
  @media(max-width:600px){.hgsum .tot2{font-size:30px}.hgsum .hgo{grid-template-columns:minmax(0,1fr) auto;gap:1px 10px;padding:8px 0}.hgsum .hgo .k{grid-column:1;font-size:11.5px}.hgsum .hgo .v{grid-column:1;grid-row:2}.hgsum .hgo .acts{grid-column:2;grid-row:1/3}}
  .hgco-go{width:100%;padding:14px;font-size:16px;border-radius:999px;border:0;background:#2b241d;color:#f6f1e9;font:inherit;font-weight:700;cursor:pointer;transition:background .3s,transform .15s}
  .hgco-go:hover{filter:brightness(1.1)}.hgco-go:active{transform:scale(.99)}.hgco-go:disabled{opacity:.7;cursor:default}
  .hgco.open .hgco-go{background:#3f7a46}
  .hgco-panel{display:grid;grid-template-rows:0fr;opacity:0;transition:grid-template-rows .45s cubic-bezier(.2,.8,.2,1),opacity .35s,margin .45s;margin-top:0}
  .hgco.open .hgco-panel{grid-template-rows:1fr;opacity:1;margin-bottom:12px}.hgco.noanim .hgco-panel{transition:none}
  .hgco-in{overflow:hidden;min-height:0}
  .hgco-f{display:grid;gap:8px;padding:2px}
  .hgco-f input[type=text],.hgco-f input[type=email]{width:100%;font:inherit;font-size:14.5px;color:#2b241d;background:#fbf8f3;border:1px solid #e3d8c7;border-radius:10px;padding:11px 12px;transition:border-color .2s,box-shadow .2s}
  .hgco-f input:focus{outline:0;border-color:#c89b6a;box-shadow:0 0 0 3px #c89b6a33}
  .hgco-f input.bad{border-color:#b4432c;box-shadow:0 0 0 3px #b4432c22}
  .hgco-f .row2{display:grid;grid-template-columns:1fr 1fr;gap:8px}
  .hgco-21{display:flex;gap:8px;align-items:center;font-size:13.5px}
  .hgco-fine{font-size:12px;color:#7a6d5f;margin:2px 0 0;display:flex;gap:6px;align-items:center}
  .hgco-allin{display:flex;gap:10px;align-items:flex-start;font-size:13px;line-height:1.4;color:#4d4237;margin:2px 0 10px;padding:10px 12px;border:1px dashed #c9b394;border-radius:12px;background:#fffdf9}
  .hgco-allin svg{flex:none;width:20px;height:20px;stroke:#8a6a45;fill:none;stroke-width:1.7;stroke-linejoin:round;margin-top:1px}.hgco-allin b{color:#2b241d}
  .hgco-trust{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:4px 0 12px;padding:0;list-style:none}
  .hgco-trust li{display:flex;align-items:center;gap:9px;font-size:12.5px;line-height:1.25;color:#4d4237;background:#f7f2ea;border-radius:12px;padding:9px 10px}
  .hgco-trust svg{flex:none;width:22px;height:22px;stroke:#3f7a46;fill:none;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}
  .hgco-trust b{display:block;font-weight:600;color:#2b241d}.hgco-trust a{color:inherit;text-decoration:none}.hgco-trust a:hover b{text-decoration:underline}
  .hgco-msg:empty{display:none}.hgco-msg{font-size:13px;color:#b4432c;margin-top:6px}
  .hgco-pay:empty{display:none}.hgco-pay{margin-top:10px;border-radius:12px;overflow:hidden;background:#fff}
  .hgco-done{text-align:center;padding:16px 6px 4px;animation:hgIn .5s ease both}
  .hgco-done .ck{width:54px;height:54px;border-radius:50%;background:#3f7a46;display:grid;place-items:center;margin:0 auto 10px;animation:hgPop .5s cubic-bezier(.2,1.4,.4,1) both}
  .hgco-done a{color:#2b241d;font-weight:600}.hgco-done b{display:block;font-family:Fraunces,Georgia,serif;font-size:20px}.hgco-done p{font-size:13px;color:#7a6d5f;margin:6px 0 0}
  @keyframes hgIn{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}@keyframes hgPop{from{transform:scale(.4)}to{transform:scale(1)}}
  .hgshare{margin-top:18px;padding-top:16px;border-top:1px solid #e3d8c7}
  .hgshare .hs-h{font-size:11.5px;letter-spacing:.14em;text-transform:uppercase;color:#7a6d5f;margin:0 0 10px;text-align:center}
  .hgshare .hs-row{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
  .hgshare button{font:inherit;font-size:13px;font-weight:600;cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;border-radius:14px;padding:12px 6px;
    background:#fbf8f3;color:#2b241d;border:1px solid #e3d8c7;transition:background .2s,border-color .2s,transform .2s,box-shadow .2s}
  .hgshare button:hover{background:#fff;border-color:#c89b6a;transform:translateY(-2px);box-shadow:0 10px 18px -12px rgba(60,40,20,.45)}
  .hgshare button:active{transform:none}
  .hgshare svg{width:19px;height:19px;flex:none;color:#8a6a45}
  .hgss{position:fixed;inset:0;z-index:10003;display:grid;place-items:end center;background:rgba(24,17,11,0);transition:background .25s}
  .hgss.on{background:rgba(24,17,11,.45)}
  .hgss-card{position:relative;width:min(100%,460px);background:#fbf8f3;border-radius:22px 22px 0 0;padding:22px 18px 26px;transform:translateY(100%);transition:transform .3s cubic-bezier(.2,.8,.2,1);font:14px/1.45 Inter,system-ui,sans-serif;color:#2b241d}
  @media(min-width:600px){.hgss{place-items:center}.hgss-card{border-radius:22px;transform:translateY(20px) scale(.98);opacity:0;transition:transform .3s,opacity .25s}.hgss.on .hgss-card{opacity:1}}
  .hgss.on .hgss-card{transform:none}
  .hgss-h{display:block;font:600 20px Fraunces,Georgia,serif;text-align:center;margin-bottom:14px}
  .hgss-x{position:absolute;right:12px;top:10px;border:0;background:none;font-size:24px;color:#7a6d5f;cursor:pointer}
  .hgss-native{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;border:0;border-radius:999px;background:#2b241d;color:#f6f1e9;font:inherit;font-weight:700;padding:12px;margin-bottom:14px;cursor:pointer}.hgss-native svg{width:18px;height:18px}
  .hgss-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
  .hgss-grid button{border:1px solid #e3d8c7;background:#fff;border-radius:14px;padding:12px 4px 10px;display:grid;justify-items:center;gap:6px;font:inherit;font-size:12.5px;font-weight:600;color:#2b241d;cursor:pointer;transition:transform .15s,border-color .15s}
  .hgss-grid button:hover{transform:translateY(-2px);border-color:var(--c)}
  .hgss-grid i{width:38px;height:38px;border-radius:50%;display:grid;place-items:center;background:var(--c);color:#fff}.hgss-grid svg{width:20px;height:20px}
  .hgss-note{margin:12px 2px 0;font-size:12px;color:#7a6d5f;text-align:center}.hgss-note.ok{color:#3f7a46;font-weight:600}
  .hgss-toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:10003;max-width:min(92vw,460px);background:#2b241d;color:#f6f1e9;border-radius:14px;padding:12px 16px;font:14px/1.45 Inter,sans-serif;box-shadow:0 18px 40px -16px rgba(0,0,0,.5)}
  .hgss-toast kbd{background:#f6f1e9;color:#2b241d;border-radius:5px;padding:1px 6px;font:600 12px Inter,sans-serif}
  @media (prefers-reduced-motion:reduce){.hgco-panel{transition:none}}`;
  if (!document.getElementById("hgco-css")) { const st = document.createElement("style"); st.id = "hgco-css"; st.textContent = css; document.head.appendChild(st); }

  const SOC = {
    fb: ["Facebook", "#1877f2", '<path d="M14 8h3V4h-3c-2.8 0-4.5 1.8-4.5 4.6V11H7v4h2.5v8h4v-8h3l.5-4h-3.5V9c0-.6.4-1 1-1z" fill="currentColor"/>'],
    ig: ["Instagram", "#d6249f", '<rect x="3.5" y="3.5" width="17" height="17" rx="5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="17.3" cy="6.7" r="1.2" fill="currentColor"/>'],
    tt: ["TikTok", "#111", '<path d="M15.5 3c.4 2.3 1.9 3.9 4.5 4.1v3.4c-1.6.1-3.1-.4-4.5-1.3v6.3c0 3.7-3 6-6.1 5.5-2.7-.4-4.6-2.9-4.3-5.6.3-3 3-5.2 6.1-4.7v3.5c-1.2-.4-2.6.3-2.8 1.6-.2 1.2.7 2.3 1.9 2.3 1.2 0 2.1-.9 2.1-2.2V3z" fill="currentColor"/>'],
    pin: ["Pinterest", "#e60023", '<path d="M12 2.5a9.5 9.5 0 0 0-3.4 18.4c-.1-.8-.2-2 0-2.9l1.2-5s-.3-.6-.3-1.5c0-1.4.8-2.5 1.8-2.5.9 0 1.3.6 1.3 1.4 0 .9-.5 2.1-.8 3.3-.2 1 .5 1.8 1.5 1.8 1.8 0 3.1-1.9 3.1-4.6 0-2.4-1.7-4.1-4.2-4.1-2.9 0-4.5 2.2-4.5 4.4 0 .9.3 1.8.8 2.3.1.1.1.2.1.3l-.3 1.2c0 .2-.2.3-.4.2-1.3-.6-2.1-2.5-2.1-4 0-3.3 2.4-6.3 6.9-6.3 3.6 0 6.4 2.6 6.4 6 0 3.6-2.3 6.5-5.4 6.5-1.1 0-2.1-.6-2.4-1.2l-.7 2.5c-.2.9-.9 2.1-1.3 2.8A9.5 9.5 0 1 0 12 2.5z" fill="currentColor"/>'],
    x: ["X", "#111", '<path d="M4 4h4.2l3.9 5.4L16.6 4H20l-6.3 7.3L20.5 20h-4.2l-4.3-5.9L6.9 20H3.5l6.8-7.8z" fill="currentColor"/>'],
    wa: ["WhatsApp", "#25d366", '<path d="M12 3a9 9 0 0 0-7.8 13.5L3 21l4.6-1.2A9 9 0 1 0 12 3zm4.3 12.4c-.2.5-1 1-1.5 1-.4.1-.9.1-1.5-.1-1.7-.6-3.4-2-4.4-3.6-.5-.8-.9-1.8-.8-2.6.1-.6.4-1.1.8-1.4.2-.1.6-.2.8 0l.9 1.9c.1.2 0 .4-.1.6l-.5.6c.6 1.1 1.5 2 2.6 2.6l.6-.7c.2-.2.4-.2.6-.1l1.9.9c.2.1.3.4.1.9z" fill="currentColor"/>'],
    sms: ["Text", "#3f7a46", '<path d="M4 5h16v11H9l-5 4z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>'],
    mail: ["Email", "#8a6a45", '<rect x="3" y="5" width="18" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3.5 6.5 12 13l8.5-6.5" fill="none" stroke="currentColor" stroke-width="2"/>'],
    link: ["Copy link", "#2b241d", '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>']
  };
  const ICON = {
    bookmark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h12v18l-6-4.5L6 21z"/></svg>',
    share: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7"/><path d="M16 6l-4-4-4 4"/><path d="M12 2v14"/></svg>',
    save: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="9" r="1.6"/><path d="M21 16l-5-5-9 9"/></svg>',
    copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/></svg>',
    lock: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
    check: '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>'
  };
  const shareHTML = () => `<div class="hgshare"><p class="hs-h">Not ready yet? Keep your design:</p><div class="hs-row"><button type="button" class="hs-share" data-hs="share">${ICON.share}Share</button><button type="button" class="hs-save" data-hs="save">${ICON.save}Save image</button><button type="button" class="hs-copy" data-hs="bookmark">${ICON.bookmark}Bookmark</button></div></div>`;
  /* share sheet: every network, plus the phone's own share menu where there is one */
  function shareSheet(h) {
    document.querySelector(".hgss")?.remove();
    const url = (h.url && h.url()) || location.href, title = "Look what I designed at Handgrain", u = encodeURIComponent(url), t = encodeURIComponent(title);
    const links = { fb: `https://www.facebook.com/sharer/sharer.php?u=${u}`, pin: `https://www.pinterest.com/pin/create/button/?url=${u}&description=${t}`, x: `https://twitter.com/intent/tweet?url=${u}&text=${t}`,
      wa: `https://wa.me/?text=${t}%20${u}`, sms: `sms:?&body=${t}%20${u}`, mail: `mailto:?subject=${t}&body=${t}%0A%0A${u}` };
    const el = document.createElement("div"); el.className = "hgss"; el.setAttribute("role", "dialog"); el.setAttribute("aria-label", "Share your design");
    el.innerHTML = `<div class="hgss-card"><button class="hgss-x" aria-label="Close">×</button><b class="hgss-h">Share your design</b>
      ${navigator.share ? `<button class="hgss-native">${ICON.share} Share with your phone's apps</button>` : ""}
      <div class="hgss-grid">${Object.entries(SOC).map(([k, [n, c, svg]]) => `<button data-k="${k}" style="--c:${c}"><i><svg viewBox="0 0 24 24">${svg}</svg></i><span>${n}</span></button>`).join("")}</div>
      <p class="hgss-note">Instagram and TikTok: we save your design image and copy the link, then open the app so you can post it.</p></div>`;
    document.body.appendChild(el); requestAnimationFrame(() => el.classList.add("on"));
    const close = () => { el.classList.remove("on"); setTimeout(() => el.remove(), 250); };
    el.onclick = e => { if (e.target === el || e.target.closest(".hgss-x")) close(); };
    el.querySelector(".hgss-native")?.addEventListener("click", () => { close(); h.share && h.share(); });
    const copy = async () => { try { await navigator.clipboard.writeText(url); } catch {} };
    const flash = m => { const n = el.querySelector(".hgss-note"); n.textContent = m; n.classList.add("ok"); };
    el.querySelectorAll("[data-k]").forEach(b => b.onclick = async () => { const k = b.dataset.k;
      if (links[k]) { window.open(links[k], "_blank", "noopener,width=640,height=640"); return; }
      if (k === "link") { await copy(); flash("Link copied. Paste it anywhere."); return; }
      await copy(); h.save && h.save();
      flash(`Image saved and link copied. Opening ${k === "ig" ? "Instagram" : "TikTok"}…`);
      setTimeout(() => window.open(k === "ig" ? "https://www.instagram.com/" : "https://www.tiktok.com/upload", "_blank", "noopener"), 900); });
  }
  function bookmark(h) {
    const url = (h.url && h.url()) || location.href;
    try { const list = JSON.parse(localStorage.getItem("hg_saved") || "[]"); list.unshift({ url, at: Date.now(), page: document.title }); localStorage.setItem("hg_saved", JSON.stringify(list.slice(0, 20))); } catch {}
    try { history.replaceState(null, "", url.replace(location.origin, "")); } catch {}
    const mac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent), m = document.createElement("div"); m.className = "hgss-toast";
    m.innerHTML = `<b>Design saved on this device.</b> To bookmark it, press <kbd>${mac ? "⌘" : "Ctrl"}</kbd> + <kbd>D</kbd>${/Mobi/.test(navigator.userAgent) ? " (or use your browser's share menu → Add bookmark)" : ""}. Come back anytime and it opens just like this.`;
    document.body.appendChild(m); setTimeout(() => m.remove(), 6000);
  }
  function bindShare(root, h) { root.querySelectorAll("[data-hs]").forEach(b => b.onclick = () => { const k = b.dataset.hs;
    if (k === "share") { window.HGSite?.track?.("share_open", { page: location.pathname }); shareSheet(h); } else if (k === "bookmark") bookmark(h); else h[k] && h[k](); }); }

  let stripeP = null;
  const stripe = () => !C.stripePk ? null : (stripeP = stripeP || new Promise((res, rej) => { const s = document.createElement("script"); s.src = "https://js.stripe.com/v3/"; s.onload = () => res(window.Stripe(C.stripePk)); s.onerror = rej; document.head.appendChild(s); }));
  const live = () => !!(C.api && C.stripePk);

  // o: { state, total:()=>n, needs21:()=>bool, purchase: async info => ({clientSecret}|{url}|{demo:true,id}), onDone? }
  function mount(el, o) {
    const S = o.state; S.f = S.f || {};
    if (S.stage === "done") { el.innerHTML = S.doneHTML; return; }
    if (S.stage === "paying" && el.querySelector(".hgco-pay iframe")) return;
    const t = money(o.total()), n21 = o.needs21 && o.needs21() && !(window.HGSite?.is21 && HGSite.is21()), demo = !live();
    el.innerHTML = `<div class="hgco${S.open ? " open noanim" : ""}"><p class="hgco-allin"><svg viewBox="0 0 24 24"><path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.5"/></svg><span><b>One price, all in.</b> What you see is what you pay. Nothing added at checkout.</span></p>
      <button type="button" class="hgco-go">${S.open ? "Purchase now · " + t : "Checkout · " + t}</button><div class="hgco-panel"><div class="hgco-in"><form class="hgco-f" novalidate>
        <input type="text" name="name" placeholder="Full name" autocomplete="name" value="${esc(S.f.name)}">
        <input type="email" name="email" placeholder="Email for your receipt and photos" autocomplete="email" value="${esc(S.f.email)}">
        ${demo ? `<input type="text" name="addr" placeholder="Street address" autocomplete="street-address" value="${esc(S.f.addr)}">
        <div class="row2"><input type="text" name="city" placeholder="City" autocomplete="address-level2" value="${esc(S.f.city)}"><input type="text" name="zip" placeholder="State + ZIP" autocomplete="postal-code" value="${esc(S.f.zip)}"></div>` : ""}
        ${n21 ? `<label class="hgco-21"><input type="checkbox" name="age21" ${S.f.age21 ? "checked" : ""}> I'm 21 or older</label>` : ""}
        <p class="hgco-fine">${ICON.lock}${demo ? "Secure checkout by Stripe. Demo mode until Stripe is connected." : "Next: shipping and card, right here. Secure checkout by Stripe."}</p>
      </form><div class="hgco-msg"></div><div class="hgco-pay"></div></div></div><hr class="hgco-hr"><ul class="hgco-trust">
        <li><svg viewBox="0 0 24 24"><rect x="4" y="10" width="16" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg><span><b>Secure checkout</b>Powered by Stripe</span></li>
        <li><a href="guarantee.html" target="_blank" style="display:contents"><svg viewBox="0 0 24 24"><path d="M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/></svg><span><b>Lifetime guarantee</b>Cracks &amp; splits, we fix!</span></a></li>
        <li><svg viewBox="0 0 24 24"><path d="M4 9h11a5 5 0 0 1 0 10H9"/><path d="M8 5L4 9l4 4"/></svg><span><b>30-day returns</b>Unless it's engraved</span></li>
        <li><svg viewBox="0 0 24 24"><path d="M3 20c3-1 4-4 7-4s2 3 5 3 4-3 6-4"/><path d="M14 4l5 5-8 8-5 1 1-5z"/></svg><span><b>Maker's mark</b>Branded on the back</span></li></ul></div>`;
    const box = el.querySelector(".hgco"), btn = box.querySelector(".hgco-go"), form = box.querySelector("form"), msg = box.querySelector(".hgco-msg");
    requestAnimationFrame(() => box.classList.remove("noanim"));
    form.addEventListener("input", e => { const i = e.target; S.f[i.name] = i.type === "checkbox" ? i.checked : i.value; i.classList.remove("bad"); });
    form.addEventListener("submit", e => { e.preventDefault(); btn.click(); });
    btn.onclick = async () => {
      if (!S.open) { S.open = true; box.classList.add("open"); btn.textContent = "Purchase now · " + money(o.total()); setTimeout(() => form.querySelector("input").focus({ preventScroll: true }), 350); setTimeout(() => btn.scrollIntoView({ behavior: "smooth", block: "nearest" }), 460); return; }
      const need = ["name", "email", ...(demo ? ["addr", "city", "zip"] : [])], bad = need.filter(k => !String(S.f[k] || "").trim() || (k === "email" && !/^\S+@\S+\.\S+$/.test(S.f[k])));
      form.querySelectorAll("input").forEach(i => i.classList.toggle("bad", bad.includes(i.name)));
      if (bad.length) { msg.textContent = "Fill in the highlighted fields."; return; }
      if (n21 && !S.f.age21) { msg.textContent = "Please confirm you're 21 or older to order gear."; return; }
      msg.textContent = ""; btn.disabled = true; btn.textContent = "Securing your order…";
      try {
        window.HGSite?.track?.("begin_checkout", { value: o.total(), currency: "USD", page: location.pathname });
        const r = await o.purchase({ ...S.f, age21: !!(S.f.age21 || (window.HGSite?.is21 && HGSite.is21())), embedded: live() });
        if (r.clientSecret && live()) {
          S.stage = "paying"; const sp = await stripe(), ck = await sp.initEmbeddedCheckout({ clientSecret: r.clientSecret });
          form.style.display = "none"; btn.style.display = "none"; ck.mount(box.querySelector(".hgco-pay")); return;
        }
        if (r.url) { location.href = r.url; return; }
        S.stage = "done";
        window.HGSite?.track?.("purchase", { value: o.total(), currency: "USD", transaction_id: r.id || "", page: location.pathname });
        S.doneHTML = `<div class="hgco-done"><div class="ck">${ICON.check}</div><b>Order ${esc(r.id)} is in.</b><p>${demo ? "Preview mode: no payment was taken. Your order number works on the tracking page." : "Check your email for the receipt. Save your order number to track it."}</p><p><a href="track.html#o=${encodeURIComponent(r.id)}&e=${encodeURIComponent(S.f?.email || "")}">Track this order →</a>${demo ? ' · <a href="admin.html">Admin page</a>' : ""}</p></div>`;
        el.innerHTML = S.doneHTML; o.onDone && o.onDone(r);
      } catch (e) { btn.disabled = false; btn.textContent = "Purchase now · " + money(o.total()); msg.textContent = e.message || "Something went wrong. Try again."; }
    };
  }
  const locked = S => S && (S.stage === "paying" || S.stage === "done");
  // Shared order summary: OPTIONS, the item name, each choice with Change / remove, then the all-in lines and the total.
  // o: { title, price, opts:[{k, v, pr?, go?, rm?}], extra:html, fin:[[label, html]], total, note }
  function summaryHTML(o) {
    let h = `<div class="hgsum"><p class="eyebrow">Options</p><div class="it-h"><b>${esc(o.title)}</b>${o.base != null ? `<span>${money(o.base)}</span>` : ""}</div>`;
    for (const x of o.opts || []) h += `<div class="hgo"><span class="k">${esc(x.k)}</span><span class="v">${esc(x.v)}</span><span class="acts">${x.pr ? `<span class="pr">${x.pr}</span>` : o.base != null && !/^(none|no |—)/i.test(x.v) ? `<span class="pr inc">Included</span>` : ""}${x.go != null ? `<button type="button" data-sgo="${esc(x.go)}">Change</button>` : ""}${x.rm != null ? `<button type="button" class="rm" data-srm="${esc(x.rm)}" aria-label="Remove ${esc(x.k)}">✕</button>` : ""}</span></div>`;
    h += o.extra || "";
    (o.fin || []).forEach((f, i, a) => h += `<div class="fin${i === a.length - 1 ? " last" : ""}"><span>${f[0]}</span><span>${f[1]}</span></div>`);
    return h + (o.total == null ? "" : `<div class="tot2"><span>Total</span><span class="tv"${o.totId ? ` id="${o.totId}"` : ""}>${money(o.total)}</span></div>`) + `</div>`;
  }
  function bindSummary(root, go, rm) { root.querySelectorAll("[data-sgo]").forEach(b => b.onclick = () => go(b.dataset.sgo)); root.querySelectorAll("[data-srm]").forEach(b => b.onclick = () => rm(b.dataset.srm)); }
  // read the choices straight off a builder's option cards (.card > h3 + .on chips/tiles, selects, text inputs)
  function readOpts(box) {
    return [...box.querySelectorAll(":scope > .card, :scope > section")].map((c, i) => {
      const k = (c.querySelector("h3")?.textContent || "").replace(/^\s*\d+\s*/, "").replace(/[?●•]/g, "").trim();
      const on = [...c.querySelectorAll(".on")].filter(e => !e.closest(".tip")).map(e => (e.querySelector("b,strong")?.textContent || e.getAttribute("title") || (e.classList.contains("sw") && e.querySelector("span")?.textContent) || e.textContent).replace(/\$[\d,]+.*$/, "").replace(/\s+/g, " ").replace(/[\s+]+$/, "").trim()).filter(Boolean);
      const sel = [...c.querySelectorAll("select")].map(x => x.options[x.selectedIndex]?.text).filter(Boolean);
      const txt = [...c.querySelectorAll("input[type=text],textarea")].map(x => x.value.trim()).filter(Boolean);
      const v = [...on, ...txt.map(t => `"${t}"`), ...(txt.length ? sel : [])].join(" · ");
      return { k, v: v || (c.querySelector("input[type=text],textarea") ? "None" : ""), go: String(i), rm: txt.length ? String(i) : null };
    }).filter(o => o.k && o.v);
  }
  function goCard(box, i) { const c = box.querySelectorAll(":scope > .card, :scope > section")[+i]; if (!c) return; c.scrollIntoView({ behavior: "smooth", block: "center" }); c.classList.add("hgpulse"); setTimeout(() => c.classList.remove("hgpulse"), 1400); }
  function clearCard(box, i) { const c = box.querySelectorAll(":scope > .card, :scope > section")[+i]; c?.querySelectorAll("input[type=text],textarea").forEach(x => { x.value = ""; x.dispatchEvent(new Event("input", { bubbles: true })); }); }
  window.HGCheckout = { summaryHTML, bindSummary, readOpts, goCard, clearCard, mount, locked, shareHTML, bindShare, ICON, live };
})();
