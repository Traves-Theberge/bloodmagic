// Run with a docs root URL and Playwright Core. These checks use the Blood
// controls and exported artifacts on a clean browser profile.
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {join}=require("node:path");
const {say,live,launch,press,click,download,manifest,choose,openFile,addData,viewport,run}=require("./workspace_browser.cjs");
const data=name=>readFileSync(join(__dirname,"../docs/web_project_studio/data",name));
const csv=async p=>String(await download(p,"field")).trim().split("\r\n");
const current=doc=>doc.datasets.find(d=>d.id===doc.focus);

async function trail(p){
  await launch(p,"?dataset=trails&route=4&distance=3000");
  await say(p,"9 SECTIONS");
  const d=current(await manifest(p));
  assert.equal(d.ref.builtin,"trails");
  assert.equal(d.pose.route,4);
  assert.equal(d.pose.distance,3000);
  const rows=await csv(p);
  assert.equal(rows.length,436);
  assert.match(rows[1],/USDA Forest Service/);
  assert.ok(Math.abs(+rows[1].split(",")[5]-1429)<1);
  assert.match(rows.at(-1),/NAVD88/);
  await press(p,"n");await p.keyboard.insertText("Monitor Ridge");await press(p,"Enter");
  const note=current(await manifest(p)).notes.at(-1);
  assert.equal(note.distance,3000);assert.equal(note.route,4);
  assert.ok(note.at[2]>1000);
  await press(p,"z");assert.equal(current(await manifest(p)).notes.length,0);
  await press(p,"y");assert.deepEqual(current(await manifest(p)).notes.at(-1),note);
  await viewport(p);
}

async function tunnel(p){
  await launch(p,"?dataset=bedretto&bookmark=3");
  await say(p,"327,263 RETURNS");
  const doc=await manifest(p),d=current(doc);
  assert.equal(d.kind,"cloud");
  assert.equal(d.pose.angle,105);assert.equal(d.pose.cut,.32);
  const rows=await csv(p);
  assert.equal(rows.length,9404);
  assert.match(rows[1],/Pooya Hamdi/);
  assert.match(rows[1],/,"m",105,.*,"","",/);
  // The upper cloud moves the cut to a picked point. The linked profile
  // selects a point already in the cut and preserves its position.
  const hit=await p.locator("canvas").evaluate(c=>{
    const {data}=c.getContext("2d").getImageData(363,738,622,87);
    for(let i=0;i<data.length;i+=4)if(data[i]>140&&data[i]>data[i+1]+40)
      return [363+(i/4)%622,738+Math.floor(i/4/622)];
  });
  assert.ok(hit,"Visible survey returns in the section");
  await click(p,...hit);await say(p,"Return ");
  await press(p,"n");await say(p,"New field note");
  await p.keyboard.insertText("Tunnel return");await press(p,"Enter");
  const picked=current(await manifest(p)).notes.at(-1);
  assert.equal(picked.angle,105);assert.equal(picked.cut,.32);
  assert.ok(rows.some(row=>row.split(",").slice(2,5).map(Number).every((v,i)=>Math.abs(v-picked.at[i])<1e-7)));
  await press(p,"f");
  assert.equal(current(await manifest(p)).pose.face,true);
  const zip=await download(p,"zip");
  assert.equal(zip.readUInt32LE(0),0x04034b50);
  await launch(p);await openFile(p,"review.zip",zip);
  await say(p,"Opened");
  assert.deepEqual(current(await manifest(p)).notes.at(-1),picked);
  await viewport(p);
}

const track=Buffer.from([
  '<?xml version="1.0"?><gpx version="1.1" creator="test" xmlns="http://www.topografix.com/GPX/1/1">',
  "<trk><name>Two &amp; Three</name><trkseg>",
  '<trkpt lat="46.165" lon="-122.190"><ele>10</ele></trkpt>',
  '<trkpt lat="46.166" lon="-122.191"/><trkpt lat="46.167" lon="-122.192"><ele>12</ele></trkpt>',
  '</trkseg><trkseg><trkpt lat="46.16" lon="-122.2"/><trkpt lat="46.161" lon="-122.202"/></trkseg></trk>',
  '<rte><name>Plan</name><rtept lat="46.162" lon="-122.19"/><rtept lat="46.16" lon="-122.188"/></rte></gpx>'
].join(""));

async function local(p){
  await launch(p);
  await addData(p,"invalid.gpx",Buffer.from("<!DOCTYPE gpx><gpx/>"));
  await say(p,"Unsupported dataset");
  assert.equal((await manifest(p)).datasets.length,5);
  await addData(p,"test.gpx",track);await say(p,"3 SECTIONS");
  const profile=await csv(p);
  assert.match(profile[1],/Two & Three/);assert.match(profile[1],/,10,"GPX height/);
  assert.match(profile[2],/,"","GPX height/);
  const geo=data("trails.geojson"),raster=data("terrain.tif");
  await addData(p,"trail.geojson",geo);await say(p,"9 SECTIONS");
  await press(p,"i");
  await choose(p,()=>p.mouse.click(1232,259),"elevation.tif",raster);
  await say(p,"NAVD88");
  const heights=await csv(p);
  assert.match(heights[1],/,"NAVD88","terrain"/);
  const doc=await manifest(p);
  assert.equal(current(doc).ref.surface.bytes,raster.length);
  const zip=await download(p,"zip",{keep:[1]});
  await launch(p);await openFile(p,"review.zip",zip);await say(p,"Opened");
  assert.equal(current(await manifest(p)).kind,"route");
  await press(p,"i");
  await choose(p,()=>p.mouse.click(1203,344),"wrong.tif",geo);
  await say(p,"Different file");
  await choose(p,()=>p.mouse.click(1203,344),"same.tif",raster);
  await say(p,"NAVD88");
  assert.deepEqual(await csv(p),heights);
  await addData(p,"static.laz",data("bedretto.laz"));await say(p,"327,263 RETURNS");
  assert.equal(current(await manifest(p)).kind,"cloud");
  const flight=readFileSync(join(__dirname,"../docs/web_signals_studio/data/rim-passes.laz"));
  await addData(p,"flight.laz",flight);await say(p,"4 STRIPS");
  assert.equal(current(await manifest(p)).kind,"survey");
  await addData(p,"flight.laz",flight,true);await say(p,"RETURNS");
  assert.equal(current(await manifest(p)).kind,"cloud");
}
run("Project paths, cuts and local survey files",async p=>{
  await trail(p);await tunnel(p);await local(p);
}).catch(e=>{console.error(e);process.exitCode=1});
