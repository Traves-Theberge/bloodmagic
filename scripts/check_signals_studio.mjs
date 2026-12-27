// Compatibility checks for Project Workspace's remaining atlas_signals client.
// Studio and file semantics are covered by the native Blood and WASM tests.
import {test} from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {bridge} from "../docs/web_signals_studio/bridge.js";

const bytes=path=>readFile(new URL("../docs/"+path,import.meta.url));
const {module,instance}=await WebAssembly.instantiate(await bytes("web_map_studio/atlas_signals.wasm"));
const kernel=bridge(instance.exports);
const none=0xffffffff;

// The published Toutle fixture contains no quoted CSV fields.
const lines=(await bytes("web_signals_studio/data/toutle.csv")).toString().trim().split(/\r?\n/).slice(1).map(row=>row.split(","));
const site={start:Date.UTC(2023,11,3),end:Date.UTC(2023,11,10),channels:["Discharge","Gauge height"].map(name=>{
  const rows=lines.filter(row=>row[2]===name);
  assert.equal(rows.length,673);
  return {times:BigUint64Array.from(rows,row=>BigInt(Date.parse(row[0]))),values:Float64Array.from(rows,row=>Number(row[4])),gap:2700000};
})};

test("Field Signals ships a freestanding module and reads the same gauge in both views",async()=>{
  const me=await WebAssembly.compile(await bytes("web_signals_studio/signals.wasm"));
  assert.deepEqual(WebAssembly.Module.imports(me),[]);
  for(const page of ["index","gauge"]){
    const html=(await bytes("web_signals_studio/"+page+".html")).toString();
    assert.equal(html.match(/<script/g)?.length,1);
    assert.match(html,/shared\/blood_surface\.js/);
    assert.match(html,/data\/toutle\.csv/);
  }
  assert.equal(kernel.envelope(site.channels[0],site.start,site.end,1).high,348);
  assert.equal(site.channels[0].values[348],20500);
});

test("portable Blood module separates freshness, future readings, missing and recordings",()=>{
  assert.deepEqual(WebAssembly.Module.imports(module),[]);
  assert.equal(kernel.state(false,0,600,600),"Current");
  assert.equal(kernel.state(false,0,601,600),"Stale");
  assert.equal(kernel.state(false,602,601,600),"Future");
  assert.equal(kernel.state(true,602,601,600),"Recorded");
  assert.equal(kernel.state(true,0,601,600),"Recorded");
  assert.equal(kernel.state(false,null,601,600),"Missing");
  assert.throws(()=>kernel.state(false,-1,0,100));
});

// A deliberately simple independent grouping. Store all indices before
// finding extrema and breaks. Production keeps only five words per column.
function reference(ch,start,end,width){
  const groups=Array.from({length:width},()=>[]);
  let count=0,missing=0,gaps=0,low=none,high=none,prev=-1;
  const {times,values:v,gap}=ch;
  for(const [i,t] of times.entries()){
    if(t<start||t>end)continue;
    if(Number.isNaN(v[i])){missing++;continue}
    const bin=end===start?0:Math.min(width-1,Number((t-BigInt(start))*BigInt(width)/BigInt(end-start)));
    const broken=prev!==-1&&(i!==prev+1||t-times[prev]>gap);
    if(broken)gaps++;
    groups[bin].push({i,broken});
    if(!count||v[i]<v[low])low=i;
    if(!count||v[i]>v[high])high=i;
    count++;prev=i;
  }
  const columns=Uint32Array.from(groups.flatMap(group=>{
    if(!group.length)return [none,none,none,none,0];
    const ids=group.map(p=>p.i);
    const lo=ids.reduce((a,b)=>v[a]<=v[b]?a:b),hi=ids.reduce((a,b)=>v[a]>=v[b]?a:b);
    return [ids[0],lo,hi,ids.at(-1),(group[0].broken?1:0)+(group.slice(1).some(p=>p.broken)?2:0)];
  }));
  return {count,missing,gaps,low,high,columns};
}
const series=(t,v,gap=3)=>({times:BigUint64Array.from(t,BigInt),values:Float64Array.from(v),gap});
test("peak envelopes preserve time order, ties and gaps inside and between bins",()=>{
  let state=713;
  const random=max=>(state=(Math.imul(1664525,state)+1013904223)>>>0)%max;
  for(let trial=0;trial<120;trial++){
    let now=1700000000000;
    const t=Array.from({length:random(251)},()=>now+=random(12)+1);
    const v=t.map(()=>random(6)?random(30)-15:NaN);
    const ch=series(t,v,9);
    const start=1700000000000+random(400);
    const end=trial%7?Math.max(start,now-random(50)):start;
    const width=1+random(45);
    assert.deepEqual(kernel.envelope(ch,start,end,width),reference(ch,start,end,width));
  }
  const ch=series([0,1,2,8,9,10],[1,NaN,3,4,NaN,2]);
  const result=kernel.envelope(ch,0,10,2);
  assert.deepEqual([...result.columns],[0,0,2,2,2,3,5,3,5,3]);
  kernel.envelope(site.channels[0],site.start,site.end,16384);
  kernel.release();
  assert.deepEqual(result,reference(ch,0,10,2));
  assert.deepEqual(kernel.envelope(ch,1,1,1),reference(ch,1,1,1));
});

