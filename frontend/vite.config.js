import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// В режиме разработки запросы /api и /health уходят на бэкенд.
// В Docker это делает nginx (см. nginx.conf), поэтому CORS не нужен.
const target = process.env.VITE_PROXY_TARGET || "http://localhost:8000";

export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    port: 5173,
    proxy: {
      "/api": target,
      "/health": target,
    },
  },
});
