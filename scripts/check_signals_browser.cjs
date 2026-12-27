// Browser boundary only. Measurement and control tests live in bm_field_signals.
// node scripts/check_signals_browser.cjs http://127.0.0.1:8080/
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {join}=require("node:path");
const {chromium,webkit}=require("playwright-core");
const useWebKit=process.env.ATLAS_WEBKIT==="1";
const base=new URL((process.argv[2]||"http://127.0.0.1:8080/").replace(/\/?$/,"/"));
const studio=new URL("web_signals_studio/",base);
const live="[data-blood-live]";
const canvas="canvas[data-blood]";
const usgs="https://api.waterdata.usgs.gov/**";
const errors=[];
const key=(p,value)=>p.keyboard.press(value);
const frame=p=>p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
const label=p=>p.locator(live).textContent();
async function expect(p,part){
  try{await p.waitForFunction(s=>document.querySelector("[data-blood-live]")?.textContent.includes(s),part)}
  catch(e){throw Error("Expected "+part+" in "+await label(p),{cause:e})}
}
async function load(p,query=""){
  await p.goto(studio.href+"?"+query);
  await p.waitForSelector("body[data-ready]");
  assert.equal(await p.locator("script").count(),1);
  assert.match(await p.locator("script").getAttribute("src"),/shared\/blood_surface\.js$/);
}
async function focus(p,part){
  for(let i=0;i<48;i++){
    await key(p,"Tab");await frame(p);
    if((await label(p)).includes(part))return;
  }
  throw Error("Could not reach "+part+" with Tab");
}
async function download(p,action){
  const [file]=await Promise.all([p.waitForEvent("download"),action()]);
  const data=readFileSync(await file.path());
  await file.delete();
  return data;
}
async function save(p,option){
  await key(p,"e");await expect(p,"EXPORT.");
  await focus(p,option);
  const data=await download(p,()=>key(p,"Enter"));
  await frame(p);
  return data;
}
const report=async p=>JSON.parse((await save(p,"Inspection report")).toString());
async function open(p,name,bytes,expected){
  await p.locator("[data-blood-file]").setInputFiles({name,mimeType:"application/octet-stream",buffer:Buffer.from(bytes)});
  await expect(p,expected);
}
async function layout(p){
  for(const [width,height] of [[390,844],[854,468],[1504,945]]){
    await p.setViewportSize({width,height});
    await frame(p);
    const box=await p.locator(canvas).boundingBox();
    assert.equal(box.width,width);assert.equal(box.height,height);
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }
}
async function views(p){
  await load(p);await expect(p,"Radar KRTX.");
  const s=await report(p);
  assert.equal(s.field.dbz,24.5);
  assert.equal(s.field.time,1701814378377);
  assert.deepEqual(s.channels.map(c=>c.value),[13700,127.32,2290]);
  await layout(p);
  await key(p,"3");await expect(p,"Volume.");
  await p.mouse.move(440,430);await p.mouse.down();await p.mouse.move(673,356,{steps:12});await p.mouse.up();
  await key(p,"+");await key(p,"c");await key(p,"z");
  const orbit=await report(p);
  assert(orbit.camera.cut&&orbit.camera.zoom>1&&orbit.camera.vertical===1);
  assert.notEqual(Math.round(orbit.camera.yaw),119);
  const section=(await save(p,"Radar section")).toString();
  assert.equal(section.trimEnd().split("\n").length,15081);
  assert.match(section,/2023-12-05T22:12:58\.377Z/);
  const png=await save(p,"4K image");
  assert.equal(png.readUInt32BE(16),3840);assert.equal(png.readUInt32BE(20),2160);
  await key(p,"2");await expect(p,"Channels.");
  const rows=await save(p,"Station observations");
  assert.equal(rows.toString().trimEnd().split("\n").length,2020);
  await key(p,"Home");await key(p,"Space");await expect(p,"Playing");
  await key(p,"Space");await expect(p,"Paused");
  await load(p,"event=boulder&mode=1&time=1379062800000");await expect(p,"USGS-06730200");
  const creek=await report(p);
  assert.equal(creek.radar,"KFTG");assert.equal(creek.field.dbz,36.5);
  assert.equal(creek.t,1379062800000);assert.equal(creek.terrain.epsg,26913);
  console.log("Radar, volume, two stations, playback and 4K, JSON and CSV downloads");
}


