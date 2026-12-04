'use strict';
/* =========================================================
   MOTEUR DE COMBAT — physique, IA, dangers, boss, rendu
   ========================================================= */
const cv=document.getElementById('cv'),cx=cv.getContext('2d');
let W=360,H=640,SC=1,DPR=1,G=null,BG=null,BGkey='';
const SPR=new Map();
const TAU=Math.PI*2,clamp=(v,a,b)=>v<a?a:v>b?b:v,lerp=(a,b,t)=>a+(b-a)*t,rand=(a,b)=>a+Math.random()*(b-a);
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const COL=[{m:'#3fa9ff',l:'#bfe6ff',d:'#1a58c0',e:'#e8f6ff',glow:'63,169,255'},{m:'#ff4f63',l:'#ffbcc4',d:'#ad1838',e:'#ffe8ec',glow:'255,79,99'}];
const GH={onEnd:null,onEvent:null};
function vib(ms){if(!S.opts.vib)return;try{navigator.vibrate&&navigator.vibrate(ms)}catch(e){}}
const ev=(t,a)=>{GH.onEvent&&GH.onEvent(t,a)};

/* ---------- formes ---------- */
function shapePts(s,r){
 const P=(n,R,rot)=>{rot=rot==null?-Math.PI/2:rot;const a=[];for(let i=0;i<n;i++){const t=rot+i*TAU/n;a.push([Math.cos(t)*R,Math.sin(t)*R])}return a};
 const ST=(n,R1,R2)=>{const a=[];for(let i=0;i<n*2;i++){const t=-Math.PI/2+i*Math.PI/n,R=i%2?R2:R1;a.push([Math.cos(t)*R,Math.sin(t)*R])}return a};
 switch(s){
  case'triangle':return P(3,r*1.32);
  case'carre':return P(4,r*1.3,-Math.PI/4);
  case'losange':return[[0,-r*1.32],[r*.86,0],[0,r*1.32],[-r*.86,0]];
  case'hexa':return P(6,r*1.12);
  case'pentagone':return P(5,r*1.16);
  case'etoile':return ST(5,r*1.3,r*.56);
  case'flocon':return ST(6,r*1.25,r*.64);
  case'dodeca':return P(12,r*1.05);
  case'croix':{const w=r*.42,L=r*1.22;return[[-w,-L],[w,-L],[w,-w],[L,-w],[L,w],[w,w],[w,L],[-w,L],[-w,w],[-L,w],[-L,-w],[-w,-w]]}
 }
 return null;
}
function pathShape(c,s,r,x,y,rot,flip){
 const p=shapePts(s,r);c.beginPath();if(!p){c.arc(x,y,r,0,TAU);return}
 const co=Math.cos(rot||0),si=Math.sin(rot||0);
 for(let i=0;i<p.length;i++){const a=p[i][0],b=flip?-p[i][1]:p[i][1],X=x+a*co-b*si,Y=y+a*si+b*co;i?c.lineTo(X,Y):c.moveTo(X,Y)}
 c.closePath();
}
function sprite(shape,side,r,v){
 const key=shape+side+r.toFixed(1)+v;let s=SPR.get(key);if(s)return s;
 const pad=r*1.5+4,size=Math.max(4,Math.ceil(pad*2*SC*DPR));
 const c=document.createElement('canvas');c.width=c.height=size;const x=c.getContext('2d');
 const k=size/(pad*2);x.setTransform(k,0,0,k,size/2,size/2);x.lineJoin='round';
 const col=COL[side],rot=shape==='croix'?Math.PI/4:0,fl=side===1;
 pathShape(x,shape,r,0,0,rot,fl);
 if(v===1){x.fillStyle='#fff';x.fill()}
 else{
  const g=x.createLinearGradient(-r,-r,r,r);g.addColorStop(0,col.l);g.addColorStop(.5,col.m);g.addColorStop(1,col.d);x.fillStyle=g;x.fill();
  x.save();x.clip();x.fillStyle='rgba(255,255,255,.2)';x.beginPath();x.ellipse(-r*.35,-r*.5,r*.75,r*.42,-.5,0,TAU);x.fill();
  x.fillStyle='rgba(0,0,0,.14)';x.beginPath();x.ellipse(r*.4,r*.7,r*.9,r*.5,-.5,0,TAU);x.fill();x.restore();
  pathShape(x,shape,r,0,0,rot,fl);x.lineWidth=Math.max(2,r*.15);x.strokeStyle=v===2?'#ffd23f':col.e;x.stroke();
  if(v===2){pathShape(x,shape,r*.8,0,0,rot,fl);x.lineWidth=1.5;x.strokeStyle='rgba(255,240,170,.9)';x.stroke()}
 }
 s={c,w:pad*2};if(SPR.size>500)SPR.clear();SPR.set(key,s);return s;
}
function glowSpr(rgb){const key='g'+rgb;let s=SPR.get(key);if(s)return s;const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d');
 const g=x.createRadialGradient(32,32,0,32,32,32);g.addColorStop(0,`rgba(${rgb},.9)`);g.addColorStop(.35,`rgba(${rgb},.38)`);g.addColorStop(1,`rgba(${rgb},0)`);x.fillStyle=g;x.fillRect(0,0,64,64);s={c,w:64};SPR.set(key,s);return s}
function glow(rgb,x,y,r,a){cx.globalAlpha=a==null?1:a;cx.drawImage(glowSpr(rgb).c,x-r,y-r,r*2,r*2);cx.globalAlpha=1}

/* ---------- taille ---------- */
function resize(){
 const r=cv.getBoundingClientRect();if(!r.width||!r.height)return;
 const nd=Math.min(2,window.devicePixelRatio||1),ns=r.width/360;
 if(ns!==SC||nd!==DPR)SPR.clear();
 DPR=nd;SC=ns;H=r.height/SC;cv.width=Math.round(r.width*DPR);cv.height=Math.round(r.height*DPR);BGkey='';
 if(G)G.pb.y=H-62;
}
new ResizeObserver(resize).observe(cv);

/* ---------- décor ---------- */
function buildBG(){
 const wd=G.world,key=wd.id+'|'+Math.round(H)+'|'+SC.toFixed(3)+'|'+DPR;if(BGkey===key&&BG)return;BGkey=key;
 BG=BG||document.createElement('canvas');BG.width=Math.max(1,Math.round(W*SC*DPR));BG.height=Math.max(1,Math.round(H*SC*DPR));
 const x=BG.getContext('2d');x.setTransform(SC*DPR,0,0,SC*DPR,0,0);x.clearRect(0,0,W,H);
 const R=rng(wd.id.length*1013+wd.id.charCodeAt(0)*7);
 let g=x.createLinearGradient(0,0,0,H);g.addColorStop(0,wd.c1);g.addColorStop(.5,wd.c2);g.addColorStop(1,wd.c1);x.fillStyle=g;x.fillRect(0,0,W,H);
 deco(x,wd.id,R);
 g=x.createLinearGradient(0,0,W,0);g.addColorStop(0,'rgba(255,255,255,0)');g.addColorStop(.18,'rgba(255,255,255,.05)');g.addColorStop(.82,'rgba(255,255,255,.05)');g.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=g;x.fillRect(0,0,W,H);
 g=x.createLinearGradient(0,0,0,H);g.addColorStop(0,'rgba(255,60,90,.16)');g.addColorStop(.42,'rgba(255,60,90,0)');g.addColorStop(.58,'rgba(60,160,255,0)');g.addColorStop(1,'rgba(60,160,255,.16)');x.fillStyle=g;x.fillRect(0,0,W,H);
 x.setLineDash([10,12]);x.strokeStyle='rgba(255,255,255,.16)';x.lineWidth=2;x.beginPath();x.moveTo(14,H/2);x.lineTo(W-14,H/2);x.stroke();x.setLineDash([]);
 g=x.createRadialGradient(W/2,H/2,H*.22,W/2,H/2,H*.78);g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(1,'rgba(0,0,0,.5)');x.fillStyle=g;x.fillRect(0,0,W,H);
}
function deco(x,id,R){
 x.save();
 if(id==='plaines'){
  for(let i=0;i<8;i++){x.fillStyle=`rgba(15,55,40,${.25+R()*.2})`;x.beginPath();x.ellipse(i%2?W+10:-10,R()*H,60+R()*50,40+R()*40,0,0,TAU);x.fill()}
  x.strokeStyle='rgba(170,240,180,.22)';x.lineWidth=1.5;
  for(let i=0;i<80;i++){const px=R()*W,py=R()*H;x.beginPath();x.moveTo(px-3,py);x.lineTo(px-1,py-5);x.moveTo(px,py);x.lineTo(px,py-7);x.moveTo(px+3,py);x.lineTo(px+1,py-5);x.stroke()}
  for(let i=0;i<46;i++){x.fillStyle=['rgba(255,180,210,.55)','rgba(255,240,150,.5)','rgba(255,255,255,.4)'][i%3];x.beginPath();x.arc(R()*W,R()*H,1.4+R()*1.6,0,TAU);x.fill()}
 }else if(id==='desert'){
  for(let i=0;i<10;i++){const y0=R()*H;x.fillStyle=`rgba(255,205,130,${.05+R()*.06})`;x.beginPath();x.moveTo(0,y0);x.quadraticCurveTo(W*.3,y0-30-R()*30,W*.6,y0+10);x.quadraticCurveTo(W*.85,y0+30,W,y0-10);x.lineTo(W,y0+44);x.lineTo(0,y0+44);x.closePath();x.fill()}
  for(let i=0;i<6;i++){const px=i%2?W-22-R()*28:22+R()*28,py=60+R()*(H-120),s=16+R()*22;x.fillStyle='rgba(60,22,8,.38)';x.beginPath();x.moveTo(px,py-s);x.lineTo(px+s,py+s*.6);x.lineTo(px-s,py+s*.6);x.closePath();x.fill();x.fillStyle='rgba(255,215,150,.16)';x.beginPath();x.moveTo(px,py-s);x.lineTo(px+s,py+s*.6);x.lineTo(px,py+s*.6);x.closePath();x.fill()}
  x.strokeStyle='rgba(255,225,165,.13)';x.lineWidth=1;for(let i=0;i<46;i++){const px=R()*W,py=R()*H;x.beginPath();x.moveTo(px,py);x.quadraticCurveTo(px+8,py-3,px+16,py);x.stroke()}
 }else if(id==='glacier'){
  x.fillStyle='rgba(255,255,255,.06)';for(let i=0;i<12;i++){x.beginPath();x.ellipse(R()*W,R()*H,30+R()*50,12+R()*20,R()*3,0,TAU);x.fill()}
  x.strokeStyle='rgba(220,250,255,.2)';x.lineWidth=1.2;for(let i=0;i<16;i++){let px=R()*W,py=R()*H;x.beginPath();x.moveTo(px,py);for(let j=0;j<5;j++){px+=R()*30-15;py+=R()*30-15;x.lineTo(px,py)}x.stroke()}
  for(let i=0;i<12;i++){const px=i%2?R()*30:W-R()*30,py=R()*H,h=20+R()*36;x.fillStyle='rgba(190,240,255,.3)';x.beginPath();x.moveTo(px-6,py);x.lineTo(px,py-h);x.lineTo(px+6,py);x.closePath();x.fill();x.fillStyle='rgba(255,255,255,.28)';x.beginPath();x.moveTo(px,py);x.lineTo(px,py-h);x.lineTo(px+6,py);x.closePath();x.fill()}
 }else if(id==='volcan'){
  for(let i=0;i<12;i++){const px=i%2?R()*40:W-R()*40,py=R()*H,s=14+R()*26;x.fillStyle='rgba(18,4,4,.55)';x.beginPath();for(let j=0;j<6;j++){const a=j/6*TAU+R()*.4,rr=s*(.7+R()*.4);const X=px+Math.cos(a)*rr,Y=py+Math.sin(a)*rr;j?x.lineTo(X,Y):x.moveTo(X,Y)}x.closePath();x.fill()}
  for(let i=0;i<9;i++){let px=R()*W,py=R()*H;const pts=[[px,py]];for(let j=0;j<5;j++){px+=R()*40-20;py+=R()*30-15;pts.push([px,py])}
   for(const[lw,col]of[[8,'rgba(255,90,20,.12)'],[2.5,'rgba(255,140,40,.55)'],[1,'rgba(255,230,150,.6)']]){x.strokeStyle=col;x.lineWidth=lw;x.beginPath();pts.forEach((p,k)=>k?x.lineTo(p[0],p[1]):x.moveTo(p[0],p[1]));x.stroke()}}
 }else{
  x.lineWidth=1;for(let y=0;y<H;y+=28){x.strokeStyle=`rgba(200,120,255,${.06+.04*Math.sin(y)})`;x.beginPath();x.moveTo(0,y);x.lineTo(W,y);x.stroke()}
  for(let xx=0;xx<=W;xx+=30){x.strokeStyle='rgba(100,220,255,.07)';x.beginPath();x.moveTo(xx,0);x.lineTo(xx,H);x.stroke()}
  for(let i=0;i<9;i++){x.strokeStyle=i%2?'rgba(255,100,220,.2)':'rgba(100,230,255,.2)';x.lineWidth=2;x.beginPath();x.arc(R()*W,R()*H,10+R()*30,0,TAU);x.stroke()}
 }
 x.restore();
}
function newAmb(any){
 const t=G.world.amb,p={x:rand(0,W),y:any?rand(0,H):0,s:rand(1,2.6),a:rand(.3,.9),ph:rand(0,TAU),vx:0,vy:0,c:Math.random()<.5};
 if(t==='pollen'){p.vx=rand(-6,6);p.vy=rand(-10,-4);if(!any)p.y=H+5}
 else if(t==='sand'){p.vx=rand(60,130);p.vy=rand(-5,5);if(!any){p.x=-8;p.y=rand(0,H)}}
 else if(t==='snow'){p.vx=rand(-8,8);p.vy=rand(14,30);if(!any)p.y=-5}
 else if(t==='embers'){p.vx=rand(-6,6);p.vy=rand(-32,-14);if(!any)p.y=H+5}
 else{p.vx=rand(-6,6);p.vy=rand(-8,8);if(!any){p.x=rand(0,W);p.y=rand(0,H)}}
 return p;
}
function initAmb(){G.amb=[];for(let i=0;i<46;i++)G.amb.push(newAmb(true))}
function updAmb(dt){const g=G,st=g.storm>0&&g.world.amb==='sand'?2.6:1;
 for(let i=0;i<g.amb.length;i++){const p=g.amb[i];p.ph+=dt*2;p.x+=(p.vx*st+Math.sin(p.ph)*4)*dt;p.y+=p.vy*dt;if(p.x<-12||p.x>W+12||p.y<-12||p.y>H+12)g.amb[i]=newAmb(false)}}
