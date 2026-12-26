import {clamp,defaultView,project,screen,lower,rad} from "./view.js";
import {pointGPU} from "./points.js";
import {pointScene} from "./point-scene.js";

// A sampled scan in its local coordinate frame. Timed points in the
// selected line occupy the first part of the buffer. Other strips are
// context only. No animation timer here. A host owns the clock.
export class ScanView extends HTMLElement {
  constructor(){
    super();
    const root=this.attachShadow({mode:"open"});
    root.innerHTML=`<style>
      :host{position:relative;display:block;touch-action:none;cursor:grab;user-select:none;-webkit-user-select:none}
      :host([hidden]){display:none}
      :host(:active){cursor:grabbing}
      canvas{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
    </style><canvas></canvas><canvas></canvas><canvas></canvas>`;
    [this.base,this.image,this.hud]=root.querySelectorAll("canvas");
    this.observer=new ResizeObserver(()=>this.redraw());
    this.view=defaultView();this.mode=0;this.context=true;this.grid=true;
    this.scene=null;this.time=0;this.selected=-1;this.pointers=new Map();
    this.addEventListener("wheel",e=>{
      if(!this.scene)return;
      e.preventDefault();
      const box=this.getBoundingClientRect();
      this.zoom(Math.exp(-clamp(e.deltaY*(e.deltaMode?15:1)*.0017,-1,1)),e.clientX-box.left,e.clientY-box.top);
    },{passive:false});
    this.addEventListener("pointerdown",e=>this.down(e));
    this.addEventListener("pointermove",e=>this.move(e));
    this.addEventListener("lostpointercapture",e=>this.up(e));
    this.addEventListener("pointercancel",()=>{this.moved=true});
    this.addEventListener("keydown",e=>this.key(e));
    this.image.onwebglcontextlost=e=>{e.preventDefault();this.gpu=null;this.redraw()};
    this.image.onwebglcontextrestored=()=>this.prepare();
  }
  connectedCallback(){
    if(!this.hasAttribute("tabindex"))this.tabIndex=0;
    if(!this.hasAttribute("role"))this.setAttribute("role","group");
    this.observer.observe(this);
    this.prepare();
  }
  disconnectedCallback(){
    this.observer.disconnect();this.pointers.clear();
    cancelAnimationFrame(this.ticket);this.ticket=0;
    this.gpu?.dispose();this.gpu=null;
  }
  prepare(){
    this.gpu?.dispose();
    try{this.gpu=this.hasAttribute("software")?null:pointGPU(this.image);}
    catch{this.gpu=null;}
    if(this.scene)this.gpu?.upload(this.scene.data);
    this.redraw();
  }
  setPoints(input){
    const scene=pointScene(input);
    this.setScene(scene);
    this.seek(scene.line.duration);
    return scene;
  }
  toCanvas(){
    this.paint();
    if(!this.scene||!this.clientWidth||!this.clientHeight)throw Error("Make the scan visible before exporting.");
    const canvas=document.createElement("canvas");
    canvas.width=this.base.width;canvas.height=this.base.height;
    const g=canvas.getContext("2d");
    g.fillStyle="#040609";g.fillRect(0,0,canvas.width,canvas.height);
    for(const layer of [this.base,this.image,this.hud])if(!layer.hidden)g.drawImage(layer,0,0);
    return canvas;
  }
  setScene(scene){
    this.scene=scene;this.selected=-1;this.time=0;
    this.gpu?.upload(scene?.data??new Float32Array(0));
    this.redraw();
  }
  seek(t,index=-1){
    this.time=t;this.selected=index;
    this.redraw();
  }
  reset(){
    this.view={...defaultView(),...this.home};this.changed();
  }
  changed(){
    this.redraw();
    this.dispatchEvent(new CustomEvent("viewchange",{detail:{...this.view}}));
  }
  zoom(f,x=this.clientWidth/2,y=this.clientHeight/2){
    const v=this.view,old=v.zoom;
    v.zoom=clamp(old*f,.25,40);
    const r=1-v.zoom/old;
    v.dx+=(x/this.clientWidth-.5-v.dx)*r;
    v.dy+=(y/this.clientHeight-.51-v.dy)*r;
    this.changed();
  }
  down(e){
    if(e.button>1||!this.scene)return;
    this.focus({preventScroll:true});
    this.setPointerCapture(e.pointerId);
    const p=[e.clientX,e.clientY];
    this.pointers.set(e.pointerId,p);
    this.last=p;
    this.pan=e.shiftKey||e.button===1;
    this.moved=this.pointers.size>1;
  }
  move(e){
    const pts=this.pointers,old=pts.get(e.pointerId);
    if(!old)return;
    const x=e.clientX,y=e.clientY,dx=x-old[0],dy=y-old[1],v=this.view;
    if(!this.moved&&Math.hypot(dx,dy)<3)return;
    this.last=[x,y];this.moved=true;
    pts.set(e.pointerId,this.last);
    if(pts.size>1){
      const [a,b]=[...pts].find(([id])=>id!==e.pointerId)[1];
      const r=this.getBoundingClientRect();
      v.dx+=dx/(2*r.width);v.dy+=dy/(2*r.height);
      this.zoom(Math.hypot(x-a,y-b)/Math.max(1,Math.hypot(old[0]-a,old[1]-b)),(x+a)/2-r.left,(y+b)/2-r.top);
    }else if(this.pan){
      v.dx+=dx/this.clientWidth;v.dy+=dy/this.clientHeight;this.changed();
    }else{
      v.yaw-=dx*.006;v.tilt=clamp(v.tilt+dy*.005,.01,Math.PI/2);this.changed();
    }
  }
  up(e){
    if(!this.pointers.delete(e.pointerId)||this.moved)return;
    const r=this.getBoundingClientRect();
    this.hit(this.last[0]-r.left,this.last[1]-r.top);
  }
  key(e){
    if(!this.scene)return;
    const v=this.view,a=e.shiftKey?1:8;
    switch(e.key){
      case "ArrowLeft":v.yaw+=rad(a);break;
      case "ArrowRight":v.yaw-=rad(a);break;
      case "ArrowUp":v.tilt=Math.min(v.tilt+rad(a),Math.PI/2);break;
      case "ArrowDown":v.tilt=Math.max(v.tilt-rad(a),.01);break;
      case "+":case "=":this.zoom(1.25);break;
      case "-":this.zoom(.8);break;
      case "Home":this.reset();break;
      default:return;
    }
    e.preventDefault();this.changed();
  }
  hit(x,y){
    if(!this.scene||!this.P)return;
    const {data,line}=this.scene,P=this.P;
    let best=15*15,chosen=-1,depth=Infinity;
    for(let i=0;i<line.n;i++){
      let j=i*8;
      if(!this.context&&data[j+3]>this.time)continue;
      const u=data[j],v=data[j+1],z=data[j+2];
      const dx=x-P.x-P.k*(u*P.rx[0]+v*P.rx[1]);
      if(Math.abs(dx)>15)continue;
      const dy=y-P.y+P.k*(u*P.ry[0]+v*P.ry[1]+z*P.ry[2]);
      const d=dx*dx+dy*dy;
      const front=P.rz[0]*u+P.rz[1]*v+P.rz[2]*z;
      if(d<best && !(d<3&&best<3&&front>depth) || d<3&&best<3&&front<depth){
        best=d;depth=front;chosen=i;
      }
    }
    if(chosen>=0)this.dispatchEvent(new CustomEvent("pick",{detail:{index:chosen,sourceIndex:this.scene.ids[chosen],seconds:line.time[chosen]}}));
  }
  redraw(){
    if(!this.ticket&&this.isConnected)this.ticket=requestAnimationFrame(()=>{this.ticket=0;this.paint()});
  }
  paint(){
    const scene=this.scene,w=this.clientWidth,h=this.clientHeight;
    if(!w||!h)return;
    const px=Math.min(2,devicePixelRatio||1,3800/Math.max(w,h));
    for(const c of [this.base,this.image,this.hud]){
      const a=Math.max(1,Math.round(w*px)),b=Math.max(1,Math.round(h*px));
      if(c.width!==a||c.height!==b){c.width=a;c.height=b;}
    }
    const layers=[this.base,this.hud].map(c=>{
      const g=c.getContext("2d");
      g.setTransform(px,0,0,px,0,0);g.clearRect(0,0,w,h);
      return g;
    });
    const [bg,fg]=layers;
    this.image.hidden=!this.gpu||!scene;
    if(!scene)return;
    const {data,n,line,span}=scene;
    const P=this.P=project(this.view,w,h,span);
    if(this.grid)drawGrid(bg,P,span,w,h);
    const size=Math.min(9,Math.max(1.1,(scene.scans?Math.min(2.25,Math.max(.79,w/490)):.93+w/1900)*Math.pow(this.view.zoom,.55)*px));
    const end=lower(line.time,this.time+.0000001),start=lower(line.time,this.time-.48);
    if(this.gpu){
      this.gpu.draw(n,P,this.time,this.mode,this.context,start,end,size);
    }else{
      paint2d(bg,n,data,P,this.time,this.context,size/px,this.mode,start,end);
    }
    const j=8*this.selected;
    if(j>=0&&j<line.n*8){
      const [x,y]=screen(P,data[j],data[j+1],data[j+2]);
      const pin=this.hasAttribute("locked");
      fg.strokeStyle="#f8fcff";fg.lineWidth=1;
      fg.beginPath();fg.arc(x,y,pin?7:4,0,2*Math.PI);fg.stroke();
      if(pin){
        fg.strokeStyle="#fff9";fg.beginPath();fg.moveTo(x,y-11);fg.lineTo(x,y-23);fg.moveTo(x-12,y);fg.lineTo(x-23,y);
        fg.moveTo(x+12,y);fg.lineTo(x+23,y);fg.moveTo(x,y+11);fg.lineTo(x,y+23);fg.stroke();
        fg.strokeStyle="#ffb37c88";fg.setLineDash([4,4]);fg.beginPath();fg.moveTo(x,y);
        const q=screen(P,data[j],data[j+1],-span[2]*.5);
        fg.lineTo(q[0],q[1]);fg.stroke();fg.setLineDash([]);
      }
    }
    this.dataset.render=this.gpu?"webgl2":"canvas";
  }
}

