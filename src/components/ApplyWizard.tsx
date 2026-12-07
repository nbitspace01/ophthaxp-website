"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, ChevronDown, Lock, Eye, EyeClosed } from "lucide-react";
import { ThemedSelect } from "@/components/ThemedSelect";
import { AdmissionCaseSteps } from "@/components/AdmissionCaseSteps";
import { SlotChoiceHint } from "@/components/SlotChoiceHint";
import { BottomSheet } from "@/components/BottomSheet";
import { keepPhoneChars } from "@/lib/utils";

/**
 * The whole application, step by step.
 *
 * Steps 1 and 2 are the form. Everything after step 4 happens once the
 * application has been sent — picking a slot from the Legend's availability,
 * paying for it, and only then the call actually going into the Legend's
 * diary.
 *
 * Checkout leaves the site. The Star goes to the organization's payment
 * provider and comes back to `?payment=return`, which is a hint and nothing
 * more: this component then asks the server, over and over for a short while,
 * whether the money has actually arrived. The server answers from the payment
 * the provider's webhook wrote, so the call is confirmed on the strength of
 * the money rather than on the strength of the browser returning.
 *
 * Every transition saves before it moves. Closing the tab anywhere costs
 * nothing — including on the gateway, because the payment lands on the lead
 * whether or not this page is still open.
 */

const QUALIFICATIONS = ["MBBS", "MS", "MD", "DNB", "FELLOW", "OTHER"] as const;

const INDIAN_STATES = [
  "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh", "Goa",
  "Gujarat", "Haryana", "Himachal Pradesh", "Jharkhand", "Karnataka", "Kerala",
  "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", "Mizoram", "Nagaland",
  "Odisha", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura",
  "Uttar Pradesh", "Uttarakhand", "West Bengal", "Andaman and Nicobar Islands",
  "Chandigarh", "Dadra and Nagar Haveli and Daman and Diu", "Delhi",
  "Jammu and Kashmir", "Ladakh", "Lakshadweep", "Puducherry",
];

/** The platform's password rules, checked before the round trip. */
function passwordProblem(password: string): string | null {
  if (password.length < 8) return "use at least 8 characters.";
  if (!/[a-z]/.test(password)) return "include a lowercase letter.";
  if (!/[A-Z]/.test(password)) return "include an uppercase letter.";
  if (!/[0-9]/.test(password)) return "include a number.";
  if (!/[^A-Za-z0-9]/.test(password)) return "include a symbol, such as ! or @.";
  return null;
}

// Internally the steps keep the platform's numbers (1 details, 3 slot, 4 pay,
// 5 done) so saved applications and the backend are untouched. The old step 2
// ("Your cases") only held the Submit button, which now runs at the end of
// step 1, so it is no longer shown or counted.
const STEP_LABELS_PLAIN = ["Your details", "Pick a slot", "Confirm & pay"] as const;
const STEP_LABELS_CASEROOM = ["Your details", "Caseroom", "Pick a slot", "Confirm & pay"] as const;

/** SOP answers as readable text for the team: each question, then its answer. */
function formatSopAnswers(questions: string[], answers: string[]): string {
  return questions
    .map((q, i) => `${q}\n${(answers[i] ?? "").trim()}`)
    .join("\n\n---\n\n");
}

/** Saved SOP text back into answers, matched to the questions by position. */
function readSopAnswers(saved: string | undefined, questions: string[]): string[] {
  const blocks = String(saved ?? "").split("\n\n---\n\n");
  return questions.map((_, i) => (blocks[i] ? blocks[i].split("\n").slice(1).join("\n") : ""));
}

/** Past the last form step: the journey is finished. */
const DONE_STEP = 5;

interface WizardUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
}

/** One bookable time, as the platform works it out. */
interface Slot {
  start: string;
  end: string;
  label: string;
  timeZone: string;
  durationMinutes: number;
}

export interface BookedAppointment {
  id: number;
  /** 'pending_payment' while the slot is only held; 'confirmed' once paid. */
  status?: string;
  startsAt: string;
  label: string;
  timeZone: string;
  meetingUrl?: string;
  legendName?: string;
}

interface ApplicationLike {
  id?: number;
  sop_answers?: string;
  status?: string;
  current_step?: number;
  first_name?: string;
  last_name?: string;
  email?: string;
  phone?: string;
  qualification?: string;
  state?: string;
  city?: string;
  pincode?: string;
}

