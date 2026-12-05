// PRISMA — moteur : simulation, physique des orbes, ennemis, réactions, rendu néon
import { TAU, clamp, lerp, rng, ELEM, STATUS_ELEMS, REACT, reactKey, FOES, waveDef, hpScale, CHARS, CARDS, RAR, EVENTS, PACTS, STORY, ULTS, MOONS } from './data.js';

const WW = 420; // largeur du monde
const BASE_DMG = 10, BASE_SPD = 440;

// ---------- gemme du Phare (table plate, couronne et pavillon) ----------
export function gemPath(c, x, y, w, h) {
  c.beginPath(); c.moveTo(x - w * 0.45, y - h); c.lineTo(x + w * 0.45, y - h); c.lineTo(x + w, y - h * 0.45); c.lineTo(x, y + h * 0.75); c.lineTo(x - w, y - h * 0.45); c.closePath();
}
export function drawGem(c, x, y, w, h, col, col2, tw = 0, lw = 1.5) {
  const T1 = [x - w * 0.45, y - h], T2 = [x + w * 0.45, y - h], L = [x - w, y - h * 0.45], R = [x + w, y - h * 0.45], B = [x, y + h * 0.75];
  const M1 = [x - w * 0.3 + tw * w * 0.3, y - h * 0.45], M2 = [x + w * 0.3 + tw * w * 0.3, y - h * 0.45];
  const tri = (pts, f) => { c.fillStyle = f; c.beginPath(); c.moveTo(...pts[0]); for (let i = 1; i < pts.length; i++) c.lineTo(...pts[i]); c.closePath(); c.fill(); };
  tri([T1, L, M1], col); tri([T1, T2, M2, M1], '#ffffff'); tri([T2, R, M2], col2);
  tri([L, M1, B], col2); tri([M1, M2, B], col); tri([M2, R, B], '#1a1040');
  c.strokeStyle = '#ffffff'; c.lineWidth = lw; c.lineJoin = 'round'; gemPath(c, x, y, w, h); c.stroke();
  c.globalAlpha = 0.7; c.beginPath(); c.moveTo(...L); c.lineTo(...R); c.moveTo(...T1); c.lineTo(...M1); c.lineTo(...B); c.lineTo(...M2); c.lineTo(...T2); c.stroke(); c.globalAlpha = 1;
}

// ---------- sprites lumineux ----------
const GLOW = new Map();
function hexRgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function glow(col) {
  let c = GLOW.get(col); if (c) return c;
  c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'), [r, g, b] = hexRgb(col), gr = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, `rgba(${r},${g},${b},1)`); gr.addColorStop(0.22, `rgba(${r},${g},${b},.55)`);
  gr.addColorStop(0.55, `rgba(${r},${g},${b},.14)`); gr.addColorStop(1, `rgba(${r},${g},${b},0)`);
  x.fillStyle = gr; x.fillRect(0, 0, 128, 128); GLOW.set(col, c); return c;
}
const PAL = [ // fonds par acte : haut, milieu, bas, aurore
  ['#060418', '#1a0d3d', '#3a1250', '#7b5bff'],
  ['#04081c', '#0c2148', '#123a5c', '#2bd6ff'],
  ['#0d0414', '#2c0b33', '#4d1037', '#ff4d9a'],
  ['#020a10', '#082a2e', '#0d3d3a', '#3dffc8'],
  ['#100306', '#2e0a14', '#561320', '#ff7a3d'],
];

export class Game {
  constructor(canvas, audio, hooks) {
    this.cv = canvas; this.cx = canvas.getContext('2d'); this.au = audio; this.hk = hooks || {};
    this.W = WW; this.H = 860; this.mode = 'idle'; this.settings = { shake: true, haptics: true };
    this.bgCache = []; this.palI = 0; this.palFade = 1; this.prevPal = 0;
    this.stars = Array.from({ length: 140 }, () => ({ x: Math.random() * WW, y: Math.random() * 1000, z: Math.random() }));
    this.ptr = { down: false, lastX: 0, type: 'mouse' };
    this.keys = {};
    this.resize(); this.bindInput();
    window.addEventListener('resize', () => this.resize());
    this.lastT = performance.now(); this.acc = 0; this.fpsAvg = 60;
    requestAnimationFrame(t => this.frame(t));
  }

