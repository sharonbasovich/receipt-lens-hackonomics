// Browser-independent visual-state regression. The real browser is tested separately.
const fs=require('fs'), path=require('path'), vm=require('vm'), assert=require('node:assert/strict'), {test}=require('node:test');
const root=path.join(__dirname,'..'),html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const core=html.split('<script type="module">')[1].split('</script>')[0],shelf=fs.readFileSync(path.join(root,'shelf.js'),'utf8');
function setup(){
 class E{
  constructor(){this.handlers={};this.style={};this.dataset={};this.attributes={};this.textContent='';this.value='';this.disabled=false;this.hidden=false;this.clientWidth=0;this.clientHeight=0;this.offsetHeight=10;this.offsetWidth=10;const c=new Set();this.classList={add:(...x)=>x.forEach(v=>c.add(v)),remove:(...x)=>x.forEach(v=>c.delete(v)),toggle:(k,v)=>{if(v===undefined)v=!c.has(k);v?c.add(k):c.delete(k);return v},contains:k=>c.has(k)};}
  addEventListener(k,f){(this.handlers[k]??=[]).push(f)}
  fire(k,e={}){for(const f of this.handlers[k]??[])f({preventDefault(){},...e,type:k,target:this})}
  click(){if(!this.disabled)this.fire('click')}
  setAttribute(k,v){this.attributes[k]=v}removeAttribute(k){delete this.attributes[k]}
  getBoundingClientRect(){return{left:0,top:0,width:100,height:100}}
  focus(){} querySelector(){return new E()} querySelectorAll(){return[]} matches(){return false} closest(){return null}
 }
 const ids={},el=id=>ids[id]??=new E(),pair=()=>[new E(),new E()],press=pair(),grab=pair(),packs=pair(),tags=pair();
 for(const x of [...packs,...tags,el('flat-number')]){x.firstElementChild=new E();x.lastElementChild=new E()}
 const fieldData={aPrice:['400',0,10000000],aWeight:['500',1,100000],bPrice:['400',0,10000000],bWeight:['400',1,100000]};
 const fields={};for(const [name,[value,lo,hi]] of Object.entries(fieldData)){const x=new E();Object.assign(x,{name,value,defaultValue:value});Object.defineProperties(x,{valueAsNumber:{get(){return String(this.value).trim()===''?NaN:Number(this.value)}},validity:{get(){const n=this.valueAsNumber;return{valid:Number.isInteger(n)&&n>=lo&&n<=hi}}}});fields[name]=x;}
 const form=el('receipts');form.elements={namedItem:k=>fields[k]};form.querySelectorAll=()=>Object.values(fields);form.dispatchEvent=e=>form.fire(e.type,e);
 const chart=el('curve'),svg=new E(),parts={};chart.clientWidth=300;chart.clientHeight=140;chart.querySelector=k=>k==='svg'?svg:(parts[k]??=new E());svg.querySelector=k=>parts[k]??=new E();const doc={getElementById:el,querySelector:k=>k==='#receipts'?form:new E(),querySelectorAll:k=>({'.press':press,'.grab':grab,'.fpack':packs,'.ftag':tags})[k]||[],fonts:{ready:Promise.resolve()}};
 const ctx={document:doc,window:{},Element:E,Event:class{constructor(type){this.type=type}},innerWidth:1440,innerHeight:900,matchMedia:()=>({matches:true}),addEventListener(){},setTimeout:()=>1,clearTimeout(){},localStorage:{getItem:()=>null,setItem(){}},location:{hash:''},console,performance:{now:()=>0},navigator:{}};
 vm.createContext(ctx);vm.runInContext(core,ctx,{timeout:1000});vm.runInContext(shelf,ctx,{timeout:1000});
 return{el,fields,form,press,tags,packs,parts,svg};
}
test('invalid input never restores the previous shelf price result when turning the tag',()=>{
 const {el,fields,form,press,tags,packs}=setup(),num=el('flat-number').firstElementChild;
 assert.equal(num.textContent,'25%');assert.equal(el('effect').textContent,'25% more for the same amount');
 fields.aPrice.value='';form.fire('input');
 assert.equal(el('effect').textContent,'Comparison unavailable');
 assert.equal(num.textContent,'?');
 assert.equal(tags[0].firstElementChild.textContent,'—');
 assert.equal(tags[1].firstElementChild.textContent,'—');
 assert.equal(packs[0].firstElementChild.textContent,'—');
 assert.ok(el('curve').classList.contains('invalid'));
 for(const x of ['tag','down','fair','up','play','save','link'])assert.equal(el(x).disabled,true,x);
 for(const p of press)assert.equal(p.disabled,true);
 el('tag').click();
 el('tag').fire('click'); // also reject synthetic dispatch, independent of native disabled behavior
 press[0].valueAsNumber=500;press[0].fire('input'); // ignore invalid-state slider dispatch
 assert.equal(num.textContent,'?','the shelf must not re-display the prior valid 25% while form is invalid');
 assert.equal(el('effect').textContent,'Comparison unavailable');
 assert.equal(el('download-note').disabled,true);
 fields.aPrice.value='400';form.fire('input');
 assert.equal(num.textContent,'25%');
 assert.equal(el('tag').disabled,false);assert.equal(el('play').disabled,false);
 assert.ok(!el('curve').classList.contains('invalid'));
 for(const p of press)assert.equal(p.disabled,false);
});

