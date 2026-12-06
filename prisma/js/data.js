// PRISMA — données du jeu : éléments, réactions, cartes, ennemis, vagues, Phares, Sanctuaire
export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;

// Générateur pseudo-aléatoire déterministe (pour les défis partagés)
export function rng(seed) {
  let a = seed >>> 0 || 1;
  const f = () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  f.range = (x, y) => x + f() * (y - x);
  f.int = (x, y) => Math.floor(x + f() * (y - x + 1));
  f.pick = arr => arr[Math.floor(f() * arr.length)];
  return f;
}
export function hashStr(s) { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }

// ---------- Éléments des orbes ----------
export const ELEM = {
  lumiere: { name: 'Lumière', col: '#f6f3ff', glow: '#9fb4ff', desc: 'Orbe pur : dégâts fiables.' },
  braise:  { name: 'Braise',  col: '#ffb27a', glow: '#ff4a1c', desc: 'Enflamme : dégâts continus.' },
  givre:   { name: 'Givre',   col: '#c8f6ff', glow: '#25b8ff', desc: 'Ralentit, puis gèle.' },
  foudre:  { name: 'Foudre',  col: '#fff7b0', glow: '#ffc400', desc: 'Arc électrique en chaîne.' },
  venin:   { name: 'Venin',   col: '#e2ffb0', glow: '#5fe02b', desc: 'Poison qui se cumule.' },
  spectre: { name: 'Spectre', col: '#f0d6ff', glow: '#a24dff', desc: 'Se dédouble au premier impact.' },
};
export const STATUS_ELEMS = ['braise', 'givre', 'foudre', 'venin'];

// ---------- Réactions élémentaires (élément appliqué sur un ennemi déjà marqué) ----------
export const REACT = {
  'braise+givre':  { name: 'FONTE',           col: '#ff9ad5', desc: 'Braise + Givre : dégâts ×3 instantanés.' },
  'braise+foudre': { name: 'SURCHARGE',       col: '#ffae3d', desc: 'Braise + Foudre : explosion de zone.' },
  'foudre+givre':  { name: 'SUPRACONDUCTION', col: '#9ef0ff', desc: 'Givre + Foudre : brise l’armure (+60 % de dégâts subis).' },
  'braise+venin':  { name: 'COMBUSTION',      col: '#ff6a3d', desc: 'Braise + Venin : le poison détone autour de la cible.' },
  'foudre+venin':  { name: 'CATALYSE',        col: '#dcff5c', desc: 'Foudre + Venin : le poison se propage en chaîne.' },
  'givre+venin':   { name: 'NÉCROSE',         col: '#7dffcf', desc: 'Givre + Venin : gèle et double le poison.' },
};
export const reactKey = (a, b) => [a, b].sort().join('+');

// ---------- Ennemis ----------
export const FOES = {
  larve:    { name: 'Larve',     r: 15, hp: 16,  spd: 24, dmg: 8,  xp: 1, score: 10, col: '#b44dff', desc: 'Une goutte de Néant affamée.' },
  fileuse:  { name: 'Fileuse',   r: 11, hp: 8,   spd: 50, dmg: 6,  xp: 1, score: 12, col: '#ff4dc4', desc: 'Rapide et zigzagante.' },
  colosse:  { name: 'Colosse',   r: 29, hp: 95,  spd: 13, dmg: 22, xp: 5, score: 50, col: '#6f5bff', desc: 'Lent, massif, obstiné.' },
  gardien:  { name: 'Gardien',   r: 19, hp: 38,  spd: 19, dmg: 12, xp: 3, score: 30, col: '#ffb84d', desc: 'Bouclier frontal : frappe-le par le haut, en ricochet.' },
  matrice:  { name: 'Matrice',   r: 23, hp: 46,  spd: 17, dmg: 12, xp: 3, score: 35, col: '#ff4d7a', desc: 'Libère trois larves à sa mort.' },
  cracheur: { name: 'Cracheur',  r: 17, hp: 30,  spd: 30, dmg: 10, xp: 3, score: 35, col: '#3dffc8', desc: 'S’arrête et crache de l’encre.' },
  phalene:  { name: 'Phalène',   r: 13, hp: 14,  spd: 30, dmg: 8,  xp: 2, score: 25, col: '#9fdcff', desc: 'Se téléporte quand on la frappe.' },
  pilier:   { name: 'Pilier d’obsidienne', r: 26, hp: 240, spd: 8, dmg: 30, xp: 9, score: 90, col: '#3dd6ff', desc: 'Un monolithe : parfait pour les ricochets.' },
  comete:   { name: 'Étoile filante', r: 16, hp: 70, spd: 0, dmg: 0, xp: 12, score: 500, col: '#ffd23f', desc: 'Une lumière perdue. Abats-la avant qu’elle ne file.' },
  oeil:     { name: 'L’Œil Abyssal',        r: 64, hp: 1500, spd: 22, dmg: 50, xp: 40, score: 2000, col: '#ff3d6e', boss: true, desc: 'Gardien de la cinquième nuit.' },
  tisserand:{ name: 'Le Tisserand des Abysses', r: 58, hp: 5200, spd: 18, dmg: 80, xp: 90, score: 8000, col: '#3dffc8', boss: true, desc: 'Gardien de la Nuit éternelle. Ses toiles arrêtent la lumière.' },
  couronne: { name: 'La Couronne du Néant', r: 66, hp: 3600, spd: 18, dmg: 80, xp: 80, score: 6000, col: '#b03dff', boss: true, desc: 'Reine de l’obscurité. Ses éclats la protègent.' },
};

