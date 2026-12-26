// Run with node scripts/check_recorder_browser.cjs http://127.0.0.1:8080/
// ATLAS_WEBKIT=1 selects WebKit. Devices and permissions are controlled
// fixtures. BLOODSTREAM_RECORDER can point to a built bs_robotics_cli.
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {spawn}=require("node:child_process");
const {once}=require("node:events");
const {chromium,webkit}=require("playwright-core");
const wk=process.env.ATLAS_WEBKIT==="1";
const root=new URL((process.argv[2]||"http://127.0.0.1:8080/").replace(/\/?$/,"/"));
const url=new URL("web_signals_studio/recorder/",root);
const snap=p=>p.evaluate(()=>window.__bloodmagic.snapshot());
const frame=p=>p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
const version=()=>Date.now();
async function download(p,selector){
  const [file]=await Promise.all([p.waitForEvent("download"),p.click(selector)]);
  const bytes=readFileSync(await file.path());
  await file.delete();return bytes;
}
async function open(p,name,buffer){
  await p.click("#open");
  await p.setInputFiles("#sourceFile",{name,mimeType:"application/octet-stream",buffer});
  await p.waitForSelector("#fileDialog:not([open]),#problem:not([hidden])",{state:"attached"});
  assert.equal(await p.isVisible("#problem"),false,await p.textContent("#problem"));
  await frame(p);
}
async function start(p,params){
  await p.goto(url+params);
  await p.waitForSelector("body[data-ready],#problem:visible");
  assert.equal(await p.isVisible("#problem"),false,await p.textContent("#problem"));
  await frame(p);
}
function fixtures(){
  const m=window.mock={gets:0,cameras:0,watch:0,stops:0,serial:"",v:0,tracks:[],mode:"ok"};
  window.showOpenFilePicker=async()=>{
    ++m.gets;
    return [{getFile:async()=>{
      const body=m.native?await window.recordedBytes():m.serial;
      return new File([body],"test.ndjson",{lastModified:m.native?body.length:m.v});
    }}];
  };
  Object.defineProperty(navigator,"geolocation",{value:{
    watchPosition(ok,error){
      m.watch++;
      m.success=()=>ok({timestamp:Date.now(),coords:{latitude:39.742,longitude:-104.97,accuracy:2.25,altitude:1599}});
      setTimeout(m.mode==="denied"?()=>error({code:1}):m.success,30);
      return 42;
    },
    clearWatch(i){if(i===42)++m.stops}
  }});
  Object.defineProperty(navigator,"mediaDevices",{value:{async getUserMedia(settings){
    ++m.cameras;
    if(settings.audio!==false)throw Error("Unexpected audio");
    if(m.mode==="denied")throw new DOMException("Camera denied","NotAllowedError");
    const canvas=document.createElement("canvas");canvas.width=800;canvas.height=600;
    const ctx=canvas.getContext("2d"),stream=canvas.captureStream(8);
    const [track]=stream.getVideoTracks();m.tracks.push(track);
    const timer=setInterval(()=>{
      if(track.readyState==="ended"){clearInterval(timer);return}
      ctx.fillStyle="#0d3342";ctx.fillRect(0,0,800,600);ctx.fillStyle="#e7eff3";
      ctx.font="44px sans-serif";ctx.fillText("CAMERA CHECK",60,90);
    },50);
    if(m.mode==="delay")await new Promise(resolve=>{m.grant=resolve});
    return stream;
  }}});
}

