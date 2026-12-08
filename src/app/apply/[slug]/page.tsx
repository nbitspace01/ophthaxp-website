import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { ApplyWizard } from "@/components/ApplyWizard";
import { FlowHeader } from "@/components/FlowHeader";
import { fetchCourseFromBackend, usesAutoCases } from "@/lib/courses";
import {
  findApplicantProfile,
  findApplicationForCourse,
  isConfigured,
  isJourneyComplete,
} from "@/lib/applyApi";
import { findAppointmentForApplication, isBookingConfigured } from "@/lib/bookingApi";
import { hasRecentFailedPayment } from "@/lib/paymentsApi";
import { getSessionUser } from "@/lib/session";
import { isGoogleSignInEnabled } from "@/lib/googleSignIn";
import { buildMetadata } from "@/lib/seo";
import { plainName } from "@/lib/utils";

/**
 * The application, as a page rather than a popup.
 *
 * It started as a modal, which was fine for one form. The journey is ten steps
 * — details, cases, submit, book a call, pay, confirm — and that does not
 * belong in a 512px box with no URL. A page gives every step an address, so a
 * link can drop somebody straight back into the step they left, refresh works,
 * and the browser's own Back button behaves.
 *
 * Having an address is also what makes checkout possible at all: the payment
 * provider has to be given somewhere to send the Star back to, and `?payment=`
 * on this page is it.
 */

export async function generateMetadata({
  params,
}: {
  params: { slug: string };
}): Promise<Metadata> {
  const course = await fetchCourseFromBackend(params.slug);
  return buildMetadata({
    title: course ? `Apply — ${plainName(course.name)}` : "Apply",
    alternates: { canonical: `/apply/${params.slug}` },
    // An application in progress is nobody else's business.
    robots: { index: false, follow: false },
  });
}

/** Reads the session cookie and live application state. */
export const dynamic = "force-dynamic";

export default async function ApplyPage({
  params,
  searchParams,
}: {
  params: { slug: string };
  searchParams: { step?: string; payment?: string; auto?: string };
}) {
  const user = getSessionUser();

  // The course and the applicant's saved profile do not depend on each other,
  // so they load together (they used to wait one after the other).
  const [course, savedProfile] = await Promise.all([
    fetchCourseFromBackend(params.slug),
    user && isConfigured() ? findApplicantProfile(user.email).catch(() => null) : Promise.resolve(null),
  ]);
  if (!course) notFound();

  // What they have already done for this course — finished ones included, so a
  // Star who has booked cannot be handed a blank form and apply twice.
  const application =
    user && isConfigured()
      ? // A slow or failing backend must not crash the page: the form then
        // simply opens fresh, as it would for a first visit.
        await findApplicationForCourse(user.email, String(course.id)).catch(() => null)
      : null;

  // Only used to pre-fill a first application.
  const profile = application ? null : savedProfile;

  // The call already booked for this application, if any. Read on the server so
  // a Star who comes back to step 3 sees what they booked instead of being
  // asked to pick a time all over again.
  const appointment =
    application?.id && isBookingConfigured()
      ? await findAppointmentForApplication(application.id).catch(() => null)
      : null;

  // Back on their own after a failed payment (the provider only returns them on
  // success): say so, as the cancelled return would. Only while the time is
  // still held and unpaid, and only when nothing else told us where they came from.
  const leadId = Number(application?.lead_id);
  const paymentFailed =
    !searchParams?.payment &&
    appointment?.status === "pending_payment" &&
    Number.isInteger(leadId) &&
    leadId > 0
      ? await hasRecentFailedPayment(leadId).catch(() => false)
      : false;

  return (
    <>
      <FlowHeader />
      <main className="mx-auto w-full max-w-2xl px-4 pb-10 pt-6 sm:py-16">
      {/* Supporting reading, not a way out: the programme opens in a new tab,
          so the application stays open here at the step they are on. */}
      <a
        href={`/programmes/${params.slug}`}
        target="_blank"
        rel="noopener"
        aria-label={`${plainName(course.name)} programme details (opens in a new tab)`}
        className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/40 transition hover:text-white/70 sm:text-xs sm:tracking-[0.16em]"
      >
        {/* Phones: short, as the programme name is the title right below it
            (a long name cut with "…" could not be read in full there). */}
        <span className="sm:hidden">Programme details</span>
        <span className="hidden sm:inline">{plainName(course.name)} · Programme details</span>{" "}
        <span aria-hidden>↗</span>
      </a>

      {isJourneyComplete(application) ? (
        <JourneyFinished courseName={plainName(course.name)} mentorName={course.mentorName ?? undefined} />
      ) : (
      <ApplyWizard
        courseId={String(course.id)}
        courseSlug={params.slug}
        courseName={plainName(course.name)}
        mentorName={course.mentorName ?? undefined}
        // Whether booking is set up, not the Legend's address: the booking
        // routes look that up from the course on the server.
        hasLegendCalendar={Boolean(course.mentorEmail || course.faculty?.email)}
        sopQuestions={course.sopQuestions ?? []}
        caseroomRequired={Boolean(course.caseroomRequired)}
        caseroomCases={course.caseroomCases ?? []}
        caseroomAuto={usesAutoCases(course)}
        googleEnabled={isGoogleSignInEnabled()}
        autoContinue={searchParams?.auto === "1"}
        feeInr={
          course.dialogueFeeInr && course.dialogueFeeInr > 0
            ? String(Math.round(course.dialogueFeeInr))
            : process.env.APPLY_EXPLORATORY_FEE_INR || undefined
        }
        user={
          user
            ? {
                id: user.id,
                email: user.email,
                firstName: user.firstName,
                lastName: user.lastName,
              }
            : null
        }
        application={application}
        profile={profile}
        appointment={appointment}
        requestedStep={Number(searchParams?.step) || undefined}
        paymentReturn={
          // Set by the payment provider's return URL, which we wrote ourselves
          // at checkout. It says where they have been, not what they owe: the
          // wizard asks the server whether the money arrived either way.
          searchParams?.payment === "return"
            ? "return"
            : searchParams?.payment === "cancelled" || paymentFailed
              ? "cancelled"
              : undefined
        }
      />
      )}
      </main>
    </>
  );
}

