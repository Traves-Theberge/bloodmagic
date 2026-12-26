import {pointGPU} from "../components/scan/points.js";
import {lower,clamp} from "../components/scan/view.js";
import {frame,mono,vector,paintText} from "../components/project/view.js";
import {after,at} from "../components/scan/recording.js";
import {scanHistory,rayAt} from "../components/scan/history.js";
import {sceneOf} from "../web_signals_studio/recorder/flight.js";
import {lineOf} from "./sources.js";

const entries=(map,index)=>[...map][index]||["",[]];
const fmt=v=>Number(v.toPrecision(6)).toString();
export const timestamp=(data,rec)=>rec.first+Math.round(data.pose.time*1000);
export const selectedRows=(data,rec)=>({
  channel:entries(rec.channels,data.pose.channel),position:entries(rec.positions,data.pose.station)
});

function fallback(c,f,scene,start,end,lit){
  const {data}=scene,{w,h}=f,px=c.getTransform().a;
  const {x,y,rx,ry,k}=f.P;
  const size=Math.max(1,Math.min(4,1.6*Math.sqrt(f.pose.zoom))),width=Math.ceil(w*px),height=Math.ceil(h*px);
  const pixels=c.createImageData(width,height),buf=pixels.data;
  const tints=new Uint8ClampedArray([255,142,62]);
  const dots=Math.max(1,Math.round(size*px));
  for(let i=start;i<end;i++){
    const j=i*8,u=data[j],v=data[j+1],z=data[j+2];
    const a=Math.floor((x+k*(u*rx[0]+v*rx[1]))*px);
    if(a<0||a>=width)continue;
    const b=Math.floor((y-k*(u*ry[0]+v*ry[1]+z*ry[2]))*px);
    if(b<0||b>=height)continue;
    const t=Math.round(106*data[j+5]+30*data[j+4]);
    const r=lit?tints[0]:f.pose.mode===1?data[j+4]*250:f.pose.mode===2?135+data[j+6]*2:t+50;
    const g=lit?tints[1]:f.pose.mode===1?r:t+78,blue=lit?tints[2]:f.pose.mode===1?r:t+114;
    for(let l=b;l<Math.min(height,b+dots);l++){
      for(let m=a;m<Math.min(width,a+dots);m++){
        const at=4*(l*width+m);
        buf[at]=r;buf[at+1]=g;buf[at+2]=blue;buf[at+3]=245;
      }
    }
  }
  return pixels;
}

// A project may have multiple clocks and coordinate systems. The only
// common coordinate in a recording is host receipt time. Never draw GNSS
// fixes as a scanner trajectory.
function card(c,box,title,value,ink="#95def4"){
  const [x,y,w,h]=box;
  c.fillStyle="#080e12ed";c.fillRect(x,y,w,h);c.strokeStyle="#35424a";c.lineWidth=1;c.strokeRect(x,y,w,h);
  mono(c,10);c.fillStyle="#a8b6bd";paintText(c,title,x+10,y+16,w-20);
  c.fillStyle=ink;mono(c,w>220?13:11);paintText(c,value,x+10,y+35,w-20);
}
function telemetry(c,box,rows,ms,first,duration){
  const [x,y,w,h]=box,left=x+10,right=x+w-10,bottom=y+h-9,top=y+47;
  const current=at(rows,ms);
  card(c,box,current?.topic||"TELEMETRY",current?fmt(current.value)+" "+(current.unit||""):"No reading yet");
  let lo=Infinity,hi=-Infinity;
  for(const p of rows){lo=Math.min(lo,p.value);hi=Math.max(hi,p.value)}
  const X=t=>left+(right-left)*(duration?(t-first)/duration:.5);
  const Y=v=>bottom-(bottom-top)*(lo===hi?.5:(v-lo)/(hi-lo));
  c.strokeStyle="#28424d";c.lineWidth=.7;
  for(let i=0;i<4;i++)vector(c,left,top+i*(bottom-top)/3,right,top+i*(bottom-top)/3);
  c.beginPath();
  for(let i=0;i<rows.length;i++){
    const p=rows[i],u=X(p.ms),v=Y(p.value);
    if(!i)c.moveTo(u,v);else c.lineTo(u,v);
  }
  c.strokeStyle="#80cfec";c.lineWidth=1.25;c.stroke();
  c.strokeStyle="#fd984b";vector(c,X(ms),top,X(ms),bottom);
  if(current){
    c.fillStyle="#ff9a57";c.fillRect(X(current.ms)-2.5,Y(current.value)-2.5,5,5);
  }
}

