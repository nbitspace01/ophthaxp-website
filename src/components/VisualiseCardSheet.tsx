"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { ArrowRight } from "lucide-react";
import { BottomSheet } from "./BottomSheet";
import { PracticeGrowthCalculator, clearVufSaved, hasVufDraft } from "./PracticeGrowthCalculator";
import { VufSteps } from "./VufSteps";

/**
 * Visualise your future on a programme page, phones only: a compact card that
 * opens the calculator in a popup from the foot of the screen — inputs, then
 * the outlook on its own screen — so the page is not a screen and a half of
 * form. The same calculator, with the same programme context, as the inline
 * one shown from sm up.
 */
export function VisualiseCardSheet({
  title,
  courseName,
  courseSlug,
  defaultSpecialty,
}: {
  /** "Your Future in Glaucoma, Visualised". */
  title: string;
  courseName: string;
  courseSlug: string;
  defaultSpecialty?: string;
}) {
  const [open, setOpen] = useState(false);

  // Back from the signup wall with answers waiting: reopen the panel.
  useEffect(() => {
    if (!window.matchMedia("(max-width: 639px)").matches) return;
    if (hasVufDraft(window.location.pathname)) setOpen(true);
  }, []);

  return (
    <>
      {/* One compact row, like a tool in an app: the lit orb, what it is,
          and the arrow that opens it. */}
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className="relative flex w-full items-center gap-3 overflow-hidden rounded-2xl bg-gradient-to-r from-[#1a1311] to-ink-900 px-3.5 py-3 text-left ring-1 ring-accent/25 transition active:scale-[0.99]"
      >
        <span
          aria-hidden
          className="pointer-events-none absolute -left-8 -top-10 h-32 w-32 rounded-full bg-[radial-gradient(closest-side,rgba(78,170,210,0.18),rgba(78,170,210,0))]"
        />
        <span className="relative grid h-11 w-11 shrink-0 place-items-center rounded-full bg-black/40 ring-1 ring-white/10">
          <span aria-hidden className="how-orb-halo absolute inset-1 rounded-full bg-spark/40 blur-[8px]" />
          <Image
            src="/visualize-orb-48.webp"
            alt=""
            width={150}
            height={150}
            unoptimized
            aria-hidden
            className="how-orb-core relative h-7 w-7 object-contain"
          />
        </span>
        <span className="relative min-w-0 flex-1">
          <span className="block truncate whitespace-nowrap text-[9.5px] font-semibold uppercase tracking-[0.12em] text-accent-soft">Visualise your future</span>
          <span className="mt-0.5 block text-[14px] font-bold leading-snug text-white">{title}</span>
          <span className="mt-0.5 block text-[11.5px] leading-snug text-white/50">Your reach and impact, for your pincode</span>
        </span>
        <span className="relative grid h-9 w-9 shrink-0 place-items-center rounded-full bg-accent text-white">
          <ArrowRight className="h-4 w-4" aria-hidden />
          <span className="sr-only">Open</span>
        </span>
      </button>

      {open ? (
        <BottomSheet
          title="Visualise your future"
          subtitle={courseName}
          steady={false}
          onClose={() => {
            clearVufSaved(window.location.pathname);
            setOpen(false);
          }}
        >
          <PracticeGrowthCalculator
            stepFlow
            inputsIntro={(progress) => <VufSteps progress={progress} />}
            courseName={courseName}
            courseSlug={courseSlug}
            defaultSpecialty={defaultSpecialty}
          />
        </BottomSheet>
      ) : null}
    </>
  );
}