function drawAmb(){
 const t=G.world.amb,add=t==='embers'||t==='neon';if(add)cx.globalCompositeOperation='lighter';
 for(const p of G.amb){const a=p.a*(.6+.4*Math.sin(p.ph*1.7));
  if(t==='sand'){cx.strokeStyle=`rgba(255,220,160,${a*.5})`;cx.lineWidth=p.s*.7;cx.beginPath();cx.moveTo(p.x,p.y);cx.lineTo(p.x-6-p.s*3,p.y);cx.stroke();continue}
  cx.fillStyle=t==='pollen'?`rgba(255,250,200,${a*.7})`:t==='snow'?`rgba(255,255,255,${a})`:t==='embers'?`rgba(255,${120+(p.c?60:0)},40,${a})`:(p.c?`rgba(90,230,255,${a*.8})`:`rgba(255,90,220,${a*.8})`);
  cx.fillRect(p.x-p.s/2,p.y-p.s/2,p.s,p.s)}
 cx.globalCompositeOperation='source-over';
}

/* ---------- création du combat ---------- */
function newBattle(o){
 resize();
 const info=o.info,wd=WORLDS[o.w],pmax=Math.round(1500*(1+.12*upL('wall')));
 const mk=(side,y,hp)=>({side,isBase:1,x:180,y,r:34,hp,max:hp,cd:1,shake:0,flash:0,cracks:Array.from({length:7},()=>{const a=rand(0,TAU),pts=[[0,0]];let px=0,py=0;for(let j=0;j<3;j++){px+=Math.cos(a+rand(-.6,.6))*9;py+=Math.sin(a+rand(-.6,.6))*9;pts.push([px,py])}return pts})});
 G={mode:o.mode,n:o.n,info,world:wd,mods:o.mods||{},defi:o.defi||null,
  t:0,uid:0,units:[],proj:[],parts:[],texts:[],rings:[],zones:[],orbs:[],beams:[],slashes:[],seq:[],amb:[],
  pb:mk(0,H-62,pmax),eb:mk(1,62,info.ehp),
  en:5,cap:10+upL('cap'),regen:1+.07*upL('regen'),
  ee:info.start,ecap:info.ecap,eregen:info.eregen,emul:info.emul,
  ai:{t:2.5,plan:null,laneX:180,laneN:0},wave:30,bossAt:info.boss?20:-1,bossGroup:null,bossMax:1,bossName:'',
  hz:{t:12},storm:0,rage:0,fever:0,feverG:0,feverMax:22,combo:0,comboT:0,lastKill:-9,comboShow:0,
  spells:SPORDER.filter(spellAvail).map(k=>{const L=spellLvl(k),m=SPELLS[k].cd*(1-.06*(L-1));return{k,cd:m*.5,max:m}}),
  dcd:{},hitstop:0,trauma:0,slowT:0,over:false,endT:0,res:false,paused:false,speed:S.opts.speed||1,
  st:{kills:0,killsK:{},elites:0,spells:0,comboMax:0,orbs:0,spawns:0,lost:0,coins:0,bossKilled:0,fevers:0,wave:0},
  drag:null,frz:0,flashR:0,svHaz:null,sv:{wave:0,queue:[],qT:0,breakT:3,active:false}
 };
 G.eb.portal=o.mode==='survie';
 if(G.mods.rich){G.regen*=1.6;G.eregen*=1.6}
 if(G.mode!=='survie')G.svHaz=wd.hazard;
 initAmb();BGkey='';buildBG();
 Music.play(wd.mus,1);
}

function mkUnit(side,k,x,y,o){
 o=o||{};const g=G,d=UNITS[k];
 let hm=1,dm=1,r=d.r;
 if(side===0){const L=unitLvl(k);hm=dm=1+.1*(L-1)}else{hm=dm=g.emul}
 if(g.mods.glass){hm*=.5;dm*=1.5}
 if(g.mods.giant){hm*=1.5}
 if(o.elite){hm*=1.8;dm*=1.3;r*=1.15}
 const tier=o.tier||0;if(tier){r=d.r*Math.pow(.64,tier);dm*=Math.pow(.65,tier)}
 const hp=d.hp*hm;
 const u={id:++g.uid,side,k,d,shape:d.shape||k,x,y,vx:0,vy:0,z:0,hp,max:hp,dmg:d.dmg*dm,cd:.5+Math.random()*.3,acdT:d.acd||0,r,mass:d.mass*(o.elite?1.3:1)*(tier?Math.pow(.5,tier):1),
  elite:!!o.elite,tier,st:{slow:0,frz:0,burn:0},bt:0,shield:0,flash:0,spawnT:0,lunge:0,bob:Math.random()*6,dead:false,
  leapUsed:false,leap:null,tgt:null,rt:0,lookX:0,lookY:side?1:-1,hcd:0,mv:0};
 if(side===1&&(g.svHaz==='rift'||g.world.hazard==='rift'))u.shield=u.max*.2;
 g.units.push(u);return u;
}
function spawnFx(u){
 const c=COL[u.side];u.spawnT=0;
 G.rings.push({x:u.x,y:u.y,r0:u.r*.6,max:u.r*2.6,life:.35,t:.35,col:c.l,w:3});
 burst(u.x,u.y+u.r*.6,[c.l,'#fff'],6,70,{life:.4,s:2.5,gr:0,sh:'dot'});
}

/* ---------- particules ---------- */
function part(o){const g=G;if(g.parts.length>540)g.parts.splice(0,40);
 g.parts.push({x:o.x,y:o.y,vx:o.vx||0,vy:o.vy||0,life:o.life||.6,max:o.life||.6,s:o.s||3,col:o.col||'#fff',rot:o.rot||0,vr:o.vr||0,sh:o.sh||'sq',gr:o.gr==null?160:o.gr,dr:o.dr==null?2.5:o.dr,add:o.add||0,gs:o.gs||0})}
function burst(x,y,col,n,sp,o){o=o||{};for(let i=0;i<n;i++){const a=Math.random()*TAU,v=sp*(.25+Math.random()*.9),l=(o.life||.6)*(.6+Math.random()*.7);
 part({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v+(o.up||0),life:l,s:(o.s||3)*(.6+Math.random()*.8),col:Array.isArray(col)?col[i%col.length]:col,rot:Math.random()*TAU,vr:rand(-12,12),sh:o.sh||'sq',gr:o.gr,dr:o.dr,add:o.add,gs:o.gs})}}
function txt(x,y,t,col,sz){G.texts.push({x,y,t:String(t),col:col||'#fff',life:.9,max:.9,sz:sz||13})}
function shatter(u){
 const c=COL[u.side],n=Math.min(26,8+u.r*.9);
 burst(u.x,u.y-u.z,[c.l,c.m,c.d,u.elite?'#ffd23f':c.e],n,90+u.r*5,{life:.75,s:u.r*.32,sh:'tri',gr:260});
 burst(u.x,u.y,'rgba(255,255,255,.9)',5,140,{life:.25,s:2,sh:'spark',gr:0,add:1});
 G.rings.push({x:u.x,y:u.y,r0:u.r,max:u.r*2.4,life:.25,t:.25,col:'#fff',w:2});
}

