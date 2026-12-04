"use client";

import { useState } from "react";
import { JourneySheet, withArt, type JourneyCard } from "./JourneyMobile";
import { PathSheet, type PathSheetStep } from "./PathSheet";

export type HeroQuickLink = {
  label: string;
  href: string;
  /** Opens this in a panel over the hero instead of scrolling to it. */
  opens?: "journey" | "path";
};

/**
 * The phone hero's row of next things to read ("Making of a Legend ›",
 * "Your Path into LoM ›").
 *
 * "Making of a Legend" and "Your Path into LoM" each open in a panel over the
 * hero, the same way Visualise your future does, so the visitor reads them
 * without leaving the first screen; closing the panel leaves them where they
 * were. Any other link still goes to its section of the page.
 */
export function HeroQuickLinks({
  links,
  journey,
  path,
}: {
  links: HeroQuickLink[];
  journey?: { heading: string; cards: JourneyCard[] };
  path?: { heading: string; steps: PathSheetStep[] };
}) {
  const [open, setOpen] = useState<"journey" | "path" | null>(null);
  if (!links.length) return null;
  const cards = journey ? withArt(journey.cards) : [];

  const cls = (i: number) =>
    `flex items-center justify-center gap-1 px-1 py-3 text-[clamp(11.5px,3.35vw,13.5px)] text-white/80 transition hover:text-white ${
      i > 0 ? "border-l border-white/10" : ""
    }`;
  const inner = (label: string) => (
    <>
      <span className="truncate">{label}</span>
      <span aria-hidden className="text-accent-soft">›</span>
    </>
  );

  return (
    <>
      <nav
        aria-label="On this page"
        className="animate-fadeUp mt-[clamp(1.25rem,7vw,1.75rem)] grid border-y border-white/10 [animation-delay:820ms] sm:hidden"
        style={{ gridTemplateColumns: `repeat(${links.length}, minmax(0, 1fr))` }}
      >
        {links.map((link, i) =>
          (link.opens === "journey" && cards.length) || (link.opens === "path" && path?.steps.length) ? (
            <button
              key={link.href}
              type="button"
              aria-haspopup="dialog"
              onClick={() => setOpen(link.opens ?? null)}
              className={cls(i)}
            >
              {inner(link.label)}
            </button>
          ) : (
            <a key={link.href} href={link.href} className={cls(i)}>
              {inner(link.label)}
            </a>
          ),
        )}
      </nav>

      {open === "journey" && journey ? (
        <JourneySheet heading={journey.heading} cards={cards} onClose={() => setOpen(null)} />
      ) : null}
      {open === "path" && path ? (
        <PathSheet heading={path.heading} steps={path.steps} onClose={() => setOpen(null)} />
      ) : null}
    </>
  );
}
