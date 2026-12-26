// Shared, isolated browser session for the workspace and field section checks.
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {chromium,webkit}=require("playwright-core");
const root=new URL((process.argv[2]||"http://127.0.0.1:8080/").replace(/\/?$/,"/"));
const url=new URL("web_project_studio/",root);
const wk=process.env.ATLAS_WEBKIT==="1";
const snap=p=>p.evaluate(()=>window.__bloodmagic.snapshot());
const idle=p=>p.waitForFunction(()=>document.body?.dataset.ready&&window.__bloodmagic&&!document.querySelector("dialog[open]"));
const frame=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
const file=(name,buffer)=>({name,buffer,mimeType:"application/octet-stream"});
const problem=p=>p.locator("#problem").textContent();
const ok=async p=>{
  await p.waitForFunction(()=>!document.querySelector("dialog[open]")||!document.querySelector("#problem").hidden);
  assert.equal(await p.isVisible("#problem"),false,await problem(p));
  await frame(p);
};
async function submit(p){
  await p.click("#submit");await ok(p);
}
async function launch(p,suffix=""){
  await p.goto(url+suffix);
  await idle(p);await p.evaluate(()=>document.fonts.ready);await frame(p);
}
async function download(p,type,attach=false){
  await p.click("#export");
  await p.selectOption("#format",type);
  if(attach)await p.check("#attachments input:not(:disabled)");
  if(["png","review"].includes(type))await p.selectOption("#width","1600");
  const [item]=await Promise.all([p.waitForEvent("download",{timeout:90000}),submit(p)]);
  const bytes=readFileSync(await item.path());await item.delete();return bytes;
}
async function openFile(p,name,bytes){
  await p.click("#open");
  await p.setInputFiles("#projectFile",file(name,bytes));
  await submit(p);
}
async function range(p,selector,value){
  await p.locator(selector).evaluate((e,value)=>{
    e.value=value;
    e.dispatchEvent(new Event("input",{bubbles:true}));
    e.dispatchEvent(new Event("change",{bubbles:true}));
  },value);
  await frame(p);
}
async function addData(p,name,bytes){
  await p.click("#add");
  await p.setInputFiles("#sourceFile",file(name,bytes));await submit(p);
}
async function clickScene(p,x=.5,y=.5){
  const b=await p.locator("#scene").boundingBox();
  await p.mouse.click(b.x+b.width*x,b.y+b.height*y);
  await frame(p);
}

async function run(name,check){
  const b=await(wk?webkit:chromium).launch(wk?{executablePath:process.env.ATLAS_WEBKIT_BIN}:{channel:"chrome"});
  try{
    const context=await b.newContext({viewport:{width:1450,height:910},acceptDownloads:true});
    const p=await context.newPage();
    p.setDefaultTimeout(45000);
    const errors=[];
    p.context().on("page",tab=>{tab.on("pageerror",e=>errors.push(e.message))});
    p.on("pageerror",e=>{console.error(e);errors.push(e.message)});
    p.context().on("request",req=>{
      const u=new URL(req.url());
      if(/^https?:$/.test(u.protocol)&&(u.origin!==root.origin||req.method()!=="GET"))errors.push(String(u));
    });
    p.on("dialog",d=>d.accept());
    try{
      await check(p);
      assert.deepEqual(errors,[]);
    }catch(e){
      console.error("Current UI",await p.evaluate(()=>["status","dialogTitle","problem","working"].map(id=>document.getElementById(id)?.textContent)).catch(()=>[]));
      throw e;
    }
    console.log(name+" passed on "+(wk?"WebKit":"Chrome"));
  }finally{await b.close()}
}

module.exports={root,url,wk,snap,idle,frame,file,problem,ok,submit,launch,download,openFile,range,addData,clickScene,run};
