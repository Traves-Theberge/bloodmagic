import {after} from "./recording.js";

// Time is the third axis, in seconds scaled for display. A moving scanner's
// local frames stay separate. No pose, elevation, registration or SLAM is
// implied. Limit the working set to 240 scans around the playhead.
export function scanHistory(scans,cursor,{count=240,spanMs=24000,preview=false}={}){
  const end=after(scans,cursor);
  if(!end)return null;
  const last=preview?Math.min(scans.length,end+Math.floor(count/3)):end;
  const until=scans[last-1].ms;
  const first=Math.max(0,last-count,after(scans,until-spanMs-1));
  if(first>=last||first>=end)return null;
  const origin=scans[first].ms,duration=(until-origin)/1000;
  let n=0,r=0;
  for(let i=first;i<last;i++){
    n+=scans[i].hits;
    const xy=scans[i].xy;
    for(let j=0;j<xy.length;j++)if(Number.isFinite(xy[j]))r=Math.max(r,Math.abs(xy[j]));
  }
  if(!n)return null;
  r=Math.max(.001,r);
  const height=r*Math.min(1.46,duration*.24);
  const span=[r*2,r*2,height];
  const data=new Float32Array(8*n),time=new Float64Array(n),ids=new Uint32Array(n);
  let index=0;
  for(let i=first;i<last;i++){
    const {xy,ms}=scans[i],sec=(ms-origin)*.001,f=duration?sec/duration:1;
    for(let j=0;j<xy.length;j+=2){
      const x=xy[j],y=xy[j+1],k=index*8;
      if(!Number.isFinite(x))continue;
      time[index]=sec;
      ids[index]=i*1024+j/2;
      data[k]=x;data[k+1]=y;data[k+2]=(f-.5)*height;
      data[k+3]=sec;
      data[k+4]=Math.min(1,Math.hypot(x,y)/r);
      data[k+5]=.22+.78*f;
      data[k+6]=Math.atan2(y,x)*180/Math.PI;
      data[k+7]=1;
      index++;
    }
  }
  return {data,n,span,ids,line:{time,n,origin,duration},first,last,scans};
}

export function rayAt(scene,index){
  if(!scene||!Number.isInteger(index)||index<0||index>=scene.n)return;
  const id=scene.ids[index],scan=scene.scans[Math.floor(id/1024)],ray=id%1024;
  const x=scan.xy[ray*2],y=scan.xy[ray*2+1];
  return {scan,ray,x,y,angle:scan.start+ray*scan.step,distance:Math.hypot(x,y)};
}
