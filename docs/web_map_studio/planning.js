export function insideProjection(p){
  return Array.isArray(p)&&Number.isFinite(p[0])&&Math.abs(p[0])<=180&&
    Number.isFinite(p[1])&&Math.abs(p[1])<=85.0511287798066;
}

const equal=(p,q)=>p[0]===q[0]&&p[1]===q[1];
const side=(a,b,p)=>(b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]);
const intersects=(a,b,c,d)=>{
  for(let i=0;i<2;i++)if(Math.max(a[i],b[i])<Math.min(c[i],d[i])||
    Math.max(c[i],d[i])<Math.min(a[i],b[i]))return false;
  return side(a,b,c)*side(a,b,d)<=0&&side(c,d,a)*side(c,d,b)<=0;
};
export function contains(ring,[x,y]){
  let odd=false;
  for(let j=ring.length-1,i=0;i<ring.length;j=i++){
    const [a,b]=ring[j],[c,d]=ring[i];
    if((b>y)!==(d>y)&&x<a+(c-a)*(y-b)/(d-b))odd=!odd;
  }
  return odd;
}

export function validateRings(rings){
  const count=rings.reduce((n,r)=>n+r.length,0);
  if(count>2500)throw Error("Simplify this boundary to 2,500 points or fewer.");
  const segments=[];
  for(let k=0;k<rings.length;k++){
    const r=rings[k];
    if(r.length<3)throw Error("A ring needs three different points.");
    if(k&&!contains(rings[0],r[0]))throw Error("A hole must stay inside the boundary.");
    for(let j=1;j<k;j++)if(contains(rings[j],r[0])||contains(r,rings[j][0]))throw Error("Overlapping holes");
    for(let i=0;i<r.length;i++){
      const a=r[i],b=r[(i+1)%r.length];
      if(equal(a,b))throw Error("Remove the duplicate boundary point.");
      if(Math.abs(a[0]-b[0])>180)throw Error("Split date-line boundaries at longitude 180°.");
      segments.push({k,i,a,b,left:Math.min(a[0],b[0]),right:Math.max(a[0],b[0])});
    }
  }
  segments.sort((a,b)=>a.left-b.left);
  for(let i=0;i<segments.length;i++){
    const s=segments[i];
    for(let j=i+1;j<segments.length&&segments[j].left<=s.right;j++){
      const t=segments[j];
      if(s.k===t.k){
        const delta=Math.abs(s.i-t.i);
        if(delta===1||delta===rings[s.k].length-1)continue;
      }
      if(intersects(s.a,s.b,t.a,t.b))throw Error("Boundary edges cross. Move a vertex or undo the last edit.");
    }
  }
}
