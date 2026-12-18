"use client";

import { useEffect, useRef, useState } from "react";
import { Clock } from "lucide-react";
import { MicButton } from "./MicButton";
import { Eyebrow, QualityTag, ScoreRow, TypingDots, VerdictTag, XpDelta } from "./atoms";
import { formatTime, gradedMetrics, levelFromXp, levelName } from "./scoring";
import type { CaseResult } from "./types";

/**
 * The two things that end a case: committing to an answer, and being told how
 * it went.
 */

/**
 * Lock in.
 *
 * Both fields are required, and the button says so by staying dead until they
 * are filled. The reasoning is not politeness — it is half of what the case is
 * scored on, and a doctor who types a diagnosis and nothing else would be
 * marked down for a field they did not know mattered.
 */
export function LockInModal({
  onCancel,
  onSubmit,
  submitting,
  failure,
  onStartNew,
}: {
  onCancel: () => void;
  onSubmit: (diagnosis: string, reasoning: string) => void;
  /** Set when the case can no longer be graded: submitting again cannot work,
   *  so the button offers the one thing that can. */
  onStartNew?: () => void;
  submitting: boolean;
  /** Said inside the modal, because that is where the doctor is standing. A
   *  grading failure reported on the screen behind this one is not reported. */
  failure?: string | null;
}) {
  const [diagnosis, setDiagnosis] = useState("");
  const [reasoning, setReasoning] = useState("");
  const firstField = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    firstField.current?.focus();
  }, []);

  // Escape closes it, as it does everywhere else. Not while it is being graded:
  // the request is already in flight and closing would strand it.
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape" && !submitting) onCancel();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel, submitting]);

  /* Phones: this is a full page, sized to the part of the screen the keyboard
     leaves visible, so Cancel and Submit sit right above the keyboard rather
     than behind it. Unset elsewhere, and while pinch-zoomed. */
  const [visible, setVisible] = useState<{ height: number; top: number } | null>(null);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const update = () => {
      if (window.matchMedia("(min-width: 640px)").matches || vv.scale > 1.01) {
        setVisible(null);
        return;
      }
      setVisible({ height: Math.round(vv.height), top: Math.round(vv.offsetTop) });
    };
    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
    };
  }, []);

  const ready = diagnosis.trim().length > 0 && reasoning.trim().length > 0;

  const field =
    "w-full rounded-2xl bg-ink-800 px-4 py-3 text-base leading-relaxed sm:text-sm text-white/90 outline-none ring-1 ring-white/10 transition placeholder:text-white/25 focus:ring-accent/50";

  return (
    <div
      className="fixed inset-0 z-50 flex justify-center overflow-y-auto overscroll-contain bg-black/80 p-3 backdrop-blur-sm max-sm:bg-ink-900 max-sm:p-0 sm:p-4"
      style={visible ? { height: visible.height, top: visible.top, bottom: "auto" } : undefined}
      onMouseDown={(e) => e.target === e.currentTarget && !submitting && onCancel()}
      role="dialog"
      aria-modal="true"
      aria-labelledby="caseroom-lockin-title"
    >
      {/* A centred popup from sm up. On a phone it is a whole page: it fills
          the screen, the fields scroll, and the buttons stay at the bottom. */}
      <div className="mt-auto h-fit w-full max-w-lg rounded-[20px] bg-ink-900 p-5 ring-1 ring-white/[0.08] max-sm:mt-0 max-sm:flex max-sm:min-h-full max-sm:max-w-none max-sm:flex-col max-sm:rounded-none max-sm:pt-[max(1.25rem,env(safe-area-inset-top))] max-sm:ring-0 sm:my-auto sm:rounded-[22px] sm:p-8">
        <h2 id="caseroom-lockin-title" className="font-sans font-bold text-lg leading-tight text-white">
          Lock in your diagnosis
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-white/50">
          This is final. You are graded on your reasoning, not only on the answer.
        </p>

        <div className="mt-5 grid gap-4 sm:mt-6 sm:gap-5">
          <div>
            <label htmlFor="caseroom-diagnosis" className="mb-2 block">
              <Eyebrow>Diagnosis</Eyebrow>
            </label>
            <div className="relative">
              <textarea
                id="caseroom-diagnosis"
                ref={firstField}
                value={diagnosis}
                onChange={(e) => setDiagnosis(e.target.value)}
                placeholder="Your final diagnosis"
                rows={2}
                className={`${field} pr-12`}
              />
              {/* Top-right inside the box, clear of the resize grip. */}
              <span className="absolute right-2.5 top-2.5">
                <MicButton
                  value={diagnosis}
                  onChange={setDiagnosis}
                  disabled={submitting}
                  size="sm"
                  label="Speak your diagnosis"
                />
              </span>
            </div>
          </div>

          <div>
            <label htmlFor="caseroom-reasoning" className="mb-2 block">
              <Eyebrow>Your reasoning</Eyebrow>
            </label>
            <p className="mb-2 text-[13px] text-white/40">
              Cite the findings that convinced you, and why they beat the alternatives.
            </p>
            <div className="relative">
              <textarea
                id="caseroom-reasoning"
                value={reasoning}
                onChange={(e) => setReasoning(e.target.value)}
                placeholder="Which findings convinced you, and why?"
                rows={5}
                className={`${field} pr-12`}
              />
              <span className="absolute right-2.5 top-2.5">
                <MicButton
                  value={reasoning}
                  onChange={setReasoning}
                  disabled={submitting}
                  size="sm"
                  label="Speak your reasoning"
                />
              </span>
            </div>
          </div>
        </div>

        {failure ? (
          <p
            role="alert"
            className="mt-5 rounded-2xl bg-[#CF7A70]/[0.08] px-4 py-3 text-sm leading-relaxed text-[#E0A49D] ring-1 ring-[#CF7A70]/20"
          >
            {failure}
          </p>
        ) : null}

        {submitting ? <GradingProgress /> : null}

        {/* On a phone the buttons stay pinned to the bottom of the screen while
            the fields scroll, so Submit is always in reach. */}
        <div className="sticky bottom-0 -mx-5 -mb-5 mt-6 flex items-center justify-end gap-2 rounded-b-[20px] max-sm:mt-auto max-sm:rounded-none border-t border-white/[0.06] bg-ink-900 px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3 sm:static sm:mx-0 sm:mb-0 sm:mt-7 sm:gap-3 sm:rounded-none sm:border-0 sm:bg-transparent sm:p-0">
          <button
            type="button"
            onClick={onCancel}
            disabled={submitting}
            className="whitespace-nowrap rounded-full px-4 py-2.5 text-sm font-medium text-white/60 sm:px-5 transition hover:text-white disabled:opacity-40"
          >
            Cancel
          </button>
          {onStartNew ? (
            <button
              type="button"
              onClick={onStartNew}
              className="whitespace-nowrap rounded-full bg-accent px-5 py-2.5 text-sm font-semibold sm:px-6 text-white transition hover:bg-accent-soft"
            >
              Start a new case
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onSubmit(diagnosis.trim(), reasoning.trim())}
              disabled={submitting || !ready}
              className="whitespace-nowrap rounded-full bg-accent px-5 py-2.5 text-sm font-semibold sm:px-6 text-white transition hover:bg-accent-soft disabled:cursor-not-allowed disabled:bg-white/[0.06] disabled:text-white/35"
            >
              {submitting ? "Evaluating…" : "Submit diagnosis"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * What grading is doing, while it does it.
 *
 * Grading is one long model call — half a minute is ordinary — and a button
 * that says "Evaluating…" for that long reads as a page that has hung. Nothing
 * comes back until the whole grade does, so these are not real stages: they are
 * what the grader works through, said at about the pace it works through them.
 * The last one is the honest one, for when it runs long.
 */
const GRADING_STEPS: { from: number; label: string }[] = [
  { from: 0, label: "Reading your diagnosis and reasoning" },
  { from: 6, label: "Checking it against the findings you uncovered" },
  { from: 14, label: "Scoring each category" },
  { from: 22, label: "Writing your debrief" },
  { from: 35, label: "Still grading — this one is taking longer than usual. Please keep this page open" },
];

function GradingProgress() {
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    const started = Date.now();
    const tick = setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 1000);
    return () => clearInterval(tick);
  }, []);

  const step = [...GRADING_STEPS].reverse().find((s) => seconds >= s.from) ?? GRADING_STEPS[0];

  return (
    <div
      role="status"
      aria-live="polite"
      className="mt-5 flex items-center gap-3 rounded-2xl bg-white/[0.04] px-4 py-3 ring-1 ring-white/[0.06]"
    >
      <TypingDots label="Grading your case" />
      <p className="flex-1 text-sm leading-relaxed text-white/70">{step.label}…</p>
      <span className="text-[13px] tabular-nums text-white/35">{formatTime(seconds)}</span>
    </div>
  );
}

function ResultSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/40">{title}</h3>
      <div className="mt-2 text-justify text-[13px] leading-relaxed text-white/75 [hyphens:auto] sm:text-sm">{children}</div>
    </section>
  );
}

function Bullets({ items }: { items: string[] }) {
  return (
    <ul className="grid gap-2">
      {items.map((item, i) => (
        <li key={i} className="flex gap-3">
          <span aria-hidden className="mt-[0.55rem] h-1 w-1 shrink-0 rounded-full bg-accent" />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

/** The debrief. Everything the doctor was not allowed to see until now. */
export function ResultCard({ result, onClose }: { result: CaseResult; onClose: () => void }) {
  /* Phones get smaller score rings, so the row fits without crowding. */
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(max-width: 639px)");
    const update = () => setNarrow(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  const delta = result.after - result.before;
  const levelBefore = levelFromXp(result.before);
  const levelAfter = levelFromXp(result.after);
  const metrics = gradedMetrics(result);

  const deltaLabel =
    levelAfter > levelBefore
      ? "Level up"
      : levelAfter < levelBefore
        ? "Level down"
        : delta === 0
          ? "Held"
          : delta > 0
            ? "Experience gained"
            : "Experience lost";

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-black/85 backdrop-blur-sm sm:p-8"
      role="dialog"
      aria-modal="true"
      aria-labelledby="caseroom-result-title"
    >
      {/* A full-screen page on a phone (no outer margin, so nothing shows
          under the pinned button); a centred card from sm up. */}
      <div className="mx-auto min-h-full w-full max-w-3xl bg-ink-900 p-5 ring-white/[0.08] sm:min-h-0 sm:rounded-[22px] sm:p-10 sm:ring-1">
        <div className="flex flex-wrap items-center gap-2">
          <VerdictTag correct={result.correct} />
          <QualityTag quality={`${result.reasoning_quality} reasoning`} />
          <span
            className="ml-auto inline-flex items-center gap-1.5 text-[12px] tabular-nums text-white/35"
            title="Session time — never part of your score"
          >
            <Clock className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden />
            {formatTime(result.duration_sec)}
          </span>
        </div>

        <h2
          id="caseroom-result-title"
          className="mt-4 font-sans text-[1.1rem] font-bold leading-[1.25] text-white sm:mt-5 sm:text-[clamp(1.25rem,2.2vw,1.75rem)] sm:leading-[1.2]"
        >
          {result.headline}
        </h2>

        {/* The XP change, given its own block. It is the one number a doctor
            looks for first, and burying it in a row of tags would make them
            hunt for it. */}
        <div className="mt-5 rounded-[18px] bg-white/[0.03] p-4 ring-1 ring-white/[0.06] sm:mt-6 sm:p-5">
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <XpDelta delta={delta} className="font-sans text-lg font-bold sm:text-xl" />
            <span className="text-[13px] text-white/45 sm:text-sm">{deltaLabel}</span>
            <span className="ml-auto text-[12px] tabular-nums text-white/40 sm:text-[13px]">
              {result.before} → {result.after} XP
              {levelAfter !== levelBefore
                ? ` · ${levelName(levelBefore)} → ${levelName(levelAfter)}`
                : ""}
            </span>
          </div>

          <div className="relative mt-4 h-1.5 overflow-hidden rounded-full bg-white/[0.07]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-accent-deep via-accent to-accent-soft transition-[width] duration-1000 ease-out"
              style={{ width: `${result.after}%` }}
            />
          </div>

          {result.xp_reason ? (
            <p className="mt-3 text-justify text-[12.5px] leading-relaxed text-white/50 [hyphens:auto] sm:text-[13px]">{result.xp_reason}</p>
          ) : null}
        </div>

        {metrics.length > 0 || typeof result.overall === "number" ? (
          <div className="mt-6 sm:mt-8">
            <ScoreRow overall={result.overall} metrics={metrics} size={narrow ? 38 : 46} />
          </div>
        ) : null}

        <div className="mt-6 grid gap-5 sm:mt-8 sm:gap-6">
          <ResultSection title="Your diagnosis">{result.final_diagnosis}</ResultSection>
          <ResultSection title="Correct diagnosis">{result.correct_diagnosis}</ResultSection>
          <ResultSection title="Your reasoning">{result.final_reasoning}</ResultSection>

          {result.did_well?.length ? (
            <ResultSection title="What you did well">
              <Bullets items={result.did_well} />
            </ResultSection>
          ) : null}

          {result.gaps?.length ? (
            <ResultSection title="Gaps">
              <Bullets items={result.gaps} />
            </ResultSection>
          ) : null}

          {result.note ? (
            <ResultSection title="Attending's note">
              <p className="border-l-2 border-accent/40 pl-4 italic text-white/65">{result.note}</p>
            </ResultSection>
          ) : null}

          {/* Where the patient came from. Shown last and set small: it matters
              for trust, not for the debrief. */}
          {result.source ? (
            <p className="text-[12px] leading-relaxed text-white/30">Based on {result.source}</p>
          ) : null}
        </div>

        {/* Pinned to the bottom of the screen on a phone, so the way out is
            always in reach while the debrief scrolls. */}
        <div className="sticky bottom-0 -mx-5 -mb-5 mt-8 flex justify-end border-t border-white/[0.06] bg-ink-900 px-5 pb-[max(0.875rem,env(safe-area-inset-bottom))] pt-3 sm:static sm:mt-9 sm:mx-0 sm:mb-0 sm:rounded-none sm:border-0 sm:bg-transparent sm:p-0">
          <button
            type="button"
            onClick={onClose}
            className="w-full rounded-full bg-accent px-6 py-2.5 sm:w-auto sm:py-3 text-sm font-semibold text-white transition hover:bg-accent-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
          >
            Back to Caseroom
          </button>
        </div>
      </div>
    </div>
  );
}
