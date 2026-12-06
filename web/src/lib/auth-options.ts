import type { BetterAuthOptions } from "better-auth";
import { pool } from "./db";

/**
 * Auth options that shape the database schema. Shared by the running app
 * (src/lib/auth.ts) and the migration script (scripts/migrate.ts).
 */
export const authSchemaOptions = {
  database: pool,
  user: {
    additionalFields: {
      // Set only through the Learner Level server action, never by the client API.
      learnerLevel: { type: "string", required: false, input: false },
    },
  },
} satisfies BetterAuthOptions;
