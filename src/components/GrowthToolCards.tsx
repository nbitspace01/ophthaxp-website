"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { HEADER_TOOL_LINKS } from "./HeaderTools";

/** "Visualise your future — size your practice" → name and what it does. */
export function splitToolLabel(label: string): { name: string; about: string } {
  const [name, ...rest] = label.split(" — ");
  const about = rest.join(" — ");
  return { name, about: about ? about.charAt(0).toUpperCase() + about.slice(1) : "" };
}

/**
 * The three Growth tools (Visualise your future, Caseroom, LoMa) as large,
 * clean cards: each tool's logo, its name, and one line on what it does, so
 * the visitor sees at once what each is for. Stacked on a phone, three across
 * from md up.
 *
 * Same destinations as the header's tool buttons (HEADER_TOOL_LINKS), so a
 * tool is still listed in one place only. `onOpen` takes over a tool's click
 * (the phone opens Visualise your future in a sheet over the page); a tool
 * marked coming soon is shown, not linked, as before.
 */
export function GrowthToolCards({
  onOpen,
}: {
  onOpen?: Partial<Record<string, () => void>>;
}) {
  return (
    <ul className="grid grid-cols-1 gap-[clamp(10px,3vw,14px)] md:grid-cols-3 md:gap-5">
      {HEADER_TOOL_LINKS.map((tool) => {
        const t = splitToolLabel(tool.label);
        const body = (
          <>
            {/* A faint warm light in the corner, so the cards read as lit
                surfaces rather than flat boxes. */}
            <span
              aria-hidden
              className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full bg-[radial-gradient(closest-side,rgba(183,90,68,0.18),rgba(183,90,68,0))]"
            />
            <span className="relative flex items-center gap-[clamp(12px,3.6vw,16px)] md:flex-col md:items-start md:gap-5">
              {/* The tool's logo, on its own tile. The tool icons are drawn
                  at 20px; scaled up here to suit the larger card. */}
              <span className="inline-flex h-[clamp(46px,13vw,54px)] w-[clamp(46px,13vw,54px)] shrink-0 items-center justify-center rounded-[14px] bg-white/[0.05] text-white ring-1 ring-white/10 md:h-14 md:w-14 [&>span]:scale-[1.45] [&>svg]:h-7 [&>svg]:w-7">
                <tool.icon className="h-7 w-7" />
              </span>
              <span className="min-w-0">
                <span className="block font-serif text-[clamp(17px,5vw,20px)] leading-tight text-white md:text-[22px]">
                  {t.name}
                </span>
                {t.about ? (
                  <span className="mt-1 block text-[clamp(12.5px,3.6vw,14px)] leading-snug text-white/60 md:mt-2 md:text-[15px]">
                    {t.about}
                  </span>
                ) : null}
              </span>
            </span>
            <span className="relative mt-[clamp(12px,3.6vw,16px)] flex items-center md:mt-auto md:pt-6">
              {tool.comingSoon ? (
                <span className="inline-block whitespace-nowrap rounded-full bg-accent/15 px-2.5 py-1 text-[12px] font-semibold text-accent-soft">
                  Coming soon
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-[clamp(13px,3.6vw,14px)] font-semibold text-accent-soft">
                  Open <ArrowRight className="h-4 w-4" aria-hidden />
                </span>
              )}
            </span>
          </>
        );
        const cls =
          "relative flex h-full w-full flex-col overflow-hidden rounded-2xl bg-ink-900 p-[clamp(16px,4.6vw,22px)] text-left ring-1 ring-white/10 md:min-h-[240px] md:p-7";
        const open = onOpen?.[tool.key];
        return (
          <li key={tool.key}>
            {tool.comingSoon ? (
              <div aria-disabled className={`${cls} opacity-75`}>
                {body}
              </div>
            ) : open ? (
              <button
                type="button"
                aria-haspopup="dialog"
                onClick={open}
                className={`${cls} transition active:scale-[0.99]`}
              >
                {body}
              </button>
            ) : (
              <Link
                href={tool.href}
                className={`${cls} transition hover:ring-white/20 active:scale-[0.99]`}
              >
                {body}
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}
