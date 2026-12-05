-- The rest of a Grade: Overall Feedback, the padding flag, and Annotations.

ALTER TABLE grade
  ADD COLUMN overall_feedback text NOT NULL DEFAULT '',
  -- The LLM flagged padding, repetition or filler; such an Essay is not Complete.
  ADD COLUMN padding_flagged boolean NOT NULL DEFAULT false,
  ADD COLUMN padding_explanation text;

-- One row per Annotation, so each has a stable id (Reports will point at it).
CREATE TABLE annotation (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  essay_id uuid NOT NULL REFERENCES grade(essay_id) ON DELETE CASCADE,
  -- Order within the Grade (by position in the Essay).
  position integer NOT NULL,
  -- Code-point offsets into essay.text, end exclusive.
  start_offset integer NOT NULL,
  end_offset integer NOT NULL,
  category text NOT NULL CHECK (category IN
    ('particle', 'conjugation', 'word_choice', 'kanji_spelling', 'politeness_level', 'naturalness')),
  severity text NOT NULL CHECK (severity IN ('error', 'suggestion')),
  explanation text NOT NULL,
  -- [{ "text": str, "aboveLevel": bool }], at least one.
  alternatives jsonb NOT NULL,
  UNIQUE (essay_id, position)
);
