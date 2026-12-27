// node scripts/check_workspace_browser.cjs http://127.0.0.1:8080/
// Set ATLAS_WEBKIT=1 and ATLAS_WEBKIT_BIN to exercise the WebKit fallback.
// This creates an isolated browser context. No persistent profile or hardware.
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {gunzipSync}=require("node:zlib");
const {join}=require("node:path");
const {root,url,idle,frame,file,say,live,launch,press,click,download,manifest,transfer,choose,openFile,addData,viewport,run}=require("./workspace_browser.cjs");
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
  for(const [name,first,next] of [["project","Cascade 17","Crater rim"],["layer","CAM-201","CAM-202"],["trail","Monitor Ridge","Toutle"],["cloud","9,403 returns","32.5%"]]){
    const sample=examples.find(s=>s.includes(name==="project"?"./web_project_studio/":"./web_"+name+"_inspector/"));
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
    await p.keyboard.press(name==="project"?"2":"]");
    await status.filter({hasText:next}).waitFor({state:"attached"});
  }
  console.log("Storybook, keyboard moves, narrow layout and published inspector iframe passed");
}

async function surveyEmbeds(p){
  const trails=["bm_section_view","bm_route_profile"];
  const projects=["bm_project","bm_site_survey","bm_workspace"];
  const clouds=["bm_cloud_section","bm_point_cloud","bm_point_view","bm_laz"];
  for(const name of [...trails,...clouds,...projects]){
    const cloud=clouds.includes(name);
    const path=projects.includes(name)?/web_project_studio/:cloud?/web_cloud_inspector/:/web_trail_inspector/;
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
  console.log("Project Workspace, Trail Survey and Cloud Section previews, live inspectors and shared studio links passed");
}

async function views(p){
  await launch(p,"?dataset=rim&strip=10005&at=4.375&yaw=0.68");
  await say(p,"655,613 RETURNS");
  const a=await manifest(p);
  assert.equal(a.datasets.length,5);assert.equal(a.focus,2);
  const before=a.datasets[1];
  assert.equal(before.pose.strip,10005);
  assert.equal(before.pose.time,4.375);assert.equal(before.pose.yaw,.68);
  await press(p,"l");await press(p,"Space");
  assert.notDeepEqual((await manifest(p)).datasets[1].layers,before.layers);
  await press(p,"z");assert.deepEqual((await manifest(p)).datasets[1].layers,before.layers);
  await press(p,"v");
  await p.mouse.move(580,330);await p.mouse.down();
  await p.mouse.move(691,404,{steps:5});await p.mouse.up();await frame(p);
  const moved=(await manifest(p)).datasets[1];
  assert.notEqual(moved.pose.yaw,before.pose.yaw);
  await press(p,"z");
  assert.equal((await manifest(p)).datasets[1].pose.yaw,before.pose.yaw);
  await press(p,"y");await press(p,"b");
  await p.keyboard.insertText("West rim");await press(p,"Enter");
  const bookmarked=(await manifest(p)).datasets[1].bookmarks.at(-1);
  assert.equal(bookmarked.name,"West rim");assert.equal(bookmarked.pose.yaw,moved.pose.yaw);
  await press(p,"3");await say(p,"480 EVENTS");await press(p,"]");await press(p,"n");
  await p.keyboard.insertText("Flow measurement");await press(p,"Enter");
  assert.match(String(await download(p,"notes")),/Flow measurement/);
  await press(p,"1");await press(p,"p");await press(p,"5");
  await say(p,"327,263 RETURNS");
  const png=await download(p,"view");
  assert.equal(png.readUInt32BE(16),a.output.width);
  await viewport(p);
}

async function originals(p){
  await launch(p);
  const sentinel="personal-name-must-stay-private.ndjson";
  await press(p,"Shift+a");
  await choose(p,()=>p.mouse.click(728,282),sentinel,fixture);
  await say(p,"Opened Field project");
  const doc=await manifest(p);
  assert.equal(doc.datasets.length,1);assert.equal(doc.datasets[0].kind,"log");
  assert.equal(doc.datasets[0].ref.bytes,fixture.length);
  assert.ok(!JSON.stringify(doc).includes(sentinel));
  await press(p,"i");
  assert.deepEqual(await transfer(p,()=>p.mouse.click(1370,210)),fixture);
  const ref=await download(p,"zip");
  assert.ok(!ref.includes(sentinel)&&!ref.includes(fixture));
  const bundle=await download(p,"zip",{keep:[0]});
  assert.ok(bundle.includes(fixture)&&!bundle.includes(sentinel));
  await openFile(p,"incomplete.json",Buffer.from("{"));
  await say(p,"Invalid");assert.deepEqual(await manifest(p),doc);
  await openFile(p,"review.zip",ref);await say(p,"Replace the current project");
  await press(p,"Escape");assert.deepEqual(await manifest(p),doc);
  await openFile(p,"review.zip",ref);await say(p,"Replace the current project");
  await click(p,712,516);await say(p,"Opened Field project");
  await press(p,"i");
  const wrong=Buffer.from(fixture);wrong[15]^=1;
  await choose(p,()=>p.mouse.click(1212,210),"wrong.ndjson",wrong);
  await say(p,"Different file");
  await choose(p,()=>p.mouse.click(1212,210),"renamed.ndjson",fixture);
  await say(p,"480 EVENTS");
  await press(p,"i");
  assert.deepEqual(await transfer(p,()=>p.mouse.click(1370,210)),fixture);
  await openFile(p,"review.zip",bundle);await say(p,"Opened Field project");
  assert.deepEqual(await manifest(p),doc);
  const second=await download(p,"zip");
  assert.ok(!second.includes(fixture));
}

async function library(p){
  await p.bringToFront();await press(p,"s");await say(p,"Projects in this browser");
}
async function edit(p){await library(p);await click(p,690,663);await say(p,"Save in browser");}
async function save(p,x=720){await click(p,x,663);await say(p,"Saved in this browser");}
async function openSaved(p){await library(p);await click(p,638,321);await say(p,"Opened in this browser");}
async function shelf(p){
  await launch(p);
  await addData(p,"source.ndjson",fixture);
  await say(p,"480 EVENTS");
  await edit(p);await click(p,491,301);await save(p);
  await say(p,"Revision 1");
  const q=await p.context().newPage();
  await launch(q);await openSaved(q);
  assert.equal((await manifest(q)).datasets.length,6);
  await press(q,"i");assert.deepEqual(await transfer(q,()=>q.mouse.click(1370,210)),fixture);
  await edit(q);
  await edit(p);await save(p,836);await say(p,"Revision 2");
  await q.bringToFront();await click(q,836,663);await say(q,"Newer revision");
  await library(q);await click(q,933,321);await say(q,"Delete saved project");
  await edit(p);await save(p,836);await say(p,"Revision 3");
  await q.bringToFront();await click(q,711,515);await say(q,"Newer revision");
  await q.close();await p.bringToFront();
  await edit(p);await click(p,491,301);await click(p,836,663);
  await say(p,"Remove saved originals");
  await click(p,722,515);await say(p,"Revision 4");
  await openSaved(p);await say(p,"0 originals");
  await library(p);await click(p,929,321);await click(p,718,515);await say(p,"Removed the browser");
  await library(p);await say(p,"/    0");
  await press(p,"Escape");
}

async function handoffs(p){
  async function received(go){
    const [q]=await Promise.all([p.waitForEvent("popup"),go()]);
    await idle(q);
    return q;
  }
  async function session(q,kind){
    await say(q,"Session copy");
    assert.equal(new URL(q.url()).search,"");
    assert.equal(new URL(q.url()).hash,"");
    assert.ok(await q.evaluate(()=>window.opener===null));
    await q.setViewportSize({width:1440,height:886});await frame(q);
    const doc=await manifest(q);
    assert.equal(doc.datasets.length,1);
    assert.equal(doc.datasets[0].kind,kind);
    assert.ok(!doc.datasets[0].ref.builtin);
    await press(q,"i");
    return {data:doc.datasets[0],source:await transfer(q,()=>q.mouse.click(1370,210))};
  }
  await p.setViewportSize({width:1504,height:945});
  await p.goto(new URL("web_signals_studio/recorder/?pass=10005&at=3.5",root).href);
  await say(p,"Strip 10005.");
  await press(p,"e");
  let q=await received(()=>p.mouse.click(760,544));
  await say(q,"Crater rim");
  await q.setViewportSize({width:1440,height:886});await frame(q);
  const sample=await manifest(q);
  const d=sample.datasets.find(x=>x.id===sample.focus);
  assert.equal(d.ref.builtin,"rim");assert.equal(d.pose.strip,10005);
  assert.ok(Math.abs(d.pose.time-3.5)<.005);await q.close();
  await p.bringToFront();
  await p.setInputFiles("[data-blood-file]",file("private-recording.ndjson",fixture));
  await say(p,"480 records");await click(p,458,852);await press(p,"e");
  assert.match(await live(p),/without positions, without camera/);
  q=await received(()=>p.mouse.click(740,606));
  const log=await session(q,"log");
  assert.ok(Math.abs(log.data.pose.time-4.125)<.2);
  assert.doesNotMatch(String(log.source),/GGA|RMC|jpeg|private-recording/);
  assert.equal(String(log.source).trim().split("\n").length,320);
  await q.close();
  await p.bringToFront();
  await p.goto(new URL("web_blueprint_studio/",root).href);
  await p.waitForFunction(()=>window.__bloodmagic?.snapshot().ready);
  await p.click("#export:enabled");
  await p.waitForSelector("dialog[open] button#workspace");
  q=await received(()=>p.click("dialog[open] button#workspace"));
  const plan=await session(q,"site");
  const drawing=JSON.parse(plan.source);
  assert.equal(drawing.references.length,0);
  assert.ok(drawing.levels.length>=1);
  assert.equal(plan.data.layers.filter(row=>row.role==="floor").length,drawing.levels.length);
  await q.close();
  await launch(p,"?receive=1");
  await say(p,"No source received");
}

run("Blood project workspace",async p=>{
  await views(p);await originals(p);await shelf(p);await handoffs(p);
  await component(p);await surveyEmbeds(p);
}).catch(e=>{console.error(e);process.exitCode=1});
