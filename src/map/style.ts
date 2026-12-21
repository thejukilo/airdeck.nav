import type { StyleSpecification } from "maplibre-gl";

export type BaseMap = "plain" | "topo" | "night" | "vfr";

/**
 * Self-hosted VFR chart (open flightmaps), served as a single PMTiles file over
 * HTTP range requests — no tile server needed. Set VITE_CHART_PMTILES_URL at
 * build time to the hosted .pmtiles URL to enable the "VFR chart" base.
 * Advisory only — not an official chart, not for primary navigation.
 */
export const CHART_PMTILES_URL: string | undefined = import.meta.env
  .VITE_CHART_PMTILES_URL as string | undefined;
export const CHART_AVAILABLE = Boolean(CHART_PMTILES_URL);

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
  // Self-hosted open flightmaps VFR chart (PMTiles raster).
  if (base === "vfr" && CHART_PMTILES_URL) {
    return {
      version: 8,
      glyphs: "https://fonts.openmaptiles.org/{fontstack}/{range}.pbf",
      sources: {
        basemap: {
          type: "raster",
          url: `pmtiles://${CHART_PMTILES_URL}`,
          tileSize: 256,
          attribution: "© open flightmaps — advisory, not for navigation",
        },
      },
      layers: [{ id: "basemap", type: "raster", source: "basemap" }],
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
