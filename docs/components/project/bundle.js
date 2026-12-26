import {crc32} from "../checksum.js";

// A deliberately small ZIP profile. Stored members only, fixed timestamps,
// ASCII paths, no transformations, descriptors, comments, ZIP64 or extras.
// Bound work by the actual input length and never extract paths to disk.
const utf8=new TextEncoder(),decode=new TextDecoder("utf-8",{fatal:true});
const nameOK=name=>typeof name==="string"&&name.length<=96&&
  /^(?:manifest\.json|notes\.csv|README\.txt|data\/[a-z0-9_-]+\.[a-z0-9.]+|review\/[0-9]+\.png)$/.test(name)&&!name.includes("..");
const ensure=(condition,message="Damaged or unsupported workspace archive.")=>{if(!condition)throw Error(message)};
const bytes=blob=>blob.arrayBuffer().then(b=>new Uint8Array(b));
const short=(v,i,n)=>v.setUint16(i,n,true),long=(v,i,n)=>v.setUint32(i,n,true);
const u16=(v,i)=>v.getUint16(i,true),u32=(v,i)=>v.getUint32(i,true);
const maxBytes=512*1024*1024,maxItem=160*1024*1024,maxItems=192;
const tooLarge="Archive exceeds 512 MiB or a single item exceeds 160 MiB. Exclude large sources or choose a smaller output.";

export async function bundle(members){
  const parts=[],entries=[],names=new Set();
  let offset=0,centralSize=0;
  for await(const [name,blob] of members){
    ensure(nameOK(name)&&!names.has(name)&&blob instanceof Blob,"Unexpected or duplicate workspace entry.");
    names.add(name);
    ensure(names.size<=maxItems&&offset+blob.size<maxBytes&&blob.size<=maxItem,tooLarge);
    const path=utf8.encode(name),sum=crc32(await bytes(blob));
    const row=new DataView(new ArrayBuffer(30)),entry=new DataView(new ArrayBuffer(46));
    long(row,0,0x04034b50);short(row,4,20);short(row,12,33);
    long(row,14,sum);long(row,18,blob.size);long(row,22,blob.size);short(row,26,path.length);
    long(entry,0,0x02014b50);short(entry,4,20);
    new Uint8Array(entry.buffer,6,26).set(new Uint8Array(row.buffer,4));
    long(entry,42,offset);
    parts.push(row,path,blob);entries.push(entry,path);
    offset+=row.byteLength+path.length+blob.size;
    centralSize+=entry.byteLength+path.length;
  }
  ensure(names.has("manifest.json"),"Missing project manifest.");
  ensure(offset+centralSize+22<=maxBytes,tooLarge);
  const end=new DataView(new ArrayBuffer(22));
  long(end,0,0x06054b50);short(end,8,names.size);short(end,10,names.size);
  long(end,12,centralSize);long(end,16,offset);
  return new Blob([...parts,...entries,end],{type:"application/zip"});
}

export async function unbundle(file,signal){
  ensure(file.size<=maxBytes&&file.size>=22,"Use a workspace ZIP of at most 512 MiB.");
  const last=file.size-22,end=new DataView(await file.slice(last).arrayBuffer());
  const first=u32(end,16),size=u32(end,12),n=u16(end,10);
  ensure(u32(end,0)===0x06054b50&&u32(end,4)===0&&u16(end,20)===0&&u16(end,8)===n);
  ensure(n>0&&n<=maxItems&&size<=n*142&&first+size===last);
  const directory=new DataView(await file.slice(first,last).arrayBuffer());
  const files=new Map();
  let cursor=0,pos=0;
  for(let i=0;i<n;i++){
    signal?.throwIfAborted();
    ensure(cursor+46<=size);
    const at=cursor;
    const len=u16(directory,at+28),stored=u32(directory,at+20),sum=u32(directory,at+16);
    ensure(u32(directory,at)===0x02014b50&&u32(directory,at+8)===0&&u32(directory,at+24)===stored);
    ensure(stored<=maxItem&&len<=96&&u32(directory,at+30)===0&&u16(directory,at+34)===0&&u32(directory,at+42)===pos);
    cursor+=46+len;
    ensure(cursor<=size&&pos+30+len+stored<=first);
    const name=decode.decode(new Uint8Array(directory.buffer,at+46,len));
    ensure(nameOK(name)&&!files.has(name)&&utf8.encode(name).length===len);
    const header=new DataView(await file.slice(pos,pos+30+len).arrayBuffer());
    ensure(u32(header,0)===0x04034b50&&u16(header,28)===0);
    for(let j=0;j<26;j++)ensure(header.getUint8(j+4)===directory.getUint8(at+j+6));
    ensure(name===decode.decode(new Uint8Array(header.buffer,30)));
    pos+=30+len;
    const blob=file.slice(pos,pos+stored);
    ensure(crc32(await bytes(blob))===sum,"A workspace entry failed its checksum.");
    files.set(name,blob);pos+=stored;
  }
  ensure(cursor===size&&pos===first&&files.has("manifest.json"),"Incomplete workspace archive.");
  return files;
}
