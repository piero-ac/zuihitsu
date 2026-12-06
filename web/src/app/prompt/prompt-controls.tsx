"use client";

import { useState, useTransition } from "react";
import type { PolitenessLevel } from "@/lib/prompt";
import { choosePolitenessLevel, swapTargetItem } from "./actions";

/** Swaps one Target Item for another of the same kind from the same pool. */
export function SwapButton({ draftId, itemId, label }: { draftId: string; itemId: string; label: string }) {
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  return (
    <>
      <button
        type="button"
        className="swap"
        aria-label={`Swap ${label}`}
        disabled={pending}
        onClick={() => {
          setMessage(null);
          startTransition(async () => setMessage(await swapTargetItem(draftId, itemId)));
        }}
      >
        Swap
      </button>
      {message && (
        <span role="status" className="muted">
          {" "}
          {message}
        </span>
      )}
    </>
  );
}

/** Lets an N3 (or higher) Learner choose polite or plain form before writing. */
export function PolitenessChoice({ draftId, value }: { draftId: string; value: PolitenessLevel }) {
  const [pending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);
  const [chosen, setChosen] = useState(value);
  function choose(level: PolitenessLevel) {
    setFailed(false);
    setChosen(level);
    startTransition(async () => {
      if (!(await choosePolitenessLevel(draftId, level))) setFailed(true);
    });
  }
  return (
    <fieldset className="politeness" disabled={pending}>
      <legend>Politeness Level</legend>
      <label>
        <input type="radio" name="politeness" checked={chosen === "polite"} onChange={() => choose("polite")} /> Polite
        (<span lang="ja">です/ます</span>)
      </label>{" "}
      <label>
        <input type="radio" name="politeness" checked={chosen === "plain"} onChange={() => choose("plain")} /> Plain (
        <span lang="ja">だ/である</span>)
      </label>
      {failed && (
        <p role="alert" className="warning">
          Your choice couldn&apos;t be saved. Reload the page to continue.
        </p>
      )}
    </fieldset>
  );
}
