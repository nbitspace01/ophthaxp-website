"use client";

import { useEffect, useRef, useState } from "react";

const INTERVAL_MS = 2500;

/** Rotates through `phrases` (the admin's hero taglines; the fallback ones otherwise). */
export function HeroRotatingText({ phrases }: { phrases: string[] }) {
  const [index, setIndex] = useState(0);
  const [leaving, setLeaving] = useState(-1);
  const [started, setStarted] = useState(false);
  const indexRef = useRef(0);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    const rotate = () => {
      setStarted(true);
      setLeaving(indexRef.current);
      indexRef.current = (indexRef.current + 1) % phrases.length;
      setIndex(indexRef.current);
    };

    const first = window.setTimeout(() => {
      rotate();
      timer.current = window.setInterval(rotate, INTERVAL_MS);
    }, 2000);

    return () => {
      window.clearTimeout(first);
      if (timer.current) window.clearInterval(timer.current);
    };
  }, []);

  return (
    <span className="relative inline-grid overflow-hidden align-top">
      {phrases.map((phrase, i) => {
        const isCurrent = i === index;
        const isLeaving = i === leaving;

        let cls = "hero-rotate-hidden";
        if (isCurrent) cls = started ? "hero-rotate-enter" : "";
        else if (isLeaving) cls = "hero-rotate-exit";

        return (
          <span
            key={phrase}
            aria-hidden={!isCurrent}
            className={`[grid-area:1/1] ${cls}`}
          >
            {phrase}
          </span>
        );
      })}
    </span>
  );
}
