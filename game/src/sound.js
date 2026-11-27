// sound.js — every sound in Golden Hour Freight is synthesised
// live with WebAudio: a radial engine that lope-idles on the
// water, wind that rises with speed, spray hiss on the step, a
// soft splash on touchdown, and the harbour bell when freight is
// signed for. No audio files, no network.

export class Sound {
  constructor() {
    this.ctx = null; this.muted = false;
  }
  ensure() {
    if (this.ctx) { if (this.ctx.state === "suspended") this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain(); this.master.gain.value = 0.5;
    this.master.connect(ctx.destination);
    // Engine: two detuned saws through a lowpass, pitch follows rpm.
    this.engOsc = [ctx.createOscillator(), ctx.createOscillator()];
    this.engGain = ctx.createGain(); this.engGain.gain.value = 0;
    const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 420; lp.Q.value = 2;
    for (const o of this.engOsc) { o.type = "sawtooth"; o.frequency.value = 55; o.connect(lp); o.start(); }
    lp.connect(this.engGain); this.engGain.connect(this.master);
    this.engLP = lp;
    // Wind + spray: filtered noise, two bands.
    const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noise = ctx.createBufferSource(); this.noise.buffer = buf; this.noise.loop = true;
    this.windGain = ctx.createGain(); this.windGain.gain.value = 0;
    const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 700; bp.Q.value = 0.6;
    this.noise.connect(bp); bp.connect(this.windGain); this.windGain.connect(this.master);
    this.noise.start();
    this.sprayGain = ctx.createGain(); this.sprayGain.gain.value = 0;
    const hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 2400;
    const n2 = ctx.createBufferSource(); n2.buffer = buf; n2.loop = true; n2.playbackRate.value = 0.7;
    n2.connect(hp); hp.connect(this.sprayGain); this.sprayGain.connect(this.master);
    n2.start();
  }
  update(rpm, speed, spray, dt) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const f = 48 + rpm * 95;
    this.engOsc[0].frequency.setTargetAtTime(f, t, 0.08);
    this.engOsc[1].frequency.setTargetAtTime(f * 1.5 + 3, t, 0.08);
    this.engLP.frequency.setTargetAtTime(300 + rpm * 700, t, 0.1);
    this.engGain.gain.setTargetAtTime(this.muted ? 0 : 0.05 + rpm * 0.13, t, 0.1);
    this.windGain.gain.setTargetAtTime(this.muted ? 0 : Math.min(0.16, speed * 0.0022), t, 0.15);
    this.sprayGain.gain.setTargetAtTime(this.muted ? 0 : spray * 0.11, t, 0.08);
  }
  blip(freq, dur, vol, type = "sine") {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    o.connect(g); g.connect(this.master);
    o.start(); o.stop(ctx.currentTime + dur);
  }
  splash() { this.blip(180, 0.35, 0.2, "triangle"); this.blip(90, 0.5, 0.16, "sine"); }
  bell() { this.blip(880, 0.7, 0.14); setTimeout(() => this.blip(1174, 0.9, 0.12), 130); }
  ringDing() { this.blip(1320, 0.4, 0.13); }
  thud() { this.blip(60, 0.3, 0.3, "sine"); }
}
