export interface Layer {
  /** Positive unique identifier. A parent of zero means the root. */
  id: number;
  parent: number;
  /** The role "folder" allows descendants. */
  role: string;
  name: string;
  visible: boolean;
  /** Integer percent in the range 0 through 100. */
  opacity: number;
  level?: number;
}
export interface LayerState {
  depth: number;
  /** Effective opacity including ancestors, from 0 to 1. */
  alpha: number;
}
export interface Camera {
  /** Angles in radians, scale in pixels per unit, origin in screen pixels. */
  yaw: number;
  tilt: number;
  k: number;
  x: number;
  y: number;
}
export interface WorkspaceKernel {
  compose<T extends Layer>(rows: readonly T[]): Array<T & LayerState>;
  /** XYZ triples become screen X, screen Y and signed depth triples. */
  project(camera: Camera, xyz: ArrayLike<number>): Float64Array;
  anchor(camera: Camera, x: number, y: number, z: number): [number, number, number] | null;
  /** Cumulative WGS 84 horizontal metres, one station per input lon/lat pair. */
  metres(lonlat: ArrayLike<number>): Float64Array;
  close(): void;
}
/** Pass the exports of atlas_workspace.wasm. */
export function workspaceKernel(wasm: WebAssembly.Exports): WorkspaceKernel;
