// FLAGFALL client: 3D view, controls, sound, menus and peer-to-peer play.
// The host's browser runs the rules (sim.js). Everyone, host included, sends reports and draws snapshots.
(()=>{'use strict';
const F=window.FF,$=id=>document.getElementById(id),T=window.THREE,clamp=F.clamp;
const COL=[0xff8a3c,0x35c8c0],DARK=[0x7a3414,0x135a5c];
const store={get(k,d){try{return localStorage.getItem('ff_'+k)??d;}catch(e){return d;}},set(k,v){try{localStorage.setItem('ff_'+k,v);}catch(e){}}};
if(!T){$('err').textContent="The 3D library didn't load. Check your connection and refresh the page.";return;}

// ================= scene =================
let ren;try{ren=new T.WebGLRenderer({canvas:$('view'),antialias:true});}catch(e){$('err').textContent='This browser has 3D graphics (WebGL) turned off, and the game needs it.';return;}
ren.setPixelRatio(Math.min(1.5,devicePixelRatio||1));ren.shadowMap.enabled=true;ren.outputEncoding=T.sRGBEncoding;
const scene=new T.Scene();const sky=new T.Color(0xe9a777);scene.background=sky;scene.fog=new T.Fog(sky,45,130);
const cam=new T.PerspectiveCamera(78,1,.05,200);cam.rotation.order='YXZ';scene.add(cam);
scene.add(new T.HemisphereLight(0xffe2cc,0x6a5570,.8));
const sun=new T.DirectionalLight(0xffe0b0,1.1);sun.position.set(-26,38,20);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-48,right:48,top:40,bottom:-40,far:110});scene.add(sun);
const size=()=>{ren.setSize(innerWidth,innerHeight,false);cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix();};addEventListener('resize',size);size();
const lin=c=>new T.Color(c).convertSRGBToLinear();
const mat=(c,o)=>new T.MeshLambertMaterial(Object.assign({color:lin(c)},o));
function tex(w,h,draw,rx,ry){const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const t=new T.CanvasTexture(c);t.encoding=T.sRGBEncoding;if(rx){t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(rx,ry);}return t;}
const speck=(g,w,h,n,a)=>{for(let i=0;i<n;i++){g.fillStyle=`rgba(${Math.random()<.5?'0,0,0':'255,240,220'},${a*Math.random()})`;const s=1+Math.random()*4;g.fillRect(Math.random()*w,Math.random()*h,s,s);}};
const ground=new T.Mesh(new T.PlaneGeometry(F.HX*2,F.HZ*2),mat(0xffffff,{map:tex(256,256,(g,w,h)=>{g.fillStyle='#a8785c';g.fillRect(0,0,w,h);speck(g,w,h,1500,.12);g.strokeStyle='rgba(70,40,40,.35)';g.lineWidth=3;g.strokeRect(0,0,w,h);},16,10)}));
ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;scene.add(ground);
function boxMesh(x,y,z,w,h,d,m){const b=new T.Mesh(new T.BoxGeometry(w,h,d),m);b.position.set(x,y,z);b.castShadow=b.receiveShadow=true;scene.add(b);return b;}
const brick=c=>tex(128,128,(g,w,h)=>{g.fillStyle=c;g.fillRect(0,0,w,h);speck(g,w,h,500,.14);g.fillStyle='rgba(30,15,25,.3)';for(let r=0;r<4;r++){g.fillRect(0,r*32,w,2);g.fillRect((r%2)*32+16,r*32,2,32);g.fillRect((r%2)*32+80,r*32,2,32);}});
const wallM=[brick('#b76a45'),brick('#4f8784')].map(t=>mat(0xffffff,{map:t})),midM=mat(0xffffff,{map:brick('#8b7280')}),rim=mat(0x6e4c58);
for(const b of F.BOXES)boxMesh(b.x,b.h/2,b.z,b.w,b.h,b.d,b.mid?midM:wallM[b.side]);
boxMesh(0,2.5,-F.HZ-.5,F.HX*2+2,5,1,rim);boxMesh(0,2.5,F.HZ+.5,F.HX*2+2,5,1,rim);boxMesh(-F.HX-.5,2.5,0,1,5,F.HZ*2,mat(0x8f4a2c));boxMesh(F.HX+.5,2.5,0,1,5,F.HZ*2,mat(0x2e6a6a));
for(let i=0;i<26;i++){const a=i/26*6.283,r=75+(i*37%20),m=new T.Mesh(new T.ConeGeometry(9+i%5*3,12+(i*13%17),5),mat(0x9c5f5c));m.position.set(Math.cos(a)*r,3,Math.sin(a)*r*.8);scene.add(m);}
// flags, their stands and the health packs
const flagM=[0,1].map(t=>{const g=new T.Group(),pole=new T.Mesh(new T.CylinderGeometry(.05,.05,2.6,8),mat(0xf0e6d8));pole.position.y=1.3;const cloth=new T.Mesh(new T.PlaneGeometry(1.3,.8,8,3),new T.MeshLambertMaterial({color:lin(COL[t]),side:T.DoubleSide,emissive:lin(COL[t]),emissiveIntensity:.45}));cloth.position.set(.68,2.1,0);g.add(pole,cloth);g.cloth=cloth;scene.add(g);
  const pad=new T.Mesh(new T.CylinderGeometry(1.6,1.8,.12,24),mat(COL[t]));pad.position.set(t?F.FLAG_X:-F.FLAG_X,.06,0);pad.receiveShadow=true;scene.add(pad);return g;});
