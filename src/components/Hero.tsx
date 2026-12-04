import Link from "next/link";
import { HERO_IMAGES as FALLBACK_HERO_IMAGES } from "@/lib/data";
import type { HeroImage } from "@/lib/courses";
import { HeroBand } from "./HeroBand";
import { HeroMobilePortrait } from "./HeroMobilePortrait";
import { HeroRotatingText } from "./HeroRotatingText";
import { HeroQuickLinks, type HeroQuickLink } from "./HeroQuickLinks";
import type { JourneyCard } from "./JourneyMobile";
import { resolvePathSteps, type PathStep } from "./HowItWorks";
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
  journey,
  path,
}: {
  images?: HeroImage[];
  /** The headline, taglines and button, from the admin's Homepage tab. */
  content?: HomepageContent["hero"];
  /**
   * Phones only: the next sections to read, as a row under the button
   * ("Making of a Legend ›", "Your Path into LoM ›"), so a first-time visitor
   * sees where to go without scrolling to find it. A link marked
   * `opens` opens Making of a Legend or Your Path into LoM in a panel over
   * the hero.
   */
  quickLinks?: HeroQuickLink[];
  /** The Making of a Legend heading and cards, for that panel. */
  journey?: { heading: string; cards: JourneyCard[] };
  /** The Your Path into LoM heading and steps, for its panel. */
  path?: { heading: string; steps?: PathStep[] };
}) {
  const source = images && images.length > 0 ? images : FALLBACK_HERO_IMAGES;
  let strip = source;
  while (strip.length < STRIP_MIN) strip = [...strip, ...strip];
  // The phone portrait shows each Legend once, in the admin's order.
  const seen = new Set<string>();
  const legends = source.filter((img) => (seen.has(img.src) ? false : (seen.add(img.src), true)));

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
          Each Legend switched on for the hero in the admin takes a turn,
          cross-fading from one to the next. */}
      <HeroMobilePortrait legends={legends} />

      {/* On a phone every size below is tied to the screen width (designed at
          390px), so a 320px phone shows the same layout a step smaller instead
          of squeezed, and a 430px phone a step larger. From sm up each value
          is the one it always was. */}
      <div className="relative z-10 mx-auto max-w-[1440px] px-5 pb-[clamp(1.5rem,7vw,2.5rem)] pt-[clamp(2.25rem,12vw,3.5rem)] text-left sm:px-10 sm:pb-16 sm:pt-6 sm:text-center">
        {/* The headline lands just behind the last portrait, so the band and
            the words read as one arrival rather than two. */}
        <h1
          id="hero-title"
          className="animate-fadeUp max-w-[64%] text-white [animation-delay:520ms] sm:max-w-none"
        >
          <span className="block font-display text-[clamp(1.9rem,10.3vw,2.75rem)] leading-[0.98] tracking-[-0.01em] sm:text-[clamp(2.5rem,5.5vw,5rem)]">
            {content.titleLead} <span className="text-accent">{content.titleHighlight}</span>
          </span>
          <span className="mt-[clamp(0.25rem,2vw,0.5rem)] block whitespace-nowrap font-display text-[clamp(15px,5.1vw,22px)] uppercase leading-tight tracking-[0.01em] sm:mt-2 sm:whitespace-normal sm:text-[clamp(1.5rem,3.3vw,3rem)] sm:tracking-[0.005em]">
            {content.subtitle}
          </span>
        </h1>

        {/* One line on a phone for every tagline: it may run across the
            portrait, so a soft shadow keeps it readable there. */}
        <p className="animate-fadeUp mt-[clamp(0.5rem,3vw,0.75rem)] whitespace-nowrap text-[clamp(11px,3.6vw,15px)] leading-snug text-white/75 [animation-delay:640ms] [text-shadow:0_1px_8px_rgba(0,0,0,0.9)] sm:mx-auto sm:mt-3 sm:max-w-2xl sm:whitespace-normal sm:text-lg sm:leading-normal sm:text-white/60 sm:[text-shadow:none]">
          <HeroRotatingText phrases={content.taglines} />
        </p>

        <div className="animate-fadeUp mt-[clamp(1rem,6vw,1.5rem)] flex justify-start [animation-delay:740ms] sm:mt-5 sm:justify-center">
          <Link
            href={content.ctaLink}
            className="inline-flex items-center justify-center rounded-[10px] bg-accent px-[clamp(0.9rem,5vw,1.25rem)] py-[clamp(0.5rem,2.6vw,0.65rem)] text-[clamp(13px,3.6vw,14.5px)] font-semibold text-white transition hover:bg-accent-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-black sm:px-7 sm:py-3.5 sm:text-base"
          >
            {content.ctaLabel}
          </Link>
        </div>

        <HeroQuickLinks
          links={quickLinks}
          journey={journey}
          path={path ? { heading: path.heading, steps: resolvePathSteps(path.steps) } : undefined}
        />
      </div>
    </section>
  );
}
