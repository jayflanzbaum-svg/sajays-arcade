// FLAGFALL client: 3D view, controls, sound, menus and peer-to-peer play.
// The host's browser runs the rules (sim.js). Everyone, host included, sends reports and draws snapshots.
(()=>{'use strict';
const F=window.FF,$=id=>document.getElementById(id),T=window.THREE,clamp=F.clamp;
const COL=[0xe0702a,0x2fb0a9];
const store={get(k,d){try{return localStorage.getItem('ff_'+k)??d;}catch(e){return d;}},set(k,v){try{localStorage.setItem('ff_'+k,v);}catch(e){}}};
if(!T){$('err').textContent="The 3D library didn't load. Check your connection and refresh the page.";return;}

// ================= scene =================
let ren;try{ren=new T.WebGLRenderer({canvas:$('view'),antialias:true});}catch(e){$('err').textContent='This browser has 3D graphics (WebGL) turned off, and the game needs it.';return;}
ren.setPixelRatio(Math.min(1.5,devicePixelRatio||1));ren.shadowMap.enabled=true;ren.shadowMap.type=T.PCFSoftShadowMap;ren.outputEncoding=T.sRGBEncoding;
const scene=new T.Scene();scene.fog=new T.Fog(new T.Color(0xc3d0d4).convertSRGBToLinear(),50,190);
const cam=new T.PerspectiveCamera(75,1,.05,420);cam.rotation.order='YXZ';scene.add(cam);
scene.add(new T.HemisphereLight(0xcfe0f0,0x6d6a50,.75));
const sun=new T.DirectionalLight(0xffe9c8,1.15);sun.position.set(-40,58,34);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.bias=-.0008;sun.shadow.normalBias=.05;Object.assign(sun.shadow.camera,{left:-56,right:56,top:44,bottom:-44,near:5,far:150});scene.add(sun);
const size=()=>{ren.setSize(innerWidth,innerHeight,false);cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix();};addEventListener('resize',size);size();
const lin=c=>new T.Color(c).convertSRGBToLinear();
const mat=(c,o)=>new T.MeshLambertMaterial(Object.assign({color:lin(c)},o));
function tex(w,h,draw,rx,ry){const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const t=new T.CanvasTexture(c);t.encoding=T.sRGBEncoding;t.anisotropy=4;if(rx){t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(rx,ry);}return t;}
let sd=7;const rn=()=>{sd=sd+0x6D2B79F5|0;let t=Math.imul(sd^sd>>>15,1|sd);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
const speck=(g,w,h,n,a,s1)=>{for(let i=0;i<n;i++){g.fillStyle=`rgba(${rn()<.5?'0,0,0':'255,245,225'},${a*rn()})`;const s=1+rn()*(s1||4);g.fillRect(rn()*w,rn()*h,s,s);}};
// sky: soft gradient with thin cloud
{const m=new T.Mesh(new T.SphereGeometry(380,32,16),new T.MeshBasicMaterial({side:T.BackSide,fog:false,depthWrite:false,map:tex(1024,512,(g,w,h)=>{const q=g.createLinearGradient(0,0,0,h*.53);q.addColorStop(0,'#4f86bd');q.addColorStop(.6,'#9dc0d8');q.addColorStop(1,'#d3dcdb');g.fillStyle=q;g.fillRect(0,0,w,h);for(let i=0;i<26;i++){const x=rn()*w,y=h*(.18+rn()*.27);for(let k=0;k<16;k++){const a=x+(rn()-.5)*170,b=y+(rn()-.5)*16,r=10+rn()*26,e=g.createRadialGradient(a,b,0,a,b,r);e.addColorStop(0,'rgba(255,255,255,.13)');e.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=e;for(const o of[0,w,-w]){g.setTransform(1,0,0,1,o,0);g.fillRect(a-r,b-r,r*2,r*2);}g.setTransform(1,0,0,1,0,0);}}})}));m.renderOrder=-1;scene.add(m);}
// a mesh built from raw numbers
function rawMesh(P,N,U,C,m,cast){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('normal',new T.Float32BufferAttribute(N,3));g.setAttribute('uv',new T.Float32BufferAttribute(U,2));if(C)g.setAttribute('color',new T.Float32BufferAttribute(C,3));const q=new T.Mesh(g,m);q.castShadow=!!cast;q.receiveShadow=true;scene.add(q);return q;}
// ---- ground: same height grid the rules use; grass with worn dirt tracks ----
{const{grid,TW,TD,TX,TZ,H}=F,g=new T.BufferGeometry(),P=[],U=[],C=[],I=[],grass=lin(0x9aa86a),dry=lin(0xb9ae78),dirt=lin(0xb39a74),c=new T.Color();
  const seg=(x,z,a,b,e,f)=>{const l=(e-a)**2+(f-b)**2,t=clamp(((x-a)*(e-a)+(z-b)*(f-b))/l,0,1);return Math.hypot(x-a-t*(e-a),z-b-t*(f-b));};
  const tracks=[[-40,0,-28,-3],[-28,-3,-20,-1],[-20,-1,-8,0],[-28,-3,-15,-10],[-15,-10,-3,-13],[-3,-13,4,-6],[-37,-3,-34,-12],[-24,-1,-17,8],[-17,8,0,14]];
  for(let j=0;j<TD;j++)for(let i=0;i<TW;i++){const x=i-TX,z=j-TZ;P.push(x,grid[j*TW+i],z);U.push(x/4,z/4);let d=9;for(const[a,b,e,f]of tracks)d=Math.min(d,seg(x,z,a,b,e,f),seg(-x,-z,a,b,e,f));const n=.5+.5*Math.sin(x*.37+Math.sin(z*.31)*2)*Math.cos(z*.29);c.copy(grass).lerp(dry,n*.75);const k=clamp(1.5-d*.75+Math.sin(x*2.1+z*1.7)*.2,0,1);c.lerp(dirt,Math.max(k,F.inLot(x,z,.9)?.8:0));C.push(c.r,c.g,c.b);
    if(i<TW-1&&j<TD-1){const k=j*TW+i;I.push(k,k+TW+1,k+1,k,k+TW,k+TW+1);}}
  g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('uv',new T.Float32BufferAttribute(U,2));g.setAttribute('color',new T.Float32BufferAttribute(C,3));g.setIndex(I);g.computeVertexNormals();
  const m=new T.Mesh(g,new T.MeshLambertMaterial({vertexColors:true,map:tex(512,512,(g,w,h)=>{g.fillStyle='#dcdcd2';g.fillRect(0,0,w,h);speck(g,w,h,9000,.2,3);for(let i=0;i<5000;i++){g.strokeStyle=`rgba(${rn()<.55?'40,55,20':'245,245,200'},${.08+rn()*.2})`;const x=rn()*w,y=rn()*h;g.beginPath();g.moveTo(x,y);g.lineTo(x+(rn()-.5)*8,y-4-rn()*10);g.stroke();}},1,1)}));m.receiveShadow=true;scene.add(m);}
// ---- buildings ----
const planks=(c,n)=>tex(256,256,(g,w,h)=>{g.fillStyle=c;g.fillRect(0,0,w,h);for(let i=0;i<n;i++){const y=i*h/n;g.fillStyle=`rgba(${rn()<.5?'0,0,0':'255,235,200'},${rn()*.13})`;g.fillRect(0,y,w,h/n);g.fillStyle='rgba(20,12,5,.5)';g.fillRect(0,y,w,2);g.fillRect(rn()*w,y,2,h/n);for(let k=0;k<14;k++){g.fillStyle=`rgba(40,22,8,${rn()*.16})`;g.fillRect(rn()*w,y+rn()*h/n,30+rn()*90,1);}}},1,1);
const plaster=c=>tex(256,256,(g,w,h)=>{g.fillStyle=c;g.fillRect(0,0,w,h);speck(g,w,h,5000,.1,3);for(let i=0;i<26;i++){const x=rn()*w,y=rn()*h,r=14+rn()*40,e=g.createRadialGradient(x,y,0,x,y,r);e.addColorStop(0,`rgba(${rn()<.6?'70,55,40':'255,250,235'},.13)`);e.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=e;g.fillRect(x-r,y-r,r*2,r*2);}},1,1);
const masonry=tex(256,256,(g,w,h)=>{g.fillStyle='#5d574e';g.fillRect(0,0,w,h);for(let r=0;r<6;r++)for(let i=0;i<4;i++){const x=i*64+(r%2)*32,y=r*h/6,v=120+rn()*50;g.fillStyle=`rgb(${v+8},${v},${v-12})`;for(const o of[0,-256])g.fillRect(x+o+2,y+2,58+rn()*3,h/6-5);}speck(g,w,h,4000,.22,3);},1,1);
const shingle=c=>tex(256,256,(g,w,h)=>{g.fillStyle=c;g.fillRect(0,0,w,h);for(let r=0;r<8;r++)for(let i=0;i<9;i++){g.fillStyle=`rgba(${rn()<.5?'0,0,0':'255,230,200'},${rn()*.2})`;const x=i*32-(r%2)*16;g.fillRect(x,r*32,31,31);g.fillStyle='rgba(0,0,0,.4)';g.fillRect(x,r*32+29,32,3);g.fillRect(x+31,r*32,2,32);}speck(g,w,h,2500,.15,3);},1,1);
const wallC=['#c08a62','#8fa3a8','#c9bfa6'],roofC=['#7a3f2c','#3f5560','#5b5048'];
const MAT={wall0:mat(0xffffff,{map:plaster(wallC[0])}),wall1:mat(0xffffff,{map:plaster(wallC[1])}),wall2:mat(0xffffff,{map:plaster(wallC[2])}),floor:mat(0xffffff,{map:planks('#9b7a55',8)}),wood:mat(0xffffff,{map:planks('#7d5c3e',6)}),stone:mat(0xffffff,{map:masonry}),trim:mat(0x5a4330)};
const lots={};
function boxTo(key,x0,x1,y0,y1,z0,z1){const q=lots[key]||(lots[key]={P:[],N:[],U:[]}),s=.4;const f=(n,a,b,c,d,uv)=>{for(const k of[a,b,c,a,c,d]){q.P.push(...k);q.N.push(...n);q.U.push(...uv(k));}};const X=k=>[k[2]*s,k[1]*s],Z=k=>[k[0]*s,k[1]*s],Y=k=>[k[0]*s,k[2]*s];
  f([1,0,0],[x1,y0,z1],[x1,y0,z0],[x1,y1,z0],[x1,y1,z1],X);f([-1,0,0],[x0,y0,z0],[x0,y0,z1],[x0,y1,z1],[x0,y1,z0],X);f([0,0,1],[x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1],Z);f([0,0,-1],[x1,y0,z0],[x0,y0,z0],[x0,y1,z0],[x1,y1,z0],Z);f([0,1,0],[x0,y1,z1],[x1,y1,z1],[x1,y1,z0],[x0,y1,z0],Y);f([0,-1,0],[x0,y0,z0],[x1,y0,z0],[x1,y0,z1],[x0,y0,z1],Y);}
for(const b of F.BOXES)if(b.m!=='rock'&&b.m!=='trunk')boxTo(b.m==='wall'?'wall'+b.side:b.m,b.x-b.w/2,b.x+b.w/2,b.y0,b.y1,b.z-b.d/2,b.z+b.d/2);
// window and door frames
for(const w of[...F.WINS,...F.DOORS]){const t=.09,o=.21,ax=Math.abs(w.nx),bar=(a0,a1,y0,y1)=>ax?boxTo('trim',w.x-o,w.x+o,w.y+y0,w.y+y1,w.z+a0,w.z+a1):boxTo('trim',w.x+a0,w.x+a1,w.y+y0,w.y+y1,w.z-o,w.z+o),h=w.w/2;bar(-h-t,-h,w.lo,w.hi+t);bar(h,h+t,w.lo,w.hi+t);bar(-h,h,w.hi,w.hi+t);if(w.lo)bar(-h-.14,h+.14,w.lo-.08,w.lo+.01);}
for(const k in lots)rawMesh(lots[k].P,lots[k].N,lots[k].U,null,MAT[k],true);
for(const r of F.ROOFS){const o=.55,a=r.w/2+o,b=r.d/2+o,dy=r.h*o/(r.d/2+o),y0=r.y-.05,y1=r.y+r.h,P=[],N=[],U=[],l=Math.hypot(b,r.h),ny=b/l,nz=r.h/l;
  const quad=(n,v,uv)=>{for(const i of[0,1,2,0,2,3]){P.push(r.x+v[i][0],v[i][1],r.z+v[i][2]);N.push(...n);U.push(...uv[i]);}};const L=l*.4,W=a*.8;
  quad([0,ny,nz],[[-a,y0,b],[a,y0,b],[a,y1,0],[-a,y1,0]],[[0,0],[W,0],[W,L],[0,L]]);quad([0,ny,-nz],[[a,y0,-b],[-a,y0,-b],[-a,y1,0],[a,y1,0]],[[0,0],[W,0],[W,L],[0,L]]);
  rawMesh(P,N,U,null,mat(0xffffff,{map:shingle(roofC[r.side]),side:T.DoubleSide}),true);
  const G=[],M=[],V=[];for(const s of[1,-1]){const x=r.x+s*(r.w/2-.02),t=[[x,y0,r.z+s*b],[x,y0,r.z-s*b],[x,y1-.05,r.z]];for(const k of t){G.push(...k);M.push(s,0,0);V.push(k[2]*.4,k[1]*.4);}}rawMesh(G,M,V,null,MAT['wall'+r.side],true);}
// ---- boulders ----
{const rockM=mat(0xffffff,{map:tex(256,256,(g,w,h)=>{g.fillStyle='#8d8a80';g.fillRect(0,0,w,h);speck(g,w,h,6000,.25,5);g.fillStyle='rgba(90,110,60,.18)';for(let i=0;i<30;i++){g.beginPath();g.arc(rn()*w,rn()*h,6+rn()*20,0,7);g.fill();}},1,1),flatShading:true});
for(const q of F.ROCKS){const g=new T.IcosahedronGeometry(1,2),p=g.attributes.position;for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),k=1+.13*Math.sin(x*4+q.rot)*Math.cos(z*5+q.rot)+.07*Math.sin(y*9+q.rot*2),b=v=>Math.sign(v)*Math.abs(v)**.7;p.setXYZ(i,b(x)*k,b(y)*k,b(z)*k);}g.computeVertexNormals();const m=new T.Mesh(g,rockM);m.position.set(q.x,q.y,q.z);m.scale.set(q.w*.56,q.h*1.03,q.d*.56);m.castShadow=m.receiveShadow=true;scene.add(m);}}
// ---- trees and shrubs: cards of leaves shaded as one round clump ----
const leafTex=(c,needle)=>tex(256,256,(g,w,h)=>{g.clearRect(0,0,w,h);for(let i=0;i<(needle?420:330);i++){const a=rn()*6.28,r=Math.sqrt(rn())*w*.44,x=w/2+Math.cos(a)*r,y=h/2+Math.sin(a)*r,v=.6+rn()*.6;g.fillStyle=`rgb(${c.map(k=>Math.min(255,k*v)|0)})`;g.save();g.translate(x,y);g.rotate(rn()*6.28);g.beginPath();needle?g.ellipse(0,0,15,1.7,0,0,7):g.ellipse(0,0,9.5,5,0,0,7);g.fill();g.restore();}});
const leafM=c=>new T.MeshLambertMaterial({map:c,alphaTest:.45,side:T.DoubleSide,vertexColors:true});
const oakL={P:[],N:[],U:[],C:[]},pineL={P:[],N:[],U:[],C:[]},bushL={P:[],N:[],U:[],C:[]},far={P:[],N:[],U:[],C:[]};
const va=new T.Vector3(),vb=new T.Vector3(),vn=new T.Vector3();
function card(q,cx,cy,cz,x,y,z,s,shade){va.set(rn()-.5,rn()-.5,rn()-.5).normalize();vb.set(rn()-.5,rn()-.5,rn()-.5).cross(va).normalize();const n=vn.set(x-cx,(y-cy)*1.2+.5,z-cz).normalize();const v=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>[x+(va.x*a+vb.x*b)*s,y+(va.y*a+vb.y*b)*s,z+(va.z*a+vb.z*b)*s,(a+1)/2,(b+1)/2]);for(const i of[0,1,2,0,2,3]){const k=v[i];q.P.push(k[0],k[1],k[2]);q.N.push(n.x,n.y,n.z);q.U.push(k[3],k[4]);q.C.push(shade,shade*(.96+.08*(s%1)),shade*.95);}}
function clump(q,x,y,z,r,sq,n,s){const t=.8+rn()*.35;for(let i=0;i<n;i++){const u=rn()*2-1,a=rn()*6.283,k=Math.sqrt(1-u*u),d=r*(.55+rn()*.45);card(q,x,y,z,x+Math.cos(a)*k*d,y+u*d*sq,z+Math.sin(a)*k*d,s*(.8+rn()*.4),t*(.72+.32*(u+1)/2));}}
const barkM=mat(0xffffff,{map:tex(64,256,(g,w,h)=>{g.fillStyle='#6b543f';g.fillRect(0,0,w,h);for(let i=0;i<160;i++){g.fillStyle=`rgba(${rn()<.6?'20,12,6':'190,165,130'},${rn()*.35})`;g.fillRect(rn()*w,rn()*h,1+rn()*3,10+rn()*50);}},2,2)});
const twigs=[];function branch(...a){twigs.push(a);}
function tree(q,near){const top=q.y+q.h;branch(q.x,q.y-.4,q.z,q.x,top+(q.pine?2.4:.9),q.z,.32,q.pine?.06:.16);
  if(q.pine){const h=q.r*2.6+1.6,b=q.y+q.h-1.0;for(let i=0;i<(near?7:4);i++){const t=i/(near?7:4);clump(near?pineL:far,q.x,b+t*h+.3,q.z,(1-t)*q.r*.95+.35,.4,near?15:7,near?.62:1.1);}}
  else{const n=near?5:2;for(let i=0;i<n;i++){const a=q.rot+i*6.283/n,d=q.r*.55,x=q.x+Math.cos(a)*d,z=q.z+Math.sin(a)*d,y=top+.8+(i%2)*.7;if(near)branch(q.x,top-.5,q.z,x,y,z,.13,.05);clump(near?oakL:far,x,y,z,q.r*.72,.8,near?22:9,near?.7:1.3);}clump(near?oakL:far,q.x,top+1.9,q.z,q.r*.8,.8,near?24:10,near?.75:1.3);}}
