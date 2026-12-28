import {clamp} from "./cartography.js";

export const mono='"JetBrains Mono",monospace', display='"IBM Plex Sans Condensed",sans-serif';
export const number=(v,places=0)=>v.toLocaleString("en-US",{maximumFractionDigits:places,minimumFractionDigits:places});
export const ratio=()=>Math.min(window.devicePixelRatio || 1, 2);

export function context(canvas){
  const w=canvas.clientWidth,h=canvas.clientHeight,d=ratio();
  if(canvas.width!==Math.round(w*d) || canvas.height!==Math.round(h*d)){
    canvas.width=Math.round(w*d);canvas.height=Math.round(h*d);
  }
  const c=canvas.getContext("2d");
  c.setTransform(d,0,0,d,0,0);
  c.clearRect(0,0,w,h);
  return {c,w,h,d};
}

export function download(name,bytes,type="application/octet-stream"){
  const blob=bytes instanceof Blob?bytes:new Blob([bytes],{type});
  const link=document.createElement("a");
  link.href=URL.createObjectURL(blob);link.download=name;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}

export function gestures(canvas,chart){
  const fingers=new Map();
  const local=e=>{const r=canvas.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top];};
  const pinch=()=>{
    const [a,b]=fingers.values();
    return [(a[0]+b[0])/2,(a[1]+b[1])/2,Math.max(1,Math.hypot(a[0]-b[0],a[1]-b[1]))];
  };
  let start,prev,moved=false;
  canvas.onpointerdown=e=>{
    if(e.button!==0||!chart.ready)return;
    canvas.setPointerCapture(e.pointerId);
    const p=local(e);fingers.set(e.pointerId,p);
    chart.interrupt?.();
    start=p;prev=fingers.size>1?pinch():p;moved=fingers.size>1;
    chart.start?.(...p,e);
  };
  canvas.onpointermove=e=>{
    const p=local(e);
    if(!fingers.has(e.pointerId)){if(chart.ready)chart.hover?.(...p,e);return;}
    fingers.set(e.pointerId,p);
    const next=fingers.size>1?pinch():p;
    if(!moved && Math.hypot(next[0]-start[0],next[1]-start[1])<4)return;
    moved=true;
    if(next[2])chart.zoom(next[2]/prev[2],...next);
    chart.drag(next[0]-prev[0],next[1]-prev[1],next,e,!!next[2]);prev=next;
  };
  function end(e){
    if(!fingers.delete(e.pointerId))return;
    if(fingers.size){prev=fingers.size>1?pinch():fingers.values().next().value;return;}
    if(e.type==="pointerup"&&!moved)chart.pick(...local(e),e);
    chart.end?.(moved,e);
  }
  canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=end;
  canvas.onpointerleave=()=>{if(!fingers.size)chart.leave?.();};
  canvas.addEventListener("wheel",e=>{
    if(!chart.ready)return;
    e.preventDefault();chart.interrupt?.();
    const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?canvas.clientHeight:1);
    chart.zoom(Math.exp(clamp(-delta*0.002,-.7,.7)),...local(e));
  },{passive:false});
  canvas.onkeydown=e=>{
    if(!chart.ready||e.metaKey||e.altKey||e.ctrlKey)return;
    chart.interrupt?.();
    if(["+","=","-","_"].includes(e.key))chart.zoom(["+","="].includes(e.key)?1.28:1/1.28);
    else if(e.key==="Home")chart.fit();
    else if(!chart.key?.(e))return;
    e.preventDefault();
  };
}
