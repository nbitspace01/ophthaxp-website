import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/LoginForm";
import { FlowHeader } from "@/components/FlowHeader";
import { getSessionUser } from "@/lib/session";
import { buildMetadata } from "@/lib/seo";
import { safeRedirectPath } from "@/lib/utils";
import { isGoogleSignInEnabled } from "@/lib/googleSignIn";

export const metadata: Metadata = buildMetadata({
  title: "Log In or Sign Up",
  description:
    "Log in to Legends of Medicine, or create your account with the same form.",
  alternates: { canonical: "/login" },
  robots: { index: false, follow: false },
});

/** Signed-in state depends on a cookie, so this page can never be prerendered. */
export const dynamic = "force-dynamic";

function safePath(raw: string | undefined): string {
  return safeRedirectPath(raw);
}

export default function LoginPage({
  searchParams,
}: {
  searchParams: { next?: string; error?: string; reset?: string };
}) {
  const next = safePath(searchParams?.next);

  // Already signed in — nothing to do here.
  const user = getSessionUser();
  if (user) redirect(next || "/account");

  return (
    <>
      <FlowHeader showAccount={false} />
      <main className="mx-auto flex max-w-md flex-col px-4 pb-12 pt-6 sm:min-h-[70vh] sm:justify-center sm:py-20">
        <div className="rounded-[22px] bg-ink-900/70 p-6 ring-1 ring-white/[0.08] sm:p-8">
          <LoginForm
            next={next || undefined}
            linkError={searchParams?.error === "link"}
            passwordReset={searchParams?.reset === "1"}
            googleEnabled={isGoogleSignInEnabled()}
            googleError={
              searchParams?.error === "google" || searchParams?.error === "google_cancelled"
                ? searchParams.error
                : undefined
            }
          />
        </div>
      </main>
    </>
  );
}
