'use strict';
/* =========================================================
   INTERFACE — écrans, HUD, progression, récompenses
   ========================================================= */
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
let IC=0;
function icon(k,side,sz){
 side=side||0;sz=sz||40;const d=UNITS[k],sh=d?(d.shape||k):k,boss=!!(d&&d.boss),r=boss?14:12.5;
 const c=COL[side],id='gi'+(IC++),dir=side?1:-1,p=shapePts(sh,r),rot=sh==='croix'?Math.PI/4:0,co=Math.cos(rot),si=Math.sin(rot);
 const body=p?`<polygon points="${p.map(([a,b])=>{if(side)b=-b;return(a*co-b*si).toFixed(1)+','+(a*si+b*co).toFixed(1)}).join(' ')}"`:`<circle r="${r}"`;
 const oy=sh==='triangle'?-dir*r*.3:0,ex=r*.36,er=r*.27;let e='';
 for(const s of[-1,1])e+=`<circle cx="${(s*ex).toFixed(1)}" cy="${oy.toFixed(1)}" r="${er.toFixed(1)}" fill="#fff"/><circle cx="${(s*ex).toFixed(1)}" cy="${(oy+dir*er*.42).toFixed(1)}" r="${(er*.55).toFixed(1)}" fill="#141833"/>`;
 if(side)for(const s of[-1,1])e+=`<line x1="${(s*(ex+er*1.2)).toFixed(1)}" y1="${(oy-er*1.7).toFixed(1)}" x2="${(s*(ex-er*.9)).toFixed(1)}" y2="${(oy-er*.9).toFixed(1)}" stroke="#3a0a14" stroke-width="1.8" stroke-linecap="round"/>`;
 const crown=boss?`<path d="M-9 ${-r-2}v-7l4.5 4 4.5-7 4.5 7 4.5-4v7z" fill="#ffd23f" stroke="#8a5a00" stroke-width="1.2"/>`:'';
 return `<svg viewBox="-22 -25 44 47" width="${sz}" height="${sz}" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c.l}"/><stop offset=".5" stop-color="${c.m}"/><stop offset="1" stop-color="${c.d}"/></linearGradient></defs>${body} fill="url(#${id})" stroke="${c.e}" stroke-width="2" stroke-linejoin="round"/>${e}${crown}</svg>`;
}
function spIcon(k,sz){sz=sz||30;const b={
 onde:'<g fill="none" stroke="#bfe6ff" stroke-width="3" stroke-linecap="round"><path d="M-12 8a14 14 0 0 1 24 0"/><path d="M-7 4a8 8 0 0 1 14 0"/></g><circle cy="7" r="3" fill="#fff"/>',
 gel:'<g stroke="#e8fbff" stroke-width="2.6" stroke-linecap="round" fill="none"><path d="M0-13V13M-11-6.5 11 6.5M-11 6.5 11-6.5"/><path d="M-4-10 0-6 4-10M-4 10 0 6 4 10"/></g>',
 rage:'<path d="M0-14C7-6 11-1 9 6 7 12-7 12-9 6-11-1-5-3-3-9-1-5 1-4 0-14Z" fill="#ff8a4a" stroke="#ffd23f" stroke-width="1.5"/>'}[k];
 return `<svg viewBox="-16 -16 32 32" width="${sz}" height="${sz}" aria-hidden="true">${b}</svg>`}
function chestSVG(t,open){const c=[null,['#a06a35','#5e3a18'],['#d4dcec','#6f7a90'],['#ffd23f','#a87000']][t]||['#a06a35','#5e3a18'];
 return `<svg viewBox="0 0 120 100" width="120" height="100" aria-hidden="true"><ellipse cx="60" cy="93" rx="44" ry="6" fill="rgba(0,0,0,.3)"/>${open?'<circle cx="60" cy="40" r="34" fill="rgba(255,230,120,.45)"/>':''}<rect x="18" y="44" width="84" height="46" rx="6" fill="${c[0]}" stroke="${c[1]}" stroke-width="4"/>${open?`<path d="M22 40 L34 6 L98 6 L98 40Z" fill="${c[0]}" stroke="${c[1]}" stroke-width="4"/>`:`<path d="M18 46 Q60 12 102 46Z" fill="${c[0]}" stroke="${c[1]}" stroke-width="4"/>`}<rect x="18" y="60" width="84" height="5" fill="${c[1]}" opacity=".6"/><rect x="52" y="50" width="16" height="16" rx="3" fill="${c[1]}"/></svg>`}
const plural=n=>/x$/.test(n)?n:n+'s';

/* ---------- navigation ---------- */
function show(id){
 $$('.screen').forEach(s=>s.classList.toggle('on',s.id===id));
 $('#nav').classList.toggle('hide',id==='game');
 $$('#nav button').forEach(b=>b.classList.toggle('on',b.dataset.s===id));
 if(id==='home')renderHome();if(id==='army')renderArmy();if(id==='opts')renderOpts();
}
let mActs={};
function modal(html,acts){const m=$('#modal');m.innerHTML=`<div class="box">${html}</div>`;mActs=acts||{};m.classList.add('on');m.scrollTop=0;const f=m.querySelector('.btn.main')||m.querySelector('.btn');if(f)f.focus({preventScroll:true})}
function closeModal(){$('#modal').classList.remove('on');mActs={}}
$('#modal').addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(!b)return;const f=mActs[b.dataset.a];if(f){if(b.dataset.a!=='chest')AU.P.click();f(b)}});
const TQ=[];let tBusy=false;
function toast(t){TQ.push(t);if(!tBusy)nextToast()}
function nextToast(){const t=TQ.shift();if(!t){tBusy=false;return}tBusy=true;const el=$('#toast');el.textContent=t;el.classList.add('on');setTimeout(()=>{el.classList.remove('on');setTimeout(nextToast,380)},2300)}
const setCoins=()=>$$('.cn').forEach(e=>e.textContent=S.coins);

