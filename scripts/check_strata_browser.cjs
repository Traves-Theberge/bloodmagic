// node scripts/check_strata_browser.cjs http://localhost:8000/
// Uses playwright-core. Set ATLAS_WEBKIT=1 for a Playwright WebKit build.
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {join}=require("node:path");
const {chromium,webkit}=require("playwright-core");
const webkitRun=process.env.ATLAS_WEBKIT==="1";
const base=new URL((process.argv[2]||"http://127.0.0.1:8000/").replace(/\/?$/,"/"));
const studio=new URL("web_strata_studio/",base);

const frame=p=>p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
const live=p=>p.locator("[data-blood-live]").textContent();
const wait=(p,part)=>p.waitForFunction(part=>document.querySelector("[data-blood-live]")?.textContent.includes(part),part);
const key=async(p,text)=>{await p.keyboard.press(text);await frame(p);};
const tap=async(p,x,y)=>{await p.mouse.click(x,y);await frame(p);};
const param=(p,name)=>new URL(p.url()).searchParams.get(name);

async function load(p,query=""){
  await p.goto(studio.href+query);
  await p.waitForSelector("body[data-ready]");
  await frame(p);
}

async function visible(p){
  await frame(p);
  const stats=await p.evaluate(()=>{
    const c=document.querySelector("canvas");
    const buf=c.getContext("2d").getImageData(0,0,c.width,c.height).data;
    let light=0;
    for(let i=1;i<buf.length;i+=28)if(buf[i]>120)light++;
    return [light,document.documentElement.scrollWidth-innerWidth,document.documentElement.scrollHeight-innerHeight];
  });
  assert.ok(stats[0]>50,JSON.stringify(stats));
  assert.deepEqual(stats.slice(1),[0,0]);
}

async function save(p,x,y){
  const [file]=await Promise.all([p.waitForEvent("download"),tap(p,x,y)]);
  const path=await file.path();
  assert.ok(path,await file.failure());
  return readFileSync(path);
}

