import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {PROJECTS, ACTIONS, STAGES} from './datos.js';
import {Office, kit, decode} from './oficina.js';
import {City, CITY, F} from './ciudad.js';
import {Ring} from './tarjetas.js';

const $=s=>document.querySelector(s), el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e}, calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
const N=PROJECTS.length, offices=[], feed=[], stage=$('#gl'), tags=$('#tags');
let hub='city';try{hub=localStorage.getItem('myzum-hub')==='cards'?'cards':'city'}catch{}
let city=null,ring=null;
const S={i:0,level:0,hub,az:-.62,tilt:0,mode:'full',auto:true,agent:null,room:null,zoom:1};
const NOTE={full:'Completo: lo que ve quien tiene tu enlace privado, con autores, ramas y alertas.',safe:'Seguro: lo que ve cualquiera. Sin alertas de seguridad, autores ni detalles internos.',sim:'Simulación: acciones inventadas, para enseñar el entorno sin datos reales.'};

// ---------- escena ----------
const R=new THREE.WebGLRenderer({antialias:true,alpha:true});R.setPixelRatio(Math.min(devicePixelRatio,2));R.shadowMap.enabled=true;R.shadowMap.type=THREE.PCFSoftShadowMap;R.toneMapping=THREE.NeutralToneMapping;R.toneMappingExposure=1.02;R.localClippingEnabled=true;stage.append(R.domElement);
const scene=new THREE.Scene(),cam=new THREE.PerspectiveCamera(30,1,1,400);scene.fog=new THREE.Fog('#3b1a66',30,90);
scene.add(new THREE.HemisphereLight('#fff6ec','#7a6a8c',1.75));
const sun=new THREE.DirectionalLight('#fff1dc',2.5);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-11,right:11,top:11,bottom:-11,near:1,far:60});sun.shadow.bias=-.0005;sun.shadow.normalBias=.03;scene.add(sun,sun.target);
const alarm=new THREE.PointLight('#ff2a3d',0,8,1.3);scene.add(alarm);
const ground=new THREE.Mesh(new THREE.PlaneGeometry(200,200),new THREE.ShadowMaterial({opacity:.26}));ground.rotation.x=-Math.PI/2;ground.position.y=-.36;ground.receiveShadow=true;scene.add(ground);

// ---------- carga con progreso real ----------
const SIZE=[327e3,2967e3];let got=0;
async function lines(url,done){const r=await fetch(url);if(!r.ok)throw new Error(url+' '+r.status);const rd=r.body.getReader(),out=[];for(;;){const {value,done:d}=await rd.read();if(d)break;out.push(value);got+=value.length;$('#enter').textContent='Cargando '+Math.min(99,Math.round(got/(SIZE[0]+SIZE[1])*100))+' %'}return JSON.parse(await new Blob(out).text())}
async function boot(){
  const [furn,chars]=await Promise.all([lines('muebles.json'),lines('personajes.json')]);decode(furn);
  const L=new GLTFLoader(),want=new Set(PROJECTS.flatMap(p=>p.rooms.map(r=>r[2])));
  await Promise.all(chars.filter(c=>want.has(c.n)).map(async c=>{kit.chars[c.n]=await L.parseAsync(Uint8Array.from(atob(c.glb),x=>x.charCodeAt(0)).buffer,'')}));
  PROJECTS.forEach((p,i)=>{const o=new Office(p,emit);offices.push(o);scene.add(o.group);
    o.tagEls=o.agents.map(a=>{const b=el('button','tag',a.name);b.onclick=()=>focusAgent(a);b.hidden=true;const s=el('div','say');s.hidden=true;tags.append(b,s);return{a,b,s}});
    o.roomEls=o.rooms.map(r=>{const b=el('button','room',r.name);b.onclick=()=>{S.agent=null;S.room=r;S.level=2;S.zoom=1;ui()};b.hidden=true;tags.append(b);return{r,b}});
    const li=el('li'),b=el('button');b.append(el('i','dot'),p.name);b.onclick=()=>S.i===i&&S.hub==='city'?enter():go(i);li.append(b);$('#list').append(li);o.navEl=b});
  city=new City(R,offices);scene.add(city.group);city.towers.forEach(w=>{w.o.tower=w;w.o.group.position.set(w.x,F,w.z);w.o.group.updateMatrixWorld();
    const b=el('button','bld');b.append(el('i','dot'),el('b','',w.o.def.name),el('span'));b.onclick=()=>{go(offices.indexOf(w.o),true);enter()};b.onpointerenter=()=>hover=w;b.onpointerleave=()=>hover=null;tags.append(b);w.tag=b});
  ring=new Ring($('#ring'),PROJECTS,{pick:i=>{if(i!==S.i)go(i);enter()},front:i=>{if(i!==S.i&&S.hub==='cards'&&!S.level){S.i=i;ui()}},calm});
  $('#enter').disabled=false;$('#enter').textContent='Entrar en la oficina';
  const h=PROJECTS.findIndex(p=>'#'+p.id===location.hash);if(h>=0){S.i=h;S.level=1}
  ring.to(S.i,true);snap=true;ui();seed();
}
// ---------- actividad ----------
const stamp=()=>new Date().toLocaleTimeString('es-ES',{hour:'2-digit',minute:'2-digit'});
function emit(o,type,full,safe){feed.unshift({o,type,full,safe,t:stamp()});if(feed.length>120)feed.pop();if(o===offices[S.i])drawFeed()}
function drawFeed(){const mine=feed.filter(f=>f.o===offices[S.i]),safe=S.mode==='safe',show=mine.filter(f=>!safe||f.safe),n=mine.length-show.length;
  $('#hid').hidden=!n;$('#hid').textContent=n===1?'Solo para ti: el visitante no ve 1 evento de seguridad.':'Solo para ti: el visitante no ve '+n+' eventos de seguridad.';
  $('#feed').replaceChildren(...show.slice(0,14).map(f=>{const li=el('li');li.append(el('time','',f.t),el('span','',(S.mode==='sim'?'Simulado: ':'')+(safe?f.safe:f.full)));return li}))}
