import {active,copy,serialize} from "./model.js";

// History contains project metadata only. Opening a different project
// or deleting a dataset explicitly retires the old source references.
export class History{
  constructor(kernel,limit=48){
    this.kernel=kernel;
    this.limit=limit;
    this.past=[];this.future=[];
    this.pending=null;
  }
  reset(project){
    this.past.length=this.future.length=0;
    this.pending=null;
    this.saved=serialize(project,this.kernel);
  }
  begin(project){
    this.pending??=serialize(project,this.kernel);
  }
  finish(project){
    const prior=this.pending;
    if(!prior)return false;
    const current=serialize(project,this.kernel);
    this.pending=null;
    if(prior===current)return false;
    this.past.push(prior);
    let size=0;
    for(let i=this.past.length-1;i>=0;i--){
      size+=this.past[i].length;
      if(this.past.length-i>this.limit||size>8*1024*1024){this.past.splice(0,i+1);break}
    }
    this.future.length=0;
    return true;
  }
  cancel(project){
    const prior=this.pending;
    this.pending=null;
    return prior?JSON.parse(prior):project;
  }
  travel(project,forward=false){
    const from=forward?this.future:this.past,to=forward?this.past:this.future;
    if(!from.length)return project;
    to.push(serialize(project,this.kernel));
    return JSON.parse(from.pop());
  }
  edit(project,fn){
    const candidate=copy(project);
    fn(active(candidate),candidate);
    this.begin(project);
    try{this.finish(candidate)}
    catch(e){this.pending=null;throw e}
    return candidate;
  }
  dirty(project){return serialize(project,this.kernel)!==this.saved}
}
