// Runs the first screen. Reads the form, asks the page's own compare() for the result,
// and hands finished text and candy counts to the 3D shelf (or to the flat one if 3D can't run), and to the curve beside them.
// Everything you touch up here writes to the same four fields as the form below.
(function(){
'use strict';
const $=id=>document.getElementById(id), all=q=>[...document.querySelectorAll(q)];
const shelf=$('stage'),form=$('receipts'),press=all('.press'),grab=all('.grab'),tag=$('tag'),hint=$('hint'),gap=$('gap'),price=$('price'),fair=$('fair');
const field=n=>form.elements.namedItem(n), weight=[field('aWeight'),field('bWeight')], later=field('bPrice');
const still=matchMedia('(prefers-reduced-motion: reduce)');
const CAP=625, MOST=100000, DEAREST=10000000;   // candies a pack can hold, and the form's own limits
let view=null, candy=1, now=null, small=0, how=null, held=null, auto=null, quiet=0, turned=false, before=null;
const used={drag:false,flip:false};
let playing=null;

// ---- numbers: all from the form and compare() ----
const gramsOf=q=>[q.a.grams,q.b.grams];
const make=(a,b)=>({a,b,r:form.compare(a,b)});
function read(){for(const f of form.querySelectorAll('input'))if(!f.validity.valid)return null;
 try{return make({cents:field('aPrice').valueAsNumber,grams:weight[0].valueAsNumber},{cents:later.valueAsNumber,grams:weight[1].valueAsNumber});}catch{return null;}}
const dollars=(c,d)=>'$'+(c/100).toFixed(d);
function words(q){
 const {a,b,r}=q,w={priceA:dollars(a.cents,2),priceB:dollars(b.cents,2),massA:a.grams+' g',massB:b.grams+' g'};
 // Whole cents, unless that would hide a difference or turn a real price into nothing.
 let d=2;while(d<6&&((r.delta!==0&&dollars(r.left,d)===dollars(r.right,d))||[r.left,r.right].some(v=>v>0&&+(v/100).toFixed(d)===0)))d++;
 w.unitA=dollars(r.left,d)+' per 100 g';w.unitB=dollars(r.right,d)+' per 100 g';w.tone=Math.sign(r.delta);
 if(r.delta===0){w.big='Same cost';w.small='for the same amount';}
 else if(r.ratio===null){w.big='Higher';w.small='the earlier price was zero';}
 else{const p=Math.abs(r.delta/r.left*100);w.big=p<.05?'Under 0.1%':p.toLocaleString('en',{maximumFractionDigits:1})+'%';w.small=(r.delta>0?'more':'less')+' for the same amount';}
 // The back of the later tag: the earlier amount at the later unit price.
 const e=r.equivalentCents;w.back=e>0&&e<1?'under $0.01':(b.cents*a.grams%b.grams?'≈':'')+dollars(Math.round(e),2);w.backNote=`for the old ${a.grams} g`;
 return w;}
const fairPrice=q=>Math.min(DEAREST,q.r.cutoff.whole);
// How much one candy stands for: a round number that keeps the fuller pack well filled.
function candyFor(max){const e=10**Math.floor(Math.log10(max/520));for(const k of[1,1.25,1.5,2,2.5,3,4,5,6,8,10])if(max/(k*e)<=520.001)return +(k*e).toPrecision(3);return 10*e;}
const count=g=>Math.min(CAP,Math.round(g/candy)), counts=q=>gramsOf(q).map(count);
const stepOf=()=>Math.max(1,Math.round(candy*10));
const lowest=()=>Math.max(1,Math.round(candy*50)), highest=()=>Math.min(MOST,Math.floor(candy*CAP));

// ---- the flat shelf ----
$('flat').addEventListener('transitionend',()=>label());
const fpack=all('.fpack'),ftag=all('.ftag'),fnum=$('flat-number');
function flat(w,n){fpack.forEach((p,s)=>{p.lastElementChild.style.height=n[s]/CAP*38+1+'vh';p.firstElementChild.textContent=s?w.massB:w.massA;});
 ftag.forEach((t,s)=>{const back=s&&turned;t.classList.toggle('turned',!!back);t.firstElementChild.textContent=back?w.back:s?w.priceB:w.priceA;t.lastElementChild.textContent=back?w.backNote:s?w.unitB:w.unitA;});
 fnum.firstElementChild.textContent=w.big;fnum.lastElementChild.textContent=w.small;}

// ---- show the current numbers ----
function show(q,mode){
 const controls=[...press,tag,$('down'),fair,$('up'),$('play'),$('save'),$('link')];
 controls.forEach(e=>{e.disabled=!q;});
 chart.classList.toggle('invalid',!q);
 if(!q){
  now=null;C=null;auto=null;held=null;stopPlay();grab.forEach(g=>g.classList.remove('held'));gap.classList.add('off');hint.classList.remove('on');
  const w={priceA:'—',priceB:'—',massA:'—',massB:'—',unitA:'Invalid numbers',unitB:'Invalid numbers',big:'?',small:'check the numbers below',tone:0,back:'—',backNote:'Invalid numbers'};
  tag.setAttribute('aria-label','Unavailable until the receipt numbers are valid');
  flat(w,[0,0]);if(view){view.grip(-1);view.settle(0,0,w,0);view.render();}return;
 }
 const max=Math.max(...gramsOf(q)),was=candy;
 if(mode!=='drag'&&(max/candy>CAP||max/candy<250))candy=candyFor(max);
 now=q;const w=words(q),n=counts(q);
 $('scale').textContent=`1 candy = ${candy} g`;
 press.forEach((p,s)=>{const g=gramsOf(q)[s];p.min=Math.min(lowest(),g);p.max=Math.max(highest(),g);p.value=g;p.setAttribute('aria-valuetext',g+' grams');});
 const target=fairPrice(q),isFair=q.b.cents===target;
 fair.textContent=isFair&&before!==null?'Back to '+dollars(before,2):isFair?'Already fair':'Make it fair';fair.setAttribute('aria-disabled',String(isFair&&before===null));
 tag.setAttribute('aria-label',turned?`Back of the later price tag: ${w.back} ${w.backNote}. Turn it over`:`Later price tag: ${w.priceB}, ${w.unitB}. Turn it over to see what ${q.a.grams} g costs now`);tag.setAttribute('aria-pressed',String(turned));
 flat(w,n);curve();keep();
 if(view){if(still.matches||candy!==was){view.settle(...n,w,held?0:Math.max(...n));view.render();}else view.set(...n,w,mode);}
 label();}

// ---- the second view: what the earlier amount costs as the later pack shrinks ----
// It's the app's equivalent cost at every weight: later price x earlier weight / weight.
const chart=$('curve'),svg=chart.querySelector('svg'),part=k=>svg.querySelector('.'+k);
let C=null;
function curve(){if(!now)return;const{a,b}=now,W=chart.clientWidth,H=chart.clientHeight;if(!W||!H)return;
 // Keep the typed current weight inside a real, integer-gram domain allowed by the form.
 const hi=Math.min(MOST,Math.ceil(Math.max(a.grams*1.25,b.grams*1.05))),lo=Math.max(1,Math.min(Math.round(a.grams*.3),b.grams)),exact=g=>b.cents*a.grams/g;
 const top=Math.max(a.cents*2,exact(lo),1),y0=H-20,x=g=>(hi-g)/(hi-lo)*(W-10)+5,y=c=>y0-Math.min(1.05,c/top)*(y0-10),n=v=>v.toFixed(1);
 C={hi,lo,W,x,y};let d='';for(let i=0;i<=70;i++){const g=hi-(hi-lo)*i/70;d+=(i?'L':'M')+n(x(g))+' '+n(y(exact(g)));}part('line').setAttribute('d',d);
 const g=b.grams,X=x(g),Y=y(exact(g)),was=y(a.cents);
 part('was').setAttribute('d',`M5 ${n(was)}H${W-5}`);part('axis').setAttribute('d',`M5 ${n(y0)}H${W-5}`);
 // the extra the smaller pack hides: between the two, from the earlier weight to this one
 let e='';if(b.grams<a.grams&&b.cents>=a.cents){e=`M${n(x(a.grams))} ${n(was)}`;for(let i=0;i<=30;i++){const q=a.grams+(g-a.grams)*i/30;e+=`L${n(x(q))} ${n(y(exact(q)))}`;}e+=`L${n(X)} ${n(was)}Z`;}part('extra').setAttribute('d',e);
 part('dot').setAttribute('cx',n(X));part('dot').setAttribute('cy',n(Y));
 const t=(k,s,tx,ty,anchor)=>{const q=part(k);q.textContent=s;q.setAttribute('x',n(tx));q.setAttribute('y',n(ty));q.setAttribute('text-anchor',anchor);};
 const v=words(now).back;t('val',v,Math.max(X-12,v.length*12),Math.max(16,Y-14),'end');t('wasval',dollars(a.cents,2)+' before',W-5,was+16>y0-2?was-7:was+16,'end');
 t('x0',a.grams+' g',x(a.grams),H-3,'middle');t('x1',lo+' g',W-5,H-3,'end');
 chart.querySelector('b').textContent=a.grams+' g';}
{const at=e=>{const r=svg.getBoundingClientRect(),raw=C.hi-(e.clientX-r.left-5)/(C.W-10)*(C.hi-C.lo),k=stepOf(),a=now.a.grams;if(raw<=C.lo)return C.lo;if(raw>=C.hi)return C.hi;return Math.abs(raw-a)<k*1.3?a:Math.max(C.lo,Math.min(C.hi,Math.round(raw/k)*k));};
 let on=false;const go=e=>{const g=at(e);if(g!==now.b.grams){setWeight(1,g,'drag');if(g===now.a.grams&&view)view.snap();}};
 svg.addEventListener('pointerdown',e=>{if(e.button||!C||!now)return;endAuto(true);on=true;used.drag=true;hint.classList.remove('on');svg.classList.remove('peek');svg.setPointerCapture(e.pointerId);go(e);});
 svg.addEventListener('pointermove',e=>{if(!C||!now)return;if(on)return go(e);if(e.pointerType!=='mouse')return;const g=at(e),X=C.x(g),q=make(now.a,{cents:now.b.cents,grams:g}),Y=C.y(q.r.equivalentCents),v=part('gval');svg.classList.toggle('peek',g!==now.b.grams);
  part('gdot').setAttribute('cx',X);part('gdot').setAttribute('cy',Y);part('ghost').setAttribute('d',`M${X} ${Y}V${C.y(0)}`);v.textContent=g+' g: '+words(q).back;v.setAttribute('x',Math.max(90,X-10));v.setAttribute('y',Math.max(14,Y-12));v.setAttribute('text-anchor','end');});
 for(const k of['pointerup','pointercancel','lostpointercapture'])svg.addEventListener(k,()=>{if(on){on=false;quiet=0;keep();}});svg.addEventListener('pointerleave',()=>svg.classList.remove('peek'));}

function where(){if(view)return view.where();const s=shelf.getBoundingClientRect(),b=e=>{const r=e.getBoundingClientRect();return{x:r.left-s.left,y:r.top-s.top,w:r.width,h:r.height};},p=fpack.map(b);
 return{packs:p,tag:b(ftag[1]),hi:Math.min(p[0].y,p[1].y),lo:Math.max(p[0].y,p[1].y),knobLeft:p[1].x+p[1].w*.3,tall:innerWidth/innerHeight<.8};}
const place=(e,x,y,w,h)=>{e.style.transform=`translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;if(w){e.style.width=w.toFixed(1)+'px';e.style.height=h.toFixed(1)+'px';}};
function label(){ // labels and touch areas follow the objects
 if(!now)return;const r=where(),less=now.a.grams-now.b.grams,p=r.packs[1];
 r.packs.forEach((k,s)=>place(grab[s],k.x-6,k.y-6,k.w+12,k.h+10));place(tag,r.tag.x,r.tag.y,r.tag.w,r.tag.h);
 if(!r.tall){const h=Math.max(104,r.tag.h+8),y=r.tag.y-4;if(chart.dataset.at!==y+'/'+h){chart.dataset.at=y+'/'+h;chart.style.top=y+'px';chart.style.height=h+'px';curve();}}else if(chart.dataset.at){delete chart.dataset.at;chart.style.top=chart.style.height='';curve();}
 place(price,Math.max(6,Math.min(shelf.clientWidth-price.offsetWidth-6,r.tag.x+r.tag.w/2-price.offsetWidth/2)),r.tag.y+r.tag.h+(r.tall?9:12));
 const off=!less||!view||(auto&&auto.full);gap.classList.toggle('off',!!off);
 if(!off){const t=less>0?'gone':'extra',above=(r.knobTop||0)-r.hi,roomy=less>0&&above>gap.offsetHeight+10,s=Math.abs(less)+(above>34||less<0?' g ':' g\n')+t;gap.classList.toggle('extra',less<0);if(gap.textContent!==s)gap.textContent=s;
  if(less<0)place(gap,p.x+p.w/2-gap.offsetWidth/2,(r.hi+r.lo)/2-gap.offsetHeight/2+(r.body-r.hi>40?8:0));else if(roomy)place(gap,p.x+p.w/2-gap.offsetWidth/2,r.hi+above/2-gap.offsetHeight/2);else place(gap,Math.max(4,(p.x+r.knobLeft)/2-gap.offsetWidth/2),(r.hi+r.lo)/2-gap.offsetHeight/2);}
 const under=r.tall&&view&&hint.textContent==='Drag';hint.classList.toggle('under',under);
 if(under)place(hint,p.x+p.w/2-hint.offsetWidth/2,r.body+16);else if(hint.textContent==='Drag')place(hint,p.x+p.w/2-hint.offsetWidth/2,p.y-hint.offsetHeight-12);else place(hint,r.tag.x+r.tag.w/2-hint.offsetWidth/2,r.tag.y-hint.offsetHeight-8);}
// One hint at a time: first the pack, then the tag.
function nudge(){if(!now){hint.classList.remove('on');return;}const t=!used.drag?'Drag':!used.flip?'Turn me over':'';if(t&&hint.textContent!==t){hint.textContent=t;label();}hint.classList.toggle('on',!!t&&!auto&&!held);}

// ---- changing things: every control goes through the form ----
function put(f,v,mode){v=Math.round(v);if(v===f.valueAsNumber)return;how=mode;f.value=v;form.dispatchEvent(new Event('input',{bubbles:true}));how=null;}
const setWeight=(s,g,mode)=>put(weight[s],Math.max(1,Math.min(MOST,g)),mode);
form.addEventListener('input',()=>{endAuto();if(!how)before=null;show(read(),how||'type');});
form.addEventListener('reset',()=>{endAuto();small=0;before=null;turnTag(false);show(read(),'slam');});
// A tap on the later pack refills it, and the next tap shrinks it again.
function tap(s){if(!now)return;const a=now.a.grams,b=now.b.grams;if(!s){view&&view.nod(0);return;}
 if(b!==a){if(b<a)small=b;setWeight(1,a,'refill');view&&view.snap();}else setWeight(1,small&&small<a?small:Math.max(1,a*.8),'slam');}
grab.forEach((g,s)=>{
 g.addEventListener('pointerdown',e=>{if(e.button||!now||held)return;e.preventDefault();endAuto(true);used.drag=true;hint.classList.remove('on');g.setPointerCapture(e.pointerId);press[s].focus({preventScroll:true});
  held={s,y:e.clientY,g:gramsOf(now)[s],t:performance.now(),moved:false,id:e.pointerId,per:view?view.perCandy():innerHeight*.38/CAP};g.classList.add('held','ptr');view&&view.grip(s);});
 g.addEventListener('pointermove',e=>{if(!held||!now||e.pointerId!==held.id)return;const dy=e.clientY-held.y;if(Math.abs(dy)>5)held.moved=true;if(!held.moved)return;
  const k=stepOf(),raw=held.g-dy/held.per*candy,other=gramsOf(now)[1-s];let v=Math.round(raw/k)*k;if(Math.abs(raw-other)<k*1.3)v=other;v=Math.max(lowest(),Math.min(highest(),v));
  if(v!==gramsOf(now)[s]){setWeight(s,v,'drag');if(v===other){view&&view.snap();navigator.vibrate&&navigator.vibrate(12);}}});
 const drop=e=>{if(!held||e.pointerId!==held.id)return;const t=!held.moved&&e.type==='pointerup'&&performance.now()-held.t<500;held=null;g.classList.remove('held');view&&view.grip(-1);quiet=0;if(t)tap(s);else if(still.matches&&now)show(now,'type');};
 g.addEventListener('pointerup',drop);g.addEventListener('pointercancel',drop);g.addEventListener('mousedown',e=>e.preventDefault());
 const p=press[s];
 p.addEventListener('keydown',e=>{g.classList.remove('ptr');if(!now||e.altKey||e.ctrlKey||e.metaKey)return;const k=stepOf(),b=gramsOf(now)[s],other=gramsOf(now)[1-s];let v;
  switch(e.key){case'ArrowDown':case'ArrowLeft':v=Math.ceil(b/k-1)*k;break;case'ArrowUp':case'ArrowRight':v=Math.floor(b/k+1)*k;break;case'PageDown':v=b-10*k;break;case'PageUp':v=b+10*k;break;case'Home':v=lowest();break;case'End':v=highest();break;
   case'Enter':case' ':e.preventDefault();endAuto();used.drag=true;if(!e.repeat)tap(s);return;default:return;}
  e.preventDefault();endAuto();used.drag=true;quiet=0;if((b-other)*(v-other)<0&&e.key!=='Home'&&e.key!=='End')v=other;setWeight(s,Math.max(lowest(),Math.min(highest(),v)),'key');});
 p.addEventListener('input',()=>{if(!now)return;endAuto();setWeight(s,p.valueAsNumber,'key');});
});
// The tag turns over.
function turnTag(on){turned=on;if(view)view.flip(on);if(now){flat(words(now),counts(now));show(now,'type');}}
tag.addEventListener('click',()=>{endAuto();used.flip=true;quiet=0;turnTag(!turned);});
// The later price: down, up, and straight to the price that matches the earlier pack.
function priceStep(){const t=Math.max(now.a.cents,1)/40,e=10**Math.floor(Math.log10(t));for(const k of[1,2,5,10])if(k*e>=t*.999)return Math.max(1,Math.round(k*e));}
function nudgePrice(d){if(!now)return;endAuto();quiet=0;const c=now.b.cents,k=priceStep(),f=fairPrice(now);let v=d<0?Math.ceil(c/k-1)*k:Math.floor(c/k+1)*k;if((c-f)*(v-f)<0)v=f;before=null;put(later,Math.max(0,Math.min(DEAREST,v)),'key');if(v===f&&view)view.snap();}
for(const[id,d]of[['down',-1],['up',1]]){let t=0;const b=$(id),stop=()=>{clearTimeout(t);t=0;};
 b.addEventListener('click',e=>{if(!b.ran||!e.detail)nudgePrice(d);b.ran=false;});
 b.addEventListener('pointerdown',e=>{if(e.button)return;b.ran=false;const again=()=>{b.ran=true;nudgePrice(d);t=setTimeout(again,90);};t=setTimeout(again,420);});
 for(const k of['pointerup','pointercancel','pointerleave','blur'])b.addEventListener(k,stop);}
fair.addEventListener('click',()=>{if(!now)return;endAuto();quiet=0;const f=fairPrice(now);if(now.b.cents!==f){if(before===null)before=now.b.cents;put(later,f,'key');view&&view.snap();}else if(before!==null){const c=before;before=null;put(later,c,'key');}});

// ---- undo, redo, save ----
const names=['aPrice','aWeight','bPrice','bWeight'],values=()=>names.map(n=>field(n).valueAsNumber);
let past=[],at=-1,wait=0;
function commit(){clearTimeout(wait);wait=0;const q=read();if(!q)return;const v=values();if(at<0||String(past[at])!==String(v)){past=past.slice(Math.max(0,at-60),at+1);past.push(v);at=past.length-1;}buttons();}
// A change counts once it settles, so one drag is one step.
function keep(){clearTimeout(wait);if(!playing&&!auto)wait=setTimeout(()=>{wait=0;if(held)keep();else commit();},350);}
function buttons(){$('undo').disabled=at<=0;$('redo').disabled=at>=past.length-1;}
function setAll(v){const old=now?now.b.grams:0;before=null;how=v[3]<old?'slam':'refill';names.forEach((n,i)=>{field(n).value=v[i];});form.dispatchEvent(new Event('input',{bubbles:true}));how=null;}
function go(d){stopPlay();endAuto();commit();if(!past[at+d])return;at+=d;setAll(past[at]);clearTimeout(wait);buttons();}
$('undo').addEventListener('click',()=>go(-1));$('redo').addEventListener('click',()=>go(1));
addEventListener('keydown',e=>{if(!(e.ctrlKey||e.metaKey)||e.altKey||e.target.matches('main input'))return;const k=e.key.toLowerCase();if(k==='z'||k==='y'){e.preventDefault();go(k==='y'||e.shiftKey?1:-1);}});

let mine=[];const KEY='receipt-lens-packs';
try{const m=JSON.parse(localStorage.getItem(KEY)||'[]');if(Array.isArray(m))mine=m.filter(x=>x&&Array.isArray(x.v)&&x.v.length===4&&x.v.every(Number.isSafeInteger)).slice(0,50);}catch{}
const store=()=>{try{localStorage.setItem(KEY,JSON.stringify(mine));}catch{}};
function list(){const ul=$('saved').querySelector('ul');ul.textContent='';$('saved').hidden=!mine.length;
 const rows=[];for(const m of mine)try{const q=make({cents:m.v[0],grams:m.v[1]},{cents:m.v[2],grams:m.v[3]});rows.push({m,q,rise:q.r.ratio===null?(q.r.delta>0?Infinity:0):q.r.ratio-1});}catch{}
 rows.sort((x,y)=>y.rise-x.rise);
 for(const{m,q}of rows){const w=words(q),li=document.createElement('li'),el=(t,c,s)=>{const e=document.createElement(t);if(c)e.className=c;if(s)e.textContent=s;return e;};
  const name=el('input');name.value=m.name;name.maxLength=40;name.setAttribute('aria-label','Name');name.addEventListener('change',()=>{m.name=name.value.trim()||m.name;name.value=m.name;store();});
  const open=el('button','open',`${w.priceA} for ${w.massA}, then ${w.priceB} for ${w.massB}`);open.type='button';open.addEventListener('click',()=>{stopPlay();endAuto();setAll(m.v);scrollTo({top:0,behavior:still.matches?'auto':'smooth'});});
  const drop=el('button','drop','×');drop.type='button';drop.setAttribute('aria-label','Remove '+m.name);drop.addEventListener('click',()=>{mine=mine.filter(x=>x!==m);store();list();});
  li.append(name,open,el('strong','',w.tone?w.big+(w.tone>0?' more':' less'):'Same cost'),drop);ul.append(li);}}
$('save').addEventListener('click',()=>{stopPlay();endAuto();const q=read(),b=$('save');if(!q)return;const v=values();if(!mine.some(m=>String(m.v)===String(v))){let n=mine.length+1;while(mine.some(m=>m.name==='Pack '+n))n++;mine.push({name:'Pack '+n,v});store();list();}
 b.textContent='Saved';clearTimeout(b.t);b.t=setTimeout(()=>{b.textContent='Save';},1600);});
list();

// ---- play: fill the later pack, shrink it to half, then put it back ----
function play(){if(!now)return;endAuto();commit();const a=now.a.grams,from=now.b.grams,half=Math.max(1,Math.round(a/2)),was=turned;used.drag=true;hint.classList.remove('on');
 if(still.matches){setWeight(1,half,'key');turnTag(true);return;}
 playing={from,was,start:0};$('play').classList.add('on');$('play').setAttribute('aria-label','Stop');$('play').lastElementChild.textContent='Stop';turnTag(true);setWeight(1,a,'refill');view&&view.snap();
 const me=playing,HOLD=900,RUN=3000,END=1500;let hit=false;
 // The 3D loop calls this just before it draws, so the shelf and the curve always agree.
 me.tick=t=>{if(!me.start)me.start=t;const s=t-me.start-HOLD;if(s<0)return;
  if(s<RUN){const u=s/RUN,e=u*u*(3-2*u),k=stepOf();setWeight(1,Math.max(half,Math.round((a-(a-half)*e)/k)*k),'drag');}
  else if(!hit){hit=true;setWeight(1,half,'drag');view&&view.snap();}
  else if(s>RUN+END){stopPlay();turnTag(was);setWeight(1,from,'refill');}};
 const alone=t=>{if(playing!==me||view)return;requestAnimationFrame(alone);me.tick(t);};requestAnimationFrame(alone);}
function stopPlay(){if(!playing)return;playing=null;$('play').classList.remove('on');$('play').setAttribute('aria-label','Play: shrink the later pack to half');$('play').lastElementChild.textContent='Play';quiet=0;keep();}
$('play').addEventListener('click',()=>{playing?stopPlay():play();});

$('own').addEventListener('click',e=>{e.preventDefault();form.scrollIntoView({block:innerHeight>700?'end':'start',behavior:still.matches?'auto':'smooth'});field('aPrice').focus({preventScroll:true});});
// A link that opens with the same four numbers. Nothing is stored anywhere.
$('link').addEventListener('click',async()=>{const q=read(),b=$('link');if(!q)return;history.replaceState(null,'',`#${q.a.cents}-${q.a.grams}-${q.b.cents}-${q.b.grams}`);
 try{await navigator.clipboard.writeText(location.href);b.textContent='Link copied';}catch{b.textContent='The link is in the address bar';}setTimeout(()=>{b.textContent='Copy a link to these numbers';},2500);});
{const m=/^#(\d{1,8})-(\d{1,6})-(\d{1,8})-(\d{1,6})$/.exec(location.hash);if(m){const f=[field('aPrice'),weight[0],later,weight[1]],old=f.map(i=>i.value);f.forEach((i,k)=>{i.value=+m[k+1];});if(!read())f.forEach((i,k)=>{i.value=old[k];});form.dispatchEvent(new Event('input'));}}

// ---- the opening: both packs full, the later one shrinks to its real weight, then its tag turns over and back ----
// Any touch, key or scroll ends it. Grabbing a pack keeps it as it is; anything else goes straight to the result.
function endAuto(grabbed){if(!auto)return;const full=auto.full;auto=null;if(full&&now){if(grabbed)setWeight(1,now.b.grams,'key');else show(read()||now,'slam');}}
const outside=e=>{if(playing&&!(e.target instanceof Element&&e.target.closest('#play'))&&e.type!=='scroll')stopPlay();if(auto&&!(e.target instanceof Element&&e.target.closest('.grab,.press,#tag,#price,#curve')))endAuto();};
for(const k of['pointerdown','keydown','wheel','touchstart'])addEventListener(k,outside,{passive:true,capture:true});
addEventListener('scroll',outside,{passive:true});
shelf.addEventListener('pointermove',e=>{if(view&&e.pointerType==='mouse')view.look(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2);});

// ---- running it ----
let last=0,seen=true,odd=false,slow=0,frames=0;
function frame(t){if(!view)return;requestAnimationFrame(frame);const dt=Math.min((t-last)/1000,.1);last=t;if(!seen||dt<=0)return;
 // Slow frames lower the drawing resolution. Text on the page stays sharp.
 if(++frames>4){slow+=dt;if(slow>1.5){if(slow/(frames-4)>.036)view.slower();slow=frames=0;}}
 if(playing)playing.tick(t);
 const busy=view.tick(dt);
 if(auto&&auto.go&&(auto.wait-=dt)<=0){const next=auto.steps.shift();if(next){auto.wait=next[0];next[1]();}if(auto&&!auto.steps.length){auto=null;keep();}}
 if(!busy&&!held&&!auto&&!playing)quiet+=dt;if(quiet>.3)nudge();
 odd=!odd;if(busy||held||auto||playing||quiet<1||odd){view.render();label();}}

async function start(){
 const q=read();if(!q)return;show(q,'type');commit();addEventListener('resize',()=>{if(view)view.resize();label();curve();});
 document.fonts.ready.then(()=>{label();curve();});
 if(!window.THREE||!window.Shelf3D)return nudge();
 try{
  await Promise.race([Promise.all([600,900].map(w=>document.fonts.load(w+' 80px Rubik'))),new Promise(f=>setTimeout(f,1500))]);
  const canvas=$('scene'),v=await window.Shelf3D(canvas,still.matches,document.querySelector('h1')),q=read()||now,touched=used.drag||used.flip||before!==null;
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();view=auto=null;shelf.classList.remove('live');show(read()||now,'type');});
  view=v;window.shelfStats=v.stats;v.flip(turned);
  if(still.matches||touched||scrollY>innerHeight*.5){show(q,'type');v.settle(...counts(q),words(q),Math.max(...counts(q)));if(still.matches){v.render();shelf.classList.add('live');label();return nudge();}}
  else{now=make(q.a,{cents:q.b.cents,grams:q.a.grams});press[1].value=now.b.grams;
   auto={full:true,go:false,wait:.75,steps:[[1.7,()=>{auto.full=false;show(read()||now,'slam');}],[2.5,()=>turnTag(true)],[.5,()=>turnTag(false)],[0,()=>{}]]};
   v.pour(...counts(now),words(now),()=>{if(auto)auto.go=true;});}
  v.tick(.001);v.render();shelf.classList.add('live');label();
  last=performance.now();new IntersectionObserver(e=>{seen=e[e.length-1].isIntersecting;}).observe(shelf);requestAnimationFrame(frame);
 }catch(e){console.warn('3D shelf unavailable, using the flat one.',e.message);view=null;shelf.classList.remove('live');nudge();}
}
start();
})();
