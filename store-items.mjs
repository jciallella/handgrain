// Ready-to-ship store: pieces already made and on the shelf. Shared by store.html and the server (it re-prices from here).
// Edit freely: price (USD), stock (how many on hand), photos (files in img/store/, first one is the cover; any aspect, 4:5 looks best).
// Photos marked as renders are placeholders: shoot the real piece and drop it in with the same file name.
export const STORE_CATS = [
  ["all", "Everything"], ["boards", "Boards"], ["trays", "Rolling trays"], ["games", "Games & pieces"], ["small", "Pens & small goods"]
];
export const STORE = [
  // boards
  { id: "walnut-charcuterie-18", cat: "boards", name: "Walnut charcuterie board", wood: "Black walnut", size: '18 × 10 × 3/4"', price: 140, stock: 1,
    photos: ["walnut-charcuterie-18.jpg", "walnut-charcuterie-18-b.jpg", "walnut-charcuterie-18-c.jpg"], blurb: "A long, dark slab with a carved handle. Big enough for a real spread, handsome enough to leave out." },
  { id: "cherry-paddle-board", cat: "boards", name: "Cherry paddle board", wood: "Cherry", size: '16 × 8 × 3/4"', price: 90, stock: 2,
    photos: ["cherry-paddle-board.jpg", "cherry-paddle-board-b.jpg", "cherry-paddle-board-c.jpg"], blurb: "A serving paddle for cheese, bread and everything in between. Cherry deepens to a rich red-brown with every year." },
  { id: "cherry-cutting-board", cat: "boards", name: "Cherry cutting board", wood: "Cherry", size: '14 × 10 × 3/4"', price: 100, stock: 1,
    photos: ["cherry-cutting-board.jpg", "cherry-cutting-board-b.jpg", "cherry-cutting-board-c.jpg"], blurb: "One solid slab with an eased edge. The everyday board that outlives everything else in the kitchen." },
  // trays
  { id: "tray-walnut-signature", cat: "trays", name: "Walnut rolling tray · Signature", wood: "Black walnut", size: '16 × 10"', price: 170, stock: 1,
    photos: ["tray-walnut-signature.jpg", "tray-walnut-signature-b.jpg", "tray-walnut-signature-c.jpg"], blurb: "Paper slots, a card dock, pockets for your gear and a big rolling floor, all in dark walnut." },
  { id: "tray-burl-signature", cat: "trays", name: "Burl rolling tray · Signature", wood: "Burl", size: '16 × 10"', price: 200, stock: 1,
    photos: ["tray-burl-signature.jpg", "tray-burl-signature-b.jpg", "tray-burl-signature-c.jpg"], blurb: "Swirling burl with a rolling station and a deep pocket. One of one." },
  { id: "tray-purpleheart-12", cat: "trays", name: "Purpleheart rolling tray", wood: "Purpleheart", size: '12 × 8"', price: 150, stock: 1,
    photos: ["tray-purpleheart-12.jpg", "tray-purpleheart-12-b.jpg", "tray-purpleheart-12-c.jpg"], blurb: "Deep violet that keeps darkening with the light. A conversation piece on any table." },
  { id: "tray-walnut-essential", cat: "trays", name: "Walnut rolling tray · Essential", wood: "Black walnut", size: '11 × 7"', price: 110, stock: 2,
    photos: ["tray-walnut-essential.jpg", "tray-walnut-essential-b.jpg", "tray-walnut-essential-c.jpg"], blurb: "The clean, simple one: a smooth rolling floor and two pockets. Walnut never goes out of style." },
  { id: "tray-spalted-14", cat: "trays", name: "Spalted maple rolling tray", wood: "Spalted maple", size: '14 × 9"', price: 140, stock: 1,
    photos: ["tray-spalted-14.jpg", "tray-spalted-14-b.jpg", "tray-spalted-14-c.jpg"], blurb: "Figured grain traced with dark lines. Completely unique." },
  { id: "tray-oak-12", cat: "trays", name: "White oak rolling tray", wood: "White oak", size: '12 × 8"', price: 120, stock: 2,
    photos: ["tray-oak-12.jpg", "tray-oak-12-b.jpg", "tray-oak-12-c.jpg"], blurb: "Light, honey-colored oak with soft pockets. Bright and easy on any table." },
  { id: "tray-shedua-13", cat: "trays", name: "Shedua rolling tray", wood: "Shedua", size: '13 × 8"', price: 130, stock: 1,
    photos: ["tray-shedua-13.jpg", "tray-shedua-13-b.jpg", "tray-shedua-13-c.jpg"], blurb: "Golden-brown with a ribbon figure that shifts as you turn it in the light." },
  // games & pieces
  { id: "cribbage-walnut", cat: "games", name: "Walnut cribbage board", wood: "Black walnut", size: '14 × 4"', price: 120, stock: 1,
    photos: ["cribbage-walnut.jpg", "cribbage-walnut-b.jpg", "cribbage-walnut-c.jpg"], blurb: "Classic 3-track board with a peg trough underneath. Comes with six stainless pegs." },
  { id: "chess-set-maple-walnut", cat: "games", name: "Chess board & pieces", wood: "Maple & walnut", size: '18 × 18"', price: 290, stock: 1,
    photos: ["chess-set-maple-walnut.jpg", "chess-set-maple-walnut-b.jpg", "chess-set-maple-walnut-c.jpg"], blurb: "A full set: the board and all 32 pieces, cut from maple and walnut and finished by hand." },
  { id: "backgammon-oak", cat: "games", name: "Backgammon board", wood: "White oak", size: '20 × 16"', price: 180, stock: 1,
    photos: ["backgammon-oak.jpg", "backgammon-oak-b.jpg", "backgammon-oak-c.jpg"], blurb: "Carved points, a center bar and stores at each end. Checkers and dice not included." },
  { id: "meeples-six-woods", cat: "games", name: "Meeple set · six woods", wood: "Maple, walnut, cherry, oak, purpleheart, shedua", size: "48 meeples (8 of each)", price: 60, stock: 4,
    photos: ["meeples-six-woods.jpg", "meeples-six-woods-b.jpg", "meeples-six-woods-c.jpg"], blurb: "Upgrade game night. Six natural wood colors, no paint, cut from 3/8\" stock and sanded smooth." },
  { id: "hex-dice-tray", cat: "games", name: "Hex dice tray", wood: "Black walnut", size: '9" across', price: 70, stock: 3,
    photos: ["hex-dice-tray.jpg", "hex-dice-tray-b.jpg", "hex-dice-tray-c.jpg"], blurb: "A deep hexagon with a soft floor so dice roll quiet and stay on the table." },
  // pens & small goods
  { id: "pen-walnut", cat: "small", name: "Hand-turned pen · walnut", wood: "Black walnut", size: "Twist pen, stainless hardware", price: 45, stock: 5,
    photos: ["pen-walnut.jpg", "pen-walnut-b.jpg", "pen-walnut-c.jpg"], blurb: "Turned by hand from a walnut offcut, finished glass-smooth. Writes like it means it." },
  { id: "pen-burl", cat: "small", name: "Hand-turned pen · burl", wood: "Burl", size: "Twist pen, stainless hardware", price: 60, stock: 3,
    photos: ["pen-burl.jpg", "pen-burl-b.jpg", "pen-burl-c.jpg"], blurb: "Every inch of burl is different. This one is yours alone." },
  { id: "pen-purpleheart", cat: "small", name: "Hand-turned pen · purpleheart", wood: "Purpleheart", size: "Twist pen, stainless hardware", price: 50, stock: 3,
    photos: ["pen-purpleheart.jpg", "pen-purpleheart-b.jpg", "pen-purpleheart-c.jpg"], blurb: "A violet pen that turns heads at every signing." },
  { id: "coasters-mixed-4", cat: "small", name: "Coaster set of four", wood: "Mixed woods", size: '4" rounds', price: 40, stock: 6,
    photos: ["coasters-mixed-4.jpg", "coasters-mixed-4-b.jpg", "coasters-mixed-4-c.jpg"], blurb: "Four woods, four colors, one set. Oiled and waxed so rings wipe right off." },
  { id: "stash-box-walnut", cat: "small", name: "Stash box · stainless-lined", wood: "Black walnut", size: '3.5" square, holds about 7 g', price: 70, stock: 3,
    photos: ["stash-box-walnut.jpg", "stash-box-walnut-b.jpg", "stash-box-walnut-c.jpg"], blurb: "A walnut box with a removable stainless cup inside, so what you store only touches steel. The lid snaps shut on hidden magnets." },
  { id: "grinder-walnut-cap", cat: "small", name: "Grinder · walnut cap", wood: "Black walnut & stainless", size: '2.2" 4-piece', price: 60, stock: 3,
    photos: ["grinder-walnut-cap.jpg", "grinder-walnut-cap-b.jpg", "grinder-walnut-cap-c.jpg"], blurb: "A stainless 4-piece grinder wearing a cap we cut from walnut. Steel does the work, wood does the looking good." },
  { id: "scraper-card", cat: "small", name: "Stainless scraper card", wood: "Stainless steel", size: "Credit-card size", price: 15, stock: 20,
    photos: ["scraper-card.jpg", "scraper-card-b.jpg", "scraper-card-c.jpg"], blurb: "Brushed stainless with the Handgrain mark. The tool every tray owner reaches for." },
  { id: "sweep-brush", cat: "small", name: "Handgrain Sweep · pocket brush", wood: "Walnut & nylon", size: 'About 4" long', price: 10, stock: 40,
    photos: ["sweep-brush.jpg", "sweep-brush-use.jpg", "sweep-brush-c.jpg"], blurb: "A tiny brush for the corners of your tray, game board or flight. Firm bristles on one end, a walnut scraper on the other. One comes free with every carved piece; this is a spare." },
  { id: "sweep-brush-3", cat: "small", name: "Handgrain Sweep · 3 pack", wood: "Walnut & nylon", size: '3 × about 4"', price: 25, stock: 15,
    photos: ["sweep-brush-3.jpg", "sweep-brush-3-c.jpg", "sweep-brush-use.jpg"], blurb: "One for the tray, one for the game shelf, one for the junk drawer. Stocking stuffer done." }
];
export const storeItem = id => STORE.find(p => p.id === id) || null;
// server and client agree: [{id, qty}] → priced lines, or an error
export function quoteStore(items) {
  if (!Array.isArray(items) || !items.length || items.length > 30) return { error: "Your bag is empty." };
  const lines = [];
  for (const it of items) {
    const p = storeItem(String(it?.id || "")), q = Math.floor(+it?.qty || 0);
    if (!p) return { error: "One of those pieces isn't in the store anymore." };
    if (q < 1 || q > p.stock) return { error: `Only ${p.stock} of ${p.name} left.` };
    lines.push({ id: p.id, name: p.name, wood: p.wood, qty: q, price: p.price });
  }
  return { lines, total: +lines.reduce((a, l) => a + l.price * l.qty, 0).toFixed(2) };
}
