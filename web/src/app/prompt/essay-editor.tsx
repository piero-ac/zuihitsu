"use client";

import { useState, useTransition } from "react";
import { checkLength, countLength } from "@/lib/essay-length";
import { submitEssay } from "./actions";

export function EssayEditor({
  minLength,
  maxLength,
  limitMessage,
}: {
  minLength: number;
  maxLength: number;
  /** Set when the daily grading limit is reached: Submit is blocked and this explains until when. */
  limitMessage: string | null;
}) {
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const count = countLength(text);
  const length = checkLength(text, minLength, maxLength);

  function submit() {
    setError(null);
    startTransition(async () => {
      // Redirects to the Grade on success.
      const result = await submitEssay(text);
      if (result) setError(result.error);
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
      {length === "too_long" && (
        <p className="warning" role="alert">
          Too long: trim your Essay to {maxLength}字 or fewer.
        </p>
      )}
      <button type="button" onClick={submit} disabled={length !== "ok" || pending || limitMessage !== null}>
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
    </div>
  );
}
