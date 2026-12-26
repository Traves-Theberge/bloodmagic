import {project,screen,clamp} from "../scan/view.js";

export const ratio=(width,height,dpr=devicePixelRatio||1)=>Math.min(dpr,4096/Math.max(width,height));
export function sizeCanvas(canvas,w,h,dpr=ratio(w,h)){
  const W=Math.max(1,Math.round(w*dpr)),H=Math.max(1,Math.round(h*dpr));
  if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H}
  const c=canvas.getContext("2d",{alpha:false});
  c.setTransform(W/w,0,0,H/h,0,0);
  return c;
}
export function base(c,w,h){
  const grad=c.createRadialGradient(w*.51,h*.5,0,w*.51,h*.5,Math.max(w,h)*.7);
  grad.addColorStop(0,"#0f191f");grad.addColorStop(.73,"#070c10");grad.addColorStop(1,"#05080a");
  c.fillStyle=grad;c.fillRect(0,0,w,h);
}
export function frame(pose,w,h,span,center=[0,0,0],factor=1){
  const P=project({...pose,zoom:pose.zoom*factor},w,h,span);
  const [a,b,z]=center;
  const at=(x,y,t)=>screen(P,x-a,y-b,t-z);
  const [x,y]=at(0,0,0);
  const camera={x,y,k:P.k,yaw:pose.yaw,tilt:pose.tilt};
  const matrix=P.rx.flatMap((v,i)=>[v,-P.ry[i],-P.rz[i]]);
  return {pose,w,h,center,P,camera,v:P,screen:at,matrix,planes:[]};
}
export function path(c,points){
  c.beginPath();
  for(let i=0;i<points.length;i++){
    const [x,y]=points[i];
    if(!i)c.moveTo(x,y);else c.lineTo(x,y);
  }
}
export function vector(c,x,y,u,v){
  c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke();
}
export function grid(c,f,z){
  const {screen:at,w,h,v:{k}}=f;
  const step=nice(55/k),n=clamp(Math.ceil(Math.max(w,h)/k/step*2),8,84);
  const x=Math.round(f.center[0]/step)*step,y=Math.round(f.center[1]/step)*step;
  for(let pass=0;pass<2;pass++){
    c.strokeStyle=pass?"#526775":"#2a414f";c.lineWidth=pass?.7:.52;
    c.beginPath();
    for(let i=-n;i<=n;i++){
      const u=x+step*i,v=y+step*i;
      if((Math.round(u/step)%5===0)===!!pass){
        c.moveTo(...at(u,y-n*step,z));c.lineTo(...at(u,y+n*step,z));
      }
      if((Math.round(v/step)%5===0)===!!pass){
        c.moveTo(...at(x-n*step,v,z));c.lineTo(...at(x+n*step,v,z));
      }
    }
    c.stroke();
  }
}
export function nice(distance){
  const p=10**Math.floor(Math.log10(distance));
  return p*[1,2,5,10].find(u=>u*p>=distance*.7);
}
export function mono(c,size=10){
  c.font='500 '+size+'px "JetBrains Mono",monospace';
}
export function paintText(c,str,x,y,width){
  if(width==null||c.measureText(str).width<=width){c.fillText(str,x,y);return}
  let s=str;
  while(s.length&&c.measureText(s+"…").width>width)s=s.slice(0,-1);
  c.fillText(s+"…",x,y);
}
export function callouts(c,f,data,selected,labels,position,hits){
  const taken=[];
  const notes=[...data.notes].sort((a,b)=>Number(b.id===selected)-Number(a.id===selected));
  const {w,h}=f;
  for(const n of notes){
    const point=position(n);
    if(!point)continue;
    const [x,y]=point;
    if(x<0||x>w||y<0||y>h)continue;
    const lit=selected===n.id,ink=lit?"#ff9650":"#f1f4e9";
    c.lineWidth=1.4;c.strokeStyle=ink;c.fillStyle="#0a1116";
    c.beginPath();c.arc(x,y,lit?6:4.5,0,2*Math.PI);c.fill();c.stroke();
    c.fillStyle=ink;c.fillRect(x-1.5,y-1.5,3,3);
    hits.push({note:n.id,x,y});
    if(!labels||(!lit&&taken.length>10))continue;
    mono(c,10.5);
    const num=String(n.id).padStart(2,"0");
    const width=Math.min(Math.max(76,w*.39),c.measureText(num+"   "+n.title).width+22,196);
    let rect;
    for(const off of [[1,-1],[-1,-1],[1,1],[-1,1]]){
      const u=x+(off[0]>0?30:-30-width),v=y+(off[1]>0?27:-51);
      if(u<7||u+width>w-7||v<22||v>h-34)continue;
      if(taken.some(([a,b,l])=>u<a+l+5&&u+width+5>a&&v<b+30&&v+30>b))continue;
      rect=[u,v,width];break;
    }
    if(!rect)continue;
    taken.push(rect);
    const [a,b]=rect;
    c.lineWidth=.9;c.strokeStyle=lit?"#ff9650":"#9aadb8";
    vector(c,x,y,a<x?a+width:a,b+12);
    c.fillStyle=lit?"#201912":"#0b1116f2";c.fillRect(a,b,width,24);
    c.strokeRect(a,b,width,24);
    c.fillStyle=lit?"#ff9957":"#8ed4ef";c.fillText(num,a+7,b+16);
    c.fillStyle=ink;paintText(c,n.title,a+29,b+16,width-36);
    hits.push({note:n.id,rect:[a,b,width,24]});
  }
}
export function hitNote(hits,x,y){
  return hits.find(p=>p.rect?
    x>=p.rect[0]&&x<=p.rect[0]+p.rect[2]&&y>=p.rect[1]&&y<=p.rect[1]+p.rect[3]:
    (x-p.x)**2+(y-p.y)**2<=121)?.note;
}
export function marker(c,x,y){
  c.strokeStyle="#ff9140";c.lineWidth=1.5;
  for(let i=0;i<4;i++){
    const u=i&1?-1:1,v=i&2?-1:1;
    path(c,[[x+u*4,y+v*10],[x+u*10,y+v*10],[x+u*10,y+v*4]]);c.stroke();
  }
  c.fillStyle="#ff9140";c.fillRect(x-1.5,y-1.5,3,3);
}
export function scaleBar(c,f,unit){
  const k=f.v.k,length=nice(84/k),span=k*length;
  const x=20,y=f.h-21;
  const value=String(Number(length.toPrecision(6)))+" "+unit;
  c.lineWidth=1;c.strokeStyle="#c2d4de";c.fillStyle="#c2d4de";mono(c);
  path(c,[[x,y-4],[x,y],[x+span,y],[x+span,y-4]]);c.stroke();
  c.fillText(value,x,y-9);
}
export function zoomAbout(pose,x,y,scale,w,h){
  const next=clamp(pose.zoom*scale,.08,80),r=next/pose.zoom;
  pose.zoom=next;
  pose.dx=clamp((pose.dx+.5-x/w)*r+x/w-.5,-200,200);
  pose.dy=clamp((pose.dy+.51-y/h)*r+y/h-.51,-200,200);
}
