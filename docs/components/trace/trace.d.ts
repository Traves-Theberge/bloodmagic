import type {TraceKernel} from "./kernel.js";
import type {Network,Run,Line,Stop,XY} from "./network.js";
export interface Camera {
  yaw:number;tilt:number;zoom:number;x:number;y:number;
  diagram:number;spread:number;temporal:number;wire:number;
  marks:boolean;trails:boolean;solo:boolean;mass:boolean;
  compact?:boolean;orient:{yaw:number;tilt:number;spread:number}|null;
}
export interface TraceState extends Camera {time:number;run:Run}
export interface RouteHit {
  line:Line;run?:Run;stop?:Stop;distance?:number;time?:number;track?:Float64Array;
}
export interface BackgroundLayer {
  canvas:HTMLCanvasElement;
  bounds?:[number,number,number,number,number];
  gpu:boolean;
  draw(frame:{w:number;h:number;cx:number;cy:number;scale:number;u:number;v:number;
    s:number;c:number;lift:number;height:number;wire:number}):void;
  close():void;
}
export function camera():Camera;
export function routeMap(canvas:HTMLCanvasElement,kernel:TraceKernel,options?:{
  /** The map calls close on the supplied background when it closes. */
  base?:BackgroundLayer|null;
}):{
  draw(net:Network,state:TraceState,options?:{
    left?:number;blocked?:[number,number,number,number][];ratio?:number;width?:number;height?:number
  }):{scale:number;s:number}|undefined;
  pick(x:number,y:number,state:TraceState,radius?:number):RouteHit|null;
  location(line:Line,distance:number):XY|null;
  distance(line:Line,x:number,y:number):number|undefined;
  readonly gpu:boolean;
  invalidate():void;
  close():void;
};
export function activity(canvas:HTMLCanvasElement,net:Network,line:Line,active:boolean,ratio?:number):number|undefined;
export function routeChart(host:HTMLElement,kernel:TraceKernel,options:{
  onSelect:(run:Run,time:number)=>void;onSeek:(time:number)=>void;
}):{
  canvas:HTMLCanvasElement;
  slider:HTMLInputElement;
  draw(net:Network,run:Run,time:number,ratio?:number):void;
  close():void;
};
