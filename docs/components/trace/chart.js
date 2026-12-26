import {clamp,clock} from "./network.js";
import {drawing,focus,paper,blue,stroke,segment,path,dot,glow,fitText,dataFont} from "./drawing.js";

// A standalone distance/time chart. Never infer a trip between two runs.
// The arrival and departure at a stop share a vertical coordinate.
function background(canvas,net,run,start,end,w,h,dpr){
  const c=drawing(canvas,w,h,dpr),{line}=run;
  c.font=dataFont(w<660?10:12);
  const left=Math.min(w*.3,w<660?121:208,Math.max(86,...line.stops.map(s=>c.measureText(s.name).width+24)));
  const right=Math.max(left+1,w-16),top=13,bottom=Math.max(15,h-30);
  const xt=t=>left+(t-start)/(end-start)*(right-left);
  const yt=d=>top+d/line.length*(bottom-top);
  const grid=clamp(Math.floor((right-left)/65),2,12),step=[1,5,10,15,30,60,120,180,300,600,900,1200,1800,3600,7200,14400,28800,57600,86400]
    .find(v=>(end-start)/v<=grid)||86400;
  let last=-Infinity;
  for(const stop of line.stops){
    const y=yt(stop.d);
    segment(c,left,y,right,y,"#29333a");
    if(y-last>12){
      c.fillStyle="#b5c3c9";c.fillText(fitText(c,stop.name,left-13),0,y);last=y;
    }
  }
  for(let t=Math.ceil(start/step)*step;t<=end;t+=step){
    const x=xt(t);
    segment(c,x,top,x,bottom,"#303940",.8);
    const tick=clock(t,step>=60);
    const width=c.measureText(tick).width;
    c.fillStyle="#86979f";c.fillText(tick,clamp(x-width/2,0,w-width),h-10);
  }
  const curves=[];
  c.save();c.beginPath();c.rect(left-1,0,right-left+2,bottom+7);c.clip();
  const axis={start,end,length:line.length,left,right,top,bottom};
  for(const r of line.runs){
    const track=net.schedule.plot(r.index,axis);
    curves.push({run:r,track,x0:track[0],x1:track[track.length-3]});
    if(r!==run){
      path(c,track);
      stroke(c,r.reverse===run.reverse?"#77a5b8bd":"#455158",1.15);
    }
  }
  const active=curves.find(q=>q.run===run).track;
  path(c,active);
  stroke(c,"#fa722735",7);stroke(c,focus,2.3);
  for(let j=0;j<active.length;j+=6){
    dot(c,active[j],active[j+1],3,"#141618",focus,1.4);
    if(active[j+3]-active[j]>4)dot(c,active[j+3],active[j+1],2,paper);
  }
  c.restore();
  return {curves,left,right,start,end,bottom,xt,yt,timeAt:x=>start+clamp((x-left)/(right-left),0,1)*(end-start)};
}

// The timetable and selected trace stay fixed as the clock moves. Keep the
// cache local to each mounted chart and invalidate it on font/size changes.
export function plotTraces(canvas,net,run,time,w,h,dpr=1,cache=null){
  const start=Math.min(net.start,run.first,time<net.start?net.min:Infinity);
  const end=Math.max(net.end,run.last,time>net.end?net.max:-Infinity);
  let plot,c;
  if(cache){
    const key=[w,h,dpr,start,end,document.fonts.status].join(",");
    if(cache.run!==run||cache.key!==key){
      cache.plot=background(cache.canvas,net,run,start,end,w,h,dpr);
      cache.run=run;cache.key=key;
    }
    plot=cache.plot;
    c=drawing(canvas,w,h,dpr);
    c.drawImage(cache.canvas,0,0,w,h);
  }else{
    plot=background(canvas,net,run,start,end,w,h,dpr);
    c=canvas.getContext("2d");
  }
  const {xt,yt,bottom}=plot;
  const x=xt(time);
  segment(c,x,2,x,bottom+6,"#fff2d1",1);
  c.fillStyle=paper;c.fillRect(x-3,1,6,5);
  const d=net.positions[run.index*3];
  if(d>=0){
    const y=yt(d);
    glow(c,x,y,14,focus);
    dot(c,x,y,4,paper,"#141617",1.5);
  }
  return plot;
}
