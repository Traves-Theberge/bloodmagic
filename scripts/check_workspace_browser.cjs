// node scripts/check_workspace_browser.cjs http://127.0.0.1:8080/
// Set ATLAS_WEBKIT=1 and ATLAS_WEBKIT_BIN to exercise the WebKit fallback.
// This creates an isolated browser context. No persistent profile or hardware.
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {gunzipSync}=require("node:zlib");
const {join}=require("node:path");
const {root,url,snap,idle,frame,file,problem,ok,submit,launch,download,openFile,range,addData,clickScene,run}=require("./workspace_browser.cjs");
const fixture=gunzipSync(readFileSync(join(__dirname,"../docs/web_signals_studio/data/bench.bin")));

async function component(p){
  await p.goto(new URL("storybook/?story=bm_map_workspace",root).href);
  const sampleFrame=p.frameLocator(".workspace-preview iframe");
  const viewer=sampleFrame.locator("body[data-ready] canvas[data-blood]");
  await viewer.waitFor();
  await viewer.focus();
  const live=sampleFrame.locator("[data-blood-live]");
  const read=async()=>{await frame(p);return await live.textContent()};
  let value="";
  for(let i=0;i<8&&!value.includes("Arrow keys");i++){
    await p.keyboard.press("Tab");value=await read();
  }
  assert.match(value,/Process hall, 100 percent/);
  await p.keyboard.press("Space");assert.match(await read(),/Process hall, Hidden/);
  await p.keyboard.press("Space");assert.match(await read(),/Process hall, 100%/);
  await p.keyboard.press("Shift+ArrowUp");
  await p.keyboard.press("ArrowDown");assert.match(await read(),/Operations/);
  await p.keyboard.press("z");assert.match(await read(),/Undone/);
  await p.keyboard.press("ArrowDown");assert.match(await read(),/Process hall/);
  await p.keyboard.press("-");assert.match(await read(),/Process hall, 95%/);
  await p.keyboard.press("]");assert.match(await read(),/Mount/);
  await p.setViewportSize({width:375,height:844});
  await frame(p);assert.ok(await p.evaluate(()=>document.body.scrollWidth<=375));
  await p.setViewportSize({width:1450,height:910});

  await p.goto(new URL("guides/?read=workspace#embed-a-layer-tree",root).href);
  await p.waitForSelector("#embed-a-layer-tree");
  const source=readFileSync(join(__dirname,"../docs/guides/workspace.md"),"utf8");
  const examples=source.split("```html\n").slice(1).map(s=>s.split("\n```")[0]);
  const rendered=await p.locator(".guide-content pre").allTextContents();
  for(const [name,first,next] of [["layer","CAM-201","CAM-202"],["trail","Monitor Ridge","Toutle"],["cloud","9,403 returns","32.5%"]]){
    const sample=examples.find(s=>s.includes("./web_"+name+"_inspector/"));
    assert.ok(sample&&rendered.some(t=>t.trim()===sample));
    // Only the page containing the documented iframe is synthetic.
    const pageURL=new URL(name+"-example.html",root).href;
    await p.route(pageURL,route=>route.fulfill({contentType:"text/html",body:'<!doctype html><meta charset="utf-8">'+sample}),{times:1});
    await p.goto(pageURL);
    const embed=p.frameLocator("iframe");
    const canvas=embed.locator("body[data-ready] canvas[data-blood]");
    await canvas.waitFor();
    const status=embed.locator("[data-blood-live]");
    await status.filter({hasText:first}).waitFor({state:"attached"});
    await canvas.focus();
    await p.keyboard.press("]");
    await status.filter({hasText:next}).waitFor({state:"attached"});
  }
  console.log("Storybook, keyboard moves, narrow layout and published inspector iframe passed");
}