async function replay(p){
  await start(p,"?view=bench");
  const s=await snap(p);
  assert.equal(s.size,480);assert.equal(s.channels,2);assert.equal(s.positions,1);
  assert.equal(s.status,"Sample");assert.ok(!s.playing);
  assert.deepEqual(await p.evaluate(()=>[mock.gets,mock.cameras,mock.watch]),[0,0,0]);
  for(const id of ["scope","trace","mapFix","stack"]){
    await p.click("#"+id);assert.equal((await snap(p)).view,id);
  }
  await p.focus("#lanes");await p.keyboard.press("Home");
  assert.equal((await snap(p)).time,s.first);
  await p.keyboard.press("ArrowRight");assert.ok((await snap(p)).time>s.first);
  await p.click("#roll");await p.waitForFunction(()=>window.__bloodmagic.snapshot().time>window.__bloodmagic.snapshot().first+180);
  await p.click("#roll");assert.ok(!(await snap(p)).playing);
  await p.selectOption("#topic","bench/temperature");
  await p.click("#save");const csv=await download(p,"#saveChannel");
  assert.match(csv.toString(),/time,station,channel,unit,value,quality,qualifier,seq/);
  assert.match(csv.toString(),/Sample,bench\/temperature/);
  await p.click("#save");const safe=await download(p,"#saveTake");
  assert.ok(!safe.includes("GPGGA"));
  await open(p,"roundtrip.ndjson",safe);
  assert.equal((await snap(p)).size,320);assert.equal((await snap(p)).positions,0);
  assert.equal((await snap(p)).status,"Sample");
  await open(p,"tiny.jsonl",Buffer.from('{"topic":"x","ts_ms":1234567,"value":0}'));
  assert.equal((await snap(p)).view,"trace");assert.equal(await p.isEnabled("#roll"),false);
  await p.click("#open");await p.click("#example");
  await p.waitForSelector("#scan[data-render]:visible");
  assert.equal((await snap(p)).source,10006);assert.equal((await snap(p)).count,328953);
  await p.selectOption("#strip","10004");assert.equal((await snap(p)).count,9480);
  await p.click("#plan");await p.click("#save");
  const returns=await download(p,"#csv");
  assert.equal(returns.toString().trim().split("\n").length,9481);
  assert.match(returns.toString(),/adjusted_gps_s/);
  await p.click("#save");
  assert.equal((await download(p,"#still")).subarray(1,4).toString(),"PNG");
  await p.click("#open");await p.click("#tryBench");await p.waitForSelector("#history:visible");
  for(const [width,height] of [[1280,760],[780,820],[390,844],[320,655]]){
    await p.setViewportSize({width,height});await frame(p);
    const overflow=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
    assert.equal(overflow,0,"Horizontal overflow @ "+width);
  }
  await p.setViewportSize({width:1440,height:920});
  console.log("Replay, channel export, location exclusion, survey and phone layouts passed");
}

async function devices(p){
  await p.click("#devices");await p.click("#addStream");
  await p.waitForFunction(()=>window.__bloodmagic.snapshot().sources===1);
  const write=async(text,replace=false)=>p.evaluate(([text,replace])=>{
    mock.serial=(replace?"":mock.serial)+text;mock.v++;
  },[text,replace]);
  const row=(value,ts_ms)=>JSON.stringify({ts_ms,topic:"x",value})+"\n";
  await write(row(2,version()-100000));
  await p.waitForFunction(()=>window.__bloodmagic.snapshot().size===1);
  await write(row(5,version()+60000));
  await p.waitForFunction(()=>window.__bloodmagic.snapshot().status==="Future");
  await write("",true);
  await p.waitForFunction(()=>window.__bloodmagic.snapshot().sources===0);
  assert.match(await p.textContent("#deviceIssue"),/shortened/);
  await p.click("#deviceIssue button");await p.click("#resetField");await p.click("#addStream");
  await p.waitForFunction(()=>window.__bloodmagic.snapshot().sources===1);
  const text=row(123,version());
  await write(text.slice(0,11));
  await p.waitForTimeout(430);
  assert.equal((await snap(p)).size,0);
  await write(text.slice(11));
  await p.waitForFunction(()=>window.__bloodmagic.snapshot().status==="Live");
  await p.waitForFunction(()=>window.__bloodmagic.snapshot().status==="Stale");
  await write(row(420,version()));
  await p.waitForFunction(()=>window.__bloodmagic.snapshot().status==="Live");
  await p.focus("#lanes");await p.keyboard.press("Home");
  assert.ok(!(await snap(p)).following);
  const before=(await snap(p)).time;
  await write(row(322,version()+1));
  await p.waitForFunction(()=>window.__bloodmagic.snapshot().size===3);
  assert.equal((await snap(p)).time,before);
  await p.click("#follow");assert.equal((await snap(p)).time,(await snap(p)).last);
  await p.click("#stop");assert.equal((await snap(p)).status,"Recorded");
  await p.click("#inputs");await p.evaluate(()=>mock.mode="denied");await p.click("#addFix");
  await p.waitForSelector("#connectIssue:visible");
  assert.match(await p.textContent("#connectIssue"),/denied/);
  await p.evaluate(()=>mock.mode="ok");await p.click("#addFix");
  await p.waitForFunction(()=>window.__bloodmagic.snapshot().positions===1);
  assert.ok((await p.textContent("#fixDetail")).includes("2.3"));
  await p.click("#inputs");await p.evaluate(()=>mock.mode="denied");await p.click("#addCamera");
  await p.waitForSelector("#connectIssue:visible");
  assert.match(await p.textContent("#connectIssue"),/denied/);
  await p.evaluate(()=>mock.mode="delay");await p.click("#addCamera");
  await p.waitForFunction(()=>!!mock.grant);await p.click("#addCamera");
  await p.evaluate(()=>{mock.grant();mock.mode="ok"});
  await p.waitForFunction(()=>mock.tracks[0].readyState==="ended");
  await p.click("#addCamera");await p.waitForSelector("#snap:visible");
  assert.equal((await snap(p)).frames,0);
  await p.click("#snap");await p.waitForFunction(()=>window.__bloodmagic.snapshot().frames===1);
  await p.click("#stop");await frame(p);
  assert.ok(await p.evaluate(()=>mock.tracks.every(t=>t.readyState==="ended")&&mock.stops===2));
  await p.waitForFunction(()=>document.getElementById("cameraPhoto").naturalWidth===800);
  await p.click("#resetField");await p.waitForSelector("#confirm[open]");await p.click("#keep");
  assert.equal((await snap(p)).frames,1);
  await p.click("#save");const safe=await download(p,"#saveTake");
  assert.equal(safe.toString().trim().split("\n").length,3);
  assert.ok(!safe.includes("jpeg")&&!safe.includes("lat"));
  await p.click("#save");await p.check("#includeFix");await p.check("#includeCamera");
  const all=await download(p,"#saveTake");assert.ok(all.includes("jpeg")&&all.includes("lat"));
  await open(p,"local.ndjson",all);
  assert.equal((await snap(p)).positions,1);assert.equal((await snap(p)).frames,1);
  await p.click("#lens");await p.waitForFunction(()=>document.getElementById("cameraPhoto").naturalWidth===800);
  await p.focus("#lanes");await p.keyboard.press("Home");assert.ok(!await p.isVisible("#cameraPhoto"));
  console.log("Follow, partial writes, freshness, review, disconnect, privacy and camera lifecycle passed");
}

