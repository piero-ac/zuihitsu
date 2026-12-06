import Link from "next/link";
import { redirect } from "next/navigation";
import { currentLearner } from "@/lib/auth";

export default async function Home() {
  if (await currentLearner()) redirect("/prompt");
  return (
    <>
      <h1>Zuihitsu</h1>
      <p>Write short Japanese essays with the grammar and vocabulary you&apos;re studying, and get them graded.</p>
      <Link href="/sign-in">Sign in</Link>
    </>
  );
}

// Auth-gated: redirects depend on the session, so there is no static shell.
export const instant = false;