const rows="time,station,channel,value,unit,quality,seq\n"+
  "2023-12-05T22:10Z,Pier,Range,0,m,Test,0\n"+
  "2023-12-05T22:15Z,Pier,Range,,m,Test,1\n"+
  "2023-12-05T22:20Z,Pier,Range,3,m,Test,18446744073709551615\n";

async function local(p){
  // Dismissing a chooser invalidates that read. A later selection still works.
  await key(p,"d");await expect(p,"ADD DATA.");
  await focus(p,"Choose file");
  const [chooser]=await Promise.all([p.waitForEvent("filechooser"),key(p,"Enter")]);
  await key(p,"Escape");await expect(p,"Channels. USGS-06730200.");
  await chooser.setFiles({name:"late.csv",mimeType:"text/csv",buffer:Buffer.from(rows)});
  await frame(p);assert.match(await label(p),/USGS-06730200/);
  const {writeTiff}=await import("../docs/web_map_studio/geotiff-export.js");
  const dem=async east=>Buffer.from(await writeTiff({
    width:512,height:512,epsg:26913,transform:[east,1,0,4433764,0,-1],vertical:5703,
    values:Float32Array.from({length:512*512},(_,i)=>1000+i%512)
  }).arrayBuffer());
  await open(p,"ground.tif",await dem(484533),"Channels.");
  const attached=await report(p);
  assert.equal(attached.terrain.elevationMetres,1256);
  assert.equal(attached.sources.terrain,"Local GeoTIFF");
  await open(p,"elsewhere.tif",await dem(414533),"ADD DATA.");
  await key(p,"Escape");assert.deepEqual(await report(p),attached);
  await focus(p,"Terrain ");await key(p,"ArrowRight");await frame(p);
  assert.equal((await report(p)).terrain.elevationMetres,1257);
  await open(p,"station.csv",rows,"Pier.");
  const s=await report(p);
  assert.equal(s.channels[0].seq,"18446744073709551615");
  await key(p,"ArrowLeft");assert.equal((await report(p)).channels[0].value,null);
  await key(p,"End");
  const csv=await save(p,"Station observations");
  assert.match(csv.toString(),/\.000Z,Pier,Range,m,,Test/);
  await open(p,"copy.csv",csv,"Pier.");await frame(p);
  assert.deepEqual(await report(p),s);
  await open(p,"broken.radar.gz","truncated","ADD DATA.");
  await key(p,"Escape");assert.deepEqual(await report(p),s);
  const wire=[
    {topic:"section/temperature",ts_ms:0,value:11,unit:"°C",seq:"18446744073709551614",quality:1},
    {topic:"section/temperature",ts_ms:1,value:12,unit:"°C",seq:"18446744073709551615",quality:.7},
    {topic:"section/pressure",ts_ms:1,value:1009,unit:"hPa"},
    {topic:"section/humidity",ts_ms:1,value:80,unit:"%"},
    {topic:"section/flow",ts_ms:1,value:0},
    {topic:"section/light",station:"Mine",ts_ms:1,value:1e20}
  ].map(s=>JSON.stringify(s)).join("\n");
  await open(p,"readings.ndjson",wire,"section/temperature");
  assert.equal((await report(p)).channels[0].value,12);
  await focus(p,"Next page");await key(p,"Enter");await frame(p);
  assert.equal((await report(p)).window.page,2);
  await focus(p,"Choose station");await key(p,"Enter");await expect(p,"STATION.");
  await focus(p,"Mine.");await key(p,"Enter");await expect(p,"Channels. Mine.");
  await key(p,"1");await expect(p,"Radar KFTG.");assert.equal((await report(p)).site,null);
  const binary=readFileSync(join(__dirname,"../docs/web_signals_studio/data/krtx.bin"));
  await open(p,"KRTX.radar.gz",binary,"Radar KRTX.");
  const v=await report(p);
  assert.equal(v.sources.radar,"Local Level II");assert.equal(v.site,null);
  console.log("Local replacement, GeoTIFF cells, station selection, matrix, CSV, 64-bit sensor sequence and radar");
}

async function interval(p){
  await load(p,"view=interval&range=ray-peak");await expect(p,"204 rows.");
  await key(p,"b");await expect(p,"END   /   UTC");
  await p.keyboard.insertText("2023-12-05T14:12:58.377-08:00");
  await expect(p,"after the start");await key(p,"Enter");await expect(p,"after the start");
  await key(p,"Escape");await key(p,"a");await expect(p,"START   /   UTC");
  await p.keyboard.insertText("2023-12-05T14:22:30.001-08:00");
  await expect(p,"Nearest reading 2023-12-05 22:30:00 UTC");
  await key(p,"Enter");await expect(p,"201 rows.");
  const csv=await download(p,()=>key(p,"e"));
  assert.equal(csv.toString().trimEnd().split("\n").length,202);
  await key(p,"Enter");await expect(p,"Channels.");
  const s=await report(p);
  assert.equal(s.window.first,1701815400000);assert.equal(s.window.last,1701874800000);
  console.log("Endpoint editor, rounded UTC offset, invalid time, export and apply");
}

