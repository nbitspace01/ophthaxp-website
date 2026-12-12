import Link from "next/link";
import { Check } from "lucide-react";
import { getLeadSummary, isConfigured, listApplications, STEP } from "@/lib/applyApi";
import { dialogueFeeForCourse, resolveCourseSlug } from "@/lib/courses";
import { DialogueBookingButton } from "./DialogueBooking";
import { MobileApplicationRows } from "./MobileDashboard";
import {
  headlineFor,
  isFullySubmitted,
  journeyProgress,
  nextActionFor,
  PHASES,
  type Headline,
  type JourneyProgress,
  type NextAction,
} from "@/lib/applicationStatus";
import { isPaidStatus, listPaymentsForLead, type PaymentRecord } from "@/lib/paymentsApi";
import { LEGAL } from "@/lib/legal";
import { safeRedirectPath } from "@/lib/utils";

/**
 * Everything a doctor has actually applied to, and what it cost.
 *
 * This is the part of the old account page that was doing real work, lifted out
 * whole so the redesign is a change of setting rather than a rewrite of the one
 * screen people depend on. It now lives under Pathways, beside the programmes
 * it is about, instead of being the entire dashboard.
 */

/**
 * Where "carry on" goes.
 *
 * The application is a page now, so this is `/apply/[slug]?step=N`. Rows saved
 * while the form was still a popup carry a `/programmes/[slug]` return path;
 * those map straight across, because both routes are keyed by the same slug.
 */
function resumeHref(returnPath: string | undefined, step: number): string {
  const safe =
    returnPath && safeRedirectPath(returnPath)
      ? returnPath.split("?")[0]
      : "";

  let base = "/programmes";
  if (safe.startsWith("/apply/")) base = safe;
  else if (/^\/program(me)?s\//.test(safe)) base = safe.replace(/^\/program(me)?s\//, "/apply/");

  return base === "/programmes" ? base : `${base}?step=${step}`;
}

function formatDate(value: string | null | undefined): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

/** Money as a doctor reading their bank statement would expect to see it. */
function formatMoney(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: currency || "INR",
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    // An unknown currency code should not take the panel down with it.
    return `${currency} ${amount.toLocaleString("en-IN")}`;
  }
}

/** One row, already joined to its status and its money. */
export interface ApplicationRow {
  id: string;
  courseName: string;
  mentorName?: string;
  submittedAt: string | null;
  lastSeenAt: string | null;
  submitted: boolean;
  /** Really sent: past the applicant's own steps (see isFullySubmitted). */
  fullySubmitted: boolean;
  leadStatus: string | null;
  headline: Headline;
  resumeTo: string;
  currentStep: number;
  payments: PaymentRecord[];
  /**
   * Set when the next action is booking or paying for the Dialogue, which the
   * card then does in a popup over Your Space instead of sending them to the
   * apply page. Absent when the course cannot be resolved: the card falls back
   * to the link, exactly as before.
   */
  booking?: { applicationId: number; courseSlug: string; feeInr?: string };
}

/**
 * Fetch the applications, their statuses and their payments in one go.
 *
 * The three reads are joined here rather than in a page so the Pathways tab can
 * both summarise them and list them from a single trip to the platform.
 */
