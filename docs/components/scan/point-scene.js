// Public input format for bm-scan-view. Rebase in binary64 before packing
// in binary32, so a UTM easting does not obscure centimetre differences.
export function pointScene({xyz,seconds,intensity,angle}){
  const n=xyz?.length/3;
  if(!Number.isSafeInteger(n)||n<1||n>1_000_000)throw RangeError("Supply 1 to 1,000,000 XYZ triples.");
  for(const values of [seconds,intensity,angle]){
    if(values!=null&&values.length!==n)throw RangeError("Expected one attribute per point.");
  }
  const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
  const time=new Float64Array(n);
  let sorted=true;
  for(let i=0;i<n;i++){
    for(let j=0;j<3;j++){
      const value=xyz[i*3+j];
      if(!Number.isFinite(value)||Math.abs(value)>1e12)throw RangeError("Invalid coordinate.");
      lo[j]=Math.min(lo[j],value);hi[j]=Math.max(hi[j],value);
    }
    const t=seconds==null?0:seconds[i];
    if(!Number.isFinite(t)||t<0||t>1e9)throw RangeError("Expected nonnegative elapsed seconds.");
    if(i&&t<time[i-1])sorted=false;
    time[i]=t;
  }
  const span=hi.map((v,i)=>v-lo[i]),center=lo.map((v,i)=>v+span[i]*.5);
  const ids=new Uint32Array(n);
  for(let i=0;i<n;i++)ids[i]=i;
  if(!sorted){ids.sort((a,b)=>time[a]-time[b]);time.sort()}
  const data=new Float32Array(8*n);
  for(let i=0;i<n;i++){
    const j=ids[i],p=8*i;
    for(let k=0;k<3;k++)data[p+k]=xyz[j*3+k]-center[k];
    data[p+3]=time[i];
    const light=intensity==null?.85:intensity[j],degrees=angle==null?0:angle[j];
    if(!Number.isFinite(light)||light<0||light>1||!Number.isFinite(degrees)||Math.abs(degrees)>360)
      throw RangeError("Expected intensity in [0, 1] and scan angle in degrees.");
    data[p+4]=light;data[p+5]=span[2]?(xyz[j*3+2]-lo[2])/span[2]:.5;
    data[p+6]=degrees;data[p+7]=1;
  }
  return {data,n,span,center,line:{time,n,duration:time[n-1]},ids};
}
