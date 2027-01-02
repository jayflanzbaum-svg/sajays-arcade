// FLAGFALL rules engine: terrain, buildings, movement, shooting, flags and bots. No rendering or networking, so it runs in Node too.
(function(root){
'use strict';
const R=.4,HT=1.8,EYE=1.6,GRAV=20,JUMP=8,STEP=.56,HX=48,HZ=30,SPEED=7,CARRY_SPEED=6;
const WEAPONS=[
  {name:'Rifle',cd:.12,dmg:13,pellets:1,spread:.012,mag:30,reload:1.5,range:110},
  {name:'Scattergun',cd:.85,dmg:10,pellets:8,spread:.06,mag:6,reload:2,range:28},
];
const MELEE={cd:.6,dmg:55,range:2.3};
const TEAMS=['Ember','Tide'],WIN=3,MATCH=300,RESPAWN=3,FLAG_X=40;
const clamp=(v,a,b)=>v<a?a:v>b?b:v;
const smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};
// Everything is listed for one half of the map; the other half is the same thing rotated 180 degrees.

// ---- terrain: a 1 m height grid, shared exactly by the rules and the picture ----
const HILLS=[[-26,-6,1.7,5],[-8,-22,3.2,6],[-29,22,3.4,7],[-7,23,2.4,5],[-22,2,.9,4],[-44,-24,2.5,6],[0,0,1.3,9]];
const LOTS=[{x:-36,z:-17,w:10,d:8},{x:-17,z:13,w:10,d:8},{x:-15,z:-15,w:7,d:6},{x:-40,z:0,w:7,d:10}];
const lots=[{x:0,z:0,w:14,d:10},...LOTS,...LOTS.map(l=>({...l,x:-l.x,z:-l.z}))];
function raw(x,z){let h=.35*Math.sin(x*.21)*Math.sin(z*.27)+.35;for(const[a,b,c,s]of HILLS)for(const k of a||b?[1,-1]:[1])h+=c*Math.exp(-((x-k*a)**2+(z-k*b)**2)/(2*s*s));return h;}
for(const l of lots)l.y=raw(l.x,l.z);
function shape(x,z){let h=raw(x,z);for(const l of lots){const q=Math.hypot(Math.max(0,Math.abs(x-l.x)-l.w/2-1.2),Math.max(0,Math.abs(z-l.z)-l.d/2-1.2));h+=(l.y-h)*(1-smooth(q/4.5));}
  const e=Math.max(Math.abs(x)-HX,Math.abs(z)-HZ,0);return h+Math.min(11,e*.6)+(e?Math.sin(x*.3)*Math.cos(z*.23)*Math.min(1.5,e*.1):0);}
const TX=HX+32,TZ=HZ+32,TW=TX*2+1,TD=TZ*2+1,grid=new Float32Array(TW*TD);
for(let j=0;j<TD;j++)for(let i=0;i<TW;i++)grid[j*TW+i]=shape(i-TX,j-TZ);
function H(x,z){x=clamp(x+TX,0,TW-1.001);z=clamp(z+TZ,0,TD-1.001);const i=x|0,j=z|0,u=x-i,v=z-j,k=j*TW+i,a=grid[k],b=grid[k+1],c=grid[k+TW],d=grid[k+TW+1];return u>v?a+(b-a)*u+(d-b)*v:a+(d-c)*u+(c-a)*v;}

// ---- solid things: boxes with a bottom and a top ----
const BOXES=[],WINS=[],ROOFS=[],DOORS=[];
const box=(x0,x1,y0,y1,z0,z1,m,side)=>BOXES.push({x:(x0+x1)/2,z:(z0+z1)/2,w:Math.abs(x1-x0),d:Math.abs(z1-z0),y0,y1,m,side});
const WT=.3,F1=.12,F2=3.2,TOP=6.3,RISE=(F2-F1)/12,RUN=.42;
// s is 1 or -1: which way round the building stands
function builder(l,s,side){
  const Y=l.y,put=(u0,u1,y0,y1,v0,v1,m)=>box(l.x+s*u0,l.x+s*u1,Y+y0,Y+y1,l.z+s*v0,l.z+s*v1,m,side);
  // wall along u (n=[0,±1]) or along v (n=[±1,0]); holes: [centre, width, bottom, top]
  function wall(n,at,a,b,y0,y1,holes){const alongU=!n[0],seg=(p,q,lo,hi)=>{if(q-p<.01||hi-lo<.01)return;alongU?put(p,q,lo,hi,at-WT/2,at+WT/2,'wall'):put(at-WT/2,at+WT/2,lo,hi,p,q,'wall');};
    let p=a;for(const[c,w,lo,hi]of holes.slice().sort((q,r)=>q[0]-r[0])){seg(p,c-w/2,y0,y1);seg(c-w/2,c+w/2,y0,y0+lo);seg(c-w/2,c+w/2,y0+hi,y1);p=c+w/2;
      const o={x:l.x+s*(alongU?c:at),z:l.z+s*(alongU?at:c),y:Y+y0,nx:s*n[0],nz:s*n[1],w,lo,hi,side};(lo>0?WINS:DOORS).push(o);}
    seg(p,b,y0,y1);}
  // twelve steps climbing toward +u (dir 1) or -u (dir -1)
  function stairs(u,dir,v0,v1){for(let i=0;i<12;i++)put(u+dir*i*RUN,u+dir*(i+1)*RUN,F1,F1+RISE*(i+1),v0,v1,'wood');}
  return{put,wall,stairs};
}
const WIN_=c=>[c,1.7,.9,2.35],DOOR=(c,w)=>[c,w||1.7,0,2.35];
function house(l,s,side){const{put,wall,stairs}=builder(l,s,side),U=l.w/2,V=l.d/2,a=U-WT/2,b=V-WT/2,iu=U-WT,iv=V-WT;
  put(-U,U,-1.5,F1,-V,V,'floor');
  wall([0,1],b,-U,U,F1,3,[DOOR(-2),WIN_(2)]);wall([0,-1],-b,-U,U,F1,3,[WIN_(3.6)]);wall([1,0],a,-iv,iv,F1,3,[DOOR(1)]);wall([-1,0],-a,-iv,iv,F1,3,[WIN_(.8)]);
  put(-U,U,3,F2,-2.1,V,'floor');put(-U,-2.7,3,F2,-V,-2.1,'floor');put(2.04,U,3,F2,-V,-2.1,'floor');put(-2.7,2.04,3,F2,-V,-iv,'floor');
  stairs(-3,1,-iv,-2.2);put(-2.7,2.04,F2,F2+.95,-2.2,-2.1,'wood');put(-2.8,-2.7,F2,F2+.95,-iv,-2.1,'wood');
  wall([0,1],b,-U,U,F2,6.1,[WIN_(-2.6),WIN_(2.6)]);wall([0,-1],-b,-U,U,F2,6.1,[WIN_(3.6)]);wall([1,0],a,-iv,iv,F2,6.1,[WIN_(.8)]);wall([-1,0],-a,-iv,iv,F2,6.1,[WIN_(.8)]);
  put(-U,U,6.1,TOP,-V,V,'wood');ROOFS.push({x:l.x,z:l.z,y:l.y+TOP,w:l.w,d:l.d,h:2.3,side});}
function cabin(l,s,side){const{put,wall}=builder(l,s,side),U=l.w/2,V=l.d/2,iv=V-WT;put(-U,U,-1.5,F1,-V,V,'floor');
  wall([0,1],V-WT/2,-U,U,F1,3,[DOOR(-1.4),WIN_(1.6)]);wall([0,-1],-V+WT/2,-U,U,F1,3,[DOOR(1.4),WIN_(-1.6)]);wall([1,0],U-WT/2,-iv,iv,F1,3,[WIN_(0)]);wall([-1,0],-U+WT/2,-iv,iv,F1,3,[WIN_(0)]);
  put(-U,U,3,F2,-V,V,'wood');ROOFS.push({x:l.x,z:l.z,y:l.y+F2,w:l.w,d:l.d,h:1.7,side});}
function hall(l){const U=7,V=5,iv=V-WT;{const{put}=builder(l,1,2);put(-U,U,-1.5,F1,-V,V,'floor');put(-U,U,3,F2,-3.1,3.1,'floor');put(-U,U,6.1,TOP,-V,V,'wood');}
  for(const s of[1,-1]){const{put,wall,stairs}=builder(l,s,2);
    wall([0,-1],-V+WT/2,-U,U,F1,3,[DOOR(4)]);wall([-1,0],-U+WT/2,-iv,iv,F1,3,[DOOR(0,2),WIN_(3)]);
    put(-U,-3.8,3,F2,-V,-3.1,'floor');put(1.04,U,3,F2,-V,-3.1,'floor');put(-3.8,1.04,3,F2,-V,-iv,'floor');
    stairs(-4,1,-iv,-3.2);put(-3.8,1.04,F2,F2+.95,-3.2,-3.1,'wood');put(-3.9,-3.8,F2,F2+.95,-iv,-3.1,'wood');
    wall([0,-1],-V+WT/2,-U,U,F2,6.1,[WIN_(2.4),WIN_(5)]);wall([-1,0],-U+WT/2,-iv,iv,F2,6.1,[WIN_(-1.6),WIN_(1.6)]);}
  ROOFS.push({x:l.x,z:l.z,y:l.y+TOP,w:14,d:10,h:2.8,side:2});}
hall(lots[0]);
for(let t=0;t<2;t++){const s=t?-1:1,L=lots.slice(1+t*4);house(L[0],s,t);house(L[1],-s,t);cabin(L[2],s,t);}
// low stone walls, boulders, trees and shrubs
const TREES=[],SHRUBS=[],ROCKS=[];
const both=f=>{f(1,0);f(-1,1);};
for(const[x,z,w,d]of[[-33,-6.5,.6,4.5],[-33,6.5,.6,4.5],[-26,-14,5,.6],[-27,10,.6,5],[-10,-8,5,.6],[-8,20,.6,5],[-24,-1,.6,5]])
  both((s,t)=>{const long=w>d,n=5;for(let i=0;i<n;i++){const q=((i+.5)/n-.5)*(long?w:d),cx=s*(x+(long?q:0)),cz=s*(z+(long?0:q)),hw=(long?w/n:w)/2,hd=(long?d:d/n)/2,g=Math.min(H(cx-hw,cz-hd),H(cx+hw,cz+hd),H(cx,cz)),tp=H(cx,cz)+1.15;box(cx-hw,cx+hw,g-.4,tp,cz-hd,cz+hd,'stone',t);}});
let seed=20261229;const rng=()=>{seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
const inLot=(x,z,m)=>lots.some(l=>Math.abs(x-l.x)<l.w/2+m&&Math.abs(z-l.z)<l.d/2+m);
const PACKS=[{x:0,z:-14},{x:0,z:14},{x:-26,z:16},{x:26,z:-16}].map(k=>({...k,y:H(k.x,k.z)}));
function scatter(n,pad,far,fn){const own=[];for(let tries=0;tries<4000&&own.length<n;tries++){const x=-HX+2+rng()*(HX-2.5),z=(rng()*2-1)*(HZ-2);
  if(inLot(x,z,pad)||x<-30&&z>-14&&z<9||PACKS.some(k=>Math.hypot(k.x-x,k.z-z)<2)||[...TREES,...ROCKS].some(q=>Math.hypot(q.x-x,q.z-z)<far)||own.some(q=>Math.hypot(q[0]-x,q[1]-z)<far)||Math.hypot(2*x,2*z)<far)continue;
  if(BOXES.some(b=>b.m==='stone'&&Math.abs(x-b.x)<b.w/2+1.6&&Math.abs(z-b.z)<b.d/2+1.6))continue;own.push([x,z]);const r=[rng(),rng(),rng()];both((s,t)=>fn(s*x,s*z,r,t));}}
scatter(12,2.2,4.5,(x,z,r,t)=>{const y=H(x,z),w=1.5+r[0]*1.4,d=1.4+r[1]*1.2,h=1+r[2]*1.1;ROCKS.push({x,z,y,w,d,h,rot:r[0]*6});box(x-w/2,x+w/2,y-1,y+h,z-d/2,z+d/2,'rock',t);});
scatter(30,2.6,3.6,(x,z,r,t)=>{const y=H(x,z),h=2.6+r[0]*1.2,q={x,z,y,h,r:1.9+r[1]*.9,pine:r[2]<.35,rot:r[1]*6};TREES.push(q);box(x-.28,x+.28,y-1,y+h+.8,z-.28,z+.28,'trunk',t);});
scatter(46,1.1,2,(x,z,r)=>SHRUBS.push({x,z,y:H(x,z),r:.95+r[0]*.45,rot:r[1]*6}));
// leaves don't stop shots, but nobody can see through them
const LEAVES=[...SHRUBS.map(q=>[q.x,q.y+.55,q.z,q.r]),...TREES.map(q=>[q.x,q.y+q.h+1.2,q.z,q.r])];

// ---- collision ----
const BS=2,BW=Math.ceil(HX*2/BS),BD=Math.ceil(HZ*2/BS),bins=Array.from({length:BW*BD},()=>[]);
for(const b of BOXES)for(let j=Math.max(0,Math.floor((b.z-b.d/2-R+HZ)/BS));j<=Math.min(BD-1,Math.floor((b.z+b.d/2+R+HZ)/BS));j++)for(let i=Math.max(0,Math.floor((b.x-b.w/2-R+HX)/BS));i<=Math.min(BW-1,Math.floor((b.x+b.w/2+R+HX)/BS));i++)bins[j*BW+i].push(b);
const near=(x,z)=>bins[clamp(Math.floor((z+HZ)/BS),0,BD-1)*BW+clamp(Math.floor((x+HX)/BS),0,BW-1)];
const over=(b,x,z)=>Math.abs(x-b.x)<b.w/2+R&&Math.abs(z-b.z)<b.d/2+R;
function hits(x,y,z){if(Math.abs(x)>HX-R||Math.abs(z)>HZ-R||y<H(x,z)-.35)return true;for(const b of near(x,z))if(y<b.y1-.001&&y+HT>b.y0&&over(b,x,z))return true;return false;}
// highest thing to stand on, no more than `up` above y
function groundAt(x,y,z,up){let g=H(x,z);const m=y+(up||.01);for(const b of near(x,z))if(b.y1<=m&&b.y1>g&&over(b,x,z))g=b.y1;return g;}
// p:{x,y,z,vy}; (mx,mz) is a wish direction of length 0..1. Small steps are climbed automatically.
function move(p,mx,mz,jump,speed,dt){
  const l=Math.hypot(mx,mz);if(l>1){mx/=l;mz/=l;}const was=p.on!==false;
  const go=(x,z)=>{const y=was?Math.max(p.y,groundAt(x,p.y,z,STEP)):Math.max(p.y,H(x,z));if(hits(x,y,z)||hits(x,y+.04,z))return;p.x=x;p.z=z;p.y=y;};
  if(mx)go(p.x+mx*speed*dt,p.z);if(mz)go(p.x,p.z+mz*speed*dt);
  let g=groundAt(p.x,p.y,p.z);if(was&&p.vy<=0&&p.y-g<STEP)p.y=g;p.on=p.y<=g+.001&&p.vy<=0;
  if(p.on&&jump){p.vy=JUMP;p.on=false;}
  p.vy-=GRAV*dt;const y=p.y+p.vy*dt;
  if(p.vy>0&&hits(p.x,y+.04,p.z))p.vy=0;else p.y=y;
  g=groundAt(p.x,Math.max(p.y,p.y-p.vy*dt),p.z);if(p.y<=g){p.y=g;p.vy=0;p.on=true;}
}
function slab(o,d,x0,y0,z0,x1,y1,z1){
  let t0=0,t1=1e9,ax=-1;const lo=[x0,y0,z0],hi=[x1,y1,z1];
  for(let i=0;i<3;i++){if(Math.abs(d[i])<1e-9){if(o[i]<lo[i]||o[i]>hi[i])return null;continue;}
    let a=(lo[i]-o[i])/d[i],b=(hi[i]-o[i])/d[i];if(a>b){const q=a;a=b;b=q;}if(a>t0){t0=a;ax=i;}if(b<t1)t1=b;if(t0>t1)return null;}
  return{t:t0,ax};
}
// nearest wall, rock or hillside along a ray: {t, n:[normal]}
function raycast(o,d,max){
  let t=max,n=null;const take=(q,nn)=>{if(q>=0&&q<t){t=q;n=nn;}};
  if(d[0])take((Math.sign(d[0])*(HX+3)-o[0])/d[0],[-Math.sign(d[0]),0,0]);
  if(d[2])take((Math.sign(d[2])*(HZ+3)-o[2])/d[2],[0,0,-Math.sign(d[2])]);
  for(const b of BOXES){const h=slab(o,d,b.x-b.w/2,b.y0,b.z-b.d/2,b.x+b.w/2,b.y1,b.z+b.d/2);if(h&&h.ax>=0&&h.t<t){const nn=[0,0,0];nn[h.ax]=-Math.sign(d[h.ax]);take(h.t,nn);}}
  const under=q=>o[1]+d[1]*q<H(o[0]+d[0]*q,o[2]+d[2]*q);
  for(let q=0;q<t;){const e=Math.min(t,q+.6);if(under(e)){let a=q,b=e;for(let i=0;i<7;i++){const m=(a+b)/2;under(m)?b=m:a=m;}take(a,[0,1,0]);break;}q=e;}
  return{t,n};
}
// is the view between two points blocked by leaves? A bush you are standing in doesn't block your own view.
function leafy(o,d,l){let c=0;if(l<3.5)return false;for(const[x,y,z,r]of LEAVES){const a=x-o[0],b=y-o[1],e=z-o[2],q=a*a+b*b+e*e;if(q<r*r)continue;const m=a*d[0]+b*d[1]+e*d[2],h=r*r-(q-m*m);if(h<=0)continue;const w=Math.sqrt(h);c+=Math.max(0,Math.min(l,m+w)-Math.max(0,m-w));if(c>.6)return true;}return false;}
// where someone looks and shoots from. Stand at a window facing out and you lean through it.
function eye(p){const o=[p.x,p.y+EYE,p.z],fx=-Math.sin(p.yaw),fz=-Math.cos(p.yaw);
  for(const w of WINS){const dy=p.y-w.y;if(dy<-.2||dy>.4)continue;const dx=p.x-w.x,dz=p.z-w.z,out=dx*w.nx+dz*w.nz,al=dx*w.nz-dz*w.nx;if(out>-.4||out<-1||Math.abs(al)>w.w/2-.1||fx*w.nx+fz*w.nz<.55)continue;
    const q=clamp(al,-w.w/2+.3,w.w/2-.3);return[w.x+w.nx*.42+q*w.nz,o[1],w.z+w.nz*.42-q*w.nx,1];}
  return o;}
// Personal space for a human player: keeps walls an arm's length from the face. Walks at an angle slide along the wall,
// turning to face a close wall eases you back. Only looks at eye height, so doors, windows, stairs and low walls are unaffected.
const SPACE=1.7,HOLES=[...WINS,...DOORS]; // the inside edges of window and door frames don't count as walls
function ahead(p,yaw,max){const d=[-Math.sin(yaw),0,-Math.cos(yaw)],h=raycast([p.x,p.y+EYE,p.z],d,max);if(h.n)for(const w of HOLES){const a=p.x+d[0]*h.t-w.x,b=p.z+d[2]*h.t-w.z;if(Math.abs(a*w.nx+b*w.nz)<.149&&Math.abs(a*w.nz-b*w.nx)<w.w/2+.02)return null;}
  if(h.n&&TREES.some(q=>Math.abs(p.x+d[0]*h.t-q.x)<.3&&Math.abs(p.z+d[2]*h.t-q.z)<.3))return null; // tree trunks are thin: just walk round
  return h.n&&!h.n[1]&&!clearWalk(p,p.x+d[0]*(h.t+.1),p.z+d[2]*(h.t+.1))?{t:h.t,n:h.n,gap:h.t*Math.abs(d[0]*h.n[0]+d[2]*h.n[2])}:null;}
function comfort(p,yaw,mx,mz,speed,SPACE){
  SPACE=SPACE||(inLot(p.x,p.z,0)?1.15:1.7);let wall=false,turn=0;const l=Math.hypot(mx,mz);
  if(l>.05)for(let k=0;k<2;k++){const h=ahead(p,Math.atan2(-mx,-mz),SPACE+.65);if(!h)break;const into=-(mx*h.n[0]+mz*h.n[2]),most=clamp((h.gap-SPACE)*7/speed,0,1);if(into<=most)break;mx+=h.n[0]*(into-most);mz+=h.n[2]*(into-most);wall=true;if(Math.hypot(mx,mz)<.05)break;}
  if(!eye({x:p.x,y:p.y,z:p.z,yaw})[3]){const f=ahead(p,yaw,SPACE);if(f&&f.gap<SPACE-.05){const q=Math.min(.5,(SPACE-f.gap)*1.2);mx+=f.n[0]*q;mz+=f.n[2]*q;}}
  // which way is open, for turning away from a wall you are walking into
  if(wall&&ahead(p,yaw,SPACE+.55))for(let a=.25;a<2&&!turn;a+=.25){const L=!ahead(p,yaw+a,3),R_=!ahead(p,yaw-a,3);if(L||R_)turn=L&&R_?0:L?1:-1;if(L&&R_)turn=ahead(p,yaw+a,6)?-1:1;}
  if(wall&&!turn&&ahead(p,yaw,SPACE+.55))turn=1;
  return{mx,mz,wall,turn};
}
const dirOf=(yaw,pitch)=>[-Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch)];
function spread(yaw,pitch,s){return dirOf(yaw+(Math.random()-.5)*2*s,pitch+(Math.random()-.5)*2*s);}

// ---- navigation: every place you can stand on a half-metre grid, upstairs included ----
const CS=.5,GW=HX*2/CS,GH=HZ*2/CS,NX=[],NY=[],NZ=[],cellN=Array.from({length:GW*GH},()=>[]);
for(let j=0;j<GH;j++)for(let i=0;i<GW;i++){const x=(i+.5)*CS-HX,z=(j+.5)*CS-HZ,ys=[H(x,z)];for(const b of near(x,z))if(b.y1>ys[0]&&over(b,x,z)&&!ys.includes(b.y1))ys.push(b.y1);
  for(const y of ys)if(!hits(x,y+.01,z)){cellN[j*GW+i].push(NX.length);NX.push(x);NY.push(y);NZ.push(z);}}
const N8=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]],NN=NX.length,adj=new Int32Array(NN*8).fill(-1);
const link=(n,a,b)=>{const i=Math.round((NX[n]+HX)/CS-.5)+a,j=Math.round((NZ[n]+HZ)/CS-.5)+b;if(i<0||j<0||i>=GW||j>=GH)return -1;for(const k of cellN[j*GW+i])if(Math.abs(NY[k]-NY[n])<=STEP-.02)return k;return -1;};
for(let n=0;n<NN;n++)N8.forEach(([a,b],e)=>{if(a&&b&&(link(n,a,0)<0||link(n,0,b)<0))return;adj[n*8+e]=link(n,a,b);});
for(let n=0;n<NN;n++)for(let e=0;e<8;e++){const k=adj[n*8+e];if(k>=0&&!adj.subarray(k*8,k*8+8).includes(n))adj[n*8+e]=-1;}
const FAR=1e9;
function flood(goal){const f=new Int32Array(NN).fill(FAR),b=[[goal]];f[goal]=0;for(let c=0;c<b.length;c++){const l=b[c];if(!l)continue;for(let q=0;q<l.length;q++){const n=l[q];if(f[n]!==c)continue;for(let e=0;e<8;e++){const k=adj[n*8+e];if(k<0)continue;const v=c+(e<4?5:7);if(v<f[k]){f[k]=v;(b[v]||(b[v]=[])).push(k);}}}b[c]=null;}return f;}
let main=null;
// closest reachable standing place to a point
function nodeOf(x,y,z){const ci=clamp(Math.floor((x+HX)/CS),0,GW-1),cj=clamp(Math.floor((z+HZ)/CS),0,GH-1);let best=-1,bd=1e9;
  for(let r=0;r<16;r++){for(let j=cj-r;j<=cj+r;j++)for(let i=ci-r;i<=ci+r;i++){if(Math.max(Math.abs(i-ci),Math.abs(j-cj))!==r||i<0||j<0||i>=GW||j>=GH)continue;for(const k of cellN[j*GW+i]){if(main&&main[k]===FAR)continue;const q=Math.hypot(NX[k]-x,NZ[k]-z)+Math.abs(NY[k]-y)*2.5;if(q<bd){bd=q;best=k;}}}if(best>=0&&bd<(r+.5)*CS)break;}
  return best;}
