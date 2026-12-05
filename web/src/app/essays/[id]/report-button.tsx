"use client";

import { useId, useState, useTransition } from "react";
import { reportAnnotationAction } from "./actions";

/**
 * "Report" on an Annotation: opens a small form with an optional comment.
 * Once sent, the page re-renders with the "Reported" marker instead.
 */
export function ReportButton({ annotationId }: { annotationId: string }) {
  const [open, setOpen] = useState(false);
  const [comment, setComment] = useState("");
  const [pending, startTransition] = useTransition();
  const commentId = useId();

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)}>
        Report
      </button>
    );
  }
  return (
    <form
      className="report-form"
      aria-label="Report this Annotation"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(() => reportAnnotationAction(annotationId, comment));
      }}
    >
      <p className="muted">Think this Annotation is wrong? Reporting it doesn&apos;t change your Grade.</p>
      <label htmlFor={commentId}>Comment (optional)</label>
      <textarea id={commentId} rows={2} maxLength={2000} value={comment} onChange={(e) => setComment(e.target.value)} />
      <div className="confirm-buttons">
        <button type="submit" disabled={pending}>
          Send Report
        </button>
        <button type="button" disabled={pending} onClick={() => setOpen(false)}>
          Cancel
        </button>
      </div>
    </form>
  );
}
