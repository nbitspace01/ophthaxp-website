"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { HEADER_TOOL_LINKS } from "./HeaderTools";

/** "Visualise your future — size your practice" → name and what it does. */
export function splitToolLabel(label: string): { name: string; about: string } {
  const [name, ...rest] = label.split(" — ");
  const about = rest.join(" — ");
  return { name, about: about ? about.charAt(0).toUpperCase() + about.slice(1) : "" };
}

/**
 * Each tool's own colour and one-word role, so the three cards read as three
 * different things at a glance rather than one card printed three times.
 * `glow` is an rgb triple used for the card's light and the icon's halo.
 */
type Look = { role: string; glow: string; headline: string; text: string };
const LOOK: Record<string, Look> = {
  horizon: {
    role: "Your horizon",
    glow: "56,189,196",
    headline: "Your future takes shape here",
    text: "Choose your specialisation, set your practice location and numbers to map your patient reach and clinical impact.",
  },
  caseroom: {
    role: "Your judgement",
    glow: "183,90,68",
    headline: "Practise on a live case",
    text: "A patient walks in. Take the history, order what you need and commit to a diagnosis — every case matched to your level.",
  },
  loma: {
    role: "Your thinking partner",
    glow: "201,170,128",
    headline: "Ask a medical question",
    text: "LoMa answers in context, and lets what you are working on decide what is useful next.",
  },
};
const DEFAULT_LOOK: Look = { role: "Growth tool", glow: "183,90,68", headline: "", text: "" };

/**
 * The three Growth tools (Visualise your future, Caseroom, LoMa) on a phone,
 * as a horizontal carousel: one large card in view with the next one peeking
 * in from the right, snapping into place, with dots underneath that follow
 * the swipe and can be tapped.
 *
 * Same destinations as the header's tool buttons (HEADER_TOOL_LINKS), so a
 * tool is still listed in one place only. `onOpen` takes over a tool's click
 * (the phone opens Visualise your future in a sheet over the page); a tool
 * marked coming soon is shown, not linked, as before.
 */