main=flood(nodeOf(-FLAG_X,H(-FLAG_X,0),0));
const fields=new Map();
function field(goal){let f=fields.get(goal);if(f)return f;f=flood(goal);if(fields.size>60)fields.delete(fields.keys().next().value);fields.set(goal,f);return f;}
const downhill=(f,n)=>{let b=n;for(let e=0;e<8;e++){const k=adj[n*8+e];if(k>=0&&f[k]<f[b])b=k;}return b;};
// can you walk straight from p to (x,z) without bumping into or falling off anything?
function clearWalk(p,x,z,y1){const l=Math.hypot(x-p.x,z-p.z),n=Math.ceil(l/.25);let y=p.y;for(let i=1;i<=n;i++){const a=p.x+(x-p.x)*i/n,b=p.z+(z-p.z)*i/n,g=groundAt(a,y,b,STEP);if(g<y-STEP||hits(a,g+.01,b))return false;y=g;}return y1==null||Math.abs(y-y1)<.6;}
// next place to head for on the way from p to a goal: [dx,dz], looking up to `look` cells ahead
function steer(p,gx,gy,gz,look){
  if(Math.hypot(gx-p.x,gz-p.z)<1.2&&Math.abs(gy-p.y)<1)return[gx-p.x,gz-p.z];
  // moving goals are rounded so the route isn't rebuilt on every step
  const f=field(nodeOf(Math.round(gx/1.5)*1.5,gy,Math.round(gz/1.5)*1.5));let c=nodeOf(p.x,p.y,p.z),n=downhill(f,c),best=n;
  if(f[c]<=5)return[gx-p.x,gz-p.z];
  for(let i=1;i<(look||4);i++){const k=downhill(f,n);if(k===n)break;n=k;if(!clearWalk(p,NX[n],NZ[n],NY[n]))break;best=n;}
  return[NX[best]-p.x,NZ[best]-p.z];
}
// places for bots to keep watch: upstairs windows of the house by their flag
const POSTS=[0,1].map(t=>WINS.filter(w=>w.side===t&&w.y>lots[1+t*4].y+2&&Math.abs(w.x-lots[1+t*4].x)<6&&Math.abs(w.z-lots[1+t*4].z)<5&&(t?-1:1)*(w.nx+w.nz)>0).map(w=>({x:w.x-w.nx*.7,y:w.y,z:w.z-w.nz*.7,yaw:Math.atan2(-w.nx,-w.nz)})));
const LANES=[[0,-14],[0,14],[-13,-1],[13,1],[0,0],[-2,-22],[2,22]].map(([x,z])=>({x,z,y:inLot(x,z,0)?lots[0].y+F1:H(x,z)}));LANES.push({x:0,z:0,y:lots[0].y+F2});
// the part of player b that someone looking from o can see (their leaning head, chest or face), or null
function sees(o,b){const pts=[[b.x,b.y+1.2,b.z],[b.x,b.y+1.6,b.z]];if(b.yaw!=null){const e=eye(b);if(e[3])pts.unshift([e[0],e[1]-.08,e[2]]);}
  for(const p of pts){const d=[p[0]-o[0],p[1]-o[1],p[2]-o[2]],l=Math.hypot(...d)||1,u=d.map(v=>v/l);if(raycast(o,u,l).t>=l-.05&&!leafy(o,u,l))return p;}return null;}

