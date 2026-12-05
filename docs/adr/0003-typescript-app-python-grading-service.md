# TypeScript app with a separate Python grading service

Grading depends on Sudachi (see ADR 0002), whose mature implementations are Python (SudachiPy) and Rust. Sudachi has no official JavaScript version. We split the system in two. A TypeScript web app (e.g. Next.js) handles the UI, accounts, Prompts, Drafts and history. A Python grading service owns the morphological analysis, the Detection Rules and their test sentences, and the LLM calls, and returns a Grade. Grading logic lives in one place and can be tested on its own, at the cost of running two services.

## Considered options

- **All Python** (e.g. FastAPI with server-rendered pages): one service, but a weaker UI toolkit for an editor-heavy app.
- **All TypeScript with Kuromoji**: one language, but a weaker dictionary, and we would lose jplens's Sudachi rules as a starting point.