const packM=F.PACKS.map(k=>{const g=new T.Group(),a=new T.Mesh(new T.BoxGeometry(.7,.45,.7),mat(0xf4efe6)),c=mat(0x4fae4a),h=new T.Mesh(new T.BoxGeometry(.5,.47,.16),c),v=new T.Mesh(new T.BoxGeometry(.16,.47,.5),c);g.add(a,h,v);g.position.set(k.x,.5,k.z);scene.add(g);return g;});

// ================= fighters: original stocky runners with a crest and a glowing visor =================
function makeGun(kind){const g=new T.Group(),m=mat(0x3b3644),acc=mat(kind?0xc9a24a:0x8c97a8);const add=(x,y,z,w,h,d,q)=>{const b=new T.Mesh(new T.BoxGeometry(w,h,d),q);b.position.set(x,y,z);g.add(b);};
  if(kind){add(-.035,0,-.3,.06,.07,.7,m);add(.035,0,-.3,.06,.07,.7,m);add(0,-.05,-.12,.12,.07,.24,acc);add(0,-.06,.16,.08,.13,.3,acc);}
  else{add(0,0,-.05,.09,.13,.5,m);add(0,.02,-.45,.04,.04,.4,acc);add(0,-.15,-.05,.06,.2,.1,acc);add(0,-.03,.28,.07,.11,.22,m);add(0,.09,-.1,.03,.05,.12,acc);}
  return g;}
function nameTag(n,t){const s=new T.Sprite(new T.SpriteMaterial({map:tex(256,64,g=>{g.font='700 34px "Chakra Petch",sans-serif';g.textAlign='center';g.lineWidth=7;g.strokeStyle='rgba(0,0,0,.75)';g.strokeText(n,128,42);g.fillStyle=t?'#7fe9e2':'#ffb27c';g.fillText(n,128,42);}),transparent:true}));s.scale.set(1.8,.45,1);s.position.y=2.2;return s;}
function makeFighter(name,team){
  const g=new T.Group(),b=new T.Group(),c=mat(COL[team]),k=mat(DARK[team]),skin=mat(0xd9a07a);g.add(b);
  const add=(p,geo,m,x,y,z)=>{const q=new T.Mesh(geo,m);q.position.set(x,y,z);q.castShadow=true;p.add(q);return q;};
  add(b,new T.BoxGeometry(.62,.62,.38),c,0,1.05,0);add(b,new T.BoxGeometry(.5,.2,.34),k,0,.72,0);add(b,new T.BoxGeometry(.4,.42,.18),k,0,1.1,.27);
  const head=new T.Group();head.position.y=1.42;b.add(head);add(head,new T.BoxGeometry(.24,.12,.22),skin,0,0,0);add(head,new T.BoxGeometry(.4,.34,.4),c,0,.2,0);
  add(head,new T.BoxGeometry(.34,.1,.05),new T.MeshBasicMaterial({color:0xfff0a8}),0,.2,-.2);add(head,new T.BoxGeometry(.08,.2,.44),k,0,.42,.02);
  const limb=(x,y,h,m)=>{const q=new T.Group();q.position.set(x,y,0);b.add(q);add(q,new T.BoxGeometry(.19,h,.21),m,0,-h/2,0);return q;};
  const L=limb(-.16,.66,.66,k),Rr=limb(.16,.66,.66,k),arms=new T.Group();arms.position.y=1.25;b.add(arms);
  const al=add(arms,new T.BoxGeometry(.15,.15,.55),c,-.26,-.08,-.24);al.rotation.y=-.5;add(arms,new T.BoxGeometry(.15,.15,.5),c,.34,-.08,-.2);
  const guns=[makeGun(0),makeGun(1)];guns.forEach(q=>{q.position.set(.2,0,-.5);arms.add(q);});
  g.add(nameTag(name,team));scene.add(g);return{g,b,head,L,R:Rr,arms,guns,ph:0,fall:0,name,team};
}
const view=new T.Group(),vg=[makeGun(0),makeGun(1)];vg.forEach(q=>view.add(q));view.scale.setScalar(.62);cam.add(view);
const flash=new T.Mesh(new T.PlaneGeometry(.5,.5),new T.MeshBasicMaterial({map:tex(64,64,g=>{const q=g.createRadialGradient(32,32,2,32,32,30);q.addColorStop(0,'#fff8d0');q.addColorStop(.4,'#ffb040');q.addColorStop(1,'rgba(255,120,20,0)');g.fillStyle=q;g.fillRect(0,0,64,64);}),transparent:true,depthWrite:false,blending:T.AdditiveBlending}));flash.position.set(0,.02,-.75);flash.visible=false;view.add(flash);

