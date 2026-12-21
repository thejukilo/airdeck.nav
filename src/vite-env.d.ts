/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

interface ImportMetaEnv {
  /** Hosted open flightmaps VFR chart, as a PMTiles URL. Enables the "VFR chart" base. */
  readonly VITE_CHART_PMTILES_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
