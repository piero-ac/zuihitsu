import Link from "next/link";
import { requireLearnerWithLevel } from "@/lib/auth";
import { now } from "@/lib/clock";
import { gradingAllowance, limitReachedMessage } from "@/lib/daily-limit";
import { currentDraft, type Draft } from "@/lib/drafts";
import { GradingServiceUnavailable } from "@/lib/grading";
import { learnerChoosesPoliteness, politenessLevelOf } from "@/lib/prompt";
import { SignOutButton } from "../sign-out-button";
import { EssayEditor } from "./essay-editor";
import { PolitenessChoice, SwapButton } from "./prompt-controls";

export default async function PromptPage() {
  const learner = await requireLearnerWithLevel();
  const at = await now();
  let draft: Draft;
  try {
    draft = await currentDraft(learner.id, learner.learnerLevel, at);
  } catch (err) {
    if (err instanceof GradingServiceUnavailable) return <PromptUnavailable />;
    throw err;
  }
  const { prompt } = draft;
  const politenessLevel = politenessLevelOf(prompt);
  const grammarPoints = prompt.targetItems.filter((i) => i.kind === "grammar");
  const vocabItems = prompt.targetItems.filter((i) => i.kind === "vocab");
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
                    {item.meaning} <SwapButton draftId={draft.id} itemId={item.id} label={item.pattern} />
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
                {item.meaning} <SwapButton draftId={draft.id} itemId={item.id} label={item.word} />
              </li>
            ))}
          </ul>
          {prompt.topic && (
            <p>
              Topic (optional): {prompt.topic}
              <br />
              <span className="muted">Write about anything you like; the Topic doesn&apos;t affect your Grade.</span>
            </p>
          )}
          {learnerChoosesPoliteness(draft.learnerLevel) ? (
            <PolitenessChoice key={draft.id} draftId={draft.id} value={politenessLevel} />
          ) : (
            <p>
              Politeness Level: polite (<span lang="ja">です/ます</span>)
            </p>
          )}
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

/** No Draft and no Prompt could be made: the grading service, which says which Grammar Points can be offered, is unreachable. */
function PromptUnavailable() {
  return (
    <>
      <h1>Your Prompt</h1>
      <p role="alert" className="warning">
        We couldn&apos;t prepare your Prompt. Please try again in a moment.
      </p>
      <p>
        <a href="/prompt">Try again</a>
      </p>
      <nav aria-label="Learner">
        <Link href="/essays">Your Essays</Link> · <Link href="/account">Account</Link>
      </nav>
      <SignOutButton />
    </>
  );
}

// Submit (a Server Action on this page) waits for grading: up to two LLM calls of 120 s each
// (one retry), about 4 minutes, and the grading client gives up at 300 s. See docs/deploy.md.
export const maxDuration = 300;

// Auth-gated: redirects depend on the session, so there is no static shell.
export const instant = false;
