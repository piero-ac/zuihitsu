import { expect } from "@playwright/test";
import { testEnv } from "./env";

type MailpitSearch = { messages: { ID: string; Created: string }[] };
type MailpitMessage = { Text: string };

/**
 * Waits for an email to `to` received at or after `since` (so a second
 * sign-in never picks up the first link) and returns the first link in it.
 */
export async function magicLinkSentTo(to: string, since: Date): Promise<string> {
  let link = "";
  await expect
    .poll(
      async () => {
        const query = encodeURIComponent(`to:"${to}"`);
        const res = await fetch(`${testEnv.mailpitURL}/api/v1/search?query=${query}`);
        const { messages } = (await res.json()) as MailpitSearch;
        // Mailpit timestamps have ms precision; allow 1s of clock skew with the container.
        const fresh = messages.find((m) => new Date(m.Created).getTime() >= since.getTime() - 1000);
        if (!fresh) return "";
        const msgRes = await fetch(`${testEnv.mailpitURL}/api/v1/message/${fresh.ID}`);
        const msg = (await msgRes.json()) as MailpitMessage;
        link = msg.Text.match(/https?:\/\/\S+/)?.[0] ?? "";
        return link;
      },
      { message: `magic link email to ${to}`, timeout: 15_000 },
    )
    .not.toBe("");
  return link;
}

/** A fresh address per test keeps tests independent without clearing the inbox. */
export function uniqueEmail(label = "learner"): string {
  return `${label}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.test`;
}