// ================= blood, sparks and tracers =================
let gore=store.get('blood','1')==='1';
const drops=[],dropGeo=new T.BoxGeometry(.07,.07,.07),bloodM=new T.MeshLambertMaterial({color:lin(0xb00f16),emissive:lin(0x5a0408)}),dustM=mat(0xe8d6b8);
for(let i=0;i<260;i++){const m=new T.Mesh(dropGeo,bloodM);m.visible=false;scene.add(m);drops.push({m,life:0,v:new T.Vector3()});}
const splats=[0,1,2].map(()=>tex(128,128,g=>{g.fillStyle='#8f0b12';const blob=(x,y,r)=>{g.beginPath();g.arc(x,y,r,0,7);g.fill();};blob(64,64,24+Math.random()*8);for(let i=0;i<26;i++){const a=Math.random()*6.28,d=20+Math.random()*38;blob(64+Math.cos(a)*d,64+Math.sin(a)*d,1.5+Math.random()*(60-d)*.18);}}));
const decals=[];let di=0;for(let i=0;i<140;i++){const m=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshLambertMaterial({map:splats[i%3],transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2-i%3}));m.visible=false;scene.add(m);decals.push(m);}
let dp=0;function drop(p,v,blood,s){const q=drops[dp++%drops.length];q.m.material=blood?bloodM:dustM;q.blood=blood;q.m.position.set(...p);q.m.scale.setScalar(s||1);q.v.set(...v);q.life=1.6;q.m.visible=true;}
function splat(p,n,s){const m=decals[di++%decals.length];m.position.set(p[0]+n[0]*.02,p[1]+n[1]*.02,p[2]+n[2]*.02);m.lookAt(p[0]+n[0]*2,p[1]+n[1]*2,p[2]+n[2]*2);m.rotateZ(Math.random()*6.28);m.scale.setScalar(s);m.material.opacity=1;m.age=0;m.visible=true;}
const rnd=s=>(Math.random()-.5)*2*s;
function bleed(p,d,n,big){
  for(let i=0;i<n;i++){const s=(big?3.5:2.5)*Math.random();drop(p,[d[0]*s*1.6+rnd(1.8),1.5+Math.random()*(big?4:2.4),d[2]*s*1.6+rnd(1.8)],gore,gore?.6+Math.random()*1.1:.6);}
  if(!gore)return;const w=F.raycast(p,d,4.5);if(w.n)splat([p[0]+d[0]*w.t,p[1]+d[1]*w.t,p[2]+d[2]*w.t],w.n,.5+Math.random()*.7);
}
const tracers=[];for(let i=0;i<40;i++){const l=new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(),new T.Vector3()]),new T.LineBasicMaterial({color:0xffe9a8,transparent:true}));l.visible=false;l.frustumCulled=false;scene.add(l);tracers.push({l,t:0});}
let ti=0;function tracer(a,b){const q=tracers[ti++%tracers.length];const p=q.l.geometry.attributes.position;p.setXYZ(0,...a);p.setXYZ(1,...b);p.needsUpdate=true;q.t=.08;q.l.visible=true;}

