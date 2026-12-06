// Prompt proposal selection (spec, Testing Decisions 4): given a Target Item History and a date,
// which candidates are proposed, in what order, and what a swap draws from.
import { describe, expect, test } from "vitest";
import { proposeSwap, proposeTargetItems, type Candidate, type HistoryEntry } from "./prompt-proposal";
import { DAY_MS } from "./time";

const NOW = new Date("2031-03-10T12:00:00Z");

function daysAgo(days: number): Date {
  return new Date(NOW.getTime() - days * DAY_MS);
}

function vocab(id: string, level: Candidate["level"]): Candidate {
  return { id, kind: "vocab", level };
}

function grammar(id: string, level: Candidate["level"]): Candidate {
  return { id, kind: "grammar", level };
}

// An N4 Learner's candidates, in the (shuffled) order they came from the database.
const N4_CANDIDATES: Candidate[] = [
  ...["g1", "g2", "g3", "g4", "g5"].map((id) => grammar(id, "N4")),
  ...["bg1", "bg2"].map((id) => grammar(id, "N5")),
  ...["v1", "v2", "v3", "v4", "v5", "v6", "v7", "v8"].map((id) => vocab(id, "N4")),
  ...["b1", "b2", "b3"].map((id) => vocab(id, "N5")),
];

function seen(itemId: string, state: HistoryEntry["state"], days: number): HistoryEntry {
  return { itemId, state, gradedAt: daysAgo(days) };
}

function propose(history: HistoryEntry[], candidates = N4_CANDIDATES, learnerLevel: Candidate["level"] = "N4") {
  return proposeTargetItems({ learnerLevel, candidates, history, now: NOW });
}

describe("proposeTargetItems", () => {
  test("with no history: 3 Grammar Points and 4 Vocab Items, one of them from the level below", () => {
    expect(propose([])).toEqual({
      grammarPoints: ["g1", "g2", "g3"],
      vocabItems: ["v1", "v2", "v3", "b1"],
    });
  });

  test("an N5 Learner has no level below, so every item is N5", () => {
    const candidates = [
      ...["g1", "g2", "g3"].map((id) => grammar(id, "N5")),
      ...["v1", "v2", "v3", "v4", "v5"].map((id) => vocab(id, "N5")),
    ];
    expect(propose([], candidates, "N5")).toEqual({
      grammarPoints: ["g1", "g2", "g3"],
      vocabItems: ["v1", "v2", "v3", "v4"],
    });
  });

  test("items Attempted in recent Essays come first, most recent first", () => {
    const history = [
      seen("v7", "attempted", 5),
      seen("v8", "attempted", 1),
      seen("g5", "attempted", 3),
    ];
    expect(propose(history)).toEqual({
      grammarPoints: ["g5", "g1", "g2"],
      vocabItems: ["v8", "v7", "v1", "b1"],
    });
  });

  test("items never used come before items already used, which go least recently seen first", () => {
    const history = [
      seen("v1", "missing", 2),
      seen("v2", "satisfied", 9),
      seen("v3", "missing", 1),
      seen("v4", "satisfied", 40),
      seen("v5", "missing", 20),
      seen("v6", "missing", 3),
      seen("v7", "satisfied", 4),
    ];
    // Never used: v8. Then by last seen: v4 (40 days), v5 (20), v2 (9).
    expect(propose(history).vocabItems).toEqual(["v8", "v4", "v5", "b1"]);
  });

  test("an Attempt that is no longer recent isn't put first", () => {
    const history = [seen("v8", "attempted", 30)];
    expect(propose(history).vocabItems).toEqual(["v1", "v2", "v3", "b1"]);
  });

  test("an Attempt followed by a Satisfied use isn't put first", () => {
    const history = [seen("v8", "attempted", 3), seen("v8", "satisfied", 1)];
    expect(propose(history).vocabItems).toEqual(["v1", "v2", "v3", "b1"]);
  });

  test("items Satisfied several times recently are left out", () => {
    const history = [
      // Three times recently: left out.
      ...[1, 2, 3].map((d) => seen("v1", "satisfied", d)),
      ...[1, 2, 3].map((d) => seen("g1", "satisfied", d)),
      // Twice recently: still proposed (after never-used items).
      ...[1, 2].map((d) => seen("v2", "satisfied", d)),
      // Three times, but one of them long ago: still proposed.
      ...[1, 2, 30].map((d) => seen("v3", "satisfied", d)),
    ];
    const proposal = propose(history);
    expect(proposal.grammarPoints).toEqual(["g2", "g3", "g4"]);
    expect(proposal.vocabItems).toEqual(["v4", "v5", "v6", "b1"]);
    expect(proposal.vocabItems).not.toContain("v1");
  });

  test("the lower-level item is the best-ranked one of either kind", () => {
    // A recently Attempted N5 Grammar Point beats never-used N5 Vocab Items.
    const proposal = propose([seen("bg2", "attempted", 2)]);
    expect(proposal).toEqual({
      grammarPoints: ["g1", "g2", "bg2"],
      vocabItems: ["v1", "v2", "v3", "v4"],
    });
  });

  test("the lower-level item follows the same ranking: recently Satisfied ones are left out", () => {
    const history = [...[1, 2, 3].map((d) => seen("b1", "satisfied", d)), seen("b2", "missing", 1)];
    expect(propose(history).vocabItems).toEqual(["v1", "v2", "v3", "b3"]);
  });

  test("when the Learner Level runs short of an item kind, the level below fills in", () => {
    const candidates = [
      grammar("g1", "N4"),
      ...["bg1", "bg2", "bg3"].map((id) => grammar(id, "N5")),
      ...["v1", "v2", "v3", "v4"].map((id) => vocab(id, "N4")),
      vocab("b1", "N5"),
    ];
    expect(propose([], candidates)).toEqual({
      grammarPoints: ["g1", "bg1", "bg2"],
      vocabItems: ["v1", "v2", "v3", "b1"],
    });
  });

  test("recently Satisfied items return only to reach the minimum of 2 Grammar Points and 3 Vocab Items", () => {
    const candidates = [
      ...["g1", "g2", "g3"].map((id) => grammar(id, "N5")),
      ...["v1", "v2", "v3", "v4"].map((id) => vocab(id, "N5")),
    ];
    const history = ["g1", "g2", "g3", "v1", "v2", "v3", "v4"].flatMap((id, i) =>
      [1, 2, 3].map((d) => seen(id, "satisfied", d + i)),
    );
    // All left out; the least recently Satisfied come back, just enough to reach the minimum.
    expect(propose(history, candidates, "N5")).toEqual({
      grammarPoints: ["g3", "g2"],
      vocabItems: ["v4", "v3", "v2"],
    });
  });
});