/* ---------- accueil ---------- */
function renderHero(){
 const L=[['carre',0,4,82,58],['cercle',0,24,32,42],['triangle',0,76,60,46],['hexa',0,38,100,34],['carre',1,262,82,58],['losange',1,300,30,44],['etoile',1,224,48,50],['croix',1,326,96,34]];
 $('#hero').insertAdjacentHTML('beforeend',L.map(([k,s,x,y,z],i)=>`<div class="u" style="left:${(x/360*100).toFixed(1)}%;top:${y}px;animation-delay:${(i*.15).toFixed(2)}s">${icon(k,s,z)}</div>`).join(''));
}
function nextTarget(){for(let n=1;n<=30;n++)if(!S.lv[n])return levelUnlocked(n)?{n}:{n,gated:true};return{n:30,all:true}}
function lowestStars(){let best=1,bs=9;for(let n=1;n<=30;n++){if(!S.lv[n])break;const s=starsOf(n);if(s<bs){bs=s;best=n}}return best}
function renderHome(){
 setCoins();
 $('#rkL').textContent=S.lvl;$('#rkN').textContent=TITLES[Math.min(10,Math.floor((S.lvl-1)/3))];$('#xpB').style.width=Math.min(100,S.xp/xpNeed(S.lvl)*100)+'%';
 $('#hStars').textContent=totalStars()+' / 90';
 const nt=nextTarget(),pT=$('#playT'),pS=$('#playS');
 if(nt.gated){const w=Math.floor((nt.n-1)/6);pT.textContent=`Gagne des étoiles`;pS.textContent=`★ ${WORLDS[w].need} pour ouvrir ${WORLDS[w].n} · tu en as ${totalStars()}`}
 else if(nt.all&&S.lv[30]){pT.textContent='Améliore tes étoiles';pS.textContent=`Niveau ${lowestStars()} · ${LNAMES[lowestStars()-1]}`}
 else{pT.textContent=`Jouer · Niveau ${nt.n}`;pS.textContent=`${WORLDS[Math.floor((nt.n-1)/6)].n} · ${LNAMES[nt.n-1]}`}
 const mc=maxCleared();
 $('#survB').disabled=mc<6;$('#survS').textContent=mc<6?'Termine le niveau 6 pour débloquer':`Record : vague ${S.survie}`;
 $('#defiB').disabled=mc<4;
 if(mc<4)$('#defiS').textContent='Termine le niveau 4 pour débloquer';
 else{const D=defiToday();$('#defiS').textContent=(S.defi.last===dayStr()?'Réussi aujourd\'hui · ':'')+D.keys.map(k=>DMODS[k].n).join(' + ')}
 ensureMissions();
 const cl=S.missions.filter(m=>m.done).length;$('#msS').textContent=cl?`${cl} à récupérer`:'Récompenses en pièces';
 $('#missions').innerHTML=S.missions.map((m,i)=>`<div class="ms"><div><p>${mText(m)}</p><div class="bar"><i style="width:${Math.min(100,m.prog/m.goal*100)}%"></i></div></div>${m.done?`<button class="btn sm main" data-claim="${i}" style="font-size:15px">+${m.rew} <span class="coin"></span></button>`:`<span class="rw">${Math.min(m.prog,m.goal)}/${m.goal}</span>`}</div>`).join('');
 renderMap(nt.n);updateDot();
}
function renderMap(cur){
 let h='';
 for(let w=0;w<5;w++){const W=WORLDS[w],open=worldOpen(w);
  h+=`<div class="world" style="--c1:${W.c1};--c2:${W.c2};--ac:${W.ac}"><div class="wh"><h3>${W.n}</h3><p>${W.sub}</p></div><div class="path">`;
  for(let i=0;i<6;i++){const n=w*6+i+1,ok=levelUnlocked(n),s=starsOf(n),col=i<3?i+1:6-i,row=i<3?1:2,boss=i===5;
   h+=`<button class="node${ok?'':' lk'}${boss?' boss':''}${n===cur&&ok?' cur':''}" data-n="${n}" ${ok?'':'disabled'} style="grid-column:${col};grid-row:${row}" aria-label="Niveau ${n}${boss?', boss':''}">${boss?icon(W.boss,1,34):`<span>${n}</span>`}<i>${'★'.repeat(s)}${'☆'.repeat(3-s)}</i></button>`}
  h+='</div>';
  if(!open){const prevBoss=w>0&&!S.lv[w*6];h+=`<div class="wlock"><div><b>★ ${W.need}</b>${prevBoss?`Bats ${UNITS[WORLDS[w-1].boss].n} et `:''}réunis ${W.need} étoiles pour ouvrir ce monde<br><span class="mut">Tu as ${totalStars()} étoiles</span></div></div>`}
  h+='</div>'}
 $('#map').innerHTML=h;
}
$('#map').addEventListener('click',e=>{const b=e.target.closest('.node');if(b&&!b.disabled)openBrief(+b.dataset.n)});
$('#playB').addEventListener('click',()=>{const nt=nextTarget();if(nt.gated||nt.all&&S.lv[30])openBrief(lowestStars());else openBrief(nt.n)});
$('#survB').addEventListener('click',()=>openSurvie());
$('#defiB').addEventListener('click',()=>openDefi());
$('#missions').addEventListener('click',e=>{const b=e.target.closest('[data-claim]');if(!b)return;const i=+b.dataset.claim,m=S.missions[i];if(!m||!m.done)return;
 S.coins+=m.rew;const used=S.missions.map(x=>x.t);S.missions.splice(i,1);S.missions.splice(i,0,genMission(used));save();AU.P.buy();toast(`+${m.rew} pièces !`);renderHome()});
