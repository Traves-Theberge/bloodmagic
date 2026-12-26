import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {posix} from "node:path";
import {crc32} from "../docs/components/checksum.js";
import {routeStarter} from "../docs/components/starter.js";
import {runLink} from "../docs/web_interchange_studio/run-link.js";
import {traceKernel} from "../docs/components/trace/kernel.js";
import {workspaceKernel} from "../docs/components/project/kernel.js";
import {clock,seconds,plan,nearestRun,tangent,pointAt} from "../docs/components/trace/network.js";
import {readBlocks,fixtures} from "../docs/components/trace/city.js";
import {viewFrame,layoutPaths,splitPose} from "../docs/components/trace/network-map.js";
import {timePose,timeSlice} from "../docs/components/trace/section.js";
import {camera} from "../docs/components/trace/trace.js";
import {routeSheet} from "../docs/components/trace/sheet.js";
import {stopCSV} from "../docs/components/trace/export.js";

const read=file=>readFile(new URL("../docs/"+file,import.meta.url));
const file=name=>read("web_interchange_studio/data/"+name);
const create=async file=>(await WebAssembly.instantiate(await read(file))).instance.exports;
const kernel=traceKernel(await create("components/trace/route_trace.wasm"));
const geo=workspaceKernel(await create("web_map_studio/atlas_workspace.wasm"));
const city=JSON.parse(await file("midtown.json")),parcel=JSON.parse(await file("parcel.json"));
const build=input=>plan(input,kernel,geo,input===city?tangent(-73.9858,40.7556,29,84438,111054):null);
const near=(a,b,e=1e-6)=>assert.ok(Math.abs(a-b)<e,a+" differs from "+b);

test("the selected weekday runs follow actual stops in both directions, including a short turn",()=>{
  const net=build(city),at=seconds("08:09:00");
  assert.deepEqual(net.lines.map(l=>l.id),["7","1","E","F","R","6","GS"]);
  assert.equal(net.lines.reduce((n,l)=>n+l.stops.length,0),39);
  assert.equal(net.runs.length,124);
  assert.equal(net.runs.filter(r=>r.calls.length<r.line.stops.length).length,1);
  net.sample(at);
  assert.equal(net.runs.filter(r=>net.positions[3*r.index]>=0).length,25);
  const run=nearestRun(net.lines[0],at);
  assert.equal(run.calls[net.positions[3*run.index+2]].stop.name,"Times Sq-42 St");
  near(net.positions[run.index*3],1530.149542,.00001);
  for(const r of net.runs){
    const offset=3*r.index;
    assert.equal(net.sample(r.first-1)[offset],-1);
    assert.equal(net.sample(r.last+.5)[offset],-1);
    for(const [i,{arrival,departure,stop}] of r.calls.entries()){
      for(const t of [arrival,(arrival+departure)/2,departure]){
        const pos=net.sample(t);
        assert.equal(pos[offset],stop.d);
        assert.equal(pos[offset+1],i);assert.equal(pos[offset+2],i);
      }
      assert.deepEqual(net.schedule.passage(r.index,stop.d),{arrival,departure});
      if(!i)continue;
      const prev=r.calls[i-1],d=(stop.d+prev.stop.d)/2,t=(arrival+prev.departure)/2;
      near(net.sample(t)[offset],d);near(net.schedule.passage(r.index,d).arrival,t);
    }
    for(const s of r.line.stops){
      if(!r.calls.some(c=>c.stop===s))assert.equal(net.schedule.passage(r.index,s.d),null);
    }
  }
  net.close();
});

test("space-time sections preserve each route bend, travel order, location and dwell",()=>{
  for(const example of [city,parcel]){
    const net=build(example);
    for(const line of net.lines){
      const run=line.runs[0],state={...camera(),...timePose(line),run,temporal:1};
      const f=viewFrame(net,state,1440,820,240);
      const route=layoutPaths(kernel,net,f)[line.index];
      const {curves,base,rate,start}=route.section;
      assert.equal(curves.length,line.runs.length);
      for(const c of curves){
        const {run:r,track}=c;
        const bends=Math.abs(r.calls[0].stop.vertex-r.calls.at(-1).stop.vertex)+1;
        assert.equal(track.length/3,bends+r.calls.filter(c=>c.arrival!==c.departure).length);
        assert.equal(track[2],r.first);assert.equal(track.at(-1),r.last);
        for(let j=0;j<track.length;j+=3){
          const time=track[j+2],d=net.sample(time)[3*r.index];
          if(j)assert.ok(time>track[j-1]);
          const [x,y]=pointAt(base,d);near(track[j],x);near(track[j+1],y+rate*(time-start));
          timeSlice(route,time);
          const pt=pointAt(route.points,d);
          near(pt[0],track[j]);near(pt[1],track[j+1]);
        }
      }
    }
    net.close();
  }
});

