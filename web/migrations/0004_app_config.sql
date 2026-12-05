-- App-wide settings an admin can change without a deploy. One row per key.
CREATE TABLE app_config (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- How many Essays each Learner can have graded per (UTC) day.
INSERT INTO app_config (key, value) VALUES ('daily_grading_limit', '5');

-- One row per successful grading, for the daily limit. Kept apart from `essay`
-- so that deleting an Essay doesn't give the grading back. Failed gradings
-- are never recorded.
CREATE TABLE grading_usage (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  learner_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  graded_at timestamptz NOT NULL
);
CREATE INDEX grading_usage_learner_idx ON grading_usage (learner_id, graded_at);
