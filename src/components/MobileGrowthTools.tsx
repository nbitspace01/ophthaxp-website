"use client";

import Link from "next/link";
import { ArrowRight, ChevronRight } from "lucide-react";
import { HEADER_TOOL_LINKS } from "./HeaderTools";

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
  const [main, ...others] = HEADER_TOOL_LINKS;
  if (!main) return null;
  const lead = split(main.label);

  return (
    <section aria-labelledby="growth-tools-title" className="px-5 pb-12 pt-4 sm:hidden">
      <h2 id="growth-tools-title" className="text-center font-serif text-[26px] leading-tight text-white">
        Growth tools
      </h2>

      {/* The lead tool, as a card that says what it gives. */}
      <Link
        href={main.href}
        className="relative mt-6 block overflow-hidden rounded-2xl bg-ink-900 p-5 ring-1 ring-white/10 transition active:scale-[0.99]"
      >
        <span
          aria-hidden
          className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full border border-accent/40 shadow-[0_0_40px_rgba(183,90,68,0.35)]"
        />
        <span className="relative flex items-center gap-3">
          <main.icon className="h-5 w-5" />
          <span className="font-serif text-[20px] text-white">{lead.name}</span>
        </span>
        {lead.about ? <span className="relative mt-2 block text-sm text-white/60">{lead.about}</span> : null}
        <span className="relative mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-accent-soft">
          Open <ArrowRight className="h-4 w-4" aria-hidden />
        </span>
      </Link>

      {/* The other tools, side by side. */}
      {others.length ? (
        <ul className="mt-3 grid grid-cols-2 gap-3">
          {others.map((tool) => {
            const t = split(tool.label);
            const body = (
              <>
                <span className="flex items-center gap-2">
                  <tool.icon className="h-4 w-4 text-white/80" />
                  <span className="text-[15px] font-semibold text-white">{t.name}</span>
                  {tool.comingSoon ? (
                    <span className="ml-auto rounded-full bg-accent/15 px-2 py-0.5 text-[10px] font-semibold text-accent-soft">
                      Coming soon
                    </span>
                  ) : (
                    <ChevronRight className="ml-auto h-4 w-4 text-white/50" aria-hidden />
                  )}
                </span>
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
