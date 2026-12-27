// Shared, isolated Playwright setup. Only drive the published controls and
// inspect files. The workspace has no test-only state or JavaScript model.
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {chromium,webkit}=require("playwright-core");
const root=new URL((process.argv[2]||"http://127.0.0.1:8080/").replace(/\/?$/,"/"));
const url=new URL("web_project_studio/",root);
const wk=process.env.ATLAS_WEBKIT==="1";
const frame=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
const file=(name,buffer)=>({name,buffer,mimeType:"application/octet-stream"});
const live=p=>p.locator("[data-blood-live]").textContent();
const say=async(p,text)=>{
  try {
    await p.waitForFunction(t=>document.querySelector("[data-blood-live]")?.textContent.includes(t),text);
  } catch(e) { throw Error(`Expected ${text}. Announcement was ${await live(p)}.`,{cause:e}); }
};
async function idle(p){await p.waitForSelector("body[data-ready]");await frame(p);}
async function launch(p,suffix=""){
  await p.goto(url+suffix);await idle(p);
  assert.equal(await p.locator("script").count(),1);
  assert.match(await p.locator("script").getAttribute("src"),/shared\/blood_surface\.js$/);
}
async function press(p,key){await p.keyboard.press(key);await frame(p);}
async function click(p,x,y){await p.mouse.click(x,y);await frame(p);}
async function transfer(p,action){
  const [item]=await Promise.all([p.waitForEvent("download",{timeout:90000}),action()]);
  const bytes=readFileSync(await item.path());await item.delete();await frame(p);return bytes;
}
async function download(p,type,{keep=[],images=false}={}){
  const index=["notes","zip","view","manifest","overview","field"].indexOf(type);
  assert.ok(index>=0);
  await press(p,"e");
  if(index===1){
    await click(p,711,334);
    for(const row of keep)await click(p,492,301+39*row);
    if(images)await click(p,495,495);
    return transfer(p,()=>click(p,713,665));
  }
  return transfer(p,()=>click(p,703,282+52*index));
}
const manifest=async p=>JSON.parse(await download(p,"manifest"));
async function choose(p,action,name,buffer){
  const [picker]=await Promise.all([p.waitForEvent("filechooser"),action()]);
  await picker.setFiles(file(name,buffer));await frame(p);
}
async function openFile(p,name,bytes){
  await choose(p,()=>p.keyboard.press("o"),name,bytes);
}
async function addData(p,name,bytes,section=false){
  await press(p,"a");
  await choose(p,()=>p.mouse.click(728,section?334:282),name,bytes);
}
async function viewport(p){
  for(const [width,height] of [[320,568],[390,844],[768,1024],[1440,886]]){
    await p.setViewportSize({width,height});await frame(p);
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0);
    assert.deepEqual(await p.locator("canvas").evaluate(c=>[c.width,c.height]),[width,height]);
  }
}
async function run(name,check){
  const b=await(wk?webkit:chromium).launch(wk?{executablePath:process.env.ATLAS_WEBKIT_BIN}:{channel:"chrome"});
  try{
    const context=await b.newContext({viewport:{width:1440,height:886},acceptDownloads:true,deviceScaleFactor:1});
    const errors=[];
    context.on("page",tab=>tab.on("pageerror",e=>errors.push(e.message)));
    context.on("request",req=>{
      const u=new URL(req.url());
      if(/^https?:$/.test(u.protocol)&&(u.origin!==root.origin||req.method()!=="GET"))errors.push(String(u));
    });
    context.on("response",r=>{if(!r.ok()&&r.status()!==304)errors.push(r.status()+" "+r.url());});
    const p=await context.newPage();
    context.setDefaultTimeout(45000);
    try{
      await check(p);
      assert.deepEqual(errors,[]);
    }catch(e){
      console.error("Last workspace announcement",await live(p).catch(()=>""));
      throw e;
    }
    console.log(name+" passed on "+(wk?"WebKit":"Chrome"));
  }finally{await b.close()}
}
module.exports={root,url,wk,idle,frame,file,say,live,launch,press,click,download,manifest,transfer,choose,openFile,addData,viewport,run};
