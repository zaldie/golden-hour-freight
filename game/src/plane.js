// plane.js — the aircraft of Golden Hour Freight: a heavy
// high-wing twin-float freighter in cream and harbour red.
// One job: her geometry — three meshes (paint, glass, prop disc)
// built in her own frame: -Z forward (the renderer's basis
// convention), origin at the waterline between the floats, plus
// where her lamps sit.

import { Builder } from "./mesh.js";

export const PLANE_LIGHTS = [
  { off: [-7.6, 1.9, 0.4], color: [1, 0.25, 0.2], size: 3.4 },   // port wingtip
  { off: [7.6, 1.9, 0.4], color: [0.3, 1, 0.45], size: 3.4 },    // starboard wingtip
  { off: [0, 2.6, 6.4], color: [1, 1, 1], size: 2.6 },           // tail
  { off: [0, 3.6, -2.2], color: [1, 0.75, 0.3], size: 3 },       // cabin beacon
];

export function buildPlaneGeometries() {
  const body = new Builder(), glass = new Builder(), prop = new Builder();
  const cream = [0.92, 0.85, 0.72], red = [0.78, 0.22, 0.14], dark = [0.16, 0.15, 0.14];
  const floatC = [0.85, 0.8, 0.7];

  // Hull: a boat-bottomed fuselage, lathed nose-to-tail.
  body.lathe([[6.8, 0.05], [6.2, 0.55], [4.5, 0.95], [1, 1.15], [-2.5, 1.1], [-4.6, 0.8], [-5.6, 0.3], [-6.1, 0.05]], 10, cream, 0.22);
  body.box(0, 0.95, 0.6, 2.1, 0.9, 6.4, cream, 0.2);             // cabin shoulders
  body.box(0, 0.5, -5.1, 1.7, 0.5, 1.4, red, 0.2);               // engine cowl band
  body.box(0, 1.62, 6.5, 0.18, 1.5, 1.1, red, 0.15);             // tail fin
  body.box(-1.5, 0.42, 6.95, 3.0, 0.13, 1.25, red, 0.15);       // tailplane

  // The high wing, two panels, red tips.
  body.wing(-7.6, -0.2, 1.98, -3.32, -3.45, 2.42, 2.3, 0.17, cream, 0.2);
  body.wing(0.2, 7.6, 1.98, -3.57, -3.2, 2.42, 2.3, 0.17, cream, 0.2);
  body.box(-7.35, 1.98, -2.2, 0.55, 0.19, 2.3, red, 0.2);
  body.box(7.35, 1.98, -2.2, 0.55, 0.19, 2.3, red, 0.2);
  body.box(0, 1.75, -1.2, 2.3, 0.5, 2.4, cream, 0.2);            // centre cabane
  // Wing struts down to the floats.
  for (const s of [-1, 1]) {
    body.box(s * 2.9, 0.9, -1.15, 0.14, 2.2, 0.14, dark, 0.1);
    body.box(s * 1.05, -0.35, -0.9, 0.13, 1.6, 0.13, dark, 0.1);
    body.box(s * 1.05, -0.35, 1.6, 0.13, 1.6, 0.13, dark, 0.1);
  }
  // Twin floats with a step, on their struts.
  for (const s of [-1, 1]) {
    body.box(s * 1.05, -1.05, -0.4, 0.62, 0.55, 6.8, floatC, 0.25);
    body.box(s * 1.05, -0.82, -3.9, 0.5, 0.3, 1.6, floatC, 0.25); // float bows
    body.box(s * 1.05, -1.28, -0.2, 0.64, 0.14, 5.6, red, 0.2);   // float keels
  }
  // Cargo pod between the floats — she is a freighter.
  body.box(0, -0.55, 0.4, 1.5, 0.8, 3.4, [0.55, 0.42, 0.3], 0.12);

  // Glasshouse: a wide greenhouse canopy.
  glass.box(0, 1.5, -1.35, 1.7, 0.75, 2.1, [0.5, 0.75, 0.85], 0.65);
  glass.box(0, 1.42, 0.35, 1.75, 0.6, 1.1, [0.45, 0.7, 0.82], 0.6);

  // The prop: a faint arc ring at the nose plus two blade streaks.
  prop.ring(1.52, 0.05, 24, [0.92, 0.9, 0.86], 0, 0, 0.55, -6.05);
  prop.box(0, 0.55, -6.02, 0.28, 2.9, 0.04, [0.2, 0.18, 0.16], 0);
  return { body: body.build(), glass: glass.build(), prop: prop.build() };
}
