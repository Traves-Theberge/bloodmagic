import {workspaceKernel} from "../project/kernel.js";

export async function loadGeodesy(){
  const response=await fetch(new URL("../../web_map_studio/atlas_workspace.wasm",import.meta.url));
  if(!response.ok)throw Error("Could not open the geographic module.");
  const {instance}=await WebAssembly.instantiate(await response.arrayBuffer());
  return workspaceKernel(instance.exports);
}

export const clamp=(x,lo,hi)=>Math.max(lo,Math.min(x,hi));
const fail=message=>{throw Error(message)};
const text=(s,n=96)=>typeof s==="string"&&s.trim()&&s.length<=n&&!/[\x00-\x1f\x7f]/.test(s)
  ?s.trim():fail("Expected a short, non-empty label.");
const list=(v,min,max,label)=>Array.isArray(v)&&v.length>=min&&v.length<=max?v:
  fail("Expected "+min+"–"+max+" "+label+".");
function unique(seen,id){
  if(seen.has(id))fail("Duplicate ID "+id+".");
  seen.add(id);
  return id;
}
export function seconds(value){
  if(typeof value!=="string"||!/^\d\d:[0-5]\d:[0-5]\d$/.test(value))
    fail("Use HH:MM:SS times, with hours above 23 after midnight.");
  const [h,m,s]=value.split(":").map(Number);
  return h*3600+m*60+s;
}
export function clock(value,short=false){
  const t=Math.floor(value);
  const z=n=>String(n).padStart(2,"0");
  return z(Math.floor(t/3600))+":"+z(Math.floor(t/60)%60)+(short?"":":"+z(t%60));
}

// For display only. The independent station axis uses ellipsoidal distances.
// A local origin avoids cancellation when rendering small service districts.
export function tangent(lon,lat,rotation=0,east=111320*Math.cos(lat*Math.PI/180),north=111130){
  const a=rotation*Math.PI/180,u=Math.cos(a),v=Math.sin(a);
  return ([x,y])=>{
    const e=(((x-lon)+540)%360-180)*east,n=(y-lat)*north;
    return [e*u-n*v,e*v+n*u];
  };
}

