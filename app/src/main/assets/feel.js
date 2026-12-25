(function(global){
'use strict';
// Haptics, numeric entry and rest timer feedback.
let A=null,prefs=()=>({}),drag=null;
const reduce=()=>global.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
const PATTERN={tick:8,soft:14,confirm:[12,40,22],success:[16,45,24,45,44],heavy:42};
let lastTick=0;
function haptic(kind){
  if(prefs().haptics===false)return;const now=performance.now();if(kind==='tick'){if(now-lastTick<28)return;lastTick=now;}
  try{if(A&&A.haptic)A.haptic(kind);else if(navigator.vibrate)navigator.vibrate(PATTERN[kind]);}catch(e){}
}
// Odometer digits: changed characters roll in the direction of change.
function roll(el,text,dir){
  const old=[...el.querySelectorAll(':scope>.mf-cell>.mf-d:not(.old)')].map(s=>s.textContent);el.textContent='';
  [...text].forEach((c,i)=>{const cell=document.createElement('span');cell.className='mf-cell';const d=document.createElement('span');d.className='mf-d';d.textContent=c;cell.append(d);
    const prev=old[i-(text.length-old.length)];
    if(dir&&!reduce()&&prev!==c){if(prev!==undefined){const o=document.createElement('span');o.className='mf-d old';o.textContent=prev;cell.append(o);o.animate([{transform:'none',opacity:1},{transform:`translateY(${-dir*70}%)`,opacity:0}],{duration:200,easing:'ease-in',fill:'forwards'}).onfinish=()=>o.remove();}
      d.animate([{transform:`translateY(${dir*70}%)`,opacity:0},{transform:'none',opacity:1}],{duration:300,easing:'cubic-bezier(.2,1.35,.4,1)'});}
    el.append(cell);});
}
// Same odometer, from an explicit previous string (the keypad values are re-rendered as plain text).
function rollFrom(el,prev,next,dir){el.textContent='';[...next].forEach((c,i)=>{const cell=document.createElement('span');cell.className='mf-cell';const d=document.createElement('span');d.className='mf-d';d.textContent=c;cell.append(d);
  const p=prev[i-(next.length-prev.length)];if(!reduce()&&p!==c){if(p!==undefined){const o=document.createElement('span');o.className='mf-d old';o.textContent=p;cell.append(o);o.animate([{transform:'none',opacity:1},{transform:`translateY(${-dir*70}%)`,opacity:0}],{duration:200,easing:'ease-in',fill:'forwards'}).onfinish=()=>o.remove();}
  d.animate([{transform:`translateY(${dir*70}%)`,opacity:0},{transform:'none',opacity:1}],{duration:300,easing:'cubic-bezier(.2,1.35,.4,1)'});}el.append(cell);});}
// 2.0 keypad values: digits roll when they change, and a sideways swipe steps the value (16px per step).
const lastPad={};let swallowPad=0;
function padValues(root){
  root.querySelectorAll('[data-roll-field]').forEach(el=>{const f=el.dataset.rollField,next=el.textContent,prev=lastPad[f];lastPad[f]=next;
    if(prev!==undefined&&prev!==next&&isFinite(parseFloat(prev))&&isFinite(parseFloat(next)))rollFrom(el,prev,next,parseFloat(next)>parseFloat(prev)?1:-1);});
  root.querySelectorAll('.mf-pad-value:not(:disabled)').forEach(btn=>{const f=btn.dataset.padField,out=btn.querySelector('[data-roll-field]');let x0=null,id=null,steps=0,dragging=false;
    btn.addEventListener('pointerdown',e=>{x0=e.clientX;id=e.pointerId;steps=0;dragging=false;});
    btn.addEventListener('pointermove',e=>{if(x0===null||e.pointerId!==id)return;const dx=e.clientX-x0;if(!dragging&&Math.abs(dx)>10){dragging=true;try{btn.setPointerCapture(id);}catch(err){}btn.classList.add('is-dragging');}
      if(!dragging||!drag)return;const n=Math.trunc(dx/16);if(n===steps)return;const dir=n>steps?1:-1;steps=n;const v=drag(f,n,false);if(v==null)return;const prev=out.textContent,next=String(v);lastPad[f]=next;rollFrom(out,prev,next,dir);haptic('tick');});
    const end=()=>{if(x0===null)return;x0=null;if(!dragging)return;btn.classList.remove('is-dragging');swallowPad=Date.now();drag&&drag(f,steps,true);};
    btn.addEventListener('pointerup',end);btn.addEventListener('pointercancel',end);});
}
document.addEventListener('click',e=>{if(swallowPad&&Date.now()-swallowPad<350&&e.target.closest('.mf-pad-value')){swallowPad=0;e.stopPropagation();e.preventDefault();}},true);
const shown=v=>v===''||v==null?'—':String(v);
const fmt=v=>String(Number(v.toFixed(2)));

// 02 Number boxes: odometer overlay on the real input (tap still opens the keyboard) and a drag ruler.
const lastValue={};
function numberBox(box){
  const input=box.querySelector('input[data-draft]');if(!input||input.disabled)return;
  const field=input.dataset.draft,step=field==='reps'?1:2.5,px=field==='reps'?15:13,min=field==='reps'?1:0,max=field==='reps'?1000:5000,every=field==='reps'?5:4;
  const out=document.createElement('div');out.className='mf-roll';out.setAttribute('aria-hidden','true');input.after(out);box.classList.add('has-roll');
  // Sit exactly over the input; the app shrinks this font on narrow screens.
  out.style.top=input.offsetTop+'px';out.style.height=input.offsetHeight+'px';out.style.fontSize=getComputedStyle(input).fontSize;
  const prev=lastValue[field],now=input.value;roll(out,shown(now),prev!==undefined&&prev!==now&&prev!==''&&now!==''?(Number(now)>Number(prev)?1:-1):0);lastValue[field]=now;
  input.addEventListener('input',()=>{const dir=Number(input.dataset.feelDir||0);delete input.dataset.feelDir;roll(out,shown(input.value),dir);lastValue[field]=input.value;});
  const ruler=document.createElement('div');ruler.className='mf-ruler';ruler.setAttribute('aria-hidden','true');const track=document.createElement('div');track.className='mf-ruler-track';ruler.append(track);out.after(ruler);
  // Each detent equals one tap of the +/- buttons, counted from the value the drag started on.
  let base=0,n=0,drag=null,raf=0;
  const build=()=>{base=Number(input.value)||min;n=0;track.textContent='';for(let k=-40;k<=40;k++){const v=base+k*step;if(v<min-1e-9||v>max+1e-9)continue;const t=document.createElement('i');if(k%every===0){t.className='major';t.dataset.l=fmt(v);}t.style.left=k*px+'px';track.append(t);}};
  const place=off=>{track.style.transform=`translateX(${ruler.clientWidth/2+off}px)`;};
  const commit=k=>{k=Math.max(Math.ceil((min-base)/step-1e-9),Math.min(Math.floor((max-base)/step+1e-9),k));if(k===n)return k;const dir=k>n?1:-1;n=k;input.dataset.feelDir=dir;input.value=fmt(base+k*step);input.dispatchEvent(new Event('input',{bubbles:true}));haptic('tick');return k;};
  build();place(0);
  ruler.addEventListener('pointerdown',e=>{cancelAnimationFrame(raf);build();place(0);drag={x:e.clientX,lx:e.clientX,lt:e.timeStamp,v:0};ruler.setPointerCapture(e.pointerId);ruler.classList.add('is-dragging');});
  ruler.addEventListener('pointermove',e=>{if(!drag)return;const dx=e.clientX-drag.x;commit(Math.round(-dx/px));place(dx);const dt=e.timeStamp-drag.lt;if(dt>0){drag.v=.75*((e.clientX-drag.lx)/dt)+.25*drag.v;drag.lx=e.clientX;drag.lt=e.timeStamp;}});
  const end=()=>{if(!drag)return;let off=drag.lx-drag.x,v=Math.max(-1.2,Math.min(1.2,drag.v))*10;drag=null;ruler.classList.remove('is-dragging');
    const glide=()=>{v*=.88;off+=v;const k=commit(Math.round(-off/px));if(k!==Math.round(-off/px))v=0;place(off);if(Math.abs(v)>.4&&!reduce())raf=requestAnimationFrame(glide);else snap(off,-n*px);};raf=requestAnimationFrame(glide);};
  const snap=(from,to)=>{const t0=performance.now();const go=t=>{const k=Math.min(1,(t-t0)/200),e=1-Math.pow(1-k,3);place(from+(to-from)*e);if(k<1)raf=requestAnimationFrame(go);};raf=requestAnimationFrame(go);};
  ruler.addEventListener('pointerup',end);ruler.addEventListener('pointercancel',end);
}

let lastSec=-1;
function rest(t,ms){
 const sec=Math.ceil(ms/1000),running=t.status==='running',hot=running&&sec<=5&&sec>0;
 document.querySelectorAll('.mf-rest-dial,.mf-timer,.mf-rest-mini').forEach(el=>el.classList.toggle('is-hot',hot));
 if(hot&&sec!==lastSec)haptic('tick');
 lastSec=running?sec:-1;
}
function restDone(){lastSec=-1;}
function afterRender(root){
 root.querySelectorAll('.mf-number-box').forEach(numberBox);
 padValues(root);
}

// Stepper hold-to-repeat: re-query the button each time because every step re-renders the page.
let repeat=0;
function holdSteps(){
  const stop=()=>clearTimeout(repeat);
  document.addEventListener('pointerdown',e=>{const b=e.target.closest('#meow-app button');if(!b||b.disabled)return;haptic('tick');
    if(!b.dataset.step)return;const sel=`#meow-app [data-step="${b.dataset.step}"]`;let gap=150;stop();
    const go=()=>{const cur=document.querySelector(sel);if(!cur||cur.disabled)return;haptic('tick');cur.click();gap=Math.max(70,gap*.86);repeat=setTimeout(go,gap);};repeat=setTimeout(go,380);});
  for(const ev of ['pointerup','pointercancel'])document.addEventListener(ev,stop);
}

function init(o){A=o.bridge||null;prefs=o.prefs||prefs;drag=o.drag||null;holdSteps();}
global.MeowFeel={init,haptic,afterRender,rest,restDone};
})(window);
