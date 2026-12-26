import {clamp,clock,pointAt} from "./network.js";
import {segment,dot,glow,stroke,path,focus,blue,paper,shadow,dataFont} from "./drawing.js";

const poses=new WeakMap();
export function timePose(line){
  if(poses.has(line))return poses.get(line);
  const [x,y]=line.pts[0],[x1,y1]=line.pts.at(-1);
  const yaw=.28-Math.atan2(y1-y,x1-x);
  const pose={yaw,tilt:.187,spread:0};
  poses.set(line,pose);
  return pose;
}

// The city is the zero plane. Clock time increases downwards in screen
// space. Its scale is independent of the map's horizontal magnification.
export function sectionFrame(frame,state){
  const line=state.run.line,home=timePose(line);
  const {u,v,s,w,h,left,width,top,bottom}=frame;
  const u0=Math.cos(home.yaw),v0=Math.sin(home.yaw),s0=Math.sin(home.tilt);
  let l=Infinity,r=-Infinity,a=Infinity,b=-Infinity;
  for(const [x,y] of line.pts){
    const i=x*u0-y*v0,j=x*v0+y*u0;
    l=Math.min(l,i);r=Math.max(r,i);a=Math.min(a,j);b=Math.max(b,j);
  }
  const inner=h-top-bottom,margin=w<650?51:97;
  const scale=state.zoom*Math.min((width-margin)*.88/Math.max(r-l,.1),inner*.169/(Math.max(.1,b-a)*s0));
  const px=((l+r)*u0+(a+b)*v0)/2,py=((a+b)*u0-(l+r)*v0)/2;
  const x=left+(width-margin)*.5+width*state.x;
  const y=top+inner*.287+h*state.y;
  const mix=(a,b)=>a+(b-a)*state.temporal;
  frame.cx=mix(frame.cx,x-scale*(px*u-py*v));
  frame.cy=mix(frame.cy,y+scale*(px*v+py*u)*s);
  frame.scale=mix(frame.scale,scale);
  frame.clockY=y;
  frame.span=inner*.583*state.temporal;
  frame.temporal=state.temporal;
  frame.active=line;
  return frame;
}

// Keep the longitudinal bends and every real stop. A draw never invents
// extra samples between arrivals. Limit background paths on very big files.
export function timePaths(net,route,frame,selected){
  const start=net.min,end=net.max,rate=frame.span/(end-start);
  const base=route.points.slice(),line=route.line;
  const budget=Math.max(1,Math.floor(280000/(line.pts.length+line.stops.length)));
  const skip=Math.ceil(line.runs.length/budget);
  const runs=skip>1?line.runs.filter((r,i)=>r===selected||i%skip===0):line.runs;
  const curves=runs.map(run=>({run,track:net.schedule.section(run.index,base,start,rate)}));
  route.section={base,start,end,rate,curves,sparse:skip>1};
}

export function timeSlice(route,time){
  const {base,start,rate}=route.section,offset=(time-start)*rate;
  for(let j=1;j<base.length;j+=3)route.points[j]=base[j]+offset;
}

export function drawSection(ctx,route,state,frame){
  const {base,start,end,rate,curves,sparse}=route.section;
  const {w,h,clockY,span,temporal}=frame;
  const {run,time}=state,small=w<700;
  const anchor=w-(small?43:72);
  const xClock=t=>clockY+rate*(t-start);
  const height=span;
  ctx.save();ctx.globalAlpha=temporal;
  const overlay=ctx.createLinearGradient(0,Math.max(0,clockY-h*.22),0,clockY+h*.17);
  overlay.addColorStop(0,"#06090b00");overlay.addColorStop(.58,"#06090b73");overlay.addColorStop(1,"#06090bf0");
  ctx.fillStyle=overlay;ctx.fillRect(0,0,w,h);
  ctx.beginPath();
  for(let i=0;i<base.length;i+=3)ctx.lineTo(base[i],base[i+1]);
  for(let i=base.length-3;i>=0;i-=3)ctx.lineTo(base[i],base[i+1]+height);
  ctx.closePath();ctx.fillStyle="#31435030";ctx.fill();
  path(ctx,base);stroke(ctx,"#030507",6);stroke(ctx,"#a2c8cfb8",1.6);
  const step=[1,5,10,15,30,60,120,180,300,600,900,1200,1800,3600,7200,14400,28800,57600,86400]
    .find(d=>(end-start)/d<=Math.max(2,Math.min(10,height/30)))||86400;
  ctx.font=dataFont(small?9:11);ctx.fillStyle="#9eafb7";ctx.textAlign="left";
  segment(ctx,anchor,clockY,anchor,clockY+span,"#66747d");
  for(let t=Math.ceil(start/step)*step;t<=end;t+=step){
    const y=xClock(t);
    ctx.save();ctx.translate(0,y-clockY);
    path(ctx,base);stroke(ctx,"#95c6d63d",.8);
    ctx.restore();
    segment(ctx,anchor-5,y,anchor,y,"#adc0c9");
    if(Math.abs(y-xClock(time))>13)ctx.fillText(clock(t,step>=60),anchor+6,y);
  }
  const y=xClock(time);
  segment(ctx,anchor-14,y,anchor+2,y,focus,2);
  ctx.fillStyle=focus;ctx.fillText(clock(time,small),anchor+5,y);
  if(!small){
    ctx.fillText("TIME ↓",anchor+3,clockY-26);
    if(sparse)ctx.fillText("Sampled context",anchor-65,clockY+span+30);
  }
  const shift=(time-start)*rate;
  for(const stop of route.line.stops){
    const [x,y]=pointAt(base,stop.d);
    segment(ctx,x,y,x,y+height,"#adcddd70");
    dot(ctx,x,y,3,shadow,blue,1);
    dot(ctx,x,y+height,2,blue);
  }
  ctx.save();ctx.translate(0,height);path(ctx,base);stroke(ctx,"#adc1cf85",1);ctx.restore();
  for(const r of curves){
    if(r.run===run)continue;
    path(ctx,r.track);
    stroke(ctx,r.run.reverse===run.reverse?"#8ec8deab":"#8c9eaa73",1.15);
  }
  const current=curves.find(r=>r.run===run);
  if(current){
    path(ctx,current.track);
    stroke(ctx,"#080d12",6);stroke(ctx,"#f6742640",12);
    stroke(ctx,"#ff741f",3.6);stroke(ctx,"#ffdcb1",1.2);
    for(const {arrival,departure,stop} of run.calls){
      const [x,y]=pointAt(base,stop.d);
      const offset=(arrival-start)*rate;
      dot(ctx,x,y+offset,3,shadow,focus,1.3);
      if(departure>arrival)segment(ctx,x,y+offset,x,y+(departure-start)*rate,paper,2);
    }
  }
  for(const r of route.line.runs){
    const d=frame.positions[r.index*3];
    if(d<0)continue;
    const [x,y]=pointAt(base,d),main=r===run;
    ctx.setLineDash([3,4]);
    segment(ctx,x,y,x,y+shift,main?"#ff9c57":"#cfac8955",main?1.4:1);
    ctx.setLineDash([]);
    glow(ctx,x,y,main?25:12,focus);dot(ctx,x,y,main?4:2,paper);
  }
  ctx.restore();
}
