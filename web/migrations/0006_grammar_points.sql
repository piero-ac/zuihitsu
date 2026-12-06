-- OpenJLPT Grammar Points (ADR 0001), loaded by `pnpm --filter web db:import-openjlpt`
-- with the vocab and kanji. CC BY-SA 4.0. Like vocab_item, rows are upserted by
-- OpenJLPT's stable id and marked retired, never deleted.
-- Every OpenJLPT Grammar Point is imported; only those the grading service
-- reports live (a curated Detection Rule that passes its test sentences) are
-- offered in Prompts.

CREATE TABLE grammar_point (
  id text PRIMARY KEY,               -- OpenJLPT's stable slug, e.g. 'te-iru'
  pattern text NOT NULL,             -- e.g. '〜ている'
  meaning text NOT NULL,             -- '; '-separated English glosses
  formation text NOT NULL,           -- how it attaches, e.g. 'Verb-te + いる'
  level text NOT NULL,               -- 'N5' .. 'N1'
  retired boolean NOT NULL DEFAULT false,
  snapshot text NOT NULL             -- OpenJLPT commit it was last seen in
);
CREATE INDEX grammar_point_level_idx ON grammar_point (level) WHERE NOT retired;

ALTER TABLE openjlpt_import ADD COLUMN grammar_count integer NOT NULL DEFAULT 0;
