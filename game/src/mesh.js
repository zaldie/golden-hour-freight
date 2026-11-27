// mesh.js — geometry built by hand for Golden Hour Freight.
// One job: turn shapes into interleaved arrays (position, normal,
// colour, specular, uv) the renderer uploads. Two families live
// here: flat primitives (boxes, cones, rings — each face owns its
// vertices and its true normal) and smooth primitives (lathe,
// tube, cylinder, airfoil wing — shared vertices whose normals
// are averaged at build time, so curved bodies shade like real
// painted metal instead of cut gemstones).

export class Builder {
  constructor(smooth = false) {
    this.p = []; this.n = []; this.c = []; this.s = []; this.u = []; this.i = [];
    this.smooth = smooth;
  }
  v(x, y, z, col, spec, uv) {
    this.p.push(x, y, z); this.n.push(0, 1, 0);
    this.c.push(col[0], col[1], col[2]); this.s.push(spec);
    this.u.push(uv ? uv[0] : 0, uv ? uv[1] : 0);
    return this.p.length / 3 - 1;
  }
  tri(a, b, c) {
    const P = this.p;
    const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2];
    const vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz); if (l < 1e-9) return;
    nx /= l; ny /= l; nz /= l;
    for (const k of [a, b, c]) { this.n[k * 3] = nx; this.n[k * 3 + 1] = ny; this.n[k * 3 + 2] = nz; }
    this.i.push(a, b, c);
  }
  quad(p1, p2, p3, p4, col, spec = 0.05, uvs) {
    const U = uvs || [[0, 0], [1, 0], [1, 1], [0, 1]];
    const a = this.v(...p1, col, spec, U[0]), b = this.v(...p2, col, spec, U[1]);
    const c = this.v(...p3, col, spec, U[2]), d = this.v(...p4, col, spec, U[3]);
    this.tri(a, b, c); this.tri(a, c, d);
  }
  box(cx, cy, cz, w, h, d, col, spec = 0.05, rotY = 0) {
    const hw = w / 2, hh = h / 2, hd = d / 2;
    const cs = Math.cos(rotY), sn = Math.sin(rotY);
    const P = (x, y, z) => [cx + x * cs - z * sn, cy + y, cz + x * sn + z * cs];
    const t = [P(-hw, -hh, -hd), P(hw, -hh, -hd), P(hw, -hh, hd), P(-hw, -hh, hd)];
    const b = [P(-hw, hh, -hd), P(hw, hh, -hd), P(hw, hh, hd), P(-hw, hh, hd)];
    // Side faces take the full texture; the roof and floor sample
    // a small dark patch in its corner so rooftops stay rooftops.
    const roof = [[0.02, 0.02], [0.1, 0.02], [0.1, 0.1], [0.02, 0.1]];
    this.quad(t[3], t[2], b[2], b[3], col, spec);
    this.quad(t[1], t[0], b[0], b[1], col, spec);
    this.quad(t[2], t[1], b[1], b[2], col, spec);
    this.quad(t[0], t[3], b[3], b[0], col, spec);
    this.quad(b[0], b[1], b[2], b[3], col, spec, roof);
    this.quad(t[0], t[2], t[3], t[1], col, spec, roof);
  }
  lathe(profile, segs, col, spec = 0.1, cx = 0, cy = 0) {
    for (let j = 0; j < profile.length - 1; j++) {
      const [z0, r0] = profile[j], [z1, r1] = profile[j + 1];
      for (let i = 0; i < segs; i++) {
        const a0 = (i / segs) * Math.PI * 2, a1 = ((i + 1) / segs) * Math.PI * 2;
        const p = (a, z, r) => [cx + Math.cos(a) * r, cy + Math.sin(a) * r, z];
        this.quad(p(a0, z0, r0), p(a1, z0, r0), p(a1, z1, r1), p(a0, z1, r1), col, spec);
      }
    }
  }
  wing(x0, x1, y, zL0, zL1, c0, c1, th, col, spec = 0.1) {
    const t = th / 2;
    const top = [[x0, y + t, zL0], [x1, y + t, zL1], [x1, y + t, zL1 + c1], [x0, y + t, zL0 + c0]];
    const bot = [[x0, y - t, zL0], [x1, y - t, zL1], [x1, y - t, zL1 + c1], [x0, y - t, zL0 + c0]];
    this.quad(top[0], top[1], top[2], top[3], col, spec);
    this.quad(bot[3], bot[2], bot[1], bot[0], col, spec);
    this.quad(bot[0], bot[1], top[1], top[0], col, spec);
    this.quad(bot[2], bot[3], top[3], top[2], col, spec);
    this.quad(bot[1], bot[2], top[2], top[1], col, spec);
  }
  cylinder(cx, cy, cz, r, h, segs, col, spec = 0.05) {
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2, a1 = ((i + 1) / segs) * Math.PI * 2;
      const p = (a, y) => [cx + Math.cos(a) * r, y, cz + Math.sin(a) * r];
      this.quad(p(a0, cy - h / 2), p(a1, cy - h / 2), p(a1, cy + h / 2), p(a0, cy + h / 2), col, spec);
    }
  }
  // A pine: a tapered cone on a short trunk, apex up.
  cone(cx, cy, cz, r, h, segs, col, spec = 0.04) {
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2, a1 = ((i + 1) / segs) * Math.PI * 2;
      const p = (a, y, rr) => [cx + Math.cos(a) * rr, y, cz + Math.sin(a) * rr];
      this.quad(p(a0, cy - h / 2, r), p(a1, cy - h / 2, r), p(a1, cy + h / 2, r * 0.12), p(a0, cy + h / 2, r * 0.12), col, spec);
    }
  }
  // A floating course ring: a torus of quads facing every way,
  // in the XY plane, axis along Z, around an optional centre.
  ring(R, tube, segs, col, spec = 0.15, cx = 0, cy = 0, cz = 0) {
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2, a1 = ((i + 1) / segs) * Math.PI * 2;
      const P = (a, o) => [cx + Math.cos(a) * (R + o), cy + Math.sin(a) * (R + o), cz];
      this.quad(P(a0, -tube), P(a1, -tube), P(a1, tube), P(a0, tube), col, spec);
      const Q = (a, dz) => [cx + Math.cos(a) * R, cy + Math.sin(a) * R, cz + dz];
      this.quad(Q(a0, -tube), Q(a0, tube), Q(a1, tube), Q(a1, -tube), col, spec);
    }
  }

  // ---- Smooth family: shared vertices, averaged normals. ----

  // A body of revolution around the Z axis through (cx, cy):
  // profile is [z, radius] stations, nose first. squashX narrows
  // the section into an ellipse (floats, hulls). UV: u around the
  // section (0 at +X, 0.25 at the top, 0.5 at -X, 0.75 keel),
  // v along the profile from the first station to the last.
  latheS(profile, segs, col, spec = 0.2, o = {}) {
    const cx = o.cx || 0, cy = o.cy || 0, sq = o.squashX || 1;
    const rows = [];
    for (let j = 0; j < profile.length; j++) {
      const [z, r] = profile[j], row = [];
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        row.push(this.v(cx + Math.cos(a) * r * sq, cy + Math.sin(a) * r, z, col, spec, [i / segs, j / (profile.length - 1)]));
      }
      rows.push(row);
    }
    for (let j = 0; j < profile.length - 1; j++) for (let i = 0; i < segs; i++) {
      const a = rows[j][i], b = rows[j][i + 1], c = rows[j + 1][i + 1], d = rows[j + 1][i];
      this.i.push(a, b, c, a, c, d);
    }
  }
  // A smooth cylinder along Y at (cx, cz), open-ended (caps are
  // somebody else's problem — ends hide inside roofs and water).
  cylS(cx, cy, cz, r, h, segs, col, spec = 0.1) {
    const rows = [];
    for (const yy of [cy - h / 2, cy + h / 2]) {
      const row = [];
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        row.push(this.v(cx + Math.cos(a) * r, yy, cz + Math.sin(a) * r, col, spec, [i / segs, yy === cy - h / 2 ? 0 : 1]));
      }
      rows.push(row);
    }
    for (let i = 0; i < segs; i++) {
      const a = rows[0][i], b = rows[0][i + 1], c = rows[1][i + 1], d = rows[1][i];
      this.i.push(a, d, c, a, c, b);
    }
  }
  // A tube swept along a Catmull-Rom curve through pts (arrays of
  // [x, y, z]); closed loops wrap. Parallel-transported frames
  // keep the section from twisting along the way.
  tubeS(pts, radius, radial, col, spec = 0.15, closed = false, stepsPerSpan = 8) {
    const P = pts.map((p) => [...p]);
    if (closed) { P.push([...pts[0]], [...pts[1]]); P.unshift([...pts[pts.length - 1]]); }
    const curve = [];
    const spans = closed ? pts.length : pts.length - 1;
    for (let s = 0; s < spans; s++) {
      const p0 = P[Math.max(0, s - 1 + (closed ? 1 : 0))] || P[0];
      const p1 = P[s + (closed ? 1 : 0)], p2 = P[s + 1 + (closed ? 1 : 0)];
      const p3 = P[s + 2 + (closed ? 1 : 0)] || p2;
      for (let k = 0; k < stepsPerSpan; k++) {
        const t = k / stepsPerSpan, t2 = t * t, t3 = t2 * t;
        curve.push([0, 1, 2].map((ax) => 0.5 * ((2 * p1[ax]) + (-p0[ax] + p2[ax]) * t + (2 * p0[ax] - 5 * p1[ax] + 4 * p2[ax] - p3[ax]) * t2 + (-p0[ax] + 3 * p1[ax] - 3 * p2[ax] + p3[ax]) * t3)));
      }
    }
    curve.push(closed ? [...curve[0]] : [...P[P.length - 1]]);
    // Frames by parallel transport.
    let tan = [curve[1][0] - curve[0][0], curve[1][1] - curve[0][1], curve[1][2] - curve[0][2]];
    { const l = Math.hypot(...tan) || 1; tan = tan.map((v) => v / l); }
    let nor = Math.abs(tan[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    { const d = nor[0] * tan[0] + nor[1] * tan[1] + nor[2] * tan[2]; nor = nor.map((v, i) => v - d * tan[i]); const l = Math.hypot(...nor) || 1; nor = nor.map((v) => v / l); }
    const rows = [];
    for (let s = 0; s < curve.length; s++) {
      if (s > 0) {
        const q = curve[Math.min(s + 1, curve.length - 1)], pv = curve[s - 1];
        let t2v = [q[0] - pv[0], q[1] - pv[1], q[2] - pv[2]];
        const l = Math.hypot(...t2v) || 1; t2v = t2v.map((v) => v / l);
        const d = nor[0] * t2v[0] + nor[1] * t2v[1] + nor[2] * t2v[2];
        nor = nor.map((v, i) => v - d * t2v[i]);
        const nl = Math.hypot(...nor) || 1; nor = nor.map((v) => v / nl);
        tan = t2v;
      }
      const bin = [tan[1] * nor[2] - tan[2] * nor[1], tan[2] * nor[0] - tan[0] * nor[2], tan[0] * nor[1] - tan[1] * nor[0]];
      const row = [], C = curve[s];
      for (let i = 0; i <= radial; i++) {
        const a = (i / radial) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
        row.push(this.v(
          C[0] + radius * (ca * nor[0] + sa * bin[0]),
          C[1] + radius * (ca * nor[1] + sa * bin[1]),
          C[2] + radius * (ca * nor[2] + sa * bin[2]),
          col, spec, [i / radial, s / (curve.length - 1)]));
      }
      rows.push(row);
    }
    for (let s = 0; s < rows.length - 1; s++) for (let i = 0; i < radial; i++) {
      const a = rows[s][i], b = rows[s][i + 1], c = rows[s + 1][i + 1], d = rows[s + 1][i];
      this.i.push(a, b, c, a, c, d);
    }
  }
  // A wing with a real airfoil section, lofted through stations
  // [{x, y, z, chord, thick}] (z = leading edge, chord runs +z,
  // thick = max thickness in metres). The section is a NACA-style
  // teardrop: rounded nose, tapered tail, smooth all over, and
  // the tip station can shrink toward a rounded cap.
  wingS(stations, col, spec = 0.2) {
    const xu = [1, 0.92, 0.8, 0.65, 0.48, 0.3, 0.16, 0.05, 0];
    const yt = (t, T) => 5 * T * (0.2969 * Math.sqrt(t) - 0.126 * t - 0.3516 * t * t + 0.2843 * t * t * t - 0.1036 * t * t * t * t);
    const outline = [];
    for (const t of xu) outline.push([t, 1]);            // upper, tail -> nose
    for (const t of [0.05, 0.16, 0.3, 0.48, 0.65, 0.8, 0.92, 1]) outline.push([t, -1]); // lower, nose -> tail
    const rows = [];
    for (const st of stations) {
      const row = [];
      outline.forEach(([t, side], k) => {
        const y = side * yt(t, st.thick / st.chord) * st.chord;
        row.push(this.v(st.x, st.y + y, st.z + t * st.chord, col, spec, [t, k / outline.length]));
      });
      rows.push(row);
    }
    const M = outline.length;
    for (let s = 0; s < rows.length - 1; s++) for (let k = 0; k < M; k++) {
      const a = rows[s][k], b = rows[s][(k + 1) % M], c = rows[s + 1][(k + 1) % M], d = rows[s + 1][k];
      this.i.push(a, d, c, a, c, b);
    }
    // End caps: fans to each end station's centroid.
    const cap = (st, row, flip) => {
      const cen = this.v(st.x, st.y, st.z + st.chord * 0.45, col, spec, [0.45, 0.5]);
      for (let k = 0; k < M; k++) {
        if (flip) this.i.push(cen, row[(k + 1) % M], row[k]);
        else this.i.push(cen, row[k], row[(k + 1) % M]);
      }
    };
    cap(stations[0], rows[0], true);
    cap(stations[stations.length - 1], rows[rows.length - 1], false);
  }
  build() {
    if (this.smooth) {
      // Average the face normals into the shared vertices.
      const acc = new Float32Array(this.n.length);
      const P = this.p, I = this.i;
      for (let f = 0; f < I.length; f += 3) {
        const a = I[f], b = I[f + 1], c = I[f + 2];
        const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2];
        const vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2];
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        for (const k of [a, b, c]) { acc[k * 3] += nx; acc[k * 3 + 1] += ny; acc[k * 3 + 2] += nz; }
      }
      for (let k = 0; k < acc.length; k += 3) {
        const l = Math.hypot(acc[k], acc[k + 1], acc[k + 2]) || 1;
        this.n[k] = acc[k] / l; this.n[k + 1] = acc[k + 1] / l; this.n[k + 2] = acc[k + 2] / l;
      }
    }
    return {
      positions: new Float32Array(this.p), normals: new Float32Array(this.n),
      colors: new Float32Array(this.c), specs: new Float32Array(this.s),
      uvs: new Float32Array(this.u),
      indices: new Uint32Array(this.i),
    };
  }
}