export async function loadApplications(email: string): Promise<ApplicationRow[]> {
  const applications = isConfigured() ? await listApplications(email) : [];

  // Only submitted applications have a lead, and the lead is where the status
  // after submission lives. What they have actually been charged comes from the
  // platform's payments record — the same rows the finance side reconciles — so
  // a doctor and the team are always looking at one set of numbers.
  //
  // Statuses and payments do not depend on each other, so both are read at the
  // same time (they used to wait one after the other, a second round trip on
  // every account page load).
  const [leads, payments] = await Promise.all([
    Promise.all(
      applications.map((app) =>
        app.status === "submitted" && app.lead_id
          ? getLeadSummary(app.lead_id).catch(() => null)
          : Promise.resolve(null),
      ),
    ),
    Promise.all(
      applications.map((app) =>
        app.status === "submitted" && app.lead_id
          ? listPaymentsForLead(app.lead_id).catch(() => [])
          : Promise.resolve([] as PaymentRecord[]),
      ),
    ),
  ]);
  const leadStatuses = leads.map((l) => l?.status ?? null);

  // The applications whose next step is booking or paying for the Dialogue
  // (submitted, the lead not moved on, the slot or checkout step) get what the
  // popup needs: the course's page link and its Dialogue fee. Looked up only
  // for those, from the course list the page already loads.
  const bookings = await Promise.all(
    applications.map(async (app, index) => {
      const step = Number(app.current_step) || 0;
      const leadNew = String(leadStatuses[index] ?? "new").trim() === "new";
      if (app.status !== "submitted" || !leadNew || app.id == null) return undefined;
      if (step !== STEP.booking && step !== STEP.checkout) return undefined;
      const saved = typeof app.return_path === "string" ? app.return_path.split("?")[0] : "";
      const slugHint = saved.match(/^\/(?:apply|programmes|programs)\/([^/]+)/)?.[1] ?? null;
      const courseSlug = await resolveCourseSlug(app.course_id, slugHint).catch(() => null);
      if (!courseSlug) return undefined;
      const fee = await dialogueFeeForCourse(courseSlug).catch(() => null);
      return { applicationId: Number(app.id), courseSlug, feeInr: fee ? String(fee) : undefined };
    }),
  );

  return applications.map((app, index) => ({
    id: String(app.id ?? index),
    courseName: app.course_name || "Your application",
    mentorName: app.mentor_name,
    submittedAt: formatDate(app.submitted_at),
    lastSeenAt: formatDate(app.last_seen_at),
    submitted: app.status === "submitted",
    fullySubmitted: isFullySubmitted({
      applicationStatus: app.status,
      currentStep: app.current_step,
      leadStatus: leadStatuses[index],
    }),
    leadStatus: leadStatuses[index],
    headline: headlineFor({
      applicationStatus: app.status,
      currentStep: app.current_step,
      leadStatus: leadStatuses[index],
      decisionReason: leads[index]?.decisionReason,
      amountDueInr: leads[index]?.amountDueInr,
      creditInr: leads[index]?.creditInr,
      dialogueMissedBy: leads[index]?.dialogueMissedBy,
    }),
    // Through the server-side resolver so a renamed course cannot 404.
    resumeTo:
      app.id != null
        ? `/account/continue?id=${app.id}`
        : resumeHref(app.return_path, Number(app.current_step) || 1),
    currentStep: Number(app.current_step) || 1,
    payments: payments[index],
    booking: bookings[index],
  }));
}

/**
 * The applications, two to a row.
 *
 * Except when there is only one, which is most people: half a card beside half
 * an empty column reads as something that failed to load. A lone application
 * takes the full width instead, and the pairs come back the moment there are
 * two of them.
 */
export function ApplicationList({ rows }: { rows: ApplicationRow[] }) {
  if (rows.length === 0) return <ApplicationsEmpty />;

  return (
    <>
      {/* Phones: one short row each; the full card opens from the foot. */}
      <MobileApplicationRows
        items={rows.map((row) => ({
          id: row.id,
          title: row.courseName,
          status: TONE_LABELS[row.headline.tone],
          statusCls: TONE_STYLES[row.headline.tone],
          card: <ApplicationCard {...row} />,
        }))}
      />
      <div className={`hidden gap-6 sm:grid ${rows.length > 1 ? "lg:grid-cols-2" : ""}`}>
        {rows.map((row) => (
          <ApplicationCard key={row.id} {...row} />
        ))}
      </div>
    </>
  );
}

