import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth, currentLearner } from "@/lib/auth";

async function requestMagicLink(formData: FormData) {
  "use server";
  const email = String(formData.get("email") ?? "").trim();
  if (!email) redirect("/sign-in");
  await auth.api.signInMagicLink({
    body: { email, callbackURL: "/prompt" },
    headers: await headers(),
  });
  redirect("/sign-in?sent=1");
}

export default async function SignIn({ searchParams }: PageProps<"/sign-in">) {
  if (await currentLearner()) redirect("/prompt");
  const { sent } = await searchParams;

  if (sent) {
    return (
      <>
        <h1>Check your email</h1>
        <p>We&apos;ve sent you a link to sign in. It expires in a few minutes.</p>
      </>
    );
  }

  return (
    <>
      <h1>Sign in</h1>
      <form action={requestMagicLink}>
        <label>
          Email <input type="email" name="email" required autoComplete="email" />
        </label>
        <button type="submit">Email me a sign-in link</button>
      </form>
    </>
  );
}

// Auth-gated: redirects depend on the session, so there is no static shell.
export const instant = false;
