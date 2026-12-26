import {lower} from "../../components/scan/view.js";
import {clamp} from "./flight.js";

export const $=id=>document.getElementById(id);
export function set(id,value){
  const s=String(value),el=$(id);
  if(el.textContent!==s)el.textContent=s;
}
export function layer(canvas,alpha=true){
  const w=canvas.clientWidth,h=canvas.clientHeight;
  const d=Math.min(2,devicePixelRatio||1);
  if(canvas.width!==Math.round(w*d))canvas.width=Math.round(w*d);
  if(canvas.height!==Math.round(h*d))canvas.height=Math.round(h*d);
  const g=canvas.getContext("2d",{alpha});
  g.setTransform(d,0,0,d,0,0);g.clearRect(0,0,w,h);
  g.font="10px 'JetBrains Mono',monospace";
  return {g,w,h,d};
}
export function path(g,x,y,u,v){
  g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.stroke();
}
export function cross(g,x,y){
  g.strokeStyle="#fff";g.fillStyle="#ff9349";g.beginPath();g.arc(x,y,3,0,Math.PI*2);g.fill();g.stroke();
  path(g,x-10,y,x-5,y);path(g,x+5,y,x+10,y);path(g,x,y-10,x,y-5);path(g,x,y+5,x,y+10);
}
export function compass(view){
  const {g,w,h} = layer($("compass"));
  const r=w/2-2;
  g.translate(w/2,h/2);g.rotate(view.yaw);
  g.textAlign="center";g.textBaseline="middle";
  for(let i=0;i<72;i++){
    const big=i%18===0;
    g.strokeStyle=i===0?"#ffa668":big?"#fff":"#72838f";
    path(g,0,-r,0,-r+(big?7:i%3?2:4));
    if(big){
      g.save();g.translate(0,11-r);g.rotate(-view.yaw-i*Math.PI/36);
      g.fillStyle=i===0?"#ffb178":"#c4d1db";
      g.font=(w>=60?10:8)+"px 'JetBrains Mono'";g.fillText("NESW"[i/18],0,1);g.restore();
    }
    g.rotate(Math.PI/36);
  }
  g.fillStyle="#ff964c";g.beginPath();g.moveTo(0,-r*.45);g.lineTo(r*.09,1);g.lineTo(-r*.09,1);g.closePath();g.fill();
  set("bearing",((Math.round(view.yaw*180/Math.PI)%360+360)%360).toString().padStart(3,"0")+"°");
}

export function footprint(scene,select){
  const {span,data,n,line}=scene;
  const canvas=$("planMap"),{g,w,h,d}=layer(canvas);
  if(!w||!h)return;
  const k=Math.min((h-6)/Math.max(.01,span[1]),(w-14)/Math.max(.01,span[0]));
  g.fillStyle="#050709";g.fillRect(0,0,w,h);
  const a=w*.5,b=h*.5,buf=g.createImageData(canvas.width,canvas.height);
  const bytes=buf.data;
  for(let i=n-1;i>=0;i--){
    const j=8*i;
    const x=Math.floor(d*(a+k*data[j])),y=Math.floor(d*(b-k*data[j+1]));
    const index=(y*canvas.width+x)*4;
    const l=(.5+.5*data[j+4])*(.4+.6*data[j+5]);
    const active=i<line.n;
    bytes[index]=l*(active?116:62);bytes[index+1]=l*(active?200:89);
    bytes[index+2]=l*(active?236:106);bytes[index+3]=255;
  }
  g.putImageData(buf,0,0);
  g.lineWidth=1;g.strokeStyle="#98c5e31d";
  for(let m=-6;m<=6;m++){
    path(g,a+h*m/4,0,a+h*m/4,h);path(g,0,b+h*m/4,w,b+h*m/4);
  }
  g.fillStyle="#aab6bf";g.fillText("N",7,12);path(g,10,18,10,32);
  canvas.onclick=e=>{
    const r=canvas.getBoundingClientRect(),x=(e.clientX-r.left-a)/k,y=(b-e.clientY+r.top)/k;
    let dist=(14/k)**2,id=-1;
    for(let i=0;i<line.n;i++){
      const j=i*8,f=(x-data[j])**2+(y-data[j+1])**2;
      if(f<dist){dist=f;id=i;}
    }
    if(id>=0)select(id);
  };
  return {a,b,k};
}

export function charts(scene,select){
  const {line,data}=scene;
  let map,lo=Infinity,hi=-Infinity,angle=0;
  for(let i=0;i<line.n;i++){
    const j=i*8;
    lo=Math.min(lo,data[j+2]);hi=Math.max(hi,data[j+2]);angle=Math.max(angle,Math.abs(data[j+6]));
  }
  angle=Math.max(1,Math.ceil(angle));
  set("degreesLo","−"+angle+"°");set("degreesHi","+"+angle+"°");
  function resize(){
    map=footprint(scene,select);
    const {g,w,h}=layer($("envelope"));
    if(!w||!h)return;
    const bars=new Uint32Array(w);
    const seconds=line.duration||1;
    let max=0;
    for(let i=0;i<line.n;i++){
      const j=Math.min(w-1,Math.floor(line.time[i]*w/seconds));
      max=Math.max(max,++bars[j]);
    }
    g.fillStyle="#0e1419";g.fillRect(0,0,w,h);
    for(let i=0;i<w;i++){
      const size=Math.round(bars[i]*(h-5)/Math.max(1,max));
      g.fillStyle="#33566a";g.fillRect(i,h-size,1,size);
      g.fillStyle="#88c3d8";g.fillRect(i,h-size,1,Math.min(size,2));
    }
    const ruler=$("ruler"),labels=w>820?10:w>490?6:4;
    ruler.replaceChildren();
    for(let i=0;i<=labels;i++){
      const node=document.createElement("span");
      node.textContent=(line.duration*i/labels).toFixed(seconds>60?0:2)+" s";ruler.append(node);
      g.fillStyle="#94bed139";g.fillRect(Math.round(i*w/labels),0,1,h);
    }
  }
  function update(i){
    const t=line.time[i],past=lower(line.time,t-.3),idx=i*8;
    const dot=layer($("planDot")).g;
    const {g,w,h}=layer($("profile"));
    const height=(z)=>h-6-(z-lo)/Math.max(.01,hi-lo)*(h-11);
    const at=a=>4+(.5+a/angle*.5)*(w-8);
    g.fillStyle="#06090b";g.fillRect(0,0,w,h);
    g.strokeStyle="#7fb7d126";
    for(let q=1;q<4;q++){path(g,0,h*q/4,w,h*q/4);path(g,w*q/4,0,w*q/4,h);}
    if(!map)return;
    const {a,b,k}=map;
    const step=Math.max(1,Math.ceil((i-past)/3900));
    g.fillStyle="#ff9944ab";dot.fillStyle="#ff8d33ad";
    for(let p=past;p<=i;p+=step){
      const j=p*8;
      dot.fillRect(a+data[j]*k,b-data[j+1]*k,1.6,1.6);
      g.fillRect(at(data[j+6]),height(data[j+2]),1.7,1.7);
    }
    cross(dot,a+data[idx]*k,b-data[idx+1]*k);
    cross(g,at(data[idx+6]),height(data[idx+2]));
  }
  return {update,resize};
}
