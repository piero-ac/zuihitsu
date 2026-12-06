import { resolve } from "node:path";
import { defineConfig, devices } from "@playwright/test";
import { testEnv } from "./support/env";

const root = resolve(__dirname, "..");
const python = resolve(root, "grading/.venv/bin/python");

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
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] }, testIgnore: "**/*.global.spec.ts" },
    // Tests that change app-wide settings (e.g. the daily grading limit) run alone,
    // after everything else, so they can't disturb parallel tests.
    {
      name: "global-config",
      use: { ...devices["Desktop Chrome"] },
      testMatch: "**/*.global.spec.ts",
      dependencies: ["chromium"],
    },
  ],
  webServer: [
    // Stub LLM: scripted structured responses, so the real model is never called.
    {
      command: `${python} grading/stub_llm.py --port ${testEnv.stubLlmPort}`,
      cwd: root,
      url: `${testEnv.stubLlmURL}/health`,
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
    },
    // Grading service: real Sudachi, pointed at the stub LLM.
    {
      command: `${python} -m uvicorn --factory zuihitsu_grading.app:app_from_env --host 127.0.0.1 --port ${testEnv.gradingPort}`,
      cwd: resolve(root, "grading"),
      url: `${testEnv.gradingURL}/health`,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
      env: testEnv.gradingServerEnv,
    },
    // Playwright starts the web server *before* globalSetup, and the readiness
    // probe already needs the auth tables, so migrate first (it's idempotent).
    // globalSetup then resets the database before any test runs.
    {
      command: `pnpm --filter web db:migrate && pnpm --filter web exec next dev --port ${testEnv.webPort}`,
      cwd: root,
      url: testEnv.baseURL,
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
      env: testEnv.webServerEnv,
    },
  ],
});
