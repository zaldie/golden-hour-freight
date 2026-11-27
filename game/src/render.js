// render.js — the eyes of Golden Hour Freight. One job: draw
// Sunspire Bay at golden hour with hand-written WebGL — a low
// western sun, glitter on the water, a lit city grid, ships,
// cranes, piers and course rings — plus the seaplane, her spray
// on the step, and every lamp and buoy as a soft sprite.

import { Builder, groundGeometry } from "./mesh.js";
import { WORLD_HALF, terrainHeight, surfaceKind, DOCKS, CITY_BLOCKS, SHIPS, FERRY, BUOYS, RINGS } from "./lagoon.js";
import { buildPlaneGeometries, PLANE_LIGHTS } from "./plane.js";
import { clamp, lerp } from "./flight.js";

const LIT_VERT = `
attribute vec3 aPos; attribute vec3 aNormal; attribute vec3 aColor; attribute float aSpec;
uniform mat4 uMVP; uniform mat4 uModel;
varying vec3 vColor; varying vec3 vNormalW; varying vec3 vWorld; varying float vSpec;
void main() {
  vec4 w = uModel * vec4(aPos, 1.0);
  gl_Position = uMVP * vec4(aPos, 1.0);
  vWorld = w.xyz; vNormalW = mat3(uModel) * aNormal; vColor = aColor; vSpec = aSpec;
}`;
const LIT_FRAG = `
precision mediump float;
varying vec3 vColor; varying vec3 vNormalW; varying vec3 vWorld; varying float vSpec;
uniform vec3 uSunDir; uniform vec3 uSunColor; uniform vec3 uAmbient;
uniform vec3 uFogColor; uniform float uFogNear; uniform float uFogFar;
uniform vec3 uCamPos; uniform float uEmissive; uniform float uAlpha; uniform vec3 uTint;
void main() {
  vec3 n = normalize(vNormalW);
  if (!gl_FrontFacing) n = -n;
  float diff = clamp(dot(n, uSunDir) * 0.5 + 0.5, 0.0, 1.0);
  // Procedural grain from the world position, so no lit surface
  // — water, rock, rooftop or hull — ever renders flat.
  float det = 0.90 + 0.10 * sin(vWorld.x * 0.83 + sin(vWorld.z * 0.71) * 2.0) * sin(vWorld.z * 0.97 + sin(vWorld.x * 0.59) * 2.0)
    + 0.05 * sin(vWorld.x * 3.1 + vWorld.z * 2.7) * sin(vWorld.z * 3.4 - vWorld.x * 2.9);
  vec3 col = vColor * uTint * (uAmbient + uSunColor * diff) * det;
  vec3 vdir = normalize(uCamPos - vWorld);
  vec3 hv = normalize(vdir + uSunDir);
  col += uSunColor * pow(max(dot(n, hv), 0.0), 70.0) * vSpec * 1.6;
  col += vColor * uTint * uEmissive;
  float f = smoothstep(uFogNear, uFogFar, length(uCamPos - vWorld));
  col = mix(col, uFogColor, f);
  gl_FragColor = vec4(col, uAlpha);
}`;
const SKY_VERT = `
attribute vec2 aNDC; varying vec2 vNDC;
void main() { vNDC = aNDC; gl_Position = vec4(aNDC, 0.9999, 1.0); }`;
const SKY_FRAG = `
precision mediump float;
varying vec2 vNDC;
uniform vec3 uCamFwd; uniform vec3 uCamSide; uniform vec3 uCamUp; uniform float uAspect;
uniform vec3 uSunDir; uniform float uTime;
void main() {
  vec3 dir = normalize(uCamFwd + vNDC.x * uAspect * uCamSide + vNDC.y * uCamUp);
  float y = clamp(dir.y, -0.08, 1.0);
  vec3 zen = vec3(0.11, 0.15, 0.30);
  vec3 mid = vec3(0.52, 0.28, 0.22);
  vec3 hor = vec3(1.05, 0.55, 0.24);
  vec3 col = mix(hor, mid, smoothstep(0.0, 0.22, y));
  col = mix(col, zen, smoothstep(0.18, 0.65, y));
  float sd = dot(dir, uSunDir);
  col += vec3(1.0, 0.62, 0.3) * pow(max(sd, 0.0), 900.0) * 2.4;   // the sun itself
  col += vec3(1.0, 0.5, 0.22) * pow(max(sd, 0.0), 18.0) * 0.35;   // its glow
  col += vec3(0.9, 0.4, 0.2) * pow(max(sd, 0.0), 3.0) * 0.12;     // wide warmth
  // Flat-bottomed evening cloud streaks, lit from below.
  float band = sin(dir.y * 90.0 + sin(atan(dir.x, dir.z) * 3.0) * 1.4);
  float cl = smoothstep(0.93, 0.995, band) * smoothstep(0.03, 0.16, y) * (1.0 - smoothstep(0.3, 0.6, y));
  col = mix(col, vec3(0.98, 0.5, 0.3), cl * 0.2);
  col = mix(col, vec3(0.3, 0.2, 0.26), cl * 0.16 * smoothstep(0.1, 0.3, y));
  gl_FragColor = vec4(col, 1.0);
}`;
const SPR_VERT = `
attribute vec3 aPos; attribute vec2 aCorner; attribute vec2 aSize; attribute vec4 aColor;
uniform mat4 uVP; uniform vec3 uCamSide; uniform vec3 uCamUp;
varying vec2 vUv; varying vec4 vColor; varying float vFogF;
uniform vec3 uCamPos; uniform float uFogNear; uniform float uFogFar;
void main() {
  vec3 w = aPos + uCamSide * aCorner.x * aSize.x + uCamUp * aCorner.y * aSize.y;
  gl_Position = uVP * vec4(w, 1.0);
  vUv = aCorner + 0.5; vColor = aColor;
  vFogF = smoothstep(uFogNear, uFogFar, length(uCamPos - aPos));
}`;
const SPR_FRAG = `
precision mediump float;
varying vec2 vUv; varying vec4 vColor; varying float vFogF;
uniform sampler2D uTex; uniform vec3 uFogColor;
void main() {
  vec4 t = texture2D(uTex, vUv);
  vec3 c = mix(vColor.rgb, uFogColor, vFogF * 0.7);
  gl_FragColor = vec4(c, t.a * vColor.a);
}`;

