import { Check } from "lucide-react";
import type { VufProgress } from "./PracticeGrowthCalculator";

const STEPS: { key: keyof VufProgress; text: string }[] = [
  { key: "specialisation", text: "Pick specialisation" },
  { key: "location", text: "Set location" },
  { key: "outlook", text: "Generate outlook" },
];

/**
 * Visualise your future's three steps, above the first field in the phone
 * panel. All grey to begin with; each one turns terracotta the moment it is
 * done — a specialisation chosen, a valid location set, an outlook generated —
 * so the reader sees what is left at a glance.
 */
export function VufSteps({ progress }: { progress: VufProgress }) {
  return (
    <ol aria-label="How it works" className="mb-1 grid grid-cols-3 gap-1.5">
      {STEPS.map(({ key, text }, i) => {
        const done = progress[key];
        return (
          <li
            key={key}
            className={`flex flex-col gap-1 rounded-xl px-2.5 py-2 ring-1 transition-colors duration-300 ${
              done ? "bg-accent/15 ring-accent/40" : "bg-white/[0.04] ring-white/10"
            }`}
          >
            <span
              className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-[10.5px] font-bold tabular-nums transition-colors duration-300 ${
                done ? "bg-accent text-white" : "bg-white/10 text-white/70"
              }`}
            >
              {done ? <Check className="h-3 w-3" strokeWidth={3} aria-hidden /> : i + 1}
            </span>
            <span
              className={`text-[clamp(10.5px,3vw,12px)] font-medium leading-snug ${
                done ? "text-white" : "text-white/60"
              }`}
            >
              {text}
              <span className="sr-only">{done ? " — done" : " — to do"}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
