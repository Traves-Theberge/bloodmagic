// node --test scripts/check_vectors.mjs
import assert from "node:assert/strict";
import {test} from "node:test";
import {readFileSync} from "node:fs";
import {PMTiles} from "../docs/web_map_studio/pmtiles.js";
import {address} from "../docs/web_map_studio/spherical.js";
import {unpackVector,vectorFeatures} from "../docs/web_map_studio/vector.js";

const file=name=>readFileSync(new URL("../docs/web_map_studio/"+name,import.meta.url));
const module=name=>new WebAssembly.Instance(new WebAssembly.Module(file(name+".wasm"))).exports;
const wasm=module("atlas_vector");
const decode=b=>vectorFeatures(unpackVector(wasm,b),b);

function fixture({geometry=[9,1,2],type=1,tags=[0,0],value=[10,3,82,101,100],extent=[128,32]}={}){
  const block=(n,a)=>[n,a.length,...a];
  const feature=[8,255,255,255,255,255,255,255,255,255,1,...block(18,tags),24,type,...block(34,geometry)];
  const layer=[...block(10,[114,100]),...block(18,feature),...block(26,[99]),...block(34,value),40,...extent,120,2];
  return new Uint8Array(block(26,layer));
}

test("MVT typed properties, buffered vertices, extents and exact feature IDs",()=>{
  const t=decode(fixture({extent:[128,16]}));
  assert.deepEqual(t.layers.get("rd"),{version:2,extent:2048,count:1});
  assert.deepEqual(t.features[0].parts,[[-2,2]]);
  assert.equal(t.features[0].id,"18446744073709551615");
  assert.equal(t.features[0].props.c,"Red");
  assert.equal(Object.getPrototypeOf(t.features[0].props),null);
  for(const [value,expected] of [
    [[21,0,0,128,63],1],[[25,0,0,0,0,0,0,0,192],-2],[[40,8],8],[[48,15],-8],
    [[32,255,255,255,255,255,255,255,255,255,1],-1],[[56,1],true],
  ])assert.equal(decode(fixture({value})).features[0].props.c,expected);
  assert.equal(t.features[0].props.c,"Red","later Wasm scratch never aliases the decoded features");
});

test("MVT rejects truncated messages, invalid tags and polygons collapsed during quantization",()=>{
  const bytes=fixture();
  for(let i=1;i<bytes.length;i++)assert.throws(()=>decode(bytes.subarray(0,i)),/Invalid MVT/);
  for(const params of [{geometry:[9,4,6,10,2,7,15],type:3},{tags:[0,1]},{extent:[0]},
    {geometry:[9,1,2,10,4,5,15],type:2},{tags:[0]},{value:[10,255]}]){
    assert.throws(()=>decode(fixture(params)),/Invalid MVT/);
  }
  assert.throws(()=>unpackVector(wasm,new Uint8Array(8388609)),/8 MiB/);
});

const source=async name=>PMTiles.open(new Blob([file("data/streets/"+name+".pmtiles")]));
for(const name of ["seattle","sound"])test("Every addressed tile is decodable in "+name,async()=>{
  const pm=await source(name),h=pm.header,meta=await pm.metadata();
  assert.match(meta.attribution,/OpenStreetMap/);
  assert.ok(meta.bm_index.some(p=>p[0]==="Seattle"));
  let count=0,total=0;
  const layers=new Set();
  for(let z=h.minZoom;z<=h.maxZoom;z++){
    const tl=address(h.bounds[0],h.bounds[3],z),br=address(h.bounds[2],h.bounds[1],z);
    for(let y=tl.y;y<=br.y;y++)for(let x=tl.x;x<=br.x;x++){
      const bytes=await pm.tile(z,x,y);
      if(!bytes)continue;
      const tile=decode(bytes);
      for(const k of tile.layers.keys())layers.add(k);
      count++;total+=tile.features.length;
    }
  }
  assert.equal(count,h.count);
  assert.ok(total>100000);
  for(const layer of ["water","transportation","landuse",name==="seattle"?"building":"boundary"])assert.ok(layers.has(layer));
});

import {Camera,sampleArchive,sources} from "../docs/web_map_studio/tile-source.js";

