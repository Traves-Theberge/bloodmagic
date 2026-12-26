// Run with node --test scripts/check_recorder.mjs (Node 22.7+).
import {test} from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {gunzipSync} from "node:zlib";
import {bridge} from "../docs/web_signals_studio/bridge.js";
import {Recording,at,after,Lines,readRecording,decodeLine} from "../docs/components/scan/recording.js";
import {rayAt,scanHistory} from "../docs/components/scan/history.js";
import {clockOf,sceneOf,nearest} from "../docs/web_signals_studio/recorder/flight.js";
import {followFile} from "../docs/web_signals_studio/recorder/inputs.js";

const data=path=>readFile(new URL("../docs/"+path,import.meta.url));
const instance=(await WebAssembly.instantiate(await data("web_map_studio/atlas_signals.wasm"))).instance;
const engine=bridge(instance.exports);
const bench=await data("web_signals_studio/data/bench.bin");
const file=new File([bench],"bench.ndjson.gz");
const recording=await readRecording(file,engine);
const row=data=>JSON.stringify({type:"serial",ts_ms:1000,clock:"receipt",...data});
const scalar=(ts_ms,value)=>JSON.stringify({topic:"a/b",ts_ms,value});
function nmea(payload){
  let x=0;for(const c of payload)x^=c.charCodeAt(0);
  return "$"+payload+"*"+x.toString(16).padStart(2,"0").toUpperCase();
}

test("the PTY and UDP capture is lossless with explicit position export",async()=>{
  const r=recording;
  assert.equal(r.size,480);assert.equal(r.rejected,0);assert.equal(r.scans.length,160);
  assert.equal(r.sample,true);assert.equal(r.positions.get("GNSS").length,160);
  assert.equal(r.channels.get("bench/pressure").length,160);
  assert.equal(r.scans.at(-1).deviceUs,"15900000");assert.equal(r.scans.at(-1).seq,"160");
  for(const scan of r.scans)assert.equal(scan.hits,360);
  const exported=r.lines({positions:true}).join("");
  assert.equal(exported,gunzipSync(bench).toString("utf8"));
  const privateRows=r.lines();
  assert.equal(privateRows.length,320);
  const other=await readRecording(new File(privateRows,"safe.ndjson"),engine);
  assert.equal(other.positions.size,0);assert.equal(other.sample,true);
  assert.equal(other.scans.at(-1).seq,"160");
  assert.ok(!privateRows.join("").includes("GPGGA"));
});

test("BLDR accepts a separate sender with 64-bit clocks and rejects single-bit damage",()=>{
  const hex="424c445201000300feffffffffffffff0100000000000080000000000000e0bf000000000000e03f9a9999999999b93f0000000000002240333333333333c33f00000000008010400000000000002440fb18a158";
  const packet=Buffer.from(hex,"hex"),scan=engine.projectScan(packet);
  assert.equal(scan.seq,"18446744073709551614");
  assert.equal(scan.deviceUs,"9223372036854775809");
  assert.equal(scan.hits,2);assert.equal(scan.xy[2],4.125);assert.equal(scan.xy[3],0);
  assert.ok(Number.isNaN(scan.xy[4])&&Number.isNaN(scan.xy[5]));
  for(let i=0;i<packet.length;i++){
    packet[i]^=1;assert.throws(()=>engine.projectScan(packet));packet[i]^=1;
  }
  for(const value of ["",hex+"0",hex+"00",hex.slice(4),"gg".repeat(84)]){
    assert.throws(()=>decodeLine(row({type:"bldr",hex:value}),engine));
  }
});

test("serial chunking, malformed rows, inactive fixes and original sensor clocks",()=>{
  const r=new Recording(engine,"Receiver");
  const receiver=nmea("GPRMC,123519,A,4807.038,N,01131.000,E,022.4,084.4,230394,003.1,W");
  const gga=nmea("GPGGA,120000.000,4611.1000,N,12211.2000,W,0,00,0.9,12.5,M,0.0,M,,");
  assert.ok(!engine.gnss(gga).valid);
  const sensor='{"topic":"bench/x","ts_ms":23,"value":7,"quality":0.5,"seq":18446744073709551615}';
  const bytes=Buffer.from([row({line:receiver}),row({line:sensor}),row({line:"a=2,b=-9"}),row({line:"a=1e309"}),row({line:"/topic=23,broken"}),row({line:"bad"}),row({line:receiver.slice(0,-2)+"AA"}),"{"].join("\r\n"));
  const lines=new Lines();
  const add=text=>r.accept(text,"stream");
  for(const b of bytes)lines.push(Uint8Array.of(b),add);
  assert.equal(r.size,3);assert.equal(r.rejected,4);
  lines.push(new Uint8Array(),add,true);assert.equal(r.rejected,5);
  const fix=r.positions.get("GNSS")[0];
  assert.ok(Math.abs(fix.lat-48.1173)<1e-6);assert.equal(fix.knots,22.4);
  assert.equal(r.channels.get("b")[0].value,-9);
  const first=r.channels.get("bench/x")[0];
  assert.equal(first.ms,1000);assert.equal(first.measured,23);
  assert.equal(first.seq,"18446744073709551615");assert.equal(first.quality,.5);
  assert.equal(r.channels.size,3);
});