F.TREES.forEach(q=>tree(q,1));F.SHRUBS.forEach(q=>{clump(bushL,q.x,q.y+.45,q.z,q.r,.85,34,.42);clump(bushL,q.x+Math.cos(q.rot)*.4,q.y+.35,q.z+Math.sin(q.rot)*.4,q.r*.8,.8,18,.4);});
for(let i=0;i<150;i++){const a=rn()*6.283,k=1.12+rn()*.5,x=Math.cos(a)*F.HX*1.12*k,z=Math.sin(a)*F.HZ*1.3*k;if(Math.abs(x)<F.HX+2.5&&Math.abs(z)<F.HZ+2.5)continue;if(Math.abs(x)>F.TX-2||Math.abs(z)>F.TZ-2)continue;tree({x,z,y:F.H(x,z),h:2.2+rn()*2,r:2.2+rn()*1.3,pine:rn()<.5,rot:rn()*6},0);}
const oakT=leafTex([104,122,58]),leafy=[[oakL,oakT],[pineL,leafTex([62,86,58],1)],[bushL,leafTex([92,112,54])],[far,oakT]].map(([q,t],i)=>{const m=rawMesh(q.P,q.N,q.U,q.C,leafM(t),i<3);if(i<3)m.customDepthMaterial=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,map:t,alphaTest:.45,side:T.DoubleSide});return m;});
{const m=new T.InstancedMesh(new T.CylinderGeometry(.5,1,1,8),barkM,twigs.length),o=new T.Object3D(),u=new T.Vector3(0,1,0);twigs.forEach(([a,b,c,d,e,f,r],i)=>{const l=Math.hypot(d-a,e-b,f-c);o.position.set((a+d)/2,(b+e)/2,(c+f)/2);o.quaternion.setFromUnitVectors(u,vn.set((d-a)/l,(e-b)/l,(f-c)/l));o.scale.set(r,l,r);o.updateMatrix();m.setMatrixAt(i,o.matrix);});m.castShadow=m.receiveShadow=true;m.frustumCulled=false;scene.add(m);}
// ---- grass tufts, and a rail fence round the edge ----
let tufts;{const g=new T.PlaneGeometry(.9,.5);g.translate(0,.22,0);const g2=g.clone();g2.rotateY(1.57);const P=[],U=[],N=[];for(const q of[g,g2])for(const i of q.index.array){P.push(q.attributes.position.getX(i),q.attributes.position.getY(i),q.attributes.position.getZ(i));U.push(q.attributes.uv.getX(i),q.attributes.uv.getY(i));N.push(0,1,0);}const b=new T.BufferGeometry();b.setAttribute('position',new T.Float32BufferAttribute(P,3));b.setAttribute('normal',new T.Float32BufferAttribute(N,3));b.setAttribute('uv',new T.Float32BufferAttribute(U,2));
  const t=tex(128,64,(g,w,h)=>{g.clearRect(0,0,w,h);for(let i=0;i<70;i++){const x=6+rn()*(w-12),v=.6+rn()*.6;g.strokeStyle=`rgb(${150*v|0},${160*v|0},${92*v|0})`;g.lineWidth=2;g.beginPath();g.moveTo(x,h);g.quadraticCurveTo(x+(rn()-.5)*6,h*.5,x+(rn()-.5)*22,h*(.05+rn()*.5));g.stroke();}});
  tufts=new T.InstancedMesh(b,new T.MeshLambertMaterial({map:t,alphaTest:.4,side:T.DoubleSide}),4200);const o=new T.Object3D();for(let i=0;i<4200;){const x=(rn()*2-1)*(F.HX+4),z=(rn()*2-1)*(F.HZ+4);if(F.inLot(x,z,.8))continue;o.position.set(x,F.H(x,z)-.03,z);o.rotation.y=rn()*6;o.scale.setScalar(.55+rn()*.8);o.updateMatrix();tufts.setMatrixAt(i++,o.matrix);}tufts.receiveShadow=true;scene.add(tufts);}
{const q=[];const run=(x0,z0,x1,z1)=>{const l=Math.hypot(x1-x0,z1-z0),n=Math.round(l/3);for(let i=0;i<n;i++){const a=x0+(x1-x0)*i/n,b=z0+(z1-z0)*i/n,c=x0+(x1-x0)*(i+1)/n,d=z0+(z1-z0)*(i+1)/n,ya=F.H(a,b),yb=F.H(c,d);q.push([a,ya-.3,b,a,ya+1.15,b,.07]);for(const h of[.5,.95])q.push([a,ya+h,b,c,yb+h,d,.045]);}};const X=F.HX+.1,Z=F.HZ+.1;run(-X,-Z,X,-Z);run(X,-Z,X,Z);run(X,Z,-X,Z);run(-X,Z,-X,-Z);
  const m=new T.InstancedMesh(new T.CylinderGeometry(1,1,1,5),mat(0x6e5a45),q.length),o=new T.Object3D(),u=new T.Vector3(0,1,0);q.forEach(([a,b,c,d,e,f,r],i)=>{const l=Math.hypot(d-a,e-b,f-c);o.position.set((a+d)/2,(b+e)/2,(c+f)/2);o.quaternion.setFromUnitVectors(u,vn.set((d-a)/l,(e-b)/l,(f-c)/l));o.scale.set(r,l,r);o.updateMatrix();m.setMatrixAt(i,o.matrix);});m.castShadow=true;m.frustumCulled=false;scene.add(m);}
