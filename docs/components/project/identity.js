// Use standard Web Crypto hashes for file identity. A large source is
// compared in fixed-size chunks, avoiding one allocation the size of a LAS.
export const chunkBytes=8*1024*1024;
export const maxSource=2*1024*1024*1024;
export const maxEmbedded=160*1024*1024;
export const limitLocal=384*1024*1024;
const lower=Array.from({length:256},(_,b)=>b.toString(16).padStart(2,"0"));
export async function identity(file,signal,progress){
  if(!globalThis.crypto?.subtle)throw Error("Verifying local files requires HTTPS or localhost.");
  if(!file.size||file.size>maxSource)throw Error("Choose a non-empty file of at most 2 GiB.");
  const parts=[];
  for(let offset=0;offset<file.size;offset+=chunkBytes){
    signal?.throwIfAborted();
    const data=await file.slice(offset,offset+chunkBytes).arrayBuffer();
    const hash=await globalThis.crypto.subtle.digest("SHA-256",data);
    parts.push(Array.from(new Uint8Array(hash),b=>lower[b]).join(""));
    progress?.(Math.min(file.size,offset+chunkBytes)/file.size);
  }
  signal?.throwIfAborted();return {bytes:file.size,sha256:parts};
}

export async function matchSource(source,file,signal,progress){
  const mismatch="Different file. Select the exact original data for this source.";
  if(file.size!==source.bytes)throw Error(mismatch);
  const test=await identity(file,signal,progress);
  if(test.sha256.length!==source.sha256.length||test.sha256.some((p,i)=>p!==source.sha256[i]))throw Error(mismatch);
  return new File([file],"dataset-"+source.id+"."+source.ext,{lastModified:0});
}
