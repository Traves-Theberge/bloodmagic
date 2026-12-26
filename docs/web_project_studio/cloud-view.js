import {stations} from "../web_map_studio/section.js";
import {frame,mono,vector,paintText,nice,marker} from "../components/project/view.js";
import {clamp} from "../components/scan/view.js";
import {SpatialPoints} from "../components/scan/spatial-points.js";
import {plotSpace} from "./route-view.js";

const pi=Math.PI,fmt=x=>String(Number(x.toFixed(3)));
export const cutMoment=p=>"Section "+p.angle+"°   /   "+fmt(p.cut*100)+"%";

// Only the angle changes the basis. Resolve stations and signed offsets
// once in the Blood survey reader, even while scrubbing a million points.
export function basis(s,angle){
  const a=s.center.slice(0,2),r=angle*pi/180;
  const ux=Math.cos(r),uy=Math.sin(r);
  const b=[a[0]+ux*1000,a[1]+uy*1000];
  const xy=stations(s.reader,s.cloud,{a,b});
  let low=Infinity,high=-Infinity,left=Infinity,right=-Infinity;
  for(let i=0;i<xy.length;i+=2){
    left=Math.min(xy[i],left);right=Math.max(xy[i],right);
    low=Math.min(xy[i+1],low);high=Math.max(xy[i+1],high);
  }
  return {xy,low,high,left,right,angle,ux,uy,nx:-uy,ny:ux};
}
export function section(s,axis,p){
  const {low,high,xy}=axis;
  const offset=low+p.cut*(high-low),half=.5*p.thickness*Math.max(1e-7,high-low);
  // Include both extrema at full width even when the midpoint rounds.
  const limit=half+4*Number.EPSILON*Math.max(Math.abs(low),Math.abs(high),half);
  const {count:n,points}=s.cloud;
  let count=0,zLo=Infinity,zHi=-Infinity,xLo=Infinity,xHi=-Infinity;
  for(let i=0;i<n;i++){
    if(Math.abs(xy[i*2+1]-offset)>limit)continue;
    count++;
    const x=xy[i*2],z=points[i*4+2];
    xLo=Math.min(xLo,x);xHi=Math.max(xHi,x);
    zLo=Math.min(zLo,z);zHi=Math.max(zHi,z);
  }
  const ids=new Uint32Array(count);
  for(let i=0,j=0;i<n;i++)if(Math.abs(xy[2*i+1]-offset)<=limit)ids[j++]=i;
  return {...axis,ids,count,zLo,zHi,xLo,xHi,offset,half};
}

// Where the band intersects distant passages, omit large empty spans.
// Show every split and label the station extents. X and Z keep one scale.
function windows(cut,width){
  const {xLo,xHi,zLo,zHi,ids,xy}=cut;
  const span=xHi-xLo,all=[[xLo,xHi]];
  if(!ids.length||span<=2*(zHi-zLo)||span<=0||width<280)return all;
  const first=new Float64Array(256).fill(Infinity),last=new Float64Array(256).fill(-Infinity),bins=[];
  for(const i of ids){
    const x=xy[i*2],key=Math.min(255,Math.floor((x-xLo)*256/span));
    first[key]=Math.min(x,first[key]);last[key]=Math.max(x,last[key]);
  }
  let start=0,prev=0;
  for(let i=0;i<256;i++)if(Number.isFinite(first[i])){
    if(i-prev>26){
      bins.push([start,prev]);start=i;
    }
    prev=i;
  }
  bins.push([start,prev]);
  if(bins.length>3||bins.length===1||width/bins.length<134)return all;
  return bins.map(([lo,hi])=>[first[lo],last[hi]]);
}

