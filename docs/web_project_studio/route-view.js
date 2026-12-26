import {frame,mono,vector,paintText,marker} from "../components/project/view.js";
import {clamp,lower} from "../components/scan/view.js";
import {TerrainMesh} from "../web_map_studio/terrain-mesh.js";
import {sampleAt} from "./route-source.js";

const distance=x=>x>=1000?(x/1000).toFixed(2)+" km":x.toFixed(1)+" m";
export function routeMoment(data,s){
  const {route,distance:m}=data.pose;
  return s.lines[route].name+"   /   "+distance(m);
}
export function plotSpace(h,show){
  return show?Math.min(h*.34,clamp(h*.245,116,195)):0;
}
function profile(c,ctx,data){
  const {line,plot,point}=ctx,{y,w,h,right,left}=plot,short=h<127;
  const top=y+(short?31:38),bottom=y+h-(short?19:24);
  const xAt=m=>left+m/line.length*(right-left);
  const range=Math.max(.01,line.max-line.min);
  const zAt=z=>bottom-(bottom-top)*(z-line.min)/range;
  const {distance:m}=data.pose,x=xAt(m),z=point.at[2];
  c.fillStyle="#080e12";c.fillRect(0,y,w,h);
  c.strokeStyle="#39464d";c.lineWidth=1;vector(c,0,y+.5,w,y+.5);
  const small=w<440;
  mono(c,small?9:10);c.fillStyle="#e1eaee";
  paintText(c,line.name.toUpperCase(),14,y+18,Math.max(60,w-(small?151:247)));
  c.fillStyle="#a6cdda";c.textAlign="right";
  const height=z===null?"No height":Math.round(z).toLocaleString("en-US")+" m";
  c.fillText((small||z===null?"":point.datum+"    ")+height,w-14,y+18);
  c.textAlign="left";
  for(let i=0;i<=4;i++){
    const px=left+(right-left)*i/4;
    c.strokeStyle="#24323b";c.lineWidth=.65;vector(c,px,top,px,bottom);
    if(!small||i%2===0){
      c.fillStyle="#8e9fa9";c.textAlign=i===0?"left":i===4?"right":"center";
      c.fillText(i===0?"0":distance(i/4*line.length),px,bottom+14);
    }
  }
  c.textAlign="right";
  for(let i=0;i<=2;i++){
    const v=top+(bottom-top)*i*.5;
    c.strokeStyle="#22313a";vector(c,left,v,right,v);
    if(i!==1&&line.seen){
      c.fillStyle="#98aeb8";paintText(c,String(Math.round(i?line.min:line.max)),left-7,v+3,left-10);
    }
  }
  if(line.seen){
    const grad=c.createLinearGradient(0,top,0,bottom);
    grad.addColorStop(0,"#89d9f86a");grad.addColorStop(1,"#3a76911e");
    const trace=new Path2D(),fill=new Path2D();
    let last=null;
    for(let i=0;i<line.height.length;i++){
      if(!Number.isFinite(line.height[i])){
        if(last!==null){fill.lineTo(last,bottom);fill.closePath();last=null}
        continue;
      }
      const u=xAt(line.station[i]),v=zAt(line.height[i]);
      if(last===null){trace.moveTo(u,v);fill.moveTo(u,bottom)}
      else trace.lineTo(u,v);
      fill.lineTo(u,v);last=u;
    }
    if(last!==null){fill.lineTo(last,bottom);fill.closePath()}
    c.fillStyle=grad;c.fill(fill);
    c.strokeStyle="#99c5d8";c.lineWidth=1.2;c.stroke(trace);
    c.save();c.beginPath();c.rect(left-1,top-1,x-left+1,bottom-top+2);c.clip();
    c.strokeStyle="#ffa063";c.lineWidth=1.65;c.stroke(trace);c.restore();
  }else{
    c.fillStyle="#9cabb5";c.textAlign="center";
    paintText(c,"Distance only · No heights",(right+left)/2,(top+bottom)/2,right-left-10);
  }
  c.strokeStyle="#ff8f4d";c.lineWidth=1;vector(c,x,top-4,x,bottom+3);
  if(z!==null)marker(c,x,zAt(z));
  c.textAlign="left";
}

