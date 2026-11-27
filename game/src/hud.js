// hud.js — everything drawn over the 3D world in Golden Hour
// Freight: the flight clusters and tapes, the compass ribbon,
// the NAV scope, menus, briefings and banners, and the cockpit
// panel with its three round gauges. Canvas 2D, drawn fresh
// every frame from the game state.

import { DOCKS } from "./lagoon.js";
import { clamp } from "./flight.js";

const INK = "#f5ead9", DIM = "#c9a87e", AMBER = "#ffb35c", RED = "#ff7a5c", GREEN = "#8fe3a0", CYAN = "#7fd4ff";

export class Hud {
  constructor(canvas) {
    this.ctx = canvas.getContext("2d");
    this.canvas = canvas;
  }
  panel(x, y, w, h, r = 10) {
    const g = this.ctx;
    g.beginPath(); g.roundRect(x, y, w, h, r);
    g.fillStyle = "rgba(16,12,10,0.62)"; g.fill();
    g.strokeStyle = "rgba(245,234,217,0.16)"; g.lineWidth = 1; g.stroke();
  }
  text(str, x, y, size, color = INK, align = "left", bold = false) {
    const g = this.ctx;
    g.font = `${bold ? "700 " : ""}${size}px system-ui, sans-serif`;
    g.fillStyle = color; g.textAlign = align; g.textBaseline = "alphabetic";
    g.fillText(str, x, y);
  }
  bar(x, y, w, h, frac, color) {
    const g = this.ctx;
    g.fillStyle = "rgba(245,234,217,0.14)"; g.fillRect(x, y, w, h);
    g.fillStyle = color; g.fillRect(x, y, w * clamp(frac, 0, 1), h);
  }
  draw(state) {
    const g = this.ctx, W = this.canvas.clientWidth, H = this.canvas.clientHeight;
    const dpr = devicePixelRatio || 1;
    if (this.canvas.width !== W * dpr) { this.canvas.width = W * dpr; this.canvas.height = H * dpr; }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    const fl = state.flight;
    if (state.mode === "menu") return this.menu(state, W, H);
    if (state.mode === "briefing") return this.briefing(state, W, H);
    if (state.mode === "result") return; // receipt.js draws it
    // Compass ribbon.
    this.panel(W / 2 - 210, 14, 420, 34);
    const hdg = ((fl.heading * 180 / Math.PI) % 360 + 360) % 360;
    g.save(); g.beginPath(); g.rect(W / 2 - 200, 16, 400, 30); g.clip();
    const pts = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
    for (let d = -60; d <= 420; d += 15) {
      const dd = ((d % 360) + 360) % 360;
      const x = W / 2 + (d - hdg) * 3.4;
      if (x < W / 2 - 200 || x > W / 2 + 200) continue;
      if (dd % 45 === 0) this.text(pts[dd / 45], x, 38, 13, INK, "center", true);
      else { g.fillStyle = "rgba(245,234,217,0.4)"; g.fillRect(x, 30, 1, 7); }
    }
    g.restore();
    g.beginPath(); g.moveTo(W / 2 - 6, 50); g.lineTo(W / 2 + 6, 50); g.lineTo(W / 2, 58); g.closePath();
    g.fillStyle = AMBER; g.fill();
    if (state.target) {
      const t = state.target;
      const dx = t.x - fl.pos.x, dz = t.z - fl.pos.z;
      const bearing = ((Math.atan2(dx, -dz) * 180 / Math.PI) + 360) % 360;
      let rel = bearing - hdg; while (rel > 180) rel -= 360; while (rel < -180) rel += 360;
      const nx = W / 2 + clamp(rel, -58, 58) * 3.4;
      this.text("▼", nx, 30, 11, t.colorCss || AMBER, "center");
      this.text(`NEXT  ${t.name} · ${(Math.hypot(dx, dz) / 1000).toFixed(1)} km`, W / 2, 74, 13, t.colorCss || AMBER, "center", true);
    }
    // Left cluster.
    this.panel(16, 56, 168, 104);
    this.text("SPD", 28, 84, 11, DIM); this.text(`${Math.round(fl.speed * 3.6)}`, 62, 86, 26, INK, "left", true); this.text("km/h", 118, 84, 11, DIM);
    this.text("ALT", 28, 114, 11, DIM); this.text(`${Math.max(0, Math.round(fl.pos.y))} m`, 62, 116, 17, INK, "left", true);
    this.text("V/S", 28, 140, 11, DIM); this.text(`${fl.vspeed >= 0 ? "+" : ""}${fl.vspeed.toFixed(1)} m/s`, 62, 142, 15, fl.vspeed < -4 ? RED : INK, "left", true);
    // Right cluster.
    this.panel(W - 216, 56, 200, 138);
    this.text("THR", W - 204, 80, 11, DIM); this.bar(W - 168, 70, 92, 9, fl.throttle, AMBER);
    this.text("FUEL", W - 204, 104, 11, DIM); this.bar(W - 168, 94, 92, 9, fl.fuel / 60, CYAN); this.text(`${fl.fuel.toFixed(0)} L`, W - 66, 104, 12, INK, "right");
    this.text("CARGO", W - 204, 128, 11, DIM); this.text(`${fl.cargoKg} kg`, W - 66, 128, 13, INK, "right", true);
    this.text("SCORE", W - 204, 154, 11, DIM); this.text(`${state.score}`, W - 128, 156, 17, AMBER, "left", true);
    this.text(state.clockText || "", W - 66, 156, 13, DIM, "right");
    if (state.objective) this.text(state.objective, W - 204, 182, 12, state.objectiveColor || INK);
    // Tapes.
    this.tape(W - 58, 210, 200, fl.speed * 3.6, "IAS", 0, 260);
    this.tape(16, 210, 200, Math.max(0, fl.pos.y), "ALT", 0, 400);
    // NAV scope (the cockpit panel owns the bottom edge there).
    if (state.camera !== "cockpit") this.navScope(state, W, H);
    // Cargo manifest, bottom right.
    if (state.camera !== "cockpit" && state.manifest?.length) {
      this.panel(W - 216, H - 66 - state.manifest.length * 20, 200, 50 + state.manifest.length * 20);
      this.text("MANIFEST", W - 204, H - 40 - state.manifest.length * 20, 10, DIM);
      state.manifest.forEach((m, i) => this.text(`${m.done ? "✓" : "▸"}  ${m.label}`, W - 204, H - 18 - (state.manifest.length - i) * 20 + 20, 12, m.done ? GREEN : INK));
    }
    // Banners and warnings.
    if (state.banner) {
      const b = state.banner;
      g.globalAlpha = clamp(b.age / 0.3, 0, 1) * clamp((b.ttl - b.age) / 0.5, 0, 1);
      this.text(b.title, W / 2, H * 0.3, 34, b.color || AMBER, "center", true);
      if (b.sub) this.text(b.sub, W / 2, H * 0.3 + 30, 15, INK, "center");
      g.globalAlpha = 1;
    }
    if (fl.stalled) this.text("STALL", W / 2, H * 0.42, 22, RED, "center", true);
    if (fl.onWater && fl.speed > 17 && fl.porpoise > 0.25) this.text("PORPOISING — ease the nose down", W / 2, H * 0.42, 16, RED, "center", true);
    if (state.camera === "cockpit") this.cockpitPanel(state, W, H);
  }
  navScope(state, W, H) {
    const g = this.ctx, fl = state.flight;
    const cx = 86, cy = H - 96, R = 62;
    g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fillStyle = "rgba(16,12,10,0.62)"; g.fill();
    g.strokeStyle = "rgba(245,234,217,0.25)"; g.stroke();
    g.beginPath(); g.arc(cx, cy, R * 0.55, 0, Math.PI * 2); g.strokeStyle = "rgba(245,234,217,0.12)"; g.stroke();
    const scale = R / 4200, ch = Math.cos(fl.heading), sh = Math.sin(fl.heading);
    for (const d of DOCKS) {
      const dx = d.x - fl.pos.x, dz = d.z - fl.pos.z;
      const rx = dx * ch - dz * sh, rz = dx * sh + dz * ch;
      const px = cx + clamp(rx * scale, -R + 6, R - 6), py = cy + clamp(rz * scale, -R + 6, R - 6);
      g.beginPath(); g.arc(px, py, 3.4, 0, Math.PI * 2);
      g.fillStyle = `rgb(${d.color.map((v) => Math.round(v * 255)).join(",")})`; g.fill();
    }
    g.beginPath(); g.moveTo(cx, cy - 8); g.lineTo(cx - 5, cy + 6); g.lineTo(cx + 5, cy + 6); g.closePath();
    g.fillStyle = INK; g.fill();
    this.text("NAV", cx, cy + R + 16, 10, DIM, "center");
  }
  tape(x, y, h, val, label, min, max) {
    const g = this.ctx;
    this.panel(x, y, 42, h, 8);
    g.save(); g.beginPath(); g.rect(x + 2, y + 22, 38, h - 48); g.clip();
    const mid = y + h / 2, pxPer = 1.1;
    const step = (max - min) > 300 ? 50 : 20;
    for (let v = Math.floor((val - 90) / step) * step; v < val + 90; v += step) {
      if (v < min || v > max) continue;
      const yy = mid + (val - v) * pxPer;
      g.fillStyle = "rgba(245,234,217,0.5)"; g.fillRect(x + 30, yy, 8, 1);
      this.text(`${v}`, x + 26, yy + 4, 10, DIM, "right");
    }
    g.restore();
    g.fillStyle = "rgba(16,12,10,0.9)"; g.fillRect(x + 3, mid - 11, 36, 22);
    g.strokeStyle = AMBER; g.strokeRect(x + 3, mid - 11, 36, 22);
    this.text(`${Math.round(val)}`, x + 21, mid + 5, 13, AMBER, "center", true);
    this.text(label, x + 21, y + 15, 10, DIM, "center");
  }
  cockpitPanel(state, W, H) {
    const g = this.ctx, fl = state.flight, ph = 168;
    g.fillStyle = "rgba(12,9,8,0.94)"; g.fillRect(0, H - ph, W, ph);
    g.fillStyle = "rgba(245,234,217,0.14)"; g.fillRect(0, H - ph, W, 1);
    this.text(fl.onWater ? "ON THE WATER" : "AIRBORNE", 26, H - ph + 30, 12, fl.onWater ? CYAN : GREEN);
    this.text(fl.throttle > 0.85 ? "FULL POWER" : fl.throttle > 0.1 ? "POWER ON" : "ENGINE IDLE", 26, H - ph + 52, 12, AMBER);
    if (fl.stalled) this.text("STALL", 26, H - ph + 74, 13, RED, "left", true);
    this.text(`WIND ${state.windText || ""}`, 26, H - ph + 96, 12, DIM);
    const gauges = [
      { label: "SPEED km/h", val: fl.speed * 3.6, max: 260, text: `${Math.round(fl.speed * 3.6)}`, col: CYAN },
      { label: "ALTITUDE m", val: Math.max(0, fl.pos.y), max: 500, text: `${Math.max(0, Math.round(fl.pos.y))}`, col: GREEN },
      { label: "FUEL L", val: fl.fuel, max: 60, text: `${fl.fuel.toFixed(0)}`, col: AMBER },
    ];
    gauges.forEach((gd, i) => {
      const gx = W / 2 - 190 + i * 190, gy = H - ph / 2 + 8, r = 56;
      g.beginPath(); g.arc(gx, gy, r, 0, Math.PI * 2);
      g.strokeStyle = "rgba(245,234,217,0.35)"; g.lineWidth = 2; g.stroke();
      const a = Math.PI * 0.75 + clamp(gd.val / gd.max, 0, 1) * Math.PI * 1.5;
      g.beginPath(); g.moveTo(gx, gy); g.lineTo(gx + Math.cos(a) * (r - 10), gy + Math.sin(a) * (r - 10));
      g.strokeStyle = gd.col; g.lineWidth = 3; g.stroke();
      this.text(gd.label, gx, gy + r + 18, 10, DIM, "center");
      this.text(gd.text, gx, gy + r + 36, 14, INK, "center", true);
    });
    // Throttle quadrant.
    const tx = W - 120, ty = H - ph + 26;
    this.text("THROTTLE", tx, ty, 10, DIM, "center");
    g.fillStyle = "rgba(245,234,217,0.15)"; g.fillRect(tx - 5, ty + 10, 10, 96);
    g.fillStyle = AMBER; g.fillRect(tx - 11, ty + 10 + (1 - fl.throttle) * 96 - 5, 22, 10);
    this.text(`ENG ${Math.round(fl.rpm * 100)}%`, tx, ty + 128, 11, DIM, "center");
  }
  menu(state, W, H) {
    const g = this.ctx;
    g.fillStyle = "rgba(20,10,6,0.45)"; g.fillRect(0, 0, W, H);
    this.text("GOLDEN HOUR FREIGHT", W / 2, H * 0.24, 44, AMBER, "center", true);
    this.text("Seaplane cargo over Sunspire Bay, in the last hour of light.", W / 2, H * 0.24 + 34, 15, INK, "center");
    this.text(`Best score ${state.best} · ${state.stars} ★ earned`, W / 2, H * 0.24 + 62, 13, DIM, "center");
    state.runs.forEach((r, i) => {
      const y = H * 0.42 + i * 44;
      if (i === state.menuIndex) { g.fillStyle = "rgba(255,179,92,0.16)"; g.fillRect(W / 2 - 300, y - 24, 600, 36); }
      this.text(`${r.done ? "★" : "☆"}  ${r.title}`, W / 2 - 280, y, 17, i === state.menuIndex ? AMBER : INK);
      this.text(r.sub, W / 2 + 280, y, 12, DIM, "right");
    });
    this.text("↑↓ choose · Enter fly · W/S throttle · arrows pitch & roll · A/D rudder · C camera", W / 2, H * 0.42 + state.runs.length * 44 + 26, 12, DIM, "center");
  }
  briefing(state, W, H) {
    const g = this.ctx, r = state.run;
    g.fillStyle = "rgba(20,10,6,0.55)"; g.fillRect(0, 0, W, H);
    this.panel(W / 2 - 330, H * 0.26, 660, 250, 14);
    this.text(r.title, W / 2, H * 0.26 + 52, 26, AMBER, "center", true);
    r.brief.forEach((line, i) => this.text(line, W / 2, H * 0.26 + 92 + i * 24, 14, INK, "center"));
    this.text("Enter — cast off", W / 2, H * 0.26 + 218, 13, GREEN, "center", true);
  }
}
