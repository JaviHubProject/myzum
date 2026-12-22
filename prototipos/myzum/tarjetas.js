// Vista de tarjetas: un anillo en CSS 3D que gira solo, se arrastra y entra por la tarjeta de delante.
const el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e};
const STYLE=['glass','dark','light'];
export class Ring{
  constructor(root,projects,{pick,front,calm}){
    Object.assign(this,{root,w:root.querySelector('.w'),n:projects.length,onFront:front,calm,rot:0,goal:null,cur:-1,idle:true,step:360/projects.length});
    this.cards=projects.map((p,i)=>{const b=el('button','card '+STYLE[i%3]),st=el('span','st'),dot=el('i','dot'),tx=el('span'),tg=el('span','tg');st.append(dot,tx);p.tags.forEach(t=>tg.append(el('span','',t)));b.append(st,el('b','',p.name),el('p','',p.sum),tg);
      b.onfocus=()=>{if(b.matches(':focus-visible'))this.to(i)};b.onclick=e=>{if(this.moved>6)return;if(e.detail&&i!==this.cur)this.to(i);else pick(i)};this.w.append(b);return{b,dot,tx}});
    let x0=0,r0=0,down=false;this.moved=0;
    root.addEventListener('pointerdown',e=>{down=true;x0=e.clientX;r0=this.rot;this.moved=0;this.goal=null});
    addEventListener('pointermove',e=>{if(!down)return;const d=e.clientX-x0;this.moved=Math.max(this.moved,Math.abs(d));if(this.moved>6){this.idle=false;this.rot=r0-d*.25}});
    const up=()=>{if(!down)return;down=false;if(this.moved>6)this.to(((Math.round(this.rot/this.step)%this.n)+this.n)%this.n);this.hold=!1};addEventListener('pointerup',up);addEventListener('pointercancel',up);
    this.down=()=>down;addEventListener('resize',()=>this.size());this.size();
  }
  size(){const w=Math.min(300,Math.max(212,Math.min(innerWidth*.24,(innerHeight-230)/1.75))),h=w*1.3;this.R=Math.min(w*1.8,innerWidth*.42+40);this.root.style.perspective='1300px';this.cards.forEach(({b},i)=>{b.style.width=w+'px';b.style.height=h+'px';b.style.transform=`translate(-50%,-50%) rotateY(${i*this.step}deg) translateZ(${this.R}px)`})}
  to(i,now){const d=((i*this.step-this.rot)%360+540)%360-180;if(now){this.rot+=d;this.goal=null}else{this.goal=this.rot+d;this.idle=false}}
  state(i,c,t){const k=this.cards[i];k.dot.className='dot '+c;k.tx.textContent=t}
  tick(dt,on){if(!on)return;if(this.goal!==null){this.rot+=(this.goal-this.rot)*(this.calm?1:1-Math.exp(-dt*7));if(Math.abs(this.goal-this.rot)<.05){this.rot=this.goal;this.goal=null}}else if(this.idle&&!this.calm&&!this.down())this.rot+=dt*5;
    this.w.style.transform=`translateZ(${-this.R}px) rotateX(-7deg) rotateY(${-this.rot}deg)`;let f=0,bd=999;
    this.cards.forEach(({b},i)=>{const a=((i*this.step-this.rot)%360+540)%360-180,k=(Math.cos(a*Math.PI/180)+1)/2;b.style.opacity=.3+.7*k;b.style.zIndex=k*100|0;if(Math.abs(a)<bd){bd=Math.abs(a);f=i}});
    if(f!==this.cur){this.cur=f;this.cards.forEach(({b},i)=>b.classList.toggle('front',i===f));this.onFront(f)}}
}
