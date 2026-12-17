"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Award, ChevronRight, HelpCircle } from "lucide-react";
import { HEADER_TOOL_LINKS } from "./HeaderTools";
import { PracticeGrowthCalculator, clearVufSaved, hasVufDraft } from "./PracticeGrowthCalculator";
import { VufSteps } from "./VufSteps";
import { GrowthToolCards, splitToolLabel } from "./GrowthToolCards";
import { CertificateCard } from "./CertificateCard";
import { FaqBody } from "./FaqSection";
import type { SupportContact } from "./FaqGrid";
import { COMING_SOON, type HomepageContent } from "@/lib/homepageContent";

/** The tool (HEADER_TOOL_LINKS key) that is the Visualise your future calculator. */
const CALCULATOR_TOOL = "horizon";

export { BottomSheet } from "./BottomSheet";
import { BottomSheet } from "./BottomSheet";

/**
 * "Growth tools" — the homepage's tools as one compact block, phones only.
 *
 * On a phone the tools are otherwise found only by scrolling past the long
 * sections or opening the menu. Here, right after the programmes, all three
 * are large cards (GrowthToolCards) that say what each does. Same destinations
 * as the header's tool buttons
 * (HEADER_TOOL_LINKS), so a tool is listed in one place only; Visualise your
 * future opens its section on this same page, so the visitor stays here.
 *
 * Under them, quick links to the recognition and the FAQs, further down.
 */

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
  certificate?: {
    content: HomepageContent["certificates"];
    recipientName: string;
    /** Signed in: their own name is already on it, so no "Preview Your Name". */
    signedIn?: boolean;
  };
  /** The FAQ section's heading, questions and support contact, for the FAQs
      popup. Without it the link scrolls to the section instead. */
  faq?: { content: HomepageContent["faq"]; support?: SupportContact };
}) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const [extra, setExtra] = useState<"certificate" | "faq" | null>(null);

  // Back from logging in or signing up at Visualise your future's wall: the
  // answers they had typed are waiting, so open the panel they were in rather
  // than leave them on the homepage looking for it. Phones only — from sm up
  // the calculator is on the page itself.
  useEffect(() => {
    if (!window.matchMedia("(max-width: 639px)").matches) return;
    if (hasVufDraft(window.location.pathname)) setSheetOpen(true);
  }, []);
  const [main] = HEADER_TOOL_LINKS;
  if (!main) return null;
  const lead = splitToolLabel(main.label);

  return (
    <section id="growth-tools" aria-labelledby="growth-tools-title" className="scroll-mt-20 px-5 pb-[clamp(2rem,9vw,3rem)] pt-4 sm:hidden">
      <h2 id="growth-tools-title" className="text-center font-serif text-[clamp(21px,6.4vw,26px)] leading-tight text-white">
        Growth tools
      </h2>

      {/* The three tools as large cards: logo, name and what each does.
          Visualise your future opens over this screen as a sheet (same
          calculator as the page section), so the visitor never leaves where
          they are; the others go where the header's buttons go. */}
      <div className="mt-[clamp(14px,4.6vw,24px)]">
        <GrowthToolCards onOpen={{ [CALCULATOR_TOOL]: () => setSheetOpen(true) }} />
      </div>

      {sheetOpen ? (
        <BottomSheet
          title={lead.name}
          subtitle={lead.about}
          steady={false}
          onClose={() => {
            // Closed by the reader: what was in it goes, it opens fresh next time.
            clearVufSaved(window.location.pathname);
            setSheetOpen(false);
          }}
        >
          {/* What the tool does and what to do next, before the first field:
              three steps, the last one being the outlook itself. */}
          <PracticeGrowthCalculator stepFlow inputsIntro={(progress) => <VufSteps progress={progress} />} />
        </BottomSheet>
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
              <h3 className="text-[clamp(22px,6.6vw,26px)] font-bold leading-tight tracking-tight text-[#1A1410]">
                {certificate.content.titleLead}{" "}
                <em className="font-normal" style={{ fontFamily: "var(--font-playfair), serif", fontStyle: "italic" }}>
                  {certificate.content.titleHighlight}
                </em>
              </h3>
              <p className="mt-2 text-[clamp(12.5px,3.6vw,14px)] leading-[1.65] text-[#4A3F35]">{certificate.content.text}</p>
              <div className="mt-5 flex justify-center pr-1.5">
                <CertificateCard recipientName={certificate.recipientName} compact />
              </div>
            </div>
            <Link
              href="/programmes"
              className="mt-4 flex w-full items-center justify-center rounded-[10px] bg-accent px-6 py-3 text-[clamp(13.5px,3.8vw,15px)] font-semibold text-white transition hover:bg-accent-deep"
            >
              {certificate.content.ctaLabel}
            </Link>
            {certificate.signedIn ? null : (
              <Link
                href={`/login?next=${encodeURIComponent("/#growth-tools")}`}
                className="mt-2.5 flex w-full items-center justify-center rounded-[10px] border border-white/20 px-6 py-3 text-[clamp(13.5px,3.8vw,15px)] font-semibold text-white transition hover:bg-white/5"
              >
                Login to See Your Name
              </Link>
            )}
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
