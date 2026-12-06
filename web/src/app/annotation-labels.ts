import type { AnnotationCategory } from "@/lib/grading";

export const CATEGORY_LABEL: Record<AnnotationCategory, string> = {
  particle: "Particle",
  conjugation: "Conjugation",
  word_choice: "Word choice",
  kanji_spelling: "Kanji/spelling",
  politeness_level: "Politeness level",
  naturalness: "Naturalness",
};

export const SEVERITY_LABEL = { error: "Error", suggestion: "Suggestion" } as const;