test('tag flip and fair price agree with core; reset restores both after invalid edit',()=>{
 const {el,fields,form,tags}=setup(),num=el('flat-number').firstElementChild;
 el('tag').click();assert.equal(tags[1].firstElementChild.textContent,'$5.00');
 el('fair').click();assert.equal(fields.bPrice.value,320);assert.equal(el('effect').textContent,'Same cost for the same amount');assert.equal(num.textContent,'Same cost');
 fields.bWeight.value='0';form.fire('input');assert.equal(num.textContent,'?');
 form.fire('reset');assert.equal(num.textContent,'25%');assert.equal(el('effect').textContent,'25% more for the same amount');assert.equal(tags[1].firstElementChild.textContent,'$4.00');
});

test('chart plots typed low weights on truthful integer axes, with exact hover coordinates and labels',()=>{
 const q=setup(), {parts,svg,fields,form}=q;
 function set(a,ag,b,bg){for(const [key,value] of Object.entries({aPrice:a,aWeight:ag,bPrice:b,bWeight:bg}))fields[key].value=String(value);form.fire('input');}
 function point(){return [Number(parts['.dot'].attributes.cx),Number(parts['.dot'].attributes.cy)];}
 function hover(x){svg.fire('pointermove',{clientX:x,pointerType:'mouse'});return [Number(parts['.gdot'].attributes.cx),Number(parts['.gdot'].attributes.cy),parts['.gval'].textContent];}
 set(400,500,400,400);assert.equal(parts['.x1'].textContent,'150 g');assert.ok(point()[0]<295);
 for(const [g,label] of [[150,'≈$13.33'],[100,'$20.00'],[1,'$2000.00']]){
  set(400,500,400,g);assert.equal(parts['.x1'].textContent,g+' g');assert.equal(parts['.val'].textContent,label);
  assert.deepEqual(point(),[295,10]);assert.ok(parts['.line'].attributes.d.endsWith('L295.0 10.0'));
  assert.deepEqual(hover(295),[295,10,g+' g: '+label]);
 }
 set(1,1,1,1);assert.equal(parts['.x1'].textContent,'1 g');assert.equal(parts['.val'].textContent,'$0.01');assert.equal(hover(295)[2],'1 g: $0.01');
 set(1,1,1,100000);assert.equal(hover(5)[2],'100000 g: under $0.01');assert.equal(hover(5)[0],5);
 const off=hover(999);assert.equal(off[0],295);assert.equal(off[2],'1 g: $0.01');
});