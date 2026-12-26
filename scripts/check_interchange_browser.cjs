// node scripts/check_interchange_browser.cjs http://127.0.0.1:8080/
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {root,run,frame,idle,file,snap}=require("./workspace_browser.cjs");
const url=new URL("web_interchange_studio/",root);

async function view(p,id){
  await p.click("#"+id);
  await frame(p);
  const state=await snap(p);
  assert.equal(state.mode,id);
  for(const [key,mode] of [["temporal","section"],["diagram","lines"],["spread","split"]])
    assert.equal(state[key],Number(id===mode));
  return state;
}

async function launch(p,suffix=""){
  await p.goto(url+suffix);await idle(p);
  await p.evaluate(()=>document.fonts.ready);await frame(p);
}

async function save(p,id){
  const [item]=await Promise.all([p.waitForEvent("download"),p.click("#"+id)]);
  const bytes=readFileSync(await item.path());await item.delete();
  assert.equal(await p.isVisible("#problem"),false);
  return bytes;
}

async function small(p){
  for(const width of [1100,920,810,768,699,589,430,390,360,320]){
    await p.setViewportSize({width,height:800});await frame(p);
    const bounds=await p.evaluate(()=>{
      const box=s=>document.querySelector(s).getBoundingClientRect();
      return [document.documentElement.scrollWidth-innerWidth,
        box("nav").left-box(".brand").right,box("header .tools").left-box("nav").right,
        box("#playback").left-box("#time").right];
    });
    assert.equal(bounds[0],0,"Page overflows at "+width);
    assert.ok(bounds[1]>=-1&&bounds[2]>=-1,"Header overlaps at "+width+" "+bounds);
    if(width<760)assert.ok(bounds[3]>=-1,"Playback overlaps at "+width);
  }
  await p.selectOption("#service","1");
  await frame(p);
  assert.equal((await snap(p)).line,"1");
  await view(p,"lines");await view(p,"section");
  await p.click("#info");assert.ok(await p.isVisible("#dialog"));
  await p.keyboard.press("Escape");
  await p.setViewportSize({width:1450,height:910});await frame(p);
}

async function moveMarker(p,dx){
  const s=await snap(p),box=await p.locator("#routes").boundingBox();
  assert.ok(s.position);
  // WebKit delivers pointer coordinates at whole CSS pixels.
  const x=Math.round(box.x+s.position[0]),y=Math.round(box.y+s.position[1]);
  await p.mouse.move(x,y);await p.mouse.down();
  await p.mouse.move(x+dx,y,{steps:6});await p.mouse.up();await frame(p);
  const to=await snap(p);
  assert.equal(s.run,to.run);assert.ok(Math.abs(s.time-to.time)>2);
  assert.ok(Math.abs(to.position[0]+box.x-x-dx)<.1,"Dragging follows the route");
}

