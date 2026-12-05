// PRISMA — interface, sauvegarde, défis partagés, carte de score
import { Game, drawGem } from './game.js';
import { Audio } from './audio.js';
import { ELEM, REACT, FOES, CHARS, META, RAR, CARDS, hashStr, STORY, ULTS, ACH, MOONS } from './data.js';

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => Math.round(n).toLocaleString('fr-FR');

// ---------- sauvegarde ----------
const KEY = 'prisma-save-v1';
const DEF = { eclats: 0, meta: {}, chars: { veille: 1 }, sel: 'veille', best: 0, bestWave: 0, daily: {}, codex: { r: {}, f: {} }, set: { sfx: true, music: true, shake: true, haptics: true }, runs: 0, tutoDone: false, kills: 0, ults: 0, ach: {}, introSeen: false, wins: 0 };
let S;
try { S = Object.assign(structuredClone(DEF), JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { S = structuredClone(DEF); }
S.set = Object.assign({}, DEF.set, S.set); S.codex = Object.assign({ r: {}, f: {} }, S.codex);
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };

// ---------- moteur ----------
const audio = new Audio(); audio.setSfx(S.set.sfx); audio.setMusic(S.set.music);
const stage = $('#stage');
let run = null; // infos de la partie en cours
const game = new Game($('#cv'), audio, {
  resize: (w, h) => { stage.style.width = w + 'px'; stage.style.height = h + 'px'; },
  hud: g => hud(g),
  banner: (a, b, boss, c) => banner(a, b, boss, c),
  say: (n, t) => say(n, t),
  event: ev => showEvent(ev),
  boss: name => { $('#boss').classList.toggle('on', !!name); if (name) $('#bossN').textContent = name; },
  levelUp: (cards, chest) => showLevel(cards, chest),
  discover: key => discover(key),
  over: res => endRun(res),
});
game.settings.shake = S.set.shake; game.settings.haptics = S.set.haptics;
game.resize();
const startDemo = () => {
  game.start({ char: 'veille', demo: true, seed: 7, meta: { orb: 1 } });
  for (const t of ['braise', 'givre', 'foudre', 'venin']) { game.addOrb(t); game.st.elem[t] = 2; }
  game.st.sat = 2; game.st.beam = 2; game.wave = 2; game.breakT = 0.2;
};
startDemo();
setInterval(() => { if (game.demo && game.mode !== 'idle' && game.time > 70) startDemo(); }, 5000);

// ---------- écrans ----------
const sheets = ['#chars', '#sanct', '#codex', '#settings', '#pause', '#end', '#shareSheet'];
function show(id) { for (const s of sheets) $(s).classList.toggle('on', s === id); }
function closeSheets() { for (const s of sheets) $(s).classList.remove('on'); }
document.querySelectorAll('.sheet .x').forEach(b => b.addEventListener('click', () => { audio.click(); $(('#' + b.closest('.sheet').id)).classList.remove('on'); if (game.mode === 'paused') show('#pause'); }));
let toastT;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2200); }

function refreshTitle() {
  document.querySelectorAll('.ecl').forEach(e => e.textContent = fmt(S.eclats));
  $('#tEclats').textContent = fmt(S.eclats);
  const ch = CHARS.find(c => c.id === S.sel) || CHARS[0];
  $('#charInfo').textContent = ch.name;
  $('#best').textContent = S.best ? `Record : ${fmt(S.best)} pts · vague ${S.bestWave}` : 'Huit minutes pour ramener l’aube.';
  const d = todayKey(), db = S.daily[d];
  $('#dailyInfo').textContent = (db ? `Record ${fmt(db)} · ` : '') + `${dailyMoon().name} · ${dailyChar().name}`;
  $('#bDaily').title = dailyMoon().desc;
}

