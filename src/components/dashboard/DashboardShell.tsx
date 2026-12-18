import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/session";
import { doctorName } from "@/lib/utils";
import { DashboardNav } from "@/components/dashboard/DashboardNav";

/**
 * The signed-in shell, shared by `/account` and `/caseroom`.
 *
 * The session check sits here rather than on each page so that adding a new
 * signed-in page cannot accidentally ship one that is readable logged out.
 * `loginNext` is where logging in returns them, so somebody who clicked
 * Caseroom lands on Caseroom rather than on Your Space.
 */
export function DashboardShell({
  loginNext,
  children,
}: {
  loginNext: string;
  children: React.ReactNode;
}) {
  const user = getSessionUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(loginNext)}`);

  return (
    // overflow-x-clip keeps the bloom below from widening the page (it hangs
    // 14rem past the right edge, which let phones and tablets scroll sideways).
    // clip, not hidden: hidden would make this a scroll box and break sticky children.
    // data-requires-login: logging out from here goes home rather than reloading
    // a page that would only bounce to the login form (lib/logout.ts).
    <div data-requires-login="" className="dash-shell relative min-h-screen overflow-x-clip bg-black">
      {/* One warm bloom behind the top of the page. The dashboard is otherwise
          flat black, and without it the header and the first panel read as two
          unrelated rectangles rather than one lit room. */}
      <div
        aria-hidden
        className="pointer-events-none absolute right-[-14rem] top-[-18rem] h-[46rem] w-[46rem] rounded-full bg-[radial-gradient(circle,rgba(183,90,68,0.16),rgba(183,90,68,0)_62%)]"
      />

      <DashboardNav name={doctorName(user.firstName, user.lastName)} email={user.email} />
      <main className="relative mx-auto w-full max-w-[1440px] px-5 pb-10 pt-10 sm:px-8 sm:pb-24 sm:pt-14 lg:px-12">
        {children}
      </main>
    </div>
  );
}
