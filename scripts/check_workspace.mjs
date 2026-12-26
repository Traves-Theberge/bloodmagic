// node --test scripts/check_workspace.mjs
import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {workspaceKernel} from "../docs/components/project/kernel.js";
import {endOf,neighbor,moveLayer,visibleRows,dropLayer} from "../docs/components/project/tree.js";
import {History} from "../docs/components/project/history.js";
import {checkSources,annotationsCSV,manifestBlob,exportProject,openProject} from "../docs/components/project/portable.js";
import {identity,matchSource,chunkBytes,maxSource} from "../docs/components/project/identity.js";
import {bundle,unbundle} from "../docs/components/project/bundle.js";
import {createDataset,createProject,serialize,parse,active,bookmark,recall,removeNote,
        detect,manifestLimit,copy,maxNotes,maxViews} from "../docs/components/project/model.js";
import {exampleURL} from "../docs/components/project/handoff.js";
import {projectShelf} from "../docs/components/project/storage.js";

const bytes=await readFile(new URL("../docs/web_map_studio/atlas_workspace.wasm",import.meta.url));
const {instance}=await WebAssembly.instantiate(bytes);
const kernel=workspaceKernel(instance.exports);
const ids=rows=>rows.map(r=>r.id);
const row=(id,parent=0,folder=false,opacity=100)=>({id,parent,role:folder?"folder":"points",visible:true,opacity});
const tree=()=>[row(1,0,true,75),row(2,1,true,50),row(3,2,false,20),row(4,1),row(5),row(6,0,true),row(7,6)];
const example=()=>{
  const site=createDataset(1,"site","Lab",{builtin:"campus"},["First","Second"]);
  site.notes.push({id:8,at:[2.5,1.5,4],title:"Air monitor",detail:"Check height",time:0,strip:0,level:1,clock:false});
  site.bookmarks.push(bookmark(site,"On arrival",8));
  return createProject("Field review",[site,createDataset(2,"log","Loopback",{builtin:"bench"})]);
};