/* ---------- combat ---------- */
function dmgMul(u){if(u.side!==0)return 1;let m=1;if(G.rage>0)m*=1.5;if(G.fever>0)m*=1.2;return m}
function damage(t,amt,src,o){
 o=o||{};const g=G;if(t.dead)return 0;
 if(t.isBase)return damageBase(t,amt,src?src.side:0,src&&src.k);
 let m=src&&src.k?mult(src.k,t.k):1,crit=false;
 if(src&&src.side===0&&!o.noCrit&&Math.random()<.03*upL('crit')){crit=true;m*=1.6}
 let d=amt*m;
 if(t.shield>0){const a=Math.min(t.shield,d);t.shield-=a;d-=a;if(Math.random()<.5)burst(t.x,t.y,'#9ff3ff',3,80,{life:.25,s:2,sh:'spark',gr:0,add:1})}
 t.hp-=d;t.flash=.09;
 if(src&&!o.noKb){const dx=t.x-(src.x||t.x),dy=t.y-(src.y||t.y),l=Math.hypot(dx,dy)||1,kb=(o.kb||22)/t.mass*((g.svHaz==='ice')?1.8:1);t.vx+=dx/l*kb;t.vy+=dy/l*kb}
 if(crit||m>1||d>=15||Math.random()<.22)txt(t.x+rand(-8,8),t.y-t.r-6-t.z,crit?Math.round(d)+'!':Math.round(d),crit?'#ffd23f':m>1?'#ffb35c':m<1?'#aab3e0':'#fff',crit?17:m>1?14:12);
 if(crit)AU.P.crit();
 if(t.hp<=0)kill(t,src);
 return d;
}
function damageBase(b,amt,side,k){
 const g=G;if(b.portal||g.over)return 0;
 if(g.sd)amt*=2;b.hp-=amt;if(b.side===0){const q=g.st.bsrc||(g.st.bsrc={});q[k||'?']=(q[k||'?']||0)+Math.round(amt)}b.shake=.25;b.flash=.08;
 txt(b.x+rand(-24,24),b.y+(b.side?b.r:-b.r)+rand(-6,6),Math.round(amt),b.side?'#fff':'#ff8a97',13);
 burst(b.x+rand(-20,20),b.y+(b.side?20:-20),[COL[b.side].l,COL[b.side].m],3,90,{life:.4,s:3,sh:'tri'});
 if(b.side===0){g.trauma=Math.max(g.trauma,.28);AU.P.baseHit();if(Math.random()<.3)vib(12)}else AU.P.hit(true);
 return amt;
}
function kill(u,src,silent){
 const g=G;if(u.dead)return;u.dead=true;
 shatter(u);AU.P.death(u.r/10);if(u.r>14)AU.P.shatter();
 if(u.side===1){
  const s=g.st;s.kills++;s.killsK[u.k]=(s.killsK[u.k]||0)+1;if(u.elite)s.elites++;
  let c=Math.ceil((u.d.cost||2)/2)*(u.elite?3:1)+(u.d.boss&&!u.tier?40:0);c=Math.round(c*(1+.08*upL('loot')));s.coins+=c;
  txt(u.x,u.y-u.r-14,'+'+c,'#ffd23f',13);
  if(g.t-g.lastKill<1.8)g.combo++;else g.combo=1;g.lastKill=g.t;g.comboT=1.8;
  if(g.combo>=3){g.comboShow=1.3;AU.P.combo(g.combo);if(g.combo===3)ev('combo')}
  s.comboMax=Math.max(s.comboMax,g.combo);
  if(g.fever<=0){g.feverG+=1+Math.min(1.2,g.combo*.1);if(g.feverG>=g.feverMax)startFever()}
  const oc=u.d.boss&&!u.tier?3:u.elite?1:(Math.random()<.13?1:0);
  for(let i=0;i<oc;i++){g.orbs.push({x:u.x+rand(-12,12),y:u.y+rand(-8,8),z:0,vz:rand(90,150),t:0,life:6});ev('orb')}
  if(u.elite||u.d.boss)g.hitstop=Math.max(g.hitstop,u.d.boss&&!u.tier?.14:.05);
 }else if(!silent)g.st.lost++;
 if(g.mods.boom&&!u.d.boom){const R=30;for(const e of g.units)if(!e.dead&&e.side!==u.side&&Math.hypot(e.x-u.x,e.y-u.y)<R+e.r)damage(e,15,{side:u.side,k:'boom',x:u.x,y:u.y},{kb:60});
  burst(u.x,u.y,['#ffb35c','#fff'],8,120,{life:.35,s:2.5,sh:'spark',gr:0,add:1})}
 if(u.d.abil==='split'&&u.tier<2){
  for(let i=0;i<2;i++){const c=mkUnit(1,u.k,u.x+(i?16:-16),u.y+rand(-6,6),{tier:u.tier+1});c.max=c.hp=u.max*.45;c.vx=(i?1:-1)*80;spawnFx(c);if(g.bossGroup)g.bossGroup.push(c)}
  if(g.bossGroup){g.bossMax=g.bossGroup.filter(b=>!b.dead).reduce((a,b)=>a+b.max,0);banner('La Fractale se divise !','#e0a0ff')}
  AU.P.rift();
 }
 if(g.bossGroup&&g.bossGroup.includes(u)&&g.bossGroup.every(b=>b.dead)){
  g.bossGroup=null;g.st.bossKilled=1;banner('Boss vaincu !','#ffd23f');g.slowT=.9;g.trauma=1;AU.P.boom(1.6);vib(60);
  Music.play(g.world.mus,g.fever>0?2:1);
 }
}
function startFever(){const g=G;g.fever=8;g.feverG=g.feverMax;g.st.fevers++;banner('FIÈVRE !','#ffd23f');AU.P.fever();Music.play(g.world.mus,2);g.trauma=Math.max(g.trauma,.4);vib(30);ev('fever')}

function fire(u,t,dmg){
 const g=G,d=u.d,c=COL[u.side];
 if(d.proj==='orb'){const dd=Math.hypot(t.x-u.x,t.y-u.y);g.proj.push({type:'orb',side:u.side,k:u.k,x:u.x,y:u.y,x0:u.x,y0:u.y,x1:t.x,y1:t.y,t:0,dur:Math.max(.3,dd/230),dmg,splash:d.splash,z:0});AU.P.zap()}
 else{g.proj.push({type:'arrow',side:u.side,k:u.k,x:u.x,y:u.y-u.z,tgt:t,lx:t.x,ly:t.y,spd:340,dmg,ang:0});AU.P.arrow()}
}
function attack(u,t){
 const g=G,d=u.d;u.cd=d.rate;u.lunge=1;const dmg=u.dmg*dmgMul(u);
 if(d.proj){
  if(d.volley){const ts=g.units.filter(e=>!e.dead&&e.side!==u.side&&e.z<8&&Math.hypot(e.x-u.x,e.y-u.y)<d.range+20).sort((a,b)=>Math.hypot(a.x-u.x,a.y-u.y)-Math.hypot(b.x-u.x,b.y-u.y)).slice(0,d.volley);
   if(!ts.length)ts.push(t);for(const e of ts)fire(u,e,dmg)}
  else fire(u,t,dmg);return}
 if(d.aoe){
  for(const e of g.units)if(!e.dead&&e.side!==u.side&&e.z<8&&Math.hypot(e.x-t.x,e.y-t.y)<d.aoe+e.r)damage(e,dmg,u,{kb:60+d.mass*4});
  g.rings.push({x:t.x,y:t.y,r0:6,max:d.aoe,life:.3,t:.3,col:COL[u.side].l,w:5});
  burst(t.x,t.y,['#fff',COL[u.side].l],10,160,{life:.35,s:3,sh:'tri'});
  g.trauma=Math.max(g.trauma,d.boss?.45:.25);AU.P.boom(d.boss?.9:.6);
  if(d.abil==='lava')g.zones.push({type:'pool',x:t.x,y:t.y,r:34,t:4.5,tick:0});
  return}
 damage(t,dmg,u,{kb:26+d.mass*10});
 g.slashes.push({x:(u.x+t.x)/2,y:(u.y+t.y)/2-u.z,a:Math.atan2(t.y-u.y,t.x-u.x),life:.14,col:COL[u.side].e,r:u.r+4});
 burst((u.x+t.x)/2,(u.y+t.y)/2,'#fff',2,120,{life:.18,s:2,sh:'spark',gr:0,add:1});
 AU.P.hit(d.mass>=3);
}
function attackBase(u,b){
 const g=G,d=u.d;u.cd=d.rate;u.lunge=1;const dmg=u.dmg*dmgMul(u);
 if(d.proj){fire(u,b,dmg);return}
 damageBase(b,dmg*(d.aoe?1.5:d.leap?.5:1),u.side,u.k);
 g.slashes.push({x:u.x+u.lookX*u.r,y:u.y+u.lookY*u.r,a:Math.atan2(u.lookY,u.lookX),life:.14,col:'#fff',r:u.r+4});
}
function explode(u){
 if(u.dead)return;const g=G,R=u.d.splash,dmg=u.dmg*dmgMul(u);
 for(const e of g.units)if(!e.dead&&e.side!==u.side&&e.z<8&&Math.hypot(e.x-u.x,e.y-u.y)<R+e.r)damage(e,dmg,u,{kb:130});
 const eb=u.side?g.pb:g.eb;if(!eb.portal&&Math.hypot(eb.x-u.x,eb.y-u.y)<R+eb.r)damageBase(eb,dmg*1.5,u.side,'croix');
 g.rings.push({x:u.x,y:u.y,r0:8,max:R+10,life:.35,t:.35,col:'#ffd08a',w:6});
 burst(u.x,u.y,['#fff','#ffd08a','#ff7a3c',COL[u.side].m],22,220,{life:.55,s:3.5,sh:'tri'});
 burst(u.x,u.y,'rgba(255,190,90,.9)',10,160,{life:.3,s:2,sh:'spark',gr:0,add:1});
 for(let i=0;i<5;i++)part({x:u.x+rand(-10,10),y:u.y+rand(-10,10),vx:rand(-20,20),vy:rand(-40,-10),life:.8,s:12,col:'rgba(60,40,40,.35)',sh:'smoke',gr:0,gs:20});
 g.trauma=Math.max(g.trauma,.45);AU.P.boom(.9);vib(20);
 kill(u,null,true);
}
function startLeap(u,t){
 const ang=Math.atan2(u.y-t.y,u.x-t.x),off=t.r+u.r+2;
 u.leapUsed=true;u.leap={t:0,dur:.5,x0:u.x,y0:u.y,x1:t.x+Math.cos(ang)*off,y1:t.y+Math.sin(ang)*off,tgt:t};AU.P.leap();
}

