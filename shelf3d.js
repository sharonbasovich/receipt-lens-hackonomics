// The 3D shelf. It draws whatever shelf.js hands it and works nothing out itself:
// how many candies are in each pack, and the finished text for the tags and the big number.
(function(){
'use strict';
const T=window.THREE;
const CAP=625, R=.134;                 // candies a pack can hold, and their radius
const PER=.0067, FLOOR=.07;            // pack height per candy: the poured pile rises in a straight line
const PX=[-1.55,1.55], PW=2.2, PD=1.3, LID=.36;
const EDGE=1.32, LIP=.1;               // front edge of the shelf and its small lip
const IN=0, OUT=1, BACK=2, GONE=3, POUR=4, NONE=5;
const YELLOW='#ffe14a', PAPER='#f6f1e7', INK='#101314', MINT='#7ff5c0';
const fill=n=>FLOOR+PER*n, clamp=(v,a,b)=>Math.min(b,Math.max(a,v)), mix=(a,b,t)=>a+(b-a)*t;
let seed=11; const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};

const quad='varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';

window.Shelf3D=async function(canvas,still,headline){
 const renderer=new T.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance',alpha:false});
 renderer.outputColorSpace=T.LinearSRGBColorSpace; renderer.toneMapping=T.NoToneMapping;
 renderer.shadowMap.enabled=true; renderer.shadowMap.type=T.PCFShadowMap; renderer.shadowMap.autoUpdate=false;
 renderer.info.autoReset=false;
 const scene=new T.Scene(), cam=new T.PerspectiveCamera(30,1,1,80);

 // ---------- light ----------
 // Reflections come from a small made-up room of shop lights.
 {const room=new T.Scene(), bar=(w,h,x,y,z,c,k)=>{const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({color:new T.Color(c).multiplyScalar(k),side:T.DoubleSide}));m.position.set(x,y,z);m.lookAt(0,0,0);room.add(m);};
  bar(9,.7,-2,7,5,'#ffffff',16);bar(9,.5,3,8,1,'#fff2e0',12);bar(1,7,-9,2,3,'#ff5b80',4);bar(.8,8,9,3,4,'#9fe8ff',5);bar(14,3,0,-6,4,'#ff3b66',.8);
  const pm=new T.PMREMGenerator(renderer);scene.environment=pm.fromScene(room,.015).texture;scene.environmentIntensity=.55;}
 const key=new T.DirectionalLight('#fff4e6',2.6);key.position.set(-5,10,8);key.target.position.set(1,.5,0);
 key.castShadow=true;key.shadow.mapSize.set(2048,1024);key.shadow.bias=-.0006;key.shadow.normalBias=.02;
 Object.assign(key.shadow.camera,{left:-6,right:7,top:4.6,bottom:-4,near:2,far:26});key.shadow.radius=2.2;
 scene.add(key,key.target);

 // ---------- the aisle behind, drawn once and blurred ----------
 const aisle={value:null}, aisleShift={value:new T.Vector2()}, aisleDim={value:1};
 const back=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({depthWrite:false,depthTest:false,uniforms:{t:aisle,o:aisleShift,dim:aisleDim},
  vertexShader:quad,fragmentShader:'varying vec2 vUv;uniform sampler2D t;uniform vec2 o;uniform float dim;void main(){gl_FragColor=vec4(texture2D(t,(vUv-.5)*.96+.5+o).rgb*dim,1.);}'}));
 back.frustumCulled=false;back.renderOrder=-10;scene.add(back);
 const aisleScene=new T.Scene();
 {const n=2*6*44, boxes=new T.InstancedMesh(new T.BoxGeometry(1,1,1),new T.ShaderMaterial({
   vertexShader:'varying vec3 vC;varying vec3 vP;varying vec3 vN;varying float vZ;void main(){vC=instanceColor;vP=position;vN=normal;vec4 p=modelViewMatrix*instanceMatrix*vec4(position,1.);vZ=-p.z;gl_Position=projectionMatrix*p;}',
   fragmentShader:'varying vec3 vC;varying vec3 vP;varying vec3 vN;varying float vZ;void main(){float l=mix(.12,1.,smoothstep(-.5,.5,vP.y))*(.55+.45*abs(vN.x));gl_FragColor=vec4(vC*l*exp(-vZ*.028),1.);}'}),n);
  const m=new T.Matrix4(),c=new T.Color(),hues=[.52,.56,.5,.08,.98,.12,.33];let k=0;
  for(const side of[-1,1])for(let row=0;row<6;row++)for(let i=0;i<44;i++){const h=.8+rnd()*.75;
   m.makeScale(1.5,h,.75+rnd()*.12).setPosition(side*(6.2+rnd()*.12),-5+row*1.95+h/2,-4-i*1);boxes.setMatrixAt(k,m);
   boxes.setColorAt(k++,c.setHSL(hues[rnd()*hues.length|0],.55,.05+rnd()*.13));}
  aisleScene.add(boxes);
  const glow=(w,h,x,y,z,col,p)=>{const q=new T.Mesh(new T.BoxGeometry(w,h,p),new T.MeshBasicMaterial({color:new T.Color(col).multiplyScalar(1)}));q.position.set(x,y,z);aisleScene.add(q);return q;};
  for(const side of[-1,1])for(let row=0;row<7;row++)glow(.05,.07,side*5.4,-5.08+row*1.95,-26,row%2?'#8fd3e0':'#bfeaf2',44).material.color.multiplyScalar(.75);
  for(let i=0;i<9;i++)glow(5.2,.1,0,7.4,-7-i*5,'#eafcff',.5).material.color.multiplyScalar(1.6*Math.exp(-i*.16));
  const ground=new T.Mesh(new T.PlaneGeometry(12,50),new T.ShaderMaterial({vertexShader:'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
   fragmentShader:'varying vec3 p;void main(){float bars=pow(.5+.5*cos(p.y*1.2566),6.);gl_FragColor=vec4(vec3(.02,.05,.06)+vec3(.10,.17,.19)*bars*smoothstep(3.5,0.,abs(p.x)),1.);}'}));
  ground.rotation.x=-Math.PI/2;ground.position.set(0,-5.1,-27);aisleScene.add(ground);}

 // ---------- the shelf ----------
 const std=(o)=>new T.MeshStandardMaterial(o);
 const board=new T.Mesh(new T.BoxGeometry(40,.12,3.2),std({color:'#1a2225',roughness:.34,metalness:.35}));board.position.set(0,-.06,EDGE-1.6);board.receiveShadow=true;scene.add(board);
 const front=new T.Mesh(new T.BoxGeometry(40,5,.1),std({color:'#0d1214',roughness:.5,metalness:.5}));front.position.set(0,-2.5+LIP*.4,EDGE+.02);front.receiveShadow=true;scene.add(front);
 const pulse={value:9}, heat={value:0}, time={value:0};
 const strip=new T.Mesh(new T.BoxGeometry(40,.045,.05),new T.ShaderMaterial({uniforms:{pulse,heat},vertexShader:'varying float x;void main(){x=position.x;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:'varying float x;uniform float pulse,heat;void main(){float d=abs(abs(x-1.55)-pulse*16.);vec3 c=vec3(1.,.93,.9)*1.1+vec3(3.4,1.3,.5)*exp(-d*d*.9)*exp(-pulse*2.);gl_FragColor=vec4(c,1.);}'}));
 strip.position.set(0,LIP*.4+.02,EDGE+.075);scene.add(strip);
 // Candy light and number light spilling on the shelf top.
 const spill=new T.Mesh(new T.PlaneGeometry(40,3.2),new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{heat,on:{value:0},num:{value:new T.Vector3(5,-.9,0)}},
  vertexShader:'varying vec2 p;void main(){vec4 w=modelMatrix*vec4(position,1.);p=w.xz;gl_Position=projectionMatrix*viewMatrix*w;}',
  fragmentShader:'varying vec2 p;uniform float heat,on;uniform vec3 num;float g(vec2 c){vec2 d=(p-c)/vec2(1.75,1.05);return exp(-dot(d,d));}void main(){vec3 c=vec3(1.,.07,.14)*(g(vec2(-1.55,0.))*.6+g(vec2(1.55,0.))*(.6+heat*1.6))*on;vec2 d=(p-num.xy)/vec2(2.1,.9);c+=vec3(1.,.72,.1)*exp(-dot(d,d))*.34*num.z;gl_FragColor=vec4(c,1.);}'}));
 spill.rotation.x=-Math.PI/2;spill.position.set(0,.004,EDGE-1.6);scene.add(spill);

 // ---------- candy ----------
 const PILE=(()=>{const s=atob(window.PILE),b=new Uint8Array(s.length);for(let i=0;i<b.length;i++)b[i]=s.charCodeAt(i);const q=new Int16Array(b.buffer),f=new Float32Array(q.length);for(let i=0;i<f.length;i++)f[i]=q[i]/32767*8;return f;})();
 const N=CAP*2, slot=new Float32Array(N*3), pos=new Float32Array(N*3), vel=new Float32Array(N*3), from=new Float32Array(N*3);
 const st=new Uint8Array(N).fill(NONE), t0=new Float32Array(N), dur=new Float32Array(N), rest=new Float32Array(N), tint=new Float32Array(N*3);
 {const c=new T.Color(),set=['#ff2a4f','#ff2a4f','#f7184a','#ff4a4a','#ff3d74','#ff3d74','#ff6a55','#ffd9c9'];
  for(let i=0;i<N;i++){const s=i<CAP?0:1,k=i-s*CAP,f=s?-1:1;slot[i*3]=PX[s]+PILE[k*3]*f;slot[i*3+1]=PILE[k*3+1];slot[i*3+2]=PILE[k*3+2];
   const r=rnd();c.set(set[r>.965?7:(rnd()*7|0)]);tint[i*3]=c.r;tint[i*3+1]=c.g;tint[i*3+2]=c.b;}}
 function candyMaterial(){const m=std({color:'#fff',roughness:.16,metalness:0,envMapIntensity:1});
  m.onBeforeCompile=s=>{s.uniforms.heat=heat;
   s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute vec2 aLit;varying vec2 vLit;').replace('#include <begin_vertex>','#include <begin_vertex>\nvLit=aLit;');
   s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec2 vLit;uniform float heat;')
    .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n{vec3 v=normalize(vViewPosition);float back=pow(clamp(dot(normal,normalize(vec3(.42,-.72,.42))),0.,1.),2.2);float rim=pow(1.-clamp(dot(normal,v),0.,1.),2.4);totalEmissiveRadiance+=diffuseColor.rgb*(.10+1.15*back+.5*rim)*vLit.y*(1.+heat*2.5*step(1.05,vLit.y))+vec3(1.,.45,.2)*back*back*.35*vLit.y;}')
    .replace('#include <opaque_fragment>','outgoingLight*=vLit.x;\n#include <opaque_fragment>');};
  return m;}
 const ball=new T.IcosahedronGeometry(R,2);{const p=ball.attributes.position,n=ball.attributes.normal;for(let i=0;i<p.count;i++)n.setXYZ(i,p.getX(i)/R,p.getY(i)/R,p.getZ(i)/R);}
 const swarm=cast=>{const g=ball.clone(),lit=new T.InstancedBufferAttribute(new Float32Array(N*2),2);g.setAttribute('aLit',lit);const m=new T.InstancedMesh(g,candyMaterial(),N);m.instanceMatrix.setUsage(T.DynamicDrawUsage);m.setColorAt(0,new T.Color());m.frustumCulled=false;m.castShadow=cast;m.receiveShadow=true;m.count=0;scene.add(m);return m;};
 const piled=swarm(false), loose=swarm(true);
 function put(m,k,i,shade,glow){const a=m.instanceMatrix.array,o=k*16,c=m.instanceColor.array,l=m.geometry.attributes.aLit.array;a.fill(0,o,o+16);a[o]=a[o+5]=a[o+10]=a[o+15]=1;a[o+12]=pos[i*3];a[o+13]=pos[i*3+1];a[o+14]=pos[i*3+2];c[k*3]=tint[i*3];c[k*3+1]=tint[i*3+1];c[k*3+2]=tint[i*3+2];l[k*2]=shade;l[k*2+1]=glow;}
 const flush=m=>{m.instanceMatrix.needsUpdate=m.instanceColor.needsUpdate=m.geometry.attributes.aLit.needsUpdate=true;};

 // ---------- the packs ----------
 const canvasText=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;return{c,g:c.getContext('2d'),t};};
 const font=(g,w,px)=>{g.font=`${w} ${px}px Rubik, system-ui, sans-serif`;};
 const fit=(g,s,w,px,max)=>{font(g,w,px);const m=g.measureText(s).width;if(m>max)font(g,w,px*max/m);};
 const glassGeo=new T.RoundedBoxGeometry(PW+.06,1,PD+.06,5,.13), lidGeo=new T.RoundedBoxGeometry(PW+.16,LID,PD+.16,4,.09);
 const lidMat=std({color:'#f6efe2',roughness:.24,emissive:'#f6efe2',emissiveIntensity:.2});
 const glassShader=(side)=>new T.ShaderMaterial({transparent:true,depthWrite:false,side,blending:T.AdditiveBlending,uniforms:{h:{value:1},hot:{value:0}},
  vertexShader:'uniform float h;varying vec3 vN,vV,vP;void main(){vec3 p=position;p.y+=p.y>0.?h-.5:.5;vec4 w=modelMatrix*vec4(p,1.);vP=p;vN=normalize(mat3(modelMatrix)*normal);vV=normalize(cameraPosition-w.xyz);gl_Position=projectionMatrix*viewMatrix*w;}',
  fragmentShader:`uniform float h,hot;varying vec3 vN,vV,vP;
  float bar(vec3 r,vec3 d,vec3 u,float a,float b){vec3 s=cross(d,u);return smoothstep(a,a*.6,abs(dot(r,s)))*smoothstep(b,b*.6,abs(dot(r,u)))*step(0.,dot(r,d));}
  void main(){vec3 n=normalize(vN)*(gl_FrontFacing?1.:-1.),v=normalize(vV);float f=pow(1.-abs(dot(n,v)),3.);vec3 r=reflect(-v,n);
  float s=bar(r,normalize(vec3(-.55,.12,.8)),vec3(0,1,0),.05,.8)*.16+bar(r,normalize(vec3(-.35,.1,.9)),vec3(0,1,0),.012,.8)*.22+bar(r,normalize(vec3(0,.75,.6)),normalize(vec3(0,.6,-.75)),.9,.07)*.9;
  vec3 c=vec3(1.,.95,.95)*(f*.42+s)+vec3(1.,.2,.3)*hot*(.25+f*2.)*smoothstep(h-1.3,h,vP.y);gl_FragColor=vec4(c${side===T.BackSide?'*.5':''},1.);}`});
 const packs=[0,1].map(s=>{
  const g=new T.Group();g.position.x=PX[s];scene.add(g);
  const inner=new T.Mesh(glassGeo,glassShader(T.BackSide)),outer=new T.Mesh(glassGeo,glassShader(T.FrontSide));inner.renderOrder=1;outer.renderOrder=5;inner.frustumCulled=outer.frustumCulled=false;g.add(inner,outer);
  const block=new T.Mesh(new T.BoxGeometry(PW,1,PD),new T.MeshBasicMaterial({colorWrite:false,depthWrite:false}));block.castShadow=true;g.add(block);
  const lid=new T.Group();g.add(lid);const cap=new T.Mesh(lidGeo,lidMat);cap.position.y=LID/2;cap.castShadow=cap.receiveShadow=true;lid.add(cap);
  const txt=canvasText(512,96),face=new T.Mesh(new T.PlaneGeometry(1.92,.36),new T.MeshBasicMaterial({map:txt.t,transparent:true,depthWrite:false}));face.position.set(0,LID/2,(PD+.16)/2+.004);face.renderOrder=6;lid.add(face);
  return{g,inner,outer,block,lid,txt,n:0,show:0,word:'',jolt:0,joltV:0,drop:0};
 });
 // The big button on the later pack: the one thing to press.
 const plunger=new T.Group();packs[1].lid.add(plunger);
 const btnMat=std({color:YELLOW,roughness:.22,emissive:YELLOW,emissiveIntensity:.42});
 {const rod=new T.Mesh(new T.CylinderGeometry(.16,.2,.26,20),std({color:'#20292c',roughness:.3,metalness:.8}));rod.position.y=LID+.1;rod.castShadow=true;
  const knob=new T.Mesh(new T.RoundedBoxGeometry(1.24,.34,.86,5,.16),btnMat);knob.position.y=LID+.4;knob.castShadow=true;
  const a=canvasText(256,96);a.g.fillStyle=INK;for(const[x,f]of[[92,-1],[164,1]]){a.g.beginPath();a.g.moveTo(x,48+f*26);a.g.lineTo(x-26,48-f*16);a.g.lineTo(x+26,48-f*16);a.g.fill();}a.t.needsUpdate=true;
  const icon=new T.Mesh(new T.PlaneGeometry(.72,.27),new T.MeshBasicMaterial({map:a.t,transparent:true,depthWrite:false}));icon.position.set(0,LID+.4,.436);icon.renderOrder=6;plunger.add(rod,knob,icon);}

 // Where the pack used to reach: a thin line from the earlier lid, and the outline of what's missing.
 const ghost=new T.Mesh(new T.BoxGeometry(1,1,1),new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,uniforms:{dim:{value:new T.Vector3(1,1,1)},on:{value:0},px:{value:.01}},
  vertexShader:'varying vec3 p;uniform vec3 dim;void main(){p=position*dim;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}',
  fragmentShader:'varying vec3 p;uniform vec3 dim;uniform float on,px;void main(){vec3 d=dim*.5-abs(p);float a=min(max(d.x,d.y),min(max(d.y,d.z),max(d.x,d.z)));float e=smoothstep(px*2.6,px*1.2,a);float hatch=smoothstep(.42,.5,abs(fract((p.x+p.y+p.z)*3.2)-.5));gl_FragColor=vec4((vec3(1.,.32,.45)*e*1.7+vec3(1.,.16,.3)*(.045+hatch*.10))*on,1.);}'}));
 ghost.renderOrder=4;scene.add(ghost);
 const line=new T.Mesh(new T.PlaneGeometry(1,.02),new T.MeshBasicMaterial({color:new T.Color(PAPER).multiplyScalar(1.2),transparent:true,opacity:0,depthWrite:false}));line.renderOrder=4;scene.add(line);

 // ---------- price tags and the big number ----------
 const plate=new T.PlaneGeometry(2.5,.99);
 const tags=[0,1].map(s=>{const x=canvasText(768,304),m=new T.Group(),f=new T.Mesh(plate,new T.MeshBasicMaterial({map:x.t,transparent:true,color:new T.Color().setScalar(.88)}));m.add(f);m.position.set(PX[s],-.62,EDGE+.13);scene.add(m);return{x,m,key:'',kick:0};});
 // The later tag turns over. Its back says what the earlier amount would cost now.
 const rear=canvasText(768,304);let rearKey='',turn=0,turnV=0,turnTo=0,turned=false;
 {const b=new T.Mesh(plate,new T.MeshBasicMaterial({map:rear.t,transparent:true}));b.rotation.x=Math.PI;tags[1].m.add(b);}
 function drawRear(price,note){const k=price+note;if(k===rearKey)return;rearKey=k;const g=rear.g;g.clearRect(0,0,768,304);g.fillStyle=YELLOW;g.beginPath();g.roundRect(4,4,760,296,30);g.fill();g.fillStyle='#0b0e0f';g.beginPath();g.roundRect(14,14,740,276,22);g.fill();
  g.fillStyle=YELLOW;g.textAlign='center';g.textBaseline='alphabetic';fit(g,price,900,176,690);g.fillText(price,384,172);g.fillStyle=PAPER;fit(g,note,700,60,690);g.fillText(note,384,252);rear.t.needsUpdate=true;}
 function drawTag(s,price,unit,flash){const t=tags[s],k=price+unit+flash;if(k===t.key)return;t.key=k;const g=t.x.g;g.clearRect(0,0,768,304);
  g.fillStyle=YELLOW;g.beginPath();g.roundRect(4,4,760,296,30);g.fill();g.fillStyle=INK;g.textAlign='center';g.textBaseline='alphabetic';fit(g,price,900,176,700);g.fillText(price,384,164);
  g.fillStyle=flash?'#fff':INK;g.beginPath();g.roundRect(20,196,728,88,18);g.fill();g.fillStyle=flash?INK:YELLOW;fit(g,unit,700,64,690);g.fillText(unit,384,262);t.x.t.needsUpdate=true;}
 const numTex=canvasText(1024,512),num=new T.Mesh(new T.PlaneGeometry(1,.5),new T.MeshBasicMaterial({map:numTex.t,transparent:true,depthWrite:false}));num.renderOrder=0;scene.add(num);
 let numKey='',numKick=0,numKickV=0,numOn=0;
 function drawNumber(w){const k=w.big+w.small+w.tone;if(k===numKey)return;numKey=k;const g=numTex.g;g.clearRect(0,0,1024,512);g.textAlign='center';g.textBaseline='alphabetic';
  g.fillStyle=w.tone>0?YELLOW:w.tone<0?MINT:PAPER;g.letterSpacing=w.big.length<6?'-14px':'-4px';fit(g,w.big,900,w.big.length<6?390:250,960);g.fillText(w.big,505,372);g.letterSpacing='0px';g.fillStyle=PAPER;fit(g,w.small,600,72,980);g.fillText(w.small,512,482);numTex.t.needsUpdate=true;}

 // ---------- drawing: scene, glow, final ----------
 const rt=(w,h,o)=>new T.WebGLRenderTarget(w,h,Object.assign({type:T.HalfFloatType,depthBuffer:false},o));
 let main=rt(4,4,{depthBuffer:true,samples:4}),g1=[rt(4,4),rt(4,4)],g2=[rt(4,4),rt(4,4)];
 const flatCam=new T.OrthographicCamera(-1,1,1,-1,0,1),pass=(u,f)=>{const m=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({uniforms:u,vertexShader:quad,fragmentShader:'varying vec2 vUv;'+f,depthTest:false,depthWrite:false}));m.frustumCulled=false;const s=new T.Scene();s.add(m);return{s,u};};
 const bright=pass({t:{value:null},px:{value:new T.Vector2()},cut:{value:.92}},'uniform sampler2D t;uniform vec2 px;uniform float cut;vec3 b(vec2 o){vec3 c=min(texture2D(t,vUv+o*px).rgb,vec3(6.));float l=max(c.r,max(c.g,c.b));return c*max(l-cut,0.)/max(l,.001);}void main(){gl_FragColor=vec4((b(vec2(-1,-1))+b(vec2(1,-1))+b(vec2(-1,1))+b(vec2(1,1)))*.25,1.);}');
 const blur=pass({t:{value:null},d:{value:new T.Vector2()}},'uniform sampler2D t;uniform vec2 d;void main(){vec3 c=texture2D(t,vUv).rgb*.227;c+=(texture2D(t,vUv+d*1.385).rgb+texture2D(t,vUv-d*1.385).rgb)*.316;c+=(texture2D(t,vUv+d*3.231).rgb+texture2D(t,vUv-d*3.231).rgb)*.0703;gl_FragColor=vec4(c,1.);}');
 const final=pass({t:{value:null},a:{value:null},b:{value:null},heat,time,asp:{value:1}},'uniform sampler2D t,a,b;uniform float heat,time,asp;float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}void main(){vec3 c=texture2D(t,vUv).rgb;c+=texture2D(a,vUv).rgb*(.42+heat*.3)+texture2D(b,vUv).rgb*(.5+heat*.6);vec2 q=(vUv-vec2(.5,.52))*vec2(min(asp,1.25),1.);c*=1.-.62*smoothstep(.32,.95,length(q));c*=mix(.45,1.,smoothstep(0.,.13,vUv.y));c=max(c,0.);vec3 k=max(c-.72,0.);c=min(c,.72)+k/(1.+k*1.9);c=mix(c*12.92,1.055*pow(max(c,1e-5),vec3(1./2.4))-.055,step(.0031308,c));gl_FragColor=vec4(c+(h(gl_FragCoord.xy)-.5)/170.,1.);}');
 const run=(p,to)=>{renderer.setRenderTarget(to);renderer.render(p.s,flatCam);};
 function soften(pair,spread){for(let i=0;i<spread.length;i++){blur.u.t.value=pair[0].texture;blur.u.d.value.set(spread[i]/pair[0].width,0);run(blur,pair[1]);blur.u.t.value=pair[1].texture;blur.u.d.value.set(0,spread[i]/pair[0].height);run(blur,pair[0]);}}

 // ---------- framing: the shelf stays square to the screen, the eye sits up and to the right ----------
 const F={w:0,h:0,clear:0,ns:4.75,s:100,ox:0,oy:0,D:11.5,ex:2.1,ey:3.1,tall:false}, sway=new T.Vector2(), swayTo=new T.Vector2();
 let level=0, dpr=1;
 function aim(shake){const x=F.ex+sway.x,y=F.ey+sway.y,D=F.D;cam.position.set(x,y,D);
  const near=1,far=80,k=near/D/F.s,l=-(F.ox)*k-x*near/D,r=(F.w-F.ox)*k-x*near/D,t=(F.oy)*k-y*near/D,b=-(F.h-F.oy)*k-y*near/D,sh=shake*k;
  cam.projectionMatrix.makePerspective(l,r,t+sh,b+sh,near,far,cam.coordinateSystem);cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();}
 function resize(){const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
  dpr=Math.min(window.devicePixelRatio||1,2,Math.sqrt(2.6e6/(w*h)));dpr=[dpr,Math.min(dpr,1.2),Math.min(dpr,.9),.65][level];
  const W=Math.round(w*dpr),H=Math.round(h*dpr);renderer.setPixelRatio(1);renderer.setSize(W,H,false);F.w=w;F.h=h;F.tall=w/h<.8;F.clear=headline.offsetTop+headline.offsetHeight;
  if(F.tall){F.s=Math.min(w/6.75,(h-236)/8.6);F.ox=w/2+3;F.oy=h-142-1.25*F.s;F.ex=.25;F.ey=3.3;
   // the number fits between the headline and the packs
   F.nx=0;F.nz=-.9;const k=F.D/(F.D+.9),lid=F.oy-(fill(500)+LID)*F.s,room=lid-F.clear,unit=F.s*k*.5;F.ns=Math.min(5.3,Math.max(2.5,(room-22)/(unit*.8)));
   const P=lid-Math.max(12,(room-unit*F.ns*.8)*.42),low=F.ey+((F.oy-P)/F.s-F.ey)/k;F.ny=low+.457*.5*F.ns;}
  else{const wide=w/h;F.s=Math.min(h*.129,w*.083);F.ox=w*.5-F.s*(wide>1.9?2.6:1.78);F.oy=h*.7;F.ex=2.1;F.ey=3.1;F.ns=4.75;F.nx=5.55;F.ny=1.62;F.nz=-.9;}
  num.position.set(F.nx,F.ny,F.nz);plunger.scale.x=F.tall?.78:1;aisleDim.value=F.tall?.42:.9;
  const z=(t,k)=>t.setSize(Math.max(8,Math.round(W*k)),Math.max(8,Math.round(H*k)));z(main,1);g1.forEach(t=>z(t,.25));g2.forEach(t=>z(t,.0625));
  bright.u.px.value.set(1/W,1/H);final.u.asp.value=w/h;aim(0);
  // the aisle, once
  if(aisle.value)aisleRT.dispose();aisleRT=rt(Math.max(64,Math.round(760*Math.min(1,w/h))),Math.round(760/Math.max(1,w/h)),{depthBuffer:true});const tmp=rt(aisleRT.width,aisleRT.height);
  renderer.setRenderTarget(aisleRT);renderer.setClearColor('#020405',1);renderer.clear();renderer.render(aisleScene,cam);soften([aisleRT,tmp],F.tall?[1,2]:[1,1.8,2.6]);tmp.dispose();aisle.value=aisleRT.texture;moved=true;}
 let aisleRT=null, moved=true;
 const toPx=(x,y,z)=>{const v=new T.Vector3(x,y,z).applyMatrix4(cam.matrixWorldInverse).applyMatrix4(cam.projectionMatrix);return[(v.x*.5+.5)*F.w,(.5-v.y*.5)*F.h];};

 // ---------- motion ----------
 let clock=0, live=false, pileDirty=true, shake=0, shakeV=0, refN=0, slam=null, intro=null, grip=0, gripTo=0, idle=0;
 const rise=s=>fill(packs[s].show);
 function pop(i,p){const s=i<CAP?0:1,o=i*3;for(let k=0;k<3;k++)pos[o+k]=slot[o+k];const dx=pos[o]-PX[s],dz=pos[o+2],hw=PW/2+R+.05,hd=PD/2+R+.05;
  // leave by a near side, never backwards
  const wR=1/(hw-dx),wL=1/(hw+dx),wF=1.7/(hd-dz);let r=rnd()*(wR+wL+wF);const T0=.2+rnd()*.12;
  if((r-=wR)<0){vel[o]=(hw-dx)/T0+rnd()*2*p;vel[o+2]=(rnd()-.3)*2.2;}else if((r-=wL)<0){vel[o]=-(hw+dx)/T0-rnd()*2*p;vel[o+2]=(rnd()-.3)*2.2;}else{vel[o+2]=(hd-dz)/T0*.86+rnd()*.7*p;vel[o]=(rnd()-.5)*4.6;}
  vel[o+1]=.6+rnd()*(1.5+3.6*p);st[i]=OUT;t0[i]=clock;rest[i]=0;}
 function recall(i){const o=i*3;if(st[i]===IN||st[i]===BACK)return;if(st[i]===NONE||st[i]===GONE){from[o]=slot[o]+(rnd()-.5)*3;from[o+1]=-3.2;from[o+2]=2.3;}else for(let k=0;k<3;k++)from[o+k]=pos[o+k];
  st[i]=BACK;t0[i]=clock+rnd()*.12;dur[i]=.3+rnd()*.22;}
 function setN(s,n,p){n=clamp(n,0,CAP);const k=packs[s],b=s*CAP;if(n<k.n)for(let i=n;i<k.n;i++)pop(b+i,p);else for(let i=k.n;i<n;i++)recall(b+i);k.n=n;pileDirty=true;idle=0;}
 const head=new Int32Array(4096),next=new Int32Array(N),act=new Int32Array(N),seen=new Int32Array(27);
 const cellOf=(x,y,z)=>((Math.floor(x*3.6)*73856093)^(Math.floor(y*3.6)*19349663)^(Math.floor(z*3.6)*83492791))&4095;
 function physics(dt){let n=0;for(let i=0;i<N;i++)if(st[i]===OUT)act[n++]=i;if(!n)return false;let awake=0;
  const tops=[0,1].map(s=>rise(s)+LID+packs[s].drop);
  for(let a=0;a<n;a++){const i=act[a],o=i*3;if(rest[i]>.45)continue;awake++;
   vel[o+1]-=13*dt;if(pos[o+1]>R*1.5){vel[o]*=1-1.1*dt;vel[o+2]*=1-(vel[o+2]>0?4.2:1)*dt;}pos[o]+=vel[o]*dt;pos[o+1]+=vel[o+1]*dt;pos[o+2]+=vel[o+2]*dt;}
  if(awake){head.fill(-1);for(let a=0;a<n;a++){const i=act[a],o=i*3,c=cellOf(pos[o],pos[o+1],pos[o+2]);next[i]=head[c];head[c]=i;}
   for(let a=0;a<n;a++){const i=act[a],o=i*3;if(rest[i]>.45)continue;const fresh=clock-t0[i]<.16;let ns=0;
    for(let X=-1;X<2;X++)for(let Y=-1;Y<2;Y++)for(let Z=-1;Z<2;Z++){const c=cellOf(pos[o]+X/3.6,pos[o+1]+Y/3.6,pos[o+2]+Z/3.6);let dup=false;for(let k=0;k<ns;k++)if(seen[k]===c){dup=true;break;}if(dup)continue;seen[ns++]=c;
     for(let j=head[c];j>=0;j=next[j]){if(j===i||(rest[j]<=.45&&j<i))continue;const q=j*3,dx=pos[q]-pos[o],dy=pos[q+1]-pos[o+1],dz=pos[q+2]-pos[o+2],d2=dx*dx+dy*dy+dz*dz;if(d2>=4*R*R||d2<1e-9||(fresh&&clock-t0[j]<.16))continue;
      const d=Math.sqrt(d2),nx=dx/d,ny=dy/d,nz=dz/d,ov=(2*R-d)*.5,vn=(vel[q]-vel[o])*nx+(vel[q+1]-vel[o+1])*ny+(vel[q+2]-vel[o+2])*nz,asleep=rest[j]>.45;
      if(asleep&&vn<-.5)rest[j]=0;const w=asleep&&rest[j]>0?1:.5;
      pos[o]-=nx*ov*2*w*.8;pos[o+1]-=ny*ov*2*w*.8;pos[o+2]-=nz*ov*2*w*.8;if(w<1){pos[q]+=nx*ov*.8;pos[q+1]+=ny*ov*.8;pos[q+2]+=nz*ov*.8;}
      if(vn<0){const J=-(1.3)*vn*w;vel[o]-=J*nx;vel[o+1]-=J*ny;vel[o+2]-=J*nz;if(w<1){vel[q]+=J*nx;vel[q+1]+=J*ny;vel[q+2]+=J*nz;}}}}
    // packs
    for(let s=0;s<2;s++){if(fresh&&s===(i<CAP?0:1))continue;const hw=PW/2+.08+R,hd=PD/2+.08+R,dx=pos[o]-PX[s],dz=pos[o+2],top=tops[s]+R;if(Math.abs(dx)<hw&&Math.abs(dz)<hd&&pos[o+1]<top){const ex=hw-Math.abs(dx),ez=hd-dz,ey=top-pos[o+1];
      if(ey<.18&&ey<ex&&ey<ez){pos[o+1]=top;if(vel[o+1]<0)vel[o+1]*=-.3;vel[o]+=Math.sign(dx||1)*2.4*dt;vel[o+2]+=1.4*dt;}
      else if(ez<ex){pos[o+2]+=Math.min(ez,.09);if(vel[o+2]<0)vel[o+2]*=-.35;}else{pos[o]+=Math.sign(dx||1)*Math.min(ex,.09);if(vel[o]*dx<0)vel[o]*=-.35;}}}
    // shelf, lip, back
    const z=pos[o+2];if(z<EDGE+.02&&pos[o+1]<R){pos[o+1]=R;if(vel[o+1]<0)vel[o+1]=vel[o+1]<-.7?-.36*vel[o+1]:0;if(vel[o+2]>1.6)vel[o+2]*=.72;const f=Math.exp(-3.2*dt);vel[o]*=f;vel[o+2]*=f;}
    if(pos[o+1]<R+LIP&&z>EDGE-R*.9&&z<EDGE+.03&&vel[o+2]>-.2){const push=z-(EDGE-R*.9);if(vel[o+2]>3.4){vel[o+1]=Math.max(vel[o+1],1.1);vel[o+2]*=.8;pos[o+1]=R+LIP;}else{pos[o+2]-=push;vel[o+2]*=-.25;}}
    const zb=F.tall||pos[o]<2.95?-1.2:-.72;if(z<zb){pos[o+2]=zb;if(vel[o+2]<0)vel[o+2]*=-.3;}
    if(pos[o+1]<-7||Math.abs(pos[o])>12){st[i]=GONE;continue;}
    const v=Math.hypot(vel[o],vel[o+1],vel[o+2]);if(v<.16&&pos[o+1]>0){rest[i]+=dt;vel[o]*=.9;vel[o+2]*=.9;}else rest[i]=0;}}
  return awake>0;}

 function step(dt){clock+=dt;let busy=false;
  for(let i=0;i<N;i++){const o=i*3;
   if(st[i]===POUR){const t=clock-t0[i];busy=true;if(t<0){pos[o+1]=99;continue;}const T1=Math.sqrt(2*6.5/30);let y=6.5-15*t*t;if(t>T1){const q=t-T1;y=1.1*q-15*q*q;if(y<0){st[i]=IN;pileDirty=true;y=0;}}pos[o]=slot[o];pos[o+1]=slot[o+1]+y;pos[o+2]=slot[o+2];}
   else if(st[i]===BACK){busy=true;const u=clamp((clock-t0[i])/dur[i],0,1),e=u*u*(3-2*u),q=1-e;for(let k=0;k<3;k++){const m=k===0?slot[o]*.8+from[o]*.2:k===1?slot[o+1]+.9:2.4;pos[o+k]=q*q*from[o+k]+2*q*e*m+e*e*slot[o+k];}if(u>=1){st[i]=IN;pileDirty=true;}}}
  // the slam: a small lift, then straight down
  if(slam){busy=true;const p=packs[1],t=clock-slam.t;if(t<.1){p.drop=.09*Math.sin(t/.1*1.57);}else{const u=Math.min(1,(t-.1)/slam.d);p.drop=.09*(1-u);p.show=mix(slam.a,slam.b,u*u*u);
    const want=Math.max(slam.b,Math.ceil(p.show));if(want<p.n)setN(1,want,slam.p);if(u>=1){const f=slam.done;slam=null;hit(1);f&&f();}}}
  else for(const p of packs)if(Math.abs(p.show-p.n)>.01){p.show=mix(p.show,p.n,1-Math.exp(-dt*(p.n>p.show?16:42)));busy=true;}else p.show=p.n;
  for(const p of packs){p.joltV+=(-p.jolt*900-p.joltV*22)*dt;p.jolt+=p.joltV*dt;}
  shakeV+=(-shake*1500-shakeV*26)*dt;shake+=shakeV*dt;
  numKickV+=(-numKick*420-numKickV*20)*dt;numKick+=numKickV*dt;grip=mix(grip,gripTo,1-Math.exp(-dt*24));
  heat.value*=Math.exp(-dt*5.5);pulse.value+=dt;for(const t of tags)t.kick*=Math.exp(-dt*9);
  turnV+=((turnTo-turn)*260-turnV*21)*dt;turn+=turnV*dt;if(Math.abs(turnTo-turn)>.002||Math.abs(turnV)>.02)busy=true;if(!turned&&Math.abs(turnTo-turn)<.12){turned=true;if(turnTo){pulse.value=0;heat.value=Math.max(heat.value,.35);tags[1].kick=.44;}}
  if(physics(dt))busy=true;return busy;}
 function hit(p){heat.value=p;pulse.value=0;shakeV=-190*p;packs[1].joltV=-1.6*p;numKick=.34*p;numKickV=0;tags[1].kick=p;}

 let words=null, flashing=false;
 function paint(){ // copy the state onto the meshes
  packs.forEach((p,s)=>{const y=fill(p.show)+p.drop,h=Math.max(.02,fill(p.show));for(const g of[p.inner,p.outer])g.material.uniforms.h.value=y;p.outer.material.uniforms.hot.value=s?heat.value*.8:0;p.block.scale.y=h;p.block.position.y=h/2;p.lid.position.y=y+p.jolt+(p.sky||0);p.g.visible=true;p.inner.visible=p.outer.visible=true;});
  plunger.position.y=-.1*grip+(still||!live?0:.035*Math.sin(clock*3.1)*(1-grip)*(idle>1?1:0));btnMat.emissiveIntensity=.42+heat.value*1.2+grip*.35+(idle>1&&!still?.14*Math.sin(clock*3.1):0);
  const lt=[0,1].map(s=>fill(packs[s].show)+LID),d=lt[0]-lt[1],o=packs[0].sky||packs[1].sky?0:1,show=Math.abs(d)>.03?o:0;
  ghost.visible=show>0;if(show){ghost.material.uniforms.dim.value.set(PW+.16,Math.abs(d),PD+.16);ghost.material.uniforms.px.value=1/F.s;ghost.material.uniforms.on.value=d>0?1:.0;ghost.position.set(PX[1],(lt[0]+lt[1])/2,0);}
  line.material.opacity=.8*o*(numOn?1:0);line.scale.set(PX[1]-PX[0]+(F.tall?.0:.35),1/F.s/.02*1.6,1);line.position.set((PX[0]+PX[1])/2+(F.tall?0:.175)+(PW+.16)/2,lt[0]-.01,(PD+.16)/2);
  if(pileDirty){let k=0;for(let i=0;i<N;i++)if(st[i]===IN){const s=i<CAP?0:1,o=i*3;pos[o]=slot[o];pos[o+1]=slot[o+1];pos[o+2]=slot[o+2];const deep=clamp((PD/2-pos[o+2]-R)/.9,0,1),side=1-clamp((Math.abs(pos[o]-PX[s])-.6)/.4,0,1),up=clamp(pos[o+1]/3.4,0,1);put(piled,k++,i,mix(1,.24,deep)*mix(1,.92,side),(1.12-.34*up)*mix(1,.35,deep));}piled.count=k;flush(piled);pileDirty=false;moved=true;}
  let k=0;for(let i=0;i<N;i++)if(st[i]===OUT||st[i]===BACK||st[i]===POUR){const y=pos[i*3+1];if(y>90)continue;put(loose,k++,i,1,.62+heat.value*.8*(st[i]===OUT&&clock-t0[i]<.5?1:0));}loose.count=k;if(k||loose.was)flush(loose);loose.was=k;
  if(words){drawRear(words.back,words.backNote);drawTag(0,words.priceA,words.unitA,false);const f=tags[1].kick>.45;drawTag(1,words.priceB,words.unitB,f);packs.forEach((p,s)=>{const w=s?words.massB:words.massA;if(w!==p.word){p.word=w;const g=p.txt.g;g.clearRect(0,0,512,96);g.fillStyle=INK;g.textAlign='center';g.textBaseline='alphabetic';fit(g,w,800,84,500);g.fillText(w,256,78);p.txt.t.needsUpdate=true;}});drawNumber(words);}
  tags[1].m.scale.setScalar(1+tags[1].kick*.07);tags[1].m.position.z=EDGE+.13+tags[1].kick*.12;tags[1].m.rotation.x=-Math.PI*turn;tags[1].m.position.z+=.5*Math.max(0,Math.sin(Math.PI*clamp(turn,0,1)));
  num.visible=numOn>0;num.material.color.setScalar(1.12+heat.value*.9);const z=F.ns*(1+numKick);num.scale.set(z,z,1);spill.material.uniforms.num.value.set(F.tall?0:F.nx,-.9,numOn&&!F.tall?1+heat.value:0);spill.material.uniforms.on.value=clamp(piled.count/(packs[0].n+packs[1].n+1),0,1);
 }
 function render(){aim(shake*F.s*.02);aisleShift.value.set(-sway.x*.012,-sway.y*.012);if(moved||loose.count){renderer.shadowMap.needsUpdate=true;moved=false;}
  renderer.info.reset();renderer.setRenderTarget(main);renderer.render(scene,cam);bright.u.t.value=main.texture;run(bright,g1[0]);soften(g1,[1,2]);
  blur.u.t.value=g1[0].texture;blur.u.d.value.set(1/g1[0].width,0);run(blur,g2[0]);soften(g2,[1,1.8]);final.u.t.value=main.texture;final.u.a.value=g1[0].texture;final.u.b.value=g2[0].texture;run(final,null);}

 // ---------- what shelf.js can ask for ----------
 const api={
  stats:()=>({calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,loose:loose.count,piled:piled.count,level,dpr}),
  frame:F,PER,LID,
  resize:()=>{resize();paint();render();},
  // Put everything where it belongs with no movement (reduced motion, or a big jump in scale).
  settle(nA,nB,w,spilled){st.fill(NONE);slam=intro=null;packs[0].sky=packs[1].sky=0;[nA,nB].forEach((n,s)=>{const p=packs[s];p.n=0;for(let i=0;i<Math.min(n,CAP);i++)st[s*CAP+i]=IN;p.n=p.show=clamp(n,0,CAP);p.drop=p.jolt=p.joltV=0;});
   if(spilled>nB){const m=Math.min(spilled,CAP);seed=5;for(let i=nB;i<m;i++)pop(CAP+i,1);for(let k=0;k<700;k++){clock+=1/120;if(!physics(1/120))break;}}
   words=w;numOn=1;live=true;heat.value=0;pulse.value=9;numKick=shake=shakeV=0;pileDirty=true;moved=true;idle=0;paint();},
  // Opening: candy rains into both packs, then the lids drop on.
  pour(nA,nB,w,done){st.fill(NONE);slam=null;const at=clock+.02;[nA,nB].forEach((n,s)=>{const p=packs[s];p.n=p.show=clamp(n,0,CAP);p.sky=9;for(let i=0;i<p.n;i++){const k=s*CAP+i;st[k]=POUR;t0[k]=at+s*.07+(i/p.n)*.62+rnd()*.05;}});
   words=w;numOn=0;live=true;pileDirty=true;intro={t:at+1.02,done};},
  set(nA,nB,w,how,done){idle=0;if(intro){intro=null;for(let i=0;i<N;i++)if(st[i]===POUR)st[i]=IN;packs[0].sky=packs[1].sky=0;pileDirty=true;numOn=1;}
   if(slam&&how!=='slam'){packs[1].show=packs[1].n;packs[1].drop=0;slam=null;}
   if(nA!==packs[0].n)setN(0,nA,.7);
   if(how==='slam'&&nB<packs[1].n){slam={t:clock,a:packs[1].show,b:nB,d:.13,p:1,done:()=>{words=w;done&&done();}};words=Object.assign({},w,{unitB:words.unitB,priceB:words.priceB,massB:words.massB,big:words.big,small:words.small,tone:words.tone});return;}
   const change=words&&(words.unitB!==w.unitB||words.big!==w.big),up=nB>packs[1].n;if(nB!==packs[1].n)setN(1,nB,how==='drag'?.35:.8);words=w;numOn=1;
   if(change){if(how==='drag'){numKick=Math.max(numKick,.045);tags[1].kick=Math.max(tags[1].kick,.3);heat.value=Math.max(heat.value,up?.05:.16);}else{numKick=.2;tags[1].kick=.8;heat.value=Math.max(heat.value,.35);pulse.value=0;}}done&&done();},
  snap(){heat.value=Math.max(heat.value,.5);pulse.value=0;shakeV=-60;numKick=.14;},
  flip(on){if(turnTo===(on?1:0))return;turnTo=on?1:0;turned=false;idle=0;if(still){turn=turnTo;turnV=0;turned=true;}},
  grip(s){gripTo=s===1?1:0;if(s===0)packs[0].joltV=-.7;idle=0;},
  look(x,y){swayTo.set(x*.7,y*.35);},
  tick(dt){dt=Math.min(dt,.05);const n=Math.max(1,Math.round(dt*120));let busy=false;for(let i=0;i<n;i++)busy=step(dt/n)||busy;time.value+=dt;
   if(intro){busy=true;const t=clock-intro.t,lands=[0,.1];packs.forEach((p,s)=>{const u=t-lands[s];const was=p.sky;p.sky=u<0?Math.max(0,.5*26*u*u):0;if(was>0&&p.sky===0&&t>-.5){p.joltV=-1.1;shakeV-=45;heat.value=Math.max(heat.value,.12);}});if(t>.12){numOn=1;numKick=.2;const f=intro.done;intro=null;f&&f();}}
   idle=busy?0:idle+dt;if(!still){sway.x=mix(sway.x,swayTo.x+Math.sin(clock*.31)*.16,1-Math.exp(-dt*3));sway.y=mix(sway.y,swayTo.y+Math.sin(clock*.23)*.07,1-Math.exp(-dt*3));}
   paint();return busy;},
  render,
  slower(){if(level>=3)return false;level++;resize();return true;},
  // where things are on screen, for the grab area and labels
  where(){const top=packs.map(p=>fill(p.show)+LID),z=(PD+.16)/2,box=(x0,y0,x1,y1,d)=>{const p=toPx(x0,y1,d),q=toPx(x1,y0,d);return{x:p[0],y:p[1],w:q[0]-p[0],h:q[1]-p[1]};};
   return{packs:packs.map((p,s)=>box(PX[s]-PW/2-.1,0,PX[s]+PW/2+.1,top[s]+(s?.6:0),z)),tag:box(PX[1]-1.25,-1.115,PX[1]+1.25,-.125,EDGE+.13),hi:toPx(0,Math.max(...top),z)[1],lo:toPx(0,Math.min(...top),z)[1],knobLeft:toPx(PX[1]-.62*plunger.scale.x,0,.43)[0],knobTop:toPx(0,top[1]+.58,.43)[1],body:toPx(0,fill(packs[1].show),z)[1],tall:F.tall};},
  perCandy:()=>PER*F.s,
  nod(s){packs[s].joltV=-1.1;idle=0;}
 };
 cam.matrixAutoUpdate=true;resize();
 cam.updateMatrixWorld();if(renderer.compileAsync){packs.forEach(p=>p.g.visible=true);await renderer.compileAsync(scene,cam);}
 return api;
};
})();