function recordFrame(rec,ms,pose,scene,w,h,enabled){
  const f=frame(pose,w,h,scene?.span||[2,2,1]);
  const full=!rec.scans.length;
  const wide=w>560;
  const stats=enabled("sensor")&&rec.channels.size,fix=enabled("fix")&&rec.positions.size;
  const shot=enabled("photo")&&rec.frames.length;
  // On phones keep the clock-linked cards below the scan. Leave a
  // consistent gap for the title and scale, including in portrait mode.
  if(!full&&!wide&&h>=305&&(stats||fix||shot)){
    const boxes={},margin=12,half=(w-3*margin)/2,y=h-128;
    if(stats)boxes.sensor=[margin,y,fix||shot?half:w-2*margin,78];
    if(fix)boxes.fix=[stats?half+2*margin:margin,y,stats||shot?half:w-2*margin,48];
    if(shot)boxes.photo=[stats||fix?half+2*margin:margin,stats&&fix?y-93:y,half,85];
    const adj=frame(pose,w,h,scene?.span||[2,2,1],[0,0,0],Math.min(.93,(h-186)/Math.max(.01,1.18*w)*1.4));
    adj.P.y-=28;adj.P.shift[1]=1-2*adj.P.y/h;
    return {f:adj,boxes};
  }
  const margin=full?Math.min(46,w*.07):16;
  const left=full?margin:wide?w-211:w*.48;
  const width=w-margin-left;
  const top=full?Math.min(74,h*.15):42;
  const room=h-top-65;
  const photoH=full&&shot?room*((stats||fix) ? .48 : 1):Math.min(130,room*.38,width*.68);
  const boxes={};let y=top;
  if(shot){boxes.photo=[left,y,width,photoH];y+=photoH+7}
  if(fix){
    boxes.fix=[left,y,width,46];y+=53;
  }
  if(stats)boxes.sensor=[left,y,width,full?Math.max(80,h-y-56):Math.min(106,Math.max(72,h-y-53))];
  return {f,boxes};
}

