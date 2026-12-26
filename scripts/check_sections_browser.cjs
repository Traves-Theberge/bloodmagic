// node scripts/check_sections_browser.cjs http://127.0.0.1:8080/
// Uses only the studio samples and in-memory files. No external API or device.
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {join}=require("node:path");
const {laser}=require("./map_fixtures.cjs");
const {snap,idle,frame,file,problem,submit,launch,download,openFile,range,clickScene,run}=require("./workspace_browser.cjs");
const data=name=>readFileSync(join(__dirname,"../docs/web_project_studio/data",name));
const recall=async(p,n)=>{await p.click('[data-view="'+n+'"] .recall');await frame(p)};
const narrow=async p=>{
  for(const width of [1024,820,390,320]){
    await p.setViewportSize({width,height:810});await frame(p);
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0,"Overflow at "+width);
  }
  await p.setViewportSize({width:1450,height:910});await frame(p);
};
async function switchTo(p,n){
  await p.click('[data-dataset="'+n+'"]');await idle(p);await frame(p);
  assert.equal((await snap(p)).focus,n);
}

async function trail(p){
  const requests=[];
  const watch=r=>requests.push(new URL(r.url()).pathname);
  p.on("request",watch);
  await launch(p,"?dataset=trails");
  p.off("request",watch);
  assert.ok(!requests.some(x=>x.endsWith(".laz")||x.endsWith("atlas_plans.wasm")));
  const s=await snap(p);
  assert.equal(s.builtin,"trails");assert.equal(s.routes,9);assert.equal(s.datasets,2);
  assert.equal(s.pose.distance,3000);assert.equal(s.pose.route,4);
  const csv=String(await download(p,"field")).trim().split("\r\n");
  assert.equal(csv.length,436);assert.match(csv[1],/USDA Forest Service/);
  assert.ok(Math.abs(+csv[1].split(",")[5]-1429)<1);
  assert.match(csv.at(-1),/NAVD88/);
  await recall(p,3);assert.equal((await snap(p)).pose.route,5);
  await p.selectOption("#route","4");
  await p.click("#pin");await clickScene(p,.68,.86);
  await p.fill("#noteTitle","Check profile");await submit(p);
  assert.equal((await snap(p)).notes,1);
  const anchor=(await snap(p)).pose.distance;
  assert.ok(anchor>2000&&anchor<2700);
  const box=await p.locator("#scene").boundingBox();
  const y=box.y+box.height*.9;
  await p.mouse.move(box.x+box.width*.67,y);await p.mouse.down();
  await p.mouse.move(box.x+box.width*.25,y,{steps:7});await p.mouse.up();await frame(p);
  assert.ok((await snap(p)).pose.distance<920);
  await p.click("[data-note='1']");await frame(p);
  assert.equal((await snap(p)).pose.distance,anchor);
  await p.click("#play");await p.waitForFunction(m=>window.__bloodmagic.snapshot().pose.distance>m,anchor);
  await p.click("#play");
  await narrow(p);
  console.log("Trail sampling, source credits, profile dragging, notes, playback and narrow layouts passed");
}

