'use strict';
/* node tests/test-timeline.cjs — pure mapping plus a DOM/media-event fixture.
   The fixture checks application logic; it is not a device or decoder test. */
const assert = require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const {interpolate,segment,seekTarget,formatTime,alignAnchor}=require('../story.js');
const T=[0,5,11,18,25,32,39,45,48], P=[120,350,480,790,1140,1320,1700,1900,2050];
let checks=0;
function ck(x,n){assert.ok(x,n);checks++;}
function eq(a,b,n){assert.equal(a,b,n);checks++;}
function near(a,b,n){ck(Math.abs(a-b)<1e-7,n+': '+a+' != '+b);}
T.forEach((t,i)=>{near(interpolate(P[i],P,T),t,'every boundary');eq(segment(t,T),Math.min(i,7),'chapter');});
for(let i=0;i<8;i++){near(interpolate((P[i]+P[i+1])/2,P,T),(T[i]+T[i+1])/2,'nonuniform chapter midpoint');}
eq(interpolate(-500,P,T),0,'before story');eq(interpolate(3200,P,T),48,'after story');ck(seekTarget(48,48)<48 && seekTarget(48,48)>47.95,'last encoded frame');eq(formatTime(6.999),'00:06','clock');
near(alignAnchor(P[3]-.42,P),P[3],'fractional anchor landing snaps within one CSS px');near(alignAnchor(P[3]-1.01,P),P[3]-1.01,'no coarse snapping');
let prev=-1;for(let y=0;y<2400;y+=3){const v=interpolate(y,P,T);ck(v>=prev,'forward monotonic');prev=v;}
for(let y=2500;y>=-3;y-=3){const v=interpolate(y,P,T);ck(v<=prev,'reverse monotonic');prev=v;}
const script=fs.readFileSync(path.join(__dirname,'../story.js'),'utf8');
function fixture({mobile=false,reduced=false,deferMetadata=false}={}){
  const listeners=new WeakMap(), targets=[];
  class El{
    constructor(){this.attrs={};this.hidden=false;this.dataset={};this.classes=new Set();this.style={setProperty:(k,v)=>this.attrs[k]=v};this.classList={add:k=>this.classes.add(k),remove:k=>this.classes.delete(k),toggle:(k,on)=>on?this.classes.add(k):this.classes.delete(k)};}
    setAttribute(k,v){this.attrs[k]=String(v)} removeAttribute(k){delete this.attrs[k]} getAttribute(k){return this.attrs[k]}
    appendChild(el){this.child=el} addEventListener(k,fn){if(!listeners.has(this))listeners.set(this,{});(listeners.get(this)[k]??=[]).push(fn);}
    fire(k,ev={}){for(const fn of listeners.get(this)?.[k]||[])fn(ev);}
  }
  const w=new El(),pref=new El(),doc=new El(),ids={};
  for(const id of ['film','sync','stage','story','scrub','elapsed','clock','mode-note','media-err'])ids[id]=new El();
  const f=ids.film, stage=ids.stage, story=ids.story;const stickyH=mobile?310:510, h=mobile?780:860, step=mobile?405:535, first=mobile?790:630;
  f.duration=48;f.readyState=deferMetadata?0:1;let playhead=0;f.seeking=false;f.pause=()=>{};
  Object.defineProperty(f,'currentTime',{get:()=>playhead,set:v=>{playhead=v;f.seeking=true;targets.push(v)}});
  w.scrollY=0;w.innerHeight=h;w.matchMedia=()=>pref;pref.matches=reduced;
  const cards=T.slice(0,-1).map((t,i)=>{const c=new El();c.dataset.start=t;c.dataset.end=T[i+1];
    c.getBoundingClientRect=()=>({top:first+i*step-w.scrollY,bottom:first+(i+1)*step-w.scrollY,height:step});return c;});
  const links=cards.map((_,i)=>{const a=new El();a.attrs.href='#ch-'+(i+1);return a});
  ids.scrub.querySelectorAll=()=>links;stage.getBoundingClientRect=()=>({height:stickyH});
  story.getBoundingClientRect=()=>({bottom:first+8*step-w.scrollY});
  const details=new El();doc.documentElement=new El();doc.documentElement.lang='ja';doc.documentElement.scrollHeight=first+8*step+h;
  doc.createElement=()=>new El();doc.getElementById=k=>ids[k];doc.querySelector=()=>details;
  doc.querySelectorAll=s=>s==='.step'?cards:links;
  const queue=new Map();let q=0;
  const winStyle=el=>el===story?{display:mobile?'block':'grid'}:{position:'sticky',top:mobile?'0px':'42px'};
  const ctx={window:w,document:doc,requestAnimationFrame:fn=>{queue.set(++q,fn);return q;},getComputedStyle:winStyle,console};
  vm.runInNewContext(script,ctx);
  function draw(){let max=10;while(queue.size){if(!--max)throw Error('infinite paint');const tasks=[...queue];queue.clear();tasks.forEach(([,fn])=>fn());}}
  function scroll(y){w.scrollY=y;w.fire('scroll');draw();}
  function settled(){if(f.seeking){f.seeking=false;f.fire('seeked');}draw();}
  draw();
  const line=mobile?stickyH+9:Math.round(h*.26);
  return {f,w,ids,pref,cards,links,targets,draw,scroll,settled,mark:i=>first+i*step-line,step};
}
for(const mobile of [false,true]){
  let x=fixture({mobile});
  eq(x.ids.sync.getAttribute('aria-checked'),'true','default follows scroll');
  eq(x.f.controls,false,'no conflicting controls in scroll mode');
  x.scroll(x.mark(3)-1.1);x.settled();ck(x.f.currentTime<18,'just before permission');
  x.scroll(x.mark(3)-.4);near(x.f.currentTime,18,'fractional anchor must enter the exact scene');eq(x.cards[3].classes.has('is-current'),true,'matching text marker');eq(x.ids.elapsed.textContent,'00:18','matching time readout');
  x.scroll(x.mark(6));x.scroll(x.mark(1)+.5*x.step); // one outstanding seek, newest goal must win
  near(x.f.currentTime,18,'seek in flight not replaced prematurely');
  x.settled();near(x.f.currentTime,8,'backward scrub follows latest input');x.settled();
  eq(x.ids.elapsed.textContent,'00:08','scrub clock');
  x.scroll(10000);x.settled();near(x.f.currentTime,seekTarget(48,48),'closing frame reached');eq(x.ids.elapsed.textContent,'00:48','closing clock');
  x.ids.sync.fire('click');x.draw();eq(x.f.controls,true,'manual native controls');const final=x.f.currentTime;
  x.scroll(x.mark(2));near(x.f.currentTime,final,'manual mode does not move film on scroll');
  x.links[4].fire('click',{button:0});x.settled();near(x.f.currentTime,25,'explicit chapter link seeks in manual mode');
  x.ids.sync.fire('click');x.draw();x.settled();near(x.f.currentTime,11,'restore sync aligns with reading');
  x.pref.matches=true;x.pref.fire('change');x.draw();eq(x.ids.sync.getAttribute('aria-checked'),'false','motion preference interrupts sync');
  x=fixture({mobile,reduced:true});x.scroll(x.mark(6));near(x.f.currentTime,0,'reduced motion off on first paint');eq(x.f.controls,true,'accessible initial manual controls');
  x=fixture({mobile,deferMetadata:true});x.scroll(x.mark(4));eq(x.targets.length,0,'no seek before metadata');x.f.readyState=2;x.f.fire('loadedmetadata');x.draw();near(x.f.currentTime,25,'latest goal used after metadata');
  x.f.fire('error');x.draw();eq(x.ids.sync.disabled,true,'decode-error fallback');eq(x.ids['media-err'].hidden,false,'visible localized error');eq(x.f.controls,true,'controls retained on media error');
}
console.log('PASS: '+checks+' mapping and DOM/media-event fixture assertions (desktop + mobile layouts).');
