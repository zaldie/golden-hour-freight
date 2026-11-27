// plane.js — the aircraft of Golden Hour Freight: a heavy
// high-wing twin-float freighter in cream and harbour red.
// One job: her geometry, built to the smooth standard — a lathed
// fuselage with a painted canvas skin, an airfoil wing, tube
// struts, torpedo floats and a glasshouse bubble. Her frame:
// -Z forward (the renderer's basis convention), origin at the
// waterline between the floats.

import { Builder } from "./mesh.js";

export const PLANE_LIGHTS = [
  { off: [-7.55, 2.42, -2.15], color: [1, 0.25, 0.2], size: 3.4 },  // port wingtip
  { off: [7.55, 2.42, -2.15], color: [0.3, 1, 0.45], size: 3.4 },   // starboard wingtip
  { off: [0, 3.0, 6.95], color: [1, 1, 1], size: 2.6 },             // tail
  { off: [0, 1.85, 0.9], color: [1, 0.75, 0.3], size: 3 },          // spine beacon
];

// The fin: an outline in the (z, y) plane, extruded across x in
// three layers — thin at the faces, full at the middle — so its
// edges read rounded instead of slab-cut.
function finS(b, outline, halfThick, col, spec) {
  const layers = [[-halfThick, 0.82], [0, 1], [halfThick, 0.82]];
  const rows = layers.map(([x, s]) => {
    const cy = outline.reduce((a, p) => a + p[1], 0) / outline.length;
    return outline.map(([z, y]) => b.v(x, cy + (y - cy) * s, z, col, spec, [0, 0]));
  });
  const M = outline.length;
  for (let l = 0; l < rows.length - 1; l++) {
    for (let k = 0; k < M; k++) {
      const a = rows[l][k], bq = rows[l][(k + 1) % M], c = rows[l + 1][(k + 1) % M], d = rows[l + 1][k];
      b.i.push(a, bq, c, a, c, d);
    }
  }
  for (const [row, flip] of [[rows[0], true], [rows[rows.length - 1], false]]) {
    const cen = b.v(row === rows[0] ? -halfThick : halfThick, 1.9, 6.0, col, spec, [0, 0]);
    for (let k = 0; k < M; k++) {
      if (flip) b.i.push(cen, row[(k + 1) % M], row[k]);
      else b.i.push(cen, row[k], row[(k + 1) % M]);
    }
  }
}

