import {mono,number} from "./atlas.js";
import {colors,paintTile,labelMap} from "./basemap.js";
import {spacing,WORLD} from "./survey.js";

export function distance(v){
  return v>=1000?number(v/1000,v>=100000?1:2)+" km":number(v,v<10?1:0)+" m";
}
function grid(c,cam,w,h){
  const step=2**Math.round(Math.log2(120/cam.scale));
  const [l,t]=cam.position(0,0),s=cam.scale*step;
  c.fillStyle="#101417";c.fillRect(0,0,w,h);
  c.lineWidth=1;c.strokeStyle="#23292d";c.beginPath();
  for(let x=(Math.ceil(l/step)*step-l)*cam.scale;x<w;x+=s){c.moveTo(x,0);c.lineTo(x,h);}
  for(let y=(Math.ceil(t/step)*step-t)*cam.scale;y<h;y+=s){c.moveTo(0,y);c.lineTo(w,y);}
  c.stroke();
  c.fillStyle="#77848c";c.font="10px "+mono;
  const dec=Math.max(0,Math.floor(cam.zoom/3));
  for(let x=(Math.ceil(l/step)*step-l)*cam.scale;x<w;x+=s)c.fillText(cam.coordinate(x,0)[0].toFixed(dec)+"°",x+5,h-53);
  for(let y=(Math.ceil(t/step)*step-t)*cam.scale;y<h;y+=s)c.fillText(cam.coordinate(0,y)[1].toFixed(dec)+"°",7,y-5);
}

export function drawBase(c,w,h,cam,tiles,pool,view){
  const tags=[],ink=colors(view.theme);
  grid(c,cam,w,h);
  for(const t of tiles){
    const row=pool.cache.get(t.key);
    const {x,y,size}=cam.rect(t);
    if(!row||row.missing||row.error){
      if(row?.error||row?.missing){
        c.fillStyle=row.error?"#ff9b78":"#94a0ac";c.font="11px "+mono;
        c.textAlign="center";c.fillText(row.error?"READ FAILED":"NO TILE",x+size/2,y+size/2+24);
        c.textAlign="left";
      }
      continue;
    }
    if(row.bitmap){
      c.imageSmoothingEnabled=view.zoom<cam.z+1;
      c.drawImage(row.bitmap,x,y,size+.35,size+.35);
    }else{
      c.fillStyle=view.ocean?ink.water:ink.land;
      c.fillRect(Math.floor(x),Math.floor(y),Math.ceil(x+size)-Math.floor(x),Math.ceil(y+size)-Math.floor(y));
      paintTile(c,{...cam.rect(t),content:row.content},view,tags);
    }
  }
  labelMap(c,tags,view,w,h,view.obstacles||[]);
}

export function scaleBar(c,cam,w,h,mpp=spacing(cam.y,{left:0,top:WORLD/2,step:WORLD})[0]/cam.scale){
  const goal=mpp*Math.min(145,w*.24),unit=10**Math.floor(Math.log10(goal));
  const metres=(goal/unit>=5?5:goal/unit>=2?2:1)*unit,len=metres/mpp;
  c.save();
  c.translate(12,h-38);
  c.fillStyle="#090e12dc";c.fillRect(0,0,len+16,27);
  c.fillStyle="#eef3f2";c.font="10px "+mono;c.textAlign="left";
  c.fillText(metres<1?number(metres*100,1)+" cm":distance(metres),8,13);
  c.lineWidth=1.5;c.strokeStyle="#e6eeef";c.beginPath();
  c.moveTo(8,17);c.lineTo(8,21);c.lineTo(8+len,21);c.lineTo(8+len,17);
  c.moveTo(8+len/2,18);c.lineTo(8+len/2,21);c.stroke();c.restore();
}
