import type {Layer, LayerState, WorkspaceKernel} from "./kernel.js";

export interface LayerChange {
  id: number;
  kind: "move" | "visibility";
  layers: Layer[];
}
export interface TreeOptions {
  selected?: number;
  unavailable?: Iterable<number>;
  folded?: Set<number>;
}
export class LayerTree extends HTMLElement {
  selected?: number;
  folded: Set<number>;
  readonly plan?: Array<Layer & LayerState>;
  readonly layers: Layer[];
  setLayers(kernel: WorkspaceKernel, rows: readonly Layer[], options?: TreeOptions): void;
  select(id: number): boolean;
  move(direction: -1 | 1, id?: number): boolean;
  reveal(): void;
  addEventListener(type:"layerselect", listener:(event:CustomEvent<{id:number}>)=>void, options?:boolean | AddEventListenerOptions):void;
  addEventListener(type:"layerchange", listener:(event:CustomEvent<LayerChange>)=>void, options?:boolean | AddEventListenerOptions):void;
  addEventListener<K extends keyof HTMLElementEventMap>(type:K, listener:(this:HTMLElement, event:HTMLElementEventMap[K])=>unknown, options?:boolean | AddEventListenerOptions):void;
  addEventListener(type:string, listener:EventListenerOrEventListenerObject, options?:boolean | AddEventListenerOptions):void;
}
declare global {
  interface HTMLElementTagNameMap { "bm-layer-tree": LayerTree }
}