/**
 * This one is finished.
 *
 * Shown to anyone arriving at a course they have already been through — the
 * day after paying, or a month later. It reads as the confirmation first
 * because that is what the page is most often opened for; the line about not
 * applying twice is there so a second attempt is not a mystery. Applying again
 * would raise a second lead for the same person and the same course, and put a
 * duplicate in front of the team. Another programme is still open to them, so
 * this points there rather than being a dead end.
 */
function JourneyFinished({
  courseName,
  mentorName,
}: {
  courseName: string;
  mentorName?: string;
}) {
  return (
    /* Phones: a size smaller all round; from sm up as it was. */
    <section className="mt-6 rounded-[18px] bg-ink-900/70 p-5 text-center ring-1 ring-white/[0.08] sm:mt-8 sm:rounded-[22px] sm:p-8">
      <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-emerald-500/15 ring-1 ring-emerald-400/40 sm:h-14 sm:w-14">
        <CheckCircle2 className="h-5 w-5 text-emerald-400 sm:h-7 sm:w-7" aria-hidden />
      </div>
      <h1 className="mt-3.5 font-sans text-[20px] font-extrabold leading-[1.2] tracking-[-0.015em] text-white sm:mt-5 sm:text-[26px]">You&rsquo;re all set</h1>
      <p className="mt-2 text-[13px] leading-relaxed text-white/75 sm:mt-3 sm:text-sm">
        Your slot for <span className="text-white">{courseName}</span>
        {mentorName ? ` with ${mentorName}` : ""} is booked and your application is with
        the team.
      </p>
      <p className="mt-2 text-[11.5px] text-white/45 sm:mt-3 sm:text-xs">
        You&rsquo;ve already applied for this programme, so there&rsquo;s nothing more to do
        here.
      </p>
      <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5 sm:mt-6 sm:gap-3">
        <Link
          href="/account#applications"
          className="inline-flex rounded-full bg-accent px-5 py-2.5 text-[13.5px] font-semibold text-white transition hover:bg-accent-deep sm:px-6 sm:py-3 sm:text-[15px]"
        >
          View your application
        </Link>
        <Link
          href="/programmes"
          className="inline-flex rounded-full border border-white/15 px-5 py-2.5 text-[13.5px] font-medium text-white/80 transition hover:border-white/25 hover:text-white sm:px-6 sm:py-3 sm:text-[15px]"
        >
          Browse other programmes
        </Link>
      </div>
    </section>
  );
}
