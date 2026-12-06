"use client";

import { useActionState } from "react";
import { saveDailyLimitAction, type LimitFormState } from "./actions";

export function DailyLimitForm({ limit }: { limit: number }) {
  const [state, formAction, pending] = useActionState<LimitFormState, FormData>(saveDailyLimitAction, {
    status: "idle",
  });
  return (
    <form action={formAction}>
      <label>
        Gradings per Learner per day{" "}
        <input type="number" name="limit" step={1} defaultValue={limit} required />
      </label>
      <button type="submit" disabled={pending}>
        Save
      </button>
      {state.status === "saved" && <p role="status">Saved. The limit is now {state.limit}.</p>}
      {state.status === "error" && (
        <p role="alert" className="warning">
          {state.message}
        </p>
      )}
    </form>
  );
}
