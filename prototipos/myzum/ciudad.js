// La ciudad: un distrito de negocios entre muelles. Cada torre es un proyecto y guarda su oficina en la planta F.
import * as THREE from 'three';
import {Builder, slab} from './oficina.js';

export const F = 14, WATER = -1.5, FLOOR = 1.6;             // cota de la oficina, del agua y alto de planta
export const CITY = {sky:'#2c2766', center:[1,12,-1]};
const C3 = (c,k=1) => new THREE.Color(c).multiplyScalar(k), hex = (c,k=1) => '#'+C3(c,k).getHexString();
let seed = 11; const R = () => (seed = (seed*16807)%2147483647)/2147483647, pick = a => a[R()*a.length|0];

// ---------- texturas de fachada: 8 módulos x 16 plantas ----------
function facade(style){
  const W=256,H=512,mk=()=>{const c=document.createElement('canvas');c.width=W;c.height=H;return c},a=mk(),b=mk(),x=a.getContext('2d'),e=b.getContext('2d');
  x.fillStyle='#6f7f9c';x.fillRect(0,0,W,H);e.fillStyle='#000';e.fillRect(0,0,W,H);
  for(let f=0;f<16;f++){const busy=R();for(let m=0;m<8;m++){const X=m*32,Y=f*32,s=style==='fins'?[X+7,Y+1,18,30]:style==='bands'?[X,Y+9,32,20]:[X+3,Y+5,26,23],g=.55+R()*.2;
    x.fillStyle=`rgb(${190*g|0},${214*g|0},${245*g|0})`;x.fillRect(...s);
    if(R()<.2+busy*.45){const w=R();e.fillStyle=w<.75?`rgba(255,${190+R()*40|0},${110+R()*50|0},${.45+R()*.55})`:`rgba(190,220,255,${.35+R()*.4})`;e.fillRect(s[0],s[1],s[2],s[3])}}}
  if(style==='fins'){x.fillStyle='#e8ecf6';for(let m=0;m<8;m++)x.fillRect(m*32,0,4,H)}
  if(style==='bands'){x.fillStyle='#dfe4f0';for(let f=0;f<16;f++)x.fillRect(0,f*32,W,7)}
  return [a,b].map(c=>{const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=8;return t});
}
// ---------- plantas ----------
const rect=(w,d,c=0)=>c?[[w/2,-d/2+c],[w/2,d/2-c],[w/2-c,d/2],[-w/2+c,d/2],[-w/2,d/2-c],[-w/2,-d/2+c],[-w/2+c,-d/2],[w/2-c,-d/2]]:[[w/2,-d/2],[w/2,d/2],[-w/2,d/2],[-w/2,-d/2]];
const round=(w,d,r,n=8)=>{const o=[];[[1,-1,-90],[1,1,0],[-1,1,90],[-1,-1,180]].forEach(([sx,sz,a0])=>{for(let i=0;i<=n;i++){const a=(a0+i/n*90)*Math.PI/180;o.push([sx*(w/2-r)+Math.cos(a)*r,sz*(d/2-r)+Math.sin(a)*r])}});return o};
function flat(pts,y){const s=new THREE.Shape(pts.map(([x,z])=>new THREE.Vector2(x,-z)));const g=new THREE.ShapeGeometry(s);g.rotateX(-Math.PI/2);g.translate(0,y,0);return g}
function shaft(sections){ // prismas con uv en metros de fachada
  const p=[],n=[],u=[];
  for(const {pts,y0,y1} of sections){let run=0;for(let i=0;i<pts.length;i++){const [ax,az]=pts[i],[bx,bz]=pts[(i+1)%pts.length],l=Math.hypot(bx-ax,bz-az),nx=(bz-az)/l,nz=-(bx-ax)/l,u0=run/(8*1.25),u1=(run+l)/(8*1.25),v0=y0/(16*FLOOR),v1=y1/(16*FLOOR);run+=l;
    for(const [x,y,z,uu,vv] of [[ax,y0,az,u0,v0],[ax,y1,az,u0,v1],[bx,y1,bz,u1,v1],[ax,y0,az,u0,v0],[bx,y1,bz,u1,v1],[bx,y0,bz,u1,v0]]){p.push(x,y,z);n.push(nx,0,nz);u.push(uu,vv)}}}
  const g=new THREE.BufferGeometry();[['position',p,3],['normal',n,3],['uv',u,2]].forEach(([k,a,s])=>g.setAttribute(k,new THREE.Float32BufferAttribute(a,s)));return g;
}
function sign(name,color){const c=document.createElement('canvas');c.width=512;c.height=112;const x=c.getContext('2d');x.font='800 84px Outfit, system-ui, sans-serif';x.textAlign='center';x.textBaseline='middle';const w=x.measureText(name).width;x.fillStyle=color;x.fillText(name,256,60,490);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;return t}

