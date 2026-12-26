import {clock,clamp,pointAt} from "./network.js";

const ink="#20282c",pale="#faf9f2",red="#df4917",soft="#657278",rule="#bcc1bb";
const esc=value=>String(value).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;")
  .replaceAll('"',"&quot;").replaceAll("'","&apos;");
const short=(v,n)=>v.length>n?v.slice(0,n-1)+"…":v;
const num=x=>Math.round(x*10)/10;
const digits=i=>String(i+1).padStart(2,"0");
const distance=d=>d>=1000?(d/1000).toFixed(2)+" km":num(d)+" m";
const line=(x,y,u,v,color=rule,w=1)=>
  '<path d="M'+num(x)+" "+num(y)+"L"+num(u)+" "+num(v)+'" stroke="'+color+'" stroke-width="'+w+'"/>';
const circle=(x,y,r,fill,stroke=fill,width=1)=>
  '<circle cx="'+num(x)+'" cy="'+num(y)+'" r="'+r+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+width+'"/>';
const label=(x,y,str,size=14,color=ink,weight=400,anchor="start",type="mono")=>
  '<text x="'+num(x)+'" y="'+num(y)+'" class="'+type+'" font-size="'+size+'" font-weight="'+weight+
    '" text-anchor="'+anchor+'" fill="'+color+'">'+esc(str)+'</text>';
const path=(d,color,w,alpha=1)=>
  '<path d="'+d+'" stroke="'+color+'" stroke-width="'+w+'" stroke-opacity="'+alpha+'" fill="none"/>';
const pos=([x,y])=>num(x)+" "+num(y);

// Frame a single route in plan view. A long edge of the drawing follows
// the route, with a north arrow recording the rotation of the local grid.
function projection(line){
  const a=line.pts[0],b=line.pts.at(-1);
  const angle=Math.PI/13-Math.atan2(b[1]-a[1],b[0]-a[0]);
  const u=Math.cos(angle),v=Math.sin(angle);
  const rotate=(x,y)=>[u*x-v*y,-v*x-u*y];
  let l=Infinity,r=-Infinity,t=Infinity,h=-Infinity;
  for(const [x,y] of line.pts){
    const [i,j]=rotate(x,y);l=Math.min(l,i);r=Math.max(r,i);t=Math.min(t,j);h=Math.max(h,j);
  }
  const scale=Math.min(886/(r-l),324/(h-t));
  return {angle,scale,project(x,y){
    const [i,j]=rotate(x,y);
    return [552+(i-(l+r)/2)*scale,432+(j-(t+h)/2)*scale];
  }};
}

function footprints(buildings,project){
  const groups=["","","",""];
  for(const {xy,rings,height} of buildings){
    let d="",first=0;
    let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity;
    for(const end of rings){
      for(let j=first;j<end;j++){
        const [x,y]=project(xy[j*2],xy[j*2+1]);
        l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);
        d+=(j===first?"M":"L")+num(x)+" "+num(y);
      }
      d+="Z";first=end;
    }
    if(l<1055&&r>49&&t<694&&b>177)groups[height<20?0:height<50?1:height<100?2:3]+=d;
  }
  const fills=["#e3e4dc","#d8dad3","#cdd0c8","#bec5c0"];
  return groups.map((d,i)=>d?'<path fill="'+fills[i]+'" stroke="#b6bbb5" stroke-width=".45" fill-rule="evenodd" d="'+d+'"/>':"").join("");
}

