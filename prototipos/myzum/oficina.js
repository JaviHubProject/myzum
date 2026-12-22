// Una oficina: geometría estática fusionada en una sola malla, agentes con A* y guiones asíncronos.
import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import {KINDS, STAGES} from './datos.js';

const C = 0.25, SEAT = .236, rnd = a => a[Math.random()*a.length|0], b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
export const kit = {models:{}, chars:{}, clock:0};
const PAL = {wood:'#e2b183',woodDark:'#a8754c',metal:'#dfe3ea',metalLight:'#f4f6f9',metalMedium:'#8f97a8',metalDark:'#3a4152',carpetWhite:'#f4efe8',plant:'#4fae72',lamp:'#ffe9a8',glass:'#a9dcf2',fur:'#a5754a',_defaultMat:'#f3ece4',carpetBlue:'#7fa5e8'};

export function decode(list){
  for(const m of list){
    const p=new Int16Array(b64(m.p).buffer), n=new Int8Array(b64(m.q).buffer), c=b64(m.c), box=new THREE.Box3(), v=new THREE.Vector3();
    for(let i=0;i<p.length;i+=3) box.expandByPoint(v.set(p[i]/4000,p[i+1]/4000,p[i+2]/4000));
    kit.models[m.n]={p,n,c,mats:m.cols.map(x=>x[0]),ctr:box.getCenter(new THREE.Vector3()),size:box.getSize(new THREE.Vector3()),min:box.min.y};
  }
}

// Junta muebles y cajas en una sola geometría con color por vértice: una llamada de dibujo por oficina.
export class Builder{
  constructor(carpet){this.p=[];this.n=[];this.c=[];this.carpet=carpet}
  put(name,x,z,rot=0,{y=0,s=1,tint={}}={}){
    const m=kit.models[name], co=Math.cos(rot), si=Math.sin(rot);
    const cols=m.mats.map(k=>new THREE.Color(tint[k]||(k==='carpet'?this.carpet:k==='carpetDarker'?'#'+new THREE.Color(this.carpet).multiplyScalar(.72).getHexString():PAL[k]||'#cccccc')));
    for(let i=0,j=0;i<m.p.length;i+=3,j++){
      const px=(m.p[i]/4000-m.ctr.x)*s, py=(m.p[i+1]/4000-m.min)*s, pz=(m.p[i+2]/4000-m.ctr.z)*s, nx=m.n[i]/127, nz=m.n[i+2]/127, c=cols[m.c[j]];
      this.p.push(px*co+pz*si+x, py+y, -px*si+pz*co+z); this.n.push(nx*co+nz*si, m.n[i+1]/127, -nx*si+nz*co); this.c.push(c.r,c.g,c.b);
    }
    return m;
  }
  geo(g,color,x,y,z,rot=0){
    g=(g.index?g.toNonIndexed():g).applyMatrix4(new THREE.Matrix4().makeRotationY(rot).setPosition(x,y,z)); const c=new THREE.Color(color);
    const p=g.attributes.position.array,n=g.attributes.normal.array;
    for(let i=0;i<p.length;i+=3){this.p.push(p[i],p[i+1],p[i+2]);this.n.push(n[i],n[i+1],n[i+2]);this.c.push(c.r,c.g,c.b)}
  }
  box(w,h,d,color,x,y,z,rot){this.geo(new THREE.BoxGeometry(w,h,d),color,x,y,z,rot)}
  mesh(mat){const g=new THREE.BufferGeometry();
    for(const [k,a] of [['position',this.p],['normal',this.n],['color',this.c]]) g.setAttribute(k,new THREE.Float32BufferAttribute(a,3));
    const m=new THREE.Mesh(g,mat);m.castShadow=m.receiveShadow=true;return m}
}
const solid=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.78});
const glass=new THREE.MeshStandardMaterial({color:'#dff3ff',transparent:true,opacity:.3,roughness:.1,depthWrite:false});
const LED={g:new THREE.Color('#4dffa0'),a:new THREE.Color('#ffc94a'),r:new THREE.Color('#ff3650'),o:new THREE.Color('#20263a')};

function floor(hex){ // baldosas o tarima, según la sala
  const cv=document.createElement('canvas');cv.width=cv.height=128;const x=cv.getContext('2d'),c=new THREE.Color(hex),h=k=>'#'+c.clone().multiplyScalar(k).getHexString();
  for(let i=0;i<4;i++)for(let j=0;j<4;j++){x.fillStyle=h((i+j)%2?.93:1);x.fillRect(i*32,j*32,32,32)}
  const t=new THREE.CanvasTexture(cv);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(2,2);t.anisotropy=8;return t;
}
export function slab(w,d,r,h){const s=new THREE.Shape(),x=-w/2,y=-d/2;
  s.moveTo(x+r,y);s.lineTo(x+w-r,y);s.quadraticCurveTo(x+w,y,x+w,y+r);s.lineTo(x+w,y+d-r);s.quadraticCurveTo(x+w,y+d,x+w-r,y+d);s.lineTo(x+r,y+d);s.quadraticCurveTo(x,y+d,x,y+d-r);s.lineTo(x,y+r);s.quadraticCurveTo(x,y,x+r,y);
  const g=new THREE.ExtrudeGeometry(s,{depth:h,bevelEnabled:false,curveSegments:8});g.rotateX(Math.PI/2);return g}

