import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react-swc";
import path from "path";

// Dates are formatted in local time; pin the zone so tests give the same answer
// on a laptop in Baku and on a CI runner in UTC.
process.env.TZ = "UTC";

// https://vitejs.dev/config/
export default defineConfig({
  server: {
    host: "0.0.0.0", // Allow access from network
    port: 8000,
    strictPort: true,
    // HTTPS disabled by default - enable manually if needed for PWA install
    // To enable: set https: true and install certificates
    // https: true,
    hmr: {
      clientPort: 8000,
    },
  },
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
    css: false,
  },
});
