/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

interface ImportMetaEnv {
  /** Comma-separated hosted open flightmaps VFR chart PMTiles URLs (one per region). */
  readonly VITE_CHART_PMTILES_URLS?: string;
  /** Airdeck Supabase project URL (same project as the management app). */
  readonly VITE_SUPABASE_URL?: string;
  /** Airdeck Supabase anon key (public). */
  readonly VITE_SUPABASE_ANON_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
