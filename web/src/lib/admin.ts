import { notFound } from "next/navigation";
import { currentLearner, type Learner } from "./auth";

/**
 * The admin allow-list: `ADMIN_EMAILS`, comma-separated, compared case-insensitively.
 * Unset or empty means nobody is an admin.
 */
function adminEmails(): Set<string> {
  return new Set(
    (process.env.ADMIN_EMAILS ?? "")
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean),
  );
}

export function isAdmin(email: string): boolean {
  return adminEmails().has(email.trim().toLowerCase());
}

/**
 * For the admin page and its actions: anyone not signed in as an allow-listed
 * admin gets a 404, so the page doesn't reveal that it exists.
 */
export async function requireAdmin(): Promise<Learner> {
  const learner = await currentLearner();
  if (!learner || !isAdmin(learner.email)) notFound();
  return learner;
}
