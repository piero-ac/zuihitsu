import Link from "next/link";
import { requireLearnerWithLevel } from "@/lib/auth";
import { promptFor } from "@/lib/prompt";
import { SignOutButton } from "../sign-out-button";
import { EssayEditor } from "./essay-editor";

export default async function PromptPage() {
  const learner = await requireLearnerWithLevel();
  const prompt = await promptFor(learner.id, learner.learnerLevel);
  return (
    <>
      <h1>Your Prompt</h1>
      <p>
        Learner Level: {learner.learnerLevel} (<Link href="/level">Change Learner Level</Link>)
      </p>
      <nav aria-label="Learner">
        <Link href="/essays">Your Essays</Link> · <Link href="/account">Account</Link>
      </nav>
      <div className="writing">
        {/* Sticky, so the Prompt stays visible while writing. */}
        <aside className="prompt" aria-label="Prompt">
          <h2>Use these Vocab Items</h2>
          <ul>
            {prompt.targetItems.map((item) => (
              <li key={item.id}>
                <span lang="ja">{item.word}</span> <span className="muted">({item.reading})</span>{" "}
                {item.meaning}
              </li>
            ))}
          </ul>
          <p>
            Minimum Length: {prompt.minLength}字
            <br />
            Maximum Length: {prompt.maxLength}字
          </p>
        </aside>
        <EssayEditor minLength={prompt.minLength} maxLength={prompt.maxLength} />
      </div>
      <SignOutButton />
    </>
  );
}

// Auth-gated: redirects depend on the session, so there is no static shell.
export const instant = false;