// flags, their stands and the health packs
const flagM=[0,1].map(t=>{const g=new T.Group(),pole=new T.Mesh(new T.CylinderGeometry(.035,.045,2.9,8),mat(0xb9b2a4));pole.position.y=1.45;pole.castShadow=true;const cloth=new T.Mesh(new T.PlaneGeometry(1.3,.8,8,3),new T.MeshLambertMaterial({color:lin(COL[t]),side:T.DoubleSide,emissive:lin(COL[t]),emissiveIntensity:.25}));cloth.position.set(.68,2.4,0);cloth.castShadow=true;g.add(pole,cloth);g.cloth=cloth;scene.add(g);
  const x=t?F.FLAG_X:-F.FLAG_X,pad=new T.Mesh(new T.CylinderGeometry(1.5,1.7,.24,24),MAT.stone),ring=new T.Mesh(new T.TorusGeometry(1.5,.05,8,32),mat(COL[t]));pad.position.set(x,F.H(x,0)-.06,0);pad.receiveShadow=true;ring.rotation.x=Math.PI/2;ring.position.set(x,F.H(x,0)+.06,0);scene.add(pad,ring);return g;});
const packM=F.PACKS.map(k=>{const g=new T.Group(),a=new T.Mesh(new T.BoxGeometry(.62,.4,.42),mat(0x59654a)),c=mat(0xf0ece0),h=new T.Mesh(new T.BoxGeometry(.3,.02,.1),c),v=new T.Mesh(new T.BoxGeometry(.1,.02,.3),c),l=new T.Mesh(new T.BoxGeometry(.2,.05,.05),mat(0x2f3328));h.position.y=v.position.y=.205;l.position.y=.24;a.castShadow=true;g.add(a,h,v,l);g.position.set(k.x,k.y+.5,k.z);scene.add(g);return g;});

// ================= fighters: soldiers in field gear with team-coloured vests =================
function makeGun(kind){const g=new T.Group(),m=mat(0x2b2d30),st=mat(0x565b60),wd=mat(0x6a4a30),H=Math.PI/2;const add=(x,y,z,w,h,d,q,rx)=>{const b=new T.Mesh(new T.BoxGeometry(w,h,d),q);b.position.set(x,y,z);b.rotation.x=rx||0;g.add(b);},tube=(x,y,z,r,l,q)=>{const b=new T.Mesh(new T.CylinderGeometry(r,r,l,12),q);b.position.set(x,y,z);b.rotation.x=H;g.add(b);};
  if(kind){tube(-.028,.01,-.42,.026,.72,st);tube(.028,.01,-.42,.026,.72,st);add(0,-.045,-.32,.075,.06,.3,wd);add(0,0,0,.085,.12,.2,m);add(0,-.05,.22,.06,.12,.28,wd,-.18);add(0,-.12,.07,.045,.12,.06,wd,.4);add(0,.05,-.75,.012,.025,.012,st);}
  else{add(0,0,-.02,.07,.12,.36,m);add(0,.005,-.32,.062,.075,.28,m);tube(0,.015,-.58,.017,.32,st);tube(0,.015,-.73,.026,.08,m);add(0,-.14,-.08,.045,.2,.085,st,.2);add(0,-.11,.1,.045,.13,.055,m,.4);add(0,-.02,.28,.05,.11,.24,m);add(0,.075,-.02,.03,.02,.3,st);tube(0,.115,.02,.028,.17,m);}
  return g;}
