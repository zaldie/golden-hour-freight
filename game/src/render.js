// render.js — the eyes of Golden Hour Freight. One job: draw
// Sunspire Bay at golden hour with hand-written WebGL — a low
// western sun, glitter on the water, a lit city grid, ships,
// cranes, piers and course rings — plus the seaplane, her spray
// on the step, and every lamp and buoy as a soft sprite.

import { Builder, groundGeometry } from "./mesh.js";
import { WORLD_HALF, terrainHeight, surfaceKind, DOCKS, CITY_BLOCKS, SHIPS, FERRY, BUOYS, RINGS } from "./lagoon.js";
import { buildPlaneGeometries, PLANE_LIGHTS } from "./plane.js";
import { clamp, lerp } from "./flight.js";
import { planeSkin, cityFacade, waterNormals } from "./textures.js";

const LIT_VERT = `
attribute vec3 aPos; attribute vec3 aNormal; attribute vec3 aColor; attribute float aSpec; attribute vec2 aUV;
uniform mat4 uMVP; uniform mat4 uModel;
varying vec3 vColor; varying vec3 vNormalW; varying vec3 vWorld; varying float vSpec; varying vec2 vUv;
void main() {
  vec4 w = uModel * vec4(aPos, 1.0);
  gl_Position = uMVP * vec4(aPos, 1.0);
  vWorld = w.xyz; vNormalW = mat3(uModel) * aNormal; vColor = aColor; vSpec = aSpec; vUv = aUV;
}`;
const LIT_FRAG = `
precision mediump float;
varying vec3 vColor; varying vec3 vNormalW; varying vec3 vWorld; varying float vSpec; varying vec2 vUv;
uniform vec3 uSunDir; uniform vec3 uSunColor; uniform vec3 uAmbient;
uniform vec3 uFogColor; uniform float uFogNear; uniform float uFogFar;
uniform vec3 uCamPos; uniform float uEmissive; uniform float uAlpha; uniform vec3 uTint;
uniform sampler2D uTex; uniform float uUseTex; uniform float uTexEmissive; uniform float uGlass; uniform float uSpecPow;
void main() {
  vec3 n = normalize(vNormalW);
  if (!gl_FrontFacing) n = -n;
  vec3 tex = vec3(1.0);
  if (uUseTex > 0.5) tex = texture2D(uTex, vUv).rgb;
  vec3 base = vColor * tex;
  float diff = clamp(dot(n, uSunDir) * 0.5 + 0.5, 0.0, 1.0);
  // Procedural grain from the world position, so no untextured
  // surface — rock, rooftop or hull — ever renders dead flat.
  float det = 0.90 + 0.10 * sin(vWorld.x * 0.83 + sin(vWorld.z * 0.71) * 2.0) * sin(vWorld.z * 0.97 + sin(vWorld.x * 0.59) * 2.0)
    + 0.05 * sin(vWorld.x * 3.1 + vWorld.z * 2.7) * sin(vWorld.z * 3.4 - vWorld.x * 2.9);
  if (uUseTex > 0.5) det = mix(1.0, det, 0.3);
  vec3 vdir = normalize(uCamPos - vWorld);
  vec3 hv = normalize(vdir + uSunDir);
  vec3 col;
  if (uGlass > 0.5) {
    // Canopy glass: a dim tinted body under a fresnel sky sheen.
    float fres = pow(1.0 - max(dot(n, vdir), 0.0), 3.0);
    vec3 rdir = normalize(reflect(-vdir, n));
    vec3 skyRef = mix(vec3(1.0, 0.55, 0.28), vec3(0.16, 0.2, 0.34), clamp(rdir.y * 1.6, 0.0, 1.0));
    col = base * (uAmbient + uSunColor * diff) * 0.35 + skyRef * (0.16 + fres * 0.7);
    col += uSunColor * pow(max(dot(n, hv), 0.0), uSpecPow) * 1.8;
  } else {
    col = base * uTint * (uAmbient + uSunColor * diff) * det;
    col += uSunColor * pow(max(dot(n, hv), 0.0), uSpecPow) * vSpec * 1.6;
    col += base * uTint * uEmissive;
    if (uTexEmissive > 0.0) {
      float lum = max(tex.r, max(tex.g, tex.b));
      col += tex * uTexEmissive * smoothstep(0.45, 0.8, lum);
    }
  }
  float f = smoothstep(uFogNear, uFogFar, length(uCamPos - vWorld));
  col = mix(col, uFogColor, f);
  gl_FragColor = vec4(col, uAlpha);
}`;
const WATER_VERT = `
attribute vec3 aPos;
uniform float uTime; uniform mat4 uVP;
varying vec3 vWorld; varying vec3 vN; varying float vH;
float waveH(vec2 p, float t) {
  return 0.42 * sin(p.x * 0.021 + t * 0.9) + 0.34 * sin(p.y * 0.017 - t * 0.7) + 0.22 * sin((p.x + p.y) * 0.011 + t * 0.5);
}
void main() {
  vec3 pos = aPos;
  float h = waveH(pos.xz, uTime);
  pos.y += h;
  float e = 6.0;
  float hx = waveH(pos.xz + vec2(e, 0.0), uTime) - h;
  float hz = waveH(pos.xz + vec2(0.0, e), uTime) - h;
  vN = normalize(vec3(-hx / e, 1.0, -hz / e));
  vH = h;
  vWorld = pos;
  gl_Position = uVP * vec4(pos, 1.0);
}`;
const WATER_FRAG = `
precision highp float;
varying vec3 vWorld; varying vec3 vN; varying float vH;
uniform vec3 uSunDir; uniform vec3 uSunColor; uniform vec3 uCamPos;
uniform vec3 uFogColor; uniform float uFogNear; uniform float uFogFar;
uniform sampler2D uNorm; uniform float uTime;
void main() {
  vec2 uv1 = vWorld.xz * 0.006 + vec2(uTime * 0.008, uTime * 0.005);
  vec2 uv2 = vWorld.xz * 0.0016 - vec2(uTime * 0.004, uTime * 0.006);
  vec3 t1 = texture2D(uNorm, uv1).rgb * 2.0 - 1.0;
  vec3 t2 = texture2D(uNorm, uv2).rgb * 2.0 - 1.0;
  vec3 n = normalize(vN + vec3(t1.x + t2.x, 0.0, t1.y + t2.y) * 0.62);
  vec3 vdir = normalize(uCamPos - vWorld);
  float fres = 0.025 + 0.975 * pow(1.0 - max(dot(n, vdir), 0.0), 5.0);
  vec3 deep = vec3(0.035, 0.115, 0.135);
  vec3 rdir = reflect(-vdir, n);
  vec3 skyRef = mix(vec3(1.0, 0.5, 0.23), vec3(0.14, 0.18, 0.32), clamp(rdir.y * 1.8, 0.0, 1.0));
  vec3 col = mix(deep, skyRef, clamp(fres * 0.62 + 0.05, 0.0, 1.0));
  float sd = max(dot(rdir, uSunDir), 0.0);
  col += uSunColor * (pow(sd, 720.0) * 3.2 + pow(sd, 90.0) * 0.35);
  float foam = smoothstep(0.62, 0.92, vH) * smoothstep(0.05, 0.45, t1.z * 0.5 + t2.z * 0.5) * 0.5;
  col += vec3(0.9, 0.95, 1.0) * foam;
  float f = smoothstep(uFogNear, uFogFar, length(uCamPos - vWorld));
  col = mix(col, uFogColor, f);
  gl_FragColor = vec4(col, 0.94);
}`;
const PASS_VERT = `
attribute vec2 aNDC; varying vec2 vUv;
void main() { vUv = aNDC * 0.5 + 0.5; gl_Position = vec4(aNDC, 0.0, 1.0); }`;
const BRIGHT_FRAG = `
precision mediump float;
varying vec2 vUv; uniform sampler2D uTex;
void main() {
  vec3 c = texture2D(uTex, vUv).rgb;
  float lum = dot(c, vec3(0.299, 0.587, 0.114));
  gl_FragColor = vec4(c * smoothstep(0.72, 1.15, lum), 1.0);
}`;
const BLUR_FRAG = `
precision mediump float;
varying vec2 vUv; uniform sampler2D uTex; uniform vec2 uDir;
void main() {
  vec3 c = texture2D(uTex, vUv).rgb * 0.227;
  c += texture2D(uTex, vUv + uDir * 1.38).rgb * 0.194;
  c += texture2D(uTex, vUv - uDir * 1.38).rgb * 0.194;
  c += texture2D(uTex, vUv + uDir * 3.15).rgb * 0.121;
  c += texture2D(uTex, vUv - uDir * 3.15).rgb * 0.121;
  c += texture2D(uTex, vUv + uDir * 5.2).rgb * 0.0515;
  c += texture2D(uTex, vUv - uDir * 5.2).rgb * 0.0515;
  gl_FragColor = vec4(c, 1.0);
}`;
const FULL_FRAG = `
precision mediump float;
varying vec2 vUv; uniform sampler2D uTex; uniform sampler2D uBloom; uniform float uStrength;
void main() {
  vec3 c = texture2D(uTex, vUv).rgb + texture2D(uBloom, vUv).rgb * uStrength;
  gl_FragColor = vec4(c, 1.0);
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
    const mk = (type, src) => {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.log("SHADER COMPILE FAIL:", gl.getShaderInfoLog(s));
      return s;
    };
    this.prog = gl.createProgram();
    gl.attachShader(this.prog, mk(gl.VERTEX_SHADER, vs));
    gl.attachShader(this.prog, mk(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(this.prog);
    if (!gl.getProgramParameter(this.prog, gl.LINK_STATUS)) console.log("PROGRAM LINK FAIL:", gl.getProgramInfoLog(this.prog));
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
    this.waterSh = new Shader(gl, WATER_VERT, WATER_FRAG);
    this.brightSh = new Shader(gl, PASS_VERT, BRIGHT_FRAG);
    this.blurSh = new Shader(gl, PASS_VERT, BLUR_FRAG);
    this.fullSh = new Shader(gl, PASS_VERT, FULL_FRAG);
    this.bloomOK = null; this.rtW = 0; this.rtH = 0;
    // Canvas textures, drawn in textures.js, uploaded once.
    const mkTex = (canvas, repeat) => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      return t;
    };
    this.texSkin = mkTex(planeSkin(), false);
    this.texCity = mkTex(cityFacade(), false);
    this.texWaterN = mkTex(waterNormals(), true);
    this.setupWater();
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
      m.uv = buf(geo.uvs || new Float32Array(geo.positions.length / 3 * 2), 2, this.lit.a(gl, "aUV"));
      m.idx = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.idx); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, geo.indices, gl.STATIC_DRAW);
      return m;
    };
    this.upload = upload;
    this.ground = upload(groundGeometry(terrainHeight, groundColorAt, WORLD_HALF, 340));
    const pg = buildPlaneGeometries();
    this.planeSkin = upload(pg.skin); this.planeBody = upload(pg.body); this.planeGlass = upload(pg.glass); this.planeProp = upload(pg.prop);
    this.city = upload(this.buildCity());
    this.props = upload(this.buildProps());
    this.propsS = upload(this.buildPropsSmooth());
    this.ship = upload(this.buildShip());
    this.shipHull = upload(this.buildShipHull());
    this.ringMesh = upload((() => {
      const b = new Builder(true);
      const pts = [];
      for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; pts.push([Math.cos(a) * 16, Math.sin(a) * 16, 0]); }
      b.tubeS(pts, 1.1, 12, [1, 0.72, 0.22], 0.3, true, 6);
      return b.build();
    })());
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
    // The home quay wall (its cranes are tubes in the smooth set).
    b.box(0, 8, 1560, 1500, 18, 26, [0.4, 0.36, 0.32], 0.08);
    for (const cx of [-420, 380]) b.box(cx + 66, 38, 1470, 2, 24, 2, [0.3, 0.28, 0.26], 0.1); // crane cables
    // Pontoons at every dock (posts are smooth cylinders now).
    for (const d of DOCKS) {
      b.box(d.x, 0.6, d.z, 34, 1.6, 12, [0.45, 0.36, 0.26], 0.1, d.heading);
      b.box(d.x, 0.6, d.z, 12, 1.6, 34, [0.45, 0.36, 0.26], 0.1, d.heading);
    }
    // The cannery on its isle: long sheds and crate stacks.
    const shed = (x, z, w, h, d, col) => { const g2 = terrainHeight(x, z); b.box(x, g2 + h / 2 - 0.5, z, w, h, d, col, 0.08); };
    shed(-2560, -560, 90, 14, 30, [0.5, 0.42, 0.34]);
    shed(-2460, -500, 60, 11, 26, [0.55, 0.46, 0.36]);
    shed(-2660, -470, 48, 9, 22, [0.48, 0.4, 0.32]);
    for (let i = 0; i < 7; i++) shed(-2380 + (i % 3) * 16, -380 + Math.floor(i / 3) * 15, 11, 4.5, 11, [0.62, 0.5, 0.36]);
    // Resort villas on the east isle.
    for (let i = 0; i < 6; i++) {
      const vx = 2560 + (i % 3) * 90, vz = -1420 + Math.floor(i / 3) * 110;
      shed(vx, vz, 34, 10 + (i % 2) * 4, 26, [0.88, 0.82, 0.74]);
      shed(vx, vz - 2, 38, 2, 30, [0.7, 0.3, 0.18]);
    }
    // The shipyard on the headland: two long sheds (crane is a tube).
    shed(180, -3980, 130, 16, 34, [0.42, 0.44, 0.48]);
    shed(430, -3950, 100, 13, 30, [0.46, 0.47, 0.5]);
    // Pines on the islands and the headland.
    const pine = (x, z, s) => { const g2 = terrainHeight(x, z); if (g2 > 3) b.cone(x, g2 + 5 * s, z, 3.4 * s, 11 * s, 6, [0.1, 0.22, 0.1]); };
    for (let i = 0; i < 26; i++) pine(-2900 + ((i * 331) % 700) - 350, -600 + ((i * 197) % 560) - 280, 0.9 + (i % 4) * 0.25);
    for (let i = 0; i < 20; i++) pine(2700 + ((i * 289) % 560) - 280, -1500 + ((i * 173) % 480) - 240, 0.9 + (i % 3) * 0.3);
    for (let i = 0; i < 16; i++) pine(-1400 + ((i * 211) % 2600), -4300 + ((i * 157) % 500), 1 + (i % 3) * 0.3);
    return b.build();
  }
  buildShip() {
    const b = new Builder();
    b.box(0, 6.2, 0, 11.5, 1.2, 58, [0.32, 0.33, 0.36], 0.15);       // deck plate
    b.box(0, 8.2, -18, 11, 3.6, 16, [0.85, 0.83, 0.8], 0.15);        // bridge base
    b.box(0, 11.6, -20, 8, 4, 10, [0.8, 0.78, 0.75], 0.15);          // wheelhouse
    b.box(0, 10.5, 6, 3, 6, 3, [0.7, 0.25, 0.15], 0.1);              // funnel
    for (const cz of [-2, 12, 24]) b.box(0, 8.2, cz, 9, 2.8, 10, [0.6, 0.35, 0.2], 0.1); // containers
    return b.build();
  }
  buildShipHull() {
    const b = new Builder(true);
    b.latheS(
      [[-32, 0.3], [-29.5, 3.2], [-22, 5.6], [-6, 6.5], [14, 6.5], [26, 5.9], [31, 3.6], [32.5, 1.0]],
      28, [0.23, 0.25, 0.29], 0.35, { cy: 0.2 });
    return b.build();
  }
  buildPropsSmooth() {
    const b = new Builder(true);
    const orange = [0.75, 0.45, 0.15];
    // Quay cranes: one swept tube each — leg rising, jib reaching.
    for (const cx of [-420, 380]) {
      b.tubeS([[cx, 0, 1544], [cx, 30, 1542], [cx, 52, 1538], [cx + 34, 51, 1504], [cx + 62, 49, 1476]], 2.2, 10, orange, 0.2);
    }
    // The shipyard crane.
    { const g2 = terrainHeight(300, -3900);
      b.tubeS([[300, g2, -3900], [300, g2 + 30, -3900], [300, g2 + 47, -3900], [345, g2 + 46, -3900], [388, g2 + 45, -3900]], 2.0, 10, orange, 0.2); }
    // The lighthouse: a smooth tower, its red band, the lamp house.
    const lx = -1500, lz = -3150, gy = terrainHeight(lx, lz);
    b.cylS(lx, gy + 12, lz, 5.2, 26, 24, [0.92, 0.9, 0.86], 0.15);
    b.cylS(lx, gy + 18, lz, 5.35, 5, 24, [0.78, 0.22, 0.14], 0.15);
    b.cylS(lx, gy + 24.5, lz, 3.4, 3.5, 16, [0.15, 0.15, 0.17], 0.2);
    this.lighthouseTop = { x: lx, y: gy + 26, z: lz };
    // The cannery chimney.
    { const g2 = terrainHeight(-2520, -620); b.cylS(-2520, g2 + 17, -620, 3.4, 34, 16, [0.6, 0.3, 0.2], 0.1); }
    // Dock posts.
    for (const d of DOCKS) for (const [ox, oz] of [[-15, -5], [15, -5], [-15, 5], [15, 5]]) {
      b.cylS(d.x + ox, 1.8, d.z + oz, 0.5, 3.6, 10, [0.25, 0.22, 0.2], 0.08);
    }
    return b.build();
  }
  setupWater() {
    const gl = this.gl;
    const SEG = 150, half = WORLD_HALF, vs = SEG + 1, step = (half * 2) / SEG;
    const pos = new Float32Array(vs * vs * 3);
    for (let j = 0; j < vs; j++) for (let i = 0; i < vs; i++) {
      const k = j * vs + i;
      pos[k * 3] = -half + i * step; pos[k * 3 + 1] = 0; pos[k * 3 + 2] = -half + j * step;
    }
    const idx = new Uint32Array(SEG * SEG * 6);
    let q = 0;
    for (let j = 0; j < SEG; j++) for (let i = 0; i < SEG; i++) {
      const a = j * vs + i, b = a + 1, c = a + vs, d = c + 1;
      idx[q++] = a; idx[q++] = c; idx[q++] = b; idx[q++] = b; idx[q++] = c; idx[q++] = d;
    }
    this.waterPos = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.waterPos);
    gl.bufferData(gl.ARRAY_BUFFER, pos, gl.STATIC_DRAW);
    this.waterIdx = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.waterIdx);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    this.waterCount = idx.length;
  }
  drawWater(viewProj) {
    const gl = this.gl, sh = this.waterSh;
    gl.useProgram(sh.prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.waterPos);
    const loc = sh.a(gl, "aPos");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.waterIdx);
    gl.uniformMatrix4fv(sh.u(gl, "uVP"), false, viewProj);
    gl.uniform1f(sh.u(gl, "uTime"), this.time);
    gl.uniform3f(sh.u(gl, "uSunDir"), ...this.sunDir);
    gl.uniform3f(sh.u(gl, "uSunColor"), 1.05, 0.52, 0.26);
    gl.uniform3f(sh.u(gl, "uCamPos"), ...this.camPos);
    gl.uniform3f(sh.u(gl, "uFogColor"), ...this.fogColor);
    gl.uniform1f(sh.u(gl, "uFogNear"), 1500); gl.uniform1f(sh.u(gl, "uFogFar"), 6800);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.texWaterN);
    gl.uniform1i(sh.u(gl, "uNorm"), 0);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.drawElements(gl.TRIANGLES, this.waterCount, gl.UNSIGNED_INT, 0);
    gl.disable(gl.BLEND);
  }
  makeRT(w, h, depth) {
    const gl = this.gl;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    let rb = null;
    if (depth) {
      rb = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
    }
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { tex, fbo, rb, ok };
  }
  ensureRTs(W, H) {
    if (this.bloomOK === false) return;
    if (this.rtW === W && this.rtH === H && this.sceneRT) return;
    const gl = this.gl;
    for (const rt of [this.sceneRT, this.bloomA, this.bloomB]) {
      if (!rt) continue;
      gl.deleteTexture(rt.tex); gl.deleteFramebuffer(rt.fbo); if (rt.rb) gl.deleteRenderbuffer(rt.rb);
    }
    this.sceneRT = this.makeRT(W, H, true);
    const qw = Math.max(2, W >> 2), qh = Math.max(2, H >> 2);
    this.bloomA = this.makeRT(qw, qh, false);
    this.bloomB = this.makeRT(qw, qh, false);
    this.bloomOK = this.sceneRT.ok && this.bloomA.ok && this.bloomB.ok;
    this.rtW = W; this.rtH = H; this.rtQW = qw; this.rtQH = qh;
  }
  postBloom(W, H) {
    const gl = this.gl;
    const draw = (sh, setup) => {
      gl.useProgram(sh.prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.skyBuf);
      const loc = sh.a(gl, "aNDC");
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      setup(sh);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    };
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomA.fbo);
    gl.viewport(0, 0, this.rtQW, this.rtQH);
    draw(this.brightSh, (sh) => {
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.sceneRT.tex);
      gl.uniform1i(sh.u(gl, "uTex"), 0);
    });
    const blurOnce = (dst, src, dx, dy) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fbo);
      gl.viewport(0, 0, this.rtQW, this.rtQH);
      draw(this.blurSh, (sh) => {
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, src.tex);
        gl.uniform1i(sh.u(gl, "uTex"), 0);
        gl.uniform2f(sh.u(gl, "uDir"), dx / this.rtQW, dy / this.rtQH);
      });
    };
    blurOnce(this.bloomB, this.bloomA, 1, 0);
    blurOnce(this.bloomA, this.bloomB, 0, 1);
    blurOnce(this.bloomB, this.bloomA, 1, 0);
    blurOnce(this.bloomA, this.bloomB, 0, 1);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, W, H);
    draw(this.fullSh, (sh) => {
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.sceneRT.tex);
      gl.uniform1i(sh.u(gl, "uTex"), 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.bloomA.tex);
      gl.uniform1i(sh.u(gl, "uBloom"), 1);
      gl.uniform1f(sh.u(gl, "uStrength"), 0.5);
      gl.activeTexture(gl.TEXTURE0);
    });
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
    for (const s of SHIPS) this.statics.push({ x: s.x, y: 13.5, z: s.z, color: [1, 0.85, 0.55], size: 4, kind: "lamp" });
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
    gl.uniform1f(u.uTexEmissive, opts.texEmissive ?? 0);
    gl.uniform1f(u.uGlass, opts.glass ?? 0);
    gl.uniform1f(u.uSpecPow, opts.specPow ?? 70);
    if (opts.tex) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, opts.tex);
      gl.uniform1i(u.uTex, 0);
      gl.uniform1f(u.uUseTex, 1);
    } else {
      // Unbind unit 0: the bloom composite leaves the scene
      // target bound there, and sampling the very texture being
      // drawn into is a feedback loop that drops the whole draw.
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, null);
      gl.uniform1f(u.uUseTex, 0);
    }
    const t = opts.tint || [1, 1, 1];
    gl.uniform3f(u.uTint, t[0], t[1], t[2]);
    for (const b of [mesh.pos, mesh.nor, mesh.col, mesh.spc, mesh.uv]) {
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
    // The scene renders into a framebuffer so a bloom pass can
    // run over it before it reaches the screen; if the target
    // cannot be built, the scene draws straight to the canvas.
    this.ensureRTs(W, H);
    if (this.bloomOK) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.sceneRT.fbo);
      gl.viewport(0, 0, W, H);
    }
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
    for (const n of ["uMVP", "uModel", "uSunDir", "uSunColor", "uAmbient", "uFogColor", "uFogNear", "uFogFar", "uCamPos", "uEmissive", "uAlpha", "uTint", "uTex", "uUseTex", "uTexEmissive", "uGlass", "uSpecPow"]) u[n] = this.lit.u(gl, n);
    gl.uniform3f(u.uSunDir, ...this.sunDir);
    gl.uniform3f(u.uSunColor, 1.05, 0.52, 0.26);
    gl.uniform3f(u.uAmbient, 0.36, 0.27, 0.23);
    gl.uniform3f(u.uFogColor, ...this.fogColor);
    gl.uniform1f(u.uFogNear, 1500); gl.uniform1f(u.uFogFar, 6800);
    gl.uniform3f(u.uCamPos, ...eye);
    const IDENT = I4();
    this.drawMesh(this.ground, viewProj, IDENT);
    this.drawWater(viewProj);
    gl.useProgram(this.lit.prog);
    this.drawMesh(this.city, viewProj, IDENT, { tex: this.texCity, texEmissive: 0.9, specPow: 18 });
    this.drawMesh(this.props, viewProj, IDENT);
    this.drawMesh(this.propsS, viewProj, IDENT);
    for (const s of SHIPS) {
      const m = mModel(s.x, 0, s.z, s.heading);
      this.drawMesh(this.shipHull, mMul(viewProj, m), m);
      this.drawMesh(this.ship, mMul(viewProj, m), m);
    }
    // The ferry, crossing on its route.
    const ft = (this.time * FERRY.speed) % (2 * 3400);
    const fdist = ft < 3400 ? ft : 6800 - ft;
    const fx = lerp(FERRY.ax, FERRY.bx, fdist / 3400), fz = lerp(FERRY.az, FERRY.bz, fdist / 3400);
    const fhead = Math.atan2(FERRY.bx - FERRY.ax, -(FERRY.bz - FERRY.az)) + (ft < 3400 ? 0 : Math.PI);
    { const m = mModel(fx, 0, fz, fhead);
      this.drawMesh(this.shipHull, mMul(viewProj, m), m);
      this.drawMesh(this.ship, mMul(viewProj, m), m); }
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
      this.drawMesh(this.planeSkin, mMul(viewProj, pm), pm, { tex: this.texSkin, specPow: 55 });
      this.drawMesh(this.planeBody, mMul(viewProj, pm), pm, { specPow: 70 });
      this.drawMesh(this.planeGlass, mMul(viewProj, pm), pm, { glass: 1, alpha: 0.55, specPow: 240 });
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
    if (this.bloomOK) this.postBloom(W, H);
  }
}