// ================= sound =================
let ac,out,nb;function audio(){if(ac){if(ac.state==='suspended')ac.resume();return;}try{ac=new(window.AudioContext||window.webkitAudioContext)();out=ac.createGain();out.gain.value=.35;const c=ac.createDynamicsCompressor();out.connect(c);c.connect(ac.destination);nb=ac.createBuffer(1,ac.sampleRate/2,ac.sampleRate);const d=nb.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;}catch(e){ac=null;}}
function vol(p){if(!p||!me)return 1;return clamp(1-Math.hypot(p[0]-me.x,p[2]-me.z)/45,0,1)**1.5;}
function noise(dur,f0,f1,v){if(!ac||v<.01)return;const t=ac.currentTime,s=ac.createBufferSource(),f=ac.createBiquadFilter(),g=ac.createGain();s.buffer=nb;f.type='lowpass';f.frequency.setValueAtTime(f0,t);f.frequency.exponentialRampToValueAtTime(f1,t+dur);g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.001,t+dur);s.connect(f);f.connect(g);g.connect(out);s.start(t,Math.random()*.1,dur);}
function tone(ty,f0,f1,dur,v,at){if(!ac||v<.01)return;const t=ac.currentTime+(at||0),o=ac.createOscillator(),g=ac.createGain();o.type=ty;o.frequency.setValueAtTime(f0,t);o.frequency.exponentialRampToValueAtTime(f1,t+dur);g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.001,t+dur);o.connect(g);g.connect(out);o.start(t);o.stop(t+dur);}
const gunSnd=(w,v)=>{if(w){noise(.38,2600,120,v);tone('sine',130,38,.25,v*.9);}else{noise(.13,4200,500,v*.7);tone('square',240,70,.07,v*.25);}};
const tune=(n,v)=>n.forEach((f,i)=>tone('triangle',f,f,.2,v||.3,i*.11));

// ================= match state =================
let mode='',game=null,peer=null,hostConn=null,conns=new Map(),room='',myId=0,me=null,snap=null,seenS=0;
const men=new Map();let yaw=0,pitch=0,weapon=0,ammo=[30,6],rel=0,cd=0,mcd=0,kick=0,swing=0,bob=0,hurtT=0,hitT=0,msgT=0;
const myName=()=>($('name').value.replace(/[^\w \-]/g,'').trim()||'Runner').slice(0,12);
function begin(){men.forEach(m=>scene.remove(m.g));men.clear();decals.forEach(d=>d.visible=false);snap=null;me=null;weapon=0;ammo=F.WEAPONS.map(w=>w.mag);rel=cd=0;$('feed').textContent='';$('menu').hidden=true;$('hud').hidden=false;$('room').textContent=room?'Room '+room:'';$('copy').hidden=!room;audio();lock();}
function leave(why){mode='';if(peer){try{peer.destroy();}catch(e){}}peer=hostConn=game=null;conns.clear();room='';me=null;men.forEach(m=>scene.remove(m.g));men.clear();if(document.pointerLockElement)document.exitPointerLock();$('hud').hidden=$('pause').hidden=true;$('menu').hidden=false;$('err').textContent=why||'';busy(false);}
const busy=b=>['solo','host','join'].forEach(i=>$(i).disabled=b);
function startHost(){game=new F.Game(+$('size').value);const p=game.add(myName(),false);game.fill();myId=p.id;}
function send(m){if(mode==='join'){if(hostConn&&hostConn.open)hostConn.send(m);}else if(game)onMsg(myId,m);}
// a message from one player, checked before use
function onMsg(id,m){if(!m||typeof m!=='object')return;
  if(m.t==='u'&&Array.isArray(m.p)&&m.p.length===3)game.report(id,m);else if(m.t==='f')game.shoot(id,m.w,m.d);else if(m.t==='m')game.melee(id);}
