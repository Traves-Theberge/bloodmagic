// A one-shot, same-origin handoff. The fragment contains a random channel
// name only. Neither the site's coordinates nor the drawing go in the URL.
const hint="Download Plan feature and open it in Map Atlas.";
export function openInAtlas(feature,archive,done){
  if(!globalThis.BroadcastChannel||!globalThis.crypto?.randomUUID)
    throw Error("This browser cannot connect the two tabs. "+hint);
  const id="plan-"+crypto.randomUUID(),channel=new BroadcastChannel(id);
  const local=archive instanceof File;
  const url=new URL("./cartography.html",import.meta.url);
  url.searchParams.set("mode",archive&&!local?7:8);
  if(local)url.searchParams.set("source","local");
  url.hash=id;
  let sent=false;
  const stop=message=>{clearTimeout(timeout);channel.close();done(message);};
  const timeout=setTimeout(()=>stop("No reply from Map Atlas. Allow a new tab or use Plan feature."),25000);
  channel.onmessage=({data})=>{
    if(data==="ready"&&!sent){
      sent=true;
      try{
        const files=[new File([JSON.stringify(feature)],"placement.geojson",{type:"application/geo+json"})];
        if(local)files.push(archive);
        channel.postMessage(files);
      }
      catch{stop("This browser cannot transfer the map. "+hint);}
    }else if(data==="received"&&sent)stop("Opened the feature in a new Map Atlas tab.");
  };
  try{window.open(url.href,"_blank","noopener,noreferrer");}
  catch{stop("Allow a new tab. "+hint);}
}
