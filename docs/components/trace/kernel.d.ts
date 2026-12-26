export type Triples=number[]|Float64Array;
export interface Passage {arrival:number; departure:number}
export interface ChartBounds {
  start:number;end:number;length:number;left:number;right:number;top:number;bottom:number;
}
export interface TraceSchedule {
  /** Output triples contain distance, previous and next travel indices. Inactive runs emit three -1 values. */
  sample(time:number,target?:Float64Array):Float64Array;
  passage(index:number,distance:number):Passage|null;
  plot(index:number,axis:ChartBounds):Float64Array;
  section(index:number,path:Triples,epoch:number,pixelsPerSecond:number):Float64Array;
  close():void;
}
export interface TraceKernel {
  schedule(runs:Triples[]):TraceSchedule;
  hit(path:Triples,x:number,y:number):{edge:number;fraction:number;value:number;pixels:number}|null;
  unfold(path:Triples,axis:[number,number,number,number],amount:number,target?:Float64Array):Float64Array;
  close():void;
}
export function traceKernel(wasm:WebAssembly.Exports):TraceKernel;
export function loadTrace(url?:URL|string):Promise<TraceKernel>;