$('solo').onclick=()=>{mode='solo';startHost();begin();};
const PFX='sajays-flagfall-1-';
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
  if(e.k==='spawn'){if(mine&&me){me.x=e.p[0];me.y=e.p[1];me.z=e.p[2];me.vy=0;yaw=e.yaw;pitch=0;ammo=F.WEAPONS.map(w=>w.mag);rel=0;}const q=men.get(e.id);if(q)q.g.position.set(...e.p);}
  else if(e.k==='fix'){if(mine&&me){me.x=e.p[0];me.y=e.p[1];me.z=e.p[2];}}
  else if(e.k==='shot'){if(!p)return;const o=mine&&me?[me.x-Math.sin(yaw)*.5+Math.cos(yaw)*.2,me.y+1.45,me.z-Math.cos(yaw)*.5-Math.sin(yaw)*.2]:[p[4],p[5]+1.3,p[6]];for(const t of e.e){tracer(o,t);if(Math.random()<.5)drop(t,[rnd(1),1.5,rnd(1)],false,.4);}if(!mine)gunSnd(e.w,vol([p[4],0,p[6]])*.6);}
  else if(e.k==='swing'){if(!mine)noise(.12,1500,300,vol(p&&[p[4],0,p[6]])*.3);const q=men.get(e.id);if(q)q.sw=.3;}
  else if(e.k==='blood'){bleed(e.p,e.d,e.head?14:7);noise(.1,900,200,vol(e.p)*.5);if(e.by===myId){hitT=.12;tone('square',e.head?1500:950,e.head?1500:950,.05,.12);}}
  else if(e.k==='kill'){const a=who(e.a),b=who(e.b);if(b)feed(...(a?[['',a[1],a[2]],e.w===9?'clobbered':e.head?'headshot':'shot']:[]),['',b[1],b[2]]);bleed([e.p[0],e.p[1]+1.1,e.p[2]],[rnd(1),0,rnd(1)],30,true);if(gore)splat([e.p[0],e.p[1]+.01,e.p[2]],[0,1,0],2.2);tone('sawtooth',210,60,.35,vol(e.p)*.25);
    if(e.b===myId)say(a?a[1]+' got you':'You went down',3);else if(e.a===myId)say('You got '+(b?b[1]:'them'),1.5);}
  else if(e.k==='heal'){if(mine)tune([660,880],.25);}
  else if(e.k==='flag'){const us=me&&e.team===me.team,n=p?p[1]:'',tm=F.TEAMS[e.team];if(e.a==='take'){say(mine?'You took the '+tm+' flag!':us?n+' has your flag!':n+' took the '+tm+' flag',2.5);tune(us?[330,262]:[392,523],.35);}
    else if(e.a==='drop'){say(tm+' flag dropped',2);tone('square',300,200,.2,.15);}else if(e.a==='return'){say(tm+' flag is back home',2);tune([440,440],.2);}else{say((p?F.TEAMS[p[2]]:'')+' captured the flag!',3.5);tune(us?[392,330,262,196]:[523,659,784,1047],.45);}}
  else if(e.k==='over'){say(e.w<0?"It's a draw":F.TEAMS[e.w]+' wins the match!',9);tune([523,659,784,1047,784,1047],.4);}
  else if(e.k==='start')say('New match. Go!',3);
}