export function GrowthToolCards({
  onOpen,
}: {
  onOpen?: Partial<Record<string, () => void>>;
}) {
  const railRef = useRef<HTMLUListElement>(null);
  const [current, setCurrent] = useState(0);
  const total = HEADER_TOOL_LINKS.length;

  /* Which card is centred: the one most in view. */
  useEffect(() => {
    const rail = railRef.current;
    if (!rail) return;
    const cards = Array.from(rail.children) as HTMLElement[];
    const seen = new Map<Element, number>();
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => seen.set(e.target, e.intersectionRatio));
        let best = 0;
        let bestRatio = -1;
        cards.forEach((card, i) => {
          const ratio = seen.get(card) ?? 0;
          if (ratio > bestRatio) {
            bestRatio = ratio;
            best = i;
          }
        });
        setCurrent(best);
      },
      { root: rail, threshold: [0, 0.25, 0.5, 0.75, 1] },
    );
    cards.forEach((card) => observer.observe(card));
    return () => observer.disconnect();
  }, []);

  const goTo = (index: number) => {
    const card = railRef.current?.children[index] as HTMLElement | undefined;
    card?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
  };

  return (
    <div>
      {/* Bleeds to the screen edges (the section has 20px of padding), so the
          next card visibly runs off the side — the cue that this swipes. */}
      <ul
        ref={railRef}
        aria-label="Growth tools"
        className="no-scrollbar -mx-5 flex snap-x snap-mandatory gap-5 overflow-x-auto scroll-smooth px-5 pb-2 pt-1 scroll-px-5"
      >
        {HEADER_TOOL_LINKS.map((tool, index) => {
          const t = splitToolLabel(tool.label);
          const look = LOOK[tool.key] ?? DEFAULT_LOOK;
          const active = index === current;

          const body = (
            <>
              {/* A faint grid, as behind the outlook's orb in the calculator. */}
              <span
                aria-hidden
                className="pointer-events-none absolute inset-0 opacity-60"
                style={{
                  backgroundImage:
                    "linear-gradient(rgba(255,255,255,0.035) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.035) 1px, transparent 1px)",
                  backgroundSize: "32px 32px",
                  maskImage: "radial-gradient(ellipse at 50% 38%, black 30%, transparent 75%)",
                  WebkitMaskImage: "radial-gradient(ellipse at 50% 38%, black 30%, transparent 75%)",
                }}
              />

              {/* The tool's light, centred behind the icon. */}
              <span
                aria-hidden
                className="pointer-events-none absolute left-1/2 top-[34%] h-80 w-80 -translate-x-1/2 -translate-y-1/2 rounded-full"
                style={{
                  background: `radial-gradient(closest-side, rgba(${look.glow},0.22), rgba(${look.glow},0))`,
                }}
              />

              {/* A border in the tool's colour, brightest at the top. */}
              <span
                aria-hidden
                className="pointer-events-none absolute inset-0 rounded-[26px]"
                style={{
                  boxShadow: `inset 0 0 0 1px rgba(${look.glow},0.25), inset 0 1px 0 0 rgba(${look.glow},0.55)`,
                }}
              />

              {/* Top: its role, and where it sits among the three. */}
              <span className="relative flex items-center justify-between">
                <span
                  className="text-[10px] font-semibold uppercase tracking-[0.22em]"
                  style={{ color: `rgba(${look.glow},0.95)` }}
                >
                  {look.role}
                </span>
                <span className="text-[11px] font-semibold tabular-nums tracking-[0.2em] text-white/35">
                  {String(index + 1).padStart(2, "0")}
                  <span className="text-white/20"> / {String(total).padStart(2, "0")}</span>
                </span>
              </span>

              {/* Middle: the large lit icon, the headline and what it does. */}
              <span
                className={`relative flex min-h-0 flex-1 flex-col items-center justify-center py-[clamp(6px,2svh,24px)] text-center transition duration-500 ${
                  active ? "translate-y-0 opacity-100" : "translate-y-3 opacity-0"
                }`}
              >
                <span className="relative inline-flex h-[min(30vw,15svh,128px)] w-[min(30vw,15svh,128px)] shrink-0 items-center justify-center">
                  {/* Slowly turning orbit ring around it. */}
                  <span
                    aria-hidden
                    className="growth-orbit absolute -inset-[18%] rounded-full border border-dashed"
                    style={{ borderColor: `rgba(${look.glow},0.25)` }}
                  />
                  <span
                    aria-hidden
                    className="how-orb-halo absolute inset-0 rounded-full blur-[28px]"
                    style={{ background: `rgba(${look.glow},0.45)` }}
                  />
                  {tool.key === "horizon" ? (
                    <Image
                      src="/visualize-orb.webp"
                      alt=""
                      width={300}
                      height={300}
                      unoptimized
                      aria-hidden
                      className="how-orb-core relative h-full w-full object-contain"
                    />
                  ) : (
                    <span
                      className="relative inline-flex h-[72%] w-[72%] items-center justify-center rounded-full bg-black/50 text-white backdrop-blur [&>span]:scale-[2.2] [&>svg]:h-11 [&>svg]:w-11"
                      style={{
                        boxShadow: `0 0 0 1px rgba(${look.glow},0.45), 0 0 32px rgba(${look.glow},0.35) inset`,
                      }}
                    >
                      <tool.icon className="h-11 w-11" />
                    </span>
                  )}
                </span>

                <span className="mt-[clamp(12px,3.5svh,34px)] block text-[clamp(17px,min(5.8vw,3.6svh),23px)] font-medium leading-tight tracking-tight text-white/90">
                  {look.headline}
                </span>
                <span className="mt-[clamp(6px,1.4svh,12px)] block max-w-[20rem] text-[clamp(12px,2.3svh,13.5px)] leading-normal text-white/45">
                  {look.text}
                </span>
              </span>

              {/* Bottom: the way in. */}
              <span className="relative flex items-center">
                {tool.comingSoon ? (
                  <span className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-white/[0.06] py-3 text-[12.5px] font-semibold text-white/60 ring-1 ring-white/10">
                    <span aria-hidden className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent-soft" />
                    {t.name} · Coming soon
                  </span>
                ) : (
                  <span className="inline-flex w-full items-center justify-between rounded-full bg-accent py-1.5 pl-4 pr-1.5 text-[12.5px] font-semibold whitespace-nowrap text-white shadow-[0_10px_28px_-8px_rgba(183,90,68,0.85)]">
                    Open {t.name}
                    <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/15">
                      <ArrowUpRight className="h-4 w-4" aria-hidden />
                    </span>
                  </span>
                )}
              </span>
            </>
          );

          /* As tall as the phone's screen, less the site header (~64px), the
             bottom tab bar (~80px plus the home-indicator area) and the dots
             under the cards — so one card fills the screen between the two
             bars, button included, on a small phone as on a large one. svh:
             the height with the browser's own bars showing. Everything inside
             is sized from svh too, so a short screen shrinks it rather than
             pushing the button under the tab bar. */
          const cls =
            "relative flex growth-card-h w-full flex-col overflow-hidden rounded-[26px] bg-gradient-to-b from-ink-900 via-black to-black p-[clamp(16px,3svh,20px)] text-left";
          const open = onOpen?.[tool.key];

          return (
            <li
              key={tool.key}
              className="w-full shrink-0 snap-center snap-always"
            >
              {tool.comingSoon ? (
                <div aria-disabled className={cls}>
                  {body}
                </div>
              ) : open ? (
                <button
                  type="button"
                  aria-haspopup="dialog"
                  onClick={open}
                  className={`${cls} transition active:scale-[0.98]`}
                >
                  {body}
                </button>
              ) : (
                <Link href={tool.href} className={`${cls} transition active:scale-[0.98]`}>
                  {body}
                </Link>
              )}
            </li>
          );
        })}
      </ul>

      {/* Where you are in the three; tap to jump. */}
      <div className="mt-4 flex items-center justify-between px-1">
      <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-white/35">
        {current < total - 1 ? (
          <span className="inline-flex items-center gap-1.5">
            Swipe <span aria-hidden className="growth-nudge inline-block">→</span>
          </span>
        ) : (
          "That's all three"
        )}
      </span>
      <div className="flex items-center gap-1.5">
        {HEADER_TOOL_LINKS.map((tool, index) => (
          <button
            key={tool.key}
            type="button"
            onClick={() => goTo(index)}
            aria-label={`Show ${splitToolLabel(tool.label).name}`}
            aria-current={index === current ? "true" : undefined}
            className="flex h-6 items-center px-0.5"
          >
            <span
              className={`block h-1.5 rounded-full transition-all duration-300 ${
                index === current ? "w-6 bg-accent" : "w-1.5 bg-white/25"
              }`}
            />
          </button>
        ))}
      </div>
      </div>
    </div>
  );
}
