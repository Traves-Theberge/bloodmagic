import {drawing,resize,focus,blue,segment,dot} from "./drawing.js";
import {clamp,clock,pointAt} from "./network.js";
import {cityPose,viewFrame,layoutPaths,paintRoutes} from "./network-map.js";
import {plotTraces} from "./chart.js";

const dpr=()=>Math.min(2.5,globalThis.devicePixelRatio||1);
export function camera(){
  return {...cityPose,orient:null,zoom:1,x:0,y:0,diagram:0,temporal:0,wire:1,
    marks:true,trails:true,solo:false,mass:true};
}

// The caller can supply an optional background. A route-only embed never
// has to load the city renderer, its geometry or a WebGL context.
export function routeMap(canvas,kernel,{base=null}={}){
  const ground=base?.canvas;
  let layout,frame,cache,targets=[],model;
  function draw(net,state,{left=0,blocked=[],ratio=dpr(),width,height}={}){
    const w=width||canvas.clientWidth,h=height||canvas.clientHeight;
    if(w<2||h<2)return;
    const key=[w,h,left,ratio,state.yaw,state.tilt,state.zoom,state.x,state.y,
      state.spread,state.diagram,state.wire,state.mass,state.orient?.yaw,state.solo,state.temporal,state.compact,
      state.temporal?state.run.line.index:null,layout?.[state.run.line.index]?.section?.sparse?state.run.index:null].join(",");
    if(key!==cache||net!==model){
      frame=viewFrame(net,state,w,h,left,state.mass?base?.bounds:null);
      layout=layoutPaths(kernel,net,frame);
      if(ground){
        ground.style.opacity=state.mass?String((1-state.diagram)**2):"0";
        if(state.mass&&state.diagram<1){
          resize(ground,w,h,ratio);
          base.draw(frame);
        }
      }
      cache=key;model=net;
    }
    targets=paintRoutes(canvas,net,state,frame,layout,blocked,ratio);
    return frame;
  }
  function pick(x,y,state,radius=11){
    if(!layout)return null;
    let found=null,best=radius;
    for(let i=targets.length-1;i>=0;i--){
      const t=targets[i],b=t.box;
      if(b&&x>=b[0]&&x<=b[2]&&y>=b[1]&&y<=b[3])return t;
      if(t.label)continue;
      const d=Math.hypot(t.x-x,t.y-y);
      if(d<best){found=t;best=d}
    }
    if(found)return found;
    for(const {points,line} of layout){
      if((state.solo||state.temporal)&&line!==state.run.line)continue;
      const h=kernel.hit(points,x,y);
      if(h&&h.pixels<best){best=h.pixels;found={line,distance:h.value}}
    }
    if(!found&&state.temporal>.95){
      for(const {run,track} of layout[state.run.line.index].section?.curves||[]){
        const hit=kernel.hit(track,x,y);
        if(hit&&hit.pixels<best){best=hit.pixels;found={run,track,time:hit.value,line:run.line}}
      }
    }
    return found;
  }
  function distance(line,x,y){
    return kernel.hit(layout[line.index].points,x,y)?.value;
  }
  function location(line,distance){return layout?pointAt(layout[line.index].points,distance):null}
  return {draw,pick,distance,location,get gpu(){return !!base?.gpu},
    invalidate(){cache=null},close(){base?.close();layout=frame=cache=model=null;targets=[]}};
}

// Miniature route activity tracks use the same physical spacing and clock.
export function activity(canvas,net,line,active,ratio=dpr()){
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(!w||!h)return;
  const c=drawing(canvas,w,h,ratio),y=h/2,ink=active?focus:blue;
  const x=d=>3+(w-6)*d/line.length;
  segment(c,3,y,w-3,y,active?"#a75d37":"#42545d");
  for(const stop of line.stops)segment(c,x(stop.d),y-3,x(stop.d),y+3,active?"#c38157":"#566a75");
  let count=0;
  for(const run of line.runs){
    const d=net.positions[run.index*3];
    if(d<0)continue;
    dot(c,x(d),y+(run.reverse?2:-2),2.4,ink);
    count++;
  }
  return count;
}