async function manualRead(p){
  const urls=[];
  let scenario="ok",release;
  const held=new Promise(r=>release=r);
  const now=Date.now();
  const data=()=>({type:"FeatureCollection",features:[
    ["00060","ft^3/s",3,10],["00065","ft",4,90],["63680","_FNU",null,10]
  ].map(([code,unit,value,minutes])=>({type:"Feature",geometry:{type:"Point",coordinates:[-122,46]},
    properties:{parameter_code:code,statistic_id:"00011",monitoring_location_id:"USGS-14242580",
      unit_of_measure:unit,time:new Date(now-minutes*60000).toISOString(),approval_status:"Provisional",
      time_series_id:code,value}}))});
  await p.route(usgs,async route=>{
    const req=route.request(),url=new URL(req.url());
    urls.push(url);
    assert.equal(req.method(),"GET");
    assert.equal(req.headers().cookie,undefined);
    assert.equal(req.headers().referer,undefined);
    const headers={"access-control-allow-origin":"*"};
    if(scenario==="held"){
      await held;
      return route.fulfill({status:200,headers,json:data()}).catch(()=>{});
    }
    if(scenario==="large")return route.fulfill({status:200,headers,body:Buffer.alloc(8388609)});
    if(scenario==="limited")return route.fulfill({status:429,headers,body:""});
    if(scenario==="offline")return route.abort();
    return route.fulfill({status:200,headers,json:data()});
  });
  await load(p,"mode=2");await expect(p,"ADD DATA.");
  await focus(p,"Station number");
  await p.keyboard.insertText("bad");await key(p,"Enter");await expect(p,"8 to 15 digit");
  assert.equal(urls.length,0);
  await key(p,"Escape");await key(p,"d");await expect(p,"ADD DATA.");
  await focus(p,"Station number");
  await p.keyboard.insertText("14242580");
  await focus(p,"6 hours");await key(p,"Enter");
  await focus(p,"Read USGS");await key(p,"Enter");await expect(p,"Channels. USGS-14242580.");
  const active=await report(p);
  assert.equal(active.recorded,false);
  assert.equal(urls.length,1);
  assert.equal(urls[0].searchParams.get("monitoring_location_id"),"USGS-14242580");
  assert.equal(urls[0].searchParams.get("limit"),"5000");
  const [a,b]=urls[0].searchParams.get("datetime").split("/").map(Date.parse);
  assert.equal(b-a,21600000);
  assert.deepEqual(active.channels.map(ch=>ch.freshness),["Current","Stale","Missing"]);
  assert.equal(active.channels[0].quality,"Provisional");
  for(const [mode,msg] of [["limited","request limit"],["offline","Could not read"],["large","exceeded 8 MiB"]]){
    scenario=mode;
    await focus(p,"Refresh USGS");await key(p,"Enter");await expect(p,msg);
    await key(p,"Escape");assert.deepEqual(await report(p),active);
  }
  scenario="held";
  await focus(p,"Refresh USGS");
  await Promise.all([p.waitForRequest(usgs),key(p,"Enter")]);
  await expect(p,"Escape to cancel.");
  try{await key(p,"Escape");await open(p,"selected.csv",rows,"Pier.")}finally{release()}
  await frame(p);assert.equal((await report(p)).site,"Pier");
  assert.equal(urls.length,5);
  await p.unroute(usgs);
  console.log("Explicit USGS read, freshness, request limit, size cap, offline and cancellation");
}

async function recovery(p){
  const blocked=new Set(["toutle.csv"]);
  await p.route("**/data/*",route=>{
    const f=new URL(route.request().url()).pathname.split("/").pop();
    return blocked.has(f)?route.fulfill({status:503,body:"offline"}):route.continue();
  });
  try{
    await load(p,"view=volume");await expect(p,"Volume.");
    await key(p,"2");await frame(p);assert.match(await label(p),/Radar/);
    blocked.add("krtx.bin");await load(p);await expect(p,"Recording unavailable");
    await key(p,"e");await frame(p);assert.doesNotMatch(await label(p),/EXPORT/);
    await key(p,"d");await expect(p,"ADD DATA");
    await open(p,"station.csv",rows,"Pier.");
    await key(p,"1");await frame(p);assert.match(await label(p),/Pier/);
    blocked.delete("toutle.csv");blocked.add("tower.bin");
    await load(p);await expect(p,"Channels.");
    await key(p,"m");await expect(p,"Measure interval");await key(p,"Escape");
    blocked.clear();await load(p,"event=boulder");await expect(p,"Radar KFTG.");
  }finally{await p.unroute("**/data/*")}
  console.log("Independent radar, log and terrain failures, local recovery");
}

