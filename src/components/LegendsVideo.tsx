"use client";

import { DEFAULT_HOMEPAGE, type HomepageContent } from "@/lib/homepageContent";
import { optimizedImageUrl } from "@/lib/imageUrl";
import { useEffect, useRef, useState } from "react";
import { Play, Sparkle, X } from "lucide-react";
import { HERO_VIDEO_POSTER } from "@/lib/data";
import type { FeaturedProgramme } from "@/lib/courses";
import { ImageBackdrop } from "@/components/ImageBackdrop";
import { trackActivity } from "@/lib/activity";

/**
 * Shown until a course is switched on as "Featured Programme" in the admin;
 * from then on the section takes that course's name, Legend, film and poster.
 */
const FALLBACK = {
  programme: "Building a Modern Cornea Practice",
  legend: "Dr. Srinivas K. Rao",
  cta: "What Becomes Possible",
};

/**
 * Section 3's video comes from NEXT_PUBLIC_FEATURED_VIDEO_SRC, not from the
 * course video set in the admin panel. NEXT_PUBLIC_ because this is a client
 * component: Next inlines the value at build time, so a change needs a
 * rebuild/redeploy. Without it the play button is left out.
 */
const FALLBACK_VIDEO_SRC = process.env.NEXT_PUBLIC_FEATURED_VIDEO_SRC || "";

