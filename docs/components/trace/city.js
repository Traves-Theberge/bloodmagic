// Decimetres on disk, metres everywhere else. One indexed roof per solid,
// rings in exterior/hole order. Only the city example requires this format.
export function readBlocks(buffer){
  const d=new DataView(buffer);
  if(d.byteLength<8||d.byteLength>8*1024*1024||d.getUint32(0)!==0x424d3031)
    throw Error("Expected a BM01 building file.");
  let pos=8;
  const count=d.getUint32(4,true),blocks=[];
  function word(signed=false){
    if(pos+2>d.byteLength)throw Error("Incomplete building geometry.");
    const value=signed?d.getInt16(pos,true):d.getUint16(pos,true);
    pos+=2;
    return value;
  }
  let vertices=0,triangles=0;
  for(let i=0;i<count;i++){
    const n=word(),m=word(),height=word()/10,r=word();
    if(n<3||m<1||m>n*3||!height||!r||r>n/3||n>8192||count>80000)
      throw Error("Invalid building counts.");
    const rings=[];
    let end=0;
    for(let j=0;j<r;j++){
      const size=word();
      if(size<3)throw Error("Open building ring.");
      rings.push(end+=size);
    }
    if(end!==n)throw Error("Invalid building contour.");
    const xy=new Float32Array(2*n),roof=new Uint16Array(3*m);
    let x=0,y=0;
    for(let j=0;j<n;j++){
      x+=xy[j*2]=word(true)/10;
      y+=xy[j*2+1]=word(true)/10;
    }
    for(let j=0;j<3*m;j++){
      if((roof[j]=word())>=n)throw Error("Invalid roof index.");
    }
    vertices+=n;triangles+=m;
    blocks.push({height,rings,xy,roof,x:x/n,y:y/n});
  }
  if(pos!==d.byteLength||vertices>450000)throw Error("Invalid building file length.");
  return {blocks,vertices,triangles};
}

// Axis-aligned equipment envelopes in a local engineering grid. Positive
// Y faces up in plan view. No implicit interpretation of GPS coordinates.
export function fixtures(input){
  if(input?.fixtures===undefined)return null;
  if(input.coordinates!=="metres"||!Array.isArray(input.fixtures)||input.fixtures.length>32000)
    throw Error("Use at most 32,000 fixtures in local metres.");
  if(input.fixtures.length===0)return null;
  let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity,h=0;
  const blocks=input.fixtures.map((box,i)=>{
    if(!Array.isArray(box)||box.length!==5||!box.every(Number.isFinite)||
       box.slice(0,2).some(n=>Math.abs(n)>100000)||box.slice(2).some(n=>n<.02||n>10000))
      throw Error("Fixture "+(i+1)+" needs x, y, width, depth and height in metres.");
    const [x,y,w,d,height]=box;
    l=Math.min(l,x);r=Math.max(r,x+w);t=Math.min(t,y);b=Math.max(b,y+d);h=Math.max(h,height);
    const xy=[x,y,x+w,y,x+w,y+d,x,y+d];
    return {xy,x:x+w/2,y:y+d/2,height,roof:[0,1,2,0,2,3],rings:[4]};
  });
  const unit=Math.max(r-l,b-t,h,1);
  return {blocks,vertices:4*blocks.length,triangles:2*blocks.length,local:true,bounds:[l,t,r,b,h],
    origin:[(l+r)/2,(b+t)/2,1/(unit*2),1]};
}

// Geometry shared by the solid, rim and transparent line passes. Façade
// coordinates are for procedural hatching, never measurements of windows.
function mesh({vertices,triangles,blocks}){
  const v=new Float32Array(5*8*vertices);
  const faces=new Uint32Array(6*vertices+3*triangles);
  const lines=new Uint32Array(4*vertices);
  let p=0,t=0,l=0;
  function put(x,y,z,nx,ny,height,u,seed){
    v[p++]=x;v[p++]=y;v[p++]=z;v[p++]=nx;
    v[p++]=ny;v[p++]=height;v[p++]=u;v[p++]=seed;
  }
  for(const {height:h,xy,roof,rings} of blocks){
    const s=p/8;
    const seed=(s*17%421)*.01;
    for(let j=0;j<xy.length;j+=2)put(xy[j],xy[j+1],h,0,0,h,0,seed);
    for(const k of roof)faces[t++]=s+k;
    let start=0;
    for(const end of rings){
      for(let i=start;i<end;i++){
        const j=i+1===end?start:i+1;
        const x=xy[2*i],y=xy[2*i+1],a=xy[2*j],b=xy[2*j+1];
        const len=Math.hypot(a-x,b-y)||1,nx=(b-y)/len,ny=(x-a)/len;
        const f=p/8;
        put(x,y,0,nx,ny,h,0,seed);put(a,b,0,nx,ny,h,len,seed);
        put(x,y,h,nx,ny,h,0,seed);put(a,b,h,nx,ny,h,len,seed);
        faces[t++]=f;faces[t++]=f+1;faces[t++]=f+3;
        faces[t++]=f+3;faces[t++]=f+2;faces[t++]=f;
        lines[l++]=f+2;lines[l++]=f+3;
        lines[l++]=f;lines[l++]=f+2;
      }
      start=end;
    }
  }
  return {v,faces,lines};
}

