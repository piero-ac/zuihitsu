/**
 * Vendors an OpenJLPT snapshot (vocab, kanji and grammar, all levels) into
 * web/data/openjlpt/, pinned by commit SHA, with a manifest of sha256 hashes.
 * Run this only to update the snapshot deliberately (ADR 0001: about monthly),
 * then commit the result and run `db:import-openjlpt`. Nothing fetches
 * OpenJLPT at runtime.
 *
 * Usage: pnpm --filter web openjlpt:fetch <commit-sha>
 */
import { createHash } from "node:crypto";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

const REPO = "evanclan/OpenJLPT";
const LEVELS = ["n5", "n4", "n3", "n2", "n1"];
const FILES = [
  ...["vocab", "kanji", "grammar"].flatMap((kind) => LEVELS.map((l) => `data/json/${kind}/${l}.json`)),
  "data/json/meta.json",
  "NOTICE.md",
  "LICENSE",
];

async function main() {
  const commit = process.argv[2];
  if (!commit || !/^[0-9a-f]{40}$/.test(commit)) {
    throw new Error("Pass the full 40-character OpenJLPT commit SHA to pin.");
  }
  const outDir = join(__dirname, "..", "data", "openjlpt");
  await rm(outDir, { recursive: true, force: true });

  const files: Record<string, string> = {};
  for (const path of FILES) {
    const url = `https://raw.githubusercontent.com/${REPO}/${commit}/${path}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
    const body = Buffer.from(await res.arrayBuffer());
    const local = path.replace(/^data\/json\//, "");
    await mkdir(dirname(join(outDir, local)), { recursive: true });
    await writeFile(join(outDir, local), body);
    files[local] = createHash("sha256").update(body).digest("hex");
    console.log(`fetched ${local}`);
  }

  const manifest = {
    source: `https://github.com/${REPO}`,
    commit,
    fetchedAt: new Date().toISOString(),
    licence: "CC BY-SA 4.0",
    files,
  };
  await writeFile(join(outDir, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
  console.log(`wrote manifest for ${commit}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
