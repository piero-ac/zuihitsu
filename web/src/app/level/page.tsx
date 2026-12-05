import { redirect } from "next/navigation";
import { requireLearner, setLearnerLevel } from "@/lib/auth";
import { LEARNER_LEVELS, SUPPORTED_LEARNER_LEVELS, isSupportedLearnerLevel } from "@/lib/learner-level";

async function chooseLearnerLevel(formData: FormData) {
  "use server";
  const learner = await requireLearner();
  const level = formData.get("level");
  if (!isSupportedLearnerLevel(level)) redirect("/level");
  await setLearnerLevel(learner.id, level);
  redirect("/prompt");
}

export default async function LevelPage() {
  const learner = await requireLearner();
  const current = learner.learnerLevel ?? undefined;

  return (
    <>
      <h1>Choose your Learner Level</h1>
      <p>Prompts are chosen to match your JLPT level. You can change it at any time.</p>
      {/* Keyed so a preserved (cached) copy of this page remounts with the current level selected. */}
      <form action={chooseLearnerLevel} key={current ?? "none"}>
        <fieldset>
          <legend>Learner Level</legend>
          {LEARNER_LEVELS.map((level) => {
            const supported = SUPPORTED_LEARNER_LEVELS.includes(level);
            return (
              <label key={level}>
                <input
                  type="radio"
                  name="level"
                  value={level}
                  disabled={!supported}
                  defaultChecked={level === current}
                  required
                />{" "}
                {level}
                {!supported && <span className="muted"> (not yet supported)</span>}
              </label>
            );
          })}
        </fieldset>
        <button type="submit">Continue</button>
      </form>
    </>
  );
}

// Auth-gated: redirects depend on the session, so there is no static shell.
export const instant = false;