test("fit, separation and straightening keep stop centres on screen and preserve metres",()=>{
  for(const example of [city,parcel]){
    const net=build(example);
    for(const pose of [{},splitPose,{diagram:1},{diagram:1,solo:true}]){
      for(const [w,h,left] of [[320,356,10],[390,496,10],[1280,440,231],[1680,670,239]]){
        const run=net.runs[0],state={...camera(),...pose,run};
        const f=viewFrame(net,state,w,h,left);
        for(const r of layoutPaths(kernel,net,f)){
          for(const s of r.line.stops){
            const [x,y]=pointAt(r.points,s.d);
            assert.ok(x>=left&&x<=w&&y>=0&&y<=h,"Outside "+w+"×"+h);
            near(r.points[3*s.vertex+2],s.d);
            if(pose.diagram)near(kernel.hit(r.points,x,y).value,s.d);
          }
        }
      }
    }
    net.close();
  }
});

test("the native chart and station axis use the same clock and reverse travel order",()=>{
  for(const raw of [city,parcel]){
    const net=build(raw);
    for(const run of net.runs){
      const axis={length:run.line.length,start:net.start,end:net.end,left:88,right:888,top:10,bottom:190};
      const plot=net.schedule.plot(run.index,axis);
      assert.equal(plot.length,run.calls.length*6);
      for(let i=0;i<run.calls.length;i++){
        const j=6*i,{arrival,departure,stop}=run.calls[i];
        near(plot[j],88+(arrival-net.start)*800/(net.end-net.start));
        near(plot[j+1],10+stop.d/run.line.length*180);
        assert.equal(plot[j+2],arrival);assert.equal(plot[j+5],departure);
        near(plot[j+3]-plot[j],800*(departure-arrival)/(net.end-net.start));
        near(kernel.hit(plot,(plot[j]+plot[j+3])/2,plot[j+1]).value,(arrival+departure)/2);
      }
      assert.throws(()=>net.schedule.plot(run.index,{...axis,end:axis.start}));
    }
    net.close();
  }
});

test("local XY and wrapped longitude have separate distance models and support service-day hours",()=>{
  assert.equal(clock(seconds("26:02:10")),"26:02:10");
  for(const t of ["24:01","5:08:00","02:60:00","02:02:60","-1:17:35",null])assert.throws(()=>seconds(t));
  const tiny={version:1,name:"Night",coordinates:"WGS84",window:["23:59:50","24:02:00"],lines:[
    {id:"L",points:[[179.99,0],[-179.99,0]],stops:[{id:"a",name:"Dock",vertex:0},{id:"b",name:"Lift",vertex:1}],
      runs:[{id:"x",first:1,reverse:true,times:[["23:59:55","24:00:05"],["24:01:05","24:01:05"]]}]}
  ]};
  const net=build(tiny);
  near(net.lines[0].length,2226.38981587);
  assert.ok(net.bounds.width<2300);
  near(net.sample(seconds("24:00:35"))[0],net.lines[0].length/2);
  net.close();
  tiny.coordinates="metres";tiny.lines[0].points=[[-2,4],[1,0]];
  const local=build(tiny);
  assert.equal(local.lines[0].length,5);local.close();
});

test("malformed schedules fail before replacing a retained plan",()=>{
  const saved=build(parcel),before=saved.sample(50521).slice();
  for(const change of [
    v=>v.version=0,v=>v.name="",v=>v.window.reverse(),v=>v.lines.push(v.lines[0]),
    v=>v.lines[0].points[1]=v.lines[0].points[0],v=>v.lines[0].points[1][0]=NaN,
    v=>v.lines[0].stops[3].vertex=0,v=>v.lines[0].stops[0].vertex=1,
    v=>v.lines[0].stops[1].name="x\n",v=>v.lines[0].runs[0].times.reverse(),
    v=>v.lines[0].runs[0].times[1][0]="14:00:04",v=>v.lines[0].runs[0].first=1,
    v=>v.lines[0].runs[0].reverse="yes",v=>v.lines[0].runs[0].id="A02",
    v=>v.window=["20:00:00","20:02:00"],v=>v.lines[0].points.length=200001
  ]){
    const sample=structuredClone(parcel);change(sample);
    assert.throws(()=>build(sample),Error,String(change));
    assert.deepEqual(saved.sample(50521),before);
  }
  saved.close();saved.close();assert.throws(()=>saved.sample(50521));
});

test("retained schedules and typed outputs survive WASM growth, reuse and teardown",async()=>{
  const k=traceKernel(await create("components/trace/route_trace.wasm"));
  const s=k.schedule([[0,0,1,10,11,11]]),one=s.sample(2);
  const pts=[10,20,0,30,40,10];
  const copy=k.unfold(pts,[1,2,11,2],1);
  const huge=Float64Array.from({length:600000},(_,i)=>i);
  assert.ok(k.hit(huge,0,1));
  assert.equal(s.sample(6)[0],5);assert.equal(one[0],1);
  assert.deepEqual([...copy],[1,2,0,11,2,10]);
  assert.throws(()=>s.section(0,[0,0,1,0,0,2],0,1));
  assert.throws(()=>s.sample(Infinity));assert.throws(()=>k.unfold(pts,[0,0,1,1],-.1));
  assert.throws(()=>k.schedule([[1,0,1,1,2,3]]));
  assert.equal(k.hit([0,0,0,NaN,0,1],0,0),null);
  k.close();k.close();assert.throws(()=>s.passage(0,1));assert.throws(()=>s.sample(2));
  assert.throws(()=>k.hit(pts,0,0),/closed/);
});

