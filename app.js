/* © 2026 Huba Rahman. All rights reserved. Do not copy, reuse or sell. */
(()=>{
const $=s=>document.querySelector(s),clamp=(v,a,b)=>v<a?a:v>b?b:v,lerp=(a,b,t)=>a+(b-a)*t;
const cv=$('#cv'),ctx=cv.getContext('2d'),vid=$('#vid');
let W=0,H=0,DPR=1;
function resize(){DPR=Math.min(2,devicePixelRatio||1);W=innerWidth;H=innerHeight;cv.width=Math.round(W*DPR);cv.height=Math.round(H*DPR);}
addEventListener('resize',resize);resize();

// ---------- sound ----------
let AC=null,master=null,muted=false;
function audio(){
  if(!AC){try{AC=new(window.AudioContext||window.webkitAudioContext)();master=AC.createGain();master.gain.value=.8;const c=AC.createDynamicsCompressor();master.connect(c);c.connect(AC.destination);}catch(e){return null;}}
  if(AC.state==='suspended')AC.resume();return AC;
}
$('#snd').onclick=()=>{muted=!muted;if(master)master.gain.value=muted?0:.8;$('#sndw').style.opacity=muted?0:1;audio();};
// a plucked string: Karplus-Strong, a burst of noise that rings down like a real string
const KS={};
function ksBuf(f){
  const k=Math.round(f*10);if(KS[k])return KS[k];
  const sr=AC.sampleRate,N=Math.max(2,Math.round(sr/f)),len=Math.floor(sr*2.4),b=AC.createBuffer(1,len,sr),d=b.getChannelData(0),ring=new Float32Array(N);
  let prev=0;for(let i=0;i<N;i++){const n=Math.random()*2-1;prev=prev*.5+n*.5;ring[i]=prev;}
  let p=0;for(let i=0;i<len;i++){const n=(p+1)%N,v=ring[p];d[i]=v;ring[p]=(v+ring[n])*.5*.9972;p=n;}
  return KS[k]=b;
}
function pluck(f,vol,delay){
  if(!audio()||muted)return;
  const s=AC.createBufferSource();s.buffer=ksBuf(f);const g=AC.createGain(),lp=AC.createBiquadFilter();
  g.gain.value=vol;lp.type='lowpass';lp.frequency.value=3400;s.connect(lp);lp.connect(g);g.connect(master);s.start(AC.currentTime+(delay||0));
}

// ---------- camera + hand tracking ----------
const MP_VER='0.4.1675469240',CDNS=['https://cdn.jsdelivr.net/npm/@mediapipe/hands@'+MP_VER+'/','https://unpkg.com/@mediapipe/hands@'+MP_VER+'/'];
let camOn=false,camTried=false,model=null,busy=false,raw=[];
const status=(t,c)=>{$('#stxt').textContent=t;$('#status').className='pill status'+(c?' '+c:'');};
let toastT=0;function toast(t,s,ms=4200){const e=$('#toast');e.innerHTML=t+(s?'<small>'+s+'</small>':'');e.classList.add('on');clearTimeout(toastT);toastT=setTimeout(()=>e.classList.remove('on'),ms);}
function loadScript(src){return new Promise((ok,no)=>{const s=document.createElement('script');s.src=src;s.crossOrigin='anonymous';s.onload=ok;s.onerror=()=>{s.remove();no();};document.head.appendChild(s);});}
async function startCamera(){
  if(camTried)return;camTried=true;
  try{status('Asking for camera');const st=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:1280},height:{ideal:720}},audio:false});vid.srcObject=st;await vid.play();camOn=true;}
  catch(e){status('No camera · use the mouse','err');toast('No camera','You can still play with the mouse.');return;}
  status('Loading hand tracking');
  for(const b of CDNS){
    try{if(typeof Hands==='undefined')await loadScript(b+'hands.js');
      const h=new Hands({locateFile:f=>b+f});h.setOptions({maxNumHands:2,modelComplexity:1,minDetectionConfidence:.6,minTrackingConfidence:.5});
      h.onResults(r=>{raw=r.multiHandLandmarks||[];});await h.initialize();model=h;break;}catch(e){}
  }
  if(!model){status('Hand tracking blocked · use the mouse','err');return;}
  status('Show your hands','ok');
  (async function pump(){if(model&&vid.readyState>=2&&!busy){busy=true;try{await model.send({image:vid});}catch(e){}busy=false;}requestAnimationFrame(pump);})();
}
function camRect(){const vw=vid.videoWidth||1280,vh=vid.videoHeight||720,s=Math.max(W/vw,H/vh),dw=vw*s,dh=vh*s;return{ox:(W-dw)/2,oy:(H-dh)/2,dw,dh};}
function drawCam(filter){
  if(!camOn||vid.readyState<2)return;const m=camRect();ctx.save();if(filter)ctx.filter=filter;ctx.translate(m.ox+m.dw,m.oy);ctx.scale(-1,1);ctx.drawImage(vid,0,0,m.dw,m.dh);ctx.restore();
}
// hands, left to right on screen, with a smoothed position and speed (pixels per second)
const MS={x:W/2,y:H/2,down:false,on:false,lx:0,ly:0};
cv.addEventListener('pointermove',e=>{MS.x=e.clientX;MS.y=e.clientY;MS.on=true;});
cv.addEventListener('pointerdown',e=>{MS.x=e.clientX;MS.y=e.clientY;MS.down=true;MS.on=true;audio();});
addEventListener('pointerup',()=>{MS.down=false;});
let hands=[];const memo=[];
function readHands(dt){
  const m=camRect(),list=raw.map(lm=>{
    const pts=lm.map(p=>({x:m.ox+(1-p.x)*m.dw,y:m.oy+p.y*m.dh}));
    const c=[0,5,9,13,17].reduce((a,i)=>({x:a.x+pts[i].x/5,y:a.y+pts[i].y/5}),{x:0,y:0});
    return{x:c.x,y:c.y,pts};
  }).sort((a,b)=>a.x-b.x);
  if(!list.length&&!model){ // no camera: the mouse is one hand
    const px=MS.lx||MS.x,py=MS.ly||MS.y;list.push({x:MS.x,y:MS.y,pts:null,mouse:true,px,py});
  }
  list.forEach((h,i)=>{
    const M=memo[i]||(memo[i]={x:h.x,y:h.y,vx:0,vy:0});
    const nx=lerp(M.x,h.x,clamp(dt*20,.3,1)),ny=lerp(M.y,h.y,clamp(dt*20,.3,1)),k=clamp(dt*14,0,1);
    M.vx=lerp(M.vx,(nx-M.x)/Math.max(dt,.001),k);M.vy=lerp(M.vy,(ny-M.y)/Math.max(dt,.001),k);M.x=nx;M.y=ny;
    h.x=nx;h.y=ny;h.vx=M.vx;h.vy=M.vy;
  });
  memo.length=list.length;MS.lx=MS.x;MS.ly=MS.y;hands=list;
}
function drawHands(col,a){
  ctx.strokeStyle=col;ctx.fillStyle=col;ctx.globalAlpha=a;ctx.lineWidth=2;
  const B=[[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],[9,13],[13,14],[14,15],[15,16],[13,17],[17,18],[18,19],[19,20],[0,17]];
  hands.forEach(h=>{if(!h.pts)return;B.forEach(([i,j])=>{ctx.beginPath();ctx.moveTo(h.pts[i].x,h.pts[i].y);ctx.lineTo(h.pts[j].x,h.pts[j].y);ctx.stroke();});});
  ctx.globalAlpha=1;
}
function backdrop(c1,c2,dim){
  const g=ctx.createLinearGradient(0,0,0,H);g.addColorStop(0,c1);g.addColorStop(1,c2);ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
  drawCam(dim);
}

