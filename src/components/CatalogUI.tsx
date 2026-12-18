"use client";

import Image from "next/image";
import { optimizedImageUrl } from "@/lib/imageUrl";
import Link from "next/link";
import { LegendPopupLink, type LegendSummary } from "./LegendPopupLink";
import { ArrowRight, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * The shared furniture for the two index pages — /programs and /doctors.
 *
 * Everything here is built from the landing page's vocabulary rather than a
 * new one, so arriving from the home rail feels like staying in the same room:
 * Anton for the page title with one word in terracotta, the section container
 * and rhythm of every home section, the specialty tabs from the programs rail
 * (cyan when chosen), and the rail's own portrait card — 306×482, flat ink
 * ground, bottom scrim, serif name over a hairline.
 */

/* ─────────────────────────── masthead ─────────────────────────── */

export interface CatalogStat {
  value: string | number;
  label: string;
}

/**
 * Page masthead, built like the hero rather than like a document heading:
 * Anton, uppercase, one word carrying the terracotta, centred over the
 * terracotta wash the hero and FAQ already sit on.
 */
export function CatalogHero({
  titleLead,
  titleAccent,
  subtitle,
  stats = [],
}: {
  titleLead: string;
  titleAccent: string;
  subtitle: string;
  stats?: CatalogStat[];
}) {
  return (
    <section className="relative isolate overflow-hidden bg-black">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 -top-32 h-[440px] bg-radial-fade"
      />

      <div className="relative mx-auto max-w-[1440px] px-5 pb-6 pt-8 text-center sm:px-10 sm:pb-12 sm:pt-16 lg:px-[120px]">
        <h1 className="animate-fadeUp font-display text-[clamp(1.9rem,9vw,2.5rem)] uppercase leading-[0.98] tracking-[-0.01em] text-white sm:text-[clamp(2.25rem,5vw,4rem)]">
          {titleLead} <span className="text-accent">{titleAccent}</span>
        </h1>

        <p className="animate-fadeUp mx-auto mt-3 max-w-[46rem] text-[13px] leading-relaxed text-white/50 [animation-delay:120ms] sm:mt-5 sm:text-[15px] sm:text-white/45">
          {subtitle}
        </p>

        {stats.length > 0 && (
          <dl className="animate-fadeUp mt-5 flex flex-wrap items-center justify-center gap-x-8 gap-y-4 [animation-delay:200ms] sm:mt-9 sm:gap-x-16">
            {stats.map((s) => (
              <div key={s.label} className="flex flex-col items-center gap-1.5">
                <dd className="font-display text-[22px] leading-none text-white sm:text-[28px]">
                  {s.value}
                </dd>
                <dt className="text-[10px] uppercase tracking-[0.16em] text-white/35 sm:text-[11px] sm:tracking-[0.18em]">
                  {s.label}
                </dt>
              </div>
            ))}
          </dl>
        )}
      </div>
    </section>
  );
}

/* ─────────────────────────── filters ─────────────────────────── */

/**
 * One filter tab, exactly the programs rail's: flat ink when idle, cyan
 * outline when chosen. Cyan is this site's "you picked this" colour and is
 * used for nothing else, so a filtered list is legible at a glance.
 */
export function FilterChip({
  selected,
  onClick,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={selected}
      onClick={onClick}
      className={cn(
        "inline-flex shrink-0 items-center whitespace-nowrap rounded-[10px] border px-3 py-2 text-[13px] leading-none transition sm:px-5 sm:py-3 sm:text-[15px]",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-spark/50",
        selected
          ? "border-spark bg-transparent font-medium text-spark"
          : "border-transparent bg-ink-800 text-white/70 sm:hover:bg-ink-700 sm:hover:text-white",
      )}
    >
      {children}
    </button>
  );
}

/** Search field on the same ink ground as the tabs beside it. */
export function SearchField({
  id,
  value,
  onChange,
  placeholder,
  label,
  className,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  label: string;
  className?: string;
}) {
  return (
    <div className={cn("relative", className)}>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <Search
        aria-hidden
        className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-white/35"
      />
      <input
        id={id}
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="h-[42px] w-full rounded-[10px] border border-transparent bg-ink-800 pl-11 pr-10 text-[14px] text-white sm:h-[46px] sm:text-[15px] placeholder-white/35 transition hover:bg-ink-700 focus:border-accent focus:bg-ink-800 focus:outline-none"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label="Clear search"
          className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-white/40 transition hover:bg-white/10 hover:text-white"
        >
          <X className="h-3.5 w-3.5" aria-hidden />
        </button>
      )}
    </div>
  );
}

