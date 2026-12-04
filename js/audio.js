'use strict';
/* =========================================================
   AUDIO — bruitages synthétisés et musique adaptative
   ========================================================= */
const AU=(()=>{
 let ctx=null,comp,master,sfx,mus,nbuf,voices=0;const last={};
 const st={sfx:true,music:true};
 function init(){
  if(ctx){if(ctx.state==='suspended')ctx.resume().catch(()=>{});return}
  try{ctx=new(window.AudioContext||window.webkitAudioContext)()}catch(e){ctx=null;return}
  comp=ctx.createDynamicsCompressor();comp.threshold.value=-18;comp.knee.value=10;comp.ratio.value=5;comp.attack.value=.003;comp.release.value=.18;
  master=ctx.createGain();master.gain.value=.9;comp.connect(master);master.connect(ctx.destination);
  sfx=ctx.createGain();sfx.gain.value=st.sfx?1:0;sfx.connect(comp);
  mus=ctx.createGain();mus.gain.value=st.music?.34:0;mus.connect(comp);
  const len=ctx.sampleRate;nbuf=ctx.createBuffer(1,len,ctx.sampleRate);const d=nbuf.getChannelData(0);
  for(let i=0;i<len;i++)d[i]=Math.random()*2-1;
  if(ctx.state==='suspended')ctx.resume().catch(()=>{});
  Music.wake();
 }
 const now=()=>ctx.currentTime;
 function env(g,t,a,d,v){g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(Math.max(.0002,v),t+a);g.gain.exponentialRampToValueAtTime(.0001,t+a+d)}
 function tone(o){
  if(!ctx)return;const a=o.a||.005,d=o.d||.1,t=now()+(o.t||0),bus=o.bus||sfx;
  const osc=ctx.createOscillator(),g=ctx.createGain();osc.type=o.type||'sine';
  osc.frequency.setValueAtTime(o.f,t);if(o.f2)osc.frequency.exponentialRampToValueAtTime(Math.max(20,o.f2),t+a+d);
  if(o.det)osc.detune.value=o.det;
  env(g,t,a,d,o.v||.1);osc.connect(g);
  if(o.filt){const f=ctx.createBiquadFilter();f.type='lowpass';f.frequency.value=o.filt;f.Q.value=o.q||.7;g.connect(f);f.connect(bus)}else g.connect(bus);
  osc.start(t);osc.stop(t+a+d+.05);
  if(bus===sfx){voices++;osc.onended=()=>{voices--}}
 }
 function noise(o){
  if(!ctx)return;const a=o.a||.005,d=o.d||.1,t=now()+(o.t||0),bus=o.bus||sfx;
  const s=ctx.createBufferSource();s.buffer=nbuf;s.loop=true;
  const f=ctx.createBiquadFilter();f.type=o.type||'lowpass';f.frequency.setValueAtTime(o.f||1000,t);
  if(o.f2)f.frequency.exponentialRampToValueAtTime(o.f2,t+a+d);f.Q.value=o.q||1;
  const g=ctx.createGain();env(g,t,a,d,o.v||.1);s.connect(f);f.connect(g);g.connect(bus);
  s.start(t,Math.random()*.5);s.stop(t+a+d+.05);
  if(bus===sfx){voices++;s.onended=()=>{voices--}}
 }
 function ok(name,gap){if(!ctx||!st.sfx)return false;const t=performance.now();if(last[name]&&t-last[name]<gap)return false;if(voices>48)return false;last[name]=t;return true}
 const R=(a,b)=>a+Math.random()*(b-a);
 const UF={cercle:520,triangle:640,carre:300,hexa:700,losange:820,pentagone:560,croix:460,etoile:230};
 const P={
  click(){if(!ok('click',30))return;tone({f:720,f2:960,d:.05,v:.07,type:'triangle'})},
  back(){if(!ok('back',30))return;tone({f:620,f2:420,d:.06,v:.06,type:'triangle'})},
  buy(){if(!ok('buy',60))return;[660,880,1320].forEach((f,i)=>tone({f,t:i*.06,d:.12,v:.08,type:'square',filt:3000}))},
  err(){if(!ok('err',90))return;tone({f:150,d:.1,v:.1,type:'square',filt:900});tone({f:130,t:.08,d:.12,v:.08,type:'square',filt:900})},
  spawn(k){if(!ok('spawn',35))return;const b=UF[k]||500;noise({d:.07,v:.05,f:3500,type:'highpass'});tone({f:b,f2:b*1.7,d:.11,v:.08,type:'triangle'});tone({f:b/2,f2:b*.85,d:.09,v:.05,type:'square',filt:1300})},
  hit(heavy){if(!ok('hit',42))return;noise({d:heavy?.09:.05,v:heavy?.15:.09,f:R(900,1700),type:'bandpass',q:1.3});tone({f:heavy?150:R(190,250),f2:55,d:heavy?.14:.07,v:heavy?.2:.11})},
  crit(){if(!ok('crit',60))return;noise({d:.06,v:.12,f:3000,type:'bandpass',q:2});tone({f:1600,f2:2400,d:.08,v:.05,type:'square',filt:5000})},
  arrow(){if(!ok('arrow',55))return;tone({f:R(1100,1400),f2:480,d:.07,v:.04,type:'triangle'});noise({d:.035,v:.035,f:4500,type:'highpass'})},
  zap(){if(!ok('zap',70))return;tone({f:300,f2:1200,d:.15,v:.06,type:'sawtooth',filt:2400});tone({f:900,f2:300,t:.05,d:.12,v:.035})},
  bolt(){if(!ok('bolt',90))return;tone({f:1800,f2:700,d:.06,v:.035,type:'square',filt:4000})},
  boom(s){s=s||1;if(!ok('boom',55))return;noise({d:.32*s,v:.3*Math.min(1.3,s),f:2600,f2:70});tone({f:115,f2:32,d:.42*s,v:.38*Math.min(1.2,s)});noise({d:.05,v:.13,f:5000,type:'highpass'})},
  death(sz){sz=sz||1;if(!ok('death',32))return;tone({f:R(520,720)/sz,f2:90,d:.1,v:.07,type:'square',filt:2600});noise({d:.08,v:.06,f:2600,f2:600,type:'bandpass'})},
  shatter(){if(!ok('shatter',70))return;for(let i=0;i<4;i++)tone({f:R(2000,4200),t:i*.025,d:.08,v:.028});noise({d:.12,v:.07,f:6000,type:'highpass'})},
  heal(){if(!ok('heal',160))return;[880,1109,1319].forEach((f,i)=>tone({f,t:i*.05,d:.14,v:.035}))},
  coin(){if(!ok('coin',50))return;tone({f:988,d:.06,v:.045,type:'square',filt:4000});tone({f:1319,t:.06,d:.12,v:.045,type:'square',filt:4000})},
  orb(){if(!ok('orb',40))return;tone({f:660,f2:1320,d:.14,v:.09});tone({f:1320,f2:2640,t:.06,d:.12,v:.05,type:'triangle'})},
  combo(n){if(!ok('combo',40))return;const f=440*Math.pow(2,Math.min(n,18)/12);tone({f,d:.09,v:.06,type:'square',filt:3500});tone({f:f*1.5,t:.05,d:.1,v:.045,type:'triangle'})},
  fever(){if(!ctx||!st.sfx)return;[523,659,784,1047,1319].forEach((f,i)=>tone({f,t:i*.06,d:.2,v:.08,type:'square',filt:4200}));noise({d:.6,v:.1,f:300,f2:6000,type:'bandpass',q:2})},
  onde(){if(!ctx||!st.sfx)return;last.boom=0;P.boom(1.5);tone({f:90,f2:900,d:.6,v:.12,type:'sawtooth',filt:1800})},
  gel(){if(!ok('gel',100))return;for(let i=0;i<10;i++)tone({f:R(1500,3600),t:i*.03,d:.4,v:.028});noise({d:.8,v:.12,f:8000,f2:2000,type:'highpass'})},
  rage(){if(!ok('rage',100))return;tone({f:110,f2:440,d:.5,v:.13,type:'sawtooth',filt:1500});tone({f:116,f2:466,d:.5,v:.1,type:'sawtooth',filt:1500});noise({d:.4,v:.1,f:200,f2:2200,type:'bandpass'})},
  wave(){if(!ok('wave',400))return;for(let i=0;i<3;i++){tone({f:620,t:i*.24,d:.11,v:.06,type:'square',filt:2000});tone({f:460,t:i*.24+.12,d:.11,v:.06,type:'square',filt:2000})}},
  roar(){if(!ok('roar',600))return;tone({f:70,f2:44,a:.05,d:1.3,v:.3,type:'sawtooth',filt:700});tone({f:73,f2:46,a:.05,d:1.3,v:.24,type:'sawtooth',filt:900});noise({a:.1,d:1.2,v:.14,f:300,f2:1300,type:'bandpass',q:.8})},
  baseHit(){if(!ok('base',100))return;tone({f:82,f2:40,d:.2,v:.24});noise({d:.15,v:.11,f:900,f2:200})},
  leap(){if(!ok('leap',60))return;noise({d:.25,v:.08,f:400,f2:2800,type:'bandpass',q:2})},
  warn(){if(!ok('warn',250))return;tone({f:1000,d:.06,v:.045,type:'square',filt:3000});tone({f:1000,t:.15,d:.06,v:.045,type:'square',filt:3000})},
  ice(){if(!ok('ice',80))return;noise({d:.18,v:.15,f:5000,type:'highpass'});for(let i=0;i<3;i++)tone({f:R(2200,3800),t:i*.03,d:.2,v:.03});tone({f:200,f2:60,d:.15,v:.15})},
  lava(){if(!ok('lava',80))return;noise({a:.02,d:.5,v:.2,f:500,f2:120});tone({f:60,f2:35,d:.5,v:.18})},
  storm(){if(!ok('storm',900))return;noise({a:.6,d:4,v:.07,f:500,f2:1600,type:'bandpass',q:.6})},
  rift(){if(!ok('rift',300))return;tone({f:200,f2:800,d:.5,v:.07,type:'sawtooth',filt:2000});tone({f:207,f2:830,d:.5,v:.05,type:'square',filt:1500})},
  star(i){if(!ctx||!st.sfx)return;const f=[784,988,1319][i]||1319;tone({f,d:.25,v:.09,type:'square',filt:5000});tone({f:f*2,t:.03,d:.2,v:.04})},
  win(){if(!ctx||!st.sfx)return;[523,659,784,1047].forEach((f,i)=>{tone({f,t:i*.12,d:.22,v:.08,type:'square',filt:3500});tone({f:f/2,t:i*.12,d:.22,v:.05,type:'triangle'})});[1047,1319,1568].forEach(f=>tone({f,t:.5,d:.9,v:.05,type:'triangle'}))},
  lose(){if(!ctx||!st.sfx)return;[392,349,311,262].forEach((f,i)=>tone({f,t:i*.22,d:.3,v:.08,type:'sawtooth',filt:1400}))},
  chest(){if(!ctx||!st.sfx)return;noise({d:.3,v:.1,f:300,f2:5000,type:'bandpass'});[784,988,1175,1568].forEach((f,i)=>tone({f,t:.15+i*.07,d:.3,v:.065,type:'triangle'}))},
  rank(){if(!ctx||!st.sfx)return;[523,784,1047,1568].forEach((f,i)=>tone({f,t:i*.1,d:.35,v:.075,type:'square',filt:4000}))},
  tick(){if(!ok('tick',60))return;tone({f:1800,d:.03,v:.03,type:'square',filt:5000})},
  whoosh(){if(!ok('whoosh',80))return;noise({d:.18,v:.06,f:600,f2:3000,type:'bandpass',q:1.5})}
 };
 return {init,P,st,tone,noise,
  set(k,v){st[k]=!!v;if(!ctx)return;if(k==='sfx')sfx.gain.value=v?1:0;if(k==='music')mus.gain.setTargetAtTime(v?.34:0,ctx.currentTime,.1)},
  get ctx(){return ctx},get mus(){return mus}};
})();