test("as-of, ties and selected scan indices never advance past the cursor",()=>{
  const r=new Recording(engine,"Test");
  for(const t of [30,50,30,10])r.accept(scalar(t,r.size));
  r.order();
  const rows=r.channels.get("a/b"),times=BigUint64Array.from(rows,p=>BigInt(p.ms));
  assert.equal(at(rows,9),undefined);assert.equal(at(rows,30).value,2);
  for(let i=0;i<55;i++)assert.equal(engine.asOf(times,i),after(rows,i)-1);
  const scans=recording.scans;
  assert.equal(scanHistory(scans,scans[0].ms-1),null);
  const scene=scanHistory(scans,scans[118].ms,{count:40});
  assert.equal(scene.n,14400);
  const ray=rayAt(scene,scene.n-1);
  assert.equal(ray.ray,359);assert.equal(ray.scan,scans[118]);
  assert.equal(rayAt(scene,scene.n),undefined);
  assert.equal(rayAt(scene,-1),undefined);
  const single=scanHistory(scans,scans[0].ms);
  assert.equal(single.line.duration,0);assert.ok(single.data.every(Number.isFinite));
});

test("a growing file holds a partial line and stops on a rewritten boundary",async()=>{
  let i=0;
  const first=scalar(1000,1),second=scalar(1100,2);
  const files=[first+"\n"+second.slice(0,5),first+"\n"+second+"\n",first+"\n"+scalar(1100,5)+"\n"];
  const handle={getFile(){return new File([files[i++]],"capture.ndjson",{lastModified:i})}};
  const rows=[];
  await assert.rejects(followFile(handle,()=>i<5,(line,origin)=>rows.push({line,origin})),/changed/);
  assert.deepEqual(rows,[{line:first,origin:"file"},{line:second,origin:"stream"}]);
});

test("unknown records, forged snapshots and invalid positions do not turn into sensor readings",async()=>{
  for(const v of [{type:"fix",lat:91,lon:30,accuracy:10},{type:"fix",lat:0,lon:0,accuracy:-1},
    {type:"frame",jpeg:"https://example.test/photo.jpg"},{type:"frame",jpeg:"/9j/aabb"},
    {type:"mystery",topic:"a",value:456},{ts_ms:-1,line:"a=2"},{ts_ms:1e17,line:"b=2"},{line:"a=2",sample:"live"}]){
    assert.throws(()=>decodeLine(row(v),engine));
  }
  await assert.rejects(readRecording(new File(["\n!"],"test.jsonl"),engine));
  await assert.rejects(readRecording(new File([""],"empty.jsonl"),engine));
  const r=await readRecording(new File([scalar(1002,1)],"reading.jsonl"),engine);
  assert.equal(r.size,1);assert.equal(r.last,1002);assert.equal(r.sample,false);
});

test("file clock labels preserve adjusted or week seconds outside the known survey",()=>{
  const line={archive:false,origin:123.25,time:Float64Array.of(0,.125),n:2,ids:Uint32Array.of(0,1),id:3};
  assert.equal(clockOf(line,.125),"123.375000");assert.equal(nearest(line.time,.1),1);
  const survey={span:[1,2,4],center:[.5,1,2],cloud:{count:3,lo:[0,0,0],top:10,
    points:[0,0,0,0,1,2,4,10,.1,1,3,4],pulses:{angles:[3,4,5],sources:[3,3,4]}}};
  const scene=sceneOf(survey,line);
  assert.equal(scene.data[11],.125);assert.equal(scene.data[19],-1);assert.equal(scene.data[12],1);
});

test("sorted views preserve centimetres on the UTM grid and stable source picks",async()=>{
  const {pointScene}=await import("../docs/components/scan/point-scene.js");
  const p=pointScene({xyz:[561401,5115000,2,561401.01,5115000,4,561401.02,5115000,3],seconds:[1,0,0]});
  assert.deepEqual([...p.ids],[1,2,0]);assert.deepEqual([...p.line.time],[0,0,1]);
  assert.ok(Math.abs(p.data[8]-p.data[0]-.01)<1e-8);
  for(const a of [{xyz:[0,0,0,0]},{xyz:[0,0,NaN]},{seconds:[-1]},{intensity:[1.01]},{angle:[]}]){
    assert.throws(()=>pointScene({xyz:[1,2,3],...a}),RangeError);
  }
});
