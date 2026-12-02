import Link from "next/link";
import { HERO_IMAGES as FALLBACK_HERO_IMAGES } from "@/lib/data";
import type { HeroImage } from "@/lib/courses";
import { HeroBand } from "./HeroBand";
import { optimizedImageUrl } from "@/lib/imageUrl";
import { HeroRotatingText } from "./HeroRotatingText";
import { DEFAULT_HOMEPAGE, type HomepageContent } from "@/lib/homepageContent";

/** Columns needed to span the widest breakpoint. */
const STRIP_MIN = 7;

/**
 * Hero — an edge-to-edge band of mentor portraits that dissolves into black,
 * with the headline sitting on the black below it.
 *
 * Portraits come from backend doctors flagged `showInHeroSection`. Every
 * flagged Legend appears — the band scrolls, so there is no last column to run
 * out at. When fewer than seven are flagged the list is repeated instead, so a
 * wide viewport is still covered edge to edge.
 *
 * The band itself is a client component — it lights up under the cursor, which
 * needs pointer events — while the headline below stays server-rendered.
 */
export function Hero({
  images,
  content = DEFAULT_HOMEPAGE.hero,
  quickLinks = [],
}: {
  images?: HeroImage[];
  /** The headline, taglines and button, from the admin's Homepage tab. */
  content?: HomepageContent["hero"];
  /**
   * Phones only: the next sections to read, as a row under the button
   * ("Making of a Legend ›", "Your Path into LoM ›"), so a first-time visitor
   * sees where to go without scrolling to find it.
   */
  quickLinks?: Array<{ label: string; href: string }>;
}) {
  let strip = images && images.length > 0 ? images : FALLBACK_HERO_IMAGES;
  while (strip.length < STRIP_MIN) strip = [...strip, ...strip];

  return (
    <section
      id="get-started"
      aria-labelledby="hero-title"
      className="relative isolate overflow-hidden bg-black"
    >
      {/* Portrait band. Columns drop off from the right as the viewport narrows
          so each remaining portrait keeps a usable width instead of turning
          into a sliver. */}
      <div className="hidden sm:block">
        <HeroBand strip={strip} />
      </div>

      {/* Phones: one Legend at the right, the headline beside them on the left,
          like an app's opening screen rather than a shrunken band of portraits.
          The first of the Legends switched on for the hero in the admin. */}
      {strip[0] ? (
        <div aria-hidden className="pointer-events-none absolute right-0 top-0 h-[420px] w-[62%] sm:hidden">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={optimizedImageUrl(strip[0].src, 640)}
            alt=""
            className="h-full w-full object-cover object-top"
          />
          <span className="absolute inset-0 bg-gradient-to-r from-black via-black/30 to-transparent" />
          <span className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black to-transparent" />
        </div>
      ) : null}

      <div className="relative z-10 mx-auto max-w-[1440px] px-5 pb-10 pt-14 text-left sm:px-10 sm:pb-16 sm:pt-6 sm:text-center">
        {/* The headline lands just behind the last portrait, so the band and
            the words read as one arrival rather than two. */}
        <h1
          id="hero-title"
          className="animate-fadeUp max-w-[64%] text-white [animation-delay:520ms] sm:max-w-none"
        >
          <span className="block font-display text-[clamp(2.5rem,5.5vw,5rem)] leading-[0.98] tracking-[-0.01em]">
            {content.titleLead} <span className="text-accent">{content.titleHighlight}</span>
          </span>
          <span className="mt-2 block font-display text-[clamp(1.5rem,3.3vw,3rem)] uppercase leading-tight tracking-[0.005em]">
            {content.subtitle}
          </span>
        </h1>

        <p className="animate-fadeUp mt-3 max-w-[60%] text-[15px] text-white/60 [animation-delay:640ms] sm:mx-auto sm:max-w-2xl sm:text-lg">
          <HeroRotatingText phrases={content.taglines} />
        </p>

        <div className="animate-fadeUp mt-6 flex justify-start [animation-delay:740ms] sm:mt-5 sm:justify-center">
          <Link
            href={content.ctaLink}
            className="inline-flex items-center justify-center rounded-[10px] bg-accent px-7 py-3.5 text-base font-semibold text-white transition hover:bg-accent-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-black"
          >
            {content.ctaLabel}
          </Link>
        </div>

        {quickLinks.length ? (
          <nav
            aria-label="On this page"
            className="animate-fadeUp mt-7 grid border-y border-white/10 [animation-delay:820ms] sm:hidden"
            style={{ gridTemplateColumns: `repeat(${quickLinks.length}, minmax(0, 1fr))` }}
          >
            {quickLinks.map((link, i) => (
              <a
                key={link.href}
                href={link.href}
                className={`flex items-center justify-center gap-1 px-2 py-3 text-[13px] text-white/80 transition hover:text-white ${
                  i > 0 ? "border-l border-white/10" : ""
                }`}
              >
                <span className="truncate">{link.label}</span>
                <span aria-hidden className="text-accent-soft">›</span>
              </a>
            ))}
          </nav>
        ) : null}
      </div>
    </section>
  );
}
