import type {TraceKernel,TraceSchedule,Triples} from "./kernel.js";
import type {WorkspaceKernel} from "../project/kernel.js";

export type XY=[number,number];
export interface StopInput {id:string;name:string;vertex:number}
export interface RunInput {
  id:string;
  first:number;
  reverse:boolean;
  /** Arrival and departure in travel order. Hours can exceed 23. */
  times:[string,string][];
}
export interface LineInput {id:string;points:XY[];stops:StopInput[];runs:RunInput[]}
export type RouteInput={
  version:1;
  name:string;
  source?:string;
  window:[string,string];
  lines:LineInput[];
} & ({coordinates:"metres";fixtures?:[number,number,number,number,number][]}|
     {coordinates:"WGS84";fixtures?:never});
export interface Stop extends StopInput {index:number;d:number}
export interface Call {stop:Stop;arrival:number;departure:number}
export interface Run {
  index:number; id:string; line:Line; reverse:boolean;
  calls:Call[]; first:number; last:number;
}
export interface Line {
  index:number; id:string; coords:XY[]; pts:XY[];
  stops:Stop[]; dist:Float64Array; length:number; runs:Run[];
}
export interface Network {
  name:string;source:string;geographic:boolean;lines:Line[];runs:Run[];
  min:number;max:number;start:number;end:number;
  bounds:{x:number;y:number;width:number;height:number};
  schedule:TraceSchedule;
  positions:Float64Array;
  sample(seconds:number):Float64Array;
  close():void;
}
export function loadGeodesy():Promise<WorkspaceKernel>;
export function clamp(n:number,min:number,max:number):number;
export function seconds(time:string):number;
export function clock(seconds:number,short?:boolean):string;
export function tangent(lon:number,lat:number,rotation?:number,east?:number,north?:number):(point:XY)=>XY;
export function plan(input:RouteInput,kernel:TraceKernel,geo?:WorkspaceKernel,project?:((point:XY)=>XY)|null):Network;
export function pointAt(path:Triples,distance:number):XY;
export function nearestRun(line:Line,time:number,distance?:number):Run|null;
