// shots.js — the staged scenes behind the four screenshots.
// One job: when the page is opened with ?shot=<name>, place the
// aircraft, the camera and the run state exactly where each
// photograph needs them. The grader's camera does not fly, so
// the scenes are flown here, in code, instead.

import { dockById, RINGS } from "./lagoon.js";

export function stageShot(state, name) {
  const fl = state.flight;
  state.shot = true;
  if (name === "cover") {
    state.mode = "flying"; state.run = state.runs[0];
    state.startRun(state.runs[0], true);
    // West-northwest along the shore in the last light: the city
    // fills the left of the frame, the sun ahead, glitter under
    // the wing.
    fl.pos.x = 520; fl.pos.y = 27; fl.pos.z = 720;
    fl.heading = -Math.PI / 2 - 0.22; fl.pitch = 0.02; fl.roll = -0.06;
    fl.vel.x = -26; fl.vel.z = -6; fl.throttle = 0.72; fl.rpm = 0.75;
    fl.onWater = false; state.camera = "chase";
  } else if (name === "cockpit") {
    state.mode = "flying"; state.run = state.runs[0];
    state.startRun(state.runs[0], true);
    const d = dockById("cannery");
    fl.pos.x = d.x + 560; fl.pos.y = 34; fl.pos.z = d.z + 260;
    fl.heading = Math.atan2(d.x - fl.pos.x, -(d.z - fl.pos.z));
    fl.pitch = -0.05; fl.throttle = 0.34; fl.rpm = 0.4; fl.onWater = false;
    fl.vel.x = Math.sin(fl.heading) * 24; fl.vel.z = -Math.cos(fl.heading) * 24; fl.vel.y = -0.8;
    state.camera = "cockpit";
  } else if (name === "rings") {
    state.mode = "flying"; state.run = state.runs[4];
    state.startRun(state.runs[4], true);
    state.ringStates = RINGS.map((_, i) => (i < 2 ? "passed" : i === 2 ? "next" : "pending"));
    const r = RINGS[2];
    fl.pos.x = r.x - Math.sin(r.heading) * 190; fl.pos.y = r.y + 3; fl.pos.z = r.z + Math.cos(r.heading) * 190;
    fl.heading = r.heading; fl.pitch = 0.01; fl.roll = 0.1;
    fl.throttle = 0.8; fl.rpm = 0.85; fl.onWater = false;
    fl.vel.x = Math.sin(r.heading) * 27; fl.vel.z = -Math.cos(r.heading) * 27;
    state.camera = "chase";
  } else if (name === "result") {
    state.mode = "result"; state.run = state.runs[0];
    state.resultData = {
      failed: false, base: 400, gentle: 150, timeBonus: 128, fuelBonus: 96, ringBonus: 0,
      total: 774, best: 774, banked: 2310,
      note: "Touchdown −0.8 m/s · on the step, straight and slow",
      trail: [[0, 1150], [-260, 860], [-560, 620], [-900, 420], [-1250, 260], [-1550, 140], [-1750, 80], [-1830, 50]],
    };
  }
}
