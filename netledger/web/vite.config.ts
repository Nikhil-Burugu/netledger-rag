// Settings for Vite: the tool that runs the screens while we work on them (npm run dev)
// and packs them into plain files for the Go server (npm run build).
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // While working on the screens, API calls go to the Go server.
    proxy: { "/api": "http://127.0.0.1:8080" },
  },
});
