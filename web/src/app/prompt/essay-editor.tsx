"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { checkLength, countLength } from "@/lib/essay-length";
import { saveDraft, startNewPrompt, submitEssay } from "./actions";

/** How long typing must pause before the Draft is saved. */
const AUTOSAVE_DELAY_MS = 500;

type SaveState = "idle" | "saving" | "saved" | "failed";

export function EssayEditor({
  draftId,
  initialText,
  minLength,
  maxLength,
  limitMessage,
}: {
  draftId: string;
  initialText: string;
  minLength: number;
  maxLength: number;
  /** Set when the daily grading limit is reached: Submit is blocked and this explains until when. */
  limitMessage: string | null;
}) {
  const [text, setText] = useState(initialText);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [startingNewPrompt, startNewPromptTransition] = useTransition();
  const [confirmingDiscard, setConfirmingDiscard] = useState(false);
  const busy = pending || startingNewPrompt;
  const savedText = useRef(initialText);
  const autosave = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // Autosave the Draft once typing pauses. Only the latest text's save may report its result.
  useEffect(() => {
    if (text === savedText.current) return;
    setSaveState("saving");
    let current = true;
    autosave.current = setTimeout(async () => {
      try {
        const saved = await saveDraft(draftId, text);
        if (saved) savedText.current = text;
        if (current) setSaveState(saved ? "saved" : "failed");
      } catch {
        if (current) setSaveState("failed");
      }
    }, AUTOSAVE_DELAY_MS);
    return () => {
      current = false;
      clearTimeout(autosave.current);
    };
  }, [draftId, text]);

  const count = countLength(text);
  const length = checkLength(text, minLength, maxLength);

  function submit() {
    setError(null);
    startTransition(async () => {
      // Redirects to the Grade on success, which ends the Draft.
      const result = await submitEssay(draftId, text);
      if (result) setError(result.error);
    });
  }

  /** Only a Draft with something written in it needs confirming before it's discarded. */
  function requestNewPrompt() {
    if (text.trim() === "") newPrompt();
    else setConfirmingDiscard(true);
  }

  function newPrompt() {
    setConfirmingDiscard(false);
    setError(null);
    clearTimeout(autosave.current); // a late save must not land on the discarded Draft
    startNewPromptTransition(async () => {
      // Refreshes the page with the new Draft, which remounts this editor (it's keyed by Draft).
      const failed = await startNewPrompt();
      if (failed) setError(failed);
    });
  }

  return (
    <div className="editor">
      <label htmlFor="essay">Essay</label>
      {/* A plain textarea: works with Japanese IMEs, and the count includes uncommitted composition text. */}
      <textarea
        id="essay"
        name="essay"
        lang="ja"
        rows={12}
        value={text}
        onChange={(e) => setText(e.target.value)}
        readOnly={pending}
      />
      <p className="counter" aria-live="polite" data-testid="length-counter">
        {count} / {minLength}字
      </p>
      <p className="muted save-state">
        {saveState === "saving" && "Saving Draft…"}
        {saveState === "saved" && "Draft saved"}
        {saveState === "failed" && "Draft not saved. Reload the page to continue."}
      </p>
      {length === "too_long" && (
        <p className="warning" role="alert">
          Too long: trim your Essay to {maxLength}字 or fewer.
        </p>
      )}
      <button type="button" onClick={submit} disabled={length !== "ok" || busy || limitMessage !== null}>
        Submit
      </button>
      {limitMessage && (
        <p className="warning" role="note">
          {limitMessage}
        </p>
      )}
      {pending && (
        <p role="status" className="progress">
          <span className="spinner" aria-hidden="true" /> Grading your Essay…
        </p>
      )}
      {error && (
        <p className="warning" role="alert">
          {error}
        </p>
      )}
      <button type="button" onClick={requestNewPrompt} disabled={busy}>
        New Prompt
      </button>
      {confirmingDiscard && (
        <div
          role="alertdialog"
          aria-labelledby="discard-title"
          aria-describedby="discard-description"
          className="confirm"
        >
          <h2 id="discard-title">Discard your Draft?</h2>
          <p id="discard-description">Starting a new Prompt deletes what you have written for this one.</p>
          <div className="confirm-buttons">
            <button type="button" onClick={() => setConfirmingDiscard(false)} autoFocus>
              Keep Draft
            </button>
            <button type="button" className="danger" onClick={newPrompt}>
              Discard Draft
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