export function plan(input,kernel,geo,project){
  if(input?.version!==1||!["WGS84","metres"].includes(input.coordinates))
    fail("Choose a version 1 route file in WGS84 or local metres.");
  const name=text(input.name),source=input.source?text(input.source,192):"Local file";
  const [start,end]=list(input.window,2,2,"window times").map(seconds);
  if(end<=start)fail("The end of the window must follow its start.");
  const geographic=input.coordinates==="WGS84";
  if(geographic&&!geo?.metres)fail("A WGS 84 schedule requires the geographic module.");
  const lines=[],runs=[],ids=new Set(),runIDs=new Set();
  let cells=0,points=0,loX=Infinity,hiX=-Infinity,loY=Infinity,hiY=-Infinity;
  let min=start,max=end;
  for(const raw of list(input.lines,1,24,"routes")){
    const id=unique(ids,text(raw?.id,14));
    const coords=list(raw.points,2,200000,"vertices");
    points+=coords.length;
    if(points>200000)fail("Limit the network to 200,000 vertices.");
    for(const p of coords){
      if(!Array.isArray(p)||p.length!==2||!p.every(Number.isFinite)||
         Math.abs(p[0])>(geographic?180:1e7)||Math.abs(p[1])>(geographic?90:1e7))
        fail("Invalid point on route "+id+".");
    }
    if(!project)project=geographic?tangent(...coords[0]):p=>p;
    const pts=coords.map(project);
    const dist=geographic?geo.metres(coords.flat()):new Float64Array(pts.length);
    for(let i=0;i<pts.length;i++){
      const [x,y]=pts[i];
      loX=Math.min(x,loX);hiX=Math.max(x,hiX);loY=Math.min(y,loY);hiY=Math.max(y,hiY);
      if(i>0){
        if(!geographic)dist[i]=dist[i-1]+Math.hypot(x-pts[i-1][0],y-pts[i-1][1]);
        if(!(dist[i]>dist[i-1]))fail("Remove consecutive duplicate points on route "+id+".");
      }
    }
    const stopIDs=new Set();
    let prior=-1;
    const stops=list(raw.stops,2,512,"stops").map((s,i)=>{
      if(!Number.isSafeInteger(s?.vertex)||s.vertex<=prior||s.vertex>=pts.length)
        fail("Use ordered stop vertices on route "+id+".");
      prior=s.vertex;
      return {index:i,id:unique(stopIDs,text(s.id,42)),name:text(s.name),vertex:s.vertex,d:dist[s.vertex]};
    });
    const length=dist[dist.length-1];
    if(stops[0].vertex!==0||stops.at(-1).vertex!==pts.length-1)
      fail("Mark both ends of route "+id+" as stops.");
    const line={index:lines.length,id,coords,pts,dist,length,stops,runs:[]};
    for(const item of list(raw.runs,1,8192,"runs")){
      if(runs.length>=8192)fail("Limit the network to 8,192 runs.");
      const key=unique(runIDs,text(item?.id,200));
      if(typeof item.reverse!=="boolean"||!Number.isInteger(item.first))
        fail("Choose a first stop and direction for "+key+".");
      const times=list(item.times,2,stops.length,"stop times");
      cells+=times.length;
      if(cells>400000)fail("Limit the network to 400,000 calls.");
      const calls=times.map((pair,j)=>{
        const stop=stops[item.first+(item.reverse?-j:j)];
        if(!stop)fail("Run "+key+" leaves route "+id+".");
        const [arrival,departure]=list(pair,2,2,"event times").map(seconds);
        return {stop,arrival,departure};
      });
      const first=calls[0].arrival,last=calls.at(-1).departure;
      if(first>end||last<start)fail("Run "+key+" misses the time window.");
      const run={index:runs.length,id:key,line,reverse:item.reverse,calls,first,last};
      line.runs.push(run);runs.push(run);
      min=Math.min(min,first);max=Math.max(max,last);
    }
    line.runs.sort((a,b)=>a.first-b.first||a.index-b.index);
    lines.push(line);
  }
  if(!Number.isFinite(hiX-loX+hiY-loY)||!(hiX>loX||hiY>loY))fail("No usable route extent.");
  const positions=new Float64Array(runs.length*3);
  const schedule=kernel.schedule(runs.map(run=>run.calls.flatMap(c=>[c.stop.d,c.arrival,c.departure])));
  const bounds={x:(loX+hiX)/2,y:(loY+hiY)/2,width:hiX-loX,height:hiY-loY};
  return {name,source,geographic,lines,runs,bounds,start,end,min,max,schedule,positions,
    sample:t=>schedule.sample(t,positions),close:schedule.close};
}

export function pointAt(path,distance){
  const n=path.length/3;
  let l=0,r=n-1;
  while(l+1<r){
    const m=(l+r)>>1;
    if(path[m*3+2]<=distance)l=m;else r=m;
  }
  const j=3*l,t=clamp((distance-path[j+2])/(path[j+5]-path[j+2]),0,1);
  return [path[j]+t*(path[j+3]-path[j]),path[j+1]+t*(path[j+4]-path[j+1])];
}

export function nearestRun(line,time,distance){
  let best=null,score=Infinity;
  for(const run of line.runs){
    const a=run.calls[0].stop.d,b=run.calls.at(-1).stop.d;
    if(distance!==undefined&&(distance<Math.min(a,b)||distance>Math.max(a,b)))continue;
    const next=Math.max(run.first-time,0,time-run.last);
    const duration=run.last-run.first;
    const value=next+Math.abs((run.first-time)+duration*.5)/Math.max(1,duration)*.01;
    if(value<score){score=value;best=run}
  }
  return best;
}