// ---------- défis ----------
function todayKey() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
function dailySeed() { return hashStr('prisma-' + todayKey()); }
function dailyChar() { return CHARS[dailySeed() % CHARS.length]; }
function dailyMoon() { return MOONS[(dailySeed() >>> 5) % MOONS.length]; }
let chal = null;
function parseHash() {
  const m = location.hash.match(/^#defi-([a-z0-9]+)-([a-z]+)-(\d+)$/);
  if (!m) return;
  const ch = CHARS.find(c => c.id === m[2]); if (!ch) return;
  chal = { seed: parseInt(m[1], 36) >>> 0, char: ch.id, score: +m[3] };
  $('#chal').classList.add('on'); $('#chalScore').textContent = fmt(chal.score); $('#chalChar').textContent = ch.name;
}
function challengeUrl(res) {
  const base = location.href.split('#')[0].split('?')[0];
  return `${base}#defi-${(res.seed >>> 0).toString(36)}-${res.char}-${res.score}`;
}

// ---------- histoire ----------
let storyQ = null;
function playStory(slides, done, col) {
  storyQ = { slides, i: 0, done };
  $('#story').style.setProperty('--sc', col || '#9f8bff');
  $('#story').classList.add('on'); renderStory();
}
function renderStory() {
  const q = storyQ, sl = q.slides[q.i];
  $('#storyT').textContent = sl.t; $('#storyS').textContent = sl.s;
  const t = $('#storyTxt'); t.style.animation = 'none'; void t.offsetWidth; t.style.animation = '';
  $('#storyDots').innerHTML = q.slides.map((_, k) => `<i class="${k === q.i ? 'on' : ''}"></i>`).join('');
  $('#story .gemart').style.opacity = q.i === 1 && q.slides === STORY.intro ? 0.15 : 1;
  $('#storyNext').textContent = q.i === q.slides.length - 1 ? 'Commencer' : 'Suite';
  if (q.slides === STORY.ending) $('#storyNext').textContent = q.i === q.slides.length - 1 ? 'Continuer' : 'Suite';
  audio.init(); audio.tone && audio.ctx && audio.tone(220 * (1 + q.i * 0.25), 0.8, 'triangle', 0.06, 1, audio.send);
}
function storyStep(skip) {
  if (!storyQ) return;
  if (!skip && storyQ.i < storyQ.slides.length - 1) { storyQ.i++; renderStory(); return; }
  const d = storyQ.done; storyQ = null; $('#story').classList.remove('on'); d && d();
}
$('#story').addEventListener('click', e => { if (!e.target.closest('#storySkip')) storyStep(false); });
$('#storySkip').addEventListener('click', () => storyStep(true));

// ---------- lancement ----------
function startRun(opts) {
  audio.init(); audio.startMusic();
  closeSheets(); $('#title').classList.remove('on'); $('#hud').classList.add('on');
  $('#boss').classList.remove('on');
  run = opts;
  game.settings.shake = S.set.shake; game.settings.haptics = S.set.haptics;
  game.start({ char: opts.char, seed: opts.seed, meta: S.meta, daily: !!opts.daily, moon: opts.moon });
  if (!S.tutoDone) hint('Glisse pour déplacer le Phare · rattrape les orbes qui redescendent', 7000);
  const U = ULTS[(CHARS.find(c => c.id === opts.char) || CHARS[0]).ult]; $('#ultBtn').style.setProperty('--uc', U.col); $('#ultBtn').title = U.name + ' — ' + U.desc;
  lastHud = {};
}
$('#bPlay').addEventListener('click', () => { const go = () => startRun({ char: S.sel, seed: (Math.random() * 2 ** 31) | 0 }); if (!S.introSeen) { S.introSeen = true; save(); audio.init(); playStory(STORY.intro, go); } else go(); });
$('#bDaily').addEventListener('click', () => { startRun({ char: dailyChar().id, seed: dailySeed(), daily: true, moon: dailyMoon().id }); setTimeout(() => showEvent({ name: dailyMoon().name.toUpperCase(), desc: dailyMoon().desc }), 400); });
$('#bChal').addEventListener('click', () => { if (chal) startRun({ char: chal.char, seed: chal.seed, chal: chal.score }); });

// ---------- HUD ----------
let lastHud = {};
let hintT;
function hint(t, ms) { const h = $('#hint'); h.textContent = t; h.classList.add('on'); clearTimeout(hintT); hintT = setTimeout(() => h.classList.remove('on'), ms); }
function setTxt(id, v) { if (lastHud[id] !== v) { lastHud[id] = v; $(id).textContent = v; } }
function setW(id, f) { const v = Math.round(clamp01(f) * 1000) / 10; if (lastHud[id] !== v) { lastHud[id] = v; $(id).style.width = v + '%'; } }
const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
const COMBO_COL = ['#9fdcff', '#7fe8ff', '#b6ff5c', '#ffd23f', '#ff9a3d', '#ff3d8a', '#d58bff', '#ffffff'];
function hud(g) {
  setW('#hpI', g.hp / g.st.maxhp); setTxt('#hpT', `${Math.ceil(g.hp)} / ${Math.round(g.st.maxhp)}`);
  setTxt('#scoreT', fmt(g.score)); setTxt('#lvT', g.lvl); setW('#xpI', g.xp / g.xpNext);
  setTxt('#waveT', g.wave > 10 ? 'NUIT ÉTERNELLE ' + (g.wave - 10) : 'VAGUE ' + Math.max(1, g.wave) + ' / 10');
  const cb = $('#combo');
  if (g.combo >= 2) {
    cb.classList.add('on');
    if (lastHud.combo !== g.combo) { cb.classList.remove('pop'); void cb.offsetWidth; cb.classList.add('pop'); lastHud.combo = g.combo; cb.style.color = COMBO_COL[Math.min(7, Math.floor(g.combo / 5))]; }
    setTxt('#comboN', '×' + g.combo); $('#comboBar').style.transform = `scaleX(${clamp01(g.comboTimer / (3 + g.st.comboT))})`;
  } else { cb.classList.remove('on'); lastHud.combo = 0; }
  if (g.boss) setW('#bossI', g.boss.hp / g.boss.maxhp);
  const up = Math.round(g.ult * 100) / 100;
  if (lastHud.ult !== up) { lastHud.ult = up; const u = $('#ultBtn'); u.style.setProperty('--p', up); u.classList.toggle('ready', up >= 1); if (up >= 1 && !S.ultHint) { S.ultHint = 1; save(); hint('Éveil prêt ! Touche le bouton (ou Espace)', 4000); } }
  if (!S.tutoDone && g.combo >= 2) { S.tutoDone = true; save(); hint('Bravo ! Chaque capture fait monter le combo et les dégâts', 3500); }
}
let banT;
function banner(a, b, boss, c) {
  const el = $('#banner'); $('#banA').textContent = a; $('#banB').textContent = b; $('#banC').textContent = c || '';
  el.classList.toggle('boss', !!boss); el.classList.remove('go'); void el.offsetWidth; el.classList.add('go');
}
let sayT;
function say(n, t) { $('#sayN').textContent = n; $('#sayT').textContent = t; $('#say').classList.add('on'); audio.say(); clearTimeout(sayT); sayT = setTimeout(() => $('#say').classList.remove('on'), 3600); }
function showEvent(ev) { $('#evtA').textContent = ev.name; $('#evtB').textContent = ev.desc; const el = $('#evt'); el.classList.remove('go'); void el.offsetWidth; el.classList.add('go'); audio.event(); }
let discT;
function discover(key) {
  const r = REACT[key];
  if (!S.codex.r[key]) { S.codex.r[key] = 1; save(); const d = $('#disc'); d.innerHTML = `Nouvelle réaction : <span style="color:${r.col}">${esc(r.name)}</span>`; d.classList.add('on'); clearTimeout(discT); discT = setTimeout(() => d.classList.remove('on'), 2600); }
}

// ---------- icônes ----------
const IC = {
  dmg: '<path d="M12 2l2.6 6.4L21 9l-5 4.4L17.5 20 12 16.6 6.5 20 8 13.4 3 9l6.4-.6z"/>',
  rate: '<path d="M6 13l6-6 6 6M6 19l6-6 6 6"/>',
  speed: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
  size: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',
  crit: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  pierce: '<path d="M3 21L21 3M14 3h7v7M8 9l7 7"/>',
  magnet: '<path d="M6 3v9a6 6 0 0 0 12 0V3M6 7h4M14 7h4"/>',
  hp: '<path d="M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5z"/>',
  heal: '<path d="M12 5v14M5 12h14"/>',
  nova: '<path d="M12 2v6M12 16v6M2 12h6M16 12h6M5 5l3.5 3.5M15.5 15.5 19 19M5 19l3.5-3.5M15.5 8.5 19 5"/>',
  sat: '<ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(-25 12 12)"/><circle cx="12" cy="12" r="3"/><circle cx="20" cy="8" r="1.6"/>',
  beam: '<path d="M10 2h4v15h-4zM6 22l6-5 6 5z"/>',
  gerbe: '<circle cx="7" cy="17" r="3"/><circle cx="17" cy="7" r="3"/><circle cx="17" cy="17" r="2"/><path d="M9 15l6-6M9.5 17H15"/>',
  catch: '<path d="M3 10c0 6 4 10 9 10s9-4 9-10"/><circle cx="12" cy="6" r="3"/>',
  ricochet: '<path d="M3 20l5-14 5 10 4-12 4 8"/>',
  regen: '<path d="M12 2C8 8 6 11 6 14a6 6 0 0 0 12 0c0-3-2-6-6-12z"/>',
  xp: '<path d="M12 2l7 10-7 10-7-10z"/><path d="M5 12h14"/>',
  catal: '<path d="M9 2h6M10 2v6L4 20h16L14 8V2"/><path d="M7 15h10"/>',
  prisme: '<path d="M12 3l8 15H4z"/><path d="M1 9l7 4M23 8l-6 5M23 13l-5 2"/>',
  chrono: '<path d="M6 2h12M6 22h12M7 2c0 6 10 6 10 10S7 16 7 22M17 2c0 6-10 6-10 10s10 4 10 10"/>',
};
function cardIcon(c) {
  if (c.elem) {
    const E = ELEM[c.elem], id = 'g' + c.id;
    return `<svg viewBox="0 0 40 40"><defs><radialGradient id="${id}"><stop offset="0" stop-color="#fff"/><stop offset=".35" stop-color="${E.col}"/><stop offset=".7" stop-color="${E.glow}" stop-opacity=".6"/><stop offset="1" stop-color="${E.glow}" stop-opacity="0"/></radialGradient></defs><circle cx="20" cy="20" r="19" fill="url(#${id})"/>${c.kind === 'elem' ? '<path d="M20 9v22M9 20h22" stroke="#1a0a2e" stroke-width="3.5" stroke-linecap="round"/>' : ''}</svg>`;
  }
  return `<svg viewBox="0 0 24 24" fill="none" stroke="${RAR[c.rar].col}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${IC[c.icon] || IC.dmg}</svg>`;
}

// ---------- montée de niveau ----------
let curCards = [];
function showLevel(cards, chest) {
  curCards = cards;
  const pact = chest === 'pact';
  $('#lvlH').textContent = pact ? 'LE MARCHAND D’OMBRES' : chest ? 'COFFRE D’ÉLITE' : 'NIVEAU ' + game.lvl;
  $('#lvlS').textContent = pact ? '« Tout pouvoir a un prix, petite lumière… »' : chest ? 'Un trésor arraché au Néant' : 'Choisis une amélioration';
  $('#lvlH').style.filter = pact ? 'hue-rotate(250deg)' : '';
  $('#cards').innerHTML = cards.map((c, i) => {
    const lv = game.taken[c.id] || 0, R = RAR[c.rar];
    return `<button class="card ${c.rar}" data-i="${i}" style="--rc:${R.col}"><span class="ic">${cardIcon(c)}</span><span style="flex:1"><span class="rar">${esc(R.name)}</span><h3>${esc(c.name)}</h3><p>${esc(c.desc(game))}</p></span><span class="k">${c.max < 9 ? (lv ? 'Niv ' + (lv + 1) : 'Nouveau') : ''}</span></button>`;
  }).join('');
  $('#bReroll').style.display = game.rerolls > 0 && !pact ? '' : 'none';
  $('#bReroll').textContent = `Relancer (${game.rerolls})`;
  $('#lvl').classList.add('on');
  $('#cards').querySelectorAll('.card').forEach(b => b.addEventListener('click', () => pickCard(+b.dataset.i)));
}
let pickLock = 0;
function pickCard(i) {
  const c = curCards[i]; if (!c || performance.now() < pickLock) return;
  pickLock = performance.now() + 300;
  audio.pick(); game.takeCard(c); $('#lvl').classList.remove('on'); game.resumeFromLevel();
}
$('#bReroll').addEventListener('click', () => { const r = game.reroll(); if (r) { audio.click(); showLevel(r, false); } });

// ---------- pause ----------
function pause() {
  if (game.mode !== 'play' || game.demo) return;
  game.mode = 'paused'; audio.stopMusic();
  $('#pauseBuild').innerHTML = buildHtml(game.orbs.map(o => o.type), game.taken) + `<div class="mut" style="font-size:13px;margin-top:8px">Niveau ${game.lvl} · ${fmt(game.kills)} ombres · combo max ×${game.maxCombo} · ${game.reacts} réactions</div>`;
  show('#pause');
}
function resume() { if (game.mode !== 'paused') return; closeSheets(); game.mode = 'play'; audio.startMusic(); }
$('#ultBtn').addEventListener('pointerdown', e => { e.stopPropagation(); game.ultimate(); });
$('#pauseBtn').addEventListener('click', () => { audio.click(); pause(); });
$('#bResume').addEventListener('click', () => { audio.click(); resume(); });
$('#bPauseSet').addEventListener('click', () => { renderSettings(); show('#settings'); });
$('#bQuit').addEventListener('click', () => { closeSheets(); game.mode = 'play'; game.finish(false); });
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
window.addEventListener('keydown', e => {
  if (e.key === 'Escape' || e.key === 'p') { if (game.mode === 'play') pause(); else if (game.mode === 'paused' && $('#pause').classList.contains('on')) resume(); }
  if ($('#lvl').classList.contains('on') && ['1', '2', '3'].includes(e.key)) pickCard(+e.key - 1);
  if (e.key === ' ' && game.mode === 'play' && !game.demo) { e.preventDefault(); game.ultimate(); }
});
function buildHtml(orbs, taken) {
  const cnt = {}; orbs.forEach(o => cnt[o] = (cnt[o] || 0) + 1);
  const orbH = Object.keys(cnt).map(k => `<span class="pill" style="color:${ELEM[k].col}"><i style="width:10px;height:10px;border-radius:50%;background:${ELEM[k].col};box-shadow:0 0 8px ${ELEM[k].glow}"></i>${esc(ELEM[k].name)} ×${cnt[k]}</span>`).join(' ');
  return `<div style="display:flex;flex-wrap:wrap;gap:6px">${orbH}</div><div class="mut" style="font-size:14px;margin-top:8px">${Object.keys(taken).length ? Object.entries(taken).filter(([id]) => !id.startsWith('orb_')).map(([id, n]) => { const c = CARDS.find(x => x.id === id); return c ? esc(c.name) + (n > 1 ? ' ×' + n : '') : ''; }).filter(Boolean).join(' · ') : 'Aucune amélioration pour l’instant.'}</div>`;
}

// ---------- fin de partie ----------
let lastRes = null;
function endRun(res) {
  if (res.won && res.wave === 10 && !res.storyShown) { res.storyShown = true; $('#hud').classList.remove('on'); playStory(STORY.ending, () => endRun(res), '#ffb27a'); return; }
  lastRes = res; audio.stopMusic();
  $('#hud').classList.remove('on'); $('#lvl').classList.remove('on');
  const luck = S.meta.luck || 0;
  let earn = Math.floor(res.score / 120) + res.wave * 4 + (res.won ? 100 : 0);
  earn = Math.round(earn * (1 + 0.1 * luck) * (res.daily ? 1.5 : 1));
  const paid = run && run.paid || 0; if (!paid) S.runs++;
  earn = Math.max(0, earn - paid); if (run) run.paid = paid + earn; S.eclats += earn;
  const rec = res.score > S.best;
  if (rec) { S.best = res.score; }
  S.bestWave = Math.max(S.bestWave, res.wave);
  if (res.daily) { const k = todayKey(); S.daily[k] = Math.max(S.daily[k] || 0, res.score); }
  for (const t of game.seenTypes || []) S.codex.f[t] = 1;
  S.kills = (S.kills || 0) + (res.kills - (run && run.kPaid || 0)); S.ults = (S.ults || 0) + (res.ults - (run && run.uPaid || 0)); if (run) { run.kPaid = res.kills; run.uPaid = res.ults; }
  if (res.won && !S.chars.solene) { S.chars.solene = 1; setTimeout(() => toast('Solène, l’Aube incarnée, rejoint tes Phares !'), 1500); }
  if (res.won) S.wins = (S.wins || 0) + 1;
  res.chalWon = !!(run && run.chal && res.score > run.chal);
  const got = ACH.filter(a => !S.ach[a.id] && a.test(res, S));
  got.forEach((a, i) => { S.ach[a.id] = 1; S.eclats += a.reward; setTimeout(() => toast(`Succès : ${a.name} (+${a.reward})`), 700 + i * 2400); });
  save();
  $('#endH').textContent = res.won ? 'L’AUBE EST REVENUE' : 'LA LUMIÈRE S’ÉTEINT';
  $('#endH').style.color = res.won ? '#ffd23f' : '';
  const W = res.wave > 10 ? 'Nuit éternelle ' + (res.wave - 10) : 'Vague ' + res.wave + ' / 10';
  let sub = `${CHARS.find(c => c.id === res.char).name} · ${W}`;
  if (run && run.chal) sub += res.score > run.chal ? ' · Défi relevé !' : ` · Défi : ${fmt(run.chal)}`;
  if (res.daily) sub += ' · ' + dailyMoon().name;
  $('#endSub').textContent = sub;
  $('#endRec').classList.toggle('on', rec);
  $('#endEarn').textContent = fmt(earn);
  const m = Math.floor(res.time / 60), s = Math.floor(res.time % 60);
  $('#endStats').innerHTML = [[res.kills, 'Ombres'], ['×' + res.maxCombo, 'Combo max'], [res.reacts, 'Réactions'], ['Niv ' + res.lvl, 'Niveau'], [`${m}:${String(s).padStart(2, '0')}`, 'Temps'], [Object.keys(res.reactSet).length + '/6', 'Découvertes']]
    .map(([a, b]) => `<div><b>${esc(a)}</b><span>${esc(b)}</span></div>`).join('');
  $('#endBuild').innerHTML = res.orbs.map(o => `<i style="color:${ELEM[o].col}" title="${esc(ELEM[o].name)}"></i>`).join('');
  $('#bContinue').style.display = res.won && res.wave === 10 ? '' : 'none';
  // compte animé
  const el = $('#endScore'), t0 = performance.now();
  const tick = () => { const f = Math.min(1, (performance.now() - t0) / 1100); el.textContent = fmt(res.score * (1 - Math.pow(1 - f, 3))); if (f < 1) requestAnimationFrame(tick); };
  tick();
  show('#end');
}
$('#bAgain').addEventListener('click', () => { audio.click(); if (run) startRun({ ...run, paid: 0, seed: run.daily || run.chal ? run.seed : (Math.random() * 2 ** 31) | 0 }); });
$('#bContinue').addEventListener('click', () => { closeSheets(); $('#hud').classList.add('on'); audio.startMusic(); game.continueEndless(); });
$('#bMenu').addEventListener('click', () => { audio.click(); closeSheets(); $('#hud').classList.remove('on'); $('#title').classList.add('on'); refreshTitle(); startDemo(); });

// ---------- carte de score & partage ----------
function scoreCard(res) {
  const c = document.createElement('canvas'); c.width = 1080; c.height = 1350;
  const x = c.getContext('2d'), ch = CHARS.find(k => k.id === res.char);
  const g = x.createLinearGradient(0, 0, 0, 1350); g.addColorStop(0, '#07041a'); g.addColorStop(0.55, '#24104f'); g.addColorStop(1, '#4a1450');
  x.fillStyle = g; x.fillRect(0, 0, 1080, 1350);
  // lueurs
  const blob = (cx, cy, r, col) => { const gg = x.createRadialGradient(cx, cy, 0, cx, cy, r); gg.addColorStop(0, col); gg.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gg; x.fillRect(cx - r, cy - r, r * 2, r * 2); };
  x.globalCompositeOperation = 'lighter';
  blob(200, 300, 500, 'rgba(255,61,138,.25)'); blob(900, 900, 600, 'rgba(61,214,255,.22)'); blob(540, 1150, 400, ch.col2 + '66');
  for (let i = 0; i < 160; i++) { x.fillStyle = `rgba(255,255,255,${Math.random() * 0.7})`; const s = Math.random() * 3; x.fillRect(Math.random() * 1080, Math.random() * 1350, s, s); }
  x.globalCompositeOperation = 'source-over';
  // cristal
  const cx = 540, cy = 1060;
  x.save(); x.shadowColor = ch.col2; x.shadowBlur = 80; drawGem(x, cx, cy, 120, 130, ch.col, ch.col2, 0.2, 5); x.restore();
  x.strokeStyle = ch.col; x.lineWidth = 5; x.beginPath(); x.ellipse(cx, cy - 50, 190, 44, 0, 0, Math.PI * 2); x.stroke();
  // textes
  x.textAlign = 'center';
  const tg = x.createLinearGradient(200, 0, 880, 0); ['#ffffff', '#ffd6a8', '#ff8ad0', '#9f8bff', '#7fe8ff'].forEach((col, i) => tg.addColorStop(i / 4, col));
  x.font = '900 150px Unbounded, Outfit, sans-serif'; x.fillStyle = tg; x.shadowColor = 'rgba(200,140,255,.8)'; x.shadowBlur = 40; x.fillText('PRISMA', 540, 220); x.shadowBlur = 0;
  x.font = '600 40px Outfit, sans-serif'; x.fillStyle = '#d9cdfc'; x.fillText(res.won ? 'J’ai ramené l’aube.' : 'La dernière lumière contre le Néant', 540, 290);
  x.font = '900 200px Unbounded, Outfit, sans-serif'; x.fillStyle = '#ffffff'; x.shadowColor = '#ff8ad0'; x.shadowBlur = 50; x.fillText(fmt(res.score), 540, 540); x.shadowBlur = 0;
  x.font = '800 44px Outfit, sans-serif'; x.fillStyle = '#ffd23f';
  x.fillText(`${ch.name} · ${res.wave > 10 ? 'Nuit éternelle ' + (res.wave - 10) : 'Vague ' + res.wave + '/10'}${res.daily ? ' · Défi du jour' : ''}`, 540, 620);
  const st = [[res.kills, 'ombres'], ['×' + res.maxCombo, 'combo'], [res.reacts, 'réactions']];
  st.forEach(([a, b], i) => { const X = 220 + i * 320; x.fillStyle = 'rgba(255,255,255,.08)'; x.beginPath(); x.roundRect(X - 140, 680, 280, 150, 30); x.fill(); x.font = '900 64px Unbounded, Outfit, sans-serif'; x.fillStyle = '#fff'; x.fillText(String(a), X, 770); x.font = '600 34px Outfit, sans-serif'; x.fillStyle = '#b2a8dc'; x.fillText(b, X, 812); });
  // orbes
  const os = res.orbs.slice(0, 14), w = os.length * 56;
  os.forEach((o, i) => { const X = 540 - w / 2 + 28 + i * 56, Y = 880; const gg = x.createRadialGradient(X, Y, 0, X, Y, 30); gg.addColorStop(0, '#fff'); gg.addColorStop(0.4, ELEM[o].col); gg.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gg; x.fillRect(X - 30, Y - 30, 60, 60); });
  x.font = '800 42px Outfit, sans-serif'; x.fillStyle = '#ffffff'; x.fillText('Peux-tu faire mieux ?', 540, 1270);
  x.font = '600 30px Outfit, sans-serif'; x.fillStyle = '#b2a8dc'; x.fillText('Même partie, même graine : relève le défi', 540, 1315);
  return c;
}
let shareBlob = null, shareUrl = '';
async function openShare() {
  if (!lastRes) return;
  audio.click();
  try { await document.fonts.ready; } catch (e) {}
  const c = scoreCard(lastRes); shareUrl = challengeUrl(lastRes);
  $('#shareImg').src = c.toDataURL('image/png');
  shareBlob = await new Promise(r => c.toBlob(r, 'image/png'));
  const canFiles = !!(navigator.canShare && shareBlob && navigator.canShare({ files: [new File([shareBlob], 'prisma.png', { type: 'image/png' })] }));
  $('#bShareGo').style.display = navigator.share ? '' : 'none';
  $('#shareTip').textContent = canFiles ? 'Partage la carte et le lien de défi.' : 'Appui long (ou clic droit) sur l’image pour l’enregistrer.';
  show('#shareSheet');
}
const shareText = () => `J’ai fait ${fmt(lastRes.score)} points sur PRISMA (${lastRes.wave > 10 ? 'Nuit éternelle' : 'vague ' + lastRes.wave}). Même partie, même graine : bats-moi !`;
async function copyLink() {
  const url = challengeUrl(lastRes);
  try { await navigator.clipboard.writeText(shareText() + ' ' + url); toast('Lien de défi copié !'); }
  catch (e) { toast('Copie impossible : ' + url.slice(0, 40) + '…'); }
}
$('#bShare').addEventListener('click', openShare);
$('#bDefy').addEventListener('click', () => { audio.click(); if (lastRes) copyLink(); });
$('#bCopy').addEventListener('click', copyLink);
$('#bShareGo').addEventListener('click', async () => {
  const data = { title: 'PRISMA', text: shareText(), url: shareUrl };
  try {
    const f = shareBlob && new File([shareBlob], 'prisma-score.png', { type: 'image/png' });
    if (f && navigator.canShare && navigator.canShare({ files: [f] })) data.files = [f];
    await navigator.share(data);
  } catch (e) { if (e && e.name !== 'AbortError') copyLink(); }
});
$('#bShareClose').addEventListener('click', () => show('#end'));

// ---------- Phares ----------
function renderChars() {
  $('#charList').innerHTML = CHARS.map(c => {
    const own = !!S.chars[c.id], sel = S.sel === c.id;
    if (c.secret && !own) return `<div class="row" style="opacity:.6"><span class="wrap-crys"><span class="crys" style="--a:#333;--b:#222"></span></span><div class="grow"><h3>???</h3><p>Un Phare légendaire attend celui qui ramènera l’aube.</p></div></div>`;
    const orbs = c.orbs.map(o => `<i style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${ELEM[o].col};box-shadow:0 0 6px ${ELEM[o].glow};margin-right:3px"></i>`).join('');
    const act = own ? (sel ? '<span class="tag" style="color:var(--gold)">Choisi</span>' : `<button class="btn" data-sel="${c.id}" style="min-height:44px">Choisir</button>`)
      : `<button class="btn" data-buy="${c.id}" style="min-height:44px" ${S.eclats < c.cost ? 'disabled' : ''}><i class="gem"></i>${fmt(c.cost)}</button>`;
    return `<div class="row ${sel ? 'sel' : ''}"><span class="wrap-crys"><span class="crys" style="--a:${c.col};--b:${c.col2}"></span></span><div class="grow"><h3>${esc(c.name)} <span class="mut" style="font-family:Outfit;font-weight:600;font-size:13px">${esc(c.title)}</span></h3><p>${esc(c.desc)}</p><p style="margin-top:4px;color:${ULTS[c.ult].col}"><b>Éveil — ${esc(ULTS[c.ult].name)}</b> : ${esc(ULTS[c.ult].desc)}</p><div style="margin-top:6px">${orbs}</div></div>${act}</div>`;
  }).join('');
  document.querySelectorAll('.ecl').forEach(e => e.textContent = fmt(S.eclats));
}
$('#charList').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.sel) { S.sel = b.dataset.sel; audio.click(); }
  if (b.dataset.buy) { const c = CHARS.find(k => k.id === b.dataset.buy); if (S.eclats >= c.cost) { S.eclats -= c.cost; S.chars[c.id] = 1; S.sel = c.id; audio.levelUp(); toast(c.name + ' rejoint ta lumière !'); } }
  save(); renderChars(); refreshTitle();
});
$('#bChars').addEventListener('click', () => { audio.init(); audio.click(); renderChars(); show('#chars'); });

