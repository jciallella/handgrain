// Handgrain shared bits, loaded on every page: order numbers, tooltips, the stamp on saved images.
(function () {
  const HG = (window.HGSite = window.HGSite || {});

  /* ---------- order numbers: HG-YYMMDD-XXXX (date you ordered + 4 letters/digits, no look-alikes) ---------- */
  const ABC = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  // preview-mode orders live in this browser; big cut files can fill it up, so the oldest drop off instead of failing the new one
  HG.saveOrder = o => { let l = []; try { l = JSON.parse(localStorage.getItem("hg_orders") || "[]"); } catch {} l = [o, ...l].slice(0, 30);
    while (l.length) { try { localStorage.setItem("hg_orders", JSON.stringify(l)); return true; } catch { if (l.length === 1) return false; l.pop(); } } return false; };
  HG.orderId = (d = new Date()) => {
    const p = n => String(n).padStart(2, "0"), r = new Uint32Array(4); (window.crypto || {}).getRandomValues ? crypto.getRandomValues(r) : r.forEach((_, i) => r[i] = Math.random() * 1e9);
    return `HG-${p(d.getFullYear() % 100)}${p(d.getMonth() + 1)}${p(d.getDate())}-${[...r].map(v => ABC[v % ABC.length]).join("")}`;
  };
  HG.cleanId = s => String(s || "").toUpperCase().replace(/[^A-Z0-9-]/g, "").replace(/^(HG)?-?/, "HG-").slice(0, 16);

  /* ---------- stamp for saved/shared images: mark + name + address, bottom-right ---------- */
  const MARK = new Image(); MARK.src = "img/logo-mark.svg";
  HG.stamp = (g, W, H, opt = {}) => {
    const s = (opt.scale || 1) * W / 1080, pad = 36 * s, mh = 46 * s, mw = mh * 0.96, site = (window.HG_CONFIG?.siteUrl || "https://handgrain.com").replace(/^https?:\/\//, "").replace(/\/$/, "");
    g.save(); g.textBaseline = "middle"; g.textAlign = "right";
    g.font = `600 ${30 * s}px Fraunces, Georgia, serif`; const nameW = g.measureText("Handgrain").width;
    g.font = `500 ${19 * s}px Inter, system-ui, sans-serif`; const siteW = g.measureText(site).width;
    const tw = Math.max(nameW, siteW), bw = tw + mw + 46 * s, bh = mh + 26 * s, x1 = W - pad, y1 = H - pad, x0 = x1 - bw, y0 = y1 - bh;
    if (opt.plate !== false) { g.fillStyle = "rgba(246,241,233,.92)"; g.beginPath(); (g.roundRect ? g.roundRect(x0, y0, bw, bh, 16 * s) : g.rect(x0, y0, bw, bh)); g.fill(); }
    try { if (MARK.complete && MARK.naturalWidth) g.drawImage(MARK, x0 + 14 * s, y0 + 13 * s, mw, mh); } catch (e) {}
    g.fillStyle = "#2b241d"; g.font = `600 ${30 * s}px Fraunces, Georgia, serif`; g.fillText("Handgrain", x1 - 16 * s, y0 + bh / 2 - 12 * s);
    g.fillStyle = "#7a6d5f"; g.font = `500 ${19 * s}px Inter, system-ui, sans-serif`; g.fillText(site, x1 - 16 * s, y0 + bh / 2 + 17 * s);
    g.restore();
  };

  /* ---------- tooltips: any element with data-tip="…" (hover, focus, or tap) ---------- */
  const css = document.createElement("style");
  css.textContent = `
  .hg-tip{position:fixed;z-index:9999;max-width:260px;background:#2b241d;color:#f6f1e9;font:500 13px/1.45 Inter,system-ui,sans-serif;padding:10px 12px;border-radius:10px;box-shadow:0 12px 30px -12px rgba(40,25,10,.6);pointer-events:none;opacity:0;transform:translateY(4px);transition:opacity .15s,transform .15s}
  .hg-tip.on{opacity:1;transform:none}
  .hg-tip img{display:block;width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:6px;margin-bottom:8px;background:#efe6d8}
  .tipdot{display:inline-grid;place-items:center;width:17px;height:17px;border-radius:50%;border:1.5px solid currentColor;font:600 11px/1 Inter,system-ui,sans-serif;opacity:.55;margin-left:6px;vertical-align:1px;cursor:help;font-style:normal;text-transform:none;letter-spacing:0}
  .tipdot:hover,.tipdot:focus{opacity:1;outline:0}
  a.go::after,.go-arrow::after{content:"→";display:inline-block;margin-left:.4em;transition:transform .2s}
  a.go:hover::after,.go-arrow:hover::after{transform:translateX(4px)}`;
  document.head.appendChild(css);
  let tip, cur;
  function show(el) {
    const t = el.getAttribute("data-tip"); if (!t) return;
    tip = tip || document.body.appendChild(Object.assign(document.createElement("div"), { className: "hg-tip", role: "tooltip" }));
    tip.textContent = ""; const im = el.getAttribute("data-tip-img"); if (im) { const i = new Image(); i.src = im; i.alt = ""; tip.appendChild(i); }
    tip.appendChild(document.createTextNode(t)); cur = el;
    const r = el.getBoundingClientRect(); tip.classList.add("on");
    const tw = tip.offsetWidth, th = tip.offsetHeight; let x = r.left + r.width / 2 - tw / 2, y = r.top - th - 10;
    if (y < 8) y = r.bottom + 10; x = Math.max(8, Math.min(innerWidth - tw - 8, x)); tip.style.left = x + "px"; tip.style.top = y + "px";
  }
  function hide() { if (tip) tip.classList.remove("on"); cur = null; }
  document.addEventListener("mouseover", e => { const el = e.target.closest?.("[data-tip]"); if (el && el !== cur) show(el); else if (!el && cur) hide(); });
  document.addEventListener("focusin", e => { const el = e.target.closest?.("[data-tip]"); if (el) show(el); });
  document.addEventListener("focusout", hide);
  document.addEventListener("click", e => { const el = e.target.closest?.(".tipdot[data-tip]"); if (el) { e.preventDefault(); e.stopPropagation(); cur === el && tip?.classList.contains("on") ? hide() : show(el); } else hide(); }, true);
  addEventListener("scroll", hide, true);

  /* ---------- one nav + one footer for every page ---------- */
  const here = (location.pathname.split("/").pop() || "index.html").toLowerCase();
  const TRAYS = [["tray.html","Rolling Trays","Custom-fit to your gear"],["serving.html","Serving Trays","Handles, rims, coffee-table ready"],["flight.html","Beer Flight Trays","Taster glasses, your layout"],["valet.html","Valet Trays","Phone, watch, keys, wallet"],["taps.html","Tap Handles","Turned by hand, for your bar"]];
  const BOARDS = [["games.html","Game Boards","Chess, cribbage, meeples, hex sets"],["index.html#design=charcuterie","Charcuterie Boards","Any shape, matching knives"],["index.html#design=cutting","Cutting Boards","One solid slab, chef's grips"],["knives.html","Knife Racks","Hidden magnets, solid wood"],["coasters.html","Coasters","Sets of 4 to 8, engraved"]];
  const WALLS = [["topo.html","Topo Maps","Carved 3D map of any place"],["signs.html","Name Signs","Your family name, V-carved"],["plaques.html","Address Plaques","House numbers, made for outdoors"],["ornaments.html","Ornaments","A name and a year for the tree"],["climb.html","Climbing Collection","Send plaques, peg boards, the Gunks"]];
  const LINKS = [["#trays","Trays",TRAYS],["#boards","Boards",BOARDS],["#walls","Walls",WALLS],["store.html","Shop"],["about.html","About"],["track.html","Track Order"]];
  const FOOT = [
    ["Trays", TRAYS.map(t => [t[0], t[1]])], ["Boards", BOARDS.map(t => [t[0], t[1]])], ["Walls", WALLS.map(t => [t[0], t[1]])],
    ["Help", [["contact.html", "Contact Us"], ["track.html", "Track an Order"], ["returns.html", "Returns & Claims"], ["guarantee.html", "Lifetime Guarantee"], ["index.html#faq", "FAQ"], ["index.html#care", "Wood Care"]]],
    ["Handgrain", [["store.html", "Shop Ready-Made"], ["about.html", "About Us"], ["index.html#wood", "Our Wood"], ["newsletter.html", "Newsletter"]]]];
  const fcss = document.createElement("style");
  fcss.textContent = `
  .hgfoot{display:grid;grid-template-columns:1.4fr repeat(5,1fr);gap:2rem;padding:3rem 5vw 1.4rem;border-top:1px solid #d9cdbb;color:#7a6d5f;font:400 14px/1.55 Inter,system-ui,sans-serif;background:#f3ece1}
  .hgfoot .brand b{font:600 1.25rem Fraunces,Georgia,serif;color:#2b241d;display:inline-flex;align-items:center;gap:.45rem}.hgfoot .brand b img{height:1.3em;width:auto}
  .hgfoot .brand p{margin:.5rem 0 1rem;max-width:260px;text-wrap:balance}.hgfoot .brand ul{list-style:none;padding:0;margin:0;display:grid;gap:.35rem;font-size:13px}.hgfoot .brand li:before{content:"✓ ";color:#3f7a46}
  .hgfoot h4{font:600 11.5px Inter,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:#2b241d;margin:.3rem 0 .7rem}
  .hgfoot nav{display:grid;gap:.45rem;align-content:start}
  .hgfoot a{color:inherit;text-decoration:none}.hgfoot a:hover{color:#2b241d;text-decoration:underline}
  .hgfoot .base{grid-column:1/-1;display:flex;justify-content:space-between;flex-wrap:wrap;gap:.6rem;border-top:1px solid #e0d4c2;padding-top:1.1rem;margin-top:.6rem;font-size:12.5px}
  .hgfoot .aj{display:inline-flex;align-items:center;gap:5px}.hgfoot .aj a{display:inline-flex;align-items:center;gap:5px;color:#2b241d;font-weight:500}.hgfoot .aj img{width:16px;height:16px;border-radius:3px}
  .hgfoot .base a.mail{text-decoration:underline;text-underline-offset:3px}.hgfoot .base .lg{display:inline-flex;gap:1.1rem;flex-wrap:wrap}
  .hgnews{grid-column:1/-1;display:grid;grid-template-columns:1.15fr 1fr;gap:1rem 3rem;align-items:center;padding:0 0 2.2rem;margin-bottom:.4rem;border-bottom:1px solid #e0d4c2}
  .hgnews h3{font:600 clamp(1.4rem,2.4vw,1.8rem)/1.15 Fraunces,Georgia,serif;color:#2b241d;margin:0 0 .35rem;letter-spacing:-.01em;text-transform:none}.hgnews p{margin:0;max-width:46ch}
  .hgsub{display:grid;grid-template-columns:minmax(0,1fr);gap:.5rem}.hgsub .r{display:flex;gap:.5rem;background:#fffdf9;border:1px solid #d9cdbb;border-radius:999px;padding:5px 5px 5px 18px;transition:border-color .2s,box-shadow .2s}.hgsub .r:focus-within{border-color:#c89b6a;box-shadow:0 0 0 3px #c89b6a33}
  .hgsub .r{box-sizing:border-box}.hgsub{min-width:0}.hgsub input[type=email]{margin:0!important;width:auto;border-radius:0;box-shadow:none!important;flex:1;min-width:0;border:0;background:none;font:400 15px Inter,system-ui,sans-serif;color:#2b241d;outline:0;padding:0}.hgsub input::placeholder{color:#8a7d6e}
  .hgsub button{border:0;border-radius:999px;background:#2b241d;color:#f6f1e9;font:600 14.5px Inter,system-ui,sans-serif;padding:12px 20px;cursor:pointer;white-space:nowrap;transition:filter .2s}.hgsub button:hover{filter:brightness(1.25)}.hgsub button:disabled{opacity:.6;cursor:default}
  .hgsub small{font-size:12.5px;color:#7a6d5f}.hgsub small a{text-decoration:underline;text-underline-offset:2px}.hgsub .hp{position:absolute;left:-9999px}.hgsub .bad{color:#a83a24;font-weight:500}
  .hgsub.ok{display:flex;gap:.8rem;align-items:center;color:#2b241d;font-size:15px}.hgsub.ok i{flex:none;width:36px;height:36px;border-radius:50%;background:#3f7a46;display:grid;place-items:center}.hgsub.ok svg{width:18px;height:18px;fill:none;stroke:#fff;stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round}.hgsub.ok b{display:block}
  @media(max-width:760px){.hgnews{grid-template-columns:minmax(0,1fr);gap:1.1rem}}
  h1,h2,h3,h4,blockquote,.sub,#stSub,#tSub,.bld-h p,.cat-h p{text-wrap:balance}p,li,summary,figcaption,small,dd,.note{text-wrap:pretty}.gc span,.card p,.tile small,.vs3 p,.proc p{text-wrap:balance}
  .hgfoot nav a{width:fit-content}
  @media(max-width:900px){.hgfoot{grid-template-columns:repeat(3,1fr)}.hgfoot .brand{grid-column:1/-1}}
  @media(max-width:560px){.hgfoot{grid-template-columns:1fr 1fr}}
  .nav,.hgnav,.hgfoot{padding-left:max(5vw,calc((100vw - 1240px)/2))!important;padding-right:max(5vw,calc((100vw - 1240px)/2))!important}
  [data-hglinks] a.on,[data-hglinks] .dd.on>button{font-weight:600}
  .dd{position:relative;display:inline-block}
  .dd>button{background:none;border:0;font:inherit;color:inherit;cursor:pointer;padding:0;display:inline-flex;align-items:center;gap:.35rem}
  .dd>button::after{content:"";width:.4em;height:.4em;border-right:1.5px solid currentColor;border-bottom:1.5px solid currentColor;transform:translateY(-2px) rotate(45deg);transition:transform .2s}
  .dd.open>button::after,.dd:hover>button::after{transform:translateY(1px) rotate(-135deg)}
  .dd-menu{position:absolute;left:50%;top:calc(100% + 14px);transform:translate(-50%,6px);min-width:270px;background:#fff;border:1px solid #e3d8c7;border-radius:16px;padding:.5rem;box-shadow:0 24px 50px -22px rgba(40,25,10,.45);opacity:0;visibility:hidden;transition:opacity .18s,transform .18s,visibility .18s;z-index:60;text-align:left}
  .dd-menu::before{content:"";position:absolute;left:0;right:0;top:-16px;height:16px}
  .dd:hover .dd-menu,.dd.open .dd-menu,.dd:focus-within .dd-menu{opacity:1;visibility:visible;transform:translate(-50%,0)}
  .dd-menu a{display:block!important;padding:.7rem .85rem;border-radius:10px;color:#2b241d;text-decoration:none}
  .dd-menu a:hover,.dd-menu a:focus{background:#f6f1e9;outline:0}
  .dd-menu a b{display:block;font:600 15px Inter,system-ui,sans-serif;color:#2b241d}.dd-menu a small{display:block;color:#7a6d5f;font-size:12.5px;margin-top:2px;font-weight:400}
  .hgdrop .sublink{padding-left:1.6rem!important;font-size:14px!important;color:#5d5247}
  .hgdrop .subhead{display:block;padding:.7rem 1.1rem .15rem;font:600 11px Inter,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:#a08f7b}
  .hgmenu{display:none;background:none;border:1.5px solid #2b241d;border-radius:999px;padding:.45rem .95rem;font:500 14px Inter,system-ui,sans-serif;color:#2b241d}
  @media(max-width:860px){
    [data-hglinks]{position:relative;gap:.6rem!important}
    [data-hglinks]>a,[data-hglinks]>.dd{display:none!important}
    .hgmenu{display:inline-block}
        [data-hglinks] .hgdrop{display:none}
    [data-hglinks].open .hgdrop{display:flex;flex-direction:column;position:absolute;right:0;top:calc(100% + 12px);background:#f6f1e9;border:1px solid #d9cdbb;border-radius:14px;padding:.5rem;min-width:210px;box-shadow:0 24px 50px -24px rgba(40,25,10,.5);z-index:50}
    [data-hglinks] .hgdrop a{display:block!important;padding:.7rem .9rem;border-radius:9px;font-size:15px}
    [data-hglinks] .hgdrop a:hover{background:#ede4d6}
  }
  @media(min-width:861px){[data-hglinks] .hgdrop{display:none}}`;
  document.head.appendChild(fcss);
  function chrome() {
    document.querySelectorAll("[data-mail-href]").forEach(a => { const m = window.HG_CONFIG?.contactEmail; if (m) a.href = "mailto:" + m; });
    document.querySelectorAll("[data-hglinks]:not([data-done])").forEach(n => { n.dataset.done = 1;
      const cur = h => h === here ? ' class="on" aria-current="page"' : "";
      const links = LINKS.map(([h, t, kids]) => kids
        ? `<span class="dd${kids.some(k => k[0] === here) ? " on" : ""}"><button aria-expanded="false" aria-haspopup="true">${t}</button><span class="dd-menu" role="menu">${kids.map(([kh, kt, kd]) => `<a role="menuitem" href="${kh}"><b>${kt}</b><small>${kd}</small></a>`).join("")}</span></span>`
        : `<a href="${h}"${cur(h)}>${t}</a>`).join("");
      const flat = LINKS.map(([h, t, kids]) => kids ? `<span class="subhead">${t}</span>` + kids.map(([kh, kt]) => `<a class="sublink" href="${kh}">${kt}</a>`).join("") : `<a href="${h}"${cur(h)}>${t}</a>`).join("");
      n.innerHTML = links + (n.dataset.hglinks || "") + `<button class="hgmenu" aria-expanded="false" aria-label="Menu">Menu</button><div class="hgdrop">${flat}</div>`;
      n.querySelectorAll(".dd>button").forEach(b => b.addEventListener("click", e => { e.stopPropagation(); const d = b.parentNode, o = d.classList.toggle("open"); b.setAttribute("aria-expanded", o); }));
      n.querySelectorAll(".dd-menu a").forEach(a => a.addEventListener("click", () => a.closest(".dd").classList.remove("open")));
      document.addEventListener("click", () => n.querySelectorAll(".dd.open").forEach(d => { d.classList.remove("open"); d.firstChild.setAttribute("aria-expanded", "false"); }));
      document.addEventListener("keydown", e => { if (e.key === "Escape") n.querySelectorAll(".dd.open").forEach(d => d.classList.remove("open")); });
      const mb = n.querySelector(".hgmenu"); mb.addEventListener("click", e => { e.stopPropagation(); const o = n.classList.toggle("open"); mb.setAttribute("aria-expanded", o); });
      document.addEventListener("click", () => { n.classList.remove("open"); mb.setAttribute("aria-expanded", "false"); }); });
    document.querySelectorAll("[data-hgfoot]:not([data-done])").forEach(f => { f.dataset.done = 1; f.className = "hgfoot"; const mail = window.HG_CONFIG?.contactEmail || "";
      f.innerHTML = (here === "newsletter.html" ? "" : `<section class="hgnews" aria-label="Newsletter"><div><h3>First look at new pieces.</h3><p>New designs, one-of-a-kind boards before they reach the Shop, and what's on the bench. About once a month.</p></div><div data-hgsub="footer"></div></section>`)
        + `<div class="brand"><b><img src="img/logo-mark.svg" alt="">Handgrain</b><p>Custom pieces carved from salvaged American hardwood. Handmade in the USA.</p>
        <ul><li>One price, all in</li><li>Ships in as little as 7 days</li><li>Solid, untreated wood</li><li>Lifetime guarantee</li></ul></div>`
        + FOOT.map(([h, links]) => `<div><h4>${h}</h4><nav aria-label="${h}">${links.map(([u, t]) => `<a href="${u}">${t}</a>`).join("")}</nav></div>`).join("")
        + `<div class="base"><span class="aj">© ${new Date().getFullYear()} Handgrain by <a href="https://jackartisan.com" target="_blank" rel="noopener"><img src="img/artisan-jack.png" alt="" width="16" height="16">Artisan Jack</a></span><span class="lg"><a href="privacy.html">Privacy</a><a href="terms.html">Terms</a><a href="admin.html" rel="nofollow">Admin</a></span>${mail ? `<a class="mail" href="mailto:${mail}">${mail}</a>` : ""}</div>`; });
  }
  /* ---------- newsletter signup: any [data-hgsub="where"] becomes the form (goes to the mail worker) ---------- */
  const mailApi = () => (window.HG_CONFIG && HG_CONFIG.mailApi) || "";
  HG.post = async (path, body) => { const r = await fetch(mailApi() + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }), j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || "That didn't go through. Try again in a minute."); return j; };
  const CHECK = '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  function signups() {
    document.querySelectorAll("[data-hgsub]:not([data-done])").forEach(el => { el.dataset.done = 1; const id = "hgs" + Math.random().toString(36).slice(2, 7);
      el.innerHTML = `<form class="hgsub" novalidate><div class="r"><label for="${id}" style="position:absolute;left:-9999px">Email</label><input id="${id}" type="email" name="email" placeholder="you@example.com" autocomplete="email" required><button type="submit">Sign me up</button></div><input class="hp" type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true"><small role="status">No spam. Unsubscribe in one tap. <a href="privacy.html">Privacy</a></small></form>`;
      const f = el.firstChild, note = f.querySelector("small"), say = t => { note.textContent = t; note.className = "bad"; };
      f.addEventListener("submit", async e => { e.preventDefault(); const em = f.email.value.trim(), b = f.querySelector("button");
        if (!/^\S+@\S+\.\S{2,}$/.test(em)) { say("That email doesn't look right."); f.email.focus(); return; }
        b.disabled = true; b.textContent = "One sec…";
        try { await HG.post("/subscribe", { email: em, website: f.website.value, source: el.dataset.hgsub + " · " + here });
          el.innerHTML = `<div class="hgsub ok" role="status"><i>${CHECK}</i><span><b>Almost there.</b>We're sending a note to ${em.replace(/[&<>"]/g, "")}. Tap the button in it to confirm.</span></div>`; HG.track?.("newsletter_signup", { page: here }); }
        catch (x) { b.disabled = false; b.textContent = "Sign me up"; say(x.message === "Failed to fetch" ? "Couldn't reach us. Check your connection and try again." : x.message); } }); });
  }
  /* ---------- sections fade in as you scroll (one observer for every page) ---------- */
  function reveals() { const els = document.querySelectorAll(".reveal:not(.in)"); if (!("IntersectionObserver" in window)) return els.forEach(e => e.classList.add("in"));
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { threshold: 0, rootMargin: "0px 0px -6% 0px" }); els.forEach(e => io.observe(e)); }
  /* ---------- no single word left alone on a last line, in any browser ---------- */
  function widows() { document.querySelectorAll("h1,h2,h3,p,li,figcaption,summary").forEach(e => { const t = e.lastChild; if (!t || t.nodeType !== 3 || e.textContent.length < 24) return; const v = t.nodeValue.replace(/\s+$/, ""), k = v.lastIndexOf(" "); if (k > 6 && v.length - k <= 12) t.nodeValue = v.slice(0, k) + "\u00a0" + v.slice(k + 1); }); }
  const boot = () => { chrome(); signups(); reveals(); widows(); };
  chrome(); signups(); document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", boot) : boot(); HG.signups = signups;

  /* ---------- gallery viewer: any [data-gallery] container; click a photo to open ---------- */
  const vcss = document.createElement("style");
  vcss.textContent = `
  [data-gallery] img,[data-gallery] figure{cursor:zoom-in}[data-gallery] figcaption{pointer-events:none}
  .hgv{position:fixed;inset:0;z-index:10000;display:grid;grid-template-rows:auto 1fr auto;color:#f6f1e9;font:400 15px/1.45 Inter,system-ui,sans-serif;visibility:hidden}
  .hgv.on{visibility:visible}
  .hgv-bg{position:absolute;inset:0;background:rgba(18,13,9,.94);backdrop-filter:blur(14px) saturate(1.2);-webkit-backdrop-filter:blur(14px) saturate(1.2);opacity:0;transition:opacity .45s cubic-bezier(.2,.8,.2,1)}
  .hgv.on .hgv-bg{opacity:1}
  .hgv-top{position:relative;display:flex;justify-content:space-between;align-items:center;padding:18px 22px;opacity:0;transform:translateY(-8px);transition:.4s .1s}
  .hgv.on .hgv-top,.hgv.on .hgv-foot{opacity:1;transform:none}
  .hgv-count{font:500 13px Inter,sans-serif;letter-spacing:.14em;color:#c8bba8}
  .hgv-btn{width:46px;height:46px;border-radius:50%;border:1px solid rgba(246,241,233,.22);background:rgba(246,241,233,.06);color:#f6f1e9;display:grid;place-items:center;cursor:pointer;transition:background .2s,border-color .2s,transform .2s}
  .hgv-btn:hover{background:rgba(246,241,233,.16);border-color:rgba(246,241,233,.5)}
  .hgv-btn:focus-visible{outline:2px solid #c89b6a;outline-offset:3px}
  .hgv-btn svg{width:18px;height:18px;stroke:currentColor;stroke-width:1.8;fill:none}
  .hgv-stage{position:relative;overflow:hidden;touch-action:none}
  .hgv-img{position:absolute;left:50%;top:50%;max-width:min(92vw,1400px);max-height:calc(100% - 24px);border-radius:14px;box-shadow:0 40px 90px -30px rgba(0,0,0,.8);transform:translate(-50%,-50%);transition:transform .55s cubic-bezier(.2,.8,.2,1),opacity .35s;user-select:none;-webkit-user-drag:none;cursor:zoom-in;will-change:transform}
  .hgv-img.zoomed{cursor:grab;transition:transform .35s cubic-bezier(.2,.8,.2,1)}
  .hgv-img.drag{transition:none;cursor:grabbing}
  .hgv-nav{position:absolute;top:50%;transform:translateY(-50%);z-index:2}
  .hgv-prev{left:22px}.hgv-next{right:22px}
  .hgv-nav:hover{transform:translateY(-50%) scale(1.06)}
  .hgv-foot{position:relative;padding:14px 22px 22px;display:grid;gap:14px;justify-items:center;opacity:0;transform:translateY(8px);transition:.4s .12s}
  .hgv-cap{font:500 20px/1.3 Fraunces,Georgia,serif;text-align:center;min-height:1.3em;max-width:46rem}
  .hgv-cap small{display:block;font:400 13px Inter,sans-serif;color:#c8bba8;margin-top:4px}
  .hgv-strip{display:flex;gap:8px;max-width:100%;overflow-x:auto;padding:4px;scrollbar-width:none}.hgv-strip::-webkit-scrollbar{display:none}
  .hgv-strip button{flex:none;width:64px;height:48px;padding:0;border-radius:8px;overflow:hidden;border:2px solid transparent;opacity:.45;cursor:pointer;background:#2b241d;transition:opacity .2s,border-color .2s,transform .2s}
  .hgv-strip button:hover{opacity:.85}.hgv-strip button.on{opacity:1;border-color:#c89b6a;transform:translateY(-2px)}
  .hgv-strip img{width:100%;height:100%;object-fit:cover;display:block}
  .hgv-hint{transition:opacity .8s;position:absolute;bottom:8px;left:50%;transform:translateX(-50%);font-size:12px;color:#a89a87;opacity:.8;pointer-events:none}
  @media(max-width:700px){.hgv-nav{display:none}.hgv-img{max-width:94vw}.hgv-cap{font-size:17px}.hgv-strip button{width:52px;height:40px}}
  @media(prefers-reduced-motion:reduce){.hgv *,.hgv-bg{transition:none!important}}`;
  document.head.appendChild(vcss);
  const ICON = { x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>', l: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>', r: '<svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>' };
  let V = null;
  function buildViewer() {
    const el = document.createElement("div"); el.className = "hgv"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", "Photo viewer");
    el.innerHTML = `<div class="hgv-bg"></div><div class="hgv-top"><span class="hgv-count" aria-live="polite"></span><button class="hgv-btn hgv-x" aria-label="Close">${ICON.x}</button></div>
      <div class="hgv-stage"><button class="hgv-btn hgv-nav hgv-prev" aria-label="Previous photo">${ICON.l}</button><img class="hgv-img" alt=""><button class="hgv-btn hgv-nav hgv-next" aria-label="Next photo">${ICON.r}</button><span class="hgv-hint">${matchMedia("(hover:none)").matches ? "Swipe to browse · tap to zoom" : "Click to zoom · ← → to browse"}</span></div>
      <div class="hgv-foot"><div class="hgv-cap"></div><div class="hgv-strip" role="tablist"></div></div>`;
    document.body.appendChild(el);
    const q = c => el.querySelector(c);
    V = { el, img: q(".hgv-img"), cap: q(".hgv-cap"), count: q(".hgv-count"), strip: q(".hgv-strip"), stage: q(".hgv-stage"), items: [], i: 0, z: 1, tx: 0, ty: 0, from: null, last: null };
    q(".hgv-x").onclick = closeViewer; q(".hgv-prev").onclick = () => go(V.i - 1); q(".hgv-next").onclick = () => go(V.i + 1);
    q(".hgv-bg").onclick = closeViewer;
    V.stage.addEventListener("click", e => { if (e.target === V.stage) closeViewer(); });
    V.strip.addEventListener("click", e => { const b = e.target.closest("button"); if (b) go(+b.dataset.i); });
    // zoom: click toggles 2.2x toward the pointer; drag to pan; swipe to browse when not zoomed
    let down = null, moved = false;
    V.img.addEventListener("pointerdown", e => { down = { x: e.clientX, y: e.clientY, tx: V.tx, ty: V.ty }; moved = false; V.img.setPointerCapture(e.pointerId); if (V.z > 1) V.img.classList.add("drag"); });
    V.img.addEventListener("pointermove", e => { if (!down) return; const dx = e.clientX - down.x, dy = e.clientY - down.y; if (Math.abs(dx) + Math.abs(dy) > 6) moved = true;
      if (V.z > 1) { V.tx = down.tx + dx; V.ty = down.ty + dy; apply(); } else if (moved) { V.img.classList.add("drag"); V.img.style.transform = `translate(calc(-50% + ${dx}px),-50%)`; V.img.style.opacity = String(1 - Math.min(.5, Math.abs(dx) / 600)); } });
    V.img.addEventListener("pointerup", e => { V.img.classList.remove("drag"); const dx = e.clientX - (down ? down.x : e.clientX); const was = down; down = null;
      if (!moved) { if (V.z > 1) { V.z = 1; V.tx = V.ty = 0; V.img.classList.remove("zoomed"); } else { const r = V.img.getBoundingClientRect(); V.z = 2.2; V.tx = (r.left + r.width / 2 - e.clientX) * 1.2; V.ty = (r.top + r.height / 2 - e.clientY) * 1.2; V.img.classList.add("zoomed"); } apply(); return; }
      if (V.z === 1 && was) { V.img.style.opacity = ""; if (dx < -70) go(V.i + 1); else if (dx > 70) go(V.i - 1); else apply(); } });
    V.img.addEventListener("wheel", e => { if (!V.el.classList.contains("on")) return; e.preventDefault(); V.z = Math.max(1, Math.min(4, V.z * (e.deltaY < 0 ? 1.15 : 1 / 1.15))); if (V.z === 1) V.tx = V.ty = 0; V.img.classList.toggle("zoomed", V.z > 1); apply(); }, { passive: false });
    document.addEventListener("keydown", e => { if (!V.el.classList.contains("on")) return;
      if (e.key === "Escape") closeViewer(); else if (e.key === "ArrowRight") go(V.i + 1); else if (e.key === "ArrowLeft") go(V.i - 1);
      else if (e.key === "Tab") { const f = [...V.el.querySelectorAll("button")].filter(b => b.offsetParent); const k = f.indexOf(document.activeElement); if (e.shiftKey && k <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && k === f.length - 1) { e.preventDefault(); f[0].focus(); } } });
  }
  function apply() { V.img.style.transform = `translate(calc(-50% + ${V.tx}px),calc(-50% + ${V.ty}px)) scale(${V.z})`; }
  function capOf(it) { return `${it.title ? escH(it.title) : ""}${it.sub ? `<small>${escH(it.sub)}</small>` : ""}`; }
  const escH = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  function go(i, instant) {
    const n = V.items.length; if (!n) return; V.i = (i + n) % n; const it = V.items[V.i];
    V.z = 1; V.tx = V.ty = 0; V.img.classList.remove("zoomed");
    const swap = () => { V.img.src = it.src; V.img.alt = it.title || ""; V.cap.innerHTML = capOf(it); V.count.textContent = `${String(V.i + 1).padStart(2, "0")} / ${String(n).padStart(2, "0")}`;
      [...V.strip.children].forEach((b, k) => { b.classList.toggle("on", k === V.i); b.setAttribute("aria-selected", k === V.i); }); V.strip.children[V.i]?.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
      V.img.style.opacity = "1"; apply(); [1, -1].forEach(d => { const nb = V.items[(V.i + d + n) % n]; if (nb) { const im = new Image(); im.src = nb.src; } }); };
    if (instant) swap(); else { V.img.style.opacity = "0"; setTimeout(swap, 160); }
  }
  function openViewer(items, i, fromEl) {
    if (!V) buildViewer();
    V.items = items; V.last = document.activeElement;
    V.strip.innerHTML = items.length > 1 ? items.map((it, k) => `<button role="tab" data-i="${k}" aria-label="Photo ${k + 1}"><img src="${it.src}" alt="" loading="lazy"></button>`).join("") : "";
    V.el.querySelectorAll(".hgv-nav").forEach(b => b.hidden = items.length < 2);
    go(i, true);
    // grow from the thumbnail
    const r = fromEl && fromEl.getBoundingClientRect();
    V.el.classList.add("on"); document.documentElement.style.overflow = "hidden";
    if (r && r.width) { V.img.style.transition = "none"; const done = () => { const t = V.img.getBoundingClientRect(); if (!t.width) return requestAnimationFrame(done);
        const s = r.width / t.width, dx = r.left + r.width / 2 - (t.left + t.width / 2), dy = r.top + r.height / 2 - (t.top + t.height / 2);
        V.img.style.transform = `translate(calc(-50% + ${dx}px),calc(-50% + ${dy}px)) scale(${s})`; V.img.getBoundingClientRect(); V.img.style.transition = ""; requestAnimationFrame(apply); };
      V.img.complete ? done() : V.img.addEventListener("load", done, { once: true }); }
    setTimeout(() => V.el.querySelector(".hgv-x").focus(), 50); const hint = V.el.querySelector(".hgv-hint"); hint.style.opacity = ".8"; clearTimeout(V.ht); V.ht = setTimeout(() => hint.style.opacity = "0", 2600);
  }
  function closeViewer() { if (!V) return; V.el.classList.remove("on"); document.documentElement.style.overflow = ""; if (V.last && V.last.focus) V.last.focus({ preventScroll: true }); }
  HG.openViewer = openViewer;

  /* ---------- analytics (config.js → analytics). Admin, machine and local preview are never counted. ---------- */
  (function analytics() {
    const A = (window.HG_CONFIG && HG_CONFIG.analytics) || {}, page = location.pathname.split("/").pop() || "index.html";
    const skip = /^(admin|sender|shop)\.html$/.test(page) || /^(localhost|127\.|\[::1\])/.test(location.hostname) || localStorage.getItem("hg_noanalytics") === "1";
    HG.track = (name, params = {}) => { try { if (window.gtag && !skip) gtag("event", name, params); } catch {} };
    if (skip) return;
    if (A.cfBeacon) { const s = document.createElement("script"); s.defer = true; s.src = "https://static.cloudflareinsights.com/beacon.min.js"; s.setAttribute("data-cf-beacon", JSON.stringify({ token: A.cfBeacon })); document.head.appendChild(s); }
    if (A.ga4) { const s = document.createElement("script"); s.async = true; s.src = "https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(A.ga4); document.head.appendChild(s);
      window.dataLayer = window.dataLayer || []; window.gtag = function () { dataLayer.push(arguments); }; gtag("js", new Date()); gtag("config", A.ga4, { anonymize_ip: true }); }
  })();

  /* ---------- woods out of stock (config.js woodsOut): grey out in every builder ---------- */
  const OUT_TIP = "Out for now. We only use trees that have already come down, so each wood comes and goes as we find them. We'll have more soon.";
  const WOOD_SEL = ".woods button, #woods button, #oWood button, #lightW button, #darkW button, .swatches button[data-k='wood'], [data-field='wood'] button";
  function markWoods() {
    const out = (window.HG_CONFIG && HG_CONFIG.woodsOut) || []; if (!out.length) return;
    document.querySelectorAll(WOOD_SEL).forEach(b => { const id = b.dataset.k === "wood" ? b.dataset.v : (b.dataset.v || b.dataset.k); const o = out.includes(id);
      if (o === b.classList.contains("wout")) return; b.classList.toggle("wout", o);
      if (o) { b.setAttribute("aria-disabled", "true"); b.dataset.tip = OUT_TIP; if (!b.querySelector(".woutb")) b.insertAdjacentHTML("beforeend", '<span class="woutb">Out for now</span>'); } });
  }
  { const st = document.createElement("style"); st.textContent = `.wout{position:relative;opacity:.55;filter:grayscale(.6);cursor:help!important}.wout i,.wout img{filter:grayscale(.5)}
    .woutb{position:absolute;left:50%;top:6px;transform:translateX(-50%);background:#2b241d;color:#f6f1e9;font:600 9.5px/1 Inter,sans-serif;letter-spacing:.04em;padding:3px 6px;border-radius:999px;white-space:nowrap;pointer-events:none}`; document.head.appendChild(st); }
  document.addEventListener("click", e => { const b = e.target.closest?.(".wout"); if (!b) return; e.preventDefault(); e.stopImmediatePropagation();
    const t = document.createElement("div"); t.textContent = OUT_TIP; t.style.cssText = "position:fixed;left:50%;bottom:24px;transform:translateX(-50%);max-width:min(92vw,440px);background:#2b241d;color:#f6f1e9;padding:12px 16px;border-radius:14px;z-index:10002;font:14px/1.45 Inter,sans-serif;box-shadow:0 18px 40px -16px rgba(0,0,0,.5)";
    document.body.appendChild(t); setTimeout(() => t.remove(), 4200); }, true);
  const mo = new MutationObserver(() => { clearTimeout(mo.t); mo.t = setTimeout(markWoods, 30); });
  const startMO = () => { markWoods(); mo.observe(document.body, { childList: true, subtree: true }); };
  document.body ? startMO() : document.addEventListener("DOMContentLoaded", startMO);
  HG.woodOut = id => ((window.HG_CONFIG && HG_CONFIG.woodsOut) || []).includes(id);

  /* ---------- 21+ gate: one tap, remembered for 30 days (rolling trays + gear) ---------- */
  const is21 = () => { try { return Date.now() - (+localStorage.getItem("hg_21") || 0) < 30 * 864e5; } catch { return false; } };
  function ageGate() {
    if (is21()) return;
    const css = document.createElement("style");
    css.textContent = `.hgage{position:fixed;inset:0;z-index:10001;display:grid;place-items:center;padding:20px;background:rgba(24,17,11,.55);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);animation:hgaIn .35s ease both}
    @keyframes hgaIn{from{opacity:0}to{opacity:1}}.hgage>div{background:#fbf8f3;border-radius:22px;max-width:400px;width:100%;padding:30px 26px 24px;text-align:center;box-shadow:0 40px 80px -30px rgba(0,0,0,.6);font:15px/1.5 Inter,system-ui,sans-serif;color:#2b241d}
    .hgage img{height:42px;width:auto;margin-bottom:10px}.hgage h2{font:600 26px/1.15 Fraunces,Georgia,serif;margin:0 0 8px}.hgage p{color:#7a6d5f;margin:0 0 20px;font-size:14px}
    .hgage button{display:block;width:100%;border:0;border-radius:999px;padding:14px;font:inherit;font-weight:700;cursor:pointer;margin-top:8px}.hgage .y{background:#2b241d;color:#f6f1e9}.hgage .n{background:none;color:#7a6d5f;font-weight:500}`;
    document.head.appendChild(css);
    const el = document.createElement("div"); el.className = "hgage"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true");
    el.innerHTML = `<div><img src="img/logo-mark.svg" alt=""><h2>Are you 21 or older?</h2><p>Rolling trays and the gear we stock in them are for adults 21+.</p><button class="y">Yes, I'm 21+</button><button class="n">No, take me to the boards</button></div>`;
    document.body.appendChild(el); document.documentElement.style.overflow = "hidden"; el.querySelector(".y").focus();
    el.querySelector(".y").onclick = () => { try { localStorage.setItem("hg_21", Date.now()); } catch {} el.remove(); document.documentElement.style.overflow = ""; };
    el.querySelector(".n").onclick = () => { location.href = "index.html#boards"; };
  }
  HG.is21 = is21; HG.ageGate = ageGate;
  if (document.body?.dataset.age21 !== undefined) ageGate(); else document.addEventListener("DOMContentLoaded", () => { if (document.body.dataset.age21 !== undefined) ageGate(); });

  document.addEventListener("click", e => {
    if (e.target.closest?.(".hgv")) return; const tile = e.target.closest?.("[data-gallery] figure, [data-gallery] img"); const img = tile && (tile.tagName === "IMG" ? tile : tile.querySelector("img")); if (!img) return;
    const box = img.closest("[data-gallery]"), imgs = [...box.querySelectorAll("img")].filter(x => x.offsetParent !== null || box.classList.contains("all"));
    const list = imgs.length ? imgs : [img];
    e.preventDefault(); e.stopPropagation();
    openViewer(list.map(x => { const fig = x.closest("figure"); return { src: x.dataset.full || x.currentSrc || x.src, title: x.dataset.title || fig?.querySelector("figcaption")?.textContent || x.alt || "", sub: x.dataset.sub || box.dataset.gallerySub || "" }; }), Math.max(0, list.indexOf(img)), img);
  }, true);
  // helper for building a small "?" dot in template strings
  HG.tip = (text, img) => `<i class="tipdot" tabindex="0" data-tip="${String(text).replace(/"/g, "&quot;")}"${img ? ` data-tip-img="${img}"` : ""} aria-label="More info">?</i>`;
})();
