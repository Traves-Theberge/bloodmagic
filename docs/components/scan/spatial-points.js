// Rebase double-precision measurements before uploading. Reuse exact CPU
// section indices for the overlay, picks and export. The pass over
// depth darkens steps away from the eye without inventing a closed skin.
import {program} from "../../web_map_studio/gl.js";
import {clamp} from "./view.js";

const points=`#version 300 es
precision highp float;
layout(location=0) in vec3 pos;
layout(location=1) in vec3 rgb;
uniform vec3 rightAxis,upAxis,depthAxis,plane;
uniform vec2 shift;
uniform float size,halfWidth;
uniform bool face;
out vec3 tint;
void main(){
  gl_Position=vec4(dot(pos,rightAxis)+shift.x,dot(pos,upAxis)+shift.y,dot(pos,depthAxis),1.);
  bool slice=halfWidth>=0.;
  tint=slice?mix(vec3(1.,.36,.055),vec3(1.,.90,.6),rgb.r*.65):rgb;
  if(face&&slice){
    float q=clamp((dot(pos.xy,plane.xy)-plane.z)/halfWidth,-1.,1.);
    vec3 middle=vec3(1.,.88,.67);
    tint=mix(middle,q<0.?vec3(.39,.64,.75):vec3(1.,.42,.15),abs(q));
  }
  gl_PointSize=size;
}`;
const dot=`#version 300 es
precision highp float;
in vec3 tint;
out vec4 color;
void main(){
  vec2 uv=2.*gl_PointCoord-1.;
  if(dot(uv,uv)>1.)discard;
  color=vec4(tint,1.);
}`;
const screen=`#version 300 es
void main(){
  vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  gl_Position=vec4(p*2.-1.,0.,1.);
}`;
const shade=`#version 300 es
precision highp float;
precision highp sampler2D;
uniform sampler2D base,depth;
uniform float gain;
uniform int stepSize;
out vec4 color;
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy),last=textureSize(base,0)-1;
  vec4 raw=texelFetch(base,p,0);
  if(raw.a==0.)discard;
  float z=texelFetch(depth,p,0).r;
  const ivec2 offsets[8]=ivec2[8](ivec2(1,0),ivec2(-1,0),ivec2(0,1),ivec2(0,-1),
    ivec2(-1,-1),ivec2(1,1),ivec2(1,-1),ivec2(-1,1));
  float occlusion=0.;
  for(int j=0;j<8;j++){
    ivec2 q=clamp(p+offsets[j]*stepSize,ivec2(0),last);
    occlusion+=clamp((z-texelFetch(depth,q,0).r)*gain,0.,1.);
  }
  color=vec4(raw.rgb*(.25+.83*exp(-.245*occlusion)),1.);
}`;

const ramp=[[39,102,143],[70,152,179],[140,201,208],[215,215,190],[255,184,111],[255,239,207]];
export function cloudColours(cloud,mode){
  const {count,lo,hi,points,colors,colorShift,top}=cloud;
  const rgba=new Uint8ClampedArray(count*4);
  const range=Math.max(1e-9,hi[2]-lo[2]);
  for(let i=0;i<count;i++){
    const j=i*4;
    if(mode===2&&colors){
      for(let b=0;b<3;b++)rgba[j+b]=colors[3*i+b]>>colorShift;
    }else if(mode===1){
      const v=23+232*Math.sqrt(Math.min(1,(points[j+3]&65535)/top));
      rgba[j]=rgba[j+1]=rgba[j+2]=v;
    }else{
      const t=clamp((points[j+2]-lo[2])/range,0,1)*(ramp.length-1);
      const a=Math.min(Math.floor(t),ramp.length-2);
      for(let b=0;b<3;b++)rgba[j+b]=ramp[a][b]+(ramp[a+1][b]-ramp[a][b])*(t-a);
    }
    rgba[j+3]=255;
  }
  return rgba;
}

function makeGPU(canvas,refresh){
  const gl=canvas.getContext("webgl2",{antialias:false,alpha:true,depth:false});
  if(!gl)return null;
  const draw=program(gl,points,dot),pass=program(gl,screen,shade);
  const vao=gl.createVertexArray();
  gl.bindVertexArray(vao);
  function attribute(loc,type,stride){
    const buffer=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc,3,type,type===gl.UNSIGNED_BYTE,stride,0);
    return data=>{gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW)};
  }
  const upload=attribute(0,gl.FLOAT,12),tint=attribute(1,gl.UNSIGNED_BYTE,4);
  const elements=gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,elements);
  gl.bindVertexArray(null);
  let active;
  const framebuffer=gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER,framebuffer);
  function texture(unit,attachment){
    const t=gl.createTexture();
    gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,t);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,attachment,gl.TEXTURE_2D,t,0);
  }
  texture(0,gl.COLOR_ATTACHMENT0);texture(1,gl.DEPTH_ATTACHMENT);
  gl.uniform1i(pass.loc("base"),0);gl.uniform1i(pass.loc("depth"),1);
  let w=0,h=0;
  function paint(W,H,n,P,cut,size,lit,gain,face){
    if(gl.isContextLost())return false;
    gl.bindFramebuffer(gl.FRAMEBUFFER,framebuffer);
    if(w!==W||h!==H){
      canvas.width=w=W;canvas.height=h=H;
      gl.activeTexture(gl.TEXTURE0);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
      gl.activeTexture(gl.TEXTURE1);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT24,w,h,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);
      if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error("Depth buffer unavailable.");
    }
    gl.viewport(0,0,w,h);gl.enable(gl.DEPTH_TEST);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    draw.use();gl.bindVertexArray(vao);
    for(const [axis,v] of [["rightAxis",P.u],["upAxis",P.v],["depthAxis",P.d]])gl.uniform3fv(draw.loc(axis),v);
    gl.uniform2fv(draw.loc("shift"),P.shift);
    gl.uniform3f(draw.loc("plane"),cut.nx,cut.ny,cut.offset);
    gl.uniform1f(draw.loc("halfWidth"),lit?cut.half:-1);
    gl.uniform1f(draw.loc("size"),size);
    gl.uniform1i(draw.loc("face"),+face);
    if(lit){
      if(cut.ids!==active){
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,cut.ids,gl.DYNAMIC_DRAW);active=cut.ids;
      }
      gl.drawElements(gl.POINTS,cut.count,gl.UNSIGNED_INT,0);
    }else gl.drawArrays(gl.POINTS,0,n);
    gl.bindVertexArray(null);gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.disable(gl.DEPTH_TEST);
    gl.clear(gl.COLOR_BUFFER_BIT);
    pass.use();
    gl.uniform1f(pass.loc("gain"),gain);
    gl.uniform1i(pass.loc("stepSize"),Math.max(1,Math.round(size*.78)));
    gl.drawArrays(gl.TRIANGLES,0,3);
    return true;
  }
  canvas.addEventListener("webglcontextlost",e=>{e.preventDefault();refresh(false)});
  return {upload,tint,paint,release(){active=null}};
}