function seed(){offices.forEach(o=>{emit(o,'deploy',`Versión ${o.version} desplegada`,'Nueva versión publicada')});setTimeout(()=>offices[S.i].run('push'),1500)}
let nextAuto=7;
function autopilot(){if(!S.auto||kit.clock<nextAuto)return;nextAuto=kit.clock+(S.mode==='sim'?4:7)+Math.random()*4;const idle=offices.filter(o=>!o.busy);if(!idle.length)return;const o=!offices[S.i].busy&&Math.random()<.55?offices[S.i]:idle[Math.random()*idle.length|0];const p=['push','push','push','pr','pr','fail','cve','secret','down'];o.run(p[Math.random()*p.length|0])}
// ---------- interfaz ----------
const near=(a,b)=>a+Math.round((b-a)/(Math.PI*2))*Math.PI*2;
function go(i,still){S.i=(i+N)%N;S.agent=S.room=null;S.zoom=1;if(S.level>1)S.level=1;ring.to(S.i);const w=offices[S.i].tower;if(!still&&!S.level&&Math.hypot(w.x,w.z)>6)S.az=near(Math.atan2(w.x,w.z)+(w.x<0?.5:-.5),S.az);ui()}
function setHub(h){S.hub=h;S.zoom=1;S.tilt=0;if(h==='cards')ring.to(S.i,true);try{localStorage.setItem('myzum-hub',h)}catch{}ui()}
function enter(){if(!S.level)S.az=Math.round((S.az-Math.PI/4)/(Math.PI/2))*Math.PI/2+Math.PI/4;if(!S.level)S.tilt=0;S.level=1;S.zoom=1;hover=null;ui()}
function up(){if(S.level===2){S.level=1;S.agent=S.room=null}else{S.level=0;S.tilt=0}S.zoom=1;ui()}
function focusAgent(a){S.agent=a;S.room=null;S.level=2;S.zoom=1;ui()}
function ui(){const p=PROJECTS[S.i],o=offices[S.i],r=document.documentElement.style;const out=S.hub==='city'&&!S.level;r.setProperty('--sky',out?CITY.sky:p.sky);r.setProperty('--on',out?'#fff':p.on);
  $('#ring').classList.toggle('off',S.hub!=='cards');$('#ring').classList.toggle('gone',S.level>0);$('#ring').inert=S.level>0||S.hub!=='cards';$('#hubs').hidden=S.level>0;document.querySelectorAll('#hubs button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.h===S.hub));
  r.setProperty('--acc',p.acc);
  $('#pn').textContent=p.name;$('#ps').textContent=p.sum;$('#sn').textContent=p.name;$('#sd').textContent=p.sum;
  $('#lobby').classList.toggle('off',S.level>0||S.hub==='cards');$('#nav').classList.toggle('off',S.level>0);$('#side').classList.toggle('off',S.level===0);$('#side').inert=S.level===0;
  $('#back').hidden=!S.level;$('#back').textContent=S.level===2?(small()?'Oficina':'Ver la oficina'):S.hub==='city'?(small()?'Ciudad':'Salir a la ciudad'):small()?'Tarjetas':'Volver a las tarjetas';
  document.querySelectorAll('#modes button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.m===S.mode));$('#note').textContent=NOTE[S.mode];$('#auto').setAttribute('aria-pressed',S.auto);
  offices.forEach((x,i)=>{x.navEl.setAttribute('aria-current',i===S.i);if(x!==o)hideTags(x)});
  $('#lens').hidden=S.level<2;if(S.agent){$('#ln').textContent=S.agent.name;$('#lr').textContent=S.agent.role===S.agent.room?S.agent.role:S.agent.role+' en «'+S.agent.room+'»'}else if(S.room){$('#ln').textContent=S.room.name;$('#lr').textContent='Trabaja aquí '+o.A(S.room.k).name}
  try{history.replaceState(null,'',S.level?'#'+p.id:'#lobby')}catch{}last='';drawFeed();live()}
let last='';
function live(){const safe=S.mode==='safe',o=offices[S.i];if(!o)return;const [c,t]=o.state(safe),k=[c,t,o.busy,o.next,o.ask?.name,o.ask?.text,S.i,S.mode,S.level,o.stages.join(),S.agent?.doing,S.agent?.past.join(),offices.map(x=>x.state(safe)[0]).join()].join('|');if(k===last)return;last=k;
  $('#pd').className='dot '+c;$('#pt').textContent=t;$('#ph').textContent=t;offices.forEach((x,i)=>{const [c,t]=x.state(safe);x.navEl.firstChild.className='dot '+c;ring.state(i,c,t);const q=x.tower.tag;q.firstChild.className='dot '+c;q.lastChild.textContent=c==='ok'?'':t});
  $('#pipe').replaceChildren(...STAGES.map((n,i)=>el('li',safe&&o.stages[i]==='fail'?'run':o.stages[i],n)));
  document.querySelectorAll('#acts button').forEach(b=>{const q=o.next===b.dataset.k;b.setAttribute('aria-pressed',q);b.lastChild.textContent=q?'En cola':b.dataset.s||''});
  $('#busy').hidden=!o.busy;const g=S.level?o.ask:null;$('#gate').hidden=!g;if(g){$('#gn').textContent=g.name;$('#gt').textContent=safe?'En modo seguro, el visitante solo sabe que hay una aprobación pendiente. Cambia de modo para decidir.':g.text;$('#gy').textContent=g.yes;$('#gx').textContent=g.no;$('#gy').hidden=$('#gx').hidden=safe}
  $('#lw').textContent=S.agent?S.agent.doing:S.room?({ci:'Cada caja es un cambio: pasa por cinco controles antes de desplegarse.',sec:'Desde aquí se atienden las alertas de código, dependencias y secretos.'}[S.room.k]||'Pulsa en un agente para seguirlo.'):''}
ACTIONS.forEach(([k,t,s])=>{const b=el('button',k==='tiag'?'big':'');b.dataset.k=k;b.dataset.s=s||'';b.append(el('span','',t),el('small','',s||''));b.onclick=()=>{offices[S.i].run(k);live()};$('#acts').append(b)});
$('#gy').onclick=()=>offices[S.i].ask?.reply(true);$('#gx').onclick=()=>offices[S.i].ask?.reply(false);
$('#enter').onclick=enter;$('#back').onclick=up;$('#brand').onclick=()=>{if(S.level)S.tilt=0;S.level=0;S.agent=S.room=null;S.zoom=1;ui()};$('#auto').onclick=()=>{S.auto=!S.auto;ui()};
document.querySelectorAll('#hubs button').forEach(b=>b.onclick=()=>setHub(b.dataset.h));
document.querySelectorAll('#modes button').forEach(b=>b.onclick=()=>{S.mode=b.dataset.m;ui()});
addEventListener('keydown',e=>{if(e.ctrlKey||e.metaKey||e.altKey)return;if(e.key==='ArrowRight'||e.key==='ArrowLeft'){const d=e.key==='ArrowRight'?1:-1;S.level?S.az-=d*Math.PI/2:go(S.i+d)}if(e.key==='ArrowUp'||e.key==='ArrowDown'){if(e.target.closest?.('#side'))return;const d=e.key==='ArrowUp'?1:-1;e.preventDefault();touched=kit.clock;S.level||S.hub==='city'?lean(d*.1):ring?.lean(d*5)}if(e.key==='Escape'&&S.level)up()});
addEventListener('hashchange',()=>{if(!ring)return;const i=PROJECTS.findIndex(p=>'#'+p.id===location.hash);if(i>=0){go(i);enter()}});
// ---------- arrastrar, tocar y zoom ----------
const pts=new Map();let moved=0,pinch=0,touched=-99,hover=null;
const ray=new THREE.Raycaster(),hp=new THREE.Vector3();
function hit(e){ray.setFromCamera(new THREE.Vector2(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2),cam);let b=null,bd=1e9;for(const w of city.towers)if(ray.ray.intersectBox(w.box,hp)){const d=hp.distanceTo(ray.ray.origin);if(d<bd){bd=d;b=w}}return b}
stage.addEventListener('pointerdown',e=>{stage.setPointerCapture(e.pointerId);pts.set(e.pointerId,[e.clientX,e.clientY]);if(pts.size===1)moved=0});
stage.addEventListener('pointermove',e=>{const p=pts.get(e.pointerId);if(!p)return;const dx=e.clientX-p[0],dy=e.clientY-p[1];pts.set(e.pointerId,[e.clientX,e.clientY]);
  if(pts.size===2){const [a,b]=[...pts.values()],d=Math.hypot(a[0]-b[0],a[1]-b[1]);if(pinch)zoomBy(d/pinch);pinch=d;moved=99;return}
  moved+=Math.hypot(dx,dy);touched=kit.clock;S.az-=dx*(S.level?.008:.005);lean(dy*.005)});
stage.addEventListener('pointermove',e=>{if(pts.size||e.pointerType==='touch'||S.level||!city)return;hover=hit(e);stage.style.cursor=hover?'pointer':''});
const lift=e=>{if(!pts.delete(e.pointerId))return;pinch=0;if(pts.size)return;if(moved<6)tap(e)};
stage.addEventListener('pointerup',lift);stage.addEventListener('pointercancel',lift);
function zoomBy(k){if(!offices.length)return;S.zoom*=k;if(S.level===0){if(S.zoom>1.12)enter();else S.zoom=Math.min(1.12,Math.max(1,S.zoom))}else if(S.level===1){if(S.zoom<.72)up();else S.zoom=Math.min(2.4,S.zoom)}else{if(S.zoom<.6)up();else S.zoom=Math.min(1.8,S.zoom)}}
stage.addEventListener('wheel',e=>{e.preventDefault();zoomBy(Math.exp(-e.deltaY*.0011))},{passive:false});
function tap(e){if(!city)return;const near=(list,f)=>{let b=null,bd=1e9;list.forEach(x=>{const [px,py]=proj(f(x)),d=Math.hypot(px-e.clientX,py-e.clientY);if(d<bd){bd=d;b=x}});return[b,bd]};
  if(!S.level){const w=S.hub==='city'&&hit(e);if(w){go(offices.indexOf(w.o),true);enter()}return}
  const o=offices[S.i],[a,d]=near(o.agents,a=>world(o,a.obj.position,.4));if(d<46)focusAgent(a)}
// ---------- cámara: un solo zoom del lobby al agente ----------
const V=new THREE.Vector3(),world=(o,p,y)=>new THREE.Vector3(p.x,y,p.z).applyMatrix4(o.inner.matrixWorld);
function proj(v){v.project(cam);return[(v.x+1)/2*innerWidth,(1-v.y)/2*innerHeight]}
const cur={x:0,y:0,z:0,H:3,p:.4,f:30,ox:0,oy:0,az:0,k:0};let snap=true;
// inclinación vertical: se suma a la de cada nivel y no deja pasar bajo el suelo ni ponerse cenital
const base=()=>S.level===2?.56:S.level||S.hub!=='city'?.6:.4,lean=d=>{S.tilt=Math.max((S.level?.24:.13)-base(),Math.min(1.25-base(),S.tilt+d))};
function aim(){const W=innerWidth,Hh=innerHeight,small=W<=820,o=offices[S.i],diag=o?(o.w+o.d)*.707+2:14,g={};
  const a=S.level?(small?[0,100,W,Hh*.56]:[0,60,W-358,Hh-(o?.ask?200:0)]):(small?[0,96,W,Hh*.6]:[W*.3,50,W,Hh-70]),aw=a[2]-a[0],ah=a[3]-a[1];
  g.ox=(a[0]+a[2])/2-W/2;g.oy=(a[1]+a[3])/2-Hh/2;
  const pitch=base()+S.tilt,need=(w,h)=>Math.max(w*Hh/aw,h*Hh/ah),vh=diag*Math.sin(pitch)+2.2;
  const w=o?.tower||{x:0,z:0},[cx,cy,cz]=CITY.center,town=S.hub==='city',lean=town?.22:0;
  if(S.level===0&&town)Object.assign(g,{x:cx+(w.x-cx)*lean,y:cy+(small?0:2),z:cz+(w.z-cz)*lean,f:22,H:need(small?88:104,small?78:80)});
  else if(S.level===0)Object.assign(g,{x:w.x,y:F+.35,z:w.z,f:9,H:need(diag,vh)*2.1});
  else if(S.level===1)Object.assign(g,{x:w.x,y:F+.35,z:w.z,f:9,H:need(diag,vh)*.98});
  else{const p=S.agent?world(o,S.agent.obj.position,.45):world(o,{x:S.room.x+2,z:S.room.z+2},.2);Object.assign(g,{x:p.x,y:p.y,z:p.z,f:9,H:S.agent?need(3.4,2.6):need(6.4,4.6)})}
  g.H=Math.log(g.H/S.zoom);g.p=pitch;g.az=S.az;g.k=S.level?1:0;return g}
function hideTags(o){o.tagEls.forEach(t=>t.b.hidden=t.s.hidden=true);o.roomEls.forEach(r=>r.b.hidden=true)}
function at(e,v,dy=0){const [x,y]=proj(v);e.style.transform=`translate(${x.toFixed(1)}px,${(y+dy).toFixed(1)}px) translate(-50%,-100%)`}
const sky=new THREE.Color(CITY.sky),skyT=new THREE.Color(),mix=(a,b,t)=>a+(b-a)*t;let wasHub='';
function tick(dt){
  if(!city)return;kit.clock+=dt;const town=S.hub==='city';if(wasHub!==S.hub){wasHub=S.hub;snap=true}
  if(!S.level&&town&&!calm&&kit.clock-touched>4)S.az+=dt*.035;
  const g=aim(),e=snap||calm?1:1-Math.exp(-dt*(town?2.5:3.4));for(const k in g)cur[k]+=(g[k]-cur[k])*(k==='az'?(snap?1:1-Math.exp(-dt*7)):e);snap=false;
  sky.lerp(skyT.set(town&&!S.level?CITY.sky:PROJECTS[S.i].sky),Math.min(1,dt*(town?2.6:5)));scene.fog.color.copy(sky);R.setClearColor(sky,town?1:0);
  const dist=Math.exp(cur.H)/2/Math.tan(cur.f*Math.PI/360),t=V.set(cur.x,cur.y,cur.z),k=cur.k,out=town?1-k:0;
  cam.fov=cur.f;cam.aspect=innerWidth/innerHeight;cam.near=Math.max(.5,dist-mix(60,140,out));cam.far=dist+mix(120,320,out);cam.setViewOffset(innerWidth,innerHeight,-cur.ox,-cur.oy,innerWidth,innerHeight);
  cam.position.set(t.x+Math.sin(cur.az)*Math.cos(cur.p)*dist,t.y+Math.sin(cur.p)*dist,t.z+Math.cos(cur.az)*Math.cos(cur.p)*dist);cam.lookAt(t);cam.updateMatrixWorld();scene.fog.near=dist+mix(5,30,out);scene.fog.far=dist+mix(town?60:44,150,out);
  // el sol sigue al encuadre: sombras finas dentro, amplias en la ciudad
  const m=S.i,o=offices[m],w=o.tower,sp=mix(11,66,out);sun.target.position.set(mix(w.x,0,out),mix(F,0,out),mix(w.z,-4,out));sun.position.copy(sun.target.position).add(hp.set(-9,17,10).multiplyScalar(mix(1,3.6,out)));if(Math.abs(sun.shadow.camera.right-sp)>.05){Object.assign(sun.shadow.camera,{left:-sp,right:sp,top:sp,bottom:-sp,far:mix(60,170,out)});sun.shadow.camera.updateProjectionMatrix();sun.shadow.normalBias=mix(.03,.12,out)}
  const safe=S.mode==='safe';let al=0;city.group.visible=town;ground.visible=!town;ground.position.set(w.x,F-.36,w.z);
  if(town)city.update(kit.clock,dt,m,k);
  offices.forEach((x,i)=>{const main=i===m;if(!town){const s=main?Math.max(0,Math.min(1,k*1.25-.1)):0;x.group.visible=s>.01;x.group.scale.setScalar(Math.max(.001,s*(2-s)))}else x.group.scale.setScalar(1);
    x.group.updateMatrixWorld();if(x.group.visible)x.cull(cur.az);x.update(dt,safe,true);
    const c=x.state(safe)[0],pu=(Math.sin(kit.clock*7)+1)/2;city.light(x.tower,c==='ok'?'#4ade80':c==='run'?'#ffc53d':'#ff3650',c==='bad'?.5+.6*pu:1);x.tower.mat.emissiveIntensity=hover===x.tower?1.7:.95;
    if(main&&x.alarm&&!safe){const r=x.rooms.find(r=>r.k===(x.alarm==='secret'?'ci':'sec'))||x.rooms[0];alarm.position.copy(world(x,{x:r.x+2,z:r.z+2},1.4));al=9*pu*k}});
  ring.tick(dt,S.hub==='cards'&&!S.level);
  alarm.intensity=al;autopilot();
}
const small=()=>innerWidth<=820;
function overlay(){const o=offices[S.i];if(!o||!city)return;const inside=cur.k>.86,safe=S.mode==='safe',map=S.hub==='city'&&!S.level&&cur.k<.12;
  const placed=[];if(!map)city.towers.forEach(w=>w.tag.hidden=true);else city.towers.map(w=>{const v=new THREE.Vector3(w.x,w.H+w.tip+1.2,w.z),d=v.distanceTo(cam.position);return{w,p:proj(v),d}}).sort((a,b)=>b.d-a.d).reverse().forEach(({w,p:[x,y]})=>{w.tag.hidden=false;const hw=w.tag.offsetWidth/2+4;y=Math.max(y,small()?150:44);x=Math.min(innerWidth-hw-6,Math.max(hw+6,x));for(let n=0;n<6;n++){const c=placed.find(q=>Math.abs(q.x-x)<q.hw+hw&&Math.abs(q.y-y)<34);if(!c)break;y=c.y-35}if(y<(small()?140:36)){w.tag.hidden=true;return}placed.push({x,y,hw});
    w.tag.style.transform=`translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)`;w.tag.classList.toggle('on',w.o===o||w===hover)});
  o.tagEls.forEach(({a,b,s})=>{const talk=a.say&&inside;b.hidden=!inside;s.hidden=!talk;if(!inside&&!talk)return;const y=a.sit?.8:.9;if(inside){b.classList.toggle('on',a===S.agent);at(b,world(o,a.obj.position,y),-2)}if(talk){const t=safe&&(o.alarm||o.broken||o.down)?'Un momento':a.say;if(s.textContent!==t)s.textContent=t;at(s,world(o,a.obj.position,y),inside?-30:-4)}});
  o.roomEls.forEach(({r,b})=>{b.hidden=!inside||S.level===2;if(!b.hidden)at(b,world(o,{x:r.x+2,z:r.z+2.6},0),14)})}
function size(){R.setSize(innerWidth,innerHeight,false)}addEventListener('resize',size);size();
let prev=0;function frame(now){requestAnimationFrame(frame);const dt=Math.min(.05,(now-prev)/1000||0);prev=now;if(window.HOLD||document.hidden)return;tick(dt);R.render(scene,cam);overlay();live()}
window.MZ={S,offices,ui,go,enter,focusAgent,step(s,n=30,draw=true){for(let i=0;i<s*n;i++)tick(1/n);if(!draw)return;R.render(scene,cam);overlay();live();return R.info.render},settle(){snap=true},flush:()=>new Promise(r=>setTimeout(r,0))};
requestAnimationFrame(frame);
boot().then(()=>window.READY=1).catch(e=>{console.error(e);$('#pt').textContent='No se pudo cargar: '+e.message;$('#enter').textContent='Recarga la página'});