test("Blood resolves full branches, sibling opacity and the 16-level depth bound",()=>{
  const rows=tree(),plan=kernel.compose(rows);
  assert.deepEqual(plan.map(r=>r.depth),[0,1,2,1,0,0,1]);
  assert.deepEqual(plan.map(r=>r.alpha),[.75,.375,.075,.75,1,1,1]);
  rows[1].visible=false;
  assert.deepEqual(kernel.compose(rows).map(r=>r.alpha),[.75,0,0,.75,1,1,1]);
  assert.equal(plan[2].alpha,.075);
  const deep=Array.from({length:16},(_,i)=>row(i+1,i,true));
  assert.equal(kernel.compose(deep).at(-1).depth,15);
  const many=Array.from({length:512},(_,i)=>row(i+1));
  assert.equal(kernel.compose(many).length,512);
  for(const invalid of [[],[...many,row(513)],[...deep,row(17,16)],[row(0)],[row(1),row(1)],
    [row(2),row(1,2)],[row(1,0,true),row(2),row(3,1)],[row(1,1,true)],
    [row(2,0,false,101)],[row(1.5)],[row(2**32)],[{...row(1),visible:1}]]){
    assert.throws(()=>kernel.compose(invalid),/layer/i);
  }
});
test("sibling moves preserve descendants and reject drops across folders",()=>{
  const rows=tree(),plan=kernel.compose(rows);
  assert.equal(endOf(plan,0),4);
  assert.throws(()=>endOf(plan,7),RangeError);
  assert.deepEqual(visibleRows(plan,new Set([1,6])),[0,4,5]);
  assert.equal(neighbor(plan,1,1),3);assert.equal(neighbor(plan,3,-1),1);
  assert.equal(moveLayer(rows,plan,1,-1),false);
  assert.equal(moveLayer(rows,plan,1,1),true);assert.deepEqual(ids(rows),[1,4,2,3,5,6,7]);
  assert.equal(dropLayer(rows,kernel.compose(rows),2,6),false);
  assert.equal(dropLayer(rows,kernel.compose(rows),1,6,true),true);
  assert.deepEqual(ids(rows),[5,6,7,1,4,2,3]);
  assert.equal(dropLayer(rows,kernel.compose(rows),1,5),true);
  assert.equal(dropLayer(rows,kernel.compose(rows),4,2,true),true);
  assert.deepEqual(rows,tree());
  assert.equal(dropLayer(rows,kernel.compose(rows),2,4),false);
});
test("projection inverts the selected floor and survives arena resize, close and reuse",()=>{
  const camera={yaw:.7,tilt:.44,k:13,x:620,y:384};
  const a=[20,-16,10.5],out=kernel.project(camera,a);
  const match=kernel.anchor(camera,out[0],out[1],a[2]);
  assert.ok(match.every((x,i)=>Math.abs(x-a[i])<1e-7));
  const other={...camera,yaw:-.14,tilt:1.16,k:7,x:1300,y:600};
  const moved=kernel.project(other,match);
  const back=kernel.anchor(other,moved[0],moved[1],a[2]);
  assert.ok(back.every((x,i)=>Math.abs(x-a[i])<1e-7));
  assert.equal(kernel.anchor({...camera,tilt:0},50,140,1),null);
  assert.equal(kernel.project(camera,new Float32Array(3072)).length,3072);
  kernel.close();kernel.close();
  assert.deepEqual(kernel.project(camera,a),out);
  assert.throws(()=>kernel.project(camera,[1,2]),/triples/);
  assert.throws(()=>kernel.project({...camera,k:-1},a),/view/);
  assert.throws(()=>kernel.project(camera,[0,1,Infinity]),/coordinates/);
});
test("bookmarks own their poses and layer states and survive a missing annotation",()=>{
  const doc=example(),d=active(doc),b=d.bookmarks[0];
  d.layers[0].opacity=32;d.pose.gap=4;
  assert.equal(b.layers[0].opacity,100);assert.equal(b.pose.gap,0);
  recall(d,b);d.pose.zoom=2;d.layers[0].name="Changed";
  assert.equal(d.layers[0].opacity,100);assert.equal(d.pose.gap,0);
  assert.equal(b.pose.zoom,1);assert.equal(b.layers[0].name,"Annotations");
  removeNote(d,8);assert.equal(b.note,0);
  d.path="local/path";d.ref.url="https://example.org";d.pose.unknown=true;
  const canonical=serialize(doc,kernel);
  assert.doesNotMatch(canonical,/local\/path|example\.org|unknown/);
  assert.equal(serialize(parse(canonical,kernel),kernel),canonical);
});
test("reject inconsistent anchors, malformed copies and oversized manifests before activation",()=>{
  for(const damage of [
    p=>p.version++,p=>p.focus=4,p=>p.datasets[1].id=1,p=>p.output.width=4096,
    p=>p.title="\u0000",p=>p.datasets[0].ref.builtin="bench",p=>p.datasets[0].pose.tilt=0,
    p=>p.datasets[0].layers.splice(-1),p=>p.datasets[0].layers[0].parent=1,
    p=>p.datasets[0].layers[1].role="other",p=>p.datasets[0].layers[0].level=8,
    p=>p.datasets[0].bookmarks[0].layers[0].opacity=120,p=>p.datasets[0].bookmarks[0].note=9,
    p=>p.datasets[0].notes[0].clock=true,p=>p.datasets[0].notes[0].level=-1,
    p=>p.datasets[0].notes[0].at=[1,2],p=>p.datasets[0].notes[0].level=2,
    p=>p.datasets[0].notes=Array(maxNotes+1).fill(p.datasets[0].notes[0]),
    p=>p.datasets[0].bookmarks=Array(maxViews+1).fill(p.datasets[0].bookmarks[0])
  ]){
    const p=example();damage(p);
    assert.throws(()=>parse(JSON.stringify(p),kernel));
  }
  assert.throws(()=>parse("{}",kernel),/version/);assert.throws(()=>parse("{",kernel),/JSON/);
  assert.throws(()=>parse("á".repeat(manifestLimit/2+1),kernel),/4 MiB/);
});
test("history coalesces a drag, rolls back bad edits, respects limits and clears redo on a branch",()=>{
  const h=new History(kernel,2);
  let p=example();h.reset(p);assert.ok(!h.dirty(p));h.begin(p);
  active(p).pose.gap=2;h.begin(p);active(p).pose.gap=8;
  assert.ok(h.finish(p));assert.equal(h.past.length,1);assert.ok(h.dirty(p));
  p=h.travel(p);assert.ok(!h.dirty(p));p=h.travel(p,true);assert.equal(active(p).pose.gap,8);
  h.begin(p);active(p).pose.gap=2;p=h.cancel(p);assert.equal(active(p).pose.gap,8);
  assert.throws(()=>h.edit(p,d=>d.pose.zoom=-1));assert.equal(active(p).pose.zoom,1);
  for(const gap of [6,5,4])p=h.edit(p,d=>d.pose.gap=gap);
  assert.equal(h.past.length,2);p=h.travel(p);assert.equal(active(p).pose.gap,5);
  p=h.edit(p,d=>d.pose.gap=10);assert.equal(h.future.length,0);
  h.reset(p);assert.equal(h.past.length,0);assert.equal(h.dirty(p),false);
});

