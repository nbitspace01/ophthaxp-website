import { STEP } from "@/lib/applyApi";

/**
 * Turning an application's state into something a doctor can read.
 *
 * A draft is described by which step it stopped on. Everything after
 * submission is described by the lead's status, because that is what the team
 * actually moves along — the booking fee, the Legend's decision, the course fee.
 * The values mirror `LEAD_STATUS` in the platform's `enrollment.service.ts`.
 */

export type LeadStatus =
  | "new"
  | "call_fee_paid"
  | "dialogue_completed"
  | "selected"
  | "not_selected"
  | "course_fee_paid"
  | "enrolled";

export interface Stage {
  key: string;
  label: string;
  /**
   * The label when the stages are laid out side by side and each one only gets
   * a sliver of the card's width. Says the same thing in as few words as it can.
   */
  short: string;
  /** What the applicant should understand has happened, or is expected of them. */
  detail: string;
}

/**
 * The path an application walks, in order.
 *
 * `not_selected` is deliberately absent: it is an outcome of the decision
 * stage, not a stage of its own, and is handled separately below.
 */
export const STAGES: Stage[] = [
  {
    key: "new",
    label: "Application received",
    short: "Received",
    detail: "Our team is reviewing your application.",
  },
  {
    key: "call_fee_paid",
    label: "Dialogue booked",
    short: "Dialogue",
    detail: "Your Dialogue with your Legend is confirmed. Join at the booked time.",
  },
  {
    key: "dialogue_completed",
    label: "Awaiting decision",
    short: "Awaiting",
    detail: "Your Dialogue is complete. Your Legend is making their decision.",
  },
  {
    key: "selected",
    label: "Accepted — you're a Star",
    short: "Star",
    detail:
      "Your Legend has accepted you. Our admissions team will begin onboarding and share your programme payment link.",
  },
  {
    key: "course_fee_paid",
    label: "Seat confirmed",
    short: "Seat held",
    detail: "Your course fee is paid and your seat is held.",
  },
  {
    key: "enrolled",
    label: "Enrolled",
    short: "Enrolled",
    detail: "You're in. Your LMS details are on their way.",
  },
];

/** How far along a status sits. Mirrors LEAD_STATUS_RANK on the platform. */
const RANK: Record<string, number> = {
  new: 0,
  call_fee_paid: 1,
  dialogue_completed: 2,
  // A decision either way is the same stage of the funnel.
  selected: 3,
  not_selected: 3,
  course_fee_paid: 4,
  enrolled: 5,
};

export function stageRank(status: string | null | undefined): number {
  return RANK[String(status ?? "").trim()] ?? 0;
}

/**
 * How far the applicant's own progress has carried them.
 *
 * The ladder is really the business's view — it moves when a payment lands or
 * a Legend decides. But the Star does the first part of it themselves, and
 * until the payment webhook exists nothing would ever move the lead off `new`,
 * so the ladder would sit at step one however far they had actually got.
 *
 * A slot only counts as booked once it is paid for, which in the flow is the
 * end of checkout — `STEP.done`. Choosing a time without paying is not yet a
 * booking, so step 4 deliberately does not raise it.
 */
export function stageRankFromStep(currentStep: number | null | undefined): number {
  return Number(currentStep) >= 5 ? RANK.call_fee_paid : 0;
}

/** The further along of the two views. */
export function combinedStageRank(
  leadStatus: string | null | undefined,
  currentStep: number | null | undefined,
): number {
  return Math.max(stageRank(leadStatus), stageRankFromStep(currentStep));
}

/**
 * Whether an application has really been sent, as the applicant sees it.
 *
 * The platform marks an application "submitted" as soon as its details step is
 * saved, before the applicant has done their Caseroom cases. Filling in data is
 * not sending an application, so until the applicant's own steps up to booking
 * are done (or the lead has moved on) it is still theirs to finish: it must
 * not read as "Submitted" or "Application received".
 */
export function isFullySubmitted(input: {
  applicationStatus?: string;
  currentStep?: number;
  leadStatus?: string | null;
}): boolean {
  if (input.applicationStatus !== "submitted") return false;
  const leadMovedOn = String(input.leadStatus ?? "new").trim() !== "new";
  return leadMovedOn || Number(input.currentStep) >= STEP.booking;
}

export function isRejected(status: string | null | undefined): boolean {
  return String(status ?? "").trim() === "not_selected";
}

export interface Headline {
  title: string;
  body: string;
  tone: "draft" | "progress" | "done" | "closed";
}

