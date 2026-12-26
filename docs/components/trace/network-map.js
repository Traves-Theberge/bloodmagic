import {sectionFrame,drawSection,timePaths,timeSlice} from "./section.js";
import {pointAt,clamp,clock} from "./network.js";
import {paper,focus,blue,shadow,drawing,path,stroke,dot,glow,part,labels,segment,heading,dataFont,fitText} from "./drawing.js";

// Compute the home framing in projected units. Keep that scale and pivot
// fixed when orbiting, even when a tall route goes edge on.
const extents=new WeakMap();
function framing(net,mode,box){
  let saved=extents.get(net);
  if(!saved){saved=new Map();extents.set(net,saved)}
  const key=[mode.yaw,mode.tilt,mode.spread,box].join("/");
  if(saved.has(key))return saved.get(key);
  const {yaw,tilt,spread}=mode,u=Math.cos(yaw),v=Math.sin(yaw),s=Math.sin(tilt),c=Math.cos(tilt);
  const unit=Math.max(net.bounds.width,net.bounds.height,1),level=spread*.264*unit;
  let l=Infinity,r=-Infinity,a=Infinity,b=-Infinity;
  for(const line of net.lines){
    const depth=layer(line.index,net.lines.length,level);
    for(const [x,y] of line.pts){
      const east=x*u-y*v,up=(x*v+y*u)*s;
      l=Math.min(l,east);r=Math.max(r,east);
      a=Math.min(a,up+depth*c);b=Math.max(b,up+(level*.9+unit*.046*spread)*c);
    }
  }
  // An indoor example can have walls and loading bays beyond its stops.
  // The city keeps a tighter crop around the routes.
  if(box){
    const [x0,y0,x1,y1,height]=box;
    for(const x of [x0,x1])for(const y of [y0,y1]){
      const east=x*u-y*v,up=(x*v+y*u)*s+level*.9*c;
      l=Math.min(l,east);r=Math.max(r,east);
      a=Math.min(a,up);b=Math.max(b,up+height*(1-spread*.21)*c);
    }
  }
  const mid=(l+r)/2,centre=(a+b)/2;
  const north=net.bounds.x*v+net.bounds.y*u;
  const result={x:mid*u+north*v,y:north*u-mid*v,z:centre-north*s,
    width:Math.max(r-l,.02*unit),height:Math.max(b-a,.02*unit)};
  if(saved.size>=8)saved.clear();
  saved.set(key,result);
  return result;
}
const layer=(i,n,d)=>-d*(.10+.49*i/Math.max(1,n-1));
export const cityPose={yaw:.48,tilt:.497,spread:0};
export const splitPose={yaw:.55,tilt:.216,spread:1};
export function viewFrame(net,state,w,h,left,box=null){
  const {yaw,tilt,zoom,x,y,spread,diagram}=state;
  const u=Math.cos(yaw),v=Math.sin(yaw),s=Math.sin(tilt),c=Math.cos(tilt);
  const width=w-left,unit=Math.max(net.bounds.width,net.bounds.height,1);
  const level=spread*.264*unit;
  const from=framing(net,state.orient??cityPose,box),to=framing(net,splitPose,box);
  const small=w<760,top=small?89:Math.min(39,h*.08),bottom=small?47:Math.min(56,h*.083);
  const innerH=Math.max(60,h-top-bottom);
  const fit=m=>Math.min(width*(small?.87:.91)/m.width,innerH/m.height);
  const base=fit(from)+(fit(to)-fit(from))*spread;
  const scale=base*zoom;
  const ax=from.x+(to.x-from.x)*spread,ay=from.y+(to.y-from.y)*spread;
  const cx=left+width*(.5+x)-scale*(ax*u-ay*v);
  const cy=top+innerH/2+y*h+scale*((ax*v+ay*u)*s+from.z+(to.z-from.z)*spread);
  const frame={w,h,u,v,s,c,scale,cx,cy,level,lift:level*.9,height:1-spread*.21,
    unit,width,left,diagram,wire:state.wire,top,bottom,solo:state.solo,compact:state.compact,run:state.run,positions:net.positions};
  return state.temporal?sectionFrame(frame,state):frame;
}

