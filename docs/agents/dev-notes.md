# Dev notes

How to run the stack and tests. Keep this current when you change the harness.

## Layout

- `web/`: Next.js app (TypeScript, App Router). Auth, Learner Level, and later Prompts, Drafts, history, Reports, admin.
- `grading/`: the Python grading service (ADR 0003): FastAPI + SudachiPy (core dict), pip/venv in `grading/.venv` (no uv). Also holds `stub_llm.py`, the stub LLM used under E2E.
- `shared/`: data both sides use. `length-cases.json` is the shared Essay length table, run by both unit suites.
- `e2e/`: Playwright suite. It drives the whole stack, so it lives outside `web/`.
- `docker-compose.yml`: test infrastructure (Postgres, Mailpit). The grading service and stub LLM are *not* in Docker: Playwright starts them from `grading/.venv` (the Sudachi dictionary is a ~77 MB download, too slow to rebuild into an image here).
- pnpm workspace at the root (`web`, `e2e`). Use pnpm, not npm.

## Run the E2E suite (one command)

```sh
pnpm e2e            # or ./scripts/e2e.sh; extra args go to `playwright test`
pnpm e2e tests/sign-in.spec.ts --headed
```

From a clean checkout this installs dependencies and the Playwright Chromium, creates or refreshes `grading/.venv` (`scripts/grading-venv.sh`, which reinstalls only when `grading/requirements*.txt` change), runs `docker compose up -d --wait`, then runs Playwright. Playwright:

1. starts the **web servers** (an array in `e2e/playwright.config.ts`): the **stub LLM** on 58101, the **grading service** on 58100 (pointed at the stub via `ANTHROPIC_BASE_URL`), then the **web app**: `db:migrate`, then `next dev` on port 3100 with the env from `e2e/support/env.ts`. It reuses an already-running server locally but never in CI. If you change server env or config, or grading code (uvicorn runs without `--reload`), stop any stale server on 3100/58100/58101. (Playwright launches webServer *before* globalSetup. The migrate step is there because the readiness probe already needs the auth tables.)
2. runs **global setup** (`e2e/support/global-setup.ts`): drops and recreates the `public` schema of `zuihitsu_test`, re-runs `db:migrate`, then `seed()`. Put seed data for later slices there. `seed()` imports the small OpenJLPT fixture in `e2e/fixtures/openjlpt` (see "OpenJLPT data" below), never the real snapshot. Then `warmUp()` loads every route once in a browser, because `next dev` compiles a route on its first request and that used to time out the first sign-ins. **Add new routes to `WARM_UP_PATHS`**; don't raise test timeouts for cold compiles.

Requires Docker running. The registry can be slow from this machine, so the first `pnpm install` may take minutes.

## Run the unit tests

```sh
pnpm test:unit                       # or ./scripts/unit.sh: both suites below
pnpm --filter web test               # Vitest, web/src/**/*.test.ts
(cd grading && .venv/bin/pytest -q)  # pytest, grading/tests (real Sudachi)
```

Unit tests cover only the spec's listed areas: length counting, detection (Vocab Items, every Detection Rule's test sentences, and whole-Essay checks of rules the E2E fixture doesn't offer, in `test_grammar_rules.py`), Target Item state resolution and the other pure Grade-building rule, Annotation severity (`test_annotation_severity.py`), and Prompt proposal (`web/src/lib/prompt-proposal.test.ts`). Everything else is E2E. Two grading service tests go through HTTP and say why in their docstring: `test_service_grammar_points.py` (the Detection Rule gate) and `test_service_auth.py` (the shared-secret boundary, which no Learner can see). Their LLM test doubles are shared in `grading/tests/judges.py` (`JudgeDetectedAsCorrect`, `JudgeThatMustNotBeCalled`). The length counter exists twice (`web/src/lib/essay-length.ts`, `grading/zuihitsu_grading/length.py`), and both suites run `shared/length-cases.json`, so add new cases there and change both implementations together.

