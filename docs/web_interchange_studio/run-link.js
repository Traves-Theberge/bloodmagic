import {clock} from "../components/trace/network.js";

// Only callers with a built-in example use this. Start with a clean query,
// even when opening from another story or a framed studio.
export function runLink(base,sample,{line,run,time},view="city"){
  const url=new URL(base);
  url.hash="";
  url.search="";
  if(sample==="parcel")url.searchParams.set("sample","parcel");
  url.searchParams.set("line",line);
  url.searchParams.set("run",run);
  url.searchParams.set("time",clock(time));
  url.searchParams.set("view",view);
  return url.href;
}