export function LegendsVideo({
  featured,
  heading = DEFAULT_HOMEPAGE.film.heading,
}: {
  featured?: FeaturedProgramme | null;
  /** From the admin's Homepage tab. */
  heading?: string;
}) {
  const FEATURED = {
    programme: featured?.programme || FALLBACK.programme,
    legend: featured ? featured.legend : FALLBACK.legend,
    cta: FALLBACK.cta,
  };
  const VIDEO_SRC = featured ? featured.videoSrc || "" : FALLBACK_VIDEO_SRC;
  const POSTER_SRC = featured?.posterSrc || HERO_VIDEO_POSTER;
  const [playing, setPlaying] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  /** When fullscreen was last left, so the Esc that left it is not reused. */

  useEffect(() => {
    if (!playing) return;
    const isFullscreen = () =>
      Boolean(
        document.fullscreenElement ||
          (document as Document & { webkitFullscreenElement?: Element | null })
            .webkitFullscreenElement ||
          (videoRef.current as (HTMLVideoElement & { webkitDisplayingFullscreen?: boolean }) | null)
            ?.webkitDisplayingFullscreen,
      );

    // downSeen: the current Esc press was seen going down, so its keyup is
    // already accounted for.
    // ignoreNextKeyUp: fullscreen was just left, so a keyup from the Esc that
    // left it must not close the video. It expires after a short moment so it
    // can never swallow the second Esc.
    let downSeen = false;
    let ignoreNextKeyUp = false;
    let ignoreTimer: ReturnType<typeof setTimeout> | undefined;

const onFullscreenChange = () => {
  if (!isFullscreen()) {
    ignoreNextKeyUp = true;

    if (ignoreTimer) clearTimeout(ignoreTimer);

    ignoreTimer = setTimeout(() => {
      ignoreNextKeyUp = false;

      // Remove focus from the native video control
      // so the next Esc reaches the modal.
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
    }, 300);
  }
};

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (e.repeat) return;
      downSeen = true;
      ignoreNextKeyUp = false;
      if (isFullscreen()) {
        // Esc in fullscreen only leaves fullscreen.
        if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
        return;
      }
      // Esc in the normal view closes the video, even if the native
      // controls / fullscreen button currently hold focus.
      e.preventDefault();
      e.stopPropagation();
      close();
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;

      if (downSeen) {
        downSeen = false;
        return;
      }

      // Keyup with no keydown seen: the browser swallowed the keydown.
      // If it belongs to the Esc that just left fullscreen, ignore it.
      if (ignoreNextKeyUp) {
        ignoreNextKeyUp = false;
        return;
      }
      if (isFullscreen()) return;

      close();
    };

    // On the window and in the capture phase, so the key is seen before
    // anything inside the page (e.g. the video's own controls) can stop it.
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("keyup", onKeyUp, true);
    document.addEventListener("fullscreenchange", onFullscreenChange);
    document.addEventListener("webkitfullscreenchange", onFullscreenChange);
    videoRef.current?.play().catch(() => {});
    return () => {
      if (ignoreTimer) clearTimeout(ignoreTimer);
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("keyup", onKeyUp, true);
      document.removeEventListener("fullscreenchange", onFullscreenChange);
      document.removeEventListener("webkitfullscreenchange", onFullscreenChange);
    };
  }, [playing]);

  const close = () => {
    videoRef.current?.pause();
    setPlaying(false);
    triggerRef.current?.focus();
  };

  return (
    <section
      aria-labelledby="legends-title"
      /* Phones: the section fills its screen (page.tsx), the card taking all
         the height the heading leaves. From sm up as designed. */
      className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col px-5 py-6 sm:block sm:px-10 sm:py-14 lg:px-14"
    >
      <h2
        id="legends-title"
        className="text-center text-[clamp(1.3rem,6vw,1.75rem)] font-extrabold leading-[1.3] tracking-[-0.01em] text-white sm:text-[clamp(1.5rem,2.6vw,2.25rem)]"
      >
        {heading}
      </h2>

      <div
        className={`relative mt-5 flex w-full flex-1 flex-col overflow-hidden rounded-[16px] bg-ink-850 sm:mt-14 sm:block sm:aspect-[1200/648] sm:rounded-[20px] ${
          /* On a phone the card is the poster plus a short row of copy under
             it, about half the height it used to take. */
          playing ? "aspect-[16/10]" : ""
        }`}
      >
        {playing ? (
          <>
            <video
              ref={videoRef}
              src={VIDEO_SRC}
              controls
              playsInline
              autoPlay
              className="legends-video h-full w-full bg-black object-contain"
            />
            <button
              type="button"
              onClick={close}
              aria-label="Close video"
              className="absolute right-4 top-4 z-10 inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-black/60 text-white backdrop-blur transition hover:border-accent hover:bg-accent"
            >
              <X className="h-5 w-5" />
            </button>
          </>
        ) : (
          <>
            {/* An uploaded poster is never cropped: it is shown whole at every
                size, over a bright blurred copy of itself that fills any spare
                edge, so a poster of another shape shows no dark strips. On a
                phone the box is tall, so the poster sits at the top. */}
            {/* Phones: the poster on its own, nothing laid over the face; the
                copy sits under it. From sm up the copy is laid over the
                poster's right side, as before. */}
            <div className="relative min-h-[56vw] w-full flex-1 sm:absolute sm:inset-0 sm:min-h-0">
            {featured?.posterSrc && <ImageBackdrop src={POSTER_SRC} tone="bright" />}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={optimizedImageUrl(POSTER_SRC, 1920)}
              alt={
                featured
                  ? `${FEATURED.programme}${FEATURED.legend ? ` with ${FEATURED.legend}` : ""}`
                  : "Senior ophthalmology consultant introducing the Legends of Medicine mentorship cohorts"
              }
              className={`absolute inset-0 h-full w-full ${featured?.posterSrc ? "object-contain object-center" : "object-cover"}`}
            />

            {/* Scrim — heaviest on the right so the overlay copy stays legible;
                from the bottom on phones, where the copy sits there. A course's own
                poster gets a light one from sm up, so the picture is not blacked
                out on the right; the copy carries a soft shadow instead. */}
            <div
              aria-hidden
              className={`pointer-events-none absolute inset-0 bg-[linear-gradient(to_top,rgba(0,0,0,0.35)_0%,rgba(0,0,0,0)_35%)] ${
                featured?.posterSrc
                  ? "sm:bg-[linear-gradient(to_left,rgba(0,0,0,0.55)_0%,rgba(0,0,0,0.4)_22%,rgba(0,0,0,0.15)_45%,rgba(0,0,0,0)_65%)]"
                  : "sm:bg-[linear-gradient(to_left,rgba(0,0,0,0.97)_0%,rgba(0,0,0,0.9)_20%,rgba(0,0,0,0.55)_45%,rgba(0,0,0,0.12)_75%,rgba(0,0,0,0)_92%)]"
              }`}
            />

            <span className="absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-[11px] font-medium text-black sm:right-8 sm:top-8 sm:px-4 sm:py-2 sm:text-[13px]">
              <Sparkle className="h-3 w-3 fill-black sm:h-3.5 sm:w-3.5" aria-hidden />
              Featured Programme
            </span>
            </div>

            <div className={`relative flex w-full flex-col items-start px-4 pb-4 pt-3.5 text-left sm:absolute sm:inset-0 sm:left-auto sm:max-w-[26rem] sm:items-center sm:justify-center sm:px-10 sm:pb-0 sm:pt-0 sm:text-center ${featured?.posterSrc ? "sm:[text-shadow:0_2px_14px_rgba(0,0,0,0.75)]" : ""}`}>
              <h3 className="font-serif text-[clamp(19px,5.6vw,23px)] font-medium leading-[1.25] text-white sm:text-[clamp(1.5rem,2.6vw,2.25rem)]">
                {FEATURED.programme}
              </h3>
              <span className="mt-5 hidden h-px w-6 bg-white/70 sm:block" aria-hidden />
              {FEATURED.legend && (
              <p className="mt-1 text-[clamp(13px,3.8vw,15px)] text-white/70 sm:mt-5 sm:text-sm">
                with <span className="font-semibold text-white">{FEATURED.legend}</span>
              </p>
              )}
              {VIDEO_SRC && (
              <button
                ref={triggerRef}
                type="button"
                onClick={() => {
                  setPlaying(true);
                  // Your Match: this programme's film was played.
                  if (featured?.slug) trackActivity({ k: "video", slug: featured.slug, name: FEATURED.programme });
                }}
                aria-label={`Play ‘${FEATURED.cta}’ for ${FEATURED.programme}${FEATURED.legend ? ` with ${FEATURED.legend}` : ""}.`}
                className="mt-3 inline-flex items-center gap-2 whitespace-nowrap rounded-[10px] border border-white/25 bg-black/40 px-4 py-2.5 text-[clamp(14px,4vw,16px)] font-medium text-white backdrop-blur-sm transition sm:mt-6 sm:gap-2.5 sm:px-6 sm:py-3 sm:text-[15px] sm:hover:border-accent sm:hover:bg-accent"
              >
                <Play className="h-4 w-4" aria-hidden />
                {FEATURED.cta}
              </button>
              )}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
