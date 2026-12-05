/**
 * Brings the database at DATABASE_URL up to date:
 *  1. Better Auth's own tables (user, session, account, verification), and
 *  2. the app's SQL migrations in web/migrations/*.sql, applied once each in
 *     filename order and recorded in `app_migration`.
 *
 * Usage: DATABASE_URL=... pnpm --filter web db:migrate
 */
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { getMigrations } from "better-auth/db/migration";
import { authSchemaOptions } from "../src/lib/auth-options";
import { pool } from "../src/lib/db";

async function main() {
  const { runMigrations } = await getMigrations(authSchemaOptions);
  await runMigrations();

  await pool.query(
    "CREATE TABLE IF NOT EXISTS app_migration (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())",
  );
  const dir = join(__dirname, "..", "migrations");
  const files = (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort();
  for (const name of files) {
    const { rowCount } = await pool.query("SELECT 1 FROM app_migration WHERE name = $1", [name]);
    if (rowCount) continue;
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(await readFile(join(dir, name), "utf8"));
      await client.query("INSERT INTO app_migration (name) VALUES ($1)", [name]);
      await client.query("COMMIT");
      console.log(`applied ${name}`);
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  }
}

main()
  .then(() => pool.end())
  .catch(async (err) => {
    console.error(err);
    await pool.end();
    process.exit(1);
  });