const Music=(()=>{
 const SCL={major:[0,2,4,5,7,9,11],minor:[0,2,3,5,7,8,10],dorian:[0,2,3,5,7,9,10],hmin:[0,2,3,5,7,8,11],pmin:[0,3,5,7,10]};
 const MENU={root:60,sc:'major',bpm:92,prog:[0,5,3,4],lead:'triangle',bass:'triangle',calm:1};
 let cur=null,inten=0,step=0,nextT=0,timer=null,mel=null;
 const midi=m=>440*Math.pow(2,(m-69)/12);
 function note(th,deg,oct){const s=SCL[th.sc],n=s.length,o=Math.floor(deg/n),i=((deg%n)+n)%n;return th.root+s[i]+12*(o+oct)}
 function genMel(th){const r=rng(th.root*97+th.bpm*13);const m=[];for(let b=0;b<4;b++){const ch=th.prog[b],bar=[];
  for(let s=0;s<16;s++){if((s%2===1&&r()<.65)||r()<.22){bar.push(null);continue}bar.push(ch+[0,2,4,7][Math.floor(r()*4)]+(r()<.2?1:0))}m.push(bar)}return m}
 function play(th,i){const ch=cur!==th;if(!ch&&inten===i)return;cur=th;inten=i;if(ch){mel=genMel(th);step=0}wake()}
 function wake(){if(timer||!AU.ctx||!cur)return;nextT=AU.ctx.currentTime+.1;timer=setInterval(sched,25)}
 function sched(){const c=AU.ctx;if(!c||!cur)return;if(!AU.st.music||c.state!=='running'){nextT=c.currentTime+.1;return}
  const spb=60/(cur.bpm+(inten>=2?8:0))/4;if(nextT<c.currentTime-.25)nextT=c.currentTime+.05;
  while(nextT<c.currentTime+.16){stepPlay(cur,step,nextT-c.currentTime,spb);step=(step+1)%64;nextT+=spb}}
 function stepPlay(th,st,t,spb){
  const bar=Math.floor(st/16),s=st%16,ch=th.prog[bar],bus=AU.mus;
  if(s===0)[0,2,4].forEach(i=>AU.tone({f:midi(note(th,ch+i,0)),t,a:.25,d:spb*16-.2,v:th.calm?.03:.02,bus}));
  if(inten>=1){if(s%4===0||(inten>=2&&s%4===2))AU.tone({f:midi(note(th,ch,-2)),t,d:spb*1.6,v:.085,type:th.bass,filt:inten>=2?1500:950,bus})}
  else if(s%8===0)AU.tone({f:midi(note(th,ch,-2)),t,a:.02,d:spb*6,v:.05,type:'triangle',bus});
  if(inten>=1||s%2===0)AU.tone({f:midi(note(th,ch+[0,2,4,7][s%4],1)),t,d:spb*.9,v:th.calm?.022:.026,type:th.lead==='sawtooth'?'square':'triangle',filt:2600,bus});
  const m=mel[bar][s];if(m!=null&&(inten>=2||(th.calm&&s%4===0)))AU.tone({f:midi(note(th,m,1)),t,d:spb*1.8,v:th.calm?.025:.04,type:th.lead,filt:3200,bus});
  if(inten>=1){
   if(s%4===0)AU.tone({f:150,f2:40,t,d:.18,v:.2,bus});
   if(s%8===4){AU.noise({t,d:.12,v:inten>=2?.08:.055,f:1800,type:'bandpass',q:.8,bus});AU.tone({f:220,f2:120,t,d:.08,v:.045,bus})}
   if(s%2===0||inten>=2)AU.noise({t,d:.03,v:s%4===2?.032:.018,f:8000,type:'highpass',bus});
  }
 }
 return {play,wake,MENU,get inten(){return inten}};
})();
