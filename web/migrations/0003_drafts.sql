-- A Learner's current Prompt and their unsubmitted Essay against it (their Draft).
-- At most one per Learner. Replaced when they start a new Prompt, deleted on submit.
CREATE TABLE draft (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  learner_id text NOT NULL UNIQUE REFERENCES "user"(id) ON DELETE CASCADE,
  learner_level text NOT NULL,
  -- The Prompt the Draft is written against (same shape as essay.prompt).
  prompt jsonb NOT NULL,
  text text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);
