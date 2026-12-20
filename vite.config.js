import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  base: "./",
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["icons/icon-192.png", "icons/icon-512.png", "branding/bb-go-logo.png"],
      manifest: {
        name: "BB GO",
        short_name: "BB GO",
        description: "BB GO Social Platform",
        theme_color: "#080808",
        background_color: "#080808",
        display: "standalone",
        orientation: "portrait",
        start_url: "./",
        scope: "./",
        icons: [
          {
            src: "./icons/icon-192.png",
            sizes: "192x192",
            type: "image/png",
            purpose: "any maskable"
          },
          {
            src: "./icons/icon-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "any maskable"
          }
        ]
      },
      workbox: {
        mode: "development",
        navigateFallback: "./index.html",
        globPatterns: ["**/*.{js,css,html,ico,png,svg,webp,woff2}"]
      }
    })
  ],
  server: {
    host: "0.0.0.0"
  },
  build: {
    outDir: "dist",
    sourcemap: false
  }
});