// ---------- Sanctuaire ----------
function renderSanct() {
  $('#sanctList').innerHTML = META.map(m => {
    const l = S.meta[m.id] || 0, maxed = l >= m.max, cost = maxed ? 0 : m.cost(l);
    return `<div class="row"><div class="grow"><h3>${esc(m.name)}</h3><p>${esc(maxed ? m.desc(l - 1) : m.desc(l))}</p><div class="pips">${Array.from({ length: m.max }, (_, i) => `<i class="${i < l ? 'on' : ''}"></i>`).join('')}</div></div>${maxed ? '<span class="tag" style="color:var(--gold)">Max</span>' : `<button class="btn" data-up="${m.id}" style="min-height:44px" ${S.eclats < cost ? 'disabled' : ''}><i class="gem"></i>${fmt(cost)}</button>`}</div>`;
  }).join('');
  document.querySelectorAll('.ecl').forEach(e => e.textContent = fmt(S.eclats));
}
$('#sanctList').addEventListener('click', e => {
  const b = e.target.closest('button[data-up]'); if (!b) return;
  const m = META.find(k => k.id === b.dataset.up), l = S.meta[m.id] || 0;
  if (l < m.max && S.eclats >= m.cost(l)) { S.eclats -= m.cost(l); S.meta[m.id] = l + 1; audio.pick(); save(); renderSanct(); refreshTitle(); }
});
$('#bSanct').addEventListener('click', () => { audio.init(); audio.click(); renderSanct(); show('#sanct'); });