// ---------- air guitar ----------
const CHORDS=[['Em',[0,2,2,0,0,0]],['Am',[-1,0,2,2,1,0]],['C',[-1,3,2,0,1,0]],['G',[3,2,0,0,0,3]],['D',[-1,-1,0,2,3,2]]];
const OPEN=[82.41,110,146.83,196,246.94,329.63];
const GT={chord:0,amp:[0,0,0,0,0,0],cool:0,sparks:[],t:0,flash:0};
function strum(dir,power){
  const ch=CHORDS[GT.chord][1],order=dir>0?[0,1,2,3,4,5]:[5,4,3,2,1,0];let n=0;
  order.forEach(s=>{if(ch[s]<0)return;const f=OPEN[s]*Math.pow(2,ch[s]/12);pluck(f,.22+power*.3,n*.016);
    const sy=guitarY(s);setTimeout(()=>{GT.amp[s]=1;for(let i=0;i<5;i++)GT.sparks.push({x:gCol()+W*(.1+Math.random()*.7),y:sy,vx:(Math.random()-.5)*120,vy:dir*(60+Math.random()*180),l:1});},n*16);n++;});
  GT.flash=1;
}
const gCol=()=>clamp(W*.17,92,150),gBy=()=>H*.6/5;
function guitarY(s){return H*.34+s*(H*.36/5);}
const guitar={
  title:'Air Guitar',
  enter(){GT.amp=[0,0,0,0,0,0];GT.sparks=[];GT.prev={};GT.sc=[0,0,0,0,0,0];toast('Point and sweep','1. Point your index finger at a chord name down the left side to pick it. 2. Sweep your finger up or down across the strings to play. Mouse: click a chord, then drag across the strings.',8000);},
  exit(){},
  update(dt){
    GT.t+=dt;GT.flash=Math.max(0,GT.flash-dt*3);
    for(let s=0;s<6;s++)GT.sc[s]=Math.max(0,GT.sc[s]-dt);
    const seen={};
    hands.forEach((h,hi)=>{
      let tp;
      if(h.mouse){if(!MS.down)return;tp={x:MS.x,y:MS.y};}
      else{const P=h.pts;if(!(pkd(P[0],P[8])>pkd(P[0],P[6])*1.1))return;tp=P[8];}
      const pv=GT.prev[hi];seen[hi]=1;
      if(tp.x<gCol()){if(tp.y>H*.26)GT.chord=clamp(Math.floor((tp.y-H*.3)/gBy()),0,4);}
      else if(pv&&tp.x>gCol()+10&&tp.x<W*.96){
        const spd=Math.hypot(tp.x-pv.x,tp.y-pv.y)/Math.max(dt,.001),dir=tp.y>pv.y?1:-1,ch=CHORDS[GT.chord][1];
        for(let s=0;s<6;s++){const y=guitarY(s);if(((pv.y<y&&tp.y>=y)||(pv.y>y&&tp.y<=y))&&GT.sc[s]<=0&&ch[s]>=0){GT.sc[s]=.09;
          pluck(OPEN[s]*Math.pow(2,ch[s]/12),.22+clamp(spd/(H*3),0,1)*.3,0);GT.amp[s]=1;GT.flash=.6;
          for(let i=0;i<6;i++)GT.sparks.push({x:tp.x+(Math.random()-.5)*40,y,vx:(Math.random()-.5)*140,vy:dir*(40+Math.random()*160),l:1});}}
      }
      GT.prev[hi]={x:tp.x,y:tp.y};
    });
    Object.keys(GT.prev).forEach(k=>{if(!seen[k])delete GT.prev[k];});
    for(let i=0;i<6;i++)GT.amp[i]*=1-dt*2.2;
    GT.sparks.forEach(p=>{p.x+=p.vx*dt;p.y+=p.vy*dt;p.l-=dt*1.6;});GT.sparks=GT.sparks.filter(p=>p.l>0);
  },
  draw(){
    backdrop('#1c0f20','#2d1530','brightness(.42) saturate(.8) sepia(.35)');
    // chord buttons stacked down the left side
    const cw=gCol(),bh=gBy(),act=GT.chord;
    for(let i=0;i<5;i++){const on=i===act,y=H*.3+i*bh;ctx.fillStyle=on?'rgba(217,164,65,.3)':'rgba(30,17,34,.55)';ctx.strokeStyle=on?'#d9a441':'rgba(233,201,135,.25)';ctx.lineWidth=on?2:1;
      ctx.beginPath();ctx.roundRect(10,y+4,cw-14,bh-8,[18,6,18,6]);ctx.fill();ctx.stroke();
      ctx.fillStyle=on?'#fff3d2':'#b7a487';ctx.font='italic '+(on?32:26)+'px Georgia,serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(CHORDS[i][0],10+(cw-14)/2,y+bh/2);}
    // big chord name
    ctx.fillStyle='rgba(246,234,210,'+(.55+GT.flash*.45)+')';ctx.font='italic '+Math.round(clamp(H*.11,56,110))+'px Georgia,serif';ctx.textAlign='center';ctx.textBaseline='alphabetic';ctx.fillText(CHORDS[act][0],W/2,H*.24);
    // strings
    for(let s=0;s<6;s++){
      const y=guitarY(s),a=GT.amp[s]*(10-s),th=3.4-s*.4,x0=gCol()+W*.04,x1=W*.94;
      const sk=ctx.createLinearGradient(x0,0,x1,0);sk.addColorStop(0,'rgba(233,201,135,.15)');sk.addColorStop(.5,'rgba(255,240,200,.95)');sk.addColorStop(1,'rgba(233,201,135,.15)');
      ctx.strokeStyle=sk;ctx.lineWidth=th;ctx.lineCap='round';ctx.beginPath();
      for(let i=0;i<=40;i++){const u=i/40,x=lerp(x0,x1,u);const yy=y+Math.sin(u*Math.PI)*Math.sin(GT.t*60+s*2)*a;if(i)ctx.lineTo(x,yy);else ctx.moveTo(x,yy);}
      ctx.stroke();
      if(GT.amp[s]>.05){ctx.globalCompositeOperation='lighter';ctx.strokeStyle='rgba(217,164,65,'+GT.amp[s]*.5+')';ctx.lineWidth=th+7;ctx.beginPath();ctx.moveTo(x0,y);ctx.lineTo(x1,y);ctx.stroke();ctx.globalCompositeOperation='source-over';}
    }
    ctx.globalCompositeOperation='lighter';GT.sparks.forEach(p=>{ctx.fillStyle='rgba(255,205,110,'+p.l+')';ctx.beginPath();ctx.arc(p.x,p.y,2.4,0,7);ctx.fill();});ctx.globalCompositeOperation='source-over';
    drawHands('#f6ead2',.22);
    hands.forEach(h=>{const p=h.mouse?{x:h.x,y:h.y}:h.pts[8];ctx.fillStyle='#d9a441';ctx.beginPath();ctx.arc(p.x,p.y,10,0,7);ctx.fill();ctx.strokeStyle='#fff3d2';ctx.lineWidth=2.5;ctx.stroke();});
    ctx.fillStyle='rgba(183,164,135,.9)';ctx.font='italic 15px Fraunces,Georgia,serif';ctx.textAlign='center';ctx.fillText('Touch a chord, then sweep the strings',W/2,H*.31-24);
  }
};

// ---------- invisible violin ----------
const SCALE=[0,2,4,5,7,9,11],NAMES=['D','E','F#','G','A','B','C#'];
const VN=[];for(let i=0;i<15;i++){const oct=Math.floor(i/7),d=i%7;VN.push({f:146.83*Math.pow(2,(SCALE[d]+oct*12)/12),n:NAMES[d]+(3+oct)});}
const VI={idx:0,gain:0,osc:null,t:0,parts:[],bowX:W/2,bow:0};
function violinStart(){
  if(!audio()||VI.osc)return;
  const a=AC.createOscillator(),b=AC.createOscillator(),lfo=AC.createOscillator(),lg=AC.createGain(),g=AC.createGain(),f=AC.createBiquadFilter(),f2=AC.createBiquadFilter();
  a.type=b.type='sawtooth';b.detune.value=7;lfo.frequency.value=5.4;lg.gain.value=9;lfo.connect(lg);lg.connect(a.detune);lg.connect(b.detune);
  f.type='lowpass';f.frequency.value=1800;f.Q.value=.8;f2.type='peaking';f2.frequency.value=2300;f2.gain.value=5;g.gain.value=0;
  a.connect(f);b.connect(f);f.connect(f2);f2.connect(g);g.connect(master);a.start();b.start();lfo.start();
  VI.osc={a,b,lfo,g,f};
}
function violinStop(){if(!VI.osc)return;const o=VI.osc;o.g.gain.setTargetAtTime(0,AC.currentTime,.05);setTimeout(()=>{try{o.a.stop();o.b.stop();o.lfo.stop();}catch(e){}},300);VI.osc=null;}
const violin={
  title:'Invisible Violin',
  enter(){violinStart();VI.gain=0;VI.parts=[];toast('Hold the violin up','One hand slides up and down for the note. Sweep the other side to side like a bow. Mouse: up and down for pitch, side to side to bow.',6500);},
  exit(){violinStop();},
  update(dt){
    VI.t+=dt;if(!VI.osc)violinStart();
    let pitch=hands[0],bow=hands[hands.length-1];
    if(!hands.length){VI.bow=lerp(VI.bow,0,clamp(dt*8,0,1));}
    else{
      VI.idx=clamp(Math.round((1-clamp((pitch.y-H*.15)/(H*.7),0,1))*(VN.length-1)),0,VN.length-1);
      VI.bow=lerp(VI.bow,Math.abs(bow.vx),clamp(dt*10,0,1));VI.bowX=bow.x;
    }
    const sp=clamp(VI.bow/(W*1.6),0,1),target=Math.pow(sp,.8)*.32;
    if(VI.osc&&AC){const t=AC.currentTime,f=VN[VI.idx].f;VI.osc.a.frequency.setTargetAtTime(f,t,.035);VI.osc.b.frequency.setTargetAtTime(f,t,.035);
      VI.osc.g.gain.setTargetAtTime(muted?0:target,t,.06);VI.osc.f.frequency.setTargetAtTime(900+sp*3200,t,.08);}
    VI.gain=lerp(VI.gain,target/.32,clamp(dt*10,0,1));
    if(VI.gain>.15&&hands.length&&Math.random()<VI.gain)VI.parts.push({x:VI.bowX,y:H*.52+(Math.random()-.5)*20,vx:(Math.random()-.5)*60,vy:-20-Math.random()*90,l:1});
    VI.parts.forEach(p=>{p.x+=p.vx*dt;p.y+=p.vy*dt;p.l-=dt*1.3;});VI.parts=VI.parts.filter(p=>p.l>0);
  },
  draw(){
    backdrop('#170c1d','#341a30','brightness(.4) saturate(.8) sepia(.35)');
    const n=VN.length,top=H*.15,hgt=H*.7;
    // pitch ladder on the left
    for(let i=0;i<n;i++){const y=top+hgt*(1-i/(n-1)),on=i===VI.idx;
      ctx.strokeStyle=on?'#d9a441':'rgba(233,201,135,.22)';ctx.lineWidth=on?3:1.4;ctx.beginPath();ctx.moveTo(18,y);ctx.lineTo(on?64:44,y);ctx.stroke();
      if(on){ctx.fillStyle='#fff3d2';ctx.font='italic 22px Georgia,serif';ctx.textAlign='left';ctx.textBaseline='middle';ctx.fillText(VN[i].n,72,y);}}
    ctx.fillStyle='rgba(246,234,210,'+(.35+VI.gain*.6)+')';ctx.font='italic '+Math.round(clamp(H*.13,64,130))+'px Georgia,serif';ctx.textAlign='center';ctx.textBaseline='alphabetic';ctx.fillText(VN[VI.idx].n.replace(/\d/,''),W/2,H*.3);
    // the string
    const y=H*.52,amp=VI.gain*14,x0=W*.12,x1=W*.88,sk=ctx.createLinearGradient(x0,0,x1,0);sk.addColorStop(0,'rgba(233,201,135,.15)');sk.addColorStop(.5,'rgba(255,240,200,.95)');sk.addColorStop(1,'rgba(233,201,135,.15)');
    ctx.strokeStyle=sk;ctx.lineWidth=3;ctx.lineCap='round';ctx.beginPath();
    for(let i=0;i<=50;i++){const u=i/50,x=lerp(x0,x1,u),yy=y+Math.sin(u*Math.PI)*Math.sin(VI.t*70)*amp;if(i)ctx.lineTo(x,yy);else ctx.moveTo(x,yy);}ctx.stroke();
    if(VI.gain>.05){ctx.globalCompositeOperation='lighter';ctx.strokeStyle='rgba(217,164,65,'+VI.gain*.45+')';ctx.lineWidth=12;ctx.beginPath();ctx.moveTo(x0,y);ctx.lineTo(x1,y);ctx.stroke();const gx=VI.bowX,gr=50+VI.gain*130,gg=ctx.createRadialGradient(gx,y,0,gx,y,gr);gg.addColorStop(0,'rgba(255,225,160,'+VI.gain*.55+')');gg.addColorStop(1,'rgba(217,164,65,0)');ctx.fillStyle=gg;ctx.fillRect(gx-gr,y-gr,gr*2,gr*2);
      for(let k=0;k<3;k++){const ph=(VI.t*1.4+k/3)%1;ctx.strokeStyle='rgba(255,225,160,'+(1-ph)*VI.gain*.5+')';ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(gx,y,30+ph*220,8+ph*46,0,0,7);ctx.stroke();}
      ctx.globalCompositeOperation='source-over';}
    // the bow
    if(hands.length){const bx=VI.bowX;ctx.save();ctx.translate(bx,y);ctx.rotate(-.22);ctx.lineCap='round';
      ctx.strokeStyle='#7a4b2a';ctx.lineWidth=8;ctx.beginPath();ctx.moveTo(-W*.22,0);ctx.lineTo(W*.22,0);ctx.stroke();
      ctx.strokeStyle='#f6ead2';ctx.lineWidth=2.4;ctx.setLineDash([3,4]);ctx.beginPath();ctx.moveTo(-W*.22,5);ctx.lineTo(W*.22,5);ctx.stroke();ctx.setLineDash([]);
      ctx.fillStyle='#d9a441';ctx.fillRect(-W*.22-10,-7,14,14);ctx.restore();}
    ctx.globalCompositeOperation='lighter';VI.parts.forEach(p=>{ctx.fillStyle='rgba(255,215,140,'+p.l*.8+')';ctx.beginPath();ctx.arc(p.x,p.y,1.5+p.l*2.5,0,7);ctx.fill();});ctx.globalCompositeOperation='source-over';
    drawHands('#f6ead2',.22);
    hands.forEach((h,i)=>{ctx.strokeStyle=(hands.length>1&&i===0)||hands.length===1?'#d9a441':'#e88a56';ctx.lineWidth=2.4;ctx.beginPath();ctx.arc(h.x,h.y,22,0,7);ctx.stroke();});
  }
};

// ---------- flow ----------

// ---------- air piano ----------
const PN={voice:0,keys:[],tipKey:{},voices:{},parts:[],glow:[],pc:{},W:0,flash:0};
const VOICES=['Grand','Glass','Pluck','Synth'];
const NOTE_NAMES=['C','D','E','F','G','A','B'];
const WHITE_OFF=[0,2,4,5,7,9,11],BLACK_AFTER=[0,1,3,4,5];
const pkHue=i=>24+(i*7)%34;
function pnLayout(){
  const nW=W<620?10:14,kw=W/nW,top=H*(W<620?.5:.6),kh=H-top-Math.min(14,H*.02);
  PN.keys=[];
  for(let i=0;i<nW;i++){const o=Math.floor(i/7),n=i%7;PN.keys.push({w:true,x:i*kw,y:top,kw:kw-2,kh,semi:o*12+WHITE_OFF[n],label:NOTE_NAMES[n]+(4+o),i});}
  for(let i=0;i<nW-1;i++){const n=i%7;if(!BLACK_AFTER.includes(n))continue;const o=Math.floor(i/7);PN.keys.push({w:false,x:(i+1)*kw-kw*.3,y:top,kw:kw*.6,kh:kh*.62,semi:o*12+WHITE_OFF[n]+1,i:nW+i});}
  PN.keys.forEach(k=>{k.freq=261.63*Math.pow(2,k.semi/12);k.lit=0;k.n=0;});
}
function keyAt(x,y){
  let hit=null;
  for(const k of PN.keys){if(!k.w&&x>=k.x&&x<=k.x+k.kw&&y>=k.y&&y<=k.y+k.kh)return k;}
  for(const k of PN.keys){if(k.w&&x>=k.x&&x<=k.x+k.kw+2&&y>=k.y&&y<=k.y+k.kh)hit=k;}
  return hit;
}
function noteOn(k){
  if(muted||!audio())return null;
  const t=AC.currentTime,f=k.freq,v=PN.voice,g=AC.createGain(),outs=[],mk=(type,fr,vol)=>{const o=AC.createOscillator(),gg=AC.createGain();o.type=type;o.frequency.value=fr;gg.gain.value=vol;o.connect(gg);gg.connect(g);o.start(t);outs.push(o);return o;};
  let dest=master,atk=.008,dec=.9,sus=.32,rel=.35;
  if(v===0){mk('triangle',f,.6);mk('sine',f*2,.22);mk('sine',f*3,.08);mk('sine',f*.5,.12);}
  else if(v===1){mk('sine',f,.6);mk('sine',f*2.76,.12);mk('sine',f*5.4,.05);atk=.02;dec=2.2;sus=.2;rel=.9;}
  else if(v===2){mk('triangle',f,.7);mk('sine',f*2,.18);dec=.45;sus=.0001;rel=.15;}
  else{mk('sawtooth',f,.35);mk('square',f*1.005,.18);const lp=AC.createBiquadFilter();lp.type='lowpass';lp.frequency.value=1800;g.connect(lp);dest=lp;lp.connect(master);atk=.02;dec=.4;sus=.5;rel=.25;}
  if(dest===master)g.connect(master);
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.2,t+atk);g.gain.exponentialRampToValueAtTime(Math.max(.0001,.2*sus),t+atk+dec);
  return{g,outs,rel};
}
function noteOff(h){if(!h)return;const t=AC.currentTime;try{h.g.gain.cancelScheduledValues(t);h.g.gain.setValueAtTime(Math.max(.0001,h.g.gain.value),t);h.g.gain.exponentialRampToValueAtTime(.0001,t+h.rel);h.outs.forEach(o=>o.stop(t+h.rel+.05));}catch(e){}}
function press(k,id){
  k.n++;k.lit=1;PN.voices[id]=noteOn(k);
  const c='hsl('+pkHue(k.i)+',95%,62%)';
  for(let i=0;i<9;i++)PN.parts.push({x:k.x+k.kw/2+(Math.random()-.5)*k.kw*.6,y:k.y,vx:(Math.random()-.5)*50,vy:-(80+Math.random()*190),life:1,r:2+Math.random()*3,c});
  PN.glow.push({x:k.x+k.kw/2,y:k.y,t:0,c,h:pkHue(k.i)});
}
function release(k,id){k.n=Math.max(0,k.n-1);noteOff(PN.voices[id]);delete PN.voices[id];}

