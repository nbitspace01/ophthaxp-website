"use client";

import { useEffect, useRef } from "react";

/**
 * One scroll wheel, like a phone's date/time picker: the list scrolls and
 * snaps a row at a time, and the row in the middle band is the choice. Tapping
 * a row scrolls it to the middle. Arrow keys move it too.
 *
 * `role="listbox"`: the bottom popup leaves a swipe on it alone, so scrolling
 * the wheel never drags the popup closed.
 */

const ROW = 40;
const VISIBLE = 5; // rows on show by default; the middle one is chosen

export function WheelColumn({
  items,
  index,
  onChange,
  label,
  className = "",
  rows = VISIBLE,
}: {
  items: string[];
  index: number;
  onChange: (index: number) => void;
  /** Read out by screen readers ("Day", "Hour", …). */
  label: string;
  className?: string;
  /** Rows on show (odd); fewer makes a shorter wheel, e.g. 3 in a small popup. */
  rows?: number;
}) {
  const PAD = ((rows - 1) / 2) * ROW;
  const ref = useRef<HTMLDivElement>(null);
  const settle = useRef<number | undefined>(undefined);
  const current = useRef(index);
  current.current = index;

  // Opens on the chosen row, without animating.
  useEffect(() => {
    ref.current?.scrollTo({ top: index * ROW });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Kept on the chosen row if it is changed from outside (e.g. a list that shrank).
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (Math.round(el.scrollTop / ROW) !== index) el.scrollTo({ top: index * ROW, behavior: "smooth" });
  }, [index]);

  const onScroll = () => {
    window.clearTimeout(settle.current);
    settle.current = window.setTimeout(() => {
      const el = ref.current;
      if (!el) return;
      const i = Math.max(0, Math.min(items.length - 1, Math.round(el.scrollTop / ROW)));
      if (i !== current.current) onChange(i);
    }, 90);
  };

  const pick = (i: number) => {
    ref.current?.scrollTo({ top: i * ROW, behavior: "smooth" });
    if (i !== current.current) onChange(i);
  };

  return (
    <div
      ref={ref}
      role="listbox"
      aria-label={label}
      tabIndex={0}
      aria-activedescendant={`${label}-opt-${index}`}
      onScroll={onScroll}
      onKeyDown={(e) => {
        if (e.key === "ArrowDown") {
          e.preventDefault();
          pick(Math.min(items.length - 1, index + 1));
        } else if (e.key === "ArrowUp") {
          e.preventDefault();
          pick(Math.max(0, index - 1));
        }
      }}
      className={`no-scrollbar relative snap-y snap-mandatory overflow-y-scroll overscroll-contain outline-none [mask-image:linear-gradient(to_bottom,transparent,#000_30%,#000_70%,transparent)] ${className}`}
      style={{ height: ROW * rows, paddingTop: PAD, paddingBottom: PAD }}
    >
      {items.map((text, i) => {
        const away = Math.abs(i - index);
        return (
          <div
            key={`${text}-${i}`}
            id={`${label}-opt-${i}`}
            role="option"
            aria-selected={i === index}
            onClick={() => pick(i)}
            className={`flex snap-center cursor-pointer items-center justify-center whitespace-nowrap px-1 transition-[color,font-size] duration-150 ${
              away === 0
                ? "text-[17px] font-semibold text-white"
                : away === 1
                  ? "text-[15px] text-white/55"
                  : "text-[14px] text-white/30"
            }`}
            style={{ height: ROW }}
          >
            {text}
          </div>
        );
      })}
    </div>
  );
}

/**
 * Wheels side by side, with the shared band that marks the chosen row.
 * `columns` sets each wheel's share of the width (CSS grid template).
 */
export function WheelGroup({ children, columns }: { children: React.ReactNode; columns: string }) {
  return (
    <div className="relative">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-1/2 h-10 -translate-y-1/2 rounded-xl bg-white/[0.07] ring-1 ring-white/10"
      />
      <div className="relative grid gap-1" style={{ gridTemplateColumns: columns }}>
        {children}
      </div>
    </div>
  );
}
