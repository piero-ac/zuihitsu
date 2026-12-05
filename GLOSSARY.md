# Zuihitsu

A writing practice app where Japanese learners write essays that must use specific grammar and vocabulary, and receive graded feedback on them.

## Language

### Writing

**Learner**:
A person practising Japanese writing in the app.
_Avoid_: User, student

**Learner Level**:
The JLPT level (N5–N1) a Learner has chosen for themselves. It can be changed at any time.
_Avoid_: Rank, grade

**Target Item History**:
A record, per Learner, of how each Target Item fared in their graded Essays.
_Avoid_: Progress, SRS

**Politeness Level**:
The register an Essay must be written in, either polite (です/ます) or plain. Set by the Prompt.
_Avoid_: Formality, tone

**Prompt**:
The brief a Learner writes against: a set of Target Items, an optional Topic, and a Minimum Length.
_Avoid_: Assignment, challenge, exercise

**Topic**:
A suggested subject for an Essay (e.g. "your last weekend"). Optional; the Learner may ignore it.
_Avoid_: Theme, question

**Essay**:
The Japanese text a Learner writes in response to a Prompt.
_Avoid_: Submission, composition, answer

**Minimum Length**:
The fewest characters (文字) an Essay must contain, excluding whitespace and punctuation. Set per JLPT level.
_Avoid_: Word count

**Maximum Length**:
The most characters an Essay may contain, measured like the Minimum Length, at roughly three times it.

**Draft**:
An Essay that has not been submitted yet. A Learner has at most one, and it is discarded when they start a new Prompt.
_Avoid_: Work in progress, unsaved essay

### Target Items

**Target Item**:
A Grammar Point or Vocab Item that a Prompt requires the Essay to use.
_Avoid_: Requirement, keyword

**Grammar Point**:
A Japanese grammatical pattern (e.g. 〜てしまう) that can be a Target Item.
_Avoid_: Grammar rule, structure

**Vocab Item**:
A Japanese word (e.g. 旅行) that can be a Target Item.
_Avoid_: Word, term

**Detection Rule**:
A pattern over an Essay's analysed words that decides whether a Grammar Point is present. It says nothing about whether the Grammar Point is used correctly.
_Avoid_: Grammar rule, matcher

**Satisfied**:
A Target Item used correctly and naturally in the Essay.

**Attempted**:
A Target Item present in the Essay but used incorrectly or unnaturally.
_Avoid_: Partial, failed

**Missing**:
A Target Item that does not appear in the Essay.

**Complete**:
An Essay that meets the Minimum Length and has every Target Item Satisfied.
_Avoid_: Passed, finished

### Grading

**Grade**:
The final result of grading an Essay: the state of each Target Item, the Annotations, the Overall Feedback, and whether the Essay is Complete. A Grade is final; the Essay is not revised.
_Avoid_: Score, mark, result

**Annotation**:
A highlighted span of an Essay with a category, a short explanation and one or more Alternatives.
_Avoid_: Error (as the general term), comment, correction

**Error**:
An Annotation for something incorrect. Only Errors can stop a Target Item being Satisfied.
_Avoid_: Mistake

**Suggestion**:
An Annotation for something correct that could be more natural or more expressive.
_Avoid_: Tip, warning

**Alternative**:
A replacement for an annotated span, written at or below the Learner Level unless it is labelled as above level.
_Avoid_: Fix, correction

**Overall Feedback**:
Prose about the whole Essay: strengths, recurring patterns, and one or two things to focus on next.
_Avoid_: Summary, review

**Report**:
A Learner's flag that an Annotation may itself be wrong. It does not change the Grade.
_Avoid_: Dispute, appeal