/** The one-line summary at the top of an application card. */
export function headlineFor(input: {
  applicationStatus?: string;
  currentStep?: number;
  leadStatus?: string | null;
  /** The Legend's applicant-facing reason, when rejected. */
  decisionReason?: string | null;
  /** The programme balance after the Dialogue fee credit, once accepted. */
  amountDueInr?: number | null;
  creditInr?: number | null;
  /** Set when the booked Dialogue was missed (applicant / legend / both). */
  dialogueMissedBy?: string | null;
}): Headline {
  if (input.applicationStatus !== "submitted") {
    const step = Number(input.currentStep) >= 2 ? 2 : 1;
    return {
      tone: "draft",
      title: step === 2 ? "Almost there" : "Not finished yet",
      body:
        step === 2
          ? "Your details are saved. One step left before we can send it."
          : "We've saved what you entered. Pick up where you left off whenever you like.",
    };
  }

  // Submitted, but the applicant still has steps of their own: booking the
  // call, confirming it, paying. Their next action beats the lead's status,
  // because the lead cannot move until they take it.
  // Once the lead has moved on (the Dialogue fee is paid, or later), the saved
  // wizard step is out of date and must not ask them to do what is done.
  const leadMovedOn = String(input.leadStatus ?? "new").trim() !== "new";
  const step = leadMovedOn ? 0 : Number(input.currentStep) || 0;
  // Saved as "submitted" while the applicant's own steps are still to do —
  // the details are in, the cases are not. That is an unfinished application:
  // "In progress", never "Application received" / "being reviewed".
  if (!leadMovedOn && step < STEP.booking) {
    return step === STEP.cases
      ? {
          tone: "draft",
          title: "Complete your Caseroom",
          body: "Your details are saved. Your Legend has assigned case(s) — submit them to send your application and open Dialogue booking.",
        }
      : {
          tone: "draft",
          title: "Not finished yet",
          body: "Your details are saved. Finish the remaining steps to send your application.",
        };
  }
  if (step === 3) {
    return {
      tone: "progress",
      title: "Pick a time with your Legend",
      body: "Your application is in. Choose a slot from your Legend's availability.",
    };
  }
  if (step === 4) {
    return {
      tone: "progress",
      title: "Confirm and pay",
      body: "One step left — confirm your slot and pay to lock it in.",
    };
  }

  const status = String(input.leadStatus ?? "new").trim();

  if (Number(input.currentStep) >= 5 && status === "new") {
    return {
      tone: "progress",
      title: "Slot booked",
      body: "Your session is confirmed. We'll be in touch with the details.",
    };
  }

  // PDF exceptions: a missed Dialogue is recorded, so it must not still read "booked".
  if (status === "call_fee_paid" && input.dialogueMissedBy) {
    return {
      tone: "progress",
      title: "Dialogue missed",
      body:
        input.dialogueMissedBy === "legend"
          ? "Your Legend could not make the Dialogue. Your fee is kept for you — our team will contact you to rebook."
          : "The Dialogue did not take place. Your fee stays linked to your application — our team will contact you about next steps.",
    };
  }

  if (status === "enrolled") {
    return {
      tone: "done",
      title: "You're enrolled",
      body: "Your place is confirmed. Check your email for your LMS account details.",
    };
  }
  if (isRejected(status)) {
    return {
      tone: "closed",
      title: "Rejected",
      body: input.decisionReason
        ? `Your Legend's note: ${input.decisionReason} This application is now closed.`
        : "Your Legend could not offer you a place this time. This application is now closed; the reason has been emailed to you.",
    };
  }
  if (status === "selected") {
    const rupees = (n: number) => `Rs. ${n.toLocaleString("en-IN")}`;
    const balance =
      typeof input.amountDueInr === "number" && input.amountDueInr > 0
        ? ` Balance to pay: ${rupees(input.amountDueInr)}${
            input.creditInr ? ` (after your ${rupees(input.creditInr)} Dialogue fee credit)` : ""
          }.`
        : "";
    return {
      tone: "progress",
      title: "Accepted — you're a Star",
      body: `Congratulations! Our admissions team will begin your onboarding and share your programme payment link.${balance}`,
    };
  }

  const stage = STAGES[stageRank(status)] ?? STAGES[0];
  return {
    tone: "progress",
    title: stage.label,
    body: stage.detail,
  };
}