// The terrain uses the same camera axes and raster centres as the paths.
// Use a software height mesh when the host has no WebGL 2 context.
function ground(c,terrain,f,mesh){
  const {grid,scale,origin,surface}=terrain;
  const {P,w,h,pose}=f,[cx,cy]=f.screen(...origin,f.center[2]);
  const k=P.k*scale,ca=Math.cos(pose.yaw),sa=-Math.sin(pose.yaw);
  const sb=Math.sin(pose.tilt),cb=Math.cos(pose.tilt);
  if(mesh?.gl&&!mesh.lost){
    mesh.draw(grid,{w,h,cx,cy,k,ca,sa,sb,cb,unit:1/scale},surface,c.getTransform().a,false);
    c.drawImage(mesh.canvas,0,0,w,h);
    return;
  }
  if(cb<.0001){
    c.transform(ca*k,sa*k,-sa*k,ca*k,cx,cy);
    c.drawImage(surface,-grid.w/2,-grid.h/2);
    return;
  }
  const d=c.getTransform().a,W=Math.round(w*d),H=Math.round(h*d);
  if(!W||!H)return;
  const bytes=terrain.rgba??=surface.getContext("2d").getImageData(0,0,grid.w,grid.h).data;
  const out=c.createImageData(W,H);
  const pixels=new Uint32Array(out.data.buffer),buffer=new Uint32Array(bytes.buffer);
  const depth=new Float32Array(W*H).fill(-Infinity);
  const step=Math.max(1,Math.floor(1/Math.max(.01,k*d)));
  const size=Math.min(8,Math.ceil(k*d*step*1.5)),r=Math.floor(size*.5);
  for(let j=0;j<grid.h;j+=step){
    const y=j+.5-grid.h*.5;
    for(let i=0;i<grid.w;i+=step){
      const index=j*grid.w+i,z=grid.z[index]/scale;
      if(!Number.isFinite(z))continue;
      const x=i+.5-grid.w*.5,v=sa*x+ca*y;
      const a=Math.round((cx+k*(ca*x-sa*y))*d)-r,b=Math.round((cy+k*(v*sb-z*cb))*d)-r;
      if(a>=W||b>=H||a+size<=0||b+size<=0)continue;
      const dz=v*cb+z*sb;
      for(let row=Math.max(0,b);row<Math.min(b+size,H);row++){
        for(let col=Math.max(0,a);col<Math.min(a+size,W);col++){
          const p=row*W+col;
          if(dz>depth[p]){depth[p]=dz;pixels[p]=buffer[index]}
        }
      }
    }
  }
  const layer=terrain.raster??=document.createElement("canvas");
  layer.width=W;layer.height=H;layer.getContext("2d").putImageData(out,0,0);
  c.drawImage(layer,0,0,w,h);
}

function trace(c,coords,ink,width,steps=coords.length,endpoint){
  if(!steps)return;
  c.beginPath();
  let open=false;
  for(let i=0;i<steps;i+=2){
    if(!Number.isFinite(coords[i+1])){open=false;continue}
    if(open)c.lineTo(coords[i],coords[i+1]);else c.moveTo(coords[i],coords[i+1]);
    open=true;
  }
  if(endpoint&&open)c.lineTo(...endpoint);
  c.strokeStyle="#07151be6";c.lineWidth=width+2.35;c.stroke();
  c.strokeStyle=ink;c.lineWidth=width;c.stroke();
}
function bead(c,pos,ink,size){
  if(!Number.isFinite(pos[1]))return;
  c.beginPath();c.arc(pos[0],pos[1],size,0,Math.PI*2);
  c.fillStyle=ink;c.fill();c.lineWidth=1.6;c.strokeStyle="#071017";c.stroke();
}

