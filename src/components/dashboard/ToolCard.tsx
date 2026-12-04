import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { ThreadItem } from "./thread";
import { PointerGlow } from "./PointerGlow";
import { WaitlistButton } from "./WaitlistButton";

/**
 * One tool, as a card in the Growth Lab.
 *
 * The name is set large and the description small on purpose: these are three
 * things a doctor is meant to recognise at a glance and pick between, not three
 * paragraphs to read. The glow behind each one is the same terracotta the rest
 * of the site uses to mean "this is ours" — a card without it would read as
 * borrowed chrome.
 *
 * A tool that is not finished still gets a card. Leaving it out until launch
 * means nobody knows it is coming; drawing it with an invented state would mean
 * they cannot trust the states on the cards either side of it. So it is shown,
 * plainly labelled as not ready — and, since the card is inert either way, with
 * the one thing a doctor can usefully do about it: ask to be told.
 */
export function ToolCard({ item, joined = false }: { item: ThreadItem; joined?: boolean }) {
  const Icon = item.icon;

  const body = (
    <>
      {/* Three layers of light, back to front. This one answers the cursor: a
          wall of near-identical dark rectangles gives no sign it noticed being
          pointed at, and that sign is the whole difference between the card the
          reader is aiming at and the two either side of it. */}
      <PointerGlow />

      {/* The bloom sits low and right, clipped by the card, so the corner it
          lights is the one the eye finishes on. There is no edge on it and
          there should not be: a ring drawn round this turns a light into a
          drawn shape, and the card stops looking lit.

          It is centred a good way *inside* the corner and fades out before it
          gets there, which is what stops the corner turning into a bright
          orange pool — the light should be strongest across the middle of the
          bottom half and gone by the edges. */}
      <span
        aria-hidden
        className="pointer-events-none absolute -bottom-[3.5rem] -right-[1.75rem] h-[19rem] w-[19rem] rounded-full bg-[radial-gradient(circle,rgba(183,90,68,0.07),rgba(183,90,68,0.03)_44%,rgba(183,90,68,0)_72%)] opacity-80 transition duration-500 group-hover:opacity-100"
      />


      <div className="relative flex items-start justify-between gap-4">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/45 transition duration-300 group-hover:text-white/65">
          {item.eyebrow}
        </p>
        {/* The icon takes the accent on hover. The pointer light is diffuse by
            design, so on its own it says "somewhere around here"; one small
            hard-edged thing changing colour is what says "this card". */}
        <Icon
          className="h-[18px] w-[18px] shrink-0 text-white/35 transition duration-300 group-hover:text-accent"
          strokeWidth={1.6}
          aria-hidden
        />
      </div>

      {/* A fixed step under the label, not pushed to the bottom: pushed down,
          the card opened a large empty gap between the label and the name. */}
      <div className="relative mb-8 mt-8 sm:mt-10">
        <h2 className="font-sans font-extrabold tracking-[-0.015em] text-[clamp(1.35rem,2.2vw,1.875rem)] leading-[1.2] text-white">
          {item.name}
        </h2>
        {item.attribution ? (
          <p className="mt-1 font-sans text-base font-medium text-white/45">{item.attribution}</p>
        ) : null}
        <p className="mt-4 max-w-sm text-sm leading-relaxed text-white/55">{item.blurb}</p>
      </div>

      <div className="relative mt-auto flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-t border-white/[0.09] pt-4">
        {/* A card that is not open says so once, in the chip. Repeating the
            same two words on the left of the same row reads as a mistake —
            that half of the row carries the waitlist button instead. */}
        {item.comingSoon ? (
          <WaitlistButton tool={item.key} label={item.name} joined={joined} />
        ) : (
          <span className="text-sm text-white/45">{item.status}</span>
        )}
        {item.comingSoon ? (
          <span className="rounded-full bg-white/[0.05] px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-white/45 ring-1 ring-white/10">
            Coming soon
          </span>
        ) : (
          <ArrowRight
            className="h-4 w-4 shrink-0 text-accent transition group-hover:translate-x-0.5"
            aria-hidden
          />
        )}
      </div>
    </>
  );

  /* The warming outline and the lift live here rather than on the link so that
     the tools which are not open yet respond too. They are cards a doctor is
     meant to read and consider — a rectangle that stays dead under the cursor
     reads as broken rather than as unfinished.

     The lift is one step up and a shadow cast down, quick enough to feel like
     the card answering the cursor. Any further and three cards in a row start
     bobbing as the pointer crosses them. */
  const shell =
    "group relative flex h-full flex-col overflow-hidden rounded-[22px] bg-ink-900/70 p-6 ring-1 ring-white/[0.08] transition duration-300 ease-out hover:-translate-y-1 hover:shadow-[0_22px_60px_-24px_rgba(0,0,0,0.95)] hover:ring-accent/30 sm:p-8";

  if (item.comingSoon) {
    return <div className={shell}>{body}</div>;
  }

  return (
    <Link
      href={item.href}
      className={`${shell} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60`}
    >
      {body}
    </Link>
  );
}
