/**
 * Synthetic VFR traffic circuit for the destination. Built purely from free
 * runway geometry (OurAirports, CC0) — NOT from any licensed approach chart.
 *
 * Draws a standard rectangular pattern (upwind · crosswind · downwind · base ·
 * final) for a chosen landing threshold, left- or right-hand, at a pattern
 * altitude of field elevation + 1000 ft AGL by default. Advisory only: the
 * published circuit (noise abatement, terrain) is shown on the official VAC.
 */
import type { FeatureCollection } from "geojson";
import { bearingDeg, destination, type LngLat } from "../lib/geo";

export interface RunwayEnd {
  ident: string;
  lat: number | null;
  lon: number | null;
  elevFt: number | null;
  headingT: number | null;
}
export interface Runway {
  lengthFt: number | null;
  widthFt: number | null;
  surface: string;
  lighted: boolean;
  closed: boolean;
  le: RunwayEnd;
  he: RunwayEnd;
}

export async function fetchRunways(icao: string): Promise<Runway[]> {
  try {
    const r = await fetch(`/api/runways?icao=${encodeURIComponent(icao)}`);
    if (r.ok) return ((await r.json()) as { runways?: Runway[] }).runways ?? [];
  } catch {
    /* ignore */
  }
  return [];
}

export type Hand = "L" | "R";

/** One way to land: approach a given threshold on a given heading. */
export interface LandingOption {
  rwyIdent: string; // "14/32"
  landIdent: string; // "14"
  thr: LngLat; // touchdown threshold
  far: LngLat; // opposite threshold
  headingT: number; // landing (final approach) true heading
  elevFt: number | null;
  lengthFt: number | null;
  surface: string;
}

export function landingOptions(runways: Runway[]): LandingOption[] {
  const opts: LandingOption[] = [];
  for (const rw of runways) {
    if (rw.closed) continue;
    const { le, he } = rw;
    if (le.lat == null || le.lon == null || he.lat == null || he.lon == null) continue;
    const lePt = { lng: le.lon, lat: le.lat };
    const hePt = { lng: he.lon, lat: he.lat };
    const rwyIdent = `${le.ident}/${he.ident}`;
    opts.push({
      rwyIdent, landIdent: le.ident, thr: lePt, far: hePt,
      headingT: le.headingT ?? bearingDeg(lePt, hePt),
      elevFt: le.elevFt, lengthFt: rw.lengthFt, surface: rw.surface,
    });
    opts.push({
      rwyIdent, landIdent: he.ident, thr: hePt, far: lePt,
      headingT: he.headingT ?? bearingDeg(hePt, lePt),
      elevFt: he.elevFt, lengthFt: rw.lengthFt, surface: rw.surface,
    });
  }
  opts.sort((a, b) => (b.lengthFt ?? 0) - (a.lengthFt ?? 0)); // longest first
  return opts;
}

export interface PatternInfo {
  rwyIdent: string;
  landIdent: string;
  hand: Hand;
  tpaAglFt: number;
  tpaMslFt: number | null;
  surface: string;
}

const TPA_AGL_FT = 1000;
const WIDTH_NM = 0.55; // lateral spacing of the downwind leg
const FINAL_NM = 1.0;
const UPWIND_PAD = 0.4;
const BASE_PAD = 0.5;

const EMPTY_FC: FeatureCollection = { type: "FeatureCollection", features: [] };

export function buildPattern(
  opt: LandingOption | null,
  hand: Hand,
  tpaAgl = TPA_AGL_FT,
): { fc: FeatureCollection; info: PatternInfo | null } {
  if (!opt) return { fc: EMPTY_FC, info: null };
  const fwd = opt.headingT;
  const back = (fwd + 180) % 360;
  // Downwind sits on the inside of the turns: left of the landing direction for
  // a left-hand circuit, right for a right-hand one.
  const side = hand === "L" ? (fwd + 270) % 360 : (fwd + 90) % 360;
  const { thr, far } = opt;

  const U = destination(far, fwd, UPWIND_PAD); // climb-out past departure end
  const Dtop = destination(U, side, WIDTH_NM); // crosswind → top of downwind
  const Dbot = destination(destination(thr, back, BASE_PAD), side, WIDTH_NM); // downwind abeam
  const F = destination(thr, back, FINAL_NM); // roll out on final

  const circuit = [thr, far, U, Dtop, Dbot, F, thr];
  const tpaMsl = opt.elevFt != null ? Math.round(opt.elevFt + tpaAgl) : null;
  const toCoords = (pts: LngLat[]) => pts.map((p) => [p.lng, p.lat]);
  const label = `RWY ${opt.landIdent} · ${hand === "L" ? "LH" : "RH"}${
    tpaMsl != null ? ` · ${tpaMsl.toLocaleString()} ft` : ""
  }`;

  const fc: FeatureCollection = {
    type: "FeatureCollection",
    features: [
      { type: "Feature", properties: { role: "circuit" }, geometry: { type: "LineString", coordinates: toCoords(circuit) } },
      { type: "Feature", properties: { role: "runway" }, geometry: { type: "LineString", coordinates: toCoords([thr, far]) } },
      { type: "Feature", properties: { role: "threshold", label }, geometry: { type: "Point", coordinates: [thr.lng, thr.lat] } },
    ],
  };
  return {
    fc,
    info: { rwyIdent: opt.rwyIdent, landIdent: opt.landIdent, hand, tpaAglFt: tpaAgl, tpaMslFt: tpaMsl, surface: opt.surface },
  };
}