// Drop-in chart with native range semantics. All state is supplied by the
// owner so several charts and views can follow one clock.
export function routeChart(host,kernel,{onSeek,onSelect}){
  const canvas=document.createElement("canvas"),slider=document.createElement("input");
  canvas.style.cssText="display:block;width:100%;height:100%;touch-action:none;cursor:crosshair";
  canvas.setAttribute("aria-hidden","true");
  slider.type="range";slider.step="1";
  slider.setAttribute("aria-label","Schedule time");
  slider.style.cssText="position:absolute;width:1px;height:1px;clip-path:inset(50%);padding:0;top:0;left:0";
  const tip=document.createElement("span");
  tip.setAttribute("aria-hidden","true");
  tip.style.cssText="position:absolute;pointer-events:none;padding:4px 7px;color:#f8f3e9;background:#10171bf7;border:1px solid #536975;font:11px var(--bm-data,monospace);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:calc(100% - 8px);z-index:2";
  tip.hidden=true;
  host.replaceChildren(canvas,slider,tip);
  const cache={canvas:document.createElement("canvas")};
  let plot,drag=null;
  slider.oninput=()=>onSeek(slider.valueAsNumber);
  slider.onfocus=()=>canvas.style.outline="2px solid #9bc5d4";
  slider.onblur=()=>canvas.style.outline="";
  const coords=e=>{
    const b=canvas.getBoundingClientRect();
    return [e.clientX-b.left,e.clientY-b.top];
  };
  function pointer(e){
    const [x,y]=coords(e),radius=e.pointerType==="touch"?15:7;
    let best=radius,run=null,time=plot.timeAt(x);
    for(const item of plot.curves){
      if(x<item.x0-radius||x>item.x1+radius)continue;
      const hit=kernel.hit(item.track,x,y);
      if(hit&&hit.pixels<best){best=hit.pixels;run=item.run;time=hit.value}
    }
    return {x,y,run,time};
  }
  canvas.onpointerdown=e=>{
    if(!plot||e.button!==0||drag)return;
    tip.hidden=true;
    const {x,run,time}=pointer(e);
    if(x<plot.left-8)return;
    canvas.setPointerCapture(e.pointerId);
    drag={id:e.pointerId,plot};
    if(run)onSelect(run,clamp(time,run.first,run.last));
    else onSeek(plot.timeAt(x));
  };
  canvas.onpointermove=e=>{
    if(!plot)return;
    if(e.pointerId===drag?.id)onSeek(drag.plot.timeAt(coords(e)[0]));
    else if(!drag&&e.pointerType!=="touch"){
      const {x,y,run,time}=pointer(e);
      canvas.style.cursor=run?"pointer":"crosshair";
      if(x<plot.left-5||x>plot.right+5){tip.hidden=true;return}
      const call=run?.calls.find(c=>c.departure>=time);
      const place=call?(time>=call.arrival?"At ":"Next ")+call.stop.name:"";
      tip.textContent=clock(time)+(place?"  /  "+place:"");
      tip.hidden=false;
      tip.style.left=clamp(x+13,2,host.clientWidth-tip.offsetWidth-3)+"px";
      tip.style.top=(y<37?y+15:y-33)+"px";
    }
  };
  canvas.onpointerleave=()=>{tip.hidden=true};
  canvas.onlostpointercapture=canvas.onpointercancel=()=>{drag=null;tip.hidden=true};
  function draw(net,run,time,ratio=dpr()){
    const w=host.clientWidth,h=host.clientHeight;
    if(w<1||h<1)return;
    const previous=plot;
    plot=plotTraces(canvas,net,run,time,w,h,ratio,cache);
    if(previous!==plot)tip.hidden=true;
    if(slider.min!==String(net.min))slider.min=String(net.min);
    if(slider.max!==String(net.max))slider.max=String(net.max);
    if(slider.value!==String(Math.floor(time)))slider.value=String(Math.floor(time));
    if(slider.getAttribute("aria-valuetext")!==clock(time))slider.setAttribute("aria-valuetext",clock(time));
  }
  return {canvas,slider,draw,close(){
    host.replaceChildren();plot=drag=cache.plot=cache.run=null;
    cache.canvas.width=canvas.width=1;
  }};
}
