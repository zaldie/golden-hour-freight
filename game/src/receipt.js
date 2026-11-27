// receipt.js — the harbourmaster's receipt in Golden Hour
// Freight. One job: the result screen — what the run paid, how
// the water landings scored, and the route flown drawn as a
// chart of the bay with every dock on it.

import { DOCKS, WORLD_HALF } from "./lagoon.js";
import { clamp } from "./flight.js";

export function drawReceipt(ctx, canvas, res, run) {
  const W = canvas.clientWidth, H = canvas.clientHeight, dpr = devicePixelRatio || 1;
  if (canvas.width !== W * dpr) { canvas.width = W * dpr; canvas.height = H * dpr; }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = "rgba(18,10,7,0.78)"; ctx.fillRect(0, 0, W, H);
  const pw = Math.min(780, W - 40), ph = Math.min(520, H - 40);
  const x0 = (W - pw) / 2, y0 = (H - ph) / 2;
  ctx.beginPath(); ctx.roundRect(x0, y0, pw, ph, 14);
  ctx.fillStyle = "rgba(24,16,12,0.97)"; ctx.fill();
  ctx.strokeStyle = "rgba(255,179,92,0.4)"; ctx.stroke();
  const T = (s, x, y, size, col = "#f5ead9", align = "left", bold = false) => {
    ctx.font = `${bold ? "700 " : ""}${size}px system-ui, sans-serif`;
    ctx.fillStyle = col; ctx.textAlign = align; ctx.fillText(s, x, y);
  };
  T(res.failed ? "RUN FAILED" : "FREIGHT SIGNED FOR", x0 + pw / 2, y0 + 46, 25, res.failed ? "#ff7a5c" : "#ffb35c", "center", true);
  T(run.title, x0 + pw / 2, y0 + 72, 14, "#c9a87e", "center");
  // The chart: bay, docks, and the route flown.
  const mx = x0 + 36, my = y0 + 96, mw = pw * 0.44, mh = ph - 190;
  ctx.fillStyle = "rgba(127,212,255,0.07)"; ctx.fillRect(mx, my, mw, mh);
  ctx.strokeStyle = "rgba(245,234,217,0.25)"; ctx.strokeRect(mx, my, mw, mh);
  const px = (wx) => mx + (wx + WORLD_HALF) / (WORLD_HALF * 2) * mw;
  const py = (wz) => my + (wz + WORLD_HALF) / (WORLD_HALF * 2) * mh;
  for (const d of DOCKS) {
    ctx.beginPath(); ctx.arc(px(d.x), py(d.z), 4, 0, Math.PI * 2);
    ctx.fillStyle = `rgb(${d.color.map((v) => Math.round(v * 255)).join(",")})`; ctx.fill();
    T(d.name.split(" ")[0], px(d.x) + 8, py(d.z) + 4, 10, "#c9a87e");
  }
  if (res.trail?.length > 1) {
    ctx.beginPath();
    res.trail.forEach(([wx, wz], i) => { const X = px(wx), Y = py(wz); i === 0 ? ctx.moveTo(X, Y) : ctx.lineTo(X, Y); });
    ctx.strokeStyle = "#ffb35c"; ctx.lineWidth = 1.6; ctx.stroke();
  }
  // The ledger lines.
  const lx = x0 + pw * 0.52, ly = y0 + 118;
  const rows = [
    ["Base freight", res.base],
    ["Gentle water bonus", res.gentle],
    ["On-time bonus", res.timeBonus],
    ["Fuel saved", res.fuelBonus],
    ["Ring bonus", res.ringBonus || 0],
  ];
  rows.forEach(([label, v], i) => {
    T(label, lx, ly + i * 27, 14, "#c9a87e");
    T(`${v > 0 ? "+" : ""}${v}`, x0 + pw - 36, ly + i * 27, 14, v > 0 ? "#8fe3a0" : "#f5ead9", "right", true);
  });
  const ty = ly + rows.length * 27 + 14;
  ctx.fillStyle = "rgba(245,234,217,0.2)"; ctx.fillRect(lx, ty - 16, pw * 0.48 - 36, 1);
  T("TOTAL", lx, ty + 12, 16, "#f5ead9", "left", true);
  T(`${res.total}`, x0 + pw - 36, ty + 12, 20, "#ffb35c", "right", true);
  T(`Best ${res.best} · Banked ${res.banked}`, lx, ty + 38, 12, "#c9a87e");
  const stars = res.failed ? 0 : (res.total >= run.star3 ? 3 : res.total >= run.star2 ? 2 : res.total > 0 ? 1 : 0);
  T("★".repeat(stars) + "☆".repeat(3 - stars), x0 + pw / 2, y0 + ph - 58, 26, "#ffb35c", "center");
  if (res.note) T(res.note, x0 + pw / 2, y0 + ph - 32, 13, res.failed ? "#ff7a5c" : "#8fe3a0", "center");
  T("Enter — back to the harbour board", x0 + pw / 2, y0 + ph - 12, 11, "#c9a87e", "center");
  return clamp;
}
