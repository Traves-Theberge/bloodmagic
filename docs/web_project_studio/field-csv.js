import {cell} from "../components/project/portable.js";
import {basis,section} from "./cloud-view.js";

// Keep the complete coordinates and blank gaps. Chunking bounds the
// intermediate text for a wide cut through a large cloud.
export async function fieldCSV(data,source,signal){
  const p=data.pose;
  let row,n,headers;
  if(data.kind==="route"){
    const line=source.lines[p.route];
    n=line.station.length;
    headers=["section_index","section","distance_m","longitude","latitude","height_m","reference","height_source"];
    row=i=>[p.route,line.name,line.station[i],line.xy[2*i],line.xy[2*i+1],
      Number.isFinite(line.height[i])?line.height[i]:"",source.datum,source.terrain?"terrain":"track"];
  }else{
    const cut=section(source,basis(source,p.angle),p),{points,stride}=source.cloud;
    n=cut.count;
    headers=["display_index","sample_stride","x","y","z","units","angle_deg","station","offset","intensity","class"];
    row=i=>{
      const id=cut.ids[i],j=4*id;
      return [id,stride,points[j],points[j+1],points[j+2],data.units||"source units",p.angle,
        cut.xy[2*id],cut.xy[2*id+1]-cut.offset,source.cloud.hasIntensity?points[j+3]&65535:"",
        data.ref.builtin==="bedretto"?"":(points[j+3]>>>16)&255];
    };
  }
  const parts=[headers.concat("source_credit").join(",")+"\r\n"];
  for(let start=0;start<n;start+=4096){
    signal?.throwIfAborted();
    let text="";
    for(let i=start;i<Math.min(start+4096,n);i++){
      text+=row(i).concat(i?"":data.credit||"").map(cell).join(",")+"\r\n";
    }
    parts.push(new Blob([text]));
    if(start%32768===0)await new Promise(r=>setTimeout(r,0));
  }
  return new Blob(parts,{type:"text/csv;charset=utf-8"});
}
