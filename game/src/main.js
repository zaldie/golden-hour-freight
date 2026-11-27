// main.js — Golden Hour Freight, the game itself. One job:
// hold the state (harbour board, briefing, flying, the
// harbourmaster's receipt), step the flight model, judge the
// water landings and the docking, and hand the renderer and the
// HUD one honest state object every frame.

import { Flight, clamp } from "./flight.js";
import { Renderer } from "./render.js";
import { Hud } from "./hud.js";
import { Controls } from "./controls.js";
import { Sound } from "./sound.js";
import { RUNS } from "./runs.js";
import { DOCKS, dockById, RINGS, terrainHeight, WATER_Y } from "./lagoon.js";
import { drawReceipt } from "./receipt.js";
import { stageShot } from "./shots.js";

const SAVE_KEY = "golden-hour-freight-save-v1";
const canvas = document.getElementById("gl");
const fxCanvas = document.getElementById("fx");
const save = (() => {
  try { return JSON.parse(localStorage.getItem(SAVE_KEY)) || {}; } catch { return {}; }
})();
save.best = save.best || {}; save.banked = save.banked || 0; save.stars = save.stars || 0;

const state = {
  mode: "menu", runs: RUNS, menuIndex: 0, run: null,
  flight: new Flight(), camera: "chase", score: 0,
  manifest: [], target: null, ringStates: null, ringIndex: 0,
  banner: null, elapsed: 0, trail: [], trailClock: 0,
  resultData: null, shot: false, best: Math.max(0, ...Object.values(save.best)),
  stars: save.stars, windText: "W 4 m/s", clockText: "", objective: "", objectiveColor: null,
};
const renderer = new Renderer(canvas);
const hud = new Hud(fxCanvas);
const controls = new Controls(fxCanvas);
const sound = new Sound();

function persist() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* private mode */ }
}
function banner(title, sub, color) { state.banner = { title, sub, color, age: 0, ttl: 2.6 }; }

state.startRun = (run, silent = false) => {
  const from = dockById(run.from);
  state.flight.reset(from.x, from.z, from.heading);
  state.flight.cargoKg = run.cargoKg;
  state.elapsed = 0; state.score = 0; state.trail = [];
  state.ringIndex = 0;
  state.ringStates = run.rings ? RINGS.map((_, i) => (i === 0 ? "next" : "pending")) : null;
  state.manifest = run.stops.map((id) => ({ dockId: id, label: dockById(id).name, done: false }));
  if (run.rings) state.manifest.unshift({ dockId: "rings", label: "Six golden gates", done: false });
  state.updateTarget();
  if (!silent) banner(run.title, run.sub, "#ffb35c");
};
state.updateTarget = () => {
  if (state.run?.rings && state.ringIndex < RINGS.length) {
    const r = RINGS[state.ringIndex];
    state.target = { x: r.x, z: r.z, name: `Gate ${state.ringIndex + 1}`, colorCss: "#ffb35c" };
    state.objective = `Gate ${state.ringIndex + 1} of 6`;
    return;
  }
  const next = state.manifest.find((m) => !m.done && m.dockId !== "rings");
  if (next) {
    const d = dockById(next.dockId);
    state.target = { x: d.x, z: d.z, name: d.name, colorCss: "#ffb35c" };
    state.objective = `Deliver to ${d.name}`;
  } else { state.target = null; state.objective = ""; }
};

function finishRun(failed, note) {
  const fl = state.flight, run = state.run;
  const gentle = failed ? 0 : state.gentleBonus || 0;
  const timeBonus = failed || !run.par ? 0 : Math.max(0, Math.round((run.par - state.elapsed) * 0.55));
  const fuelBonus = failed ? 0 : Math.round(fl.fuel * 1.6);
  const total = failed ? 0 : state.score + gentle + timeBonus + fuelBonus;
  const prevBest = save.best[run.id] || 0;
  if (total > prevBest) save.best[run.id] = total;
  if (!failed) save.banked += total;
  const stars = failed ? 0 : (total >= run.star3 ? 3 : total >= run.star2 ? 2 : total > 0 ? 1 : 0);
  save.stars = RUNS.reduce((s, r) => s + ((save.best[r.id] || 0) >= r.star3 ? 3 : (save.best[r.id] || 0) >= r.star2 ? 2 : (save.best[r.id] || 0) > 0 ? 1 : 0), 0);
  persist();
  state.best = Math.max(0, ...Object.values(save.best)); state.stars = save.stars;
  state.resultData = {
    failed, base: state.score, gentle, timeBonus, fuelBonus,
    ringBonus: state.ringScore || 0, total, best: save.best[run.id] || 0,
    banked: save.banked, note, trail: state.trail,
  };
  state.mode = "result";
  if (!failed) sound.bell();
}