$$('#nav button').forEach(b=>b.addEventListener('click',()=>{AU.P.click();show(b.dataset.s)}));
function updateDot(){
 let any=false;for(const k of ORDER)if(unitAvail(k)&&unitLvl(k)<UMAX&&S.coins>=unitCost(k,unitLvl(k)))any=true;
 for(const u of UPS)if(upL(u.k)<u.max&&S.coins>=upCost(u,upL(u.k)))any=true;
 $('#armyDot').classList.toggle('on',any);
}

/* ---------- missions, rang, quotidien ---------- */
const mText=m=>{const T=MT.find(t=>t.t===m.t);return T?T.tx(m.goal,m.k).replace(/(\d+) (\S+)s ennemis/,(a,g,n)=>`${g} ${plural(n)} ennemis`):''};
function genMission(used){
 used=used||S.missions.map(m=>m.t);const opts=MT.filter(m=>!used.includes(m.t)&&(!m.req||m.req()));const T=opts[Math.random()*opts.length|0]||MT[0];
 const tier=Math.min(2,Math.floor((S.lvl-1)/4));let k=null;
 if(T.t==='killk'){const av=ORDER.filter(x=>UNITS[x].unlock<=Math.max(1,maxCleared()));k=av[Math.random()*av.length|0]||'cercle'}
 return{t:T.t,k,goal:T.g[tier],prog:0,rew:r5(40+tier*35+S.lvl*4),done:false};
}
function ensureMissions(){S.missions=(S.missions||[]).filter(m=>m&&MT.find(t=>t.t===m.t));while(S.missions.length<3)S.missions.push(genMission())}
function progressMissions(r,bits){
 const out=[];
 for(const m of S.missions){if(m.done)continue;const s=r.st;
  switch(m.t){case'kill':m.prog+=s.kills;break;case'killk':m.prog+=s.killsK[m.k]||0;break;case'win':m.prog+=r.win?1:0;break;case'spell':m.prog+=s.spells;break;
   case'combo':m.prog=Math.max(m.prog,s.comboMax);break;case'orb':m.prog+=s.orbs;break;case'spawn':m.prog+=s.spawns;break;case'stars3':m.prog+=bits===7?1:0;break;
   case'elite':m.prog+=s.elites;break;case'wave':m.prog=Math.max(m.prog,r.wave||0);break;case'fever':m.prog+=s.fevers;break}
  if(m.prog>=m.goal){m.done=true;out.push(mText(m))}}
 return out;
}
function addXP(x){S.xp+=x;let ups=0,c=0;while(S.xp>=xpNeed(S.lvl)){S.xp-=xpNeed(S.lvl);S.lvl++;ups++;const g=30+S.lvl*15;c+=g;S.coins+=g}return{ups,c}}
const DAILY=[50,80,120,160,220,280,450];
function checkDaily(){
 if(S.daily.last===dayStr()||S.stats.games<1)return;
 const streak=S.daily.last===yesterday()?(S.daily.streak%7)+1:1;
 modal(`<div class="tt big win">Récompense du jour</div><p class="mut">Reviens chaque jour : la récompense grandit jusqu'au 7e jour.</p><div class="days">${DAILY.map((c,i)=>`<div class="day${i+1<streak?' done':''}${i+1===streak?' today':''}">Jour ${i+1}<b>${c}</b></div>`).join('')}</div><button class="btn main" data-a="claim" style="width:100%">Récupérer ${DAILY[streak-1]} <span class="coin"></span></button>`,
  {claim:()=>{S.coins+=DAILY[streak-1];S.daily={last:dayStr(),streak};save();AU.P.buy();closeModal();renderHome()}});
}
function defiToday(){
 const d=dayStr(),R=rng(+d.replace(/-/g,'')),keys=Object.keys(DMODS);const a=keys[Math.floor(R()*keys.length)];let b=a;let guard=0;while(b===a&&guard++<20)b=keys[Math.floor(R()*keys.length)];
 const w=Math.min(Math.floor(R()*5),Math.floor(maxCleared()/6));const n=clamp(maxCleared()+1,4,30);
 return{mods:{[a]:1,[b]:1},keys:[a,b],w,n};
}

