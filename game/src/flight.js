// flight.js — the seaplane flight model for Golden Hour
// Freight. One job: step the aircraft. A heavy twin-float
// freighter: honest stall, a porpoising step on the water, hull
// drag that lets go all at once at flying speed, and cargo
// weight that the wings genuinely feel.

import { terrainHeight, WATER_Y } from "./lagoon.js";

const D2R = Math.PI / 180;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;

export class Flight {
  constructor() { this.reset(0, 1150, Math.PI); }
  reset(x, z, heading) {
    this.pos = { x, y: WATER_Y + 1.1, z };
    this.vel = { x: 0, y: 0, z: 0 };
    this.heading = heading; this.pitch = 0; this.roll = 0;
    this.throttle = 0; this.rpm = 0;
    this.fuel = 60; this.cargoKg = 0;
    this.onWater = true; this.stalled = false; this.crashed = false;
    this.sinkRate = 0; this.touchVs = 0; this.touchSpeed = 0;
    this.porpoise = 0; this.spray = 0;
  }
  get speed() { return Math.hypot(this.vel.x, this.vel.z); }
  get vspeed() { return this.vel.y; }
  get fwd() { return [Math.sin(this.heading), -Math.cos(this.heading)]; }
  step(dt, input, wind) {
    if (this.crashed) return;
    const mass = 2400 + this.cargoKg; // kg; lift and thrust scale off it
    const heavy = mass / 2400;
    this.throttle = clamp(input.throttle, 0, 1);
    this.rpm = lerp(this.rpm, this.throttle, dt * 1.6);
    if (this.fuel <= 0) this.rpm = Math.max(0, this.rpm - dt * 0.4);
    this.fuel = Math.max(0, this.fuel - dt * this.rpm * 0.055);

    const [fx, fz] = this.fwd;
    const fwdSpeed = this.vel.x * fx + this.vel.z * fz;
    const spd = this.speed;
    const ground = terrainHeight(this.pos.x, this.pos.z);
    const floorY = Math.max(ground, WATER_Y) + 1.1;
    this.onWater = this.pos.y <= WATER_Y + 1.25 && ground < WATER_Y - 0.5;

    // Steering: rudder on the water, aileron authority in the air.
    const steerAuth = this.onWater ? clamp(spd / 14, 0, 1) * 0.5 : clamp(spd / 40, 0.15, 1);
    this.heading += input.yaw * steerAuth * dt * (this.onWater ? 0.55 : 0.28) * (1 + Math.abs(this.roll) * 0.4);
    const targetRoll = this.onWater ? 0 : input.roll * 52 * D2R;
    this.roll = lerp(this.roll, targetRoll, dt * (this.onWater ? 4 : 2.2));
    // Bank turns the nose, as it should.
    if (!this.onWater) this.heading += -Math.sin(this.roll) * dt * 0.55 * clamp(spd / 45, 0.3, 1.2);

    // Pitch: on the step, too much nose at speed porpoises.
    const targetPitch = input.pitch * (this.onWater ? 10 : 16) * D2R;
    this.pitch = lerp(this.pitch, targetPitch, dt * 2.6);
    if (this.onWater && spd > 16 && this.pitch > 7 * D2R) {
      this.porpoise = Math.min(1, this.porpoise + dt * 1.4);
    } else this.porpoise = Math.max(0, this.porpoise - dt * 0.8);
    const bounce = this.porpoise > 0.03 ? Math.sin(this.porpoise * 22) * this.porpoise * 0.5 : 0;

    // Forces.
    const thrust = this.rpm * 26000 / heavy;
    let ax = fx * thrust / mass * 3.4, az = fz * thrust / mass * 3.4;
    const liftSpeed = Math.max(0, fwdSpeed);
    const cl = clamp(liftSpeed / 30, 0, 1.35);
    this.stalled = !this.onWater && liftSpeed < 21 && this.pos.y > floorY + 2;
    let lift = cl * 9.81 * (this.stalled ? 0.45 : 1) * (1 + Math.max(0, this.pitch) * 0.9);
    let ay = lift - 9.81 + (this.stalled ? -3.2 : 0);
    ay += input.pitch * clamp(spd / 35, 0, 1) * 5.2 * (this.onWater ? 0.25 : 1);
    // Drag: airframe, plus the hull while it is in the water.
    const dragK = 0.0035 + Math.max(0, this.pitch) * 0.01;
    ax += -this.vel.x * dragK * spd * 0.14; az += -this.vel.z * dragK * spd * 0.14;
    if (this.onWater) {
      const hull = clamp(1.2 - spd / 26, 0.12, 1.2); // the step lets go
      ax += -fx * fwdSpeed * hull * 0.55; az += -fz * fwdSpeed * hull * 0.55;
      this.spray = clamp(spd / 30, 0, 1) * (0.5 + this.porpoise);
      ay += bounce * 6;
    } else this.spray = Math.max(0, this.spray - dt * 2);

    this.vel.x += (ax + wind.x * 0.12) * dt;
    this.vel.z += (az + wind.z * 0.12) * dt;
    this.vel.y += ay * dt;
    if (this.onWater) this.vel.y = lerp(this.vel.y, bounce * 2, dt * 6);
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    this.pos.y += this.vel.y * dt;
    this.sinkRate = this.vel.y;

    // Contact: water is a floor you can settle on; land is not.
    if (this.pos.y <= floorY) {
      const wasAir = !this.onWater && this.vel.y < -0.5;
      this.pos.y = floorY;
      if (wasAir) { this.touchVs = this.vel.y; this.touchSpeed = spd; }
      this.vel.y = Math.max(0, this.vel.y);
      if (ground >= WATER_Y - 0.5 && spd > 4) this.crashed = true; // beached it
    }
    if (this.pos.y > 900) { this.pos.y = 900; this.vel.y = Math.min(0, this.vel.y); }
    const R = 6600;
    this.pos.x = clamp(this.pos.x, -R, R); this.pos.z = clamp(this.pos.z, -R, R);
  }
}
