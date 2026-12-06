import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { chromium } from "@playwright/test";
import pg from "pg";
import { testEnv } from "./env";

/**
 * Runs once before the suite: wipes the test database, applies the web app's
 * migrations, seeds, then warms up `next dev`. Later slices add their seed data in `seed()`.
 */
export default async function globalSetup() {
  const client = new pg.Client({ connectionString: testEnv.databaseURL });
  await client.connect();
  try {
    await client.query("DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;");
  } finally {
    await client.end();
  }

  execFileSync("pnpm", ["--filter", "web", "db:migrate"], {
    cwd: resolve(__dirname, ".."),
    env: { ...process.env, DATABASE_URL: testEnv.databaseURL },
    stdio: "inherit",
  });

  seed();
  await warmUp();
}

/**
 * `next dev` compiles each route on its first request, which can take longer than a test's
 * timeout (sign-in used to time out on a cold server). Loading every route once here, in a real
 * browser so client bundles compile too, means no test pays for compiling. Signed out, the
 * Learner pages redirect to /sign-in, but they are compiled all the same.
 */
const WARM_UP_PATHS = [
  "/",
  "/sign-in",
  "/api/auth/magic-link/verify?token=warm-up",
  "/level",
  "/prompt",
  "/essays",
  "/essays/00000000-0000-0000-0000-000000000000",
  "/account",
  "/admin",
  "/about",
];

async function warmUp() {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    for (const path of WARM_UP_PATHS) {
      await page.goto(`${testEnv.baseURL}${path}`, { timeout: 180_000 });
    }
  } finally {
    await browser.close();
  }
}

/** Learners are created through the sign-in flow, so only content data is seeded. */
function seed() {
  // A small OpenJLPT snapshot, loaded by the same import as the real one.
  execFileSync("pnpm", ["--filter", "web", "db:import-openjlpt", resolve(__dirname, "../fixtures/openjlpt")], {
    cwd: resolve(__dirname, ".."),
    env: { ...process.env, DATABASE_URL: testEnv.databaseURL },
    stdio: "inherit",
  });
}
