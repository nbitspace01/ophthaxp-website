"use client";

import { useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { LegendArt, type LegendArtKind } from "./LegendArt";
import { BottomSheet } from "./BottomSheet";

export type JourneyCard = { title: string; subtitle: string; body: string };
type Card = JourneyCard & { art: LegendArtKind };

/** The drawing on each card, by position; a card beyond the fifth reuses them. */
const ARTS: LegendArtKind[] = ["access", "months", "live", "practice", "clinic"];

/** The admin's cards with their drawing attached. */
export function withArt(cards: JourneyCard[]): Card[] {
  return cards.map((card, i) => ({ ...card, art: ARTS[i % ARTS.length] }));
}

/** "Your Clinic,|Your Patients," → "Your Clinic, Your Patients," */
function oneLine(title: string): string {
  return title.split("|").map((l) => l.trim()).join(" ");
}

/**
 * "Making of a Legend" as a panel over the current screen, phones only.
 *
 * One card at a time, in a compact card: Previous / Next and "1 / 5" at the
 * top (always in view), the card's drawing in a short band, then the title,
 * its line and the text.
 * Swiping the drawing left or right moves between cards too. Closing it
 * leaves the reader exactly where they were on the page.
 *
 * Opened from the hero's "Making of a Legend" link and from the lines of the
 * section itself, so both show the same thing.
 */
export function JourneySheet({
  heading,
  cards,
  start = 0,
  onClose,
}: {
  heading: string;
  cards: Card[];
  start?: number;
  onClose: () => void;
}) {
  const [i, setI] = useState(start);
  const touchX = useRef<number | null>(null);
  const card = cards[i];
  if (!card) return null;
  const go = (n: number) => setI((n + cards.length) % cards.length);

  return (
    <BottomSheet
      title={heading}
      subtitle={`${cards.length} steps to becoming a Legend`}
      onClose={onClose}
    >
      <div className="px-2">
        {/* Previous / Next at the top, so they are in view as soon as the
            popup opens, whatever the screen height. */}
        {cards.length > 1 ? (
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => go(i - 1)}
              className="inline-flex items-center gap-1 rounded-[10px] bg-ink-700 px-3 py-2 text-[13px] font-medium text-white/85"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden /> Previous
            </button>
            <span className="text-[12px] tabular-nums text-white/40">
              {i + 1} / {cards.length}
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

        {/* The drawing, in a band sized from the screen height (about a sixth of
            it), so on a short phone the title and text below still show. */}
        <div
          className="mt-[clamp(8px,1.6svh,12px)] overflow-hidden rounded-xl border border-white/10 bg-ink-900"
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
          <LegendArt key={i} kind={card.art} index={i} className="mx-auto block h-[clamp(76px,16svh,150px)] w-full" />
        </div>

        {/* Every step's words are laid in the same cell, only the current one
            shown, so the cell is always as tall as the longest step and the
            panel keeps one height from step to step. */}
        <div aria-live="polite" className="mt-[clamp(8px,1.8svh,14px)] grid">
          {cards.map((c, k) => (
            <div key={k} aria-hidden={k !== i} className={`[grid-area:1/1] ${k === i ? "" : "invisible"}`}>
              <h3 className="text-[clamp(16px,4.6vw,18px)] font-semibold leading-tight text-white">{oneLine(c.title)}</h3>
              <p className="mt-0.5 text-[clamp(15px,4.3vw,17px)] font-semibold leading-tight text-accent">{c.subtitle}</p>
              <p className="mt-2 text-[clamp(13px,3.7vw,14.5px)] leading-relaxed text-white/65">{c.body}</p>
            </div>
          ))}
        </div>

      </div>
    </BottomSheet>
  );
}
