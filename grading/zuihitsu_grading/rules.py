"""Grammar Point Detection Rules over Sudachi's analysis (ADR 0002).

A Detection Rule decides only whether a Grammar Point is *present*; the LLM
judges whether it is used correctly. A rule is one or more *sequences*; the
rule matches if any sequence matches a run of consecutive tokens (split mode C).
The format follows jplens's (https://github.com/charlie-1206/jplens, Apache-2.0),
so its rules can be adapted. A sequence is space-separated elements, one per token:

    しまう          word: equals the token's surface, dictionary form or
                    normalized form (so しまう matches しまっ, じゃう matches ちゃう)
    a|b             alternatives for the same token
    :助動詞         part of speech: equals any of Sudachi's 6 POS fields
    ;連用形         conjugation form starts with this
    て:接続助詞;連用形   all three combined; `:動詞;連用形` alone = any verb in 連用形
                    Alternatives without conditions take those of the nearest
                    alternative to their right: `ない|無い:形容詞` = both adjectives.
    =ず             surface only (ません's ん has dictionary form ず)
    ~過ぎる         suffix of the dictionary or normalized form (食べ過ぎる)
    x?              optional element
    *               any one token except punctuation
    $               end of text or before punctuation (takes no token)
    !思う|見える     the next token is none of these (takes no token)

Rules live in grammar_rules/n5.json etc. with their test sentences; see
docs/agents/dev-notes.md for how to add one.
"""

import json
from dataclasses import dataclass, field
from pathlib import Path

from .analysis import tokenizer

RULES_DIR = Path(__file__).with_name("grammar_rules")

# The gate (ADR 0002): a rule needs this many test sentences, all passing.
MIN_SHOULD_MATCH = 2
MIN_NEAR_MISSES = 1

PUNCTUATION_POS = {"補助記号", "記号", "空白"}


@dataclass(frozen=True)
class DetectionRule:
    id: str  # the OpenJLPT grammar id
    level: str  # "N5" .. "N1"
    pattern: str  # for people, e.g. 〜てしまう
    sequences: tuple[str, ...]
    should_match: tuple[str, ...] = field(default=())
    near_misses: tuple[str, ...] = field(default=())
    derived_from: str | None = None


@dataclass(frozen=True)
class _Token:
    surface: str
    forms: frozenset[str]  # surface, dictionary form, normalized form
    lemmas: tuple[str, str]  # dictionary form, normalized form
    pos: tuple[str, ...]

    @property
    def is_punct(self) -> bool:
        return self.pos[0] in PUNCTUATION_POS


@dataclass(frozen=True)
class _Alt:
    words: frozenset[str] = frozenset()
    suffix: str = ""
    surface_only: bool = False
    pos: str = ""
    form: str = ""

    def match(self, t: _Token) -> bool:
        if self.suffix:
            if not any(len(x) > len(self.suffix) and x.endswith(self.suffix) for x in t.lemmas):
                return False
        elif self.words:
            if not (self.words & ({t.surface} if self.surface_only else t.forms)):
                return False
        if self.pos and self.pos not in t.pos:
            return False
        if self.form and not t.pos[5].startswith(self.form):
            return False
        return True


@dataclass(frozen=True)
class _Element:
    kind: str  # "token", "any", "end", "not"
    alts: tuple[_Alt, ...] = ()
    optional: bool = False

    def match(self, t: _Token) -> bool:
        return any(a.match(t) for a in self.alts)


def _parse_alt(text: str) -> tuple[_Alt, bool]:
    surface_only = text.startswith("=")
    is_suffix = text.startswith("~")
    if surface_only or is_suffix:
        text = text[1:]
    form = ""
    if ";" in text:
        text, form = text.split(";", 1)
    pos = ""
    if ":" in text:
        text, pos = text.split(":", 1)
    has_conditions = bool(pos or form)
    alt = _Alt(
        words=frozenset() if is_suffix or not text else frozenset({text}),
        suffix=text if is_suffix else "",
        surface_only=surface_only,
        pos=pos,
        form=form,
    )
    return alt, has_conditions


def _parse_element(text: str) -> _Element:
    if text == "*":
        return _Element("any")
    if text == "$":
        return _Element("end")
    negative = text.startswith("!")
    if negative:
        text = text[1:]
    optional = text.endswith("?")
    if optional:
        text = text[:-1]
    parsed = [_parse_alt(a) for a in text.split("|")]
    alts: list[_Alt] = []
    inherited: tuple[str, str] = ("", "")
    for alt, has_conditions in reversed(parsed):
        if has_conditions:
            inherited = (alt.pos, alt.form)
        else:
            alt = _Alt(alt.words, alt.suffix, alt.surface_only, *inherited)
        alts.append(alt)
    return _Element("not" if negative else "token", tuple(reversed(alts)), optional)


