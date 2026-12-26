const pi=Math.PI;
export const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
export const defaultView=()=>({yaw:-.46,tilt:.6,zoom:1,dx:0,dy:0});

export function project(view,w,h,span) {
  const {yaw,tilt,zoom,dx,dy}=view,cs=Math.cos(yaw),sn=Math.sin(yaw),c=Math.cos(tilt),s=Math.sin(tilt);
  const radius=Math.max(1e-6,Math.hypot(...span));
  const k=Math.min(.93*w,1.32*h)/radius*zoom;
  const u=[cs,-sn,0],v=[sn*s,cs*s,c],d=[sn*c,cs*c,-s];
  const x=w*(.5+dx),y=h*(.51+dy);
  return {k,x,y,rx:u,ry:v,rz:d,u:u.map(a=>a*2*k/w),v:v.map(a=>a*2*k/h),d:d.map(a=>a/radius*1.8),shift:[2*x/w-1,1-2*y/h]};
}

export function screen(P,x,y,z){
  return [P.x+P.k*(x*P.rx[0]+y*P.rx[1]),
    P.y-P.k*(x*P.ry[0]+y*P.ry[1]+z*P.ry[2]),
    x*P.rz[0]+y*P.rz[1]+z*P.rz[2]];
}

export function lower(t,s){
  let a=0,b=t.length;
  while(a<b){const i=(a+b)>>>1;if(t[i]<s)a=i+1;else b=i;}
  return a;
}
export const rad=x=>x*pi/180;