async function surveyEmbeds(p){
  const trails=["bm_section_view","bm_route_profile","bm_workspace"];
  const clouds=["bm_cloud_section","bm_point_cloud","bm_point_view","bm_laz"];
  for(const name of [...trails,...clouds]){
    const cloud=clouds.includes(name);
    const path=cloud?/web_cloud_inspector/:/web_trail_inspector/;
    await p.goto(new URL("storybook/?story="+name,root).href);
    const sample=p.locator("#mini-stage .workspace-preview iframe");
    await sample.contentFrame().locator("body[data-ready] canvas[data-blood]").waitFor();
    assert.match(await sample.getAttribute("src"),path);
    assert.equal(await p.locator("#tab-preview").textContent(),"Design preview");
    await p.click("#tab-studio");
    if(name==="bm_cloud_section"){
      const frame=p.frameLocator("#studio-iframe");
      await frame.locator("body[data-ready] canvas").focus();
      const live=frame.locator("[data-blood-live]");
      await p.keyboard.press("i");
      await live.filter({hasText:"327263 of 327263 returns"}).waitFor({state:"attached"});
      assert.match(await live.textContent(),/Pooya Hamdi/);
      await p.keyboard.press("Escape");
      await p.keyboard.press("]");
      await live.filter({hasText:"50.5%"}).waitFor({state:"attached"});
      await p.keyboard.press("b");
      assert.ok(await frame.locator("[data-blood-input]").evaluate(e=>e===document.activeElement));
      await p.keyboard.press("Escape");
    }else if(name==="bm_section_view"){
      const frame=p.frameLocator("#studio-iframe");
      await frame.locator("body[data-ready] canvas").focus();
      await p.keyboard.press("n");
      assert.ok(await frame.locator("[data-blood-input]").evaluate(e=>e===document.activeElement));
      await p.keyboard.press("Escape");
    }else{
      await p.locator("#shared-studio").waitFor();
      assert.match(await p.locator("#shared-studio").getAttribute("href"),path);
    }
  }
  console.log("Trail Survey and Cloud Section previews, live inspectors and shared studio links passed");
}

async function viewTest(p){
  const {unbundle}=await import("../docs/components/project/bundle.js");
  const first=await snap(p);
  assert.equal(first.builtin,"campus");assert.equal(first.notes,3);assert.equal(first.datasets,3);
  await p.click('[data-view="2"] .recall');assert.equal((await snap(p)).pose.gap,5);
  await p.click("#undo");await idle(p);assert.equal((await snap(p)).pose.gap,0);
  await p.click("#redo");await idle(p);assert.equal((await snap(p)).pose.gap,5);
  await p.click('[data-layer="2"] .fold');assert.equal(await p.isVisible('[data-layer="100"]'),false);
  await p.click('[data-layer="2"] .fold');
  await p.click('[data-layer="2"] .pick');await p.click("#lower");
  await p.click('[data-layer="3"] .eye');
  await p.click('[data-layer="101"] .pick');await range(p,"#opacity","63");
  await p.click("#pin");await clickScene(p);
  await p.fill("#noteTitle","Check, elevation");
  await p.fill("#noteBody","=2+1");await submit(p);
  assert.equal((await snap(p)).notes,4);
  await p.click("#capture");await p.fill("#viewName","Marked view");await submit(p);
  assert.equal((await snap(p)).bookmarks,5);
  await p.click('[data-view="1"] .recall');
  await p.click('[data-view="5"] .recall');assert.equal((await snap(p)).selection,4);
  const state=JSON.parse(await download(p,"manifest"));
  const d=state.datasets[0];
  assert.equal(d.layers.find(r=>r.id===101).opacity,63);
  assert.equal(d.layers.find(r=>r.id===3).visible,false);
  assert.ok(d.layers.findIndex(r=>r.id===2)>d.layers.findIndex(r=>r.id===6));
  assert.equal(d.notes[3].level,1);
  const csv=(await download(p,"csv")).toString();
  assert.ok(csv.includes('"Check, elevation"')&&csv.includes("'=2+1"));
  const image=await download(p,"png");
  assert.equal(image.readUInt32BE(16),1600);assert.equal(image.readUInt32BE(20),1000);
  const review=await download(p,"review");
  const parts=await unbundle(new Blob([review]));
  assert.equal([...parts.keys()].filter(k=>k.startsWith("review/")).length,6);
  assert.deepEqual(Buffer.from(await parts.get("review/00.png").arrayBuffer()),image);
  assert.ok(!(await parts.get("manifest.json").text()).includes("file:"));
  await openFile(p,"review.zip",review);
  assert.equal((await snap(p)).notes,4);
  await p.click("#open");await p.setInputFiles("#projectFile",file("wrong.json",Buffer.from('{"version":77}')));
  await p.click("#submit");await p.waitForSelector("#problem:visible");await p.click("#close");
  assert.equal((await snap(p)).notes,4);
  console.log("Layer order, visibility, opacity, undo/redo, note, bookmark, CSV and six review PNGs passed");
}