/** The count line, and the way back out of a filtered list. */
export function ResultCount({
  shown,
  total,
  noun,
  onReset,
  filtered,
}: {
  shown: number;
  total: number;
  noun: string;
  onReset: () => void;
  filtered: boolean;
}) {
  return (
    <div className="flex items-center gap-4 text-[13px] text-white/40">
      <span>
        <span className="font-semibold text-white">{shown}</span>
        {filtered ? ` of ${total}` : ""} {noun}
      </span>
      {filtered && (
        <button
          type="button"
          onClick={onReset}
          className="inline-flex items-center gap-1.5 text-[13px] text-white/50 underline-offset-4 transition hover:text-accent-soft hover:underline"
        >
          <X className="h-3 w-3" aria-hidden />
          Clear
        </button>
      )}
    </div>
  );
}

/* ─────────────────────────── card ─────────────────────────── */

export interface CatalogCardProps {
  href: string;
  imageUrl?: string | null;
  imageAlt: string;
  title: string;
  /** The credit under the hairline — "with Dr …", or a mentor's own title. */
  credit?: string | null;
  /** Dot-separated facts under the credit. */
  meta?: (string | null | undefined)[];
  isNew?: boolean;
  /** Top-right pill — a launch month, years of experience, anything short. */
  tag?: string | null;
  cta: string;
  /** Programs carry arbitrary CMS image hosts, so they opt out of next/image. */
  rawImage?: boolean;
  priority?: boolean;
  /** Set on a Legend's card: on a phone a plain click opens their details
      in the LegendPopupLink popup (which links on to `href`); on a wider
      screen it goes straight to `href`. The card looks the same either way. */
  legend?: LegendSummary;
}

/**
 * One catalogue card — the home rail's card, standing still in a grid.
 *
 * The rail already solved this: one portrait, everything printed over the foot
 * of it, nothing stacked underneath. Keeping that means a reader who taps
 * "Explore Programmes" on the home page lands among the same objects they were
 * just scrolling, and the grid stays flush because the card's height is the
 * portrait's, not the text's.
 */
