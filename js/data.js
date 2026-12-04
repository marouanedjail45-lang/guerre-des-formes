'use strict';
/* =========================================================
   GUERRE DES FORMES — données du jeu et sauvegarde
   ========================================================= */
function rng(seed){let a=seed>>>0;return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}

const UNITS={
 cercle:{n:'Cercle',role:'Soldat',cost:2,hp:62,dmg:10,rate:.8,spd:44,r:10,mass:1,unlock:1,dcd:.35,
  desc:'Pas cher et rapide à produire. La base de toute armée.'},
 triangle:{n:'Triangle',role:'Archer',cost:3,hp:36,dmg:9,rate:1,range:135,spd:36,r:10,mass:.8,unlock:2,proj:'arrow',dcd:.6,
  desc:'Tire de loin. Ses flèches percent les Carrés (×1,6) et les Étoiles.'},
 carre:{n:'Carré',role:'Tank',cost:5,hp:250,dmg:8,rate:1.2,spd:24,r:13,mass:3,unlock:4,dcd:1.5,
  desc:'Une muraille. Ne prend que la moitié des dégâts des Cercles.'},
 hexa:{n:'Hexagone',role:'Soigneur',cost:4,hp:72,dmg:4,rate:1.1,heal:15,spd:32,r:11,mass:1,unlock:7,dcd:2,
  desc:"Reste en retrait et soigne l'allié le plus blessé."},
 losange:{n:'Losange',role:'Assassin',cost:4,hp:58,dmg:20,rate:.7,spd:80,r:10,mass:.9,unlock:9,leap:1,dcd:1,
  desc:'Bondit par-dessus la ligne ennemie et frappe archers, soigneurs et mages (×2).'},
 pentagone:{n:'Pentagone',role:'Mage',cost:5,hp:48,dmg:16,rate:1.7,range:122,splash:36,spd:32,r:11,mass:.9,unlock:13,proj:'orb',dcd:1.5,
  desc:'Lance des orbes explosives. Ravage les groupes de Cercles et de Croix (×1,5).'},
 croix:{n:'Croix',role:'Kamikaze',cost:3,hp:32,dmg:60,rate:1,splash:42,spd:74,r:9,mass:.7,unlock:16,boom:1,dcd:1,
  desc:'Fonce et explose au contact. Dégâts ×1,5 contre les bases.'},
 etoile:{n:'Étoile',role:'Titan',cost:9,hp:440,dmg:30,rate:1.4,aoe:46,spd:20,r:16,mass:5,unlock:20,dcd:5,
  desc:'Écrase tout autour de sa cible. Brise les Carrés (×1,5).'},
 b1:{n:'Roi Cercle',shape:'cercle',boss:1,cost:12,hp:950,dmg:26,rate:1.5,aoe:50,spd:14,r:26,mass:14,abil:'summon',acd:8},
 b2:{n:'Pharaon Pyramide',shape:'triangle',boss:1,cost:12,hp:1150,dmg:14,rate:1.3,range:155,proj:'arrow',volley:3,spd:12,r:28,mass:14,abil:'storm',acd:16},
 b3:{n:'Reine Givre',shape:'flocon',boss:1,cost:12,hp:1250,dmg:24,rate:1.4,spd:14,r:26,mass:14,abil:'nova',acd:7},
 b4:{n:'Golem Magma',shape:'carre',boss:1,cost:12,hp:1650,dmg:40,rate:1.9,aoe:58,spd:10,r:30,mass:18,abil:'lava',acd:0},
 b5:{n:'La Fractale',shape:'dodeca',boss:1,cost:12,hp:1450,dmg:30,rate:1.4,aoe:44,spd:15,r:30,mass:14,abil:'split',acd:9}
};
const ORDER=['cercle','triangle','carre','hexa','losange','pentagone','croix','etoile'];
const BACK=k=>k==='triangle'||k==='hexa'||k==='pentagone';

