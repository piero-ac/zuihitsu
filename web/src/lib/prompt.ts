import type { LearnerLevel } from "./learner-level";

/** A Vocab Item as a Target Item (GLOSSARY). Shape follows OpenJLPT vocab entries. */
export type VocabItem = {
  kind: "vocab";
  id: string;
  word: string;
  reading: string;
  otherForms: string[];
  meaning: string;
};

export type TargetItem = VocabItem;

export type Prompt = {
  targetItems: TargetItem[];
  minLength: number;
  maxLength: number;
};

/** Minimum Length per Learner Level (to be tuned). Maximum Length is about 3x. */
const MIN_LENGTH: Record<LearnerLevel, number> = { N5: 100, N4: 200, N3: 300, N2: 400, N1: 500 };

/** Hard-coded until Prompt proposal (#9) and the OpenJLPT import (#4) land. Placeholder ids: #4 switches to OpenJLPT ids. */
const VOCAB_ITEMS: VocabItem[] = [
  { kind: "vocab", id: "ryokou", word: "旅行", reading: "りょこう", otherForms: [], meaning: "travel, trip" },
  { kind: "vocab", id: "taberu", word: "食べる", reading: "たべる", otherForms: [], meaning: "to eat" },
  { kind: "vocab", id: "shashin", word: "写真", reading: "しゃしん", otherForms: [], meaning: "photograph" },
  { kind: "vocab", id: "tomodachi", word: "友達", reading: "ともだち", otherForms: [], meaning: "friend" },
];

export function promptFor(level: LearnerLevel): Prompt {
  const minLength = MIN_LENGTH[level];
  return { targetItems: VOCAB_ITEMS, minLength, maxLength: minLength * 3 };
}
