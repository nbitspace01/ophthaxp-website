"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

/**
 * A panel that slides up over the page, phones only: the tool opens where the
 * visitor is and closes back to the same place (X, Esc, a tap outside, or
 * following a link on this page from inside it).
 */
export function BottomSheet({
  title,
  subtitle,
  onClose,
  children,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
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
        className="flex max-h-[92svh] w-full flex-col overflow-hidden rounded-t-[22px] bg-ink-900 ring-1 ring-white/10 focus:outline-none"
      >
        <div className="relative shrink-0 border-b border-white/10 px-5 pb-[clamp(10px,2svh,16px)] pt-2.5">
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
        <div className="overflow-y-auto overscroll-contain px-3 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">{children}</div>
      </div>
    </div>,
    document.body,
  );
}
