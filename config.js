// Business settings — edit prices, woods and keys here.
window.HG_CONFIG = {
  brand: "Handgrain",
  siteUrl: "https://handgrain.com",
  api: "",               // "/api" once deployed on Cloudflare Pages (see DEPLOY.md); empty = demo mode
  stripePk: "",          // Stripe publishable key (pk_test_… / pk_live_…). With api set, checkout opens inline on the page.
  contactEmail: "hello@handgrain.com",
  mailApi: "https://handgrain-mail.jackartisan.workers.dev",   // newsletter signups, contact + return messages (worker/mail.js, a free Cloudflare Worker)
  // Analytics: paste the ID(s) and they load on every page. Leave empty to turn off.
  //   cfBeacon: Cloudflare Web Analytics token (free, no cookies, no banner needed)
  //   ga4:      Google Analytics 4 measurement ID, like "G-XXXXXXX" (adds funnel events: design started, checkout, purchase)
  analytics: { cfBeacon: "6efb0eacb20d4f459b42a760f902417d", ga4: "" },
  // Prices live in pricing.mjs (shared with the checkout server).
  sizeIn:   { s: [10, 7], m: [14, 10], l: [18, 12] },
  thick:    { "0.5": { n: '1/2"', mm: 12.7 }, "0.75": { n: '3/4"', mm: 19.05 }, "0.875": { n: '7/8"', mm: 22.225 } },
  rendersNote: true,      // shows "preview renders" under the photo galleries; set false once they're real shop photos
  // Woods we're out of right now (ids from the list below). Builders grey them out with a note. We only use trees that already came down, so stock comes and goes.
  woodsOut: [],
  woods: [
    { id: "maple",   name: "Hard maple",    base: "#e4cfa4", dark: "#c9a676", img: "maple" },
    { id: "oak",     name: "White oak",     base: "#cfae7f", dark: "#a8865a", img: "oak" },
    { id: "cherry",  name: "Cherry",        base: "#b9714a", dark: "#94522f", img: "cherry" },
    { id: "walnut",  name: "Black walnut",  base: "#6b4632", dark: "#4a2e1f", img: "walnut" },
    { id: "spalted", name: "Spalted maple", base: "#e3d6bd", dark: "#2e2a26", img: "spalted" },
    { id: "purple",  name: "Purpleheart",   base: "#7b3e6c", dark: "#4f1f45", img: "purpleheart" },
    { id: "shedua",  name: "Shedua",        base: "#a06a3a", dark: "#6b4220", img: "shedua" },
    { id: "burl",    name: "Burl",          base: "#c58f50", dark: "#7a4a1e", img: "burl", premium: true }
  ]
};
