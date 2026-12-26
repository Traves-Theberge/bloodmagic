import {GroundView} from "../web_blueprint_studio/ground-view.js";
import {heightOn} from "../web_blueprint_studio/facility-field.js";
import {routeTypes} from "../web_blueprint_studio/routes.js";
import {frame,path} from "../components/project/view.js";

// Cut the actual elevation lattice into metre contours. Keep these
// independent of the imagery and relief so their order can be changed.
function isolines(grid){
  const {x,y,cell,w,h,heights}=grid;
  const groups=[[],[]];
  for(let j=1;j<h;j++)for(let i=1;i<w;i++){
    const k=j*w+i;
    const a=x+(i-1)*cell,b=y+(j-1)*cell;
    const corners=[[a,b,heights[k-w-1]],[a+cell,b,heights[k-w]],[a+cell,b+cell,heights[k]],[a,b+cell,heights[k-1]]];
    const lo=Math.min(...corners.map(p=>p[2])),hi=Math.max(...corners.map(p=>p[2]));
    for(let t=Math.ceil(lo);t<hi;t++){
      const out=groups[Number(t%5===0)];
      // Split on the same diagonal as the surface mesh.
      for(const edges of [[0,1,2],[0,2,3]]){
        for(let e=0;e<3;e++){
          const p=corners[edges[e]],q=corners[edges[(e+1)%3]];
          if((p[2]<=t)===(q[2]<=t))continue;
          const f=(t-p[2])/(q[2]-p[2]);
          out.push(p[0]+(q[0]-p[0])*f,p[1]+(q[1]-p[1])*f,t);
        }
      }
    }
  }
  return groups.map(values=>Float64Array.from(values));
}
function linework(c,p,start,end){
  c.beginPath();
  for(let i=start;i<end;i+=6){
    c.moveTo(p[i],p[i+1]);c.lineTo(p[i+3],p[i+4]);
  }
  c.stroke();
}
function indexed(c,p,indices){
  c.beginPath();
  for(let j=0;j<indices.length;j++){
    const i=indices[j];
    c.moveTo(p[i],p[i+1]);c.lineTo(p[i+3],p[i+4]);
  }
  c.stroke();
}
function style(part,level){
  const tiers=[[],[],[],[]],devices=new Map();
  for(let i=0;i<part.structure;i++){
    const line=level.strokes[part.owners[i]];
    const tier=line.detail?0:line.overhead?1:line.role==="deck"?3:2;
    tiers[tier].push(i*6);
  }
  for(const d of part.devices){
    const key=d.type.group==="opening"?"doors":"devices";
    const tint=key==="doors"?"#ffac65":d.type.color;
    if(!devices.has(tint))devices.set(tint,{key,indices:[],tint});
    const {indices}=devices.get(tint);
    for(let j=d.first;j<d.first+d.count;j++)indices.push(j*6);
  }
  const decks=part.paths.filter(line=>line.role==="deck"&&line.points.length>3&&
    line.points[0][0]===line.points.at(-1)[0]&&line.points[0][1]===line.points.at(-1)[1]);
  return {tiers,devices,decks};
}
function route(c,f,r,grid){
  const boundary=r.kind==="boundary",points=[];
  for(let i=1;i<r.points.length;i++){
    const a=r.points[i-1],b=r.points[i];
    const n=grid?Math.min(1024,Math.max(1,Math.ceil(Math.hypot(a[0]-b[0],a[1]-b[1])/grid.cell))):1;
    for(let j=i===1?0:1;j<=n;j++){
      const x=a[0]+(b[0]-a[0])*j/n,y=a[1]+(b[1]-a[1])*j/n;
      points.push(f.screen(x,y,(grid?heightOn(grid,x,y)??0:0)-r.depth));
    }
  }
  c.lineWidth=boundary?1:2;c.strokeStyle=routeTypes[r.kind].color;
  if(boundary)c.setLineDash([7,5]);
  path(c,points);c.stroke();
  c.setLineDash([]);
}
function floor(c,f,style,part,level,z,points){
  const {tiers,decks}=style;
  c.lineJoin="round";
  // Trace real closed deck outlines only. No inferred floor envelope
  // bridges atria, offset storeys or missing external references.
  const at=(x,y)=>f.screen(x,y,z+level.z);
  c.fillStyle="#071219ce";
  for(const deck of decks){
    path(c,deck.points.map(p=>at(...p)));c.fill();
  }
  const fine=Math.min(1,Math.max(.32,f.v.k*.034));
  c.lineWidth=.48+fine*.24;
  c.strokeStyle="rgba(155,202,222,"+(fine*.45+.3)+")";indexed(c,points,tiers[0]);
  c.strokeStyle="#87afc5b6";c.lineWidth=.76;indexed(c,points,tiers[1]);
  c.strokeStyle="#c8e7f2bd";c.lineWidth=.85;indexed(c,points,tiers[2]);
  c.strokeStyle="#effaffee";c.lineWidth=1.25;indexed(c,points,tiers[3]);
}
const movedZ=(pose,i)=>i<0?0:pose.gap*i;
export function siteFrame(site,pose,w,h){
  const [a,b,u,v]=site.b,xy=Math.hypot(u-a,v-b);
  const visible=site.doc.levels.map((l,i)=>l.z+l.height+movedZ(pose,i));
  const top=Math.max(...visible),height=top-site.base;
  const center=[(a+u)/2,(b+v)/2,(top+site.base)/2];
  const cross=Math.abs((u-a)*Math.sin(pose.yaw))+Math.abs((v-b)*Math.cos(pose.yaw));
  const k=Math.min(w*.91/Math.max(.01,xy),h*.88/Math.max(.01,cross*Math.sin(pose.tilt)+height*Math.cos(pose.tilt)));
  const span=[u-a,v-b,height];
  const factor=k*Math.hypot(...span)/Math.min(w*.93,h*1.32);
  return frame(pose,w,h,span,center,factor);
}

