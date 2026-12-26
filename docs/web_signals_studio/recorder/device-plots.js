import {at,after} from "../../components/scan/recording.js";
import {$,set} from "./plots.js";

const blue="#87dbfa",orange="#ff8b40",line="#1e303b",dim="#95a6b2",white="#fff1cc";
const pi=Math.PI,turn=pi*2;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export const valueText=x=>Number(x.toPrecision(7)).toString();
const nice=x=>{const base=10**Math.floor(Math.log10(x));return base*[1,2,5,10].find(i=>i*base>=x)};
function panel(canvas,big=false){
  const g=canvas.getContext("2d"),px=Math.min(devicePixelRatio||1,2.5);
  const w=canvas.clientWidth,h=canvas.clientHeight;
  const width=Math.round(w*px),height=Math.round(h*px);
  if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height}
  g.setTransform(px,0,0,px,0,0);g.clearRect(0,0,w,h);
  g.font=(big?"11":"10")+"px 'JetBrains Mono',monospace";
  g.textBaseline="middle";g.fillStyle=dim;
  canvas.pick=null;
  if(big)g.translate(0,h*.02);
  return {g,w,h};
}
function stroke(g,c,x,y,u,v){
  g.strokeStyle=c;g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.stroke();
}
function dot(g,c,x,y,r){
  g.fillStyle=c;g.beginPath();g.arc(x,y,r,0,turn);g.fill();
}
function missing(g,w,h){
  g.textAlign="center";g.fillStyle=dim;g.fillText("No sample",w/2,h/2,w);
}
function grid(g,w,h,dx,dy=dx,x=w/2,y=h/2){
  if(dx<=0||dy<=0)return;
  for(let i=x%dx;i<w;i+=dx)stroke(g,line,i,0,i,h);
  for(let i=y%dy;i<h;i+=dy)stroke(g,line,0,i,w,i);
}

export function polar(canvas,scan,ray,big=false){
  const {g,w,h}=panel(canvas,big);
  if(!w||!h)return;
  const x=w/2,y=h/2,outer=Math.min(w,h)*(big?.36:.45);
  let r=0;
  if(scan)for(let i=0;i<scan.n;i++){
    const d=Math.hypot(scan.xy[2*i],scan.xy[2*i+1]);
    if(Number.isFinite(d))r=Math.max(r,d);
  }
  const step=nice((r||1)/5),k=outer/(Math.ceil(r/step||1)*step);
  for(let i=1;i*step*k<outer+1&&i<=6;i++){
    g.strokeStyle="#284050";g.beginPath();g.arc(x,y,i*step*k,0,turn);g.stroke();
    if(big){g.fillStyle=dim;g.fillText(valueText(i*step)+" m",x+5,y-i*step*k+9)}
  }
  for(let i=0;i<72;i++){
    const a=i/72*turn,u=Math.cos(a),v=Math.sin(a);
    const offset=i%9===0?0:outer;
    stroke(g,i%6===0?"#527380":line,x+u*offset,y-v*offset,x+u*(outer+(i%6===0?6:3)),y-v*(outer+(i%6===0?6:3)));
    if(big&&i%9===0){
      g.fillStyle=dim;g.textAlign="center";g.fillText(i*5+"°",x+u*(outer+24),y-v*(outer+20));
    }
  }
  if(!scan?.hits){if(!big)missing(g,w,h);return}
  const xy=scan.xy,scale=big?3.5:1.75;
  g.fillStyle=blue;
  for(let i=0;i<scan.n;i++){
    if(!Number.isFinite(xy[i*2]))continue;
    g.fillRect(x+k*xy[i*2]-scale/2,y-k*xy[i*2+1]-scale/2,scale,scale);
  }
  if(ray>=0&&Number.isFinite(xy[ray*2])){
    const u=x+k*xy[ray*2],v=y-k*xy[ray*2+1];
    stroke(g,orange,x,y,u,v);dot(g,orange,u,v,big?6:3.5);dot(g,white,u,v,big?3:1.6);
  }
  dot(g,white,x,y,2);
  canvas.pick=(u,v)=>{
    let best=Infinity,picked=-1;
    for(let i=0;i<scan.n;i++){
      const d=(x+xy[i*2]*k-u)**2+(y-xy[i*2+1]*k+(big?h*.02:0)-v)**2;
      if(d<best){picked=i;best=d}
    }
    return picked>=0?{ray:picked,ms:scan.ms}:null;
  };
}

