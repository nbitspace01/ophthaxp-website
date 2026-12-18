"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { useSheetDrag } from "./useSheetDrag";

/**
 * A panel that slides up over the page, phones only: the tool opens where the
 * visitor is and closes back to the same place (X, Esc, a tap outside, or
 * following a link on this page from inside it).
 *
 * Steady height: while it is open the panel never shrinks. When its content
 * changes (the next step, the calculator's outlook) it keeps the tallest
 * height it has had, so the panel and its buttons do not jump up and down.
 * `scrollKey`: when it changes, the content scrolls back to its top (a new
 * step starts from its beginning).
 *
 * Drag, like a profile sheet in an app: swipe up on it to open it to the full
 * screen, swipe down to bring it back to its own height, and swipe it down
 * from there to close it. The header always drags; the content drags only
 * from its top (otherwise it scrolls as usual), and a sideways swipe (the
 * steps' pictures) or a form field is left alone. (See useSheetDrag.)
 */
export function BottomSheet({
  title,
  subtitle,
  onClose,
  scrollKey,
  steady = true,
  centered = false,
  titleFont = "serif",
  children,
}: {
  /**
   * From sm up, a box in the middle of the screen instead of a panel along the
   * bottom (the same content and controls). Phones keep the bottom panel.
   */
  centered?: boolean;
  /** The heading's face: Playfair (default, as every other sheet) or Plus
      Jakarta Sans extra-bold, as the homepage's section headings. */
  titleFont?: "serif" | "sans";
  title: string;
  subtitle?: string;
  onClose: () => void;
  scrollKey?: string | number;
  /**
   * Hold the tallest height reached (default). Off: the panel is always the
   * height of what it shows now — for Visualise your future, whose screens
   * differ a lot in height and would otherwise leave an empty band below a
   * short one (the signup wall).
   */
  steady?: boolean;
  children: React.ReactNode;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  // Steady height: hold the content at the tallest height it has reached.
  // A new screen width resets it, as the words then wrap differently.
  useEffect(() => {
    const el = contentRef.current;
    if (!steady || !el || typeof ResizeObserver === "undefined") return;
    let tallest = 0;
    let width = el.offsetWidth;
    const ro = new ResizeObserver(() => {
      if (el.offsetWidth !== width) {
        width = el.offsetWidth;
        tallest = 0;
        el.style.minHeight = "";
      }
      const h = el.offsetHeight;
      if (h > tallest) {
        tallest = h;
        el.style.minHeight = `${h}px`;
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // A new step starts from its top.
  useEffect(() => {
    bodyRef.current?.scrollTo({ top: 0 });
  }, [scrollKey]);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  /** Opened to the full screen by a swipe up. */
  const expanded = useSheetDrag(panelRef, { onClose });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // A popup opened from inside this panel (an FAQ answer) closes on its
      // own Esc; the panel stays open under it.
      if (panelRef.current?.querySelector('[role="dialog"]')) return;
      closeRef.current();
    };
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panelRef.current?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, []);

  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      className={`fixed inset-0 z-[70] flex items-end bg-black/70 backdrop-blur-sm ${
        centered ? "sm:items-center sm:justify-center sm:p-6" : ""
      }`}
      onClick={onClose}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="sheet-title"
        tabIndex={-1}
        onClick={(e) => {
          e.stopPropagation();
          // A link to a section of this page (e.g. the calculator's own
          // button) would scroll the page behind the sheet: close it first.
          const a = (e.target as HTMLElement).closest("a");
          const href = a?.getAttribute("href") ?? "";
          if (href.startsWith("#") || href.startsWith("/#")) closeRef.current();
        }}
        className={`flex max-h-[92svh] w-full touch-pan-y flex-col overflow-hidden bg-ink-900 ring-1 ring-white/10 focus:outline-none ${
          expanded ? "rounded-none" : "rounded-t-[22px]"
        } ${centered ? "sm:max-w-[440px] sm:rounded-[22px] sm:shadow-[0_30px_80px_rgba(0,0,0,0.7)]" : ""}`}
      >
        <div
          className={`relative shrink-0 cursor-grab border-b border-white/10 px-5 pb-[clamp(10px,2svh,16px)] ${
            expanded ? "pt-[max(10px,env(safe-area-inset-top))]" : "pt-2.5"
          }`}
        >
          <span aria-hidden className="mx-auto mb-[clamp(6px,1.4svh,12px)] block h-1 w-10 rounded-full bg-white/25" />
          <h2
            id="sheet-title"
            className={`pr-10 leading-tight text-white ${
              titleFont === "sans"
                ? "font-sans text-[clamp(17px,4.8vw,19px)] font-extrabold tracking-[-0.015em]"
                : "font-serif text-[clamp(19px,5.4vw,22px)]"
            }`}
          >
            {title}
          </h2>
          {subtitle ? <p className="mt-0.5 text-[clamp(12.5px,3.6vw,14px)] text-white/55">{subtitle}</p> : null}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="absolute right-3 top-4 rounded-full p-2 text-white/60 transition hover:bg-white/5 hover:text-white"
          >
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>
        <div ref={bodyRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
          <div ref={contentRef}>{children}</div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
