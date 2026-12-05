import Link from "next/link";
import { redirect } from "next/navigation";
import { deleteLearnerAccount, requireLearner } from "@/lib/auth";
import { ConfirmButton } from "../confirm-button";
import { SignOutButton } from "../sign-out-button";

async function deleteAccount() {
  "use server";
  const learner = await requireLearner();
  await deleteLearnerAccount(learner.id);
  redirect("/");
}

export default async function AccountPage() {
  const learner = await requireLearner();
  return (
    <>
      <h1>Account</h1>
      <p>Signed in as {learner.email}</p>
      <SignOutButton />
      <section aria-labelledby="delete-account">
        <h2 id="delete-account">Delete account</h2>
        <ConfirmButton
          label="Delete my account"
          question="This permanently deletes your account and all your Essays, Grades and Drafts. It can't be undone. Delete your account?"
          confirmLabel="Yes, delete my account"
          action={deleteAccount}
        />
      </section>
      <p>
        <Link href="/prompt">Back to your Prompt</Link>
      </p>
    </>
  );
}

// Auth-gated and per-Learner: no static shell.
export const instant = false;
