export interface PointInput {
  /** Interleaved source coordinates in consistent local units. */
  xyz: ArrayLike<number>;
  /** Elapsed seconds. Equal timestamps preserve original order. */
  seconds?: ArrayLike<number>;
  /** Linear reflectance, normalized to [0, 1]. */
  intensity?: ArrayLike<number>;
  /** Signed scan angles in degrees. */
  angle?: ArrayLike<number>;
}
export interface PointScene {
  data: Float32Array;
  n: number;
  span: number[];
  center?: number[];
  line: {time: Float64Array; n: number; duration: number};
  ids: Uint32Array;
}
export interface ScanCamera {
  yaw: number;
  tilt: number;
  zoom: number;
  dx: number;
  dy: number;
}
export interface RayPick {
  index: number;
  sourceIndex: number;
  seconds: number;
}
export class ScanView extends HTMLElement {
  view: ScanCamera;
  home?: Partial<ScanCamera>;
  scene: PointScene | null;
  mode: 0 | 1 | 2;
  context: boolean;
  grid: boolean;
  time: number;
  selected: number;
  setPoints(input: PointInput): PointScene;
  setScene(scene: PointScene | null): void;
  seek(seconds: number, index?: number): void;
  reset(): void;
  redraw(): void;
  toCanvas(): HTMLCanvasElement;
  addEventListener(type:"pick", listener:(event:CustomEvent<RayPick>)=>void, options?:boolean | AddEventListenerOptions):void;
  addEventListener(type:"viewchange", listener:(event:CustomEvent<ScanCamera>)=>void, options?:boolean | AddEventListenerOptions):void;
  addEventListener<K extends keyof HTMLElementEventMap>(type:K, listener:(this:HTMLElement, event:HTMLElementEventMap[K])=>unknown, options?:boolean | AddEventListenerOptions):void;
  addEventListener(type:string, listener:EventListenerOrEventListenerObject, options?:boolean | AddEventListenerOptions):void;
}
declare global {
  interface HTMLElementTagNameMap { "bm-scan-view": ScanView }
}
