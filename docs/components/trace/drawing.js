import {pointAt,clamp} from "./network.js";

export const paper="#f5f3e9",focus="#ff944d",blue="#99c9d5",shadow="#06090b";
export const dataFont=(size=11)=>size+'px "JetBrains Mono", monospace';
export const heading=size=>'600 '+size+'px "IBM Plex Sans Condensed", sans-serif';

export function resize(canvas,w,h,dpr){
  const x=Math.max(1,Math.round(w*dpr)),y=Math.max(1,Math.round(h*dpr));
  if(canvas.width!==x)canvas.width=x;
  if(canvas.height!==y)canvas.height=y;
}

export function drawing(canvas,w,h,dpr){
  resize(canvas,w,h,dpr);
  const c=canvas.getContext("2d");
  c.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
  c.clearRect(0,0,w,h);
  c.textBaseline="middle";c.textAlign="left";
  c.lineCap="round";c.lineJoin="round";
  return c;
}

export function stroke(c,color,width=1){
  c.strokeStyle=color;c.lineWidth=width;c.stroke();
}
export function segment(c,x,y,u,v,color,width=1){
  c.beginPath();c.moveTo(x,y);c.lineTo(u,v);stroke(c,color,width);
}
export function dot(c,x,y,r,fill,rim,width=1){
  c.beginPath();c.arc(x,y,r,0,Math.PI*2);
  if(fill){c.fillStyle=fill;c.fill()}
  if(rim)stroke(c,rim,width);
}
export function path(c,points){
  c.beginPath();
  for(let j=0;j<points.length;j+=3)c.lineTo(points[j],points[j+1]);
}
export function part(c,points,a,b){
  const l=Math.min(a,b),r=Math.max(a,b);
  c.beginPath();c.moveTo(...pointAt(points,l));
  let lo=0,hi=points.length/3;
  while(lo<hi){
    const mid=(lo+hi)>>1;
    if(points[3*mid+2]<=l)lo=mid+1;else hi=mid;
  }
  for(let j=lo*3;j<points.length&&points[j+2]<r;j+=3)c.lineTo(points[j],points[j+1]);
  c.lineTo(...pointAt(points,r));
}
export function glow(c,x,y,r,tone){
  const g=c.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,tone+"c8");g.addColorStop(.28,tone+"46");g.addColorStop(1,tone+"00");
  c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);
}
export function fitText(c,text,width){
  if(c.measureText(text).width<=width)return text;
  let n=text.length;
  while(n>1&&c.measureText(text.slice(0,n)+"…").width>width)n--;
  return text.slice(0,n)+"…";
}

// A constrained label placement pass. Resolve important callouts first.
export function labels(c,w,h,bounds){
  const occupied=bounds.slice();
  function place(x,y,main,minor,chosen=false){
    c.font=chosen?heading(w>760?17:15):dataFont(w>760?12:10);
    const width=Math.min(c.measureText(main).width+20,Math.min(w*.58,230));
    c.font=dataFont(10);
    const bw=Math.max(width,minor?c.measureText(minor).width+20:0),bh=minor?46:24;
    for(const [dx,dy] of [[1,-1],[-1,-1],[1,1],[-1,1],[0,-1],[0,1],[2,-1],[2,1],[-2,-1],[-2,1]]){
      const length=(chosen?51:32)*(w<760?.76:1);
      const left=dx>0?x+length:dx<0?x-bw-length:x-bw/2;
      const top=y+dy*length*(Math.abs(dx)===2?2.35:1)-(dy<0?bh:0);
      const box=[left,top,left+bw,top+bh];
      if(left<7||top<6||box[2]>w-7||box[3]>h-8||
          occupied.some(r=>r[0]<box[2]+5&&left<r[2]+5&&r[1]<box[3]+6&&top<r[3]+6))continue;
      occupied.push(box);
      const ex=clamp(x,box[0],box[2]),ey=dy>0?box[1]:box[3];
      const tint=chosen?focus:"#b0c4cc";
      c.beginPath();c.moveTo(x,y);c.lineTo(ex,ey);c.lineTo(dx<0?left:box[2],ey);
      stroke(c,tint,.8);
      c.fillStyle=chosen?"#1a130ff7":"#070c10ec";c.fillRect(left,top,bw,bh);
      c.fillStyle=tint;c.fillRect(dx<0?box[2]-2:box[0],top,2,bh);
      c.fillStyle=paper;c.font=chosen?heading(w>760?17:15):dataFont(w>760?12:10);
      c.fillText(fitText(c,main,bw-17),left+10,top+(minor?15:12));
      if(minor){c.font=dataFont(10);c.fillStyle=focus;c.fillText(minor,left+10,top+33)}
      return box;
    }
    return null;
  }
  return place;
}