/* ---------- briefings ---------- */
function critList(I,run,prev){
 const items=['Gagner le combat','Garder 50 % de ta base',chText(I.ch)];
 return items.map((t,i)=>{const b=1<<i,cl=run&b?'ok':prev&b?'was':'';return`<li class="${cl}"><i>${run&b||prev&b?'✓':'★'}</i>${t}</li>`}).join('');
}
function openBrief(n){
 if(!levelUnlocked(n))return;const I=levelInfo(n),W=I.W,b=S.lv[n]||0;
 modal(`<div class="kick">${W.n} · Niveau ${n}</div><h2>${I.name}</h2><div class="hz">${W.hz}</div>
  <div class="kick">Formes ennemies</div><div class="foes">${I.pool.map(k=>icon(k,1,30)).join('')}${I.boss?icon(W.boss,1,40):''}</div>
  ${I.boss?`<p style="color:#ff9ad0">Boss : ${UNITS[W.boss].n}</p>`:''}
  <ul class="crit">${critList(I,0,b)}</ul>
  <button class="btn main" data-a="go" style="width:100%">Combattre</button><button class="btn sm" data-a="x" style="width:100%">Retour</button>`,
  {go:()=>launchCamp(n),x:closeModal});
}
function unlockQueue(n,done){
 const q=[];
 for(const k of ORDER)if(UNITS[k].unlock===n&&!S.seen[k])q.push(['u',k]);
 for(const k of SPORDER)if(SPELLS[k].unlock===n&&!S.seen['s_'+k])q.push(['s',k]);
 const step=()=>{const it=q.shift();if(!it){closeModal();done();return}
  const[t,k]=it;AU.P.rank();
  if(t==='u'){S.seen[k]=1;const out=addToDeck(k);save();const d=UNITS[k];
   modal(`<div class="tt big win">Nouvelle forme !</div>${icon(k,0,100)}<h2>${d.n} · ${d.role}</h2><p class="mut">${d.desc}</p><p>Coût : ${d.cost} énergie</p><p class="tip">${out?`Elle remplace ${UNITS[out].n} dans ton armée. Tu peux changer ton armée dans l'onglet Armée.`:'Elle rejoint ton armée !'}</p><button class="btn main" data-a="ok" style="width:100%">Génial !</button>`,{ok:step})}
  else{S.seen['s_'+k]=1;save();const d=SPELLS[k];
   modal(`<div class="tt big win">Nouveau sort !</div><div style="width:96px;height:96px;border-radius:50%;background:#255ea8;display:grid;place-items:center">${spIcon(k,60)}</div><h2>${d.n}</h2><p class="mut">${d.desc}</p><p class="tip">Les sorts apparaissent à droite du terrain et se rechargent avec le temps.</p><button class="btn main" data-a="ok" style="width:100%">Génial !</button>`,{ok:step})}
 };
 step();
}
function launchCamp(n){closeModal();unlockQueue(n,()=>{const I=levelInfo(n);begin({mode:'camp',n,w:I.w,info:I})})}
function openDefi(){
 if(maxCleared()<4)return;const D=defiToday(),first=S.defi.last!==dayStr(),W=WORLDS[D.w];
 modal(`<div class="kick">Défi du jour · ${W.n}</div><h2>Règles spéciales</h2><div class="mods">${D.keys.map(k=>`<div><b>${DMODS[k].n}</b> · ${DMODS[k].d}</div>`).join('')}</div>
  <p>Difficulté : niveau ${D.n}</p><p class="tip">${first?`Première victoire du jour : <b style="color:#ffd23f">+${150+D.n*8} pièces</b> et un coffre en or.`:'Tu as déjà réussi le défi aujourd\'hui. Reviens demain pour un nouveau défi !'}</p>
  <button class="btn main" data-a="go" style="width:100%">Relever le défi</button><button class="btn sm" data-a="x" style="width:100%">Retour</button>`,
  {go:()=>{closeModal();const I=Object.assign(levelInfo(D.n),{boss:false,weights:W.w,w:D.w,W});begin({mode:'defi',n:D.n,w:D.w,info:I,mods:D.mods,defi:D})},x:closeModal});
}
function openSurvie(){
 if(maxCleared()<6)return;
 modal(`<div class="kick">Mode infini</div><h2>Survie</h2><p class="mut">Des vagues d'ennemis de plus en plus fortes. Un boss toutes les 5 vagues, un nouveau monde et ses dangers toutes les 5 vagues.</p><p>Ton record : <b style="color:#ffd23f">vague ${S.survie}</b></p><p class="tip">Chaque vague réussie rapporte des pièces et 3 énergie.</p>
  <button class="btn main" data-a="go" style="width:100%">Survivre</button><button class="btn sm" data-a="x" style="width:100%">Retour</button>`,
  {go:()=>{closeModal();const info={n:1,ehp:1,start:0,ecap:0,eregen:0,emul:1,pool:ORDER,weights:{},boss:false,ch:null,smart:0,elite:0};begin({mode:'survie',n:1,w:0,info})},x:closeModal});
}

/* ---------- combat : HUD ---------- */
let HUD={};
function begin(o){
 AU.init();show('game');newBattle(o);buildHud();
 const g=G;
 $('#lvlN').textContent=o.mode==='survie'?'Survie':o.mode==='defi'?'Défi du jour':`${g.world.n} · ${o.n}`;
 banner(o.mode==='survie'?'Survie':o.mode==='defi'?'Défi du jour':(g.info.boss?`Niveau ${o.n} · Boss`:`Niveau ${o.n}`),'#fff');
 AU.P.whoosh();
 hideHint();
 if(!S.tut.deploy)hint("Touche une carte pour envoyer une forme… ou glisse-la sur ta moitié du terrain pour choisir sa place !");
}
function buildHud(){
 const g=G,deck=getDeck();
 $('#cards').innerHTML=deck.map(k=>{const d=UNITS[k];return`<button class="card" data-k="${k}" aria-label="${d.n}, coût ${d.cost}"><span class="lv">${unitLvl(k)}</span>${icon(k,0,30)}<b>${d.cost}</b><small>${d.n}</small><div class="cdv"></div></button>`}).join('');
 $('#spells').innerHTML=g.spells.map((s,i)=>`<button class="sp" data-i="${i}" style="--c:${SPELLS[s.k].col}" aria-label="${SPELLS[s.k].n}"><span>${spIcon(s.k)}</span></button>`).join('');
 $('#enBar').style.setProperty('--seg',(100/g.cap)+'%');$('#spdB').textContent='×'+g.speed;
 HUD={cards:$$('#cards .card'),sp:$$('#spells .sp'),ehp:$('#ehp'),ehT:$('#ehT'),php:$('#php'),phT:$('#phT'),enb:$('#enb'),ent:$('#ent'),fev:$('#fev'),fevB:$('#fevB'),chal:$('#chal'),L:{}};
}
UIhud=function(){
 const g=G;if(!g||!HUD.cards)return;const L=HUD.L;
 const sty=(k,el,p,v)=>{if(L[k]!==v){L[k]=v;el.style[p]=v}},tx=(k,el,v)=>{if(L[k]!==v){L[k]=v;el.textContent=v}},cl=(k,el,c,v)=>{if(L[k]!==v){L[k]=v;el.classList.toggle(c,v)}};
 if(g.eb.portal){tx('eh',HUD.ehT,g.sv.active?`Vague ${g.sv.wave} · ${g.units.filter(u=>u.side===1).length+g.sv.queue.length} ennemis`:`Prochaine vague…`);sty('ew',HUD.ehp,'width','100%')}
 else{tx('eh',HUD.ehT,Math.max(0,Math.ceil(g.eb.hp))+'');sty('ew',HUD.ehp,'width',(Math.max(0,g.eb.hp/g.eb.max)*100).toFixed(1)+'%')}
 tx('ph',HUD.phT,Math.max(0,Math.ceil(g.pb.hp))+'');sty('pw',HUD.php,'width',(Math.max(0,g.pb.hp/g.pb.max)*100).toFixed(1)+'%');
 sty('enw',HUD.enb,'width',(g.en/g.cap*100).toFixed(1)+'%');tx('ent',HUD.ent,Math.floor(g.en)+' / '+g.cap);
 for(const c of HUD.cards){const k=c.dataset.k,d=UNITS[k],cd=g.dcd[k]||0;cl('c'+k,c,'off',g.en<d.cost);sty('cd'+k,c.lastElementChild,'height',(cd>0?cd/(d.dcd||.5)*100:0).toFixed(0)+'%')}
 HUD.sp.forEach((b,i)=>{const s=g.spells[i];if(!s)return;const pv=((1-s.cd/s.max)*100).toFixed(0);if(L['sp'+i]!==pv){L['sp'+i]=pv;b.style.setProperty('--p',pv)}cl('sr'+i,b,'ready',s.cd<=0)});
 const fv=g.fever>0?g.fever/8:g.feverG/g.feverMax;sty('fv',HUD.fevB,'width',(clamp(fv,0,1)*100).toFixed(1)+'%');cl('fon',HUD.fev,'on',g.fever>0);
 let ct='',st=0;
 if(g.mode==='camp'&&g.info.ch){const c=g.info.ch,s=g.st;
  if(c.t==='hp'){const p=g.pb.hp/g.pb.max;ct=`★3 · base ≥ ${Math.round(c.v*100)} % (${Math.max(0,Math.round(p*100))} %)`;st=p>=c.v?0:2}
  else if(c.t==='time'){ct=`★3 · ${g.t<=c.v?fmtT(c.v-g.t)+' restantes':'temps dépassé'}`;st=g.t<=c.v?0:2}
  else if(c.t==='lost'){ct=`★3 · formes perdues ${s.lost} / ${c.v}`;st=s.lost<=c.v?0:2}
  else if(c.t==='nospell'){ct='★3 · sans lancer de sort';st=s.spells?2:0}
  else if(c.t==='combo'){ct=`★3 · combo ×${c.v} (record ×${s.comboMax})`;st=s.comboMax>=c.v?1:0}}
 else if(g.mode==='survie')ct=`Record : vague ${S.survie}`;
 else if(g.mode==='defi')ct=g.defi.keys.map(k=>DMODS[k].n).join(' + ');
 tx('ct',HUD.chal,ct);cl('cok',HUD.chal,'ok',st===1);cl('cko',HUD.chal,'ko',st===2);
};
function hint(t,ms){const h=$('#hint');h.textContent=t;h.classList.add('on');clearTimeout(hint.tm);if(ms)hint.tm=setTimeout(()=>h.classList.remove('on'),ms)}
function hideHint(){clearTimeout(hint.tm);$('#hint').classList.remove('on')}
GH.onEvent=(t,a)=>{
 if(t==='orb'&&!S.tut.orb)hint("Touche l'orbe dorée pour gagner +2 énergie !",5000);
 else if(t==='orbGet'&&!S.tut.orb){S.tut.orb=1;hideHint();save()}
 else if(t==='spellReady'&&!S.tut.spell)hint('Ton sort est prêt : touche le bouton rond à droite du terrain !',5000);
 else if(t==='spell'&&!S.tut.spell){S.tut.spell=1;hideHint();save()}
 else if(t==='combo'&&!S.tut.combo){S.tut.combo=1;save();hint('Combo ! Enchaîne les destructions pour remplir la jauge de Fièvre (sous la barre rouge).',4500)}
 else if(t==='fever'&&!S.tut.fever){S.tut.fever=1;save();hint('FIÈVRE : énergie doublée et formes plus fortes pendant 8 secondes !',4000)}
 else if(t==='sd'&&!S.tut.sd){S.tut.sd=1;save();hint('Mort subite : les bases prennent deux fois plus de dégâts. Fonce !',4000)}
 else if(t==='boss'&&!S.tut.boss){S.tut.boss=1;save();hint('Un boss ! Sa barre de vie est en haut. Les Triangles et les sorts sont tes alliés.',4500)}
};

/* ---------- combat : contrôles ---------- */
function toWorld(x,y){const r=cv.getBoundingClientRect();return{x:(x-r.left)/SC,y:(y-r.top)/SC,inside:y>=r.top&&y<=r.bottom&&x>=r.left&&x<=r.right}}
let drag=null;
$('#cards').addEventListener('pointerdown',e=>{const c=e.target.closest('.card');if(!c||!G)return;e.preventDefault();AU.init();try{c.setPointerCapture(e.pointerId)}catch(_){}drag={k:c.dataset.k,el:c,x0:e.clientX,y0:e.clientY,moved:false,id:e.pointerId}});
$('#cards').addEventListener('pointermove',e=>{if(!drag||e.pointerId!==drag.id||!G)return;
 if(!drag.moved&&Math.hypot(e.clientX-drag.x0,e.clientY-drag.y0)>14){drag.moved=true;drag.el.classList.add('drag')}
 if(drag.moved){const p=toWorld(e.clientX,e.clientY);G.drag={k:drag.k,x:p.x,y:p.y,ok:p.inside&&p.y>=deployMinY()-24&&p.y<=G.pb.y}}});
function endDrag(e,cancel){
 if(!drag||e.pointerId!==drag.id)return;const d=drag;drag=null;d.el.classList.remove('drag');const gd=G&&G.drag;if(G)G.drag=null;if(cancel||!G)return;
 let r;if(!d.moved)r=deploy(d.k);else if(gd&&gd.ok)r=deploy(d.k,gd.x,gd.y);else return;
 if(r==='ok'){if(!S.tut.deploy){S.tut.deploy=1;save();hint("Bien joué ! Ton énergie (barre jaune) se recharge toute seule.",3500)}}
 else{AU.P.err();d.el.classList.remove('no');void d.el.offsetWidth;d.el.classList.add('no');if(r==='en'){HUD.ent.classList.remove('pop');void HUD.ent.offsetWidth;HUD.ent.classList.add('pop')}if(r==='cap')toast('Maximum 40 formes sur le terrain')}
}
$('#cards').addEventListener('pointerup',e=>endDrag(e));
$('#cards').addEventListener('pointercancel',e=>endDrag(e,true));
cv.addEventListener('pointerdown',e=>{AU.init();if(!G)return;const p=toWorld(e.clientX,e.clientY);tapAt(p.x,p.y)});
$('#spells').addEventListener('pointerdown',e=>{const b=e.target.closest('.sp');if(!b)return;e.preventDefault();AU.init();if(!castSpell(+b.dataset.i))AU.P.err()});
$('#spdB').addEventListener('click',()=>{if(!G)return;G.speed=G.speed===1?2:1;S.opts.speed=G.speed;save();$('#spdB').textContent='×'+G.speed;AU.P.click()});
$('#pauseB').addEventListener('click',()=>pauseGame());
function pauseGame(){
 const g=G;if(!g||g.over||g.paused)return;g.paused=true;
 const lbl=g.mode==='camp'?`${g.world.n} · Niveau ${g.n}`:g.mode==='survie'?`Survie · vague ${g.sv.wave}`:'Défi du jour';
 modal(`<div class="tt big">Pause</div><p class="mut">${lbl}</p><button class="btn main" data-a="go" style="width:100%">Reprendre</button>
  <div class="row"><button class="btn" data-a="mu">${S.opts.music?'Musique : oui':'Musique : non'}</button><button class="btn" data-a="sf">${S.opts.sfx?'Effets : oui':'Effets : non'}</button></div>
  <div class="row"><button class="btn" data-a="re">Recommencer</button><button class="btn" data-a="q">Abandonner</button></div>`,
  {go:()=>{closeModal();g.paused=false},
   mu:()=>{S.opts.music=S.opts.music?0:1;AU.set('music',S.opts.music);save();g.paused=false;pauseGame()},
   sf:()=>{S.opts.sfx=S.opts.sfx?0:1;AU.set('sfx',S.opts.sfx);save();g.paused=false;pauseGame()},
   re:()=>{closeModal();begin({mode:g.mode,n:g.mode==='survie'?1:g.n,w:g.mode==='camp'?g.info.w:g.mode==='defi'?g.defi.w:0,info:g.info,mods:g.mods,defi:g.defi})},
   q:()=>{closeModal();G=null;Music.play(Music.MENU,0);show('home')}});
}
document.addEventListener('keydown',e=>{
 if(!G||G.over)return;
 if($('#modal').classList.contains('on')){if(e.key==='Escape'&&G.paused){closeModal();G.paused=false}return}
 const i='123456'.indexOf(e.key);if(i>=0&&HUD.cards&&HUD.cards[i]){const r=deploy(HUD.cards[i].dataset.k);if(r!=='ok')AU.P.err();return}
 const j='qwe'.indexOf(e.key.toLowerCase());if(j>=0){if(!castSpell(j))AU.P.err();return}
 if(e.key==='Escape'||e.key==='p')pauseGame();
});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&G&&!G.over&&!G.paused)pauseGame()});

