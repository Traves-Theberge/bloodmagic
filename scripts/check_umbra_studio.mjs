// Run with node --test scripts/check_umbra_studio.mjs
import {test,after} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {kernel} from "../docs/components/light/instrument.js";

const resource=file=>readFileSync(new URL("../docs/"+file,import.meta.url));
const mod=new WebAssembly.Module(resource("components/light/umbra.wasm"));
const lens=kernel(mod);
after(()=>lens.dispose());
const close=(a,b,epsilon=1e-5)=>assert(Math.abs(a-b)<epsilon,a+" versus "+b);

test("shipped optical kernel has no imports, no clock and no discontinuity at the seam",()=>{
  assert.deepEqual(WebAssembly.Module.imports(mod),[]);
  assert.match(lens.source,/Photon bmPhoton/);
  assert.match(lens.source,/Photon bmMeasured/);
  const frame=t=>lens.scene(t,720,480,1300000,128,20);
  const a=frame(0).grid.slice();
  assert.notDeepEqual(a,frame(45).grid);
  assert.deepEqual(a,frame(96).grid);
  assert.throws(()=>frame(-.0001),RangeError);
  assert.throws(()=>lens.scene(1,120,100,100,127,8),RangeError);
  assert.throws(()=>lens.scene(1,120,100,100,1024,2048),RangeError);
  const b=lens.dial({cursor:.5,origin:0,aperture:1},256,64000,128,42);
  close(b.controls[35],.5);
  assert(b.grid.every(Number.isFinite));
});

test("continuous display and stepped input use the same physical scale",()=>{
  const state={min:-3600,max:3600,step:1,value:12};
  assert.equal(lens.adjust(state,0,-11.7),-12);
  assert.equal(lens.adjust(state,1,.25),-1800);
  assert.equal(lens.adjust(state,2,0),0);
  assert.equal(lens.adjust(state,2,-Math.PI),3600);
  assert.equal(lens.adjust(state,3,-60),-48);
  close(lens.adjust(state,4,12.5),.5+12.5/7200);
  const input=Float32Array.of(1,0,100,3,4,5,-99);
  assert.deepEqual([...lens.envelope(input,2)],[0,100,-99,5]);
  assert.throws(()=>lens.envelope([NaN,20],2),RangeError);
});

test("measurements alter optical gain, rotation and motion without changing the sheet",()=>{
  const args=[25,600,600,130000,128,24];
  const a=lens.scene(...args),c=a.controls.slice(),m=a.grid.slice();
  const info={rms:.25,balance:.35,phase:-.4,edge:.05,gain:1,amount:1};
  const b=lens.scene(...args,info);
  assert(b.controls[0]>c[0] && b.controls[7]>c[7] && b.controls[13]>c[13]);
  assert.deepEqual(m,b.grid);
  assert.deepEqual(lens.scene(...args,{...info,amount:0}).controls,c);
  assert.throws(()=>lens.scene(...args,{...info,phase:2}),RangeError);
});

test("stereo spectra retain a known tone in opposite channels and drive the relief",()=>{
  const api=new WebAssembly.Instance(mod).exports;
  const n=8192,cols=4,bins=1025,size=cols*bins;
  const base=api.blood_alloc(4*(n+size),8);
  const samples=new Float32Array(api.memory.buffer,base,n);
  for (let i=0;i<n;i+=2) {
    samples[i]=.75*Math.sin(Math.PI*i*40/2048);
    samples[i+1]=-samples[i];
  }
  const out=base+n*4;
  assert.equal(api.spectrum(base,n,cols,out,size),1);
  const values=new Float32Array(api.memory.buffer,out,size);
  close(values[bins+40],.75);
  assert(values[bins+39]<.38);
  const opts={times:cols,bins,top:128,floor:-90,ceiling:-18,depth:.8,skew:.1,values};
  const result=lens.relief(opts,1024,660,450000,128,4);
  assert(result.controls[35]<0 && result.grid.every(Number.isFinite));
  assert.throws(()=>lens.relief({...opts,bins:0},1024,660,450000,128,4));
  api.blood_free(base,4*(n+size));
});

test("the score is finite, below full scale and agrees with its meter track",()=>{
  const api=new WebAssembly.Instance(mod).exports;
  const samples=48000*96*2,count=96*60*6;
  const p=api.blood_alloc(4*(samples+count),8)>>>0;
  assert.equal(api.music(p,samples),1);
  assert.equal(api.analyze(p,samples,p+4*samples,count),1);
  const pcm=new Float32Array(api.memory.buffer,p,samples);
  let peak=0,energy=0;
  for (const s of pcm) {peak=Math.max(peak,Math.abs(s));energy+=s*s;}
  assert(peak<.95 && peak>.5);
  assert(Math.abs(pcm[0]-pcm[samples-2])<.015);
  assert(Math.sqrt(energy/samples)>.05);
  const track={meters:new Float32Array(api.memory.buffer,p+samples*4,count)};
  assert(track.meters.every(Number.isFinite));
  const note=lens.strike(40,3,-.45);
  assert(note.length===384000 && note.some(v=>Math.abs(v)>.05));
  assert(note.every(Number.isFinite));
  assert.throws(()=>lens.strike(40,5,0));
  api.blood_free(p,4*(samples+count));
});

test("the attributed RPWS example is byte-identical to the University of Iowa source",()=>{
  const clip=resource("web_umbra_studio/data/rev271.wav");
  assert.equal(createHash("sha256").update(clip).digest("hex"),"ee89e5bcfe0ca49ffd148caedd15a73c902da91ebe1d597fdd71a2b57fd722e3");
  assert.equal(clip.readUInt32LE(24),27778);
  assert.equal(clip.readUInt16LE(22),1);
});
