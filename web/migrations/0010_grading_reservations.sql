-- A Submit reserves its grading before calling the grading service, so two
-- Submits racing for the last grading of the day can't both get one. A
-- reservation is a grading_usage row with `reserved_until` set: saving the
-- Grade confirms it (sets it to null), and a failed grading deletes it. One
-- left behind by a crash stops counting once `reserved_until` passes.
ALTER TABLE grading_usage ADD COLUMN reserved_until timestamptz;