function planView(net,run,buildings,north){
  const main=run.line,{scale,angle,project}=projection(main);
  let svg='<g id="route-plan" clip-path="url(#map)">';
  const tick=Math.pow(10,Math.floor(Math.log10(132/scale)));
  const step=[1,2,5].map(v=>v*tick).filter(d=>d*scale<=132).pop()||tick;
  const w=step*scale;
  for(let i=0;i<=530/w;i++){
    for(const x of i?[552-i*w,552+i*w]:[552])svg+=line(x,175,x,695,"#dbdfd6",.8);
  }
  for(let j=0;j<=280/w;j++){
    for(const y of j?[432-j*w,432+j*w]:[432])svg+=line(49,y,1055,y,"#dbdfd6",.8);
  }
  if(buildings)svg+='<g id="footprints">'+footprints(buildings,project)+'</g>';
  const trace=new Float64Array(main.pts.length*3);
  for(const l of [...net.lines.filter(s=>s!==main),main]){
    let d="";
    for(let i=0;i<l.pts.length;i++){
      const pt=project(...l.pts[i]);
      d+=(i?"L":"M")+pos(pt);
      if(l===main)trace.set([...pt,l.dist[i]],3*i);
    }
    svg+=l===main?path(d,pale,13)+path(d,ink,7)+path(d,red,3.6):path(d,"#657983",1.6,.68);
  }
  for(const s of main.stops)svg+=circle(...pointAt(trace,s.d),4.3,pale,ink,1.8);
  for(const r of main.runs){
    const d=net.positions[r.index*3];
    if(d>=0&&r!==run)svg+=circle(...pointAt(trace,d),4,ink,pale,1.3);
  }
  const current=net.positions[run.index*3];
  if(current>=0){
    const pt=pointAt(trace,current);
    svg+=circle(...pt,15,"none",red,1.4)+circle(...pt,8,red,pale,2.5);
  }
  svg+='<g id="callouts">';
  const used=[];
  for(let i=0;i<run.calls.length;i++){
    const [x,y]=pointAt(trace,run.calls[i].stop.d);
    let py=0;
    for(const dy of [-43,43,-81,81]){
      const next=y+dy;
      if(next<195||next>674||Math.hypot(x-1004,next-225)<55||
         (next>617&&x<w+105)||used.some(([u,v])=>Math.hypot(x-u,next-v)<35))continue;
      py=next;break;
    }
    if(!py)continue;
    used.push([x,py]);
    const edge=y+Math.sign(py-y)*10;
    svg+=line(x,edge,x,py,ink)+circle(x,py,15,ink,pale,2)+label(x,py+4.5,digits(i),13,pale,700,"middle");
  }
  svg+='</g></g><g id="ruler">';
  svg+='<path fill="'+pale+'" d="M50 636h'+(w+36)+'v58H50Z"/>';
  svg+=line(68,676,68+w,676,ink,2)+line(68,670,68,677,ink,2)+line(68+w,670,68+w,677,ink,2);
  svg+=label(68,660,distance(step),13);
  svg+=circle(1004,225,36,pale,ink,1);
  svg+='<g transform="translate(1004 225) rotate('+num(-(north+angle)*180/Math.PI)+')">';
  svg+=label(0,-15,net.geographic?"N":"Y",14,ink,700,"middle");
  svg+='<path fill="'+ink+'" d="M0 -10L10 21L0 14L-10 21Z"/></g></g>';
  return svg+'<rect x="49" y="175" width="1006" height="520" fill="none" stroke="'+ink+'"/>';
}

function timetable(net,run,time){
  const {line:route}=run;
  const a=Math.min(net.start,time,run.first),b=Math.max(net.end,time,run.last);
  const x=t=>323+1302*(t-a)/(b-a),y=d=>796+195*d/route.length;
  let svg='<g id="time-distance">';
  let sy=0;
  for(const stop of route.stops){
    const py=y(stop.d);
    svg+=line(323,py,1625,py);
    if(py-sy<17)continue;
    svg+=label(49,py+5,short(stop.name,29),14);
    sy=py;
  }
  const steps=Math.min(10,Math.max(1,Math.floor(b-a)));
  for(let i=0;i<=steps;i++){
    const clockAt=Math.round(a+(b-a)*i/steps);
    svg+=line(x(clockAt),796,x(clockAt),991);
    svg+=label(x(clockAt),1019,clock(clockAt),13,soft,400,"middle");
  }
  svg+='<g clip-path="url(#plot)">';
  for(const r of [...route.runs.filter(q=>q!==run),run]){
    let d="";
    for(const {arrival,departure,stop} of r.calls){
      d+=(d?"L":"M")+pos([x(arrival),y(stop.d)]);
      if(arrival!==departure)d+="L"+pos([x(departure),y(stop.d)]);
    }
    svg+=r===run?path(d,pale,8)+path(d,red,3.4):path(d,"#516779",1.2,.67);
  }
  svg+="</g>";
  svg+=line(x(time),784,x(time),999,ink,1.5);
  const d=net.positions[run.index*3];
  if(d>=0)svg+=circle(x(time),y(d),7,ink,pale,2.5);
  return svg+"</g>";
}

