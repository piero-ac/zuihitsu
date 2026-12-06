import { Pool } from "pg";

declare global {
  var __zuihitsuPool: Pool | undefined;
}

/** One shared pool per process (survives Next dev hot reloads). */
export const pool: Pool =
  globalThis.__zuihitsuPool ??
  (globalThis.__zuihitsuPool = new Pool({ connectionString: process.env.DATABASE_URL }));
