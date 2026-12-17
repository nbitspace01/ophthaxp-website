"use client";

import Link from "next/link";
import { useState } from "react";
import { BottomSheet } from "./BottomSheet";
import { optimizedImageUrl } from "@/lib/imageUrl";

/** What the popup shows: the public parts of a Legend's record only. */
export type LegendSummary = {
  slug: string;
  name: string;
  title?: string;
  qualification?: string;
  city?: string;
  imageUrl?: string;
  bio?: string;
  experienceYears?: number;
};

/**
 * A Legend's name that opens their key details in a popup first, rather than
 * leaving the page at once. The popup (the site's BottomSheet: a centred box
 * from sm up, a panel along the bottom on phones; closes on its × button, a
 * click on the backdrop, or Esc) ends with a link to the full Legend page,
 * which is unchanged. The name itself stays a link to that page.
 */
export function LegendPopupLink({
  legend,
  className,
  children,
}: {
  legend: LegendSummary;
  className?: string;
  /** The trigger's content, styled as the page's own name link. */
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const name = `Dr. ${legend.name.replace(/^Dr\.?\s+/i, "")}`;
  const href = `/legends/${legend.slug}`;
  const facts = [
    legend.qualification,
    legend.city,
    legend.experienceYears ? `${legend.experienceYears}+ years in practice` : undefined,
  ].filter(Boolean) as string[];

  return (
    <>
      {/* A real link to the Legend page, so it is still crawled and can be
          opened in a new tab (Ctrl/⌘-click, middle-click); a plain click
          opens the popup instead. */}
      <Link
        href={href}
        aria-haspopup="dialog"
        onClick={(e) => {
          if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
          e.preventDefault();
          setOpen(true);
        }}
        className={className}
      >
        {children}
      </Link>
      {open ? (
        <BottomSheet title="Meet the Legend" onClose={() => setOpen(false)} centered steady={false}>
          <div className="px-1 pb-2">
            <div className="flex items-center gap-4">
              {legend.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={optimizedImageUrl(legend.imageUrl, 240)}
                  alt={name}
                  className="h-20 w-20 shrink-0 rounded-2xl object-cover object-top ring-1 ring-white/10"
                />
              ) : null}
              <div className="min-w-0">
                <p className="text-[18px] font-bold leading-tight text-white">{name}</p>
                {legend.title ? (
                  <p className="mt-1 text-[13.5px] leading-snug text-white/65">{legend.title}</p>
                ) : null}
              </div>
            </div>
            {facts.length ? (
              <ul className="mt-4 flex flex-wrap gap-2">
                {facts.map((f) => (
                  <li
                    key={f}
                    className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-[12px] text-white/75"
                  >
                    {f}
                  </li>
                ))}
              </ul>
            ) : null}
            {legend.bio ? (
              <p className="mt-4 line-clamp-6 whitespace-pre-line text-[14px] leading-[1.6] text-white/70">
                {legend.bio}
              </p>
            ) : null}
            <Link
              href={href}
              className="mt-5 inline-flex w-full items-center justify-center gap-1.5 rounded-[10px] bg-accent px-5 py-3 text-[14px] font-semibold text-white transition hover:bg-accent-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-black sm:w-auto"
            >
              View full profile <span aria-hidden>↗</span>
            </Link>
          </div>
        </BottomSheet>
      ) : null}
    </>
  );
}