export function ApplicationsEmpty() {
  return (
    <div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.02] px-6 py-14 text-center">
      <h3 className="font-sans text-base font-bold text-white">Nothing applied for yet</h3>
      <p className="mx-auto mt-3 max-w-sm text-sm leading-relaxed text-white/55">
        When you apply to a programme it shows up here, with everything you have filled in so far
        and where it has got to.
      </p>
      {/* Up to the top of this same section (the Explore Programmes card on
          desktop, the Programmes card on phones, where the big card is
          hidden), rather than out to the programmes site. See `app/account/page.tsx`. */}
      <Link
        href="#pathways"
        className="mt-7 inline-flex rounded-full bg-accent px-6 py-3 text-[15px] font-semibold text-white transition hover:bg-accent-deep"
      >
        Browse programmes
      </Link>
    </div>
  );
}

const TONE_STYLES: Record<Headline["tone"], string> = {
  draft: "bg-amber-500/10 text-amber-200 ring-amber-500/30",
  progress: "bg-accent/15 text-accent-tint ring-accent/30",
  done: "bg-emerald-500/10 text-emerald-300 ring-emerald-400/30",
  closed: "bg-white/[0.06] text-white/60 ring-white/15",
};

const TONE_LABELS: Record<Headline["tone"], string> = {
  draft: "In progress",
  progress: "Submitted",
  done: "Enrolled",
  closed: "Closed",
};

