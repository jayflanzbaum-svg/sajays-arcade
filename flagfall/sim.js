// FLAGFALL rules engine: map, movement, bubbles, flags and bots. No rendering or networking, so it runs in Node too.
(function(root){
'use strict';
const R=.4,HT=1.8,EYE=1.6,GRAV=20,JUMP=8,HX=40,HZ=24,SPEED=7,CARRY_SPEED=6;
const WEAPONS=[
  {name:'Bubble Blaster',cd:.12,dmg:13,pellets:1,spread:.012,mag:30,reload:1.5,range:90},
  {name:'Confetti Popper',cd:.85,dmg:10,pellets:8,spread:.06,mag:6,reload:2,range:28},
];
const MELEE={cd:.6,dmg:55,range:2.3};
const TEAMS=['Ember','Tide'],WIN=3,MATCH=300,RESPAWN=3,FLAG_X=35;
const clamp=(v,a,b)=>v<a?a:v>b?b:v;
// ---- map: half is listed, the other half is the same thing rotated 180 degrees ----
const HALF=[[-30,-7,1,8,3],[-30,7,1,8,3],[-34,-11,7,1,3],[-34,11,7,1,3],[-22,0,3,3,1.4],[-24,-14,4,2,2.4],[-20,14,2,5,2.4],
  [-14,-6,2,6,2.4],[-12,8,6,2,1.4],[-7,-16,3,4,1.4],[-8,18,4,2,2.4],[-7,1,2,3,1.4],[0,-19,2,5,2.4]];
const BOXES=[{x:0,z:0,w:3,d:9,h:3,mid:1}];
for(const[x,z,w,d,h]of HALF){BOXES.push({x,z,w,d,h,side:0});BOXES.push({x:-x,z:-z,w,d,h,side:1});}
const PACKS=[{x:0,z:-9},{x:0,z:9},{x:-26,z:19},{x:26,z:-19}];

const hits=(x,y,z)=>{if(Math.abs(x)>HX-R||Math.abs(z)>HZ-R)return true;for(const b of BOXES)if(y<b.h-.001&&Math.abs(x-b.x)<b.w/2+R&&Math.abs(z-b.z)<b.d/2+R)return true;return false;};
function groundAt(x,y,z){let g=0;for(const b of BOXES)if(b.h<=y+.01&&b.h>g&&Math.abs(x-b.x)<b.w/2+R&&Math.abs(z-b.z)<b.d/2+R)g=b.h;return g;}
// p:{x,y,z,vy}; (mx,mz) is a wish direction of length 0..1
function move(p,mx,mz,jump,speed,dt){
  const l=Math.hypot(mx,mz);if(l>1){mx/=l;mz/=l;}
  const nx=p.x+mx*speed*dt,nz=p.z+mz*speed*dt;
  if(!hits(nx,p.y,p.z))p.x=nx;if(!hits(p.x,p.y,nz))p.z=nz;
  const g=groundAt(p.x,p.y,p.z);p.on=p.y<=g+.001&&p.vy<=0;
  if(p.on&&jump){p.vy=JUMP;p.on=false;}
  p.vy-=GRAV*dt;p.y+=p.vy*dt;if(p.y<=g){p.y=g;p.vy=0;p.on=true;}
}
function slab(o,d,x0,y0,z0,x1,y1,z1){
  let t0=0,t1=1e9,ax=-1;const lo=[x0,y0,z0],hi=[x1,y1,z1];
  for(let i=0;i<3;i++){if(Math.abs(d[i])<1e-9){if(o[i]<lo[i]||o[i]>hi[i])return null;continue;}
    let a=(lo[i]-o[i])/d[i],b=(hi[i]-o[i])/d[i];if(a>b){const q=a;a=b;b=q;}if(a>t0){t0=a;ax=i;}if(b<t1)t1=b;if(t0>t1)return null;}
  return{t:t0,ax};
}
// nearest wall, crate or floor along a ray: {t, n:[normal]}
function raycast(o,d,max){
  let t=max,n=null;const take=(q,nn)=>{if(q>=0&&q<t){t=q;n=nn;}};
  if(d[1]<0)take(-o[1]/d[1],[0,1,0]);
  if(d[0])take((Math.sign(d[0])*HX-o[0])/d[0],[-Math.sign(d[0]),0,0]);
  if(d[2])take((Math.sign(d[2])*HZ-o[2])/d[2],[0,0,-Math.sign(d[2])]);
  for(const b of BOXES){const h=slab(o,d,b.x-b.w/2,0,b.z-b.d/2,b.x+b.w/2,b.h,b.z+b.d/2);if(h&&h.ax>=0&&h.t<t){const nn=[0,0,0];nn[h.ax]=-Math.sign(d[h.ax]);take(h.t,nn);}}
  return{t,n};
}
const dirOf=(yaw,pitch)=>[-Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch)];
function spread(yaw,pitch,s){return dirOf(yaw+(Math.random()-.5)*2*s,pitch+(Math.random()-.5)*2*s);}

// ---- bot navigation: flow fields on a 1 m grid ----
const GW=HX*2,GH=HZ*2,free=new Uint8Array(GW*GH);
for(let j=0;j<GH;j++)for(let i=0;i<GW;i++){const x=i-HX+.5,z=j-HZ+.5;let ok=Math.abs(x)<HX-.6&&Math.abs(z)<HZ-.6;for(const b of BOXES)if(Math.abs(x-b.x)<b.w/2+.45&&Math.abs(z-b.z)<b.d/2+.45)ok=false;free[j*GW+i]=ok?1:0;}
const N8=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
function cellOf(x,z){
  const ci=clamp(Math.floor(x+HX),0,GW-1),cj=clamp(Math.floor(z+HZ),0,GH-1);if(free[cj*GW+ci])return cj*GW+ci;
  let best=cj*GW+ci,bd=1e9;for(let j=Math.max(0,cj-4);j<=Math.min(GH-1,cj+4);j++)for(let i=Math.max(0,ci-4);i<=Math.min(GW-1,ci+4);i++)if(free[j*GW+i]){const q=(i-ci)**2+(j-cj)**2;if(q<bd){bd=q;best=j*GW+i;}}
  return best;
}
const fields=new Map();
function field(goal){
  let f=fields.get(goal);if(f)return f;
  f=new Float32Array(GW*GH).fill(1e6);f[goal]=0;let q=[goal];
  while(q.length){const nq=[];for(const c of q){const i=c%GW,j=(c/GW)|0;for(const[a,b]of N8){const x=i+a,y=j+b;if(x<0||y<0||x>=GW||y>=GH)continue;const k=y*GW+x;if(!free[k]||(a&&b&&(!free[j*GW+x]||!free[y*GW+i])))continue;const v=f[c]+(a&&b?1.414:1);if(v<f[k]-.001){f[k]=v;nq.push(k);}}}q=nq;}
  if(fields.size>200)fields.clear();fields.set(goal,f);return f;
}
function steer(p,gx,gz){
  if(Math.hypot(gx-p.x,gz-p.z)<1.2)return[gx-p.x,gz-p.z];
  const f=field(cellOf(gx,gz)),c=cellOf(p.x,p.z),i=c%GW,j=(c/GW)|0;let best=c,bv=f[c];
  for(const[a,b]of N8){const x=i+a,y=j+b;if(x<0||y<0||x>=GW||y>=GH)continue;const k=y*GW+x;if(!free[k]||(a&&b&&(!free[j*GW+x]||!free[y*GW+i])))continue;if(f[k]<bv){bv=f[k];best=k;}}
  return[(best%GW)-HX+.5-p.x,((best/GW)|0)-HZ+.5-p.z];
}

const BOT_NAMES=['Cinder','Pike','Marlow','Juno','Rook','Sable','Finch','Bram','Vesper','Otto','Wren','Knox'];
class Game{
  constructor(size){this.size=clamp(size|0||3,1,4);this.pl=new Map();this.next=1;this.ev=[];this.reset();}
  reset(){this.score=[0,0];this.time=MATCH;this.over=0;this.winner=-1;this.packs=PACKS.map(()=>0);
    this.flags=[0,1].map(t=>({team:t,st:'home',by:0,t:0,...this.home(t)}));
    for(const p of this.pl.values()){p.kills=p.deaths=p.caps=0;p.flag=false;this.spawn(p);}}
  home(t){return{x:t?FLAG_X:-FLAG_X,y:0,z:0};}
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
  spawn(p){const s=p.team?1:-1;for(let k=0;k<20;k++){p.x=s*(32+Math.random()*6);p.z=(Math.random()-.5)*16;if(!hits(p.x,0,p.z))break;}
    p.y=0;p.vy=0;p.yaw=p.team?Math.PI/2:-Math.PI/2;p.pitch=0;p.hp=100;p.dead=0;p.safe=1.5;p.ammo=WEAPONS[p.w].mag;this.ev.push({k:'spawn',id:p.id,p:[p.x,p.y,p.z],yaw:p.yaw});}
  drop(p){if(!p.flag)return;p.flag=false;const f=this.flags[1-p.team];f.st='down';f.by=0;f.t=20;f.x=p.x;f.y=groundAt(p.x,p.y,p.z);f.z=p.z;this.ev.push({k:'flag',a:'drop',team:f.team,id:p.id});}
  // position report from a player's own computer; impossible jumps are refused
  report(id,m){const p=this.pl.get(id);if(!p||p.dead)return;
    if(![...m.p,m.yaw,m.pitch].every(Number.isFinite))return;
    const[x,y,z]=m.p;if(Math.hypot(x-p.x,z-p.z)>3||y<-.1||y>8||hits(x,y+.02,z)){this.ev.push({k:'fix',id,p:[p.x,p.y,p.z]});return;}
    p.x=x;p.y=y;p.z=z;p.yaw=m.yaw;p.pitch=clamp(m.pitch,-1.55,1.55);if(WEAPONS[m.w])p.w=m.w;}
  hurt(v,dmg,by,w,head){
    if(v.dead||v.safe>0||this.over)return;v.hp-=dmg;
    if(v.hp>0)return;
    v.hp=0;v.dead=RESPAWN;v.deaths++;if(by&&by!==v)by.kills++;this.drop(v);this.ev.push({k:'bop',a:by?by.id:0,b:v.id,w,head:!!head,p:[v.x,v.y,v.z]});
  }
  shoot(id,w,dirs){
    const p=this.pl.get(id),W=WEAPONS[w];if(!p||!W||p.dead||this.over||p.cd>.03||!Array.isArray(dirs))return;p.cd=W.cd;p.safe=0;
    const o=[p.x,p.y+EYE,p.z],ends=[];
    for(const d0 of dirs.slice(0,W.pellets)){
      if(!Array.isArray(d0)||!d0.slice(0,3).every(Number.isFinite))continue;const l=Math.hypot(d0[0],d0[1],d0[2]);if(!(l>.001))continue;
      const d=[d0[0]/l,d0[1]/l,d0[2]/l],wall=raycast(o,d,W.range);let t=wall.t,v=null;
      for(const q of this.pl.values()){if(q.team===p.team||q.dead)continue;const h=slab(o,d,q.x-R,q.y,q.z-R,q.x+R,q.y+HT,q.z+R);if(h&&h.t<t){t=h.t;v=q;}}
      const e=[o[0]+d[0]*t,o[1]+d[1]*t,o[2]+d[2]*t];ends.push(e);
      if(v){const head=e[1]>v.y+1.45;this.ev.push({k:'splash',id:v.id,by:p.id,p:e,d,head});this.hurt(v,W.dmg*(head?1.7:1)*(p.bot?.6:1),p,w,head);}
    }
    this.ev.push({k:'shot',id,w,e:ends});
  }
  melee(id){
    const p=this.pl.get(id);if(!p||p.dead||this.over||p.mcd>.03)return;p.mcd=MELEE.cd;p.safe=0;this.ev.push({k:'swing',id});
    const f=dirOf(p.yaw,0);let best=null,bd=MELEE.range;
    for(const q of this.pl.values()){if(q.team===p.team||q.dead)continue;const dx=q.x-p.x,dz=q.z-p.z,l=Math.hypot(dx,dz);if(l<bd&&Math.abs(q.y-p.y)<1.6&&(l<.5||(dx*f[0]+dz*f[2])/l>.6)&&this.sees(p,q)){bd=l;best=q;}}
    if(best){this.ev.push({k:'splash',id:best.id,by:p.id,p:[best.x,best.y+1.2,best.z],d:f,head:false});this.hurt(best,MELEE.dmg*(p.bot?.6:1),p,9,false);}
  }
  sees(a,b){const o=[a.x,a.y+EYE,a.z],d=[b.x-a.x,b.y+1.2-o[1],b.z-a.z],l=Math.hypot(...d)||1;return raycast(o,d.map(v=>v/l),l).t>=l-.05;}
  tick(dt){
    if(this.over){this.over-=dt;if(this.over<=0){this.over=0;this.reset();this.ev.push({k:'start'});}return;}
    this.time-=dt;
    for(const p of this.pl.values()){p.cd=Math.max(0,p.cd-dt);p.mcd=Math.max(0,p.mcd-dt);p.safe=Math.max(0,(p.safe||0)-dt);
      if(p.dead){p.dead-=dt;if(p.dead<=0)this.spawn(p);}else if(p.bot)this.bot(p,dt);}
    this.packs.forEach((t,i)=>{if(t>0){this.packs[i]=Math.max(0,t-dt);return;}const k=PACKS[i];for(const p of this.pl.values())if(!p.dead&&p.hp<100&&Math.hypot(p.x-k.x,p.z-k.z)<1.1&&p.y<1){p.hp=Math.min(100,p.hp+50);this.packs[i]=15;this.ev.push({k:'heal',id:p.id});break;}});
    for(const f of this.flags){
      if(f.st==='carried'){const c=this.pl.get(f.by);if(!c||c.dead){f.st='down';f.t=20;}else{f.x=c.x;f.y=c.y;f.z=c.z;
        const own=this.flags[c.team],h=this.home(c.team);
        if(own.st==='home'&&Math.hypot(c.x-h.x,c.z-h.z)<1.6){c.flag=false;c.caps++;this.score[c.team]++;Object.assign(f,{st:'home',by:0},this.home(f.team));this.ev.push({k:'flag',a:'capture',team:f.team,id:c.id});if(this.score[c.team]>=WIN)return this.end();}}continue;}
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
    if(p.think<=0){p.think=.25+Math.random()*.15;let best=null,bd=26;
      for(const q of this.pl.values()){if(q.team===p.team||q.dead)continue;const l=Math.hypot(q.x-p.x,q.z-p.z);if(l<bd&&this.sees(p,q)){bd=l;best=q;}}
      if(best&&p.tgt!==best.id)p.react=.5;p.tgt=best?best.id:0;p.w=best&&bd<9?1:0;if(Math.random()<.3)p.strafe*=-1;p.err=[(Math.random()-.5)*.3,(Math.random()-.5)*.16];}
    let gx,gz;
    if(p.flag){const h=this.home(p.team);gx=h.x;gz=h.z;}
    else if(own.st!=='home'){gx=own.x;gz=own.z;}
    else if(p.role===1&&this.size>1&&foe.st!=='carried'){const a=p.id*2.4+this.time*.25;gx=own.x+(p.team?-1:1)*(7+Math.sin(a)*2.5);gz=Math.sin(a*.7)*9;}
    else if(foe.st==='carried'){const c=this.pl.get(foe.by);gx=c?c.x:foe.x;gz=c?c.z:foe.z;}
    else{gx=foe.x;gz=foe.z;}
    if(p.hp<40&&!p.flag){let b=1e9;PACKS.forEach((k,i)=>{const l=Math.hypot(k.x-p.x,k.z-p.z);if(this.packs[i]<=0&&l<14&&l<b){b=l;gx=k.x;gz=k.z;}});}
    let[mx,mz]=steer(p,gx,gz);const l=Math.hypot(mx,mz)||1;mx/=l;mz/=l;if(l<.3)mx=mz=0;
    const q=this.pl.get(p.tgt);let want=l>.3?Math.atan2(-mx,-mz):p.yaw,wp=0;
    if(q&&!q.dead){const dx=q.x-p.x,dz=q.z-p.z,dl=Math.hypot(dx,dz);want=Math.atan2(-dx,-dz)+p.err[0];wp=Math.atan2(q.y+1.1-(p.y+EYE),dl)+p.err[1];
      if(!p.flag&&dl<12){mx=mx*.75-dz/dl*.55*p.strafe;mz=mz*.75+dx/dl*.55*p.strafe;}
      p.react=Math.max(0,(p.react||0)-dt);
      if(!p.react&&Math.abs(Math.atan2(Math.sin(want-p.yaw),Math.cos(want-p.yaw)))<.12){
        if(dl<2)this.melee(p.id);
        else if(p.rel>0){p.rel-=dt;}
        else if(p.cd<=0){const W=WEAPONS[p.w],ds=[];for(let i=0;i<W.pellets;i++)ds.push(spread(p.yaw,p.pitch,W.spread+.02));this.shoot(p.id,p.w,ds);p.cd=W.cd*2;if(--p.ammo<=0){p.ammo=W.mag;p.rel=W.reload;}}}}
    p.yaw+=clamp(Math.atan2(Math.sin(want-p.yaw),Math.cos(want-p.yaw)),-7*dt,7*dt);p.pitch+=clamp(wp-p.pitch,-4*dt,4*dt);
    move(p,mx,mz,false,p.flag?CARRY_SPEED:SPEED-1,dt);
  }
  snapshot(){const r=v=>Math.round(v*100)/100;
    return{t:'s',pl:[...this.pl.values()].map(p=>[p.id,p.name,p.team,p.bot?1:0,r(p.x),r(p.y),r(p.z),r(p.yaw),r(p.pitch),Math.ceil(p.hp),r(Math.max(0,p.dead)),p.w,p.flag?1:0,p.kills,p.deaths,p.caps]),
      fl:this.flags.map(f=>[f.st,r(f.x),r(f.y),r(f.z),f.by]),sc:this.score,tm:Math.ceil(this.time),ov:Math.ceil(this.over),wn:this.winner,pk:this.packs.map(t=>t>0?0:1)};}
}
const api={Game,WEAPONS,MELEE,TEAMS,BOXES,PACKS,HX,HZ,EYE,HT,R,SPEED,CARRY_SPEED,FLAG_X,WIN,RESPAWN,move,steer,raycast,dirOf,spread,hits,clamp,free,cellOf,field,GW};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.FF=api;
})(typeof window!=='undefined'?window:globalThis);