async function checkElement(p){
  const requests=[];
  const watch=r=>requests.push(new URL(r.url()).pathname);
  p.on("request",watch);
  await p.goto(new URL("storybook/?story=bm_route_trace",root).href);
  await p.waitForFunction(()=>document.querySelector("bm-route-trace")?.snapshot());
  p.off("request",watch);
  assert.ok(!requests.some(path=>path.endsWith("/blocks.bin")||path.endsWith("/trace/city.js")));
  const widget=p.locator("bm-route-trace");
  const snapshot=()=>widget.evaluate(w=>w.snapshot());
  assert.equal((await snapshot()).line,"7");assert.equal((await snapshot()).atStop,true);
  await widget.locator("select").first().selectOption("R");
  await widget.locator("button").click();
  await p.waitForFunction(()=>document.querySelector("bm-route-trace").snapshot().time>29341);
  await widget.locator("button").click();
  assert.equal((await snapshot()).line,"R");assert.equal((await snapshot()).playing,false);
  // A specific trip can differ from the nearest one at the cursor.
  await widget.locator("select").last().selectOption({index:0});
  await widget.evaluate(w=>w.seek(29363.75));
  const selected=await snapshot();
  const target=await p.locator(".trace-preview .signal-head a").getAttribute("href");
  assert.equal(new URL(target).searchParams.get("run"),selected.run);
  const [kit]=await Promise.all([p.waitForEvent("download"),p.click(".trace-preview [data-kit]")]);
  assert.equal(kit.suggestedFilename(),"bloodmagic-route-trace.zip");
  const packageBytes=readFileSync(await kit.path());await kit.delete();
  assert.equal(packageBytes.readUInt32LE(0),0x04034b50);
  assert.ok(packageBytes.includes(Buffer.from("components/trace/route_trace.wasm")));
  const test=await widget.evaluate(async w=>{
    const raw=await(await fetch("../web_interchange_studio/data/parcel.json")).json();
    const a=document.createElement("bm-route-trace");
    w.parentNode.append(a);
    const ok=await a.load(raw,{line:"D",time:50622,rate:5});
    let detail;
    a.addEventListener("tracechange",e=>detail=e.detail);
    a.seek(50621);
    const output=[ok,detail.line,detail.time,w.snapshot().line,a.select("unknown"),a.seek(NaN)];
    try{await a.load({...raw,version:0})}catch{output.push(a.snapshot().time)}
    const saved=a.snapshot();
    await a.load(raw,saved);output.push(a.snapshot().run===saved.run&&a.snapshot().time===saved.time);
    try{await a.load(raw,{line:"A",run:saved.run})}catch{output.push(a.snapshot().line)}
    const [first,second]=await Promise.all([a.load(raw),a.load(raw,{line:"C"})]);
    output.push(first,second,a.snapshot().line);
    a.play();a.remove();output.push(a.snapshot().playing);
    const pending=a.load(raw);a.close();output.push(await pending,a.snapshot());
    return output;
  });
  assert.deepEqual(test,[true,"D",50621,"R",false,false,50621,true,"D",false,true,"C",false,false,null]);
  await p.click("#tab-studio");
  await p.frameLocator("#studio-iframe").locator("body[data-ready]").waitFor();
  await p.click("#tab-preview");await p.waitForFunction(()=>document.querySelector("bm-route-trace")?.snapshot());
  await p.goto(target);await idle(p);
  const opened=await snap(p);
  assert.equal(opened.line,selected.line);assert.equal(opened.runID,selected.run);
  assert.equal(opened.time,Math.floor(selected.time));
}

async function checkPair(p,href){
  await p.goto(href);
  await p.waitForFunction(()=>document.querySelector("#network").textContent==="Parcel exchange");
  await p.evaluate(()=>document.fonts.ready);await frame(p);
  const panels=p.locator("bm-route-trace");
  const times=()=>panels.evaluateAll(list=>list.map(w=>w.snapshot().time));
  assert.deepEqual(await times(),[50450,50450]);
  assert.deepEqual(await panels.evaluateAll(list=>list.map(w=>w.snapshot().line)),["A","B"]);
  await panels.first().evaluate(w=>w.seek(50572));assert.deepEqual(await times(),[50572,50572]);
  await p.uncheck("#link");
  await panels.last().evaluate(w=>w.seek(50500));assert.deepEqual(await times(),[50572,50500]);
  await p.check("#link");assert.deepEqual(await times(),[50572,50572]);
  await panels.last().locator("button").click();
  await p.waitForFunction(()=>document.querySelector("bm-route-trace").snapshot().time>50572.1);
  await panels.last().locator("button").click();
  const [a,b]=await times();assert.equal(a,b);assert.ok(b>50572);
  await p.setInputFiles("#file",file("bad.json",Buffer.from('{"version":0}')));
  await p.waitForSelector("#problem");assert.deepEqual(await times(),[a,b]);
  await p.click("#reset");
  await p.waitForFunction(()=>document.querySelector("bm-route-trace").snapshot().time===50450);
  await p.setViewportSize({width:320,height:780});await frame(p);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
  const network={version:1,name:"After midnight",coordinates:"WGS84",window:["23:59:55","24:00:25"],lines:[
    {id:"W",points:[[10,40],[10.005,40]],
     stops:[{id:"x",name:"One",vertex:0},{id:"y",name:"Two",vertex:1}],
     runs:[{id:"n",first:0,reverse:false,times:[["23:59:55","23:59:56"],["24:00:15","24:00:20"]]}]}
  ]};
  await p.setInputFiles("#file",file("night.json",Buffer.from(JSON.stringify(network))));
  await p.waitForFunction(()=>document.querySelector("#network").textContent==="After midnight");
  await panels.last().evaluate(w=>w.seek(86410));
  assert.deepEqual(await times(),[86410,86410]);
  assert.equal((await panels.first().evaluate(w=>w.snapshot())).line,"W");
  assert.equal(await p.isVisible("#problem"),false);
}