def _parse_sequence(seq: str) -> tuple[_Element, ...]:
    elements = tuple(_parse_element(e) for e in seq.split())
    if not elements:
        raise ValueError("empty sequence")
    return elements


def _match_at(elements: tuple[_Element, ...], k: int, tokens: list[_Token], i: int) -> bool:
    if k == len(elements):
        return True
    e = elements[k]
    if e.kind == "end":
        return (i == len(tokens) or tokens[i].is_punct) and _match_at(elements, k + 1, tokens, i)
    if e.kind == "not":
        return (i == len(tokens) or not e.match(tokens[i])) and _match_at(elements, k + 1, tokens, i)
    if e.optional and _match_at(elements, k + 1, tokens, i):
        return True
    if i == len(tokens):
        return False
    t = tokens[i]
    ok = not t.is_punct if e.kind == "any" else e.match(t)
    return ok and _match_at(elements, k + 1, tokens, i + 1)


def _analyse(text: str) -> list[_Token]:
    tokens = []
    for m in tokenizer().tokenize(text):
        lemma, norm = m.dictionary_form(), m.normalized_form()
        tokens.append(_Token(m.surface(), frozenset({m.surface(), lemma, norm}), (lemma, norm), tuple(m.part_of_speech())))
    return tokens


def _matches(rule: DetectionRule, tokens: list[_Token]) -> bool:
    for seq in rule.sequences:
        elements = _parse_sequence(seq)
        if any(_match_at(elements, 0, tokens, i) for i in range(len(tokens) + 1)):
            return True
    return False


def detect_grammar(text: str, rules: list[DetectionRule]) -> set[str]:
    """Returns the ids of the rules whose Grammar Point appears in `text`."""
    tokens = _analyse(text)
    return {r.id for r in rules if _matches(r, tokens)}


def gate_failures(rule: DetectionRule) -> list[str]:
    """Why `rule` can't be offered yet; empty if it passes all its test sentences."""
    failures = []
    if len(rule.should_match) < MIN_SHOULD_MATCH:
        failures.append(f"needs at least {MIN_SHOULD_MATCH} should-match sentences")
    if len(rule.near_misses) < MIN_NEAR_MISSES:
        failures.append(f"needs at least {MIN_NEAR_MISSES} near miss")
    try:
        failures += [f"should match: {s}" for s in rule.should_match if not detect_grammar(s, [rule])]
        failures += [f"near miss matched: {s}" for s in rule.near_misses if detect_grammar(s, [rule])]
    except ValueError as e:
        failures.append(f"bad sequence: {e}")
    return failures


@dataclass(frozen=True)
class CuratedGrammarPoint:
    """An entry in a rule file: a Grammar Point chosen from OpenJLPT, with its rule once written."""

    id: str
    level: str
    pattern: str
    wikibooks: str | None  # the Wikibooks JLPT Guide's level for it, None if it isn't listed
    rule: DetectionRule | None
    not_live: str | None  # why it is left out, if it is


def load_curated(rules_dir: Path = RULES_DIR) -> list[CuratedGrammarPoint]:
    """Every curated Grammar Point in rules_dir/n*.json (one file per level)."""
    curated = []
    for path in sorted(rules_dir.glob("n*.json")):
        doc = json.loads(path.read_text(encoding="utf-8"))
        level = doc["level"]
        for g in doc["grammar_points"]:
            r = g.get("rule")
            rule = None
            if r is not None:
                rule = DetectionRule(
                    id=g["id"],
                    level=level,
                    pattern=g["pattern"],
                    sequences=tuple(r["sequences"]),
                    should_match=tuple(r.get("should_match", ())),
                    near_misses=tuple(r.get("near_misses", ())),
                    derived_from=r.get("derived_from"),
                )
            curated.append(
                CuratedGrammarPoint(g["id"], level, g["pattern"], g.get("wikibooks"), rule, g.get("not_live"))
            )
    return curated


@dataclass(frozen=True)
class RuleBook:
    """The rules the service may use: only those that pass the gate are live."""

    live: dict[str, DetectionRule]
    failing: dict[str, list[str]]

    @classmethod
    def load(cls, rules_dir: Path = RULES_DIR) -> "RuleBook":
        live, failing = {}, {}
        for g in load_curated(rules_dir):
            if g.rule is None:
                continue
            failures = gate_failures(g.rule)
            if failures:
                failing[g.id] = failures
            else:
                live[g.id] = g.rule
        return cls(live, failing)
