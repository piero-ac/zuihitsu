import { expect, test } from "@playwright/test";
import { testEnv } from "../support/env";

// The seeded OpenJLPT fixture puts only 〜ている, 〜てから and 〜たことがある in
// N5 Prompts (grammar-points.spec.ts), so the rest of the N5 Detection Rules are
// checked one level down: an Essay graded by the running grading service, the
// way the web app calls it, with the unscripted stub LLM (detected = Satisfied).

const auth = { Authorization: `Bearer ${testEnv.gradingServerEnv.GRADING_SHARED_SECRET}` };

// Uses 〜が好き, 〜前に, もう〜た, 〜ながら and 〜ましょう. 後で is "later", not 〜後で.
const MUSIC_ESSAY =
  "私は音楽が大好きです。毎晩、寝る前にピアノの曲を聞きます。今日はもう宿題をしました。" +
  "今から好きな曲を聞きながら、本を読みます。週末は一緒にコンサートへ行きましょう。後で電話します。";

const grammar = (id: string, pattern: string) => ({ kind: "grammar", id, pattern, meaning: "", formation: "" });

test("the grading service lists the N5 Grammar Points with live Detection Rules", async ({ request }) => {
  const res = await request.get(`${testEnv.gradingURL}/grammar-points`, { headers: auth });
  expect(res.ok()).toBe(true);
  const { grammarPoints } = (await res.json()) as { grammarPoints: { id: string; level: string }[] };
  const n5 = grammarPoints.filter((g) => g.level === "N5").map((g) => g.id);
  expect(n5.length).toBeGreaterThanOrEqual(30);
  expect(n5).toEqual(expect.arrayContaining(["nagara", "mae-ni", "mou-ta", "ga-suki-ga-kirai", "mashou", "ato-de"]));
});

test("an N5 Essay using several of the new Grammar Points has them detected", async ({ request }) => {
  const res = await request.post(`${testEnv.gradingURL}/grade`, {
    headers: auth,
    data: {
      essay: MUSIC_ESSAY,
      learnerLevel: "N5",
      prompt: {
        minLength: 40,
        maxLength: 300,
        targetItems: [
          grammar("ga-suki-ga-kirai", "〜が好き / 〜が嫌い"),
          grammar("mae-ni", "〜前に"),
          grammar("mou-ta", "もう〜た"),
          grammar("nagara", "〜ながら（while）"),
          grammar("mashou", "〜ましょう"),
          grammar("ato-de", "〜後で"),
        ],
      },
    },
  });
  expect(res.ok()).toBe(true);
  const { targetItems } = (await res.json()) as { targetItems: { id: string; state: string }[] };
  expect(Object.fromEntries(targetItems.map((t) => [t.id, t.state]))).toEqual({
    "ga-suki-ga-kirai": "satisfied",
    "mae-ni": "satisfied",
    "mou-ta": "satisfied",
    nagara: "satisfied",
    mashou: "satisfied",
    "ato-de": "missing",
  });
});
