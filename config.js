// Business settings — edit prices, woods and keys here.
window.HG_CONFIG = {
  brand: "Handgrain",
  siteUrl: "https://handgrain.co",          // swap once the domain is bought
  stripePaymentLink: "",                    // paste a Stripe Payment Link / Checkout URL
  base:     { tray: 45, charcuterie: 55, game: 65 },
  upcharge: { tray: 30, charcuterie: 35, game: 45 }, // "Designed" vs "Simple"
  sizeAdd:  { s: 0, m: 20, l: 45 },
  sizeIn:   { s: [10, 7], m: [14, 10], l: [18, 12] },
  extras:   { pocket: 8, magnet: 20, groove: 6, handles: 10 },
  textAdd: 10,
  woods: [
    { id: "maple",  name: "Maple",  add: 0,  base: "#e3c79f", dark: "#c9a676" },
    { id: "cherry", name: "Cherry", add: 10, base: "#b9714a", dark: "#94522f" },
    { id: "walnut", name: "Walnut", add: 20, base: "#6b4632", dark: "#4a2e1f" },
    { id: "oak",    name: "White Oak", add: 10, base: "#cfae7f", dark: "#a8865a" },
    { id: "ash",    name: "Ash",    add: 5,  base: "#ddc49a", dark: "#b89d70" },
    { id: "padauk", name: "Padauk", add: 30, base: "#b2482c", dark: "#86301a" }
  ],
  // Topo Map boards (topo.html)
  topo: {
    base: 95, paintAdd: 40,                 // price = base + sizeAdd + wood add (+ paintAdd if hand-painted)
    reliefIn: 0.5, baseIn: 0.25,            // carve depth over a solid base -> 0.75" stock
    layers: 8, smooth: 1, detail: 250,      // stepped-style layer count, terrain smoothing, preview grid
    start: { center: [37.742, -119.575], zoom: 11.5 },   // where the map opens (Yosemite Valley)
    // Free public servers: fine for testing. Swap for a paid/self-hosted provider before real traffic.
    streetTiles: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    contourTiles: "https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png",
    geocoder: "https://nominatim.openstreetmap.org/search?format=json&limit=1&q=",
    elevationTiles: "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"
  }
};