/* ---------- fin de combat ---------- */
const TIPS=["Les Triangles détruisent les Carrés : envoie-les quand l'ennemi avance un tank.",
 "Glisse tes cartes sur le terrain pour protéger tes archers derrière un Carré.",
 "Touche les orbes dorées : +2 énergie à chaque fois, et la Fièvre se remplit plus vite.",
 "L'onde de choc repousse l'ennemi : garde-la pour sauver ta base.",
 "Les Losanges sautent sur les archers. Garde des Cercles près de tes Triangles.",
 "Une défaite rapporte quand même des pièces. Améliore tes formes dans l'onglet Armée !",
 "Ta base tire sur les ennemis proches. Défends près d'elle si tu es débordé.",
 "Écarte tes formes des zones marquées : les dangers touchent les deux camps.",
 "Les élites dorés rapportent 3 fois plus de pièces et lâchent toujours une orbe."];
GH.onEnd=r=>{
 const loot=1+.08*upL('loot'),wBefore=WORLDS.map((_,i)=>worldOpen(i)),mcBefore=maxCleared();
 S.stats.games++;S.stats.kills+=r.st.kills;if(r.win)S.stats.wins++;
 let coins=r.st.coins,xp=0,chest=0,bits=0,prev=0,rec=false;
 if(r.mode==='camp'){const n=r.n;prev=S.lv[n]||0;
  if(r.win){bits=1|(r.hp>=.5?2:0)|(chOk(r)?4:0);S.lv[n]=prev|bits;const ns=popc(S.lv[n])-popc(prev);coins+=Math.round((prev?12+n*2:30+n*6)*loot)+ns*15;xp=20+n*2;chest=popc(bits)}
  else{coins+=5;xp=8+n}}
 else if(r.mode==='defi'){if(r.win){const first=S.defi.last!==dayStr();coins+=Math.round((first?150+r.n*8:25)*loot);if(first)S.defi.last=dayStr();xp=40;chest=first?3:1}else{coins+=5;xp=10}}
 else{xp=10+r.wave*4;if(r.wave>S.survie){S.survie=r.wave;rec=true}S.stats.best=Math.max(S.stats.best,r.wave)}
 const chestC=chest?Math.round([0,rand(15,30),rand(35,60),rand(70,120)][chest]*loot):0;
 S.coins+=coins+chestC;
 const rk=addXP(xp),done=progressMissions(r,bits);
 save();Music.play(Music.MENU,0);
 const rw=`<div class="rws"><div class="rw"><span class="coin"></span>+${coins}</div><div class="rw xp">+${xp} XP</div></div>`;
 const chestH=chest?`<button class="chest" data-a="chest" aria-label="Ouvrir le coffre">${chestSVG(chest,false)}</button><p class="kick" id="chT">Touche le coffre !</p>`:'';
 const openChest=b=>{if(b.classList.contains('open'))return;b.classList.add('open');b.innerHTML=chestSVG(chest,true);$('#chT').outerHTML=`<p class="chestR">+${chestC} <span class="coin"></span></p>`;AU.P.chest();vib(30)};
 if(r.mode==='camp'&&r.win){const n=r.n,I=r.info,nx=n<30&&levelUnlocked(n+1);
  modal(`<div class="tt big win">Victoire !</div><div class="stars">${[0,1,2].map(i=>`<span class="st ${bits&(1<<i)?'on':prev&(1<<i)?'old':''}" style="animation-delay:${(.25+i*.28).toFixed(2)}s">★</span>`).join('')}</div>
   <ul class="crit">${critList(I,bits,prev)}</ul>${rw}${chestH}
   <div class="row"><button class="btn" data-a="map">Carte</button><button class="btn" data-a="again">Rejouer</button></div>
   ${nx?`<button class="btn main" data-a="next" style="width:100%">Niveau ${n+1}</button>`:n<30?`<p class="tip">Il te faut ★ ${WORLDS[Math.floor(n/6)].need} pour ouvrir ${WORLDS[Math.floor(n/6)].n}. Rejoue des niveaux pour gagner des étoiles !</p>`:'<p class="tip">Tu as terminé la campagne ! Vise les 90 étoiles et ton record en Survie.</p>'}`,
   {map:toMap,again:()=>{closeModal();launchCamp(n)},next:()=>{closeModal();openBrief(n+1)},chest:openChest});
  [0,1,2].forEach(i=>{if(bits&(1<<i))setTimeout(()=>AU.P.star(i),250+i*280)});
 }else if(r.mode==='camp'){const n=r.n;
  modal(`<div class="tt big lose">Défaite</div><p>Ta base est tombée.</p>${rw}<p class="tip">${TIPS[Math.random()*TIPS.length|0]}</p>
   <div class="row"><button class="btn" data-a="map">Carte</button><button class="btn blue" data-a="army">Améliorer</button></div><button class="btn main" data-a="again" style="width:100%">Réessayer</button>`,
   {map:toMap,army:()=>{closeModal();G=null;show('army')},again:()=>{closeModal();launchCamp(n)}});
 }else if(r.mode==='defi'){
  modal(`<div class="tt big ${r.win?'win':'lose'}">${r.win?'Défi réussi !':'Défi raté'}</div>${rw}${chestH}${r.win?'':`<p class="tip">${TIPS[Math.random()*TIPS.length|0]}</p>`}
   <div class="row"><button class="btn" data-a="map">Carte</button><button class="btn main" data-a="again">Rejouer</button></div>`,{map:toMap,again:()=>{closeModal();openDefi()},chest:openChest});
 }else{
  modal(`<div class="tt big">Fin de la survie</div><p class="mut">Tu as tenu</p><div class="tt" style="font-size:52px;color:#ffd23f">${r.wave} vague${r.wave>1?'s':''}</div>${rec?'<p style="color:#7dffb0;font-weight:900">Nouveau record !</p>':`<p class="mut">Record : vague ${S.survie}</p>`}${rw}
   <div class="row"><button class="btn" data-a="map">Carte</button><button class="btn main" data-a="again">Rejouer</button></div>`,{map:toMap,again:()=>{closeModal();openSurvie()}});
  if(rec)setTimeout(()=>AU.P.rank(),400);
 }
 done.forEach(t=>toast('Mission accomplie : '+t));
 if(rk.ups){setTimeout(()=>AU.P.rank(),900);toast(`Rang ${S.lvl} : ${TITLES[Math.min(10,Math.floor((S.lvl-1)/3))]} ! +${rk.c} pièces`)}
 WORLDS.forEach((W,i)=>{if(!wBefore[i]&&worldOpen(i))toast(`Nouveau monde ouvert : ${W.n} !`)});
 const mc=maxCleared();if(mcBefore<4&&mc>=4)toast('Défi du jour débloqué !');if(mcBefore<6&&mc>=6)toast('Mode Survie débloqué !');
};
function chOk(r){const c=r.info.ch,s=r.st;if(!c)return false;switch(c.t){case'hp':return r.hp>=c.v;case'time':return r.time<=c.v;case'lost':return s.lost<=c.v;case'nospell':return s.spells===0;case'combo':return s.comboMax>=c.v}return false}
function toMap(){closeModal();G=null;show('home');checkDaily()}

