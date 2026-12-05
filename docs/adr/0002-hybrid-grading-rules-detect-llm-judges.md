# Hybrid grading: rules detect Target Items, an LLM judges them

An Essay is graded once, on submit. A morphological analyser (Sudachi, server-side) and a hand-checked Detection Rule per Grammar Point decide whether each Target Item is *present*; vocab is matched by dictionary form. An LLM then decides whether present items are used correctly, writes the Annotations and Alternatives, and produces the Overall Feedback. We chose this over LLM-only grading so that "present or not" is repeatable and explainable, and the Target Item History can be trusted. LLMs are inconsistent, and sometimes claim a pattern is there when it isn't.

## Rules

- **Satisfied** requires both: a Detection Rule finds the item, and the LLM judges it correct and natural.
- The LLM may upgrade **Missing** to **Attempted** when the Learner clearly tried the item but broke its form so badly the rule didn't match. It may never upgrade anything to Satisfied by itself.
- A Grammar Point is only offered as a Target Item once its Detection Rule passes its test sentences, including near misses (e.g. 「本を箱にしまった」 must not match 〜てしまう).

## Considered options

- **LLM-only**: no rules to write, but results aren't repeatable and presence can be hallucinated.
- **Rules-only**: deterministic, but can't judge naturalness or write feedback.
- **Browser-side Kuromoji for live hints**: dropped along with live hints. Grading happens only on submit.