export function buildPlaneGeometries() {
  const skin = new Builder(true);   // the textured fuselage
  const body = new Builder(true);   // everything else smooth
  const glass = new Builder(true);
  const prop = new Builder();       // flat is fine for a spinning prop
  const cream = [0.93, 0.86, 0.73], red = [0.74, 0.21, 0.13], dark = [0.2, 0.19, 0.18];
  const floatC = [0.88, 0.82, 0.7];

  // Fuselage: one lathe, nose to tail, 32 sections around.
  skin.latheS(
    [[-6.3, 0.03], [-6.15, 0.34], [-5.7, 0.62], [-5.0, 0.86], [-4.0, 1.03], [-2.6, 1.13],
     [-1.0, 1.17], [0.8, 1.15], [2.4, 1.05], [3.8, 0.88], [5.2, 0.62], [6.3, 0.34], [6.85, 0.1], [7.0, 0.02]],
    32, [1, 1, 1], 0.5, { cy: 0.55 });
  // The engine cowl, a proud red band lathed over the nose.
  body.latheS(
    [[-6.32, 0.04], [-6.1, 0.38], [-5.65, 0.67], [-5.0, 0.9], [-4.85, 0.9]],
    32, red, 0.55, { cy: 0.55 });
  // The spinner.
  body.latheS(
    [[-7.18, 0.02], [-6.98, 0.2], [-6.62, 0.35], [-6.36, 0.3]],
    24, [0.45, 0.12, 0.09], 0.6, { cy: 0.55 });
  // Cargo pod slung between the floats.
  body.latheS(
    [[-1.9, 0.05], [-1.6, 0.42], [-0.4, 0.55], [1.2, 0.52], [2.2, 0.3], [2.5, 0.04]],
    24, [0.55, 0.42, 0.3], 0.25, { cy: -0.62, squashX: 1.25 });

  // The wing: one airfoil loft, port tip to starboard tip, with
  // dihedral built into the stations.
  body.wingS([
    { x: -7.7, y: 2.38, z: -3.12, chord: 1.95, thick: 0.2 },
    { x: -7.45, y: 2.35, z: -3.14, chord: 2.02, thick: 0.23 },
    { x: -4.5, y: 2.2, z: -3.24, chord: 2.28, thick: 0.3 },
    { x: -1.2, y: 2.05, z: -3.33, chord: 2.48, thick: 0.35 },
    { x: 1.2, y: 2.05, z: -3.33, chord: 2.48, thick: 0.35 },
    { x: 4.5, y: 2.2, z: -3.24, chord: 2.28, thick: 0.3 },
    { x: 7.45, y: 2.35, z: -3.14, chord: 2.02, thick: 0.23 },
    { x: 7.7, y: 2.38, z: -3.12, chord: 1.95, thick: 0.2 },
  ], cream, 0.45);
  // Tailplane and fin, in harbour red.
  body.wingS([
    { x: -2.6, y: 0.95, z: 5.55, chord: 1.35, thick: 0.13 },
    { x: 0, y: 0.98, z: 5.5, chord: 1.45, thick: 0.15 },
    { x: 2.6, y: 0.95, z: 5.55, chord: 1.35, thick: 0.13 },
  ], red, 0.4);
  finS(body,
    [[4.9, 0.9], [5.15, 1.9], [5.6, 2.75], [6.15, 3.08], [6.9, 3.0], [7.08, 1.9], [7.05, 1.05], [6.2, 0.82], [5.4, 0.8]],
    0.1, red, 0.4);

  // Twin floats: squashed lathes with a step in the profile.
  for (const s of [-1, 1]) {
    body.latheS(
      [[-4.7, 0.03], [-4.45, 0.24], [-3.8, 0.36], [-2.2, 0.4], [-0.2, 0.4], [0.9, 0.33], [1.1, 0.38], [2.6, 0.34], [3.3, 0.18], [3.55, 0.03]],
      24, floatC, 0.4, { cx: s * 1.05, cy: -1.02, squashX: 0.62 });
    // Float struts and wing struts, swept tubes.
    body.tubeS([[s * 0.55, 0.1, -1.6], [s * 0.85, -0.5, -1.5], [s * 1.05, -0.78, -1.4]], 0.09, 10, dark, 0.3);
    body.tubeS([[s * 0.55, 0.1, 1.4], [s * 0.85, -0.5, 1.3], [s * 1.05, -0.78, 1.2]], 0.09, 10, dark, 0.3);
    body.tubeS([[s * 3.1, 1.92, -1.9], [s * 2.2, 0.9, -1.7], [s * 1.12, -0.62, -1.5]], 0.08, 10, dark, 0.3);
    body.tubeS([[s * 1.05, -0.85, -2.6], [s * 1.05, -0.95, 0], [s * 1.05, -0.85, 2.6]], 0.06, 8, dark, 0.3); // spreader run
  }

  // Glasshouse: a lathed bubble sunk into the fuselage spine.
  glass.latheS(
    [[-3.15, 0.04], [-2.95, 0.48], [-2.3, 0.7], [-1.4, 0.77], [-0.5, 0.64], [0.05, 0.28], [0.18, 0.03]],
    24, [0.55, 0.78, 0.9], 0.9, { cy: 1.42, squashX: 0.8 });

  // The prop: a translucent disc, its rim ring, two blade streaks.
  prop.lathe([[-7.0, 0.14], [-7.0, 1.48]], 28, [0.9, 0.88, 0.84], 0, 0, 0.55);
  prop.ring(1.52, 0.05, 24, [0.92, 0.9, 0.86], 0, 0, 0.55, -7.0);
  prop.box(0, 0.55, -6.98, 0.28, 2.9, 0.04, [0.2, 0.18, 0.16], 0);
  return { skin: skin.build(), body: body.build(), glass: glass.build(), prop: prop.build() };
}