// Canvas fallback keeps a depth per pixel. Nearest samples win regardless
// of input ordering. A narrow band can skip all unselected points.
function software(canvas,W,H,xyz,rgba,P,cut,size,lit,dpr,face){
  canvas.width=W;canvas.height=H;
  const c=canvas.getContext("2d"),out=c.createImageData(W,H);
  const rgb=new Uint32Array(rgba.buffer),pixels=new Uint32Array(out.data.buffer);
  const z=new Float32Array(W*H).fill(Infinity);
  const {rx,ry,rz}=P,k=P.k*dpr,half=Math.min(5,Math.floor(size/2));
  const count=lit?cut.count:xyz.length/3;
  for(let j=0;j<count;j++){
    const i=lit?cut.ids[j]:j,a=i*3,u=xyz[a],v=xyz[a+1],h=xyz[a+2];
    const x=Math.floor(P.x*dpr+(rx[0]*u+rx[1]*v)*k);
    const y=Math.floor(P.y*dpr-(ry[0]*u+ry[1]*v+ry[2]*h)*k);
    if(x<0||x>=W||y<0||y>=H)continue;
    const dz=rz[0]*u+rz[1]*v+rz[2]*h;
    const offset=(cut.xy[2*i+1]-cut.offset)/cut.half;
    const ink=!lit?rgb[i]:!face?0xff4397ff:
      offset<-.33?0xffb7ac87:offset<.33?0xfface1ff:0xff5e94e9;
    for(let row=Math.max(0,y-half);row<=Math.min(H-1,y+half);row++){
      for(let col=Math.max(0,x-half);col<=Math.min(W-1,x+half);col++){
        const q=row*W+col;
        if(dz<z[q]){z[q]=dz;pixels[q]=ink}
      }
    }
  }
  c.putImageData(out,0,0);return canvas;
}

export class SpatialPoints{
  constructor(refresh,forceSoftware=false){
    this.refresh=refresh;this.software=forceSoftware;
    this.canvas=document.createElement("canvas");
    this.canvas.onwebglcontextrestored=()=>{this.init();refresh()};
  }
  init(){
    try{
      this.gpu=makeGPU(this.canvas,()=>{this.gpu=null;this.refresh()});
      if(this.xyz){
        this.gpu?.upload(this.xyz);
        if(this.rgba)this.gpu?.tint(this.rgba);
      }
    }catch{this.gpu=null}
  }
  install(source){
    this.source=source;this.mode=null;this.rgba=null;this.gpu?.release();
    if(!source){
      this.xyz=null;
      if(this.gpu){
        this.gpu.upload(new Float32Array(0));this.gpu.tint(new Uint8Array(0));
      }
      if(this.buffer)this.buffer.width=0;
      return;
    }
    const {cloud,center}=source;
    this.xyz=new Float32Array(cloud.count*3);
    for(let i=0;i<cloud.count;i++)for(let j=0;j<3;j++){
      this.xyz[3*i+j]=cloud.points[4*i+j]-center[j];
    }
    if(this.gpu)this.gpu.upload(this.xyz);
    else if(!this.software)this.init();
  }
  draw(c,f,cut,lit){
    const {w,h,P,pose}=f,{cloud,span}=this.source;
    const d=c.getTransform().a,W=Math.round(w*d),H=Math.round(h*d);
    if(W<1||H<1)return;
    if(pose.mode!==this.mode){
      this.mode=pose.mode;
      this.rgba=cloudColours(cloud,this.mode);
      this.gpu?.tint(this.rgba);
    }
    const face=!!pose.face;
    const size=face?clamp((lit?1.94:1.18)*d,1.2,6):clamp((lit?2.3:1.62)*Math.pow(pose.zoom,.55)*d,1.4,13);
    if(this.gpu){
      const gain=Math.hypot(...span)*P.k*d/size;
      try{
        if(this.gpu.paint(W,H,cloud.count,P,cut,size,lit,gain,face)){
          c.drawImage(this.canvas,0,0,w,h);return;
        }
      }catch{this.gpu=null}
    }
    this.buffer??=document.createElement("canvas");
    c.drawImage(software(this.buffer,W,H,this.xyz,this.rgba,P,cut,size,lit,d,face),0,0,w,h);
  }
}
