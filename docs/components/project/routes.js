// A geographic route is a set of independent lines. Never join tracks,
// infer a time between coordinates or interpret a missing height as zero.
import {check} from "./model.js";
import {lower} from "../scan/view.js";

export const routeBytes=16*1024*1024;
const maxLines=256,maxVertices=150000,maxSamples=200000;
const nameOf=text=>typeof text==="string"?text.replace(/[\0-\x1f\x7f]/g," ").trim().slice(0,96):"";
const geoError="Choose WGS 84 LineStrings in longitude, latitude order.";
const wrap=degrees=>degrees>180?degrees-360:degrees< -180?degrees+360:degrees;

function geojson(raw,add){
  let root;
  try{root=JSON.parse(raw)}catch{throw Error("Invalid GeoJSON.")}
  let seen=0;
  function read(g,depth=0,properties){
    check(g&&depth<=8&&!g.crs&&++seen<=50000,geoError);
    switch(g.type){
      case "FeatureCollection":case "GeometryCollection":{
        const list=g.type==="FeatureCollection"?g.features:g.geometries;
        check(Array.isArray(list)&&list.length<=25000,geoError);
        for(const item of list)read(item,depth+1,properties);
        break;
      }
      case "Feature":if(g.geometry)read(g.geometry,depth+1,g.properties);break;
      case "LineString":case "MultiLineString":{
        const list=g.type==="LineString"?[g.coordinates]:g.coordinates;
        check(Array.isArray(list),geoError);
        const label=[properties?.name,properties?.trail_name,properties?.TRAIL_NAME,
          properties?.TrailName,properties?.RouteName,properties?.ref].map(nameOf).find(Boolean);
        for(const coords of list)add(coords,label);
        break;
      }
      case "Point":case "Polygon":case "MultiPoint":case "MultiPolygon":break;
      default:throw Error(geoError);
    }
  }
  read(root);
}
function gpx(raw,add){
  check(!/<!DOCTYPE|<!ENTITY/i.test(raw),"GPX with a document type or entities is unsupported.");
  const doc=new DOMParser().parseFromString(raw,"application/xml");
  const root=doc.documentElement,ns=root?.namespaceURI;
  check(root?.localName==="gpx"&&!doc.getElementsByTagName("parsererror").length,"Invalid GPX document.");
  const children=(node,type)=>Array.from(node.children).filter(n=>n.localName===type&&n.namespaceURI===ns);
  const value=(node,name)=>children(node,name)[0]?.textContent.trim();
  const decimal=s=>s&&/^[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)$/.test(s)?Number(s):NaN;
  function read(group,tag,label){
    const list=children(group,tag);
    if(list.length<2)return;
    add(list.map(p=>{
      const result=[decimal(p.getAttribute("lon")?.trim()),decimal(p.getAttribute("lat")?.trim())];
      const height=value(p,"ele");
      if(height!==undefined)result.push(decimal(height));
      return result;
    }),label);
  }
  for(const group of children(root,"trk")){
    for(const seg of children(group,"trkseg"))read(seg,"trkpt",value(group,"name"));
  }
  for(const group of children(root,"rte"))read(group,"rtept",value(group,"name"));
}

export function readRoutes(raw,isGPX,kernel){
  check(raw.length<=routeBytes,"Choose a track file up to 16 MiB.");
  const lines=[];
  let count=0,total=0;
  function add(coords,name){
    check(Array.isArray(coords)&&coords.length>=2,geoError);
    count+=coords.length;
    check(lines.length<maxLines&&count<=maxVertices,"Choose up to 256 sections and 150,000 vertices.");
    const xy=new Float64Array(coords.length*2),height=new Float64Array(coords.length).fill(NaN);
    for(const [i,p] of coords.entries()){
      check(Array.isArray(p)&&p.length>=2&&Number.isFinite(p[0])&&Number.isFinite(p[1])&&
        Math.abs(p[0])<=180&&Math.abs(p[1])<=85.05112877,geoError);
      xy[2*i]=p[0];xy[2*i+1]=p[1];
      if(p.length>2&&p[2]!=null){
        check(Number.isFinite(p[2])&&Math.abs(p[2])<=1e6,"Invalid track height.");
        height[i]=p[2];
      }
    }
    const station=kernel.metres(xy);
    total+=station.at(-1);
    check(total<=5000000,"Select an area with at most 5,000 km of routes.");
    lines.push({xy,height,station,length:station.at(-1),name:nameOf(name)||"Section "+(lines.length+1)});
  }
  (isGPX?gpx:geojson)(raw,add);
  check(lines.length,"Choose a GPX route, track or GeoJSON with line features.");
  const names=new Map();
  for(const l of lines)names.set(l.name,1+(names.get(l.name)||0));
  const indices=new Map();
  for(const l of lines)if(names.get(l.name)>1){
    const i=1+(indices.get(l.name)||0);
    indices.set(l.name,i);l.name+=" · "+i;
  }
  return {lines,count,total};
}

const lerp=(a,b,f)=>a+(b-a)*f;
function between(line,j,t){
  const x=line.xy[2*j],y=line.xy[2*j+1],k=j+1;
  const lon=wrap(x+t*wrap(line.xy[2*k]-x)),lat=lerp(y,line.xy[2*k+1],t);
  const z=t===0?line.height[j]:t===1?line.height[k]:lerp(line.height[j],line.height[k],t);
  return [lon,lat,Number.isFinite(z)?z:null];
}

export function atDistance(line,metres){
  const s=line.station;
  if(metres<=0)return between(line,0,0);
  if(metres>=line.length)return between(line,s.length-2,1);
  const j=lower(s,metres);
  return between(line,j-1,(metres-s[j-1])/(s[j]-s[j-1]));
}

// Resample only for a terrain trace. Preserve every original vertex and
// sample elevation at its own position in the registered source raster.
export function terrainProfiles(routes,cell,sample){
  const interval=Math.max(cell,routes.total/(maxSamples-routes.count));
  let valid=0;
  const lines=routes.lines.map(line=>{
    const n=line.station.length;
    const dist=[],xy=[],z=[];
    function push(point,d){
      const [lon,lat]=point;
      const height=sample(lon,lat);
      if(Number.isFinite(height))valid++;
      dist.push(d);xy.push(lon,lat);z.push(Number.isFinite(height)?height:NaN);
    }
    for(let j=0;j<n-1;j++){
      const delta=line.station[j+1]-line.station[j];
      const count=Math.max(1,Math.ceil(delta/interval));
      for(let k=0;k<count;k++)push(between(line,j,k/count),line.station[j]+delta*k/count);
    }
    push(between(line,n-2,1),line.length);
    return {...line,xy:new Float64Array(xy),height:new Float64Array(z),station:new Float64Array(dist)};
  });
  check(valid,"No terrain overlaps these lines. Check the reference systems or open the routes alone.");
  return lines;
}