/* ---------- unités ---------- */
function findTarget(u){
 const g=G,d=u.d,dir=u.side?1:-1,aggro=d.range?d.range+45:(d.boss?150:125),own=u.side?g.eb:g.pb;let best=null,bs=1e9;
 for(const e of g.units){if(e.dead||e.side===u.side||e.z>8)continue;const dx=e.x-u.x,dy=e.y-u.y;
  const dd=Math.hypot(dx,dy);const near=Math.hypot(e.x-own.x,e.y-own.y)<190;if(dd>aggro&&!(near&&dd<260))continue;let sc=dd;if(dy*dir<-30)sc*=1.4;if(near)sc*=.6;if(d.leap&&BACK(e.k))sc*=.45;if(sc<bs){bs=sc;best=e}}
 if(d.leap&&!u.leapUsed){for(const e of g.units){if(e.dead||e.side===u.side||e.z>8||!BACK(e.k))continue;const dd=Math.hypot(e.x-u.x,e.y-u.y);if(dd<230&&dd>60&&(e.y-u.y)*dir>-10){return e}}}
 return best;
}
function moveTo(u,tx,ty,spd,dt){const dx=tx-u.x,dy=ty-u.y,l=Math.hypot(dx,dy);if(l<1)return;const s=Math.min(l,spd*dt);u.x+=dx/l*s;u.y+=dy/l*s;u.mv=1}
function updUnit(u,dt){
 const g=G,d=u.d,dir=u.side?1:-1,s=u.st;
 u.spawnT+=dt;u.flash-=dt;u.lunge=Math.max(0,u.lunge-dt*6);u.mv=0;
 s.slow=Math.max(0,s.slow-dt);s.frz=Math.max(0,s.frz-dt);
 if(s.burn>0){s.burn-=dt;u.bt-=dt;if(u.bt<=0){u.bt=.5;damage(u,5+g.n*.15,null,{noKb:1});if(Math.random()<.8)part({x:u.x+rand(-u.r,u.r),y:u.y-u.r*.5,vx:rand(-8,8),vy:rand(-50,-25),life:.5,s:2.5,col:'#ff9a3c',sh:'dot',gr:-20,add:1})}if(u.dead)return}
 u.x+=u.vx*dt;u.y+=u.vy*dt;const fr=Math.exp(-(g.svHaz==='ice'?3.2:8)*dt);u.vx*=fr;u.vy*=fr;
 if(u.leap){const L=u.leap;L.t+=dt;const p=Math.min(1,L.t/L.dur);u.x=lerp(L.x0,L.x1,p);u.y=lerp(L.y0,L.y1,p);u.z=Math.sin(Math.PI*p)*46;
  if(p>=1){u.leap=null;u.z=0;const t=L.tgt;if(t&&!t.dead&&Math.hypot(t.x-u.x,t.y-u.y)<t.r+u.r+20){damage(t,u.dmg*1.5*dmgMul(u),u,{kb:90});AU.P.hit(true)}
   g.rings.push({x:u.x,y:u.y,r0:4,max:28,life:.25,t:.25,col:COL[u.side].l,w:3});burst(u.x,u.y+u.r,'rgba(255,255,255,.6)',6,80,{life:.3,s:2,sh:'dot',gr:0});u.tgt=t;u.cd=.2}
  return}
 if(s.frz>0)return;
 let spd=d.spd;if(s.slow>0)spd*=.5;if(g.storm>0)spd*=.55;if(g.mods.rush)spd*=1.4;if(g.mods.giant)spd*=.8;
 if(u.side===0){if(g.rage>0)spd*=1.5;if(g.fever>0)spd*=1.12}
 u.bob+=dt*(4+spd*.12);
 u.cd-=dt*(u.side===0&&g.rage>0?1.35:1);
 if(d.boss)bossAbil(u,dt);
 if(d.heal){updHealer(u,dt,spd);return}
 u.rt-=dt;if(u.rt<=0||!u.tgt||u.tgt.dead||u.tgt.z>8){u.rt=.25;u.tgt=findTarget(u)}
 const t=u.tgt;
 if(t){
  const dx=t.x-u.x,dy=t.y-u.y,dd=Math.hypot(dx,dy)||1,reach=d.range||(u.r+t.r+6);
  u.lookX=dx/dd;u.lookY=dy/dd;
  if(d.leap&&!u.leapUsed&&BACK(t.k)&&dd>60&&dd<230){startLeap(u,t);return}
  if(dd<=reach){if(d.boom){explode(u);return}if(u.cd<=0)attack(u,t)}
  else moveTo(u,t.x,t.y,spd,dt);
  return;
 }
 const eb=u.side?g.pb:g.eb;
 if(eb.portal){const gy=eb.y+120;if(u.y>gy+2)moveTo(u,u.x,gy,spd,dt);u.lookX=0;u.lookY=dir;return}
 const dx=eb.x-u.x,dy=eb.y-u.y,dd=Math.hypot(dx,dy)||1,bd=dd-eb.r,reach=d.range||(u.r+6);
 if(bd<=reach){u.lookX=dx/dd;u.lookY=dy/dd;if(d.boom){explode(u);return}if(u.cd<=0)attackBase(u,eb)}
 else{if(Math.abs(dy)<210)moveTo(u,eb.x,eb.y,spd,dt);else{u.y+=dir*spd*dt;u.mv=1}u.lookX=0;u.lookY=dir}
}
function updHealer(u,dt,spd){
 const g=G,d=u.d,dir=u.side?1:-1;u.hcd-=dt;
 let best=null,bs=1e9;
 for(const a of g.units){if(a===u||a.dead||a.side!==u.side||a.hp>=a.max||a.z>8)continue;const dd=Math.hypot(a.x-u.x,a.y-u.y);if(dd>180)continue;const sc=(a.hp/a.max)*100+dd*.2;if(sc<bs){bs=sc;best=a}}
 let goal=null;
 if(best){const dd=Math.hypot(best.x-u.x,best.y-u.y);u.lookX=(best.x-u.x)/(dd||1);u.lookY=(best.y-u.y)/(dd||1);
  if(dd<=95){if(u.hcd<=0){const h=d.heal*(u.side===0?1+.1*(unitLvl('hexa')-1):g.emul);best.hp=Math.min(best.max,best.hp+h);u.hcd=d.rate;
    g.beams.push({a:u,b:best,life:.3});txt(best.x,best.y-best.r-8,'+'+Math.round(h),'#7dffb0',12);burst(best.x,best.y,'#7dffb0',4,50,{life:.4,s:2,sh:'dot',gr:-40,add:1});AU.P.heal()}
   if(dd>70)goal=best}
  else goal=best}
 else{let front=null,fv=-1e9;for(const a of g.units)if(!a.dead&&a.side===u.side&&a!==u&&!a.d.heal){const v=a.y*dir;if(v>fv){fv=v;front=a}}
  goal=front?{x:front.x,y:front.y-dir*55}:{x:180,y:u.side?g.eb.y+140:g.pb.y-140}}
 for(const e of g.units)if(!e.dead&&e.side!==u.side&&e.z<8&&Math.hypot(e.x-u.x,e.y-u.y)<u.r+e.r+6){if(u.cd<=0){u.cd=1;damage(e,u.dmg,u,{kb:15})}break}
 if(goal)moveTo(u,goal.x,goal.y,spd,dt);
}
function bossAbil(u,dt){
 const g=G,d=u.d;if(!d.acd||u.tier)return;u.acdT-=dt;if(u.acdT>0)return;u.acdT=d.acd;
 if(d.abil==='summon'){for(let i=0;i<2;i++){const c=mkUnit(1,'cercle',clamp(u.x+rand(-36,36),20,340),u.y+rand(16,34));spawnFx(c)}txt(u.x,u.y-u.r-16,'Invocation !','#ffb9c1',14);AU.P.spawn('cercle')}
 else if(d.abil==='storm'){if(g.storm<=0&&!g.zones.some(z=>z.type==='storm')){g.zones.push({type:'storm',t:1.2});banner('Le Pharaon déchaîne le sable !','#ffd08a');AU.P.warn()}}
 else if(d.abil==='nova'){g.rings.push({x:u.x,y:u.y,r0:10,max:115,life:.45,t:.45,col:'#d6f6ff',w:7});
  for(const e of g.units)if(!e.dead&&e.side!==u.side&&Math.hypot(e.x-u.x,e.y-u.y)<115){e.st.frz=Math.max(e.st.frz,1.8);damage(e,15,{side:1,k:'nova',x:u.x,y:u.y},{kb:40})}
  burst(u.x,u.y,['#fff','#c8f3ff'],18,180,{life:.5,s:3,sh:'tri',gr:0});AU.P.ice();g.trauma=Math.max(g.trauma,.3)}
 else if(d.abil==='split'){const ny=Math.min(u.y+70,g.pb.y-90);burst(u.x,u.y,['#e0a0ff','#7ff'],12,120,{life:.4,s:3,sh:'sq',gr:0,add:1});u.y=ny;u.x=clamp(u.x+rand(-40,40),40,320);burst(u.x,u.y,['#e0a0ff','#7ff'],12,120,{life:.4,s:3,sh:'sq',gr:0,add:1});AU.P.rift()}
}
function spawnBoss(k,mul){
 const g=G;k=k||g.world.boss;const u=mkUnit(1,k,180,g.eb.y+64);
 u.max=u.hp=u.max*(1+g.n/30)*(mul||1);u.acdT=(u.d.acd||0)*.6;
 g.bossGroup=[u];g.bossMax=u.max;g.bossName=u.d.n;spawnFx(u);
 banner(u.d.n+' arrive !','#ff8a97');AU.P.roar();g.trauma=.9;vib(80);Music.play(g.world.mus,2);ev('boss');
}
function separate(){
 const us=G.units,n=us.length;
 for(let i=0;i<n;i++){const a=us[i];if(a.dead||a.z>4)continue;
  for(let j=i+1;j<n;j++){const b=us[j];if(b.dead||b.z>4)continue;
   const rr=a.r+b.r+(a.side===b.side?1:3),dx=b.x-a.x;if(dx>rr||dx<-rr)continue;const dy=b.y-a.y;if(dy>rr||dy<-rr)continue;
   let d2=dx*dx+dy*dy;if(d2>=rr*rr)continue;let d=Math.sqrt(d2),nx,ny;if(d<.01){const an=Math.random()*TAU;nx=Math.cos(an);ny=Math.sin(an);d=.01}else{nx=dx/d;ny=dy/d}
   const ov=rr-d,k=a.side===b.side?.5:.9,wa=b.mass/(a.mass+b.mass),wb=1-wa;
   a.x-=nx*ov*wa*k;a.y-=ny*ov*wa*k;b.x+=nx*ov*wb*k;b.y+=ny*ov*wb*k}}
 for(const u of us){if(u.dead)continue;
  for(const b of[G.pb,G.eb]){if(b.portal)continue;const dx=u.x-b.x,dy=u.y-b.y,d=Math.hypot(dx,dy)||.01,m=u.r+b.r;if(d<m){u.x=b.x+dx/d*m;u.y=b.y+dy/d*m}}
  u.x=clamp(u.x,12,W-12);u.y=clamp(u.y,16,H-16)}
}