async function drawing(p){
  const loads=[];
  const watch=req=>{if(req.url().includes("/data/"))loads.push(req.url());};
  p.on("request",watch);
  await load(p);
  await visible(p);
  assert.match(await live(p),/BLACKPINE.*147\.5 m/);
  const first=await live(p);
  await key(p,"ArrowRight");
  assert.notEqual(await live(p),first);
  await key(p,"Shift+ArrowDown");
  await key(p,"h");
  assert.equal(param(p,"labels"),"0");
  await key(p,"h");
  assert.equal(param(p,"labels"),null);
  const pixels=()=>p.locator("canvas").evaluate(c=>c.toDataURL());
  const before=await pixels();
  await p.mouse.move(552,341);
  await p.mouse.down();
  await p.mouse.move(730,420,{steps:5});
  await p.mouse.up();
  await frame(p);
  assert.ok((await pixels())!==before,"Orbit must change the image");
  await p.mouse.wheel(0,-70);await frame(p);
  await key(p,"f");
  await key(p,"4");
  assert.equal(param(p,"view"),"matrix");
  await tap(p,1405,855);
  await tap(p,1239,855);
  assert.equal(param(p,"cells"),"128");
  assert.equal(param(p,"screen"),"spectrum");
  await key(p,"p");
  const dark=await save(p,619,528);
  assert.match(dark.toString(),/BLACKPINE/);
  await key(p,"p");
  const paper=await save(p,818,528);
  assert.match(paper.toString(),/#f5f2e9/);
  assert.notDeepEqual(dark,paper);
  await tap(p,304,27);
  assert.equal(param(p,"mode"),"1");
  assert.match(await live(p),/MERIDIAN/);
  assert.deepEqual(loads,[]);
  p.off("request",watch);
  console.log("Blood scenes, input, halftone, labels, two vector prints and deferred samples passed");
}

async function facility(p){
  await load(p,"?mode=2");
  assert.equal(param(p,"view"),"layers");
  assert.equal(param(p,"tag"),"CAM-202");
  for(const [i,k] of ["relief","layers","plan","matrix","flow"].entries()){
    await key(p,String(i+1));
    assert.equal(param(p,"view"),k);
    await visible(p);
  }
  for(const [width,height] of [[320,640],[390,844],[568,320],[741,760],[1024,768],[1440,886]]){
    await p.setViewportSize({width,height});
    await visible(p);
  }
  await tap(p,1303,856);
  assert.equal(param(p,"tag"),"PTZ-201");
  const [next]=await Promise.all([p.context().waitForEvent("page"),tap(p,1371,856)]);
  try{
    next.setDefaultTimeout(p.url().startsWith("https:")?80000:40000);
    await next.waitForURL("**/web_blueprint_studio/**");
    assert.equal(param(next,"tag"),"PTZ-201");
    await next.waitForFunction(()=>window.__bloodmagic?.snapshot().facility?.focus==="PTZ-201");
    await next.locator("#fac-flow").waitFor();
    const target=await next.getAttribute("#fac-flow","href");
    await p.goto(new URL(target,next.url()).href);
    await p.waitForSelector("body[data-ready]");
  }finally{await next.close();}
  assert.equal(param(p,"view"),"flow");
  assert.equal(param(p,"tag"),"PTZ-201");
  await p.locator("canvas").focus();
  await key(p,"Enter");
  assert.equal(param(p,"view"),"plan");
  console.log("Narrow panels and equipment round trip through Blueprint Studio passed");
}

async function earth(p){
  await load(p,"?mode=3");
  assert.match(await live(p),/ST\. HELENS.*2292\.5 m/);
  await key(p,"2");
  await visible(p);
  await tap(p,638,24);
  await wait(p,"RELAY");
  assert.equal(param(p,"from"),"London");
  assert.equal(param(p,"to"),"New York");
  await key(p,"r");
  await tap(p,707,516);
  await wait(p,"Choose an origin");
  await key(p,"PageDown");
  await key(p,"PageUp");
  await key(p,"Escape");
  await tap(p,612,650);
  await tap(p,790,650);
  assert.equal(param(p,"from"),"New York");
  assert.equal(param(p,"to"),"London");
  await key(p,"ArrowRight");
  assert.notEqual(param(p,"to"),"London");
  await load(p,"?mode=4&view=plan&from=Vancouver&to=Sydney");
  assert.match(await live(p),/Vancouver to Sydney/);
  await visible(p);
  await p.reload();
  await wait(p,"Vancouver to Sydney");
  console.log("Registered crater, city selector, route editing, repeatable links and reload passed");
}

async function localFile(p){
  await load(p,"?mode=5");
  const requests=[];
  const denied=r=>{requests.push(r.request().url());return r.abort();};
  await p.route(/^https?:/,denied);
  const upload=async (x,y,buffer)=>{
    const [picker]=await Promise.all([p.waitForEvent("filechooser"),tap(p,x,y)]);
    await picker.setFiles({name:"private-grid-384.tif",mimeType:"image/tiff",buffer});
    await frame(p);
  };
  const edit=async (x,y,value)=>{
    await tap(p,x,y);
    await p.keyboard.insertText(value);
    await key(p,"Enter");
  };
  try{
    await upload(620,466,readFileSync(join(__dirname,"../docs/web_map_studio/data/rim-elevation.tif")));
    await wait(p,"Grid ready");
    await edit(694,533,"Window & study");
    await edit(848,591,"1003");
    await edit(589,591,"99");
    await edit(717,591,"99");
    await tap(p,782,715);
    await wait(p,"WINDOW & STUDY");
    assert.match(await live(p),/2501\.2 m/);
    await key(p,"2");
    assert.equal(param(p,"mode"),"5");
    assert.doesNotMatch(p.url(),/private|Window|study|1003|384|99/i);
    await key(p,"p");
    const svg=await save(p,619,528);
    assert.match(svg.toString(),/WINDOW &amp; STUDY/);
    assert.doesNotMatch(svg.toString(),/private-grid-384/);
    const png=await save(p,1386,27);
    assert.equal(png.subarray(1,4).toString(),"PNG");
    assert.equal(Math.max(png.readUInt32BE(16),png.readUInt32BE(20)),3840);
    assert.ok(png.length>100000);
    await key(p,"o");
    await upload(628,268,Buffer.from([1,2,3]));
    await wait(p,"single-band");
    await key(p,"Escape");
    await tap(p,782,715);
    await wait(p,"WINDOW & STUDY");
    assert.match(await live(p),/2501\.2 m/);
    await key(p,"o");
    await tap(p,592,716);
    assert.equal(param(p,"mode"),"0");
    assert.deepEqual(requests,[]);
  }finally{await p.unroute(/^https?:/,denied);}
  await load(p,"?mode=5");
  await tap(p,813,466);
  await wait(p,"Grid ready");
  await tap(p,780,717);
  await wait(p,"FIELD STUDY");
  console.log("Offline local window, high-resolution print, retention after a bad file, reset and built-in example passed");
}

async function recovery(p){
  const route="**/data/rim-elevation.tif";
  await p.route(route,r=>r.abort());
  await load(p,"?mode=3");
  await wait(p,"retry");
  assert.equal(param(p,"mode"),"0");
  await key(p,"Escape");
  await p.unroute(route);
  let release;
  const pending=new Promise(resolve=>release=resolve);
  await p.route(route,async r=>{await pending;await r.abort().catch(()=>{});});
  try{
    const asked=p.waitForRequest(route);
    await tap(p,523,25);
    await asked;
    await tap(p,300,24);
  }finally{release();await p.unroute(route);}
  await frame(p);
  assert.equal(param(p,"mode"),"1");
  await tap(p,523,25);
  await wait(p,"ST. HELENS");
  await p.emulateMedia({reducedMotion:"no-preference"});
  await load(p,"?mode=1&reduced=1");
  await key(p,"2");
  assert.equal(param(p,"reduced"),"1");
  assert.equal(param(p,"view"),"layers");
  const still=()=>p.locator("canvas").evaluate(c=>c.toDataURL());
  const fixed=await still();
  await key(p,"Space");
  await frame(p);
  assert.ok(fixed===await still(),"Orbit started despite reduced motion in the link");
  await load(p,"?mode=1");
  await key(p,"2");
  await visible(p);
  await p.emulateMedia({reducedMotion:"reduce"});
  await frame(p);
  assert.equal(param(p,"view"),"layers");
  await key(p,"Tab");
  assert.ok((await live(p)).length);
  console.log("Missing survey, cancellation, retry, keyboard and motion preference passed");
}

async function catalog(p){
  await p.goto(new URL("storybook/?story=bm_strata",base).href);
  const preview=p.frameLocator('iframe[src*="web_strata_studio"]').first();
  await preview.locator("body[data-ready]").waitFor();
  assert.equal(await p.textContent("#tab-preview"),"Design preview");
  const text=preview.locator("[data-blood-live]");
  const before=await text.textContent();
  await preview.locator("canvas").press("ArrowRight");
  await frame(p);
  assert.notEqual(await text.textContent(),before);
  await p.click("#tab-studio");
  await p.frameLocator("#studio-iframe").locator("body[data-ready]").waitFor();
  for(const [story,mode] of [["bm_relief","3"],["bm_strata_view","2"]]){
    await p.goto(new URL("storybook/?story="+story,base).href);
    await preview.locator("body[data-ready]").waitFor();
    assert.equal(await p.textContent("#tab-preview"),"Design preview");
    await p.click("#tab-studio");
    const link=p.locator("#shared-studio");
    await link.waitFor({state:"visible"});
    const url=new URL(await link.evaluate(el=>el.href));
    assert.match(url.pathname,/\/web_strata_studio\/(index\.html)?$/);
    assert.equal(url.searchParams.get("mode"),mode);
  }
  await p.goto(new URL("guides/?read=strata",base).href);
  await p.waitForSelector(".guide-content h1");
  assert.equal(await p.locator(".guide-content .badge-open").count(),0);
  console.log("Interactive Storybook specimen, embedded studio and guide passed");
}
async function run(browser){
  const p=await browser.newPage({viewport:{width:1440,height:886},deviceScaleFactor:1,reducedMotion:"reduce"});
  p.setDefaultTimeout(base.protocol==="https:"?80000:40000);
  const errors=[];
  p.on("pageerror",e=>errors.push(e.message));
  p.on("request",r=>{
    const u=new URL(r.url());
    if(u.protocol.startsWith("http")&&(u.origin!==base.origin||r.method()!=="GET"))errors.push(r.url());
  });
  p.on("response",r=>{if(r.status()>=400)errors.push(r.status()+" "+r.url());});
  await drawing(p);
  await facility(p);
  await earth(p);
  await localFile(p);
  await catalog(p);
  await recovery(p);
  const retina=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2,reducedMotion:"reduce"});
  await load(retina,"?mode=2&view=flow&tag=CAM-202");
  await visible(retina);
  await tap(retina,114,60);
  await frame(retina);
  assert.equal(param(retina,"mode"),"1");
  await retina.close();
  assert.deepEqual(errors,[]);
}
(async()=>{
  const browser=await (webkitRun?webkit:chromium).launch(webkitRun?{executablePath:process.env.ATLAS_WEBKIT_BIN}:{channel:"chrome"});
  try{await run(browser);}finally{await browser.close();}
  console.log("Strata passed on "+(webkitRun?"WebKit":"Chrome"));
})().catch(e=>{console.error(e);process.exitCode=1;});