function mult(a,d){
 const D=UNITS[d],ds=D?(D.shape||d):d;
 switch(a){
  case'triangle':return ds==='carre'?1.6:ds==='etoile'?1.3:1;
  case'cercle':return d==='carre'?.5:1;
  case'losange':return BACK(d)?2:1;
  case'pentagone':return d==='cercle'||d==='croix'?1.5:1;
  case'etoile':return ds==='carre'?1.5:1;
 }
 return 1;
}

const WORLDS=[
 {id:'plaines',n:'Plaines Pastel',sub:'Terrain dégagé, idéal pour faire ses armes.',hz:'Aucun danger particulier. Apprends à placer tes formes !',
  c1:'#173a4a',c2:'#2f7a62',ac:'#a8f0b8',amb:'pollen',hazard:null,boss:'b1',need:0,
  w:{cercle:4,triangle:3,carre:2,hexa:1},
  mus:{root:62,sc:'major',bpm:116,prog:[0,4,5,3],lead:'triangle',bass:'square'}},
 {id:'desert',n:'Désert Prisme',sub:'Le vent se lève sur les dunes.',hz:'Tempêtes de sable : toutes les formes ralentissent pendant quelques secondes.',
  c1:'#4a2414',c2:'#b06a2a',ac:'#ffd08a',amb:'sand',hazard:'storm',boss:'b2',need:10,
  w:{triangle:5,cercle:3,carre:2,hexa:1.5,losange:1.5},
  mus:{root:57,sc:'hmin',bpm:108,prog:[0,5,3,4],lead:'square',bass:'triangle'}},
 {id:'glacier',n:'Glacier Cristal',sub:'Le sol glisse, le ciel tombe.',hz:'Pics de glace : écarte tes formes des cercles bleus. Le sol glissant amplifie les reculs.',
  c1:'#0c2540',c2:'#3a88bc',ac:'#c8f3ff',amb:'snow',hazard:'ice',boss:'b3',need:24,
  w:{carre:4,hexa:3,triangle:3,cercle:2,losange:2,pentagone:1.5},
  mus:{root:64,sc:'dorian',bpm:100,prog:[0,3,5,4],lead:'sine',bass:'triangle'}},
 {id:'volcan',n:'Volcan Fractal',sub:'Le sol bouillonne sous tes pieds.',hz:'Geysers de lave : ils brûlent les deux camps et laissent des flaques ardentes.',
  c1:'#240a0c',c2:'#7c2014',ac:'#ffae5c',amb:'embers',hazard:'lava',boss:'b4',need:40,
  w:{croix:3,carre:3,pentagone:2,losange:2,cercle:2,triangle:2,etoile:1.4,hexa:1},
  mus:{root:52,sc:'minor',bpm:134,prog:[0,5,6,4],lead:'sawtooth',bass:'sawtooth'}},
 {id:'neant',n:'Néon Néant',sub:'La réalité se fissure.',hz:'Les ennemis portent des boucliers et des renforts surgissent de failles violettes.',
  c1:'#0a0620',c2:'#3a1878',ac:'#e0a0ff',amb:'neon',hazard:'rift',boss:'b5',need:58,
  w:{losange:3,pentagone:3,croix:2,carre:2,triangle:2,cercle:2,hexa:2,etoile:1.5},
  mus:{root:58,sc:'pmin',bpm:124,prog:[0,3,4,2],lead:'square',bass:'sawtooth'}}
];

const LNAMES=['Premiers pas','Le pré carré','Collines rondes','La rivière douce','Champ de bataille','Le Roi Cercle',
 'Dunes dorées','Oasis perdue','Mirage','Canyon des flèches','Œil du cyclone','Le Pharaon',
 'Lac gelé','Forêt de givre','Crevasse','Aurore','Pics acérés','La Reine Givre',
 'Cendres','Rivière de lave','Cratère','La Forge','Éruption','Le Golem',
 'Première faille','Grille néon','Écho','Paradoxe','Singularité','La Fractale'];