// The bay floor as one heightfield, coloured by surface kind.
export function groundGeometry(heightAt, colorAt, half, segments) {
  const vs = segments + 1, step = (half * 2) / segments;
  const positions = new Float32Array(vs * vs * 3), normals = new Float32Array(vs * vs * 3);
  const colors = new Float32Array(vs * vs * 3), specs = new Float32Array(vs * vs);
  const uvs = new Float32Array(vs * vs * 2);
  for (let j = 0; j < vs; j++) {
    for (let i = 0; i < vs; i++) {
      const x = -half + i * step, z = -half + j * step, k = j * vs + i;
      const h = heightAt(x, z);
      positions[k * 3] = x; positions[k * 3 + 1] = h; positions[k * 3 + 2] = z;
      const dx = heightAt(x + step, z) - heightAt(x - step, z);
      const dz = heightAt(x, z + step) - heightAt(x, z - step);
      let nx = -dx / (2 * step), ny = 1, nz = -dz / (2 * step);
      const l = Math.hypot(nx, ny, nz);
      normals[k * 3] = nx / l; normals[k * 3 + 1] = ny / l; normals[k * 3 + 2] = nz / l;
      const c = colorAt(x, z, h);
      colors[k * 3] = c[0]; colors[k * 3 + 1] = c[1]; colors[k * 3 + 2] = c[2];
      specs[k] = c[3] ?? 0.04;
    }
  }
  const indices = new Uint32Array(segments * segments * 6);
  let q = 0;
  for (let j = 0; j < segments; j++) {
    for (let i = 0; i < segments; i++) {
      const a = j * vs + i, b = a + 1, c = a + vs, d = c + 1;
      indices[q++] = a; indices[q++] = c; indices[q++] = b;
      indices[q++] = b; indices[q++] = c; indices[q++] = d;
    }
  }
  return { positions, normals, colors, specs, uvs, indices };
}