const geo=new WeakMap();
function position(engine,origin,p){
  if(!p.valid)return null;
  if(p.lat===origin.lat&&p.lon===origin.lon)return [0,0];
  const cache=geo.get(p);
  if(cache?.origin===origin)return cache.point;
  const q=engine.stationOffset(origin,p);
  const a=q?q.b*pi/180:0;
  const point=q&&q.d<=150?[q.d*1000*Math.sin(a),q.d*1000*Math.cos(a)]:null;
  geo.set(p,{origin,point});return point;
}
export function track(canvas,engine,rows,ms,big=false){
  const {g,w,h}=panel(canvas,big);
  if(!w||!h)return;
  const end=after(rows,ms),origin=rows.find(p=>p.valid&&p.ms<=ms);
  if(!origin){grid(g,w,h,25);if(!big)missing(g,w,h);return}
  const pts=[];
  let x0=0,x1=0,y0=0,y1=0;
  for(let i=Math.max(0,end-10000);i<end;i++){
    const p=rows[i],point=position(engine,origin,p);
    if(!point){pts.push(null);continue}
    const [x,y]=point;
    x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
    pts.push({p,x,y});
  }
  const fix=pts.at(-1);
  const acc=fix?.p.accuracy||0;
  const k=Math.min((big?.75:.79)*w/Math.max(x1-x0,acc*2,1),(big?.6:.73)*h/Math.max(y1-y0,acc*2,1));
  const cx=w/2-(x1+x0)/2*k,cy=h/2+(y1+y0)/2*k;
  const step=nice((big?60:25)/k);
  grid(g,w,h,step*k,step*k,cx,cy);
  const pxy=p=>[cx+p.x*k,cy-p.y*k];
  g.lineWidth=big?2.1:1.5;g.strokeStyle=blue;
  let prev=null;g.beginPath();
  for(const p of pts){
    if(p){
      const [x,y]=pxy(p);
      if(!prev||p.p.ms-prev.p.ms>10000)g.moveTo(x,y);
      else g.lineTo(x,y);
      if(big||pts.length<90)g.fillRect(x-1,y-1,2,2);
    }
    prev=p;
  }
  g.stroke();g.lineWidth=1;
  g.textAlign="right";g.fillStyle=dim;
  g.fillText(valueText(step)+" m / div",w-3,h-8);
  g.textAlign="left";g.fillText("↑ N",5,9);
  if(fix){
    const [x,y]=pxy(fix);
    dot(g,"#ff90452d",x,y,Math.max(big?14:8,acc*k));
    dot(g,orange,x,y,big?7:4);dot(g,white,x,y,big?3:1.5);
  }else if(rows[end-1]?.valid){
    g.textAlign="center";g.fillText("Beyond 150 km",w/2,h/2);
  }
  canvas.pick=(x,y)=>{
    let best=Infinity,chosen;
    for(const p of pts)if(p){
      const [u,v]=pxy(p),d=(x-u)**2+(y-v-(big?h*.02:0))**2;
      if(d<best){best=d;chosen=p.p}
    }
    return chosen;
  };
}