/* ---------- projectiles, zones, orbes ---------- */
function updProj(dt){
 const g=G;
 for(const p of g.proj){
  if(p.type==='orb'){p.t+=dt;const q=Math.min(1,p.t/p.dur);p.x=lerp(p.x0,p.x1,q);p.y=lerp(p.y0,p.y1,q);p.z=Math.sin(Math.PI*q)*42;
   if(q>=1){p.done=1;for(const e of g.units)if(!e.dead&&e.side!==p.side&&e.z<8&&Math.hypot(e.x-p.x1,e.y-p.y1)<p.splash+e.r)damage(e,p.dmg,{side:p.side,k:p.k,x:p.x1,y:p.y1},{kb:50});
    const eb=p.side?g.pb:g.eb;if(!eb.portal&&Math.hypot(eb.x-p.x1,eb.y-p.y1)<p.splash+eb.r)damageBase(eb,p.dmg,p.side,p.k);
    g.rings.push({x:p.x1,y:p.y1,r0:4,max:p.splash,life:.3,t:.3,col:p.side?'#ff9ad0':'#b69cff',w:4});burst(p.x1,p.y1,[p.side?'#ff9ad0':'#b69cff','#fff'],12,150,{life:.4,s:3,sh:'tri',gr:0});AU.P.boom(.45)}
   continue}
  const t=p.tgt;if(t&&!t.dead&&!(t.isBase&&t.hp<=0)){p.lx=t.x;p.ly=t.isBase?t.y:t.y-(t.z||0)}
  const dx=p.lx-p.x,dy=p.ly-p.y,l=Math.hypot(dx,dy);p.ang=Math.atan2(dy,dx);
  const hitR=t&&!t.dead?(t.r||8)*.8:6;
  if(l<hitR+4){p.done=1;if(t&&!t.dead){if(t.isBase)damageBase(t,p.dmg,p.side,p.k);else damage(t,p.dmg,{side:p.side,k:p.k,x:p.x,y:p.y},{kb:14})}}
  else{const s=Math.min(l,p.spd*dt);p.x+=dx/l*s;p.y+=dy/l*s}
 }
 if(g.proj.some(p=>p.done))g.proj=g.proj.filter(p=>!p.done);
}
function bases(dt){
 const g=G;
 for(const b of[g.pb,g.eb]){b.shake=Math.max(0,b.shake-dt);b.flash-=dt;if(b.portal)continue;b.cd-=dt;if(b.cd>0)continue;
  let tg=null,bd=1e9;for(const e of g.units)if(!e.dead&&e.side!==b.side&&e.z<8){const d=Math.hypot(e.x-b.x,e.y-b.y);if(d<175&&d<bd){bd=d;tg=e}}
  if(tg){b.cd=b.side?1.1:.8;g.proj.push({type:'arrow',bolt:1,side:b.side,k:'tour',x:b.x,y:b.y+(b.side?18:-18),tgt:tg,lx:tg.x,ly:tg.y,spd:380,dmg:b.side?7+g.n*.45:16*(1+.2*upL('tour')),ang:0});AU.P.bolt()}}
}
function hazards(dt){
 const g=G,type=g.svHaz;if(g.storm>0)g.storm-=dt;if(!type)return;
 g.hz.t-=dt;if(g.hz.t>0)return;
 const fy=()=>rand(g.eb.y+90,g.pb.y-90),fx=()=>rand(46,314);
 if(type==='storm'){g.hz.t=21;g.zones.push({type:'storm',t:1.5});banner('Tempête de sable !','#ffd08a');AU.P.warn()}
 else if(type==='ice'){g.hz.t=7.5;const n=2+(g.n>15?1:0);for(let i=0;i<n;i++)g.zones.push({type:'ice',x:fx(),y:fy(),r:32,t:1.6,warn:1.6});AU.P.warn()}
 else if(type==='lava'){g.hz.t=8.5;for(let i=0;i<2;i++)g.zones.push({type:'geyser',x:fx(),y:fy(),r:34,t:1.7,warn:1.7});AU.P.warn()}
 else if(type==='rift'){g.hz.t=20;g.zones.push({type:'rift',x:rand(80,280),y:rand(H*.3,H*.44),r:26,t:1.4,warn:1.4});AU.P.warn()}
}
function updZones(dt){
 const g=G;
 for(const z of g.zones){z.t-=dt;
  if(z.type==='storm'&&z.t<=0){g.storm=5;AU.P.storm();z.dead=1}
  else if(z.type==='ice'&&z.t<=0){z.dead=1;
   for(const u of g.units)if(!u.dead&&u.z<8&&Math.hypot(u.x-z.x,u.y-z.y)<z.r+u.r){damage(u,45+g.n,{side:-1,k:'ice',x:z.x,y:z.y},{kb:70,noCrit:1});u.st.frz=Math.max(u.st.frz,1.2)}
   burst(z.x,z.y,['#fff','#c8f3ff','#7fd0ff'],22,190,{life:.6,s:4,sh:'tri'});g.rings.push({x:z.x,y:z.y,r0:4,max:z.r+8,life:.3,t:.3,col:'#e8fbff',w:5});AU.P.ice();g.trauma=Math.max(g.trauma,.3)}
  else if(z.type==='geyser'&&z.t<=0){
   for(const u of g.units)if(!u.dead&&u.z<8&&Math.hypot(u.x-z.x,u.y-z.y)<z.r+u.r){damage(u,40+g.n,{side:-1,k:'lava',x:z.x,y:z.y},{kb:80,noCrit:1});u.st.burn=Math.max(u.st.burn,3)}
   for(let i=0;i<26;i++)part({x:z.x+rand(-10,10),y:z.y,vx:rand(-50,50),vy:rand(-260,-120),life:rand(.5,.9),s:rand(2.5,5),col:['#ffd08a','#ff7a3c','#ff3c1c'][i%3],sh:'dot',gr:380,add:1});
   AU.P.lava();g.trauma=Math.max(g.trauma,.35);z.type='pool';z.t=4.5;z.tick=0}
  else if(z.type==='pool'){z.tick-=dt;if(z.tick<=0){z.tick=.5;for(const u of g.units)if(!u.dead&&u.z<8&&Math.hypot(u.x-z.x,u.y-z.y)<z.r+u.r*.5)u.st.burn=Math.max(u.st.burn,1.6)}
   if(Math.random()<dt*6)part({x:z.x+rand(-z.r*.7,z.r*.7),y:z.y+rand(-z.r*.4,z.r*.4),vx:0,vy:rand(-30,-10),life:.5,s:3,col:'#ffae5c',sh:'dot',gr:0,add:1});if(z.t<=0)z.dead=1}
  else if(z.type==='rift'&&z.t<=0){const pool=['cercle','losange','croix'].filter(k=>g.mode==='survie'||g.info.pool.includes(k));if(!pool.length)pool.push('cercle');
   const n=2+(Math.random()<.5?1:0);for(let i=0;i<n;i++){const u=mkUnit(1,pool[Math.random()*pool.length|0],z.x+rand(-16,16),z.y+rand(-10,10));spawnFx(u)}
   burst(z.x,z.y,['#e0a0ff','#7ff','#fff'],22,170,{life:.5,s:3,sh:'sq',gr:0,add:1});AU.P.rift();z.type='riftc';z.t=.8}
  else if(z.type==='riftc'&&z.t<=0)z.dead=1;
 }
 if(g.zones.some(z=>z.dead))g.zones=g.zones.filter(z=>!z.dead);
}
function updOrbs(dt){
 const g=G;
 for(const o of g.orbs){o.t+=dt;o.life-=dt;o.vz-=420*dt;o.z+=o.vz*dt;if(o.z<0){o.z=0;o.vz=Math.abs(o.vz)*.4;if(o.vz<20)o.vz=0}}
 if(g.orbs.some(o=>o.life<=0))g.orbs=g.orbs.filter(o=>o.life>0);
}
function tapAt(wx,wy){
 const g=G;if(!g||g.over||g.paused)return false;let best=null,bd=34;
 for(const o of g.orbs){const d=Math.hypot(o.x-wx,o.y-o.z-wy);if(d<bd){bd=d;best=o}}
 if(!best)return false;
 g.orbs.splice(g.orbs.indexOf(best),1);g.en=Math.min(g.cap,g.en+2);g.st.orbs++;if(g.fever<=0){g.feverG+=1;if(g.feverG>=g.feverMax)startFever()}
 txt(best.x,best.y-14,'+2 énergie','#fff2a8',13);burst(best.x,best.y-best.z,['#fff2a8','#ffd23f','#fff'],12,120,{life:.4,s:2.5,sh:'dot',gr:0,add:1});
 g.rings.push({x:best.x,y:best.y-best.z,r0:6,max:26,life:.25,t:.25,col:'#ffe066',w:3});AU.P.orb();vib(10);ev('orbGet');return true;
}