// ---------- torres ----------
// Cada diseño recibe el hueco de la oficina (w,d) y devuelve secciones de fachada y una corona.
const TOWERS={
  aguja(w,d,p,B){const a=rect(w+3,d+4,1.6),b=rect(w+.6,d+1.6,1.6),y1=33,y2=45;
    const cone=new THREE.ConeGeometry(1,1,4,1);cone.rotateY(Math.PI/4);B.box(w-.4,1.1,d+.4,'#e9e2ff',0,.55,0);cone.scale((w-1.2)*.71,7.4,(d-.4)*.71);B.geo(cone,hex(p.acc,.92),0,4.8,0);B.box(.25,4,.25,'#f4f1ff',0,10,0);
    return{sec:[{pts:a,y0:0,y1},{pts:b,y0:y1,y1:y2}],style:'grid',tint:'#c9c2f2',sw:w-1.5,sd:d}},
  proa(w,d,p,B){const a=round(w+4,d+3,4.4),H=31;B.box(w-3,1.3,d-3,'#f3e4da',0,.65,0);for(let i=-3;i<=3;i++)B.box(.35,.9,d-1,hex(p.acc),i*1.5,1.75,0);B.geo(new THREE.CylinderGeometry(1.5,1.5,.3,20),'#f7efe8',0,2.4,0);
    return{sec:[{pts:a,y0:0,y1:H}],style:'bands',tint:'#f0b49c',sw:w-3,sd:d-3.5}},
  pina(w,d,p,B){const a=rect(w+3,d+3,3.1),H=23;for(let r=0;r<3;r++)for(let i=0;i<8;i++){const t=(i+r*.5)/8*Math.PI*2,l=new THREE.ConeGeometry(.75-.12*r,4.2+r*1.2,4);l.translate(0,2,0);l.rotateZ(-.62+.24*r);l.rotateY(t);B.geo(l,r%2?'#3f9d55':'#57b868',Math.cos(t)*(2.1-.7*r),.2,-Math.sin(t)*(2.1-.7*r))}
    return{sec:[{pts:a,y0:0,y1:H}],style:'grid',tint:'#ffd978',sw:w-3.4,sd:d-3.4}},
  terrazas(w,d,p,B){const a=rect(w+4.4,d+4.4,.8),b=rect(w+2,d+2,.8),y1=19,H=29;const ball=(x,y,z,s,c)=>{const g=new THREE.IcosahedronGeometry(s,0);B.geo(g,c,x,y,z)};for(let i=0;i<14;i++)ball((R()-.5)*(w-.5),.7,(R()-.5)*(d-.5),.6+R()*.55,pick(['#5fbf6d','#3f9d55','#8ad07a']));B.box(w-.6,.4,d-.6,'#7b5b43',0,.2,0);
    return{sec:[{pts:a,y0:0,y1},{pts:b,y0:y1,y1:H}],style:'bands',tint:'#a9dcb8',sw:w-1.5,sd:d-1.5,green:[y1,w+3.2,d+3.2]}},
  vela(w,d,p,B){const a=rect(w+2.4,d+2.4),H=33,W=w+2.4,D=d+2.4,g=new THREE.BufferGeometry(),h=9,v=[[-W/2,0,-D/2],[W/2,0,-D/2],[W/2,0,D/2],[-W/2,0,D/2],[-W/2,h,-D/2],[-W/2,h,D/2]],f=[[3,2,5],[1,0,4],[4,5,2],[4,2,1],[0,3,5],[0,5,4]],q=[];f.forEach(t=>t.forEach(i=>q.push(...v[i])));g.setAttribute('position',new THREE.Float32BufferAttribute(q,3));g.computeVertexNormals();B.geo(g,hex(p.acc),0,0,0);
    return{sec:[{pts:a,y0:0,y1:H}],style:'fins',tint:'#f0a3b8',sw:w-1,sd:d-1}},
  nodo(w,d,p,B){const a=rect(w+2.6,d+2.6,.5),H=26;B.box(w-1,1.6,d-2,'#c9d6ee',0,.8,0);[-3.6,-1.2,1.2,3.6].forEach(x=>B.geo(new THREE.CylinderGeometry(.8,.8,.5,16),'#8ea3c7',x,1.85,-1));B.box(.22,9,.22,'#f3f6ff',-w/2+1.2,4.5,d/2-1.2);[3,5,7].forEach(y=>B.box(1.6,.12,.12,'#f3f6ff',-w/2+1.2,y,d/2-1.2));const dish=new THREE.SphereGeometry(1.5,16,8,0,Math.PI*2,0,1.1);dish.rotateX(Math.PI*.8);B.geo(dish,'#ffffff',w/2-1.8,3.6,d/2-1.6);
    return{sec:[{pts:a,y0:0,y1:H}],style:'fins',tint:'#9fc0f5',sw:w-2,sd:d-2}},
};
export const PLOTS={aguja:[0,0],proa:[-26,0],nodo:[27,0],terrazas:[-7,-36],vela:[25,-35],pina:[25,34]};