export class SiteLayer{
  constructor(kernel){
    this.kernel=kernel;
    this.ground=new GroundView();
  }
  install(site){
    this.site=site;
    this.ground.install(site?.grid);
    this.contours=site?.grid?isolines(site.grid):null;
    this.appearance=site?.parts.map((p,i)=>style(p,site.doc.levels[i]));
  }
  begin(f,plan){
    const projected=new Map();
    const active=new Map(plan.filter(r=>r.role==="floor").map(r=>[r.level,r.alpha]));
    const placed=(i)=>{
      if(!projected.has(i)){
        const xyz=this.site.parts[i].xyz;
        const offset=movedZ(f.pose,i)*f.v.k*Math.cos(f.pose.tilt);
        const camera={...f.camera,y:f.camera.y-offset};
        if(xyz.length<=3000000)projected.set(i,this.kernel.project(camera,xyz));
        else{
          const p=new Float64Array(xyz.length);
          for(let j=0;j<p.length;j+=3000000)p.set(this.kernel.project(camera,xyz.subarray(j,j+3000000)),j);
          projected.set(i,p);
        }
      }
      return projected.get(i);
    };
    return {placed,active,position:note=>note.level>=0&&!active.get(note.level)?null:
      f.screen(note.at[0],note.at[1],note.at[2]+movedZ(f.pose,note.level))};
  }
  draw(c,f,layer,ctx){
    const {role,level:i}=layer,{parts,doc,grid}=this.site;
    if(role==="floor"){
      floor(c,f,this.appearance[i],parts[i],doc.levels[i],movedZ(f.pose,i),ctx.placed(i));
    }else if(role==="doors"||role==="devices"){
      for(let j=0;j<parts.length;j++){
        if(!ctx.active.get(j))continue;
        c.save();
        // Avoid applying the shared structure opacity twice.
        const storey=ctx.active.get(j);
        c.globalAlpha=Math.min(c.globalAlpha,storey);c.lineWidth=role==="doors"?1.02:1.14;
        for(const {indices,key,tint} of this.appearance[j].devices.values()){
          if(role!==key)continue;
          c.strokeStyle=tint;indexed(c,ctx.placed(j),indices);
        }
        c.restore();
      }
    }else if(role==="routes"||role==="boundary"){
      for(const r of doc.context||[])if((r.kind==="boundary")===(role==="boundary"))route(c,f,r,grid);
    }else if(grid&&role==="contours"){
      for(const [j,xyz] of this.contours.entries()){
        c.lineWidth=j?1:.6;c.strokeStyle=j?"#80aebf":"#58879c";
        const p=this.kernel.project(f.camera,xyz);
        linework(c,p,0,p.length);
      }
    }else if(grid&&["terrain","cloud","aerial"].includes(role)){
      this.ground.draw(c,f,{terrain:role!=="cloud",points:role==="cloud",imagery:role==="aerial",
        contours:false,bare:false,opacity:1});
    }
  }
  pick(f,plan,x,y,selected){
    const active=new Map(plan.filter(r=>r.role==="floor").map(r=>[r.level,r.alpha]));
    const shown=role=>plan.some(r=>r.role===role&&r.alpha);
    let best=12**2,hit=null;
    for(const [level,weight] of active){
      if(!weight)continue;
      for(const d of this.site.parts[level].devices){
        if(!shown(d.type.group==="opening"?"doors":"devices"))continue;
        const [u,v,z]=d.anchor;
        const [a,b]=f.screen(u,v,z+movedZ(f.pose,level)),r=(x-a)**2+(y-b)**2;
        if(r<best){
          best=r;hit={at:[u,v,z],level,tag:d.item.tag,detail:d.type.name,strip:0,time:0};
        }
      }
    }
    if(hit)return hit;
    const level=active.get(selected)?selected:-1;
    const z=this.site.doc.levels[level]?.z??0;
    const a=this.kernel.anchor(f.camera,x,y,z+movedZ(f.pose,level));
    return a?{at:[a[0],a[1],z],level,strip:0,time:0}:null;
  }
}
