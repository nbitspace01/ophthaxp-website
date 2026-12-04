"use client";

import { useEffect, useState } from "react";
import type { HeroImage } from "@/lib/courses";
import { optimizedImageUrl } from "@/lib/imageUrl";

/** How long each Legend stays before the next one fades in. */
const HOLD_MS = 3500;

/**
 * The phone hero's portrait: one Legend at a time on the right of the
 * headline, cross-fading to the next Legend on a timer. Same box, crop and
 * fades as the single portrait it replaces — only the face changes.
 *
 * Every Legend switched on for the hero in the admin takes a turn, in the
 * admin's order. With reduced motion it stays on the first one.
 */
export function HeroMobilePortrait({ legends }: { legends: HeroImage[] }) {
  const [active, setActive] = useState(0);
  const count = legends.length;

  useEffect(() => {
    if (count <= 1) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(() => {
      if (!document.hidden) setActive((i) => (i + 1) % count);
    }, HOLD_MS);
    return () => window.clearInterval(id);
  }, [count]);

  if (count === 0) return null;

  return (
    <div aria-hidden className="pointer-events-none absolute right-0 top-0 h-[clamp(320px,108vw,460px)] w-[62%] sm:hidden">
      {legends.map((img, i) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={`${img.src}-${i}`}
          src={optimizedImageUrl(img.src, 640)}
          alt=""
          loading={i === 0 ? "eager" : "lazy"}
          className={`absolute inset-0 h-full w-full object-cover object-top transition-opacity duration-1000 ease-in-out ${
            i === active ? "opacity-100" : "opacity-0"
          }`}
        />
      ))}
      <span className="absolute inset-0 bg-gradient-to-r from-black via-black/30 to-transparent" />
      <span className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black to-transparent" />
    </div>
  );
}