export function ApplyWizard({
  courseId,
  courseSlug,
  courseName,
  mentorName,
  hasLegendCalendar,
  feeInr,
  user: initialUser,
  application,
  profile,
  appointment: initialAppointment,
  requestedStep,
  paymentReturn,
  sopQuestions = [],
  caseroomRequired = false,
  caseroomCases = [],
  caseroomAuto = false,
}: {
  courseId: string;
  courseSlug: string;
  courseName: string;
  mentorName?: string;
  /** Whether this course has a Legend calendar to book (the address stays on the server). */
  hasLegendCalendar?: boolean;
  /** The booking fee, in rupees, from the server's configuration. */
  feeInr?: string;
  user: WizardUser | null;
  application: ApplicationLike | null;
  profile: ApplicationLike | null;
  /** The call already booked for this application, if there is one. */
  appointment: BookedAppointment | null;
  requestedStep?: number;
  /** How they came back from the gateway, if they have just been to one. */
  paymentReturn?: "return" | "cancelled";
  /** The course's short SOP questions (PDF 1.1), answered in step 1. */
  sopQuestions?: string[];
  /** PDF 1.2: the Legend requires Caseroom; the cases come before the slot. */
  caseroomRequired?: boolean;
  caseroomCases?: Array<{ title: string; prompt: string }>;
  /** The cases are written for this applicant on the platform (not the course's own). */
  caseroomAuto?: boolean;
}) {
  const router = useRouter();

  /**
   * What we already know, in order of authority: an application in progress,
   * then their last application, then the account itself. A signed-in doctor
   * should never be asked for a name we are already holding.
   */
  const known: ApplicationLike = application ??
    profile ?? {
      first_name: initialUser?.firstName,
      last_name: initialUser?.lastName,
      email: initialUser?.email,
    };

  const [user, setUser] = useState<WizardUser | null>(initialUser);
  const [applicationId, setApplicationId] = useState<number | null>(
    application?.id ?? null,
  );
  // Caseroom (step 2) only when this course's Legend requires it.
  const caseroomOn = Boolean(caseroomRequired && (caseroomAuto || caseroomCases.length));
  const [step, setStep] = useState<number>(() => {
    // Step 2 is Caseroom, and only for a submitted application on a course
    // that requires it. Any other saved step 2 (details saved, never
    // submitted) finishes — and submits — from step 1.
    const normalise = (n: number) =>
      n === 2 ? (caseroomOn && application?.status === "submitted" ? 2 : 1) : n;
    if (requestedStep && requestedStep >= 1 && requestedStep <= 5) return normalise(requestedStep);
    return normalise(Number(application?.current_step) || 1);
  });
  // Already past submit (lead raised): step 1 must not post the form again.
  const [submitted, setSubmitted] = useState<boolean>(
    application?.status === "submitted",
  );

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [needsLogin, setNeedsLogin] = useState(false);
  const [justSignedUp, setJustSignedUp] = useState(false);

  /**
   * What step 1 shows when they come back to it.
   *
   * Each panel unmounts when the wizard moves on, so step 1's inputs are
   * uncontrolled and their `defaultValue`s would reset to whatever the server
   * sent — throwing away everything typed this session the moment somebody
   * pressed Back. Holding the last entered values here is what makes Back
   * genuinely a way to change details rather than a way to lose them.
   */
  const [entered, setEntered] = useState<Partial<ApplicationLike>>({});
  const shown: ApplicationLike = { ...known, ...entered };

  const [qualification, setQualification] = useState(known.qualification ?? "");
  const [stateValue, setStateValue] = useState(known.state ?? "");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  // PDF 1.1: answers to the course's short SOP questions, saved with step 1.
  const [sop, setSop] = useState<string[]>(() => readSopAnswers(known.sop_answers, sopQuestions));
  // PDF 1.2: answers to the Legend's cases (step 2).
  // The cases themselves: the course's, or (automatic) written for this
  // applicant and fetched when step 2 opens.
  const [cases, setCases] = useState<Array<{ title: string; prompt: string }>>(() =>
    caseroomAuto ? [] : caseroomCases,
  );
  const [casesState, setCasesState] = useState<"idle" | "loading" | "ready" | "failed">(
    caseroomAuto ? "idle" : "ready",
  );
  const [casesError, setCasesError] = useState<string | null>(null);
  const [caseAnswers, setCaseAnswers] = useState<string[]>(() => caseroomCases.map(() => ""));

  // Booking. `booked` is the call that exists; `slot` is the one being chosen.
  const [booked, setBooked] = useState<BookedAppointment | null>(initialAppointment);
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [slot, setSlot] = useState<Slot | null>(null);
  const [slotsNotice, setSlotsNotice] = useState<string | null>(null);
  const [slotsError, setSlotsError] = useState<string | null>(null);
  const [loadingSlots, setLoadingSlots] = useState(false);
  // Phones: the times open in a bottom popup from a "Choose a time" box.
  const [timesOpen, setTimesOpen] = useState(false);
  const [movedNotice, setMovedNotice] = useState<string | null>(null);

  // Checkout. `paying` is the moment between clicking and the redirect;
  // `confirming` is the wait on the other side of it, while the payment
  // works its way from the gateway to the platform.
  const [paying, setPaying] = useState(false);
  // Starts true on a return so the panel opens on the spinner rather than on a
  // Pay button somebody has just used — but only when there is an application
  // to poll about, or nothing would ever turn it off again.
  const [confirming, setConfirming] = useState(
    paymentReturn === "return" && Boolean(application?.id),
  );
  const [paymentStalled, setPaymentStalled] = useState(false);
  // What to quote if anything needs chasing. Shown on the finished panel so
  // nobody has to go hunting through email for it.
  const [paymentRef, setPaymentRef] = useState<string | null>(null);
  const [paymentCancelled, setPaymentCancelled] = useState(
    paymentReturn === "cancelled",
  );

  /** Move to a step and leave a trace of it in the URL. */
  const goTo = (next: number) => {
    setStep(next);
    setErrorMsg(null);

    // Finishing is the one move that must not ask the server for the page
    // again. The page reads the saved step, sees a finished journey and puts
    // the "already applied" notice where this wizard is — right for somebody
    // coming back next week, wrong for the person who has this second paid and
    // is owed their confirmation. The address still changes, so a refresh or a
    // shared link lands on the finished panel the server renders.
    if (next >= DONE_STEP) {
      window.history.replaceState(null, "", `/apply/${courseSlug}?step=${next}`);
      return;
    }

    router.replace(`/apply/${courseSlug}?step=${next}`, { scroll: false });
  };

  /** Save the step marker so returning lands in the right place. */
  const saveStep = async (next: number) => {
    if (!applicationId) return;
    await fetch("/api/applications", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id: applicationId, current_step: next }),
    }).catch(() => undefined);
  };

  // ─── step 1 ────────────────────────────────────────────────────────────────

  const submitDetails = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);

    if (!qualification) {
      setErrorMsg("Please select your qualification.");
      return;
    }
    const sopMissing = sopQuestions.findIndex((_, i) => !(sop[i] ?? "").trim());
    if (!submitted && sopMissing >= 0) {
      setErrorMsg(`Please answer: ${sopQuestions[sopMissing]}`);
      return;
    }
    if (!user) {
      const problem = passwordProblem(password);
      if (problem) return setErrorMsg(`Password: ${problem}`);
      if (password !== confirmPassword) return setErrorMsg("The two passwords do not match.");
    }

    // Details were already submitted; they are locked, so just move on.
    if (submitted && applicationId) {
      goTo(caseroomOn ? 2 : 3);
      return;
    }

    setBusy(true);
    setErrorMsg(null);

    // Kept before the request rather than after it: whatever happens next,
    // these are their answers and coming back must show them.
    setEntered({
      first_name: user?.firstName ?? String(data.get("firstName") ?? "").trim(),
      last_name: user?.lastName ?? String(data.get("lastName") ?? "").trim(),
      email: user?.email ?? String(data.get("email") ?? "").trim(),
      phone: String(data.get("phone") ?? "").trim(),
      city: String(data.get("city") ?? "").trim(),
      pincode: String(data.get("pincode") ?? "").trim(),
    });

    try {
      const res = await fetch("/api/applications", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          first_name: user?.firstName ?? String(data.get("firstName") ?? "").trim(),
          last_name: user?.lastName ?? String(data.get("lastName") ?? "").trim(),
          email: user?.email ?? String(data.get("email") ?? "").trim(),
          phone: String(data.get("phone") ?? "").trim(),
          qualification,
          state: stateValue,
          city: String(data.get("city") ?? "").trim(),
          pincode: String(data.get("pincode") ?? "").trim(),
          password,
          course_id: courseId,
          course_name: courseName,
          mentor_name: mentorName ?? "",
          return_path: `/apply/${courseSlug}`,
          ...(sopQuestions.length ? { sop_answers: formatSopAnswers(sopQuestions, sop) } : {}),
        }),
      });
      const body = await res.json().catch(() => ({}));

      // Finished this one already - in another tab, or before coming back to
      // this page. The route refuses the duplicate rather than raising a second
      // lead, and handing the page back to the server is the whole answer: it
      // renders an "already applied" notice in place of this wizard.
      if (body?.alreadyApplied) {
        window.location.reload();
        return;
      }

      if (!res.ok) throw new Error(body?.error ?? "Could not save your details");

      if (body?.requiresLogin) {
        setNeedsLogin(true);
        return;
      }
      if (body?.applicationId == null) {
        throw new Error("We could not save your application just now. Please try again.");
      }

      setApplicationId(body.applicationId);
      setJustSignedUp(Boolean(body.signedUp));

      // Details saved — submit straight away (this used to be step 2's button).
      // `user` is set only afterwards: setting it now would swap the form's
      // fields for the "Applying as" card for the second the submit takes,
      // which looked like another step flashing past.
      const ok = await submitApplication(body.applicationId);
      if (body.user) setUser(body.user);
      if (ok) goTo(caseroomOn ? 2 : 3);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  };

  // ─── step 2 → submit ───────────────────────────────────────────────────────

  /** Raises the lead and moves the row to step 3. True when it worked. */
  const submitApplication = async (id: number): Promise<boolean> => {
    try {
      const res = await fetch("/api/applications/submit", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body?.error ?? "Submission failed");
      setSubmitted(true);
      return true;
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Something went wrong");
      return false;
    }
  };

  // ─── step 2 — Caseroom (only when the Legend requires it) ──────────────────

  /**
   * Automatic cases: ask until they are written. The first ask starts the
   * writing on the platform (about half a minute), later asks just read them;
   * they are kept on the application, so coming back shows the same cases.
   */
  const loadCases = useCallback(
    async (retry = false) => {
      if (!applicationId) return;
      setCasesState("loading");
      setCasesError(null);
      const deadline = Date.now() + 4 * 60_000;
      let first = true;
      while (Date.now() < deadline) {
        try {
          const qs = `id=${applicationId}${retry && first ? "&retry=1" : ""}`;
          first = false;
          const res = await fetch(`/api/applications/caseroom?${qs}`, { cache: "no-store" });
          const data = await res.json().catch(() => ({}));
          if (data?.status === "ready" && Array.isArray(data.cases) && data.cases.length) {
            setCases(data.cases);
            setCaseAnswers((prev) => data.cases.map((_: unknown, i: number) => prev[i] ?? ""));
            setCasesState("ready");
            return;
          }
          if (!res.ok || data?.status === "failed" || data?.status === "none") {
            setCasesError(data?.error || "We could not prepare your cases just now.");
            setCasesState("failed");
            return;
          }
        } catch {
          // A dropped request is just asked again.
        }
        await new Promise((r) => setTimeout(r, 4000));
      }
      setCasesError("Preparing your cases is taking longer than usual.");
      setCasesState("failed");
    },
    [applicationId],
  );

  useEffect(() => {
    if (step === 2 && caseroomOn && caseroomAuto && casesState === "idle") void loadCases();
  }, [step, caseroomOn, caseroomAuto, casesState, loadCases]);

  const submitCases = async () => {
    if (!applicationId) return setErrorMsg("Your application could not be found.");
    if (!cases.length) return setErrorMsg("Your cases are still being prepared.");
    const missing = cases.findIndex((_, i) => !(caseAnswers[i] ?? "").trim());
    if (missing >= 0) {
      return setErrorMsg(`Please answer ${cases[missing].title || `case ${missing + 1}`}.`);
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/applications/caseroom", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: applicationId, answers: caseAnswers }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "Your cases could not be saved. Please try again.");
      goTo(3);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Your cases could not be saved.");
    } finally {
      setBusy(false);
    }
  };

  // ─── step 3 — the Legend's real availability ───────────────────────────────

  /**
   * Load the times this Legend can actually take.
   *
   * Worked out on the server: their published hours minus whatever is already
   * in their Google Calendar. The list is therefore only true for as long as
   * it is on screen, which is why booking re-checks the chosen time rather
   * than trusting what was clicked.
   */
  const loadSlots = useCallback(async () => {
    if (!hasLegendCalendar) {
      setSlotsError(
        "This programme has no Legend calendar set up yet. Our team will be in touch to " +
          "arrange your call.",
      );
      return;
    }

    setLoadingSlots(true);
    setSlotsError(null);

    try {
      const res = await fetch(
        `/api/booking/slots?course=${encodeURIComponent(courseSlug)}`,
      );
      const data = await res.json();

      if (!res.ok) {
        setSlotsError(data?.error || "Times could not be loaded just now.");
        setSlots([]);
        return;
      }

      setSlots(data.slots ?? []);
      setSlotsNotice(data.notice ?? null);
    } catch {
      setSlotsError("Times could not be loaded just now. Please try again.");
      setSlots([]);
    } finally {
      setLoadingSlots(false);
    }
  }, [hasLegendCalendar, courseSlug]);

  // Only when the Star is actually looking at step 3, and only while nothing
  // is booked — a Legend's diary is a live thing and there is no sense reading
  // it for somebody sitting on step 1.
  useEffect(() => {
    // A confirmed call is settled and the list is no use to them. A *held*
    // one still needs it: the hold is changeable right up until it is paid
    // for, and the times have to be on screen for that to mean anything.
    if (step === 3 && booked?.status !== "confirmed" && slots === null && !loadingSlots) {
      void loadSlots();
    }
  }, [step, booked, slots, loadingSlots, loadSlots]);

  /** Two ISO stamps naming the same moment, whatever they look like. */
  const sameInstant = (a: string, b: string) => Date.parse(a) === Date.parse(b);

  /**
   * The times to show, including the one they are already holding.
   *
   * The platform leaves a live hold out of the list, and it is right to: from
   * the outside a held slot is simply not on offer. But the one person that is
   * wrong for is its owner, who comes back to change their time and finds a
   * list with a hole in it exactly where their call is. So it goes back in, in
   * its proper place in the day, marked as theirs and not selectable — there
   * is nothing to choose, they already have it.
   */
  const heldStartsAt = booked && booked.status !== "confirmed" ? booked.startsAt : null;

  const slotRows: Array<{
    key: string;
    start: string;
    label: string;
    sub: string;
    /** Null for the held row: it is shown, never picked. */
    slot: Slot | null;
  }> = [
    ...(slots ?? []).map((option) => ({
      key: option.start,
      start: option.start,
      label: option.label,
      sub: `${option.durationMinutes} minutes`,
      slot: option as Slot | null,
    })),
    ...(heldStartsAt &&
    booked &&
    !(slots ?? []).some((option) => sameInstant(option.start, heldStartsAt))
      ? [
          {
            key: `held-${booked.id}`,
            start: heldStartsAt,
            label: booked.label,
            sub: "Held for you",
            slot: null as Slot | null,
          },
        ]
      : []),
  ].sort((a, b) => Date.parse(a.start) - Date.parse(b.start));

  /**
   * The times as buttons: inline on larger screens, in the popup on phones.
   * In the popup (two to a row) each card is the time in bold over its day,
   * both read from the row's own label ("Sat, 12 Dec, 9:30 am").
   */
  const slotList = (onPicked?: () => void) => (
    <>
      {slotRows.map((row) => {
        const cut = row.label.lastIndexOf(", ");
        const day = cut > 0 ? row.label.slice(0, cut) : "";
        const time = cut > 0 ? row.label.slice(cut + 2) : row.label;
        if (onPicked) {
          const on = row.slot !== null && slot?.start === row.start;
          return row.slot === null ? (
            <div
              key={row.key}
              aria-disabled
              aria-label={`${row.label} — held for you, already blocked`}
              className="cursor-not-allowed rounded-xl bg-ink-800/60 px-3 py-2.5 text-left ring-1 ring-white/10"
            >
              <span className="flex items-center gap-1 text-[14.5px] font-semibold text-white/45">
                <Lock className="h-3 w-3 shrink-0" aria-hidden />
                {time}
              </span>
              <span className="mt-0.5 block text-[11.5px] text-white/40">{day}</span>
              <span className="block text-[11px] text-white/35">Held for you</span>
            </div>
          ) : (
            <button
              key={row.key}
              type="button"
              aria-label={row.label}
              aria-pressed={on}
              onClick={() => {
                setSlot(row.slot);
                onPicked();
              }}
              className={`rounded-xl px-3 py-2.5 text-left ring-1 transition active:scale-[0.98] ${
                on ? "bg-accent/15 ring-accent/60" : "bg-ink-800 ring-white/10"
              }`}
            >
              <span className={`block whitespace-nowrap text-[14.5px] font-semibold ${on ? "text-white" : "text-white/85"}`}>{time}</span>
              <span className="mt-0.5 block whitespace-nowrap text-[11.5px] text-white/50">{day}</span>
              <span className="block text-[11px] text-white/35">{row.sub}</span>
            </button>
          );
        }
        return row.slot === null ? (
          /*
            Their own held time. It is in the list because leaving
            it out is what made the list confusing, and it is dead
            to the touch because there is nothing to choose: it is
            already theirs.
          */
          <div
            key={row.key}
            aria-disabled
            className="cursor-not-allowed rounded-xl bg-ink-800/60 px-4 py-3 text-left text-sm text-white/45 ring-1 ring-white/10"
          >
            <span className="block">{row.label}</span>
            <span className="mt-0.5 flex items-center gap-1.5 text-xs text-white/40">
              <Lock className="h-3 w-3 shrink-0" aria-hidden />
              Held for you — already blocked
            </span>
          </div>
        ) : (
          <button
            key={row.key}
            type="button"
            onClick={() => setSlot(row.slot)}
            className={`rounded-xl px-4 py-3 text-left text-sm ring-1 transition ${
              slot?.start === row.start
                ? "bg-accent/15 text-white ring-accent/50"
                : "bg-ink-800 text-white/75 ring-white/10 hover:bg-ink-700 hover:ring-white/20"
            }`}
          >
            <span className="block">{row.label}</span>
            <span className="mt-0.5 block text-xs text-white/40">{row.sub}</span>
          </button>
        );
      })}
    </>
  );

  const confirmSlot = async () => {
    if (!slot) return setErrorMsg("Pick a time to continue.");
    if (!applicationId) return setErrorMsg("Your application could not be found.");

    setBusy(true);
    setErrorMsg(null);

    try {
      const res = await fetch("/api/booking/appointments", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          applicationId,
          course: courseSlug,
          legendName: mentorName,
          start: slot.start,
          end: slot.end,
          timeZone: slot.timeZone,
        }),
      });

      const data = await res.json();

      // 409: somebody took it while this Star was deciding. Reloading the list
      // is the useful response — an error they cannot act on is not.
      if (res.status === 409 && data?.step === 2) {
        setErrorMsg(data.error);
        goTo(2);
        return;
      }
      if (res.status === 409) {
        setErrorMsg(data?.error || "That time has just been taken. Here are the times still open.");
        setSlot(null);
        setSlots(null);
        return;
      }

      if (!res.ok) {
        setErrorMsg(data?.error || "The booking could not be made. Please try again.");
        return;
      }

      setBooked(data.appointment ?? null);
      goTo(4);
    } catch {
      setErrorMsg("The booking could not be made. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  /**
   * Change the time without letting go of the one they have.
   *
   * The server books the new slot before releasing the old, so the worst case
   * is that they keep the time they started with. The list is thrown away
   * afterwards rather than patched: the slot they left has just gone back on
   * sale and the one they took has just left it, and the platform is the only
   * thing that knows that for certain.
   */
  const moveSlot = async () => {
    if (!slot) return setErrorMsg("Pick the time you'd like instead.");
    if (!applicationId) return setErrorMsg("Your application could not be found.");

    setBusy(true);
    setErrorMsg(null);
    setMovedNotice(null);

    try {
      const res = await fetch("/api/booking/reschedule", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ applicationId, start: slot.start, end: slot.end }),
      });

      const data = await res.json().catch(() => ({}));

      if (res.status === 409) {
        setErrorMsg(
          data?.error || "That time has just been taken. Here are the times still open.",
        );
        if (data?.appointment) setBooked(data.appointment);
        setSlot(null);
        setSlots(null);
        return;
      }

      if (!res.ok) {
        setErrorMsg(data?.error || "Your call could not be moved. Please try again.");
        return;
      }

      setBooked(data.appointment ?? booked);
      setSlot(null);
      setSlots(null);
      setMovedNotice("Your call has been moved. The new time is held for you.");
    } catch {
      setErrorMsg("Your call could not be moved. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  // ─── step 4 — the fee, and what happens on the way back ────────────────────

  /**
   * Off to the gateway.
   *
   * The server builds the checkout, because the amount, the provider and the
   * return address are all its business — the browser is told a URL and
   * nothing else. `alreadyPaid` covers somebody arriving here on a stale tab
   * after paying: the answer is to confirm what they already own, not to
   * charge them twice.
   */
  const startCheckout = async () => {
    if (!applicationId) return setErrorMsg("Your application could not be found.");

    setPaying(true);
    setErrorMsg(null);
    setPaymentCancelled(false);

    try {
      const res = await fetch("/api/payments/checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ applicationId, courseSlug }),
      });

      const data = await res.json().catch(() => ({}));

      // The hold lapsed while they sat on this panel. Back to the times.
      if (res.status === 409 && !data?.alreadyPaid) {
        setErrorMsg(data?.error || "That time is no longer available. Please pick another.");
        setPaying(false);
        setBooked(null);
        setSlots(null);
        goTo(3);
        return;
      }

      if (data?.alreadyPaid) {
        setPaying(false);
        void waitForPayment();
        return;
      }

      if (!res.ok || !data?.url) {
        setErrorMsg(data?.error || "We could not open the payment page. Please try again.");
        // The button comes back, so they can try again instead of a spinner forever.
        setPaying(false);
        return;
      }

      // Leaving the site. Nothing after this line runs.
      window.location.href = data.url;
    } catch {
      setErrorMsg("We could not open the payment page. Please try again.");
      setPaying(false);
    }
  };

  /**
   * Back from the gateway — wait for the money to actually show up.
   *
   * The confirm endpoint answers 402 until the provider's webhook has reached
   * the platform, which is usually seconds but is not instant and is not
   * ours to hurry. So this asks repeatedly for about a minute.
   *
   * Running out of attempts is **not** a failure: the payment is recorded
   * against the lead either way, and the slot stays held. It only means the
   * confirmation will not be witnessed on this screen, so the panel says so
   * and offers another look rather than inviting a second payment.
   */
  const waitForPayment = useCallback(async () => {
    if (!applicationId) return;

    setConfirming(true);
    setPaymentStalled(false);
    setErrorMsg(null);

    for (let attempt = 0; attempt < 20; attempt += 1) {
      try {
        const res = await fetch("/api/booking/confirm", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ applicationId }),
        });
        const data = await res.json().catch(() => ({}));

        if (res.ok) {
          setBooked(data.appointment ?? booked);
          if (data.paymentRef) setPaymentRef(String(data.paymentRef));
          setConfirming(false);
          goTo(5);
          return;
        }

        // The hold went while they were paying. Rare — the hold outlasts a
        // normal checkout — but the money is theirs and support has to sort
        // it out, so say that rather than sending them round again.
        if (res.status === 409) {
          setConfirming(false);
          setErrorMsg(
            data?.error ||
              "Your payment went through, but that time has since been taken. Our team will " +
                "be in touch to rebook you.",
          );
          return;
        }

        // 402 is the expected answer while the webhook is in flight.
        if (res.status !== 402) {
          setConfirming(false);
          setErrorMsg(data?.error || "We could not confirm your booking. Please try again.");
          return;
        }
      } catch {
        // A dropped request is worth another go; the loop is the retry.
      }

      await new Promise((resolve) => setTimeout(resolve, 3000));
    }

    setConfirming(false);
    setPaymentStalled(true);
  }, [applicationId, booked]); // eslint-disable-line react-hooks/exhaustive-deps

  // Coming back from the gateway. Once, on arrival — `paymentReturn` is read
  // from the URL the provider sent them to, and a re-run would start a second
  // poll over the top of the first.
  useEffect(() => {
    if (paymentReturn === "return" && applicationId) {
      void waitForPayment();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paymentReturn, applicationId]);

  // ─── render ────────────────────────────────────────────────────────────────

  if (needsLogin) {
    return (
      <Panel>
        <h1 className="font-sans text-[24px] font-extrabold leading-[1.2] tracking-[-0.015em] text-white sm:text-[26px]">You already have an account</h1>
        <p className="mt-3 text-sm text-white/75">
          That email is already registered. Log in and you&rsquo;ll come straight back here.
        </p>
        <Link
          href={`/login?next=${encodeURIComponent(`/apply/${courseSlug}`)}`}
          className="mt-6 inline-flex rounded-full bg-accent px-6 py-3 text-[15px] font-semibold text-white transition hover:bg-accent-deep"
        >
          Log in
        </Link>
      </Panel>
    );
  }

  return (
    <div className="mt-4 sm:mt-6">
      <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-accent-soft">
        Apply
      </p>
      <h1 className="mt-1.5 font-display text-[clamp(1.55rem,7.4vw,1.95rem)] uppercase leading-[1.05] sm:mt-2 sm:text-[clamp(2rem,4.4vw,3rem)] sm:leading-[1.02] tracking-[-0.01em] text-white">{courseName}</h1>
      {mentorName ? <p className="mt-1 text-sm text-white/60">with {mentorName}</p> : null}

      {step <= 4 ? <Stepper current={step} caseroom={caseroomOn} /> : null}

      {justSignedUp && step === 3 ? (
        <p className="mt-6 rounded-xl bg-amber-500/10 px-3 py-2 text-xs leading-relaxed text-amber-200 ring-1 ring-amber-500/30">
          We&rsquo;ve emailed you a link to verify your address. You can carry on now — but
          you&rsquo;ll need to verify before you can log back in later.
        </p>
      ) : null}

      {errorMsg ? (
        <p className="mt-6 rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-300 ring-1 ring-red-500/30">
          {errorMsg}
        </p>
      ) : null}

      {step === 1 ? (
        <Panel>
          {user ? (
            <div className="mb-5 rounded-xl bg-ink-800 px-4 py-3 ring-1 ring-white/10">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/40">
                Applying as
              </p>
              <p className="mt-1 truncate text-sm text-white">
                {[user.firstName, user.lastName].filter(Boolean).join(" ") || user.email}
              </p>
              <p className="truncate text-xs text-white/50">{user.email}</p>
            </div>
          ) : null}

          <form onSubmit={submitDetails} className="grid gap-3.5 sm:gap-4">
            {user ? null : (
              <>
                <div className="grid grid-cols-2 gap-2.5 sm:gap-4">
                  <Field label="First Name" required>
                    <input name="firstName" required autoComplete="given-name" className={inputCls} defaultValue={shown.first_name ?? ""} />
                  </Field>
                  <Field label="Last Name" required>
                    <input name="lastName" required autoComplete="family-name" className={inputCls} defaultValue={shown.last_name ?? ""} />
                  </Field>
                </div>
                <Field label="Email Address" required>
                  <input name="email" type="email" required autoComplete="email" className={inputCls} defaultValue={shown.email ?? ""} />
                </Field>
              </>
            )}

            <Field label="Mobile Number" required>
              <input
                name="phone"
                type="tel"
                required
                inputMode="tel"
                pattern="[0-9+\-\s]{7,15}"
                onInput={keepPhoneChars}
                placeholder="+91 9XXXXXXXXX"
                autoComplete="tel"
                className={inputCls}
                defaultValue={shown.phone ?? ""}
              />
            </Field>

            <Field label="Qualification" required>
              <ThemedSelect
                id="apply-qualification"
                ariaLabel="Qualification"
                value={qualification}
                onChange={setQualification}
                placeholder="Select qualification"
                options={QUALIFICATIONS.map((q) => ({ value: q, label: q }))}
              />
            </Field>

            <Field label="State (India)">
              <ThemedSelect
                id="apply-state"
                ariaLabel="State"
                value={stateValue}
                onChange={setStateValue}
                placeholder="Select state"
                options={INDIAN_STATES.map((s) => ({ value: s, label: s }))}
              />
            </Field>

            <div className="grid grid-cols-2 gap-2.5 sm:gap-4">
              <Field label="City">
                <input name="city" autoComplete="address-level2" className={inputCls} defaultValue={shown.city ?? ""} />
              </Field>
              <Field label="Pincode">
                <input name="pincode" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="postal-code" className={inputCls} defaultValue={shown.pincode ?? ""} />
              </Field>
            </div>

            {sopQuestions.length ? (
              <div className="grid gap-4">
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/45">
                  A few short questions
                </p>
                {sopQuestions.map((q, i) => (
                  <Field key={q} label={q} required>
                    <textarea
                      required={!submitted}
                      disabled={submitted}
                      rows={3}
                      maxLength={1500}
                      className={inputCls}
                      value={sop[i] ?? ""}
                      onChange={(e) =>
                        setSop((list) => {
                          const next = [...list];
                          next[i] = e.target.value;
                          return next;
                        })
                      }
                    />
                  </Field>
                ))}
              </div>
            ) : null}

            {user ? null : (
              <>
                <Field label="Password" required>
                  <div className="relative">
                    <input type={showPassword ? "text" : "password"} required autoComplete="new-password" className={inputCls} value={password} onChange={(e) => setPassword(e.target.value)} />
                    <button type="button" onClick={() => setShowPassword((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-white/40 hover:text-white/80 after:absolute after:-inset-3 after:content-['']" tabIndex={-1}>
                      {showPassword ? <Eye size={16} /> : <EyeClosed size={16} />}
                    </button>
                  </div>
                  <span className="mt-1 block text-[11px] text-white/40">
                    At least 8 characters, with an uppercase letter, a number and a symbol.
                  </span>
                </Field>
                <Field label="Confirm Password" required>
                  <div className="relative">
                    <input type={showConfirm ? "text" : "password"} required autoComplete="new-password" className={inputCls} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
                    <button type="button" onClick={() => setShowConfirm((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-white/40 hover:text-white/80 after:absolute after:-inset-3 after:content-['']" tabIndex={-1}>
                      {showConfirm ? <Eye size={16} /> : <EyeClosed size={16} />}
                    </button>
                  </div>
                </Field>
              </>
            )}

            <div className="flex items-center gap-3">
              {/*
                Step 1 has no earlier step, so its Back leaves the wizard for
                the page they came in from. A link rather than a button: it is
                a navigation, and nothing here is worth saving unfinished.
              */}
              <Link
                href={`/programmes/${courseSlug}`}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-5 py-3 text-sm font-medium text-white/80 transition hover:border-white/25 hover:text-white"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden /> Back
              </Link>
              <PrimaryButton busy={busy} busyLabel="Saving…">
                Continue →
              </PrimaryButton>
            </div>

            {user ? null : (
              <p className="text-center text-xs leading-relaxed text-white/40">
                Continuing creates your account and accepts our{" "}
                <a href="/terms" target="_blank" className="underline underline-offset-2">Terms</a>{" "}
                and{" "}
                <a href="/privacy" target="_blank" className="underline underline-offset-2">Privacy Policy</a>.
              </p>
            )}
          </form>
        </Panel>
      ) : null}

      {step === 2 && caseroomOn ? (
        <Panel>
          <h2 className="font-sans text-[20px] font-extrabold leading-[1.25] tracking-[-0.015em] text-white sm:text-[22px]">Caseroom</h2>
          <p className="mt-2 text-sm text-white/65">
            {mentorName || "Your Legend"} asks every applicant to work through{" "}
            {cases.length === 1 ? "this case" : "these cases"} before the Dialogue. Once you
            submit, you can pick your Dialogue slot.
          </p>
          {casesState === "loading" || casesState === "idle" ? (
            <div className="mt-6 rounded-xl bg-ink-800 px-4 py-6 text-center ring-1 ring-white/10" role="status">
              <p className="text-sm font-semibold text-white">Preparing your cases…</p>
              <p className="mt-2 text-xs text-white/55">
                They are written for you, so this takes about a minute. Please keep this page open.
              </p>
            </div>
          ) : null}
          {casesState === "failed" ? (
            <div className="mt-6 rounded-xl bg-ink-800 px-4 py-6 text-center ring-1 ring-white/10" role="alert">
              <p className="text-sm text-white/80">{casesError || "We could not prepare your cases."}</p>
              <div className="mt-4 flex justify-center">
                <SecondaryButton onClick={() => void loadCases(true)}>Try again</SecondaryButton>
              </div>
            </div>
          ) : null}
          {/* Bio, then one step per case; a plain diagnosis box for each, and a
              Submit bar that stays in view. Same answers, same order. */}
          {cases.length ? (
            <AdmissionCaseSteps
              cases={cases}
              answers={caseAnswers}
              onAnswersChange={setCaseAnswers}
              mentorName={mentorName}
              onSubmit={() => void submitCases()}
              busy={busy}
              onEditBio={busy ? undefined : () => goTo(1)}
            />
          ) : null}
          <div className="mt-6 flex items-center gap-3">
            <SecondaryButton onClick={() => goTo(1)} disabled={busy}>
              ← Back
            </SecondaryButton>
          </div>
        </Panel>
      ) : null}

      {step === 3 ? (
        <Panel>
          {booked ? (
            <div>
              <h2 className="font-sans text-[20px] font-extrabold leading-[1.25] tracking-[-0.015em] text-white sm:text-[22px]">
                {booked.status === "confirmed" ? "Your call is booked" : "This time is held for you"}
              </h2>
              <p className="mt-2 text-sm text-white/75">
                <span className="text-white">{booked.label}</span> with{" "}
                {booked.legendName || mentorName || "your Legend"}.
              </p>
              <p className="mt-2 text-xs text-white/45">
                {booked.status === "confirmed"
                  ? `Times shown in ${booked.timeZone}. The booking confirmation is in your inbox.`
                  : `Times shown in ${booked.timeZone}. It is yours to confirm at checkout — ` +
                    "we hold it for a short while, so finish up to keep it."}
              </p>

              {movedNotice ? (
                <p className="mt-4 rounded-xl bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300 ring-1 ring-emerald-400/30">
                  {movedNotice}
                </p>
              ) : null}

              <div className="mt-6 flex items-center gap-3">
                {/* The hold is not spent by looking back at the form. */}
                <SecondaryButton onClick={() => { void saveStep(1); goTo(1); }} disabled={busy}>
                  <ArrowLeft className="h-4 w-4" aria-hidden /> Back
                </SecondaryButton>
                <PrimaryButton busy={false} busyLabel="" onClick={() => goTo(4)} type="button">
                  Continue
                </PrimaryButton>
              </div>
            </div>
          ) : (
            <div>
              <h2 className="font-sans text-[20px] font-extrabold leading-[1.25] tracking-[-0.015em] text-white sm:text-[22px]">
                Pick a time with {mentorName || "your Legend"}
              </h2>
              <p className="mt-2 text-sm text-white/65">
                These are the times {mentorName || "your Legend"} is free. Choosing one puts it in
                both your calendars.
              </p>
            </div>
          )}

          {/*
            The list. Shown while nothing is held, and shown again over a live
            hold so the time can still be changed — a hold is only a promise to
            pay, and until they have paid they are allowed to think better of
            it. Once the call is confirmed it is settled, and showing the list
            would only invite a change this form is not allowed to make.
          */}
          {booked?.status === "confirmed" ? null : (
            <div className={booked ? "mt-8 border-t border-white/10 pt-6" : ""}>
              {booked ? (
                <>
                  <h3 className="text-[15px] font-semibold text-white">
                    Prefer a different time?
                  </h3>
                  <p className="mt-2 text-sm text-white/60">
                    Pick another below and we&rsquo;ll move your call to it. Your current time
                    stays yours until the new one is held, so you can&rsquo;t end up with
                    neither.
                  </p>
                </>
              ) : null}

              {slotsError ? (
                <div className="mt-5 rounded-xl bg-amber-500/10 px-3 py-3 text-sm leading-relaxed text-amber-200 ring-1 ring-amber-500/30">
                  {slotsError}
                </div>
              ) : null}

              {/* Covers the gap before the request starts as well as the request. */}
              {loadingSlots || (slots === null && !slotsError) ? (
                <div role="status" aria-live="polite">
                  <p className="mt-5 text-sm text-white/50">Checking their calendar…</p>
                  <div className="mt-4 grid gap-2 sm:grid-cols-2" aria-hidden>
                    {Array.from({ length: 6 }).map((_, i) => (
                      <div
                        key={i}
                        className="h-[62px] animate-pulse rounded-xl bg-ink-800 ring-1 ring-white/10"
                      />
                    ))}
                  </div>
                </div>
              ) : null}

              {!loadingSlots && slots && slotRows.length === 0 && !slotsError ? (
                <div className="mt-5 rounded-xl bg-ink-800 px-3 py-3 text-sm leading-relaxed text-white/70 ring-1 ring-white/10">
                  No times are open in the next few weeks. Our team will be in touch to arrange
                  one with you directly.
                </div>
              ) : null}

              {slotRows.length > 0 ? (
                /*
                  The times scroll on their own, inside a box no taller than
                  about half the screen, so with many times on offer the
                  Confirm button below stays in view instead of sitting at the
                  bottom of a long page. Slight inner padding keeps the
                  selected time's ring from being clipped by the scroll edge.
                */
                <>
                {/* Phones: one box that opens the times in a bottom popup. */}
                <button
                  type="button"
                  onClick={() => setTimesOpen(true)}
                  aria-haspopup="dialog"
                  className={`mt-5 flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left ring-1 transition active:scale-[0.99] sm:hidden ${
                    slot ? "bg-accent/10 ring-accent/50" : "bg-ink-800 ring-white/15"
                  }`}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-white/45">
                      {slot ? "Your time" : `${slotRows.filter((r) => r.slot).length} times available`}
                    </span>
                    <span className={`mt-0.5 block whitespace-nowrap text-[clamp(13.5px,4.2vw,15px)] font-semibold ${slot ? "text-white" : "text-accent"}`}>
                      {slot ? slot.label : "Choose a time"}
                    </span>
                  </span>
                  <span className="shrink-0 text-[12.5px] font-medium text-white/55 max-[359px]:hidden">{slot ? "Change" : null}</span>
                  <ChevronDown className="h-4 w-4 shrink-0 text-white/55" aria-hidden />
                </button>
                {timesOpen ? (
                  <BottomSheet
                    title="Pick a time"
                    subtitle={slots?.[0]?.timeZone || booked?.timeZone ? `Times shown in ${slots?.[0]?.timeZone || booked?.timeZone}` : undefined}
                    onClose={() => setTimesOpen(false)}
                  >
                    <div role="group" aria-label="Available times" className="grid grid-cols-2 gap-2 px-1 pb-2">
                      {slotList(() => setTimesOpen(false))}
                    </div>
                  </BottomSheet>
                ) : null}
                <div
                  role="group"
                  aria-label="Available times"
                  tabIndex={0}
                  className="-mx-1 mt-5 hidden max-h-[min(46vh,420px)] gap-2 overflow-y-auto overscroll-contain px-1 py-1 sm:grid sm:grid-cols-2 [scrollbar-color:rgba(255,255,255,0.25)_transparent] [scrollbar-width:thin] focus:outline-none focus-visible:ring-1 focus-visible:ring-white/20"
                >
                  {slotList()}
                </div>
                </>
              ) : null}

              {slotsNotice ? (
                <p className="mt-4 text-xs leading-relaxed text-white/40">{slotsNotice}</p>
              ) : null}

              {slotRows.length > 0 ? (
                <p className="mt-4 hidden text-xs text-white/40 sm:block">
                  Times shown in {slots?.[0]?.timeZone || booked?.timeZone}.
                </p>
              ) : null}

              {/* The next move, said where the button is: pick, then confirm. */}
              {slotRows.some((row) => row.slot) ? (
                <div className="hidden sm:block">
                  <SlotChoiceHint label={slot?.label} />
                </div>
              ) : null}

              <div className="mt-6 flex flex-wrap items-center gap-3">
                {booked ? (
                  slot ? (
                    <PrimaryButton
                      busy={busy}
                      busyLabel="Moving…"
                      onClick={moveSlot}
                      type="button"
                    >
                      Move my call<span className="hidden sm:inline">&nbsp;to this time</span>
                    </PrimaryButton>
                  ) : null
                ) : (
                  <>
                    <SecondaryButton onClick={() => { void saveStep(1); goTo(1); }} disabled={busy}>
                      <ArrowLeft className="h-4 w-4" aria-hidden /> Back
                    </SecondaryButton>
                    <PrimaryButton
                      busy={busy}
                      busyLabel="Booking…"
                      onClick={confirmSlot}
                      type="button"
                    >
                      <span className="whitespace-nowrap">
                        Confirm<span className="hidden sm:inline"> this</span> time
                      </span>
                    </PrimaryButton>
                  </>
                )}
                {slots && !loadingSlots ? (
                  <SecondaryButton onClick={() => setSlots(null)} disabled={busy}>
                    Refresh times
                  </SecondaryButton>
                ) : null}
              </div>
            </div>
          )}
        </Panel>
      ) : null}

      {step === 4 ? (
        <Panel>
          <h2 className="font-sans text-[20px] font-extrabold leading-[1.25] tracking-[-0.015em] text-white sm:text-[22px]">Confirm and pay</h2>
          <dl className="mt-5 grid gap-3 rounded-xl bg-ink-800 px-4 py-3.5 text-sm ring-1 ring-white/10 sm:gap-2 sm:py-4">
            <Row label="Programme" value={courseName} />
            <Row label="Legend" value={mentorName || "—"} />
            <Row label="Your slot" value={booked?.label || slot?.label || "your selected time"} />
            <Row label="Booking fee" value={feeInr ? `₹${feeInr}` : "—"} strong />
          </dl>

          {/* Waiting on the money, having just come back from the gateway. */}
          {confirming ? (
            <div className="mt-5 flex items-start gap-3 rounded-xl bg-ink-800 px-4 py-3 text-sm leading-relaxed text-white/75 ring-1 ring-white/10">
              <span
                aria-hidden
                className="mt-0.5 h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-white/25 border-t-white/80"
              />
              <span>
                Confirming your payment — this takes a few seconds. Please don&rsquo;t close
                this page.
              </span>
            </div>
          ) : null}

          {/* Paid, but the confirmation has not reached us while they watched. */}
          {paymentStalled ? (
            <div className="mt-5 rounded-xl bg-amber-500/10 px-4 py-3 text-sm leading-relaxed text-amber-200 ring-1 ring-amber-500/30">
              <strong className="block text-amber-100">Payment pending</strong>
              Your payment is taking longer than usual to reach us. Nothing is lost — your time
              is still held and your payment is recorded. Check again in a moment, or leave it
              with us and we&rsquo;ll email your confirmation.
            </div>
          ) : null}

          {/* Came back without paying. The hold has not been spent. */}
          {paymentCancelled && !confirming && !paymentStalled ? (
            <div className="mt-5 rounded-xl bg-ink-800 px-4 py-3 text-sm leading-relaxed text-white/70 ring-1 ring-white/10">
              <strong className="block text-white">Payment failed or cancelled</strong>
              No payment was taken. Your time is still held for a short while — try again
              whenever you&rsquo;re ready. If the time has gone by then, you&rsquo;ll be asked to
              pick another before paying.
            </div>
          ) : null}

          {!confirming && !paymentStalled ? (
            <p className="mt-3 text-xs text-white/45">
              This time is held for you. It goes into {mentorName || "your Legend"}&rsquo;s
              calendar once the fee is paid. You&rsquo;ll pay on our payment provider&rsquo;s
              own secure page and come straight back here.
            </p>
          ) : null}

          {confirming ? null : (
            <div className="mt-6 flex items-center gap-3">
              {paymentStalled ? (
                <PrimaryButton
                  busy={false}
                  busyLabel=""
                  onClick={() => void waitForPayment()}
                  type="button"
                >
                  Check again
                </PrimaryButton>
              ) : (
                <>
                  <SecondaryButton
                    onClick={() => { void saveStep(3); goTo(3); }}
                    disabled={paying}
                  >
                    <ArrowLeft className="h-4 w-4" aria-hidden /> Back
                  </SecondaryButton>
                  <PrimaryButton
                    busy={paying}
                    busyLabel={<>Opening<span className="hidden sm:inline">&nbsp;payment</span>…</>}
                    onClick={startCheckout}
                    type="button"
                  >
                    {feeInr ? `Pay ₹${feeInr}` : "Pay"}<span className="hidden sm:inline">&nbsp;and confirm</span>
                  </PrimaryButton>
                </>
              )}
            </div>
          )}
        </Panel>
      ) : null}

      {step >= 5 ? (
        <Panel>
          <div className="py-4 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500/15 ring-1 ring-emerald-400/40">
              <CheckCircle2 className="h-7 w-7 text-emerald-400" aria-hidden />
            </div>
            <h2 className="mt-5 font-sans text-[24px] font-extrabold leading-[1.2] tracking-[-0.015em] text-white sm:text-[26px]">You&rsquo;re all set</h2>
            <p className="mt-3 text-sm text-white/75">
              Your call with {mentorName || "your Legend"}
              {booked ? (
                <>
                  {" "}
                  on <span className="text-white">{booked.label}</span>
                </>
              ) : null}{" "}
              is booked and your application is with the team.
            </p>
            <p className="mt-3 text-xs text-white/45">
              Your fee is paid, the call is in your calendar and your Legend has it in theirs.
            </p>
            {paymentRef ? (
              <p className="mt-3 break-all font-mono text-[11px] text-white/35">
                Payment reference {paymentRef}
              </p>
            ) : null}
            <Link
              href="/account#applications"
              className="mt-6 inline-flex rounded-full bg-accent px-6 py-3 text-[15px] font-semibold text-white transition hover:bg-accent-deep"
            >
              View your application
            </Link>
          </div>
        </Panel>
      ) : null}
    </div>
  );
}

// ─── small pieces ────────────────────────────────────────────────────────────

function Stepper({ current: internal, caseroom }: { current: number; caseroom?: boolean }) {
  // Step 2 (Caseroom) shows only when the Legend requires it; otherwise 3 and 4 show as 2 and 3.
  const STEP_LABELS = caseroom ? STEP_LABELS_CASEROOM : STEP_LABELS_PLAIN;
  const current = caseroom ? internal : internal >= 3 ? internal - 1 : internal;
  return (
    <div className="mt-6">
      <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.16em] text-white/45">
        <span>
          Step {current} of {STEP_LABELS.length}
        </span>
        <span className="text-white/30">{STEP_LABELS[current - 1]}</span>
      </div>
      <div className="mt-2 flex gap-1.5" aria-hidden>
        {STEP_LABELS.map((label, index) => (
          <span
            key={label}
            className={`h-1 flex-1 rounded-full ${
              index < current ? "bg-accent" : "bg-white/10"
            }`}
          />
        ))}
      </div>
    </div>
  );
}

function Panel({ children }: { children: React.ReactNode }) {
  return (
    <section
      className="mt-5 rounded-[18px] bg-ink-900/70 p-4 ring-1 ring-white/[0.08] sm:mt-6 sm:rounded-[22px] sm:p-8"
    >
      {children}
    </section>
  );
}

/** Phones: the label over its value, both whole. Larger screens: side by side. */
function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="grid gap-0.5 sm:flex sm:items-baseline sm:justify-between sm:gap-4">
      <dt className="text-[11px] font-semibold uppercase tracking-[0.12em] text-white/45 sm:shrink-0 sm:text-sm sm:font-normal sm:normal-case sm:tracking-normal sm:text-white/50">{label}</dt>
      <dd className={`min-w-0 break-words text-white sm:text-right ${strong ? "text-[16px] font-bold sm:text-sm sm:font-semibold" : "text-[14.5px] font-medium sm:text-sm sm:font-normal"}`}>{value}</dd>
    </div>
  );
}

function PrimaryButton({
  busy,
  busyLabel,
  children,
  onClick,
  type = "submit",
}: {
  busy: boolean;
  busyLabel: React.ReactNode;
  children: React.ReactNode;
  onClick?: () => void;
  type?: "button" | "submit";
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={busy}
      className="inline-flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-accent px-5 py-3 text-[14.5px] font-semibold sm:px-6 sm:py-3.5 sm:text-[15px] text-white transition hover:bg-accent-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 disabled:cursor-not-allowed disabled:opacity-60"
    >
      {busy ? (
        <>
          <span aria-hidden className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
          <span>{busyLabel}</span>
        </>
      ) : (
        <span>{children}</span>
      )}
    </button>
  );
}

function SecondaryButton({
  children,
  onClick,
  disabled,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-white/15 px-4 py-3 text-[13.5px] font-medium text-white/80 transition hover:border-white/25 hover:text-white sm:px-5 sm:text-sm disabled:cursor-not-allowed disabled:opacity-60"
    >
      {children}
    </button>
  );
}

const inputCls =
  "w-full rounded-xl border border-transparent bg-ink-800 px-3.5 py-2.5 text-[15px] sm:px-4 sm:py-3 text-white outline-none transition placeholder:text-white/35 hover:bg-ink-700 focus:border-accent focus:bg-ink-800";

function Field({
  label,
  required,
  children,
}: {
  label: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-[11.5px] font-semibold text-white/70 sm:mb-1.5 sm:text-xs">
        {label}
        {required ? <span className="ml-1 text-accent">*</span> : null}
      </span>
      {children}
    </label>
  );
}
