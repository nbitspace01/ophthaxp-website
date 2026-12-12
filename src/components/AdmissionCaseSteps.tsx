"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Check } from "lucide-react";

/**
 * The admission Caseroom: one case at a time.
 *
 * Which case is open, and how far along, is shown in the application's own
 * step bar at the top of the page (the Caseroom part of it is split into one
 * piece per case), so this screen carries no step row of its own.
 *
 * One bar at the foot of the screen does all the moving, and stays in view:
 *  - Back: the previous case, or from the first case back to the details;
 *  - Next case → while there are cases ahead, then Submit cases → on the last.
 * Submit switches on when every case has an answer.
 *
 * What is collected is unchanged — one answer per case, in order — so the
 * server, the admin screens and the Legend's review read it as before.
 */

export interface AdmissionCase {
  title: string;
  prompt: string;
}

const MAX_ANSWER = 6000;
const ORDINALS = ["First", "Second", "Third", "Fourth", "Fifth", "Sixth"];

/** "First Case", "Second Case", … then "Case 7". */
export function caseStepName(i: number): string {
  return ORDINALS[i] ? `${ORDINALS[i]} Case` : `Case ${i + 1}`;
}

export function AdmissionCaseSteps({
  cases,
  answers,
  onAnswersChange,
  mentorName,
  onSubmit,
  busy,
  current,
  onCurrentChange,
  onBackToDetails,
  locked = false,
  lockedHeld = false,
}: {
  cases: AdmissionCase[];
  answers: string[];
  onAnswersChange: (next: string[]) => void;
  mentorName?: string;
  onSubmit: () => void;
  busy: boolean;
  /** The case on screen (0-based); kept by the page so its step bar can show it. */
  current: number;
  onCurrentChange: (index: number) => void;
  /** Back from the first case: the details step. */
  onBackToDetails?: () => void;
  /** Dialogue already booked: answers are shown read-only and the last button just moves on. */
  locked?: boolean;
  /** The time is only held (not yet paid): the lock note says "held", not "booked". */
  lockedHeld?: boolean;
}) {
  const legend = (mentorName || "").trim() || "Your Legend";
  const answered = cases.map((_, i) => Boolean((answers[i] ?? "").trim()));
  const doneCount = answered.filter(Boolean).length;
  const allAnswered = doneCount === cases.length && cases.length > 0;
  const index = Math.max(0, Math.min(cases.length - 1, current));
  const c = cases[index];
  const isLast = index === cases.length - 1;

  /* Moving between cases: the new case slides in from the side it comes from
     and, if its top is above the screen, the page eases back up to it. */
  const [moveDir, setMoveDir] = useState<0 | 1 | -1>(0);
  const caseRef = useRef<HTMLDivElement>(null);
  const goTo = (n: number) => {
    const next = Math.max(0, Math.min(cases.length - 1, n));
    if (next === index) return;
    setMoveDir(next > index ? 1 : -1);
    onCurrentChange(next);
  };
  useEffect(() => {
    if (!moveDir) return;
    const el = caseRef.current;
    if (!el) return;
    const top = el.getBoundingClientRect().top;
    if (top < 72) {
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      window.scrollBy({ top: top - 88, behavior: reduce ? "auto" : "smooth" });
    }
  }, [index, moveDir]);

  const setAnswer = (text: string) => {
    const next = cases.map((_, i) => answers[i] ?? "");
    next[index] = text;
    onAnswersChange(next);
  };

  return (
    <div className="mt-2">
      {locked ? (
        <p className="rounded-xl bg-white/[0.04] px-3 py-2 text-[12.5px] leading-relaxed text-white/60 ring-1 ring-white/10 sm:text-[13px]">
          {lockedHeld ? "Your Dialogue time is held" : "Your Dialogue is booked"} — your case answers are locked. You can read them here; press Next to
          continue.
        </p>
      ) : (
        <p className="text-[12px] leading-relaxed text-white/55 sm:text-[13px]">
          Read each case, then write your diagnosis and how you would manage it — as you would in your
          own clinic. There is no single right answer. Your answers are kept as you go, so you can move
          back and forth between cases before you submit.
        </p>
      )}

      {c ? (
        <div
          key={index}
          ref={caseRef}
          className={`mt-5 grid scroll-mt-24 gap-4 ${moveDir === 1 ? "case-in-next" : moveDir === -1 ? "case-in-prev" : ""}`}
        >
          {/* The case, from the Legend. */}
          <section className="rounded-2xl bg-ink-850 p-4 ring-1 ring-white/10 sm:p-5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-accent-soft">
              {caseStepName(index)} · {index + 1} of {cases.length}
              <span className="font-normal normal-case tracking-normal text-white/40"> · from {legend}</span>
            </p>
            <h3 className="mt-2 text-[17px] font-bold leading-snug text-white">
              {c.title || caseStepName(index)}
            </h3>
            {/* Why the case is there, before what it says. */}
            <p className="mt-2 rounded-lg bg-white/[0.04] px-3 py-2 text-[12.5px] leading-relaxed text-white/60 ring-1 ring-white/[0.06]">
              <span className="font-semibold text-white/80">Why this case: </span>
              {legend} uses it to see how you approach a real patient — what you notice, how you
              reach a diagnosis and how you would manage it. It shapes the conversation in your Dialogue.
            </p>
            <div className="mt-3 whitespace-pre-wrap text-[13.5px] leading-relaxed text-white/80 sm:text-[14px]">{c.prompt}</div>
          </section>

          {/* The diagnosis: a plain answer box. */}
          <section className="rounded-2xl bg-ink-900 p-4 ring-1 ring-white/10 sm:p-5">
            <label htmlFor={`case-answer-${index}`} className="flex items-center justify-between gap-3">
              <span className="text-[14px] font-semibold text-white">Your diagnosis</span>
              {answered[index] ? (
                <span className="inline-flex items-center gap-1 text-[12px] font-medium text-emerald-300">
                  <Check className="h-3.5 w-3.5" aria-hidden /> Answered
                </span>
              ) : null}
            </label>
            <p className="mt-1 text-[12.5px] text-white/45">Your diagnosis, your reasoning and your plan.</p>
            <textarea
              id={`case-answer-${index}`}
              value={answers[index] ?? ""}
              maxLength={MAX_ANSWER}
              onChange={(e) => {
                if (!locked) setAnswer(e.target.value);
              }}
              readOnly={locked}
              aria-readonly={locked || undefined}
              rows={7}
              placeholder={locked ? "" : "Write your diagnosis and plan…"}
              className={`${locked ? "cursor-default opacity-75 " : ""}mt-3 min-h-[9rem] w-full resize-y rounded-xl bg-ink-800 px-4 py-3 text-[15px] leading-relaxed text-white outline-none ring-1 ring-white/10 transition placeholder:text-white/30 focus:ring-accent/50`}
            />
            <p className="mt-2 text-right text-[11.5px] text-white/35">
              {answers[index]?.length ?? 0} / {MAX_ANSWER}
            </p>
          </section>
        </div>
      ) : null}

      {/* Always in view: Back, how far along, and the way forward. */}
      <div className="sticky bottom-3 z-20 mt-5">
        <div className="flex items-center justify-between gap-2 rounded-2xl bg-ink-800/95 px-2.5 py-2.5 shadow-[0_18px_40px_-12px_rgba(0,0,0,0.8)] ring-1 ring-white/10 backdrop-blur sm:gap-3 sm:px-3 sm:py-3">
          <button
            type="button"
            onClick={() => (index > 0 ? goTo(index - 1) : onBackToDetails?.())}
            disabled={busy || (index === 0 && !onBackToDetails)}
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap px-1.5 py-2 text-[13px] font-medium text-white/55 transition hover:text-white/90 disabled:opacity-40"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden />
            {index > 0 ? (
              <span>
                <span className="max-[359px]:hidden">Previous </span>case
              </span>
            ) : (
              "Back"
            )}
          </button>

          {/* One line at any width: "answered" goes below 380px. */}
          <p className="min-w-0 flex-1 whitespace-nowrap text-center text-[11.5px] leading-snug text-white/50 sm:text-[12px]">
            {doneCount} of {cases.length}
            <span className="max-[379px]:hidden"> answered</span>
          </p>

          {isLast ? (
            <button
              type="button"
              onClick={onSubmit}
              disabled={(!locked && !allAnswered) || busy}
              title={locked || allAnswered ? undefined : "Answer every case to submit"}
              className="inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-accent px-4 py-2 text-[13px] font-semibold text-white transition hover:bg-accent-deep disabled:cursor-not-allowed disabled:bg-white/[0.08] disabled:text-white/40 sm:px-5 sm:py-2.5 sm:text-[14px]"
            >
              {busy ? (
                <>
                  <span aria-hidden className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                  Submitting…
                </>
              ) : locked ? (
                <span>Next →</span>
              ) : (
                <span>Submit<span className="hidden sm:inline">&nbsp;cases</span> →</span>
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => goTo(index + 1)}
              disabled={busy}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-accent px-4 py-2 text-[13px] font-semibold text-white transition hover:bg-accent-deep sm:px-5 sm:py-2.5 sm:text-[14px]"
            >
              Next case →
            </button>
          )}
        </div>
        {isLast && !allAnswered && !locked ? (
          <p className="mt-1.5 text-center text-[11.5px] text-white/45">
            Answer every case to submit and book your Dialogue.
          </p>
        ) : null}
      </div>
    </div>
  );
}
