// runs.js — the harbour board of Golden Hour Freight. One
// job: the six jobs on offer — where the freight starts, where
// it is signed for, how much it weighs, and what a clean run
// pays. Pure data; main.js works the board.

export const RUNS = [
  {
    id: "first", title: "First Freight", sub: "Port Sunspire → Cannery Dock · 400 kg",
    from: "home", stops: ["cannery"], cargoKg: 400, par: 300, star2: 620, star3: 780,
    brief: ["Crates of smoked fish for the cannery, 400 kg.",
      "Cast off from Port Sunspire, cross the bay west,",
      "and settle on the water at Cannery Dock — slow, straight, gentle."],
  },
  {
    id: "resort", title: "The Resort Run", sub: "Port Sunspire → Resort Dock · 650 kg",
    from: "home", stops: ["resort"], cargoKg: 650, par: 330, star2: 640, star3: 800,
    brief: ["Linen, wine and a grand piano's worth of luggage, 650 kg.",
      "Resort Dock lies east, under the hill. She climbs",
      "slower with this load — give her water and patience."],
  },
  {
    id: "longlight", title: "The Long Light", sub: "Lighthouse → Shipyard · 500 kg, two drops",
    from: "home", stops: ["lighthouse", "shipyard"], cargoKg: 500, par: 520, star2: 900, star3: 1150,
    brief: ["Lamp oil for the lighthouse, then charts for the yard.",
      "Two drops in the far north of the bay, against the light.",
      "Mind the Gull Sandbar on the way back down."],
  },
  {
    id: "heavy", title: "Heavy Metal", sub: "Shipyard → Port Sunspire · 850 kg",
    from: "shipyard", stops: ["home"], cargoKg: 850, par: 430, star2: 660, star3: 820,
    brief: ["A rebuilt engine block, 850 kg — near her limit.",
      "You start at the Shipyard Dock. Long takeoff run,",
      "shallow climb, and a very gentle arrival, please."],
  },
  {
    id: "rings", title: "The Ring Run", sub: "Six gates over the bay · then home",
    from: "home", stops: ["home"], cargoKg: 0, par: 380, star2: 700, star3: 900, rings: true,
    brief: ["The harbourmaster's evening inspection: fly all six",
      "golden gates in order, then land back at Port Sunspire.",
      "Each gate pays 60. Style is optional; the gates are not."],
  },
  {
    id: "free", title: "Free Freight", sub: "No manifest · the bay is yours",
    from: "home", stops: [], cargoKg: 0, par: 0, star2: 1e9, star3: 1e9,
    brief: ["No freight, no clock. Take her up and watch",
      "the light change over Sunspire Bay."],
  },
];