async function native(p,bin){
  await start(p,"?view=bench");
  let bytes="";
  await p.exposeFunction("recordedBytes",()=>bytes);
  await p.evaluate(async useDisk=>{
    mock.native=true;
    if(useDisk){
      // Substitute only the chooser, then use a real FileSystemFileHandle
      // in the isolated test origin. The app sees a fresh File each poll.
      const dir=await navigator.storage.getDirectory();
      const handle=await dir.getFileHandle("bench.ndjson",{create:true});
      mock.append=async()=>{
        const text=await window.recordedBytes(),out=await handle.createWritable({keepExistingData:true});
        const offset=(await handle.getFile()).size;
        await out.seek(offset);await out.write(text.slice(offset));await out.close();
      };
      window.showOpenFilePicker=async()=>[handle];
      mock.clear=()=>dir.removeEntry("bench.ndjson");
    }
  },!wk);
  await p.click("#devices");await p.click("#addStream");
  await p.waitForFunction(()=>window.__bloodmagic.snapshot().sources===1);
  const process=spawn(bin,["capture","--loopback","--seconds","4"]);
  const done=once(process,"close");
  let writing=Promise.resolve(),last=0;
  process.stdout.on("data",chunk=>{
    bytes+=chunk.toString();
    if(!wk&&version()-last>200){
      last=version();writing=writing.then(()=>p.evaluate(()=>mock.append()));
    }
  });
  process.stderr.on("data",chunk=>console.log(chunk.toString().trim()));
  try{
    await p.waitForFunction(()=>window.__bloodmagic.snapshot().scans>4);
    assert.ok((await snap(p)).scans<40);
    assert.equal((await snap(p)).status,"Sample");
    assert.equal((await done)[0],0);
    if(!wk){await writing;await p.evaluate(()=>mock.append())}
    await p.waitForFunction(()=>window.__bloodmagic.snapshot().scans===40);
    assert.equal((await snap(p)).rejected,0);
    await p.click("#stop");await p.click("#save");await p.check("#includeFix");
    assert.equal((await download(p,"#saveTake")).toString(),bytes);
    console.log("Bloodstream PTY and UDP into a growing recording, 120 rows round trip");
  }finally{
    if(process.exitCode===null)process.kill();
    if(!wk){await writing;await p.evaluate(()=>mock.clear())}
  }
}

(async()=>{
  const b=await (wk?webkit:chromium).launch(wk?{executablePath:process.env.ATLAS_WEBKIT_BIN}:{channel:"chrome"});
  try{
    const p=await b.newPage({viewport:{width:1440,height:920},acceptDownloads:true});
    p.setDefaultTimeout(18000);
    const errors=[];
    p.on("pageerror",error=>{errors.push(String(error));console.error(error)});
    p.on("request",req=>{
      const u=new URL(req.url());
      if(/^https?:$/.test(u.protocol)&&(u.origin!==root.origin||req.method()!=="GET"))errors.push(String(u));
    });
    await p.addInitScript(fixtures);
    await replay(p);
    await devices(p);
    if(process.env.BLOODSTREAM_RECORDER)await native(p,process.env.BLOODSTREAM_RECORDER);
    await start(p,"?view=bench&software=1");
    await p.waitForFunction(()=>document.getElementById("history").dataset.render==="canvas");
    assert.deepEqual(errors,[]);
    console.log("Recorder passed on "+(wk?"WebKit":"Chrome"));
  }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
