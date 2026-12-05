"use client";

import { useState, useTransition } from "react";

/**
 * A destructive button that asks first: clicking it shows `question` with a
 * confirm and a Cancel button, and only the confirm runs `action`.
 */
export function ConfirmButton({
  label,
  question,
  confirmLabel,
  action,
}: {
  label: string;
  question: string;
  confirmLabel: string;
  action: () => Promise<void>;
}) {
  const [asking, setAsking] = useState(false);
  const [pending, startTransition] = useTransition();

  if (!asking) {
    return (
      <button type="button" onClick={() => setAsking(true)}>
        {label}
      </button>
    );
  }
  return (
    <div role="alertdialog" aria-label={label} className="confirm">
      <p>{question}</p>
      <div className="confirm-buttons">
        <button type="button" className="danger" disabled={pending} onClick={() => startTransition(action)}>
          {confirmLabel}
        </button>
        <button type="button" disabled={pending} onClick={() => setAsking(false)}>
          Cancel
        </button>
      </div>
    </div>
  );
}