// ================= controls =================
const keys={};let firing=false,locked=false;const cv=$('view');
function lock(){audio();$('pause').hidden=true;if(cv.requestPointerLock){try{const r=cv.requestPointerLock();if(r&&r.catch)r.catch(()=>{if(mode)$('pause').hidden=false;});}catch(e){}}}
document.addEventListener('pointerlockchange',()=>{locked=document.pointerLockElement===cv;if(!locked){firing=false;for(const k in keys)keys[k]=0;if(mode){$('ptext').textContent=mode==='solo'?"The bots don't wait for you.":'The match keeps going while you’re paused.'+(room?' Room code '+room+'.':'');$('pause').hidden=false;}}else $('pause').hidden=true;});
addEventListener('mousemove',e=>{if(!locked)return;const s=+$('sens').value*.0022;yaw-=clamp(e.movementX,-200,200)*s;pitch=clamp(pitch-clamp(e.movementY,-200,200)*s,-1.5,1.5);});
addEventListener('mousedown',e=>{if(!locked)return;if(e.button===0)firing=true;if(e.button===2)hitMelee();});addEventListener('mouseup',e=>{if(e.button===0)firing=false;});
addEventListener('contextmenu',e=>{if(mode)e.preventDefault();});addEventListener('wheel',e=>{if(locked)swap(1-weapon);},{passive:true});
addEventListener('keydown',e=>{if(!mode||!$('menu').hidden)return;if(['Tab','Space'].includes(e.code)&&locked)e.preventDefault();if(e.repeat)return;keys[e.code]=1;if(e.code==='KeyR')reload();if(e.code==='Digit1')swap(0);if(e.code==='Digit2')swap(1);if(e.code==='KeyV'||e.code==='KeyF')hitMelee();});
addEventListener('keyup',e=>{keys[e.code]=0;});addEventListener('blur',()=>{for(const k in keys)keys[k]=0;firing=false;});
const alive=()=>me&&!me.dead&&snap&&!snap.ov;
function swap(w){if(w===weapon||!me)return;weapon=w;rel=0;cd=.25;kick=.12;}
function reload(){const W=F.WEAPONS[weapon];if(rel>0||ammo[weapon]>=W.mag||!alive())return;rel=W.reload;tone('square',500,300,.05,.1);}
function hitMelee(){if(!alive()||mcd>0)return;mcd=F.MELEE.cd;swing=.3;report();send({t:'m'});noise(.12,1500,300,.3);}
function report(){if(me&&!me.dead)send({t:'u',p:[me.x,me.y,me.z],yaw,pitch,w:weapon});}
function shoot(){const W=F.WEAPONS[weapon];if(cd>0||rel>0)return;if(ammo[weapon]<=0)return reload();cd=W.cd;ammo[weapon]--;kick=weapon?.16:.05;
  const d=[];for(let i=0;i<W.pellets;i++)d.push(F.spread(yaw,pitch,W.spread));pitch=clamp(pitch+(weapon?.03:.005),-1.5,1.5);report();send({t:'f',w:weapon,d});gunSnd(weapon,.7);flash.visible=true;flash.t=.04;flash.rotation.z=Math.random()*6;if(!ammo[weapon])reload();}
const gp={};function pad(dt){let g=null;try{for(const q of navigator.getGamepads())if(q&&q.connected&&q.mapping==='standard'){g=q;break;}}catch(e){}if(!g)return[0,0,0,0];const z=v=>Math.abs(v)<.18?0:v,b=i=>g.buttons[i]&&g.buttons[i].value>.4,once=(i,f)=>{if(b(i)&&!gp[i])f();gp[i]=b(i);};
  if($('pause').hidden){yaw-=z(g.axes[2])*Math.abs(g.axes[2])*3.6*dt;pitch=clamp(pitch-z(g.axes[3])*Math.abs(g.axes[3])*2.4*dt,-1.5,1.5);once(2,reload);once(3,()=>swap(1-weapon));once(1,hitMelee);once(5,hitMelee);}
  return[z(g.axes[0]),z(g.axes[1]),b(0),b(7)];}

// ================= frame =================
let prev=performance.now(),upT=0,hudT=0;const v3=new T.Vector3();
function marker(i,f){const el=$('m'+i);const y=f[2]+(f[0]==='carried'?2.9:3.1);v3.set(f[1],y,f[3]).project(cam);const mineC=f[0]==='carried'&&f[4]===myId;let x=v3.x,yy=v3.y;if(v3.z>1){x=-x;yy=-yy;const m=Math.max(Math.abs(x),Math.abs(yy),.01);x/=m;yy/=m;}
  el.hidden=mineC;el.style.left=(50+clamp(x,-.94,.94)*50)+'%';el.style.top=(50-clamp(yy,-.8,.8)*50)+'%';const d=me?Math.round(Math.hypot(f[1]-me.x,f[3]-me.z)):0;const t=(me&&me.team===i?'Yours':'Take it')+(f[0]==='carried'?' (stolen)':f[0]==='down'?' (dropped)':'')+' '+d+'m';if(el.textContent!==t)el.textContent=t;}