async function fileTest(p){
  const {unbundle}=await import("../docs/components/project/bundle.js");
  const sentinel="personal-name-must-stay-private";
  await addData(p,sentinel+".ndjson",fixture);
  assert.equal((await snap(p)).kind,"log");
  await range(p,"#cursor","5.8");await p.click("#capture");await p.fill("#viewName","Station A");await submit(p);
  await p.click("#save");await p.fill("#projectName","Night shift");
  assert.ok(!await p.isChecked("#retain input"));await submit(p);
  assert.equal((await snap(p)).saved,true);
  const reference=await download(p,"workspace");
  const parts=await unbundle(new Blob([reference]));
  assert.equal(parts.size,3);assert.ok(!reference.includes(sentinel));
  const manifest=JSON.parse(await parts.get("manifest.json").text());
  assert.equal(manifest.datasets.at(-1).ref.bytes,fixture.length);
  const attached=await download(p,"workspace",true);
  const all=await unbundle(new Blob([attached]));
  assert.equal(all.size,4);
  assert.deepEqual(Buffer.from(await all.get("data/4.ndjson").arrayBuffer()),fixture);
  await p.reload();await idle(p);
  await p.click("#open");await p.click("#shelf .entry button:first-child");await ok(p);
  assert.equal((await snap(p)).ready,false);
  assert.ok(await p.isVisible("#relink"));
  const wrong=Buffer.from(fixture);wrong[12]^=1;
  await p.setInputFiles("#replacement",file("other.ndjson",wrong));
  await p.waitForFunction(()=>document.querySelector("#status").textContent.includes("Different file"));
  assert.equal((await snap(p)).ready,false);
  await p.setInputFiles("#replacement",file("renamed.ndjson",fixture));
  await p.waitForFunction(()=>window.__bloodmagic.snapshot().ready);
  assert.equal((await snap(p)).pose.time,5.8);
  await p.click("#save");await p.check("#retain input");await submit(p);
  await p.reload();await idle(p);
  await p.click("#open");await p.click("#shelf .entry button:first-child");await ok(p);
  assert.equal((await snap(p)).ready,true);
  assert.equal((await snap(p)).kind,"log");assert.equal((await snap(p)).pose.time,5.8);
  const other=await p.context().newPage();
  try{
    await launch(other,"?dataset=bench");
    await other.click("#open");await other.click("#shelf .entry button:first-child");await ok(other);
    await p.click("#save");await p.check("#retain input");await submit(p);
    await other.click("#save");await other.check("#retain input");await other.click("#submit");
    await other.waitForSelector("#problem:visible");
    assert.match(await problem(other),/another tab/);
    await other.check("#asCopy");await submit(other);
  }finally{await other.close()}
  await openFile(p,"portable.zip",attached);
  assert.equal((await snap(p)).pose.time,5.8);
  await p.click("#open");await p.waitForSelector("#shelf .entry");
  assert.equal(await p.locator("#shelf .entry").count(),2);
  await p.locator("#shelf .entry button:last-child").first().click();
  await p.waitForFunction(()=>document.querySelectorAll("#shelf .entry").length===1);
  await p.click("#close");
  console.log("External references, mismatched relink, IDB restore, archive, stale save, save as copy and deletion passed");
}

async function handoffs(p){
  async function openTab(action){
    const [q]=await Promise.all([p.context().waitForEvent("page"),action()]);
    q.setDefaultTimeout(45000);
    await idle(q);await frame(q);
    return q;
  }
  const recorder=new URL("web_signals_studio/recorder/",root);
  // The recorder draws its controls in Blood and announces selections.
  await p.setViewportSize({width:1504,height:945});
  await p.goto(recorder+"?pass=10005&at=3.5");
  const live=p.locator("[data-blood-live]");
  await p.getByText("Strip 10005.",{exact:false}).waitFor({state:"attached"});
  await p.keyboard.press("e");await frame(p);
  let q=await openTab(()=>p.mouse.click(760,544));
  assert.equal((await snap(q)).builtin,"rim");
  assert.equal((await snap(q)).pose.strip,10005);
  assert.ok(Math.abs((await snap(q)).pose.time-3.5)<.005);await q.close();
  await p.setInputFiles("[data-blood-file]",file("private-recording.ndjson",fixture));
  await p.getByText("480 records",{exact:false}).waitFor({state:"attached"});
  await p.mouse.click(458,852);
  await p.keyboard.press("e");await frame(p);
  assert.match(await live.textContent(),/without positions, without camera/);
  q=await openTab(()=>p.mouse.click(740,606));
  let s=await snap(q);
  assert.equal(s.kind,"log");
  assert.equal(s.datasets,1,await q.locator("#status").textContent());
  assert.equal(s.builtin,null);
  assert.equal(new URL(q.url()).search,"");assert.equal(new URL(q.url()).hash,"");
  assert.equal(await q.evaluate(()=>window.opener===null),true);
  assert.ok(Math.abs(s.pose.time-4.125)<.2);
  assert.ok(!await q.isVisible("#position"));
  await q.click("#manage");
  const [saved]=await Promise.all([q.waitForEvent("download"),q.click("#keepSource")]);
  const bytes=readFileSync(await saved.path()).toString();
  assert.ok(!bytes.includes("GGA")&&!bytes.includes("RMC")&&!bytes.includes("jpeg"));
  await saved.delete();await q.close();
  await p.goto(new URL("web_blueprint_studio/",root).href);
  await p.waitForFunction(()=>window.__bloodmagic?.snapshot().ready);
  await p.click("#export:enabled");
  await p.waitForSelector("dialog[open] button#workspace");
  q=await openTab(()=>p.click("dialog[open] button#workspace"));
  s=await snap(q);
  assert.equal(s.kind,"site");assert.equal(s.datasets,1,await q.locator("#status").textContent());
  assert.equal(s.builtin,null);
  assert.equal(await q.locator("#rows [data-layer='100']").count(),1);
  assert.equal(new URL(q.url()).search,"");
  await q.click("#manage");
  const [project]=await Promise.all([q.waitForEvent("download"),q.click("#keepSource")]);
  const doc=JSON.parse(readFileSync(await project.path()));
  assert.equal(doc.references.length,0);
  assert.ok(doc.levels.length>=1);
  await project.delete();await q.close();
  console.log("Recorder time and camera, private recording filtering and blueprint vector transfer passed");
}

