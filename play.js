// The emulator loads only when asked. Controllers are read here so that triggers and the stick both work.
const $=s=>document.querySelector(s), CDN='https://cdn.emulatorjs.org/4.2.3/data/';
const say=t=>{$('#status').textContent=t};
let running=false;

// keep each finished frame readable, or recorded clips come out black
const getContext=HTMLCanvasElement.prototype.getContext;
HTMLCanvasElement.prototype.getContext=function(t,o){ return getContext.call(this,t,/^webgl/.test(t)?{...o,preserveDrawingBuffer:true}:o); };

$('#play').onclick=()=>{
  $('#play').disabled=true; $('#play span').textContent='Loading'; $('#screen').classList.add('live');
  const key=(value)=>({value,value2:''});
  const p={}; for(let i=0;i<30;i++)p[i]=key('');
  Object.assign(p,{0:key('z'),2:key('v'),3:key('enter'),4:key('up arrow'),5:key('down arrow'),6:key('left arrow'),7:key('right arrow'),8:key('x'),10:key('q'),11:key('e')});
  Object.assign(window,{EJS_player:'#game',EJS_core:'mgba',EJS_gameUrl:'odd-meter.zip',EJS_gameName:'odd-meter',EJS_gameID:19440214,EJS_pathtodata:CDN,
    EJS_startOnLoaded:true,EJS_color:'#543aa0',EJS_backgroundColor:'#12241d',EJS_volume:.8,EJS_defaultControls:{0:p,1:{},2:{},3:{}},
    EJS_onGameStart(){ running=true; pace(); for(const b of ['#full','#pic','#clip'])$(b).hidden=b==='#clip'&&!window.MediaRecorder; say('Running. Your career saves in this browser.'); $('#game').scrollIntoView({block:'center'}); setInterval(keep,5000); }});
  const s=document.createElement('script'); s.src=CDN+'loader.js';
  s.onload=()=>{ $('#play').remove(); (function hook(){ window.EJS_emulator?EJS_emulator.on('saveDatabaseLoaded',FS=>{try{restore(FS)}catch(e){}}):setTimeout(hook,10); })(); };
  s.onerror=()=>{ $('#play').disabled=false; $('#play span').textContent='Try again'; say('The emulator did not load. Check your connection, or an ad blocker, then try again. The download below works without it.'); s.remove(); };
  document.body.append(s);
};
// Following the screen's refresh is smoothest, but ties game speed to it. If the speed is wrong for about 4 s, keep time by the clock instead.
function pace(){
  let last=null,t0=0,off=0; const reset=()=>{last=null;off=0};
  addEventListener('visibilitychange',reset);
  const id=setInterval(()=>{ try{
    const g=EJS_emulator.gameManager,n=g.getFrameNum(),t=performance.now(),fps=last===null?60:(n-last)*1000/(t-t0); last=n; t0=t;
    if(document.hidden||EJS_emulator.paused||fps<3)return reset();
    off=fps<54||fps>66?off+1:0; if(off>1){ g.setVSync(0); clearInterval(id); }
  }catch(e){} },2000);
}
// The cartridge save (32 KB) is kept by this page and put back before the game boots.
const SLOT='odd-meter.save', SRM='/data/saves/mGBA/odd-meter.srm';
function keep(){
  try{
    const d=EJS_emulator.gameManager.getSaveFile(); if(!d||d.every(b=>b===255))return; // never store a blank cartridge
    let t=''; for(let i=0;i<d.length;i+=4096)t+=String.fromCharCode(...d.subarray(i,i+4096));
    localStorage.setItem(SLOT,btoa(t));
  }catch(e){ say('This browser is not letting the page save. Use the download to keep a career.'); }
}
function restore(FS){
  const t=localStorage.getItem(SLOT); if(!t)return;
  if(!FS.analyzePath('/data/saves/mGBA').exists)FS.mkdir('/data/saves/mGBA');
  FS.writeFile(SRM,Uint8Array.from(atob(t),c=>c.charCodeAt(0)));
}
addEventListener('pagehide',()=>{ if(running)keep(); });
addEventListener('visibilitychange',()=>{ if(document.hidden&&running)keep(); });
$('#full').onclick=()=>{ const g=$('#game'); (g.requestFullscreen||g.webkitRequestFullscreen||(()=>{})).call(g); };