// ---------- Vagues ----------
export const WAVES = [
  { name: 'Le Crépuscule',  dur: 32, rate: [1.25, 0.85], mix: { larve: 1 } },
  { name: 'La Brume',       dur: 38, rate: [1.0, 0.7],  mix: { larve: 3, fileuse: 1.2 } },
  { name: 'Les Géants',     dur: 40, rate: [0.95, 0.62], mix: { larve: 3, fileuse: 1, colosse: 0.45, pilier: 0.25 } },
  { name: 'Le Mur',         dur: 42, rate: [0.85, 0.58], mix: { larve: 3, fileuse: 1.3, colosse: 0.5, gardien: 1.3 } },
  { name: 'L’Œil s’ouvre',  boss: 'oeil', rate: [2.2, 1.6], mix: { larve: 2, fileuse: 1 } },
  { name: 'Les Matrices',   dur: 42, rate: [0.75, 0.5], mix: { larve: 2, fileuse: 1.5, gardien: 1, matrice: 1, colosse: 0.4, phalene: 1 } },
  { name: 'Pluie d’encre',  dur: 44, rate: [0.7, 0.46], mix: { larve: 2, fileuse: 1.4, gardien: 1, matrice: 0.7, cracheur: 1, colosse: 0.4, phalene: 1, pilier: 0.3 } },
  { name: 'La Horde',       dur: 46, rate: [0.55, 0.36], mix: { larve: 4, fileuse: 2.5, gardien: 1, matrice: 0.8, cracheur: 0.8, colosse: 0.6, phalene: 1.2 } },
  { name: 'Minuit',         dur: 48, rate: [0.55, 0.34], mix: { larve: 2, fileuse: 1.5, gardien: 1.5, matrice: 1.2, cracheur: 1.2, colosse: 1, phalene: 1.2, pilier: 0.4 } },
  { name: 'La Couronne',    boss: 'couronne', rate: [1.8, 1.2], mix: { fileuse: 2, larve: 1, cracheur: 0.5 } },
];
export function waveDef(n) { // n commence à 1
  if (n <= WAVES.length) return WAVES[n - 1];
  const k = n - WAVES.length;
  const boss = k % 5 === 0 ? ['tisserand', 'couronne', 'oeil'][(k / 5 - 1) % 3] : null;
  return { name: 'Nuit éternelle ' + k, dur: 45, boss, rate: boss ? [1.6, 1.1] : [0.5, 0.3],
    mix: { larve: 2, fileuse: 2, gardien: 1.5, matrice: 1.2, cracheur: 1.2, colosse: 1.1, phalene: 1.3, pilier: 0.4 } };
}
export const hpScale = n => 1 + 0.4 * (n - 1) + 0.06 * (n - 1) * (n - 1);

