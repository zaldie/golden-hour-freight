// lagoon.js — Sunspire Bay, the whole stage of Golden Hour
// Freight. One job: the geography — an analytic heightfield (open
// water, a city shore in the south, three out-islands, a northern
// headland), the five freight docks, the city grid, the ships and
// the ring course. Everything else asks this file where the
// ground is and what it is made of.

export const WORLD_HALF = 7000;
export const WATER_Y = 0;

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const sstep = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const bump = (x, z, cx, cz, r, h) => {
  const d2 = ((x - cx) * (x - cx) + (z - cz) * (z - cz)) / (r * r);
  return d2 >= 4 ? 0 : h * Math.exp(-d2 * 1.6);
};

export function terrainHeight(x, z) {
  let h = -6;
  // The southern shore: seabed shelves up to the city plateau,
  // then the hills climb behind the town.
  h += sstep(900, 1750, z) * 20;
  h += sstep(2900, 5200, z) * 260 * (0.7 + 0.3 * Math.sin(x * 0.0006 + 1.7));
  // The northern headland, where the shipyard sits.
  h += sstep(-3600, -4400, z) * 90 * (0.6 + 0.4 * Math.cos(x * 0.0004));
  // Out-islands and the lighthouse rock.
  h += bump(x, z, -2900, -600, 780, 66);   // Cannery Isle
  h += bump(x, z, 2700, -1500, 700, 48);   // Resort Isle
  h += bump(x, z, -1500, -3150, 300, 30);  // Lighthouse Rock
  h += bump(x, z, 900, -2100, 380, 14);    // Gull Sandbar (awash)
  // Harbour dredge: keep the home basin deep and flat.
  const basin = clamp01(Math.exp(-((x * x) / 160000 + ((z - 900) * (z - 900)) / 360000)) * 1.4);
  return h * (1 - basin) + (-6) * basin;
}

// What the surface is, for colour: sea, sand, quay, grass, rock.
export function surfaceKind(x, z, h) {
  if (h < 0.4) return "sea";
  if (h < 2.6) return "sand";
  if (z > 1700 && z < 3000 && Math.abs(x) < 1650 && h < 30) return "quay";
  if (h > 95) return "rock";
  return "grass";
}

// The five freight docks: a name, a colour of its own, and the
// water point a seaplane must settle into, slow and straight.
export const DOCKS = [
  { id: "home", name: "Port Sunspire", x: 0, z: 1150, heading: Math.PI, color: [1, 0.62, 0.2], home: true },
  { id: "cannery", name: "Cannery Dock", x: -1830, z: 50, heading: 2.2, color: [0.35, 0.8, 1] },
  { id: "resort", name: "Resort Dock", x: 1880, z: -695, heading: -0.8, color: [0.45, 1, 0.6] },
  { id: "lighthouse", name: "Lighthouse Dock", x: -1230, z: -2880, heading: 2.6, color: [1, 0.45, 0.5] },
  { id: "shipyard", name: "Shipyard Dock", x: 300, z: -3380, heading: 0.1, color: [0.75, 0.6, 1] },
];
export const dockById = (id) => DOCKS.find((d) => d.id === id);

// The city: a deterministic grid of towers on the plateau, with
// two avenues left open. Rendered by render.js; the harbour cranes
// stand on the quay at its northern edge.
export const CITY_BLOCKS = (() => {
  const blocks = [];
  let k = 0;
  for (let gx = -14; gx <= 14; gx++) {
    for (let gz = 0; gz < 10; gz++) {
      if (Math.abs(gx) < 1 || gz === 4) continue; // avenues
      const x = gx * 108 + ((k * 37) % 17) - 8;
      const z = 1820 + gz * 118 + ((k * 53) % 15) - 7;
      const centre = 1 - Math.min(1, Math.hypot(gx / 15, gz / 11));
      const hgt = 16 + ((k * 71) % 30) + centre * 46;
      blocks.push({ x, z, w: 62 + ((k * 29) % 22), d: 66 + ((k * 41) % 20), h: hgt, shade: 0.8 + ((k * 19) % 10) * 0.045, warm: ((k * 13) % 10) * 0.01 });
      k++;
    }
  }
  return blocks;
})();

// Anchored ships and the evening ferry's crossing.
export const SHIPS = [
  { x: -950, z: -350, heading: 0.7, len: 120 },
  { x: 1450, z: -750, heading: -0.4, len: 150 },
  { x: -420, z: -1980, heading: 1.9, len: 95 },
  { x: 1980, z: 250, heading: 2.8, len: 110 },
];
export const FERRY = { ax: -1750, az: 620, bx: 1750, bz: 420, speed: 7 };

// The harbour channel: buoys marching north from the home dock.
export const BUOYS = (() => {
  const out = [];
  for (let i = 0; i < 9; i++) out.push({ x: (i % 2 === 0 ? -70 : 70), z: 800 - i * 330, color: i % 2 === 0 ? [1, 0.3, 0.25] : [0.3, 1, 0.5] });
  return out;
})();

// The ring course for the Ring Run: six gates over the bay.
export const RINGS = [
  { x: 0, y: 65, z: 250, heading: 0 },
  { x: -780, y: 85, z: -520, heading: -0.7 },
  { x: -350, y: 60, z: -1450, heading: 0.4 },
  { x: 720, y: 95, z: -1750, heading: 1.1 },
  { x: 1350, y: 70, z: -950, heading: 2.2 },
  { x: 620, y: 55, z: -120, heading: 2.9 },
];
