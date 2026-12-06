-- A Learner's flag that an Annotation may itself be wrong. It never changes the Grade.
-- At most one per Annotation (only the Essay's Learner can Report it).
-- Goes with the Annotation, so deleting the Essay or the account removes it.
CREATE TABLE report (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  annotation_id uuid NOT NULL UNIQUE REFERENCES annotation(id) ON DELETE CASCADE,
  -- Optional; null when the Learner left no comment.
  comment text,
  reported_at timestamptz NOT NULL DEFAULT now(),
  -- Set when the admin marks the Report reviewed.
  reviewed_at timestamptz
);
CREATE INDEX report_reported_at_idx ON report (reported_at DESC);