async function interact(p){
  await launch(p,"?dataset=rim&strip=10005&at=4.375&yaw=0.68");
  const initial=await snap(p);
  assert.equal(initial.pose.strip,10005);assert.equal(initial.pose.time,4.375);assert.equal(initial.pose.yaw,.68);
  await p.click("#play");await p.waitForFunction(()=>window.__bloodmagic.snapshot().pose.time>4.48);
  await p.click("#play");
  await p.selectOption("#strip","10006");
  await p.selectOption("#orientation","top");
  await p.locator("#scene").press("ArrowRight");
  assert.ok((await snap(p)).pose.yaw<0);
  const box=await p.locator("#scene").boundingBox();
  const x=box.x+box.width*.5,y=box.y+box.height*.5;
  await p.mouse.move(x,y);
  await p.mouse.down();await p.mouse.move(x+22,y+21,{steps:5});await p.mouse.up();
  assert.ok((await snap(p)).pose.yaw<-.2);
  await p.mouse.wheel(0,-125);await p.waitForFunction(()=>window.__bloodmagic.snapshot().pose.zoom>1.01);
  await p.click("#fit");assert.equal((await snap(p)).pose.zoom,1);
  await p.click('[data-dataset="3"]');
  await p.waitForFunction(()=>window.__bloodmagic.snapshot().kind==="log");
  await p.click("#pin");await clickScene(p);
  if(!await p.isVisible("#modal")){
    await p.click('[data-view="1"] .recall');
    await clickScene(p,.5,.4);
  }
  await p.fill("#noteTitle","Beam");await submit(p);
  assert.equal((await snap(p)).notes,1);
  await p.click("#editNote");await p.click("#delete");
  assert.equal((await snap(p)).notes,0);
  for(const width of [1280,1024,961,900,680,390,320]){
    await p.setViewportSize({width,height:800});await frame(p);
    const overflow=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
    assert.equal(overflow,0,"horizontal overflow at "+width);
  }
  await p.selectOption("#switchDataset","1");
  await p.waitForFunction(()=>window.__bloodmagic.snapshot().kind==="site");
  await p.click("#add");
  await p.setInputFiles("#sourceFile",file("bad.laz",Buffer.from("This is not a survey")));
  await p.click("#submit");await p.waitForSelector("#problem:visible");
  assert.equal((await snap(p)).kind,"site");
  await p.click("#close");
  await p.setViewportSize({width:1390,height:875});
  await launch(p,"?dataset=bench&software=1");
  assert.equal((await snap(p)).gpu,false);
  await addData(p,"channel.jsonl",Buffer.from('{"ts_ms":800,"topic":"temp","value":12}\n{"ts_ms":1800,"topic":"temp","value":9}\n'));
  assert.equal((await snap(p)).kind,"log");assert.equal((await snap(p)).ready,true);
  await p.click("#pin");await clickScene(p);
  await p.fill("#noteTitle","Sample time");await submit(p);
  const csv=await download(p,"csv");
  assert.ok(csv.includes("elapsed seconds"));
  console.log("Flight time and pose, layer choices, clock, ray note, phone layout, malformed LAS, Canvas and scalar log passed");
}

run("Workspace",async p=>{
  await launch(p);
  await viewTest(p);
  await fileTest(p);
  await interact(p);
  await handoffs(p);
  await component(p);
  await surveyEmbeds(p);
}).catch(e=>{console.error(e);process.exitCode=1});