function levelInfo(n){
 const w=Math.min(4,Math.floor((n-1)/6)),i=(n-1)%6,W=WORLDS[w];
 const ch=[{t:'hp',v:.8},{t:'time',v:110},{t:'lost',v:12},{t:'nospell'},{t:'combo',v:6+w},{t:'time',v:170}][i];
 return {n,w,i,W,name:LNAMES[n-1]||('Niveau '+n),boss:i===5,ch,
  eregen:.6+n*.022,emul:1+(n-1)*.022,ehp:Math.round((520+n*62)*(i===5?1.15:1)),ecap:10+Math.floor(n/4),start:2+Math.min(6,n*.3),
  smart:Math.min(.85,.3+n*.02),elite:n>=5?Math.min(.22,(n-4)*.011):0,
  pool:ORDER.filter(k=>UNITS[k].unlock<=n),weights:W.w};
}
const fmtT=s=>{s=Math.max(0,Math.round(s));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')};
function chText(c){switch(c.t){
 case'hp':return`Garder ${Math.round(c.v*100)} % de ta base`;
 case'time':return`Gagner en moins de ${fmtT(c.v)}`;
 case'lost':return`Perdre ${c.v} formes au maximum`;
 case'nospell':return'Gagner sans lancer de sort';
 case'combo':return`Réaliser un combo ×${c.v}`;}return''}

const SPELLS={
 onde:{n:'Onde de choc',unlock:3,cd:22,col:'#7fd0ff',desc:'Blesse et repousse tous les ennemis.'},
 gel:{n:'Blizzard',unlock:10,cd:30,col:'#d6f6ff',desc:'Gèle tous les ennemis pendant quelques secondes.'},
 rage:{n:'Rage',unlock:19,cd:32,col:'#ff8a4a',desc:'Tes formes gagnent +50 % de vitesse et de dégâts.'}
};
const SPORDER=['onde','gel','rage'];
const spellStat=(k,L)=>k==='onde'?`${Math.round(55*(1+.25*(L-1)))} dégâts`:k==='gel'?`${(2.4+.35*(L-1)).toFixed(1)} s de gel`:`${(6+.6*(L-1)).toFixed(1)} s de rage`;

const UPS=[
 {k:'regen',n:'Générateur',d:"+7 % d'énergie par seconde",max:10,base:40},
 {k:'cap',n:'Réservoir',d:'+1 énergie maximum',max:5,base:70},
 {k:'wall',n:'Rempart',d:'+12 % de vie pour ta base',max:10,base:35},
 {k:'tour',n:'Tourelle',d:'+20 % de dégâts pour la tourelle de ta base',max:8,base:45},
 {k:'crit',n:'Critique',d:'+3 % de chance de coup critique',max:8,base:60},
 {k:'loot',n:'Butin',d:'+8 % de pièces gagnées',max:8,base:80}
];
const r5=v=>Math.round(v/5)*5;
const upCost=(u,l)=>r5(u.base*Math.pow(1.5,l));
const unitCost=(k,L)=>r5((20+UNITS[k].cost*8)*Math.pow(1.45,L-1));
const spellCost=L=>r5(60*Math.pow(1.55,L-1));
const UMAX=10,SMAX=6;

const TITLES=['Recrue','Soldat','Caporal','Sergent','Lieutenant','Capitaine','Commandant','Colonel','Général','Maréchal','Légende'];
const xpNeed=l=>60+l*40;

const MT=[
 {t:'kill',g:[40,90,160],tx:g=>`Détruis ${g} formes ennemies`},
 {t:'killk',g:[15,30,60],tx:(g,k)=>`Détruis ${g} ${UNITS[k].n}s ennemis`},
 {t:'win',g:[2,4,6],tx:g=>`Gagne ${g} combats`},
 {t:'spell',g:[4,10,20],tx:g=>`Lance ${g} sorts`,req:()=>maxCleared()>=3},
 {t:'combo',g:[6,10,15],tx:g=>`Réalise un combo ×${g}`},
 {t:'orb',g:[5,12,25],tx:g=>`Ramasse ${g} orbes d'énergie`},
 {t:'spawn',g:[50,110,200],tx:g=>`Déploie ${g} formes`},
 {t:'stars3',g:[1,2,3],tx:g=>`Obtiens 3 étoiles ${g} fois`},
 {t:'elite',g:[3,6,12],tx:g=>`Détruis ${g} élites dorés`,req:()=>maxCleared()>=5},
 {t:'wave',g:[5,10,15],tx:g=>`Atteins la vague ${g} en Survie`,req:()=>maxCleared()>=6},
 {t:'fever',g:[2,4,8],tx:g=>`Déclenche ${g} fois la Fièvre`}
];

const DMODS={
 rush:{n:'Frénésie',d:'Toutes les formes vont 40 % plus vite.'},
 glass:{n:'Verre',d:'Moitié moins de vie, mais 50 % de dégâts en plus pour tout le monde.'},
 rich:{n:'Abondance',d:"Les deux camps produisent 60 % d'énergie en plus."},
 elite:{n:'Élite',d:"Beaucoup plus d'ennemis élites."},
 boom:{n:'Explosif',d:'Chaque forme détruite explose et blesse ses voisins ennemis.'},
 giant:{n:'Géants',d:'Toutes les formes ont +50 % de vie mais vont 20 % moins vite.'}
};

/* ---------- sauvegarde ---------- */
const SKEY='gdf2';
let S;
function defSave(){return{v:2,coins:0,lv:{},ul:{},up:{},sp:{},deck:null,seen:{},xp:0,lvl:1,missions:[],
 daily:{last:'',streak:0},defi:{last:''},survie:0,opts:{music:1,sfx:1,vib:1,speed:1},
 stats:{kills:0,wins:0,games:0,best:0},tut:{}}}
function loadSave(){
 S=defSave();
 try{const t=JSON.parse(localStorage.getItem(SKEY));if(t&&t.v===2){S=Object.assign(S,t);S.opts=Object.assign(defSave().opts,t.opts||{});S.stats=Object.assign(defSave().stats,t.stats||{})}
  else{const o=JSON.parse(localStorage.getItem('gdf1'));if(o&&o.coins)S.coins=Math.min(2000,o.coins|0)}}catch(e){}
}
function save(){try{localStorage.setItem(SKEY,JSON.stringify(S))}catch(e){}}
const pad2=v=>String(v).padStart(2,'0');
const dayStr=(d=new Date())=>`${d.getFullYear()}-${pad2(d.getMonth()+1)}-${pad2(d.getDate())}`;
const yesterday=()=>{const d=new Date();d.setDate(d.getDate()-1);return dayStr(d)};
const popc=b=>((b&1)+(b>>1&1)+(b>>2&1));
const starsOf=n=>popc(S.lv[n]||0);
const unitLvl=k=>S.ul[k]||1;
const spellLvl=k=>S.sp[k]||1;
const upL=k=>S.up[k]||0;
function totalStars(){let s=0;for(const n in S.lv)s+=popc(S.lv[n]);return s}
function maxCleared(){let m=0;for(let n=1;n<=30;n++){if(S.lv[n])m=n;else break}return m}
function worldOpen(w){return w===0||(totalStars()>=WORLDS[w].need&&!!S.lv[w*6])}
function levelUnlocked(n){if(n===1)return true;if(!S.lv[n-1])return false;return worldOpen(Math.floor((n-1)/6))}
const unitAvail=k=>UNITS[k].unlock<=maxCleared()+1;
const spellAvail=k=>SPELLS[k].unlock<=maxCleared()+1;
function getDeck(){
 if(!S.deck)return ORDER.filter(unitAvail).slice(0,6);
 const d=S.deck.filter(k=>UNITS[k]&&unitAvail(k)).slice(0,6);
 return d.length?d.sort((a,b)=>ORDER.indexOf(a)-ORDER.indexOf(b)):['cercle'];
}
function addToDeck(k){
 const d=getDeck();if(d.includes(k))return null;
 if(d.length<6){d.push(k);S.deck=d;return null}
 let out=d[0];for(const x of d)if(unitLvl(x)<unitLvl(out))out=x;
 S.deck=d.map(x=>x===out?k:x);return out;
}