// Plain SVG geometry, selectable type and named groups. No embedded remote
// references, scripts, images or imported markup.
export function routeSheet(net,run,time,{buildings=null,north=0}={}){
  const {line:route,calls}=run;
  const first=calls[0],last=calls.at(-1),origin=first.stop.d;
  const out=['<svg xmlns="http://www.w3.org/2000/svg" width="1680" height="1120" viewBox="0 0 1680 1120" stroke-linejoin="round">'];
  out.push('<title>'+esc(net.name+" / Route "+route.id+" / "+clock(time))+'</title>');
  out.push('<style>.mono{font-family:"JetBrains Mono",monospace}.head{font-family:"IBM Plex Sans Condensed",Arial,sans-serif}</style>');
  out.push('<defs><clipPath id="map"><rect x="49" y="175" width="1006" height="520"/></clipPath><clipPath id="plot"><rect x="323" y="785" width="1303" height="215"/></clipPath></defs>');
  out.push('<rect width="1680" height="1120" fill="'+pale+'"/><g id="header">');
  out.push(line(49,36,1631,36,ink,2),label(49,64,"BLOODMAGIC    /    INTERCHANGE",14,ink,700));
  out.push(label(49,122,short(net.name.toUpperCase(),31),43,ink,700,"start","head"),
    label(1103,64,"ROUTE",14,soft),label(1103,122,route.id,route.id.length>7?23:42,red,700,"start","head"),
    label(1631,64,"SCHEDULE TIME",14,soft,400,"end"),label(1631,122,clock(time),40,ink,700,"end"),
    line(49,144,1631,144,ink),"</g>",planView(net,run,buildings,north));
  out.push('<g id="stops">',label(1103,191,"SELECTED RUN",14,soft),label(1631,191,distance(Math.abs(last.stop.d-origin)),15,ink,700,"end"));
  out.push(label(1103,235,short(last.stop.name,24),27,ink,700,"start","head"),line(1103,256,1631,256,ink));
  out.push(label(1103,284,"STOP",13,soft),label(1474,284,"ARRIVAL",13,soft,400,"end"),label(1631,284,"DEPARTURE",13,soft,400,"end"));
  const index=net.positions[run.index*3+2],count=Math.min(calls.length,11);
  const offset=clamp((index<0&&time>run.last?calls.length:index)-5,0,calls.length-count);
  const dy=Math.min(58,353/count);
  for(let i=0;i<count;i++){
    const k=i+offset,call=calls[k],color=k===index?red:ink,y=319+i*dy;
    out.push(line(1103,y-21,1631,y-21),label(1103,y,digits(k),14,color,700),
      label(1148,y,short(call.stop.name,19),16,color,600,"start","head"),
      label(1474,y,clock(call.arrival),15,color,500,"end"),label(1631,y,clock(call.departure),15,color,500,"end"));
  }
  out.push(line(1103,658,1631,658,ink),label(1103,686,(offset+1)+"–"+(offset+count)+" OF "+calls.length+" STOPS",13,soft),
    label(1631,686,"DURATION   "+clock(run.last-run.first),13,ink,500,"end"),"</g>");
  out.push(line(49,724,1631,724,ink),label(49,757,"DISTANCE  /  SCHEDULE TIME",14,ink,700),
    label(1631,757,route.runs.length+" RUN"+(route.runs.length===1?"":"S")+"    /    "+short(run.id,96),13,soft,400,"end"),timetable(net,run,time));
  out.push(line(49,1047,1631,1047,ink,2),label(49,1076,short(net.source,87)+(buildings&&net.geographic?"   ·   NYC Open Data":""),14),
    label(1631,1076,"ESTIMATED POSITIONS    /    STATIC SCHEDULE",13,soft,400,"end"),"</svg>");
  return out.join("");
}