function step(dt) {
  const fl = state.flight;
  if (state.banner) { state.banner.age += dt; if (state.banner.age > state.banner.ttl) state.banner = null; }
  if (state.mode !== "flying") return;
  state.elapsed += dt;
  const wind = { x: -2.4 + Math.sin(state.elapsed * 0.23) * 0.9, z: 0.7 };
  state.windText = `W ${Math.round(4 + Math.sin(state.elapsed * 0.23) * 1.5)} m/s`;
  const mm = Math.floor(state.elapsed / 60), ss = Math.floor(state.elapsed % 60);
  state.clockText = `${mm}:${String(ss).padStart(2, "0")}`;
  const wasAir = !fl.onWater;
  const prevVs = fl.vel.y;
  // In a staged screenshot the aircraft holds its staged trim:
  // no live input, the throttle stays where the scene put it.
  const input = state.shot ? { throttle: fl.throttle, pitch: 0, roll: 0, yaw: 0 } : controls.poll(dt);
  fl.step(dt, input, wind);
  sound.update(fl.rpm, fl.speed, fl.spray, dt);
  // A water touchdown: judge the gentleness by the sink rate.
  if (wasAir && fl.onWater) {
    sound.splash();
    const sink = Math.abs(prevVs);
    if (sink > 5.2) { fl.crashed = true; }
    else state.gentleBonus = sink < 1.2 ? 150 : sink < 2.4 ? 75 : 25;
  }
  if (fl.crashed) { sound.thud(); finishRun(true, "She came down too hard — the harbourmaster shakes his head."); return; }
  // Trail for the receipt chart.
  state.trailClock += dt;
  if (state.trailClock > 1.6) { state.trailClock = 0; state.trail.push([Math.round(fl.pos.x), Math.round(fl.pos.z)]); }
  // Rings.
  if (state.ringStates && state.ringIndex < RINGS.length) {
    const r = RINGS[state.ringIndex];
    const d = Math.hypot(fl.pos.x - r.x, fl.pos.y - r.y, fl.pos.z - r.z);
    if (d < 19) {
      state.ringStates[state.ringIndex] = "passed";
      state.ringIndex++; state.ringScore = (state.ringScore || 0) + 60; state.score += 60;
      sound.ringDing();
      banner(`Gate ${state.ringIndex} of 6`, state.ringIndex >= 6 ? "All gates — now bring her home" : "+60", "#ffb35c");
      if (state.ringIndex >= RINGS.length) {
        const m = state.manifest.find((x) => x.dockId === "rings"); if (m) m.done = true;
      }
      state.updateTarget();
    }
  }
  // Docking: on the water, slow, close, engine low.
  const next = state.manifest.find((m) => !m.done && m.dockId !== "rings");
  if (next && fl.onWater && fl.speed < 2.4 && fl.throttle < 0.3) {
    const d = dockById(next.dockId);
    if (Math.hypot(fl.pos.x - d.x, fl.pos.z - d.z) < 60) {
      next.done = true; state.score += 400;
      banner("FREIGHT SIGNED FOR", `${d.name} · +400`, "#8fe3a0");
      sound.bell();
      if (state.manifest.every((m) => m.done)) {
        finishRun(false, `Touchdown ${state.gentleBonus >= 150 ? "like a feather" : "accepted"} · ${state.clockText} on the clock`);
        return;
      }
      state.updateTarget();
    }
  }
  // Beaching or striking land ends the run.
  if (terrainHeight(fl.pos.x, fl.pos.z) > WATER_Y + 0.4 && fl.pos.y <= terrainHeight(fl.pos.x, fl.pos.z) + 1.3) {
    finishRun(true, "Beached. The tide and the harbourmaster will both have words.");
  }
}

function handleEvents() {
  for (const ev of controls.drainEvents()) {
    sound.ensure();
    if (ev === "camera" && state.mode === "flying") state.camera = state.camera === "chase" ? "cockpit" : "chase";
    if (ev === "menu" && state.mode === "flying") { state.mode = "menu"; }
    if (ev === "reset" && state.mode === "flying") state.startRun(state.run);
    if (ev === "confirm") {
      if (state.mode === "menu") { state.run = RUNS[state.menuIndex]; state.mode = "briefing"; }
      else if (state.mode === "briefing") { state.mode = "flying"; state.startRun(state.run); }
      else if (state.mode === "result") { state.mode = "menu"; }
    }
  }
  if (state.mode === "menu") {
    if (controls.keys.has("ArrowDown")) { state.menuIndex = Math.min(RUNS.length - 1, state.menuIndex + 1); controls.keys.delete("ArrowDown"); }
    if (controls.keys.has("ArrowUp")) { state.menuIndex = Math.max(0, state.menuIndex - 1); controls.keys.delete("ArrowUp"); }
  }
}

window.__ghf = state; // a handle for automated flight checks

// Screenshot staging: ?shot=cover|cockpit|rings|result
const shotName = new URLSearchParams(location.search).get("shot");
if (shotName) stageShot(state, shotName);

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  handleEvents();
  step(dt);
  const renderState = { ...state, rings: state.ringStates };
  renderer.render(renderState, dt);
  if (state.mode === "result" && state.resultData) {
    hud.draw({ ...state, mode: "flying", flight: state.flight });
    drawReceipt(hud.ctx, fxCanvas, state.resultData, state.run);
  } else {
    hud.draw(state);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