export class City{
  constructor(renderer,offices){
    this.group=new THREE.Group();this.mirror=new THREE.Group();this.mirror.scale.y=-1;this.mirror.position.y=2*WATER;this.group.add(this.mirror);
    this.env=this.sky(renderer);const tex={};['grid','bands','fins'].forEach(s=>tex[s]=facade(s));
    this.solid=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.8,flatShading:true});
    this.towers=offices.map(o=>this.tower(o,tex));this.ground();this.life();
  }
  sky(r){const s=new THREE.Scene(),g=new THREE.SphereGeometry(10,24,16),c=[],p=g.attributes.position,a=new THREE.Color('#ffb48a'),b=new THREE.Color('#5a62c8'),d=new THREE.Color('#1c1a4a'),q=new THREE.Color();
    for(let i=0;i<p.count;i++){const y=p.getY(i)/10;q.copy(y>0?a:d);if(y>0)q.lerp(b,Math.min(1,y*2.4));else q.lerp(a,Math.max(0,1+y*5));c.push(q.r,q.g,q.b)}g.setAttribute('color',new THREE.Float32BufferAttribute(c,3));
    s.add(new THREE.Mesh(g,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.BackSide})));const m=new THREE.PMREMGenerator(r),t=m.fromScene(s,.04).texture;m.dispose();return t}
  tower(o,tex){
    const p=o.def,B=new Builder('#fff'),design=TOWERS[p.tower](o.w,o.d,p,B),[x,z]=PLOTS[p.tower],H=design.sec.at(-1).y1,[map,emissiveMap]=tex[design.style];
    const top=new THREE.Plane(new THREE.Vector3(0,-1,0),H),low=new THREE.Plane(new THREE.Vector3(0,1,0),H-2*WATER);
    const mat=new THREE.MeshStandardMaterial({map,emissiveMap,emissive:'#fff',emissiveIntensity:.95,color:design.tint,roughness:.24,metalness:.32,envMap:this.env,envMapIntensity:.95,clippingPlanes:[top,low],clipShadows:true});
    const g=new THREE.Group();g.position.set(x,0,z);const body=new THREE.Mesh(shaft(design.sec),mat);body.castShadow=body.receiveShadow=true;g.add(body);
    // vestíbulo y terraza de la planta de la oficina
    const base=new Builder('#fff'),pts=design.sec[0].pts,out=k=>pts.map(([a,b])=>[a*k,b*k]);
    const lobby=new THREE.Mesh(shaft([{pts:out(1.012),y0:0,y1:2.4}]),new THREE.MeshBasicMaterial({color:hex('#ffd9a0',.92)}));g.add(lobby);
    const canopy=new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape(out(1.07).map(([a,b])=>new THREE.Vector2(a,-b))),{depth:.3,bevelEnabled:false}).rotateX(-Math.PI/2),new THREE.MeshStandardMaterial({color:hex(p.sky,.9),roughness:.6}));canopy.position.y=2.4;canopy.castShadow=true;g.add(canopy);
    const deck=new THREE.Mesh(flat(pts,F-.36),new THREE.MeshStandardMaterial({color:'#d9d3e6',roughness:.9}));deck.receiveShadow=true;deck.visible=false;g.add(deck);
    // tapa que baja con el corte y corona que viaja sobre ella
    const crown=new THREE.Group(),lidMat=new THREE.MeshStandardMaterial({color:'#8a86a8',roughness:.9});
    const lids=design.sec.map(s=>{const m=new THREE.Mesh(flat(s.pts,0),lidMat);m.receiveShadow=true;crown.add(m);return{m,y0:s.y0,y1:s.y1}});
    design.sec.slice(0,-1).forEach(s=>{const m=new THREE.Mesh(flat(s.pts,s.y1),lidMat.clone());m.material.clippingPlanes=[top,low];m.receiveShadow=true;g.add(m)});
    if(design.green){const [y,w,d]=design.green,G=new Builder('#fff');for(let i=0;i<46;i++){const side=i%4,t=(R()-.5),s=.45+R()*.4;G.geo(new THREE.IcosahedronGeometry(s,0),pick(['#5fbf6d','#3f9d55','#8ad07a']),side<2?t*w:(side===2?1:-1)*w/2,y+.35,side<2?(side?1:-1)*d/2:t*d)}
      const m=G.mesh(this.solid.clone());m.material.clippingPlanes=[top,low];g.add(m)}
    const hat=B.mesh(this.solid);crown.add(hat);
    const strip=new THREE.Mesh(shaft([{pts:design.sec.at(-1).pts.map(([a,b])=>[a*1.015,b*1.015]),y0:-.5,y1:0}]),new THREE.MeshBasicMaterial({color:'#4ade80'}));crown.add(strip);
    const st=sign(p.name,'#ffffff'),sm=new THREE.MeshBasicMaterial({map:st,transparent:true,depthWrite:false}),last=design.sec.at(-1).pts,bx=Math.max(...last.map(q=>q[0]))+.12,bz=Math.max(...last.map(q=>q[1]))+.12;
    [[0,bz,0,design.sw],[0,-bz,Math.PI,design.sw],[bx,0,Math.PI/2,design.sd],[-bx,0,-Math.PI/2,design.sd]].forEach(([sx,sz,r,w])=>{const m=new THREE.Mesh(new THREE.PlaneGeometry(w,w*.219),sm);m.position.set(sx,-.9-w*.11,sz);m.rotation.y=r;crown.add(m)});
    crown.position.y=H;g.add(crown);this.group.add(g);
    const copy=g.clone();copy.traverse(m=>{m.castShadow=m.receiveShadow=false});this.mirror.add(copy);
    return{o,x,z,H,cut:H,g,crown,lids,deck,strip,mat,planes:[top,low],mirrorCrown:copy.children[g.children.indexOf(crown)],box:new THREE.Box3(new THREE.Vector3(x+Math.min(...pts.map(q=>q[0])),0,z+Math.min(...pts.map(q=>q[1]))),new THREE.Vector3(x+Math.max(...pts.map(q=>q[0])),H,z+Math.max(...pts.map(q=>q[1])))),tip:new THREE.Box3().setFromObject(hat).max.y};
  }
  ground(){
    const G=this.group,stone=new THREE.MeshStandardMaterial({color:'#6b6590',roughness:.95}),edge=new THREE.MeshStandardMaterial({color:'#a49cc4',roughness:.9});
    this.isles=[[0,0,86,27],[4,-36,78,21],[7,34,72,19],[-68,-8,30,60],[74,-6,30,66],[-8,-78,150,36],[-52,40,34,20]];
    this.isles.forEach(([x,z,w,d])=>{const e=new THREE.Mesh(slab(w,d,2.2,3),edge);e.position.set(x,-.14,z);e.receiveShadow=true;G.add(e);const s=new THREE.Mesh(slab(w-1.4,d-1.4,1.8,.6),stone);s.position.set(x,0,z);s.receiveShadow=true;G.add(s)});
    const water=new THREE.Mesh(new THREE.PlaneGeometry(700,700),new THREE.MeshStandardMaterial({color:'#263a86',roughness:.24,metalness:.3,envMap:this.env,envMapIntensity:.42,transparent:true,opacity:.7,normalMap:this.ripple(),normalScale:new THREE.Vector2(.1,.1)}));
    water.rotation.x=-Math.PI/2;water.position.y=WATER;water.receiveShadow=true;water.renderOrder=2;G.add(water);this.water=water;
    const bed=new THREE.Mesh(new THREE.PlaneGeometry(700,700),new THREE.MeshBasicMaterial({color:'#17173f'}));bed.rotation.x=-Math.PI/2;bed.position.y=-62;G.add(bed);
    const B=new Builder('#fff'),busy=(x,z,m=2)=>this.towers.some(t=>x>t.box.min.x-m&&x<t.box.max.x+m&&z>t.box.min.z-m&&z<t.box.max.z+m)||Math.abs(x-13)<2.6;
    // plaza, césped y paseos
    const disc=(x,z,r,c,y=.02)=>B.geo(new THREE.CylinderGeometry(r,r,.06,28),c,x,y,z);disc(-13,7.5,4,'#8d86b3');disc(-13,7.5,2.6,'#5b9c74',.06);disc(-13,7.5,.9,'#cfd8ff',.12);
    B.box(24,.08,10,'#4f9268',-8,.03,34);B.box(24,.1,1.1,'#a79fc9',-8,.05,34);B.box(1.1,.1,10,'#a79fc9',-8,.05,34);disc(-8,34,2.4,'#a79fc9',.06);
    // puentes
    const bridge=(x,z0,z1)=>{const l=Math.abs(z1-z0),z=(z0+z1)/2;B.box(2.6,.25,l+2,'#d9d2ec',x,.35,z);for(const s of [-1,1]){B.box(.12,.7,l+2,'#f3efff',x+s*1.25,.8,z)}B.box(.3,7,.3,'#ffffff',x+1.5,3.6,z);for(let i=-3;i<=3;i++){if(!i)continue;const c=new THREE.CylinderGeometry(.04,.04,Math.hypot(6.4,i*l/7),4);c.rotateX(Math.atan2(i*l/7,-6.4));B.geo(c,'#ffffff',x+1.45,3.7,z+i*l/14)}};
    bridge(-16,-26,-13.2);bridge(-2,13.2,25);bridge(33,13.2,25);bridge(-34,-26,-13.2);
    // viaducto del tren ligero y estación
    for(let z=-174;z<=162;z+=8){const wet=!this.isles.some(([x,q,w,d])=>Math.abs(13-x)<w/2&&Math.abs(z-q)<d/2);B.box(1.1,wet?6.2:4.4,1.1,'#b9b1d6',13,wet?1.2:2.2,z)}B.box(3.4,.45,344,'#cfc8e6',13,4.5,-6);for(const s of [-1,1])B.box(.12,.5,344,'#eeeaff',13+s*1.65,4.95,-8);
    B.box(7.4,.3,13,'#e8e3f7',13,4.45,1);for(let i=0;i<7;i++){const a=new THREE.TorusGeometry(3.5,.13,6,18,Math.PI);B.geo(a,'#ffffff',13,5.1,-4.6+i*1.9)}
    // grúas de puerto
    const crane=(x,z,s)=>{for(const [a,b] of [[-1,-1],[1,-1],[-1,1],[1,1]])B.box(.3,5,.3,'#e8795a',x+a*1.1,2.5,z+b*1.1);B.box(2.9,.4,2.9,'#e8795a',x,5,z);B.box(1.8,1.8,2,'#f6d9c7',x,6.1,z);const j=new THREE.BoxGeometry(.35,10,.35);j.translate(0,5,0);j.rotateX(s*.85);B.geo(j,'#e8795a',x,6.4,z);B.box(.06,4.2,.06,'#ffffff',x,10.6,z+s*7.3)};
    crane(-38,10.5,1);crane(-38,-10.5,-1);crane(38,28.5,-1);
    // árboles y farolas
    const lamps=[];this.isles.slice(0,3).forEach(([x,z,w,d])=>{for(let i=0;i<w;i+=3.4)for(const s of [-1,1]){const px=x-w/2+2+i,pz=z+s*(d/2-1.7);if(px>x+w/2-2||busy(px,pz,.6))continue;if((i/3.4|0)%2){B.box(.1,1.7,.1,'#e6e0f6',px,.85,pz);lamps.push([px,1.8,pz])}else{B.box(.18,.9,.18,'#6b4a3a',px,.45,pz);B.geo(new THREE.IcosahedronGeometry(.75+R()*.35,0),pick(['#4fa268','#3c8a59','#6cbb74']),px,1.5,pz)}}});
    for(let i=0;i<34;i++){const px=-19+R()*22,pz=29.6+R()*8.8;if(Math.abs(pz-34)<1||Math.abs(px+8)<1.2)continue;B.box(.18,.9,.18,'#6b4a3a',px,.45,pz);B.geo(new THREE.IcosahedronGeometry(.7+R()*.6,0),pick(['#4fa268','#3c8a59','#6cbb74']),px,1.5,pz)}
    G.add(B.mesh(this.solid));
    this.lamp=new THREE.InstancedMesh(new THREE.SphereGeometry(.17,8,6),new THREE.MeshBasicMaterial({color:'#ffe2a8'}),lamps.length);const M=new THREE.Matrix4();lamps.forEach((l,i)=>this.lamp.setMatrixAt(i,M.makeTranslation(...l)));G.add(this.lamp);
    // el resto del distrito, sin nombre
    const mats=['grid','bands','fins'].map(s=>{const [map,emissiveMap]=facade(s);return{s:[],m:new THREE.MeshStandardMaterial({map,emissiveMap,emissive:'#fff',emissiveIntensity:.5,color:'#8f8cc4',roughness:.35,metalness:.4,envMap:this.env,envMapIntensity:.6})}}),roofs=new Builder('#fff');
    const block=(x,z,w,d,h)=>{const q=mats[R()*3|0];q.s.push({pts:rect(w,d,R()<.4?1:0).map(([a,b])=>[a+x,b+z]),y0:0,y1:h});roofs.box(w-.1,.3,d-.1,'#6d699a',x,h+.1,z);roofs.box(w*.4,1,d*.4,'#7f7bb0',x,h+.6,z)};
    for(let z=-32;z<=16;z+=11.5)for(const x of [-75,-62])block(x+R()*2,z,8+R()*2,8+R()*1.5,3+R()*R()*9);for(let z=-32;z<=22;z+=11.5)for(const x of [68,81])block(x+R()*2,z,8+R()*2,8+R()*1.5,3+R()*R()*9);
    for(let x=-76;x<=60;x+=12)for(const z of [-71,-86])if(Math.abs(x-13)>7)block(x,z,8.5+R()*2,8.5+R()*2,10+R()*(z<-80?26:15));block(-60,40,9,9,7);block(-46,40,10,9,5);block(-32,33,0.01,0.01,.01);
    for(const {s,m} of mats){if(!s.length)continue;const k=new THREE.Mesh(shaft(s),m);k.castShadow=k.receiveShadow=true;G.add(k);const c=k.clone();c.castShadow=c.receiveShadow=false;this.mirror.add(c)}G.add(roofs.mesh(this.solid));
  }
  ripple(){const n=128,c=document.createElement('canvas');c.width=c.height=n;const x=c.getContext('2d'),d=x.createImageData(n,n),T=Math.PI*2/n,h=(i,j)=>Math.sin(T*(3*i+2*j))+.7*Math.sin(T*(-2*i+5*j)+1)+.5*Math.sin(T*(7*i+j)+2)+.4*Math.sin(T*(-4*i-9*j)+4);
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){const k=(j*n+i)*4,a=(h(i+1,j)-h(i-1,j))*.9,b=(h(i,j+1)-h(i,j-1))*.9;d.data[k]=128-a*127;d.data[k+1]=128-b*127;d.data[k+2]=235;d.data[k+3]=255}x.putImageData(d,0,0);const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(34,34);return t}
  life(){ // tren, barcos y gente
    const T=new Builder('#fff');for(let i=0;i<3;i++){T.box(2,1.7,5.6,'#f4f1ff',0,.95,i*6);T.box(2.04,.3,5.6,'#ff5f4a',0,.42,i*6);T.box(2.06,.62,4.9,'#2a2f5c',0,1.2,i*6)}this.train=T.mesh(this.solid);this.group.add(this.train);
    this.boats=[['#ff8a5c',[-41,-19.3],[41,-19.3],.9],['#ffffff',[42,19],[-40,19],.65],['#ffd24a',[-46.5,-40],[-46.5,24],.8]].map(([c,a,b,v],i)=>{const g=new Builder('#fff'),hull=new THREE.CylinderGeometry(1,.7,.7,4);hull.rotateY(Math.PI/4);hull.scale(1.1,1,2.6);g.geo(hull,c,0,.2,0);g.box(1.1,.75,1.7,'#fbf7ff',0,.85,-.4);const m=g.mesh(this.solid);this.group.add(m);return{m,a,b,v,t:i*.37}});
    const n=90,g=new THREE.CapsuleGeometry(.16,.42,3,8);g.translate(0,.4,0);this.people=new THREE.InstancedMesh(g,new THREE.MeshStandardMaterial({roughness:.8}),n);this.people.castShadow=true;this.group.add(this.people);
    const lines=[[-41,10.9,41,10.9],[-41,-10.9,41,-10.9],[-33,-27.6,41,-27.6],[-27,26.4,41,26.4],[-16,-29,-16,-10],[-2,11,-2,29],[33,11,33,28],[-19,34,3,34],[-8,29,-8,39]];
    this.walk=Array.from({length:n},(_,i)=>{const l=pick(lines);this.people.setColorAt(i,new THREE.Color(pick(['#ffd24a','#ff7a59','#7fd1ff','#ffffff','#b79bff','#8ee6a1'])));const len=Math.hypot(l[2]-l[0],l[3]-l[1]);return{l,t:R()*2,v:(.5+R()*.5)/len,o:(R()-.5)*1.1}});
  }
  update(t,dt,main,k){ // k: 0 fuera, 1 dentro de la torre "main"
    const s=x=>{x=Math.min(1,Math.max(0,x));return x*x*(3-2*x)},open=s((k-.12)/.62);
    this.towers.forEach((w,i)=>{const me=i===main,goal=me?F-.4:Math.min(w.H,F-6),cut=w.H+(goal-w.H)*open;w.cut=cut;w.planes[0].constant=cut;w.planes[1].constant=cut-2*WATER;
      for(const c of [w.crown,w.mirrorCrown]){c.position.y=cut;const z=me?1-s((open-.8)/.2):1;c.scale.setScalar(Math.max(z,.001));c.visible=z>.01}
      w.lids.forEach(l=>{const on=cut>l.y0+.01&&cut<=l.y1+.01;l.m.visible=on});w.mirrorCrown.children.forEach((c,j)=>{if(j<w.lids.length)c.visible=w.lids[j].m.visible});
      w.deck.visible=me&&open>.75;w.o.group.visible=me&&open>.05});
    this.water.material.normalMap.offset.set(t*.012,t*.007);
    const z=((t*9+110)%318)-150;this.train.position.set(13,4.72,-z);
    this.boats.forEach(b=>{b.t=(b.t+dt*b.v/70)%2;const f=b.t<1?b.t:2-b.t,x=b.a[0]+(b.b[0]-b.a[0])*f,y=b.a[1]+(b.b[1]-b.a[1])*f;b.m.position.set(x,WATER+.15+Math.sin(t*1.3+b.v*9)*.06,y);b.m.rotation.y=Math.atan2(b.b[0]-b.a[0],b.b[1]-b.a[1])+(b.t<1?0:Math.PI)});
    const M=new THREE.Matrix4();this.walk.forEach((p,i)=>{p.t=(p.t+dt*p.v)%2;const f=p.t<1?p.t:2-p.t,[a,b,c,d]=p.l,q=a===c;M.makeTranslation(a+(c-a)*f+(q?p.o:0),.05+Math.abs(Math.sin(t*7+i))*.06+(q&&Math.abs(b)<40&&f>.2&&f<.85&&a!==-8?.43:0),b+(d-b)*f+(q?0:p.o));this.people.setMatrixAt(i,M)});this.people.instanceMatrix.needsUpdate=true;
  }
  light(w,color,k=1){w.strip.material.color.set(color).multiplyScalar(k)}
}