async function story(p){
  const requested=[];
  const log=r=>requested.push(r.url());
  p.on("request",log);
  await p.goto(new URL("storybook/?story=bm_map_signals",base).href);
  const fr=p.frameLocator("#mini-stage iframe");
  await fr.locator("body[data-ready]").waitFor();
  assert.match(await fr.locator(live).textContent(),/13,700/);
  await fr.locator(canvas).press("p");await fr.getByText(/20,500 ft³/).waitFor({state:"attached"});
  p.off("request",log);
  assert(!requested.some(s=>s.endsWith(".bin")&&s.includes("web_signals_studio")));
  console.log("Blood Storybook gauge opens without the radar volumes");
}

async function touch(browser){
  const p=await browser.newPage({isMobile:true,hasTouch:true,reducedMotion:"reduce",
    viewport:{width:390,height:844},deviceScaleFactor:2});
  p.setDefaultTimeout(9500);
  p.on("pageerror",e=>errors.push(e.message));
  try{
    await load(p,"view=interval&range=ray-peak");
    await expect(p,"204 rows.");
    await p.touchscreen.tap(60,548);await expect(p,"START   /   UTC");
    await p.keyboard.insertText("2023-12-05 22:43");await key(p,"Enter");await expect(p,"198 rows.");
    await p.touchscreen.tap(126,724);await expect(p,"Gauge height");
    await p.touchscreen.tap(309,818);await expect(p,"Channels.");
    const s=await report(p);
    assert.equal(s.window.first,1701816300000);assert.equal(s.window.last,1701874800000);
  }finally{await p.close()}
  console.log("Touch interval, reduced motion and portrait layout");
}

async function stress(p){
  const rows=["time,station,channel,value"];
  for(let i=0;i<249999;i++){
    const n=Math.floor(i/3),ch=i%3;
    const t=Date.UTC(2020,0,1)+1000*n+(n>40000?120000:0);
    rows.push([new Date(t).toISOString(),"Test","Stream "+ch,n===3000?"":n===20000?400+ch:n%9].join(","));
  }
  await load(p,"mode=1");
  await open(p,"load.csv",rows.join("\n"),"Test.");
  await key(p,"m");await expect(p,"249999 rows.");
  await key(p,"ArrowLeft");await expect(p,"249996 rows.");
  await key(p,"Escape");await expect(p,"Channels.");
  console.log("249,999 rows with a gap and a missing observation in each channel");
}

async function historical(p){
  // Opt-in public service check, always request the same six-hour window.
  await p.clock.setFixedTime(new Date("2023-12-06T00:00:00Z"));
  await load(p,"mode=2");await expect(p,"ADD DATA.");
  await focus(p,"6 hours");await key(p,"Enter");
  await focus(p,"Read USGS");await key(p,"Enter");
  await p.waitForFunction(()=>document.querySelector("[data-blood-live]").textContent.includes("14,300 ft³/s"),null,{timeout:33000});
  assert.equal((await report(p)).channels[0].value,14300);
  console.log("Public USGS historical read");
}

async function run(browser){
  const p=await browser.newPage({viewport:{width:1504,height:945}});
  p.setDefaultTimeout(12500);
  p.on("pageerror",e=>errors.push(e.message));
  await views(p);await local(p);await interval(p);await manualRead(p);
  await recovery(p);await story(p);await touch(browser);
  if(process.env.SIGNALS_STRESS==="1")await stress(p);
  if(process.env.SIGNALS_USGS==="1")await historical(p);
  assert.deepEqual(errors,[]);
}

(async()=>{
  const browser=await (useWebKit?webkit:chromium).launch(useWebKit?{executablePath:process.env.ATLAS_WEBKIT_BIN}:{channel:"chrome"});
  try{await run(browser)}finally{await browser.close()}
  console.log("Field Signals passed on "+(useWebKit?"WebKit":"Chrome"));
})().catch(e=>{console.error(e);process.exitCode=1});