// Pictures and clips, enlarged without blur
const save=(blob,name)=>{ const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=name; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),9000); };
const stamp=()=>new Date().toISOString().slice(0,19).replace(/[:T]/g,'-');
function frame(w,h){ const c=document.createElement('canvas'); c.width=w; c.height=h; const x=c.getContext('2d',{alpha:false}); x.imageSmoothingEnabled=false; return [c,x]; }
$('#pic').onclick=async()=>{
  try{ const png=await EJS_emulator.gameManager.screenshot(), im=await createImageBitmap(new Blob([png])); const [c,x]=frame(1200,800); x.drawImage(im,0,0,1200,800); c.toBlob(b=>{ save(b,`odd-meter-${stamp()}.png`); say('Picture saved.'); }); }
  catch(e){ say('The picture could not be saved. Try again while the game is running.'); }
};
let rec=null;
$('#clip').onclick=()=>{
  const b=$('#clip'); if(rec){ rec.stop(); return; }
  const src=EJS_emulator.canvas,[c,x]=frame(1080,720),type=['video/mp4;codecs=avc1.42E01F,mp4a.40.2','video/mp4','video/webm;codecs=vp9,opus','video/webm'].find(t=>MediaRecorder.isTypeSupported(t));
  const stream=c.captureStream(30), al=EJS_emulator.Module?.AL?.currentCtx, parts=[]; let dest=null,gains=[];
  if(al?.audioCtx){ dest=al.audioCtx.createMediaStreamDestination(); const hum=al.audioCtx.createConstantSource(); hum.offset.value=1e-4; hum.start(); gains=[al.gain,hum]; /* inaudible: keeps the sound track as long as the picture */ gains.forEach(g=>g.connect(dest)); dest.stream.getAudioTracks().forEach(t=>stream.addTrack(t)); }
  try{ rec=new MediaRecorder(stream,{mimeType:type,videoBitsPerSecond:8e6}); }catch(e){ say('This browser cannot record clips.'); return; }
  const me=rec,t0=performance.now();
  (function draw(){ if(rec!==me)return; const w=src.width,h=src.height,tall=h>w; const cw=Math.min(w,h*1.5),ch=cw/1.5; x.drawImage(src,(w-cw)/2,tall?0:(h-ch)/2,cw,ch,0,0,1080,720); const s=(performance.now()-t0)/1000; b.textContent=`Stop recording (${Math.floor(s)} s)`; if(s>=60){me.stop();return;} requestAnimationFrame(draw); })();
  me.ondataavailable=e=>e.data.size&&parts.push(e.data);
  me.onstop=()=>{ rec=null; gains.forEach(g=>{try{g.disconnect(dest)}catch(e){}}); b.textContent='Record a clip'; b.classList.remove('rec'); const mp4=type.includes('mp4'); save(new Blob(parts,{type:type.split(';')[0]}),`odd-meter-${stamp()}.${mp4?'mp4':'webm'}`); say('Clip saved.'); };
  me.start(1000); b.classList.add('rec'); say('Recording, up to 60 seconds.');
};

// Standard gamepad layout to GBA buttons: 0 B, 2 Select, 3 Start, 4-7 up/down/left/right, 8 A, 10 L, 11 R
const was={}, down=(g,i,t=.5)=>!!g.buttons[i]&&(g.buttons[i].pressed||g.buttons[i].value>t);
function poll(){
  const pads=[...(navigator.getGamepads?.()||[])].filter(g=>g&&g.connected), now={};
  for(const g of pads){
    const x=g.axes[0]||0,y=g.axes[1]||0,on=(k,v)=>{now[k]=now[k]||v};
    on(8,down(g,0)||down(g,7,.25)); on(0,down(g,1)||down(g,2)||down(g,6,.25));
    on(10,down(g,4)); on(11,down(g,5)); on(2,down(g,8)); on(3,down(g,9));
    on(4,down(g,12)||y<-.6); on(5,down(g,13)||y>.6); on(6,down(g,14)||x<-.3); on(7,down(g,15)||x>.3);
  }
  for(const k of [0,2,3,4,5,6,7,8,10,11]) if(!!now[k]!==!!was[k]){ was[k]=!!now[k]; if(running)try{EJS_emulator.gameManager.simulateInput(0,k,was[k]?1:0)}catch(e){} }
  const light={steer:now[6]||now[7],hand:now[10]||now[11]};
  document.querySelectorAll('tr[data-k]').forEach(r=>r.classList.toggle('on',!!(light[r.dataset.k]??now[r.dataset.k])));
  requestAnimationFrame(poll);
}
const pad=()=>{ const g=[...(navigator.getGamepads?.()||[])].find(Boolean); $('#pad').textContent=g?'Controller ready. Press a button to see it light up below.':'Plug in a controller and press any button.'; };
addEventListener('gamepadconnected',pad); addEventListener('gamepaddisconnected',pad); poll();
