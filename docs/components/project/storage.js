import {parse,serialize,check} from "./model.js";
import {checkSources} from "./portable.js";
import {chunkBytes} from "./identity.js";

// List metadata without opening or copying retained inputs. A single
// read-write transaction owns both stores and the revision check, so an
// interrupted update or a stale tab cannot replace a newer revision.
export function projectShelf(kernel,indexed=globalThis.indexedDB){
  const dbName="bloodmagic.projects.v1",tables=["projects","content"];
  function connect(){
    return new Promise((resolve,reject)=>{
      if(!indexed)throw Error("Browser storage is unavailable. Export a project file instead.");
      const req=indexed.open(dbName,1);
      req.onupgradeneeded=()=>{for(const table of tables)req.result.createObjectStore(table)};
      req.onblocked=()=>reject(Error("Close other project tabs and try again."));
      req.onerror=()=>reject(req.error);
      req.onsuccess=()=>resolve(req.result);
    });
  }
  async function run(mode,action){
    const db=await connect();
    try{
      return await new Promise((resolve,reject)=>{
        const tx=db.transaction(tables,mode);
        let value,failure;
        const abort=error=>{failure=error;tx.abort()};
        tx.oncomplete=()=>resolve(value);
        tx.onabort=()=>reject(failure||tx.error||Error("Project storage interrupted."));
        function read(request,next){
          request.onsuccess=()=>{
            try{next(request.result)}
            catch(error){abort(error)}
          };
        }
        try{action(tx.objectStore(tables[0]),tx.objectStore(tables[1]),read,v=>{value=v})}
        catch(error){abort(error)}
      });
    }finally{db.close()}
  }
  const list=()=>run("readonly",(meta,_,read,finish)=>read(meta.getAll(),rows=>finish(rows.sort((a,b)=>b.modified-a.modified))));
  // Blobs cannot be committed in some private WebKit contexts. Use
  // bounded binary records and keep their lifetime tied to the manifest.
  const range=key=>IDBKeyRange.bound([key],[key,[]]);
  async function open(key,signal){
    const {entry,content}=await run("readonly",(meta,body,read,finish)=>{
      read(meta.get(key),entry=>{
        check(entry,"Project no longer exists in this browser.");
        read(body.get(key),manifest=>{
          const files=[];
          let left=entry.retained.length;
          if(!left)finish({entry,content:{manifest,files}});
          for(const id of entry.retained){
            const data=IDBKeyRange.bound([key,id],[key,id,[]]);
            read(body.getAll(data),chunks=>{
              files.push([id,new Blob(chunks)]);
              if(!--left)finish({entry,content:{manifest,files}});
            });
          }
        });
      });
    });
    const project=parse(content.manifest,kernel);
    const files=await checkSources(project,content.files,signal);
    return {project,files,entry};
  }
  function current(entry,prev){
    check(entry ? prev?.revision===entry.revision : !prev,
      "This project changed in another tab. Save a copy or reopen the latest revision.");
  }
  async function save(project,selected,entry,signal){
    const manifest=serialize(project,kernel),copy=parse(manifest,kernel);
    const files=await checkSources(copy,selected,signal);
    const chunks=[];
    for(const [id,file] of files){
      for(let offset=0;offset<file.size;offset+=chunkBytes){
        signal?.throwIfAborted();
        chunks.push([id,offset,await file.slice(offset,offset+chunkBytes).arrayBuffer()]);
      }
    }
    const key=entry?.key||crypto.randomUUID();
    const result={key,title:copy.title,modified:Date.now(),revision:(entry?.revision||0)+1,
      datasets:copy.datasets.length,retained:[...files.keys()],bytes:[...files.values()].reduce((n,f)=>n+f.size,0)};
    signal?.throwIfAborted();
    return run("readwrite",(meta,body,read,finish)=>{
      read(meta.get(key),prev=>{
        current(entry,prev);
        meta.put(result,key);body.put(manifest,key);
        body.delete(range(key));
        for(const [id,offset,buffer] of chunks)body.put(buffer,[key,id,offset]);
        finish(result);
      });
    });
  }
  const remove=entry=>run("readwrite",(meta,body,read)=>{
    read(meta.get(entry.key),prev=>{
      current(entry,prev);body.delete(range(entry.key));body.delete(entry.key);meta.delete(entry.key);
    });
  });
  return {list,open,save,remove};
}