const BOT_NAMES=['Cinder','Pike','Marlow','Juno','Rook','Sable','Finch','Bram','Vesper','Otto','Wren','Knox'];
class Game{
  constructor(size){this.size=clamp(size|0||3,1,4);this.pl=new Map();this.next=1;this.ev=[];this.reset();}
  reset(){this.score=[0,0];this.time=MATCH;this.over=0;this.winner=-1;this.packs=PACKS.map(()=>0);
    this.flags=[0,1].map(t=>({team:t,st:'home',by:0,t:0,...this.home(t)}));
    for(const p of this.pl.values()){p.kills=p.deaths=p.caps=0;p.flag=false;this.spawn(p);}}
  home(t){const x=t?FLAG_X:-FLAG_X;return{x,y:H(x,0),z:0};}
  add(name,bot,team){
    const n=[0,0],h=[0,0];for(const p of this.pl.values()){n[p.team]++;if(!p.bot)h[p.team]++;}
    if(team==null)team=h[0]<=h[1]?0:1;
    const p={id:this.next++,name,team,bot:!!bot,x:0,y:0,z:0,vy:0,yaw:0,pitch:0,hp:100,dead:0,w:0,kills:0,deaths:0,caps:0,flag:false,cd:0,mcd:0,think:0,role:n[team]%2,ammo:30,strafe:1,aim:0};
    this.pl.set(p.id,p);this.spawn(p);return p;
  }
  remove(id){const p=this.pl.get(id);if(!p)return;this.drop(p);this.pl.delete(id);}
  // keep both teams at the chosen size, swapping bots out as people join
  fill(){for(const t of[0,1]){const all=[...this.pl.values()].filter(p=>p.team===t),bots=all.filter(p=>p.bot);
    for(let k=all.length;k>this.size&&bots.length;k--)this.remove(bots.pop().id);
    for(let k=all.length;k<this.size;k++){const used=new Set([...this.pl.values()].map(p=>p.name));this.add(BOT_NAMES.find(n=>!used.has(n))||'Bot',true,t);}}}
  spawn(p){const s=p.team?1:-1;for(let k=0;k<20;k++){p.x=s*(37+Math.random()*9);p.z=(Math.random()-.5)*16;p.y=H(p.x,p.z);if(!hits(p.x,p.y+.01,p.z))break;}
    p.vy=0;p.on=true;p.lane=LANES[Math.random()*LANES.length|0];p.post=Math.random();p.yaw=p.team?Math.PI/2:-Math.PI/2;p.pitch=0;p.hp=100;p.dead=0;p.safe=1.5;p.ammo=WEAPONS[p.w].mag;this.ev.push({k:'spawn',id:p.id,p:[p.x,p.y,p.z],yaw:p.yaw});}
  drop(p){if(!p.flag)return;p.flag=false;const f=this.flags[1-p.team];f.st='down';f.by=0;f.t=20;f.x=p.x;f.y=groundAt(p.x,p.y,p.z);f.z=p.z;const n=nodeOf(f.x,f.y,f.z);if(Math.hypot(NX[n]-f.x,NZ[n]-f.z)>.8||Math.abs(NY[n]-f.y)>.6){f.x=NX[n];f.y=NY[n];f.z=NZ[n];}this.ev.push({k:'flag',a:'drop',team:f.team,id:p.id});}
  // position report from a player's own computer; impossible jumps are refused
  report(id,m){const p=this.pl.get(id);if(!p||p.dead)return;
    if(![...m.p,m.yaw,m.pitch].every(Number.isFinite))return;
    const[x,y,z]=m.p;if(Math.hypot(x-p.x,z-p.z)>3||y>18||hits(x,y+.02,z)){this.ev.push({k:'fix',id,p:[p.x,p.y,p.z]});return;}
    p.x=x;p.y=y;p.z=z;p.yaw=m.yaw;p.pitch=clamp(m.pitch,-1.55,1.55);if(WEAPONS[m.w])p.w=m.w;}
  hurt(v,dmg,by,w,head){
    if(v.dead||v.safe>0||this.over)return;v.hp-=dmg;
    if(v.hp>0)return;
    v.hp=0;v.dead=RESPAWN;v.deaths++;if(by&&by!==v)by.kills++;this.drop(v);this.ev.push({k:'out',a:by?by.id:0,b:v.id,w,head:!!head,p:[v.x,v.y,v.z]});
  }
  shoot(id,w,dirs){
    const p=this.pl.get(id),W=WEAPONS[w];if(!p||!W||p.dead||this.over||p.cd>.03||!Array.isArray(dirs))return;p.cd=W.cd;p.safe=0;
    const o=eye(p).slice(0,3),ends=[];
    for(const d0 of dirs.slice(0,W.pellets)){
      if(!Array.isArray(d0)||!d0.slice(0,3).every(Number.isFinite))continue;const l=Math.hypot(d0[0],d0[1],d0[2]);if(!(l>.001))continue;
      const d=[d0[0]/l,d0[1]/l,d0[2]/l],wall=raycast(o,d,W.range);let t=wall.t,v=null;
      for(const q of this.pl.values()){if(q.team===p.team||q.dead)continue;let h=slab(o,d,q.x-R,q.y,q.z-R,q.x+R,q.y+HT,q.z+R);if(h&&h.t<t){t=h.t;v=q;}
        const e=eye(q);if(e[3]&&(h=slab(o,d,e[0]-.25,e[1]-.35,e[2]-.25,e[0]+.25,e[1]+.2,e[2]+.25))&&h.t<t){t=h.t;v=q;}}
      const e=[o[0]+d[0]*t,o[1]+d[1]*t,o[2]+d[2]*t];ends.push(e);
      if(v){const head=e[1]>v.y+1.45;this.ev.push({k:'hit',id:v.id,by:p.id,p:e,head});this.hurt(v,W.dmg*(head?1.7:1)*(p.bot?.6:1),p,w,head);}
    }
    this.ev.push({k:'shot',id,w,e:ends});
  }
  melee(id){
    const p=this.pl.get(id);if(!p||p.dead||this.over||p.mcd>.03)return;p.mcd=MELEE.cd;p.safe=0;this.ev.push({k:'swing',id});
    const f=dirOf(p.yaw,0);let best=null,bd=MELEE.range;
    for(const q of this.pl.values()){if(q.team===p.team||q.dead)continue;const dx=q.x-p.x,dz=q.z-p.z,l=Math.hypot(dx,dz);if(l<bd&&Math.abs(q.y-p.y)<1.6&&(l<.5||(dx*f[0]+dz*f[2])/l>.6)&&this.sees(p,q)){bd=l;best=q;}}
    if(best){this.ev.push({k:'hit',id:best.id,by:p.id,p:[best.x,best.y+1.2,best.z],head:false});this.hurt(best,MELEE.dmg*(p.bot?.6:1),p,9,false);}
  }
  sees(a,b){return sees(eye(a),b);}
  tick(dt){
    if(this.over){this.over-=dt;if(this.over<=0){this.over=0;this.reset();this.ev.push({k:'start'});}return;}
    this.time-=dt;
    for(const p of this.pl.values()){p.cd=Math.max(0,p.cd-dt);p.mcd=Math.max(0,p.mcd-dt);p.safe=Math.max(0,(p.safe||0)-dt);
      if(p.dead){p.dead-=dt;if(p.dead<=0)this.spawn(p);}else if(p.bot)this.bot(p,dt);}
    this.packs.forEach((t,i)=>{if(t>0){this.packs[i]=Math.max(0,t-dt);return;}const k=PACKS[i];for(const p of this.pl.values())if(!p.dead&&p.hp<100&&Math.hypot(p.x-k.x,p.z-k.z)<1.1&&Math.abs(p.y-k.y)<1.3){p.hp=Math.min(100,p.hp+50);this.packs[i]=15;this.ev.push({k:'heal',id:p.id});break;}});
    for(const f of this.flags){
      if(f.st==='carried'){const c=this.pl.get(f.by);if(!c||c.dead){f.st='down';f.t=20;}else{f.x=c.x;f.y=c.y;f.z=c.z;
        const own=this.flags[c.team],h=this.home(c.team);
        if(own.st==='home'&&Math.hypot(c.x-h.x,c.z-h.z)<1.8){c.flag=false;c.caps++;this.score[c.team]++;Object.assign(f,{st:'home',by:0},this.home(f.team));this.ev.push({k:'flag',a:'capture',team:f.team,id:c.id});if(this.score[c.team]>=WIN)return this.end();}}continue;}
      if(f.st==='down'){f.t-=dt;if(f.t<=0){Object.assign(f,{st:'home'},this.home(f.team));this.ev.push({k:'flag',a:'return',team:f.team,id:0});}}
      for(const p of this.pl.values()){if(p.dead||Math.hypot(p.x-f.x,p.z-f.z)>1.3||Math.abs(p.y-f.y)>1.6)continue;
        if(p.team!==f.team){f.st='carried';f.by=p.id;p.flag=true;this.ev.push({k:'flag',a:'take',team:f.team,id:p.id});break;}
        if(f.st==='down'){Object.assign(f,{st:'home'},this.home(f.team));this.ev.push({k:'flag',a:'return',team:f.team,id:p.id});break;}}
    }
    if(this.time<=0){this.time=0;this.end();}
  }
  end(){this.over=10;this.winner=this.score[0]===this.score[1]?-1:this.score[0]>this.score[1]?0:1;this.ev.push({k:'over',w:this.winner});}
  bot(p,dt){
    p.think-=dt;const own=this.flags[p.team],foe=this.flags[1-p.team];
    if(p.think<=0){p.think=.25+Math.random()*.15;let best=null,bd=30;
      for(const q of this.pl.values()){if(q.team===p.team||q.dead)continue;const l=Math.hypot(q.x-p.x,q.z-p.z);if(l<bd){const v=this.sees(p,q);if(v){bd=l;best=q;p.pt=[v[0]-q.x,v[1]-q.y-.1,v[2]-q.z];}}}
      if(best&&p.tgt!==best.id)p.react=.5;p.tgt=best?best.id:0;p.w=best&&bd<9?1:0;if(Math.random()<.3)p.strafe*=-1;p.err=[(Math.random()-.5)*.3,(Math.random()-.5)*.16];}
    let gx,gy,gz,watch=null;const to=q=>{gx=q.x;gy=q.y;gz=q.z;};
    if(p.flag)to(this.home(p.team));
    else if(own.st!=='home')to(own);
    else if(p.role===1&&this.size>1&&foe.st!=='carried'){if(p.post<.55){const P=POSTS[p.team];watch=P[(p.post*100|0)%P.length];to(watch);}else{const a=p.id*2.4+this.time*.25;gx=own.x+(p.team?-1:1)*(6+Math.sin(a)*2.5);gz=Math.sin(a*.7)*7;gy=H(gx,gz);}}
    else if(foe.st==='carried')to(this.pl.get(foe.by)||foe);
    else{if(p.lane&&Math.hypot(p.x-p.lane.x,p.z-p.lane.z)<2.5&&Math.abs(p.y-p.lane.y)<1.5||(p.team?p.x<-12:p.x>12))p.lane=null;to(p.lane||foe);}
    if(p.hp<40&&!p.flag){let b=1e9;PACKS.forEach((k,i)=>{const l=Math.hypot(k.x-p.x,k.z-p.z);if(this.packs[i]<=0&&l<14&&l<b){b=l;to(k);}});}
    let[mx,mz]=steer(p,gx,gy,gz);const l=Math.hypot(mx,mz)||1;mx/=l;mz/=l;if(l<.3)mx=mz=0;if(watch&&l<.3&&Math.hypot(p.x-gx,p.z-gz)<.4)watch.on=1;else watch=null;
    const q=this.pl.get(p.tgt);let want=l>.3?Math.atan2(-mx,-mz):p.yaw,wp=0;if(watch){want=watch.yaw+Math.sin(this.time*.8+p.id)*.5;wp=-.15;}
    if(q&&!q.dead){const pt=p.pt||[0,1.1,0],dx=q.x+pt[0]-p.x,dz=q.z+pt[2]-p.z,dl=Math.hypot(dx,dz);want=Math.atan2(-dx,-dz)+p.err[0];{const e=eye(p);wp=Math.atan2(q.y+pt[1]-e[1],Math.max(.3,Math.hypot(q.x+pt[0]-e[0],q.z+pt[2]-e[2])))+p.err[1];}
      if(!p.flag&&!watch&&dl<12&&clearWalk(p,p.x-dz/dl*.9*p.strafe,p.z+dx/dl*.9*p.strafe)){mx=mx*.75-dz/dl*.55*p.strafe;mz=mz*.75+dx/dl*.55*p.strafe;}
      p.react=Math.max(0,(p.react||0)-dt);
      if(!p.react&&Math.abs(Math.atan2(Math.sin(want-p.yaw),Math.cos(want-p.yaw)))<.12){
        if(dl<2)this.melee(p.id);
        else if(p.rel>0){p.rel-=dt;}
        else if(p.cd<=0){const W=WEAPONS[p.w],ds=[];for(let i=0;i<W.pellets;i++)ds.push(spread(p.yaw,p.pitch,W.spread+.02));this.shoot(p.id,p.w,ds);p.cd=W.cd*2;if(--p.ammo<=0){p.ammo=W.mag;p.rel=W.reload;}}}}
    p.yaw+=clamp(Math.atan2(Math.sin(want-p.yaw),Math.cos(want-p.yaw)),-7*dt,7*dt);p.pitch+=clamp(wp-p.pitch,-4*dt,4*dt);
    const ox=p.x,oz=p.z;move(p,mx,mz,p.jam>.5,p.flag?CARRY_SPEED:SPEED-1,dt);
    // wedged on a corner: hop and sidestep
    p.jam=(mx||mz)&&Math.hypot(p.x-ox,p.z-oz)<1*dt?(p.jam||0)+dt:0;if(p.jam>.5)move(p,-mz*p.strafe,mx*p.strafe,false,SPEED,dt);if(p.jam>1){p.jam=0;p.strafe*=-1;}
  }
  snapshot(){const r=v=>Math.round(v*100)/100;
    return{t:'s',pl:[...this.pl.values()].map(p=>[p.id,p.name,p.team,p.bot?1:0,r(p.x),r(p.y),r(p.z),r(p.yaw),r(p.pitch),Math.ceil(p.hp),r(Math.max(0,p.dead)),p.w,p.flag?1:0,p.kills,p.deaths,p.caps]),
      fl:this.flags.map(f=>[f.st,r(f.x),r(f.y),r(f.z),f.by]),sc:this.score,tm:Math.ceil(this.time),ov:Math.ceil(this.over),wn:this.winner,pk:this.packs.map(t=>t>0?0:1)};}
}
const api={Game,WEAPONS,MELEE,TEAMS,BOXES,WINS,DOORS,ROOFS,TREES,SHRUBS,ROCKS,PACKS,LOTS:lots,HX,HZ,TX,TZ,TW,TD,grid,H,EYE,HT,R,SPEED,CARRY_SPEED,FLAG_X,WIN,RESPAWN,move,steer,raycast,leafy,sees,eye,dirOf,spread,hits,groundAt,clamp,clearWalk,comfort,ahead,SPACE,nodeOf,field,inLot,nav:{NX,NY,NZ,adj,main,FAR},POSTS};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.FF=api;
})(typeof window!=='undefined'?window:globalThis);
