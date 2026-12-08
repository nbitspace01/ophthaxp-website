"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, CalendarDays, Clock, IndianRupee, Users } from "lucide-react";
import { BottomSheet } from "@/components/BottomSheet";
import { optimizedImageUrl } from "@/lib/imageUrl";
import type { Program } from "@/types";

/** "Jan 2027" from what the admin entered; null when nothing was. */
function launchLabel(p: Program): string | null {
  if (p.launchMonth && p.launchYear) return `${p.launchMonth} ${p.launchYear}`;
  if (p.launchMonth) return p.launchMonth;
  if (p.startDate && p.startDateSet !== false) {
    const d = new Date(p.startDate);
    if (!Number.isNaN(d.getTime())) return d.toLocaleDateString("en-IN", { month: "short", year: "numeric" });
  }
  return null;
}

function durationLabel(p: Program): string | null {
  if (p.durationMonths) return `${p.durationMonths} ${p.durationMonths === 1 ? "Month" : "Months"}`;
  if (p.durationWeeks) return `${p.durationWeeks} ${p.durationWeeks === 1 ? "Week" : "Weeks"}`;
  return null;
}

const COMING_SOON = "Coming soon";

/**
 * "Explore the Programme" on a Legend's page.
 *
 * Still the same link to the programme page — on a computer, or if anything
 * stops the popup, it goes there exactly as before. On a phone it opens the
 * programme in a popup over this page instead, so the visitor reads it without
 * leaving the Legend they were on: picture, name, what it is, the key facts,
 * and the two ways on — begin the application, or open the full programme.
 */
export function ProgrammePeekLink({
  program,
  href,
  legendName,
  image,
  className,
  children,
}: {
  program: Program;
  /** The programme page, as the link has always gone to. */
  href: string;
  legendName: string;
  /** The picture the Legend page's programme card shows. */
  image?: string;
  className?: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const name = program.name.replace(/\s*\|\s*/g, " ").trim();
  const summary = program.tagline || program.description;
  const price = program.priceInr
    ? `₹${new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(program.priceInr)}`
    : null;
  const facts = [
    { icon: Clock, label: "Duration", value: durationLabel(program) ?? COMING_SOON },
    { icon: Users, label: "Cohort", value: program.cohortSize ? `${program.cohortSize} doctors` : COMING_SOON },
    { icon: CalendarDays, label: "Starting", value: launchLabel(program) ?? COMING_SOON },
    { icon: IndianRupee, label: "Fee", value: price ?? "Announced soon" },
  ];
  const highlights = (program.highlights ?? []).filter(Boolean).slice(0, 4);
  const picture = image || program.cardImage || program.heroImage;

  return (
    <>
      <Link
        href={href}
        className={className}
        onClick={(e) => {
          // Phones only; a modified click (new tab) is left alone.
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
          if (!window.matchMedia("(max-width: 639px)").matches) return;
          e.preventDefault();
          setOpen(true);
        }}
      >
        {children}
      </Link>

      {open ? (
        <BottomSheet title={name} subtitle={`with ${legendName}`} steady={false} onClose={() => setOpen(false)}>
          <div className="space-y-4 pb-1">
            {picture ? (
              <div className="relative aspect-[16/10] overflow-hidden rounded-2xl bg-ink-800">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={optimizedImageUrl(picture, 800)}
                  alt={name}
                  className="h-full w-full object-cover object-top"
                />
                <span aria-hidden className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-ink-900 to-transparent" />
                {program.isNew ? (
                  <span className="absolute right-3 top-3 rounded-full bg-white px-2.5 py-1 text-[11px] font-bold text-black">
                    NEW
                  </span>
                ) : null}
              </div>
            ) : null}

            {summary ? (
              <p className="text-justify text-[13.5px] leading-[1.6] text-white/70 [text-align-last:left]">{summary}</p>
            ) : null}

            <dl className="grid grid-cols-2 gap-2">
              {facts.map(({ icon: Icon, label, value }) => (
                <div key={label} className="rounded-xl bg-white/[0.04] p-3 ring-1 ring-white/10">
                  <dt className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-white/45">
                    <Icon className="h-3.5 w-3.5 text-accent-soft" aria-hidden />
                    {label}
                  </dt>
                  <dd className="mt-1 text-[13.5px] font-semibold leading-snug text-white">{value}</dd>
                </div>
              ))}
            </dl>

            {highlights.length > 0 ? (
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-accent">What it covers</p>
                <ul className="mt-2 space-y-1.5">
                  {highlights.map((h) => (
                    <li key={h} className="flex gap-2 text-[13px] leading-snug text-white/75">
                      <span aria-hidden className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                      {h}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            <div className="flex flex-col gap-2 pt-1">
              <Link
                href={`/apply/${program.slug}`}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-[12px] bg-accent px-5 text-[14px] font-semibold text-white transition hover:bg-accent-deep"
              >
                Begin your application <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
              <Link
                href={href}
                className="inline-flex h-11 items-center justify-center rounded-[12px] border border-white/15 bg-white/[0.03] px-5 text-[14px] font-semibold text-white transition hover:border-white/30"
              >
                View full programme
              </Link>
            </div>
          </div>
        </BottomSheet>
      ) : null}
    </>
  );
}
