import { LegendArt, type LegendArtKind } from "./LegendArt";
import { COMING_SOON, DEFAULT_HOMEPAGE, type HomepageContent } from "@/lib/homepageContent";

/**
 * "Making of a Legend." — the LoM philosophy in five cards.
 *
 * Each card opens with an animated line drawing (see LegendArt), in the white
 * and terracotta of the rest of the site. Decoration only, hidden from screen
 * readers.
 *
 * On a phone the five cards are a swipe rail rather than a stack. Stacked, each
 * card is a square drawing plus two headings plus a paragraph — around 500px —
 * so the section alone ran to five screens of scrolling before the page even
 * reached the programmes. The rail keeps all five cards and all of their copy;
 * it just spends the horizontal axis instead of the vertical one. It bleeds to
 * both viewport edges (-mx-5 against the section's px-5) so the next card peeks
 * in at the right edge and the swipe is discoverable. From `sm` up it is the
 * grid it always was.
 */

/**
 * The drawing on each card, by position. The words are the admin's (Homepage
 * tab, "Making of a Legend" cards), falling back to homepageContent.ts; a card
 * beyond the fifth reuses the drawings from the start.
 */
const ARTS: LegendArtKind[] = ["access", "months", "live", "practice", "clinic"];

export function JourneySection({
  content = DEFAULT_HOMEPAGE.journey,
}: {
  content?: HomepageContent["journey"];
} = {}) {
  const cards = content.cards.map((card, i) => ({ ...card, art: ARTS[i % ARTS.length] }));
  return (
    <section
      id="journey"
      aria-labelledby="journey-title"
      className="mx-auto max-w-[1440px] px-5 py-10 sm:px-10 sm:py-14 lg:px-14"
    >


      <h2
        id="journey-title"
        className="mx-auto max-w-3xl text-center text-[clamp(1.5rem,2.6vw,2.25rem)] font-extrabold leading-[1.3] tracking-[-0.01em] text-white"
      >
        {content.heading}
      </h2>

      {/* scroll-pl-5 matches the px-5: without it snap-start pulls each card
          flush against the viewport edge and eats the gutter. */}
      {cards.length === 0 ? (
        <p className="mx-auto mt-8 max-w-md rounded-2xl bg-white/[0.04] px-5 py-6 text-center text-[15px] text-white/60 ring-1 ring-white/[0.06] sm:mt-12">
          {COMING_SOON}
        </p>
      ) : (
      <ul className="no-scrollbar -mx-5 mt-8 flex snap-x snap-mandatory scroll-pl-5 gap-3 overflow-x-auto px-5 pb-1 sm:mx-0 sm:mt-12 sm:grid sm:grid-cols-4 sm:overflow-x-visible sm:px-0 sm:pb-0 lg:grid-cols-6 xl:grid-cols-5">
        {cards.map((card, i) => (
          <li
            key={`${i}-${card.title}`}
            // Tablet grids (2 across on sm, 3 across on lg) leave five cards
            // with a short last row. The grid has twice the columns and each
            // card spans two, so that row can start half a card in and sit
            // centred instead of leaving an empty gap on the right.
            className="flex w-[80vw] max-w-[320px] shrink-0 snap-start flex-col border border-white/10 bg-ink-900 transition-colors duration-300 hover:border-accent/70 sm:col-span-2 sm:w-auto sm:max-w-none sm:shrink sm:[&:last-child:nth-child(odd)]:col-start-2 lg:[&:last-child:nth-child(odd)]:col-start-auto lg:[&:nth-child(4):nth-last-child(2)]:col-start-2 xl:col-span-1 xl:[&:nth-child(4):nth-last-child(2)]:col-start-auto"
          >
            <LegendArt kind={card.art} index={i} className="mx-auto block aspect-square w-full max-w-[320px]" />

            <div className="mx-5 border-t border-white/10 sm:mx-6" />

            <div className="flex flex-1 flex-col px-5 pb-6 pt-6 sm:px-6 sm:pb-8 sm:pt-7">
<div className="sm:min-h-[120px]">
  <h3 className="text-[clamp(1.1rem,1.6vw,1.5rem)] font-semibold leading-tight text-white">
    {card.title.includes("|") ? (
      card.title.split("|").map((line, n, all) => (
        <span key={n}>
          {line.trim()}
          {n < all.length - 1 ? <br /> : null}
        </span>
      ))
    ) : (
      /* Wraps inside the card: the title is edited in the admin, so it can be
         any length, and a one-line title ran outside the card. */
      <span className="[overflow-wrap:anywhere]">{card.title}</span>
    )}
  </h3>

  <p className="mt-1 text-[clamp(1.1rem,1.6vw,1.5rem)] font-semibold leading-tight text-accent">
    {card.subtitle}
  </p>
</div>
<p className="mt-4 text-[15px] leading-relaxed text-white/60 sm:mt-6">
  {card.body}
</p>
            </div>
          </li>
        ))}
      </ul>
      )}

      {/* Says out loud what the peeking card only hints at. Rail only. */}
      <p className="mt-4 text-center text-[12px] uppercase tracking-[0.18em] text-white/35 sm:hidden">
        {cards.length > 1 ? `Swipe to see all ${cards.length}` : null}
      </p>
    </section>
  );
}