export function layoutPaths(kernel,net,f){
  const {w,h,u,v,s,c,cx,cy,scale,level,left,diagram}=f;
  const n=net.lines.length;
  const top=f.compact?0:w<760?99:Math.min(h*.24,142);
  const row=f.compact?h:(h-top-(w<760?53:26))/(f.solo?1:n);
  return net.lines.map(line=>{
    const depth=layer(line.index,n,level);
    const pts=line.pts,screen=new Float64Array(pts.length*3);
    for(let i=0;i<pts.length;i++){
      const [x,y]=pts[i];
      screen[i*3]=cx+(x*u-y*v)*scale;
      screen[i*3+1]=cy-((x*v+y*u)*s+depth*c)*scale;
      screen[i*3+2]=line.dist[i];
    }
    const ty=top+row*(f.solo?.5:line.index+.5);
    const axis=f.compact?[18,ty,w-18,ty]:[left+42,ty,w-(w<620?28:57),ty];
    const route={line,points:kernel.unfold(screen,axis,diagram),depth,row,ty};
    if(line===f.active)timePaths(net,route,f,f.run);
    return route;
  });
}

function track(c,points,selected){
  path(c,points);
  stroke(c,"#03080bca",selected?7:3);
  if(selected){
    stroke(c,"#f5712526",14);
    stroke(c,"#ff761e42",7);
    stroke(c,"#ff7a2d",3.5);
    stroke(c,"#ffdec1",1.2);
  }else{
    stroke(c,"#85c7da41",4);
    stroke(c,"#a0cbd6b3",1.25);
  }
}

function shaft(c,x,y,z,active){
  const color=active?focus:blue;
  c.setLineDash([2,4]);
  segment(c,x,y,x,z,color+(active?"b9":"52"));
  c.setLineDash([]);
  c.beginPath();c.ellipse(x,z,active?12:5,active?5:2.5,0,0,2*Math.PI);
  stroke(c,color+(active?"b0":"78"),1);
  dot(c,x,z,1.75,color);
}

// End labels take priority on a narrow chart. Neighbouring labels can
// share the space above and below a route but can never cover one another.
function stationNames(c,route,selected,w){
  const {line,points,row,ty}=route;
  if(row<36&&!selected)return;
  const n=line.stops.length,compact=w<760;
  const list=[0,n-1,...Array.from({length:n-2},(_,i)=>i+1)];
  const regions=[[],[]];
  c.font=dataFont(compact?10:11);
  c.fillStyle=selected?paper:"#aac0c8";
  c.textAlign="left";
  for(const i of list){
    const stop=line.stops[i],x=points[stop.vertex*3],end=i===n-1;
    const label=fitText(c,stop.name,Math.min(192,(points[points.length-3]-points[0])*.41));
    const width=c.measureText(label).width;
    const a=end?x-width:i===0?x:clamp(x-width/2,points[0],w-width-15);
    for(let j=0;j<(row>58?2:1);j++){
      if(regions[j].some(([l,r])=>r+8>a&&l<a+width+8))continue;
      const y=ty+(j?1:-1)*Math.min(selected?26:16,Math.max(12,row*.32));
      c.fillText(label,a,y);
      regions[j].push([a,a+width]);
      break;
    }
  }
}

function vehicle(c,points,d,run,active,chosen,trails){
  const [x,y]=pointAt(points,d);
  const tint=active?focus:blue;
  const dir=run.reverse?-1:1;
  const a=pointAt(points,d-1),b=pointAt(points,d+1);
  const angle=Math.atan2(b[1]-a[1],b[0]-a[0])+(run.reverse?Math.PI:0);
  if(trails){
    const start=run.calls[0].stop.d;
    const tail=d-dir*Math.min(Math.abs(start-d),run.line.length*(chosen?.068:.038));
    const [tx,ty]=pointAt(points,tail);
    const g=c.createLinearGradient(tx,ty,x,y);
    g.addColorStop(0,tint+"00");g.addColorStop(1,tint);
    part(c,points,tail,d);
    stroke(c,g,chosen?6:2.6);
  }
  glow(c,x,y,chosen?40:active?17:10,tint);
  c.save();c.translate(x,y);c.rotate(angle);
  const k=chosen?1.45:active?1:.84;
  c.scale(k,k);
  c.fillStyle=shadow;c.fillRect(-7,-3,14,6);
  c.fillStyle=chosen?paper:tint;
  c.fillRect(-6,-1.85,4.8,3.7);c.fillRect(0,-1.85,5.5,3.7);
  c.beginPath();c.moveTo(8,-3.2);c.lineTo(12,0);c.lineTo(8,3.2);
  stroke(c,chosen?paper:tint,1.3);
  c.restore();
  if(chosen){
    dot(c,x,y,18,null,focus,1.5);dot(c,x,y,23,null,"#ffb4816e",.8);
  }
  return [x,y];
}

