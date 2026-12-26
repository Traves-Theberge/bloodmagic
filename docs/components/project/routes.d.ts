import type {WorkspaceKernel} from "./kernel.js";

export interface Route {
  /** Interleaved longitude and latitude in degrees, WGS 84. */
  xy: Float64Array;
  /** Metres above the source reference. NaN indicates a missing height. */
  height: Float64Array;
  /** Horizontal metres from the start of this line. */
  station: Float64Array;
  length: number;
  name: string;
}

export interface RouteSet {
  lines: Route[];
  /** Vertex count across all lines. */
  count: number;
  /** Sum of lengths in metres. No gap distances are added. */
  total: number;
}

export const routeBytes: number;
/** Reading GPX requires a DOMParser. GeoJSON also works without a DOM. */
export function readRoutes(raw: string, isGPX: boolean, kernel: Pick<WorkspaceKernel, "metres">): RouteSet;
/** Interpolate a position at a distance in metres, clamped to the endpoints. */
export function atDistance(line: Route, metres: number): [number, number, number | null];
/** Sample a registered grid, retaining each original vertex and station. */
export function terrainProfiles(routes: RouteSet, cell: number,
  sample: (longitude: number, latitude: number) => number | null): Route[];
