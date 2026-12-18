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
      className="relative isolate flex min-h-[calc(100svh-8rem-env(safe-area-inset-bottom))] flex-col overflow-hidden bg-black sm:min-h-[calc(100svh-4rem)] md:block md:min-h-0"
    >
      {/* Portrait band. Columns drop off from the right as the viewport narrows
          so each remaining portrait keeps a usable width instead of turning
          into a sliver. */}
      <div className="hidden md:block">
        <HeroBand strip={strip} />
      </div>

      {/* Phones (below md): the Legends across the full width, three at a
          time, on the same moving band as the desktop (the portraits drift
          past and the light crosses them), with the headline below them. The
          area fades into the black at its bottom with a mask rather than a
          black overlay, so no edge line can show against the page.
          Capped at 90vw tall on shorter phones: each portrait is half the screen wide, so on a
          long phone an uncapped area stretched them into narrow strips with
          the faces zoomed in. Past the cap the spare height goes to the text
          block below, whose auto margins centre it in what is left. On a tall
          phone (`tall`) the words are larger and the portraits take all the
          height that is left, so there is no empty band between them. */}
      <div
        aria-hidden
        className="pointer-events-none relative max-h-[90vw] tall:max-h-none min-h-[clamp(190px,58vw,320px)] flex-1 md:hidden"
      >
        <div
          className="absolute inset-0 overflow-hidden"
          style={{
            WebkitMaskImage: "linear-gradient(to bottom, #000 72%, transparent 100%)",
            maskImage: "linear-gradient(to bottom, #000 72%, transparent 100%)",
          }}
        >
          <HeroBand strip={strip} fill />
        </div>
      </div>

      {/* On a phone every size below is tied to the screen width (designed at
          390px), so a 320px phone shows the same layout a step smaller instead
          of squeezed, and a 430px phone a step larger. From md up each value
          is the one it always was (desktop unchanged). */}
      <div className="relative z-10 mx-auto my-auto w-full max-w-[1440px] px-5 pb-[clamp(1rem,5vw,1.75rem)] pt-[clamp(0.25rem,2vw,0.75rem)] text-center md:px-10 md:pb-16 md:pt-6">
        {/* The headline lands just behind the last portrait, so the band and
            the words read as one arrival rather than two. */}
        <h1
          id="hero-title"
          className="animate-fadeUp text-white [animation-delay:520ms]"
        >
          {/* Phones: "Become Legendary" leads; "Learn from the Legends" is a
              quieter spaced line under it, so the two do not compete. */}
          <span className="block font-display text-[clamp(1.75rem,9vw,2.5rem)] tall:text-[clamp(2.25rem,11vw,3.25rem)] leading-[1] tracking-[-0.01em] md:text-[clamp(2.5rem,5.5vw,5rem)]">
            {content.titleLead} <span className="text-accent">{content.titleHighlight}</span>
          </span>
          <span className="mt-[clamp(0.4rem,2.4vw,0.6rem)] block whitespace-nowrap font-sans text-[clamp(11px,3.3vw,14px)] tall:mt-3 tall:text-[clamp(13px,3.9vw,17px)] font-semibold uppercase leading-tight tracking-[0.16em] text-white/85 md:mt-2 md:whitespace-normal md:font-display md:text-[clamp(1.5rem,3.3vw,3rem)] md:font-normal md:tracking-[0.005em] md:text-white">
            {content.subtitle}
          </span>
        </h1>

        {/* On a phone the taglines sit centred under the headline, below the
            Legends, wrapping to two lines where needed. */}
        <p className="animate-fadeUp mx-auto mt-[clamp(0.5rem,3vw,0.75rem)] max-w-[24rem] text-[clamp(13px,4vw,17px)] tall:mt-4 tall:text-[clamp(15px,4.6vw,20px)] font-medium leading-[1.4] text-white/85 [animation-delay:640ms] [text-shadow:0_1px_8px_rgba(0,0,0,0.9)] md:mx-auto md:mt-3 md:max-w-2xl md:whitespace-normal md:text-lg md:font-normal md:leading-normal md:text-white/60 md:[text-shadow:none]">
          <HeroRotatingText phrases={content.taglines} />
        </p>

        <div className="animate-fadeUp mt-[clamp(1rem,6vw,1.5rem)] tall:mt-8 flex justify-center [animation-delay:740ms] md:mt-5">
          <Link
            href={content.ctaLink}
            className="inline-flex items-center justify-center rounded-[10px] bg-accent px-[clamp(1.25rem,6vw,1.75rem)] py-[clamp(0.65rem,3.2vw,0.85rem)] text-[clamp(14.5px,4.2vw,17px)] tall:px-9 tall:py-4 tall:text-[clamp(16px,4.6vw,19px)] font-semibold text-white transition hover:bg-accent-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-black md:px-7 md:py-3.5 md:text-base"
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