// ---------- Phares (personnages) ----------
export const CHARS = [
  { id: 'veille', name: 'Veille', title: 'La Gardienne', col: '#f3f0ff', col2: '#7d93ff', cost: 0, ult: 'aube',
    orbs: ['lumiere', 'lumiere', 'lumiere'], desc: 'Équilibrée. Trois orbes de Lumière.', mod: () => {} },
  { id: 'brasier', name: 'Brasier', title: 'Le Forgeron d’étoiles', col: '#ffc08f', col2: '#ff4a1c', cost: 120, ult: 'meteores',
    orbs: ['lumiere', 'lumiere', 'braise'], desc: 'Commence avec Braise. Brûlures +30 %.', mod: g => { g.st.burnMul *= 1.3; } },
  { id: 'givrelle', name: 'Givrelle', title: 'L’Enfant du Givre', col: '#d6f9ff', col2: '#25b8ff', cost: 260, ult: 'hiver',
    orbs: ['lumiere', 'lumiere', 'givre'], desc: 'Commence avec Givre. Zone de capture +35 %.', mod: g => { g.st.catchR *= 1.35; } },
  { id: 'volta', name: 'Volta', title: 'La Tempête', col: '#fff8c0', col2: '#ffc400', cost: 420, ult: 'tempete',
    orbs: ['lumiere', 'foudre', 'foudre'], desc: 'Deux orbes de Foudre. Cadence +15 %, PV −20.', mod: g => { g.st.rate *= 0.85; g.st.maxhp -= 20; } },
  { id: 'nyx', name: 'Nyx', title: 'L’Ombre Repentie', col: '#f0d6ff', col2: '#a24dff', cost: 680, ult: 'nuit',
    orbs: ['spectre', 'venin', 'lumiere'], desc: 'Spectre + Venin. Critique +12 %, PV −30.', mod: g => { g.st.crit += 0.12; g.st.maxhp -= 30; } },
  { id: 'solene', name: 'Solène', title: 'L’Aube incarnée', col: '#fff4d6', col2: '#ff8ad0', cost: 0, secret: true, ult: 'arc',
    orbs: ['braise', 'givre', 'foudre', 'venin'], desc: 'Un orbe de chaque élément. Réactions +30 %, PV −20. Se débloque en ramenant l’aube.', mod: g => { g.st.reactMul += 0.3; g.st.maxhp -= 20; } },
];
export const ULTS = {
  aube:     { name: 'AUBE ÉCLATANTE',  desc: 'Un éclair de lumière frappe toutes les ombres et efface l’encre.', col: '#ffffff' },
  meteores: { name: 'PLUIE DE MÉTÉORES', desc: 'Des météores enflammés s’abattent sur les ombres.', col: '#ff7a3d' },
  hiver:    { name: 'HIVER ÉTERNEL',   desc: 'Gèle toutes les ombres et brise leur armure.', col: '#7fe8ff' },
  tempete:  { name: 'TEMPÊTE',         desc: 'Vingt éclairs en chaîne foudroient le champ de bataille.', col: '#fff27a' },
  nuit:     { name: 'NUIT SANS FIN',   desc: 'Chaque orbe se fend en échos spectraux ; le poison envahit tout.', col: '#d59bff' },
  arc:      { name: 'ARC-EN-CIEL',     desc: 'Les quatre éléments frappent chaque ombre : réactions en cascade.', col: '#ff8ad0' },
};

// ---------- Sanctuaire (progression permanente) ----------
export const META = [
  { id: 'pow',    name: 'Éclat intérieur',     max: 5, cost: l => 40 + l * 55,  desc: l => `+${(l + 1) * 6} % de dégâts` },
  { id: 'vit',    name: 'Muraille d’aube',      max: 5, cost: l => 40 + l * 50,  desc: l => `+${(l + 1) * 15} PV max` },
  { id: 'mag',    name: 'Attraction',           max: 3, cost: l => 60 + l * 60,  desc: l => `+${(l + 1) * 20} % de portée de collecte` },
  { id: 'orb',    name: 'Orbe supplémentaire',  max: 2, cost: l => 220 + l * 280, desc: () => '+1 orbe de Lumière au départ' },
  { id: 'luck',   name: 'Fortune',              max: 5, cost: l => 60 + l * 70,  desc: l => `+${(l + 1) * 10} % d’Éclats, cartes rares plus fréquentes` },
  { id: 'reroll', name: 'Relance',              max: 3, cost: l => 90 + l * 110, desc: l => `${l + 1} relance${l ? 's' : ''} de cartes par partie` },
  { id: 'eveil',  name: 'Cœur d’Éveil',        max: 3, cost: l => 120 + l * 120, desc: l => `L’Éveil se charge ${(l + 1) * 15} % plus vite` },
  { id: 'revive', name: 'Second souffle',       max: 1, cost: () => 450,         desc: () => 'Ressuscite une fois avec 50 % des PV' },
];