export function trace(canvas,rows,ms,big=false){
  const {w,h,g}=panel(canvas);
  if(!w||!h)return;
  if(!rows.length){grid(g,w,h,w/14,h/3);if(!big)missing(g,w,h);return}
  const lo=rows[0].ms,hi=rows.at(-1).ms,duration=hi-lo;
  let low=Infinity,high=-Infinity;
  const left=big?Math.min(90,w*.15):3,right=w-(big?33:3),top=big?h*.26:4,bottom=h-(big?h*.21:4);
  const X=t=>left+(duration?(t-lo)/duration:.5)*(right-left);
  const columns=new Array(w);
  for(const r of rows){
    low=Math.min(low,r.value);high=Math.max(high,r.value);
    const x=Math.floor(X(r.ms)),bucket=columns[x];
    if(!bucket)columns[x]={first:r,last:r,min:r.value,max:r.value};
    else{bucket.last=r;bucket.min=Math.min(r.value,bucket.min);bucket.max=Math.max(r.value,bucket.max)}
  }
  const Y=v=>bottom-(bottom-top)*(high===low?.5:(v-low)/(high-low));
  set("sensorLo",valueText(low));set("sensorHi",valueText(high));
  const step=(right-left)/12;
  g.save();g.beginPath();g.rect(left,top,right-left,bottom-top);g.clip();
  grid(g,w,h,step,(bottom-top)/4,left,top);
  g.restore();
  if(big){
    g.textAlign="right";
    for(let i=0;i<=4;i++){
      const value=low+(high-low)*i/4;
      g.fillText(valueText(value),left-9,bottom-(bottom-top)*i/4,left-14);
    }
    g.textAlign="center";
    for(let i=0;i<=4;i++)g.fillText(((hi-lo)*i/4000).toFixed(2)+" s",left+step*i*3,bottom+18,(right-left)/5);
  }
  let prev;
  const gap=Math.max(5000,duration/Math.max(1,rows.length-1)*4);
  for(let x=0;x<columns.length;x++){
    const col=columns[x];
    if(!col)continue;
    const {first,last,min,max}=col;
    const tint=last.ms<=ms?blue:"#597280";
    if(prev&&first.ms-prev.ms<=gap&&prev.unit===first.unit)
      stroke(g,tint,X(prev.ms),Y(prev.value),X(first.ms),Y(first.value));
    stroke(g,tint,x,Y(min)+1,x,Y(max)-1);
    if(big&&rows.length<1500)dot(g,tint,x,Y(first.value),1.7);
    prev=last;
  }
  const p=at(rows,ms);
  if(p){
    const x=X(p.ms),y=Y(p.value);
    stroke(g,orange,x,top,x,bottom);
    dot(g,orange,x,y,big?6:3.5);dot(g,white,x,y,big?2.5:1.4);
  }
  canvas.pick=x=>({ms:Math.round(lo+clamp((x-left)/(right-left),0,1)*duration)});
}

export function lanes(r,source,topic){
  const canvas=$("lanes"),{w,h,g}=panel(canvas);
  const bands=[["LiDAR",r.scans,orange],["Position",r.positions.get(source),blue],
    ["Sensor",r.channels.get(topic),"#afc4cf"],["Camera",r.frames,"#aeeed2"]].filter(([,data])=>data?.length);
  const count=bands.length;
  $("laneNames").replaceChildren(...bands.map(([title])=>{
    const el=document.createElement("span");el.textContent=title;return el;
  }));
  const divs=w<540?4:10,a=r.first,d=r.duration;
  $("ticks").replaceChildren(...Array.from({length:d?divs+1:1},(_,i)=>{
    const el=document.createElement("span");el.textContent=Number((i*d/divs/1000).toFixed(3))+" s";return el;
  }));
  if(!w||!h||!count)return;
  const height=h/count;
  for(let j=0;j<count;j++){
    const [,rows,color]=bands[j],y=j*height;
    g.fillStyle=j%2?"#0f151a":"#0b1115";g.fillRect(0,y,w,height-1);
    for(let i=0;i<=divs;i++)stroke(g,line,i*w/divs,y,i*w/divs,y+height-1);
    let lo=Infinity,hi=-Infinity;
    for(const v of rows)if(v.kind==="scalar"){lo=Math.min(lo,v.value);hi=Math.max(hi,v.value)}
    g.fillStyle=color;
    const width=clamp(w/rows.length*.53,1,6);
    for(const v of rows){
      const x=d?(v.ms-a)/d*(w-width):0;
      const n=v.kind==="scalar"?(hi===lo?.65:(v.value-lo)/(hi-lo)*.84+.16):v.kind==="scan"?v.hits/v.n:v.valid===false?.12:.55;
      const dy=Math.max(1,n*(height-7));
      g.fillRect(x,y+height*.5-dy/2,width,dy);
    }
  }
}
