import { fileURLToPath } from "node:url";
import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: import.meta.dirname,
  testMatch: ["onboarding.spec.ts", "progress.spec.ts", "auth.spec.ts"],
  workers: 1,
  timeout: 60_000,
  reporter: "list",
  outputDir: fileURLToPath(new URL("../.design-experiment/onboarding/results", import.meta.url)),
  use: {
    baseURL: "http://127.0.0.1:5173",
    headless: true,
    video: process.env.RECORD_MOTION ? { mode: "on", size: { width: 1440, height: 1000 } } : "off",
  },
  webServer: {
    command: "npm run dev -- --host 127.0.0.1 --port 5173",
    url: "http://127.0.0.1:5173",
    reuseExistingServer: true,
  },
});