// ---------- Cartes d'amélioration ----------
export const RAR = {
  c: { name: 'Commune',    col: '#9fb4ff', w: 60 },
  r: { name: 'Rare',       col: '#3dd6ff', w: 27 },
  e: { name: 'Épique',     col: '#c06bff', w: 10 },
  l: { name: 'Légendaire', col: '#ffcc3d', w: 2.5 },
};
const ORB_ELEMS = ['braise', 'givre', 'foudre', 'venin', 'spectre'];
const elemLvlDesc = {
  braise: l => `Brûlure : ${4 + 3 * l} dégâts/s pendant 3 s`,
  givre:  l => `Ralentit de ${30 + 8 * l} %${l >= 3 ? ', gel à l’impact' : ''}`,
  foudre: l => `Arc vers ${1 + l} ennemis proches (${45 + 5 * l} %)`,
  venin:  l => `Poison ${2 + 1.5 * l} dégâts/s par charge (max ${3 + l})`,
  spectre:l => `Se dédouble en ${1 + Math.ceil(l / 2)} échos au premier impact`,
};

export const CARDS = [];
for (const e of ORB_ELEMS) {
  CARDS.push({ id: 'orb_' + e, kind: 'orb', elem: e, rar: e === 'spectre' ? 'r' : 'c', max: 4, name: 'Orbe de ' + ELEM[e].name,
    desc: g => `Ajoute un orbe de ${ELEM[e].name}. ${ELEM[e].desc}`,
    can: g => g.orbs.length < 14, apply: g => { g.addOrb(e); if (!g.st.elem[e]) g.st.elem[e] = 1; } });
  CARDS.push({ id: 'lvl_' + e, kind: 'elem', elem: e, rar: 'r', max: 4, name: ELEM[e].name + ' +',
    desc: g => elemLvlDesc[e]((g.st.elem[e] || 1) + 1),
    can: g => g.orbs.some(o => o.type === e) && (g.st.elem[e] || 1) < 5, apply: g => { g.st.elem[e] = (g.st.elem[e] || 1) + 1; } });
}
CARDS.push(
  { id: 'orb_lumiere', kind: 'orb', elem: 'lumiere', rar: 'c', max: 6, name: 'Orbe de Lumière', desc: () => 'Ajoute un orbe de Lumière.', can: g => g.orbs.length < 14, apply: g => g.addOrb('lumiere') },
  { id: 'dmg',    icon: 'dmg',    rar: 'c', max: 8, name: 'Cœur ardent',     desc: () => '+20 % de dégâts des orbes.',             apply: g => { g.st.dmg += 0.2; } },
  { id: 'rate',   icon: 'rate',   rar: 'c', max: 6, name: 'Cadence',         desc: () => 'Les orbes partent 14 % plus vite.',       apply: g => { g.st.rate *= 0.86; } },
  { id: 'speed',  icon: 'speed',  rar: 'c', max: 5, name: 'Vélocité',        desc: () => '+10 % de vitesse des orbes.',             apply: g => { g.st.speed += 0.1; } },
  { id: 'size',   icon: 'size',   rar: 'c', max: 4, name: 'Grand halo',      desc: () => 'Orbes 18 % plus gros, +8 % de dégâts.',   apply: g => { g.st.size += 0.18; g.st.dmg += 0.08; } },
  { id: 'crit',   icon: 'crit',   rar: 'r', max: 5, name: 'Œil du prisme',   desc: () => '+7 % de critique, +25 % de dégâts critiques.', apply: g => { g.st.crit += 0.07; g.st.critMul += 0.25; } },
  { id: 'pierce', icon: 'pierce', rar: 'e', max: 3, name: 'Lance de lumière',desc: () => 'Les orbes transpercent 1 ennemi de plus.', apply: g => { g.st.pierce += 1; } },
  { id: 'magnet', icon: 'magnet', rar: 'c', max: 4, name: 'Gravité',         desc: () => '+40 % de portée de collecte.',           apply: g => { g.st.magnet *= 1.4; } },
  { id: 'hp',     icon: 'hp',     rar: 'c', max: 5, name: 'Rempart',         desc: () => '+25 PV max et soigne 25 PV.',             apply: g => { g.st.maxhp += 25; g.heal(25); } },
  { id: 'heal',   icon: 'heal',   rar: 'c', max: 99, name: 'Aube rapide',    desc: () => 'Soigne 50 % des PV.', can: g => g.hp < g.st.maxhp * 0.7, apply: g => g.heal(g.st.maxhp * 0.5) },
  { id: 'nova',   icon: 'nova',   rar: 'r', max: 5, name: 'Nova de capture', desc: g => `Capturer un orbe libère ${3 + g.lvlOf('nova')} étincelles autoguidées.`, apply: g => { g.st.nova += 1; } },
  { id: 'sat',    icon: 'sat',    rar: 'r', max: 4, name: 'Satellite',       desc: () => 'Une étoile gravite autour du Phare et détruit l’encre.', apply: g => { g.st.sat += 1; } },
  { id: 'beam',   icon: 'beam',   rar: 'e', max: 5, name: 'Rayon du Phare',  desc: g => `Toutes les ${(6.5 - g.lvlOf('beam') * 0.8).toFixed(1)} s, un rayon balaie la colonne.`, apply: g => { g.st.beam += 1; } },
  { id: 'gerbe',  icon: 'gerbe',  rar: 'r', max: 4, name: 'Gerbe',           desc: () => '+18 % de chance de tirer un orbe en double.', apply: g => { g.st.gerbe += 0.18; } },
  { id: 'catch',  icon: 'catch',  rar: 'c', max: 4, name: 'Main sûre',       desc: () => 'Zone de capture +25 %, déplacement +10 %.', apply: g => { g.st.catchR *= 1.25; g.st.pspeed *= 1.1; } },
  { id: 'ricochet', icon: 'ricochet', rar: 'r', max: 5, name: 'Ricochet vif', desc: () => 'Chaque rebond sur un mur : +10 % de dégâts pour cet orbe.', apply: g => { g.st.wallBonus += 0.1; } },
  { id: 'regen',  icon: 'regen',  rar: 'r', max: 3, name: 'Lueur',           desc: () => 'Régénère 1 PV par seconde.', apply: g => { g.st.regen += 1; } },
  { id: 'xp',     icon: 'xp',     rar: 'c', max: 3, name: 'Savoir',          desc: () => '+15 % d’expérience.', apply: g => { g.st.xpMul += 0.15; } },
  { id: 'catal',  icon: 'catal',  rar: 'l', max: 2, name: 'Catalyseur',      desc: () => 'Réactions +70 % de dégâts et zones plus grandes.', can: g => Object.keys(g.st.elem).length >= 2, apply: g => { g.st.reactMul += 0.7; } },
  { id: 'prisme', icon: 'prisme', rar: 'l', max: 1, name: 'Prisme absolu',   desc: () => 'Chaque capture parfaite déclenche un éclat qui touche tous les ennemis à l’écran.', apply: g => { g.st.prisme = 1; } },
  { id: 'ardeur', icon: 'nova', rar: 'r', max: 3, name: 'Ardeur', desc: () => 'L’Éveil se charge 25 % plus vite.', apply: g => { g.st.ultRate += 0.25; } },
  { id: 'chrono', icon: 'chrono', rar: 'e', max: 3, name: 'Combo éternel',   desc: () => 'Le combo dure 1,5 s de plus, +5 % de dégâts par palier de combo.', apply: g => { g.st.comboT += 1.5; g.st.comboDmg += 0.05; } },
);
export const cardById = id => CARDS.find(c => c.id === id);