const pkd=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const piano={
  title:'Air Piano',
  enter(){Object.keys(PN.voices).forEach(i=>noteOff(PN.voices[i]));PN.voices={};PN.tipKey={};PN.parts=[];PN.glow=[];PN.pc={};pnLayout();PN.W=W;
    toast('Touch the keys','Point with your index finger and touch a key: one finger plays one key, the other fingers are ignored. Use both hands for two notes. Show a peace sign to change the sound. Mouse: click and drag across the keys.');},
  exit(){Object.keys(PN.voices).forEach(i=>noteOff(PN.voices[i]));PN.voices={};PN.tipKey={};},
  update(dt){
    if(PN.W!==W||PN.H!==H){pnLayout();PN.W=W;PN.H=H;}
    const tips={};
    hands.forEach((h,hi)=>{
      if(h.mouse){if(MS.down)tips.m={x:MS.x,y:MS.y};return;}
      const P=h.pts,pm=pkd(P[0],P[9])||1;
      if(pkd(P[0],P[8])>pkd(P[0],P[6])*1.1)tips[hi+'_8']=P[8];
      const peace=pkd(P[0],P[8])>pm*1.5&&pkd(P[0],P[12])>pm*1.5&&pkd(P[0],P[16])<pm*1.3&&pkd(P[0],P[20])<pm*1.3&&pkd(P[8],P[12])>pkd(P[5],P[9])*.5;
      const M=PN.pc[hi]||(PN.pc[hi]={t:0,on:false});M.t=peace?Math.min(M.t+dt,2):0;const on=M.t>.2;if(on&&!M.on)nextVoice();M.on=on;
    });
    Object.keys(PN.tipKey).forEach(id=>{if(!tips[id]){release(PN.tipKey[id],id);delete PN.tipKey[id];}});
    Object.keys(tips).forEach(id=>{const k=keyAt(tips[id].x,tips[id].y),cur=PN.tipKey[id];if(k===cur)return;if(cur){release(cur,id);delete PN.tipKey[id];}if(k){PN.tipKey[id]=k;press(k,id);}});
    PN.flash=Math.max(0,PN.flash-dt*2.5);
    PN.keys.forEach(k=>{k.lit=k.n>0?1:Math.max(0,k.lit-dt*2.6);});
    PN.parts.forEach(p=>{p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy*=1-dt*.7;p.life-=dt*.8;});PN.parts=PN.parts.filter(p=>p.life>0);
    PN.glow.forEach(g=>g.t+=dt);PN.glow=PN.glow.filter(g=>g.t<1);
  },
  draw(){
    backdrop('#1c0f20','#2d1530','brightness(.4) saturate(.8) sepia(.35)');
    const top=PN.keys.length?PN.keys[0].y:H*.6;
    const sh=ctx.createLinearGradient(0,top-H*.25,0,top);sh.addColorStop(0,'rgba(26,15,30,0)');sh.addColorStop(1,'rgba(26,15,30,.6)');ctx.fillStyle=sh;ctx.fillRect(0,top-H*.25,W,H*.25);
    ctx.globalCompositeOperation='lighter';
    PN.keys.forEach(k=>{if(k.lit>.02){const c='hsla('+pkHue(k.i)+',90%,60%,',g=ctx.createLinearGradient(0,k.y,0,k.y-H*.4);g.addColorStop(0,c+.36*k.lit+')');g.addColorStop(1,c+'0)');ctx.fillStyle=g;ctx.fillRect(k.x,k.y-H*.4,k.kw,H*.4);}});
    PN.glow.forEach(g=>{ctx.strokeStyle='hsla('+g.h+',90%,62%,'+(1-g.t)*.7+')';ctx.lineWidth=3;ctx.beginPath();ctx.arc(g.x,g.y,20+g.t*130,0,7);ctx.stroke();});
    PN.parts.forEach(p=>{ctx.globalAlpha=Math.max(0,p.life);ctx.fillStyle=p.c;ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,7);ctx.fill();});
    ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';
    [true,false].forEach(white=>PN.keys.forEach(k=>{
      if(k.w!==white)return;
      const hue=pkHue(k.i),a=k.lit,dn=a*5;
      ctx.save();ctx.beginPath();ctx.roundRect(k.x,k.y+dn,k.kw,k.kh,[0,0,8,8]);
      if(white){const g=ctx.createLinearGradient(0,k.y,0,k.y+k.kh);g.addColorStop(0,a>.02?'hsl('+hue+',85%,'+(86-a*18)+'%)':'#f6ead2');g.addColorStop(1,a>.02?'hsl('+hue+',90%,'+(68-a*8)+'%)':'#cdbb97');ctx.fillStyle=g;}
      else{const g=ctx.createLinearGradient(0,k.y,0,k.y+k.kh);g.addColorStop(0,a>.02?'hsl('+hue+',70%,'+(30+a*25)+'%)':'#2a1a2e');g.addColorStop(1,'#120a15');ctx.fillStyle=g;}
      ctx.fill();ctx.strokeStyle='rgba(20,10,20,.5)';ctx.lineWidth=1.2;ctx.stroke();ctx.restore();
      if(white&&k.kw>34){ctx.fillStyle='rgba(42,26,46,.6)';ctx.font='italic 13px Fraunces,Georgia,serif';ctx.textAlign='center';ctx.textBaseline='alphabetic';ctx.fillText(k.label,k.x+k.kw/2,k.y+k.kh-12+dn);}
    }));
    // sound name: tap it, or show a peace sign, to change
    ctx.textAlign='center';ctx.textBaseline='alphabetic';ctx.fillStyle='rgba(246,234,210,'+(.6+PN.flash*.4)+')';ctx.font='italic '+Math.round(clamp(H*.08,40,76))+'px Georgia,serif';ctx.fillText(VOICES[PN.voice],W/2,clamp(H*.2,150,230));
    ctx.fillStyle='rgba(183,164,135,.9)';ctx.font='italic 15px Fraunces,Georgia,serif';ctx.fillText('Peace sign or tap here to change the sound',W/2,clamp(H*.2,150,230)+26);
    hands.forEach(h=>{if(h.mouse||!h.pts)return;[8].forEach((ti,j)=>{const P=h.pts;if(pkd(P[0],P[8])<=pkd(P[0],P[6])*1.1)return;ctx.fillStyle='#d9a441';ctx.beginPath();ctx.arc(P[ti].x,P[ti].y,7,0,7);ctx.fill();ctx.strokeStyle='#fff3d2';ctx.lineWidth=2;ctx.stroke();});});
    drawHands('#f6ead2',.25);
  }
};
cv.addEventListener('pointerdown',e=>{if(mode===piano&&e.clientY<clamp(H*.2,150,230)+40&&e.clientY>clamp(H*.2,150,230)-80)nextVoice();});

function nextVoice(){PN.voice=(PN.voice+1)%VOICES.length;PN.flash=1;const f=520+PN.voice*120;pluck?pluck(f,.5,0):0;}

const MODES={guitar,violin,piano};let mode=null;
function go(n){audio();mode=MODES[n];$('#menu').classList.add('off');$('#hud').classList.remove('hide');$('#title').textContent=mode.title;mode.enter();startCamera();}
function menu(){if(!mode)return;mode.exit();mode=null;$('#menu').classList.remove('off');$('#hud').classList.add('hide');}
document.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>go(b.dataset.go));
$('#back').onclick=menu;
let last=performance.now();
function frame(now){
  const dt=Math.min(.05,(now-last)/1000);last=now;ctx.setTransform(DPR,0,0,DPR,0,0);ctx.filter='none';ctx.globalAlpha=1;
  if(mode){readHands(dt);if(camOn&&model)status(hands.length?(hands.length>1?'Two hands':'One hand'):'Show your hands','ok');mode.update(dt);mode.draw();}
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
})();