function ApplicationCard({
  courseName,
  mentorName,
  submittedAt,
  lastSeenAt,
  submitted,
  fullySubmitted,
  leadStatus,
  headline,
  resumeTo,
  currentStep,
  payments,
  booking,
}: ApplicationRow) {
  return (
    <section className="flex flex-col rounded-[22px] bg-ink-900/70 p-6 ring-1 ring-white/[0.08] sm:p-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-sans text-base font-bold text-white sm:text-lg">{courseName}</h3>
          {mentorName ? <p className="mt-1 text-sm text-white/55">with {mentorName}</p> : null}
        </div>
        <span
          className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] ring-1 ${TONE_STYLES[headline.tone]}`}
        >
          {TONE_LABELS[headline.tone]}
        </span>
      </div>

      <div className="mt-5 rounded-xl bg-white/[0.03] px-4 py-4 ring-1 ring-white/[0.06]">
        <p className="text-sm font-semibold text-white">{headline.title}</p>
        <p className="mt-1 text-sm text-white/65">{headline.body}</p>
      </div>

      {/* One track for drafts and submitted alike: Application → Dialogue →
          Onboarding, the line after each phase filling as its small steps get
          done. Then the one thing to do next. */}
      <JourneyTrack
        progress={journeyProgress({
          applicationStatus: submitted ? "submitted" : "draft",
          currentStep,
          leadStatus,
        })}
      />
      {submitted ? <Payments payments={payments} /> : null}
      {(() => {
        const action = nextActionFor({
          applicationStatus: submitted ? "submitted" : "draft",
          currentStep,
          leadStatus,
        });
        // Booking and paying for the Dialogue happen right here, in a popup.
        return booking && action.primary ? (
          <DialogueBookingButton
            applicationId={booking.applicationId}
            courseSlug={booking.courseSlug}
            courseName={courseName}
            mentorName={mentorName}
            feeInr={booking.feeInr}
            label={action.label}
            fallbackHref={resumeTo}
          />
        ) : (
          <CardAction href={resumeTo} action={action} />
        );
      })()}

      <p className="mt-6 text-xs text-white/35">
        {fullySubmitted && submittedAt
          ? `Submitted ${submittedAt}`
          : lastSeenAt
            ? `Last saved ${lastSeenAt}`
            : null}
      </p>
    </section>
  );
}

/**
 * Application → Dialogue → Onboarding, left to right.
 *
 * Three markers, the admissions process as the team runs it. The small steps
 * inside each phase are not listed (nor is everything already done): the line
 * after a phase fills as its steps get done, and a soft glow sits where the
 * applicant is now. The header names the one step they are on.
 *
 * A rejection keeps the track but never the accent past Dialogue, which
 * everywhere else means progress.
 */
function JourneyTrack({ progress }: { progress: JourneyProgress }) {
  const { fill, current, closed, complete } = progress;
  // The step they are on; the phase is already named by the glowing marker.
  const where = closed ? "Closed" : complete ? "Complete" : (progress.stepLabel ?? PHASES[current].label);

  return (
    <div className="mt-6">
      <div className="flex items-center justify-between gap-3">
        <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/45">
          Progress
        </span>
        <span className="min-w-0 truncate text-xs text-white/50">{where}</span>
      </div>

      <ol className="mt-5 grid grid-cols-3" aria-label={`Progress: ${where}`}>
        {PHASES.map((phase, i) => {
          const stopped = closed && i >= 1; // the journey ended at Dialogue
          const done = !stopped && fill[i] >= 1;
          const here = !closed && !complete && i === current;
          const pct = stopped ? 0 : Math.round(fill[i] * 100);

          return (
            <li key={phase.key} className="flex min-w-0 flex-col gap-2">
              <div className="flex items-center">
                <span
                  aria-hidden
                  className={`relative z-10 flex h-[27px] w-[27px] shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ring-1 transition ${
                    stopped && i === 1
                      ? "bg-white/[0.06] text-white/60 ring-white/20"
                      : done
                        ? "bg-accent text-white ring-accent"
                        : here
                          ? "bg-accent/20 text-accent-soft ring-accent/60 shadow-[0_0_14px_rgba(183,90,68,0.55)]"
                          : "bg-ink-850 text-white/30 ring-white/10"
                  }`}
                >
                  {done ? <Check className="h-3.5 w-3.5" strokeWidth={2.5} /> : i + 1}
                </span>

                {/* The phase's own progress, as far as the next marker. */}
                <span aria-hidden className="relative mx-1.5 h-[3px] flex-1 rounded-full bg-white/10">
                  <span
                    className="absolute inset-y-0 left-0 rounded-full bg-accent transition-[width] duration-500"
                    style={{ width: `${pct}%` }}
                  />
                  {here && pct > 0 && pct < 100 ? (
                    <span
                      className="absolute top-1/2 h-[9px] w-[9px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent shadow-[0_0_12px_3px_rgba(183,90,68,0.6)]"
                      style={{ left: `${pct}%` }}
                    />
                  ) : null}
                </span>
              </div>

              <p
                className={`truncate text-[12px] leading-tight ${
                  done || here ? "font-medium text-white" : "text-white/35"
                }`}
              >
                {stopped && i === 1 ? "Not this cohort" : phase.label}
              </p>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/**
 * The card's one button: prominent when there is something for the applicant
 * to do ("Book your Dialogue slot", "Confirm and pay"), a quiet way back in
 * when the next move is the Legend's or the team's.
 */
function CardAction({ href, action }: { href: string; action: NextAction }) {
  return (
    <Link
      href={href}
      className={
        action.primary
          ? "mt-5 inline-flex h-9 items-center self-start whitespace-nowrap rounded-full bg-accent px-4 text-[13px] font-semibold text-white transition hover:bg-accent-deep sm:mt-6 sm:h-auto sm:px-6 sm:py-3 sm:text-[15px]"
          : "mt-5 inline-flex h-9 items-center self-start whitespace-nowrap rounded-full border border-white/15 px-4 text-[13px] font-semibold text-white/80 transition hover:border-white/25 hover:text-white sm:mt-6 sm:h-auto sm:px-5 sm:py-2.5 sm:text-sm"
      }
    >
      {action.label}
      {action.primary ? " →" : ""}
    </Link>
  );
}

/**
 * Every status the payments module defines, said plainly.
 *
 * `collected` is the platform's word for money taken outside a gateway — cash,
 * a bank transfer, a cheque — which reads as nothing at all to the person who
 * handed it over, so it is called what it is.
 */
const PAYMENT_STATUS: Record<string, { label: string; className: string }> = {
  succeeded: { label: "Paid", className: "bg-emerald-500/10 text-emerald-300 ring-emerald-400/30" },
  collected: { label: "Paid", className: "bg-emerald-500/10 text-emerald-300 ring-emerald-400/30" },
  pending: { label: "Processing", className: "bg-amber-500/10 text-amber-200 ring-amber-500/30" },
  failed: { label: "Failed", className: "bg-red-500/10 text-red-300 ring-red-500/30" },
  canceled: { label: "Cancelled", className: "bg-white/[0.06] text-white/60 ring-white/15" },
};

const PAYMENT_METHOD: Record<string, string> = {
  razorpay: "Card / UPI / Netbanking",
  stripe: "Card",
  cashfree: "Card / UPI / Netbanking",
  cash: "Paid directly",
};

/**
 * The money, as a doctor needs to see it.
 *
 * Three questions, and this answers all three without anybody having to write
 * in: did it go through, what was I charged, and what do I quote if it did not.
 * The reference is the thing support and the payment provider both search on,
 * so it is shown in full rather than truncated prettily.
 *
 * Refunds are **shown, not started**. Moving money back is the team's to do —
 * the fee is refundable in full if the call is cancelled more than 24 hours
 * ahead, and that is a decision with a rule behind it, not a button. What a
 * refund already issued looks like here is a line under the payment saying so.
 *
 * Nothing renders at all until there is something to show: an application that
 * has not reached checkout should not sprout an empty "Payments" heading.
 */
function Payments({ payments }: { payments: PaymentRecord[] }) {
  if (payments.length === 0) return null;

  const anyPaid = payments.some((payment) => isPaidStatus(payment.status));

  return (
    <div className="mt-6">
      <h4 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/45">
        Payments
      </h4>

      <ul className="mt-3 grid gap-2">
        {payments.map((payment) => {
          const tone = PAYMENT_STATUS[payment.status.toLowerCase()] ?? {
            label: payment.status || "Unknown",
            className: "bg-white/[0.06] text-white/60 ring-white/15",
          };
          const paidOn = formatDate(payment.paidAt);
          const method = PAYMENT_METHOD[payment.method.toLowerCase()] || payment.method;
          const refunded = payment.refundedAmount > 0;

          return (
            <li key={payment.id} className="rounded-xl bg-ink-800 px-4 py-3.5 ring-1 ring-white/10">
              <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white">
                    {formatMoney(payment.amountPaid, payment.currency)}
                    {payment.description ? (
                      <span className="font-normal text-white/50"> · {payment.description}</span>
                    ) : null}
                  </p>
                  <p className="mt-1 text-xs text-white/45">
                    {[paidOn, method].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] ring-1 ${tone.className}`}
                >
                  {tone.label}
                </span>
              </div>

              <p className="mt-2.5 break-all font-mono text-[11px] leading-relaxed text-white/40">
                Ref {payment.reference}
              </p>

              {refunded ? (
                <p className="mt-2 rounded-[8px] bg-white/[0.04] px-2.5 py-1.5 text-xs text-white/70">
                  {formatMoney(payment.refundedAmount, payment.currency)} refunded
                  {payment.refundedAmount < payment.amountPaid ? " (partial)" : ""} — it can take
                  5–7 working days to reach your account.
                </p>
              ) : null}
            </li>
          );
        })}
      </ul>

      <p className="mt-3 text-xs leading-relaxed text-white/40">
        {anyPaid ? (
          <>
            Need a receipt or a refund? Write to{" "}
            <a
              href={`mailto:${LEGAL.supportEmail}`}
              className="text-white/60 underline underline-offset-2 hover:text-white"
            >
              {LEGAL.supportEmail}
            </a>{" "}
            quoting the reference above. See our{" "}
            <Link
              href="/refunds"
              className="text-white/60 underline underline-offset-2 hover:text-white"
            >
              refund policy
            </Link>
            .
          </>
        ) : (
          <>
            A payment shows as processing until your bank confirms it, usually within a few
            minutes. Money is only ever taken once — if you see a charge that is not listed here,
            write to{" "}
            <a
              href={`mailto:${LEGAL.supportEmail}`}
              className="text-white/60 underline underline-offset-2 hover:text-white"
            >
              {LEGAL.supportEmail}
            </a>
            .
          </>
        )}
      </p>
    </div>
  );
}