export function CatalogCard({
  href,
  imageUrl,
  imageAlt,
  title,
  credit,
  meta = [],
  isNew,
  tag,
  cta,
  rawImage = false,
  priority = false,
  legend,
}: CatalogCardProps) {
  const metaLine = meta.filter(Boolean).join(" · ");

  const cardClass =
    "group relative aspect-[2/3] overflow-hidden rounded-xl border border-white/15 bg-ink-850 transition duration-300 sm:aspect-[306/482] sm:hover:-translate-y-1 sm:hover:border-accent/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-black";

  const inner = (
    <>
      {imageUrl ? (
        rawImage ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={optimizedImageUrl(imageUrl, 828)}
            alt={imageAlt}
            loading={priority ? "eager" : "lazy"}
            className="absolute inset-0 h-full w-full object-cover object-top transition duration-500 sm:group-hover:scale-[1.04]"
          />
        ) : (
          <Image
            src={imageUrl}
            alt={imageAlt}
            fill
            priority={priority}
            sizes="(max-width: 640px) 48vw, (max-width: 1024px) 45vw, (max-width: 1280px) 30vw, 23vw"
            className="object-cover object-top transition duration-500 sm:group-hover:scale-[1.04]"
          />
        )
      ) : (
        /* No portrait: the initial, cut large and nearly out of sight, so the
           gap reads as a designed panel rather than a broken image. */
        <div
          aria-hidden
          className="absolute inset-0 flex items-center justify-center bg-[linear-gradient(160deg,#2A2A2A_0%,#000000_100%)]"
        >
          <span className="font-display text-[5rem] leading-none text-white/[0.06] sm:text-[8rem]">
            {title.trim().charAt(0).toUpperCase()}
          </span>
        </div>
      )}

      {/* Bottom-up scrim, so the title holds over any portrait. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 h-1/4 bg-[linear-gradient(to_top,rgba(0,0,0,0.9)_0%,rgba(0,0,0,0.55)_50%,rgba(0,0,0,0)_100%)] sm:h-3/5 sm:bg-[linear-gradient(to_top,rgba(0,0,0,0.95)_0%,rgba(0,0,0,0.72)_38%,rgba(0,0,0,0)_100%)]"
      />

      {isNew && (
        <span className="absolute left-2 top-2 z-10 rounded-full bg-white px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-black sm:left-3 sm:top-3 sm:px-2.5 sm:py-1 sm:text-[10px]">
          New
        </span>
      )}
      {tag && (
        <span className="absolute right-2 top-2 z-10 rounded-full bg-black/55 px-2 py-0.5 text-[10px] font-medium text-white/85 backdrop-blur-md sm:right-3 sm:top-3 sm:px-3 sm:py-1 sm:text-[11px]">
          {tag}
        </span>
      )}

      {/* Phones: only the name, at the very foot of the photo — the face is
          left clear and the whole card is the link. From sm up: the name, the
          credit, the meta line and the call to action, as designed. */}
      <div className="absolute inset-x-0 bottom-0 px-2.5 pb-2.5 text-center sm:px-5 sm:pb-6 sm:pt-12">
        <p className="font-sans text-[clamp(12.5px,3.7vw,14.5px)] font-bold leading-[1.2] tracking-[-0.01em] text-white text-center sm:font-serif sm:font-medium sm:tracking-normal [text-shadow:0_1px_8px_rgba(0,0,0,0.8)] sm:text-[24px] sm:leading-[1.12] sm:[text-shadow:none]">
          {title.split("|").map((line, i) => (
            /* The admin's "|" breaks the line from sm up; on a phone's narrow
               card it is a space, so the title wraps where it fits. */
            <span key={i}>
              {i > 0 && (
                <>
                  <span className="sm:hidden"> </span>
                  <br className="hidden sm:inline" />
                </>
              )}
              {line}
            </span>
          ))}
        </p>
        <span
          aria-hidden
          className="mx-auto mt-3 hidden h-px w-5 bg-white/70 transition-all duration-300 sm:block sm:group-hover:w-10"
        />
        {credit && (
          <p className="mt-3 hidden line-clamp-1 text-[13px] text-white/70 sm:block">{credit}</p>
        )}
        {metaLine && (
          <p className="mt-1.5 hidden line-clamp-1 text-[12px] text-white/45 sm:block">{metaLine}</p>
        )}
        <span className="mt-4 hidden items-center gap-1.5 text-[12px] font-semibold text-accent-soft sm:inline-flex">
          {cta}
          <ArrowRight
            aria-hidden
            className="h-3 w-3 transition-transform duration-300 sm:h-3.5 sm:w-3.5 sm:group-hover:translate-x-1"
          />
        </span>
      </div>
    </>
  );

  return legend ? (
    <LegendPopupLink legend={legend} href={href} mobileOnly className={cardClass}>
      {inner}
    </LegendPopupLink>
  ) : (
    <Link href={href} className={cardClass}>
      {inner}
    </Link>
  );
}

/* ─────────────────────────── empty ─────────────────────────── */

export function CatalogEmpty({
  title,
  body,
  actionLabel,
  onAction,
}: {
  title: string;
  body: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="rounded-xl border border-dashed border-white/15 bg-ink-850 px-6 py-16 text-center">
      <p className="font-serif text-[22px] text-white">{title}</p>
      <p className="mx-auto mt-3 max-w-sm text-sm leading-relaxed text-white/45">{body}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-7 rounded-[10px] bg-accent px-7 py-3.5 text-[15px] font-semibold text-white transition hover:bg-accent-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-black"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

/** The grid both pages hang their cards in — the rail's card width, wrapped. */
export function CatalogGrid({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5 lg:grid-cols-3 xl:grid-cols-4">
      {children}
    </div>
  );
}
