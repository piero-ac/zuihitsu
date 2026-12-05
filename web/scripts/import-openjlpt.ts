/**
 * Loads a vendored OpenJLPT snapshot (vocab, kanji and grammar) into the database at
 * DATABASE_URL. Safe to re-run: rows are upserted by OpenJLPT's stable id, and
 * entries missing from the snapshot are marked retired rather than deleted.
 * Every file is checked against the sha256 in the snapshot's manifest.json.
 *
 * Usage: DATABASE_URL=... pnpm --filter web db:import-openjlpt [snapshot-dir]
 * The default snapshot is web/data/openjlpt (see scripts/fetch-openjlpt.ts).
 */
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pool } from "../src/lib/db";

type Manifest = { commit: string; files: Record<string, string> };

type VocabEntry = {
  id: string;
  word: string;
  reading: string;
  meanings: string[];
  level: string;
  pos?: string[];
  other_forms?: string[];
};

type GrammarEntry = {
  id: string;
  pattern: string;
  meaning: string;
  formation: string;
  level: string;
};

type KanjiEntry = {
  character: string;
  level: string;
  meanings: string[];
  onyomi?: string[];
  kunyomi?: string[];
};

async function readSnapshot(dir: string) {
  const manifest: Manifest = JSON.parse(await readFile(join(dir, "manifest.json"), "utf8"));
  const vocab = new Map<string, VocabEntry>();
  const kanji = new Map<string, KanjiEntry>();
  const grammar = new Map<string, GrammarEntry>();
  for (const [path, sha256] of Object.entries(manifest.files)) {
    const body = await readFile(join(dir, path));
    const actual = createHash("sha256").update(body).digest("hex");
    if (actual !== sha256) throw new Error(`${path}: sha256 ${actual} doesn't match the manifest`);
    if (path.startsWith("vocab/")) {
      for (const e of JSON.parse(body.toString("utf8")) as VocabEntry[]) vocab.set(e.id, e);
    } else if (path.startsWith("kanji/")) {
      for (const e of JSON.parse(body.toString("utf8")) as KanjiEntry[]) kanji.set(e.character, e);
    } else if (path.startsWith("grammar/")) {
      for (const e of JSON.parse(body.toString("utf8")) as GrammarEntry[]) grammar.set(e.id, e);
    }
  }
  return {
    snapshot: manifest.commit,
    vocab: [...vocab.values()],
    kanji: [...kanji.values()],
    grammar: [...grammar.values()],
  };
}

async function main() {
  const dir = resolve(process.argv[2] ?? join(__dirname, "..", "data", "openjlpt"));
  const { snapshot, vocab, kanji, grammar } = await readSnapshot(dir);

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(
      `INSERT INTO vocab_item (id, word, reading, other_forms, meanings, level, pos, retired, snapshot)
       SELECT e.id, e.word, e.reading,
              ARRAY(SELECT jsonb_array_elements_text(coalesce(e.other_forms, '[]'))),
              ARRAY(SELECT jsonb_array_elements_text(e.meanings)),
              e.level,
              ARRAY(SELECT jsonb_array_elements_text(coalesce(e.pos, '[]'))),
              false, $2
         FROM jsonb_to_recordset($1::jsonb)
           AS e(id text, word text, reading text, other_forms jsonb, meanings jsonb, level text, pos jsonb)
       ON CONFLICT (id) DO UPDATE SET
         word = excluded.word, reading = excluded.reading, other_forms = excluded.other_forms,
         meanings = excluded.meanings, level = excluded.level, pos = excluded.pos,
         retired = false, snapshot = excluded.snapshot`,
      [JSON.stringify(vocab), snapshot],
    );
    await client.query("UPDATE vocab_item SET retired = true WHERE snapshot <> $1", [snapshot]);
    await client.query(
      `INSERT INTO kanji (character, level, meanings, onyomi, kunyomi, retired, snapshot)
       SELECT e.character, e.level,
              ARRAY(SELECT jsonb_array_elements_text(e.meanings)),
              ARRAY(SELECT jsonb_array_elements_text(coalesce(e.onyomi, '[]'))),
              ARRAY(SELECT jsonb_array_elements_text(coalesce(e.kunyomi, '[]'))),
              false, $2
         FROM jsonb_to_recordset($1::jsonb)
           AS e(character text, level text, meanings jsonb, onyomi jsonb, kunyomi jsonb)
       ON CONFLICT (character) DO UPDATE SET
         level = excluded.level, meanings = excluded.meanings, onyomi = excluded.onyomi,
         kunyomi = excluded.kunyomi, retired = false, snapshot = excluded.snapshot`,
      [JSON.stringify(kanji), snapshot],
    );
    await client.query("UPDATE kanji SET retired = true WHERE snapshot <> $1", [snapshot]);
    await client.query(
      `INSERT INTO grammar_point (id, pattern, meaning, formation, level, retired, snapshot)
       SELECT e.id, e.pattern, e.meaning, e.formation, e.level, false, $2
         FROM jsonb_to_recordset($1::jsonb)
           AS e(id text, pattern text, meaning text, formation text, level text)
       ON CONFLICT (id) DO UPDATE SET
         pattern = excluded.pattern, meaning = excluded.meaning, formation = excluded.formation,
         level = excluded.level, retired = false, snapshot = excluded.snapshot`,
      [JSON.stringify(grammar), snapshot],
    );
    await client.query("UPDATE grammar_point SET retired = true WHERE snapshot <> $1", [snapshot]);
    await client.query(
      "INSERT INTO openjlpt_import (snapshot, vocab_count, kanji_count, grammar_count) VALUES ($1, $2, $3, $4)",
      [snapshot, vocab.length, kanji.length, grammar.length],
    );
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
  console.log(
    `imported OpenJLPT ${snapshot}: ${vocab.length} vocab, ${kanji.length} kanji, ${grammar.length} grammar`,
  );
}

main()
  .then(() => pool.end())
  .catch(async (err) => {
    console.error(err);
    await pool.end();
    process.exit(1);
  });
