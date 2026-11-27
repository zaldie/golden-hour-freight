// controls.js — hands and thumbs for Golden Hour Freight.
// One job: turn keyboard, gamepad-ish keys and touch into one
// input object the flight model reads: throttle, pitch, roll,
// yaw, plus the camera and brake keys as edge events.

export class Controls {
  constructor(canvas) {
    this.keys = new Set();
    this.input = { throttle: 0, pitch: 0, roll: 0, yaw: 0 };
    this.events = [];
    addEventListener("keydown", (e) => {
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " "].includes(e.key)) e.preventDefault();
      if (!e.repeat) {
        this.keys.add(e.key.length === 1 ? e.key.toLowerCase() : e.key);
        if (e.key === " ") this.events.push("brake");
        if (e.key.toLowerCase() === "c") this.events.push("camera");
        if (e.key.toLowerCase() === "l") this.events.push("lamp");
        if (e.key === "Enter") this.events.push("confirm");
        if (e.key.toLowerCase() === "r") this.events.push("reset");
        if (e.key === "Escape") this.events.push("menu");
      }
    });
    addEventListener("keyup", (e) => this.keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key));
    // Touch: left half steers, right half is the throttle slider.
    this.touch = { steer: null, thr: null };
    const pos = (t) => ({ x: t.clientX / innerWidth, y: t.clientY / innerHeight });
    canvas.addEventListener("touchstart", (e) => {
      for (const t of e.changedTouches) {
        const p = pos(t);
        if (p.x < 0.5 && this.touch.steer === null) this.touch.steer = { id: t.identifier, ...p };
        else if (this.touch.thr === null) this.touch.thr = { id: t.identifier, y0: p.y, thr: this.input.throttle };
      }
      if (e.cancelable) e.preventDefault();
    }, { passive: false });
    canvas.addEventListener("touchmove", (e) => {
      for (const t of e.changedTouches) {
        const p = pos(t);
        if (this.touch.steer?.id === t.identifier) { this.touch.steer.x = p.x; this.touch.steer.y = p.y; }
        if (this.touch.thr?.id === t.identifier) this.touch.thr.y = p.y;
      }
      if (e.cancelable) e.preventDefault();
    }, { passive: false });
    const end = (e) => {
      for (const t of e.changedTouches) {
        if (this.touch.steer?.id === t.identifier) { this.touch.steer = null; this.events.push("confirm"); }
        if (this.touch.thr?.id === t.identifier) this.touch.thr = null;
      }
    };
    canvas.addEventListener("touchend", end);
    canvas.addEventListener("touchcancel", end);
  }
  poll(dt) {
    const k = this.keys, inp = this.input;
    const thrRate = 0.55;
    if (k.has("w") || k.has("W")) inp.throttle = Math.min(1, inp.throttle + dt * thrRate);
    if (k.has("s") || k.has("S")) inp.throttle = Math.max(0, inp.throttle - dt * thrRate);
    if (this.touch.thr) inp.throttle = Math.max(0, Math.min(1, this.touch.thr.thr + (this.touch.thr.y0 - this.touch.thr.y) * 1.6));
    const tPitch = (k.has("ArrowUp") ? 1 : 0) + (k.has("ArrowDown") ? -1 : 0);
    const tRoll = (k.has("ArrowLeft") ? 1 : 0) + (k.has("ArrowRight") ? -1 : 0);
    const tYaw = (k.has("a") ? -1 : 0) + (k.has("d") ? 1 : 0);
    let pitch = tPitch, roll = tRoll, yaw = tYaw;
    if (this.touch.steer) {
      roll = Math.max(-1, Math.min(1, (0.25 - this.touch.steer.x) * 4));
      pitch = Math.max(-1, Math.min(1, (this.touch.steer.y - 0.7) * 3));
    }
    inp.pitch += (pitch - inp.pitch) * Math.min(1, dt * 7);
    inp.roll += (roll - inp.roll) * Math.min(1, dt * 7);
    inp.yaw += (yaw - inp.yaw) * Math.min(1, dt * 7);
    if (this.keys.has(" ")) { inp.throttle = Math.max(0, inp.throttle - dt * 1.4); }
    return inp;
  }
  drainEvents() { const e = this.events; this.events = []; return e; }
}