function hud(){
  const s=snap;if(!s||!me)return;[0,1].forEach(i=>{const e=$('s'+i);e.firstChild.nodeValue=s.sc[i];e.lastChild.textContent=F.TEAMS[i]+(me.team===i?' (you)':'');});
  $('clock').firstChild.nodeValue=s.ov?'0:00':Math.floor(s.tm/60)+':'+String(s.tm%60).padStart(2,'0');
  $('hp').firstChild.textContent=me.hp;const b=$('hp').querySelector('b');b.style.width=me.hp+'%';b.style.background=me.hp<35?'#ff4038':'#8fd14f';
  $('ammo').firstChild.textContent=rel>0?'Reloading':ammo[weapon];$('ammo').lastChild.textContent=F.WEAPONS[weapon].name;$('carry').hidden=!me.flag;
  if(me.dead)$('msg').textContent=$('msg').textContent.replace(/ · .*/,'')+' · back in '+Math.ceil(me.dead),msgT=.3;
  const show=!!(keys.Tab||s.ov);$('board').hidden=!show;if(show){const t=document.createElement('table');const row=(c,tag,cl)=>{const r=document.createElement('tr');if(cl)r.className=cl;c.forEach(x=>{const d=document.createElement(tag);d.textContent=x;r.append(d);});t.append(r);};row(['Player','Captures','Kills','Deaths'],'th');
    s.pl.slice().sort((a,b)=>a[2]-b[2]||b[15]-a[15]||b[13]-a[13]).forEach(p=>row([p[1]+(p[0]===myId?' (you)':p[3]?' (bot)':''),p[15],p[13],p[14]],'td','t'+p[2]));$('board').replaceChildren(t);}
}
function frame(now){
  requestAnimationFrame(frame);const dt=Math.min(.05,(now-prev)/1000);prev=now;const time=now/1000;
  const[gx,gy,gj,gf]=mode?pad(dt):[0,0,0,0];
  if(mode&&me){
    cd=Math.max(0,cd-dt);mcd=Math.max(0,mcd-dt);if(rel>0){rel-=dt;if(rel<=0){ammo[weapon]=F.WEAPONS[weapon].mag;tone('square',300,600,.06,.12);}}
    let sp=0;
    if(alive()){const f=(keys.KeyW||keys.ArrowUp?1:0)-(keys.KeyS||keys.ArrowDown?1:0)-gy,r=(keys.KeyD||keys.ArrowRight?1:0)-(keys.KeyA||keys.ArrowLeft?1:0)+gx,s=Math.sin(yaw),c=Math.cos(yaw);
      const ox=me.x,oz=me.z;F.move(me,-s*f+c*r,-c*f-s*r,keys.Space||gj,me.flag?F.CARRY_SPEED:F.SPEED,dt);sp=Math.hypot(me.x-ox,me.z-oz)/dt;if(me.on)bob+=sp*dt;if(firing||gf)shoot();}
    upT+=dt;if(upT>.045){upT=0;report();}
    cam.position.set(me.x,me.y+(me.dead?.45:F.EYE)+Math.sin(bob*1.6)*.035,me.z);cam.rotation.set(pitch,yaw,me.dead?.5:0);
    kick=Math.max(0,kick-dt*.9);swing=Math.max(0,swing-dt);const lo=rel>0?Math.sin(Math.min(1,rel*3)*1.57)*.25:0,sw=Math.sin(swing/.3*3.14);
    view.visible=!me.dead;view.position.set(.2-sw*.16+Math.sin(bob*.8)*.012,-.19-lo+Math.abs(Math.sin(bob*.8))*.012,-.4+kick*.7-sw*.35);view.rotation.set(kick*1.2-lo*1.4,sw*.9,sw*.5);vg[0].visible=!weapon;vg[1].visible=!!weapon;
    if(flash.visible&&(flash.t-=dt)<=0)flash.visible=false;
    hudT+=dt;if(hudT>.08){hudT=0;hud();}snap&&snap.fl.forEach((f,i)=>marker(i,f));
    if(mode==='join'&&now-seenS>12000)leave('Lost the connection to the host.');
  }else{const a=time*.06;cam.position.set(Math.cos(a)*30,11,Math.sin(a)*20);cam.lookAt(0,1,0);view.visible=false;}
  // other fighters
  for(const q of men.values()){const s=q.s,g=q.g,k=Math.min(1,dt*13),ox=g.position.x,oz=g.position.z;g.position.lerp(v3.set(s[4],s[5],s[6]),k);let dy=s[7]-g.rotation.y;dy=Math.atan2(Math.sin(dy),Math.cos(dy));g.rotation.y+=dy*k;
    const v=Math.hypot(g.position.x-ox,g.position.z-oz)/Math.max(dt,.001);q.ph+=v*dt*2.3;const w=Math.sin(q.ph)*Math.min(.8,v*.16);q.L.rotation.x=w;q.R.rotation.x=-w;q.arms.rotation.x=s[8]-(q.sw>0?Math.sin((q.sw-=dt)/.3*3.14)*.9:0);q.head.rotation.x=s[8]*.7;q.guns[0].visible=!s[11];q.guns[1].visible=!!s[11];
    q.fall=clamp(q.fall+(s[10]>0?dt*4:-9),0,1);q.b.rotation.x=q.fall*1.5;q.b.position.y=q.fall*.15;g.children[1].visible=!s[10]&&(!me||s[2]===me.team||Math.hypot(s[4]-me.x,s[6]-me.z)<14&&F.raycast([me.x,me.y+1.6,me.z],norm(s[4]-me.x,s[5]-me.y,s[6]-me.z),60).t>Math.hypot(s[4]-me.x,s[6]-me.z)-.4);}
  // flags and packs
  if(snap)snap.fl.forEach((f,i)=>{const g=flagM[i],c=f[0]==='carried'&&men.get(f[4]);g.visible=!(f[0]==='carried'&&f[4]===myId);if(c){g.position.set(c.g.position.x+Math.sin(c.g.rotation.y)*.35,c.g.position.y+.35,c.g.position.z+Math.cos(c.g.rotation.y)*.35);}else g.position.set(f[1],f[2],f[3]);g.rotation.z=f[0]==='down'?.35:0;});
  else flagM.forEach((g,i)=>g.position.set(i?F.FLAG_X:-F.FLAG_X,0,0));
  flagM.forEach((g,i)=>{const p=g.cloth.geometry.attributes.position;for(let k=0;k<p.count;k++){const x=p.getX(k)+.65;p.setZ(k,Math.sin(x*4-time*7+i)*.1*x);}p.needsUpdate=true;});
  packM.forEach((g,i)=>{g.visible=!snap||!!snap.pk[i];g.rotation.y=time*1.4;g.position.y=.5+Math.sin(time*2+i)*.08;});
  // blood and tracers
  for(const q of drops){if(q.life<=0)continue;q.life-=dt;q.v.y-=14*dt;const p=q.m.position;p.addScaledVector(q.v,dt);if(p.y<.03){if(q.blood&&Math.random()<.35)splat([p.x,.01,p.z],[0,1,0],.18+Math.random()*.4);q.life=0;}q.m.visible=q.life>0;}
  for(const m of decals)if(m.visible){m.age+=dt;if(m.age>25){m.material.opacity=1-(m.age-25)/6;if(m.age>31)m.visible=false;}}
  for(const q of tracers)if(q.t>0){q.t-=dt;q.l.material.opacity=Math.max(0,q.t/.08)*.7;if(q.t<=0)q.l.visible=false;}
  hurtT=Math.max(0,hurtT-dt*1.6);$('gore').style.opacity=mode&&me?Math.max(hurtT*.8,me.dead?.9:0,me.hp<30?.35:0)*(gore?1:.35):0;
  hitT-=dt;$('cross').className=hitT>0?'hit':'';if(msgT>0&&(msgT-=dt)<=0)$('msg').textContent='';
  ren.render(scene,cam);
}
const norm=(x,y,z)=>{const l=Math.hypot(x,y,z)||1;return[x/l,y/l,z/l];};
$('name').value=store.get('name','');$('name').onchange=()=>store.set('name',myName());$('sens').value=store.get('sens','1');$('sens').onchange=()=>store.set('sens',$('sens').value);
$('blood').value=gore?'1':'0';$('blood').onchange=()=>{gore=$('blood').value==='1';store.set('blood',$('blood').value);if(!gore)decals.forEach(d=>d.visible=false);};
const q=new URLSearchParams(location.search).get('room');if(q){$('code').value=q.slice(0,5).toUpperCase();$('err').textContent='You’ve been invited. Enter your name and press Join.';}
if(location.hostname==='localhost')window.__ff={get g(){return game;},get me(){return me;},get snap(){return snap;},get mode(){return mode;},get room(){return room;},get men(){return men.size;},bleed,look(y,p){yaw=y;pitch=p;},keys,fire(b){firing=b;},decals:()=>decals.filter(d=>d.visible).length};
requestAnimationFrame(frame);
})();