// ---------- Événements de nuit ----------
export const EVENTS = [
  { id: 'eclipse', name: 'ÉCLIPSE', desc: 'Les ombres accélèrent… mais l’expérience est doublée.', w: 1 },
  { id: 'comete',  name: 'ÉTOILE FILANTE', desc: 'Abats-la avant qu’elle ne disparaisse : un trésor t’attend.', w: 1.2 },
  { id: 'pluie',   name: 'PLUIE D’ÉCLATS', desc: 'Le ciel se brise en cristaux d’expérience.', w: 0.9 },
  { id: 'nuee',    name: 'LA NUÉE', desc: 'Un essaim de Fileuses fond sur toi !', w: 0.9 },
  { id: 'pacte',   name: 'LE MARCHAND D’OMBRES', desc: '« Un peu de puissance… contre un petit prix. »', w: 1.1 },
  { id: 'benediction', name: 'BÉNÉDICTION DE L’AUBE', desc: 'Soins et bouclier de lumière.', w: 0.8 },
];
export const PACTS = [
  { id: 'p_sang',   rar: 'e', icon: 'dmg',    name: 'Pacte de sang',     max: 9, desc: () => '+40 % de dégâts. −25 PV max.', apply: g => { g.st.dmg += 0.4; g.st.maxhp = Math.max(30, g.st.maxhp - 25); g.hp = Math.min(g.hp, g.st.maxhp); } },
  { id: 'p_hate',   rar: 'e', icon: 'rate',   name: 'Pacte de hâte',     max: 9, desc: () => 'Cadence +30 %. Les ombres vont 12 % plus vite.', apply: g => { g.st.rate *= 0.7; g.foeSpd *= 1.12; } },
  { id: 'p_avid',   rar: 'e', icon: 'xp',     name: 'Pacte d’avidité',   max: 9, desc: () => 'XP et score +50 %. Les ombres ont 25 % de PV en plus.', apply: g => { g.st.xpMul += 0.5; g.scoreMul *= 1.5; g.foeHp *= 1.25; } },
  { id: 'p_verre',  rar: 'l', icon: 'crit',   name: 'Pacte de verre',    max: 9, desc: () => 'Critique +20 %, dégâts critiques +60 %. Chaque orbe raté coûte 2 PV.', apply: g => { g.st.crit += 0.2; g.st.critMul += 0.6; g.st.glass += 2; } },
  { id: 'p_refus',  rar: 'c', icon: 'heal',   name: 'Refuser le marché', max: 99, desc: () => '« Sage décision… pour cette fois. » Soigne 15 PV.', apply: g => g.heal(15) },
];