const vertex=`#version 300 es
layout(location=0) in vec3 position;
layout(location=1) in vec2 normal;
layout(location=2) in vec3 detail;
uniform vec4 camera;
uniform vec4 viewport;
uniform vec2 treatment;
uniform vec4 model;
out vec4 world;
out vec4 hatch;
out float dist;
void main(){
  vec2 p=position.xy;
  float z=position.z*treatment.y;
  float east=p.x*camera.x-p.y*camera.y;
  float north=p.x*camera.y+p.y*camera.x;
  float screen=north*camera.z+(z+treatment.x)*camera.w;
  float origin=model.x*camera.y+model.y*camera.x;
  dist=((north-origin)*camera.w-z*camera.z)*model.z;
  gl_Position=vec4(east*viewport.x+viewport.z,screen*viewport.y+viewport.w,dist,1.);
  world=vec4(position.xy,position.z,detail.x);
  hatch=vec4(normal,detail.yz);
}`;

const fragment=`#version 300 es
precision highp float;
in vec4 world;
in vec4 hatch;
in float dist;
uniform int pass;
uniform float wire;
uniform vec4 model;
out vec4 color;
float hash(vec2 p){
  vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
void main(){
  float y=clamp(world.z/world.w,0.,1.);
  float height=model.w>0.?smoothstep(1.,7.,world.w):smoothstep(8.,227.,world.w);
  float r=length(world.xy*vec2(.00055,.00056));
  float vignette=model.w>0.?1.:1.-smoothstep(.58,1.13,r);
  float depth=clamp(.91-dist*1.1875,.41,1.);
  float fade=depth*vignette;
  vec3 black=vec3(.025,.035,.044);
  vec3 silver=vec3(.65,.80,.86);
  float lit=dot(hatch.xy,vec2(-.8,-.6))*.5+.5;
  if(pass>0){
    float a=pass==1?.018+.019*y:.098+.24*y+.17*height;
    color=vec4(mix(silver,vec3(1.,.88,.69),.49*height*lit),a*fade*wire);
    return;
  }
  float floorLevel=world.z/(model.w>0.?1.:3.85);
  vec2 g=vec2(hatch.z/(model.w>0.?.74:2.7),floorLevel);
  float brightness=.025+lit*(.03+.1*y)+.03*y;
  float warm=0.;
  if(dot(hatch.xy,hatch.xy)<.01){
    brightness=.115+.078*fract(hatch.w*13.)+.072*height;
    vec2 p=world.xy*.28;
    brightness+=.024*step(.55,hash(floor(p)));
    if(model.w>0.){
      vec2 q=abs(fract(world.xy)-.5);
      brightness+=.043*step(.448,max(q.x,q.y));
    }
  }else{
    vec2 windowCell=floor(g)+hatch.ww*147.;
    float pick=hash(windowCell);
    vec2 q=abs(fract(g)-.5);
    float pane=(1.-smoothstep(.24,.41,q.x))*(1.-smoothstep(.235,.34,q.y));
    float visible=1.-smoothstep(.6,2.,max(fwidth(g.x),fwidth(g.y)));
    float stripe=hash(vec2(floor(g.y),hatch.w));
    float lights=step(.74,pick)*step(.52,stripe)*(1.-model.w);
    brightness+=visible*(.039*pane+.049*step(.47,q.y)+lights*pane*.43);
    warm=step(.89,pick)*step(.49,stripe)*visible*pane*(1.-model.w);
  }
  vec3 glass=mix(black,silver,brightness);
  glass+=warm*vec3(.7,.32,.1);
  color=vec4(mix(black,glass,fade),1.);
}`;

