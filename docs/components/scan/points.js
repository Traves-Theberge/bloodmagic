// Each vertex carries its own observation time and radiometry. The time
// cursor and camera are uniforms, so a frame never uploads the cloud again.
const vertex=`#version 300 es
precision highp float;
precision highp int;
layout(location=0) in vec4 pos;
layout(location=1) in vec4 detail;
uniform vec3 rightAxis,upAxis,depthAxis;
uniform vec2 shift;
uniform float size,stamp;
uniform int mode,layer;
uniform bool context;
out vec4 tint;
void main(){
  vec3 p=pos.xyz;
  gl_Position=vec4(dot(p,rightAxis)+shift.x,dot(p,upAxis)+shift.y,dot(p,depthAxis),1.);
  float age=stamp-pos.w;
  float reflectance=detail.x;
  float high=detail.y;
  bool other=pos.w<0.;
  float dark=clamp(.18+reflectance*.42+high*.22+detail.w*.18,.0,1.);
  vec3 base=mix(vec3(.12,.25,.35),vec3(.72,.91,1.),high)*dark;
  if(mode==1) base=mix(vec3(.07,.08,.12),vec3(1.),reflectance*reflectance);
  if(mode==2) base=mix(vec3(.18,.64,.78),vec3(1.,.61,.23),smoothstep(-22.,22.,detail.z))*dark;
  float wake=other||age<0.?0.:exp(-age*2.6);
  if(other||age<0.)base*=other?.28:.49;
  if(!context && (other || age<0.))gl_Position.x=3.;
  vec3 fire=mix(vec3(1.,.25,.036),vec3(1.,.92,.65),pow(wake,3.));
  tint=vec4(mix(base,fire,sqrt(wake)),1.);
  gl_PointSize=size*(.73+reflectance*.39+wake*.44);
  if(layer==1){
    gl_PointSize=size*(3.+4.*wake);
    tint=vec4(vec3(1.,.225,.045),wake*.12);
  }
}`;
const fragment=`#version 300 es
precision highp float;
precision highp int;
in vec4 tint;
uniform int layer;
out vec4 color;
void main(){
  vec2 a=gl_PointCoord*2.-1.;
  float d=dot(a,a);
  if(d>1.)discard;
  color=vec4(tint.rgb,layer==0?1.:tint.a*(1.-d)*(1.-d));
}`;

function program(gl) {
  const p=gl.createProgram();
  function stage(type,text){
    const s=gl.createShader(type);
    gl.shaderSource(s,text);gl.compileShader(s);
    if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
    gl.attachShader(p,s);gl.deleteShader(s);
  }
  stage(gl.VERTEX_SHADER,vertex);stage(gl.FRAGMENT_SHADER,fragment);
  gl.linkProgram(p);
  if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
  return p;
}

export function pointGPU(canvas){
  const gl=canvas.getContext("webgl2",{alpha:true,antialias:false,premultipliedAlpha:false,preserveDrawingBuffer:true});
  if(!gl)return null;
  const p=program(gl),buffer=gl.createBuffer();
  const at=Object.fromEntries(["rightAxis","upAxis","depthAxis","shift","size","stamp","mode","layer","context"]
    .map(k=>[k,gl.getUniformLocation(p,k)]));
  gl.useProgram(p);
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  for(let j=0;j<2;j++){
    gl.enableVertexAttribArray(j);gl.vertexAttribPointer(j,4,gl.FLOAT,false,32,16*j);
  }
  function upload(data){
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
  }
  // An optional vertex offset lets a compositing host draw a single
  // strip, its context, or the most recent interval from the same upload.
  function draw(n,view,t,mode,context,start,end,size,offset=0){
    gl.viewport(0,0,canvas.width,canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.uniform3fv(at.rightAxis,view.u);
    gl.uniform3fv(at.upAxis,view.v);
    gl.uniform3fv(at.depthAxis,view.d);
    gl.uniform2fv(at.shift,view.shift);
    gl.uniform1f(at.stamp,t);gl.uniform1f(at.size,size);
    gl.uniform1i(at.mode,mode);gl.uniform1i(at.context,context);
    gl.uniform1i(at.layer,0);gl.enable(gl.DEPTH_TEST);
    gl.drawArrays(gl.POINTS,offset,n);
    if(end>start){
      gl.uniform1i(at.layer,1);
      gl.depthMask(false);gl.depthFunc(gl.LEQUAL);
      gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE,gl.ONE,gl.ONE);
      gl.drawArrays(gl.POINTS,start,end-start);
      gl.disable(gl.BLEND);gl.depthMask(true);gl.depthFunc(gl.LESS);
    }
  }
  return {upload,draw,dispose(){gl.deleteBuffer(buffer);gl.deleteProgram(p);}};
}