// ---------- Histoire ----------
export const STORY = {
  intro: [
    { t: 'Au commencement était la Lumière.', s: 'Mille Phares de cristal veillaient sur les rivages du monde et chantaient pour les étoiles.' },
    { t: 'Puis vint le Néant.', s: 'Une marée d’encre vivante, affamée, qui éteignit les Phares un à un.' },
    { t: 'Il n’en reste qu’un.', s: 'Le tien. Renvoie la lumière, rattrape-la, renvoie-la encore. Tiens jusqu’à l’aube.' },
  ],
  ending: [
    { t: 'La Couronne s’est brisée.', s: 'Sur l’horizon, une fine ligne dorée déchire la nuit. Pour la première fois depuis mille ans, le soleil se lève.' },
    { t: 'Les Phares se rallument.', s: 'Un à un, ils répondent à ton chant. Le Néant recule… mais il n’oublie jamais.' },
    { t: 'La Nuit éternelle t’appelle.', s: 'Au-delà de l’aube, les ombres se rassemblent encore. Jusqu’où ta lumière ira-t-elle ?' },
  ],
  waves: {
    1: 'Les premières Larves rampent vers ta lumière.',
    2: 'Une brume rose monte des abysses.',
    3: 'Le sol tremble sous les pas des Colosses.',
    4: 'Les Gardiens lèvent leurs boucliers d’ambre.',
    5: 'Quelque chose, là-haut, ouvre un œil.',
    6: 'Les Matrices enfantent sans fin.',
    7: 'Il pleut de l’encre. Elle brûle.',
    8: 'La Horde entière s’est levée.',
    9: 'Minuit. L’heure où les Phares tombaient.',
    10: 'Sa Majesté le Néant daigne paraître.',
  },
  boss: {
    oeil:     { intro: '« Je te vois, petite flamme. Je vais te cligner. »', rage: '« ASSEZ ! Brûle dans mon regard ! »', death: '« Il y a… d’autres yeux… »' },
    tisserand: { intro: '« Chaque fil que je tisse est une étoile que j’ai éteinte. »', rage: '« Ma toile… tu la déchires ?! »', death: '« Les fils… se dénouent… »' },
    couronne: { intro: '« Un Phare. Encore un. Je les ai tous éteints. »', rage: '« Tu oses blesser ta Reine ? »', death: '« Impossible… l’aube… »' },
  },
};

