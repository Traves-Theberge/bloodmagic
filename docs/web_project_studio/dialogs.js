import {$,el,text,button,options,icon} from "../components/project/dom.js";
import {active,byId,bookmark,nextId,removeNote,check,maxNotes,className,copy,serialize,types} from "../components/project/model.js";
import {openProject,exportProject,manifestBlob,annotationsCSV} from "../components/project/portable.js";
import {maxEmbedded} from "../components/project/identity.js";
import {status,title} from "./panels.js";

const projectTypes=".json,.zip";
const sources=Object.values(types).flat().map(t=>"."+t).join(",");
const size=n=>n>1048576?(n/1048576).toFixed(1)+" MiB":Math.ceil(n/1024)+" KiB";
const safeName=name=>name.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")||"field";
const clean=input=>input.value.replace(/[\x00-\x1f\x7f]/g," ").trim();
const required=input=>{
  const value=clean(input);
  check(value,"Enter a name.");
  return value;
};
const localDate=ms=>new Date(ms).toLocaleString(undefined,{dateStyle:"short",timeStyle:"short"});
const fileNote="Names, notes, coordinates and file fingerprints are part of every project. Original files are optional.";
function download(name,blob){
  const link=el("a");
  const url=URL.createObjectURL(blob);
  link.href=url;link.download=name;
  document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
}
function add(label,item,id,parent=$("fields")){
  const host=el("label");
  if(label)host.append(el("span","",label));
  item.id=id;host.append(item);parent.append(host);
  return item;
}
function input(label,id,value="",limit=80,area=false){
  const node=add(label,el(area?"textarea":"input"),id);
  if(area)node.rows=3;else node.type="text";
  node.maxLength=limit;node.value=value;node.required=!area;
  node.autocomplete="off";
  return node;
}
function choice(label,id,rows,value=rows[0][0],parent){
  const n=add(label,el("select"),id,parent);
  options(id,rows,value);return n;
}
function toggle(label,id,on=false,parent=$("fields")){
  const host=el("label","check"),box=el("input");
  box.type="checkbox";box.id=id;box.checked=on;
  host.append(box,el("span","",label));parent.append(host);return box;
}
function paragraph(message,css="hint",parent=$("fields")){
  const p=el("p",css,message);
  parent.append(p);return p;
}
function group(id,parent=$("fields")){
  const n=el("div","choices");n.id=id;parent.append(n);return n;
}
function fileInput(caption,id,accept,fn){
  const host=el("label","file"),label=el("span","",caption),input=el("input");
  input.type="file";input.accept=accept;input.id=id;
  input.onchange=()=>{
    if(!input.files.length)return;
    const file=input.files[0];
    label.textContent="Selected · "+size(file.size);fn?.(file);
  };
  host.append(icon("open"),input,label);$("fields").append(host);
  return {host,input};
}

