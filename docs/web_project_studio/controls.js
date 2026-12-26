import {$} from "../components/project/dom.js";
import {byId} from "../components/project/model.js";
import {zoomAbout} from "../components/project/view.js";
import {clamp} from "../components/scan/view.js";
import {timeSpan} from "./sources.js";
import {camera,cursor,layerTools,selection} from "./panels.js";

function gestures(app){
  const canvas=$("scene"),fingers=new Map();
  let moved=false,pan=false,zoomTimer;
  const change=()=>{app.invalidate();camera(app)};
  const zoom=(x,y,r)=>{
    zoomAbout(app.data.pose,x,y,r,canvas.clientWidth,canvas.clientHeight);
    change();
  };
  const wheelEnd=()=>{
    if(zoomTimer){clearTimeout(zoomTimer);zoomTimer=null;app.end()}
  };
  canvas.onpointerdown=e=>{
    if(e.button!==0&&e.button!==1)return;
    wheelEnd();
    if(!fingers.size){
      app.begin();moved=false;pan=e.shiftKey||e.button===1||app.tool==="pan";
    }else moved=true;
    fingers.set(e.pointerId,[e.clientX,e.clientY]);
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove=e=>{
    const old=fingers.get(e.pointerId);
    if(!old)return;
    const {clientX:x,clientY:y}=e,dx=x-old[0],dy=y-old[1];
    if(!moved&&Math.hypot(dx,dy)<3)return;
    moved=true;fingers.set(e.pointerId,[x,y]);
    const p=app.data.pose;
    if(fingers.size===2){
      const [a,b]=[...fingers].find(([id])=>id!==e.pointerId)[1];
      const rect=canvas.getBoundingClientRect();
      p.dx+=dx/(rect.width*2);p.dy+=dy/(rect.height*2);
      zoom((x+a)/2-rect.left,(y+b)/2-rect.top,Math.max(1,Math.hypot(x-a,y-b))/Math.max(1,Math.hypot(old[0]-a,old[1]-b)));
    }else if(pan){
      p.dx=clamp(p.dx+dx/canvas.clientWidth,-200,200);
      p.dy=clamp(p.dy+dy/canvas.clientHeight,-200,200);
    }else{
      p.yaw=(p.yaw-dx*.006)%(2*Math.PI);
      p.tilt=clamp(p.tilt+dy*.005,.01,Math.PI/2);
    }
    change();
  };
  canvas.onpointerup=canvas.onlostpointercapture=canvas.onpointercancel=e=>{
    if(!fingers.delete(e.pointerId)||fingers.size)return;
    app.end();
    if(!moved&&e.type==="pointerup"){
      const rect=canvas.getBoundingClientRect();
      app.pick(e.clientX-rect.left,e.clientY-rect.top);
    }
  };
  canvas.addEventListener("wheel",e=>{
    e.preventDefault();
    if(fingers.size)return;
    if(!zoomTimer)app.begin();
    const r=canvas.getBoundingClientRect();
    zoom(e.clientX-r.left,e.clientY-r.top,Math.exp(-clamp(e.deltaY*(e.deltaMode?26:1),-200,200)*.0016));
    clearTimeout(zoomTimer);zoomTimer=setTimeout(wheelEnd,180);
  },{passive:false});
  canvas.onblur=wheelEnd;
  const factor=f=>()=>{app.begin();zoom(canvas.clientWidth/2,canvas.clientHeight/2,f);app.end()};
  $("in").onclick=factor(1.25);
  $("out").onclick=factor(.8);
  $("fit").onclick=()=>app.edit(d=>Object.assign(d.pose,{dx:0,dy:0,zoom:1}));
  canvas.onkeydown=e=>{
    if(e.ctrlKey||e.metaKey||e.altKey)return;
    const a=e.shiftKey?.01745:.12217;
    const actions={
      ArrowLeft:p=>p.yaw+=a,ArrowRight:p=>p.yaw-=a,
      ArrowUp:p=>p.tilt=clamp(p.tilt+a,.01,Math.PI/2),
      ArrowDown:p=>p.tilt=clamp(p.tilt-a,.01,Math.PI/2)
    };
    if(Object.hasOwn(actions,e.key))app.edit(d=>actions[e.key](d.pose));
    else if(e.key==="Home")$("fit").click();
    else if(["+","="].includes(e.key))$("in").click();
    else if(e.key==="-")$("out").click();
    else if(e.key==="Enter")app.pick(canvas.clientWidth/2,canvas.clientHeight/2);
    else return;
    e.preventDefault();
  };
}

export function controls(app){
  const d=app.dialogs;
  gestures(app);
  $("quickAdd").onclick=()=>d.add();
  $("switchDataset").onchange=e=>{const id=+e.target.value;e.target.value=String(app.data.id);app.focus(id)};
  for(const id of ["rotate","pan","pin"])$(id).onclick=()=>app.choose(id);
  $("addNote").onclick=()=>{app.choose("pin");$("scene").focus()};
  $("orientation").onchange=e=>{
    const view=e.target.value;
    app.edit(d=>Object.assign(d.pose,{yaw:view==="iso"?app.home.yaw:0,tilt:view==="iso"?app.home.tilt:
      view==="top"?Math.PI/2:.04,dx:0,dy:0,zoom:1}));
  };
  $("opacity").oninput=e=>{
    app.begin();
    byId(app.data.layers,app.layer).opacity=Number(e.target.value);
    layerTools(app);app.invalidate();
  };
  $("opacity").onchange=()=>{app.end();app.refresh(false)};
  const tree=$("rows");
  tree.addEventListener("layerselect",({detail})=>{
    app.layer=detail.id;layerTools(app);app.hint();
  });
  tree.addEventListener("layerchange",({detail})=>{
    app.layer=detail.id;app.edit(data=>data.layers=detail.layers);
  });
  $("raise").onclick=()=>tree.move(-1);
  $("lower").onclick=()=>tree.move(1);
  $("undo").onclick=()=>app.travel(false);
  $("redo").onclick=()=>app.travel(true);
  $("cursor").oninput=e=>{
    app.begin();const p=app.data.pose,t=Number(e.target.value);
    if(app.data.kind==="site")p.gap=t;
    else{p.time=t;app.point=null;app.selected=0;selection(app)}
    cursor(app);app.invalidate();
  };
  $("cursor").onchange=()=>{app.end();app.refresh(false)};
  $("play").onclick=()=>app.play();
  $("resetValue").onclick=()=>app.edit(d=>d.pose.gap=0);
  for(const [id,k] of [["mode","mode"],["strip","strip"],["topic","channel"],["position","station"]]){
    $(id).onchange=e=>{
      app.selected=0;app.point=null;
      app.edit(d=>{
        d.pose[k]=Number(e.target.value);
        if(k==="strip")d.pose.time=timeSpan(app.source,d.pose)*.47;
      });
    };
  }
  $("rename").onclick=()=>d.rename("project");
  $("layerName").onclick=()=>d.rename("layer");
  $("editNote").onclick=()=>d.note(app.selected);
  $("pinHere").onclick=()=>d.note();
  $("capture").onclick=()=>d.bookmark();
  $("new").onclick=()=>d.add(true);
  $("add").onclick=()=>d.add();
  $("manage").onclick=()=>d.manage();
  $("save").onclick=()=>d.save();
  $("open").onclick=()=>d.open();
  $("export").onclick=()=>d.export();
  $("relink").onclick=()=>{$("replacement").value="";$("replacement").click()};
  $("replacement").onchange=e=>{
    const file=e.target.files[0];e.target.value="";
    if(file)app.task(()=>app.during("Checking original…",s=>app.relink(file,s)));
  };
  document.addEventListener("visibilitychange",()=>{if(document.hidden)app.pause()});
  window.addEventListener("keydown",e=>{
    if(app.run||$("modal").open||e.target.matches("textarea,input[type=text]"))return;
    if(e.key==="Escape")app.choose("rotate");
    if(!e.ctrlKey&&!e.metaKey)return;
    switch(e.key.toLowerCase()){
      case "s":d.save();break;
      case "z":app.travel(e.shiftKey);break;
      case "y":app.travel(true);break;
      default:return;
    }
    e.preventDefault();
  });
  window.addEventListener("beforeunload",e=>{
    if(app.history.dirty(app.project)){e.preventDefault();e.returnValue=true}
  });
}