function geometry(gl,source){
  const program=gl.createProgram();
  for(const [kind,text] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
    const sh=gl.createShader(kind);
    gl.shaderSource(sh,text);gl.compileShader(sh);
    if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));
    gl.attachShader(program,sh);gl.deleteShader(sh);
  }
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  const uniform=k=>gl.getUniformLocation(program,k);
  const {v,faces,lines}=mesh(source);
  function buffer(type,values){
    const b=gl.createBuffer();
    gl.bindBuffer(type,b);gl.bufferData(type,values,gl.STATIC_DRAW);
    return b;
  }
  const buf=buffer(gl.ARRAY_BUFFER,v);
  const solid=buffer(gl.ELEMENT_ARRAY_BUFFER,faces),wire=buffer(gl.ELEMENT_ARRAY_BUFFER,lines);
  for(const [index,n,offset] of [[0,3,0],[1,2,12],[2,3,20]]){
    gl.enableVertexAttribArray(index);
    gl.vertexAttribPointer(index,n,gl.FLOAT,false,32,offset);
  }
  const cam=uniform("camera"),view=uniform("viewport"),treat=uniform("treatment");
  const model=uniform("model");
  const pass=uniform("pass"),alpha=uniform("wire");
  return {
    draw(f){
      gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
      gl.clearColor(.025,.035,.044,1);
      gl.depthMask(true);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.useProgram(program);
      gl.uniform4f(model,...(source.origin||[0,0,.00016,0]));
      gl.uniform4f(cam,f.u,f.v,f.s,f.c);
      gl.uniform4f(view,2*f.scale/f.w,2*f.scale/f.h,2*f.cx/f.w-1,1-2*f.cy/f.h);
      gl.uniform2f(treat,f.lift,f.height);
      // At low elevation, dozens of back edges can share a single pixel.
      const density=Math.min(1,.42+f.scale*(.64+f.s*1.24));
      gl.uniform1f(alpha,f.wire*density);
      gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
      gl.disable(gl.BLEND);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,solid);
      gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(1,1);
      gl.uniform1i(pass,0);gl.drawElements(gl.TRIANGLES,faces.length,gl.UNSIGNED_INT,0);
      gl.disable(gl.POLYGON_OFFSET_FILL);
      if(!f.wire)return;
      gl.depthMask(false);gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA,gl.ONE);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,wire);
      gl.depthFunc(gl.GREATER);
      gl.uniform1i(pass,1);gl.drawElements(gl.LINES,lines.length,gl.UNSIGNED_INT,0);
      gl.depthFunc(gl.LEQUAL);
      gl.uniform1i(pass,2);gl.drawElements(gl.LINES,lines.length,gl.UNSIGNED_INT,0);
    },
    close(){
      for(const b of [buf,solid,wire])gl.deleteBuffer(b);
      gl.deleteProgram(program);
    }
  };
}

export function cityLayer(canvas,source,{software=false}={}){
  const bounds=source.bounds;
  const gl=software?null:canvas.getContext("webgl2",{alpha:false,antialias:true,preserveDrawingBuffer:true});
  if(gl){
    const output=geometry(gl,source);
    return {canvas,bounds,draw:output.draw,gpu:true,close(){
      output.close();
      if(!gl.isContextLost())gl.getExtension("WEBGL_lose_context")?.loseContext();
    }};
  }
  const ctx=canvas.getContext("2d");
  return {canvas,bounds,gpu:false,close(){},draw(f){
    const px=canvas.width/f.w;
    ctx.setTransform(px,0,0,px,0,0);
    ctx.fillStyle="#070a0d";ctx.fillRect(0,0,f.w,f.h);
    ctx.strokeStyle="#8597a5";ctx.lineWidth=.72;
    for(const block of source.blocks){
      const {xy,rings,height,x,y}=block;
      const opacity=source.local?1:Math.min(1,Math.max(0,(2000-Math.hypot(x,y))/760));
      if(!opacity)continue;
      const z=f.lift+height*f.height;
      let i=0;
      ctx.beginPath();
      for(const end of rings){
        const a=i;
        for(;i<end;i++){
          const u=xy[i*2],v=xy[i*2+1];
          const sx=f.cx+(f.u*u-f.v*v)*f.scale;
          const sy=f.cy-((f.v*u+f.u*v)*f.s+z*f.c)*f.scale;
          if(i===a)ctx.moveTo(sx,sy);
          else ctx.lineTo(sx,sy);
        }
        ctx.closePath();
      }
      ctx.globalAlpha=.27*opacity;ctx.fillStyle="#2b3942";ctx.fill();
      ctx.globalAlpha=Math.min(1,.42*opacity*f.wire);ctx.stroke();
      if(f.height&&(height>18||source.local)){
        ctx.beginPath();
        for(let j=0;j<xy.length;j+=2){
          const u=xy[j],v=xy[j+1];
          const sx=f.cx+(f.u*u-f.v*v)*f.scale;
          const sy=f.cy-((f.v*u+f.u*v)*f.s+z*f.c)*f.scale;
          ctx.moveTo(sx,sy);ctx.lineTo(sx,sy+height*f.c*f.height*f.scale);
        }
        ctx.globalAlpha=.125*opacity*f.wire;ctx.stroke();
      }
    }
    ctx.globalAlpha=1;
  }};
}
