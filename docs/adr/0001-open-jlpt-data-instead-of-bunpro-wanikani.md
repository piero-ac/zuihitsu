# Open JLPT datasets instead of Bunpro/WaniKani progress

The original idea was for Learners to connect Bunpro and WaniKani with an API key so the app knew what they had studied. Bunpro deprecated its API in September 2024, and the old key-based routes stopped working in July 2026. The only remaining route is an unofficial frontend API that needs a session token and can change without warning. WaniKani's API is stable but covers vocab and kanji only, and free accounts are capped at level 3. So we don't integrate either service. Each Learner chooses a Learner Level, and the app keeps its own Target Item History from graded Essays. Vocab Items and Grammar Points come from pinned snapshots of OpenJLPT (CC BY-SA 4.0). OpenJLPT takes vocab and kanji levels from Jonathan Waller's lists. Its grammar levels follow the consensus of common JLPT preparation materials, not Waller, so we cross-check Grammar Point levels against the Wikibooks JLPT Guide.

## Consequences

- Attribution to OpenJLPT, Jonathan Waller, EDRDG/JMdict and Tatoeba is required, and any word or grammar lists we redistribute or modify must stay CC BY-SA 4.0.
- Snapshots are updated deliberately (roughly monthly), never fetched live.
- WaniKani may come back later as an *optional* source of Vocab Item suggestions. Nothing should depend on it.