test("Each bundled PMTiles archive uses a single bounded response",async t=>{
  let reads=0;
  const signal=new AbortController().signal;
  t.mock.method(globalThis,"fetch",async(url,opts)=>{
    reads++;
    assert.equal(opts.signal,signal);
    assert.equal(opts.credentials,"omit");
    assert.equal(new Headers(opts.headers).has("range"),false);
    assert.ok(url.search);
    return new Response(readFileSync(url),{headers:{etag:'"build-'+reads+'"'}});
  });
  for(const [name,[,path]] of Object.entries(sources)){
    const bytes=await sampleArchive(name,signal);
    assert.ok(bytes instanceof Uint8Array&&bytes.byteLength<5*1024*1024);
    assert.deepEqual(Buffer.from(bytes),file(path));
    const pm=await PMTiles.open(bytes);
    assert.equal(pm.source.size,bytes.byteLength);
    await assert.rejects(()=>pm.source.read(bytes.byteLength-3,4),/Short buffer read/);
    await pm.metadata();
  }
  await assert.rejects(()=>sampleArchive("__proto__"),/Unknown/);
  assert.equal(reads,Object.keys(sources).length);
});

test("A sliced memory view reads the same Seattle tile as a local file without copying the archive",async()=>{
  const bytes=file("data/streets/seattle.pmtiles");
  const padded=new Uint8Array(bytes.byteLength+40);
  padded.set(bytes,17);
  const memory=await PMTiles.open(padded.subarray(17,bytes.byteLength+17));
  const disk=await source("seattle");
  assert.deepEqual(memory.header,disk.header);
  const key=[15,5248,11443];
  const span=await memory.locate(...key);
  assert.ok(span);
  const stored=await memory.source.read(span.offset,span.length);
  assert.equal(stored.buffer,padded.buffer);
  assert.deepEqual(await memory.tile(...key),await disk.tile(...key));
});

test("Partial and oversized sample responses cannot become offline archives",async t=>{
  for(const response of [
    new Response(new Uint8Array(127),{status:206}),
    new Response("tiny",{headers:{"Content-Length":9*1024*1024}}),
    new Response(new Uint8Array(8*1024*1024+1))
  ]){
    const mock=t.mock.method(globalThis,"fetch",async()=>response);
    await assert.rejects(()=>sampleArchive("world"),/unavailable|Size limit/);
    mock.mock.restore();
  }
});

test("Viewport retains a wheel anchor, respects archive edges and only requests native levels",async()=>{
  const pm=await source("seattle"),cam=new Camera(pm.header);
  cam.resize(950,700);
  const q=cam.coordinate(330,220);
  cam.magnify(4,330,220);
  assert.ok(Math.hypot(...cam.screen(q).map((v,i)=>v-[330,220][i]))<1e-5);
  assert.equal(cam.z,15);
  assert.ok(cam.visible().length<12);
  cam.pan(1e10,1e10);
  assert.ok(cam.contains(cam.center));
  assert.equal(cam.contains([-1,50]),false);
  cam.magnify(.00001);
  assert.equal(cam.z,11);
  cam.fit([[-122.339,47.61],[-122.336,47.616]]);
  assert.ok(cam.zoom>15);
});

test("Natural Earth covers every cell at zooms 0 to 5, including empty ocean tiles",async()=>{
  const pm=await PMTiles.open(new Blob([file("data/globe/world.pmtiles")]));
  assert.equal(pm.header.count,1365);
  for(let z=0;z<=5;z++)for(let x=0;x<2**z;x++)for(let y=0;y<2**z;y++){
    const bytes=await pm.tile(z,x,y);assert.ok(bytes);
    const {layers}=decode(bytes);if(!z)assert.ok(layers.has("land")&&layers.has("boundary"));
  }
});

test("E7 rounding at coverage edges does not include a phantom raster row",async()=>{
  const pm=await PMTiles.open(new Blob([file("data/visible.pmtiles")]));
  const cam=new Camera(pm.header);cam.resize(2400,2400);
  assert.equal(cam.visible().length,12);
  cam.set(pm.header.center,13);
  assert.equal(cam.visible().length,48);
});