const I4 = () => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
function mMul(a, b) {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
    o[c * 4 + r] = s;
  }
  return o;
}
function mPersp(fovDeg, aspect, near, far) {
  const f = 1 / Math.tan((fovDeg * Math.PI / 180) / 2), o = new Float32Array(16);
  o[0] = f / aspect; o[5] = f; o[10] = (far + near) / (near - far); o[11] = -1; o[14] = 2 * far * near / (near - far);
  return o;
}
function mView(eye, fwd, up) {
  const z = [-fwd[0], -fwd[1], -fwd[2]];
  let x = [up[1] * z[2] - up[2] * z[1], up[2] * z[0] - up[0] * z[2], up[0] * z[1] - up[1] * z[0]];
  const xl = Math.hypot(...x) || 1; x = x.map((v) => v / xl);
  const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
  const o = I4();
  o[0] = x[0]; o[4] = x[1]; o[8] = x[2];
  o[1] = y[0]; o[5] = y[1]; o[9] = y[2];
  o[2] = z[0]; o[6] = z[1]; o[10] = z[2];
  o[12] = -(x[0] * eye[0] + x[1] * eye[1] + x[2] * eye[2]);
  o[13] = -(y[0] * eye[0] + y[1] * eye[1] + y[2] * eye[2]);
  o[14] = -(z[0] * eye[0] + z[1] * eye[1] + z[2] * eye[2]);
  return { view: o, side: x, up: y };
}
// A model matrix for a -Z-forward object at a yaw: columns are
// its side, up and backward axes, then its position. Ships, the
// ferry and the course rings all face this way.
function mModel(px, py, pz, yaw) {
  const o = I4(), c = Math.cos(yaw), s = Math.sin(yaw);
  o[0] = c; o[2] = s;      // side
  o[8] = -s; o[10] = c;    // backward = -forward
  o[12] = px; o[13] = py; o[14] = pz;
  return o;
}