test("building files, fixture geometry and their limits are validated",async()=>{
  const bytes=await file("blocks.bin"),buffer=Uint8Array.from(bytes).buffer;
  const blocks=readBlocks(buffer);
  assert.equal(blocks.blocks.length,9073);assert.ok(blocks.vertices>45000);
  for(const b of [buffer.slice(0,1),buffer.slice(0,-1),buffer.slice(4),buffer.slice(0,160)]){
    assert.throws(()=>readBlocks(b));
  }
  const bad=buffer.slice();new DataView(bad).setUint16(8,1,true);
  assert.throws(()=>readBlocks(bad));
  assert.equal(fixtures(parcel).blocks.length,265);assert.equal(fixtures(city),null);
  for(const box of [[0,1,2,3],[0,0,0,2,1],[0,0,1,2,NaN],[0,0,1,2,1e7]]){
    assert.throws(()=>fixtures({coordinates:"metres",fixtures:[box]}));
  }
  assert.throws(()=>fixtures({...city,fixtures:[[0,0,2,2,2]]}));
});

test("edited labels stay text in SVG and CSV, and full stop times survive",()=>{
  const raw=structuredClone(parcel);raw.name="A & B <unit>";
  raw.lines[0].stops[0].name='=HYPERLINK("foo")';
  raw.lines[0].stops[1].name="<script>1</script>";
  const net=build(raw);net.sample(50521);
  const run=net.runs[0],svg=routeSheet(net,run,50521),csv=stopCSV(run);
  assert.doesNotMatch(svg,/<script|javascript:|NaN|Infinity|undefined|href=/i);
  assert.match(svg,/&lt;script&gt;/);assert.match(svg,/A &amp; B &lt;unit&gt;/);
  assert.ok(csv.includes("'=HYPERLINK("));assert.match(csv,/"14:00:42","14:00:56","14"/);
  assert.equal(csv.trim().split("\r\n").length,6);
  net.close();
});

test("example links retain the trip and service day, clearing old links and frame options",()=>{
  const base="https://example.test/subdir/?sample=parcel&keep=0#old";
  const url=new URL(runLink(base,"midtown",{line:"7",run:"a+b & c",time:90030.5},"section"));
  assert.equal(url.pathname,"/subdir/");
  assert.equal(url.hash,"");
  assert.deepEqual(Object.fromEntries(url.searchParams),{line:"7",run:"a+b & c",time:"25:00:30",view:"section"});
});

test("the independent starter includes all relative imports and no transit feed or city renderer",async()=>{
  const pack=async()=>Buffer.from(await (await routeStarter(url=>readFile(url))).arrayBuffer());
  const zip=await pack(),members=new Map();
  assert.deepEqual(zip,await pack());
  let i=0;
  while(zip.readUInt32LE(i)===0x04034b50){
    const n=zip.readUInt32LE(i+18),k=i+30+zip.readUInt16LE(i+26);
    const name=zip.toString("utf8",i+30,k),bytes=zip.subarray(k,k+n);
    assert.doesNotMatch(name,/(^\/|\.\.|midtown|blocks|city\.js|\\)/);
    assert.ok(!members.has(name));
    assert.equal(zip.readUInt32LE(i+14),crc32(bytes));
    if(name!=="README.txt"){
      const path=name==="index.html"?"route-pair.html":name==="LICENSE"?"components/LICENSE":name;
      assert.deepEqual(bytes,await read(path));
    }
    members.set(name,bytes);i=k+n;
  }
  assert.equal(zip.readUInt32LE(i),0x02014b50);
  assert.equal(zip.readUInt16LE(zip.length-12),members.size);
  for(const name of ["README.txt","LICENSE","index.html","components/trace/route-trace.d.ts",
    "components/trace/route_trace.wasm","web_map_studio/atlas_workspace.wasm","web_interchange_studio/data/parcel.json",
    "fonts/IBMPlexSansCondensed-OFL.txt","fonts/JetBrainsMono-OFL.txt","fonts/Inter-OFL.txt"]){
    assert.ok(members.has(name),name);
  }
  for(const [name,bytes] of members){
    if(!/\.(html|js|ts)$/.test(name))continue;
    const source=bytes.toString();
    for(const [,file] of source.matchAll(/(?:from |import |src=|url\(|new URL\(|import\()"([.][^"]+)"/g)){
      assert.ok(members.has(posix.join(posix.dirname(name),file)),name+" needs "+file);
    }
  }
  await assert.rejects(routeStarter(()=>new Uint8Array(0)),/Invalid starter file/);
});
