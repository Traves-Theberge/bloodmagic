import type {RouteInput} from "./network.js";
export interface RouteSnapshot {
  time:number;
  line:string;
  run:string;
  playing:boolean;
  /** Metres from the first route vertex or null when inactive. */
  distance:number|null;
  /** Current or next stop ID in travel order. */
  stop:string|null;
  atStop:boolean;
}
export class RouteTrace extends HTMLElement {
  /** False if another load or close superseded this load. */
  load(data:RouteInput,options?:{line?:string;run?:string;time?:number;rate?:number}):Promise<boolean>;
  snapshot():RouteSnapshot|null;
  select(routeID:string):boolean;
  seek(seconds:number):boolean;
  play():void;
  pause():void;
  close():void;
}
declare global {
  interface HTMLElementTagNameMap {"bm-route-trace":RouteTrace}
  interface HTMLElementEventMap {tracechange:CustomEvent<RouteSnapshot>}
}
