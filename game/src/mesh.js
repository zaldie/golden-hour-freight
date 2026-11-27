// mesh.js — geometry built by hand for Golden Hour Freight.
// One job: boxes, hulls, wings, cylinders and rings as interleaved
// arrays (position, normal, colour, specular) the renderer uploads.
// Flat-shaded: each face owns its vertices and its true normal.

export class Builder {
  constructor() {
    this.p = []; this.n = []; this.c = []; this.s = []; this.i = [];
  }
  v(x, y, z, col, spec) {
    this.p.push(x, y, z); this.n.push(0, 1, 0);
    this.c.push(col[0], col[1], col[2]); this.s.push(spec);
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
  quad(p1, p2, p3, p4, col, spec = 0.05) {
    const a = this.v(...p1, col, spec), b = this.v(...p2, col, spec);
    const c = this.v(...p3, col, spec), d = this.v(...p4, col, spec);
    this.tri(a, b, c); this.tri(a, c, d);
  }
  box(cx, cy, cz, w, h, d, col, spec = 0.05, rotY = 0) {
    const hw = w / 2, hh = h / 2, hd = d / 2;
    const cs = Math.cos(rotY), sn = Math.sin(rotY);
    const P = (x, y, z) => [cx + x * cs - z * sn, cy + y, cz + x * sn + z * cs];
    const t = [P(-hw, -hh, -hd), P(hw, -hh, -hd), P(hw, -hh, hd), P(-hw, -hh, hd)];
    const b = [P(-hw, hh, -hd), P(hw, hh, -hd), P(hw, hh, hd), P(-hw, hh, hd)];
    this.quad(t[3], t[2], b[2], b[3], col, spec);
    this.quad(t[1], t[0], b[0], b[1], col, spec);
    this.quad(t[2], t[1], b[1], b[2], col, spec);
    this.quad(t[0], t[3], b[3], b[0], col, spec);
    this.quad(b[0], b[1], b[2], b[3], col, spec);
    this.quad(t[0], t[2], t[3], t[1], col, spec);
  }
  lathe(profile, segs, col, spec = 0.1) {
    for (let j = 0; j < profile.length - 1; j++) {
      const [z0, r0] = profile[j], [z1, r1] = profile[j + 1];
      for (let i = 0; i < segs; i++) {
        const a0 = (i / segs) * Math.PI * 2, a1 = ((i + 1) / segs) * Math.PI * 2;
        const p = (a, z, r) => [Math.cos(a) * r, Math.sin(a) * r, z];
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
  build() {
    return {
      positions: new Float32Array(this.p), normals: new Float32Array(this.n),
      colors: new Float32Array(this.c), specs: new Float32Array(this.s),
      indices: new Uint32Array(this.i),
    };
  }
}

// The bay floor as one heightfield, coloured by surface kind.
export function groundGeometry(heightAt, colorAt, half, segments) {
  const vs = segments + 1, step = (half * 2) / segments;
  const positions = new Float32Array(vs * vs * 3), normals = new Float32Array(vs * vs * 3);
  const colors = new Float32Array(vs * vs * 3), specs = new Float32Array(vs * vs);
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
  return { positions, normals, colors, specs, indices };
}
