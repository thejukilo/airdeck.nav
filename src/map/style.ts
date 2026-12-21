import type { StyleSpecification } from "maplibre-gl";

export type BaseMap = "plain" | "topo" | "night" | "vfr";

/**
 * Self-hosted VFR chart (open flightmaps), served as a single PMTiles file over
 * HTTP range requests — no tile server needed. Set VITE_CHART_PMTILES_URLS at
 * build time (comma-separated, one hosted .pmtiles per region) to enable it.
 * Advisory only — not an official chart, not for primary navigation.
 */
// Hosted open flightmaps chart regions (Cloudflare R2). Public URLs, so it's
// fine to default them here; VITE_CHART_PMTILES_URLS overrides if set.
const R2 = "https://pub-e88b26d95c3045839ba14a0eeaaf1739.r2.dev";
const DEFAULT_CHART_URLS = [
  `${R2}/ech.pmtiles`, // Switzerland
  `${R2}/ed.pmtiles`, // Germany
  `${R2}/enl.pmtiles`, // Netherlands
  `${R2}/eb.pmtiles`, // Belgium / Luxembourg
];
const envUrls = ((import.meta.env.VITE_CHART_PMTILES_URLS as string | undefined) ?? "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);
export const CHART_PMTILES_URLS: string[] = envUrls.length ? envUrls : DEFAULT_CHART_URLS;
export const CHART_AVAILABLE = CHART_PMTILES_URLS.length > 0;

/**
 * Base map styles (free raster, zero keys). The openAIP aeronautical overlay is
 * added on top in layers.ts and stays the same across all bases:
 *   - plain → CARTO Positron: clean, uncluttered — easiest to read in flight.
 *   - topo  → OpenTopoMap: terrain, contours, roads — full chart context.
 *   - night → CARTO dark: low-glare cockpit backdrop.
 */
const RASTER: Record<"plain" | "topo" | "night", { tiles: string[]; attribution: string; opacity: number }> = {
  plain: {
    tiles: [
      "https://a.basemaps.cartocdn.com/light_all/{z}/{x}/{y}.png",
      "https://b.basemaps.cartocdn.com/light_all/{z}/{x}/{y}.png",
      "https://c.basemaps.cartocdn.com/light_all/{z}/{x}/{y}.png",
    ],
    attribution: "© OpenStreetMap contributors © CARTO",
    opacity: 1,
  },
  topo: {
    tiles: [
      "https://a.tile.opentopomap.org/{z}/{x}/{y}.png",
      "https://b.tile.opentopomap.org/{z}/{x}/{y}.png",
      "https://c.tile.opentopomap.org/{z}/{x}/{y}.png",
    ],
    attribution: "© OpenTopoMap (CC-BY-SA) © OpenStreetMap contributors",
    opacity: 1,
  },
  night: {
    tiles: [
      "https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png",
      "https://b.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png",
      "https://c.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png",
    ],
    attribution: "© OpenStreetMap contributors © CARTO",
    opacity: 0.9,
  },
};

/** A concrete base-map tile URL (for warming the offline cache). */
export function baseTileUrl(base: BaseMap, z: number, x: number, y: number): string {
  return RASTER[base === "vfr" ? "topo" : base].tiles[0]
    .replace("{z}", String(z))
    .replace("{x}", String(x))
    .replace("{y}", String(y));
}

export function baseStyle(base: BaseMap): StyleSpecification {
  // Self-hosted open flightmaps VFR chart (PMTiles raster), drawn on top of a
  // light base so missing chart tiles / out-of-region areas fall through to the
  // base map instead of blank white.
  if (base === "vfr" && CHART_AVAILABLE) {
    const under = RASTER.plain;
    const sources: StyleSpecification["sources"] = {
      basemap: { type: "raster", tiles: under.tiles, tileSize: 256, attribution: under.attribution },
    };
    const chartLayers = CHART_PMTILES_URLS.map((url, i) => {
      sources[`vfrchart-${i}`] = {
        type: "raster",
        url: `pmtiles://${url}`,
        tileSize: 256,
        // Attribution only on the first source — MapLibre rejects `undefined`.
        ...(i === 0 ? { attribution: "© open flightmaps — advisory, not for navigation" } : {}),
      };
      return { id: `vfrchart-${i}`, type: "raster" as const, source: `vfrchart-${i}` };
    });
    return {
      version: 8,
      glyphs: "https://fonts.openmaptiles.org/{fontstack}/{range}.pbf",
      sources,
      layers: [
        { id: "basemap", type: "raster", source: "basemap", paint: { "raster-opacity": 0.55 } },
        ...chartLayers,
      ],
    };
  }
  // Fall back to a free base if "vfr" is selected without a configured chart.
  const b = RASTER[base === "vfr" ? "topo" : base];
  return {
    version: 8,
    glyphs: "https://fonts.openmaptiles.org/{fontstack}/{range}.pbf",
    sources: {
      basemap: { type: "raster", tiles: b.tiles, tileSize: 256, attribution: b.attribution },
    },
    layers: [
      { id: "basemap", type: "raster", source: "basemap", paint: { "raster-opacity": b.opacity } },
    ],
  };
}