describe("proposeSwap", () => {
  function swap(current: string[], swapOut: string, history: HistoryEntry[] = [], skip: string[] = []) {
    return proposeSwap({ learnerLevel: "N4", candidates: N4_CANDIDATES, history, now: NOW, current, swapOut, skip });
  }
  const CURRENT = ["g1", "g2", "g3", "v1", "v2", "v3", "b1"];

  test("draws the best-ranked item of the same kind and level that isn't in the Prompt", () => {
    expect(swap(CURRENT, "v2")).toBe("v4");
    expect(swap(CURRENT, "g3")).toBe("g4");
    expect(swap(CURRENT, "v2", [seen("v7", "attempted", 1)])).toBe("v7");
  });

  test("a lower-level item is swapped for another from the level below", () => {
    expect(swap(CURRENT, "b1")).toBe("b2");
  });

  test("leaves out recently Satisfied items and the ones in `skip`", () => {
    const history = [1, 2, 3].map((d) => seen("v4", "satisfied", d));
    expect(swap(CURRENT, "v2", history, ["v5"])).toBe("v6");
  });

  test("when every other item is skipped, the skipped ones come round again", () => {
    expect(swap(CURRENT, "b1", [], ["b2", "b3"])).toBe("b2");
  });

  describe("an item no longer offered (e.g. its Grammar Point is no longer live)", () => {
    function swapGone(candidates: Candidate[], current: string[], swapOut: string) {
      return proposeSwap({ learnerLevel: "N4", candidates, history: [], now: NOW, current, swapOut, swapOutKind: "grammar", skip: [] });
    }

    test("is swapped for one of the same kind at the Learner Level", () => {
      expect(swapGone(N4_CANDIDATES.filter((c) => c.id !== "g2"), CURRENT, "g2")).toBe("g4");
    });

    test("is swapped for one from the level below when the Learner Level has none left", () => {
      const candidates = N4_CANDIDATES.filter((c) => !["g2", "g4", "g5"].includes(c.id));
      expect(swapGone(candidates, CURRENT, "g2")).toBe("bg1");
    });
  });

  test("returns null when the pool has nothing else", () => {
    const current = ["g1", "g2", "g3", "v1", "v2", "v3", "b1", "b2", "b3"];
    expect(proposeSwap({ learnerLevel: "N4", candidates: N4_CANDIDATES.filter((c) => c.id !== "b3"), history: [], now: NOW, current: current.filter((c) => c !== "b3"), swapOut: "b1", skip: [] })).toBeNull();
  });
});
