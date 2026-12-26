import {Capacity,Lines,MAX_BYTES} from "../../components/scan/recording.js";

export function problem(error){
  if(error.name==="NotAllowedError"||error.code===1||error.name==="SecurityError")
    return "Access denied. Check this site's device permissions.";
  if(error.name==="NotFoundError"||error.name==="OverconstrainedError")return "No matching device found.";
  if(error.name==="NotReadableError")return "Source unavailable. It may be in use.";
  if(error.code===2)return "Position unavailable.";
  if(error.code===3)return "Location timed out.";
  return error.message||"Could not read the source.";
}
export const supported=()=>{
  const secure=window.isSecureContext;
  return {file:secure&&typeof window.showOpenFilePicker==="function",
    location:secure&&!!navigator.geolocation,camera:secure&&!!navigator.mediaDevices?.getUserMedia};
};
const wait=()=>new Promise(resolve=>setTimeout(resolve,350));
const same=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);

// The chosen file is append-only. Read the initial contents as recorded,
// then only the new bytes. Check the last complete read at the boundary to
// catch both truncation and replacement, including same-size rewrites.
export async function followFile(handle,live,record){
  let offset=0,initial=true,tail=new Uint8Array(),bytesSeen=0,followFailures=0,modified;
  const lines=new Lines();
  while(live()){
    const file=await handle.getFile();
    if(!live())return;
    if(file.size>MAX_BYTES)throw new Capacity("File limit reached. Choose a new recording up to 32 MiB.");
    if(file.size<offset)throw Error("The file was shortened. Follow stopped.");
    if(initial||file.size!==offset||modified!==file.lastModified){
      const end=file.size;
      try{
        const bytes=new Uint8Array(await file.slice(offset-tail.length,end).arrayBuffer());
        if(!live())return;
        if(bytes.length!==end-offset+tail.length||!same(bytes.subarray(0,tail.length),tail)){
          throw Error("The file changed before the read position. Follow stopped.");
        }
        const chunk=bytes.subarray(tail.length);
        bytesSeen+=chunk.length;
        if(bytesSeen>MAX_BYTES)throw new Capacity("Recording full.");
        lines.push(chunk,text=>record(text,initial?"file":"stream"));
        tail=bytes.slice(-192);offset=end;modified=file.lastModified;initial=false;
      }catch(e){
        // The file can grow between getFile and arrayBuffer. Retry from the
        // same offset with a fresh snapshot. A persistent read error exits.
        if(e.name!=="NotReadableError"||++followFailures>4)throw e;
        await wait();continue;
      }
      followFailures=0;
    }
    await wait();
  }
}

// Every request has its own lifetime. A just-granted stream arriving after
// Stop or navigation is closed without ever touching the preview.
export class DeviceInputs {
  constructor(video,emit,change,error){
    this.video=video;this.emit=emit;this.change=change;this.error=error;this.open=new Map();
  }
  get count(){return this.open.size}
  has(key){return this.open.has(key)}
  stop(key){
    const item=this.open.get(key);
    if(!item)return;
    this.open.delete(key);item.stop?.();this.change();
  }
  stopAll(){for(const key of [...this.open.keys()])this.stop(key)}
  async start(key){
    if(this.has(key))return;
    const item={ready:false};this.open.set(key,item);
    const live=()=>this.open.get(key)===item;
    const ready=()=>{if(live()){item.ready=true;this.change(key)}};
    const fail=e=>{
      if(!live())return;
      this.stop(key);
      if(e.name!=="AbortError")this.error(e);
    };
    try{
      if(key==="location"){
        const geo=navigator.geolocation;
        const id=geo.watchPosition(p=>{
          if(!live())return;
          if(!item.ready)ready();
          const {latitude:lat,longitude:lon,accuracy,altitude}=p.coords;
          this.emit(JSON.stringify({type:"fix",ts_ms:Math.round(p.timestamp),clock:"observation",
            lat,lon,accuracy,altitude}),key);
        },fail,{enableHighAccuracy:true,timeout:20000,maximumAge:0});
        item.stop=()=>geo.clearWatch(id);
        if(!live())item.stop();
      }else if(key==="camera"){
        const media=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"}},audio:false});
        const close=()=>media.getTracks().forEach(track=>track.stop());
        if(!live()||document.hidden){close();if(live())this.stop(key);return}
        item.stop=()=>{close();this.video.srcObject=null};
        for(const track of media.getVideoTracks()){
          track.addEventListener("ended",()=>fail(Error("Camera disconnected.")),{once:true});
        }
        this.video.srcObject=media;
        await this.video.play();ready();
      }else if(key==="file"){
        const [handle]=await window.showOpenFilePicker({multiple:false,types:[{description:"Bloodstream recording",
          accept:{"application/x-ndjson":[".ndjson",".jsonl"]}}]});
        if(!live())return;
        ready();await followFile(handle,live,this.emit);
      }
    }catch(e){fail(e)}
  }
  still(){
    const v=this.video;
    if(!this.has("camera")||!v.videoWidth||v.readyState<2)throw Error("Wait for a camera frame.");
    const ratio=Math.min(1,1600/Math.max(v.videoWidth,v.videoHeight));
    const canvas=document.createElement("canvas");
    canvas.width=Math.max(1,Math.round(v.videoWidth*ratio));
    canvas.height=Math.max(1,Math.round(v.videoHeight*ratio));
    const ms=Date.now();
    canvas.getContext("2d").drawImage(v,0,0,canvas.width,canvas.height);
    const jpeg=canvas.toDataURL("image/jpeg",.82).split(",")[1];
    this.emit(JSON.stringify({type:"frame",clock:"receipt",ts_ms:ms,jpeg}),"camera");
  }
}
