import {check,detect,builtins} from "./model.js";

// Public examples can use bookmarkable links. Local bytes and coordinates
// travel through a one-use port to a specific, same-origin workspace tab.
// Neither file names nor private query parameters go into navigation history.
const destination=new URL("../../web_project_studio/",import.meta.url);
const ready="bloodmagic.workspace.ready.1";
export function exampleURL(dataset,pose={}){
  check(typeof dataset==="string"&&Object.hasOwn(builtins,dataset),"Unknown public dataset.");
  const url=new URL(destination);
  url.searchParams.set("dataset",dataset);
  const keys=["strip","time","yaw","tilt","dx","dy","zoom","gap","mode"];
  if(dataset==="bedretto")keys.push("cut","angle","thickness");
  if(dataset==="trails")keys.push("route","distance");
  for(const key of keys){
    if(Number.isFinite(pose[key]))url.searchParams.set(key==="time"?"at":key,pose[key]);
  }
  return url;
}
export function sendProject(file,pose={},onError=()=>{}){
  const {ext}=detect(file.name);
  const url=new URL(destination);
  url.searchParams.set("receive","1");
  let timer,child;
  const cleanup=()=>{
    clearTimeout(timer);
    window.removeEventListener("message",deliver);
    child=null;
  };
  function deliver(event){
    if(!child||event.source!==child||event.origin!==url.origin||event.data!==ready||event.ports.length!==1)return;
    const port=event.ports[0];
    try{
      if(child.location.pathname!==url.pathname)throw Error("The destination tab changed. Open a new workspace.");
      port.postMessage({file:new File([file],"source."+ext,{lastModified:0}),pose});
    }catch{onError("Couldn’t open this copy. Export the source and use Add in Project Workspace.")}
    finally{port.close();cleanup()}
  }
  window.addEventListener("message",deliver);
  child=window.open(url.href,"_blank");
  if(!child){cleanup();throw Error("Allow a new tab or export the source file and add it in Project Workspace.")}
  timer=setTimeout(()=>{cleanup();onError("Workspace didn’t respond. Export this file and open it with Add.")},60000);
}
export function receiveProject(){
  return new Promise((resolve,reject)=>{
    const opener=window.opener;
    check(opener,"Open this transfer from the original studio tab.");
    const {port1,port2}=new MessageChannel();
    const timer=setTimeout(()=>{port1.close();reject(Error("The studio didn’t send a source. Use Add to select the file."))},60000);
    port1.onmessage=({data})=>{
      clearTimeout(timer);port1.close();
      if(!(data?.file instanceof File))reject(Error("Unsupported workspace transfer."));
      else resolve(data);
    };
    opener.postMessage(ready,location.origin,[port2]);
    window.opener=null;
    history.replaceState(null,"",destination.pathname);
  });
}