export function chart(cut,w,y,h){
  if(!cut.count||!h)return {h,y,w,panels:[]};
  const bands=windows(cut,w);
  const top=y+27,bottom=y+h-24,range=Math.max(.001,cut.zHi-cut.zLo);
  const cols=bands.length,space=(w-30)/cols;
  const k=Math.max(.000001,Math.min((bottom-top)*.88/range,...bands.map(([a,b])=>(space-24)/Math.max(.001,b-a))));
  const center=(cut.zHi+cut.zLo)/2;
  const zAt=z=>(top+bottom)/2-(z-center)*k;
  const panels=bands.map(([a,b],j)=>{
    const left=15+j*space,right=left+space;
    const xAt=x=>(left+right)/2+(x-(a+b)/2)*k;
    return {a,b,left,right,xAt};
  });
  const xAt=x=>(panels.length===1?panels[0]:panels.find(p=>x<=p.b)||panels.at(-1)).xAt(x);
  return {h,y,w,panels,xAt,zAt,k,top,bottom};
}
function drawChart(c,s,ctx){
  const {cut,plot}=ctx;
  const {ids,xy,count}=cut;
  const {w,y,h,top,bottom,panels,k,xAt,zAt}=plot;
  if(!h)return;
  c.fillStyle="#080e12";c.fillRect(0,y,w,h);
  c.strokeStyle="#44545d";c.lineWidth=1;vector(c,0,y+.5,w,y+.5);
  mono(c,w<420?9:10);c.fillStyle="#d7e5ec";
  paintText(c,"SECTION   /   "+cut.angle+"°   ·   "+count.toLocaleString("en-US")+" POINTS",14,y+18,w*.6);
  c.textAlign="right";c.fillStyle="#edb17c";
  paintText(c,(w>580?"BAND WIDTH    ":"W   ")+fmt(2*cut.half)+"  "+ctx.units,w-14,y+18,w*.38);
  if(!count){
    c.textAlign="center";c.fillStyle="#9db1ba";c.fillText("No returns in this band",w/2,y+h*.6);return;
  }
  const step=nice(30/k);
  for(const [i,p] of panels.entries()){
    if(i>0){
      c.strokeStyle="#8facae";
      vector(c,p.left-5,bottom+3,p.left-1,bottom-5);
      vector(c,p.left,bottom+3,p.left+4,bottom-5);
    }
    const mid=(p.a+p.b)*.5,ext=(p.right-p.left-8)*.5/k;
    c.strokeStyle="#20303a";c.lineWidth=.75;c.beginPath();
    const start=Math.ceil((mid-ext)/step),n=Math.ceil(2*ext/step);
    for(let j=0;j<n;j++){
      const x=p.xAt((start+j)*step);
      if(x<p.right-2){c.moveTo(x,top);c.lineTo(x,bottom)}
    }
    const zero=Math.floor(cut.zLo/step);
    for(let j=0;j<Math.ceil((cut.zHi-cut.zLo)/step)+2;j++){
      const z=zAt((zero+j)*step);
      if(z>top&&z<bottom){c.moveTo(p.left+4,z);c.lineTo(p.right-4,z)}
    }
    c.stroke();c.textAlign="center";c.fillStyle="#91a8b6";
    paintText(c,"X′   "+fmt(p.a)+"   …   "+fmt(p.b),(p.left+p.right)*.5,y+h-9,p.right-p.left-6);
  }
  const points=s.cloud.points;
  const side=clamp(3.1-Math.log10(count)*.46,.94,2.5);
  for(let i=0;i<ids.length;i++){
    const j=ids[i];
    const delta=(xy[2*j+1]-cut.offset)/cut.half;
    c.fillStyle=delta<-.33?"#87acb7":delta<.33?"#ffe1ac":"#e9945e";
    c.fillRect(xAt(xy[j*2])-side*.5,zAt(points[4*j+2])-side*.5,side,side);
  }
  c.fillStyle="#9eb0ba";c.textAlign="left";
  if(w>430){
    c.fillText("Z  "+fmt(cut.zHi),16,top+9);c.fillText(fmt(cut.zLo),16,bottom-1);
    const span=nice(48/k);c.strokeStyle="#9eb0ba";
    vector(c,w-16-span*k,bottom-3,w-16,bottom-3);
    c.textAlign="right";c.fillText(fmt(span),w-16,bottom-10);
  }
}

// Look along the plane normal at true X′/Z aspect. Keep the selected
// section centred on resize and when scrubbing. Zoom and pan are offsets
// from that fit. Keep the original cloud centre for the GPU and picking.
export function cutCamera(s,p,cut,w,h){
  const yaw=-cut.angle*pi/180,tilt=0;
  if(!cut.count)return {...p,yaw,tilt};
  const {xLo,xHi,zLo,zHi}=cut;
  const radius=Math.max(1e-6,Math.hypot(...s.span));
  const base=1.18*Math.min(.93*w,1.32*h)/radius;
  const target=Math.min(.8*w/Math.max(1e-8,xHi-xLo),.69*h/Math.max(1e-8,zHi-zLo));
  const zoom=clamp(target/base*p.zoom,.08,80);
  const dx=p.dx-(xLo+xHi)*.5*base*zoom/w;
  const dy=p.dy+((zLo+zHi)*.5-s.center[2])*base*zoom/h;
  return {...p,yaw,tilt,zoom,dx,dy};
}

