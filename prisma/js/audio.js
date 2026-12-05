// PRISMA — audio procédural (Web Audio) : effets et musique générative
const PENTA = [0, 3, 5, 7, 10, 12, 15, 17, 19, 22, 24];
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

export class Audio {
  constructor() {
    this.ctx = null; this.sfxOn = true; this.musicOn = true;
    this.last = {}; this.intensity = 0; this.musicPlaying = false; this.step = 0; this.nextT = 0;
  }
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    try { this.ctx = new AC(); } catch (e) { return; }
    const c = this.ctx;
    this.comp = c.createDynamicsCompressor(); this.comp.threshold.value = -14; this.comp.ratio.value = 6;
    this.comp.connect(c.destination);
    this.sfx = c.createGain(); this.sfx.gain.value = this.sfxOn ? 0.55 : 0; this.sfx.connect(this.comp);
    this.mus = c.createGain(); this.mus.gain.value = this.musicOn ? 0.32 : 0; this.mus.connect(this.comp);
    // réverbe simple par délai filtré
    this.dl = c.createDelay(1); this.dl.delayTime.value = 0.27;
    this.fb = c.createGain(); this.fb.gain.value = 0.38;
    this.dlf = c.createBiquadFilter(); this.dlf.type = 'lowpass'; this.dlf.frequency.value = 2200;
    this.dl.connect(this.dlf); this.dlf.connect(this.fb); this.fb.connect(this.dl); this.dlf.connect(this.mus);
    this.send = c.createGain(); this.send.gain.value = 0.5; this.send.connect(this.dl);
    // bruit
    const len = c.sampleRate * 0.5, b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = b;
    setInterval(() => this.tick(), 40);
  }
  setSfx(on) { this.sfxOn = on; if (this.sfx) this.sfx.gain.value = on ? 0.55 : 0; }
  setMusic(on) { this.musicOn = on; if (this.mus) this.mus.gain.value = on ? 0.32 : 0; }
  ok(name, gap = 0.03) {
    if (!this.ctx || !this.sfxOn) return false;
    const t = this.ctx.currentTime; if (this.last[name] && t - this.last[name] < gap) return false;
    this.last[name] = t; return true;
  }
  tone(f, dur, type = 'sine', vol = 0.3, slide = 0, out, at = 0) {
    const c = this.ctx, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, f * slide), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(out || this.sfx); o.start(t); o.stop(t + dur + 0.05);
    return g;
  }
  noise(dur, vol = 0.2, freq = 2000, q = 1, type = 'bandpass', out, at = 0) {
    const c = this.ctx, t = c.currentTime + at, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noiseBuf; f.type = type; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(out || this.sfx); s.start(t); s.stop(t + dur + 0.05);
  }
  // ---- effets ----
  launch() { if (this.ok('launch', 0.05)) this.tone(520 + Math.random() * 80, 0.09, 'triangle', 0.08, 1.8); }
  hit(crit) { if (!this.ok('hit', 0.035)) return; this.tone(crit ? 900 : 300 + Math.random() * 120, 0.07, 'square', crit ? 0.07 : 0.04, 0.5); this.noise(0.04, 0.08, 3000, 2); }
  wall() { if (this.ok('wall', 0.06)) this.tone(180, 0.05, 'sine', 0.06, 0.7); }
  kill(big) {
    if (!this.ok('kill', 0.04)) return;
    this.noise(big ? 0.4 : 0.15, big ? 0.35 : 0.14, big ? 600 : 1400, 0.8);
    this.tone(big ? 160 : 420 + Math.random() * 200, big ? 0.5 : 0.14, 'sawtooth', big ? 0.12 : 0.05, 0.25);
  }
  catchOrb(combo) {
    if (!this.ok('catch', 0.03)) return;
    const n = 72 + PENTA[Math.min(combo, PENTA.length - 1)];
    this.tone(mtof(n), 0.25, 'triangle', 0.16, 1, this.sfx); this.tone(mtof(n + 12), 0.18, 'sine', 0.08);
    this.tone(mtof(n), 0.3, 'sine', 0.06, 1, this.send);
  }
  gem(chain) { if (this.ok('gem', 0.045)) this.tone(mtof(84 + PENTA[chain % 8]), 0.08, 'sine', 0.05); }
  react(i = 0) {
    if (!this.ok('react', 0.08)) return;
    const base = [60, 63, 65, 67, 70, 72][i % 6];
    [0, 7, 12, 16].forEach((s, k) => this.tone(mtof(base + s), 0.5, 'sawtooth', 0.04, 1, this.send, k * 0.02));
    this.noise(0.35, 0.18, 900, 0.7, 'lowpass');
  }
  boom() { if (this.ok('boom', 0.06)) { this.noise(0.5, 0.4, 400, 0.6, 'lowpass'); this.tone(90, 0.4, 'sine', 0.3, 0.4); } }
  zap() { if (this.ok('zap', 0.05)) { this.tone(1400, 0.12, 'sawtooth', 0.05, 0.3); this.noise(0.08, 0.08, 5000, 3); } }
  beam() { if (this.ok('beam', 0.2)) { this.tone(220, 0.6, 'sawtooth', 0.12, 3); this.tone(110, 0.6, 'square', 0.06, 2); this.noise(0.6, 0.12, 2500, 0.5); } }
  hurt() { if (this.ok('hurt', 0.12)) { this.tone(120, 0.3, 'square', 0.18, 0.4); this.noise(0.25, 0.25, 300, 0.5, 'lowpass'); } }
  levelUp() { if (!this.ok('lvl', 0.2)) return; [0, 4, 7, 12, 16, 19].forEach((s, i) => this.tone(mtof(72 + s), 0.35, 'triangle', 0.12, 1, null, i * 0.055)); }
  pick() { if (this.ok('pick', 0.05)) { this.tone(880, 0.12, 'triangle', 0.12, 1.5); this.tone(1320, 0.18, 'sine', 0.08, 1, this.send, 0.04); } }
  click() { if (this.ok('click', 0.04)) this.tone(660, 0.06, 'triangle', 0.08, 1.4); }
  roar() { if (this.ok('roar', 0.5)) { this.tone(70, 1.6, 'sawtooth', 0.22, 0.5); this.tone(73, 1.6, 'sawtooth', 0.18, 0.45); this.noise(1.4, 0.3, 200, 0.5, 'lowpass'); } }
  shield() { if (this.ok('shield', 0.07)) this.tone(1800, 0.06, 'square', 0.04, 0.6); }
  shoot() { if (this.ok('shoot', 0.12)) this.tone(240, 0.15, 'sawtooth', 0.05, 0.5); }
  ult() {
    if (!this.ok('ult', 0.5)) return;
    this.tone(55, 1.2, 'sawtooth', 0.25, 4); this.noise(1.0, 0.35, 1200, 0.4, 'bandpass');
    [0, 7, 12, 19, 24, 31].forEach((s, i) => this.tone(mtof(60 + s), 0.9, 'triangle', 0.1, 1, this.send, 0.08 + i * 0.05));
  }
  say() { if (this.ok('say', 0.3)) { this.tone(110, 0.6, 'sawtooth', 0.08, 0.7, this.send); this.tone(116, 0.6, 'sawtooth', 0.06, 0.7, this.send); } }
  event() { if (this.ok('event', 0.5)) [0, 5, 10, 15].forEach((s, i) => this.tone(mtof(67 + s), 0.4, 'sine', 0.1, 1, this.send, i * 0.07)); }
  win() { [0, 4, 7, 11, 12, 16, 19, 24].forEach((s, i) => this.tone(mtof(64 + s), 0.6, 'triangle', 0.12, 1, this.send, i * 0.09)); }
  lose() { [12, 7, 3, 0, -5].forEach((s, i) => this.tone(mtof(60 + s), 0.5, 'triangle', 0.12, 1, this.send, i * 0.14)); }

  // ---- musique générative (synthwave nocturne) ----
  startMusic() { if (!this.ctx) return; this.musicPlaying = true; this.nextT = this.ctx.currentTime + 0.1; }
  stopMusic() { this.musicPlaying = false; }
  tick() {
    if (!this.ctx || !this.musicPlaying || !this.musicOn) return;
    const c = this.ctx, bpm = 104 + this.intensity * 14, s16 = 60 / bpm / 4;
    if (this.nextT < c.currentTime - 0.3) this.nextT = c.currentTime + 0.05;
    while (this.nextT < c.currentTime + 0.18) { this.note(this.step, this.nextT, s16); this.step++; this.nextT += s16; }
  }
  note(st, t, s16) {
    const c = this.ctx, bar = Math.floor(st / 16) % 4, i = st % 16;
    const roots = [57, 53, 48, 55]; // La m, Fa, Do, Sol
    const root = roots[bar], I = this.intensity;
    const env = (o, g, a, d, v) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.start(t); o.stop(t + d + 0.05); };
    // basse
    if (i % 2 === 0) {
      const o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter();
      o.type = 'sawtooth'; o.frequency.value = mtof(root - 24 + (i % 8 === 6 ? 12 : 0));
      f.type = 'lowpass'; f.frequency.value = 380 + I * 500; o.connect(f); f.connect(g); g.connect(this.mus);
      env(o, g, 0.01, s16 * 1.8, 0.16);
    }
    // nappe
    if (i === 0) {
      [0, 3, 7, 10].forEach(sx => {
        const o = c.createOscillator(), g = c.createGain(); o.type = 'triangle';
        o.frequency.value = mtof(root + sx + (sx === 3 && (bar === 1 || bar === 2) ? 1 : 0)); o.detune.value = (Math.random() - 0.5) * 14;
        o.connect(g); g.connect(this.mus); g.connect(this.send);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.03, t + 0.4); g.gain.exponentialRampToValueAtTime(0.0001, t + s16 * 16);
        o.start(t); o.stop(t + s16 * 16 + 0.1);
      });
    }
    // arpège
    if (I > 0.15 && (i % 2 === 0 || I > 0.6)) {
      const seq = [0, 7, 12, 15, 12, 7, 19, 15];
      const o = c.createOscillator(), g = c.createGain(); o.type = 'square';
      o.frequency.value = mtof(root + 12 + seq[(i >> (I > 0.6 ? 0 : 1)) % 8]);
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1800 + 1500 * I;
      o.connect(f); f.connect(g); g.connect(this.mus); g.connect(this.send); env(o, g, 0.005, s16 * 0.9, 0.025);
    }
    // batterie
    if (I > 0.3 && i % 4 === 0) { const o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.15); o.connect(g); g.connect(this.mus); env(o, g, 0.002, 0.25, 0.5); }
    if (I > 0.45 && i % 2 === 1) this.noise(0.04, 0.06, 8000, 1, 'highpass', this.mus, t - c.currentTime);
    if (I > 0.55 && (i === 4 || i === 12)) this.noise(0.18, 0.16, 1800, 0.8, 'bandpass', this.mus, t - c.currentTime);
  }
}