async function check(p){
  await p.emulateMedia({reducedMotion:"reduce"});
  await launch(p);
  const s=await snap(p);
  assert.equal(s.buildings,9073);assert.equal(s.runs,124);assert.equal(s.line,"7");
  assert.ok(Math.abs(s.distance-1530.15)<.001);
  assert.match(await p.textContent("#summary"),/Times Sq-42 St/);
  for(const mode of ["split","section","lines"]){
    const t=await view(p,mode);
    assert.equal(t.time,s.time);assert.equal(t.run,s.run);assert.equal(t.distance,s.distance);
  }
  // Starts precisely at a station. A drag must capture the vehicle.
  await moveMarker(p,114);
  await p.click("#stops");
  assert.equal(await p.locator(".call").count(),4);
  await p.locator(".call").first().click();await idle(p);
  assert.equal((await snap(p)).time,29160);
  await p.click("#next");await frame(p);
  await p.click("#prev");await frame(p);
  const prev=(await snap(p)).time;
  await p.click("#next");await frame(p);assert.ok((await snap(p)).time>prev);
  await p.focus("#seek");const before=(await snap(p)).time;
  await p.keyboard.press("ArrowRight");await frame(p);assert.equal((await snap(p)).time,before+1);
  await p.click('[data-line="E"]');
  assert.equal((await snap(p)).line,"E");
  await p.check("#isolate");await frame(p);assert.ok((await snap(p)).solo);
  await p.click("#layers");assert.ok(await p.isChecked("#solo"));
  await p.uncheck("#solo");await p.keyboard.press("Escape");assert.equal(await p.isVisible("#setup"),false);
  await view(p,"city");await p.focus("#routes");
  await p.keyboard.press("ArrowLeft");await frame(p);assert.notEqual((await snap(p)).yaw,s.yaw);
  await p.keyboard.press("Shift+ArrowRight");await frame(p);assert.ok((await snap(p)).x>0);
  await p.keyboard.press("=");await frame(p);assert.ok((await snap(p)).zoom>1);
  await p.keyboard.press("0");await frame(p);assert.equal((await snap(p)).zoom,1);
  await p.keyboard.press("Space");await p.waitForFunction(()=>window.__bloodmagic.snapshot().playing);
  const from=(await snap(p)).time;
  await p.waitForFunction(t=>window.__bloodmagic.snapshot().time>t+1,from);
  await p.keyboard.press("Space");assert.equal((await snap(p)).playing,false);
  const plot=await p.locator("#chart canvas").boundingBox();
  await p.mouse.move(plot.x+plot.width*.80,plot.y+plot.height*.38);
  await p.locator("#chart span").waitFor();
  assert.match(await p.locator("#chart span").textContent(),/^08:/);
  await p.mouse.click(plot.x+plot.width*.80,plot.y+plot.height*.38);
  await frame(p);assert.ok((await snap(p)).time>29900);
  await p.click('[data-line="R"]');await view(p,"section");
  await p.click("#export");await p.locator("#contents img").evaluate(e=>e.decode());
  const link=new URL(await p.locator("#runLink").getAttribute("href"));
  assert.equal(link.searchParams.get("run"),(await snap(p)).runID);
  assert.equal(link.searchParams.get("view"),"section");
  const png=await save(p,"png");
  assert.equal(png.toString("ascii",1,4),"PNG");
  assert.equal(png.readUInt32BE(16),3600);assert.equal(png.readUInt32BE(20),2400);
  const svg=String(await save(p,"svg"));
  assert.match(svg,/id="footprints"/);assert.match(svg,/NYC Open Data/);
  assert.match(svg,/id="time-distance"/);assert.doesNotMatch(svg,/script>|NaN|Infinity|undefined/);
  const csv=String(await save(p,"csv"));
  assert.match(csv,/dwell_seconds/);assert.match(csv,/Times Sq-42 St/);
  const saved=await save(p,"json");
  assert.equal(JSON.parse(saved).lines.length,7);
  await p.click("#dismiss");
  const keep=await snap(p);
  await p.click("#open");await p.setInputFiles("#file",file("bad.json",Buffer.from("{")));
  await p.waitForSelector("#problem");assert.match(await p.textContent("#problem"),/Invalid JSON/);
  assert.deepEqual(await snap(p),keep);
  await p.click("#parcel");await idle(p);
  assert.equal((await snap(p)).fixtures,265);assert.equal((await snap(p)).name,"Parcel exchange");
  await p.click("#export");
  assert.equal(new URL(await p.locator("#runLink").getAttribute("href")).searchParams.get("sample"),"parcel");
  assert.doesNotMatch(String(await save(p,"svg")),/NYC Open Data/);
  const local=JSON.parse(await save(p,"json"));await p.click("#dismiss");
  local.name="<span>Local file</span>";delete local.fixtures;
  await p.click("#open");
  const requests=[];
  const watch=r=>requests.push(r.url());
  p.on("request",watch);
  await p.setInputFiles("#file",file("local.json",Buffer.from(JSON.stringify(local))));
  await idle(p);await frame(p);p.off("request",watch);assert.deepEqual(requests,[]);
  assert.equal((await snap(p)).fixtures,0);assert.equal((await snap(p)).name,local.name);
  assert.equal(await p.locator("#place span").count(),0);
  await p.click("#export");assert.equal(await p.locator("#runLink").count(),0);
  await p.click("#dismiss");
  await p.click("#open");await p.setInputFiles("#file",file("restore.json",saved));
  await idle(p);assert.equal((await snap(p)).buildings,9073);
  await small(p);
  if((await snap(p)).gpu){
    const lost=await p.evaluate(()=>{
      const context=document.querySelector("#blocks").getContext("webgl2");
      const ext=context.getExtension("WEBGL_lose_context");
      ext?.loseContext();return !!ext;
    });
    if(lost){
      await p.waitForFunction(()=>!window.__bloodmagic.snapshot().gpu);
      await view(p,"city");assert.equal((await snap(p)).buildings,9073);
    }
  }
  await launch(p,"?line=E&time=08:03:45&view=split&software=1");
  const sw=await snap(p);assert.equal(sw.gpu,false);assert.equal(sw.mode,"split");
  assert.equal(sw.line,"E");assert.equal(sw.time,29025);
  await p.emulateMedia({reducedMotion:"no-preference"});
  await launch(p,"?sample=parcel");
  await p.click("#split");
  await p.waitForFunction(()=>window.__bloodmagic.snapshot().spread>0);
  await p.click("#section");await p.waitForFunction(()=>window.__bloodmagic.snapshot().temporal===1);
  await p.click("#lines");await p.waitForFunction(()=>window.__bloodmagic.snapshot().diagram===1);
  assert.equal((await snap(p)).time,50521);
  await checkElement(p);
  await checkPair(p,new URL("route-pair.html",root).href);
}

run("Interchange routes, motion, import and export",check).catch(e=>{console.error(e);process.exitCode=1});
