/** Target Items (GLOSSARY): the domain types shared by Prompts, grading and Prompt proposal. */

/** A Vocab Item as a Target Item. Shape follows OpenJLPT vocab entries. */
export type VocabItem = {
  kind: "vocab";
  id: string;
  word: string;
  reading: string;
  otherForms: string[];
  meaning: string;
};

/** A Grammar Point as a Target Item. Shape follows OpenJLPT grammar entries. */
export type GrammarPoint = {
  kind: "grammar";
  id: string;
  pattern: string;
  meaning: string;
  /** How it attaches, e.g. "Verb-te + いる". */
  formation: string;
};

export type TargetItem = GrammarPoint | VocabItem;

/** How a Target Item fared in a Grade (GLOSSARY: Satisfied, Attempted, Missing). */
export type TargetItemState = "satisfied" | "attempted" | "missing";
