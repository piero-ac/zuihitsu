import Link from "next/link";
import { requireLearnerWithLevel } from "@/lib/auth";
import { now } from "@/lib/clock";
import { gradingAllowance, limitReachedMessage } from "@/lib/daily-limit";
import { currentDraft } from "@/lib/drafts";
import { SignOutButton } from "../sign-out-button";
import { EssayEditor } from "./essay-editor";

export default async function PromptPage() {
  const learner = await requireLearnerWithLevel();
  const draft = await currentDraft(learner.id, learner.learnerLevel);
  const { prompt } = draft;
  const grammarPoints = prompt.targetItems.filter((i) => i.kind === "grammar");
  const vocabItems = prompt.targetItems.filter((i) => i.kind === "vocab");
  const at = await now();
  const allowance = await gradingAllowance(learner.id, at);
  const limitMessage = allowance.left === 0 ? limitReachedMessage(allowance, at) : null;
  return (
    <>
      <h1>Your Prompt</h1>
      <p>
        Learner Level: {learner.learnerLevel} (<Link href="/level">Change Learner Level</Link>)
      </p>
      <nav aria-label="Learner">
        <Link href="/essays">Your Essays</Link> · <Link href="/account">Account</Link>
      </nav>
      <p className="allowance">
        Gradings left today: {allowance.left} of {allowance.limit}
      </p>
      <div className="writing">
        {/* Sticky, so the Prompt stays visible while writing. */}
        <aside className="prompt" aria-label="Prompt">
          {grammarPoints.length > 0 && (
            <>
              <h2>Use these Grammar Points</h2>
              <ul aria-label="Grammar Points">
                {grammarPoints.map((item) => (
                  <li key={item.id}>
                    <span lang="ja">{item.pattern}</span>{" "}
                    <span className="muted" lang="ja">
                      ({item.formation})
                    </span>{" "}
                    {item.meaning}
                  </li>
                ))}
              </ul>
            </>
          )}
          <h2>Use these Vocab Items</h2>
          <ul aria-label="Vocab Items">
            {vocabItems.map((item) => (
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
        {/* Keyed by Draft, so a new Prompt (or a cached copy of this page) remounts with the saved text. */}
        <EssayEditor
          key={draft.id}
          draftId={draft.id}
          initialText={draft.text}
          minLength={prompt.minLength}
          maxLength={prompt.maxLength}
          limitMessage={limitMessage}
        />
      </div>
      <SignOutButton />
    </>
  );
}

// Auth-gated: redirects depend on the session, so there is no static shell.
export const instant = false;
