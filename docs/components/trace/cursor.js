import {clamp,nearestRun} from "./network.js";

// Both the full map and the embedded route strip resolve a selected stop
// in exactly the same way, including trips that cover only part of a line.
export function selectAt(net,state,hit){
  if(hit.run)return {run:hit.run,time:hit.time??state.time};
  if(!hit.stop)return {run:nearestRun(hit.line,state.time),time:state.time};
  const {line,stop}=hit,d=stop.d;
  const run=state.run.line===line&&net.schedule.passage(state.run.index,d)?state.run:nearestRun(line,state.time,d);
  return run?{run,time:net.schedule.passage(run.index,d).arrival}:null;
}

export function markerTime(net,run,distance,time){
  if(!Number.isFinite(distance))return null;
  const a=run.calls[0].stop.d,b=run.calls.at(-1).stop.d;
  const interval=net.schedule.passage(run.index,clamp(distance,Math.min(a,b),Math.max(a,b)));
  return interval?clamp(time,interval.arrival,interval.departure):null;
}

export function stepClock(state,net,elapsed,end){
  const next=state.time+elapsed;
  state.time=next>=end?net.start+(next-end)%(end-net.start):next;
  if(state.time>state.run.last||state.time<state.run.first)state.run=nearestRun(state.run.line,state.time);
}
