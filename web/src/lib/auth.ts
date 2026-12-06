import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { magicLink } from "better-auth/plugins/magic-link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { authSchemaOptions } from "./auth-options";
import { pool } from "./db";
import { sendEmail } from "./email";
import { isSupportedLearnerLevel, type LearnerLevel } from "./learner-level";

const googleClientId = process.env.GOOGLE_CLIENT_ID;
const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET;

/** Google sign-in is offered only when its OAuth client is configured. */
export const googleSignInEnabled = Boolean(googleClientId && googleClientSecret);

export const auth = betterAuth({
  ...authSchemaOptions,
  socialProviders:
    googleClientId && googleClientSecret
      ? { google: { clientId: googleClientId, clientSecret: googleClientSecret } }
      : {},
  plugins: [
    magicLink({
      sendMagicLink: async ({ email, url }) => {
        await sendEmail({
          to: email,
          subject: "Sign in to Zuihitsu",
          text: `Follow this link to sign in to Zuihitsu:\n\n${url}\n\nIf you didn't ask for this, ignore this email.`,
        });
      },
    }),
    nextCookies(), // must stay last
  ],
});

export type Learner = {
  id: string;
  email: string;
  learnerLevel: LearnerLevel | null;
};

export async function currentLearner(): Promise<Learner | null> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return null;
  const { id, email, learnerLevel } = session.user;
  return { id, email, learnerLevel: isSupportedLearnerLevel(learnerLevel) ? learnerLevel : null };
}

/** For Learner pages: signed-out visitors go to sign-in. */
export async function requireLearner(): Promise<Learner> {
  const learner = await currentLearner();
  if (!learner) redirect("/sign-in");
  return learner;
}

/** For pages that need a Learner Level: Learners without one choose it first. */
export async function requireLearnerWithLevel(): Promise<Learner & { learnerLevel: LearnerLevel }> {
  const learner = await requireLearner();
  if (!learner.learnerLevel) redirect("/level");
  return { ...learner, learnerLevel: learner.learnerLevel };
}

/**
 * Permanently deletes the signed-in Learner and everything of theirs, then signs
 * them out. Every table holding a Learner's data references `"user"(id)` (directly,
 * or through `essay`) with `ON DELETE CASCADE`, so one delete removes it all:
 * sessions, sign-in accounts, Essays, Grades, Drafts, Target Item History.
 */
export async function deleteLearnerAccount(learnerId: string): Promise<void> {
  await pool.query('DELETE FROM "user" WHERE id = $1', [learnerId]);
  // The session row went with the user; this clears the session cookies.
  await auth.api.signOut({ headers: await headers() }).catch(() => undefined);
}

export async function setLearnerLevel(learnerId: string, level: LearnerLevel) {
  const ctx = await auth.$context;
  await ctx.internalAdapter.updateUser(learnerId, { learnerLevel: level });
}