// ---------- Succès ----------
export const ACH = [
  { id: 'k100',   name: 'Chasseur d’ombres',   desc: 'Vaincre 500 ombres au total.',       reward: 60,  test: (r, S) => S.kills >= 500 },
  { id: 'k5000',  name: 'Fléau du Néant',      desc: 'Vaincre 5 000 ombres au total.',     reward: 250, test: (r, S) => S.kills >= 5000 },
  { id: 'c25',    name: 'Jongleur',            desc: 'Atteindre un combo ×25.',            reward: 50,  test: r => r.maxCombo >= 25 },
  { id: 'c100',   name: 'Virtuose',            desc: 'Atteindre un combo ×100.',           reward: 150, test: r => r.maxCombo >= 100 },
  { id: 'r6',     name: 'Alchimiste',          desc: 'Découvrir les 6 réactions.',         reward: 200, test: (r, S) => Object.keys(S.codex.r).length >= 6 },
  { id: 'r30',    name: 'Réaction en chaîne',  desc: 'Déclencher 30 réactions en une nuit.', reward: 80, test: r => r.reacts >= 30 },
  { id: 'oeil',   name: 'Aveugler l’Œil',      desc: 'Vaincre l’Œil Abyssal.',             reward: 100, test: r => r.wave > 5 || r.won },
  { id: 'aube',   name: 'Porteur d’aube',      desc: 'Vaincre la Couronne du Néant.',      reward: 300, test: r => r.won || r.wave > 10 },
  { id: 'tiss',   name: 'Briseur de toiles',   desc: 'Vaincre le Tisserand des Abysses.',  reward: 250, test: r => r.wave > 15 },
  { id: 'nuit5',  name: 'Nuit éternelle',      desc: 'Atteindre la Nuit éternelle 5.',     reward: 300, test: r => r.wave >= 15 },
  { id: 'ult',    name: 'Éveillé',             desc: 'Déclencher 25 Éveils au total.',     reward: 100, test: (r, S) => S.ults >= 25 },
  { id: 'pacte',  name: 'Signé dans l’ombre',  desc: 'Accepter un pacte du Marchand.',     reward: 50,  test: r => r.pacts > 0 },
  { id: 'daily',  name: 'Rituel quotidien',    desc: 'Terminer un Défi du jour.',          reward: 60,  test: r => r.daily },
  { id: 'chal',   name: 'Duelliste',           desc: 'Battre le score d’un ami.',          reward: 120, test: r => r.chalWon },
  { id: 'all',    name: 'Gardien des Phares',  desc: 'Débloquer tous les Phares.',         reward: 200, test: (r, S) => CHARS.every(c => S.chars[c.id]) },
];

// ---------- Lunes du défi du jour ----------
export const MOONS = [
  { id: 'rouge',  name: 'Lune rouge',      desc: 'Ombres 25 % plus rapides, score ×1,5.', apply: g => { g.foeSpd *= 1.25; g.scoreMul *= 1.5; } },
  { id: 'verre',  name: 'Lune de verre',   desc: 'Critique +25 %, mais 60 PV max en moins.', apply: g => { g.st.crit += 0.25; g.st.maxhp -= 60; } },
  { id: 'riche',  name: 'Lune pleine',     desc: 'Expérience ×1,5 et un coffre d’élite au départ.', apply: g => { g.st.xpMul += 0.5; g.gems.push({ x: 210, y: 300, vx: 0, vy: 0, v: 1, kind: 'chest', t: 0 }); } },
  { id: 'echo',   name: 'Lune d’écho',     desc: 'Chaque orbe a 50 % de chance d’être doublé.', apply: g => { g.st.gerbe += 0.5; } },
  { id: 'eveil',  name: 'Lune d’argent',   desc: 'L’Éveil se charge deux fois plus vite.', apply: g => { g.st.ultRate += 1; } },
  { id: 'horde',  name: 'Lune noire',      desc: 'Ombres plus nombreuses mais plus fragiles.', apply: g => { g.foeHp *= 0.7; g.spawnMul = 0.7; } },
];