async function tunnel(p){
  await switchTo(p,2);
  const s=await snap(p);
  assert.equal(s.builtin,"bedretto");assert.equal(s.points,327263);
  assert.equal(await p.isVisible("#play"),false);
  assert.equal(await p.locator('#mode option[value="1"]').count(),0);
  assert.equal(await p.locator('#mode option[value="2"]').count(),1);
  await p.click("#manage");
  assert.ok(await p.locator("#creditInput").evaluate(e=>e.readOnly));
  assert.ok(await p.isDisabled("#units"));
  await p.click("#close");
  await recall(p,3);assert.equal((await snap(p)).section,9403);
  const csv=String(await download(p,"field")).trim().split("\r\n");
  assert.equal(csv.length,9404);assert.match(csv[1],/Pooya Hamdi/);
  assert.match(csv[1],/,"m",105,.*,"","",/);
  await p.click("#pin");await frame(p);
  // Find an actual warm point in the plot, away from captions/axes.
  const hit=await p.evaluate(()=>{
    const el=document.querySelector("#scene"),w=el.width,h=el.height,box=el.getBoundingClientRect();
    const buf=el.getContext("2d").getImageData(0,0,w,h).data;
    for(let y=Math.floor(h*.824);y<h*.92;y++)for(let x=Math.floor(w*.15);x<w*.7;x++){
      const i=(y*w+x)*4;
      if(buf[i]>172&&buf[i+1]>122&&buf[i+2]<180)return [box.x+x/w*box.width,box.y+y/h*box.height];
    }
  });
  assert.ok(hit);await p.mouse.click(...hit);
  await p.fill("#noteTitle","Return");await submit(p);
  const doc=JSON.parse(await download(p,"manifest")),note=doc.datasets[1].notes[0];
  assert.equal(note.angle,105);assert.equal(note.cut,.32);
  assert.ok(csv.some(row=>row.split(",").slice(2,5).map(Number).every((v,i)=>v===note.at[i])));
  await recall(p,4);assert.equal(await p.inputValue("#orientation"),"section");
  await range(p,"#cursor",.56);assert.equal((await snap(p)).pose.face,true);
  await p.selectOption("#angle","90");await frame(p);
  assert.equal((await snap(p)).pose.angle,90);
  await narrow(p);
  const zip=await download(p,"workspace");
  await p.locator("#scene").press("ArrowRight");assert.ok(!(await snap(p)).pose.face);
  await openFile(p,"sections.zip",zip);
  assert.equal((await snap(p)).pose.face,true);
  await p.click("[data-note='1']");assert.equal((await snap(p)).pose.angle,105);
  await p.selectOption("#orientation","iso");await p.selectOption("#thickness","1");
  await range(p,"#cursor",.5);assert.equal((await snap(p)).section,327263);
  console.log("LAZ, cut membership, measured pin, camera, units, CSV and workspace ZIP passed");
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
  await p.click("#new");await p.selectOption("#kind","local");
  await p.setInputFiles("#sourceFile",file("test.gpx",Buffer.from("<!DOCTYPE gpx><gpx/>")));
  await p.click("#submit");await p.waitForSelector("#problem");
  assert.match(await problem(p),/document type/);
  await p.setInputFiles("#sourceFile",file("test.gpx",track));await submit(p);
  assert.equal((await snap(p)).routes,3);
  assert.deepEqual(await p.locator("#route option").allTextContents(),["Two & Three · 1","Two & Three · 2","Plan"]);
  const csv=String(await download(p,"field")).trim().split("\r\n");
  assert.match(csv[1],/,10,"GPX height/);assert.match(csv[2],/,"","GPX height/);
  await p.selectOption("#route","2");await p.click("#pin");await clickScene(p,.5,.9);
  await p.fill("#noteTitle","Plan");await submit(p);
  assert.equal(JSON.parse(await download(p,"manifest")).datasets[0].notes[0].at[2],null);
  const grid=data("terrain.tif");
  await p.click("#add");await p.setInputFiles("#sourceFile",file("again.gpx",track));
  await p.setInputFiles("#routeTerrain",file("grid.tif",grid));await submit(p);
  assert.equal((await snap(p)).focus,2);
  const heights=String(await download(p,"field")).trim().split("\r\n");
  assert.match(heights[1],/,"NAVD88","terrain"/);assert.ok(+heights[1].split(",")[5]>1000);
  await p.click("#export");await p.selectOption("#format","workspace");
  const boxes=p.locator("#attachments input");assert.equal(await boxes.count(),3);
  for(const box of await boxes.all())assert.ok(!await box.isChecked());
  await p.check("#attach2");
  const [zip]=await Promise.all([p.waitForEvent("download"),submit(p)]);
  const bytes=readFileSync(await zip.path());await zip.delete();
  await openFile(p,"partial.zip",bytes);
  assert.ok(!(await snap(p)).ready);assert.match(await p.textContent("#missingText"),/tif/i);
  const wrong=Buffer.from(grid);wrong[wrong.length-1]^=1;
  await p.setInputFiles("#replacement",file("wrong.tif",wrong));await idle(p);
  await p.waitForFunction(()=>/Different file/.test(document.getElementById("status").textContent));
  assert.ok(!(await snap(p)).ready);
  await p.setInputFiles("#replacement",file("renamed.tif",grid));
  await p.waitForFunction(()=>window.__bloodmagic.snapshot().ready);await frame(p);
  assert.equal(String(await download(p,"field")).trim(),heights.join("\r\n"));
  await p.click("#save");await p.check("#attach2");await p.check("#attachterrain-2");await submit(p);
  await launch(p,"?dataset=bedretto&software=1&angle=105&thickness=.01&cut=.32");
  assert.equal((await snap(p)).section,9403);assert.equal((await snap(p)).gpu,false);
  await p.click("#open");await p.locator(".entry button").first().click();await idle(p);await frame(p);
  const back=await snap(p);
  assert.equal(back.focus,2);assert.equal(back.routes,3);assert.ok(back.ready&&back.saved&&!back.gpu);
  await p.click("#manage");await p.click("#release");await idle(p);
  assert.ok(!(await snap(p)).ready);
  await p.setInputFiles("#replacement",file("track.gpx",track));await idle(p);
  await p.waitForFunction(()=>/Relink the terrain/.test(document.getElementById("status").textContent));
  assert.ok(!(await snap(p)).ready);
  await p.setInputFiles("#replacement",file("grid.tif",grid));
  await p.waitForFunction(()=>window.__bloodmagic.snapshot().ready);
  await p.click("#add");await p.setInputFiles("#sourceFile",file("untimed.laz",data("bedretto.laz")));
  assert.ok(!await p.isChecked("#staticView"));await submit(p);
  assert.equal((await snap(p)).kind,"cloud");assert.equal((await snap(p)).points,327263);
  const las=laser();
  const addLaser=async(force=false)=>{
    await p.click("#add");await p.setInputFiles("#sourceFile",file("survey.las",las));
    if(force)await p.check("#staticView");
    await submit(p);return snap(p);
  };
  const flat=await addLaser();
  assert.equal(flat.kind,"cloud");assert.equal(flat.points,63);
  for(let j=0;j<64;j++)las.writeDoubleLE(10+j*.01,las.readUInt32LE(96)+36*j+22);
  assert.equal((await addLaser()).kind,"survey");
  assert.equal((await addLaser(true)).kind,"cloud");
  console.log("GPX, masks, XML, paired sources, restore, software, static and timed LAS passed");
}

run("Field sections",async p=>{
  await trail(p);
  await tunnel(p);
  await local(p);
}).catch(e=>{console.error(e);process.exitCode=1});
