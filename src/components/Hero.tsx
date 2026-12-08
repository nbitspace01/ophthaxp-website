import Link from "next/link";
import { HERO_IMAGES as FALLBACK_HERO_IMAGES } from "@/lib/data";
import type { HeroImage } from "@/lib/courses";
import { HeroBand } from "./HeroBand";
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

      {/* Phones: the headline on the left, the Legends on the right, like an
          app's opening screen. The picture area on the right is the same
          moving band as the desktop — the portraits drift past and the light
          crosses them — confined to that area, fading into the black on its
          left and bottom so the headline stays readable. */}
      {/* Faded out with a mask rather than black overlays: the area's left
          and bottom edges become truly transparent, so no edge line can show
          against the page, whatever the screen's pixel rounding. */}
      <div
        aria-hidden
        className="pointer-events-none absolute right-0 top-0 h-[clamp(320px,108vw,460px)] w-[62%] overflow-hidden sm:hidden"
        style={{
          WebkitMaskImage:
            "linear-gradient(to right, transparent 0%, rgba(0,0,0,0.55) 30%, #000 60%), linear-gradient(to bottom, #000 58%, transparent 100%)",
          WebkitMaskComposite: "source-in",
          maskImage:
            "linear-gradient(to right, transparent 0%, rgba(0,0,0,0.55) 30%, #000 60%), linear-gradient(to bottom, #000 58%, transparent 100%)",
          maskComposite: "intersect",
        }}
      >
        <HeroBand strip={strip} fill />
      </div>

      {/* On a phone every size below is tied to the screen width (designed at
          390px), so a 320px phone shows the same layout a step smaller instead
          of squeezed, and a 430px phone a step larger. From sm up each value
          is the one it always was (desktop unchanged). */}
      <div className="relative z-10 mx-auto max-w-[1440px] px-5 pb-[clamp(1.5rem,7vw,2.5rem)] pt-[clamp(2.25rem,12vw,3.5rem)] text-left sm:px-10 sm:pb-16 sm:pt-6 sm:text-center">
        {/* The headline lands just behind the last portrait, so the band and
            the words read as one arrival rather than two. */}
        <h1
          id="hero-title"
          className="animate-fadeUp max-w-[64%] text-white [animation-delay:520ms] sm:max-w-none"
        >
          {/* Phones: "Become Legendary" leads; "Learn from the Legends" is a
              quieter spaced line under it, so the two do not compete. */}
          <span className="block font-display text-[clamp(1.6rem,8.2vw,2.25rem)] leading-[1] tracking-[-0.01em] sm:text-[clamp(2.5rem,5.5vw,5rem)]">
            {content.titleLead} <span className="text-accent">{content.titleHighlight}</span>
          </span>
          <span className="mt-[clamp(0.4rem,2.4vw,0.6rem)] block whitespace-nowrap font-sans text-[clamp(9.5px,2.7vw,11.5px)] font-semibold uppercase leading-tight tracking-[0.16em] text-white/85 sm:mt-2 sm:whitespace-normal sm:font-display sm:text-[clamp(1.5rem,3.3vw,3rem)] sm:font-normal sm:tracking-[0.005em] sm:text-white">
            {content.subtitle}
          </span>
        </h1>

        {/* On a phone the taglines stay in the left column, clear of the
            Legends, wrapping to two lines where needed. */}
        <p className="animate-fadeUp mt-[clamp(0.6rem,3.4vw,0.85rem)] max-w-[56%] text-[clamp(11.5px,3.45vw,14.5px)] font-medium leading-[1.4] text-white/85 [animation-delay:640ms] [text-shadow:0_1px_8px_rgba(0,0,0,0.9)] sm:mx-auto sm:mt-3 sm:max-w-2xl sm:whitespace-normal sm:text-lg sm:font-normal sm:leading-normal sm:text-white/60 sm:[text-shadow:none]">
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