// The reference grid is below the low point. Tick spacing follows a
// 1–2–5 scale in the original survey units. No vertical exaggeration.
function drawGrid(g,P,span,w,h){
  const radius=Math.max(...span)/2||1;
  const unit=10**Math.floor(Math.log10(85/P.k));
  const step=unit*[1,2,5,10].find(k=>k*unit*P.k>=85);
  const count=Math.min(96,Math.ceil(radius/step)+2),side=count*step,z=-span[2]*.5;
  g.strokeStyle="#7095ad28";g.lineWidth=.7;
  g.beginPath();
  const path=(x,y,u,v)=>{
    const a=screen(P,x,y,z),b=screen(P,u,v,z);
    g.moveTo(a[0],a[1]);g.lineTo(b[0],b[1]);
  };
  for(let i=-count;i<=count;i++){
    const l=i*step;
    path(-side,l,side,l);path(l,-side,l,side);
  }
  g.stroke();
  const x=span[0]/2,y=span[1]/2;
  g.strokeStyle="#9dc7e061";g.setLineDash([2,5]);g.beginPath();
  path(-x,-y,x,-y);path(x,-y,x,y);path(x,y,-x,y);path(-x,y,-x,-y);g.stroke();g.setLineDash([]);
  const a=Math.min(h,w);
  const fade=g.createRadialGradient(w/2,h/2,.25*a,w/2,h/2,Math.max(w,h)*.61);
  fade.addColorStop(0,"#04060900");fade.addColorStop(1,"#040609");g.fillStyle=fade;g.fillRect(0,0,w,h);
}

