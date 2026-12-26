import type {RouteInput} from "./network.js";
export interface Solid {
  x:number;y:number;height:number;rings:number[];
  xy:number[]|Float32Array;roof:number[]|Uint16Array;
}
export interface Solids {
  blocks:Solid[];vertices:number;triangles:number;local?:boolean;
  origin?:[number,number,number,number];
  bounds?:[number,number,number,number,number];
}
export function fixtures(input:RouteInput):Solids|null;
export function readBlocks(data:ArrayBuffer):Solids;
export function cityLayer(canvas:HTMLCanvasElement,source:Solids,options?:{software?:boolean}):import("./trace.js").BackgroundLayer;