export class Dialogs{
  constructor(app){
    this.app=app;
    $("close").onclick=()=>this.close();
    $("form").onsubmit=e=>{
      e.preventDefault();
      if(this.submit)this.do(this.submit);
    };
    $("modal").onclose=()=>{
      if($("modal").open)return;
      $("fields").replaceChildren();$("actions").replaceChildren();this.submit=null;
    };
  }
  close(){if($("modal").open)$("modal").close()}
  do(fn){
    if(this.app.run)return;
    $("problem").hidden=true;
    return this.app.task(async()=>{
      const result=await fn();
      if(result!==false)this.close();
    });
  }
  start(heading,action,submit){
    this.app.pause();
    text("dialogTitle",heading);
    $("problem").hidden=true;
    $("fields").replaceChildren();$("actions").replaceChildren();
    this.submit=submit;
    $("actions").append(button("Cancel",null,"Cancel",()=>this.close()));
    if(action){
      const b=button(action,null,action);
      b.id="submit";b.type="submit";b.className="primary";
      $("actions").append(b);
    }
    if(!$("modal").open)$("modal").showModal();
    $("modal").scrollTop=0;
    requestAnimationFrame(()=>{
      const field=$("fields").querySelector("input[type=text]");
      if(field&&!$("busy").open){field.focus();field.select()}
    });
  }
  destroy(label,fn){
    const b=button(label,null,label,()=>this.do(fn));b.id="delete";b.className="danger";$("actions").prepend(b);
  }
  canReplace(){
    const {app}=this;
    return !app.history.dirty(app.project)||confirm("Discard unsaved changes to “"+app.project.title+"”?");
  }
  rename(kind){
    const a=this.app,project=kind==="project",row=byId(a.data.layers,a.layer);
    this.start(project?"Rename project":"Rename layer","Rename",()=>{
      const name=required($("nameField"));
      a.edit((d,p)=>{
        if(project)p.title=name;
        else{
          byId(d.layers,a.layer).name=name;
          for(const v of d.bookmarks)byId(v.layers,a.layer).name=name;
        }
      });
    });
    input("Name","nameField",project?a.project.title:row.name,project?80:128);
  }
  note(id=0){
    const a=this.app,n=id?byId(a.data.notes,id):a.point;
    if(!n)return;
    this.start(id?"Edit annotation":"New annotation",id?"Apply":"Add note",()=>{
      const title=required($("noteTitle")),detail=clean($("noteBody"));
      const key=id||nextId(a.data.notes);
      a.edit(d=>{
        if(id)Object.assign(byId(d.notes,id),{title,detail});
        else{
          check(d.notes.length<maxNotes,"A dataset supports up to 500 annotations.");
          const {at,level,time,strip}=n;
          d.notes.push({id:key,title,detail,at:at.slice(),level,time,strip,clock:!!n.clock});
          const layer=byId(d.layers,1);
          layer.visible=true;if(!layer.opacity)layer.opacity=100;
        }
      },true);
      a.point=null;a.selectNote(key);
    });
    input("Label","noteTitle",n.title||n.tag||"");
    input("Details","noteBody",n.detail||"",360,true);
    paragraph(a.data.kind==="site"?"The anchor uses model coordinates. Floor spread affects the view only.":
      "Selecting the saved note returns to this time.");
    if(id)this.destroy("Delete note",()=>{
      a.edit(d=>removeNote(d,id),true);
    });
  }
  bookmark(id=0){
    const a=this.app,v=byId(a.data.bookmarks,id);
    this.start(v?"Edit bookmark":"Save view",v?"Apply":"Save view",()=>{
      const name=required($("viewName"));
      a.edit(d=>{
        if(!v)d.bookmarks.push(bookmark(d,name,a.selected));
        else if($("updateView").checked){
          const r=byId(d.bookmarks,id);
          r.name=name;r.pose=copy(d.pose);r.layers=copy(d.layers);r.note=a.selected;
        }else byId(d.bookmarks,id).name=name;
      },true);
      if(!v)$("bookmarks").scrollLeft=$("bookmarks").scrollWidth;
    });
    input("Name","viewName",v?.name||"View "+(a.data.bookmarks.length+1));
    if(v){
      toggle("Replace with current view and layers","updateView").disabled=!a.source;
      this.destroy("Delete view",()=>a.edit(d=>d.bookmarks=d.bookmarks.filter(b=>b.id!==id),true));
    }else paragraph("Captures the camera, time, layer stack and selected annotation. Save the project to keep this view after closing.");
  }
  manage(){
    const a=this.app,d=a.data,ref=d.ref;
    this.start("Dataset","Apply",()=>{
      const name=required($("datasetName"));a.edit(data=>data.name=name);
    });
    input("Display name","datasetName",d.name);
    paragraph(className[d.kind]+" · "+(ref.builtin?"Bundled example":size(ref.bytes)+" · ."+ref.ext),"notice");
    if(!ref.builtin){
      paragraph("File fingerprint · "+ref.sha256.length+" SHA-256 blocks · "+ref.sha256[0].slice(0,24)+"…");
      if(a.files.has(d.id)){
        const keep=button("Download source","export","Download source",()=>{
          download("source-"+d.id+"."+d.ref.ext,a.files.get(d.id));
        });
        keep.id="keepSource";$("fields").append(keep);
        const release=button("Release file","unlink","Release file",()=>this.do(()=>{
          a.files.delete(d.id);a.setSource(null,0);$("replacement").value="";
        }));
        release.id="release";$("fields").append(release);
        paragraph("Releasing detaches the file from this session. Save again to remove a retained copy from this browser.");
      }else{
        const b=button("Relink original","open","Relink original",()=>{this.close();$("relink").click()});
        $("fields").append(b);
      }
    }else if(ref.builtin==="campus")paragraph("The building and service routes are fictional. Elevation and laser returns are from USGS 3DEP. Imagery is from NAIP.");
    else if(ref.builtin==="rim")paragraph("USGS 3DEP · Mount St. Helens · 5 August 2018. The example retains a sample of eligible returns in four flight strips.");
    else paragraph("Simulated readings captured with the Bloodstream serial and UDP loopback.");
    if(a.project.datasets.length>1)this.destroy("Remove",async()=>{
      if(!confirm("Remove this dataset, its notes and views? This clears undo history."))return false;
      await a.during("Removing dataset…",s=>a.remove(d.id,s));
    });
  }
  add(replace=false){
    const a=this.app;
    this.start(replace?"New project":"Add dataset",replace?"Create":"Add",async()=>{
      const type=$("kind").value;
      const title=replace?required($("projectName")):a.project.title;
      const file=type==="local"?picker.input.files[0]:null;
      check(type!=="local"||file,"Choose a file first.");
      if(replace&&!this.canReplace())return false;
      await a.during("Reading source…",s=>a.add({title,file,kind:type,replace},s));
    });
    if(replace)input("Name","projectName","Untitled project");
    const kind=choice("Dataset","kind",[["local","Local file"],["site","Cascade 17 · demonstrator"],
      ["survey","Crater rim · USGS"],["log","Loopback · simulated recording"]],replace?"site":"local");
    const picker=fileInput("Choose dataset","sourceFile",sources);
    const hint=paragraph("Blueprint Studio .blueprint.json (calibrated vectors), timed LAS or LAZ, or Recorder NDJSON. Files stay in your browser. Use a stable copy of a finished recording.");
    const refresh=()=>{picker.host.hidden=hint.hidden=kind.value!=="local"};
    kind.onchange=refresh;refresh();
  }
  inputs(parent,saving=false){
    const a=this.app,options=new Map();
    const local=a.project.datasets.filter(d=>!d.ref.builtin);
    if(local.length){
      paragraph(saving?"Retain originals on this browser":"Include original files","caption",parent);
      for(const d of local){
        const bytes=d.ref.bytes,ok=bytes<=maxEmbedded&&a.files.has(d.id);
        const suffix=ok?"":bytes>maxEmbedded?" · Reference only":" · Relink first";
        const box=toggle(d.name+" · "+size(bytes)+suffix,"attach"+d.id,false,parent);
        box.disabled=!ok;options.set(d.id,box);
      }
      paragraph("Originals may include locations, images and device data. Relink unchecked files on reopen. Keep the exact bytes with Manage dataset → Download source.","sensitive",parent);
    }
    return ()=>new Map([...options].filter(([,b])=>!b.disabled&&b.checked).map(([id])=>[id,a.files.get(id)]));
  }
  save(){
    const a=this.app;
    this.start("Save in this browser","Save",async()=>{
      const project=copy(a.project);
      project.title=required($("projectName"));
      const data=selected();
      const entry=a.entry&&!$("asCopy").checked?a.entry:null;
      if(entry?.retained.some(id=>!data.has(id))&&
        !confirm("This save removes previously retained source files that are now unchecked. Continue?"))return false;
      const result=await a.during("Saving project…",s=>a.shelf.save(project,data,entry,s),false);
      a.project=project;a.entry=result;a.history.saved=serialize(project,a.kernel);title(a);
      status("Saved in this browser · Revision "+result.revision+" · "+result.retained.length+" original files");
    });
    input("Project name","projectName",a.project.title);
    if(a.entry)toggle("Save as a separate copy","asCopy");
    paragraph("This browser profile stores the project on this site. Clearing site data removes it. Export a ZIP for a portable backup.");
    paragraph(fileNote);
    const selected=this.inputs(group("retain"),true);
  }
  open(){
    const a=this.app;
    this.start("Open project","Open file",async()=>{
      const file=picker.input.files[0];check(!!file,"Choose a workspace file or select a saved project.");
      if(!this.canReplace())return false;
      await a.during("Checking project…",async s=>{
        const {project,files}=await openProject(file,a.kernel,s);
        await a.open(project,files,null,s);
      });
    });
    const picker=fileInput("Choose workspace ZIP or JSON","projectFile",projectTypes);
    paragraph("Use Add in Datasets to open a blueprint, survey or recording by itself.");
    $("fields").append(el("h3","","Saved in this browser"));
    const list=group("shelf");
    paragraph("Reading projects…","hint",list);
    const refresh=async()=>{
      try{
        const entries=await a.shelf.list();
        list.replaceChildren();
        if(!entries.length)paragraph("No saved projects yet.","hint",list);
        for(const entry of entries){
          const row=el("div","entry"),b=button("Open "+entry.title,null,entry.title,()=>this.do(async()=>{
            if(!this.canReplace())return false;
            await a.during("Restoring project…",async s=>{
              const item=await a.shelf.open(entry.key,s);
              await a.open(item.project,item.files,item.entry,s);
            });
          }));
          b.append(el("small","",localDate(entry.modified)+" · R"+entry.revision+" · "+entry.datasets+" datasets · "+size(entry.bytes)));
          const remove=button("Delete "+entry.title,"close",null,()=>this.do(async()=>{
            if(confirm("Delete “"+entry.title+"” and its retained sources from this browser?")){
              await a.shelf.remove(entry);
              if(a.entry?.key===entry.key){a.entry=null;a.history.saved="";title(a)}
              await refresh();
            }
            return false;
          }));
          row.append(b,remove);list.append(row);
        }
      }catch{
        list.replaceChildren();
        paragraph("This browser can’t access saved projects. You can still open a workspace file.","sensitive",list);
      }
    };
    refresh();
  }
  export(){
    const a=this.app;
    this.start("Export","Download",async()=>{
      const type=kind.value;
      const project=copy(a.project);
      const images=type==="review"||type==="png";
      if(images){
        check(a.source,"Relink this dataset to export views.");
        project.output={width:Number(width.value),labels:labels.checked};
      }
      const prefix=safeName(project.title);
      const [name,blob]=await a.during("Preparing download…",async signal=>{
        if(type==="manifest")return [prefix+".workspace.json",manifestBlob(project,a.kernel)];
        if(type==="csv")return [prefix+"-notes.csv",new Blob([annotationsCSV(project)],{type:"text/csv;charset=utf-8"})];
        if(type==="png"){
          const image=await a.painter.png(active(project),null,project.output);
          return [prefix+"-"+project.focus+".png",image];
        }
        const render=type==="review"?async(data,b,i,total)=>{
          a.progress(i/total,"Rendering "+(i+1)+" of "+total+"…");
          await new Promise(resolve=>setTimeout(resolve,0));
          signal.throwIfAborted();
          const result=await a.painter.png(data,b,project.output);
          signal.throwIfAborted();
          return result;
        }:null;
        const archive=await exportProject(project,a.kernel,selected(),render,signal);
        signal.throwIfAborted();
        return [prefix+"."+type+".zip",archive];
      },type==="review"||type==="workspace");
      if(images&&JSON.stringify(a.project.output)!==JSON.stringify(project.output))
        a.edit((_,p)=>{p.output=project.output});
      download(name,blob);a.invalidate();
      status(name+" · "+size(blob.size));
    });
    const kind=choice("Format","format",[["workspace","Workspace · ZIP"],["manifest","References only · JSON"],
      ["review","Review package · ZIP"],["png","Current view · PNG"],["csv","Annotations · CSV"]]);
    const info=paragraph("","notice");
    const renders=group("renderSettings");
    const width=choice("Image size","width",[[1600,"1,600 × 1,000"],[2400,"2,400 × 1,500"],[3840,"3,840 × 2,400"]],a.project.output.width,renders);
    const labels=toggle("Show annotation labels","labels",a.project.output.labels,renders);
    const warning=paragraph("Images include visible measurements, positions and stills. Review the layer settings of each saved view before sharing.","sensitive",renders);
    const summary=paragraph(fileNote);
    const attach=group("attachments");
    const selected=this.inputs(attach);
    const details={
      workspace:"Editable project with all datasets, bookmarks, layer settings and notes, plus a CSV of annotations.",
      manifest:"Small editable project. Local files must be relinked by the recipient.",
      csv:"All annotations, including their text, coordinates and time. Project data is excluded.",
      png:"Export this view at a fixed 16:10 aspect ratio.",
      review:"Editable workspace plus "+(a.data.bookmarks.length+1)+" PNGs from "+a.data.name+" (current view and every bookmark)."
    };
    const update=()=>{
      const type=kind.value;
      info.textContent=details[type];
      renders.hidden=!["review","png"].includes(type);
      warning.hidden=renders.hidden;
      summary.hidden=["png","csv"].includes(type);
      attach.hidden=!["workspace","review"].includes(type);
      $("submit").disabled=!renders.hidden&&!a.source;
      if($("submit").disabled)info.textContent="Relink the original file to export images.";
    };
    kind.onchange=update;update();
  }
}