// Bounded software path for hosts without WebGL. Keep every return in
// the bright strip. Outside the strip reduce density only on screen.
function paint2d(g,n,data,P,t,context,size,mode,start,end){
  const stride=Math.max(1,Math.ceil(n/95000));
  const dot=(i,hot)=>{
    const j=i*8,u=data[j],v=data[j+1],z=data[j+2],sec=data[j+3];
    if((sec<0||sec>t)&&!context)return;
    const x=P.x+P.k*(u*P.rx[0]+v*P.rx[1]),y=P.y-P.k*(u*P.ry[0]+v*P.ry[1]+z*P.ry[2]);
    const q=mode===1?data[j+4]:mode===2?clamp(data[j+6]/45+.5,0,1):data[j+5];
    g.globalAlpha=hot?1:(sec<0?.32:sec>t?.48:.95)*(.3+.7*q);
    g.fillStyle=hot?(t-sec<.12?"#fff0c5":"#ff7d32"):mode===1?"#f0f2f3":mode===2&&q>.5?"#fbb26e":"#abdfff";
    g.fillRect(x,y,size,size);
  };
  for(let i=n-1;i>=0;i-=stride)dot(i,false);
  for(let i=start;i<end;i++)dot(i,true);
  g.globalAlpha=1;
}
customElements.define("bm-scan-view",ScanView);