/* ---------- armée ---------- */
let armyTab='units';
$('#army .seg').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;armyTab=b.dataset.t;AU.P.click();renderArmy()});
function renderArmy(){
 setCoins();$$('#army .seg button').forEach(b=>b.classList.toggle('on',b.dataset.t===armyTab));
 const C=$('#armyC');let h='';
 if(armyTab==='units'){const deck=getDeck(),nav=ORDER.filter(unitAvail).length;
  h+=`<div class="deck">${Array.from({length:6},(_,i)=>`<div>${deck[i]?icon(deck[i],0,34):''}</div>`).join('')}</div>`;
  h+=`<p class="mut" style="margin:0;font-weight:800;font-size:14px">${nav>6?'Ton armée compte 6 formes au maximum. Choisis celles qui partent au combat.':'Chaque niveau donne +10 % de vie et de dégâts.'}</p>`;
  for(const k of ORDER){const d=UNITS[k],av=unitAvail(k),L=unitLvl(k),mx=L>=UMAX,c=unitCost(k,L),inD=deck.includes(k);
   const hp=l=>Math.round(d.hp*(1+.1*(l-1))),dm=l=>Math.round((d.heal||d.dmg)*(1+.1*(l-1)));
   h+=`<div class="uc${av?'':' lk'}">${icon(k,0,58)}<div><h4>${d.n} <small>${d.role}</small>${av?` <span class="lv">Niv. ${L}</span>`:''}</h4><p>${av?d.desc:'Débloqué au niveau '+d.unlock}</p>
    ${av?`<div class="stt">Vie ${hp(L)}${mx?'':' → '+hp(L+1)} · ${d.heal?'Soin':'Dégâts'} ${dm(L)}${mx?'':' → '+dm(L+1)} · Coût ${d.cost}</div><div class="pips">${Array.from({length:UMAX},(_,i)=>`<i class="${i<L?'on':''}"></i>`).join('')}</div>`:''}</div>
    ${av?`<div class="acts">${nav>6?`<button class="btn sm${inD?' in':''}" data-deck="${k}">${inD?"Dans l'armée":'Ajouter'}</button>`:''}<button class="btn sm blue" data-up="${k}" ${mx||S.coins<c?'disabled':''}>${mx?'Niveau max':`Améliorer · ${c} <span class="coin"></span>`}</button></div>`:''}</div>`}}
 else if(armyTab==='base'){
  for(const u of UPS){const l=upL(u.k),mx=l>=u.max,c=upCost(u,l);
   h+=`<div class="uc" style="grid-template-columns:1fr"><div><h4>${u.n} <span class="lv">${l}/${u.max}</span></h4><p>${u.d}</p><div class="pips">${Array.from({length:u.max},(_,i)=>`<i class="${i<l?'on':''}"></i>`).join('')}</div></div>
    <div class="acts"><button class="btn sm blue" data-ug="${u.k}" ${mx||S.coins<c?'disabled':''}>${mx?'Niveau max':`Améliorer · ${c} <span class="coin"></span>`}</button></div></div>`}}
 else{
  for(const k of SPORDER){const d=SPELLS[k],av=spellAvail(k),L=spellLvl(k),mx=L>=SMAX,c=spellCost(L);
   h+=`<div class="uc${av?'':' lk'}"><div style="width:58px;height:58px;border-radius:50%;background:#255ea8;display:grid;place-items:center">${spIcon(k,34)}</div><div><h4>${d.n}${av?` <span class="lv">Niv. ${L}</span>`:''}</h4><p>${av?d.desc:'Débloqué au niveau '+d.unlock}</p>
    ${av?`<div class="stt">${spellStat(k,L)}${mx?'':' → '+spellStat(k,L+1)} · recharge ${Math.round(d.cd*(1-.06*(L-1)))} s</div><div class="pips">${Array.from({length:SMAX},(_,i)=>`<i class="${i<L?'on':''}"></i>`).join('')}</div>`:''}</div>
    ${av?`<div class="acts"><button class="btn sm blue" data-us="${k}" ${mx||S.coins<c?'disabled':''}>${mx?'Niveau max':`Améliorer · ${c} <span class="coin"></span>`}</button></div>`:''}</div>`}}
 C.innerHTML=h;updateDot();
}
$('#armyC').addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b||b.disabled)return;
 if(b.dataset.up){const k=b.dataset.up,L=unitLvl(k),c=unitCost(k,L);if(S.coins<c||L>=UMAX)return;S.coins-=c;S.ul[k]=L+1;AU.P.buy();vib(15)}
 else if(b.dataset.ug){const u=UPS.find(x=>x.k===b.dataset.ug),l=upL(u.k),c=upCost(u,l);if(S.coins<c||l>=u.max)return;S.coins-=c;S.up[u.k]=l+1;AU.P.buy();vib(15)}
 else if(b.dataset.us){const k=b.dataset.us,L=spellLvl(k),c=spellCost(L);if(S.coins<c||L>=SMAX)return;S.coins-=c;S.sp[k]=L+1;AU.P.buy();vib(15)}
 else if(b.dataset.deck){const k=b.dataset.deck,d=getDeck();
  if(d.includes(k)){if(d.length<=1){toast('Il faut au moins une forme dans ton armée');return}S.deck=d.filter(x=>x!==k)}
  else{if(d.length>=6){AU.P.err();toast('Armée pleine : retire d\'abord une forme');return}S.deck=[...d,k]}AU.P.click()}
 else return;
 save();renderArmy();
});

