"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useRef } from "react";
import { openConsentSettings } from "@/lib/consent";

const clamp = (v: number, min = 0, max = 1) => Math.min(max, Math.max(min, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export function Footer() {
  const year = new Date().getFullYear();
  const sectionRef = useRef<HTMLDivElement>(null);
  /** The pinned scene inside the track. */
  const panelRef = useRef<HTMLDivElement>(null);
  const bgRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const wordRef = useRef<HTMLDivElement>(null);
  const wordTextRef = useRef<HTMLSpanElement>(null);
  const medicineRef = useRef<HTMLSpanElement>(null);
  const taglineRef = useRef<HTMLSpanElement>(null);
  const fgRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  // Scroll-driven reveal: dark sky → cityscape → giant word rises → bar appears
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;

    const apply = (
      bgY: number,
      overlay: number,
      wordY: number,
      wordOpacity: number,
      fgY: number,
      bottomY: number,
      bottomOpacity: number
    ) => {
      if (bgRef.current)
        // Phones (short footer): the sky barely zoomed and not lifted, so the
        // city fills the box instead of rising out of it. Desktop as designed.
        bgRef.current.style.transform = window.matchMedia("(max-width: 639px)").matches
          ? "translate3d(0, 0, 0) scale(1.05)"
          : `translate3d(0, ${bgY}%, 0) scale(1.3)`;
      if (overlayRef.current) overlayRef.current.style.opacity = String(overlay);
      if (wordRef.current) {
        wordRef.current.style.transform = `translate3d(0, ${wordY}vh, 0)`;
        wordRef.current.style.opacity = String(wordOpacity);
      }
      if (fgRef.current)
        fgRef.current.style.transform = `translate3d(0, ${fgY}%, 0) scale(1)`;
      if (bottomRef.current) {
        bottomRef.current.style.transform = `translate3d(0, ${bottomY}vh, 0)`;
        bottomRef.current.style.opacity = String(bottomOpacity);
      }
    };

    const update = () => {
      raf = 0;
      const section = sectionRef.current;
      if (!section) return;
      const rect = section.getBoundingClientRect();
      const vh = window.innerHeight;
      let p: number;
      const panel = panelRef.current;
      if (panel && window.matchMedia("(max-width: 639px)").matches) {
        // Phones: the shorter panel pins at the foot of the screen (its sticky
        // `top`), and the reveal plays across the scroll it stays pinned for —
        // the track's height minus the panel's own.
        const stickAt = parseFloat(getComputedStyle(panel).top) || 0;
        const travel = rect.height - panel.offsetHeight;
        p = clamp(travel > 0 ? (stickAt - rect.top) / travel : (vh - rect.top) / rect.height);
      } else {
        // Desktop: a tall track the full-screen scene stays pinned in.
        const total = rect.height - vh;
        p = clamp(total > 0 ? -rect.top / total : 0);
      }

      apply(
        -10, // background shifted up so the bright sunset sits above the word
        lerp(0.5, 0, clamp(p / 0.6)), // dark sky lifts to fully reveal the bright sunset cityscape
        lerp(48, 0, p), // word rises from below and settles a touch higher (clear of the ridge)
        clamp(p / 0.18), // word fades in early
        lerp(42, 28, p), // foreground sits low — hill ridge near the bottom, word shows above it
        lerp(28, 0, clamp((p - 0.55) / 0.35)), // bar slides up at the end
        clamp((p - 0.55) / 0.35)
      );

      // "Medicine" eases into its gold tint a little after the rest of the word
      if (medicineRef.current)
        medicineRef.current.style.opacity = String(clamp((p - 0.22) / 0.3));
      // Tagline fades in last, beneath the settled word
      if (taglineRef.current)
        taglineRef.current.style.opacity = String(clamp((p - 0.34) / 0.26));
    };

    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };

    if (reduce) {
      // Respect reduced motion: show the resolved state, no scroll travel
      apply(-10, 0.14, 0, 1, 28, 0, 1);
      if (medicineRef.current) medicineRef.current.style.opacity = "1";
      if (taglineRef.current) taglineRef.current.style.opacity = "1";
      return;
    }

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    update();
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  // Fit the giant word to ~90% of the viewport so it never clips, any width
  useEffect(() => {
    const fit = () => {
      const el = wordTextRef.current;
      const box = wordRef.current;
      if (!el || !box) return;
      el.style.fontSize = "200px";
      // Sub-pixel width (scrollWidth is integer and under-reports the trailing
      // letter once negative letter-spacing is applied, which causes clipping)
      const w = el.getBoundingClientRect().width;
      const avail = box.clientWidth * 0.84; // safety margin so it never clips
      if (!w || !avail) return;
      el.style.fontSize = `${(avail / w) * 200}px`;
    };
    requestAnimationFrame(() => requestAnimationFrame(fit));
    window.addEventListener("resize", fit);
    window.addEventListener("load", fit);
    // Re-fit once webfonts have loaded (metrics change after swap)
    if (document.fonts?.ready) document.fonts.ready.then(fit);
    return () => {
      window.removeEventListener("resize", fit);
      window.removeEventListener("load", fit);
    };
  }, []);

  return (
    <footer className="bg-ink-950">
      {/* Tall scroll track — the sticky panel below stays pinned while you scroll through it */}
      {/* Phones: a panel sized for a phone (--fh, shorter than the screen),
          pinned at the foot of the screen above the tab bar for 60% of a
          screen of scrolling while the reveal plays — same picture, same
          contents, same animation. From sm up, the tall track as designed. */}
      <div
        ref={sectionRef}
        /* Phones: a shorter panel and less scroll before it (was 72svh panel +
           60svh of travel, which left a long empty gap above the picture). */
        className="relative [--fh:clamp(400px,60svh,540px)] h-[calc(var(--fh)_+_25svh)] sm:h-[200vh]"
      >
        {/* `svh`: on a phone `vh` counts the screen with the address bar
            hidden, so the pinned scene ran taller than what is visible and its
            bottom (Back to Top, the links) sat under the browser's toolbar.
            The small viewport height is exactly the visible screen. */}
        <div
          ref={panelRef}
          className="sticky top-[calc(100svh_-_var(--fh)_-_4rem)] h-[var(--fh)] w-full overflow-hidden sm:top-0 sm:h-screen sm:supports-[height:100svh]:h-svh"
        >
          {/* ── Parallax cityscape background ── */}
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            <div
              ref={bgRef}
              className="absolute inset-0 will-change-transform"
              style={{ transform: "translate3d(0,-10%,0) scale(1.3)" }}
            >
              <Image
                src="/footer_frame_1.png"
                alt=""
                fill
                /* Not "100vw": on a phone the picture is zoomed far wider than
                   the screen to fill its height (cover, then scale 1.3), so a
                   screen-wide copy (640px) was stretched ~6x and went blurry.
                   Ask for the full-size file on every screen; the source is
                   1280px wide, so that is the most there is. */
                sizes="(max-width: 1023px) 1280px, 130vw"
                quality={90}
                className="object-cover object-center"
                aria-hidden
              />
            </div>
            {/* Reveal wash — lifts as you scroll so the sunset emerges */}
            <div
              ref={overlayRef}
              className="absolute inset-0 bg-black"
              style={{ opacity: 0.35 }}
            />
            {/* Static vertical grade — keeps the word legible without dulling the sky */}
            <div
              className="absolute inset-0"
              style={{
                background:
                  "linear-gradient(180deg, rgba(8,10,20,0.45) 0%, rgba(8,10,20,0) 32%, rgba(8,10,20,0) 60%, rgba(5,6,14,0.55) 100%)",
              }}
            />
            {/* Cinematic vignette — draws the eye to the centre */}
            <div
              className="absolute inset-0"
              style={{
                background:
                  "radial-gradient(120% 90% at 50% 42%, rgba(0,0,0,0) 42%, rgba(0,0,0,0.32) 78%, rgba(0,0,0,0.55) 100%)",
              }}
            />
            {/* Seamless blend into the dark page above */}
            {/* Phones: a short fade, so the picture starts right under the
                section above instead of after a band of black. */}
            <div className="absolute inset-x-0 top-0 h-12 bg-gradient-to-b from-ink-950 via-ink-950/70 to-transparent sm:h-40" />
          </div>

          {/* ── Giant brand word (rises up from behind the foreground) ── */}
          <div
            ref={wordRef}
            className="absolute inset-0 z-10 flex flex-col items-center justify-center px-4 will-change-transform"
            style={{ transform: "translate3d(0,45vh,0)", opacity: 0 }}
          >
            <span
              ref={wordTextRef}
              className="select-none whitespace-nowrap text-center uppercase leading-none text-white"
              style={{
                fontFamily:
                  "ui-sans-serif, system-ui, 'Segoe UI', 'Helvetica Neue', Arial, sans-serif",
                fontWeight: 800,
                letterSpacing: "-0.04em",
                fontSize: "clamp(2rem, 13vw, 15rem)",
                textShadow: "0 2px 50px rgba(0,0,0,0.45), 0 1px 2px rgba(0,0,0,0.35)",
              }}
            >
              Legends of{" "}
              <span
                ref={medicineRef}
                style={{
                  opacity: 0,
                  backgroundImage:
                    "linear-gradient(170deg, #fde6b4 0%, #f3cf86 38%, #d99f4d 72%, #b97b2c 100%)",
                  WebkitBackgroundClip: "text",
                  backgroundClip: "text",
                  color: "transparent",
                  filter: "drop-shadow(0 0 24px rgba(217,159,77,0.35))",
                }}
              >
                Medicine
              </span>
            </span>
            {/* Tagline — fades in last, beneath the settled word */}
            <span
              ref={taglineRef}
              /* Smaller and less spread out on a phone, so the line sits well
                 inside the screen; as designed from sm up. */
              className="mt-4 select-none whitespace-nowrap text-center text-[clamp(8px,2.5vw,10px)] uppercase tracking-[0.22em] text-white/70 sm:mt-7 sm:text-[clamp(0.6rem,1.1vw,0.95rem)] sm:tracking-[0.32em]"
              style={{
                opacity: 0,
                fontFamily:
                  "ui-sans-serif, system-ui, 'Segoe UI', 'Helvetica Neue', Arial, sans-serif",
                fontWeight: 500,
              }}
            >
              ACCESS. KNOWLEDGE. BREAKTHROUGH
            </span>
          </div>

          {/* ── Foreground layer (frame 2, alpha) — sits IN FRONT of the word ── */}
          <div
            ref={fgRef}
            className="pointer-events-none absolute inset-0 z-20 will-change-transform"
            style={{ transform: "translate3d(0,42%,0) scale(1)" }}
          >
            <Image
              src="/footer_frame_2.avif"
              alt=""
              fill
              /* Same reason as the sky: cover-cropped far wider than a phone
                 screen, so a screen-wide copy came out soft. */
              sizes="(max-width: 1023px) 2048px, 100vw"
              quality={90}
              className="object-cover object-bottom"
              aria-hidden
            />
          </div>

          {/* ── Back to top + bottom bar (slide in last) ── */}
          <div
            ref={bottomRef}
            className="absolute inset-x-0 bottom-0 z-30 will-change-transform"
            style={{ transform: "translate3d(0,28vh,0)", opacity: 0 }}
          >
            {/* Phones: a smaller button, and the copyright and the links each
                on one line in smaller text. From sm up, as designed. */}
            <div className="flex justify-center pb-6 sm:pb-10">
              <button
                onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
                className="rounded-full border border-white/60 px-6 py-2.5 text-[clamp(10px,3vw,11.5px)] font-medium uppercase tracking-[0.2em] text-white transition-colors duration-300 hover:bg-white hover:text-black sm:px-8 sm:py-3 sm:text-xs sm:tracking-[0.22em]"
              >
                Back to Top
              </button>
            </div>
            <div className="mx-auto flex w-full max-w-[1500px] flex-col items-center justify-between gap-1.5 px-4 pb-5 text-[clamp(10.5px,3.25vw,12.5px)] text-white/65 sm:flex-row sm:gap-2 sm:px-16 sm:pb-6 sm:text-sm sm:text-white/70 lg:px-24">
              <span className="whitespace-nowrap">© {year} Legends of Medicine · All Rights Reserved</span>
              <nav
                aria-label="Footer legal links"
                className="flex items-center justify-center whitespace-nowrap sm:flex-wrap"
              >
                <Link href="/privacy" className="transition-colors hover:text-white relative after:absolute after:-inset-x-1 after:-inset-y-3 after:content-['']">
                  Privacy Policy
                </Link>
                <span aria-hidden className="px-1.5 text-white/40 sm:px-2">|</span>
                <Link href="/terms" className="transition-colors hover:text-white relative after:absolute after:-inset-x-1 after:-inset-y-3 after:content-['']">
                  Terms
                </Link>
                <span aria-hidden className="px-1.5 text-white/40 sm:px-2">|</span>
                <Link href="/refunds" className="transition-colors hover:text-white relative after:absolute after:-inset-x-1 after:-inset-y-3 after:content-['']">
                  Refunds
                </Link>
                <span aria-hidden className="px-1.5 text-white/40 sm:px-2">|</span>
                <Link href="/contact" className="transition-colors hover:text-white relative after:absolute after:-inset-x-1 after:-inset-y-3 after:content-['']">
                  Contact
                </Link>
                <span aria-hidden className="px-1.5 text-white/40 sm:px-2">|</span>
                <button
                  type="button"
                  onClick={openConsentSettings}
                  className="transition-colors hover:text-white relative after:absolute after:-inset-x-1 after:-inset-y-3 after:content-['']"
                >
                  Cookies
                </button>
              </nav>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