## Test conventions

- E2E tests assert only what a Learner or the admin can see and do (roles, labels, visible text). No DB peeking, and no calling the grading service directly.
- Each test signs in a fresh Learner (`uniqueEmail()`), so tests are independent and run in parallel without clearing data.
- Helpers in `e2e/support/learner.ts` are `signInAsNewLearner`, `signInWithLevel(page, "N4")` and `signInByMagicLink(page, email)`.
- Magic links are read from Mailpit's API (`e2e/support/inbox.ts`, `magicLinkSentTo(email, since)`). Pass the time you *requested* the link so a second sign-in never picks up an older email.
- Mailpit UI at http://localhost:58025 to view sent mail by hand.
- The LLM is always the **stub** under E2E (`grading/stub_llm.py`, speaking the Anthropic Messages API). With no script it judges every detected Target Item correct and sees no clear attempts. To script a verdict, call `scriptLlm(essayContains, items, { delayMs, fail })` from `e2e/support/stub-llm.ts` before submitting. Match on text unique to your test, since scripts are global and tests run in parallel. `items: null` keeps the default verdict. `delayMs` keeps the progress indicator on screen long enough to assert on. The options also take `annotations` (LLM format: `quote`, optional `occurrence`, `category`, `severity`, `explanation`, `alternatives: [{ text, above_level }]`), `overallFeedback` ("{politenessLevel}" in it becomes the Politeness Level grading sent, to check it reached grading) and `padding: { flagged, explanation }`. Unscripted, the stub returns no Annotations, a stock Overall Feedback and no padding flag.
- **Stub failures**: `fail: ["malformed", "error"]` makes the next calls for that Essay fail in order (`malformed` is a 200 with no tool call, `error` is a 500), then it answers normally. The grading service retries once, so one failure tests the retry and two make grading fail (a further Submit then succeeds).
- **Controllable clock**: `setClock(page, "2031-03-10T21:30:00Z")` from `e2e/support/clock.ts` sets a `zuihitsu_test_now` cookie, and the web app uses it as "now" for that browser only. It's honoured only when `ZUIHITSU_TEST_CLOCK=1` (set in `e2e/support/env.ts`, never in production). In app code, read time-dependent "now" from `now()` in `web/src/lib/clock.ts`, not `new Date()`. Changing it takes effect on the next request (`page.reload()`). Use a far-off date so the day doesn't depend on when the suite runs. Every stored time the Learner or admin sees (`essay.submitted_at`, `grade.graded_at`, `report.reported_at`/`reviewed_at`, Target Item History, daily usage) is written from `now()`, never a DB default.
- **Grading service faults**: `setGradingFault(page, "unreachable")` or `setGradingFault(page, { notLive: "te-miru" })` from `e2e/support/grading-fault.ts` (and `clearGradingFault`) set a `zuihitsu_test_grading_fault` cookie, for that browser only, honoured only when `ZUIHITSU_TEST_HOOKS=1` (`web/src/lib/test-hooks.ts`). `unreachable` makes the web app's grading client act as if the service were down; `not_live:<id>` acts as if the service had dropped that Grammar Point (not listed as live, and `/grade` answers `422 unknown_grammar_point`). Use them for faults the shared, running grading service can't produce.

## Ports (all overridable, so parallel worktrees don't clash)

| What | Default | Env var |
| --- | --- | --- |
| Postgres (docker) | 54329 | `ZUIHITSU_PG_PORT` |
| Mailpit SMTP | 51025 | `ZUIHITSU_SMTP_PORT` |
| Mailpit UI/API | 58025 | `ZUIHITSU_MAILPIT_PORT` |
| Web under E2E | 3100 | `ZUIHITSU_WEB_PORT` |
| Grading service under E2E | 58100 | `ZUIHITSU_GRADING_PORT` |
| Stub LLM under E2E | 58101 | `ZUIHITSU_STUB_LLM_PORT` |