export class CloudLayer{
  constructor(refresh,software){this.points=new SpatialPoints(refresh,software)}
  install(source){
    this.source=source;this.axis=null;this.last=null;
    this.points.install(source);
  }
  begin(data,plan,w,h,legend){
    const p=data.pose,s=this.source;
    if(this.axis?.angle!==p.angle)this.axis=basis(s,p.angle);
    if(this.last?.axis!==this.axis||this.last.fraction!==p.cut||this.last.thickness!==p.thickness){
      this.last={axis:this.axis,fraction:p.cut,thickness:p.thickness,cut:section(s,this.axis,p)};
    }
    const {cut}=this.last;
    const visible=role=>plan.some(r=>r.role===role&&r.alpha);
    const extra=plotSpace(h,legend&&visible("profile"));
    const camera=p.face?cutCamera(s,p,cut,w,h-extra):p;
    const f=frame(camera,w,h-extra,s.span,s.center,1.18);
    const plot=chart(cut,w,f.h,extra);
    const position=n=>{
      if(p.face||!visible("points")){
        const u=n.at[0]-s.center[0],v=n.at[1]-s.center[1];
        if(Math.abs(u*cut.nx+v*cut.ny-cut.offset)>cut.half+1e-8)return null;
      }
      return f.screen(...n.at);
    };
    return {f,plot,position,visible,cut,units:data.units||"units",floor:s.lo[2]};
  }
  draw(c,ctx,layer){
    const s=this.source,{f,cut,plot}=ctx;
    if(layer.role==="profile"){
      if(plot.h)drawChart(c,s,ctx);
    }else if(layer.role==="points"||layer.role==="slice"){
      const lit=layer.role==="slice";
      if(!lit||cut.count)this.points.draw(c,f,cut,lit);
    }else if(layer.role==="limits"){
      const {center:[x,y],lo,hi}=s;
      const {offset,half,nx,ny,ux,uy}=cut;
      const at=(u,v,z)=>f.screen(x+u*ux+v*nx,y+u*uy+v*ny,z);
      const z=(hi[2]-lo[2])*.125;
      const left=cut.left,right=cut.right;
      c.strokeStyle="#ffac69";c.lineWidth=.88;
      for(const v of [offset-half,offset+half]){
        const a=at(left,v,lo[2]-z),b=at(right,v,lo[2]-z);
        vector(c,a[0],a[1],b[0],b[1]);
      }
      c.beginPath();
      c.moveTo(...at(left,offset,lo[2]-z));
      c.lineTo(...at(left,offset,hi[2]+z));
      c.lineTo(...at(right,offset,hi[2]+z));
      c.lineTo(...at(right,offset,lo[2]-z));c.closePath();
      c.fillStyle="#ff96301a";c.fill();
      c.setLineDash([3,4]);c.stroke();
    }
  }
  // Draw in the section only if this exact return belongs to its band.
  highlight(c,ctx,note){
    const {plot,cut}=ctx;
    if(!plot.h||!cut.count)return;
    const [x,y,z]=note.at,{points}=this.source.cloud;
    for(const i of cut.ids){
      if(points[4*i]===x&&points[4*i+1]===y&&points[4*i+2]===z){
        marker(c,plot.xAt(cut.xy[2*i]),plot.zAt(z));
        return;
      }
    }
  }
  pick(ctx,x,y,data){
    const {cloud,center}=this.source,{points,count:n}=cloud;
    const {cut,plot,f,visible}=ctx,{ids,xy}=cut;
    const band=plot.h&&y>=plot.y;
    const all=!band&&visible("points")&&!(data.pose.face&&visible("slice"));
    if(band?!cut.count:!all&&!visible("slice"))return null;
    let best=121,id=-1,depth=Infinity;
    const {k,rx,ry,rz}=f.P;
    for(let step=0;step<(all?n:ids.length);step++){
      const i=all?step:ids[step],a=i*4;
      const u=points[a]-center[0],v=points[a+1]-center[1],z=points[a+2]-center[2];
      const dx=band?plot.xAt(xy[i*2])-x:f.P.x+k*(u*rx[0]+v*rx[1])-x;
      if(Math.abs(dx)>11)continue;
      const dy=band?plot.zAt(points[a+2])-y:f.P.y-k*(u*ry[0]+v*ry[1]+z*ry[2])-y;
      const d=dx*dx+dy*dy;
      const t=band?Math.abs(xy[i*2+1]-cut.offset):u*rz[0]+v*rz[1]+z*rz[2];
      if(d<best-.25||d<=best&&t<depth){best=d;id=i;depth=t}
    }
    if(id<0)return null;
    const p=data.pose;
    const fraction=cut.high>cut.low?(xy[id*2+1]-cut.low)/(cut.high-cut.low):.5;
    return {at:Array.from(points.subarray(4*id,4*id+3)),level:-1,time:0,strip:0,
      angle:p.angle,thickness:p.thickness,cut:band||data.pose.face?p.cut:clamp(fraction,0,1),tag:"Point "+(id+1)};
  }
}