test("interactive interval indices match full scans on dense, irregular and empty records",()=>{
  let seed=419;
  const random=m=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)%m;
  for(const n of [0,1,2,127,128,129,255,256,257,673,1024,4123,16386]){
    let tick=1700000000000;
    const t=Array.from({length:n},()=>tick+=1+random(10));
    const v=t.map((_,i)=>i>=256&&i<640||i%233===0?NaN:random(23)-11);
    const ch=series(t,v,n===257?2**32+5:9);
    const idx=kernel.index(ch);
    const check=(a,b)=>{
      const {count,missing,gaps,low,high}=kernel.envelope(ch,a,b,1);
      assert.deepEqual(idx.stats(a,b),{count,missing,gaps,low,high},"n="+n+" ["+a+","+b+"]");
    };
    check(0,tick+100);
    if(n)check(t[0],t[n-1]);
    for(let i=0;i<96;i++){
      const a=1700000000000+random(tick-1700000000000+150);
      const b=1700000000000+random(tick-1700000000000+150);
      check(Math.min(a,b),Math.max(a,b));
    }
    assert.throws(()=>idx.stats(10,0));
    idx.release();idx.release();
    assert.throws(()=>idx.stats(0,10),/closed/);
  }
});

test("the measurement copy survives input edits, other channels and memory growth",()=>{
  const ch=series([0,1,4,7],[5,NaN,7,3]);
  const main=kernel.index(ch);
  const expected={count:3,missing:1,gaps:1,low:3,high:2};
  ch.times.fill(100n);ch.values.fill(0);
  const secondary=kernel.index(site.channels[1]);
  instance.exports.memory.grow(1);
  assert.deepEqual(main.stats(0,7),expected);
  assert.equal(secondary.stats(site.start,site.end).count,673);
  kernel.release();
  assert.deepEqual(main.stats(0,7),expected);
  secondary.release();main.release();
  const size=instance.exports.memory.buffer.byteLength;
  for(let i=0;i<20;i++){
    const idx=kernel.index(site.channels[0]);
    assert.equal(idx.stats(site.start,site.end).count,673);
    idx.release();
  }
  assert.equal(instance.exports.memory.buffer.byteLength,size);
  for(const invalid of [ch,series([1,0],[1,2]),series([0],[Infinity]),series([0,1],[0])]){
    assert.throws(()=>kernel.index(invalid));
  }
});

test("invalid series and reversed or unbounded viewports are rejected",()=>{
  const good=series([0,1],[1,2]);
  for(const ch of [series([1,1],[1,2]),series([1,0],[1,2]),series([0,1],[1,Infinity]),series([0],[1,2])])
    assert.throws(()=>kernel.envelope(ch,0,1,2));
  for(const args of [[1,0,1],[1,2,0],[1,2,16385],[1.5,2,1],[-1,2,1],[1,2,1,-1]])
    assert.throws(()=>kernel.envelope(good,...args));
});