export class RouteLayer{
  constructor(refresh,software){this.refresh=refresh;this.software=software}
  install(source){
    if(this.mesh)this.mesh.grid=null;
    this.source=source;
    if(source?.terrain&&!this.software&&!this.mesh)try{
      this.mesh=new TerrainMesh(document.createElement("canvas"),this.refresh);
    }catch{this.software=true}
  }
  begin(data,plan,w,h,legend){
    const {pose}=data,s=this.source,line=s.lines[pose.route],point=sampleAt(s,pose);
    const visible=role=>plan.some(r=>r.role===role&&r.alpha);
    const extra=plotSpace(h,legend&&visible("profile"));
    const f=frame(pose,w,h-extra,s.span,s.center,.99);
    const plot={h:extra,y:f.h,w,left:w<440?39:56,right:w-17};
    // A route without Z stays useful as an XY plan. In an oblique view,
    // break a partial trace wherever height is unknown. Never join a
    // known elevation to a synthetic floor at the edge of the DEM.
    const overhead=Math.abs(f.P.ry[2])<1e-7;
    const position=n=>{
      if(n.route!==pose.route&&!visible("network"))return null;
      if(n.at[2]===null&&!overhead&&s.lines[n.route].seen)return null;
      return f.screen(...s.plane(n.at[0],n.at[1]),n.at[2]??s.center[2]);
    };
    const paths=s.lines.map((l,i)=>{
      if(i!==pose.route&&!visible("network"))return null;
      const coords=new Float64Array(l.xy.length),{x,y,k,rx,ry}=f.P;
      for(let j=0;j<l.station.length;j++){
        const u=l.xyLocal[j*2]-s.center[0],v=l.xyLocal[j*2+1]-s.center[1];
        const z=overhead||!l.seen?0:l.height[j]-s.center[2];
        coords[j*2]=x+k*(u*rx[0]+v*rx[1]);
        coords[j*2+1]=y-k*(u*ry[0]+v*ry[1]+z*ry[2]);
      }
      return coords;
    });
    return {f,position,visible,point,plot,line,paths,floor:s.lo[2]};
  }
  draw(c,ctx,layer,data){
    const {f,paths,point,position,line,plot}=ctx,{route,distance:m}=data.pose;
    c.lineJoin="round";c.lineCap="round";
    switch(layer.role){
      case "profile":if(plot.h)profile(c,ctx,data);break;
      case "terrain":if(this.source.terrain)ground(c,this.source.terrain,f,this.mesh);break;
      case "network":{
        for(const [i,points] of paths.entries())if(i!==route&&points)trace(c,points,"#9bdff3",1.45);
        break;
      }
      case "path":{
        const coords=paths[route];
        trace(c,coords,"#fcf5e6",2.3);
        bead(c,coords,"#fff4d6",3.8);
        bead(c,coords.subarray(-2),"#fff4d6",3.8);
        break;
      }
      case "progress":{
        const end=lower(line.station,m),pos=position(point);
        trace(c,paths[route],"#ff8847",2.8,end*2,pos);
        if(!pos)break;
        bead(c,pos,"#ff8239",6);
        c.strokeStyle="#fff1c6";c.lineWidth=.9;c.beginPath();c.arc(pos[0],pos[1],9.5,0,Math.PI*2);c.stroke();
        if(f.w>450){
          const x=pos[0],y=pos[1];
          const tag=distance(m)+(point.at[2]===null?"":"  /  "+Math.round(point.at[2])+" m");
          mono(c);const width=c.measureText(tag).width+18;
          const left=x+16+width>f.w-9?x-16-width:x+16;
          c.fillStyle="#0c1419f7";c.fillRect(left,y-12,width,24);
          c.fillStyle="#ff995e";c.fillText(tag,left+9,y+4);
        }
        break;
      }
    }
  }
  pick(ctx,x,y,data){
    const {plot,line,visible,paths}=ctx;
    let distance,route=data.pose.route;
    if(plot.h&&y>=plot.y){
      distance=clamp((x-plot.left)/(plot.right-plot.left),0,1)*line.length;
    }else{
      let best=14**2;
      for(const [i,coords] of paths.entries()){
        if(!coords||i===data.pose.route&&!visible("path")&&!visible("progress"))continue;
        const s=this.source.lines[i].station;
        for(let k=2;k<coords.length;k+=2){
          const ax=coords[k-2],ay=coords[k-1],dx=coords[k]-ax,dy=coords[k+1]-ay;
          if(!Number.isFinite(dy))continue;
          const t=clamp(((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy||1),0,1);
          const d2=(x-ax-t*dx)**2+(y-ay-t*dy)**2;
          if(d2<best){
            const m=s[k/2-1]+t*(s[k/2]-s[k/2-1]);
            if(i===data.pose.route&&!visible("path")&&m>data.pose.distance)continue;
            best=d2;distance=m;route=i;
          }
        }
      }
    }
    if(distance==null)return null;
    const note=sampleAt(this.source,{route,distance});
    note.tag=this.source.lines[route].name.slice(0,72);
    return note;
  }
}