function nameTag(n,t){const s=new T.Sprite(new T.SpriteMaterial({map:tex(256,64,g=>{g.font='700 34px "Chakra Petch",sans-serif';g.textAlign='center';g.lineWidth=7;g.strokeStyle='rgba(0,0,0,.75)';g.strokeText(n,128,42);g.fillStyle=t?'#7fe9e2':'#ffb27c';g.fillText(n,128,42);}),transparent:true}));s.scale.set(1.8,.45,1);s.position.y=2.2;return s;}
const cloth_=[mat(0x6b6248),mat(0x4e5a5c)],dark=mat(0x2f2c28),skinM=mat(0xb98a68),vest=[mat(0xb8602c),mat(0x2b8b88)],visor=new T.MeshPhongMaterial({color:lin(0x20262a),specular:0x99aabb,shininess:80});
function makeFighter(name,team){
  const g=new T.Group(),b=new T.Group(),c=cloth_[team],v=vest[team];g.add(b);
  const add=(p,geo,m,x,y,z,sx,sy,sz)=>{const q=new T.Mesh(geo,m);q.position.set(x,y,z);if(sx)q.scale.set(sx,sy,sz);q.castShadow=true;p.add(q);return q;},cyl=(a,e,h)=>new T.CylinderGeometry(a,e,h,10),ball=r=>new T.SphereGeometry(r,14,10);
  const up=new T.Group();up.position.y=.92;b.add(up);
  add(up,cyl(.235,.185,.52),c,0,.28,0,1,1,.68);add(up,cyl(.25,.21,.36),v,0,.33,0,1.02,1,.76);add(up,cyl(.19,.2,.16),c,0,0,0,1,1,.75);add(up,cyl(.2,.2,.06),dark,0,.07,0,1.02,1,.78);add(up,new T.BoxGeometry(.32,.38,.15),dark,0,.34,.23);for(const x of[-.12,0,.12])add(up,new T.BoxGeometry(.09,.12,.06),dark,x,.2,-.19);
  const head=new T.Group();head.position.y=.62;up.add(head);add(head,cyl(.06,.07,.12),skinM,0,0,0);add(head,ball(.115),skinM,0,.15,-.01,1,1.18,1.05);add(head,new T.SphereGeometry(.152,16,10,0,6.3,0,1.75),c,0,.18,.01,1,1.05,1.12);add(head,new T.BoxGeometry(.2,.07,.05),visor,0,.17,-.115);add(head,cyl(.156,.156,.025),v,0,.2,.01,1,1,1.12);
  const limb=x=>{const q=new T.Group();q.position.set(x,.9,0);b.add(q);add(q,cyl(.095,.072,.44),c,0,-.2,0);const k=new T.Group();k.position.y=-.42;q.add(k);add(k,cyl(.07,.052,.4),c,0,-.18,0);add(k,new T.BoxGeometry(.11,.1,.27),dark,0,-.42,-.045);q.k=k;return q;};
  const L=limb(-.105),Rr=limb(.105),arms=new T.Group();arms.position.y=.46;up.add(arms);
  const arm=(a,e,h)=>{const s=(p,q,r0,r1,m)=>{const l=Math.hypot(q[0]-p[0],q[1]-p[1],q[2]-p[2]),o=add(arms,cyl(r1,r0,l),m,(p[0]+q[0])/2,(p[1]+q[1])/2,(p[2]+q[2])/2);o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),new T.Vector3((q[0]-p[0])/l,(q[1]-p[1])/l,(q[2]-p[2])/l));};add(arms,ball(.085),c,...a);s(a,e,.072,.056,c);s(e,h,.056,.04,c);add(arms,ball(.05),dark,...h);};
  arm([-.27,0,0],[-.25,-.22,-.22],[.03,-.05,-.52]);arm([.27,0,0],[.3,-.26,-.06],[.13,-.13,-.24]);
  const guns=[makeGun(0),makeGun(1)];guns.forEach(q=>{q.position.set(.11,.01,-.36);arms.add(q);});
  g.add(nameTag(name,team));scene.add(g);return{g,b,up,head,L,R:Rr,arms,guns,ph:0,lean:0,name,team};
}
const view=new T.Group(),vg=[makeGun(0),makeGun(1)];vg.forEach(q=>view.add(q));{const s=new T.MeshLambertMaterial({color:lin(0x55503c)}),gl=mat(0x2f2c28);const a=(x,y,z,x2,y2,z2)=>{const l=Math.hypot(x2-x,y2-y,z2-z),d=new T.Vector3((x2-x)/l,(y2-y)/l,(z2-z)/l),m=new T.Mesh(new T.CylinderGeometry(.045,.075,l,10),s);m.position.set((x+x2)/2,(y+y2)/2,(z+z2)/2);m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d);const h=new T.Mesh(new T.SphereGeometry(.058,10,8),gl);h.position.set(x2,y2,z2);view.add(m,h);};a(-.42,-.42,.25,-.02,-.07,-.36);a(.3,-.45,.5,.02,-.13,.12);}
view.scale.setScalar(.52);cam.add(view);
const flash=new T.Mesh(new T.PlaneGeometry(.42,.42),new T.MeshBasicMaterial({map:tex(64,64,g=>{const q=g.createRadialGradient(32,32,2,32,32,30);q.addColorStop(0,'#fff8d0');q.addColorStop(.4,'#ffb040');q.addColorStop(1,'rgba(255,120,20,0)');g.fillStyle=q;g.fillRect(0,0,64,64);}),transparent:true,depthWrite:false,blending:T.AdditiveBlending}));flash.position.set(0,.02,-.85);flash.visible=false;view.add(flash);

// ================= dust, tracers and the vanish puff =================
const dustT=tex(64,64,g=>{const q=g.createRadialGradient(32,32,1,32,32,31);q.addColorStop(0,'rgba(255,255,255,.9)');q.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=q;g.fillRect(0,0,64,64);}),drops=[];
for(let i=0;i<120;i++){const m=new T.Sprite(new T.SpriteMaterial({map:dustT,transparent:true,depthWrite:false}));m.visible=false;scene.add(m);drops.push({m,life:0,v:new T.Vector3()});}
const rnd=s=>(Math.random()-.5)*2*s,DUST=lin(0xb5a78a),PALE=lin(0xe6edf0);
let dp=0;function puff(p,v,s,life,c,grow){const q=drops[dp++%drops.length];q.m.position.set(...p);q.s=s;q.gr=grow||1;q.m.material.color.copy(c);q.v.set(...v);q.life=q.l0=life;q.m.visible=true;}
function vanish(p){for(let i=0;i<9;i++)puff([p[0]+rnd(.25),p[1]+.3+i*.17,p[2]+rnd(.25)],[rnd(.4),.5+Math.random()*.5,rnd(.4)],.5,.55,PALE,1.2);}
const tracers=[];for(let i=0;i<60;i++){const l=new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(),new T.Vector3()]),new T.LineBasicMaterial({color:0xffe9a8,transparent:true}));l.visible=false;l.frustumCulled=false;scene.add(l);tracers.push({l,t:0});}
let ti=0;function tracer(a,b){const q=tracers[ti++%tracers.length],p=q.l.geometry.attributes.position;p.setXYZ(0,...a);p.setXYZ(1,...b);p.needsUpdate=true;q.t=.08;q.l.visible=true;}

// ================= sound =================
let ac,out,nb;function audio(){if(ac){if(ac.state==='suspended')ac.resume();return;}try{ac=new(window.AudioContext||window.webkitAudioContext)();out=ac.createGain();out.gain.value=.35;const c=ac.createDynamicsCompressor();out.connect(c);c.connect(ac.destination);nb=ac.createBuffer(1,ac.sampleRate/2,ac.sampleRate);const d=nb.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;}catch(e){ac=null;}}
function vol(p){if(!p||!me)return 1;return clamp(1-Math.hypot(p[0]-me.x,p[2]-me.z)/45,0,1)**1.5;}
function noise(dur,f0,f1,v){if(!ac||v<.01)return;const t=ac.currentTime,s=ac.createBufferSource(),f=ac.createBiquadFilter(),g=ac.createGain();s.buffer=nb;f.type='lowpass';f.frequency.setValueAtTime(f0,t);f.frequency.exponentialRampToValueAtTime(f1,t+dur);g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.001,t+dur);s.connect(f);f.connect(g);g.connect(out);s.start(t,Math.random()*.1,dur);}
function tone(ty,f0,f1,dur,v,at){if(!ac||v<.01)return;const t=ac.currentTime+(at||0),o=ac.createOscillator(),g=ac.createGain();o.type=ty;o.frequency.setValueAtTime(f0,t);o.frequency.exponentialRampToValueAtTime(f1,t+dur);g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.001,t+dur);o.connect(g);g.connect(out);o.start(t);o.stop(t+dur);}
const gunSnd=(w,v)=>{if(w){noise(.34,2600,140,v*.9);tone('sine',130,42,.22,v*.7);}else{noise(.12,4200,500,v*.6);tone('square',240,80,.06,v*.18);}};
const tune=(n,v)=>n.forEach((f,i)=>tone('triangle',f,f,.2,v||.3,i*.11));

