"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowRight, ChevronRight, X } from "lucide-react";
import { HEADER_TOOL_LINKS } from "./HeaderTools";
import { PracticeGrowthCalculator } from "./PracticeGrowthCalculator";

/** The tool (HEADER_TOOL_LINKS key) that is the Visualise your future calculator. */
const CALCULATOR_TOOL = "horizon";

/**
 * A panel that slides up over the page, phones only: the tool opens where the
 * visitor is and closes back to the same place (X, Esc, a tap outside, or
 * following a link on this page from inside it).
 */
function BottomSheet({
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
      if (e.key === "Escape") closeRef.current();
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
        <div className="relative shrink-0 border-b border-white/10 px-5 pb-4 pt-3">
          <span aria-hidden className="mx-auto mb-3 block h-1 w-10 rounded-full bg-white/25" />
          <h2 id="sheet-title" className="pr-10 font-serif text-[22px] leading-tight text-white">
            {title}
          </h2>
          {subtitle ? <p className="mt-1 text-sm text-white/55">{subtitle}</p> : null}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="absolute right-3 top-4 rounded-full p-2 text-white/60 transition hover:bg-white/5 hover:text-white"
          >
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>
        <div className="overflow-y-auto overscroll-contain px-3 pb-6 pt-3">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

/**
 * "Growth tools" — the homepage's tools as one compact block, phones only.
 *
 * On a phone the tools are otherwise found only by scrolling past the long
 * sections or opening the menu. Here, right after the programmes, the main one
 * (Visualise your future) is a card that says what it does, and the others sit
 * in a row beneath it. Same destinations as the header's tool buttons
 * (HEADER_TOOL_LINKS), so a tool is listed in one place only; Visualise your
 * future opens its section on this same page, so the visitor stays here.
 *
 * Under them, quick links to the recognition and the FAQs, further down.
 */

/** "Visualise your future — size your practice" → name and what it does. */
function split(label: string): { name: string; about: string } {
  const [name, ...rest] = label.split(" — ");
  const about = rest.join(" — ");
  return { name, about: about ? about.charAt(0).toUpperCase() + about.slice(1) : "" };
}

export function MobileGrowthTools({
  certificateLabel,
  faqLabel,
}: {
  certificateLabel: string;
  faqLabel: string;
}) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const [main, ...others] = HEADER_TOOL_LINKS;
  if (!main) return null;
  const lead = split(main.label);

  return (
    <section aria-labelledby="growth-tools-title" className="px-5 pb-12 pt-4 sm:hidden">
      <h2 id="growth-tools-title" className="text-center font-serif text-[26px] leading-tight text-white">
        Growth tools
      </h2>

      {/* The lead tool, as a card that says what it gives. Visualise your
          future opens over this screen as a sheet (same calculator as the page
          section), so the visitor never leaves where they are. */}
      {(() => {
        const inner = (
          <>
            {/* The illustration's horizon: a bright, thin arc rising from the
                bottom middle of the card to its top-right corner, glowing, and
                fading out towards its lower end, over a faint warm light on the
                right. The arc is the upper-left edge of a circle centred near
                the card's bottom-right corner. */}
            <span
              aria-hidden
              className="pointer-events-none absolute -bottom-10 -right-10 h-48 w-56 rounded-full bg-[radial-gradient(closest-side,rgba(183,90,68,0.22),rgba(183,90,68,0))]"
            />
            <span
              aria-hidden
              className="pointer-events-none absolute -right-[130px] top-0 h-[270px] w-[270px] rounded-full border-2 border-[#f3a07e] shadow-[0_0_6px_rgba(243,160,126,0.9),0_0_16px_rgba(230,120,88,0.75),0_0_36px_rgba(200,96,70,0.5),inset_0_0_12px_rgba(230,120,88,0.35)] [mask-image:linear-gradient(to_bottom,black_0%,black_30%,transparent_52%)]"
            />
            <span className="relative flex items-center gap-3">
              <main.icon className="h-5 w-5" />
              <span className="max-w-[58%] font-serif text-[19px] leading-tight text-white">{lead.name}</span>
            </span>
            {lead.about ? <span className="relative mt-2 block text-sm text-white/60">{lead.about}</span> : null}
            <span className="relative mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-accent-soft">
              Open <ArrowRight className="h-4 w-4" aria-hidden />
            </span>
          </>
        );
        const cls =
          "relative mt-6 block w-full overflow-hidden rounded-2xl bg-ink-900 p-5 text-left ring-1 ring-white/10 transition active:scale-[0.99]";
        return main.key === CALCULATOR_TOOL ? (
          <button type="button" onClick={() => setSheetOpen(true)} className={cls} aria-haspopup="dialog">
            {inner}
          </button>
        ) : (
          <Link href={main.href} className={cls}>
            {inner}
          </Link>
        );
      })()}

      {sheetOpen ? (
        <BottomSheet title={lead.name} subtitle={lead.about} onClose={() => setSheetOpen(false)}>
          <PracticeGrowthCalculator />
        </BottomSheet>
      ) : null}

      {/* The other tools, side by side. */}
      {others.length ? (
        <ul className="mt-3 grid grid-cols-2 gap-3">
          {others.map((tool) => {
            const t = split(tool.label);
            const body = (
              <>
                {/* Name and arrow always on one line; "Coming soon" on its own
                    line under the name, so it never squeezes a narrow card. */}
                <span className="flex items-center gap-1.5">
                  <tool.icon className="h-4 w-4 shrink-0 text-white/80" />
                  <span className="text-[14px] font-semibold text-white">{t.name}</span>
                  {tool.comingSoon ? null : (
                    <ChevronRight className="ml-auto h-4 w-4 shrink-0 text-white/50" aria-hidden />
                  )}
                </span>
                {tool.comingSoon ? (
                  <span className="mt-1.5 inline-block whitespace-nowrap rounded-full bg-accent/15 px-2 py-0.5 text-[10px] font-semibold text-accent-soft">
                    Coming soon
                  </span>
                ) : null}
                {t.about ? <span className="mt-1.5 block text-xs leading-snug text-white/50">{t.about}</span> : null}
              </>
            );
            return (
              <li key={tool.key}>
                {tool.comingSoon ? (
                  <div aria-disabled className="h-full rounded-2xl bg-ink-900 p-4 opacity-75 ring-1 ring-white/10">
                    {body}
                  </div>
                ) : (
                  <Link href={tool.href} className="block h-full rounded-2xl bg-ink-900 p-4 ring-1 ring-white/10 transition active:scale-[0.99]">
                    {body}
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      ) : null}

      {/* Further down the page. */}
      <p className="mt-6 flex items-center justify-center gap-3 text-sm text-white/55">
        <a href="#certificates" className="underline-offset-4 hover:text-white hover:underline">
          {certificateLabel}
        </a>
        <span aria-hidden>·</span>
        <a href="#faq" className="underline-offset-4 hover:text-white hover:underline">
          {faqLabel}
        </a>
      </p>
    </section>
  );
}