Set the same vars for both `docker compose` and `pnpm e2e`. Compose's project name is the directory name, so each worktree gets its own containers, but host ports still have to differ.

## Run the app by hand

```sh
docker compose up -d --wait
cp web/.env.example web/.env.local
DATABASE_URL=postgres://zuihitsu:zuihitsu@localhost:54329/zuihitsu_dev pnpm --filter web db:migrate
DATABASE_URL=postgres://zuihitsu:zuihitsu@localhost:54329/zuihitsu_dev pnpm --filter web db:import-openjlpt
pnpm --filter web dev        # http://localhost:3000; magic links show up in Mailpit
```

Postgres data is in tmpfs: `docker compose down` wipes both `zuihitsu_dev` and `zuihitsu_test`.

## Grading service

- Contract (web -> grading): `POST /grade` with `{ essay, learnerLevel, prompt: { minLength, maxLength, targetItems: [{ kind: "vocab", id, word, reading, otherForms } | { kind: "grammar", id, pattern, meaning, formation }] } }`. It returns `{ targetItems: [{ id, state }], complete, annotations: [{ start, end, category, severity, explanation, alternatives: [{ text, aboveLevel }] }], overallFeedback, padding: { flagged, explanation } }` (offsets are code points into the Essay; the prompt may also carry `politenessLevel`, default `polite`), or `422 { error: "length_out_of_range", reason }`, or `422 { error: "unknown_grammar_point", id }` (not live), or `502 { error: "llm_failed" }`. `GET /grammar-points` returns the live Grammar Points (`{ grammarPoints: [{ id, level }] }`). Both need `Authorization: Bearer $GRADING_SHARED_SECRET` (else `401`), so only the web app can call the service. The service won't start without the secret. `/health` stays open. The docstring in `grading/zuihitsu_grading/app.py` is the source of truth. The web client is `web/src/lib/grading.ts` (`GRADING_SERVICE_URL`, `GRADING_SHARED_SECRET`).
- Pipeline (`grading.py`): length check, then `detect_vocab` and `detect_grammar` (Sudachi), then `Judge.judge` (LLM), then `resolve_state` per item. `Judge` (`llm.py`) is the swappable LLM seam. `AnthropicJudge` uses the Messages API with a forced `report_target_items` tool call. Env: `ANTHROPIC_API_KEY`, `ANTHROPIC_BASE_URL`, `GRADING_LLM_MODEL` (default `claude-sonnet-5-5`; check the real model id before production). The last user content block is pure JSON (Essay, level, Politeness Level, items with `detected`), which the stub parses. The tool call also returns Annotations (spans as an exact `quote` + `occurrence`, which `grading.py` turns into offsets, dropping quotes not found in the Essay), `overall_feedback` and `padding`. A padding flag makes the Essay not Complete. Kana is never an Error: the prompt says so, and `resolve_severity()` (`resolution.py`) also enforces it when building the Grade (a `kanji_spelling` Error on an all-kana span becomes a Suggestion). Level-appropriate Alternatives and English explanations and Overall Feedback are prompt instructions only (N2/N1 aren't supported, so there is no Japanese feedback).
- A failed or malformed LLM response (`LlmError`: HTTP error, no tool call, bad tool input) is retried once in `grade_essay`. A second failure is `502 llm_failed`. The web client waits up to 300 s to cover both calls.
- Vocab detection: a Vocab Item matches when its word, reading or `otherForms` equals a token's `dictionary_form` or `normalized_form` (split mode C plus its A sub-units). Readings of 3+ kana also match across tokens in the Essay's kana, because Sudachi mis-segments all-hiragana text (かいしゃ -> か|いしゃ or はか|いしゃ): the match must end on a token boundary and cover at least one whole token, and may start inside the token before (`_reading_spans_tokens` in `detection.py`). So a reading inside one word doesn't count (たかい in あたたかい, おかし in おかしい). Shorter readings (かう) need a token match, so that つかう doesn't count. Known false positive: Sudachi itself reads かいしゃ as か|いしゃ (医者), so 医者 is detected in かいしゃ (a strict xfail test pins it; fixing it needs a kana-word lexicon, and the LLM verdict keeps it from being Satisfied). Not detected: an item inside a compound Sudachi keeps whole (休み in 夏休み).
- Sudachi tokenizers are per-thread (not thread-safe). `sudachipy` and `sudachidict-core` are pinned in `grading/requirements.txt`. Re-run the detection tests when you bump them.
- Run by hand: `./scripts/grading-venv.sh && cd grading && GRADING_SHARED_SECRET=dev-grading-secret ANTHROPIC_API_KEY=... .venv/bin/uvicorn --factory zuihitsu_grading.app:app_from_env --port 8100` (the port and secret that `web/.env.example` expect). Without a key, point it at the stub instead: `.venv/bin/python stub_llm.py --port 58101`, then `ANTHROPIC_BASE_URL=http://127.0.0.1:58101`.

## Grammar Points and Detection Rules

- **Where**: one rule file per level, `grading/zuihitsu_grading/grammar_rules/n5.json`, `n4.json`, `n3.json` (N2/N1 later). Each lists the *curated* Grammar Points for that level (chosen from OpenJLPT, about 30 to 45 each), and each entry gets a Detection Rule when someone writes one. Tickets for different levels touch different files.
- **Live** means the entry has a `rule` and the rule passes the gate: at least 2 `should_match` and 1 `near_misses` sentence, every should-match sentence detected and no near miss detected, against real Sudachi. The grading service runs the gate itself at startup (`RuleBook.load()` in `rules.py`), logs failing rules, and only lists and grades live ones (`GET /grammar-points`; `/grade` answers `422 unknown_grammar_point` for anything else). The web app offers only Grammar Points that the grading service lists, so an untested or failing rule never reaches a Prompt, even if nobody ran the tests. `grading/tests/test_grammar_rules.py` runs the same gate per rule (and is part of `pnpm test:unit`), so a failing rule also fails the suite.
- The web app caches the live list for 5 minutes per server process (`liveGrammarPointIds()` in `web/src/lib/grading.ts`). After changing rules by hand, restart both the grading service and `next dev`. If the list can't be fetched, `liveGrammarPointIds()` throws `GradingServiceUnavailable` and no Prompt is made: `/prompt` shows "We couldn't prepare your Prompt" with Try again, and New Prompt keeps the current Draft. A Draft never holds a Prompt without its Grammar Points.
- A Draft can still hold a Grammar Point the grading service dropped after the Prompt was made. Submit then gets `422 unknown_grammar_point` and tells the Learner which one ("〜てみる is no longer available. Swap it…"); swapping works for an item no longer offered (`proposeSwap` with `swapOutKind`: same kind at the Learner Level, else the level below), and the text is kept.
- **Entry format** (keys in this order):
  ```jsonc
  {
    "id": "te-kara",                 // OpenJLPT grammar id at this level (checked by test_grammar_rules.py)
    "pattern": "〜てから",             // OpenJLPT's pattern, verbatim (checked)
    "wikibooks": "N5",               // the Wikibooks JLPT Guide's level for it, or null if it isn't listed there
    "rule": {
      "sequences": ["て|で:接続助詞 から:格助詞"],
      "derived_from": "jplens:tekara",   // only if adapted from jplens: "jplens:<its rule id>"
      "should_match": ["ご飯を食べてから出かけます。", "..."],
      "near_misses": ["雨だから、家にいます。", "..."]
    }
  }
  ```
  An entry without `rule` is curated but not live yet. If a rule can't be made reliable, leave `rule` out and add `"not_live": "<reason>"` instead.
- **Sequence syntax** is jplens's and is documented at the top of `grading/zuihitsu_grading/rules.py` (word alternatives `a|b`, `:POS`, `;conjugation form`, `?`, `*`, `$`, `!`, `=`, `~`). A word matches a token's surface, dictionary form or normalized form, so one sequence covers conjugated forms. Tokens are Sudachi split mode C. `grading/tests/test_grammar_detection.py` pins the syntax.
- **Levels**: OpenJLPT's level is authoritative (the rule file a Grammar Point is in must be its OpenJLPT level). `wikibooks` records the cross-check (Wikibooks revisions are in `grammar_rules/NOTICE.md`).

### Add a rule

1. Pick an entry without a `rule` in your level's file. Check how Sudachi analyses your sentences:
   `cd grading && .venv/bin/python -c "from sudachipy import Dictionary, SplitMode; t = Dictionary(dict='core').tokenizer(mode=SplitMode.C); [print(m.surface(), m.dictionary_form(), m.normalized_form(), m.part_of_speech()) for m in t.tokenize('本を箱にしまった。')]"`
2. Start from jplens's rule if it has one (`jplens/jlearn/grammar_rules.py` or `grammar_rules_extra.jsonl` at commit `3b5b394`, where the levels are the number after the pattern; jplens levels often differ from OpenJLPT, so go by the rule file you are in). Copy its `seqs` into `sequences`, set `derived_from`, and adapt. jplens rules carry no near misses, so write your own.
3. `should_match`: the common conjugated, polite, negative, past and contracted forms (e.g. ている: ています, ていない, てる, てました). `near_misses`: realistic sentences that share a word or surface with the pattern but aren't it (いる "be somewhere", から "because", 冷たい for 〜たい). For patterns with several meanings (〜ように), add the other uses as near misses.
4. `cd grading && .venv/bin/pytest -q tests/test_grammar_rules.py`. If the rule can't be made reliable, remove `rule` and set `not_live` with the reason.
5. Each level's E2E fixture `e2e/fixtures/openjlpt/grammar/<level>.json` already holds 3 Grammar Points (entries copied verbatim from `web/data/openjlpt/grammar/`; see "OpenJLPT data" below), used by `grammar-points.spec.ts`, `essay.spec.ts`, `grammar-points-n4.spec.ts` and `grammar-points-n3.spec.ts`. If you replace one, update its sha256 in the fixture manifest and those Essays. To check a rule the fixture doesn't offer on a whole Essay, add a unit test in `test_grammar_rules.py` (like the N5 `MUSIC_ESSAY` one), not an E2E test.

## Deploying

See `docs/deploy.md` (Vercel + Fly.io + Neon). The grading service's image is `grading/Dockerfile`, and Vercel's build runs `db:migrate`.

## Database and auth

- Auth is Better Auth (`web/src/lib/auth.ts`) with the magic-link plugin and Google as `socialProviders.google`.
- Google sign-in is configured by `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`. If either is unset, the provider isn't registered and `/sign-in` hides the "Sign in with Google" button (`googleSignInEnabled`), so the app runs without Google. E2E sets fake values so the button shows. Its test stubs `accounts.google.com` and checks only the redirect to Google's consent screen. The return from Google is checked by hand (below).
- Google sign-in returns to `/prompt`. That page's `requireLearnerWithLevel()` sends a new Learner to `/level`, the same path as the magic link. Better Auth links a Google sign-in to an existing Learner with the same (Google-verified) email.
- `learnerLevel` is a Better Auth `user` additional field with `input: false`: clients can't set it through `/api/auth/*`. Change it only through `setLearnerLevel()`, which is called from the validated server action on `/level`.
- Page guards are `requireLearner()` (signed in) and `requireLearnerWithLevel()` (signed in and has a level, else redirect to `/level`).
- Migrations come from `pnpm --filter web db:migrate` (`web/scripts/migrate.ts`). It runs Better Auth's schema migration first, then applies `web/migrations/*.sql` once each in filename order (tracked in `app_migration`). Add app tables as new numbered SQL files (`0001_essays.sql` holds `essay` and `grade`; `0002_openjlpt.sql` holds `vocab_item`, `kanji` and `openjlpt_import`; `0003_drafts.sql` holds `draft`; `0004_app_config.sql` holds `app_config` and `grading_usage`; `0006_grammar_points.sql` holds `grammar_point` (and `openjlpt_import.grammar_count`); `0007_annotations.sql` adds Overall Feedback and padding columns to `grade` and the `annotation` table, one row per Annotation with a stable uuid `id` for Reports to reference; `0008_reports.sql` holds `report`; `0009_target_item_history.sql` holds `target_item_history` and `draft.swapped_out`; `0010_grading_reservations.sql` adds `grading_usage.reserved_until`; `0005` is taken by a parallel ticket). Validate ids from the browser with `isUuid()` (`web/src/lib/uuid.ts`) before querying. Better Auth tables use camelCase quoted columns (`"user".id`, `"userId"`).
- Drafts (`web/src/lib/drafts.ts`, table `draft`): one row per Learner holding their **current Prompt** plus the unsubmitted text, so a `draft` row exists (with empty text) as soon as `/prompt` is shown. `/prompt` shows `currentDraft()`, and submit grades against the Draft's Prompt and level (not `promptFor()`), then deletes it. "New Prompt" (`startNewDraft()`) replaces the row with a fresh Prompt from `promptFor()` and a new id. The editor asks for confirmation only when there is text. An untouched Draft from another Learner Level is replaced when `/prompt` is shown. A Draft with text keeps its Prompt across level changes. Autosave is debounced (500 ms, "Draft saved") and only updates the Draft with the editor's `draftId`, so a late save from a stale tab can't revive a submitted or replaced Draft. `startNewDraft` gets its Prompt from `promptFor()` (Prompt proposal, below). Swapping (`swapDraftTargetItem()`) rewrites the Draft's Prompt in place (same id, text kept) and records the swapped-out item in `draft.swapped_out`, so swapping again doesn't bring it straight back. N3+ Learners set the Prompt's Politeness Level on the Draft (`setDraftPolitenessLevel()`). Account deletion cascades through `learner_id`.
- Deletion relies on FK cascades. Deleting an account is one `DELETE FROM "user"` (`deleteLearnerAccount()` in `web/src/lib/auth.ts`), and deleting an Essay is one `DELETE FROM essay` (`deleteEssay()` in `web/src/lib/essays.ts`). Any new table of Learner data must reference `"user"(id)` or `essay(id)` with `ON DELETE CASCADE`, or deletion will fail or leave data behind. Data derived from an Essay (e.g. Target Item History rows) should reference `essay(id)` so it goes when the Essay is deleted.

## OpenJLPT data

- The snapshot is vendored in `web/data/openjlpt/` (vocab, kanji and grammar JSON for N5–N1, `NOTICE.md`, `LICENSE`, `meta.json`) and pinned by commit SHA in its `manifest.json`, which also holds each file's sha256. Pinned to `bf4e1ee`, the last upstream commit that touched `data/` as of 2026-12-05. Nothing fetches OpenJLPT at runtime.
- Load it with `pnpm --filter web db:import-openjlpt [dir]` (`web/scripts/import-openjlpt.ts`, needs `DATABASE_URL` and migrations applied). It checks the sha256s, then in one transaction upserts `vocab_item` and `grammar_point` (by OpenJLPT's stable `id`) and `kanji` (by character), and marks rows missing from the snapshot `retired` instead of deleting them, so saved Essays and history keep their ids. Re-running is safe. Each run is logged in `openjlpt_import`. Vercel builds run it after `db:migrate` (`web/vercel.json`).
- To update the snapshot (about monthly, ADR 0001): `pnpm --filter web openjlpt:fetch <40-char sha>` (`web/scripts/fetch-openjlpt.ts`) replaces the directory and rewrites the manifest. Review the diff, commit it, then re-import. A new snapshot can drop or rename a curated Grammar Point: `test_grammar_rules.py` then fails until the rule files agree.
- The E2E fixture `e2e/fixtures/openjlpt/` is a hand-picked subset in the same format: vocab N5 旅行, 食べる, 写真, 友達; N4 間, あいさつする, 会議, 科学, 季節, 教会, 空港, 趣味, 小説, 歴史; N3 挨拶, 相手, 明かり, 合図; grammar N5 〜ている, 〜てから, 〜たことがある; N4 〜てしまう / 〜ちゃう, 〜てみる, 〜かもしれない; N3 〜にとって, 〜ずに, 〜たびに. N5 has exactly 4 words and 3 Grammar Points, the size of a Prompt, and no level below, so an N5 Prompt always shows exactly those (Grammar Points only if live) and has nothing to swap in. N4 has 10 words so that proposal and swapping have a choice (`prompt-proposal.spec.ts`). An N4 or N3 Prompt takes 3 words at its level and 1 from the level below, and fills Grammar Points from the level below when its own level has too few live ones. If you edit a fixture file, update its sha256 in the fixture's `manifest.json` (copy-paste from `sha256sum`). The manifest lists `grammar/n5`, `n4` and `n3` on lines separated by vocab lines, so tickets editing different levels' hashes merge cleanly; keep it that way.
- **Prompt proposal**: `promptFor(learnerId, level, now)` (`web/src/lib/prompt.ts`) loads the candidates (live, non-retired Grammar Points and Vocab Items at the Learner Level and the level below, shuffled; Vocab Items with JMdict pos `int` such as the N4 interjection あ are left out) and the Learner's Target Item History, and calls the pure `proposeTargetItems()` in `web/src/lib/prompt-proposal.ts`: 3 Grammar Points and 4 Vocab Items, one of them (the best-ranked, a Vocab Item on a tie) from the level below. Ranking: Attempted in the last 14 days (latest recent result Attempted) first, then never used, then least recently seen. Items Satisfied 3+ times in the last 14 days are left out, unless needed to reach 2 Grammar Points and 3 Vocab Items. `proposeSwap()` picks the swap-in from the same kind and level. "Recent" uses `now()`. The Prompt also stores a Topic (`suggestTopic()` in `web/src/lib/topic.ts`, matched on Vocab Item meanings; never sent to grading) and its `politenessLevel` (polite; N3+ Learners may choose plain), which `gradeEssay` sends. The Draft stores the Prompt, and submit grades against that. Target Item types (`TargetItem`, `TargetItemState`) live in `web/src/lib/target-item.ts`; read a Prompt's Politeness Level with `politenessLevelOf()`.
- **Target Item History** (table `target_item_history`): one row per Target Item per Grade, written by `saveGradedEssay` in the Essay's transaction with the app clock's time; cascades from `essay` and `"user"`.
- Credits are on `/about` (linked from the footer of every page). jplens (Apache-2.0) is credited there for the Detection Rules.

## Daily grading limit

- The limit is stored configuration: `app_config` row `daily_grading_limit` (jsonb number, default 5). Read it with `dailyGradingLimit()` in `web/src/lib/daily-limit.ts`. The admin page changes that row; it applies on the next request, with no deploy.
- A day is a UTC day, resetting at 00:00 UTC. Only successful gradings count, in `grading_usage`. It's a separate table so that deleting an Essay doesn't give the grading back (it cascades only with the Learner).
- Submit reserves a grading before calling the grading service: `reserveGrading()` takes a per-Learner advisory lock, counts, and inserts a `grading_usage` row with `reserved_until` set (0010), so two Submits racing for the last grading can't both get it. `saveGradedEssay` confirms the reservation (`recordGrading`, `reserved_until` null) in the Essay's transaction; a failed grading deletes it (`releaseGrading`). A reservation left by a crash stops counting after 15 minutes.
- `/prompt` shows "Gradings left today: N of M" (running reservations count). At the limit, Submit is disabled with a message saying when grading is available again, and `submitEssay` refuses too.

## Reports and the admin page

- Reports (`web/src/lib/reports.ts`, table `report`): at most one per Annotation (`annotation_id` unique, cascades from `annotation`, so deleting the Essay or account removes it), optional `comment`, `reviewed_at`. Reporting only inserts a `report` row; it never touches `grade`, `annotation` or Target Item History. `/essays/[id]` shows a "Report" button per Annotation (comment optional, then "Send Report"), or "Reported" once Reported.
- `/admin` is gated by `requireAdmin()` (`web/src/lib/admin.ts`): the signed-in email must be in `ADMIN_EMAILS` (comma-separated, case-insensitive). Anyone else, signed out included, gets a 404. It lists Reports newest first (Annotation, about 60 characters of Essay text either side with the span marked, Learner Level, comment) with "Mark reviewed", and a form for the daily grading limit (`setDailyGradingLimit()`).
- Under E2E, `ADMIN_EMAILS` is `admin-1@zuihitsu.test` to `admin-10@zuihitsu.test` (`e2e/support/env.ts`). Use `signInAsAdmin(page, n)` with a different `n` per test, so parallel tests never fight over one magic link. Taken so far: 1, 2 (`admin.spec.ts`), 3, 4 (`admin-daily-limit.global.spec.ts`).
- **App-wide settings in E2E**: a test that changes something every Learner sees (like the daily limit) goes in a `*.global.spec.ts` file. Those run in the `global-config` Playwright project, which depends on the `chromium` project, so they run after all other tests, and must put the setting back. Running a single `*.global.spec.ts` file therefore runs the whole `chromium` project first.

## Check Google sign-in by hand

E2E never calls Google, so run this after changing auth:

1. In Google Cloud Console, open (or create) a project. Go to **APIs & Services → OAuth consent screen**, choose External, and fill in the app name and support email. While the app is in Testing, add your Google account under **Test users**.
2. **APIs & Services → Credentials → Create credentials → OAuth client ID**, type **Web application**.
   - Authorized JavaScript origins: `http://localhost:3000`
   - Authorized redirect URIs: `http://localhost:3000/api/auth/callback/google` (in production, `<BETTER_AUTH_URL>/api/auth/callback/google`)
3. Start the stack as in **Run the app by hand** above: copy `web/.env.example` to `web/.env.local` (it holds `DATABASE_URL`, `BETTER_AUTH_URL` and the rest), start Docker, migrate, import, and run the grading service (with the stub LLM if you have no API key), since `/prompt` needs it. Then add the client ID and secret to `web/.env.local` as `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`, and restart `pnpm --filter web dev`; `BETTER_AUTH_URL` must be `http://localhost:3000`.
4. Check:
   - At `/sign-in`, "Sign in with Google" takes you to Google. After consent, a new account lands on "Choose your Learner Level". Pick one, then you see "Your Prompt".
   - Sign out and sign in with Google again. You go straight to "Your Prompt" with the same Learner Level.
   - Optional: sign in by magic link with the same Gmail address. You reach the same Learner, with the same level.
   - Remove the two env vars and restart. The Google button is gone and magic links still work.

## Next.js 16 gotchas

- `web/AGENTS.md` (written by `next dev`): read `web/node_modules/next/dist/docs/` before using unfamiliar APIs.
- `cacheComponents` is on. Pages that read the session must `export const instant = false;` (auth gating has no static shell). Without it, `next dev` logs "blocking-prerender" errors.
- Navigated-away pages stay mounted in the background. A form that should reflect fresh server data on return needs a `key` (see `/level`).
- `LayoutProps`/`PageProps` globals are generated by `next dev`/`next build`. A bare `tsc` before the first run reports them missing.
- No `next/font/google`: it fetches at build time, and the network here is unreliable.
