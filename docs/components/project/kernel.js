// One independent arena for the workspace. All public results own their
// memory so a later projection or resize cannot invalidate an existing view.
export function workspaceKernel(wasm){
  let p=0,capacity=0;
  function close(){
    if(p)wasm.blood_free(p,capacity);
    capacity=p=0;
  }
  function reserve(bytes){
    if(bytes>capacity){
      close();p=wasm.blood_alloc(bytes,8)>>>0;
      if(!p)throw Error("Workspace memory unavailable.");
      capacity=bytes;
    }
    return wasm.memory.buffer;
  }
  function compose(rows){
    if(!Array.isArray(rows)||!rows.length||rows.length>512)throw Error("Choose 1–512 layers.");
    const n=rows.length,mem=reserve(n*32),words=new Uint32Array(mem,p,n*4);
    for(let i=0;i<n;i++){
      const r=rows[i];
      if(![r.id,r.parent,r.opacity].every(v=>Number.isInteger(v)&&v>=0&&v<=0xffffffff)||
         typeof r.visible!=="boolean")throw Error("Invalid layer settings.");
      words.set([r.id,r.parent,Number(r.visible)+(r.role==="folder"?2:0),r.opacity],4*i);
    }
    if(!wasm.compose_layers(p,n*4,p+n*16,n*2))throw Error("Invalid layer tree. Keep folders together and use unique IDs.");
    const result=new Float64Array(wasm.memory.buffer,p+n*16,n*2);
    return rows.map((r,i)=>({...r,depth:result[i*2],alpha:result[i*2+1]}));
  }
  function put(camera){
    new Float64Array(wasm.memory.buffer,p,5).set([camera.yaw,camera.tilt,camera.k,camera.x,camera.y]);
  }
  function project(camera,xyz){
    if(!Number.isInteger(xyz.length)||xyz.length<0||xyz.length%3||xyz.length>3000000)throw Error("Expected XYZ triples.");
    const n=xyz.length;
    const mem=reserve(40+16*n);put(camera);
    new Float64Array(mem,p+40,n).set(xyz);
    if(!wasm.projection(p,5,p+40,n,p+40+8*n,n))throw Error("Invalid project view or coordinates.");
    return new Float64Array(wasm.memory.buffer,p+40+8*n,n).slice();
  }
  function anchor(camera,x,y,z){
    reserve(56);put(camera);
    if(!wasm.anchor(p,5,x,y,z,p+40,2))return null;
    const [u,v]=new Float64Array(wasm.memory.buffer,p+40,2);
    return [u,v,z];
  }
  function metres(lonlat){
    const n=lonlat.length/2;
    if(!Number.isInteger(n)||n<2||n>200000)throw Error("Expected 2–200,000 geographic points.");
    const mem=reserve(24*n);
    new Float64Array(mem,p,n*2).set(lonlat);
    if(!wasm.route_metres(p,n*2,p+16*n,n))throw Error("Use distinct WGS 84 points with legs up to 100 km and routes up to 5,000 km.");
    return new Float64Array(wasm.memory.buffer,p+16*n,n).slice();
  }
  return {compose,project,anchor,metres,close};
}