class Shader {
  constructor(gl, vs, fs) {
    const mk = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    this.prog = gl.createProgram();
    gl.attachShader(this.prog, mk(gl.VERTEX_SHADER, vs));
    gl.attachShader(this.prog, mk(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(this.prog);
    this.att = {}; this.uni = {};
  }
  loc(gl, name, table, get) {
    if (table[name] === undefined) table[name] = get(this.prog, name);
    return table[name];
  }
  a(gl, n) { return this.loc(gl, n, this.att, (p, x) => gl.getAttribLocation(p, x)); }
  u(gl, n) { return this.loc(gl, n, this.uni, (p, x) => gl.getUniformLocation(p, x)); }
}

function groundColorAt(x, z, h) {
  const kind = surfaceKind(x, z, h);
  const n = 0.92 + 0.14 * Math.abs(Math.sin(x * 0.021 + z * 0.017));
  switch (kind) {
    case "sea": return [0.06, 0.19, 0.23, 0.85];
    case "sand": return [0.72 * n, 0.58 * n, 0.38 * n, 0.05];
    case "quay": return [0.34 * n, 0.31 * n, 0.28 * n, 0.06];
    case "rock": return [0.3 * n, 0.26 * n, 0.23 * n, 0.08];
    default: return [0.19 * n, 0.3 * n, 0.13 * n, 0.04];
  }
}

export class Renderer {
  constructor(canvas) {
    const gl = this.gl = canvas.getContext("webgl", { antialias: true });
    gl.getExtension("OES_element_index_uint"); // 32-bit indices for the bay floor
    this.canvas = canvas;
    this.lit = new Shader(gl, LIT_VERT, LIT_FRAG);
    this.sky = new Shader(gl, SKY_VERT, SKY_FRAG);
    this.spr = new Shader(gl, SPR_VERT, SPR_FRAG);
    this.sunDir = (() => { const v = [-0.66, 0.26, -0.34]; const l = Math.hypot(...v); return v.map((x) => x / l); })();
    this.fogColor = [0.42, 0.24, 0.16];
    this.camPos = [0, 40, 1400]; this.camFwd = [0, 0, -1]; this.camUp = [0, 1, 0]; this.camSide = [1, 0, 0];
    this.chase = null; this.time = 0;
    const upload = (geo) => {
      const m = { count: geo.indices.length };
      const buf = (arr, size, loc) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STATIC_DRAW); return { b, size, loc }; };
      m.pos = buf(geo.positions, 3, this.lit.a(gl, "aPos"));
      m.nor = buf(geo.normals, 3, this.lit.a(gl, "aNormal"));
      m.col = buf(geo.colors, 3, this.lit.a(gl, "aColor"));
      m.spc = buf(geo.specs, 1, this.lit.a(gl, "aSpec"));
      m.idx = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.idx); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, geo.indices, gl.STATIC_DRAW);
      return m;
    };
    this.upload = upload;
    this.ground = upload(groundGeometry(terrainHeight, groundColorAt, WORLD_HALF, 340));
    const pg = buildPlaneGeometries();
    this.planeBody = upload(pg.body); this.planeGlass = upload(pg.glass); this.planeProp = upload(pg.prop);
    this.city = upload(this.buildCity());
    this.props = upload(this.buildProps());
    this.ship = upload(this.buildShip());
    this.ringMesh = upload((() => { const b = new Builder(); b.ring(16, 1.1, 22, [1, 0.7, 0.2], 0.2); return b.build(); })());
    this.setupSprites();
    this.setupSky();
    this.sprayPool = [];
  }
  buildCity() {
    const b = new Builder();
    for (const blk of CITY_BLOCKS) {
      const gy = terrainHeight(blk.x, blk.z);
      const warm = blk.warm;
      b.box(blk.x, gy + blk.h / 2 - 1, blk.z, blk.w, blk.h, blk.d, [(0.3 + warm) * blk.shade, 0.26 * blk.shade, 0.24 * blk.shade], 0.1);
      b.box(blk.x, gy + blk.h + 0.4, blk.z, blk.w * 0.7, 1.2, blk.d * 0.7, [0.2 * blk.shade, 0.18 * blk.shade, 0.18 * blk.shade], 0.06);
    }
    return b.build();
  }
  buildProps() {
    const b = new Builder();
    // The home quay wall and its two cranes.
    b.box(0, 8, 1560, 1500, 18, 26, [0.4, 0.36, 0.32], 0.08);
    for (const cx of [-420, 380]) {
      b.box(cx, 26, 1540, 8, 52, 8, [0.75, 0.45, 0.15], 0.15);
      b.box(cx + 30, 50, 1500, 90, 6, 6, [0.75, 0.45, 0.15], 0.15);
      b.box(cx + 66, 38, 1470, 2, 24, 2, [0.3, 0.28, 0.26], 0.1);
    }
    // Pontoons and posts at every dock.
    for (const d of DOCKS) {
      b.box(d.x, 0.6, d.z, 34, 1.6, 12, [0.45, 0.36, 0.26], 0.1, d.heading);
      b.box(d.x, 0.6, d.z, 12, 1.6, 34, [0.45, 0.36, 0.26], 0.1, d.heading);
      for (const [ox, oz] of [[-15, -5], [15, -5], [-15, 5], [15, 5]]) {
        b.cylinder(d.x + ox, 1.8, d.z + oz, 0.5, 3.6, 6, [0.25, 0.22, 0.2], 0.08);
      }
    }
    // The lighthouse on its rock.
    const lx = -1500, lz = -3150, gy = terrainHeight(lx, lz);
    b.cylinder(lx, gy + 11, lz, 5.5, 24, 10, [0.92, 0.9, 0.86], 0.12);
    b.cylinder(lx, gy + 17, lz, 5.6, 5, 10, [0.78, 0.22, 0.14], 0.12);
    b.cylinder(lx, gy + 24.5, lz, 3.4, 3, 8, [0.15, 0.15, 0.17], 0.1);
    this.lighthouseTop = { x: lx, y: gy + 26, z: lz };
    // The cannery on its isle: long sheds, a chimney, crate stacks.
    const shed = (x, z, w, h, d, col) => { const g2 = terrainHeight(x, z); b.box(x, g2 + h / 2 - 0.5, z, w, h, d, col, 0.08); };
    shed(-2560, -560, 90, 14, 30, [0.5, 0.42, 0.34]);
    shed(-2460, -500, 60, 11, 26, [0.55, 0.46, 0.36]);
    shed(-2660, -470, 48, 9, 22, [0.48, 0.4, 0.32]);
    { const g2 = terrainHeight(-2520, -620); b.cylinder(-2520, g2 + 17, -620, 3.4, 34, 8, [0.6, 0.3, 0.2], 0.1); }
    for (let i = 0; i < 7; i++) shed(-2380 + (i % 3) * 16, -380 + Math.floor(i / 3) * 15, 11, 4.5, 11, [0.62, 0.5, 0.36]);
    // Resort villas on the east isle.
    for (let i = 0; i < 6; i++) {
      const vx = 2560 + (i % 3) * 90, vz = -1420 + Math.floor(i / 3) * 110;
      shed(vx, vz, 34, 10 + (i % 2) * 4, 26, [0.88, 0.82, 0.74]);
      shed(vx, vz - 2, 38, 2, 30, [0.7, 0.3, 0.18]);
    }
    // The shipyard on the headland: a crane and two long sheds.
    shed(180, -3980, 130, 16, 34, [0.42, 0.44, 0.48]);
    shed(430, -3950, 100, 13, 30, [0.46, 0.47, 0.5]);
    { const g2 = terrainHeight(300, -3900); b.box(300, g2 + 24, -3900, 7, 48, 7, [0.75, 0.45, 0.15], 0.15); b.box(345, g2 + 46, -3900, 96, 5, 5, [0.75, 0.45, 0.15], 0.15); }
    // Pines on the islands and the headland.
    const pine = (x, z, s) => { const g2 = terrainHeight(x, z); if (g2 > 3) b.cone(x, g2 + 5 * s, z, 3.4 * s, 11 * s, 6, [0.1, 0.22, 0.1]); };
    for (let i = 0; i < 26; i++) pine(-2900 + ((i * 331) % 700) - 350, -600 + ((i * 197) % 560) - 280, 0.9 + (i % 4) * 0.25);
    for (let i = 0; i < 20; i++) pine(2700 + ((i * 289) % 560) - 280, -1500 + ((i * 173) % 480) - 240, 0.9 + (i % 3) * 0.3);
    for (let i = 0; i < 16; i++) pine(-1400 + ((i * 211) % 2600), -4300 + ((i * 157) % 500), 1 + (i % 3) * 0.3);
    return b.build();
  }
  buildShip() {
    const b = new Builder();
    b.box(0, 2.2, 0, 13, 5, 62, [0.25, 0.27, 0.3], 0.2);
    b.box(0, 4.6, -18, 11, 4, 16, [0.85, 0.83, 0.8], 0.15);
    b.box(0, 8.6, -20, 8, 4.5, 10, [0.8, 0.78, 0.75], 0.15);
    b.box(0, 7.5, 6, 3, 6, 3, [0.7, 0.25, 0.15], 0.1);
    for (const cz of [-2, 12, 24]) b.box(0, 5.4, cz, 9, 2.6, 10, [0.6, 0.35, 0.2], 0.1);
    return b.build();
  }
  setupSky() {
    const gl = this.gl;
    this.skyBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.skyBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]), gl.STATIC_DRAW);
  }
  setupSprites() {
    const gl = this.gl;
    const c = document.createElement("canvas"); c.width = 64; c.height = 64;
    const g = c.getContext("2d");
    const grad = g.createRadialGradient(32, 32, 1, 32, 32, 31);
    grad.addColorStop(0, "rgba(255,255,255,1)"); grad.addColorStop(0.14, "rgba(255,255,255,0.9)");
    grad.addColorStop(0.45, "rgba(255,255,255,0.26)"); grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
    this.sprTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.sprTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.MAXS = 2600;
    const M = this.MAXS;
    this.sPos = new Float32Array(M * 3); this.sCorner = new Float32Array(M * 8);
    this.sSize = new Float32Array(M * 2); this.sCol = new Float32Array(M * 4);
    this.sCount = 0;
    const mk = (arr, size, loc) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, arr, gl.DYNAMIC_DRAW); return { b, size, loc }; };
    this.sBufs = {
      pos: mk(new Float32Array(M * 18), 3, this.spr.a(gl, "aPos")),
      corner: mk(new Float32Array(M * 12), 2, this.spr.a(gl, "aCorner")),
      size: mk(new Float32Array(M * 12), 2, this.spr.a(gl, "aSize")),
      col: mk(new Float32Array(M * 24), 4, this.spr.a(gl, "aColor")),
    };
    // Static lamps: city windows, dock lanterns, ship lights.
    this.statics = [];
    for (const blk of CITY_BLOCKS) {
      const gy = terrainHeight(blk.x, blk.z);
      const rows = Math.max(1, Math.floor(blk.h / 7));
      for (let wy = 0; wy < rows; wy++) for (let wx = 0; wx < 3; wx++) {
        if ((wx * 7 + wy * 3 + ((blk.x | 0) % 5)) % 3 === 0) continue;
        this.statics.push({ x: blk.x + (wx - 1) * (blk.w / 3.2), y: gy + 4 + wy * 6.4, z: blk.z - blk.d / 2 - 0.7, color: (wx + wy) % 4 === 0 ? [0.75, 0.85, 1] : [1, 0.74, 0.4], size: 2.5, kind: "win" });
      }
    }
    for (const d of DOCKS) for (const [ox, oz] of [[-15, -5], [15, -5], [-15, 5], [15, 5]]) {
      this.statics.push({ x: d.x + ox, y: 4.4, z: d.z + oz, color: d.color, size: 3.4, kind: "lamp" });
    }
    for (const s of SHIPS) this.statics.push({ x: s.x, y: 12, z: s.z, color: [1, 0.85, 0.55], size: 4, kind: "lamp" });
  }
  sprite(x, y, z, color, size, alpha = 1) {
    if (this.sCount >= this.MAXS) return;
    const i = this.sCount++;
    this.sPos[i * 3] = x; this.sPos[i * 3 + 1] = y; this.sPos[i * 3 + 2] = z;
    this.sSize[i * 2] = size; this.sSize[i * 2 + 1] = size;
    this.sCol[i * 4] = color[0]; this.sCol[i * 4 + 1] = color[1]; this.sCol[i * 4 + 2] = color[2]; this.sCol[i * 4 + 3] = alpha;
  }
  drawMesh(mesh, mvp, model, opts = {}) {
    const gl = this.gl, u = this.litU;
    gl.uniformMatrix4fv(u.uMVP, false, mvp);
    gl.uniformMatrix4fv(u.uModel, false, model);
    gl.uniform1f(u.uEmissive, opts.emissive ?? 0);
    gl.uniform1f(u.uAlpha, opts.alpha ?? 1);
    const t = opts.tint || [1, 1, 1];
    gl.uniform3f(u.uTint, t[0], t[1], t[2]);
    for (const b of [mesh.pos, mesh.nor, mesh.col, mesh.spc]) {
      gl.bindBuffer(gl.ARRAY_BUFFER, b.b);
      gl.enableVertexAttribArray(b.loc);
      gl.vertexAttribPointer(b.loc, b.size, gl.FLOAT, false, 0, 0);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.idx);
    if ((opts.alpha ?? 1) < 1) { gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); }
    gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_INT, 0);
    if ((opts.alpha ?? 1) < 1) gl.disable(gl.BLEND);
  }
  render(state, dt) {
    const gl = this.gl, fl = state.flight;
    this.time += dt;
    const W = this.canvas.width = this.canvas.clientWidth * (devicePixelRatio || 1);
    const H = this.canvas.height = this.canvas.clientHeight * (devicePixelRatio || 1);
    gl.viewport(0, 0, W, H);
    const aspect = W / H;
    // Plane basis.
    const cy = Math.cos(fl.heading), sy = Math.sin(fl.heading);
    const cp = Math.cos(fl.pitch), sp = Math.sin(fl.pitch);
    const fwd = [sy * cp, sp, -cy * cp];
    const side0 = [cy, 0, sy];
    let up = [side0[1] * fwd[2] - side0[2] * fwd[1], side0[2] * fwd[0] - side0[0] * fwd[2], side0[0] * fwd[1] - side0[1] * fwd[0]];
    const cr = Math.cos(fl.roll), sr = Math.sin(fl.roll);
    const side = side0.map((v, i) => v * cr + up[i] * sr);
    up = up.map((v, i) => v * cr - side0[i] * sr);
    // Camera.
    let eye;
    if (state.camera === "cockpit") {
      eye = [fl.pos.x + fwd[0] * 1.4, fl.pos.y + 2.1, fl.pos.z + fwd[2] * 1.4];
      this.camFwd = fwd; this.camUp = up; this.camSide = side;
    } else {
      const back = state.shot ? 16.5 : 21, above = state.shot ? 5.5 : 7;
      const tx = fl.pos.x - fwd[0] * back + up[0] * above, ty = fl.pos.y - fwd[1] * back + up[1] * above, tz = fl.pos.z - fwd[2] * back + up[2] * above;
      if (!this.chase || state.shot) this.chase = [tx, ty, tz];
      const k = Math.min(1, dt * 5);
      this.chase = [lerp(this.chase[0], tx, k), lerp(this.chase[1], ty, k), lerp(this.chase[2], tz, k)];
      eye = this.chase;
      let f = [fl.pos.x + fwd[0] * 30 - eye[0], fl.pos.y + 2 - eye[1], fl.pos.z + fwd[2] * 30 - eye[2]];
      const fl2 = Math.hypot(...f) || 1; f = f.map((v) => v / fl2);
      this.camFwd = f; this.camUp = [0, 1, 0]; this.camSide = [f[2], 0, -f[0]];
      const sl = Math.hypot(...this.camSide) || 1; this.camSide = this.camSide.map((v) => v / sl);
      this.camUp = [f[1] * this.camSide[2] - f[2] * this.camSide[1], f[2] * this.camSide[0] - f[0] * this.camSide[2], f[0] * this.camSide[1] - f[1] * this.camSide[0]];
    }
    this.camPos = eye;
    const proj = mPersp(62, aspect, 0.5, 14000);
    const { view } = mView(eye, this.camFwd, this.camUp);
    const viewProj = mMul(proj, view);
    // Sky.
    gl.disable(gl.DEPTH_TEST); gl.depthMask(false);
    gl.useProgram(this.sky.prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.skyBuf);
    const nd = this.sky.a(gl, "aNDC"); gl.enableVertexAttribArray(nd); gl.vertexAttribPointer(nd, 2, gl.FLOAT, false, 0, 0);
    gl.uniform3f(this.sky.u(gl, "uCamFwd"), ...this.camFwd);
    gl.uniform3f(this.sky.u(gl, "uCamSide"), ...this.camSide);
    gl.uniform3f(this.sky.u(gl, "uCamUp"), ...this.camUp);
    gl.uniform1f(this.sky.u(gl, "uAspect"), aspect);
    gl.uniform3f(this.sky.u(gl, "uSunDir"), ...this.sunDir);
    gl.uniform1f(this.sky.u(gl, "uTime"), this.time);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.depthMask(true); gl.enable(gl.DEPTH_TEST); gl.clear(gl.DEPTH_BUFFER_BIT);
    // Lit world.
    gl.useProgram(this.lit.prog);
    const u = this.litU = {};
    for (const n of ["uMVP", "uModel", "uSunDir", "uSunColor", "uAmbient", "uFogColor", "uFogNear", "uFogFar", "uCamPos", "uEmissive", "uAlpha", "uTint"]) u[n] = this.lit.u(gl, n);
    gl.uniform3f(u.uSunDir, ...this.sunDir);
    gl.uniform3f(u.uSunColor, 1.05, 0.52, 0.26);
    gl.uniform3f(u.uAmbient, 0.36, 0.27, 0.23);
    gl.uniform3f(u.uFogColor, ...this.fogColor);
    gl.uniform1f(u.uFogNear, 1500); gl.uniform1f(u.uFogFar, 6800);
    gl.uniform3f(u.uCamPos, ...eye);
    const IDENT = I4();
    this.drawMesh(this.ground, viewProj, IDENT);
    this.drawMesh(this.city, viewProj, IDENT);
    this.drawMesh(this.props, viewProj, IDENT);
    for (const s of SHIPS) this.drawMesh(this.ship, mMul(viewProj, mModel(s.x, 0, s.z, s.heading)), mModel(s.x, 0, s.z, s.heading));
    // The ferry, crossing on its route.
    const ft = (this.time * FERRY.speed) % (2 * 3400);
    const fdist = ft < 3400 ? ft : 6800 - ft;
    const fx = lerp(FERRY.ax, FERRY.bx, fdist / 3400), fz = lerp(FERRY.az, FERRY.bz, fdist / 3400);
    const fhead = Math.atan2(FERRY.bx - FERRY.ax, -(FERRY.bz - FERRY.az)) + (ft < 3400 ? 0 : Math.PI);
    this.drawMesh(this.ship, mMul(viewProj, mModel(fx, 0, fz, fhead)), mModel(fx, 0, fz, fhead));
    // Rings.
    if (state.rings) {
      RINGS.forEach((r, i) => {
        const st = state.rings[i];
        if (st === "passed") return;
        const m = mModel(r.x, r.y, r.z, r.heading);
        this.drawMesh(this.ringMesh, mMul(viewProj, m), m, { tint: st === "next" ? [1.4, 1.1, 0.4] : [0.55, 0.5, 0.45], emissive: st === "next" ? 0.35 : 0.05 });
      });
    }
    // The plane.
    if (state.camera !== "cockpit") {
      const pm = (() => {
        const o = I4();
        o[0] = side[0]; o[4] = up[0]; o[8] = -fwd[0];
        o[1] = side[1]; o[5] = up[1]; o[9] = -fwd[1];
        o[2] = side[2]; o[6] = up[2]; o[10] = -fwd[2];
        o[12] = fl.pos.x; o[13] = fl.pos.y; o[14] = fl.pos.z;
        return o;
      })();
      this.drawMesh(this.planeBody, mMul(viewProj, pm), pm);
      this.drawMesh(this.planeGlass, mMul(viewProj, pm), pm);
      if (fl.rpm > 0.03) this.drawMesh(this.planeProp, mMul(viewProj, pm), pm, { alpha: 0.25 + fl.rpm * 0.3 });
    }
    // Sprites: statics, buoys, the lighthouse lamp, plane lamps, spray.
    this.sCount = 0;
    for (const L of this.statics) this.sprite(L.x, L.y, L.z, L.color, L.size, 0.95);
    for (const b of BUOYS) {
      const blink = 0.5 + 0.5 * Math.sin(this.time * 2.4 + b.z);
      this.sprite(b.x, 1.6, b.z, b.color, 3.2, 0.35 + blink * 0.6);
    }
    if (this.lighthouseTop) this.sprite(this.lighthouseTop.x, this.lighthouseTop.y, this.lighthouseTop.z, [1, 0.9, 0.7], 8, 0.9);
    if (state.camera !== "cockpit") {
      for (const L of PLANE_LIGHTS) {
        const wx = fl.pos.x + side[0] * L.off[0] + up[0] * L.off[1] - fwd[0] * L.off[2];
        const wy = fl.pos.y + side[1] * L.off[0] + up[1] * L.off[1] - fwd[1] * L.off[2];
        const wz = fl.pos.z + side[2] * L.off[0] + up[2] * L.off[1] - fwd[2] * L.off[2];
        this.sprite(wx, wy, wz, L.color, L.size, 0.95);
      }
    }
    // Spray off the floats on the step.
    if (fl.spray > 0.08 && !state.shot) {
      for (const s of [-1, 1]) {
        this.sprayPool.push({
          x: fl.pos.x - fwd[0] * 3 + side[0] * s * 1.1, y: 0.5, z: fl.pos.z - fwd[2] * 3 + side[2] * s * 1.1,
          vx: -fl.vel.x * 0.3 + (Math.random() - 0.5) * 3, vy: 2.5 + Math.random() * 3.5, vz: -fl.vel.z * 0.3 + (Math.random() - 0.5) * 3,
          life: 0.7, age: 0,
        });
      }
    }
    this.sprayPool = this.sprayPool.filter((p) => (p.age += dt) < p.life);
    for (const p of this.sprayPool) {
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vy -= 6 * dt;
      this.sprite(p.x, Math.max(0.3, p.y), p.z, [0.95, 0.97, 1], 2 + p.age * 6, (1 - p.age / p.life) * 0.7);
    }
    // Upload and draw sprites.
    const M = this.MAXS, n = this.sCount;
    const posA = new Float32Array(M * 18), corA = new Float32Array(M * 12), sizA = new Float32Array(M * 12), colA = new Float32Array(M * 24);
    const CORN = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]];
    for (let i = 0; i < n; i++) {
      for (let v = 0; v < 6; v++) {
        posA.set([this.sPos[i * 3], this.sPos[i * 3 + 1], this.sPos[i * 3 + 2]], (i * 6 + v) * 3);
        corA.set(CORN[v], (i * 6 + v) * 2);
        sizA.set([this.sSize[i * 2], this.sSize[i * 2 + 1]], (i * 6 + v) * 2);
        colA.set([this.sCol[i * 4], this.sCol[i * 4 + 1], this.sCol[i * 4 + 2], this.sCol[i * 4 + 3]], (i * 6 + v) * 4);
      }
    }
    gl.useProgram(this.spr.prog);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    const su = {};
    for (const nm of ["uVP", "uCamSide", "uCamUp", "uCamPos", "uFogNear", "uFogFar", "uFogColor", "uTex"]) su[nm] = this.spr.u(gl, nm);
    gl.uniformMatrix4fv(su.uVP, false, viewProj);
    gl.uniform3f(su.uCamSide, ...this.camSide); gl.uniform3f(su.uCamUp, ...this.camUp);
    gl.uniform3f(su.uCamPos, ...eye);
    gl.uniform1f(su.uFogNear, 1500); gl.uniform1f(su.uFogFar, 6800);
    gl.uniform3f(su.uFogColor, ...this.fogColor);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.sprTex); gl.uniform1i(su.uTex, 0);
    const binds = [[this.sBufs.pos, posA], [this.sBufs.corner, corA], [this.sBufs.size, sizA], [this.sBufs.col, colA]];
    for (const [b, arr] of binds) {
      gl.bindBuffer(gl.ARRAY_BUFFER, b.b);
      gl.bufferData(gl.ARRAY_BUFFER, arr, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(b.loc);
      gl.vertexAttribPointer(b.loc, b.size, gl.FLOAT, false, 0, 0);
    }
    gl.drawArrays(gl.TRIANGLES, 0, n * 6);
    gl.depthMask(true); gl.disable(gl.BLEND);
  }
}