// ---------- Codex ----------
function renderCodex() {
  const rx = Object.entries(REACT).map(([k, r]) => {
    const got = S.codex.r[k], [a, b] = k.split('+');
    return `<div class="cx ${got ? '' : 'lock'}"><div class="dots"><i style="color:${ELEM[a].glow};background:${ELEM[a].col}"></i><i style="color:${ELEM[b].glow};background:${ELEM[b].col}"></i></div><h4 style="color:${got ? r.col : 'inherit'}">${got ? esc(r.name) : '???'}</h4><p>${got ? esc(r.desc) : esc(`Frappe un ennemi marqué par ${ELEM[a].name} avec ${ELEM[b].name}…`)}</p></div>`;
  }).join('');
  const fx = Object.entries(FOES).map(([k, f]) => {
    const got = S.codex.f[k];
    return `<div class="cx ${got ? '' : 'lock'}"><div class="dots"><i style="color:${f.col};background:${got ? f.col : '#333'}"></i></div><h4>${got ? esc(f.name) : '???'}</h4><p>${got ? esc(f.desc) : 'Pas encore rencontré.'}</p></div>`;
  }).join('');
  $('#codexBody').innerHTML = `<div class="sect">Réactions élémentaires · ${Object.keys(S.codex.r).length}/6</div><div class="codex-grid">${rx}</div><div class="sect">Créatures du Néant</div><div class="codex-grid">${fx}</div>
  <div class="sect">Succès · ${Object.keys(S.ach).length}/${ACH.length}</div>${ACH.map(a => `<div class="ach ${S.ach[a.id] ? '' : 'lock'}"><span class="m">${S.ach[a.id] ? '★' : '☆'}</span><div style="flex:1"><h4>${esc(a.name)}</h4><p>${esc(a.desc)}</p></div><span class="tag"><i class="gem"></i> ${a.reward}</span></div>`).join('')}
  <div class="sect">Chroniques</div><button class="btn" id="bStory" style="width:100%">Revoir l’histoire</button>${S.wins ? '<button class="btn" id="bStory2" style="width:100%;margin-top:8px">Revoir la fin</button>' : ''}
  <p class="mut" style="font-size:13px">Ombres vaincues : ${fmt(S.kills || 0)} · Nuits jouées : ${fmt(S.runs)} · Aubes ramenées : ${fmt(S.wins || 0)}</p><div style="height:16px"></div>`;
  $('#bStory').addEventListener('click', () => playStory(STORY.intro, () => {}));
  if ($('#bStory2')) $('#bStory2').addEventListener('click', () => playStory(STORY.ending, () => {}, '#ffb27a'));
}
$('#bCodex').addEventListener('click', () => { audio.init(); audio.click(); renderCodex(); show('#codex'); });

