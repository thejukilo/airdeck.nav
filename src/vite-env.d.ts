/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

interface ImportMetaEnv {
  /** Comma-separated hosted open flightmaps VFR chart PMTiles URLs (one per region). */
  readonly VITE_CHART_PMTILES_URLS?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
