"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowRight, Award, ChevronRight, HelpCircle, X } from "lucide-react";
import { HEADER_TOOL_LINKS } from "./HeaderTools";
import { PracticeGrowthCalculator } from "./PracticeGrowthCalculator";
import { CertificateCard } from "./CertificateCard";
import { FaqBody } from "./FaqSection";
import type { SupportContact } from "./FaqGrid";
import { COMING_SOON, type HomepageContent } from "@/lib/homepageContent";

/** The tool (HEADER_TOOL_LINKS key) that is the Visualise your future calculator. */
const CALCULATOR_TOOL = "horizon";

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
  certificate,
  faq,
}: {
  certificateLabel: string;
  faqLabel: string;
  /** The Recognition section's words and the visitor's name for the
      certificate, for the Certificate popup. Without it the link scrolls to
      the section instead. */
  certificate?: { content: HomepageContent["certificates"]; recipientName: string };
  /** The FAQ section's heading, questions and support contact, for the FAQs
      popup. Without it the link scrolls to the section instead. */
  faq?: { content: HomepageContent["faq"]; support?: SupportContact };
}) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const [extra, setExtra] = useState<"certificate" | "faq" | null>(null);
  const [main, ...others] = HEADER_TOOL_LINKS;
  if (!main) return null;
  const lead = split(main.label);

  return (
    <section id="growth-tools" aria-labelledby="growth-tools-title" className="scroll-mt-20 px-5 pb-[clamp(2rem,9vw,3rem)] pt-4 sm:hidden">
      <h2 id="growth-tools-title" className="text-center font-serif text-[clamp(21px,6.4vw,26px)] leading-tight text-white">
        Growth tools
      </h2>

      {/* The lead tool, as a card that says what it gives. Visualise your
          future opens over this screen as a sheet (same calculator as the page
          section), so the visitor never leaves where they are. */}
      {(() => {
        const inner = (
          <>
            {/* Faint warm light at both sides of the card: bottom-right under
                the arc, and top-left behind the orb, so the card is lit evenly
                rather than from one side. */}
            <span
              aria-hidden
              className="pointer-events-none absolute -bottom-10 -right-10 h-48 w-56 rounded-full bg-[radial-gradient(closest-side,rgba(183,90,68,0.22),rgba(183,90,68,0))]"
            />
            <span
              aria-hidden
              className="pointer-events-none absolute -left-14 -top-14 h-48 w-56 rounded-full bg-[radial-gradient(closest-side,rgba(183,90,68,0.2),rgba(183,90,68,0))]"
            />
            {/* The illustration's horizon: a bright, thin, glowing arc from the
                card's top-right corner down to its bottom edge. It lives in the
                right-hand 27% of the card and is the upper-left quarter of an
                oval twice that strip's width and twice the card's height, so it
                always meets the top-right corner and the bottom edge, and on
                every phone width it stays clear of the text on the left. */}
            <span aria-hidden className="pointer-events-none absolute inset-y-0 right-0 w-[27%]">
              <span className="absolute left-0 top-0 h-[200%] w-[200%] rounded-[50%] border-2 border-[#f3a07e] shadow-[0_0_6px_rgba(243,160,126,0.9),0_0_16px_rgba(230,120,88,0.75),0_0_30px_rgba(200,96,70,0.45),inset_0_0_12px_rgba(230,120,88,0.35)]" />
            </span>
            <span className="relative flex items-center gap-[clamp(8px,2.6vw,12px)]">
              <main.icon className="h-5 w-5" />
              <span className="whitespace-nowrap font-serif text-[clamp(16px,4.9vw,19px)] leading-tight text-white">{lead.name}</span>
            </span>
            {lead.about ? (
              <span className="relative mt-1.5 block text-[clamp(12.5px,3.6vw,14px)] text-white/60">{lead.about}</span>
            ) : null}
            <span className="relative mt-[clamp(10px,3.4vw,16px)] inline-flex items-center gap-1.5 text-[clamp(12.5px,3.6vw,14px)] font-semibold text-accent-soft">
              Open <ArrowRight className="h-4 w-4" aria-hidden />
            </span>
          </>
        );
        const cls =
          "relative mt-[clamp(14px,4.6vw,24px)] block w-full overflow-hidden rounded-2xl bg-ink-900 p-[clamp(14px,4.4vw,20px)] text-left ring-1 ring-white/10 transition active:scale-[0.99]";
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
          {/* What the tool does and what to do next, before the first field:
              three steps, the last one being the outlook itself. */}
          <PracticeGrowthCalculator
            stepFlow
            inputsIntro={
          <ol aria-label="How it works" className="mb-1 grid grid-cols-3 gap-1.5">
            {["Pick specialisation", "Set location", "Generate outlook"].map((text, i) => (
              <li
                key={text}
                className={`flex flex-col gap-1 rounded-xl px-2.5 py-2 ring-1 ${
                  i === 2 ? "bg-accent/15 ring-accent/30" : "bg-white/[0.04] ring-white/10"
                }`}
              >
                <span
                  className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-[10.5px] font-bold tabular-nums ${
                    i === 2 ? "bg-accent text-white" : "bg-white/10 text-white/80"
                  }`}
                >
                  {i + 1}
                </span>
                <span className="text-[clamp(10.5px,3vw,12px)] font-medium leading-snug text-white/80">{text}</span>
              </li>
            ))}
          </ol>
            }
          />
        </BottomSheet>
      ) : null}

      {/* The other tools, side by side. */}
      {others.length ? (
        <ul className="mt-[clamp(8px,2.6vw,12px)] grid grid-cols-2 gap-[clamp(8px,2.6vw,12px)]">
          {others.map((tool) => {
            const t = split(tool.label);
            const body = (
              <>
                {/* Same three rows in both cards, so their text lines up:
                    name, what it does, then "Open" or "Coming soon" at the
                    foot of the card. */}
                <span className="flex items-center gap-1.5">
                  {/* Every tool icon in a 20px box: LoMa's animated mark is
                      32px on its own and pushed its card out of line. */}
                  <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center text-white/80 [&>span]:!h-5 [&>span]:!w-5">
                    <tool.icon className="h-4 w-4" />
                  </span>
                  <span className="whitespace-nowrap text-[clamp(13px,3.7vw,14.5px)] font-semibold text-white">{t.name}</span>
                </span>
                {t.about ? <span className="mt-1.5 block text-[clamp(11px,3.1vw,12.5px)] leading-snug text-white/50">{t.about}</span> : null}
                <span className="mt-auto flex items-center pt-2.5">
                  {tool.comingSoon ? (
                    <span className="inline-block whitespace-nowrap rounded-full bg-accent/15 px-2 py-0.5 text-[clamp(9.5px,2.6vw,10.5px)] font-semibold text-accent-soft">
                      Coming soon
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[clamp(11.5px,3.2vw,13px)] font-semibold text-accent-soft">
                      Open <ChevronRight className="h-3.5 w-3.5" aria-hidden />
                    </span>
                  )}
                </span>
              </>
            );
            return (
              <li key={tool.key}>
                {tool.comingSoon ? (
                  <div aria-disabled className="flex h-full flex-col rounded-2xl bg-ink-900 p-[clamp(12px,3.6vw,16px)] opacity-75 ring-1 ring-white/10">
                    {body}
                  </div>
                ) : (
                  <Link href={tool.href} className="flex h-full flex-col rounded-2xl bg-ink-900 p-[clamp(12px,3.6vw,16px)] ring-1 ring-white/10 transition active:scale-[0.99]">
                    {body}
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      ) : null}

      {/* Certificate and FAQs: two small buttons, each opening its section in
          a panel from the foot of the screen (the same panel as the tools),
          scrolling inside it, so the visitor stays here. */}
      <div className="mt-[clamp(10px,3.2vw,14px)] grid grid-cols-2 gap-[clamp(8px,2.6vw,12px)]">
        {[
          { key: "certificate" as const, label: certificateLabel, Icon: Award, href: "#certificates", ready: Boolean(certificate) },
          { key: "faq" as const, label: faqLabel, Icon: HelpCircle, href: "#faq", ready: Boolean(faq) },
        ].map(({ key, label, Icon, href, ready }) => {
          const cls =
            "flex items-center gap-2 rounded-xl bg-ink-900 px-[clamp(10px,3.4vw,14px)] py-[clamp(9px,2.8vw,11px)] text-left ring-1 ring-white/10 transition active:scale-[0.99]";
          const body = (
            <>
              <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent/15">
                <Icon className="h-3.5 w-3.5 text-accent-soft" aria-hidden />
              </span>
              <span className="whitespace-nowrap text-[clamp(12.5px,3.6vw,14px)] font-semibold text-white">{label}</span>
              <ChevronRight className="ml-auto h-4 w-4 shrink-0 text-white/40" aria-hidden />
            </>
          );
          return ready ? (
            <button key={key} type="button" aria-haspopup="dialog" onClick={() => setExtra(key)} className={cls}>
              {body}
            </button>
          ) : (
            <a key={key} href={href} className={cls}>
              {body}
            </a>
          );
        })}
      </div>

      {extra === "certificate" && certificate ? (
        <BottomSheet title={certificateLabel} subtitle={certificate.content.eyebrow} onClose={() => setExtra(null)}>
          <div className="px-2">
            {/* The Recognition section, as a card: its words on the cream panel,
                the certificate under them. */}
            <div className="overflow-hidden rounded-2xl bg-[#DED0BB] px-[clamp(16px,5vw,22px)] pb-[clamp(24px,7vw,32px)] pt-[clamp(16px,5vw,22px)]">
              <h3 className="text-[clamp(24px,7vw,30px)] font-bold leading-tight tracking-tight text-[#1A1410]">
                {certificate.content.titleLead}{" "}
                <em className="font-normal" style={{ fontFamily: "var(--font-playfair), serif", fontStyle: "italic" }}>
                  {certificate.content.titleHighlight}
                </em>
              </h3>
              <p className="mt-2 text-[clamp(13px,3.8vw,15px)] leading-[1.7] text-[#4A3F35]">{certificate.content.text}</p>
              <div className="mt-6 flex justify-center pr-2">
                <CertificateCard recipientName={certificate.recipientName} compact />
              </div>
            </div>
            <Link
              href="/programmes"
              className="mt-4 flex w-full items-center justify-center rounded-[10px] bg-accent px-6 py-3 text-[clamp(13.5px,3.8vw,15px)] font-semibold text-white transition hover:bg-accent-deep"
            >
              {certificate.content.ctaLabel}
            </Link>
          </div>
        </BottomSheet>
      ) : null}

      {extra === "faq" && faq ? (
        <BottomSheet title={faq.content.heading} subtitle={faq.content.subtitle} onClose={() => setExtra(null)}>
          <div className="px-2">
            {faq.content.items.length === 0 ? (
              <p className="rounded-2xl bg-white/[0.04] px-5 py-6 text-center text-[15px] text-white/60 ring-1 ring-white/[0.06]">
                {COMING_SOON}
              </p>
            ) : (
              <FaqBody items={faq.content.items} support={faq.support} inSheet />
            )}
          </div>
        </BottomSheet>
      ) : null}
    </section>
  );
}
