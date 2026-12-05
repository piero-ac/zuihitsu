import Link from "next/link";
import { requireLearnerWithLevel } from "@/lib/auth";
import { SignOutButton } from "../sign-out-button";

/** Placeholder until the Prompt slice (#3) lands. */
export default async function PromptPage() {
  const learner = await requireLearnerWithLevel();
  return (
    <>
      <h1>Your Prompt</h1>
      <p>
        Learner Level: {learner.learnerLevel} (<Link href="/level">Change Learner Level</Link>)
      </p>
      <p className="muted">Prompts are coming soon.</p>
      <SignOutButton />
    </>
  );
}

// Auth-gated: redirects depend on the session, so there is no static shell.
export const instant = false;
