/**
 * Aeronautical data model + loader.
 *
 * The shapes here mirror the GeoJSON in /public/data. Keeping a thin typed
 * layer means we can later swap the static files for a live source (OpenAIP,
 * a tile server, an offline-synced DB) without touching the map/UI code.
 */
import type { FeatureCollection, Point, Polygon } from "geojson";

export type AirspaceCategory =
  | "ctr"
  | "tma"
  | "restricted"
  | "danger"
  | "rmz"
  | "fir"
  | "other";
export type AirportKind = "intl" | "ga";

export interface AirportProps {
  icao: string;
  iata?: string;
  name: string;
  kind: AirportKind;
  elev_ft: number | null;
  country?: string;
  link?: string;
  runways?: { ident: string; len_m: number; surface: string }[];
  freqs: { type: string; mhz: string }[];
}

export interface NavaidProps {
  ident: string;
  name: string;
  type: string;
  mhz: string;
}

export interface AirspaceProps {
  name: string;
  category: AirspaceCategory;
  typeName?: string;
  class: string;
  lower: string;
  upper: string;
}

export interface ReportingPointProps {
  name: string;
  compulsory?: boolean;
}

export type ReportingPoints = FeatureCollection<Point, ReportingPointProps>;

export interface AeroData {
  airports: FeatureCollection<Point, AirportProps>;
  navaids: FeatureCollection<Point, NavaidProps>;
  airspaces: FeatureCollection<Polygon, AirspaceProps>;
}

async function load<T>(path: string): Promise<T> {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`Failed to load ${path}: ${res.status}`);
  return res.json() as Promise<T>;
}

/**
 * Airports come from the live /api/airports function (OurAirports, CC0). When
 * that isn't reachable — local `vite` dev, or offline — we fall back to the
 * bundled sample so the map is never empty.
 */
async function loadAirports(
  bbox: [number, number, number, number],
): Promise<AeroData["airports"]> {
  try {
    const res = await fetch(`/api/airports?bbox=${bbox.join(",")}`);
    if (res.ok) {
      const fc = (await res.json()) as AeroData["airports"];
      if (fc.features?.length) return fc;
    }
  } catch {
    /* fall through to bundled sample */
  }
  return load<AeroData["airports"]>("/data/airports.geojson");
}

/** Snap outward to a half-degree grid so requests share the CDN cache. */
const snapBbox = (b: [number, number, number, number]) =>
  [
    Math.floor(b[0] * 2) / 2,
    Math.floor(b[1] * 2) / 2,
    Math.ceil(b[2] * 2) / 2,
    Math.ceil(b[3] * 2) / 2,
  ].join(",");

/**
 * Airspace comes from the live /api/airspaces function (openAIP). Fetched for a
 * window around the aircraft (not the whole continent) to keep responses small.
 *
 * Returns null when live data isn't available. Never substitute sample data
 * here: the awareness panel would report "Clear" where we simply don't know.
 */
export async function fetchAirspaces(
  bbox: [number, number, number, number],
): Promise<AeroData["airspaces"] | null> {
  try {
    const res = await fetch(`/api/airspaces?bbox=${snapBbox(bbox)}`);
    if (res.ok) {
      // `source` is only set on a real openAIP answer (older cached responses
      // could be an empty 200 when the key was missing).
      const fc = (await res.json()) as AeroData["airspaces"] & { source?: string };
      if (fc.source && Array.isArray(fc.features)) return fc;
    }
  } catch {
    /* offline or bad response: unavailable */
  }
  return null;
}

/** Airport search result (for flight planning), shaped as a Waypoint. */
export interface AirportResult {
  icao: string;
  name: string;
  lng: number;
  lat: number;
  elevFt: number | null;
  country?: string;
  kind?: string;
}

export async function searchAirports(q: string): Promise<AirportResult[]> {
  if (q.trim().length < 2) return [];
  try {
    const res = await fetch(`/api/airport-search?q=${encodeURIComponent(q.trim())}`);
    if (!res.ok) return [];
    const data = (await res.json()) as { results?: AirportResult[] };
    return (data.results ?? []).filter((r) => Number.isFinite(r.lng) && Number.isFinite(r.lat));
  } catch {
    return [];
  }
}

/** VFR reporting points (openAIP rpp), scoped to a window around the aircraft. */
export async function fetchReportingPoints(
  bbox: [number, number, number, number],
): Promise<ReportingPoints> {
  try {
    const res = await fetch(`/api/reporting-points?bbox=${snapBbox(bbox)}`);
    if (res.ok) return (await res.json()) as ReportingPoints;
  } catch {
    /* ignore */
  }
  return { type: "FeatureCollection", features: [] };
}

const EMPTY_AIRSPACES: AeroData["airspaces"] = {
  type: "FeatureCollection",
  features: [],
};

export async function loadAeroData(
  bbox: [number, number, number, number],
): Promise<AeroData> {
  const [airports, navaids] = await Promise.all([
    loadAirports(bbox),
    // Navaids are a bundled sample for now.
    load<AeroData["navaids"]>("/data/navaids.geojson"),
  ]);
  // Airspace is loaded separately (App-driven, scoped to the aircraft).
  return { airports, navaids, airspaces: EMPTY_AIRSPACES };
}

/** Layers the user can toggle, with the swatch color shown in the UI. */
export const LAYER_DEFS = [
  { id: "chart", label: "Aero chart", color: "#7aa7ff" },
  { id: "hazard", label: "Severe weather", color: "#e23030" },
  { id: "restrictions", label: "Restriction labels", color: "#ff7a7a" },
  { id: "reporting", label: "Reporting points", color: "#d24bd2" },
  { id: "wind", label: "Wind", color: "#7fd0ff" },
  { id: "weather", label: "Airport weather", color: "#33d17a" },
  { id: "airports", label: "Airports", color: "#34d1bf" },
] as const;

export type LayerId = (typeof LAYER_DEFS)[number]["id"];
