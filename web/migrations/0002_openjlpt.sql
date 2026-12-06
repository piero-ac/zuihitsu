-- OpenJLPT data (ADR 0001), loaded by `pnpm --filter web db:import-openjlpt`
-- from the pinned snapshot in web/data/openjlpt. CC BY-SA 4.0.
-- Rows are upserted by OpenJLPT's stable id and never deleted: an entry that
-- drops out of a newer snapshot is marked retired, so saved Essays and Target
-- Item History that refer to it stay valid.

CREATE TABLE vocab_item (
  id text PRIMARY KEY,               -- OpenJLPT's stable 10-hex id
  word text NOT NULL,
  reading text NOT NULL,             -- kana
  other_forms text[] NOT NULL DEFAULT '{}',
  meanings text[] NOT NULL,
  level text NOT NULL,               -- 'N5' .. 'N1'
  pos text[] NOT NULL DEFAULT '{}',  -- JMdict codes
  retired boolean NOT NULL DEFAULT false,
  snapshot text NOT NULL             -- OpenJLPT commit it was last seen in
);
CREATE INDEX vocab_item_level_idx ON vocab_item (level) WHERE NOT retired;

CREATE TABLE kanji (
  character text PRIMARY KEY,
  level text NOT NULL,
  meanings text[] NOT NULL,
  onyomi text[] NOT NULL DEFAULT '{}',
  kunyomi text[] NOT NULL DEFAULT '{}',
  retired boolean NOT NULL DEFAULT false,
  snapshot text NOT NULL
);

-- One row per import run, so you can tell which snapshot the database holds.
CREATE TABLE openjlpt_import (
  snapshot text NOT NULL,
  vocab_count integer NOT NULL,
  kanji_count integer NOT NULL,
  imported_at timestamptz NOT NULL DEFAULT now()
);
