import { defineConfig, devices } from "@playwright/test";
import { testEnv } from "./support/env";

export default defineConfig({
  testDir: "./tests",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "list" : [["list"], ["html", { open: "never" }]],
  globalSetup: "./support/global-setup.ts",
  use: {
    baseURL: testEnv.baseURL,
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  // Playwright starts the web server *before* globalSetup, and the readiness
  // probe already needs the auth tables, so migrate first (it's idempotent).
  // globalSetup then resets the database before any test runs.
  webServer: {
    command: `pnpm --filter web db:migrate && pnpm --filter web exec next dev --port ${testEnv.webPort}`,
    url: testEnv.baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    env: testEnv.webServerEnv,
  },
});
