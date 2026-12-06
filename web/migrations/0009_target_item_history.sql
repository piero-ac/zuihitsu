-- Target Item History (GLOSSARY): how each Target Item fared in a Learner's graded Essays,
-- one row per Target Item per Grade. Prompt proposal reads it. Derived from an Essay, so it
-- goes when the Essay (or the Learner) is deleted.
CREATE TABLE target_item_history (
  essay_id uuid NOT NULL REFERENCES essay(id) ON DELETE CASCADE,
  learner_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  item_id text NOT NULL,             -- grammar_point.id or vocab_item.id
  state text NOT NULL,               -- 'satisfied' | 'attempted' | 'missing'
  graded_at timestamptz NOT NULL,    -- the app clock's time of grading
  PRIMARY KEY (essay_id, item_id)
);
CREATE INDEX target_item_history_learner_idx ON target_item_history (learner_id, graded_at DESC);

-- Essays graded before this table existed.
INSERT INTO target_item_history (essay_id, learner_id, item_id, state, graded_at)
SELECT e.id, e.learner_id, t->>'id', t->>'state', g.graded_at
  FROM essay e JOIN grade g ON g.essay_id = e.id, jsonb_array_elements(g.target_items) t
ON CONFLICT DO NOTHING;

-- Target Items swapped out of the Draft's Prompt, so swapping again doesn't bring them straight back.
ALTER TABLE draft ADD COLUMN swapped_out text[] NOT NULL DEFAULT '{}';
