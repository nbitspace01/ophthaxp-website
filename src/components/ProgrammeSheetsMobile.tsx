"use client";

import { useState, type ReactNode } from "react";
import { Award, ChevronRight, Route } from "lucide-react";
import { BottomSheet } from "./BottomSheet";
import { PathSheet, type PathSheetStep } from "./PathSheet";

/**
 * A programme page on a phone: Your Path into the Programme and the
 * Certificate as two small buttons side by side, each opening its section in
 * a panel from the foot of the screen — the same pattern as the homepage
 * (the hero's Your Path popup, and Growth tools' Certificate button). The
 * full sections are shown from sm up.
 */
export function ProgrammeSheetsMobile({
  pathHeading,
  pathSteps,
  pathNote,
  certificateTitle,
  certificateSubtitle,
  certificate,
}: {
  pathHeading: string;
  pathSteps: PathSheetStep[];
  /** A short line under the buttons (the Dialogue fee note). */
  pathNote?: string;
  certificateTitle: string;
  certificateSubtitle?: string;
  /** The Recognition card, drawn by the page with this programme's details. */
  certificate: ReactNode;
}) {
  const [open, setOpen] = useState<"path" | "certificate" | null>(null);

  const items = [
    { key: "path" as const, label: "Your Path", caption: `${pathSteps.length} steps to join`, Icon: Route },
    { key: "certificate" as const, label: "Certificate", caption: "View yours", Icon: Award },
  ];

  return (
    <>
      <div className="grid grid-cols-2 gap-[clamp(8px,2.6vw,12px)]">
        {items.map(({ key, label, caption, Icon }) => (
          <button
            key={key}
            type="button"
            aria-haspopup="dialog"
            onClick={() => setOpen(key)}
            className="flex items-center gap-1.5 rounded-xl bg-ink-900 px-[clamp(9px,3vw,14px)] min-[360px]:gap-2 py-[clamp(9px,2.8vw,11px)] text-left ring-1 ring-white/10 transition active:scale-[0.99]"
          >
            <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent/15 min-[360px]:h-8 min-[360px]:w-8">
              <Icon className="h-3.5 w-3.5 text-accent-soft min-[360px]:h-4 min-[360px]:w-4" aria-hidden />
            </span>
            <span className="min-w-0">
              <span className="block whitespace-nowrap text-[clamp(12.5px,3.6vw,14px)] font-semibold leading-tight text-white">{label}</span>
              <span className="mt-0.5 block text-[clamp(10.5px,3vw,11.5px)] leading-tight text-white/45">{caption}</span>
            </span>
            <ChevronRight className="ml-auto hidden h-4 w-4 shrink-0 text-white/40 min-[360px]:block" aria-hidden />
          </button>
        ))}
      </div>
      {pathNote ? (
        <p className="mt-3 text-[11.5px] leading-relaxed text-white/45">{pathNote}</p>
      ) : null}

      {open === "path" ? (
        <PathSheet heading={pathHeading} steps={pathSteps} onClose={() => setOpen(null)} />
      ) : null}
      {open === "certificate" ? (
        <BottomSheet title={certificateTitle} subtitle={certificateSubtitle} onClose={() => setOpen(null)}>
          <div className="px-2">{certificate}</div>
        </BottomSheet>
      ) : null}
    </>
  );
}