  // ---------- écran ----------
  resize() {
    const vw = window.innerWidth, vh = window.innerHeight;
    this.H = Math.round(clamp(WW * vh / vw, 660, 940));
    this.scale = Math.min(vw / WW, vh / this.H);
    const cw = Math.round(WW * this.scale), ch = Math.round(this.H * this.scale);
    this.dpr = Math.min(window.devicePixelRatio || 1, this.lowGfx ? 1.25 : 2);
    this.cv.style.width = cw + 'px'; this.cv.style.height = ch + 'px';
    this.cv.width = Math.round(cw * this.dpr); this.cv.height = Math.round(ch * this.dpr);
    this.railY = this.H - 104;
    this.bgCache = [];
    if (this.p) { this.p.y = this.railY; }
    this.hk.resize && this.hk.resize(cw, ch);
  }
  bg(i) {
    if (this.bgCache[i]) return this.bgCache[i];
    const c = document.createElement('canvas'), s = this.scale * this.dpr;
    c.width = this.cv.width; c.height = this.cv.height;
    const x = c.getContext('2d'); x.scale(s, s);
    const [a, b, d, au] = PAL[i % PAL.length], H = this.H;
    const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, a); g.addColorStop(0.55, b); g.addColorStop(1, d);
    x.fillStyle = g; x.fillRect(0, 0, WW, H);
    // nébuleuses
    x.globalCompositeOperation = 'lighter';
    const R = rng(77 + i * 13);
    for (let k = 0; k < 7; k++) {
      const gx = R() * WW, gy = R() * H * 0.8, rr = 120 + R() * 220;
      x.globalAlpha = 0.07 + R() * 0.09; x.drawImage(glow(k % 2 ? au : '#ff3d8a'), gx - rr, gy - rr, rr * 2, rr * 2);
    }
    x.globalAlpha = 1;
    for (let k = 0; k < 160; k++) { const sx = R() * WW, sy = R() * H, z = R(); x.fillStyle = `rgba(255,255,255,${0.15 + z * 0.5})`; x.fillRect(sx, sy, z * 1.4 + 0.3, z * 1.4 + 0.3); }
    x.globalCompositeOperation = 'source-over';
    // sol : horizon + grille
    const ry = this.railY;
    const fg = x.createLinearGradient(0, ry, 0, H); fg.addColorStop(0, 'rgba(0,0,0,.15)'); fg.addColorStop(1, 'rgba(0,0,0,.75)');
    x.fillStyle = fg; x.fillRect(0, ry, WW, H - ry);
    // vignette
    const v = x.createRadialGradient(WW / 2, H * 0.45, H * 0.3, WW / 2, H * 0.45, H * 0.8);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.55)'); x.fillStyle = v; x.fillRect(0, 0, WW, H);
    this.bgCache[i] = c; return c;
  }

  // ---------- entrées ----------
  bindInput() {
    const cv = this.cv;
    const toX = e => { const r = cv.getBoundingClientRect(); return (e.clientX - r.left) / r.width * WW; };
    cv.addEventListener('pointerdown', e => {
      this.ptr.down = true; this.ptr.type = e.pointerType; this.ptr.lastX = e.clientX;
      if (e.pointerType === 'mouse' && this.p) this.p.tx = toX(e);
      try { cv.setPointerCapture(e.pointerId); } catch (_) {}
    });
    cv.addEventListener('pointermove', e => {
      if (!this.p) return;
      if (e.pointerType === 'mouse') { this.p.tx = toX(e); return; }
      if (!this.ptr.down) return;
      const dx = (e.clientX - this.ptr.lastX) / (cv.getBoundingClientRect().width) * WW;
      this.ptr.lastX = e.clientX; this.p.tx = clamp(this.p.tx + dx * 1.35, 16, WW - 16);
    });
    const up = () => { this.ptr.down = false; };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    window.addEventListener('keydown', e => { this.keys[e.key] = true; });
    window.addEventListener('keyup', e => { this.keys[e.key] = false; });
  }

  // ---------- partie ----------
  start(o) {
    const { char = 'veille', seed = (Math.random() * 1e9) | 0, meta = {}, demo = false, daily = false } = o;
    const ch = CHARS.find(c => c.id === char) || CHARS[0];
    this.R = rng(seed); this.seed = seed; this.char = ch; this.meta = meta; this.demo = demo; this.daily = daily;
    this.st = { dmg: 1 + 0.06 * (meta.pow || 0), rate: 1, speed: 1, size: 1, crit: 0.05, critMul: 2, pierce: 0,
      magnet: 70 * (1 + 0.2 * (meta.mag || 0)), catchR: 38, pspeed: 1, maxhp: 100 + 15 * (meta.vit || 0),
      nova: 0, sat: 0, beam: 0, gerbe: 0, wallBonus: 0, regen: 0, xpMul: 1, reactMul: 1, prisme: 0, comboT: 0, comboDmg: 0,
      burnMul: 1, glass: 0, ultRate: 1 + 0.15 * (meta.eveil || 0), elem: {} };
    this.orbs = []; this.taken = {};
    ch.orbs.forEach(t => this.addOrb(t));
    for (let i = 0; i < (meta.orb || 0); i++) this.addOrb('lumiere');
    ch.mod(this);
    for (const t of ch.orbs) if (t !== 'lumiere') this.st.elem[t] = this.st.elem[t] || 1;
    this.moon = o.moon ? MOONS.find(m => m.id === o.moon) : null; this.spawnMul = 1;
    this.foeSpd = 1; this.foeHp = 1; this.scoreMul = 1; this.gems = [];
    if (this.moon) this.moon.apply(this);
    this.hp = this.st.maxhp;
    this.p = { x: WW / 2, tx: WW / 2, y: this.railY, vx: 0, hurt: 0, rot: 0, fireT: 0.6, squash: 0 };
    this.seenTypes = new Set(); this.balls = []; this.foes = []; this.shots = []; this.gems = this.gems || []; this.sparks = [];
    this.parts = []; this.rings = []; this.texts = []; this.bolts = []; this.beams = [];
    this.lvl = 1; this.xp = 0; this.xpNext = this.needXp(1); this.pendingLvl = 0;
    this.combo = 0; this.comboTimer = 0; this.maxCombo = 0; this.score = 0; this.kills = 0; this.reacts = 0; this.reactSet = {};
    this.time = 0; this.freeze = 0; this.slow = 1; this.shake = 0; this.flash = 0; this.hurtFlash = 0;
    this.rerolls = meta.reroll || 0; this.revive = meta.revive ? 1 : 0;
    this.beamT = 3; this.satA = 0; this.prismeCd = 0; this.gemChain = 0; this.gemChainT = 0;
    this.wave = 0; this.waveT = 0; this.spawnT = 2; this.breakT = 1.2; this.boss = null; this.won = false; this.winT = 0; this.cine = 0;
    this.ult = 0; this.ultFx = []; this.ultFlash = 0; this.ults = 0; this.pacts = 0;
    this.shield = 0; this.ev = {}; this.teles = []; this.dawn = 0; this.waveHurt = 0; this.cleanWaves = 0; this.lastEvent = 0;
    this.mode = 'play'; this.over = false; this.runId = (this.runId || 0) + 1;
    if (!demo) { this.au.intensity = 0.1; }
    this.hudDirty = true;
  }
  addOrb(t) { this.orbs.push({ type: t, state: 'ready', t: 0 }); }
  lvlOf(id) { return this.taken[id] || 0; }
  needXp(l) { return Math.round(5 + l * 3.4 + l * l * 0.22); }
  heal(v) { this.hp = Math.min(this.st.maxhp, this.hp + v); this.addText(this.p.x, this.p.y - 40, '+' + Math.round(v), '#7dffb0', 18); }
  get dmgBase() { return BASE_DMG * this.st.dmg * (1 + Math.min(this.combo, 40) * (0.02 + this.st.comboDmg)); }

  // ---------- boucle ----------
  frame(t) {
    let dt = (t - this.lastT) / 1000; this.lastT = t;
    if (dt > 0.1) dt = 0.1;
    this.fpsAvg = lerp(this.fpsAvg, 1 / Math.max(dt, 0.001), 0.05);
    if (!this.lowGfx && this.fpsAvg < 40 && this.time > 5) { this.lowGfx = true; this.resize(); }
    if (this.mode === 'play' || this.mode === 'dying') this.update(dt);
    else if (this.mode !== 'idle') this.updateFx(dt * 0.25);
    this.render();
    requestAnimationFrame(tt => this.frame(tt));
  }
  update(rdt) {
    if (this.freeze > 0) { this.freeze -= rdt; this.updateFx(rdt * 0.15); return; }
    this.slow = lerp(this.slow, this.mode === 'dying' ? 0.15 : 1, 0.08);
    const dt = rdt * this.slow;
    this.time += dt;
    this.updatePlayer(dt);
    this.updateWaves(dt);
    this.updateBalls(dt);
    this.updateFoes(dt);
    this.updateShots(dt);
    this.updateGems(dt);
    this.updateSparks(dt);
    this.updateExtras(dt);
    this.updateTeles(dt);
    this.updateUlt(dt);
    if (this.demo && this.ult >= 1 && Math.random() < 0.01) this.ultimate();
    this.updateFx(dt);
    if (this.winT > 0) { this.winT -= rdt; if (this.winT <= 0 && this.mode === 'play') this.finish(true); }
    if (this.mode === 'dying') { this.dyingT -= rdt; if (this.dyingT <= 0) this.finish(false); }
    if (!this.demo) this.hk.hud && this.hk.hud(this);
  }

  // ---------- joueur ----------
  updatePlayer(dt) {
    const p = this.p;
    if (this.demo) this.botThink();
    const k = this.keys, ks = 420 * this.st.pspeed;
    if (k.ArrowLeft || k.a || k.q || k.A || k.Q) p.tx = p.x - ks * 0.12;
    if (k.ArrowRight || k.d || k.D) p.tx = p.x + ks * 0.12;
    p.tx = clamp(p.tx, 18, WW - 18);
    const maxV = 900 * this.st.pspeed, nx = lerp(p.x, p.tx, 1 - Math.pow(0.0005, dt));
    p.vx = clamp((nx - p.x) / Math.max(dt, 1e-4), -maxV, maxV); p.x = clamp(p.x + p.vx * dt, 18, WW - 18);
    p.rot += dt * (1.2 + Math.abs(p.vx) * 0.004); p.hurt = Math.max(0, p.hurt - dt); p.squash = Math.max(0, p.squash - dt * 4);
    if (this.st.regen && this.hp < this.st.maxhp && this.mode === 'play') this.hp = Math.min(this.st.maxhp, this.hp + this.st.regen * dt);
    // tir
    for (const o of this.orbs) if (o.state === 'cool') { o.t -= dt; if (o.t <= 0) o.state = 'ready'; }
    p.fireT -= dt;
    if (p.fireT <= 0 && this.mode === 'play') {
      const o = this.orbs.find(o => o.state === 'ready');
      if (o) { this.launch(o, false); p.fireT = 0.38 * this.st.rate; }
      else p.fireT = 0.05;
    }
    if (this.comboTimer > 0) { this.comboTimer -= dt; if (this.comboTimer <= 0) { this.combo = 0; } }
  }
  botThink() {
    const p = this.p; let best = null, by = -1e9;
    for (const b of this.balls) if (b.vy > 0 && b.y > by && b.y < this.railY) { by = b.y; best = b; }
    if (best) {
      let px = best.x + best.vx * (this.railY - best.y) / best.vy; const m = WW * 2;
      px = ((px % m) + m) % m; if (px > WW) px = m - px;
      p.tx = px + Math.sin(this.time * 2) * 6;
    } else p.tx = WW / 2 + Math.sin(this.time * 0.7) * 120;
  }
  pickTarget() {
    let best = null, by = -1e9;
    for (const e of this.foes) { if (e.dead || e.y < -10 || e.shard) continue; const sc = e.y + (e.boss ? -200 : 0) - Math.abs(e.x - this.p.x) * 0.25; if (sc > by) { by = sc; best = e; } }
    return best;
  }
  launch(o, fromCatch) {
    const p = this.p, R = this.R;
    const tg = this.pickTarget();
    let ang = tg ? Math.atan2(tg.y - (p.y - 22), tg.x - p.x) : -Math.PI / 2;
    ang += R.range(-0.12, 0.12);
    ang = clamp(ang, -Math.PI + 0.35, -0.35);
    this.spawnBall(o.type, p.x, p.y - 22, ang, o, fromCatch ? 1 + Math.min(this.combo, 30) * 0.04 : 1);
    o.state = 'fly';
    if (R() < this.st.gerbe) this.spawnBall(o.type, p.x, p.y - 22, ang + R.range(-0.35, 0.35), null, 1);
    if (!this.demo) this.au.launch();
    p.squash = 1;
  }
  spawnBall(type, x, y, ang, orb, mult, echo) {
    const s = BASE_SPD * this.st.speed * (echo ? 1.05 : 1);
    const b = { type, x, y, vx: Math.cos(ang) * s, vy: Math.sin(ang) * s, r: 7.5 * this.st.size * (echo ? 0.7 : 1), orb, mult,
      pierce: this.st.pierce, wall: 0, trail: [], last: null, lastT: 0, echoed: !!echo, echo: !!echo, life: echo ? 6 : 1e9 };
    this.balls.push(b); return b;
  }

  // ---------- orbes ----------
  updateBalls(dt) {
    const p = this.p, grid = this.grid = this.buildGrid();
    for (let i = this.balls.length - 1; i >= 0; i--) {
      const b = this.balls[i];
      b.life -= dt; b.lastT -= dt;
      const sp = Math.hypot(b.vx, b.vy), n = Math.max(1, Math.ceil(sp * dt / 5)), h = dt / n;
      let gone = false;
      for (let s = 0; s < n && !gone; s++) {
        b.x += b.vx * h; b.y += b.vy * h;
        if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx); this.wallHit(b); }
        else if (b.x > WW - b.r) { b.x = WW - b.r; b.vx = -Math.abs(b.vx); this.wallHit(b); }
        if (b.y < b.r) { b.y = b.r; b.vy = Math.abs(b.vy); this.wallHit(b); }
        // collisions ennemis
        const cx = (b.x / 64) | 0, cy = ((b.y + 128) / 64) | 0;
        outer: for (let gx = cx - 2; gx <= cx + 2; gx++) for (let gy = cy - 2; gy <= cy + 2; gy++) {
          const cell = grid.get(gx * 1000 + gy); if (!cell) continue;
          for (const e of cell) {
            if (e.dead || (e === b.last && b.lastT > 0)) continue;
            const dx = b.x - e.x, dy = b.y - e.y, rr = b.r + e.r;
            if (dx * dx + dy * dy < rr * rr) { const d = Math.hypot(dx, dy) || 1; this.ballHit(b, e, dx / d, dy / d, d); break outer; }
          }
        }
        // tirs ennemis détruits
        for (const sh of this.shots) if (!sh.dead && Math.abs(sh.x - b.x) < b.r + sh.r && Math.abs(sh.y - b.y) < b.r + sh.r) { sh.dead = true; this.burst(sh.x, sh.y, '#3dffc8', 6, 90); }
        // capture
        if (b.vy > 0 && b.y > p.y - 34 && b.y < p.y + 26 && Math.abs(b.x - p.x) < this.st.catchR) { this.catchBall(b); gone = true; break; }
        if (b.y > this.H + 30 || b.life <= 0) { gone = true; this.loseBall(b); }
      }
      if (gone) { this.balls.splice(i, 1); continue; }
      // vitesse verticale minimale
      const spd = Math.hypot(b.vx, b.vy), minVy = spd * 0.26;
      if (Math.abs(b.vy) < minVy) { b.vy = (b.vy >= 0 ? 1 : -1) * minVy; const vx = Math.sqrt(Math.max(0, spd * spd - minVy * minVy)); b.vx = (b.vx >= 0 ? 1 : -1) * vx; }
      b.trail.push(b.x, b.y); if (b.trail.length > 20) b.trail.splice(0, 2);
      if (!this.lowGfx && this.parts.length < 480 && Math.random() < 0.35) {
        const T = b.type;
        if (T === 'braise') this.parts.push({ x: b.x, y: b.y, vx: (Math.random() - 0.5) * 30, vy: -40 - Math.random() * 40, t: 0.45, t0: 0.45, col: Math.random() < 0.5 ? '#ff7a3d' : '#ffd23f', s: 2.5, g: 0 });
        else if (T === 'givre') this.parts.push({ x: b.x + (Math.random() - 0.5) * 8, y: b.y + (Math.random() - 0.5) * 8, vx: 0, vy: 10, t: 0.6, t0: 0.6, col: '#e0fbff', s: 1.8, g: 0 });
        else if (T === 'venin') this.parts.push({ x: b.x, y: b.y, vx: (Math.random() - 0.5) * 20, vy: 30, t: 0.5, t0: 0.5, col: '#8dff4a', s: 2.6, g: 0 });
        else if (T === 'spectre') this.parts.push({ x: b.x, y: b.y, vx: 0, vy: 0, t: 0.5, t0: 0.5, col: '#b97bff', s: 4, g: 0 });
        else if (T === 'foudre' && Math.random() < 0.4) { const a = Math.random() * TAU; this.parts.push({ x: b.x, y: b.y, vx: Math.cos(a) * 200, vy: Math.sin(a) * 200, t: 0.12, t0: 0.12, col: '#fff27a', s: 2, g: 1, line: true }); }
      }
    }
  }
  wallHit(b) { b.wall++; if (!this.demo) this.au.wall(); this.burst(b.x, b.y, ELEM[b.type].glow, 2, 60); }
  loseBall(b) { if (b.orb) { b.orb.state = 'cool'; b.orb.t = 0.3; if (this.st.glass && this.mode === 'play' && !this.demo) { this.hp -= this.st.glass; if (this.hp <= 0) this.hurt(0); } } }
  catchBall(b) {
    const p = this.p, perfect = Math.abs(b.x - p.x) < this.st.catchR * 0.35;
    this.combo += perfect ? 2 : 1; this.ult = Math.min(1, this.ult + (perfect ? 0.012 : 0.006) * this.st.ultRate); this.comboTimer = 3 + this.st.comboT; this.maxCombo = Math.max(this.maxCombo, this.combo);
    p.squash = 1.2;
    this.ring(b.x, b.y, ELEM[b.type].glow, 46, 0.35, 3);
    this.burst(b.x, b.y, ELEM[b.type].col, 10, 180);
    if (perfect) this.addText(p.x, p.y - 56, 'PARFAIT !', '#fff07a', 20, true);
    if (!this.demo) { this.au.catchOrb(this.combo); this.vib(8); }
    if (b.orb) { this.launch(b.orb, true); }
    // nova
    if (this.st.nova) for (let k = 0; k < 2 + this.st.nova; k++) this.sparks.push({ x: p.x, y: p.y - 20, vx: Math.cos(-Math.PI / 2 + (k - (1 + this.st.nova) / 2) * 0.5) * 300, vy: -300, t: 2.5, tg: null });
    if (this.st.prisme && perfect && this.prismeCd <= 0) {
      this.prismeCd = 1.2; this.flash = 0.6;
      for (const e of this.foes) if (!e.dead && e.y > -20) this.damage(e, this.dmgBase * 2.5, false, '#ffffff');
      this.addText(WW / 2, this.H * 0.4, 'PRISME ABSOLU', '#ffffff', 26, true);
    }
  }
  ballHit(b, e, nx, ny, d) {
    // bouclier du Gardien (par en dessous)
    if (e.type === 'gardien' && ny > 0.25 && !(e.frozen > 0)) {
      this.reflect(b, nx, ny, e, d); this.burst(b.x, b.y, '#ffd27a', 5, 120); if (!this.demo) this.au.shield();
      b.last = e; b.lastT = 0.05; e.shieldFlash = 0.15; return;
    }
    let dmg = BASE_DMG * this.st.dmg * b.mult * (1 + b.wall * this.st.wallBonus) * (1 + Math.min(this.combo, 40) * (0.02 + this.st.comboDmg)) * (b.echo ? 0.55 : 1);
    const crit = this.R() < this.st.crit; if (crit) dmg *= this.st.critMul;
    this.damage(e, dmg, crit, ELEM[b.type].col);
    this.applyElem(e, b.type, dmg, true);
    if (e.type === 'phalene' && !e.dead && !(e.frozen > 0) && (e.teleT || 0) < e.t) { e.teleT = e.t + 1.1; this.burst(e.x, e.y, '#9fdcff', 10, 160); e.x = clamp(e.x + this.R.range(-110, 110), e.r, WW - e.r); e.y = Math.max(20, e.y - this.R.range(10, 60)); this.ring(e.x, e.y, '#9fdcff', 30, 0.3, 3); }
    if (!this.demo) this.au.hit(crit);
    if (crit && !e.boss) this.freeze = Math.max(this.freeze, 0.025);
    this.burst(b.x, b.y, ELEM[b.type].glow, crit ? 8 : 4, crit ? 220 : 140);
    if (b.type === 'spectre' && !b.echoed) {
      b.echoed = true; const nEcho = 1 + Math.ceil((this.st.elem.spectre || 1) / 2), base = Math.atan2(b.vy, b.vx);
      for (let k = 0; k < nEcho; k++) this.spawnBall('spectre', b.x, b.y, base + Math.PI + (k - (nEcho - 1) / 2) * 0.6 + this.R.range(-0.2, 0.2), null, 1, true);
    }
    if (b.pierce > 0 && !e.boss) { b.pierce--; b.last = e; b.lastT = 0.3; }
    else { this.reflect(b, nx, ny, e, d); b.last = e; b.lastT = 0.05; b.pierce = this.st.pierce; }
  }
  reflect(b, nx, ny, e, d) {
    const dot = b.vx * nx + b.vy * ny;
    if (dot < 0) { b.vx -= 2 * dot * nx; b.vy -= 2 * dot * ny; }
    b.x = e.x + nx * (e.r + b.r + 0.5); b.y = e.y + ny * (e.r + b.r + 0.5);
  }

  // ---------- dégâts & éléments ----------
  damage(e, dmg, crit, col) {
    if (e.dead) return;
    if (e.armor > 0) dmg *= 1.6;
    e.hp -= dmg; e.flash = 0.09; e.hitT = 0.12;
    this.addText(e.x + (Math.random() - 0.5) * e.r, e.y - e.r * 0.6, Math.round(dmg) + (crit ? '!' : ''), crit ? '#ffe14d' : col || '#fff', crit ? 19 : 13, crit);
    if (e.hp <= 0) this.kill(e);
  }
  hasSt(e, s) { return s === 'braise' ? e.burn > 0 : s === 'givre' ? (e.chill > 0 || e.frozen > 0) : s === 'foudre' ? e.shock > 0 : s === 'venin' ? e.poison > 0 : false; }
  clearSt(e, s) { if (s === 'braise') e.burn = 0; else if (s === 'givre') { e.chill = 0; e.frozen = 0; } else if (s === 'foudre') e.shock = 0; else if (s === 'venin') { e.poison = 0; e.pStacks = 0; } }
  applyElem(e, el, dmg, primary) {
    if (e.dead || !STATUS_ELEMS.includes(el)) return;
    for (const s of STATUS_ELEMS) if (s !== el && this.hasSt(e, s)) { this.react(e, el, s, dmg); return; }
    const L = this.st.elem[el] || 1;
    if (el === 'braise') { e.burn = 3; e.burnDps = (4 + 3 * L) * this.st.burnMul * this.st.dmg; }
    else if (el === 'givre') { e.chill = 2.2; e.slowF = 0.3 + 0.08 * L; if (L >= 3 && this.R() < 0.12 * (L - 2) && !e.boss) e.frozen = 1.4; }
    else if (el === 'foudre') {
      e.shock = 1.6;
      if (primary) {
        const n = 1 + L, near = this.foes.filter(o => !o.dead && o !== e && !o.shard && (o.x - e.x) ** 2 + (o.y - e.y) ** 2 < 125 * 125)
          .sort((a, b) => ((a.x - e.x) ** 2 + (a.y - e.y) ** 2) - ((b.x - e.x) ** 2 + (b.y - e.y) ** 2)).slice(0, n);
        let from = e;
        for (const o of near) { this.bolt(from.x, from.y, o.x, o.y, '#fff27a'); this.damage(o, dmg * (0.45 + 0.05 * L), false, '#fff27a'); this.applyElem(o, 'foudre', dmg, false); from = o; }
        if (near.length && !this.demo) this.au.zap();
      }
    }
    else if (el === 'venin') { e.pStacks = Math.min((e.pStacks || 0) + 1, 3 + L); e.poison = 4; e.pDps = (2 + 1.5 * L) * this.st.dmg; }
  }
  react(e, el, s, dmg) {
    const key = reactKey(el, s), R = REACT[key], M = this.st.reactMul, rad = 1 + (M - 1) * 0.35;
    this.reacts++; this.clearSt(e, s); this.ult = Math.min(1, this.ult + 0.02 * this.st.ultRate);
    const first = !this.reactSet[key]; this.reactSet[key] = (this.reactSet[key] || 0) + 1;
    this.addText(e.x, e.y - e.r - 14, R.name, R.col, 17, true);
    this.ring(e.x, e.y, R.col, 70 * rad, 0.4, 5);
    this.burst(e.x, e.y, R.col, 16, 260);
    if (!this.demo) { this.au.react(Object.keys(REACT).indexOf(key)); if (first) this.hk.discover && this.hk.discover(key); }
    this.freeze = Math.max(this.freeze, 0.035); this.shakeIt(3);
    const area = (r, d, f) => { for (const o of this.foes) if (!o.dead && (o.x - e.x) ** 2 + (o.y - e.y) ** 2 < (r + o.r) ** 2) { f && f(o); this.damage(o, d, false, R.col); } };
    switch (key) {
      case 'braise+givre': this.clearSt(e, el); this.damage(e, dmg * 3 * M, true, R.col); break;
      case 'braise+foudre': this.clearSt(e, el); area(78 * rad, dmg * 1.7 * M, o => { o.y -= 14; }); this.ring(e.x, e.y, '#ffd27a', 85 * rad, 0.5, 9); if (!this.demo) this.au.boom(); this.shakeIt(6); break;
      case 'foudre+givre': area(62 * rad, dmg * 1.2 * M, o => { o.armor = 4; }); break;
      case 'braise+venin': { const st = Math.max(1, e.pStacks || 1); this.clearSt(e, 'venin'); area(66 * rad, (dmg + st * 8 * this.st.dmg) * 1.4 * M); if (!this.demo) this.au.boom(); this.shakeIt(5); break; }
      case 'foudre+venin': {
        const st = Math.max(2, e.pStacks || 2), near = this.foes.filter(o => !o.dead && o !== e && !o.shard && (o.x - e.x) ** 2 + (o.y - e.y) ** 2 < 140 * 140).slice(0, 5);
        for (const o of near) { this.bolt(e.x, e.y, o.x, o.y, '#c8ff5c'); o.pStacks = Math.min(12, (o.pStacks || 0) + st); o.poison = 4; o.pDps = (2 + 1.5 * (this.st.elem.venin || 1)) * this.st.dmg * M; }
        this.damage(e, dmg * 1.2 * M, false, R.col); break;
      }
      case 'givre+venin': if (!e.boss) e.frozen = 2; e.pStacks = Math.min(16, Math.max(2, (e.pStacks || 0) * 2)); e.poison = 5; e.pDps = (e.pDps || 4) * M; this.damage(e, dmg * M, false, R.col); break;
    }
  }

  // ---------- ennemis ----------
  spawnFoe(type, x, y, elite) {
    const d = FOES[type], hs = hpScale(this.wave) * (this.daily ? 1.05 : 1);
    const e = { type, x, y, r: d.r * (elite ? 1.25 : 1), hp: d.hp * 1.4 * hs * (elite ? 4.5 : 1) * this.foeHp, spd: d.spd * 1.3 * (1 + Math.min(this.wave, 20) * 0.02) * this.foeSpd * (this.ev.eclipse ? 1.25 : 1),
      dmg: d.dmg * (elite ? 2 : 1), xp: d.xp * (elite ? 6 : 1), score: d.score * (elite ? 5 : 1), col: d.col, elite, boss: !!d.boss,
      seed: Math.random() * 100, flash: 0, hitT: 0, shieldFlash: 0, burn: 0, chill: 0, frozen: 0, shock: 0, poison: 0, pStacks: 0, armor: 0, dotAcc: 0, dotT: 0,
      blink: Math.random() * 4, shootT: 2 + Math.random() * 2, stopY: this.R.range(0.18, 0.42) * this.H, satCd: 0, beamCd: 0, t: 0 };
    e.maxhp = e.hp; this.seenTypes.add(type);
    if (y < 0 && type !== 'comete' && !this.lowGfx) this.ring(x, 4, e.col, e.r * 1.6, 0.5, 3);
    if (elite) { e.affix = this.R.pick(['rapide', 'regen', 'geant']); if (e.affix === 'rapide') e.spd *= 1.6; if (e.affix === 'geant') { e.r *= 1.25; e.hp = e.maxhp = e.hp * 1.6; } }
    if (type === 'comete') { e.hp = e.maxhp = d.hp * hs; e.dir = this.R() < 0.5 ? 1 : -1; e.x = e.dir > 0 ? -30 : WW + 30; e.y = this.R.range(0.12, 0.3) * this.H; }
    if (type === 'oeil' || type === 'couronne' || type === 'tisserand') {
      e.hp = e.maxhp = d.hp * (1 + 0.55 * Math.floor((this.wave - 1) / 5)) * (this.wave > 10 ? hpScale(this.wave) / hpScale(10) : 1);
      e.atkT = 2.5; e.sumT = 6; e.spiralT = 0; e.shardT = 0; this.boss = e;
      if (type === 'couronne') this.makeShards(e);
    }
    this.foes.push(e); return e;
  }
  makeWeb(e) {
    const n = 7, w = this.R.range(0.45, 0.7) * WW, x0 = clamp(e.x - w / 2, 20, WW - 20 - w), y = e.y + e.r + 40; let prev = null;
    for (let k = 0; k < n; k++) {
      const node = this.spawnFoe('larve', x0 + k * w / (n - 1), y);
      Object.assign(node, { type: 'noeud', r: 10, hp: 45 * hpScale(this.wave) / 3, xp: 0, score: 20, col: '#3dffc8', dmg: 5, spd: 20, prev, web: true });
      node.maxhp = node.hp; prev = node;
    }
  }
  makeShards(e) {
    for (let k = 0; k < 6; k++) this.foes.push({ type: 'eclat', shard: true, parent: e, ang: k * TAU / 6, x: e.x, y: e.y, r: 15, hp: 70 * hpScale(this.wave) / 3, maxhp: 1, col: '#d58bff',
      xp: 0, score: 50, dmg: 0, flash: 0, hitT: 0, shieldFlash: 0, burn: 0, chill: 0, frozen: 0, shock: 0, poison: 0, pStacks: 0, armor: 0, dotAcc: 0, dotT: 0, seed: k, satCd: 0, beamCd: 0, t: 0 });
  }
  updateWaves(dt) {
    if (this.breakT > 0) {
      this.breakT -= dt;
      if (this.breakT <= 0) this.nextWave();
      return;
    }
    const W = waveDef(this.wave);
    this.waveT += dt;
    const prog = W.boss ? 0.5 : clamp(this.waveT / W.dur, 0, 1);
    this.spawnT -= dt;
    if (this.spawnT <= 0 && !(W.boss && this.waveT < 3)) {
      this.spawnT = lerp(W.rate[0], W.rate[1], prog) * this.R.range(0.75, 1.25) * (W.boss ? 1 : 0.8) * this.spawnMul;
      this.spawnGroup(W);
    }
    if (W.boss && this.waveT > 2.5 && !this.boss && !this.bossSpawned) {
      this.bossSpawned = true; const b = this.spawnFoe(W.boss, WW / 2, -80); this.cine = 2.6;
      if (!this.demo) { this.au.roar(); this.hk.boss && this.hk.boss(FOES[W.boss].name); this.say(W.boss, 'intro'); }
      this.shakeIt(10);
    }
    if (!W.boss && this.waveT >= W.dur) this.breakT = 2.6;
  }
  nextWave() {
    this.wave++; this.waveT = 0; this.spawnT = 0.6; this.bossSpawned = false;
    const W = waveDef(this.wave);
    const pal = Math.floor((this.wave - 1) / 2) % PAL.length;
    if (pal !== this.palI) { this.prevPal = this.palI; this.palI = pal; this.palFade = 0; }
    if (this.wave > 1 && this.waveHurt === 0) this.cleanWaves++;
    this.waveHurt = 0; this.ev = {};
    if (!this.demo) {
      this.hk.banner && this.hk.banner(this.wave > 10 ? 'NUIT ÉTERNELLE' : 'VAGUE ' + this.wave, W.name, !!W.boss, STORY.waves[this.wave] || '');
      if (!W.boss && this.wave >= 3 && this.wave - this.lastEvent >= 2 && this.R() < 0.6) { this.lastEvent = this.wave; const id = this.runId; setTimeout(() => { if (id === this.runId) this.startEvent(); }, 2900); }
      this.au.intensity = clamp(0.15 + this.wave * 0.09, 0, 1);
    }
  }
  spawnGroup(W) {
    const R = this.R, keys = Object.keys(W.mix), tot = keys.reduce((s, k) => s + W.mix[k], 0);
    let r = R() * tot, type = keys[0];
    for (const k of keys) { r -= W.mix[k]; if (r <= 0) { type = k; break; } }
    const d = FOES[type];
    const count = this.foes.filter(e => !e.dead).length; if (count > 90) return;
    if ((type === 'larve' || type === 'fileuse') && R() < 0.18 + this.wave * 0.01) {
      const n = R.int(3, 5 + Math.min(3, this.wave >> 2)), gap = d.r * 2.6, x0 = R.range(d.r + 10, WW - d.r - 10 - gap * (n - 1));
      for (let k = 0; k < n; k++) this.spawnFoe(type, clamp(x0 + k * gap, d.r + 6, WW - d.r - 6), -d.r - 10 - (type === 'fileuse' ? k * 14 : 0));
      return;
    }
    const elite = !W.boss && this.wave >= 3 && R() < 0.015 + this.wave * 0.006;
    this.spawnFoe(type, R.range(d.r + 12, WW - d.r - 12), -d.r - 12, elite);
  }
  buildGrid() {
    const g = new Map();
    for (const e of this.foes) {
      if (e.dead) continue;
      const k = ((e.x / 64) | 0) * 1000 + (((e.y + 128) / 64) | 0);
      let c = g.get(k); if (!c) g.set(k, c = []); c.push(e);
    }
    return g;
  }
  updateFoes(dt) {
    const p = this.p, H = this.H;
    for (const e of this.foes) {
      if (e.dead) continue;
      e.t += dt; e.flash -= dt; e.hitT -= dt; e.shieldFlash -= dt; e.blink -= dt; if (e.blink < -0.12) e.blink = 2 + Math.random() * 4;
      e.satCd -= dt; e.beamCd -= dt; e.armor -= dt;
      // statuts
      let dot = 0;
      if (e.burn > 0) { e.burn -= dt; dot += e.burnDps; if (Math.random() < dt * 14) this.parts.push({ x: e.x + (Math.random() - 0.5) * e.r, y: e.y, vx: 0, vy: -50, t: 0.5, t0: 0.5, col: '#ff7a3d', s: 3, g: 0 }); }
      if (e.poison > 0) { e.poison -= dt; dot += e.pStacks * e.pDps; if (Math.random() < dt * 6) this.parts.push({ x: e.x + (Math.random() - 0.5) * e.r, y: e.y + e.r * 0.3, vx: 0, vy: -25, t: 0.7, t0: 0.7, col: '#8dff4a', s: 2.5, g: 0 }); } else e.pStacks = 0;
      if (e.chill > 0) e.chill -= dt; if (e.frozen > 0) e.frozen -= dt; if (e.shock > 0) e.shock -= dt;
      if (dot) {
        e.hp -= dot * dt; e.dotAcc += dot * dt; e.dotT -= dt;
        if (e.dotT <= 0 && e.dotAcc >= 1) { this.addText(e.x, e.y - e.r, Math.round(e.dotAcc), e.burn > 0 ? '#ff9a5c' : '#b6ff5c', 11); e.dotAcc = 0; e.dotT = 0.45; }
        if (e.hp <= 0) { this.kill(e); continue; }
      }
      const f = e.frozen > 0 ? 0 : e.chill > 0 ? 1 - e.slowF : 1;
      if (e.shard) {
        const pa = e.parent; if (pa.dead) { e.dead = true; this.burst(e.x, e.y, e.col, 8, 150); continue; }
        e.ang += dt * 0.9; e.x = pa.x + Math.cos(e.ang) * (pa.r + 42); e.y = pa.y + Math.sin(e.ang) * (pa.r + 42); continue;
      }
      if (e.boss) { this.updateBoss(e, dt, f); continue; }
      if (e.affix === 'regen' && e.hp < e.maxhp) e.hp = Math.min(e.maxhp, e.hp + e.maxhp * 0.04 * dt);
      if (e.type === 'comete') {
        e.x += e.dir * 95 * dt; e.y += Math.sin(e.t * 3) * 20 * dt;
        if (Math.random() < 0.8) this.parts.push({ x: e.x - e.dir * 10, y: e.y + (Math.random() - 0.5) * 8, vx: -e.dir * 40, vy: 0, t: 0.6, t0: 0.6, col: '#ffd23f', s: 3, g: 0 });
        if ((e.dir > 0 && e.x > WW + 40) || (e.dir < 0 && e.x < -40)) { e.dead = true; if (!this.demo) this.addText(WW / 2, this.H * 0.3, 'Elle s’est enfuie…', '#ffd23f', 15, true); }
        continue;
      }
      if (e.type === 'phalene') e.x += Math.cos(e.t * 2.2 + e.seed) * 55 * f * dt;
      if (e.type === 'cracheur' && e.y >= e.stopY) {
        e.shootT -= dt * f;
        if (e.shootT <= 0) { e.shootT = 2.6 + Math.random(); this.fireShot(e.x, e.y + e.r, Math.atan2(p.y - e.y, p.x - e.x), 115); }
        e.y += Math.sin(e.t * 2) * 6 * dt; e.x += Math.cos(e.t * 0.8 + e.seed) * 14 * dt;
      } else {
        e.y += e.spd * f * dt;
        if (e.type === 'fileuse') e.x += Math.sin(e.t * 3.2 + e.seed) * 70 * f * dt;
      }
      e.x = clamp(e.x, e.r, WW - e.r);
      if (e.y + e.r * 0.4 > this.railY && e.type !== 'comete') { this.hurt(e.dmg); e.dead = true; this.burst(e.x, this.railY, '#ff3d5a', 22, 260); this.ring(e.x, this.railY, '#ff3d5a', 60, 0.4, 4); }
    }
    // séparation douce
    const g = this.grid || this.buildGrid();
    for (const e of this.foes) {
      if (e.dead || e.boss || e.shard) continue;
      const cx = (e.x / 64) | 0, cy = ((e.y + 128) / 64) | 0;
      for (let gx = cx - 1; gx <= cx + 1; gx++) for (let gy = cy - 1; gy <= cy + 1; gy++) {
        const c = g.get(gx * 1000 + gy); if (!c) continue;
        for (const o of c) {
          if (o === e || o.dead || o.shard) continue;
          const dx = e.x - o.x, dy = e.y - o.y, rr = e.r + o.r, d2 = dx * dx + dy * dy;
          if (d2 < rr * rr && d2 > 0.01) { const d = Math.sqrt(d2), push = (rr - d) * 0.5 * Math.min(1, dt * 10); if (!o.boss) { e.x += dx / d * push; e.y += dy / d * push * 0.5; } else { e.x += dx / d * push * 2; e.y += dy / d * push; } }
        }
      }
    }
    this.foes = this.foes.filter(e => !e.dead);
  }
  updateBoss(e, dt, f) {
    const p = this.p, ty = e.type === 'oeil' ? this.H * 0.2 : this.H * 0.22;
    if (e.y < ty) e.y += 60 * dt; else e.y = ty + Math.sin(e.t * 0.9) * 14;
    e.x = WW / 2 + Math.sin(e.t * (e.type === 'oeil' ? 0.55 : 0.4)) * (WW / 2 - e.r - 30);
    const rage = e.hp < e.maxhp * 0.5;
    if (rage && !e.raged) { e.raged = true; this.say(e.type, 'rage'); this.ring(e.x, e.y, e.col, 260, 0.8, 10); this.shakeIt(14); this.flash = 0.5; if (!this.demo) this.au.roar(); e.atkT = 1; }
    if (e.y < ty - 4) return;
    e.tele = (e.tele || 5) - dt * (rage ? 1.4 : 1);
    if (e.tele <= 0) { e.tele = e.type === 'oeil' ? 8 : 9; this.bossSpecial(e, rage); }
    e.atkT -= dt * (f || 0.3); e.sumT -= dt;
    if (e.type === 'oeil') {
      if (e.atkT <= 0) {
        e.atkT = rage ? 2.0 : 2.7; const n = rage ? 9 : 7, base = Math.atan2(p.y - e.y, p.x - e.x);
        for (let k = 0; k < n; k++) this.fireShot(e.x, e.y + e.r * 0.6, base + (k - (n - 1) / 2) * 0.17, rage ? 135 : 115);
        this.ring(e.x, e.y, '#ff3d6e', e.r + 20, 0.4, 4);
      }
      if (e.sumT <= 0) { e.sumT = rage ? 5 : 7; for (let k = 0; k < 3; k++) this.spawnFoe('larve', clamp(e.x + (k - 1) * 50, 20, WW - 20), e.y + 30); }
    } else if (e.type === 'tisserand') {
      e.y = ty + Math.sin(e.t * 1.4) * 30;
      if (e.atkT <= 0) { e.atkT = rage ? 4 : 5.5; this.makeWeb(e); }
      if (e.sumT <= 0) { e.sumT = rage ? 3 : 4.5; for (let k = 0; k < (rage ? 5 : 3); k++) { const a = Math.PI / 2 + (k - 1) * 0.5; this.fireShot(e.x, e.y + e.r * 0.5, a, 90); this.shots[this.shots.length - 1].homing = 1.6; } }
    } else {
      if (e.atkT <= 0) { e.atkT = rage ? 3.6 : 4.6; e.spiralT = 1.8; }
      if (e.spiralT > 0) { e.spiralT -= dt; e.spA = (e.spA || 0) + dt * 5; if (((e.t * 12) | 0) !== ((e.t * 12 - dt * 12) | 0)) { for (let k = 0; k < 2; k++) this.fireShot(e.x, e.y, e.spA + k * Math.PI, 100); } }
      if (e.sumT <= 0) { e.sumT = rage ? 6 : 8; for (let k = 0; k < 4; k++) this.spawnFoe('fileuse', 40 + this.R() * (WW - 80), e.y + 20); }
      e.shardT += dt;
      if (e.shardT > 12 && !this.foes.some(o => o.shard && !o.dead)) { e.shardT = 0; this.makeShards(e); this.ring(e.x, e.y, '#d58bff', e.r + 60, 0.6, 5); }
    }
  }
  bossSpecial(e, rage) {
    const p = this.p;
    if (e.type === 'oeil') {
      const ang = Math.atan2(p.y - 10 - e.y, p.x - e.x);
      this.teles.push({ kind: 'laser', x: e.x, y: e.y, ang, t: 1.0, fire: 0.45, owner: e, dmg: 18 });
      if (rage) this.teles.push({ kind: 'laser', x: e.x, y: e.y, ang: ang + (this.R() < 0.5 ? 0.35 : -0.35), t: 1.3, fire: 0.45, owner: e, dmg: 18 });
    } else {
      const n = rage ? 4 : 3;
      for (let k = 0; k < n; k++) { const x = k === 0 ? p.x : this.R.range(30, WW - 30); this.teles.push({ kind: 'col', x, w: 44, t: 1.1 + k * 0.15, fire: 0.35, dmg: 16 }); }
    }
  }
  updateTeles(dt) {
    const p = this.p;
    for (const t of this.teles) {
      t.t -= dt;
      if (t.kind === 'laser' && t.owner && !t.owner.dead && t.t > 0) { t.x = t.owner.x; t.y = t.owner.y; }
      if (t.t <= 0 && !t.hit) {
        t.hit = true; this.shakeIt(7); if (!this.demo) this.au.beam();
        let touch = false;
        if (t.kind === 'laser') { const dx = Math.cos(t.ang), dy = Math.sin(t.ang), px = p.x - t.x, py = p.y - 20 - t.y, proj = px * dx + py * dy; touch = proj > 0 && Math.abs(px * dy - py * dx) < 24; }
        else touch = Math.abs(p.x - t.x) < t.w / 2 + 10;
        if (touch) this.hurt(t.dmg);
      }
      if (t.t <= -t.fire) t.done = true;
    }
    this.teles = this.teles.filter(t => !t.done);
  }
  say(boss, k) { const l = STORY.boss[boss]; if (l && l[k] && !this.demo) this.hk.say && this.hk.say(FOES[boss].name, l[k]); }

  // ---------- événements ----------
  startEvent(force) {
    if (this.mode !== 'play' && this.mode !== 'levelup') return;
    const pool = EVENTS.filter(e => !(e.id === 'benediction' && this.hp > this.st.maxhp * 0.8));
    let tot = pool.reduce((a, e) => a + e.w, 0), r = this.R() * tot, ev = pool[0];
    for (const e of pool) { r -= e.w; if (r <= 0) { ev = e; break; } }
    if (force) ev = EVENTS.find(e => e.id === force);
    this.hk.event && this.hk.event(ev);
    if (!this.demo) this.au.pick();
    switch (ev.id) {
      case 'eclipse': this.ev.eclipse = true; for (const e of this.foes) if (!e.boss) e.spd *= 1.25; break;
      case 'comete': { const id = this.runId; setTimeout(() => { if (id === this.runId) this.spawnFoe('comete', 0, 0); }, 900); break; }
      case 'pluie': for (let k = 0; k < 45; k++) this.gems.push({ x: 20 + Math.random() * (WW - 40), y: -20 - Math.random() * 400, vx: 0, vy: 120, v: Math.random() < 0.15 ? 5 : 1, kind: 'xp', t: 0 }); break;
      case 'nuee': for (let k = 0; k < 14; k++) this.spawnFoe('fileuse', WW / 2 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 26, -20 - Math.ceil(k / 2) * 22); break;
      case 'benediction': this.heal(this.st.maxhp * 0.4); this.shield += 3; this.ring(this.p.x, this.p.y, '#ffd23f', 160, 0.8, 8); break;
      case 'pacte': { const id = this.runId; setTimeout(() => { if (id === this.runId) this.openPact(); }, 1200); break; }
    }
  }
  openPact() {
    if (this.mode !== 'play' || this.demo) return;
    this.mode = 'levelup';
    const pool = PACTS.filter(p => p.id !== 'p_refus'), out = [];
    while (out.length < 2) { const c = this.R.pick(pool); if (!out.includes(c)) out.push(c); }
    out.push(PACTS.find(p => p.id === 'p_refus'));
    this.hk.levelUp && this.hk.levelUp(out, 'pact');
  }

  // ---------- Éveil (ultime) ----------
  ultimate() {
    if (this.ult < 1 || this.mode !== 'play') return false;
    const U = ULTS[this.char.ult] || ULTS.aube, p = this.p, base = BASE_DMG * this.st.dmg;
    this.ult = 0; this.ults++; this.ultFlash = 1; this.ultCol = U.col; this.freeze = 0.12; this.shakeIt(14);
    this.addText(WW / 2, this.H * 0.42, U.name, U.col, 28, true);
    this.ring(p.x, p.y, U.col, 500, 0.9, 14); this.ring(p.x, p.y, '#ffffff', 300, 0.6, 6);
    if (!this.demo) { this.au.ult(); this.vib([20, 30, 60]); }
    const live = () => this.foes.filter(e => !e.dead && e.y > -10);
    switch (this.char.ult) {
      case 'meteores': for (let k = 0; k < 16; k++) this.ultFx.push({ kind: 'meteor', t: k * 0.12, done: false }); break;
      case 'tempete': for (let k = 0; k < 20; k++) this.ultFx.push({ kind: 'strike', t: k * 0.11 }); break;
      case 'hiver': for (const e of live()) { if (!e.boss) e.frozen = 3.5; else e.chill = 4; e.armor = 6; e.slowF = 0.5; this.burst(e.x, e.y, '#c8f6ff', 8, 120); } this.flash = 0.4; break;
      case 'nuit': {
        for (const b of [...this.balls]) for (let k = 0; k < 3; k++) this.spawnBall('spectre', b.x, b.y, Math.atan2(b.vy, b.vx) + (k - 1) * 0.5 + Math.PI * 0.15, null, 1.5, true);
        for (const e of live()) { e.pStacks = Math.min(16, (e.pStacks || 0) + 5); e.poison = 6; e.pDps = (3 + 1.5 * (this.st.elem.venin || 1)) * this.st.dmg; }
        break;
      }
      case 'arc': for (const [k, el] of ['braise', 'givre', 'foudre', 'venin'].entries()) this.ultFx.push({ kind: 'arc', t: k * 0.35, el }); break;
      default: for (const e of live()) this.damage(e, base * (e.boss ? 4 : 7), true, '#ffffff'); this.shots = []; this.flash = 0.9;
    }
    return true;
  }
  updateUlt(dt) {
    this.ultFlash = Math.max(0, this.ultFlash - dt * 1.5);
    const base = BASE_DMG * this.st.dmg;
    for (const u of this.ultFx) {
      u.t -= dt; if (u.t > 0 || u.done) continue;
      const live = this.foes.filter(e => !e.dead && e.y > 0 && !e.shard);
      const tg = live.length ? live[(Math.random() * live.length) | 0] : null;
      if (u.kind === 'meteor') {
        if (!u.x) { u.x = tg ? tg.x : 40 + Math.random() * (WW - 80); u.y = tg ? tg.y : this.H * 0.3; u.fall = 0.35; }
        u.fall -= dt; if (u.fall > 0) continue;
        u.done = true; this.ring(u.x, u.y, '#ff7a3d', 70, 0.4, 6); this.burst(u.x, u.y, '#ffb27a', 18, 260); if (!this.demo) this.au.boom(); this.shakeIt(4);
        for (const e of live) if ((e.x - u.x) ** 2 + (e.y - u.y) ** 2 < (60 + e.r) ** 2) { this.damage(e, base * 3.5, false, '#ff9a5c'); this.applyElem(e, 'braise', base, false); }
      } else if (u.kind === 'strike') {
        u.done = true; if (!tg) continue;
        this.bolt(tg.x + (Math.random() - 0.5) * 40, -10, tg.x, tg.y, '#fff27a'); this.ring(tg.x, tg.y, '#fff27a', 40, 0.3, 4);
        this.damage(tg, base * 3, true, '#fff27a'); this.applyElem(tg, 'foudre', base * 2, true); if (!this.demo) this.au.zap();
      } else if (u.kind === 'arc') {
        u.done = true; this.flash = 0.25;
        for (const e of live) { this.applyElem(e, u.el, base * 2, false); this.damage(e, base * 1.2, false, ELEM[u.el].col); }
        this.ring(this.p.x, this.p.y, ELEM[u.el].glow, 520, 0.6, 10);
      }
    }
    this.ultFx = this.ultFx.filter(u => !u.done);
  }

  fireShot(x, y, a, s) { this.shots.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, r: 6, t: 0 }); if (!this.demo) this.au.shoot(); }
  updateShots(dt) {
    const p = this.p;
    for (const s of this.shots) {
      if (s.dead) continue; s.t += dt;
      if (s.homing > 0) { s.homing -= dt; const a = Math.atan2(p.y - 10 - s.y, p.x - s.x), cur = Math.atan2(s.vy, s.vx), sp = Math.hypot(s.vx, s.vy); let d = a - cur; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU; const na = cur + clamp(d, -2.2 * dt, 2.2 * dt); s.vx = Math.cos(na) * sp; s.vy = Math.sin(na) * sp; }
      s.x += s.vx * dt; s.y += s.vy * dt;
      if (Math.abs(s.x - p.x) < 16 + s.r && Math.abs(s.y - (p.y - 8)) < 20 + s.r) { s.dead = true; this.hurt(8); this.burst(s.x, s.y, '#3dffc8', 10, 160); }
      if (s.y > this.H + 20 || s.x < -20 || s.x > WW + 20) s.dead = true;
    }
    this.shots = this.shots.filter(s => !s.dead);
  }
  kill(e) {
    if (e.dead) return; e.dead = true;
    const big = e.boss || e.elite || e.r > 25;
    this.burst(e.x, e.y, e.col, Math.min(40, 8 + e.r), 120 + e.r * 6);
    this.burst(e.x, e.y, '#ffffff', 5, 80);
    this.ring(e.x, e.y, e.col, e.r * 2.2, 0.35, 3);
    for (let k = 0, n = Math.min(10, 3 + (e.r / 5) | 0); k < n && this.parts.length < 600; k++) { const a = Math.random() * TAU, sp = 60 + Math.random() * 160; this.parts.push({ x: e.x, y: e.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40, t: 0.7, t0: 0.7, col: '#1a0a2e', edge: e.col, s: 3 + Math.random() * e.r * 0.25, g: 1, tri: true, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 14 }); }
    if (!this.demo) this.au.kill(big);
    if (e.shard) { this.score += 50; return; }
    this.kills++;
    this.ult = Math.min(1, this.ult + (e.boss ? 0.3 : e.elite ? 0.08 : 0.011) * this.st.ultRate);
    if (e.type === 'comete') { this.gems.push({ x: e.x, y: e.y, vx: 0, vy: -50, v: 1, kind: 'chest', t: 0 }); this.addText(e.x, e.y - 30, 'TRÉSOR !', '#ffd23f', 20, true); }
    this.score += Math.round(this.scoreMul * e.score * (1 + Math.min(this.combo, 60) * 0.05) * (1 + (this.wave - 1) * 0.15));
    let xp = e.xp;
    while (xp > 0) { const v = xp >= 25 ? 25 : xp >= 5 ? 5 : 1; xp -= v; this.gems.push({ x: e.x + (Math.random() - 0.5) * e.r, y: e.y + (Math.random() - 0.5) * e.r, vx: (Math.random() - 0.5) * 90, vy: -60 - Math.random() * 60, v, kind: 'xp', t: 0, mag: false }); }
    if (this.R() < 0.012 && !this.demo) this.gems.push({ x: e.x, y: e.y, vx: 0, vy: -40, v: 15, kind: 'heart', t: 0 });
    if (e.elite) { this.gems.push({ x: e.x, y: e.y, vx: 0, vy: -50, v: 1, kind: 'chest', t: 0 }); this.shakeIt(6); }
    if (e.type === 'matrice' && !this.clearing) for (let k = 0; k < 3; k++) { const n = this.spawnFoe('larve', clamp(e.x + (k - 1) * 22, 16, WW - 16), e.y + (k % 2) * 10); n.hp *= 0.6; n.r = 12; n.y -= 6; }
    if (e.boss) this.bossDown(e);
  }
  bossDown(e) {
    this.boss = null; this.teles = []; this.say(e.type, 'death'); this.shakeIt(18); this.flash = 1; this.freeze = 0.25; this.slow = 0.2;
    for (let k = 0; k < 4; k++) setTimeout(() => this.ring(e.x, e.y, ['#ffffff', e.col, '#ffd23f', '#7b5bff'][k], 140 + k * 60, 0.7, 8), k * 120);
    this.clearing = true; for (const o of this.foes) if (!o.dead && o !== e && !o.boss) { o.hp = 0; this.kill(o); } this.clearing = false;
    for (const g of this.gems) g.mag = true;
    if (!this.demo) { this.hk.boss && this.hk.boss(null); this.au.win(); this.vib([30, 40, 60]); }
    if (this.wave === 10 && !this.demo && !this.won) { this.won = true; this.winT = 2.4; }
    else this.breakT = 3.5;
  }
  hurt(d) {
    if (this.mode !== 'play') return;
    if (this.demo) return;
    if (this.shield > 0 && d > 0) { this.shield--; this.ring(this.p.x, this.p.y - 20, '#ffd23f', 60, 0.4, 5); this.addText(this.p.x, this.p.y - 50, 'BOUCLIER', '#ffd23f', 15, true); this.au.shield(); return; }
    this.waveHurt++;
    this.hp -= d; this.hurts = (this.hurts || 0) + 1; this.p.hurt = 0.4; this.hurtFlash = 0.5; this.shakeIt(8); this.combo = 0; this.comboTimer = 0;
    this.au.hurt(); this.vib(40);
    this.addText(this.p.x, this.p.y - 40, '−' + Math.round(d), '#ff4d6a', 18, true);
    if (this.hp <= 0) {
      if (this.revive > 0) {
        this.revive--; this.hp = this.st.maxhp * 0.5; this.flash = 1;
        for (const e of this.foes) if (!e.boss && !e.shard && e.y > this.H * 0.35) { e.hp = 0; this.kill(e); }
        this.shots = []; this.ring(this.p.x, this.p.y, '#ffffff', 400, 0.8, 10);
        this.hk.banner && this.hk.banner('SECOND SOUFFLE', 'La lumière refuse de s’éteindre', false);
      } else { this.hp = 0; this.mode = 'dying'; this.dyingT = 1.4; this.au.lose(); this.ring(this.p.x, this.p.y, '#ff3d5a', 300, 1.2, 8); this.burst(this.p.x, this.p.y, this.char.col2, 60, 300); }
    }
  }
  finish(won) {
    this.mode = 'over'; this.au.intensity = 0.05;
    const res = { won, score: this.score, wave: this.wave, time: this.time, kills: this.kills, maxCombo: this.maxCombo, reacts: this.reacts,
      reactSet: { ...this.reactSet }, lvl: this.lvl, char: this.char.id, ults: this.ults, pacts: this.pacts, cleanWaves: this.cleanWaves, seed: this.seed, daily: this.daily, orbs: this.orbs.map(o => o.type), taken: { ...this.taken } };
    this.hk.over && this.hk.over(res);
  }
  continueEndless() { this.mode = 'play'; this.breakT = 2; }

  // ---------- gemmes ----------
  updateGems(dt) {
    const p = this.p, mag = this.st.magnet;
    this.gemChainT -= dt; if (this.gemChainT <= 0) this.gemChain = 0;
    for (const g of this.gems) {
      g.t += dt;
      const dx = p.x - g.x, dy = (p.y - 10) - g.y, d = Math.hypot(dx, dy);
      if (g.mag || d < mag || (this.demo && g.t > 0.5)) {
        g.mag = true; const a = 1400 + g.t * 200; g.vx += dx / d * a * dt; g.vy += dy / d * a * dt; g.vx *= 0.9; g.vy *= 0.9;
      } else { g.vx *= Math.pow(0.1, dt); g.vy = Math.min(g.vy + 420 * dt, 210); }
      g.x += g.vx * dt; g.y += g.vy * dt;
      if (!g.mag && g.y > this.railY - 6) { g.y = this.railY - 6; g.vy = 0; }
      g.x = clamp(g.x, 6, WW - 6);
      if (d < 22) { g.dead = true; this.collect(g); }
      else if (g.t > 14 && !g.mag) g.dead = true;
    }
    this.gems = this.gems.filter(g => !g.dead);
  }
  collect(g) {
    if (g.kind === 'xp') {
      this.xp += g.v * this.st.xpMul * (this.ev.eclipse ? 2 : 1); this.gemChain++; this.gemChainT = 0.4; if (!this.demo) this.au.gem(this.gemChain);
      while (this.xp >= this.xpNext) { this.xp -= this.xpNext; this.lvl++; this.xpNext = this.needXp(this.lvl); this.pendingLvl++; }
      if (this.pendingLvl > 0 && this.mode === 'play') this.openLevel(false);
    } else if (g.kind === 'heart') { this.heal(15); if (!this.demo) this.au.pick(); }
    else if (g.kind === 'chest') { if (!this.demo) { this.au.pick(); this.openLevel(true); } }
  }
  openLevel(chest) {
    if (this.demo) { this.pendingLvl = 0; const c = this.rollCards(1)[0]; if (c) this.takeCard(c); return; }
    if (this.mode !== 'play') return;
    if (!chest) this.pendingLvl--;
    this.mode = 'levelup';
    this.ring(this.p.x, this.p.y, '#ffd23f', 200, 0.6, 6);
    this.au.levelUp(); this.vib(20);
    this.hk.levelUp && this.hk.levelUp(this.rollCards(3, chest), chest);
  }
  rollCards(n, chest) {
    const R = this.R, luck = this.meta.luck || 0;
    const pool = CARDS.filter(c => (this.taken[c.id] || 0) < c.max && (!c.can || c.can(this)));
    const w = c => { let x = RAR[c.rar].w; if (c.rar === 'r') x *= 1 + luck * 0.08; if (c.rar === 'e') x *= 1 + luck * 0.15; if (c.rar === 'l') x *= 1 + luck * 0.25; if (chest && c.rar === 'c') x *= 0.15; if (c.kind === 'elem') x *= 1.4; return x; };
    const out = [];
    for (let k = 0; k < n && pool.length; k++) {
      let tot = pool.reduce((s, c) => s + w(c), 0), r = R() * tot, idx = 0;
      for (let i = 0; i < pool.length; i++) { r -= w(pool[i]); if (r <= 0) { idx = i; break; } }
      out.push(pool.splice(idx, 1)[0]);
    }
    return out;
  }
  takeCard(c) {
    this.taken[c.id] = (this.taken[c.id] || 0) + 1; c.apply(this); if (c.id.startsWith('p_') && c.id !== 'p_refus') this.pacts++;
    if (!this.demo) { this.burst(this.p.x, this.p.y - 20, RAR[c.rar].col, 30, 300); this.ring(this.p.x, this.p.y, RAR[c.rar].col, 120, 0.5, 6); }
  }
  resumeFromLevel() {
    this.mode = 'play';
    if (this.pendingLvl > 0) setTimeout(() => { if (this.mode === 'play' && this.pendingLvl > 0) this.openLevel(false); }, 250);
  }
  reroll() { if (this.rerolls <= 0) return null; this.rerolls--; return this.rollCards(3); }

  // ---------- étincelles, satellites, rayon ----------
  updateSparks(dt) {
    for (const s of this.sparks) {
      s.t -= dt;
      if (!s.tg || s.tg.dead) { let b = null, bd = 1e9; for (const e of this.foes) { if (e.dead) continue; const d = (e.x - s.x) ** 2 + (e.y - s.y) ** 2; if (d < bd) { bd = d; b = e; } } s.tg = b; }
      if (s.tg) { const dx = s.tg.x - s.x, dy = s.tg.y - s.y, d = Math.hypot(dx, dy) || 1; s.vx += dx / d * 2200 * dt; s.vy += dy / d * 2200 * dt; const v = Math.hypot(s.vx, s.vy); if (v > 560) { s.vx *= 560 / v; s.vy *= 560 / v; }
        if (d < s.tg.r + 5) { this.damage(s.tg, this.dmgBase * (0.5 + 0.12 * this.st.nova), false, '#ffffff'); this.burst(s.x, s.y, '#bfe6ff', 4, 100); s.t = 0; } }
      s.x += s.vx * dt; s.y += s.vy * dt;
      if (Math.random() < 0.6) this.parts.push({ x: s.x, y: s.y, vx: 0, vy: 0, t: 0.25, t0: 0.25, col: '#9fdcff', s: 2.2, g: 0 });
    }
    this.sparks = this.sparks.filter(s => s.t > 0);
  }
  updateExtras(dt) {
    const p = this.p;
    this.prismeCd -= dt; if (this.cine > 0) this.cine -= dt;
    if (this.palFade < 1) this.palFade = Math.min(1, this.palFade + dt * 0.5);
    if (this.won) this.dawn = Math.min(1, this.dawn + dt * 0.45);
    // satellites
    if (this.st.sat) {
      this.satA += dt * 2.6;
      for (let k = 0; k < this.st.sat; k++) {
        const a = this.satA + k * TAU / this.st.sat, x = p.x + Math.cos(a) * 62, y = p.y - 16 + Math.sin(a) * 30;
        for (const e of this.foes) if (!e.dead && e.satCd <= 0 && (e.x - x) ** 2 + (e.y - y) ** 2 < (e.r + 10) ** 2) { e.satCd = 0.35; this.damage(e, this.dmgBase * 1.2, false, '#bfe6ff'); this.burst(x, y, '#bfe6ff', 5, 120); }
        for (const s of this.shots) if (!s.dead && (s.x - x) ** 2 + (s.y - y) ** 2 < 300) { s.dead = true; this.burst(s.x, s.y, '#3dffc8', 6, 90); }
      }
    }
    // rayon du Phare
    if (this.st.beam && this.mode === 'play') {
      this.beamT -= dt;
      if (this.beamT <= 0) { this.beamT = 6.5 - this.st.beam * 0.8; this.beams.push({ t: 0.7, w: 22 + this.st.beam * 7 }); if (!this.demo) this.au.beam(); this.shakeIt(4); }
    }
    for (const bm of this.beams) {
      bm.t -= dt; bm.x = p.x;
      for (const e of this.foes) if (!e.dead && e.beamCd <= 0 && Math.abs(e.x - bm.x) < bm.w / 2 + e.r && e.y < p.y) { e.beamCd = 0.12; this.damage(e, this.dmgBase * (0.35 + 0.15 * this.st.beam), false, '#fff7d6'); }
      for (const s of this.shots) if (Math.abs(s.x - bm.x) < bm.w / 2) s.dead = true;
    }
    this.beams = this.beams.filter(b => b.t > 0);
  }

  // ---------- effets ----------
  burst(x, y, col, n, sp) {
    if (this.parts.length > (this.lowGfx ? 260 : 520)) n = Math.ceil(n / 4);
    for (let i = 0; i < n; i++) { const a = Math.random() * TAU, s = sp * (0.3 + Math.random() * 0.7), t = 0.3 + Math.random() * 0.45; this.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t, t0: t, col, s: 1.5 + Math.random() * 2.5, g: 1, line: Math.random() < 0.6 }); }
  }
  ring(x, y, col, r, t, w) { this.rings.push({ x, y, col, r, t, t0: t, w }); }
  bolt(x1, y1, x2, y2, col) {
    const pts = [x1, y1], n = 6; for (let k = 1; k < n; k++) { const f = k / n; pts.push(lerp(x1, x2, f) + (Math.random() - 0.5) * 22, lerp(y1, y2, f) + (Math.random() - 0.5) * 22); } pts.push(x2, y2);
    this.bolts.push({ pts, col, t: 0.18, t0: 0.18 });
  }
  addText(x, y, s, col, size, big) { if (this.texts.length > 70) this.texts.shift(); this.texts.push({ x, y, s, col, size, t: big ? 1.1 : 0.7, t0: big ? 1.1 : 0.7, big, vy: big ? -30 : -55 }); }
  shakeIt(v) { if (this.settings.shake) this.shake = Math.min(22, Math.max(this.shake, v)); }
  vib(ms) { if (this.settings.haptics && !this.demo) try { navigator.vibrate && navigator.vibrate(ms); } catch (_) {} }
  updateFx(dt) {
    for (const p of this.parts) { p.t -= dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.tri) { p.rot += p.vr * dt; p.vy += 200 * dt; } if (p.g) { p.vx *= Math.pow(0.04, dt); p.vy = p.vy * Math.pow(0.04, dt) + 60 * dt; } }
    this.parts = this.parts.filter(p => p.t > 0);
    for (const r of this.rings) r.t -= dt; this.rings = this.rings.filter(r => r.t > 0);
    for (const b of this.bolts) b.t -= dt; this.bolts = this.bolts.filter(b => b.t > 0);
    for (const t of this.texts) { t.t -= dt; t.y += t.vy * dt; t.vy *= Math.pow(0.15, dt); } this.texts = this.texts.filter(t => t.t > 0);
    this.shake *= Math.pow(0.003, dt); if (this.shake < 0.2) this.shake = 0;
    this.flash = Math.max(0, this.flash - dt * 2.5); this.hurtFlash = Math.max(0, this.hurtFlash - dt * 1.6);
  }

  // ---------- rendu ----------
  render() {
    const c = this.cx, s = this.scale * this.dpr, H = this.H, now = performance.now() / 1000;
    c.setTransform(1, 0, 0, 1, 0, 0);
    // fond
    c.globalAlpha = 1; c.drawImage(this.bg(this.prevPal), 0, 0);
    if (this.palFade < 1) { c.globalAlpha = this.palFade; c.drawImage(this.bg(this.palI), 0, 0); c.globalAlpha = 1; } else if (this.prevPal !== this.palI) this.prevPal = this.palI;
    const sx = this.shake ? (Math.random() - 0.5) * this.shake : 0, sy = this.shake ? (Math.random() - 0.5) * this.shake : 0;
    c.setTransform(s, 0, 0, s, sx * s, sy * s);
    const au = PAL[this.palI % PAL.length][3];
    // étoiles mobiles
    c.globalCompositeOperation = 'lighter';
    for (const st of this.stars) { st.y += (6 + st.z * 26) * 0.016; if (st.y > H) { st.y = -2; st.x = Math.random() * WW; } c.fillStyle = `rgba(200,220,255,${0.2 + st.z * 0.6})`; c.fillRect(st.x, st.y, st.z * 1.8 + 0.4, st.z * 1.8 + 0.4); }
    // aurores
    for (let k = 0; k < 2; k++) {
      c.beginPath(); for (let x = -20; x <= WW + 20; x += 20) { const y = H * (0.16 + k * 0.13) + Math.sin(x * 0.012 + now * (0.4 + k * 0.2) + k) * 40 + Math.sin(x * 0.03 - now * 0.7) * 12; x > -20 ? c.lineTo(x, y) : c.moveTo(x, y); }
      c.strokeStyle = k ? '#ff3d8a' : au;
      for (const [w, a] of [[70, 0.035], [36, 0.05], [12, 0.07], [3, 0.12]]) { c.globalAlpha = a; c.lineWidth = w; c.stroke(); }
    }
    c.globalAlpha = 1;
    // grille du sol en perspective
    const ry = this.railY, gy = H - ry;
    c.strokeStyle = au; c.globalAlpha = 0.35; c.lineWidth = 1;
    for (let k = -8; k <= 8; k++) { c.beginPath(); c.moveTo(WW / 2 + k * 30, ry); c.lineTo(WW / 2 + k * 120, H); c.stroke(); }
    const off = (now * 0.6) % 1;
    for (let k = 0; k < 7; k++) { const f = (k + off) / 7, y = ry + gy * f * f; c.globalAlpha = 0.35 * f; c.beginPath(); c.moveTo(0, y); c.lineTo(WW, y); c.stroke(); }
    c.globalAlpha = 1;
    // rail lumineux
    c.drawImage(glow(this.char ? this.char.col2 : au), -60, ry - 30, WW + 120, 60);
    c.fillStyle = '#ffffff'; c.globalAlpha = 0.85; c.fillRect(0, ry - 1, WW, 2); c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
    if (!this.p) { this.drawPost(c); return; }
    const p = this.p;
    // cône de lumière du phare
    c.globalCompositeOperation = 'lighter';
    const cg = c.createLinearGradient(0, p.y, 0, p.y - 420); cg.addColorStop(0, this.char.col2 + '55'); cg.addColorStop(1, this.char.col2 + '00');
    c.fillStyle = cg; c.beginPath(); c.moveTo(p.x - 14, p.y - 10); c.lineTo(p.x - 90, p.y - 420); c.lineTo(p.x + 90, p.y - 420); c.lineTo(p.x + 14, p.y - 10); c.fill();
    c.globalCompositeOperation = 'source-over';
    this.drawGems(c, now);
    for (const e of this.foes) this.drawFoe(c, e, now);
    this.drawShots(c, now);
    this.drawBeams(c, now);
    this.drawTeles(c, now);
    this.drawBalls(c);
    this.drawPlayer(c, now);
    this.drawFx(c);
    this.drawPost(c);
  }
  drawPost(c) {
    const H = this.H;
    if (this.ev && this.ev.eclipse && this.p) {
      const g = c.createRadialGradient(this.p.x, this.p.y - 120, 60, this.p.x, this.p.y - 120, H * 0.75);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,8,.72)'); c.fillStyle = g; c.fillRect(-20, -20, WW + 40, H + 40);
    }
    if (this.dawn > 0) {
      const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, `rgba(255,190,120,${0.05 * this.dawn})`); g.addColorStop(0.6, `rgba(255,140,170,${0.25 * this.dawn})`); g.addColorStop(1, `rgba(255,220,140,${0.5 * this.dawn})`);
      c.globalCompositeOperation = 'lighter'; c.fillStyle = g; c.fillRect(-20, -20, WW + 40, H + 40);
      c.drawImage(glow('#ffd23f'), WW / 2 - 300, this.railY - 160 - 120 * this.dawn, 600, 400); c.globalCompositeOperation = 'source-over';
    }
    if (this.cine > 0) { const k = Math.min(1, this.cine * 2, (2.6 - this.cine) * 3) * 48; c.fillStyle = '#000'; c.fillRect(-20, -20, WW + 40, k + 20); c.fillRect(-20, H - k, WW + 40, k + 20); }
    if (this.ultFlash > 0) { c.globalCompositeOperation = 'lighter'; c.globalAlpha = this.ultFlash * 0.5; c.fillStyle = this.ultCol || '#fff'; c.fillRect(-20, -20, WW + 40, H + 40); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; }
    if (this.hurtFlash > 0) { const g = c.createRadialGradient(WW / 2, H / 2, H * 0.25, WW / 2, H / 2, H * 0.75); g.addColorStop(0, 'rgba(255,0,40,0)'); g.addColorStop(1, `rgba(255,20,60,${this.hurtFlash * 0.7})`); c.fillStyle = g; c.fillRect(-20, -20, WW + 40, H + 40); }
    if (this.flash > 0) { c.fillStyle = `rgba(255,255,255,${this.flash * 0.45})`; c.fillRect(-20, -20, WW + 40, H + 40); }
    if (this.p && this.hp < this.st.maxhp * 0.3 && this.mode === 'play') { const a = 0.18 + Math.sin(performance.now() / 160) * 0.08; const g = c.createRadialGradient(WW / 2, H / 2, H * 0.35, WW / 2, H / 2, H * 0.75); g.addColorStop(0, 'rgba(255,0,40,0)'); g.addColorStop(1, `rgba(255,20,60,${a})`); c.fillStyle = g; c.fillRect(-20, -20, WW + 40, H + 40); }
  }
  drawGems(c, now) {
    c.globalCompositeOperation = 'lighter';
    for (const g of this.gems) {
      if (g.kind === 'xp') {
        const col = g.v >= 25 ? '#ffd23f' : g.v >= 5 ? '#c06bff' : '#3dd6ff', s = g.v >= 25 ? 7 : g.v >= 5 ? 5.5 : 4;
        c.globalAlpha = g.t > 11 ? (Math.sin(now * 20) > 0 ? 0.3 : 0.8) : 0.7; c.drawImage(glow(col), g.x - s * 3, g.y - s * 3, s * 6, s * 6); c.globalAlpha = 1;
        c.fillStyle = '#ffffff'; c.beginPath(); c.moveTo(g.x, g.y - s); c.lineTo(g.x + s * 0.7, g.y); c.lineTo(g.x, g.y + s); c.lineTo(g.x - s * 0.7, g.y); c.fill();
      } else if (g.kind === 'heart') {
        c.drawImage(glow('#ff4d6a'), g.x - 22, g.y - 22, 44, 44); c.fillStyle = '#ffd6de'; c.beginPath(); c.arc(g.x - 4, g.y - 2, 5, 0, TAU); c.arc(g.x + 4, g.y - 2, 5, 0, TAU); c.moveTo(g.x - 9, g.y); c.lineTo(g.x, g.y + 10); c.lineTo(g.x + 9, g.y); c.fill();
      } else {
        const b = Math.sin(now * 5) * 3; c.drawImage(glow('#ffd23f'), g.x - 40, g.y - 40 + b, 80, 80);
        c.globalCompositeOperation = 'source-over'; c.fillStyle = '#3a2300'; c.fillRect(g.x - 12, g.y - 9 + b, 24, 18); c.fillStyle = '#ffd23f'; c.fillRect(g.x - 12, g.y - 9 + b, 24, 6); c.fillRect(g.x - 2, g.y - 9 + b, 4, 18); c.globalCompositeOperation = 'lighter';
      }
    }
    c.globalCompositeOperation = 'source-over';
  }
  blobPath(c, e, now, k = 1) {
    const n = 12, r = e.r * k, w = e.type === 'colosse' ? 0.05 : 0.09;
    c.beginPath();
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU, rr = r * (1 + w * Math.sin(now * 3 + i * 1.7 + e.seed) + (e.hitT > 0 ? 0.08 : 0));
      let sx = Math.cos(a) * rr, sy = Math.sin(a) * rr;
      if (e.type === 'fileuse') { const spike = i % 3 === 0 ? 1.35 : 0.9; sx *= spike; sy *= spike; }
      pts.push(e.x + sx, e.y + sy * (e.type === 'gardien' ? 0.92 : 1));
    }
    for (let i = 0; i < n; i++) { const x1 = pts[i * 2], y1 = pts[i * 2 + 1], j = (i + 1) % n, x2 = pts[j * 2], y2 = pts[j * 2 + 1], mx = (x1 + x2) / 2, my = (y1 + y2) / 2; i ? c.quadraticCurveTo(x1, y1, mx, my) : c.moveTo(mx, my); }
    c.quadraticCurveTo(pts[0], pts[1], (pts[0] + pts[2]) / 2, (pts[1] + pts[3]) / 2);
    c.closePath();
  }
  drawFoe(c, e, now) {
    const p = this.p;
    if (e.y < -e.r * 2 - 10) return;
    c.globalCompositeOperation = 'lighter';
    const gs = e.r * (e.boss ? 3.2 : 2.8);
    c.globalAlpha = e.boss ? 0.8 : 0.55; c.drawImage(glow(e.elite ? '#ffd23f' : e.col), e.x - gs, e.y - gs, gs * 2, gs * 2); c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
    if (e.shard) {
      c.save(); c.translate(e.x, e.y); c.rotate(e.ang + now);
      c.fillStyle = e.flash > 0 ? '#fff' : '#2a0b44'; c.strokeStyle = e.col; c.lineWidth = 2.5;
      c.beginPath(); c.moveTo(0, -e.r); c.lineTo(e.r * 0.65, 0); c.lineTo(0, e.r); c.lineTo(-e.r * 0.65, 0); c.closePath(); c.fill(); c.stroke(); c.restore(); return;
    }
    if (e.type === 'oeil') return this.drawEye(c, e, now);
    if (e.type === 'comete') {
      c.globalCompositeOperation = 'lighter'; c.drawImage(glow('#ffd23f'), e.x - 50, e.y - 50, 100, 100); c.globalCompositeOperation = 'source-over';
      c.save(); c.translate(e.x, e.y); c.rotate(now * 3); c.fillStyle = e.flash > 0 ? '#fff' : '#fff2b0'; c.beginPath();
      for (let k = 0; k < 10; k++) { const r = k % 2 ? e.r * 0.45 : e.r; c.lineTo(Math.cos(k * Math.PI / 5) * r, Math.sin(k * Math.PI / 5) * r); } c.closePath(); c.fill(); c.restore();
      const w = e.r * 2; c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(e.x - w / 2, e.y - e.r - 10, w, 4); c.fillStyle = '#ffd23f'; c.fillRect(e.x - w / 2, e.y - e.r - 10, w * Math.max(0, e.hp / e.maxhp), 4);
      return;
    }
    if (e.type === 'pilier') {
      const r = e.r, fl = e.flash > 0;
      c.fillStyle = fl ? '#ffffff' : '#06101c'; c.strokeStyle = e.col; c.lineWidth = 3;
      c.beginPath(); for (let k = 0; k < 6; k++) { const a = k * TAU / 6 + Math.PI / 6; c.lineTo(e.x + Math.cos(a) * r, e.y + Math.sin(a) * r * 1.15); } c.closePath(); c.fill(); c.stroke();
      c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.5 + Math.sin(now * 2 + e.seed) * 0.2; c.strokeStyle = '#9ff4ff'; c.lineWidth = 1.5;
      c.beginPath(); c.moveTo(e.x, e.y - r * 1.15); c.lineTo(e.x, e.y + r * 1.15); c.moveTo(e.x - r * 0.86, e.y - r * 0.57); c.lineTo(e.x + r * 0.86, e.y + r * 0.57); c.moveTo(e.x + r * 0.86, e.y - r * 0.57); c.lineTo(e.x - r * 0.86, e.y + r * 0.57); c.stroke();
      c.drawImage(glow('#3dd6ff'), e.x - 14, e.y - 14, 28, 28); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
      this.drawStatus(c, e, now);
      if (e.hp < e.maxhp) { const w = r * 1.6; c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(e.x - w / 2, e.y - r * 1.15 - 9, w, 4); c.fillStyle = e.col; c.fillRect(e.x - w / 2, e.y - r * 1.15 - 9, w * Math.max(0, e.hp / e.maxhp), 4); }
      return;
    }
    if (e.type === 'phalene') { // ailes
      const fl = Math.sin(now * 18 + e.seed) * 0.5 + 0.5;
      c.globalCompositeOperation = 'lighter'; c.fillStyle = 'rgba(159,220,255,.35)';
      for (const sd of [-1, 1]) { c.beginPath(); c.ellipse(e.x + sd * e.r * 1.1, e.y - 2, e.r * (0.6 + fl * 0.5), e.r * 0.95, sd * 0.5, 0, TAU); c.fill(); }
      c.globalCompositeOperation = 'source-over';
    }
    if (e.type === 'couronne') return this.drawCrown(c, e, now);
    if (e.type === 'tisserand') return this.drawWeaver(c, e, now);
    if (e.type === 'noeud') {
      if (e.prev && !e.prev.dead) { c.globalCompositeOperation = 'lighter'; c.strokeStyle = 'rgba(61,255,200,.55)'; c.lineWidth = 2; c.beginPath(); c.moveTo(e.prev.x, e.prev.y); c.quadraticCurveTo((e.x + e.prev.x) / 2, (e.y + e.prev.y) / 2 + 8, e.x, e.y); c.stroke(); c.globalCompositeOperation = 'source-over'; }
      c.fillStyle = e.flash > 0 ? '#fff' : '#03140f'; c.strokeStyle = e.col; c.lineWidth = 2; c.beginPath(); c.arc(e.x, e.y, e.r, 0, TAU); c.fill(); c.stroke();
      c.fillStyle = e.col; c.beginPath(); c.arc(e.x, e.y, 3, 0, TAU); c.fill(); this.drawStatus(c, e, now); return;
    }
    // corps
    this.blobPath(c, e, now);
    const bg = c.createRadialGradient(e.x - e.r * 0.3, e.y - e.r * 0.4, e.r * 0.1, e.x, e.y, e.r * 1.1);
    bg.addColorStop(0, '#2b1446'); bg.addColorStop(1, '#07030f');
    c.fillStyle = bg; c.fill();
    c.lineWidth = e.elite ? 3.5 : 2.5; c.strokeStyle = e.elite ? '#ffd23f' : e.col; c.stroke();
    // reflet
    c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.5;
    c.beginPath(); c.arc(e.x, e.y, e.r * 0.78, Math.PI * 1.1, Math.PI * 1.5); c.strokeStyle = '#ffffff'; c.lineWidth = 1.6; c.stroke();
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    // détails par type
    if (e.type === 'colosse') { c.strokeStyle = e.col; c.globalAlpha = 0.7; c.lineWidth = 1.5; c.beginPath(); c.moveTo(e.x - e.r * 0.6, e.y + e.r * 0.2); c.lineTo(e.x - e.r * 0.2, e.y + e.r * 0.45); c.lineTo(e.x + e.r * 0.1, e.y + e.r * 0.3); c.moveTo(e.x + e.r * 0.5, e.y - e.r * 0.5); c.lineTo(e.x + e.r * 0.3, e.y - e.r * 0.2); c.stroke(); c.globalAlpha = 1; }
    if (e.type === 'matrice') { c.globalCompositeOperation = 'lighter'; for (let k = 0; k < 3; k++) { const a = now * 1.5 + k * TAU / 3; c.drawImage(glow(e.col), e.x + Math.cos(a) * e.r * 0.45 - 9, e.y + Math.sin(a) * e.r * 0.45 + 2 - 9, 18, 18); } c.globalCompositeOperation = 'source-over'; }
    if (e.type === 'gardien') {
      c.lineCap = 'round'; c.strokeStyle = e.shieldFlash > 0 ? '#ffffff' : '#ffd27a'; c.lineWidth = 5;
      c.beginPath(); c.arc(e.x, e.y, e.r + 5, Math.PI * 0.12, Math.PI * 0.88); c.stroke();
      c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.5; c.lineWidth = 10; c.strokeStyle = '#ff9a2b'; c.stroke(); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; c.lineCap = 'butt';
    }
    if (e.type === 'cracheur') { c.fillStyle = '#000'; c.beginPath(); c.ellipse(e.x, e.y + e.r * 0.45, e.r * 0.35, e.r * (e.shootT < 0.4 ? 0.3 : 0.15), 0, 0, TAU); c.fill(); c.strokeStyle = e.col; c.lineWidth = 1.5; c.stroke(); }
    if (e.elite && e.affix) { c.font = '800 9px Outfit, sans-serif'; c.textAlign = 'center'; c.fillStyle = '#ffd23f'; c.fillText(e.affix === 'rapide' ? 'RAPIDE' : e.affix === 'regen' ? 'RÉGÉNÉRANT' : 'GÉANT', e.x, e.y + e.r + 12); }
    if (e.elite) { c.fillStyle = '#ffd23f'; for (let k = -1; k <= 1; k++) { c.beginPath(); c.moveTo(e.x + k * 9 - 5, e.y - e.r - 2); c.lineTo(e.x + k * 9, e.y - e.r - 13 + Math.abs(k) * 3); c.lineTo(e.x + k * 9 + 5, e.y - e.r - 2); c.fill(); } }
    // yeux
    const look = Math.atan2(p.y - e.y, p.x - e.x), blink = e.blink < 0;
    const eyes = e.type === 'colosse' ? [[0, -0.1, 0.32]] : e.type === 'matrice' ? [[-0.38, -0.25, 0.2], [0.38, -0.25, 0.2], [0, -0.55, 0.16]] : e.type === 'fileuse' ? [[-0.3, -0.05, 0.28], [0.3, -0.05, 0.28]] : [[-0.34, -0.18, 0.27], [0.34, -0.18, 0.27]];
    for (const [ox, oy, rs] of eyes) {
      const ex = e.x + ox * e.r, ey = e.y + oy * e.r, er = rs * e.r;
      if (blink) { c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(ex - er, ey); c.lineTo(ex + er, ey); c.stroke(); continue; }
      c.fillStyle = e.frozen > 0 ? '#d6f6ff' : '#fff'; c.beginPath(); c.arc(ex, ey, er, 0, TAU); c.fill();
      c.fillStyle = '#0a0414'; c.beginPath(); c.arc(ex + Math.cos(look) * er * 0.4, ey + Math.sin(look) * er * 0.4, er * 0.55, 0, TAU); c.fill();
      c.fillStyle = '#fff'; c.beginPath(); c.arc(ex + Math.cos(look) * er * 0.4 - er * 0.18, ey + Math.sin(look) * er * 0.4 - er * 0.2, er * 0.17, 0, TAU); c.fill();
    }
    // statuts
    this.drawStatus(c, e, now);
    if (e.flash > 0) { this.blobPath(c, e, now); c.fillStyle = `rgba(255,255,255,${Math.min(1, e.flash * 10)})`; c.fill(); }
    if (e.maxhp > 40 && e.hp < e.maxhp) { const w = e.r * 1.6; c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(e.x - w / 2, e.y - e.r - 9, w, 4); c.fillStyle = e.elite ? '#ffd23f' : '#ff4d7a'; c.fillRect(e.x - w / 2, e.y - e.r - 9, w * Math.max(0, e.hp / e.maxhp), 4); }
  }
  drawStatus(c, e, now) {
    if (e.frozen > 0) { c.fillStyle = 'rgba(160,230,255,.35)'; c.strokeStyle = '#c8f6ff'; c.lineWidth = 2; c.beginPath(); for (let k = 0; k < 6; k++) { const a = k * TAU / 6 + 0.5; const x = e.x + Math.cos(a) * e.r * 1.25, y = e.y + Math.sin(a) * e.r * 1.25; k ? c.lineTo(x, y) : c.moveTo(x, y); } c.closePath(); c.fill(); c.stroke(); }
    else if (e.chill > 0) { c.strokeStyle = 'rgba(120,220,255,.8)'; c.lineWidth = 2; c.setLineDash([4, 5]); c.beginPath(); c.arc(e.x, e.y, e.r + 4, now, now + TAU); c.stroke(); c.setLineDash([]); }
    c.globalCompositeOperation = 'lighter';
    if (e.burn > 0) { c.globalAlpha = 0.5 + Math.sin(now * 20) * 0.15; c.drawImage(glow('#ff5a1c'), e.x - e.r * 1.4, e.y - e.r * 1.7, e.r * 2.8, e.r * 2.8); }
    if (e.shock > 0) { c.globalAlpha = 1; c.strokeStyle = '#fff27a'; c.lineWidth = 1.5; c.beginPath(); for (let k = 0; k < 2; k++) { const a = Math.random() * TAU; c.moveTo(e.x + Math.cos(a) * e.r, e.y + Math.sin(a) * e.r); c.lineTo(e.x + Math.cos(a + 0.3) * (e.r + 9), e.y + Math.sin(a + 0.3) * (e.r + 9)); } c.stroke(); }
    if (e.poison > 0) { c.globalAlpha = 0.35; c.drawImage(glow('#5fe02b'), e.x - e.r * 1.5, e.y - e.r * 1.2, e.r * 3, e.r * 3); }
    if (e.armor > 0) { c.globalAlpha = 0.8; c.strokeStyle = '#9ef0ff'; c.lineWidth = 1; c.beginPath(); c.moveTo(e.x - e.r * 0.7, e.y - e.r * 0.7); c.lineTo(e.x + e.r * 0.2, e.y); c.lineTo(e.x - e.r * 0.1, e.y + e.r * 0.6); c.stroke(); }
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  }
  drawEye(c, e, now) {
    const p = this.p, r = e.r;
    // tentacules
    c.strokeStyle = '#1a0614'; c.lineWidth = 9; c.lineCap = 'round';
    for (let k = 0; k < 8; k++) { const a = k * TAU / 8 + Math.sin(now + k) * 0.2; c.beginPath(); c.moveTo(e.x + Math.cos(a) * r * 0.8, e.y + Math.sin(a) * r * 0.8); for (let s = 1; s <= 4; s++) { const rr = r * (0.8 + s * 0.22), aa = a + Math.sin(now * 2 + s + k) * 0.25; c.lineTo(e.x + Math.cos(aa) * rr, e.y + Math.sin(aa) * rr); } c.stroke(); }
    c.lineCap = 'butt';
    c.fillStyle = '#12040c'; c.beginPath(); c.arc(e.x, e.y, r, 0, TAU); c.fill(); c.strokeStyle = e.col; c.lineWidth = 3; c.stroke();
    // sclère
    const sg = c.createRadialGradient(e.x, e.y, r * 0.1, e.x, e.y, r * 0.8); sg.addColorStop(0, '#fff3f6'); sg.addColorStop(1, '#ff9ab4');
    c.fillStyle = sg; c.beginPath(); c.ellipse(e.x, e.y, r * 0.78, r * 0.6 * (e.blink < 0 ? 0.1 : 1), 0, 0, TAU); c.fill();
    const look = Math.atan2(p.y - e.y, p.x - e.x), ix = e.x + Math.cos(look) * r * 0.25, iy = e.y + Math.sin(look) * r * 0.2;
    if (e.blink >= 0) {
      const ig = c.createRadialGradient(ix, iy, 2, ix, iy, r * 0.38); ig.addColorStop(0, '#ffde3d'); ig.addColorStop(0.5, '#ff3d6e'); ig.addColorStop(1, '#5a0020');
      c.fillStyle = ig; c.beginPath(); c.arc(ix, iy, r * 0.36, 0, TAU); c.fill();
      c.fillStyle = '#000'; c.beginPath(); c.ellipse(ix, iy, r * 0.07, r * 0.28, 0, 0, TAU); c.fill();
      c.fillStyle = '#fff'; c.beginPath(); c.arc(ix - r * 0.12, iy - r * 0.12, r * 0.06, 0, TAU); c.fill();
    }
    this.drawStatus(c, e, now);
    if (e.flash > 0) { c.fillStyle = `rgba(255,255,255,${Math.min(0.8, e.flash * 8)})`; c.beginPath(); c.arc(e.x, e.y, r, 0, TAU); c.fill(); }
  }
  drawWeaver(c, e, now) {
    const r = e.r;
    c.strokeStyle = '#0a1a16'; c.lineCap = 'round'; c.lineJoin = 'round';
    for (let k = 0; k < 8; k++) {
      const side = k < 4 ? -1 : 1, i = k % 4, base = (side < 0 ? Math.PI : 0) + (i - 1.5) * 0.45 * side, w = Math.sin(now * 4 + k) * 0.15;
      const kx = e.x + Math.cos(base + w) * r * 1.5, ky = e.y + Math.sin(base + w) * r * 1.1 - 20, fx = e.x + Math.cos(base + w * 2) * r * 2.1, fy = e.y + Math.sin(base) * r * 1.4 + 30;
      c.lineWidth = 7; c.beginPath(); c.moveTo(e.x, e.y); c.lineTo(kx, ky); c.lineTo(fx, fy); c.stroke();
      c.strokeStyle = 'rgba(61,255,200,.6)'; c.lineWidth = 1.5; c.stroke(); c.strokeStyle = '#0a1a16';
    }
    c.lineCap = 'butt';
    c.fillStyle = '#041411'; c.beginPath(); c.ellipse(e.x, e.y, r, r * 0.9, 0, 0, TAU); c.fill(); c.strokeStyle = e.col; c.lineWidth = 3; c.stroke();
    c.beginPath(); c.ellipse(e.x, e.y + r * 0.95, r * 0.55, r * 0.45, 0, 0, TAU); c.fillStyle = '#062a22'; c.fill(); c.stroke();
    const look = Math.atan2(this.p.y - e.y, this.p.x - e.x);
    [[-0.35, -0.2, 0.16], [0.35, -0.2, 0.16], [-0.15, -0.45, 0.1], [0.15, -0.45, 0.1], [-0.55, 0.05, 0.08], [0.55, 0.05, 0.08]].forEach(([ox, oy, rs]) => {
      const ex = e.x + ox * r, ey = e.y + oy * r; c.fillStyle = '#c8fff0'; c.beginPath(); c.arc(ex, ey, rs * r, 0, TAU); c.fill();
      c.fillStyle = '#00140e'; c.beginPath(); c.arc(ex + Math.cos(look) * rs * r * 0.4, ey + Math.sin(look) * rs * r * 0.4, rs * r * 0.5, 0, TAU); c.fill();
    });
    this.drawStatus(c, e, now);
    if (e.flash > 0) { c.fillStyle = `rgba(255,255,255,${Math.min(0.8, e.flash * 8)})`; c.beginPath(); c.ellipse(e.x, e.y, r, r * 0.9, 0, 0, TAU); c.fill(); }
  }
  drawCrown(c, e, now) {
    const r = e.r;
    c.fillStyle = '#0d0418'; c.beginPath(); c.arc(e.x, e.y, r, 0, TAU); c.fill(); c.strokeStyle = e.col; c.lineWidth = 3; c.stroke();
    // couronne
    c.fillStyle = '#1a0830'; c.strokeStyle = '#e2a8ff'; c.lineWidth = 2.5; c.beginPath();
    c.moveTo(e.x - r * 0.9, e.y - r * 0.4);
    for (let k = 0; k <= 4; k++) { const x = e.x - r * 0.9 + k * r * 0.45; c.lineTo(x, e.y - r * (k % 2 ? 0.95 : 1.45)); if (k < 4) c.lineTo(x + r * 0.225, e.y - r * 0.6); }
    c.lineTo(e.x + r * 0.9, e.y - r * 0.4); c.closePath(); c.fill(); c.stroke();
    c.globalCompositeOperation = 'lighter';
    for (let k = 0; k <= 4; k += 2) c.drawImage(glow('#d58bff'), e.x - r * 0.9 + k * r * 0.45 - 14, e.y - r * 1.45 - 14, 28, 28);
    c.globalCompositeOperation = 'source-over';
    // visage
    c.fillStyle = '#fff'; const ey = e.y - r * 0.05;
    for (const s of [-1, 1]) { c.beginPath(); c.moveTo(e.x + s * r * 0.15, ey); c.quadraticCurveTo(e.x + s * r * 0.4, ey - r * 0.25, e.x + s * r * 0.65, ey); c.quadraticCurveTo(e.x + s * r * 0.4, ey + r * 0.12, e.x + s * r * 0.15, ey); c.fill(); }
    c.strokeStyle = '#d58bff'; c.lineWidth = 2; c.beginPath(); c.arc(e.x, e.y + r * 0.35, r * 0.3, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
    this.drawStatus(c, e, now);
    if (e.flash > 0) { c.fillStyle = `rgba(255,255,255,${Math.min(0.8, e.flash * 8)})`; c.beginPath(); c.arc(e.x, e.y, r, 0, TAU); c.fill(); }
  }
  drawShots(c, now) {
    for (const s of this.shots) {
      c.globalCompositeOperation = 'lighter'; c.drawImage(glow(s.homing !== undefined ? '#c8fff0' : '#3dffc8'), s.x - 18, s.y - 18, 36, 36); c.globalCompositeOperation = 'source-over';
      c.fillStyle = '#04100c'; c.beginPath(); c.arc(s.x, s.y, s.r, 0, TAU); c.fill(); c.strokeStyle = '#3dffc8'; c.lineWidth = 2; c.stroke();
    }
  }
  drawBeams(c, now) {
    const p = this.p;
    c.globalCompositeOperation = 'lighter';
    for (const b of this.beams) {
      const a = Math.min(1, b.t * 4) * (0.8 + Math.random() * 0.2), w = b.w * (0.8 + Math.random() * 0.3);
      const g = c.createLinearGradient(b.x - w, 0, b.x + w, 0); g.addColorStop(0, 'rgba(255,220,120,0)'); g.addColorStop(0.5, `rgba(255,240,190,${a})`); g.addColorStop(1, 'rgba(255,220,120,0)');
      c.fillStyle = g; c.fillRect(b.x - w, 0, w * 2, p.y - 20);
      c.fillStyle = `rgba(255,255,255,${a})`; c.fillRect(b.x - w * 0.12, 0, w * 0.24, p.y - 20);
      c.drawImage(glow('#ffd23f'), b.x - 60, p.y - 80, 120, 120);
    }
    c.globalCompositeOperation = 'source-over';
  }
  drawTeles(c, now) {
    for (const t of this.teles) {
      if (t.t > 0) { // avertissement
        const a = 0.35 + Math.sin(now * 30) * 0.2;
        c.globalAlpha = a; c.strokeStyle = '#ff3d5a'; c.fillStyle = 'rgba(255,40,80,.12)'; c.lineWidth = 2; c.setLineDash([10, 8]);
        if (t.kind === 'laser') { c.beginPath(); c.moveTo(t.x, t.y); c.lineTo(t.x + Math.cos(t.ang) * 1400, t.y + Math.sin(t.ang) * 1400); c.stroke(); }
        else { c.fillRect(t.x - t.w / 2, 0, t.w, this.railY); c.strokeRect(t.x - t.w / 2, 0, t.w, this.railY); }
        c.setLineDash([]); c.globalAlpha = 1;
      } else { // tir
        const a = 1 + t.t / t.fire;
        c.globalCompositeOperation = 'lighter';
        if (t.kind === 'laser') {
          for (const [w, col] of [[44, 'rgba(255,40,90,'], [18, 'rgba(255,150,180,'], [6, 'rgba(255,255,255,']]) { c.strokeStyle = col + a + ')'; c.lineWidth = w * (0.7 + Math.random() * 0.3); c.beginPath(); c.moveTo(t.x, t.y); c.lineTo(t.x + Math.cos(t.ang) * 1400, t.y + Math.sin(t.ang) * 1400); c.stroke(); }
        } else {
          const g = c.createLinearGradient(t.x - t.w, 0, t.x + t.w, 0); g.addColorStop(0, 'rgba(180,60,255,0)'); g.addColorStop(0.5, `rgba(230,170,255,${a})`); g.addColorStop(1, 'rgba(180,60,255,0)');
          c.fillStyle = g; c.fillRect(t.x - t.w, 0, t.w * 2, this.railY + 10);
        }
        c.globalCompositeOperation = 'source-over';
      }
    }
    // météores en chute
    c.globalCompositeOperation = 'lighter';
    for (const u of this.ultFx) if (u.kind === 'meteor' && u.x && u.fall > 0) {
      const f = 1 - u.fall / 0.35, mx = u.x + (1 - f) * 120, my = u.y - (1 - f) * 360;
      c.strokeStyle = 'rgba(255,140,60,.8)'; c.lineWidth = 8; c.lineCap = 'round'; c.beginPath(); c.moveTo(mx + 40, my - 120); c.lineTo(mx, my); c.stroke(); c.lineCap = 'butt';
      c.drawImage(glow('#ff7a3d'), mx - 30, my - 30, 60, 60); c.fillStyle = '#fff'; c.beginPath(); c.arc(mx, my, 6, 0, TAU); c.fill();
    }
    c.globalCompositeOperation = 'source-over';
  }
  drawBalls(c) {
    c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
    for (const b of this.balls) {
      const E = ELEM[b.type], t = b.trail, n = t.length / 2;
      for (let k = 1; k < n; k++) { c.strokeStyle = E.glow; c.globalAlpha = (k / n) * 0.55; c.lineWidth = b.r * 1.6 * (k / n); c.beginPath(); c.moveTo(t[k * 2 - 2], t[k * 2 - 1]); c.lineTo(t[k * 2], t[k * 2 + 1]); c.stroke(); }
      c.globalAlpha = 1;
      const gs = b.r * (b.mult > 1.2 ? 6 : 4.5); c.drawImage(glow(E.glow), b.x - gs, b.y - gs, gs * 2, gs * 2);
      c.fillStyle = E.col; c.beginPath(); c.arc(b.x, b.y, b.r, 0, TAU); c.fill();
      c.fillStyle = '#ffffff'; c.beginPath(); c.arc(b.x, b.y, b.r * 0.55, 0, TAU); c.fill();
    }
    c.globalAlpha = 1; c.lineCap = 'butt'; c.globalCompositeOperation = 'source-over';
  }
  drawPlayer(c, now) {
    const p = this.p, ch = this.char;
    if (this.mode === 'dying' || (this.mode === 'over' && !this.won)) return;
    const sq = p.squash, bob = Math.sin(now * 3) * 2, x = p.x, y = p.y - 30 + bob;
    // zone de capture (si un orbe descend près)
    const near = this.balls.some(b => b.vy > 0 && b.y > p.y - 200 && Math.abs(b.x - p.x) < 120);
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = near ? 0.55 : 0.18; c.strokeStyle = ch.col2; c.lineWidth = 2;
    c.beginPath(); c.ellipse(x, p.y - 4, this.st.catchR, 9, 0, 0, TAU); c.stroke();
    c.globalAlpha = 0.9; c.drawImage(glow(ch.col2), x - 70, y - 60, 140, 120);
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    if (this.combo >= 10) { // aura de combo
      const k = Math.min(1, (this.combo - 10) / 40), col = this.combo >= 50 ? `hsl(${(now * 200) % 360},100%,65%)` : this.combo >= 25 ? '#ff8ad0' : '#7fe8ff';
      c.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 3; i++) { const a = now * 3 + i * 2.1; c.strokeStyle = col; c.globalAlpha = 0.35 + k * 0.4; c.lineWidth = 2 + k * 2; c.beginPath(); c.ellipse(x, y, 30 + i * 6 + Math.sin(a) * 3, 40 + i * 5, 0, a, a + 2.4); c.stroke(); }
      c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    }
    if (this.shield > 0) { c.globalCompositeOperation = 'lighter'; c.strokeStyle = '#ffd23f'; c.globalAlpha = 0.5 + Math.sin(now * 6) * 0.2; c.lineWidth = 2.5; c.beginPath(); c.arc(x, y, 44, 0, TAU); c.stroke(); c.globalAlpha = 0.15; c.fillStyle = '#ffd23f'; c.fill(); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; }
    if (this.ult >= 1) { c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.5 + Math.sin(now * 8) * 0.3; c.drawImage(glow(ULTS[this.char.ult].col), x - 60, y - 70, 120, 120); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; }
    // anneau arrière
    c.strokeStyle = ch.col; c.lineWidth = 2; c.globalAlpha = 0.6;
    c.beginPath(); c.ellipse(x, y + 4, 36, 10, 0, Math.PI, TAU); c.stroke(); c.globalAlpha = 1;
    // cristal taillé
    const h = 30 * (1 - sq * 0.12), w = 22 * (1 + sq * 0.15), tw = Math.sin(p.rot) * 0.5;
    drawGem(c, x, y, w, h, ch.col, ch.col2, tw, 1.5);
    if (p.hurt > 0 && Math.sin(now * 50) > 0) { c.fillStyle = 'rgba(255,60,90,.6)'; gemPath(c, x, y, w, h); c.fill(); }
    // anneau avant
    c.strokeStyle = ch.col; c.lineWidth = 2.5; c.beginPath(); c.ellipse(x, y + 4, 36, 10, 0, 0, Math.PI); c.stroke();
    // orbes prêts
    const ready = this.orbs.filter(o => o.state === 'ready');
    c.globalCompositeOperation = 'lighter';
    ready.slice(0, 14).forEach((o, i) => { const a = now * 2 + i * TAU / Math.max(ready.length, 1), ox = x + Math.cos(a) * 36, oy = y + 4 + Math.sin(a) * 10; c.drawImage(glow(ELEM[o.type].glow), ox - 9, oy - 9, 18, 18); c.fillStyle = ELEM[o.type].col; c.beginPath(); c.arc(ox, oy, 2.6, 0, TAU); c.fill(); });
    // satellites
    for (let k = 0; k < this.st.sat; k++) { const a = this.satA + k * TAU / this.st.sat, sx = p.x + Math.cos(a) * 62, sy = p.y - 16 + Math.sin(a) * 30; c.drawImage(glow('#9fdcff'), sx - 20, sy - 20, 40, 40); c.fillStyle = '#ffffff'; c.beginPath(); c.arc(sx, sy, 5, 0, TAU); c.fill(); }
    for (const s of this.sparks) { c.drawImage(glow('#9fdcff'), s.x - 10, s.y - 10, 20, 20); }
    c.globalCompositeOperation = 'source-over';
  }
  drawFx(c) {
    c.globalCompositeOperation = 'lighter';
    c.globalCompositeOperation = 'source-over';
    for (const p of this.parts) {
      if (!p.tri) continue;
      const a = p.t / p.t0; c.globalAlpha = Math.min(1, a * 1.5);
      c.save(); c.translate(p.x, p.y); c.rotate(p.rot); c.fillStyle = p.col; c.strokeStyle = p.edge; c.lineWidth = 1.5;
      c.beginPath(); c.moveTo(0, -p.s); c.lineTo(p.s * 0.8, p.s * 0.6); c.lineTo(-p.s * 0.7, p.s * 0.5); c.closePath(); c.fill(); c.stroke(); c.restore();
    }
    c.globalCompositeOperation = 'lighter';
    for (const p of this.parts) {
      if (p.tri) continue;
      const a = p.t / p.t0; c.globalAlpha = a;
      if (p.line) { c.strokeStyle = p.col; c.lineWidth = p.s * a; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035); c.stroke(); }
      else { c.fillStyle = p.col; c.fillRect(p.x - p.s / 2, p.y - p.s / 2, p.s, p.s); }
    }
    for (const r of this.rings) { const f = 1 - r.t / r.t0; c.globalAlpha = (1 - f) * 0.9; c.strokeStyle = r.col; c.lineWidth = r.w * (1 - f) + 0.5; c.beginPath(); c.arc(r.x, r.y, r.r * (0.2 + 0.8 * Math.sqrt(f)), 0, TAU); c.stroke(); }
    for (const b of this.bolts) { c.globalAlpha = b.t / b.t0; for (const [w, col] of [[6, b.col], [2, '#ffffff']]) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); for (let k = 0; k < b.pts.length; k += 2) k ? c.lineTo(b.pts[k], b.pts[k + 1]) : c.moveTo(b.pts[k], b.pts[k + 1]); c.stroke(); } }
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    for (const t of this.texts) {
      const a = Math.min(1, t.t / t.t0 * 2.5), pop = t.big ? 1 + Math.max(0, (t.t - t.t0 + 0.15) / 0.15) * 0.6 : 1;
      c.globalAlpha = a; c.font = `900 ${Math.round(t.size * pop)}px Unbounded, Outfit, system-ui, sans-serif`;
      c.strokeStyle = 'rgba(8,4,20,.85)'; c.lineWidth = t.big ? 5 : 3.5; c.strokeText(t.s, t.x, t.y); c.fillStyle = t.col; c.fillText(t.s, t.x, t.y);
    }
    c.globalAlpha = 1;
  }
}