// ================= match state =================
let mode='',game=null,peer=null,hostConn=null,conns=new Map(),room='',myId=0,me=null,snap=null,seenS=0;
const men=new Map();let yaw=0,pitch=0,weapon=0,ammo=[30,6],rel=0,cd=0,mcd=0,kick=0,swing=0,bob=0,hurtT=0,hitT=0,msgT=0;
const myName=()=>($('name').value.replace(/[^\w \-]/g,'').trim()||'Runner').slice(0,12);
function begin(){men.forEach(m=>scene.remove(m.g));men.clear();snap=null;me=null;weapon=0;ammo=F.WEAPONS.map(w=>w.mag);rel=cd=0;$('feed').textContent='';$('menu').hidden=true;$('hud').hidden=false;$('room').textContent=room?'Room '+room:'';$('copy').hidden=!room;audio();lock();}
function leave(why){mode='';free=false;firing=false;cv.style.cursor='';if(peer){try{peer.destroy();}catch(e){}}peer=hostConn=game=null;conns.clear();room='';me=null;men.forEach(m=>scene.remove(m.g));men.clear();if(document.pointerLockElement)document.exitPointerLock();$('hud').hidden=$('pause').hidden=true;$('menu').hidden=false;$('err').textContent=why||'';busy(false);}
const busy=b=>['solo','host','join'].forEach(i=>$(i).disabled=b);
function startHost(){game=new F.Game(+$('size').value);const p=game.add(myName(),false);game.fill();myId=p.id;}
function send(m){if(mode==='join'){if(hostConn&&hostConn.open)hostConn.send(m);}else if(game)onMsg(myId,m);}
// a message from one player, checked before use
function onMsg(id,m){if(!m||typeof m!=='object')return;
  if(m.t==='u'&&Array.isArray(m.p)&&m.p.length===3)game.report(id,m);else if(m.t==='f')game.shoot(id,m.w,m.d);else if(m.t==='m')game.melee(id);}
$('solo').onclick=()=>{mode='solo';startHost();begin();};
const PFX='sajays-flagfall-2-';
$('host').onclick=()=>{
  if(!window.Peer)return $('err').textContent="Online play didn't load. Refresh the page, or play against bots.";
  busy(true);$('err').textContent='Opening a room…';const A='ABCDEFGHJKMNPQRSTUVWXYZ23456789';room=Array.from(crypto.getRandomValues(new Uint8Array(5)),b=>A[b%A.length]).join('');
  peer=new Peer(PFX+room);let up=false;
  peer.on('open',()=>{if(up)return;up=true;mode='host';startHost();begin();busy(false);$('err').textContent='';say('Room code '+room,6);});
  peer.on('connection',c=>{c.on('open',()=>{
      const humans=[...game.pl.values()].filter(p=>!p.bot).length;if(humans>=game.size*2){c.send({t:'full'});setTimeout(()=>c.close(),500);return;}
      c.on('data',m=>{if(!game)return;let id=conns.get(c);if(!id){if(!m||m.t!=='hi')return;const n=String(m.name||'').replace(/[^\w \-]/g,'').slice(0,12)||'Runner';const p=game.add(n,false);conns.set(c,p.id);game.fill();c.send({t:'you',id:p.id});feed(n+' joined');return;}onMsg(id,m);});});
    const bye=()=>{const id=conns.get(c);if(id&&game){const p=game.pl.get(id);if(p)feed(p.name+' left');conns.delete(c);game.remove(id);game.fill();}};c.on('close',bye);c.on('error',bye);});
  peer.on('disconnected',()=>{if(peer&&!peer.destroyed)peer.reconnect();});
  peer.on('error',e=>{if(!up)leave("Couldn't open a room ("+e.type+'). Check your connection and try again.');});
};
$('join').onclick=()=>{
  const code=$('code').value.toUpperCase().replace(/[^A-Z0-9]/g,'');if(code.length!==5)return $('err').textContent='Enter the 5-character room code from the host.';
  if(!window.Peer)return $('err').textContent="Online play didn't load. Refresh the page and try again.";
  busy(true);$('err').textContent='Joining room '+code+'…';peer=new Peer();let up=false;const p0=peer;
  setTimeout(()=>{if(!up&&peer===p0)leave("Couldn't reach that room. Check the code. Some school and work networks block direct connections.");},15000);
  peer.on('open',()=>{hostConn=peer.connect(PFX+code,{reliable:true});
    hostConn.on('open',()=>hostConn.send({t:'hi',name:myName()}));
    hostConn.on('data',m=>{if(!m)return;if(m.t==='full')return leave('That room is full.');if(m.t==='you'){up=true;mode='join';room=code;myId=m.id;busy(false);$('err').textContent='';begin();}else if(m.t==='s'&&mode)apply(m);});
    hostConn.on('close',()=>{if(peer===p0)leave('The host ended the game.');});});
  peer.on('error',e=>{if(!up)leave(e.type==='peer-unavailable'?'No room with that code. Ask the host to check it.':"Couldn't connect ("+e.type+').');});
};
$('leave').onclick=()=>leave();$('resume').onclick=()=>lock();
$('copy').onclick=async()=>{const u=location.origin+location.pathname+'?room='+room;try{await navigator.clipboard.writeText(u);$('ptext').textContent='Invite link copied.';}catch(e){$('ptext').textContent=u;}};
// host clock lives in a worker so the match doesn't freeze when the host switches tabs
let last=performance.now(),odd=0;
function hostTick(){const n=performance.now(),dt=Math.min(.25,(n-last)/1000);last=n;if(!game)return;for(let r=dt;r>0;r-=1/30)game.tick(Math.min(r,1/30));if(++odd%2)return;const s=game.snapshot();s.e=game.ev;game.ev=[];for(const c of conns.keys())if(c.open)c.send(s);apply(s);}
try{const w=new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),33)'])));w.onmessage=hostTick;}catch(e){setInterval(hostTick,33);}

// ================= applying snapshots =================
const who=id=>snap&&snap.pl.find(p=>p[0]===id);
function say(t,s){$('msg').textContent=t;msgT=s||2.5;}
function feed(...parts){const d=document.createElement('div');for(const q of parts){const s=document.createElement('span');if(Array.isArray(q)){s.textContent=q[1];s.className='t'+q[2];}else s.textContent=q;d.append(s,' ');}$('feed').append(d);while($('feed').children.length>6)$('feed').firstChild.remove();setTimeout(()=>d.remove(),6000);}
function apply(s){
  snap=s;seenS=performance.now();const m=who(myId);if(!m)return;
  if(!me)me={x:m[4],y:m[5],z:m[6],vy:0,on:true,hp:m[9],team:m[2]},yaw=m[7];
  if(m[9]<me.hp)hurtT=1;me.hp=m[9];me.dead=m[10];me.team=m[2];me.flag=m[12];
  const live=new Set();for(const p of s.pl){if(p[0]===myId)continue;live.add(p[0]);let q=men.get(p[0]);if(!q){q=makeFighter(p[1],p[2]);q.g.position.set(p[4],p[5],p[6]);men.set(p[0],q);}q.s=p;}
  for(const[id,q]of men)if(!live.has(id)){scene.remove(q.g);men.delete(id);}
  for(const e of s.e||[])event(e);
}
function event(e){
  const p=who(e.id),mine=e.id===myId;
  if(e.k==='spawn'){if(mine&&me){me.x=e.p[0];me.y=e.p[1];me.z=e.p[2];me.vy=0;yaw=e.yaw;pitch=0;ammo=F.WEAPONS.map(w=>w.mag);rel=0;}const q=men.get(e.id);if(q){q.g.position.set(...e.p);q.gone=false;}}
  else if(e.k==='fix'){if(mine&&me){me.x=e.p[0];me.y=e.p[1];me.z=e.p[2];}}
  else if(e.k==='shot'){if(!p)return;const o=mine&&me?(q=>[q[0]-Math.sin(yaw)*.6+Math.cos(yaw)*.12,q[1]-.12,q[2]-Math.cos(yaw)*.6-Math.sin(yaw)*.12])(F.eye({x:me.x,y:me.y,z:me.z,yaw})):(q=>[q[0],q[1]-.25,q[2]])(F.eye({x:p[4],y:p[5],z:p[6],yaw:p[7]}));for(const t of e.e){tracer(o,t);if(!e.w||Math.random()<.5)puff(t,[rnd(.3),.5,rnd(.3)],.16,.35,DUST,1.4);}if(!mine)gunSnd(e.w,vol([p[4],0,p[6]])*.6);}
  else if(e.k==='swing'){if(!mine)noise(.12,1500,300,vol(p&&[p[4],0,p[6]])*.3);const q=men.get(e.id);if(q)q.sw=.3;}
  else if(e.k==='hit'){if(e.by===myId){hitT=.12;tone('square',e.head?1500:950,e.head?1500:950,.05,.12);}}
  else if(e.k==='out'){const a=who(e.a),b=who(e.b);if(b)feed(...(a?[['',a[1],a[2]],'tagged']:[]),['',b[1],b[2]]);vanish(e.p);const q=men.get(e.b);if(q)q.gone=true;tone('sine',620,180,.3,vol(e.p)*.25);
    if(e.b===myId)say(a?a[1]+' tagged you':'You were tagged',3);else if(e.a===myId)say('You tagged '+(b?b[1]:'them'),1.5);}
  else if(e.k==='heal'){if(mine)tune([660,880],.25);}
  else if(e.k==='flag'){const us=me&&e.team===me.team,n=p?p[1]:'',tm=F.TEAMS[e.team];if(e.a==='take'){say(mine?'You took the '+tm+' flag!':us?n+' has your flag!':n+' took the '+tm+' flag',2.5);tune(us?[330,262]:[392,523],.35);}
    else if(e.a==='drop'){say(tm+' flag dropped',2);tone('square',300,200,.2,.15);}else if(e.a==='return'){say(tm+' flag is back home',2);tune([440,440],.2);}else{say((p?F.TEAMS[p[2]]:'')+' captured the flag!',3.5);tune(us?[392,330,262,196]:[523,659,784,1047],.45);}}
  else if(e.k==='over'){say(e.w<0?"It's a draw":F.TEAMS[e.w]+' wins the match!',9);tune([523,659,784,1047,784,1047],.4);}
  else if(e.k==='start')say('New match. Go!',3);
}

