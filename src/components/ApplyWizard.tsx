"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, ChevronDown, Lock, Eye, EyeClosed, RefreshCw } from "lucide-react";
import { ThemedSelect } from "@/components/ThemedSelect";
import { AdmissionCaseSteps } from "@/components/AdmissionCaseSteps";
import { SlotChoiceHint } from "@/components/SlotChoiceHint";
import { BottomSheet } from "@/components/BottomSheet";
import { choiceLabel, parsePreferred, PreferredTimes } from "@/components/PreferredTimes";
import { GoogleMark } from "@/components/LoginForm";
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
  /** The three convenient times asked for when no Dialogue time was open. */
  preferred_slots?: string;
}

/** Where step 1's answers wait while it is open, so a refresh keeps them. */
const draftKey = (courseSlug: string) => `lom.apply.draft:${courseSlug}`;
/** Where the case answers wait until they are submitted (refresh-safe). */
const casesKey = (applicationId: number) => `lom.apply.cases:${applicationId}`;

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
  googleEnabled = false,
  autoContinue = false,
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
  /** Google sign-in is set up: offer "Continue with Google" on step 1. */
  googleEnabled?: boolean;
  /**
   * Back from "Continue with Google" (`?auto=1`): go straight on. The course's
   * questions are already first; with none, the application is sent and the
   * next step opens without another press.
   */
  autoContinue?: boolean;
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

  /**
   * Step 1 is two screens when the course has short questions: the details
   * (typed, or from Google), then the questions on their own. One form under
   * both, so what was typed on the first is still there to send.
   */
  // Signed in already (back from Google, say): nothing on the details screen is
  // required, so the questions come first.
  const [phase, setPhase] = useState<"details" | "questions">(() =>
    initialUser && sopQuestions.length && application?.status !== "submitted" ? "questions" : "details",
  );
  const stepTopRef = useRef<HTMLDivElement>(null);
  const onQuestions = phase === "questions" && sopQuestions.length > 0 && !submitted;

  /** Step 1: what is missing or wrong, per field, shown under that field. */
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  /** Bumped when a saved draft is put back, so the form re-reads its values. */
  const [formKey, setFormKey] = useState(0);
  const [preferredSaved, setPreferredSaved] = useState<string | undefined>(
    application?.preferred_slots,
  );
  /** The three preferred times sent, when no Dialogue time was open. */
  const preferredChoices = parsePreferred(preferredSaved);

  // ─── refresh-safe drafts ───────────────────────────────────────────────────
  // Nothing on step 1 reaches the server until Continue (which also submits),
  // and case answers only on Submit — so a refresh used to empty both. Until
  // then they wait in this browser, and are put back when the page opens again.
  useEffect(() => {
    if (submitted) return;
    try {
      const raw = window.localStorage.getItem(draftKey(courseSlug));
      if (!raw) return;
      const d = JSON.parse(raw) as {
        entered?: Partial<ApplicationLike>;
        qualification?: string;
        state?: string;
        sop?: string[];
      };
      if (d.entered && typeof d.entered === "object") setEntered((e) => ({ ...d.entered, ...e }));
      if (d.qualification) setQualification((q) => q || d.qualification!);
      if (d.state) setStateValue((s) => s || d.state!);
      if (Array.isArray(d.sop)) setSop((list) => (list.some((a) => a.trim()) ? list : d.sop!));
      setFormKey((k) => k + 1);
    } catch {
      /* unreadable draft: start from what the server sent */
    }
    // Once, when the page opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const saveDraft = (form: HTMLFormElement | null) => {
    if (submitted || !form) return;
    const data = new FormData(form);
    const text = (k: string) => (data.get(k) === null ? undefined : String(data.get(k)));
    try {
      window.localStorage.setItem(
        draftKey(courseSlug),
        JSON.stringify({
          // Never the password.
          entered: {
            first_name: text("firstName"),
            last_name: text("lastName"),
            email: text("email"),
            phone: text("phone"),
            city: text("city"),
            pincode: text("pincode"),
          },
          qualification,
          state: stateValue,
          sop,
        }),
      );
    } catch {
      /* storage blocked: nothing kept, nothing lost */
    }
  };

  // The dropdowns and the short questions are not plain form fields, so their
  // changes are kept from here. Not on the first run: that is the page opening,
  // and saving then would write over the draft being put back.
  const formRef = useRef<HTMLFormElement>(null);
  const lastDraftSig = useRef(JSON.stringify([qualification, stateValue, sop]));
  useEffect(() => {
    const sig = JSON.stringify([qualification, stateValue, sop]);
    if (sig === lastDraftSig.current) return;
    lastDraftSig.current = sig;
    saveDraft(formRef.current);
    // saveDraft reads these; it is redefined each render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qualification, stateValue, sop]);

  // Back from Google on a course with no questions: nothing left to ask, so
  // send the application now and open the next step. Once per arrival, and
  // only on that explicit route — a signed-in visit to this page on its own
  // never sends an application.
  const autoSent = useRef(false);
  useEffect(() => {
    if (!autoContinue || autoSent.current) return;
    if (!user || submitted || step !== 1 || sopQuestions.length) return;
    autoSent.current = true;
    formRef.current?.requestSubmit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoContinue, user, submitted, step]);

  // Case answers: put back once the cases are on screen, kept as they change.
  const [casesRestored, setCasesRestored] = useState(false);
  useEffect(() => {
    if (casesRestored || !applicationId || !cases.length) return;
    setCasesRestored(true);
    try {
      const raw = window.localStorage.getItem(casesKey(applicationId));
      const kept = raw ? (JSON.parse(raw) as string[]) : null;
      if (Array.isArray(kept) && kept.some((a) => String(a ?? "").trim())) {
        setCaseAnswers((prev) =>
          cases.map((_, i) => (String(prev[i] ?? "").trim() ? prev[i] : String(kept[i] ?? ""))),
        );
      }
    } catch {
      /* ignore */
    }
  }, [casesRestored, applicationId, cases]);
  useEffect(() => {
    if (!casesRestored || !applicationId) return;
    try {
      window.localStorage.setItem(casesKey(applicationId), JSON.stringify(caseAnswers));
    } catch {
      /* ignore */
    }
  }, [caseAnswers, casesRestored, applicationId]);

  /** The case on screen in Caseroom; the step bar at the top shows it. */
  const [caseIndex, setCaseIndex] = useState(0);
  // Opens on the first case still to answer, once the cases (and any answers
  // put back) are in.
  const caseIndexSet = useRef(false);
  useEffect(() => {
    if (caseIndexSet.current || !cases.length || !casesRestored) return;
    caseIndexSet.current = true;
    const open = cases.findIndex((_, i) => !String(caseAnswers[i] ?? "").trim());
    setCaseIndex(open === -1 ? 0 : open);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cases, casesRestored]);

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

  /** No time was open: send the applicant's three convenient times. */
  const savePreferred = async (text: string): Promise<boolean> => {
    if (!applicationId) return false;
    try {
      const res = await fetch("/api/applications", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: applicationId, preferred_slots: text }),
      });
      if (!res.ok) return false;
      setPreferredSaved(text);
      return true;
    } catch {
      return false;
    }
  };

  // ─── step 1 ────────────────────────────────────────────────────────────────

  const submitDetails = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);

    // Every mandatory field, checked here and not only by the browser: a box
    // of spaces passes `required`, some phones submit regardless, and a
    // message at the top of the page goes unseen on a phone scrolled down to
    // the button. Each problem is said under its own field, and the page goes
    // to the first one.
    if (!submitted) {
      const val = (k: string) => String(data.get(k) ?? "").trim();
      const problems: Record<string, string> = {};
      if (!user) {
        if (!val("firstName")) problems.firstName = "Please enter your first name.";
        if (!val("lastName")) problems.lastName = "Please enter your last name.";
        if (!val("email")) problems.email = "Please enter your email address.";
        else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val("email")))
          problems.email = "Please enter a valid email address.";
      }
      // Signed in (e.g. with Google): the account says who they are, so mobile
      // and qualification are optional — but a mobile number typed in must
      // still be a real one.
      const digits = val("phone").replace(/\D/g, "");
      if (!digits) {
        if (!user) problems.phone = "Please enter your mobile number.";
      } else if (digits.length < 7 || digits.length > 15)
        problems.phone = "Please enter a valid mobile number.";
      if (!qualification && !user) problems.qualification = "Please select your qualification.";
      if (val("pincode") && !/^\d{6}$/.test(val("pincode")))
        problems.pincode = "A pincode is 6 digits.";
      if (!user) {
        const problem = passwordProblem(password);
        if (problem) problems.password = problem.charAt(0).toUpperCase() + problem.slice(1);
        else if (password !== confirmPassword) problems.confirmPassword = "The two passwords do not match.";
      }
      const detailsOk = Object.keys(problems).length === 0;

      // The short questions are their own screen, after the details (typed,
      // or filled by Google). Details first: Continue there opens the
      // questions; Continue on the questions sends the application.
      if (sopQuestions.length && detailsOk && phase === "details") {
        setFieldErrors({});
        setErrorMsg(null);
        setPhase("questions");
        requestAnimationFrame(() =>
          stepTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }),
        );
        return;
      }
      if (!detailsOk && phase === "questions") setPhase("details");

      if (detailsOk) {
        sopQuestions.forEach((_, i) => {
          if (!(sop[i] ?? "").trim()) problems[`sop-${i}`] = "Please answer this question.";
        });
      }

      setFieldErrors(problems);
      const first = Object.keys(problems)[0];
      if (first) {
        setErrorMsg(null);
        // A frame later: the screen holding the field may be about to show.
        requestAnimationFrame(() => {
          const target =
            first === "qualification"
              ? document.getElementById("apply-qualification")
              : (form.querySelector(`[data-field="${first}"]`) as HTMLElement | null);
          target?.scrollIntoView({ behavior: "smooth", block: "center" });
          target?.focus({ preventScroll: true });
        });
        return;
      }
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
      if (ok) {
        // Sent: the server holds them now, so the local copy goes.
        try {
          window.localStorage.removeItem(draftKey(courseSlug));
        } catch {
          /* ignore */
        }
        goTo(caseroomOn ? 2 : 3);
      }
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
  const lockedRef = useRef(false);
  lockedRef.current = Boolean(booked);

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
            const sent: string[] = Array.isArray(data.answers) ? data.answers : [];
            // Once booked the saved answers are the only ones that count.
            setCaseAnswers((prev) =>
              data.cases.map((_: unknown, i: number) =>
                !lockedRef.current && String(prev[i] ?? "").trim() ? prev[i] : String(sent[i] ?? ""),
              ),
            );
            setCasesState("ready");
            return;
          }
          if (!res.ok || data?.status === "failed" || data?.status === "none") {
            // The platform's reason is for the logs ("AI request failed: 400 …"
            // means nothing to an applicant); they get what happened and what to do.
            if (data?.error) console.warn("[caseroom]", data.error);
            setCasesError(
              "We couldn't prepare your cases just now. Please press Try again — it usually works on the next try.",
            );
            setCasesState("failed");
            return;
          }
        } catch {
          // A dropped request is just asked again.
        }
        // Checked often, so the cases show the moment they are written.
        await new Promise((r) => setTimeout(r, 1500));
      }
      setCasesError(
        "Preparing your cases is taking longer than usual. Please press Try again, or come back in a few minutes — your application is saved.",
      );
      setCasesState("failed");
    },
    [applicationId],
  );

  useEffect(() => {
    if (step === 2 && caseroomOn && caseroomAuto && casesState === "idle") void loadCases();
  }, [step, caseroomOn, caseroomAuto, casesState, loadCases]);

  // Start writing the cases as soon as the application is sent, so they are
  // usually ready by the time the applicant opens Caseroom. One ask only: the
  // first ask starts the writing; step 2 then just reads them.
  const casesWarmed = useRef(false);
  useEffect(() => {
    if (casesWarmed.current || !submitted || !applicationId || !caseroomOn || !caseroomAuto) return;
    if (step === 2 || casesState !== "idle") return;
    casesWarmed.current = true;
    void fetch(`/api/applications/caseroom?id=${applicationId}`, { cache: "no-store" }).catch(() => undefined);
  }, [submitted, applicationId, caseroomOn, caseroomAuto, step, casesState]);

  // The course's own (hand-written) cases are on the page already; only the
  // answers sent earlier need fetching, once, when Caseroom opens.
  const answersFetched = useRef(false);
  useEffect(() => {
    if (step !== 2 || !caseroomOn || caseroomAuto || !applicationId || answersFetched.current) return;
    answersFetched.current = true;
    void fetch(`/api/applications/caseroom?id=${applicationId}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        const sent: string[] = Array.isArray(data?.answers) ? data.answers : [];
        if (!sent.length) return;
        setCaseAnswers((prev) =>
          cases.map((_, i) =>
            !lockedRef.current && String(prev[i] ?? "").trim() ? prev[i] : String(sent[i] ?? ""),
          ),
        );
      })
      .catch(() => undefined);
  }, [step, caseroomOn, caseroomAuto, applicationId, cases]);

  const submitCases = async () => {
    if (!applicationId) return setErrorMsg("Your application could not be found.");
    // Already booked: the answers are locked, so there is nothing to save —
    // just carry on to the next step instead of showing an error.
    if (booked) {
      setErrorMsg(null);
      return goTo(3);
    }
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
      try {
        window.localStorage.removeItem(casesKey(applicationId));
      } catch {
        /* ignore */
      }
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
   * The times as cards, three to a row: the time in bold, its day under it,
   * then the length of the call — read from the row's own label ("Sat, 12 Dec,
   * 9:30 am"). Inline on larger screens (scrolling inside a box), in the popup
   * on phones. The Confirm button comes last, under the times: in the popup it
   * is the popup's own button; on the page it is the Confirm below.
   * The applicant's own held time is shown locked ("Held for you").
   */
  const slotPicker = (inSheet = false) => {
    const split = (label: string) => {
      const cut = label.lastIndexOf(", ");
      return cut > 0 ? { day: label.slice(0, cut), time: label.slice(cut + 2) } : { day: "", time: label };
    };

    return (
      <div className={inSheet ? "px-1 pb-2" : "mt-5"}>
        <div
          role="group"
          aria-label="Available times"
          tabIndex={inSheet ? undefined : 0}
          className={`grid grid-cols-3 gap-2 ${
            inSheet
              ? ""
              : "-mx-1 max-h-[min(46vh,420px)] overflow-y-auto overscroll-contain px-1 py-1 [scrollbar-color:rgba(255,255,255,0.25)_transparent] [scrollbar-width:thin] focus:outline-none focus-visible:ring-1 focus-visible:ring-white/20"
          }`}
        >
          {slotRows.map((row) => {
            const { day, time } = split(row.label);
            const on = row.slot !== null && slot?.start === row.start;
            return row.slot === null ? (
              <div
                key={row.key}
                aria-disabled
                aria-label={`${row.label} — held for you, already blocked`}
                className="min-w-0 cursor-not-allowed rounded-xl bg-ink-800/60 px-2.5 py-2.5 text-left ring-1 ring-white/10"
              >
                <span className="flex items-center gap-1 whitespace-nowrap text-[14px] font-semibold text-white/45">
                  <Lock className="h-3 w-3 shrink-0" aria-hidden />
                  {time}
                </span>
                <span className="mt-0.5 block truncate text-[11px] text-white/40">{day}</span>
                <span className="block truncate text-[10.5px] text-white/35">Held for you</span>
              </div>
            ) : (
              <button
                key={row.key}
                type="button"
                aria-label={row.label}
                aria-pressed={on}
                onClick={() => setSlot(row.slot)}
                className={`min-w-0 rounded-xl px-2.5 py-2.5 text-left ring-1 transition active:scale-[0.98] ${
                  on ? "bg-accent/15 ring-accent/60" : "bg-ink-800 ring-white/10 hover:bg-ink-700 hover:ring-white/20"
                }`}
              >
                <span className={`block whitespace-nowrap text-[14px] font-semibold ${on ? "text-white" : "text-white/85"}`}>
                  {time}
                </span>
                <span className="mt-0.5 block truncate text-[11px] text-white/50">{day}</span>
                <span className="block truncate text-[10.5px] text-white/35">{row.sub}</span>
              </button>
            );
          })}
        </div>

        {/* Last: the button. In the popup, its own; on the page, the Confirm below. */}
        {inSheet ? (
          <div className="sticky bottom-0 -mx-1 mt-4 border-t border-white/10 bg-ink-900/95 px-1 pb-1 pt-3 backdrop-blur">
            <p className="truncate text-[13.5px] text-white">
              {slot ? (
                <>
                  <span className="text-white/50">Selected: </span>
                  {slot.label}
                </>
              ) : (
                <span className="text-white/45">Tap a time above</span>
              )}
            </p>
            <button
              type="button"
              disabled={!slot || busy}
              onClick={async () => {
                if (booked) await moveSlot();
                else await confirmSlot();
                setTimesOpen(false);
              }}
              className="mt-2.5 inline-flex w-full items-center justify-center gap-2 rounded-full bg-accent px-5 py-3 text-[14.5px] font-semibold text-white transition hover:bg-accent-deep disabled:cursor-not-allowed disabled:bg-white/[0.08] disabled:text-white/40"
            >
              {busy ? (
                <>
                  <span aria-hidden className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                  {booked ? "Moving…" : "Booking…"}
                </>
              ) : booked ? (
                "Move my call to this time"
              ) : (
                "Confirm this time"
              )}
            </button>
          </div>
        ) : null}
      </div>
    );
  };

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

      {step <= 4 ? (
        <Stepper
          current={step}
          caseroom={caseroomOn}
          cases={
            caseroomOn && cases.length
              ? {
                  count: cases.length,
                  index: caseIndex,
                  answered: cases.map((_, i) => Boolean(String(caseAnswers[i] ?? "").trim())),
                }
              : undefined
          }
        />
      ) : null}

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
          <div ref={stepTopRef} className="scroll-mt-24" />
          {onQuestions ? (
            <StepIntro
              title="A few short questions"
              why={`${mentorName || "Your Legend"} reads these to understand where you are in your practice and what you hope to take from the programme.`}
              action="Answer each in a few lines, then press Continue to send your application."
            />
          ) : (
            <StepIntro
              title="Your details"
              why={`So ${mentorName || "your Legend"} and our admissions team know who you are and how to reach you before your Dialogue.`}
              action={
                submitted
                  ? undefined /* the lock note below already says it */
                  : user
                    ? "You're signed in, so everything below is optional — add your mobile number if you'd like a call or WhatsApp from us, then press Continue."
                    : sopQuestions.length
                    ? "Fill in the fields marked * and press Continue. A few short questions come next."
                    : "Fill in the fields marked * and press Continue. You can change anything until you continue — that sends your application."
              }
            />
          )}
          {submitted ? (
            <p className="mb-5 flex items-start gap-2 rounded-xl bg-white/[0.04] px-3 py-2.5 text-[12.5px] leading-relaxed text-white/60 ring-1 ring-white/10">
              <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
              These details were sent with your application, so they can no longer be changed here.
              To correct something, contact our admissions team.
            </p>
          ) : null}
          {/* The quick way in for someone new: Google signs them in (or makes
              their account) and brings them straight back to this step, so
              name, email and password are not typed at all — only what Google
              cannot know. What was typed so far is kept (the local draft). */}
          {!user && googleEnabled && !submitted && !onQuestions ? (
            <div className="mb-5">
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  saveDraft(formRef.current);
                  // `auto=1`: back from Google, carry straight on (the
                  // questions, or the next step when there are none).
                  window.location.href = `/api/auth/google/start?next=${encodeURIComponent(`/apply/${courseSlug}?auto=1`)}`;
                }}
                className="flex w-full items-center justify-center gap-3 rounded-full bg-ink-850 px-6 py-3 text-[15px] font-semibold text-white ring-1 ring-white/15 transition hover:bg-ink-800 hover:ring-white/30 disabled:opacity-60"
              >
                <GoogleMark />
                Continue with Google
              </button>
              <p className="mt-2 text-center text-[11.5px] text-white/45">
                Fastest: your name and email come from Google — no password to create.
              </p>
              <div className="mt-4 flex items-center gap-3 text-[11px] uppercase tracking-[0.18em] text-white/35" aria-hidden>
                <span className="h-px flex-1 bg-white/10" />
                or fill in your details
                <span className="h-px flex-1 bg-white/10" />
              </div>
            </div>
          ) : null}
          {user && !onQuestions ? (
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

          <form
            key={formKey}
            ref={formRef}
            // Every check is made in submitDetails, with the message under the
            // field itself; the browser's own bubble would only say it twice.
            noValidate
            onSubmit={submitDetails}
            onChange={(e) => {
              saveDraft(e.currentTarget);
              // A field being corrected loses its message.
              const name = (e.target as HTMLElement).getAttribute?.("data-field");
              if (name && fieldErrors[name]) {
                setFieldErrors(({ [name]: _gone, ...rest }) => rest);
              }
            }}
            className="grid gap-3.5 sm:gap-4"
          >
            {/* The details screen. Hidden, not removed, on the questions
                screen: the form still sends everything typed here. */}
            <div className={onQuestions ? "hidden" : "contents"}>
            {user ? null : (
              <>
                <div className="grid grid-cols-2 gap-2.5 sm:gap-4">
                  <Field label="First Name" required error={fieldErrors.firstName}>
                    <input name="firstName" data-field="firstName" aria-invalid={Boolean(fieldErrors.firstName)} required autoComplete="given-name" className={inputCls} defaultValue={shown.first_name ?? ""} />
                  </Field>
                  <Field label="Last Name" required error={fieldErrors.lastName}>
                    <input name="lastName" data-field="lastName" aria-invalid={Boolean(fieldErrors.lastName)} required autoComplete="family-name" className={inputCls} defaultValue={shown.last_name ?? ""} />
                  </Field>
                </div>
                <Field label="Email Address" required error={fieldErrors.email}>
                  <input name="email" data-field="email" aria-invalid={Boolean(fieldErrors.email)} type="email" required autoComplete="email" className={inputCls} defaultValue={shown.email ?? ""} />
                </Field>
              </>
            )}

            <Field label="Mobile Number" required={!user} error={fieldErrors.phone}>
              <input
                name="phone"
                data-field="phone"
                aria-invalid={Boolean(fieldErrors.phone)}
                type="tel"
                required
                disabled={submitted}
                inputMode="tel"
                pattern="[0-9+\-\s]{7,15}"
                onInput={keepPhoneChars}
                placeholder="+91 9XXXXXXXXX"
                autoComplete="tel"
                className={inputCls}
                defaultValue={shown.phone ?? ""}
              />
            </Field>

            <Field label="Qualification" required={!user} error={fieldErrors.qualification}>
              <ThemedSelect
                id="apply-qualification"
                ariaLabel="Qualification"
                value={qualification}
                onChange={(v) => {
                  setQualification(v);
                  setFieldErrors(({ qualification: _gone, ...rest }) => rest);
                }}
                disabled={submitted}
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
                disabled={submitted}
                placeholder="Select state"
                options={INDIAN_STATES.map((s) => ({ value: s, label: s }))}
              />
            </Field>

            <div className="grid grid-cols-2 gap-2.5 sm:gap-4">
              <Field label="City">
                <input name="city" disabled={submitted} autoComplete="address-level2" className={inputCls} defaultValue={shown.city ?? ""} />
              </Field>
              <Field label="Pincode" error={fieldErrors.pincode}>
                <input name="pincode" data-field="pincode" aria-invalid={Boolean(fieldErrors.pincode)} disabled={submitted} inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="postal-code" className={inputCls} defaultValue={shown.pincode ?? ""} />
              </Field>
            </div>

            {user ? null : (
              <>
                <Field label="Password" required error={fieldErrors.password}>
                  <div className="relative">
                    <input type={showPassword ? "text" : "password"} data-field="password" aria-invalid={Boolean(fieldErrors.password)} required autoComplete="new-password" className={inputCls} value={password} onChange={(e) => setPassword(e.target.value)} />
                    <button type="button" onClick={() => setShowPassword((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-white/40 hover:text-white/80 after:absolute after:-inset-3 after:content-['']" tabIndex={-1}>
                      {showPassword ? <Eye size={16} /> : <EyeClosed size={16} />}
                    </button>
                  </div>
                  <span className="mt-1 block text-[11px] text-white/40">
                    At least 8 characters, with an uppercase letter, a number and a symbol.
                  </span>
                </Field>
                <Field label="Confirm Password" required error={fieldErrors.confirmPassword}>
                  <div className="relative">
                    <input type={showConfirm ? "text" : "password"} data-field="confirmPassword" aria-invalid={Boolean(fieldErrors.confirmPassword)} required autoComplete="new-password" className={inputCls} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
                    <button type="button" onClick={() => setShowConfirm((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-white/40 hover:text-white/80 after:absolute after:-inset-3 after:content-['']" tabIndex={-1}>
                      {showConfirm ? <Eye size={16} /> : <EyeClosed size={16} />}
                    </button>
                  </div>
                </Field>
              </>
            )}
            </div>

            {/* The questions screen (and, once sent, the answers shown locked
                under the details). `required` only while it is the screen in
                view: a required box the browser cannot show blocks Continue. */}
            {sopQuestions.length && (onQuestions || submitted) ? (
              <div className="grid gap-4">
                {submitted ? (
                  <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/45">
                    A few short questions
                  </p>
                ) : null}
                {sopQuestions.map((q, i) => (
                  <Field key={q} label={q} required error={fieldErrors[`sop-${i}`]}>
                    <textarea
                      data-field={`sop-${i}`}
                      aria-invalid={Boolean(fieldErrors[`sop-${i}`])}
                      required={onQuestions}
                      disabled={submitted}
                      rows={4}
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

            <ActionBar>
              {onQuestions ? (
                /* Back to the details screen, with everything kept. */
                <button type="button" onClick={() => setPhase("details")} disabled={busy} className={backCls}>
                  <ArrowLeft className="h-4 w-4" aria-hidden /> Back
                </button>
              ) : (
                /*
                  Step 1 has no earlier step, so its Back leaves the wizard for
                  the page they came in from. A link rather than a button: it is
                  a navigation. Quiet, so moving forward is the obvious move.
                */
                <Link href={`/programmes/${courseSlug}`} className={backCls}>
                  <ArrowLeft className="h-4 w-4" aria-hidden /> Back
                </Link>
              )}
              <PrimaryButton busy={busy} busyLabel="Saving…">
                Continue →
              </PrimaryButton>
            </ActionBar>

            {user || (sopQuestions.length && !onQuestions) ? null : (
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
          <StepIntro
            title="Caseroom"
            why={`${mentorName || "Your Legend"} uses ${cases.length === 1 ? "this case" : "these cases"} to see how you think through a real clinical decision — the reasoning you will talk through together in your Dialogue.`}
            action={
              booked
                ? undefined /* the case view shows its own "answers are locked" note */
                : `Answer ${cases.length === 1 ? "the case" : "every case"}, then submit. You can change your answers until you book your time.`
            }
          />
          {casesState === "loading" || casesState === "idle" ? (
            <div className="mt-6 rounded-xl bg-ink-800 px-4 py-6 text-center ring-1 ring-white/10" role="status">
              <p className="text-sm font-semibold text-white">Preparing your cases…</p>
              <p className="mt-2 text-xs text-white/55">
                They are written for you — this usually takes a few seconds. Please keep this page open.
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
              current={caseIndex}
              onCurrentChange={setCaseIndex}
              onBackToDetails={() => goTo(1)}
              locked={Boolean(booked)}
              lockedHeld={Boolean(booked && booked.status !== "confirmed")}
            />
          ) : null}
          {/* Back to the details is the "1 · Bio" step above the cases; while
              they are still being prepared there is no step row yet, so a
              quiet Back stands in for it. */}
          {cases.length ? null : (
            <div className="mt-6">
              <button type="button" onClick={() => goTo(1)} disabled={busy} className={backCls}>
                <ArrowLeft className="h-4 w-4" aria-hidden /> Back
              </button>
            </div>
          )}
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
                {/* A held time has the list below, which already says the time zone. */}
                {booked.status === "confirmed"
                  ? `Times shown in ${booked.timeZone}. The booking confirmation is in your inbox.`
                  : "It is yours to confirm at checkout — we hold it for a short while, so finish up to keep it."}
              </p>

              {movedNotice ? (
                <p className="mt-4 rounded-xl bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300 ring-1 ring-emerald-400/30">
                  {movedNotice}
                </p>
              ) : null}

              {/* Confirmed: the only buttons. A held time gets its buttons in
                  the one bar under the times instead, so there is one main
                  button on the screen. */}
              {booked.status === "confirmed" ? (
                <ActionBar>
                  {/* The hold is not spent by looking back at the form. */}
                  <button type="button" onClick={() => { void saveStep(caseroomOn ? 2 : 1); goTo(caseroomOn ? 2 : 1); }} disabled={busy} className={backCls}>
                    <ArrowLeft className="h-4 w-4" aria-hidden /> Back
                  </button>
                  <PrimaryButton busy={false} busyLabel="" onClick={() => goTo(4)} type="button">
                    Continue
                  </PrimaryButton>
                </ActionBar>
              ) : null}
            </div>
          ) : (
            <StepIntro
              title={`Pick a time with ${mentorName || "your Legend"}`}
              why={`Your Dialogue is a one-to-one conversation with ${mentorName || "your Legend"} — it is how admission to the programme is decided.`}
              action={
                // No time open (or no calendar): no box here — the preferred
                // times card below says what to do.
                (!loadingSlots && slots && slotRows.length === 0 && !slotsError) || !hasLegendCalendar
                  ? undefined
                  : "Pick a free time and confirm it. It is held for you while you pay."
              }
            />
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

              {slotsError && hasLegendCalendar ? (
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

              {/* No time open (or no calendar to book from): the journey does
                  not end here. The applicant gives three times that suit them,
                  and can change them until the team confirms one. */}
              {!booked &&
              ((!loadingSlots && slots && slotRows.length === 0 && !slotsError) || !hasLegendCalendar) ? (
                <PreferredTimes
                  legendName={mentorName || "your Legend"}
                  saved={preferredSaved}
                  onSave={savePreferred}
                />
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
                    {/* Phones: Refresh lives here, beside the times it reloads,
                        rather than on its own under the step's buttons. */}
                    <div className="-mt-1 mb-2 flex justify-end">
                      <button
                        type="button"
                        onClick={() => setSlots(null)}
                        disabled={busy || loadingSlots}
                        className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-1.5 text-[12.5px] font-medium text-white/70 transition hover:border-white/25 hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        <RefreshCw className={`h-3.5 w-3.5 ${loadingSlots ? "animate-spin" : ""}`} aria-hidden />
                        Refresh times
                      </button>
                    </div>
                    {slotPicker(true)}
                  </BottomSheet>
                ) : null}
                <div className="hidden sm:block">{slotPicker(false)}</div>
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

              <ActionBar sticky={booked ? true : slotRows.some((row) => row.slot)}>
                {booked ? (
                  <>
                    {/* The hold is not spent by looking back at the form. */}
                    <button type="button" onClick={() => { void saveStep(caseroomOn ? 2 : 1); goTo(caseroomOn ? 2 : 1); }} disabled={busy} className={backCls}>
                      <ArrowLeft className="h-4 w-4" aria-hidden /> Back
                    </button>
                    {/* One main button: move to the newly picked time, else carry on. */}
                    {slot ? (
                      <PrimaryButton
                        busy={busy}
                        busyLabel="Moving…"
                        onClick={moveSlot}
                        type="button"
                      >
                        Move my call<span className="hidden sm:inline">&nbsp;to this time</span>
                      </PrimaryButton>
                    ) : (
                      <PrimaryButton busy={false} busyLabel="" onClick={() => goTo(4)} type="button">
                        Continue
                      </PrimaryButton>
                    )}
                  </>
                ) : (
                  <>
                    <button type="button" onClick={() => { void saveStep(caseroomOn ? 2 : 1); goTo(caseroomOn ? 2 : 1); }} disabled={busy} className={backCls}>
                      <ArrowLeft className="h-4 w-4" aria-hidden /> Back
                    </button>
                    {/* No time open: once the three preferred times are sent,
                        they pay now; the team then confirms one and emails them. */}
                    {!slotRows.some((row) => row.slot) && preferredChoices.length >= 3 ? (
                      <PrimaryButton busy={false} busyLabel="" onClick={() => goTo(4)} type="button">
                        <span className="whitespace-nowrap">Continue to pay</span>
                      </PrimaryButton>
                    ) : null}
                    {slotRows.some((row) => row.slot) ? (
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
                    ) : null}
                  </>
                )}
                {slots && !loadingSlots ? (
                  /* Phones with times on offer: Refresh is inside the "Pick a
                     time" popup instead, so it is hidden here. With no times
                     (or a held time) it stays, as the only way to reload. */
                  <button
                    type="button"
                    onClick={() => setSlots(null)}
                    disabled={busy}
                    aria-label="Refresh times"
                    title="Refresh times"
                    className={`${slotRows.length > 0 && !booked ? "hidden sm:inline-flex" : "inline-flex"} h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/15 text-white/70 transition hover:border-white/25 hover:text-white disabled:cursor-not-allowed disabled:opacity-60 sm:h-auto sm:w-auto sm:px-5 sm:py-3 sm:text-sm sm:font-medium`}
                  >
                    <RefreshCw className="h-4 w-4 sm:hidden" aria-hidden />
                    <span className="hidden sm:inline">Refresh times</span>
                  </button>
                ) : null}
              </ActionBar>
            </div>
          )}
        </Panel>
      ) : null}

      {step === 4 ? (
        <Panel>
          <StepIntro
            title="Confirm and pay"
            why={`The Dialogue fee confirms your time with ${mentorName || "your Legend"}. If you join the programme, it is adjusted in full against the programme fee.`}
            action="Check the details below, then press Pay to confirm your call."
            compact
          />
          <dl className="mt-1 grid gap-2.5 rounded-xl bg-ink-800 px-4 py-3 text-[13px] ring-1 ring-white/10 sm:gap-2 sm:py-3.5 [&_dd]:!text-[13px] [&_dt]:!text-[10.5px] sm:[&_dt]:!text-[13px]">
            <Row label="Programme" value={courseName} />
            <Row label="Legend" value={mentorName || "—"} />
            {!booked && !slot && preferredChoices.length >= 3 ? (
              <Row
                label="Your preferred times"
                value={preferredChoices.map((c) => choiceLabel(c)).join("\n")}
              />
            ) : (
              <Row label="Your slot" value={booked?.label || slot?.label || "your selected time"} />
            )}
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
              {!booked && !slot && preferredChoices.length >= 3 ? (
                <>
                  After you pay, our team confirms one of your preferred times with{" "}
                  {mentorName || "your Legend"} and emails you the final time — no further
                  payment. You&rsquo;ll pay on our payment provider&rsquo;s own secure page and
                  come straight back here.
                </>
              ) : (
                <>
                  Your time goes into {mentorName || "your Legend"}&rsquo;s
                  calendar once the fee is paid. You&rsquo;ll pay on our payment provider&rsquo;s
                  own secure page and come straight back here.
                </>
              )}
            </p>
          ) : null}

          {confirming ? null : (
            <ActionBar>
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
                  <button
                    type="button"
                    onClick={() => { void saveStep(3); goTo(3); }}
                    disabled={paying}
                    className={backCls}
                  >
                    <ArrowLeft className="h-4 w-4" aria-hidden /> Back
                  </button>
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
            </ActionBar>
          )}
        </Panel>
      ) : null}

      {step >= 5 ? (
        <Panel>
          {/* Phones: a size smaller all round; from sm up as it was. */}
          <div className="py-2 text-center sm:py-4">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-emerald-500/15 ring-1 ring-emerald-400/40 sm:h-14 sm:w-14">
              <CheckCircle2 className="h-5 w-5 text-emerald-400 sm:h-7 sm:w-7" aria-hidden />
            </div>
            <h2 className="mt-3.5 font-sans text-[20px] font-extrabold leading-[1.2] tracking-[-0.015em] text-white sm:mt-5 sm:text-[26px]">You&rsquo;re all set</h2>
            {!booked && preferredChoices.length >= 3 ? (
              /* Paid for preferred times: the team confirms one, then emails. */
              <>
                <p className="mt-2 text-[13px] leading-relaxed text-white/75 sm:mt-3 sm:text-sm">
                  Your fee is paid. We&rsquo;ll confirm one of your preferred times with{" "}
                  {mentorName || "your Legend"} and email you the final time.
                </p>
                <ul className="mx-auto mt-3 grid max-w-xs gap-1.5 text-left">
                  {preferredChoices.map((c, i) => (
                    <li key={i} className="rounded-lg bg-ink-800 px-3 py-2 text-[13px] text-white ring-1 ring-white/10">
                      <span className="mr-2 text-white/40">{i + 1}.</span>
                      {choiceLabel(c)}
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <>
                <p className="mt-2 text-[13px] leading-relaxed text-white/75 sm:mt-3 sm:text-sm">
                  Your call with {mentorName || "your Legend"}
                  {booked ? (
                    <>
                      {" "}
                      on <span className="text-white">{booked.label}</span>
                    </>
                  ) : null}{" "}
                  is booked and your application is with the team.
                </p>
                <p className="mt-2 text-[11.5px] text-white/45 sm:mt-3 sm:text-xs">
                  Your fee is paid and the call is in your calendar.
                </p>
              </>
            )}
            {paymentRef ? (
              <p className="mt-3 break-all font-mono text-[11px] text-white/35">
                Payment reference {paymentRef}
              </p>
            ) : null}
            <Link
              href="/account#applications"
              className="mt-4 inline-flex rounded-full bg-accent px-5 py-2.5 text-[13.5px] font-semibold text-white transition hover:bg-accent-deep sm:mt-6 sm:px-6 sm:py-3 sm:text-[15px]"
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

function Stepper({
  current: internal,
  caseroom,
  cases,
}: {
  current: number;
  caseroom?: boolean;
  /** Caseroom's own progress: drawn inside its part of the bar while it is open. */
  cases?: { count: number; index: number; answered: boolean[] };
}) {
  // Step 2 (Caseroom) shows only when the Legend requires it; otherwise 3 and 4 show as 2 and 3.
  const STEP_LABELS = caseroom ? STEP_LABELS_CASEROOM : STEP_LABELS_PLAIN;
  const current = caseroom ? internal : internal >= 3 ? internal - 1 : internal;
  const onCaseroom = Boolean(caseroom && internal === 2 && cases && cases.count > 0);
  return (
    <div className="mt-6">
      {/* Where they are, in words: the step number, its name, and inside
          Caseroom which case — "Step 2 of 4 · Caseroom (Case 2 of 2)". */}
      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/45">
        Step {current} of {STEP_LABELS.length}
        <span className="text-white"> · {STEP_LABELS[current - 1]}</span>
        {onCaseroom ? (
          <span className="normal-case tracking-normal text-accent-soft">
            {" "}(Case {cases!.index + 1} of {cases!.count})
          </span>
        ) : null}
      </p>
      {/* One piece per step, each with its name under it: done, here, to come. */}
      <ol className="mt-2 grid gap-1.5" style={{ gridTemplateColumns: `repeat(${STEP_LABELS.length}, minmax(0, 1fr))` }}>
        {STEP_LABELS.map((label, index) => {
          const done = index < current - 1;
          const here = index === current - 1;
          return (
            <li key={label} aria-current={here ? "step" : undefined} className="min-w-0">
              <span
                aria-hidden
                className={`block h-1 rounded-full ${done || here ? "bg-accent" : "bg-white/10"}`}
              />
              <span
                className={`mt-1.5 block truncate text-[10px] font-medium leading-tight sm:text-[11px] ${
                  here ? "text-accent-soft" : done ? "text-white/60" : "text-white/30"
                }`}
              >
                {label}
              </span>
            </li>
          );
        })}
      </ol>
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

/**
 * The top of every step, in one order: what the step is, why it is there,
 * and what to do on it.
 */
function StepIntro({
  title,
  why,
  action,
  compact = false,
}: {
  title: string;
  why: string;
  /** The highlighted "what to do" box; left out when empty. */
  action?: string;
  /** Smaller text (Confirm and pay), so the details and Pay sit higher. */
  compact?: boolean;
}) {
  // Phones: one small size on every step, so no step reads louder than the
  // next. From sm up, the larger sizes (a touch smaller on Confirm and pay).
  return (
    <div className="mb-4 sm:mb-5">
      <h2 className="font-sans text-[18px] font-extrabold leading-[1.25] tracking-[-0.015em] text-white sm:text-[22px]">
        {title}
      </h2>
      <p
        className={`mt-1.5 text-[12px] leading-relaxed text-white/65 sm:mt-2 ${
          compact ? "sm:text-[12.5px]" : "sm:text-sm"
        }`}
      >
        {why}
      </p>
      {action ? (
        <p
          className={`mt-2 rounded-xl bg-accent/[0.08] px-3 py-2 text-[11.5px] leading-relaxed text-white/80 ring-1 ring-accent/20 sm:mt-2.5 ${
            compact ? "sm:text-[12px]" : "sm:text-[13px]"
          }`}
        >
          {action}
        </p>
      ) : null}
    </div>
  );
}

/**
 * A step's buttons. On a phone they stay pinned to the foot of the screen
 * while the step scrolls, so the way forward is always in view; from sm up
 * they sit at the end of the step as before. `sticky={false}` leaves them in
 * place (nothing to act on yet).
 */
function ActionBar({ children, sticky = true }: { children: React.ReactNode; sticky?: boolean }) {
  return (
    <div
      className={`mt-6 flex flex-wrap items-center gap-3 ${
        sticky
          ? "max-sm:sticky max-sm:bottom-0 max-sm:z-20 max-sm:-mx-4 max-sm:border-t max-sm:border-white/10 max-sm:bg-ink-900/95 max-sm:px-4 max-sm:py-3 max-sm:backdrop-blur"
          : ""
      }`}
    >
      {children}
    </div>
  );
}

/** Back: there, but quiet — moving forward is the obvious move. */
const backCls =
  "inline-flex items-center gap-1 whitespace-nowrap px-1 py-2 text-[13px] font-medium text-white/50 transition hover:text-white/85 disabled:cursor-not-allowed disabled:opacity-50";

/** Phones: the label over its value, both whole. Larger screens: side by side. */
function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="grid gap-0.5 sm:flex sm:items-baseline sm:justify-between sm:gap-4">
      <dt className="text-[11px] font-semibold uppercase tracking-[0.12em] text-white/45 sm:shrink-0 sm:text-sm sm:font-normal sm:normal-case sm:tracking-normal sm:text-white/50">{label}</dt>
      <dd className={`min-w-0 whitespace-pre-line break-words text-white sm:text-right ${strong ? "text-[16px] font-bold sm:text-sm sm:font-semibold" : "text-[14.5px] font-medium sm:text-sm sm:font-normal"}`}>{value}</dd>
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
  error,
  children,
}: {
  label: string;
  required?: boolean;
  /** What is wrong with this field, said right under it. */
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <label className={`block ${error ? "[&_input]:!border-red-400/70 [&_textarea]:!border-red-400/70 [&_button[role=combobox]]:!border-red-400/70" : ""}`}>
      <span className="mb-1 block text-[11.5px] font-semibold text-white/70 sm:mb-1.5 sm:text-xs">
        {label}
        {required ? <span className="ml-1 text-accent">*</span> : null}
      </span>
      {children}
      {error ? (
        <span role="alert" className="mt-1 block text-[12px] text-red-300">
          {error}
        </span>
      ) : null}
    </label>
  );
}
