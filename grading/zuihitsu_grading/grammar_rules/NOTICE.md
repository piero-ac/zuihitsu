# Notices for the Grammar Point rule files

## jplens (Apache-2.0)

Detection Rules with `"derived_from": "jplens:<rule id>"` adapt the `seqs` of that
rule in jplens, and have been modified (added sequences, conditions and test
sentences). The rule format is jplens's.

- Source: https://github.com/charlie-1206/jplens, `jplens/jlearn/grammar_rules.py`
  and `jplens/jlearn/grammar_rules_extra.jsonl`, commit `3b5b394e94bad76eb4326751bd9f7db63bb1481e`.
- Copyright 2026 charlie-1206.
- Licensed under the Apache License, Version 2.0: see `LICENSE-jplens` in this directory.

## OpenJLPT (CC BY-SA 4.0)

The `id` and `pattern` of each Grammar Point come from OpenJLPT
(https://github.com/evanclan/OpenJLPT, CC BY-SA 4.0), at the snapshot pinned in
`web/data/openjlpt/manifest.json`.

## Wikibooks (CC BY-SA 4.0)

The `wikibooks` field records the level the Wikibooks JLPT Guide gives the same
pattern (https://en.wikibooks.org/wiki/JLPT_Guide, revisions 4567610 for N5,
4567607 for N4 and 3651568 for N3), used only as a cross-check. No text is
copied from it.
