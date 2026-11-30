import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.area.poc2",
  appName: "AREA POC 2",
  webDir: "dist/mobile/browser",
  // Allow plain HTTP to the local development server
  server: { cleartext: true },
  plugins: {
    // Send fetch() through the native HTTP stack: no CORS and no mixed-content blocking
    CapacitorHttp: { enabled: true },
  },
};

export default config;
