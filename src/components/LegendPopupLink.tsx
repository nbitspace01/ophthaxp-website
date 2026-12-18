"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowUpRight, GraduationCap, MapPin } from "lucide-react";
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
  href: hrefOverride,
  mobileOnly = false,
  className,
  children,
}: {
  legend: LegendSummary;
  /** The full Legend page's address, when it carries more than the slug
      (the Legends listing keeps its `?specialty=` filter on it). */
  href?: string;
  /** Popup on phones only (below md); on a wider screen a click goes
      straight to the Legend page, as a normal link. */
  mobileOnly?: boolean;
  className?: string;
  /** The trigger's content, styled as the page's own name link. */
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const name = `Dr. ${legend.name.replace(/^Dr\.?\s+/i, "")}`;
  const href = hrefOverride ?? `/legends/${legend.slug}`;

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
          if (mobileOnly && window.matchMedia("(min-width: 768px)").matches) return;
          e.preventDefault();
          setOpen(true);
        }}
        className={className}
      >
        {children}
      </Link>
      {open ? (
        <BottomSheet
          title="Meet the Legend"
          titleFont="sans"
          onClose={() => setOpen(false)}
          centered
          steady={false}
        >
          {/* Brand font: Plus Jakarta Sans throughout — extra-bold for the
              name, the figure and the sheet's heading, as the homepage's
              section headings. Anton is kept for the hero alone. */}
          <div className="relative px-1 pb-2 font-sans">
            {/* A warm light behind the portrait, so the card reads as lit
                rather than as a flat box. */}
            <span
              aria-hidden
              className="pointer-events-none absolute -left-10 -top-14 h-56 w-56 rounded-full bg-[radial-gradient(closest-side,rgba(183,90,68,0.28),rgba(183,90,68,0))]"
            />

            <div className="relative flex items-center gap-4">
              <div className="relative shrink-0">
                {legend.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={optimizedImageUrl(legend.imageUrl, 320)}
                    alt={name}
                    className="h-[104px] w-[88px] rounded-[18px] object-cover object-top ring-1 ring-accent/40 shadow-[0_14px_36px_-10px_rgba(183,90,68,0.65)]"
                  />
                ) : (
                  <span
                    aria-hidden
                    className="flex h-[104px] w-[88px] items-center justify-center rounded-[18px] bg-[linear-gradient(160deg,#2A2A2A_0%,#000000_100%)] font-sans text-[40px] font-extrabold text-white/25 ring-1 ring-accent/40"
                  >
                    {legend.name.replace(/^Dr\.?\s+/i, "").charAt(0)}
                  </span>
                )}
              </div>

              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-accent-soft">
                  Legend of Medicine
                </p>
                <p className="mt-1.5 font-sans text-[clamp(20px,5.8vw,23px)] font-extrabold leading-[1.15] tracking-[-0.015em] text-white">
                  {name}
                </p>
                {legend.title ? (
                  <p className="mt-1.5 line-clamp-2 text-[13px] leading-snug text-white/60">
                    {legend.title}
                  </p>
                ) : null}
              </div>
            </div>

            {/* The figures: years as the one large number, then where they
                practise and what they hold. */}
            {legend.experienceYears || legend.city || legend.qualification ? (
              <div className="relative mt-5 grid grid-cols-[auto_1fr] gap-2.5">
                {legend.experienceYears ? (
                  <div className="row-span-2 flex flex-col justify-center rounded-2xl bg-accent/10 px-4 py-3 ring-1 ring-accent/25">
                    <span className="font-sans text-[34px] font-extrabold leading-none tracking-[-0.015em] text-white">
                      {legend.experienceYears}+
                    </span>
                    <span className="mt-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-white/55">
                      Years in
                      <br />
                      practice
                    </span>
                  </div>
                ) : null}
                {legend.city ? (
                  <div className={`flex items-center gap-2.5 rounded-2xl bg-white/[0.04] px-3.5 py-2.5 ring-1 ring-white/[0.08] ${legend.experienceYears ? "" : "col-span-2"}`}>
                    <MapPin className="h-4 w-4 shrink-0 text-accent-soft" aria-hidden />
                    <span className="min-w-0 truncate text-[13px] text-white/80">{legend.city}</span>
                  </div>
                ) : null}
                {legend.qualification ? (
                  <div className={`flex items-center gap-2.5 rounded-2xl bg-white/[0.04] px-3.5 py-2.5 ring-1 ring-white/[0.08] ${legend.experienceYears ? "" : "col-span-2"}`}>
                    <GraduationCap className="h-4 w-4 shrink-0 text-accent-soft" aria-hidden />
                    <span className="min-w-0 truncate text-[13px] text-white/80" title={legend.qualification}>
                      {legend.qualification}
                    </span>
                  </div>
                ) : null}
              </div>
            ) : null}

            {legend.bio ? (
              <div className="relative mt-5 border-l-2 border-accent/60 pl-4">
                <p className="line-clamp-6 whitespace-pre-line text-justify text-[14px] leading-[1.65] text-white/70 [hyphens:auto]">
                  {legend.bio}
                </p>
              </div>
            ) : null}

            <Link
              href={href}
              className="group/cta relative mt-6 flex w-full items-center justify-between rounded-full bg-accent py-1.5 pl-5 pr-1.5 text-[14px] font-semibold text-white shadow-[0_12px_30px_-10px_rgba(183,90,68,0.9)] transition hover:bg-accent-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-black"
            >
              View full profile
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/15 transition group-hover/cta:translate-x-0.5">
                <ArrowUpRight className="h-4 w-4" aria-hidden />
              </span>
            </Link>
          </div>
        </BottomSheet>
      ) : null}
    </>
  );
}