export class Office{
  constructor(def,emit){
    Object.assign(this,{def,emit,group:new THREE.Group(),inner:new THREE.Group(),agents:[],racks:[],screens:[],seats:{},rooms:[],waits:[],coffee:[],token:0,busy:false,alarm:null,broken:false,down:false,parcel:null,build:20+(Math.random()*90|0)});
    this.w=def.cols*4;this.d=Math.ceil(def.rooms.length/def.cols)*4;this.GW=this.w/C;this.GH=this.d/C;this.block=new Uint8Array(this.GW*this.GH);
    this.stages=STAGES.map(()=> 'ok');this.version=def.ver;
    this.inner.position.set(-this.w/2,0,-this.d/2);this.group.add(this.inner);
    this.build3d();
  }
  // --- construcción ---
  blockRect(x0,z0,x1,z1){for(let i=Math.max(0,Math.floor(x0/C));i<=Math.min(this.GW-1,Math.floor((x1-1e-4)/C));i++)for(let j=Math.max(0,Math.floor(z0/C));j<=Math.min(this.GH-1,Math.floor((z1-1e-4)/C));j++)this.block[j*this.GW+i]=1}
  put(n,x,z,rot=0,o={}){const m=this.B.put(n,x,z,rot,o),s=o.s||1,t=Math.abs(Math.sin(rot))>.5,w=(t?m.size.z:m.size.x)*s/2,d=(t?m.size.x:m.size.z)*s/2;if(!o.y&&o.walk!==true)this.blockRect(x-w,z-d,x+w,z+d)}
  rack(x,z,room,h=1.05){this.B.box(.5,h,.45,'#3b4358',x,h/2,z);for(let r=0;r<Math.floor((h-.15)/.12);r++){this.B.box(.42,.02,.012,'#171b28',x,.12+r*.12,z+.228);for(let c=0;c<3;c++)this.leds.push({x:x-.13+c*.11,y:.17+r*.12,z:z+.232,room})}this.blockRect(x-.27,z-.25,x+.27,z+.27)}
  screen(x,y,z,w,h,color,room,rot=0){const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({color}));m.position.set(x,y,z);m.rotation.y=rot;this.inner.add(m);this.screens.push({m:m.material,base:new THREE.Color(color),room})}
  desk(k,x,z,glow,two){
    this.put('desk',x,z);const mon=dx=>{this.put('computerScreen',x+dx,z-.08,0,{y:.38});this.screen(x+dx,.552,z-.06,.36,.212,glow,k)};
    if(two){mon(-.2);mon(.2)}else mon(0);
    this.put('computerKeyboard',x,z+.09,0,{y:.38});this.put('computerMouse',x+.22,z+.1,0,{y:.38});this.put('chairDesk',x,z+.48,Math.PI,{walk:true});this.seats[k]={x,z:z+.5};
  }
  build3d(){
    const {def,inner}=this,B=this.B=new Builder(def.carpet);this.leds=[];
    const base=new THREE.Color(def.sky).multiplyScalar(.42);
    const sl=new THREE.Mesh(slab(this.w+.7,this.d+.7,.5,.34),new THREE.MeshStandardMaterial({color:base,roughness:.7}));sl.position.y=-.005;sl.castShadow=sl.receiveShadow=true;this.group.add(sl);
    this.strip=new THREE.Mesh(slab(this.w+.78,this.d+.78,.53,.07),new THREE.MeshBasicMaterial({color:'#4ade80'}));this.strip.position.y=-.17;this.group.add(this.strip);
    def.rooms.forEach(([k,name],i)=>{
      const x=(i%def.cols)*4,z=(i/def.cols|0)*4,mat=new THREE.MeshStandardMaterial({map:floor(KINDS[k].c),roughness:.85});
      const p=new THREE.Mesh(new THREE.PlaneGeometry(4,4),mat);p.rotation.x=-Math.PI/2;p.position.set(x+2,.003,z+2);p.receiveShadow=true;inner.add(p);
      this.rooms.push({k,name,x,z,mat});this.furnish(k,x,z);
    });
    // tabiques bajos con cristal y paso entre salas
    const seg=(x0,z0,x1,z1)=>{const ax=x1!==x0,l=ax?x1-x0:z1-z0,cx=(x0+x1)/2,cz=(z0+z1)/2;B.box(ax?l:.09,.3,ax?.09:l,'#fbf6ee',cx,.15,cz);
      const g=new THREE.Mesh(new THREE.BoxGeometry(ax?l:.03,.34,ax?.03:l),glass);g.position.set(cx,.47,cz);inner.add(g);this.blockRect(Math.min(x0,x1)-.05,Math.min(z0,z1)-.05,Math.max(x0,x1)+.05,Math.max(z0,z1)+.05)};
    for(let c=1;c<def.cols;c++)for(let r=0;r<this.d/4;r++){seg(c*4,r*4,c*4,r*4+1.4);seg(c*4,r*4+2.4,c*4,r*4+4)}
    for(let r=1;r<this.d/4;r++)for(let c=0;c<def.cols;c++){seg(c*4,r*4,c*4+1.4,r*4);seg(c*4+2.4,r*4,c*4+4,r*4)}
    this.blockRect(0,0,this.w,.12);this.blockRect(0,0,.12,this.d);this.blockRect(0,this.d-.12,this.w,this.d);this.blockRect(this.w-.12,0,this.w,this.d);
    inner.add(B.mesh(solid));
    // paredes: cada lado aparte, para ocultar las que tapan la vista
    this.walls=[];const wall=(n,f,nx,nz)=>{const b=new Builder(def.carpet),t={_defaultMat:'#f6efe6',wood:'#e9d9c4',metalDark:'#5a6478'};for(let i=0;i<n;i++){const [x,z,r]=f(i+.5);b.put(i%4===1||i%4===2?'wallWindow':'wall',x,z,r,{tint:t})}const m=b.mesh(solid);inner.add(m);this.walls.push({m,nx,nz})};
    wall(this.w,i=>[i,-.03,0],0,-1);wall(this.w,i=>[i,this.d+.03,Math.PI],0,1);wall(this.d,i=>[-.03,i,Math.PI/2],-1,0);wall(this.d,i=>[this.w+.03,i,-Math.PI/2],1,0);
    // luces de los racks
    this.led=new THREE.InstancedMesh(new THREE.BoxGeometry(.07,.04,.012),new THREE.MeshBasicMaterial(),this.leds.length||1);const M=new THREE.Matrix4();
    this.leds.forEach((l,i)=>{this.led.setMatrixAt(i,M.makeTranslation(l.x,l.y,l.z));this.led.setColorAt(i,LED.g)});this.led.count=this.leds.length;inner.add(this.led);
    this.agents=def.rooms.map(([k,room,model,name])=>this.hire(k,room,model,name));
  }
  furnish(k,X,Z){
    const p=(n,x,z,r,o)=>this.put(n,X+x,Z+z,r,o),flat={walk:true},R=k==='front'||k==='movil'||k==='casa';
    if(R){ // rincón del café
      p('kitchenCabinet',.32,2.75,Math.PI/2);p('kitchenCoffeeMachine',.32,2.75,Math.PI/2,{y:.45});p('kitchenFridgeSmall',.3,3.25,Math.PI/2);this.coffee.push({x:X+.85,z:Z+2.75,face:-Math.PI/2});
    }
    if(k==='front'){this.desk(k,X+2.05,Z+1,'#a9c6ff',true);p('bookcaseOpen',.5,.28);p('books',.5,.28,0,{y:.45});p('pottedPlant',3.6,.4);p('rugRound',2.2,2.9,0,flat);p('lampRoundFloor',3.65,3.5)}
    if(k==='movil'){this.desk(k,X+2.05,Z+1,'#9fe3ff');p('rugRounded',2.4,3,0,flat);p('loungeSofa',2.4,3.6,Math.PI);p('tableCoffeeGlass',2.4,2.95);p('televisionVintage',.5,.35,.3);p('pottedPlant',3.6,.4)}
    if(k==='casa'){this.desk(k,X+2.9,Z+.9,'#ffd9a0');p('rugRectangle',2.2,3,0,flat);p('loungeSofaLong',2.3,3.45,Math.PI);p('lampRoundFloor',3.55,3.5);p('cabinetTelevision',1,.3);p('televisionModern',1,.3,0,{y:.31});this.screen(X+1,.572,Z+.326,.64,.35,'#ffc27a',k);p('pottedPlant',.35,1)}
    if(k==='back'){this.desk(k,X+1.6,Z+1,'#8bf0dc');for(const x of [2.7,3.25,3.75])this.rack(X+x-.05,Z+.4,k);p('cardboardBoxClosed',3.6,1.5,.3);p('cardboardBoxOpen',3.5,3.45,-.2);p('plantSmall2',1.35,1.02,0,{y:.38});p('loungeChair',.6,3.4,Math.PI*.75);p('sideTable',1.4,3.65,Math.PI)}
    if(k==='db'){this.desk(k,X+2.8,Z+1,'#d3b8ff');for(const x of [.5,1.02,1.54])this.rack(X+x,Z+.4,k,x>1.5?.8:1.05);p('rugSquare',2.4,2.9,0,flat);p('bookcaseClosedWide',3.4,3.72,Math.PI);p('plantSmall1',3.05,1.02,0,{y:.38})}
    if(k==='auth'){this.desk(k,X+2.2,Z+1,'#ffe09a');this.B.box(.62,.7,.55,'#8b95a9',X+.6,.35,Z+.5);this.B.box(.5,.58,.03,'#a9b3c6',X+.6,.35,Z+.79);const w=new THREE.TorusGeometry(.1,.025,8,20);this.B.geo(w,'#ffcf4a',X+.66,.37,Z+.83);this.blockRect(X+.28,Z+.2,X+.92,Z+.85);p('coatRackStanding',3.6,.4);p('bookcaseClosed',3.55,3.7,Math.PI);p('pottedPlant',.4,3.6);p('rugRounded',2,2.9,0,flat)}
    if(k==='red'){this.desk(k,X+1.3,Z+1,'#a9d4ff',true);for(const x of [2.7,3.25])this.rack(X+x,Z+.4,k);p('speakerSmall',3.7,.4);p('tableRound',2.5,3.1);p('stoolBar',1.8,3.1);p('stoolBar',3.2,3.1)}
    if(k==='ia'){this.desk(k,X+2.1,Z+1,'#ffb48a',true);p('rugRound',2.6,3,0,flat);p('loungeDesignSofa',2.7,3.6,Math.PI);p('radio',.5,.35,.2);p('bookcaseOpenLow',.5,3.6,Math.PI/2);p('plantSmall3',.5,3.6,0,{y:.4});p('lampSquareFloor',3.6,.4)}
    if(k==='sec'){this.desk(k,X+1.7,Z+1,'#a6ffc0',true);p('cabinetTelevision',3.2,.3);p('televisionModern',3.2,.3,0,{y:.31});this.screen(X+3.2,.572,Z+.326,.64,.35,'#8affcf',k);p('bear',3.6,1.7,-Math.PI/2,{s:1.5});p('pottedPlant',3.6,3.6);p('trashcan',.4,3.6);p('rugRectangle',2,2.9,0,flat);
      this.B.box(.05,1,.05,'#f1ece4',X+.45,.5,Z+.45);this.lamp=new THREE.Mesh(new THREE.CylinderGeometry(.13,.15,.24,16),new THREE.MeshStandardMaterial({color:'#7a1f2b',emissive:'#ff2a3d',emissiveIntensity:0}));this.lamp.position.set(X+.45,1.12,Z+.45);this.inner.add(this.lamp);this.blockRect(X+.3,Z+.3,X+.6,Z+.6)}
    if(k==='ci'){ // cinta con un semáforo por etapa
      this.desk(k,X+1.9,Z+.9,'#ffc49a');this.rack(X+3.6,Z+.4,k,.9);p('speaker',.4,.35);p('pottedPlant',.4,1.1);
      const x0=X+.55,x1=X+3.55,z=Z+3.15;this.belt={x0,x1,z};this.B.box(3,.16,.42,'#4b5266',(x0+x1)/2,.08,z);this.B.box(3,.02,.33,'#20232e',(x0+x1)/2,.17,z);this.blockRect(x0,z-.22,x1,z+.22);
      this.lights=STAGES.map((_,i)=>{const x=x0+.45+i*.56;this.B.box(.04,.62,.04,'#e9e2d8',x,.31,z+.25);const m=new THREE.Mesh(new THREE.SphereGeometry(.075,16,12),new THREE.MeshBasicMaterial({color:'#4ade80'}));m.position.set(x,.67,z+.25);this.inner.add(m);return{x,m}});
      this.box=new THREE.Mesh(new THREE.BoxGeometry(.24,.2,.24),new THREE.MeshStandardMaterial({color:'#d9a066',roughness:.8}));this.box.castShadow=true;this.box.visible=false;this.inner.add(this.box);
    }
  }
  hire(k,room,model,name){
    const g=kit.chars[model],obj=SkeletonUtils.clone(g.scene),s=this.seats[k];obj.scale.setScalar(.82);obj.traverse(o=>{if(o.isMesh){o.castShadow=true;o.frustumCulled=false}});this.inner.add(obj);
    const mix=new THREE.AnimationMixer(obj),acts={};g.animations.forEach(c=>acts[c.name]=mix.clipAction(c));
    const box=new THREE.Mesh(new THREE.BoxGeometry(.24,.2,.24),new THREE.MeshStandardMaterial({color:'#d9a066',roughness:.8}));box.position.set(0,.42,.34);box.castShadow=true;box.visible=false;obj.add(box);
    const a={k,room,name,role:KINDS[k].role,obj,mix,acts,box,path:null,speed:1,sit:true,wait:2+Math.random()*9,busy:false,doing:'Trabajando en su mesa',say:'',sayT:0,past:[]};
    obj.position.set(s.x,SEAT,s.z);obj.rotation.y=Math.PI;a.up=1;a.bones={};obj.traverse(b=>{if(b.isBone)a.bones[b.name]=b});this.play(a,'sit',0);mix.update(Math.random()*2);return a;
  }
  // --- movimiento ---
  route(sx,sz,tx,tz){
    const {GW,GH,block}=this,id=(x,z)=>Math.min(GH-1,Math.max(0,Math.floor(z/C)))*GW+Math.min(GW-1,Math.max(0,Math.floor(x/C))),S=id(sx,sz),T=id(tx,tz),N=GW*GH,g=new Float32Array(N).fill(1e9),from=new Int32Array(N).fill(-1),done=new Uint8Array(N),ti=T%GW,tj=T/GW|0;
    const h=n=>{const a=Math.abs(n%GW-ti),b=Math.abs((n/GW|0)-tj);return Math.max(a,b)+.414*Math.min(a,b)};g[S]=0;const open=[[h(S),S]];
    while(open.length){let b=0;for(let i=1;i<open.length;i++)if(open[i][0]<open[b][0])b=i;const n=open.splice(b,1)[0][1];if(n===T)break;if(done[n])continue;done[n]=1;const i=n%GW,j=n/GW|0;
      for(let dj=-1;dj<=1;dj++)for(let di=-1;di<=1;di++){const a=i+di,c=j+dj,m=c*GW+a;if((!di&&!dj)||a<0||c<0||a>=GW||c>=GH||done[m]||(block[m]&&m!==T))continue;if(di&&dj&&(block[j*GW+a]||block[c*GW+i]))continue;const q=g[n]+(di&&dj?1.414:1);if(q<g[m]){g[m]=q;from[m]=n;open.push([q+h(m),m])}}}
    const out=[{x:tx,z:tz}];if(from[T]<0)return out;let c=from[T],pd=T-c;while(c!==S&&c>=0){const p=from[c],d=c-p;if(d!==pd)out.push({x:(c%GW+.5)*C,z:((c/GW|0)+.5)*C});pd=d;c=p}return out.reverse();
  }
  play(a,n,f=.22){const x=a.acts[n]||a.acts.idle;if(a.cur===x)return;x.reset().fadeIn(f).play();a.cur?.fadeOut(f);a.cur=x}
  tell(a,t,s=3.2){a.say=t;a.sayT=s}
  go(a,x,z,{run,face,then='idle',carry}={}){a.path=this.route(a.obj.position.x,a.obj.position.z,x,z);a.speed=run?2.5:1.15;a.sit=false;a.face=face;a.then=then;a.box.visible=!!carry;this.play(a,run?'sprint':'walk');a.done?.();return new Promise(r=>a.done=r)}
  seat(a,run){const s=this.seats[a.k];return this.go(a,s.x,s.z,{run,face:Math.PI,then:'sit'})}
  wait(s){return new Promise(r=>this.waits.push([kit.clock+s,r]))}
  free(room,n=0){const r=this.rooms.find(r=>r.k===room);for(let k=0;k<60;k++){const x=r.x+.8+Math.random()*2.4,z=r.z+1.7+Math.random()*1.7;if(!this.block[Math.floor(z/C)*this.GW+Math.floor(x/C)]&&!this.agents.some(a=>Math.hypot(a.obj.position.x-x,a.obj.position.z-z)<.5))return[x,z]}return[r.x+2,r.z+2]}
  A(...ks){for(const k of ks){const a=this.agents.find(a=>a.k===k);if(a)return a}return this.agents[0]}
  dev(){return rnd(this.agents.filter(a=>!['ci','sec','auth'].includes(a.k)))}
  async idle(a){ // vida de oficina
    a.busy=true;const r=Math.random(),mate=rnd(this.agents.filter(b=>b!==a&&b.sit));
    if(r<.5&&this.coffee.length){const c=this.coffee[0];a.doing='A por un café';await this.go(a,c.x,c.z,{face:c.face});if(a.script)return;this.play(a,'interact-right');await this.wait(2.4)}
    else if(mate){a.doing='Hablando con '+mate.name;const s=this.seats[mate.k];await this.go(a,s.x+.55,s.z+.25,{face:-Math.PI/2});if(a.script)return;this.tell(a,rnd(['¿Lo vemos juntos?','Te he dejado un comentario','¿Cómo lo llevas?','Tengo una idea']),2.4);await this.wait(2.6)}
    if(a.script)return;a.doing='Volviendo a su mesa';await this.seat(a);if(a.script)return;a.doing='Trabajando en su mesa';a.busy=false;a.wait=6+Math.random()*16;
  }
  take(...as){as.forEach(a=>{a.script=true;a.busy=true});return as}
  async home(...as){await Promise.all(as.map(a=>this.seat(a)));as.forEach(a=>{a.script=false;a.busy=false;a.doing='Trabajando en su mesa';a.wait=5+Math.random()*12})}
  note(a,t){a.doing=t;a.past.unshift(t);a.past.length=Math.min(3,a.past.length)}
  // --- pipeline ---
  async carry(d,label){const b=this.belt;this.note(d,'Llevando el cambio a CI');await this.go(d,b.x0+.12,b.z-.42,{carry:true,face:0});d.box.visible=false;this.play(d,'pick-up');this.box.visible=true;this.box.position.set(b.x0+.12,.28,b.z);this.box.material.color.set('#d9a066');this.parcel=null;await this.wait(.5)}
  async pipe(d,{failAt=-1,gate}={}){
    const ci=this.A('ci');this.stages=STAGES.map(()=>'');this.build++;this.note(ci,'Ejecutando el build #'+this.build);this.emit(this,'build',`Build #${this.build} en marcha`,'Comprobaciones en marcha');
    for(let i=0;i<STAGES.length;i++){if(i===4&&gate)await gate();this.stages[i]='run';this.parcel=this.lights[i].x;await this.wait(1.25);
      if(i===failAt){this.stages[i]='fail';this.broken=true;this.box.material.color.set('#ff5468');return false}this.stages[i]='ok'}
    this.parcel=this.belt.x1-.1;await this.wait(.6);this.box.visible=false;this.broken=false;
    const v=this.version.split('.');v[v.length-1]=+v[v.length-1]+1;this.version=v.join('.');return true;
  }
  async ship(d,ci){this.play(ci,'emote-yes');this.play(d,'emote-yes');this.tell(ci,'Todo en verde, desplegado');this.emit(this,'deploy',`Versión ${this.version} desplegada`,'Nueva versión publicada');await this.wait(2.2)}
  async run(kind){
    if(this.busy){this.next=this.next===kind?null:kind;return}this.busy=true;const S=this[('do_'+kind)];
    try{await S.call(this)}finally{this.busy=false;this.alarm=null;this.broken=false;this.down=false;this.box.visible=false;this.ask=null;this.stages=STAGES.map(()=>'ok')}
    const n=this.next;this.next=null;if(n)this.run(n);
  }
  // Una gate: el equipo se para hasta que decide el Director. Devuelve true si aprueba.
  gate(name,text,yes,no){return new Promise(r=>this.ask={name,text,yes,no,reply:v=>{this.ask=null;r(v)}})}
  async do_tiag(){
    const lead=this.A('ia','back','front'),sec=this.A('sec','auth','db'),ci=this.A('ci'),[d1,d2]=[...this.agents.filter(a=>![lead,sec,ci].includes(a))],crew=[d1,d2].filter(Boolean);
    const w=[...this.def.work].sort(()=>Math.random()-.5),two=crew[1]||crew[0];let asks=0;this.take(lead,sec,ci,...crew);
    this.note(lead,'Preparando el plan del hito');this.tell(lead,'Preparo un plan');this.emit(this,'tiag',`Hito nuevo: ${lead.name} prepara el plan`,'Planificación en marcha');await this.wait(2.6);
    let plan=`${lead.name} propone dos PRs en paralelo: «${w[0]}» para ${d1.name} y «${w[1]}» para ${two.name}. El primero es sensible y lo revisará ${sec.name}.`;
    for(;;){asks++;this.tell(lead,'¿Me lo apruebas?',4);if(await this.gate('Plan Gate',plan,'Aprobar el plan','Pedir otro plan'))break;
      this.emit(this,'tiag','El Director pide otro plan','Planificación en marcha');this.tell(lead,'Lo recorto');await this.wait(2.4);plan=`Plan recortado: lo mismo, con PRs más pequeños y un tope de gasto más bajo. ${sec.name} sigue revisando el PR sensible.`}
    this.emit(this,'tiag','Plan aprobado, el equipo empieza','Equipo trabajando');const s1=this.seats[d1.k];this.note(lead,'Repartiendo el trabajo');await this.go(lead,s1.x+.55,s1.z+.25,{face:-Math.PI/2});this.tell(lead,'Todo tuyo');await this.wait(1.4);
    crew.forEach((d,i)=>this.note(d,`Programando «${w[i]}»`));await Promise.all([this.seat(lead),this.wait(3).then(()=>this.tell(two,'Mi rama está lista'))]);this.note(lead,'Esperando al equipo');
    this.note(sec,'Revisando el PR sensible');await this.go(sec,s1.x+.55,s1.z+.25,{face:-Math.PI/2});this.tell(sec,'Falta validar una entrada');this.emit(this,'sec',`${sec.name} encuentra un fallo medio en el PR de ${d1.name}`,null);await this.wait(2.4);this.tell(d1,'Corregido y con test');this.emit(this,'sec',`${d1.name} lo corrige, segunda revisión limpia`,null);await this.wait(2);this.tell(sec,'Limpio');await this.wait(.8);
    this.seat(sec);await this.carry(d1);
    await this.pipe(d1,{gate:async()=>{let t='CI en verde y un fallo corregido antes de llegar aquí. No se despliega nada hasta que lo decidas tú.';
      for(;;){asks++;this.tell(ci,'Listo para fusionar',4);if(await this.gate('Merge Gate',t,'Fusionar','Devolver al equipo'))break;
        this.emit(this,'tiag','El Director devuelve el PR','Cambio en revisión');this.note(d1,'Aplicando tus comentarios');this.tell(d1,'Lo cambio');await this.wait(2.6);t='Cambios aplicados y CI otra vez en verde.'}
      this.emit(this,'pr','PRs fusionados por el Director','Cambio aceptado')}});
    await this.ship(d1,ci);this.tell(lead,'Hito cerrado');this.emit(this,'tiag',`Hito cerrado: solo te hemos parado ${asks} veces`,'Hito terminado');await this.wait(1.6);await this.home(lead,sec,ci,...crew)}
  async do_push(){const [d,ci]=this.take(this.dev(),this.A('ci')),w=rnd(this.def.work);this.tell(d,'Lo subo');this.emit(this,'push',`${d.name} sube «${w}» a una rama`,`${d.role}: cambio nuevo`);
    await this.carry(d);await this.pipe(d);await this.ship(d,ci);await this.home(d,ci)}
  async do_pr(){const d=this.dev(),r=rnd(this.agents.filter(a=>a!==d&&a.k!=='ci')),ci=this.A('ci');this.take(d,r,ci);const w=rnd(this.def.work),n=this.build+7,s=this.seats[r.k];
    this.emit(this,'pr',`${d.name} abre el PR #${n}: ${w}`,'Cambio en revisión');this.note(d,'Pidiendo revisión a '+r.name);await this.go(d,s.x+.55,s.z+.25,{face:-Math.PI/2});this.tell(d,'¿Me lo revisas?');await this.wait(2);
    this.note(r,'Revisando el PR #'+n);this.tell(r,'Falta un caso límite');this.emit(this,'pr',`${r.name} pide un cambio en el PR #${n}`,'Revisión con comentarios');await this.wait(2.4);this.tell(d,'Corregido');await this.wait(1.6);this.tell(r,'Aprobado');this.emit(this,'pr',`PR #${n} aprobado y fusionado`,'Cambio aceptado');await this.wait(1.2);
    await this.carry(d);await this.pipe(d);await this.ship(d,ci);await this.home(d,r,ci)}
  async do_fail(){const [d,ci]=this.take(this.dev(),this.A('ci')),w=rnd(this.def.work);this.emit(this,'push',`${d.name} sube «${w}» a una rama`,`${d.role}: cambio nuevo`);await this.carry(d);await this.home(d);this.take(d);
    await this.pipe(d,{failAt:1});this.play(ci,'emote-no');this.tell(ci,'Tests en rojo, no pasa');this.emit(this,'fail',`Build #${this.build}: 2 tests en rojo, despliegue bloqueado`,'Comprobaciones en curso');
    this.note(d,'Arreglando los tests');this.tell(d,'Voy');await this.go(d,this.lights[1].x,this.belt.z-.42,{run:true,face:0});this.play(d,'interact-right');await this.wait(2.6);this.tell(d,'Era el caso vacío');this.emit(this,'push',`${d.name} corrige el test y vuelve a lanzar`,'Corrección en camino');await this.wait(1.6);
    this.broken=false;this.box.material.color.set('#d9a066');await this.pipe(d);await this.ship(d,ci);await this.home(d,ci)}
  async do_cve(){const s=this.A('sec','auth','back'),d=this.A('back','front','db'),ci=this.A('ci');this.take(s,d,ci);this.alarm='sec';this.tell(s,'Dependencia vulnerable',4);this.note(s,'Analizando la vulnerabilidad');this.emit(this,'sec','Alerta crítica: una dependencia tiene una vulnerabilidad conocida',null);
    const p=this.seats[s.k];await Promise.all([this.go(d,p.x+.6,p.z+.3,{run:true,face:-Math.PI/2}),this.wait(1)]);this.tell(d,'¿Nos afecta?');await this.wait(2.2);this.tell(s,'Sí, hay versión parcheada');await this.wait(2.4);
    this.emit(this,'sec',`${d.name} sube la versión parcheada`,null);this.alarm=null;await this.carry(d);await this.pipe(d);this.emit(this,'sec','Alerta cerrada: 0 vulnerabilidades críticas',null);await this.ship(d,ci);await this.home(s,d,ci)}
  async do_secret(){const d=this.dev(),s=this.A('auth','sec','ci'),ci=this.A('ci');this.take(d,s,ci);this.emit(this,'push',`${d.name} intenta subir un cambio`,'Actividad en el repo');await this.carry(d);
    this.alarm='secret';this.box.material.color.set('#ff5468');this.play(ci,'emote-no');this.tell(ci,'Lleva una clave dentro');this.emit(this,'sec','Push bloqueado: contiene una clave de API',null);await this.wait(2);
    this.note(s,'Rotando la clave filtrada');this.tell(s,'La doy por perdida y la cambio');await this.go(s,this.belt.x0+.75,this.belt.z-.45,{run:true,face:0});await this.wait(2.2);this.box.visible=false;this.emit(this,'sec',`${s.name} revoca la clave y crea otra`,null);this.alarm=null;await this.home(d,s,ci)}
  async do_down(){const a=this.A('back','red','ci'),ci=this.A('ci');this.take(a);if(ci!==a)this.take(ci);this.down=true;this.tell(ci,'El servicio no responde');this.emit(this,'fail','Servicio caído: la comprobación de salud falla','Mantenimiento');await this.wait(1.2);
    this.note(a,'Reiniciando el servicio');const r=this.leds.find(l=>l.room===a.k)||this.leds[0];await this.go(a,r.x+.1,r.z+.55,{run:true,face:Math.PI});this.play(a,'interact-right');this.tell(a,'Reinicio y miro los logs');await this.wait(3.4);this.down=false;this.tell(a,'Arriba otra vez');this.emit(this,'deploy',`${a.name} recupera el servicio en 4 minutos`,'Servicio en marcha');this.play(a,'emote-yes');await this.wait(2);await this.home(...new Set([a,ci]))}
  // --- estado visible y bucle ---
  state(safe){if(this.ask)return['run',safe?'Esperando una aprobación':this.ask.name+': decides tú'];if(this.alarm&&!safe)return['bad',this.alarm==='secret'?'Clave filtrada, push bloqueado':'Alerta de seguridad'];if(this.broken&&!safe)return['bad','Tests en rojo'];if(this.down&&!safe)return['bad','Servicio caído'];if(this.stages.some(s=>s!=='ok'))return['run',safe?'Comprobaciones en marcha':'Build #'+this.build+' en marcha'];return['ok','En verde, versión '+this.version]}
  update(dt,safe,live){
    const t=kit.clock,due=this.waits.filter(w=>w[0]<=t);if(due.length){this.waits=this.waits.filter(w=>w[0]>t);due.forEach(w=>w[1]())}
    for(const a of this.agents){
      if(a.sayT>0&&(a.sayT-=dt)<=0)a.say='';
      if(a.path){const o=a.obj.position;let v=a.speed*dt;while(a.path.length&&v>0){const p=a.path[0],dx=p.x-o.x,dz=p.z-o.z,l=Math.hypot(dx,dz);if(l>.001){const y=Math.atan2(dx,dz),k=((y-a.obj.rotation.y+Math.PI*3)%(Math.PI*2)+Math.PI*2)%(Math.PI*2)-Math.PI;a.obj.rotation.y+=k*Math.min(1,dt*13)}if(l<=v){o.x=p.x;o.z=p.z;a.path.shift();v-=l}else{o.x+=dx/l*v;o.z+=dz/l*v;v=0}}
        if(!a.path.length){a.path=null;if(a.face!=null)a.obj.rotation.y=a.face;a.sit=a.then==='sit';this.play(a,a.sit?'sit':'idle');const f=a.done;a.done=null;f?.()}}
      else if(!a.busy&&live&&(a.wait-=dt)<0)this.idle(a);
      // La animación "sit" es para sentarse en el suelo: aquí sube al asiento, baja las piernas y teclea.
      a.up+=((a.sit?1:0)-a.up)*Math.min(1,dt*9);a.obj.position.y=SEAT*a.up;
      if(this.group.visible){a.mix.update(dt);if(a.up>.02){const b=a.bones,u=a.up,ty=a.k&&!a.say?Math.sin(t*11+a.obj.id):0,to=(n,x,y,z)=>{const r=b[n]?.rotation;if(r)r.set(r.x+(x-r.x)*u,r.y+(y-r.y)*u,r.z+(z-r.z)*u)};
        to('leg-left',-.95,0,0);to('leg-right',-.95,0,0);to('arm-left',0,-1.12,-.3+ty*.08);to('arm-right',0,1.12,.3+ty*.08)}}
    }
    if(this.box.visible&&this.parcel!=null)this.box.position.x+=(this.parcel-this.box.position.x)*Math.min(1,dt*3);
    this.lights.forEach((l,i)=>{const s=this.stages[i];l.m.material.color.set(s==='ok'?'#4ade80':s==='run'?(t*3%1<.5?'#ffc53d':'#7a6020'):s==='fail'&&!safe?'#ff3650':'#56505f')});
    const [st]=this.state(safe),pulse=(Math.sin(t*7)+1)/2;this.strip.material.color.set(st==='ok'?'#4ade80':st==='run'?'#ffc53d':'#ff3650');if(st==='bad')this.strip.material.color.multiplyScalar(.55+.45*pulse);
    const alarm=this.alarm&&!safe,red=k=>(alarm&&(k==='sec'||(this.alarm==='secret'&&k==='ci')))||(this.broken&&!safe&&k==='ci')||(this.down&&!safe&&(k==='back'||k==='red'));
    for(const r of this.rooms){const on=red(r.k);r.mat.emissive.set(on?'#c2001f':'#000');r.mat.emissiveIntensity=on?.15+.5*pulse:0}
    for(const s of this.screens)s.m.color.copy(red(s.room)?LED.r:s.base).multiplyScalar(.88+.12*Math.sin(t*2.4+s.base.r*9));
    if(this.lamp)this.lamp.material.emissiveIntensity=alarm?1+3*pulse:0;
    if((this.lt||0)<t){this.lt=t+.18;this.leds.forEach((l,i)=>{const r=Math.random();if(r<.3)this.led.setColorAt(i,red(l.room)?(r<.2?LED.r:LED.o):r<.03?LED.a:r<.07?LED.o:LED.g)});if(this.leds.length)this.led.instanceColor.needsUpdate=true}
  }
  // Oculta las paredes que quedan entre la cámara y la sala.
  cull(yaw){for(const w of this.walls)w.m.visible=(w.nx*Math.sin(yaw)+w.nz*Math.cos(yaw))<.05}
}
