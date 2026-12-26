import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {workspaceKernel} from "../docs/components/project/kernel.js";
import {atDistance,readRoutes,terrainProfiles} from "../docs/components/project/routes.js";
import {createDataset,createProject,bookmark,parse,serialize,missingSource,surfaceKey} from "../docs/components/project/model.js";
import {identity} from "../docs/components/project/identity.js";
import {exportProject,openProject,annotationsCSV} from "../docs/components/project/portable.js";
import {exampleURL} from "../docs/components/project/handoff.js";
import {geographicScene,checkRoutes,sampleAt} from "../docs/web_project_studio/route-source.js";
import {RouteLayer} from "../docs/web_project_studio/route-view.js";
import {basis,section,chart,CloudLayer} from "../docs/web_project_studio/cloud-view.js";
import {checkData,sample} from "../docs/web_project_studio/sources.js";
import {fieldCSV} from "../docs/web_project_studio/field-csv.js";
import {readTiff} from "../docs/web_map_studio/geotiff.js";
import {warp,nativeSampler} from "../docs/web_map_studio/ingest.js";
import {pixel,spacing} from "../docs/web_map_studio/survey.js";

const docs=name=>readFile(new URL("../docs/"+name,import.meta.url));
async function wasm(name){
  const bytes=await docs("web_map_studio/"+name+".wasm");
  return (await WebAssembly.instantiate(bytes)).instance.exports;
}
const kernel=workspaceKernel(await wasm("atlas_workspace"));
const reader=await wasm("map_atlas_studio");
const read=g=>readRoutes(JSON.stringify(g),false,kernel);
const line=coordinates=>({type:"LineString",coordinates});
const close=(a,b,tol=1e-6)=>assert.ok(Math.abs(a-b)<tol,a+" differs from "+b);

test("Blood stations are horizontal WGS 84 metres with short wrapped longitude steps",()=>{
  const lonlat=new Float64Array([179.99,0,-179.99,0,-179.99,.01]);
  const d=kernel.metres(lonlat);
  close(d[0],0);close(d[1],2226.38981587);close(d[2],3332.1325742,.0001);
  const l=read(line([[179.99,0,-10],[-179.99,0,20]]));
  const scene=geographicScene(l);
  close(scene.span[0],d[1]);
  const at=atDistance(l.lines[0],l.total/2);
  close(Math.abs(at[0]),180);close(at[2],5);
  close(d[1],2226.38981587); // No alias with the subsequent allocation.
  for(const xy of [[1,2,3],[0,1,0,1],[0,0,2,0],[0,0,0,NaN],[0,0,0,91]]){
    assert.throws(()=>kernel.metres(xy));
  }
});

test("Disconnected lines stay separate and inherit safe labels without inventing heights",()=>{
  const g={type:"FeatureCollection",features:[
    {type:"Feature",properties:{TRAIL_NAME:"East\nedge "},geometry:{
      type:"MultiLineString",coordinates:[[[0,0],[.002,0]],[[.15,.2,10],[.16,.2,15]]]}},
    {type:"Feature",geometry:null},{type:"Point",coordinates:[5,5]}
  ]};
  const paths=read(g);
  assert.equal(paths.count,4);
  assert.deepEqual(paths.lines.map(l=>l.name),["East edge · 1","East edge · 2"]);
  assert.equal(paths.lines[1].station[0],0);
  assert.equal(atDistance(paths.lines[0],100)[2],null);
  const scene=geographicScene(paths);
  assert.deepEqual(scene.span.slice(2),[5]);
  const terrain=terrainProfiles(paths,20,(x,y)=>x<.1?null:2*y);
  assert.equal(terrain[0].height.every(Number.isNaN),true);
  close(terrain[1].height.at(-1),.4);
  assert.equal(paths.lines[1].height.at(-1),15);
  assert.throws(()=>terrainProfiles(paths,20,()=>null),/overlaps/);
});

test("Invalid, ambiguous, degenerate and oversized routes are rejected",()=>{
  for(const g of [line([]),line([[0,0],[181,0]]),line([[0,0],[0,86]]),line([[0,0],[0,0]]),
    line([[0,0],["0",.1]]),line([[0,0],[0,.1,1e7]]),line([[0,0],[1,0]]),
    {type:"Point",coordinates:[0,1]}, {...line([[0,0],[.2,0]]),crs:{name:"other"}},
    {type:"MultiLineString",coordinates:Array(257).fill([[0,0],[.001,0]])}])assert.throws(()=>read(g));
  const far=read({type:"MultiLineString",coordinates:[[[0,0],[.3,0]],[[3,0],[3.5,0]]]});
  assert.throws(()=>geographicScene(far),/regional/);
  assert.throws(()=>readRoutes("{",false,kernel),/GeoJSON/);
  assert.throws(()=>readRoutes("<!DOCTYPE gpx><gpx/>",true,kernel),/document type/);
});

