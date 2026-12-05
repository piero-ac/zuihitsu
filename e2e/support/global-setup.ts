import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import pg from "pg";
import { testEnv } from "./env";

/**
 * Runs once before the suite: wipes the test database, applies the web app's
 * migrations, then seeds. Later slices add their seed data in `seed()`.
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
