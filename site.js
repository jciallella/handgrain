// Handgrain shared bits, loaded on every page: order numbers, tooltips, the stamp on saved images.
(function () {
  const HG = (window.HGSite = window.HGSite || {});

  /* ---------- order numbers: HG-YYMMDD-XXXX (date you ordered + 4 letters/digits, no look-alikes) ---------- */
  const ABC = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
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
  const LINKS = [["tray.html", "Rolling Trays"], ["games.html", "Games"], ["topo.html", "Topo Maps"], ["store.html", "Store"], ["index.html#wood", "Our Wood"], ["track.html", "Track Order"]];
  const FOOT = [["store.html", "Store"], ["tray.html", "Rolling Trays"], ["games.html", "Games"], ["topo.html", "Topo Maps"], ["index.html#boards", "Charcuterie"], ["track.html", "Track Order"], ["returns.html", "Returns"], ["guarantee.html", "Lifetime Guarantee"], ["index.html#faq", "FAQ"], ["index.html#care", "Care"]];
  const fcss = document.createElement("style");
  fcss.textContent = `
  .hgfoot{display:flex;justify-content:space-between;align-items:flex-start;gap:2rem;flex-wrap:wrap;padding:2.2rem 5vw;border-top:1px solid #d9cdbb;color:#7a6d5f;font:400 14.5px/1.55 Inter,system-ui,sans-serif;background:#f6f1e9}
  .hgfoot b{font:600 1.15rem Fraunces,Georgia,serif;color:#2b241d;display:inline-flex;align-items:center;gap:.4rem}
  .hgfoot b img{height:1.3em;width:auto}
  .hgfoot nav{display:flex;gap:.5rem 1.4rem;flex-wrap:wrap;max-width:640px}
  .hgfoot a{color:inherit;text-decoration:none}.hgfoot a:hover{color:#2b241d;text-decoration:underline}
  .nav,.hgnav,.hgfoot{padding-left:max(5vw,calc((100vw - 1240px)/2))!important;padding-right:max(5vw,calc((100vw - 1240px)/2))!important}
  [data-hglinks] a.on{font-weight:600}
  .hgmenu{display:none;background:none;border:1.5px solid #2b241d;border-radius:999px;padding:.45rem .95rem;font:500 14px Inter,system-ui,sans-serif;color:#2b241d}
  @media(max-width:860px){
    [data-hglinks]{position:relative;gap:.6rem!important}
    [data-hglinks]>a{display:none!important}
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
    document.querySelectorAll("[data-hglinks]:not([data-done])").forEach(n => { n.dataset.done = 1; const links = LINKS.map(([h, t]) => `<a href="${h}"${h === here ? ' class="on" aria-current="page"' : ""}>${t}</a>`).join("");
      n.innerHTML = links + (n.dataset.hglinks || "") + `<button class="hgmenu" aria-expanded="false" aria-label="Menu">Menu</button><div class="hgdrop">${links}</div>`;
      const mb = n.querySelector(".hgmenu"); mb.addEventListener("click", e => { e.stopPropagation(); const o = n.classList.toggle("open"); mb.setAttribute("aria-expanded", o); });
      document.addEventListener("click", () => { n.classList.remove("open"); mb.setAttribute("aria-expanded", "false"); }); });
    document.querySelectorAll("[data-hgfoot]:not([data-done])").forEach(f => { f.dataset.done = 1; f.className = "hgfoot"; const mail = window.HG_CONFIG?.contactEmail || "";
      f.innerHTML = `<div><b><img src="img/logo-mark.svg" alt="">Handgrain</b><br><span>Handmade in the USA, one board at a time.</span></div><nav aria-label="Footer">${FOOT.map(([h, t]) => `<a href="${h}">${t}</a>`).join("")}${mail ? `<a href="mailto:${mail}">${mail}</a>` : ""}</nav>`; });
  }
  chrome(); document.addEventListener("DOMContentLoaded", chrome);
  // helper for building a small "?" dot in template strings
  HG.tip = (text, img) => `<i class="tipdot" tabindex="0" data-tip="${String(text).replace(/"/g, "&quot;")}"${img ? ` data-tip-img="${img}"` : ""} aria-label="More info">?</i>`;
})();
