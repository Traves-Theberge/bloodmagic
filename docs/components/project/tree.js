// One pre-order array is the canonical draw stack, topmost first.
// Reordering a group moves its children as a single unit.
export function endOf(plan,index){
  if(index<0||index>=plan.length)throw RangeError("Layer not found.");
  const depth=plan[index].depth;
  let end=index+1;
  while(end<plan.length&&plan[end].depth>depth)end++;
  return end;
}
export function neighbor(plan,index,direction){
  const row=plan[index];
  if(!row||![-1,1].includes(direction))return -1;
  const target=direction===1?endOf(plan,index):plan.findLastIndex((q,j)=>j<index&&q.parent===row.parent);
  return plan[target]?.parent===row.parent?target:-1;
}
export function moveLayer(rows,plan,index,direction){
  const next=neighbor(plan,index,direction);
  if(next===-1)return false;
  const a=Math.min(index,next),b=Math.max(index,next),c=endOf(plan,b);
  rows.splice(a,c-a,...rows.slice(b,c),...rows.slice(a,b));return true;
}
export function visibleRows(plan,folded){
  const result=[];
  for(let i=0;i<plan.length;){
    result.push(i);i=folded.has(plan[i].id)?endOf(plan,i):i+1;
  }
  return result;
}
export function layers(kind,levels=[]){
  const rows=[];
  const add=(id,role,name,parent=0,opacity=100,visible=true,level=-1)=>rows.push({id,role,name,parent,visible,opacity,level});
  add(1,"notes","Annotations");
  if(kind==="site"){
    add(2,"folder","Structure");
    add(3,"devices","Devices",2);
    add(4,"doors","Doors",2,56);
    add(5,"folder","Storeys",2);
    for(let i=levels.length-1;i>=0;i--)add(100+i,"floor",levels[i],5,100,true,i);
    add(6,"folder","Site");
    add(7,"routes","Utilities",6,86);
    add(8,"boundary","Parcel",6);
    add(9,"folder","Survey");
    add(10,"cloud","Laser returns",9,36);
    add(11,"contours","Contours",9,65);
    add(12,"aerial","Orthophoto",9,54,false);
    add(13,"terrain","Relief",9,85);
  }
  if(kind==="survey"){
    add(2,"folder","Acquisition");
    add(3,"sweep","Recent returns",2);
    add(4,"strip","Active strip",2);
    add(5,"context","Other strips",2,82);
  }
  if(kind==="route"){
    add(2,"folder","Routes");
    add(3,"progress","Distance trace",2);
    add(4,"path","Selected route",2);
    add(5,"network","Other sections",2,80);
    add(6,"terrain","Elevation surface",0,93);
    add(7,"profile","Route profile");
  }
  if(kind==="cloud"){
    add(2,"folder","Section");
    add(3,"slice","Cut points",2);
    add(4,"limits","Section edges",2,70);
    add(5,"points","Point cloud",0,87);
    add(7,"profile","Cross-section");
  }
  if(kind==="log"){
    add(2,"folder","Recording");
    add(3,"sweep","Latest sweep",2);
    add(4,"strip","Scan history",2,90);
    add(5,"fix","Position",2);
    add(6,"sensor","Telemetry",2);
    add(7,"photo","Camera still",2,100,false);
  }
  add(20,"grid","Reference grid",0,54);
  return rows;
}

// Move to either side of a sibling without splitting a folder or
// silently changing its parent. IDs survive a drag, selection or undo.
export function dropLayer(rows,plan,id,target,after=false){
  const from=plan.findIndex(r=>r.id===id),to=plan.findIndex(r=>r.id===target);
  if(from<0||to<0||from===to||plan[from].parent!==plan[to].parent)return false;
  const end=endOf(plan,from),dest=after?endOf(plan,to):to;
  if(dest===from||dest===end)return false;
  const branch=rows.splice(from,end-from);
  rows.splice(dest>from?dest-branch.length:dest,0,...branch);
  return true;
}
