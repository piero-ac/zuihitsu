-- Submitted Essays and their Grades. A Grade is final and saved only once it is
-- fully produced, in the same transaction as its Essay.
CREATE TABLE essay (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  learner_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  learner_level text NOT NULL,
  -- The Prompt as it was when written (Target Items, Minimum and Maximum Length).
  prompt jsonb NOT NULL,
  text text NOT NULL,
  submitted_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX essay_learner_id_idx ON essay (learner_id, submitted_at DESC);

CREATE TABLE grade (
  essay_id uuid PRIMARY KEY REFERENCES essay(id) ON DELETE CASCADE,
  -- [{ "id": <Target Item id>, "state": "satisfied" | "attempted" | "missing" }]
  target_items jsonb NOT NULL,
  complete boolean NOT NULL,
  graded_at timestamptz NOT NULL DEFAULT now()
);