/* ---------- IA ---------- */
function ai(dt){
 const g=G,a=g.ai,info=g.info;
 if(g.ee<g.ecap)g.ee+=g.eregen*(g.sd?1.5:1)*dt;
 a.t-=dt;if(a.t>0)return;a.t=rand(.3,.75);
 let ec=0,threat=null;for(const u of g.units){if(u.dead)continue;if(u.side===1)ec++;else if(u.y<g.eb.y+175&&(!threat||u.y<threat.y))threat=u}
 if(ec>=40)return;
 if(!a.plan)a.plan=aiPick(threat);
 const c=UNITS[a.plan].cost;if(g.ee<c)return;
 g.ee-=c;let x;
 if(threat&&Math.random()<.7)x=clamp(threat.x+rand(-25,25),36,324);
 else{if(a.laneN<=0){a.laneX=rand(70,290);a.laneN=2+(Math.random()*3|0)}a.laneN--;x=clamp(a.laneX+rand(-25,25),36,324)}
 const ech=g.mods.elite?Math.max(.3,info.elite*3):info.elite,elite=Math.random()<ech&&c<9;
 spawnFx(mkUnit(1,a.plan,x,g.eb.y+50,{elite}));a.plan=null;
}
function aiPick(threat){
 const g=G,info=g.info,pool=info.pool,has=k=>pool.includes(k),c={};
 for(const u of g.units)if(!u.dead&&u.side===0)c[u.k]=(c[u.k]||0)+1;
 const n=k=>c[k]||0;
 if(Math.random()<info.smart){
  if(threat&&threat.d.cost>=5&&has('triangle'))return'triangle';
  if(n('carre')>=2&&has('triangle'))return'triangle';
  if(n('etoile')>=1)return has('croix')?'croix':has('triangle')?'triangle':'cercle';
  if(n('triangle')+n('hexa')+n('pentagone')>=3&&has('losange'))return'losange';
  if(n('cercle')+n('croix')>=5&&has('pentagone'))return'pentagone';
  if(n('cercle')>=4&&has('carre'))return'carre';
  if(n('losange')>=2&&has('carre'))return'carre';
 }
 if(has('etoile')&&Math.random()<.1)return'etoile';
 const w=info.weights;let tot=0;for(const k of pool)tot+=(w[k]||1);let r=Math.random()*tot;
 for(const k of pool){r-=(w[k]||1);if(r<=0)return k}return pool[0];
}
function events(dt){
 const g=G;g.wave-=dt;
 if(g.wave<=0){g.wave=30;g.ee+=4+g.n*.12;banner('Vague ennemie !','#ff8a97');AU.P.wave()}
 if(g.bossAt>0&&g.t>=g.bossAt){g.bossAt=-1;spawnBoss()}
 if(!g.sd&&g.t>=100){g.sd=true;banner('Mort subite !','#ff5a6e');AU.P.wave();g.trauma=.5;Music.play(g.world.mus,2);ev('sd')}
}
function survie(dt){
 const g=G,sv=g.sv;
 if(!sv.active){sv.breakT-=dt;if(sv.breakT<=0)startWave();return}
 sv.qT-=dt;
 if(sv.queue.length&&sv.qT<=0){const it=sv.queue.shift();sv.qT=it.gap;
  if(it.boss)spawnBoss(it.k,it.mul);else spawnFx(mkUnit(1,it.k,rand(50,310),g.eb.y+46,{elite:it.elite}))}
 if(!sv.queue.length&&!g.units.some(u=>u.side===1&&!u.dead)){
  sv.active=false;sv.breakT=4.5;g.st.wave=sv.wave;const c=Math.round((8+sv.wave*3)*(1+.08*upL('loot')));g.st.coins+=c;
  g.en=Math.min(g.cap,g.en+3);banner(`Vague ${sv.wave} réussie ! +${c}`,'#9fe8b0');AU.P.coin();Music.play(g.world.mus,1);ev('waveDone',sv.wave)}
}
function startWave(){
 const g=G,sv=g.sv;sv.wave++;sv.active=true;const n=sv.wave,wi=Math.floor((n-1)/5)%5;
 if(WORLDS[wi]!==g.world){g.world=WORLDS[wi];initAmb();BGkey='';buildBG()}
 g.svHaz=n>5?g.world.hazard:null;g.emul=1+n*.045;g.n=Math.min(30,n);
 const pool=ORDER.filter(k=>UNITS[k].unlock<=Math.min(30,4+n*1.6)),w=g.world.w;
 let budget=6+n*3.4;const q=[];
 while(budget>0){let tot=0;for(const k of pool)tot+=(w[k]||1);let r=Math.random()*tot,k=pool[0];for(const x of pool){r-=(w[x]||1);if(r<=0){k=x;break}}
  q.push({k,gap:rand(.4,1.1)*Math.max(.35,1-n*.02),elite:Math.random()<Math.min(.3,n*.012)});budget-=UNITS[k].cost}
 if(n%5===0)q.splice(Math.floor(q.length/2),0,{boss:true,k:g.world.boss,mul:.55+n*.035,gap:1});
 sv.queue=q;sv.qT=.6;
 banner(n%5===0?`Vague ${n} · Boss`:`Vague ${n}`,'#fff');AU.P.wave();Music.play(g.world.mus,n%5===0?2:1);
}

/* ---------- actions du joueur ---------- */
const deployMinY=()=>H*.5+14;
function deploy(k,x,y){
 const g=G;if(!g||g.over||g.paused)return'no';const d=UNITS[k];
 if((g.dcd[k]||0)>0)return'cd';if(g.en<d.cost)return'en';
 if(g.units.filter(u=>!u.dead&&u.side===0).length>=40)return'cap';
 if(x==null){x=180+rand(-70,70);y=g.pb.y-50}
 x=clamp(x,24,336);y=clamp(y,deployMinY(),g.pb.y-30);
 g.en-=d.cost;g.dcd[k]=d.dcd||.5;const u=mkUnit(0,k,x,y);spawnFx(u);AU.P.spawn(k);g.st.spawns++;return'ok';
}
function castSpell(i){
 const g=G;if(!g||g.over||g.paused)return false;const s=g.spells[i];if(!s||s.cd>0)return false;
 s.cd=s.max;g.st.spells++;const L=spellLvl(s.k);
 if(s.k==='onde'){const dmg=55*(1+.25*(L-1));
  for(const e of g.units)if(!e.dead&&e.side===1){damage(e,dmg,{side:0,k:'onde',x:e.x,y:e.y+1},{noKb:1});e.vy-=(e.d.boss?60:280)/Math.sqrt(e.mass)}
  g.rings.push({x:180,y:g.pb.y,r0:20,max:H*1.15,life:.75,t:.75,col:'#7fd0ff',w:12});g.trauma=.7;AU.P.onde();vib(40)}
 else if(s.k==='gel'){const dur=2.4+.35*(L-1);
  for(const e of g.units)if(!e.dead&&e.side===1){e.st.frz=Math.max(e.st.frz,dur*(e.d.boss?.5:1));damage(e,10,{side:0,k:'gel'},{noKb:1});burst(e.x,e.y,['#fff','#c8f3ff'],5,60,{life:.6,s:2.5,sh:'tri',gr:40})}
  g.frz=.6;AU.P.gel();vib(30)}
 else if(s.k==='rage'){g.rage=6+.6*(L-1);for(const u of g.units)if(!u.dead&&u.side===0)burst(u.x,u.y,['#ff8a4a','#ffd23f'],5,80,{life:.5,s:2.5,sh:'dot',gr:-60,add:1});g.flashR=.5;AU.P.rage();vib(30)}
 ev('spell',s.k);return true;
}

/* ---------- boucle ---------- */
function update(dt){
 const g=G;
 updFx(dt);
 if(g.over){for(const q of g.seq){q.t-=dt;if(q.t<=0&&!q.done){q.done=1;q.f()}}g.endT-=dt;
  if(g.endT<=0&&!g.res){g.res=true;GH.onEnd&&GH.onEnd(result())}return}
 g.t+=dt;
 g.en=Math.min(g.cap,g.en+g.regen*(g.fever>0?2.2:1)*(g.sd?1.5:1)*dt);
 for(const s of g.spells)if(s.cd>0){s.cd-=dt;if(s.cd<=0){s.cd=0;AU.P.tick();ev('spellReady',s.k)}}
 for(const k in g.dcd)if(g.dcd[k]>0)g.dcd[k]-=dt;
 if(g.fever>0){g.fever-=dt;if(g.fever<=0){g.fever=0;g.feverG=0;Music.play(g.world.mus,g.bossGroup?2:1)}}
 if(g.rage>0)g.rage-=dt;if(g.frz>0)g.frz-=dt;if(g.flashR>0)g.flashR-=dt;
 if(g.comboT>0){g.comboT-=dt;if(g.comboT<=0)g.combo=0}
 if(g.comboShow>0)g.comboShow-=dt;
 if(g.mode==='survie')survie(dt);else{ai(dt);events(dt)}
 hazards(dt);bases(dt);
 for(let i=0;i<g.units.length;i++){const u=g.units[i];if(!u.dead)updUnit(u,dt)}
 separate();updProj(dt);updZones(dt);updOrbs(dt);
 if(g.units.some(u=>u.dead))g.units=g.units.filter(u=>!u.dead);
 if(g.pb.hp<=0)endBattle(false);else if(!g.eb.portal&&g.eb.hp<=0)endBattle(true);
}
function updFx(dt){
 const g=G;
 for(const p of g.parts){p.life-=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=p.gr*dt;const f=Math.exp(-p.dr*dt);p.vx*=f;p.vy*=f;p.rot+=p.vr*dt;if(p.gs)p.s+=p.gs*dt}
 if(g.parts.length&&g.parts.some(p=>p.life<=0))g.parts=g.parts.filter(p=>p.life>0);
 for(const t of g.texts){t.life-=dt;t.y-=30*dt}if(g.texts.some(t=>t.life<=0))g.texts=g.texts.filter(t=>t.life>0);
 for(const r of g.rings)r.life-=dt;if(g.rings.some(r=>r.life<=0))g.rings=g.rings.filter(r=>r.life>0);
 for(const b of g.beams)b.life-=dt;if(g.beams.length)g.beams=g.beams.filter(b=>b.life>0&&!b.b.dead&&!b.a.dead);
 for(const s of g.slashes)s.life-=dt;if(g.slashes.length)g.slashes=g.slashes.filter(s=>s.life>0);
 updAmb(dt);
}
function endBattle(win){
 const g=G;if(g.over)return;g.over=true;g.win=win;g.endT=2.6;g.slowT=1.3;g.hitstop=.12;g.trauma=1;
 const b=win?g.eb:g.pb,c=COL[b.side];
 const blow=s=>{burst(b.x+rand(-20,20),b.y+rand(-20,20),[c.l,c.m,c.d,'#fff'],30*s,260*s,{life:.9,s:5,sh:'tri',gr:200});burst(b.x,b.y,'rgba(255,240,200,.9)',14,300,{life:.4,s:2,sh:'spark',gr:0,add:1});g.rings.push({x:b.x,y:b.y,r0:10,max:120*s,life:.5,t:.5,col:'#fff',w:8});AU.P.boom(1.6*s);g.trauma=1};
 if(!b.portal){blow(1);g.seq.push({t:.3,f:()=>blow(.8)},{t:.65,f:()=>blow(1.3)})}
 const loser=win?1:0;let k=0;for(const u of g.units)if(!u.dead&&u.side===loser){const uu=u;g.seq.push({t:.2+k*.04,f:()=>{if(!uu.dead){uu.dead=true;shatter(uu)}}});k++}
 g.seq.push({t:.9,f:()=>{win?AU.P.win():AU.P.lose()}});
 vib(win?[40,40,80]:200);
}
function result(){const g=G;return{mode:g.mode,n:g.n,win:!!g.win,hp:Math.max(0,g.pb.hp/g.pb.max),time:g.t,st:g.st,info:g.info,wave:g.st.wave,mods:g.mods,defi:g.defi}}