test("A missing elevation breaks an oblique trace, remains locatable in plan and exports blank",async()=>{
  const paths=read(line([[0,0,5],[.01,0,6],[.02,0],[.03,0,8]]));
  const s=geographicScene(paths),l=s.lines[0];
  assert.equal(atDistance(l,l.station[1])[2],6);
  assert.equal(atDistance(l,l.length*.5)[2],null);
  const data=createDataset(1,"route","Edge",{});
  data.pose.distance=l.length*.5;
  const layer=new RouteLayer(()=>{},true);
  layer.install(s);
  const frame=()=>layer.begin(data,kernel.compose(data.layers),960,660,true);
  const f=frame();
  assert.equal(f.position(f.point),null);
  assert.equal(Number.isNaN(f.paths[0][5]),true);
  const pick=layer.pick(f,(f.plot.left+f.plot.right)/2,f.plot.y+10,data);
  assert.equal(pick.at[2],null);
  data.pose.tilt=Math.PI/2;
  const plan=frame();
  assert.ok(plan.paths[0].every(Number.isFinite));
  close(layer.pick(plan,...plan.position(pick).slice(0,2),data).distance,data.pose.distance);
  const csv=await (await fieldCSV(data,s)).text();
  assert.match(csv,/0\.02,0,"","GeoJSON Z/);
  data.notes=[pick];
  checkRoutes(data,s);
  pick.at[2]=0;
  assert.throws(()=>checkRoutes(data,s),/disagrees/);
  data.pose.route=3;
  assert.throws(()=>checkRoutes(data,s),/outside/);
});

test("Mount St. Helens route geometry and the scaled NAVD88 grid agree at Monitor Ridge",async()=>{
  const bytes=await docs("web_project_studio/data/terrain.tif");
  const raster=await readTiff(new File([bytes],"terrain.tif"),{bandInfo:true});
  assert.equal(raster.epsg,32610);assert.equal(raster.vertical,5703);
  const {frame,original}=warp(reader,raster);
  const route=await docs("web_project_studio/data/trails.geojson");
  const paths=readRoutes(route.toString(),false,kernel);
  const grid=nativeSampler(reader,original,frame);
  const source=geographicScene(paths,{cell:spacing(frame.height/2,frame)[0],frame,
    sample:(x,y)=>grid.sample(...pixel(x,y,frame))});
  assert.equal(source.vertices,3162);assert.equal(source.lines.length,9);
  assert.equal(source.missing,0);assert.equal(source.datum,"NAVD88");
  const d=sample("route",1);
  checkData(d,source);
  const l=source.lines[d.pose.route];
  close(l.length,3566.822,.2);close(l.min,1429,1);close(l.max,2516,1);
  const note=sampleAt(source,d.pose);
  close(note.at[2],2402,2);
  d.notes.push({...note,id:1,title:"A",detail:""});
  const proj=createProject("Field notes",[d]);
  const reload=parse(serialize(proj,kernel),kernel);
  checkData(reload.datasets[0],source);
  assert.match(annotationsCSV(reload),/USGS 3DEP/);
  const points=(await (await fieldCSV(d,source)).text()).trim().split("\r\n");
  assert.equal(points.length,l.height.length+1);assert.match(points[1],/NAVD88/);
});

test("Paired source identities survive embedding, partial relinks and missing originals",async()=>{
  const file=new File([JSON.stringify(line([[0,1],[.02,1]]))],"path.geojson");
  const surface=new File(["different pixels"],"field.tiff");
  const ref={ext:"geojson",...await identity(file),surface:{ext:"tiff",...await identity(surface)}};
  const data=createDataset(12,"route","Paired survey",ref);
  data.notes=[{id:1,title:"Elevation gap",detail:"",level:-1,route:0,distance:0,strip:0,time:0,at:[0,1,null],datum:"No elevation"}];
  data.bookmarks.push(bookmark(data,"Gap",1));
  const project=createProject("Pair",[data]),pair=new Map([[12,file],[surfaceKey(12),surface]]);
  assert.equal(missingSource(data,new Map()).id,12);
  assert.equal(missingSource(data,new Map([[12,file]])).id,"terrain-12");
  for(const keep of [new Map(),new Map([[12,file]]),new Map([["terrain-12",surface]]),pair]){
    const zip=await exportProject(project,kernel,keep);
    const opened=await openProject(new File([zip],"review.zip"),kernel);
    assert.deepEqual(Array.from(opened.files.keys()),Array.from(keep.keys()));
    assert.equal(opened.project.datasets[0].notes[0].at[2],null);
    assert.equal(missingSource(opened.project.datasets[0],opened.files)?.id,missingSource(data,keep)?.id);
  }
  pair.set("terrain-12",new Blob(["different pixelS"]));
  await assert.rejects(exportProject(project,kernel,pair),/Different file/);
  data.ref.surface.ext="jpg";
  assert.throws(()=>serialize(project,kernel),/file type/);
});

function scene(){
  const rows=[[-31,-.3,6],[-32,.2,7],[34,0,6],[33,-.2,8],[7,5,5],[4,-5,3]];
  const points=new Float64Array(rows.flatMap(q=>[...q,131172]));
  const cloud={points,count:rows.length,stride:1,hasIntensity:true};
  return {reader,cloud,lo:[-32,-5,3],hi:[34,5,8],center:[1,0,5.5],span:[66,10,5]};
}
test("Two tunnels keep the same horizontal and vertical scale across marked chart breaks",()=>{
  const s=scene(),axis=basis(s,0),pose={cut:.5,thickness:.1};
  const cut=section(s,axis,pose);
  assert.deepEqual(Array.from(cut.ids),[0,1,2,3]);
  assert.equal(cut.half,.5);close(cut.offset,0);
  const plot=chart(cut,900,500,175);
  assert.deepEqual(plot.panels.map(p=>[p.a,p.b]),[[-33,-32],[32,33]]);
  close(plot.xAt(-32)-plot.xAt(-33),plot.zAt(6)-plot.zAt(7));
  close(plot.xAt(33)-plot.xAt(32),plot.k);
  const normal=basis(s,90);
  close(normal.xy[0],-.3);close(normal.xy[1],32);
  for(const angle of [0,15,90,175,180]){
    const full=section(s,basis(s,angle),{cut:.5,thickness:1});
    assert.equal(full.count,s.cloud.count);
    assert.equal(full.ids.at(-1),5);
  }
  const gap=section(s,axis,{cut:.77,thickness:.001});
  assert.equal(gap.count,0);assert.deepEqual(chart(gap,480,380,120).panels,[]);
});

test("The cloud and the section both pick true XYZ, preserve signed offsets and reject false pin locations",async()=>{
  const s=scene(),d=createDataset(1,"cloud","Point cloud",{});
  Object.assign(d.pose,{cut:.5,thickness:.1});
  const layer=Object.assign(Object.create(CloudLayer.prototype),{source:s});
  const ctx=layer.begin(d,kernel.compose(d.layers),960,700,true),p=ctx.plot;
  const pin=layer.pick(ctx,p.xAt(-32),p.zAt(6),d);
  assert.deepEqual(pin.at,[-31,-.3,6]);assert.equal(pin.cut,.5);
  const fromCloud=layer.pick(ctx,...ctx.position(pin).slice(0,2),d);
  assert.deepEqual(fromCloud.at,pin.at);close(fromCloud.cut,.47);
  d.notes.push(pin);
  checkData(d,s);
  const csv=await (await fieldCSV(d,s)).text();
  const rows=csv.trim().split("\r\n");
  assert.equal(rows.length,5);
  assert.match(rows[1],/^0,1,-31,-0\.3,6,"source units",0,-32,-0\.3,100,2,/);
  pin.at[2]+=1;
  assert.throws(()=>checkData(d,s),/displayed/);
  d.pose.mode=2;
  assert.throws(()=>checkData(d,s),/RGB/);
});

test("Public sample links and manifests keep units and origin metadata intact",()=>{
  const d=sample("cloud",4);
  const p=createProject("Review",[d]);
  d.credit="lost";d.units="ft";
  const item=parse(serialize(p,kernel),kernel).datasets[0];
  assert.equal(item.units,"m");
  assert.match(item.credit,/10\.3929\/ethz-c-000801363/);assert.match(item.credit,/CC BY 4\.0/);
  const a=exampleURL("bedretto",{cut:.32,angle:105,thickness:.01,route:1});
  assert.equal(a.searchParams.get("angle"),"105");assert.ok(!a.searchParams.has("route"));
  assert.equal(exampleURL("trails",{route:1}).searchParams.get("route"),"1");
  assert.throws(()=>exampleURL("constructor"));
});