export class Acquisition{
  constructor(changed,software){
    this.image=document.createElement("canvas");
    this.buffer=document.createElement("canvas");
    this.changed=changed;
    const create=()=>{
      if(!software)try{this.gpu=pointGPU(this.image)}catch{this.gpu=null}
      if(this.scene)this.gpu?.upload(this.scene.data);
    };
    this.image.onwebglcontextlost=e=>{e.preventDefault();this.gpu=null;changed()};
    this.image.onwebglcontextrestored=()=>{create();changed()};
    create();
  }
  install(source){
    this.source=source;this.scene=null;this.clock=null;this.photo=null;
    this.gpu?.upload(new Float32Array(0));
  }
  async decoded(rec,ms){
    const frame=at(rec.frames,ms);
    if(!frame||frame===this.photo?.frame)return this.photo?.promise;
    const image=new Image();
    image.src=frame.src;
    const photo=this.photo={image,frame};
    photo.promise=image.decode().then(()=>{photo.ready=true;this.changed()}).catch(()=>{photo.error=true;this.changed()});
    return photo.promise;
  }
  begin(data,plan,w,h){
    const source=this.source,{pose,kind}=data;
    const visible=role=>plan.some(row=>row.alpha&&row.role===role);
    const survey=kind==="survey";
    const ms=survey?0:timestamp(data,source);
    const step=survey?lineOf(source,pose):after(source.scans,ms);
    if(this.clock!==step){
      this.clock=step;
      this.scene=survey?sceneOf(source,step):scanHistory(source.scans,ms);
      if(this.scene)this.gpu?.upload(this.scene.data);
    }
    if(!survey&&visible("photo"))this.decoded(source,ms);
    const scene=this.scene;
    const {f,boxes}=survey?
      {f:frame(pose,w,h,scene.span,source.center),boxes:{}}:recordFrame(source,ms,pose,scene,w,h,visible);
    const time=survey?pose.time:scene?scene.line.duration:0;
    const ranges={};
    if(scene){
      const {line,n}=scene;
      const front=lower(line.time,time+.000001),back=lower(line.time,time-(survey?.48:.28));
      ranges.sweep=[back,front];
      ranges.strip=[0,line.n];
      ranges.context=[line.n,n];
    }
    const position=n=>{
      if(survey)return n.strip===pose.strip?f.screen(...n.at):null;
      if(n.clock||!scene){
        const box=boxes.sensor;
        if(box){
          const [a,b,u,v]=box;
          return [a+10+(u-20)*(source.duration?n.time*1000/source.duration:.5),b+v-10];
        }
        return Math.abs(n.time-pose.time)<.00051?[w*.5,h*.5]:null;
      }
      const seconds=n.time-(scene.line.origin-source.first)/1000;
      if(seconds<-.0001||seconds>scene.line.duration+.0001)return null;
      const z=(scene.line.duration?seconds/scene.line.duration-.5:0)*scene.span[2];
      return f.screen(n.at[0],n.at[1],z);
    };
    return {f,ms,boxes,ranges,scene,time,position,survey,visible};
  }
  draw(c,ctx,row,data){
    const {f,scene,ms,time,boxes,ranges}=ctx;
    const {role}=row,rec=this.source;
    const box=boxes[role];
    if(box){
      const {channel,position}=selectedRows(data,rec);
      if(role==="fix"){
        const pos=at(position[1],ms);
        const label=pos?.valid?pos.lat.toFixed(5)+"  "+pos.lon.toFixed(5):"No fix at cursor";
        card(c,box,"POSITION   /   "+position[0],label);
      }else if(role==="sensor")telemetry(c,box,channel[1],ms,rec.first,rec.duration);
      else{
        const frame=at(rec.frames,ms),[x,y,w,h]=box;
        const photo=this.photo;
        if(frame&&photo?.frame===frame&&photo.ready){
          c.fillStyle="#030608";c.fillRect(x,y,w,h);
          const k=Math.min(w/photo.image.width,h/photo.image.height),u=photo.image.width*k,v=photo.image.height*k;
          c.drawImage(photo.image,x+(w-u)/2,y+(h-v)/2,u,v);
        }else card(c,box,"CAMERA",!frame?"No still yet":photo?.error?"Unreadable still":"Decoding…");
      }
      return;
    }
    const range=ranges[role];
    if(!scene||!range||range[0]===range[1])return;
    const [start,end]=range,lit=role==="sweep",scale=c.getTransform().a;
    const {w,h,pose}=f;
    const W=Math.round(w*scale),H=Math.round(h*scale);
    if(this.gpu){
      const canvas=this.image;
      if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H}
      const size=clamp((scene.scans?clamp(w/490,.93,2.25):1.12+w/1750)*Math.pow(pose.zoom,.55)*scale,1.25,12);
      this.gpu.draw(end-start,f.P,lit?time:scene.line.duration+60,pose.mode,true,lit?start:0,lit?end:0,size,start);
      c.drawImage(canvas,0,0,w,h);
    }else{
      const pixels=fallback(c,f,scene,start,end,lit),canvas=this.buffer;
      if(canvas.width!==pixels.width||canvas.height!==pixels.height){
        canvas.width=pixels.width;canvas.height=pixels.height;
      }
      canvas.getContext("2d").putImageData(pixels,0,0);
      c.drawImage(canvas,0,0,w,h);
    }
  }
  pick(ctx,x,y,data){
    const {f,boxes,scene,visible,ranges}=ctx;
    const rec=this.source,{pose}=data;
    for(const [role,[a,b,w,h]] of Object.entries(boxes)){
      if(x>=a&&x<=a+w&&y>=b&&y<=b+h){
        const t=role==="sensor"?clamp((x-a-10)/(w-20),0,1)*rec.duration*.001:pose.time;
        return {at:[0,0,t],level:-1,time:t,strip:0,clock:true};
      }
    }
    if(!scene){
      if(ctx.survey)return null;
      return {at:[0,0,pose.time],level:-1,time:pose.time,strip:0,clock:true};
    }
    const {k,rx,ry,rz}=f.P,{data:points}=scene;
    let chosen=-1,best=169,near=Infinity;
    for(const [role,[a,b]] of Object.entries(ranges)){
      if(!visible(role))continue;
      for(let i=a;i<b;i++){
        const j=i*8,u=points[j],v=points[j+1],z=points[j+2];
        const dx=x-f.P.x-k*(rx[0]*u+rx[1]*v);
        if(Math.abs(dx)>13)continue;
        const dy=y-f.P.y+k*(ry[0]*u+ry[1]*v+ry[2]*z);
        const r=dx*dx+dy*dy;
        const depth=rz[0]*u+rz[1]*v+rz[2]*z;
        if(r<3&&best<3?depth<near:r<best){
          best=r;chosen=i;near=depth;
        }
      }
    }
    if(chosen<0)return null;
    if(ctx.survey){
      const i=scene.ids[chosen],strip=rec.cloud.pulses.sources[i],line=rec.lines.find(r=>r.id===strip);
      return {at:Array.from(rec.cloud.points.subarray(i*4,i*4+3)),strip,level:-1,time:rec.cloud.pulses.gps[i]-line.origin};
    }
    const beam=rayAt(scene,chosen),time=(beam.scan.ms-rec.first)*.001;
    return {at:[beam.x,beam.y,time],strip:0,level:-1,time,detail:"Ray "+(beam.ray+1)};
  }
}