// ================= controls =================
const keys={};let firing=false,locked=false;const cv=$('view');
// Play always resumes at once ("free" aiming). If the browser then grants mouse capture, that takes over.
let free=false,triedAt=0,curX=.5,curY=.5,turnV=0,mvx=0,mvz=0,stuckT=0;const easy=()=>$('ctrl').value==='easy';const active=()=>locked||free;
function grab(){triedAt=performance.now();if(cv.requestPointerLock)try{const r=cv.requestPointerLock();if(r&&r.catch)r.catch(()=>{});}catch(e){}}
function lock(){audio();$('pause').hidden=true;free=true;curX=curY=.5;cv.style.cursor='none';if(easy())return;grab();setTimeout(()=>{if(mode&&free){cv.style.cursor='crosshair';say('Point the mouse left or right to turn. Middle of the screen goes straight.',5);}},700);}
function pause(){free=false;firing=false;cv.style.cursor='';for(const k in keys)keys[k]=0;if(!mode)return;$('ptext').textContent=mode==='solo'?"The bots don't wait for you.":'The match keeps going while you’re paused.'+(room?' Room code '+room+'.':'');$('pause').hidden=false;}
document.addEventListener('pointerlockchange',()=>{const was=locked;locked=document.pointerLockElement===cv;if(locked){free=false;cv.style.cursor='none';$('pause').hidden=true;if(msgT>0&&/^Point the mouse/.test($('msg').textContent))$('msg').textContent='';}else if(was)pause();});
addEventListener('mousemove',e=>{if(!active()||easy())return;if(free){curX=e.clientX/innerWidth;curY=e.clientY/innerHeight;return;}if(Math.abs(e.movementX)>250||Math.abs(e.movementY)>250)return;const s=+$('sens').value*.0019;yaw-=e.movementX*s;pitch=clamp(pitch-e.movementY*s,-1.35,1.2);});
addEventListener('mousedown',e=>{if(!active()||e.target!==cv)return;if(free&&!easy()&&performance.now()-triedAt>1500)grab();if(e.button===0)firing=true;if(e.button===2)hitMelee();});addEventListener('mouseup',e=>{if(e.button===0)firing=false;});
addEventListener('contextmenu',e=>{if(mode)e.preventDefault();});addEventListener('wheel',e=>{if(active())swap(1-weapon);},{passive:true});
addEventListener('keydown',e=>{if(!mode||!$('menu').hidden)return;if(['Tab','Space','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.code)&&active())e.preventDefault();if(e.code==='Escape'&&free)return pause();if(!active())return;if(e.repeat)return;keys[e.code]=1;if(e.code==='KeyR')reload();if(e.code==='Digit1')swap(0);if(e.code==='Digit2')swap(1);if(e.code==='KeyV'||e.code==='KeyF')hitMelee();});
addEventListener('keyup',e=>{keys[e.code]=0;});addEventListener('blur',()=>{for(const k in keys)keys[k]=0;firing=false;});
const alive=()=>me&&!me.dead&&snap&&!snap.ov;
function swap(w){if(w===weapon||!me)return;weapon=w;rel=0;cd=.25;kick=.12;}
function reload(){const W=F.WEAPONS[weapon];if(rel>0||ammo[weapon]>=W.mag||!alive())return;rel=W.reload;tone('square',500,300,.05,.1);}
function hitMelee(){if(!alive()||mcd>0)return;mcd=F.MELEE.cd;swing=.3;report();send({t:'m'});noise(.12,1500,300,.3);}
function report(){if(me&&!me.dead)send({t:'u',p:[me.x,me.y,me.z],yaw,pitch,w:weapon});}
// nearest opponent roughly in front and in plain sight
const myEye=()=>F.eye({x:me.x,y:me.y,z:me.z,yaw});
function target(){if(!me||me.dead)return null;const o=myEye();let best=null,bd=1e9;for(const q of men.values()){const s=q.s;if(s[2]===me.team||s[10]>0)continue;const p=q.g.position;if(Math.hypot(p.x-o[0],p.z-o[2])>42)continue;const v=F.sees(o,{x:p.x,y:p.y,z:p.z,yaw:s[7]});if(!v)continue;const dx=v[0]-o[0],dy=v[1]-.05-o[1],dz=v[2]-o[2],l=Math.hypot(dx,dz);if(l<.3)continue;let off=Math.atan2(-dx,-dz)-yaw;off=Math.atan2(Math.sin(off),Math.cos(off));if(Math.abs(off)>.3)continue;const sc=l*(1+Math.abs(off)*4);if(sc>=bd)continue;bd=sc;best={off,pitch:Math.atan2(dy,l)};}return best;}
function shoot(){const W=F.WEAPONS[weapon];if(cd>0||rel>0)return;if(ammo[weapon]<=0)return reload();cd=W.cd;ammo[weapon]--;kick=weapon?.16:.05;
  const d=[];const a=easy()?target():null,ay=a?yaw+a.off*.85:yaw,ap=a?a.pitch:pitch;for(let i=0;i<W.pellets;i++)d.push(F.spread(ay,ap,W.spread));report();send({t:'f',w:weapon,d});gunSnd(weapon,.7);flash.visible=true;flash.t=.04;flash.rotation.z=Math.random()*6;if(!ammo[weapon])reload();}
const gp={};function pad(dt){let g=null;try{for(const q of navigator.getGamepads())if(q&&q.connected&&q.mapping==='standard'){g=q;break;}}catch(e){}if(!g)return[0,0,0,0];const z=v=>Math.abs(v)<.18?0:v,b=i=>g.buttons[i]&&g.buttons[i].value>.4,once=(i,f)=>{if(b(i)&&!gp[i])f();gp[i]=b(i);};
  if($('pause').hidden){yaw-=z(g.axes[2])*Math.abs(g.axes[2])*3.6*dt;pitch=clamp(pitch-z(g.axes[3])*Math.abs(g.axes[3])*2.4*dt,-1.5,1.5);once(2,reload);once(3,()=>swap(1-weapon));once(1,hitMelee);once(5,hitMelee);}
  return[z(g.axes[0]),z(g.axes[1]),b(0),b(7)];}

// ================= overview map: houses, walls, trees, flags and everyone's position =================
const mapC=$('map'),mg=mapC.getContext('2d'),MS=mapC.width/(F.HX*2+4),mx_=x=>(x+F.HX+2)*MS,mz_=z=>(z+F.HZ+2)*MS;
const mapBase=(()=>{const c=document.createElement('canvas');c.width=mapC.width;c.height=mapC.height;const g=c.getContext('2d');g.fillStyle='#59683c';g.fillRect(0,0,c.width,c.height);
  for(let z=-F.HZ-2;z<F.HZ+2;z+=2)for(let x=-F.HX-2;x<F.HX+2;x+=2){g.fillStyle='rgba(255,245,200,'+clamp(F.H(x+1,z+1)*.055,0,.24)+')';const a=Math.round(mx_(x)),b=Math.round(mz_(z));g.fillRect(a,b,Math.round(mx_(x+2))-a,Math.round(mz_(z+2))-b);}
  const dot=(x,z,r,c)=>{g.fillStyle=c;g.beginPath();g.arc(mx_(x),mz_(z),r*MS,0,7);g.fill();};
  F.SHRUBS.forEach(q=>dot(q.x,q.z,1,'#40512c'));F.ROCKS.forEach(q=>dot(q.x,q.z,1,'#96938a'));F.TREES.forEach(q=>dot(q.x,q.z,1.7,'#35462a'));
  for(const b of F.BOXES)if(b.m==='stone'){g.fillStyle='#aaa598';g.fillRect(mx_(b.x-b.w/2),mz_(b.z-b.d/2),b.w*MS,b.d*MS);}
  for(const r of F.ROOFS){g.fillStyle=['#a5593c','#5c7d8a','#8b7c6b'][r.side];g.fillRect(mx_(r.x-r.w/2),mz_(r.z-r.d/2),r.w*MS,r.d*MS);g.strokeStyle='rgba(20,14,10,.7)';g.lineWidth=2;g.strokeRect(mx_(r.x-r.w/2),mz_(r.z-r.d/2),r.w*MS,r.d*MS);g.beginPath();g.moveTo(mx_(r.x-r.w/2),mz_(r.z));g.lineTo(mx_(r.x+r.w/2),mz_(r.z));g.stroke();}return c;})();
const CSS=['#ff8a3c','#35d8cf'];
function drawMap(){const g=mg;g.drawImage(mapBase,0,0);
  for(const p of snap.pl.slice().sort((a,b)=>(a[0]===myId)-(b[0]===myId))){if(p[10]>0)continue;const mine=p[0]===myId,x=mx_(mine?me.x:p[4]),z=mz_(mine?me.z:p[6]),a=mine?yaw:p[7],r=mine?15:9;g.save();g.translate(x,z);g.rotate(-a);g.beginPath();g.moveTo(0,-r*1.35);g.lineTo(r*.85,r*.8);g.lineTo(0,r*.35);g.lineTo(-r*.85,r*.8);g.closePath();g.fillStyle=mine?'#ffffff':CSS[p[2]];g.strokeStyle=mine?CSS[p[2]]:'#17120e';g.lineWidth=mine?5:3;g.stroke();g.fill();g.restore();}
  snap.fl.forEach((f,i)=>{const own=f[0]==='carried'&&f[4]===myId,x=mx_(own?me.x:f[1]),z=mz_(own?me.z:f[3]);g.lineJoin='round';g.strokeStyle='#17120e';g.lineWidth=7;g.beginPath();g.moveTo(x,z);g.lineTo(x,z-28);g.lineTo(x+20,z-21);g.lineTo(x,z-13);g.stroke();g.strokeStyle='#fff';g.lineWidth=3;g.beginPath();g.moveTo(x,z);g.lineTo(x,z-28);g.stroke();g.fillStyle=CSS[i];g.beginPath();g.moveTo(x,z-28);g.lineTo(x+20,z-21);g.lineTo(x,z-13);g.fill();});
  // you: pulsing yellow ring and a label, drawn on top
  if(!me.dead){const x=mx_(me.x),z=mz_(me.z),r=24+Math.sin(performance.now()/180)*4,low=z<70;g.strokeStyle='#ffe03a';g.lineWidth=4;g.beginPath();g.arc(x,z,r,0,7);g.stroke();g.font='700 24px "Chakra Petch",sans-serif';g.textAlign='center';g.lineWidth=6;g.strokeStyle='#17120e';const tx=clamp(x,30,mapC.width-30),ty=low?z+50:z-34;g.strokeText('YOU',tx,ty);g.fillStyle='#ffe03a';g.fillText('YOU',tx,ty);}}

// ================= frame =================
let wallV=0,camY=0,lean=0,ex=0,ez=0,slow=.016,low=0,lowAt=4,prev=performance.now(),upT=0,hudT=0;const v3=new T.Vector3();
function marker(i,f){const el=$('m'+i);const y=f[2]+(f[0]==='carried'?2.9:3.1);v3.set(f[1],y,f[3]).project(cam);const mineC=f[0]==='carried'&&f[4]===myId;let x=v3.x,yy=v3.y;if(v3.z>1){x=-x;yy=-yy;const m=Math.max(Math.abs(x),Math.abs(yy),.01);x/=m;yy/=m;}
  el.hidden=mineC;el.style.left=(50+clamp(x,-.94,.94)*50)+'%';el.style.top=(50-clamp(yy,-.8,.8)*50)+'%';const d=me?Math.round(Math.hypot(f[1]-me.x,f[3]-me.z)):0;const t=(me&&me.team===i?'Yours':'Take it')+(f[0]==='carried'?' (stolen)':f[0]==='down'?' (dropped)':'')+' '+d+'m';if(el.textContent!==t)el.textContent=t;}
// arrow that shows the way to the goal, walking around walls rather than pointing through them
function guide(s){const own=s.fl[me.team],foe=s.fl[1-me.team],tm=F.TEAMS[1-me.team];let gx=foe[1],gy=foe[2],gz=foe[3],t='Get the '+tm+' flag!';if(me.flag){gx=me.team?F.FLAG_X:-F.FLAG_X;gz=0;gy=F.H(gx,0);t='Run home with the flag!';}else if(own[0]!=='home'&&(foe[0]==='carried'||Math.hypot(own[1]-me.x,own[3]-me.z)<Math.hypot(foe[1]-me.x,foe[3]-me.z))){gx=own[1];gy=own[2];gz=own[3];t=own[0]==='down'?'Touch your flag to bring it back!':'Tag the player with your flag!';}else if(foe[0]==='carried')t='Protect your teammate with the flag!';
  $('carry').hidden=!!(me.dead||s.ov);$('carry').lastChild.textContent=t;const[ax,az]=F.steer(me,gx,gy,gz,24),p={x:me.x+ax,z:me.z+az};let r=Math.atan2(-(p.x-me.x),-(p.z-me.z))-yaw;$('way').style.transform='rotate('+(-r)+'rad)';}
function hud(){
  const s=snap;if(!s||!me)return;[0,1].forEach(i=>{const e=$('s'+i);e.firstChild.nodeValue=s.sc[i];e.lastChild.textContent=F.TEAMS[i]+(me.team===i?' (you)':'');});
  $('clock').firstChild.nodeValue=s.ov?'0:00':Math.floor(s.tm/60)+':'+String(s.tm%60).padStart(2,'0');
  $('hp').firstChild.textContent=me.hp;const b=$('hp').querySelector('b');b.style.width=me.hp+'%';b.style.background=me.hp<35?'#ff4038':'#8fd14f';
  $('ammo').firstChild.textContent=rel>0?'Reloading':ammo[weapon];$('ammo').lastChild.textContent=F.WEAPONS[weapon].name;guide(s);
  if(me.dead)$('msg').textContent=$('msg').textContent.replace(/ · .*/,'')+' · back in '+Math.ceil(me.dead),msgT=.3;
  const show=!!(keys.Tab||s.ov);$('board').hidden=!show;if(show){const t=document.createElement('table');const row=(c,tag,cl)=>{const r=document.createElement('tr');if(cl)r.className=cl;c.forEach(x=>{const d=document.createElement(tag);d.textContent=x;r.append(d);});t.append(r);};row(['Player','Captures','Tags','Tagged out'],'th');
    s.pl.slice().sort((a,b)=>a[2]-b[2]||b[15]-a[15]||b[13]-a[13]).forEach(p=>row([p[1]+(p[0]===myId?' (you)':p[3]?' (bot)':''),p[15],p[13],p[14]],'td','t'+p[2]));$('board').replaceChildren(t);}
}
function frame(now){
  requestAnimationFrame(frame);const dt=Math.min(.05,(now-prev)/1000);prev=now;const time=now/1000;
  const[gx,gy,gj,gf]=mode?pad(dt):[0,0,0,0];
  if(mode&&me){
    cd=Math.max(0,cd-dt);mcd=Math.max(0,mcd-dt);if(rel>0){rel-=dt;if(rel<=0){ammo[weapon]=F.WEAPONS[weapon].mag;tone('square',300,600,.06,.12);}}
    let sp=0;
    // turning: speed eases in and out; level gaze unless aiming at someone
    const tgt=easy()?target():null;
    if(active()){let w=(keys.ArrowRight?1:0)-(keys.ArrowLeft?1:0);
      if(free&&!easy()){const o=curX*2-1,m=Math.max(0,Math.abs(o)-.15)/.85;w+=Math.sign(o)*m*m*1.6;pitch+=((.5-curY)*1.1-pitch)*Math.min(1,dt*7);}
      turnV+=(w-turnV)*Math.min(1,dt*11);yaw-=turnV*(easy()?2.3:2.6)*dt;
      if(easy()){pitch+=((tgt?tgt.pitch:lean>.5&&me.y>F.H(me.x,me.z)+2?-.3:0)-pitch)*Math.min(1,dt*8);if(tgt&&!w)yaw+=clamp(tgt.off,-1.6*dt,1.6*dt);}}
    if(alive()){const f=(keys.KeyW||keys.ArrowUp?1:0)-(keys.KeyS||keys.ArrowDown?1:0)-gy,r=(keys.KeyD?1:0)-(keys.KeyA?1:0)+gx,s=Math.sin(yaw),c=Math.cos(yaw);
      const ox=me.x,oz=me.z;const k=Math.min(1,dt*12),l=Math.max(1,Math.hypot(f,r));mvx+=((-s*f+c*r)/l-mvx)*k;mvz+=((-c*f-s*r)/l-mvz)*k;if(!f&&!r&&Math.hypot(mvx,mvz)<.03)mvx=mvz=0;
      const hop=keys.KeyJ||keys.ShiftLeft||keys.ShiftRight||(easy()&&stuckT>.12);const cf=F.comfort(me,yaw,mvx,mvz,F.SPEED,snap.fl.some(q=>q[0]==='down'&&Math.hypot(q[1]-me.x,q[3]-me.z)<3)?.6:0);if(easy()&&cf.turn&&f>0&&!keys.ArrowLeft&&!keys.ArrowRight&&!tgt){wallV+=(cf.turn-wallV)*Math.min(1,dt*8);}else wallV+=(0-wallV)*Math.min(1,dt*10);yaw+=wallV*2*dt;F.move(me,cf.mx,cf.mz,hop||gj,me.flag?F.CARRY_SPEED:F.SPEED,dt);sp=Math.hypot(me.x-ox,me.z-oz)/dt;stuckT=(f||r)&&sp<2&&me.on&&!cf.wall&&Math.abs(me.x)<F.HX-.5&&Math.abs(me.z)<F.HZ-.5?stuckT+dt:0;if(me.on)bob+=sp*dt;if(firing||gf||keys.Space)shoot();}
    upT+=dt;if(upT>.045){upT=0;report();}
    const eye=myEye(),kk=Math.min(1,dt*11);lean+=((eye[3]?1:0)-lean)*kk;if(Math.hypot(eye[0]-me.x-ex,eye[2]-me.z-ez)>3)ex=ez=0;ex+=(eye[0]-me.x-ex)*kk;ez+=(eye[2]-me.z-ez)*kk;const cy=me.y+(me.dead?(F.RESPAWN-me.dead)*1.2:0);camY=Math.abs(cy-camY)>1.8?cy:camY+(cy-camY)*Math.min(1,dt*(me.on?15:40));
    cam.position.set(me.x+ex,camY+F.EYE+Math.sin(bob*1.6)*.02,me.z+ez);cam.rotation.set(pitch,yaw,0);
    kick=Math.max(0,kick-dt*.9);swing=Math.max(0,swing-dt);const lo=rel>0?Math.sin(Math.min(1,rel*3)*1.57)*.25:0,sw=Math.sin(swing/.3*3.14);
    view.visible=!me.dead;view.position.set(.2-sw*.16+Math.sin(bob*.8)*.012,-.19-lo+Math.abs(Math.sin(bob*.8))*.012,-.4+kick*.7-sw*.35);view.rotation.set(kick*1.2-lo*1.4,sw*.9,sw*.5);vg[0].visible=!weapon;vg[1].visible=!!weapon;
    if(flash.visible&&(flash.t-=dt)<=0)flash.visible=false;
    hudT+=dt;if(hudT>.08){hudT=0;hud();drawMap();}snap&&snap.fl.forEach((f,i)=>marker(i,f));
    if(mode==='join'&&now-seenS>12000)leave('Lost the connection to the host.');
  }else{const a=time*.05;cam.position.set(Math.cos(a)*40,15,Math.sin(a)*27);cam.lookAt(0,3,0);view.visible=false;}
  // other fighters
  for(const q of men.values()){const s=q.s,g=q.g,k=Math.min(1,dt*13),ox=g.position.x,oz=g.position.z;g.position.lerp(v3.set(s[4],s[5],s[6]),k);let dy=s[7]-g.rotation.y;dy=Math.atan2(Math.sin(dy),Math.cos(dy));g.rotation.y+=dy*k;
    const v=Math.hypot(g.position.x-ox,g.position.z-oz)/Math.max(dt,.001);q.ph+=v*dt*1.9;const w=Math.sin(q.ph),am=Math.min(.75,v*.14);q.L.rotation.x=w*am;q.R.rotation.x=-w*am;q.L.k.rotation.x=-Math.max(0,-Math.cos(q.ph))*am*1.5;q.R.k.rotation.x=-Math.max(0,Math.cos(q.ph))*am*1.5;q.b.position.y=Math.abs(Math.cos(q.ph))*am*.05;q.arms.rotation.x=s[8]-(q.sw>0?Math.sin((q.sw-=dt)/.3*3.14)*.9:0);q.head.rotation.x=s[8]*.7;q.guns[0].visible=!s[11];q.guns[1].visible=!!s[11];
    q.lean+=((F.eye({x:s[4],y:s[5],z:s[6],yaw:s[7]})[3]?1:0)-q.lean)*k;q.up.rotation.x=-q.lean*.75;q.up.position.z=-q.lean*.6;q.up.position.y=.92+q.lean*.16;q.arms.rotation.x+=q.lean*.75;q.head.rotation.x+=q.lean*.6;
    // tagged players are simply gone until they respawn
    g.visible=!(s[10]>0||q.gone);if(!g.visible)continue;
    g.children[1].visible=!me||s[2]===me.team||Math.hypot(s[4]-me.x,s[6]-me.z)<14&&!!F.sees(myEye(),{x:s[4],y:s[5],z:s[6],yaw:s[7]});}
  // flags and packs
  if(snap)snap.fl.forEach((f,i)=>{const g=flagM[i],c=f[0]==='carried'&&men.get(f[4]);g.visible=!(f[0]==='carried'&&f[4]===myId);if(c){g.position.set(c.g.position.x+Math.sin(c.g.rotation.y)*.35,c.g.position.y+.35,c.g.position.z+Math.cos(c.g.rotation.y)*.35);}else g.position.set(f[1],f[2],f[3]);g.rotation.z=f[0]==='down'?.35:0;});
  else flagM.forEach((g,i)=>g.position.set(i?F.FLAG_X:-F.FLAG_X,F.H(F.FLAG_X,0),0));
  flagM.forEach((g,i)=>{const p=g.cloth.geometry.attributes.position;for(let k=0;k<p.count;k++){const x=p.getX(k)+.65;p.setZ(k,Math.sin(x*4-time*7+i)*.1*x);}p.needsUpdate=true;});
  packM.forEach((g,i)=>{g.visible=!snap||!!snap.pk[i];g.rotation.y=time*1.4;g.position.y=F.PACKS[i].y+.45+Math.sin(time*2+i)*.06;});
  // dust and tracers
  for(const q of drops){if(q.life<=0)continue;q.life-=dt;q.m.position.addScaledVector(q.v,dt);const u=clamp(q.life/q.l0,0,1);q.m.scale.setScalar(q.s*(1+(1-u)*q.gr));q.m.material.opacity=u*.75;q.m.visible=q.life>0;}
  for(const q of tracers)if(q.t>0){q.t-=dt;q.l.material.opacity=Math.max(0,q.t/.08)*.7;if(q.t<=0)q.l.visible=false;}
  hurtT=Math.max(0,hurtT-dt*1.6);$('hurt').style.opacity=mode&&me?Math.max(hurtT*.7,me.dead?.9:0,me.hp<30?.3:0):0;
  hitT-=dt;$('cross').className=hitT>0?'hit':'';if(msgT>0&&(msgT-=dt)<=0)$('msg').textContent='';
  // slower computer? trade sharpness and shadows for smooth motion
  slow=slow*.97+dt*.03;if(slow>.03&&time-lowAt>3&&low<3){low++;lowAt=time;if(low===1){ren.setPixelRatio(1);tufts.visible=false;}if(low===2){sun.castShadow=false;}if(low===3)ren.setPixelRatio(.7);size();}
  ren.render(scene,cam);
}
const norm=(x,y,z)=>{const l=Math.hypot(x,y,z)||1;return[x/l,y/l,z/l];};
$('name').value=store.get('name','');$('name').onchange=()=>store.set('name',myName());$('sens').value=store.get('sens','1');$('sens').onchange=()=>store.set('sens',$('sens').value);
const KEYS={easy:[['↑ ↓','walk'],['← →','turn'],['Space','shoot (aims for you)'],['J','jump'],['V','shove'],['1 / 2','change gun'],['A D','sidestep'],['Esc','pause']],mouse:[['W A S D','walk'],['Mouse','aim'],['Click or Space','shoot'],['J or Shift','jump'],['V or right click','shove'],['1 / 2','change gun'],['R','reload'],['Tab','scores'],['Esc','pause']]};
function showKeys(){$('keys').replaceChildren(...KEYS[$('ctrl').value].concat([['Controller','works too']]).map(([k,t])=>{const e=document.createElement('span'),b=document.createElement('b');b.textContent=k;e.append(b,' '+t);return e;}));$('sensL').hidden=easy();}
$('ctrl').value=store.get('ctrl','easy')==='mouse'?'mouse':'easy';$('ctrl').onchange=()=>{store.set('ctrl',$('ctrl').value);showKeys();};showKeys();
const q=new URLSearchParams(location.search).get('room');if(q){$('code').value=q.slice(0,5).toUpperCase();$('err').textContent='You’ve been invited. Enter your name and press Join.';}
if(location.hostname==='localhost')window.__ff={get g(){return game;},get me(){return me;},get snap(){return snap;},get mode(){return mode;},get room(){return room;},get free(){return free;},get locked(){return locked;},get yaw(){return yaw;},get pitch(){return pitch;},get men(){return men.size;},look(y,p){yaw=y;pitch=p;},keys,fire(b){firing=b;},put(x,y,z){me.x=x;me.y=y;me.z=z;const p=game.pl.get(myId);p.x=x;p.y=y;p.z=z;},cam,scene,ren,menOf:()=>[...men.values()],get slow(){return slow;},get low(){return low;}};
requestAnimationFrame(frame);
})();
