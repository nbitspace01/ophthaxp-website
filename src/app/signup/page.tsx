import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/LoginForm";
import { FlowHeader } from "@/components/FlowHeader";
import { getSessionUser } from "@/lib/session";
import { buildMetadata } from "@/lib/seo";
import { safeRedirectPath } from "@/lib/utils";
import { isGoogleSignInEnabled } from "@/lib/googleSignIn";

export const metadata: Metadata = buildMetadata({
  title: "Create Account",
  description:
    "Create your Legends of Medicine account. You can browse programmes and apply at any time afterwards.",
  alternates: { canonical: "/signup" },
  robots: { index: false, follow: false },
});

/** Signed-in state comes from a cookie, so this can never be prerendered. */
export const dynamic = "force-dynamic";

/**
 * Kept as an address (old links and emails point here), but it is the same
 * single log-in/sign-up form as /login: an email with no account moves on to
 * creating one there, so there is nothing separate to show.
 */
export default function SignupPage({
  searchParams,
}: {
  searchParams?: { next?: string };
}) {
  const next = safeRedirectPath(searchParams?.next);

  // Already signed in — there is nothing to create.
  if (getSessionUser()) redirect(next || "/account");

  return (
    <>
      <FlowHeader showAccount={false} />
      <main className="mx-auto flex max-w-md flex-col px-4 pb-12 pt-6 sm:min-h-[70vh] sm:justify-center sm:py-20">
        <div className="rounded-[22px] bg-ink-900/70 p-6 ring-1 ring-white/[0.08] sm:p-8">
          <LoginForm next={next || undefined} googleEnabled={isGoogleSignInEnabled()} />
        </div>
      </main>
    </>
  );
}
