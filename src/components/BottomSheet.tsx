"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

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
 * steps' pictures) or a form field is left alone.
 */
const SHEET_EASE = "cubic-bezier(.22,.61,.36,1)";
export function BottomSheet({
  title,
  subtitle,
  onClose,
  scrollKey,
  children,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  scrollKey?: string | number;
  children: React.ReactNode;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  /** Opened to the full screen by a swipe up. */
  const [expanded, setExpanded] = useState(false);
  const expandedRef = useRef(false);

  // Steady height: hold the content at the tallest height it has reached.
  // A new screen width resets it, as the words then wrap differently.
  useEffect(() => {
    const el = contentRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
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

  // Swipe up to the full screen, down back to the sheet's height, and down
  // again to close.
  useEffect(() => {
    const panel = panelRef.current;
    const body = bodyRef.current;
    if (!panel || !body) return;

    let mode: "idle" | "pending" | "drag" | "skip" = "idle";
    let fromHeader = false;
    let startX = 0, startY = 0, startH = 0, lastY = 0, lastT = 0, vel = 0;
    /** The sheet's own height, to come back to from the full screen. */
    let naturalH = 0;

    const fullH = () => window.visualViewport?.height ?? window.innerHeight;
    const setH = (h: number, animate: boolean) => {
      panel.style.transition = animate ? `height 340ms ${SHEET_EASE}, border-radius 340ms ${SHEET_EASE}` : "none";
      panel.style.maxHeight = "none";
      panel.style.height = `${h}px`;
    };
    /** Back to sizing itself once it has settled at its own height. */
    const release = () => {
      if (expandedRef.current) return;
      panel.style.height = "";
      panel.style.maxHeight = "";
      panel.style.transition = "";
    };
    const settle = (h: number, then?: () => void) => {
      setH(h, true);
      window.setTimeout(() => (then ? then() : undefined), 350);
    };
    const expand = () => {
      expandedRef.current = true;
      setExpanded(true);
      settle(fullH());
    };
    const collapse = () => {
      expandedRef.current = false;
      setExpanded(false);
      settle(naturalH, release);
    };

    const onStart = (e: TouchEvent) => {
      const target = e.target as HTMLElement;
      if (e.touches.length !== 1 || target.closest("input, select, textarea, [contenteditable]")) {
        mode = "skip";
        return;
      }
      const t = e.touches[0];
      startX = t.clientX;
      startY = lastY = t.clientY;
      lastT = e.timeStamp;
      vel = 0;
      fromHeader = !body.contains(target);
      startH = panel.getBoundingClientRect().height;
      if (!expandedRef.current && !panel.style.height) naturalH = startH;
      mode = "pending";
    };

    const onMove = (e: TouchEvent) => {
      if (mode === "idle" || mode === "skip") return;
      const t = e.touches[0];
      if (mode === "pending") {
        const dx = t.clientX - startX;
        const dy = t.clientY - startY;
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        if (Math.abs(dx) > Math.abs(dy)) {
          mode = "skip";
          return;
        }
        const atTop = body.scrollTop <= 0;
        // The header always drags. The content: up opens the sheet to the
        // full screen (once it is full, up scrolls); down drags only from
        // the top of the content, so scrolling back up is never caught.
        const take = fromHeader || (dy < 0 ? !expandedRef.current && atTop : atTop);
        if (!take) {
          mode = "skip";
          return;
        }
        mode = "drag";
        startY = lastY = t.clientY;
        lastT = e.timeStamp;
      }
      e.preventDefault();
      const dt = Math.max(1, e.timeStamp - lastT);
      vel = (t.clientY - lastY) / dt;
      lastY = t.clientY;
      lastT = e.timeStamp;
      const h = startH - (t.clientY - startY);
      setH(Math.max(60, Math.min(fullH(), h)), false);
    };

    const onEnd = () => {
      if (mode !== "drag") {
        mode = "idle";
        return;
      }
      mode = "idle";
      const h = panel.getBoundingClientRect().height;
      const max = fullH();
      const nat = naturalH || startH;
      if (expandedRef.current) {
        // From the full screen: a swipe down brings it back to its height.
        if (vel > 0.35 || h < max - 90) collapse();
        else settle(max);
      } else if (vel < -0.35 || h > nat + 60) {
        expand();
      } else if (vel > 0.5 || h < nat - 110) {
        // Swiped down from its own height: closes, as the X does.
        settle(0, () => closeRef.current());
      } else {
        settle(nat, release);
      }
    };

    // While open at the full screen, it keeps to the screen as it turns.
    const onResize = () => {
      if (expandedRef.current) setH(fullH(), false);
    };

    panel.addEventListener("touchstart", onStart, { passive: true });
    panel.addEventListener("touchmove", onMove, { passive: false });
    panel.addEventListener("touchend", onEnd);
    panel.addEventListener("touchcancel", onEnd);
    window.addEventListener("resize", onResize);
    return () => {
      panel.removeEventListener("touchstart", onStart);
      panel.removeEventListener("touchmove", onMove);
      panel.removeEventListener("touchend", onEnd);
      panel.removeEventListener("touchcancel", onEnd);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  // A new step starts from its top.
  useEffect(() => {
    bodyRef.current?.scrollTo({ top: 0 });
  }, [scrollKey]);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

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
    <div className="fixed inset-0 z-[70] flex items-end bg-black/70 backdrop-blur-sm" onClick={onClose}>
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
        }`}
      >
        <div
          className={`relative shrink-0 cursor-grab border-b border-white/10 px-5 pb-[clamp(10px,2svh,16px)] ${
            expanded ? "pt-[max(10px,env(safe-area-inset-top))]" : "pt-2.5"
          }`}
        >
          <span aria-hidden className="mx-auto mb-[clamp(6px,1.4svh,12px)] block h-1 w-10 rounded-full bg-white/25" />
          <h2 id="sheet-title" className="pr-10 font-serif text-[clamp(19px,5.4vw,22px)] leading-tight text-white">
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