export function paintRoutes(canvas,net,state,frame,layout,blocked,dpr){
  const {w,h,diagram,level,lift,scale,c,temporal=0}=frame;
  const ctx=drawing(canvas,w,h,dpr);
  const selected=state.run,positions=net.positions,chosen=layout[selected.line.index];
  const order=layout.filter(r=>r!==chosen);order.push(chosen);
  const targets=[];
  if(chosen.section){
    timeSlice(chosen,state.time);
    drawSection(ctx,chosen,state,frame);
  }
  const reserve=blocked.slice();
  for(const stop of chosen.line.stops){
    const [x,y]=pointAt(chosen.points,stop.d);
    reserve.push([x-12,y-10,x+12,y+10]);
  }
  const label=labels(ctx,w,h,reserve);
  const flat=diagram>.96;
  if(level>5&&diagram<.9){
    ctx.globalAlpha=clamp(level/(frame.unit*.15),0,1)*(1-diagram);
    const high=chosen.points.slice();
    for(let i=1;i<high.length;i+=3)high[i]-=(lift-chosen.depth)*scale*c;
    path(ctx,high);
    ctx.setLineDash([1,4]);stroke(ctx,"#ffa568ad",1.2);ctx.setLineDash([]);
    for(const route of order){
      const active=route===chosen;
      if(!active&&(state.solo||temporal>=.98))continue;
      for(const s of route.line.stops){
        const [x,y]=pointAt(route.points,s.d);
        shaft(ctx,x,y,y-(lift-route.depth)*scale*c,active);
      }
    }
    ctx.globalAlpha=1;
  }
  const markers=[];
  for(const route of order){
    const {points,line}=route,active=route===chosen;
    if(!active&&(state.solo||temporal>=.98))continue;
    ctx.globalAlpha=active?1:flat?.95:.85*(1-temporal);
    if(active&&temporal>.8){
      path(ctx,points);
      stroke(ctx,"#f3792528",8);
      ctx.setLineDash([6,3]);stroke(ctx,"#ff995ca8",1.2);ctx.setLineDash([]);
    }else track(ctx,points,active);
    if(flat&&!frame.compact){
      ctx.font=heading(clamp(route.row-1,10,16));ctx.fillStyle=active?focus:blue;
      ctx.textAlign="right";ctx.fillText(fitText(ctx,line.id,36),points[0]-15,route.ty);
      ctx.textAlign="left";
    }
    for(const s of line.stops){
      const [x,y]=pointAt(points,s.d);
      dot(ctx,x,y,active?5.5:3,shadow,active?focus:blue,active?1.75:1);
      dot(ctx,x,y,active?2:1,active?paper:blue);
      targets.push({x,y,line,stop:s});
    }
    if(flat&&state.marks)stationNames(ctx,route,active,w);
    // Dense schedules often share a station or platform. Keep selection
    // exact even when several markers coincide in a single screen cell.
    const occupied=line.runs.length>128?new Set():null;
    for(const run of line.runs){
      const d=positions[run.index*3];
      if(d<0)continue;
      if(occupied&&run!==selected){
        const [x,y]=pointAt(points,d);
        if(x< -30||x>w+30||y< -30||y>h+30)continue;
        const key=(Math.round(x/5)*65536+Math.round(y/5))*2+Number(run.reverse);
        if(occupied.has(key))continue;
        occupied.add(key);
      }
      markers.push({run,d,route});
    }
  }
  ctx.globalAlpha=1;
  markers.sort((a,b)=>Number(a.run===selected)-Number(b.run===selected));
  let probe;
  for(const {run,d,route} of markers){
    const [x,y]=vehicle(ctx,route.points,d,run,route===chosen,run===selected,state.trails);
    if(run===selected)probe=[x,y];
    targets.push({x,y,line:run.line,run});
  }
  if(!flat&&state.marks&&diagram<.63){
    if(chosen.section)reserve.push([w-(w<700?55:90),0,w,h]);
    if(probe){
      const i=selected.index*3,stop=selected.calls[positions[i+2]];
      const at=positions[i+1]===positions[i+2];
      const [x,y]=pointAt(chosen.points,stop.stop.d);
      const arrival=clock(stop.arrival);
      if(!at){
        dot(ctx,x,y,8,shadow,focus,1.5);
        dot(ctx,x,y,3,paper);
      }
      const place=x<12||x>w-12||y<16||y>h-16?probe:[x,y];
      const box=label(...place,stop.stop.name.toUpperCase(),(at?"AT STOP":"NEXT")+"  /  "+arrival,true);
      if(box)targets.push({x,y,line:chosen.line,stop:stop.stop,box,label:true});
    }
    for(const stop of chosen.line.stops){
      const [x,y]=pointAt(chosen.points,stop.d);
      if(probe&&stop===selected.calls[positions[selected.index*3+2]].stop)continue;
      if(x<3||y<3||x>w-3||y>h-3)continue;
      const box=label(x,y,stop.name);
      if(box)targets.push({x,y,line:chosen.line,stop,box,label:true});
    }
  }
  return targets;
}
