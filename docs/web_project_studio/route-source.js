import {readRoutes,terrainProfiles,routeBytes,atDistance} from "../components/project/routes.js";
import {check} from "../components/project/model.js";
import {HALF,WORLD,mercator,pixel,spacing} from "../web_map_studio/survey.js";
import {readTiff} from "../web_map_studio/geotiff.js";
import {nativeSampler,warp} from "../web_map_studio/ingest.js";
import {relief} from "../web_map_studio/terrain.js";

// Ground distances use the ellipsoid. The display is a local, uniformly
// scaled Web Mercator plane with unwrapped X around the first location.
export function geographicScene(routes,terrain=null){
  const first=routes.lines[0].xy;
  const [east,north]=mercator(first[0],first[1]);
  const ground=Math.cos(first[1]*Math.PI/180);
  const local=(x,y)=>[(x-east>HALF?x-east-WORLD:x-east< -HALF?x-east+WORLD:x-east)*ground,(y-north)*ground];
  const plane=(lon,lat)=>local(...mercator(lon,lat));
  const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
  const lines=terrain?terrainProfiles(routes,terrain.cell,terrain.sample):routes.lines;
  let missing=0;
  for(const line of lines){
    let min=Infinity,max=-Infinity,seen=0;
    line.xyLocal=new Float64Array(line.xy.length);
    for(let i=0;i<line.station.length;i++){
      const [x,y]=plane(line.xy[2*i],line.xy[2*i+1]),z=line.height[i];
      line.xyLocal[2*i]=x;line.xyLocal[2*i+1]=y;
      lo[0]=Math.min(lo[0],x);lo[1]=Math.min(lo[1],y);
      hi[0]=Math.max(hi[0],x);hi[1]=Math.max(hi[1],y);
      if(Number.isFinite(z)){min=Math.min(min,z);max=Math.max(max,z);seen++}
      else missing++;
    }
    Object.assign(line,{min,max,seen});
    lo[2]=Math.min(lo[2],min);hi[2]=Math.max(hi[2],max);
  }
  check(Math.max(hi[0]-lo[0],hi[1]-lo[1])<=300000,"Select a regional area up to 300 km across.");
  if(terrain){
    const {frame}=terrain;
    terrain.origin=local(frame.left+frame.step*frame.width/2,frame.top-frame.step*frame.height/2);
    terrain.scale=ground*frame.step;
  }
  if(!Number.isFinite(lo[2]))lo[2]=hi[2]=0;
  const span=hi.map((v,i)=>v-lo[i]),center=lo.map((v,i)=>v+span[i]*.5);
  return {lines,span,center,lo,hi,missing,plane,terrain,vertices:routes.count,
    datum:terrain?terrain.frame.unit:routes.gpx?"GPX height · m":"GeoJSON Z · m"};
}

export function sampleAt(source,pose){
  const {route,distance}=pose;
  const at=atDistance(source.lines[route],distance);
  return {at,route,distance,datum:at[2]===null?"No elevation":source.datum,strip:0,level:-1,time:0};
}
export function checkRoutes(data,source){
  for(const pose of [data.pose,...data.bookmarks.map(b=>b.pose),...data.notes]){
    const line=source.lines[pose.route];
    check(line&&pose.distance<=line.length+.000001,"Route section or distance outside this file.");
    if(pose.at){
      const expected=sampleAt(source,pose);
      check(pose.datum===expected.datum&&pose.at.every((v,i)=>{
        const target=expected.at[i];
        return v===null||target===null?v===target:Math.abs(v-target)<(i===2?.01:1e-7);
      }),"A note disagrees with its route location.");
    }
  }
}

export async function routeSource(file,terrain,kernel,wasm,signal,progress){
  check(file.size<=routeBytes,"Use a GPX or GeoJSON file up to 16 MiB.");
  const gpx=/\.gpx$/i.test(file.name);
  const raw=new TextDecoder("utf-8",{fatal:true}).decode(await file.arrayBuffer());
  signal?.throwIfAborted();
  const paths={...readRoutes(raw,gpx,kernel),gpx};
  if(!terrain)return geographicScene(paths);
  progress?.(null,"Registering elevation grid…");
  const raster=await readTiff(terrain,{bandInfo:true});
  signal?.throwIfAborted();
  check(raster.values,"Select a single-band elevation GeoTIFF.");
  const {frame,values,original}=warp(wasm,raster);
  const reader=nativeSampler(wasm,original,frame);
  const cell=spacing(frame.height/2,frame)[0];
  const source=geographicScene(paths,{cell,frame,sample:(lon,lat)=>reader.sample(...pixel(lon,lat,frame))});
  // Release the full source raster once sampling is done. The display
  // mesh and its hillshade use the same bounded map raster.
  delete source.terrain.sample;
  progress?.(null,"Shading terrain…");
  const image=relief(wasm,values,{style:"slate",azimuth:315,altitude:35,gain:1.7},frame);
  const surface=document.createElement("canvas");
  surface.width=frame.width;surface.height=frame.height;
  surface.getContext("2d").putImageData(image,0,0);
  for(let i=0;i<values.length;i++)values[i]-=source.center[2];
  const grid={w:frame.width,h:frame.height,z:values};
  Object.assign(source.terrain,{surface,grid});
  return source;
}