// ---------- Réglages ----------
const SETS = [['sfx', 'Effets sonores'], ['music', 'Musique'], ['shake', 'Tremblements d’écran'], ['haptics', 'Vibrations']];
function renderSettings() {
  $('#setList').innerHTML = SETS.map(([k, n]) => `<button class="toggle" data-k="${k}" aria-pressed="${!!S.set[k]}">${esc(n)}<span class="sw"></span></button>`).join('') + `<button class="btn ghost danger" id="bReset">Effacer toute la progression</button>`;
  $('#bReset').addEventListener('click', e => { e.stopPropagation(); const b = $('#bReset'); if (!b.dataset.c) { b.dataset.c = 1; b.textContent = 'Touche encore pour confirmer'; return; } S = structuredClone(DEF); save(); refreshTitle(); renderSettings(); toast('Progression effacée'); });
}
$('#setList').addEventListener('click', e => {
  const b = e.target.closest('.toggle'); if (!b) return;
  const k = b.dataset.k; S.set[k] = !S.set[k]; save();
  audio.setSfx(S.set.sfx); audio.setMusic(S.set.music); game.settings.shake = S.set.shake; game.settings.haptics = S.set.haptics;
  renderSettings(); audio.click();
});
$('#bSettings').addEventListener('click', () => { audio.init(); audio.click(); renderSettings(); show('#settings'); });

// ---------- démarrage ----------
parseHash(); refreshTitle();
window.addEventListener('hashchange', parseHash);
document.addEventListener('pointerdown', () => audio.init(), { once: true });
if ('serviceWorker' in navigator && location.protocol === 'https:') { navigator.serviceWorker.register('sw.js').catch(() => {}); }
window.PRISMA = game;
