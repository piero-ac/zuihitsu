/** JLPT levels from easiest to hardest. See GLOSSARY.md "Learner Level". */
export const LEARNER_LEVELS = ["N5", "N4", "N3", "N2", "N1"] as const;
export type LearnerLevel = (typeof LEARNER_LEVELS)[number];

/** N2 and N1 wait until their Grammar Points have tested Detection Rules. */
export const SUPPORTED_LEARNER_LEVELS: readonly LearnerLevel[] = ["N5", "N4", "N3"];

export function isSupportedLearnerLevel(value: unknown): value is LearnerLevel {
  return SUPPORTED_LEARNER_LEVELS.includes(value as LearnerLevel);
}
