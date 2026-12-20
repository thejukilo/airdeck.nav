/**
 * Flight pack "download": pre-fetch the data and chart tiles for a route so the
 * flight is ready (and cached for offline by the service worker). Best-effort —
 * individual failures don't abort the pack.
 */
import { baseTileUrl, type BaseMap } from "../map/style";
import { fetchAirspaces, fetchReportingPoints } from "../data/aero";
import { fetchMetars, fetchWindField } from "../data/weather";
import type { Waypoint } from "../nav/route";

export interface PrepProgress {
  phase: string;
  done: number;
  total: number;
}

const lon2tile = (lon: number, z: number) => Math.floor(((lon + 180) / 360) * 2 ** z);
const lat2tile = (lat: number, z: number) => {
  const r = (lat * Math.PI) / 180;
  return Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z);
};

function tilesForBbox(
  bbox: [number, number, number, number],
  zooms: number[],
  cap: number,
): { z: number; x: number; y: number }[] {
  const [minLng, minLat, maxLng, maxLat] = bbox;
  const out: { z: number; x: number; y: number }[] = [];
  for (const z of zooms) {
    const x0 = lon2tile(minLng, z);
    const x1 = lon2tile(maxLng, z);
    const y0 = lat2tile(maxLat, z); // note: lat inverts
    const y1 = lat2tile(minLat, z);
    for (let x = x0; x <= x1; x++)
      for (let y = y0; y <= y1; y++) out.push({ z, x, y });
    if (out.length > cap) break;
  }
  return out.slice(0, cap);
}

const TILE_CAP = 280;

export async function prepareFlight(
  from: Waypoint,
  to: Waypoint,
  basemap: BaseMap,
  onProgress: (p: PrepProgress) => void,
): Promise<void> {
  const pad = 0.5;
  const bbox: [number, number, number, number] = [
    Math.min(from.lng, to.lng) - pad,
    Math.min(from.lat, to.lat) - pad,
    Math.max(from.lng, to.lng) + pad,
    Math.max(from.lat, to.lat) + pad,
  ];

  // 1. Aeronautical + weather data for the route corridor (cached by the SW).
  onProgress({ phase: "Airspace & airfields", done: 0, total: 1 });
  await Promise.allSettled([
    fetchAirspaces(bbox),
    fetchReportingPoints(bbox),
    fetchMetars(bbox),
    fetchWindField(bbox),
  ]);
  onProgress({ phase: "Airspace & airfields", done: 1, total: 1 });

  // 2. Chart tiles: base map + openAIP overlay for the corridor.
  const tiles = tilesForBbox(bbox, [8, 9, 10], TILE_CAP);
  const total = tiles.length * 2;
  let done = 0;
  const bump = () => onProgress({ phase: "Charts", done: ++done, total });

  // Fetch in small batches to avoid hammering the tile servers.
  const batch = 8;
  for (let i = 0; i < tiles.length; i += batch) {
    const slice = tiles.slice(i, i + batch);
    await Promise.allSettled(
      slice.flatMap(({ z, x, y }) => [
        fetch(baseTileUrl(basemap, z, x, y), { mode: "no-cors" }).then(bump, bump),
        fetch(`/api/aiptile?z=${z}&x=${x}&y=${y}`).then(bump, bump),
      ]),
    );
  }
}
