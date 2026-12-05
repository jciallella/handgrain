// Business settings — edit prices, woods and keys here.
window.HG_CONFIG = {
  brand: "Handgrain",
  siteUrl: "https://handgrain.co",          // swap once the domain is bought
  api: "",               // "/api" once deployed on Cloudflare Pages (see DEPLOY.md); empty = demo mode
  contactEmail: "hello@handgrain.co",
  // Prices live in pricing.mjs (shared with the checkout server).
  sizeIn:   { s: [10, 7], m: [14, 10], l: [18, 12] },
  thick:    { "0.5": { n: '1/2"', mm: 12.7 }, "0.75": { n: '3/4"', mm: 19.05 }, "0.875": { n: '7/8"', mm: 22.225 } },
  woods: [
    { id: "maple",  name: "Maple",  add: 0,  base: "#e3c79f", dark: "#c9a676" },
    { id: "cherry", name: "Cherry", add: 10, base: "#b9714a", dark: "#94522f" },
    { id: "walnut", name: "Walnut", add: 20, base: "#6b4632", dark: "#4a2e1f" },
    { id: "oak",    name: "White Oak", add: 10, base: "#cfae7f", dark: "#a8865a" },
    { id: "ash",    name: "Ash",    add: 5,  base: "#ddc49a", dark: "#b89d70" },
    { id: "padauk", name: "Padauk", add: 30, base: "#b2482c", dark: "#86301a" }
  ]
};