/* ---------- options ---------- */
function renderOpts(){
 $$('.tog').forEach(t=>t.classList.toggle('on',!!S.opts[t.dataset.o]));
 const s=S.stats;$('#stats').innerHTML=`Combats : ${s.games} · Victoires : ${s.wins}<br>Formes détruites : ${s.kills}<br>Étoiles : ${totalStars()} / 90 · Record Survie : vague ${S.survie}<br>Rang ${S.lvl} · ${TITLES[Math.min(10,Math.floor((S.lvl-1)/3))]}`;
}
$$('.tog').forEach(t=>t.addEventListener('click',()=>{const k=t.dataset.o;S.opts[k]=S.opts[k]?0:1;if(k!=='vib')AU.set(k,S.opts[k]);save();renderOpts();AU.P.click();if(k==='vib'&&S.opts.vib)vib(30)}));
$('#resetB').addEventListener('click',()=>modal(`<div class="tt big lose">Tout effacer ?</div><p>Tes étoiles, pièces, améliorations et records seront perdus.</p><div class="row"><button class="btn" data-a="no">Annuler</button><button class="btn" data-a="yes" style="background:#a0283e">Effacer</button></div>`,
 {no:closeModal,yes:()=>{S=defSave();save();closeModal();ensureMissions();save();show('home');toast('Progression effacée')}}));

/* ---------- démarrage ---------- */
loadSave();AU.st.sfx=!!S.opts.sfx;AU.st.music=!!S.opts.music;
ensureMissions();save();renderHero();show('home');Music.play(Music.MENU,0);checkDaily();
document.addEventListener('pointerdown',()=>AU.init(),{capture:true});
