"use client";

import { useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { BottomSheet } from "./BottomSheet";
import { SmartFitFill } from "./SmartFitImage";
import { StepBadge } from "./HowItWorks";

export type PathSheetStep = {
  n: number;
  label: string;
  title: string;
  description: string;
  src: string;
  position?: string;
};

/**
 * "Your Path into LoM" as a panel from the foot of the screen, phones only —
 * the same panel as Making of a Legend and Visualise your future.
 *
 * One step at a time: Previous / Next and "1 / 3" at the top (always in view),
 * the step's picture filling a 4:3 card exactly as on the desktop section's
 * cards, with the step's name and its animated numbered circle on it (swipe it to move between steps), then its title and
 * its text. Closing it leaves the reader where they were on the page.
 */
export function PathSheet({
  heading,
  steps,
  onClose,
}: {
  heading: string;
  steps: PathSheetStep[];
  onClose: () => void;
}) {
  const [i, setI] = useState(0);
  const touchX = useRef<number | null>(null);
  const step = steps[i];
  if (!step) return null;
  const go = (n: number) => setI((n + steps.length) % steps.length);

  return (
    <BottomSheet title={heading} subtitle={`${steps.length} steps from applying to your journey`} onClose={onClose}>
      <div className="px-2">
        {/* Previous / Next at the top, so they are in view as soon as the
            panel opens, whatever the screen height. */}
        {steps.length > 1 ? (
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => go(i - 1)}
              className="inline-flex items-center gap-1 rounded-[10px] bg-ink-700 px-3 py-2 text-[13px] font-medium text-white/85"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden /> Previous
            </button>
            <span className="text-[12px] tabular-nums text-white/40">
              {i + 1} / {steps.length}
            </span>
            <button
              type="button"
              onClick={() => go(i + 1)}
              className="inline-flex items-center gap-1 rounded-[10px] bg-accent px-3 py-2 text-[13px] font-semibold text-white"
            >
              Next <ChevronRight className="h-4 w-4" aria-hidden />
            </button>
          </div>
        ) : null}

        {/* The step's picture, drawn as the desktop section's card draws it: a
            4:3 card the picture fills, framed on the step's own focus point,
            with the same light dark wash. On a short phone the card is capped
            at about a third of the screen height so the text below stays in
            view. */}
        <div
          className="relative mt-[clamp(8px,1.6svh,12px)] aspect-[4/3] max-h-[34svh] w-full overflow-hidden rounded-[10px] border border-[#4A4A4A] bg-ink-850"
          onTouchStart={(e) => {
            touchX.current = e.touches[0]?.clientX ?? null;
          }}
          onTouchEnd={(e) => {
            const s = touchX.current;
            touchX.current = null;
            const end = e.changedTouches[0]?.clientX;
            if (s == null || end == null || Math.abs(end - s) < 40) return;
            go(end < s ? i + 1 : i - 1);
          }}
        >
          <SmartFitFill
            key={step.src}
            src={step.src}
            sizes="(max-width: 640px) 100vw, 420px"
            coverPosition={step.position ?? "center"}
            minCoverShown={0}
          />
          <div aria-hidden className="absolute inset-0 bg-black/25" />
          <div
            aria-hidden
            className="absolute inset-x-0 top-0 h-[30%] bg-[linear-gradient(to_bottom,rgba(0,0,0,0.8)_0%,rgba(0,0,0,0)_100%)]"
          />
          {/* Step name left, the animated numbered circle right — as on the
              section's cards. */}
          <div className="absolute inset-x-3 top-2.5 flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-white">{step.label}</span>
            <StepBadge key={`badge-${step.n}`} n={step.n} total={steps.length} />
          </div>
        </div>

        {/* Every step's words are laid in the same cell, only the current one
            shown, so the cell is always as tall as the longest step and the
            panel keeps one height from step to step. */}
        <div aria-live="polite" className="mt-[clamp(8px,1.8svh,14px)] grid">
          {steps.map((s, k) => (
            <div key={s.n} aria-hidden={k !== i} className={`[grid-area:1/1] ${k === i ? "" : "invisible"}`}>
              <h3 className="text-[clamp(16px,4.6vw,18px)] font-semibold leading-tight text-white">{s.title}</h3>
              <p className="mt-2 text-[clamp(13px,3.7vw,14.5px)] leading-relaxed text-white/65">{s.description}</p>
            </div>
          ))}
        </div>
      </div>
    </BottomSheet>
  );
}
