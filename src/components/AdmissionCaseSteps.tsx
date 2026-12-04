"use client";

import { useState } from "react";
import { Check, ChevronLeft, ChevronRight } from "lucide-react";

/**
 * The admission Caseroom as steps: Bio, then one case per step.
 *
 * Step one is the applicant's Bio (their details, already done by the time
 * they are here). Each case after it is its own step — First Case, Second
 * Case, … — so it is always clear which case is being worked on and how many
 * are left. Answering a case is a plain diagnosis submission: the Legend's
 * case on top, the applicant's diagnosis and plan in one box under it. (The
 * back-and-forth conversation with a patient is Caseroom practice, a separate
 * flow; it is not part of applying.)
 *
 * The Submit bar sticks to the foot of the screen the whole time, with how
 * many cases are answered, so the one action that matters is never hidden
 * below the fold. It switches on when every case has an answer.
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
function caseStepName(i: number): string {
  return ORDINALS[i] ? `${ORDINALS[i]} Case` : `Case ${i + 1}`;
}

export function AdmissionCaseSteps({
  cases,
  answers,
  onAnswersChange,
  mentorName,
  onSubmit,
  busy,
  onEditBio,
}: {
  cases: AdmissionCase[];
  answers: string[];
  onAnswersChange: (next: string[]) => void;
  mentorName?: string;
  onSubmit: () => void;
  busy: boolean;
  /** Back to the details step (the Bio). */
  onEditBio?: () => void;
}) {
  const legend = (mentorName || "").trim() || "Your Legend";
  const answered = cases.map((_, i) => Boolean((answers[i] ?? "").trim()));
  const doneCount = answered.filter(Boolean).length;
  const allAnswered = doneCount === cases.length && cases.length > 0;
  // Open on the first case still to answer.
  const [current, setCurrent] = useState(() => {
    const open = answered.findIndex((a) => !a);
    return open === -1 ? 0 : open;
  });
  const c = cases[current];

  const setAnswer = (text: string) => {
    const next = cases.map((_, i) => answers[i] ?? "");
    next[current] = text;
    onAnswersChange(next);
  };

  return (
    <div className="mt-6">
      {/* Step 1: Bio (done). Step 2…: one per case. Each is a way to it. */}
      <ol aria-label="Caseroom steps" className="flex flex-wrap items-center gap-x-2 gap-y-2">
        <li className="flex items-center gap-2">
          <button
            type="button"
            onClick={onEditBio}
            disabled={!onEditBio}
            className="inline-flex items-center gap-2 rounded-full bg-emerald-500/10 py-1.5 pl-1.5 pr-3 text-[12.5px] font-semibold text-emerald-200 ring-1 ring-emerald-400/25 transition enabled:hover:bg-emerald-500/15"
          >
            <span className="grid h-5 w-5 place-items-center rounded-full bg-emerald-400/20">
              <Check className="h-3 w-3" aria-hidden />
            </span>
            1 · Bio
          </button>
        </li>
        {cases.map((_, i) => {
          const isCurrent = i === current;
          return (
            <li key={i} className="flex items-center gap-2">
              <span aria-hidden className="h-px w-3 bg-white/15 sm:w-5" />
              <button
                type="button"
                aria-current={isCurrent ? "step" : undefined}
                onClick={() => setCurrent(i)}
                className={`inline-flex items-center gap-2 rounded-full py-1.5 pl-1.5 pr-3 text-[12.5px] font-semibold ring-1 transition ${
                  isCurrent
                    ? "bg-accent/15 text-white ring-accent/40"
                    : answered[i]
                      ? "bg-white/[0.04] text-white/80 ring-white/10 hover:bg-white/[0.07]"
                      : "bg-white/[0.02] text-white/50 ring-white/10 hover:bg-white/[0.05]"
                }`}
              >
                <span
                  className={`grid h-5 w-5 place-items-center rounded-full text-[11px] ${
                    answered[i] ? "bg-emerald-400/20 text-emerald-200" : isCurrent ? "bg-accent text-white" : "bg-white/10 text-white/70"
                  }`}
                >
                  {answered[i] ? <Check className="h-3 w-3" aria-hidden /> : i + 2}
                </span>
                {i + 2} · {caseStepName(i)}
              </button>
            </li>
          );
        })}
      </ol>

      <p className="mt-4 text-[13px] leading-relaxed text-white/55">
        Read each case, then write your diagnosis and how you would manage it — as you would in your
        own clinic. There is no single right answer. You can move between cases before you submit.
      </p>

      {c ? (
        <div className="mt-5 grid gap-4">
          {/* The case, from the Legend. */}
          <section className="rounded-2xl bg-ink-850 p-4 ring-1 ring-white/10 sm:p-5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-accent-soft">
              {caseStepName(current)} · {current + 1} of {cases.length}
              <span className="font-normal normal-case tracking-normal text-white/40"> · from {legend}</span>
            </p>
            <h3 className="mt-2 text-[17px] font-bold leading-snug text-white">
              {c.title || caseStepName(current)}
            </h3>
            <div className="mt-2 whitespace-pre-wrap text-[14px] leading-relaxed text-white/80">{c.prompt}</div>
          </section>

          {/* The diagnosis: a plain answer box, nothing to send message by message. */}
          <section className="rounded-2xl bg-ink-900 p-4 ring-1 ring-white/10 sm:p-5">
            <label htmlFor={`case-answer-${current}`} className="flex items-center justify-between gap-3">
              <span className="text-[14px] font-semibold text-white">Your diagnosis</span>
              {answered[current] ? (
                <span className="inline-flex items-center gap-1 text-[12px] font-medium text-emerald-300">
                  <Check className="h-3.5 w-3.5" aria-hidden /> Answered
                </span>
              ) : null}
            </label>
            <p className="mt-1 text-[12.5px] text-white/45">Your diagnosis, your reasoning and your plan.</p>
            <textarea
              id={`case-answer-${current}`}
              value={answers[current] ?? ""}
              maxLength={MAX_ANSWER}
              onChange={(e) => setAnswer(e.target.value)}
              rows={7}
              placeholder="Write your diagnosis and plan…"
              className="mt-3 min-h-[9rem] w-full resize-y rounded-xl bg-ink-800 px-4 py-3 text-[15px] leading-relaxed text-white outline-none ring-1 ring-white/10 transition placeholder:text-white/30 focus:ring-accent/50"
            />
            <div className="mt-3 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setCurrent((n) => Math.max(0, n - 1))}
                disabled={current === 0}
                className="inline-flex items-center gap-1 rounded-full bg-white/[0.05] px-3.5 py-2 text-[13px] font-medium text-white/80 ring-1 ring-white/10 transition hover:bg-white/[0.08] disabled:opacity-30"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden /> Previous case
              </button>
              {current < cases.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setCurrent((n) => Math.min(cases.length - 1, n + 1))}
                  className="inline-flex items-center gap-1 rounded-full bg-white/[0.08] px-3.5 py-2 text-[13px] font-semibold text-white ring-1 ring-white/15 transition hover:bg-white/[0.12]"
                >
                  Next case <ChevronRight className="h-4 w-4" aria-hidden />
                </button>
              ) : (
                <span className="text-[12px] text-white/40">{answers[current]?.length ?? 0} / {MAX_ANSWER}</span>
              )}
            </div>
          </section>
        </div>
      ) : null}

      {/* Always in view: how far along, and Submit. */}
      <div className="sticky bottom-3 z-20 mt-5">
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-ink-800/95 px-4 py-3 shadow-[0_18px_40px_-12px_rgba(0,0,0,0.8)] ring-1 ring-white/10 backdrop-blur">
          <div className="min-w-0">
            <p className="text-[13px] font-semibold text-white">
              {doneCount} of {cases.length} {cases.length === 1 ? "case" : "cases"} answered
            </p>
            <p className="mt-0.5 truncate text-[11.5px] text-white/45">
              {allAnswered ? "Ready to send to your Legend" : "Answer all to submit"}
            </p>
          </div>
          <button
            type="button"
            onClick={onSubmit}
            disabled={!allAnswered || busy}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-accent px-5 py-2.5 text-[14px] font-semibold text-white transition hover:bg-accent-deep disabled:cursor-not-allowed disabled:bg-white/[0.08] disabled:text-white/40"
          >
            {busy ? (
              <>
                <span aria-hidden className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                Submitting…
              </>
            ) : (
              "Submit cases →"
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