/* ── The admissions journey, in three phases ───────────────────────────────
 *
 * Application → Dialogue → Onboarding: the order the admissions team runs it.
 * Each phase has its own small steps, which are not listed on the card; their
 * progress shows as how far the line after the phase has filled. Two of the
 * four Application steps done = the line to Dialogue half full.
 */

export interface Phase {
  key: "application" | "dialogue" | "onboarding";
  label: string;
  /** The small steps inside the phase, in order, named as what is still to do. */
  steps: string[];
}

export const PHASES: Phase[] = [
  {
    key: "application",
    label: "Application",
    // Mirrors the apply wizard: details, cases, slot, payment.
    steps: ["Your details", "Your cases", "Pick a Dialogue slot", "Confirm & pay"],
  },
  { key: "dialogue", label: "Dialogue", steps: ["Your Dialogue", "Legend's decision"] },
  { key: "onboarding", label: "Onboarding", steps: ["Programme fee", "Enrolment"] },
];

export interface JourneyProgress {
  /** 0–1 for each phase in PHASES order: how much of it is done. */
  fill: number[];
  /** The phase the applicant is in now (PHASES index). */
  current: number;
  /** The small step they are on, e.g. "Pick a Dialogue slot", or null when finished. */
  stepLabel: string | null;
  /** "2 of 4" within the current phase, or null when finished. */
  stepCount: string | null;
  /** The Legend did not offer a place: the journey stops at Dialogue. */
  closed: boolean;
  /** Enrolled: every phase full. */
  complete: boolean;
}

/**
 * Where an application stands on the three-phase journey.
 *
 * The application's own step drives the Application phase until the lead moves
 * on (a paid Dialogue fee or later); from then the lead's status drives it, the
 * same rule `headlineFor` uses, so the line and the headline never disagree.
 */
export function journeyProgress(input: {
  applicationStatus?: string;
  currentStep?: number;
  leadStatus?: string | null;
}): JourneyProgress {
  const status = String(input.leadStatus ?? "new").trim() || "new";
  const step = Number(input.currentStep) || 1;
  const leadMovedOn = status !== "new";
  const appSteps = PHASES[0].steps.length;

  // Application: steps finished = the wizard step they are on, minus one.
  const appDone = leadMovedOn || (input.applicationStatus === "submitted" && step >= STEP.done)
    ? appSteps
    : Math.min(Math.max(step - 1, 0), appSteps);

  // Dialogue: held, then decided.
  const dialogueDone =
    appDone < appSteps
      ? 0
      : status === "dialogue_completed"
        ? 1
        : ["selected", "not_selected", "course_fee_paid", "enrolled"].includes(status)
          ? 2
          : 0;

  // Onboarding: fee paid, then enrolled.
  const onboardingDone = status === "enrolled" ? 2 : status === "course_fee_paid" ? 1 : 0;

  const done = [appDone, dialogueDone, onboardingDone];
  const fill = PHASES.map((phase, i) => done[i] / phase.steps.length);
  const closed = isRejected(status);
  const complete = status === "enrolled";
  const current = complete ? PHASES.length - 1 : Math.max(0, fill.findIndex((f) => f < 1));
  const phase = PHASES[current];
  const stepIndex = Math.min(done[current], phase.steps.length - 1);

  return {
    fill,
    current,
    stepLabel: complete || closed ? null : phase.steps[stepIndex],
    stepCount: complete || closed ? null : `${stepIndex + 1} of ${phase.steps.length}`,
    closed,
    complete,
  };
}

export interface NextAction {
  label: string;
  /** True when the applicant has something to do; false = just a way back in. */
  primary: boolean;
}

/**
 * The one button an application card shows: the action the applicant has to
 * take next, or a quiet way back into the application when the next move is
 * the Legend's or the team's.
 */
export function nextActionFor(input: {
  applicationStatus?: string;
  currentStep?: number;
  leadStatus?: string | null;
}): NextAction {
  const status = String(input.leadStatus ?? "new").trim() || "new";
  const step = Number(input.currentStep) || 1;
  const view: NextAction = { label: "View application", primary: false };

  if (status !== "new") return view; // past the applicant's own steps
  if (input.applicationStatus !== "submitted") {
    return { label: step >= STEP.cases ? "Finish your application" : "Continue your application", primary: true };
  }
  if (step === STEP.cases) return { label: "Complete your Caseroom", primary: true };
  if (step === STEP.booking) return { label: "Book your Dialogue slot", primary: true };
  if (step === STEP.checkout) return { label: "Confirm and pay", primary: true };
  return view;
}