test("detect supported suffixes and forward only public view parameters",async()=>{
  assert.deepEqual(detect("a.BluEPrint.JSON"),{kind:"site",ext:"blueprint.json"});
  assert.deepEqual(detect("x.laz.gz"),{kind:"survey",ext:"laz.gz"});
  assert.deepEqual(detect("x.JSONL.gz"),{kind:"log",ext:"jsonl.gz"});
  assert.throws(()=>detect("secret.txt"));
  const url=exampleURL("rim",{strip:10005,time:4.375,lon:23,path:"a",yaw:Infinity,private:21});
  assert.equal(url.search,"?dataset=rim&strip=10005&at=4.375");
  assert.throws(()=>exampleURL("private"),/Unknown/);
  await assert.rejects(projectShelf(kernel,null).list(),/storage/);
});
test("check the final partial chunk, cancellation and same-size replacements",async()=>{
  const block=new Uint8Array(chunkBytes),file=new File([block,"Z"],"original.las");
  const sent=[],ref={id:5,ext:"las",...await identity(file,null,value=>sent.push(value))};
  assert.equal(ref.sha256.length,2);
  assert.deepEqual(sent,[chunkBytes/(chunkBytes+1),1]);
  const accepted=await matchSource(ref,new Blob([block,"Z"]));
  assert.equal(accepted.name,"dataset-5.las");assert.equal(accepted.lastModified,0);
  await assert.rejects(matchSource(ref,new Blob([block,"X"])),/Different/);
  await assert.rejects(matchSource(ref,new Blob([block])),/Different/);
  const ctrl=new AbortController();
  await assert.rejects(identity(file,ctrl.signal,()=>ctrl.abort()),{name:"AbortError"});
  await assert.rejects(identity({size:maxSource+1}),/2 GiB/);
  await assert.rejects(identity(new Blob()),/non-empty/);
});
async function local(){
  const input=new File(['{"ms":1,"topic":"air","value":3}\n'],"private-location.ndjson");
  const ref={ext:"ndjson",...await identity(input)};
  const d=createDataset(3,"log","Station",ref);
  d.notes.push({id:1,title:' =cmd("hi")',detail:"-12, +4",level:-1,time:1.5,at:[0,0,1.5],clock:true,strip:0});
  d.bookmarks.push(bookmark(d,"Observation",1));
  const p=createProject("Monitoring",[d]);
  return {input,p,selected:new Map([[3,input]])};
}
const asZip=b=>new File([b],"package.zip");
test("references omit local originals and paths, CSV preserves quotes and neutralizes formula prefixes",async()=>{
  const {p}=await local();
  const csv=annotationsCSV(p);
  assert.match(csv,/"' =cmd\(""hi""\)","'-12, \+4","elapsed seconds","","",1\.5,"","",1\.5\r\n/);
  const manifest=manifestBlob(p,kernel);
  const {project,files}=await openProject(new File([manifest],"plan.workspace.json"),kernel);
  assert.deepEqual(project,p);assert.equal(files.size,0);
  const archive=await exportProject(p,kernel,new Map());
  const entries=await unbundle(archive);
  assert.deepEqual([...entries.keys()],["manifest.json","notes.csv","README.txt"]);
  assert.equal(await entries.get("notes.csv").text(),csv);
  assert.doesNotMatch(await archive.text(),/private-location|topic/);
  const bad=copy(p);bad.datasets[0].ref.sha256=[];
  assert.throws(()=>manifestBlob(bad,kernel),/identity/);
});
test("portable reviews round-trip, include only requested files and use repeatable member ordering",async()=>{
  const {p,input,selected}=await local();
  const snapshots=[],render=async (d,v,i,n)=>{
    snapshots.push([d.id,v?.name??null,i,n]);
    return new Blob([String(i)]);
  };
  const a=await exportProject(p,kernel,selected,render);
  assert.deepEqual(snapshots,[[3,null,0,2],[3,"Observation",1,2]]);
  const b=await exportProject(p,kernel,selected,render);
  assert.deepEqual(await a.arrayBuffer(),await b.arrayBuffer());
  assert.deepEqual([...(await unbundle(a)).keys()],["manifest.json","notes.csv","data/3.ndjson","review/00.png","review/01.png","README.txt"]);
  const {project,files}=await openProject(asZip(a),kernel);
  assert.deepEqual(project,p);assert.equal(await files.get(3).text(),await input.text());
  assert.doesNotMatch(await a.text(),/private-location/);
  await assert.rejects(checkSources(p,[[1,input]]),/Unexpected/);
  await assert.rejects(checkSources(p,[[3,input],[3,input]]),/Unexpected/);
  const ctrl=new AbortController();ctrl.abort();
  await assert.rejects(openProject(asZip(a),kernel,ctrl.signal),{name:"AbortError"});
});
test("ZIP rejects corruption, unsupported entries and source substitution even with valid CRCs",async()=>{
  const {input,p}=await local(),manifest=["manifest.json",manifestBlob(p,kernel)];
  const good=await bundle([manifest]),data=new Uint8Array(await good.arrayBuffer());
  for(const i of [0,8,14,30,43,data.length-1]){
    const bad=data.slice();bad[i]^=1;await assert.rejects(unbundle(new Blob([bad])));
  }
  await assert.rejects(unbundle(good.slice(1)));
  await assert.rejects(bundle([manifest,manifest]),/duplicate/);
  await assert.rejects(bundle([["notes.csv",input]]),/Missing/);
  for(const name of ["data/../notes.csv","/data/3.ndjson","data/3..ndjson","example.png","review/private.png"]){
    await assert.rejects(bundle([manifest,[name,input]]),/Unexpected/);
  }
  await assert.rejects(openProject(asZip(await bundle([manifest,["data/4.ndjson",input]])),kernel),/Unexpected dataset/);
  const bad=new Blob(["x".repeat(input.size)]);
  await assert.rejects(openProject(asZip(await bundle([manifest,["data/3.ndjson",bad]])),kernel),/Different/);
});
