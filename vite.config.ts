import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["favicon.svg"],
      manifest: {
        name: "Airdeck Nav",
        short_name: "Airdeck",
        description: "A VFR flight navigation tool focused on UX.",
        theme_color: "#0c1522",
        background_color: "#f6f4ee",
        display: "standalone",
        orientation: "any",
        start_url: "/",
        icons: [
          {
            src: "icon-192.png",
            sizes: "192x192",
            type: "image/png",
          },
          {
            src: "icon-512.png",
            sizes: "512x512",
            type: "image/png",
          },
          {
            src: "icon-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      workbox: {
        // Opening an API link directly must show the API answer, not the app shell.
        navigateFallbackDenylist: [/^\/api\//],
        // Aeronautical data + map tiles benefit from offline caching in the cockpit.
        globPatterns: ["**/*.{js,css,html,svg,png,json,geojson}"],
        runtimeCaching: [
          {
            // Base map raster tiles (OpenTopoMap / CARTO).
            urlPattern: /^https:\/\/.*\.(?:png|jpg|jpeg|pbf)$/,
            handler: "CacheFirst",
            options: {
              cacheName: "map-tiles",
              expiration: { maxEntries: 4000, maxAgeSeconds: 60 * 60 * 24 * 30 },
            },
          },
          {
            // openAIP rendered chart overlay (proxied, no file extension).
            urlPattern: /\/api\/aiptile/,
            handler: "CacheFirst",
            options: {
              cacheName: "aip-tiles",
              expiration: { maxEntries: 4000, maxAgeSeconds: 60 * 60 * 24 * 30 },
            },
          },
          {
            // Aeronautical + weather data for the flight pack.
            urlPattern: /\/api\/(airspaces|airports|reporting-points|metar|wind|airport-search)/,
            handler: "StaleWhileRevalidate",
            options: {
              cacheName: "aero-data",
              expiration: { maxEntries: 300, maxAgeSeconds: 60 * 60 * 24 * 7 },
            },
          },
        ],
      },
    }),
  ],
  server: {
    host: true,
  },
});
