import {copy,recall,check} from "../components/project/model.js";
import {sizeCanvas,base,grid,scaleBar,callouts,mono,paintText,marker} from "../components/project/view.js";
import {siteFrame,SiteLayer} from "./site.js";
import {CloudLayer,cutMoment} from "./cloud-view.js";
import {RouteLayer,routeMoment} from "./route-view.js";
import {Acquisition,timestamp} from "./acquisition.js";
import {lineOf} from "./sources.js";
import {clockOf} from "../web_signals_studio/recorder/flight.js";
import {at} from "../components/scan/recording.js";

export function moment(data,source){
  if(data.kind==="cloud")return cutMoment(data.pose);
  if(data.kind==="route")return routeMoment(data,source);
  if(data.kind==="site")return source.parts.length+" storeys";
  if(data.kind==="log")return new Date(timestamp(data,source)).toISOString().slice(11,-1)+" UTC";
  const line=lineOf(source,data.pose);
  return "Strip "+line.id+"   /   "+clockOf(line,data.pose.time)+" "+line.axis;
}
export function sourceLabel(data,src){
  if(data.kind==="cloud")return "Static "+(src.cloud.compressed?"LAZ":"LAS")+" · "+(src.cloud.epsg?"EPSG "+src.cloud.epsg:"Local XYZ");
  if(data.kind==="route")return src.terrain?"Terrain sample · "+src.datum:
    src.missing===src.vertices?"WGS 84 · Plan only":"Track · "+src.datum;
  if(data.kind==="site")return src.local?"Local blueprint · vector model":"Fictional station · USGS terrain";
  if(data.kind==="survey")return src.archive?"USGS 3DEP · 05 Aug 2018":"Local survey · LAS "+src.cloud.format;
  if(src.sample)return "Simulated readings · device time series";
  return src.samples?"Recording · includes simulated rows":"Recorded observations";
}

export class Painter{
  constructor(kernel,changed=()=>{},software=false){
    this.kernel=kernel;
    this.site=new SiteLayer(kernel);
    this.scan=new Acquisition(changed,software);
    this.cloud=new CloudLayer(changed,software);
    this.route=new RouteLayer(changed,software);
  }
  install(data,source){
    this.source=source;
    const site=data?.kind==="site";
    this.site.install(site?source:null);
    this.scan.install(["survey","log"].includes(data?.kind)?source:null);
    this.route.install(data?.kind==="route"?source:null);
    this.cloud.install(data?.kind==="cloud"?source:null);
  }
  draw(canvas,w,h,data,{labels=true,selected=0,cursor,dpr,legend=true}={}){
    const c=sizeCanvas(canvas,w,h,dpr);
    base(c,w,h);
    const plan=this.kernel.compose(data.layers),hits=[];
    const site=data.kind==="site",source=this.source;
    const f=site?siteFrame(source,data.pose,w,h):null;
    const spatial=data.kind==="route"?this.route:data.kind==="cloud"?this.cloud:null;
    const ctx=site?this.site.begin(f,plan):spatial?spatial.begin(data,plan,w,h,legend):this.scan.begin(data,plan,w,h);
    const view=f||ctx.f;
    for(let i=plan.length-1;i>=0;i--){
      const r=plan[i];
      if(!r.alpha||r.role==="folder")continue;
      if(!legend&&ctx.scene&&["sensor","fix","photo"].includes(r.role))continue;
      c.save();c.globalAlpha=r.alpha;
      if(spatial&&r.role!=="profile"){
        c.beginPath();c.rect(0,0,w,view.h);c.clip();
      }
      if(r.role==="grid"){
        if(spatial)grid(c,view,ctx.floor);
        else if(site||ctx.scene)grid(c,view,site?source.base:view.center[2]-ctx.scene.span[2]*.5);
      }else if(r.role==="notes")callouts(c,view,data,selected,labels,ctx.position,hits);
      else if(site)this.site.draw(c,view,r,ctx);
      else if(spatial)spatial.draw(c,ctx,r,data);
      else this.scan.draw(c,ctx,r,data);
      c.restore();
    }
    if(cursor){
      const point=ctx.position(cursor);
      if(point&&point[1]<view.h)marker(c,...point);
    }
    if(data.kind==="cloud"&&ctx.plot.h){
      const link=cursor||(selected&&ctx.visible("notes")&&data.notes.find(n=>n.id===selected));
      if(link)this.cloud.highlight(c,ctx,link);
    }
    if(legend&&(spatial||site||ctx.scene))scaleBar(c,view,data.kind==="cloud"?data.units||"units":data.kind==="survey"&&!source.archive?"units":"m");
    return {ctx,plan,view,hits};
  }
  pick(rendered,x,y,data,selected){
    const {ctx,view,plan}=rendered;
    if(data.kind==="cloud")return this.cloud.pick(ctx,x,y,data);
    if(data.kind==="route")return this.route.pick(ctx,x,y,data);
    return data.kind==="site"?this.site.pick(view,plan,x,y,selected):this.scan.pick(ctx,x,y,data);
  }
  async prepare(data){
    if(data.kind!=="log")return;
    const visible=this.kernel.compose(data.layers).some(r=>r.role==="photo"&&r.alpha);
    const ms=timestamp(data,this.source);
    if(!visible||!at(this.source.frames,ms))return;
    await this.scan.decoded(this.source,ms);
    check(this.scan.photo?.ready,"Couldn’t decode the still at this time. Hide the camera layer and try again.");
  }
  // Render off-screen at a fixed aspect and logical scale. Independent of
  // device pixels, selection, transient markers and the live panel sizes.
  async png(data,bookmark,output){
    const item=copy(data);
    if(bookmark)recall(item,bookmark);
    await this.prepare(item);
    const w=1440,h=900,dpr=output.width/w;
    const canvas=document.createElement("canvas");
    this.draw(canvas,w,h,item,{labels:output.labels,selected:bookmark?.note||0,dpr});
    const c=canvas.getContext("2d");
    c.fillStyle="#090d10ee";c.fillRect(0,0,w,44);
    c.strokeStyle="#38454e";c.lineWidth=1;c.beginPath();c.moveTo(0,44.5);c.lineTo(w,44.5);c.stroke();
    mono(c,12);c.fillStyle="#f1f4f3";paintText(c,item.name.toUpperCase(),20,27,248);
    c.fillStyle="#a7bac5";paintText(c,bookmark?.name||"Current view",294,27,322);
    c.fillStyle="#8cd4e8";paintText(c,moment(item,this.source),640,27,332);
    c.fillStyle="#a7bac5";c.textAlign="right";c.fillText(sourceLabel(item,this.source),w-20,27);
    if(item.credit){
      const length=Math.min(w-40,18+c.measureText(item.credit).width);
      c.fillStyle="#070c10e8";c.fillRect(16,49,length,21);
      c.fillStyle="#cbd3da";c.textAlign="left";mono(c,10);paintText(c,item.credit,22,63,w-58);
    }
    return new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error("Image export unavailable.")),"image/png"));
  }
}