/* ---------- rendu ---------- */
function banner(t,col){const b=document.getElementById('banner');b.textContent=t;b.style.color=col||'#fff';b.classList.remove('show');void b.offsetWidth;b.classList.add('show')}
function drawBase(b){
 const g=G,c=COL[b.side],ratio=Math.max(0,b.hp/b.max);let x=b.x,y=b.y;
 if(b.shake>0){x+=rand(-1,1)*b.shake*22;y+=rand(-1,1)*b.shake*22}
 if(b.portal){
  glow('180,90,255',x,y,90,.6);cx.save();cx.translate(x,y);
  for(let i=0;i<3;i++){cx.rotate(g.t*(1+i*.4));cx.strokeStyle=['#e0a0ff','#7ff','#ff7adf'][i];cx.lineWidth=4-i;cx.beginPath();cx.ellipse(0,0,34-i*8,20-i*5,0,0,TAU*.8);cx.stroke()}
  cx.restore();return}
 glow(c.glow,x,y,100,.5+(b.flash>0?.3:0));
 cx.fillStyle='rgba(0,0,0,.35)';cx.beginPath();cx.ellipse(x,y+30,48,13,0,0,TAU);cx.fill();
 cx.save();cx.translate(x,y);cx.rotate(g.t*(b.side?-.4:.4));cx.fillStyle=c.l;cx.globalAlpha=.7;
 for(let i=0;i<6;i++){cx.rotate(TAU/6);cx.beginPath();cx.moveTo(40,-4);cx.lineTo(50,0);cx.lineTo(40,4);cx.closePath();cx.fill()}
 cx.restore();cx.globalAlpha=1;
 const s=sprite('hexa',b.side,30,b.flash>0?1:0);cx.drawImage(s.c,x-s.w/2,y-s.w/2,s.w,s.w);
 const nc=Math.floor((1-ratio)*8);if(nc>0){cx.strokeStyle='rgba(10,10,30,.75)';cx.lineWidth=2;for(let i=0;i<Math.min(nc,b.cracks.length);i++){const p=b.cracks[i];cx.beginPath();p.forEach((q,j)=>j?cx.lineTo(x+q[0],y+q[1]):cx.moveTo(x+q[0],y+q[1]));cx.stroke()}}
 pathShape(cx,'hexa',15,x,y,-g.t*.6);cx.fillStyle=c.d;cx.fill();
 glow('255,255,255',x,y,14+Math.sin(g.t*4)*3,.9);
 cx.beginPath();cx.arc(x,y,44,-Math.PI/2,-Math.PI/2+TAU*ratio);cx.strokeStyle=c.m;cx.lineWidth=4;cx.lineCap='round';cx.stroke();cx.lineCap='butt';
}
function drawEyes(u,x,y){
 const g=G,r=u.r,dir=u.side?1:-1,ex=r*.36,er=Math.max(2.2,r*.27)*(u.d.boss?1.15:1);
 const oy=u.shape==='triangle'?-dir*r*.3:0;const lx=u.lookX||0,ly=u.lookY||dir;
 const blink=((g.t*1000+u.id*777)%3300)<110||u.st.frz>0;
 if(blink){cx.strokeStyle='#141833';cx.lineWidth=Math.max(1.4,er*.5);for(const s of[-1,1]){cx.beginPath();cx.moveTo(x+s*ex-er,y+oy);cx.lineTo(x+s*ex+er,y+oy);cx.stroke()}}
 else{cx.fillStyle='#fff';for(const s of[-1,1]){cx.beginPath();cx.arc(x+s*ex,y+oy,er,0,TAU);cx.fill()}
  cx.fillStyle='#141833';const px=lx*er*.42,py=ly*er*.42;for(const s of[-1,1]){cx.beginPath();cx.arc(x+s*ex+px,y+oy+py,er*.55,0,TAU);cx.fill()}}
 if(u.side===1){cx.strokeStyle='#3a0a14';cx.lineWidth=Math.max(1.6,r*.15);cx.lineCap='round';for(const s of[-1,1]){cx.beginPath();cx.moveTo(x+s*(ex+er*1.2),y+oy-er*1.7);cx.lineTo(x+s*(ex-er*.9),y+oy-er*.9);cx.stroke()}cx.lineCap='butt'}
 if(u.flash>0&&u.side===0){cx.strokeStyle='#141833';cx.lineWidth=1.5;cx.beginPath();cx.arc(x,y+oy+er*1.6,er*.6,Math.PI*1.1,Math.PI*1.9);cx.stroke()}
}
function drawUnit(u){
 const g=G,c=COL[u.side],d=u.d,dir=u.side?1:-1;
 const bob=u.mv?Math.abs(Math.sin(u.bob))*2.4:Math.sin(u.bob*.5)*.6;
 const x=u.x+u.lookX*u.lunge*6,y=u.y+u.lookY*u.lunge*6-bob-u.z;
 const sp=Math.min(1,u.spawnT/.28),es=sp<1?1+2.2*Math.pow(sp-1,3)+1.2*Math.pow(sp-1,2):1;
 const br=Math.sin(u.bob*2)*.05,sx=es*(1+br),sy=es*(1-br)*(u.lunge>.5?.9:1);
 if(u.side===0&&(g.fever>0||g.rage>0))glow(g.rage>0?'255,110,60':'255,210,63',x,y,u.r*2.3,.55);
 if(u.elite)glow('255,210,63',x,y,u.r*2.1,.4);
 if(d.boss)glow(c.glow,x,y,u.r*2.5,.45);
 const s=sprite(u.shape,u.side,u.r,u.flash>0?1:u.elite?2:0);
 const rot=d.boss&&u.shape==='dodeca'?g.t*.6:u.shape==='etoile'||u.shape==='flocon'?Math.sin(g.t*3+u.id)*.14:0;
 cx.save();cx.translate(x,y);if(rot)cx.rotate(rot);cx.scale(sx,sy);cx.drawImage(s.c,-s.w/2,-s.w/2,s.w,s.w);cx.restore();
 if(u.st.frz>0){cx.globalAlpha=.6;pathShape(cx,u.shape,u.r*1.2,x,y,u.shape==='croix'?Math.PI/4:0,u.side===1);cx.fillStyle='#dff7ff';cx.fill();cx.strokeStyle='#fff';cx.lineWidth=1.5;cx.stroke();cx.globalAlpha=1}
 if(sp>.5)drawEyes(u,x,y);
 if(d.boss&&!u.tier){cx.fillStyle='#ffd23f';cx.strokeStyle='#8a5a00';cx.lineWidth=2;const cy=y-u.r*1.3,w=u.r*.8;cx.beginPath();cx.moveTo(x-w,cy);cx.lineTo(x-w,cy-10);cx.lineTo(x-w*.5,cy-4);cx.lineTo(x,cy-13);cx.lineTo(x+w*.5,cy-4);cx.lineTo(x+w,cy-10);cx.lineTo(x+w,cy);cx.closePath();cx.fill();cx.stroke()}
 if(u.shield>0){cx.strokeStyle=`rgba(130,235,255,${.5+.3*Math.sin(g.t*6)})`;cx.lineWidth=2;cx.beginPath();cx.arc(x,y,u.r*1.55,0,TAU);cx.stroke()}
 if(u.st.burn>0&&Math.random()<.25)part({x:x+rand(-u.r,u.r),y:y,vx:0,vy:-40,life:.4,s:2,col:'#ff9a3c',sh:'dot',gr:-30,add:1});
 if(u.hp<u.max&&!(d.boss&&!u.tier)){const w=Math.max(18,u.r*2),yy=y-u.r*1.4-7;cx.fillStyle='rgba(0,0,0,.55)';cx.fillRect(x-w/2-1,yy-1,w+2,5);cx.fillStyle=u.side?'#ff6b7c':'#64c0ff';cx.fillRect(x-w/2,yy,w*Math.max(0,u.hp/u.max),3)}
}
function drawPart(p){
 const a=Math.max(0,p.life/p.max);cx.globalAlpha=p.sh==='smoke'?a*.6:a;cx.fillStyle=p.col;
 if(p.sh==='dot'){cx.beginPath();cx.arc(p.x,p.y,p.s*.6,0,TAU);cx.fill()}
 else if(p.sh==='spark'){cx.strokeStyle=p.col;cx.lineWidth=p.s*.7;cx.beginPath();cx.moveTo(p.x,p.y);cx.lineTo(p.x-p.vx*.04,p.y-p.vy*.04);cx.stroke()}
 else if(p.sh==='smoke'){cx.beginPath();cx.arc(p.x,p.y,p.s,0,TAU);cx.fill()}
 else{const s=p.s,co=Math.cos(p.rot)*s,si=Math.sin(p.rot)*s;cx.beginPath();
  if(p.sh==='tri'){cx.moveTo(p.x+co,p.y+si);cx.lineTo(p.x-co*.5-si*.86,p.y-si*.5+co*.86);cx.lineTo(p.x-co*.5+si*.86,p.y-si*.5-co*.86)}
  else{cx.moveTo(p.x+co-si,p.y+si+co);cx.lineTo(p.x-co-si,p.y-si+co);cx.lineTo(p.x-co+si,p.y-si-co);cx.lineTo(p.x+co+si,p.y+si-co)}
  cx.closePath();cx.fill()}
}
function drawZone(z){
 const g=G;
 if(z.type==='ice'||z.type==='geyser'){const k=1-Math.max(0,z.t)/z.warn,ice=z.type==='ice',rgb=ice?'200,240,255':'255,140,50';
  cx.fillStyle=`rgba(${rgb},${.12+.1*Math.sin(g.t*14)})`;cx.beginPath();cx.arc(z.x,z.y,z.r,0,TAU);cx.fill();
  cx.setLineDash([6,5]);cx.strokeStyle=`rgba(${rgb},.85)`;cx.lineWidth=2;cx.beginPath();cx.arc(z.x,z.y,z.r,0,TAU);cx.stroke();cx.setLineDash([]);
  cx.strokeStyle=`rgba(${rgb},.9)`;cx.lineWidth=3;cx.beginPath();cx.arc(z.x,z.y,z.r*(1-k)+2,0,TAU);cx.stroke();
  if(ice){const fy=z.y-220*(1-k);cx.fillStyle='rgba(220,250,255,.9)';cx.beginPath();cx.moveTo(z.x-7,fy-26);cx.lineTo(z.x+7,fy-26);cx.lineTo(z.x,fy);cx.closePath();cx.fill()}}
 else if(z.type==='pool'){const a=Math.min(1,z.t);glow('255,110,30',z.x,z.y,z.r*1.6,.5*a);cx.globalAlpha=a;cx.fillStyle='#8a1a08';cx.beginPath();cx.ellipse(z.x,z.y,z.r,z.r*.6,0,0,TAU);cx.fill();
  cx.fillStyle='#ff7a2c';cx.beginPath();cx.ellipse(z.x,z.y,z.r*.75,z.r*.42,0,0,TAU);cx.fill();cx.fillStyle='#ffd08a';cx.beginPath();cx.ellipse(z.x-z.r*.2,z.y-z.r*.1,z.r*.3,z.r*.15,0,0,TAU);cx.fill();cx.globalAlpha=1}
 else if(z.type==='rift'||z.type==='riftc'){const k=z.type==='rift'?1-z.t/z.warn:Math.max(0,z.t/.8),r=z.r*(z.type==='rift'?k:1)*(z.type==='riftc'?k:1);
  glow('190,90,255',z.x,z.y,r*2.2+6,.7);cx.save();cx.translate(z.x,z.y);cx.rotate(g.t*3);cx.strokeStyle='#e0a0ff';cx.lineWidth=3;cx.beginPath();cx.ellipse(0,0,r+2,(r+2)*.45,0,0,TAU*.85);cx.stroke();cx.strokeStyle='#7ff';cx.lineWidth=2;cx.rotate(-g.t*5);cx.beginPath();cx.ellipse(0,0,r*.6+1,r*.3+1,0,0,TAU*.7);cx.stroke();cx.restore()}
}
function render(rdt){
 const g=G;if(!g)return;buildBG();
 cx.setTransform(DPR*SC,0,0,DPR*SC,0,0);cx.lineJoin='round';
 cx.drawImage(BG,0,0,W,H);
 cx.save();
 if(g.trauma>0){const s=g.trauma*g.trauma*12;cx.translate(rand(-s,s),rand(-s,s))}
 for(const z of g.zones)if(z.type==='pool')drawZone(z);
 if(g.drag){const y0=deployMinY(),y1=g.pb.y-30;cx.fillStyle=g.drag.ok?'rgba(100,200,255,.12)':'rgba(255,80,100,.1)';cx.fillRect(10,y0,W-20,y1-y0);
  cx.setLineDash([8,8]);cx.strokeStyle=g.drag.ok?'rgba(150,220,255,.7)':'rgba(255,120,140,.6)';cx.lineWidth=2;cx.strokeRect(10,y0,W-20,y1-y0);cx.setLineDash([])}
 drawBase(g.eb);drawBase(g.pb);
 for(const z of g.zones)if(z.type!=='pool')drawZone(z);
 for(const u of g.units){if(u.dead)continue;const sc=1-Math.min(.5,u.z/90);cx.fillStyle='rgba(0,0,0,.3)';cx.beginPath();cx.ellipse(u.x,u.y+u.r*.95,u.r*.95*sc,u.r*.36*sc,0,0,TAU);cx.fill()}
 for(const o of g.orbs){const a=Math.min(1,o.life/1.2),bob=Math.sin(o.t*6)*2;cx.fillStyle='rgba(0,0,0,.25)';cx.beginPath();cx.ellipse(o.x,o.y+5,6,2.5,0,0,TAU);cx.fill();
  cx.globalCompositeOperation='lighter';glow('255,220,80',o.x,o.y-o.z-4+bob,18+Math.sin(o.t*8)*3,.8*a);cx.globalCompositeOperation='source-over';
  cx.globalAlpha=a;cx.fillStyle='#fff6c0';cx.beginPath();cx.arc(o.x,o.y-o.z-4+bob,5,0,TAU);cx.fill();cx.strokeStyle='#ffb000';cx.lineWidth=1.5;cx.stroke();cx.globalAlpha=1}
 const sorted=g.units.filter(u=>!u.dead).sort((a,b)=>(a.y+a.z*0)-(b.y+b.z*0));
 for(const u of sorted)if(!u.z)drawUnit(u);
 for(const b of g.beams){cx.globalCompositeOperation='lighter';cx.strokeStyle=`rgba(125,255,176,${b.life*2.5})`;cx.lineWidth=4;cx.beginPath();cx.moveTo(b.a.x,b.a.y);cx.lineTo(b.b.x,b.b.y);cx.stroke();cx.globalCompositeOperation='source-over'}
 for(const p of g.proj){const c=COL[p.side];
  if(p.type==='orb'){cx.fillStyle='rgba(0,0,0,.25)';cx.beginPath();cx.ellipse(p.x,p.y+3,5,2,0,0,TAU);cx.fill();glow(p.side?'255,120,200':'170,140,255',p.x,p.y-p.z,14,.9);cx.fillStyle='#fff';cx.beginPath();cx.arc(p.x,p.y-p.z,3.5,0,TAU);cx.fill()}
  else if(p.bolt){glow(c.glow,p.x,p.y,10,.9);cx.fillStyle='#fff';cx.beginPath();cx.arc(p.x,p.y,3,0,TAU);cx.fill()}
  else{const co=Math.cos(p.ang),si=Math.sin(p.ang);cx.strokeStyle=c.l;cx.lineWidth=2;cx.beginPath();cx.moveTo(p.x-co*11,p.y-si*11);cx.lineTo(p.x,p.y);cx.stroke();cx.fillStyle='#fff';cx.beginPath();cx.moveTo(p.x+co*4,p.y+si*4);cx.lineTo(p.x-co*2-si*3,p.y-si*2+co*3);cx.lineTo(p.x-co*2+si*3,p.y-si*2-co*3);cx.closePath();cx.fill()}}
 for(const u of sorted)if(u.z)drawUnit(u);
 for(const s of g.slashes){cx.strokeStyle=s.col;cx.globalAlpha=s.life/.14;cx.lineWidth=3;cx.beginPath();cx.arc(s.x,s.y,s.r,s.a-1,s.a+1);cx.stroke();cx.globalAlpha=1}
 for(const r of g.rings){const k=1-r.life/r.t;cx.strokeStyle=r.col;cx.globalAlpha=Math.max(0,r.life/r.t);cx.lineWidth=r.w*(1-k*.5);cx.beginPath();cx.arc(r.x,r.y,r.r0+(r.max-r.r0)*(1-Math.pow(1-k,3)),0,TAU);cx.stroke();cx.globalAlpha=1}
 for(const p of g.parts){if(p.add)continue;drawPart(p)}
 cx.globalCompositeOperation='lighter';for(const p of g.parts)if(p.add)drawPart(p);cx.globalCompositeOperation='source-over';cx.globalAlpha=1;
 cx.textAlign='center';cx.textBaseline='middle';
 for(const t of g.texts){const k=t.life/t.max,pop=k>.8?1+(k-.8)*2.5:1;cx.globalAlpha=Math.min(1,k*2.2);cx.font=`900 ${Math.round(t.sz*pop)}px Nunito,sans-serif`;cx.lineWidth=3;cx.strokeStyle='rgba(0,0,0,.75)';cx.strokeText(t.t,t.x,t.y);cx.fillStyle=t.col;cx.fillText(t.t,t.x,t.y)}
 cx.globalAlpha=1;
 drawAmb();
 cx.restore();
 if(g.storm>0){const a=Math.min(1,g.storm)*.22;cx.fillStyle=`rgba(230,160,80,${a})`;cx.fillRect(0,0,W,H);cx.strokeStyle='rgba(255,225,170,.35)';cx.lineWidth=1.2;for(let i=0;i<26;i++){const yy=Math.random()*H,xx=Math.random()*W;cx.beginPath();cx.moveTo(xx,yy);cx.lineTo(xx+30,yy+2);cx.stroke()}}
 if(g.frz>0){cx.fillStyle=`rgba(220,245,255,${g.frz*.7})`;cx.fillRect(0,0,W,H)}
 if(g.flashR>0){cx.fillStyle=`rgba(255,110,60,${g.flashR*.4})`;cx.fillRect(0,0,W,H)}
 if(g.fever>0){const a=.25+.15*Math.sin(g.t*10);let gr=cx.createLinearGradient(0,0,26,0);gr.addColorStop(0,`rgba(255,210,63,${a})`);gr.addColorStop(1,'rgba(255,210,63,0)');cx.fillStyle=gr;cx.fillRect(0,0,26,H);
  gr=cx.createLinearGradient(W,0,W-26,0);gr.addColorStop(0,`rgba(255,210,63,${a})`);gr.addColorStop(1,'rgba(255,210,63,0)');cx.fillStyle=gr;cx.fillRect(W-26,0,26,H)}
 const pr=g.pb.hp/g.pb.max;if(pr<.3&&!g.over){const a=(.3-pr)*1.3*(.6+.4*Math.sin(g.t*6));const gr=cx.createRadialGradient(W/2,H/2,H*.3,W/2,H/2,H*.75);gr.addColorStop(0,'rgba(255,0,40,0)');gr.addColorStop(1,`rgba(255,0,40,${a})`);cx.fillStyle=gr;cx.fillRect(0,0,W,H)}
 if(g.bossGroup){const hp=g.bossGroup.reduce((a,b)=>a+(b.dead?0:Math.max(0,b.hp)),0),r=clamp(hp/g.bossMax,0,1),bw=230,bx=(W-bw)/2,by=118;
  cx.fillStyle='rgba(0,0,0,.55)';cx.beginPath();cx.roundRect?cx.roundRect(bx-4,by-18,bw+8,30,8):cx.rect(bx-4,by-18,bw+8,30);cx.fill();
  cx.fillStyle='#3a0a24';cx.fillRect(bx,by,bw,8);cx.fillStyle='#e0409a';cx.fillRect(bx,by,bw*r,8);
  cx.font="13px 'Lilita One',sans-serif";cx.fillStyle='#ffd0e4';cx.textAlign='center';cx.fillText(g.bossName,W/2,by-8)}
 if(g.combo>=3&&g.comboShow>0){const k=Math.min(1,g.comboShow/1.3),pop=1+Math.max(0,g.comboShow-1.1)*2;cx.globalAlpha=Math.min(1,k*2);cx.textAlign='center';
  cx.font=`${Math.round(30*pop)}px 'Lilita One',sans-serif`;cx.lineWidth=5;cx.strokeStyle='rgba(60,20,0,.8)';cx.strokeText('×'+g.combo,W/2,H*.3);cx.fillStyle=g.combo>=10?'#ff8a4a':'#ffd23f';cx.fillText('×'+g.combo,W/2,H*.3);
  cx.font="13px 'Lilita One',sans-serif";cx.lineWidth=3;cx.strokeText('COMBO',W/2,H*.3+22);cx.fillStyle='#fff';cx.fillText('COMBO',W/2,H*.3+22);cx.globalAlpha=1}
 if(g.drag){const d=UNITS[g.drag.k],s=sprite(g.drag.k,0,d.r,0);cx.globalAlpha=.75;cx.drawImage(s.c,g.drag.x-s.w/2,g.drag.y-s.w/2,s.w,s.w);
  if(d.range){cx.strokeStyle='rgba(150,220,255,.35)';cx.setLineDash([4,6]);cx.beginPath();cx.arc(g.drag.x,g.drag.y,d.range,0,TAU);cx.stroke();cx.setLineDash([])}cx.globalAlpha=1}
}
let lastTS=0;
function frame(ts){
 requestAnimationFrame(frame);
 const rdt=Math.min(.05,(ts-lastTS)/1000||0);lastTS=ts;
 if(!G)return;
 if(!G.paused){
  if(G.hitstop>0)G.hitstop-=rdt;
  else{let dt=rdt;if(G.slowT>0){G.slowT-=rdt;dt*=.3}for(let i=0;i<G.speed;i++)update(dt)}
  G.trauma=Math.max(0,G.trauma-rdt*1.6);
 }
 render(rdt);
 if(UIhud)UIhud();
}
let UIhud=null;
requestAnimationFrame(frame);
