"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import Image from "next/image";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronRight,
  Info,
  Layers,
  Loader2,
  LocateFixed,
  MapPin,
  Minus,
  Plus,
  Sparkles,
} from "lucide-react";
import { RoiSignupGate, type RoiQuota } from "@/components/RoiSignupGate";
import { saveOutlook } from "@/lib/outlookSnapshot";
import { trackActivity } from "@/lib/activity";
import { specialtyWords } from "@/lib/yourMatch";
import {
  practiceImpactPct,
  practiceRevenue,
  type PracticeProfile,
} from "@/lib/roiDerived";
import { CatchmentMap, type CatchmentPoint } from "./CatchmentMap";
import { ThemedSelect } from "./ThemedSelect";

interface Specialization {
  slug: string;
  label: string;
  avgSellingPriceInr: number;
  prevalencePct: number;
  factsBlurb: string | null;
}

/** Compact km2 label: one decimal below 10 so small circles don't read as "3". */
function formatSqKm(value: number): string {
  return value.toLocaleString("en-IN", {
    maximumFractionDigits: value < 10 ? 1 : 0,
  });
}

/** One row of the location typeahead — a place name and the pincode behind it. */
interface PlaceSuggestion {
  pincode: string;
  place: string;
  officeName: string;
  population: number;
  matchedOn: "place" | "pincode";
}

interface PincodeLookup {
  pincode: string;
  city?: string | null;
  district?: string | null;
  state?: string | null;
  region?: string | null;
  populationPerSqKm: number;
  areaSqKm?: number | null;
}

/** One pincode's share of the radius — what the "Additional Geographical Info" table shows. */
interface CatchmentContribution {
  pincode: string;
  office: string;
  /** Centre-to-centre; a large pincode can sit further away than the radius and still reach in. */
  distanceKm: number;
  /** Share of that pincode's PEOPLE inside the circle, not the share of its area. */
  exposurePct: number;
  totalPop: number;
  inCirclePop: number;
  /** Pincode centroid — the point distanceKm is measured to, and where the map
      plots it. Absent on an older backend, so the map filters for it. */
  lat?: number;
  lon?: number;
}

interface RoiResult {
  specialization: { slug: string; label: string };
  pincode: string;
  city: string | null;
  region: string | null;
  radiusKm: number;
  expectedPatients: number;
  serviceablePopulation: number;
  serviceablePopulationSource?: "catchment" | "density";
  pincodesInRadius?: number;
  breakdown?: CatchmentContribution[];
  /** Where the circle was centred: the population-weighted centroid, not the
      pincode's geometric centre. */
  center?: { lat: number; lon: number };
  prevalencePct: number;
  prevalenceCount: number;
  avgSellingPriceInr: number;
  projectedRevenue: number;
  impactPct: number;
  stature: string;
}

/** Fallback list used when the backend is unreachable — keeps the UI usable in dev. */
const FALLBACK_SPECIALIZATIONS: Specialization[] = [
  {
    slug: "cataract",
    label: "Cataract",
    avgSellingPriceInr: 50_000,
    prevalencePct: 10,
    factsBlurb:
      "Cataract is India's leading cause of blindness — over 9 million affected.",
  },
  {
    slug: "glaucoma",
    label: "Glaucoma",
    avgSellingPriceInr: 16_000,
    prevalencePct: 10,
    factsBlurb:
      "Over 11 million Indian adults live with glaucoma, sustaining steady demand for care.",
  },
  {
    slug: "phaco-refractive-surgery",
    label: "Phaco & Refractive Surgery",
    avgSellingPriceInr: 65_000,
    prevalencePct: 12,
    factsBlurb:
      "Cataract + refractive correction drive year-round volume across India.",
  },
];

// India Post tags every office with its type — S.O (sub office), H.O (head office),
// B.O (branch office), G.P.O, P.O. That is postal-network vocabulary, not part of the
// place name, so it is noise in a list of areas: "Karinkal S.O" is just Karinkal.
// Matched as a whole token only, and on the boundary rather than a lookbehind, which
// Safari below 16.4 rejects at parse time — a crash, not a missed match.
const POST_OFFICE_CODE = /(^|[\s,])(?:[BSHP]\.?O\.?|G\.?P\.?O\.?)(?=[\s,]|$)/gi;

/** Drop the India Post office-type code from a place name, for display only. */
function cleanAreaName(raw: string): string {
  const out = raw
    .replace(POST_OFFICE_CODE, "$1")
    .replace(/\s*,\s*/g, ", ")
    .replace(/\s{2,}/g, " ")
    .replace(/^[\s,]+|[\s,]+$/g, "");
  // Verified against all 19,312 names in pincode-geo.csv: none reduce to nothing.
  // The fallback is here so a future data quirk shows the raw name, never a blank cell.
  return out || raw;
}

/**
 * Coverage at the precision the table prints it, so rows that read the same
 * sort as the same. Without this, four rows all showing "100%" come back in an
 * order set by hundredths the reader cannot see — which looks like no sort ran.
 */
function shownCoverage(c: CatchmentContribution): number {
  return c.exposurePct >= 99.95 ? 100 : Math.round(c.exposurePct * 10) / 10;
}

/**
 * How the per-pincode rows can be ordered. Every question a reader actually has
 * of that table is a sort: which neighbour brings the most people, what the
 * radius only clips, how far it really reaches. Coverage ties break on
 * head-count, so equal bands lead with the pincodes that matter most.
 */
type Row = CatchmentContribution;
const COVERAGE_SORTS = [
  { key: "distance-asc", label: "Nearest first", compare: (a: Row, b: Row) => a.distanceKm - b.distanceKm },
  { key: "distance-desc", label: "Farthest first", compare: (a: Row, b: Row) => b.distanceKm - a.distanceKm },
  { key: "people-desc", label: "Most people", compare: (a: Row, b: Row) => b.inCirclePop - a.inCirclePop },
  { key: "people-asc", label: "Fewest people", compare: (a: Row, b: Row) => a.inCirclePop - b.inCirclePop },
  { key: "coverage-desc", label: "Highest coverage", compare: (a: Row, b: Row) => shownCoverage(b) - shownCoverage(a) || b.inCirclePop - a.inCirclePop },
  { key: "coverage-asc", label: "Lowest coverage", compare: (a: Row, b: Row) => shownCoverage(a) - shownCoverage(b) || b.inCirclePop - a.inCirclePop },
] as const;

type CoverageSortKey = (typeof COVERAGE_SORTS)[number]["key"];

/** Compact head-count for the suggestion rows: 1.4 L, 2.6 Cr. */
function formatPeopleShort(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return "—";
  if (n >= 1_00_00_000) return `${(n / 1_00_00_000).toFixed(1)} Cr`;
  if (n >= 1_00_000) return `${(n / 1_00_000).toFixed(1)} L`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(Math.round(n));
}

function formatINRShort(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return "₹0";
  if (n >= 1_00_00_000) return `₹${(n / 1_00_00_000).toFixed(2)} Cr`;
  if (n >= 1_00_000) return `₹${(n / 1_00_000).toFixed(2)} L`;
  return `₹${Math.round(n).toLocaleString("en-IN")}`;
}

function formatNumber(n: number): string {
  if (!Number.isFinite(n)) return "—";
  return Math.round(n).toLocaleString("en-IN");
}

/**
 * The ROI endpoints proxy a separate service, so a transport failure arrives
 * here as its raw Node error string ("read ECONNRESET", "fetch failed"). Those
 * say nothing to a surgeon sizing up a catchment — swap them for the one thing
 * that is actually true and actionable.
 */
function friendlyError(raw: string | null | undefined): string {
  const msg = (raw ?? "").trim();
  if (!msg) return "Something went wrong. Try again.";
  if (/ECONNRESET|ECONNREFUSED|ETIMEDOUT|ENOTFOUND|fetch failed|socket hang up|network/i.test(msg)) {
    return "Population data is unavailable right now. Try again in a moment.";
  }
  return msg;
}

/* ── presentational pieces of the ROI panel ───────────────────────────────
   Declared at module scope on purpose: defined inside the component they
   would be a fresh type on every render, so React would unmount and remount
   each slider mid-drag instead of updating it. */

/** Label + value chip that sits above every slider. */
function Field({
  htmlFor,
  label,
  hint,
  value,
}: {
  htmlFor: string;
  label: string;
  hint: string;
  value: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <label
        htmlFor={htmlFor}
        className="inline-flex items-center gap-1.5 whitespace-nowrap text-[clamp(12.5px,3.6vw,14px)] text-white sm:gap-2 sm:text-[14px]"
      >
        {label}
        <span
          className="group/info relative -m-1 inline-flex cursor-help rounded-full p-1 outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
          tabIndex={0}
          role="button"
          aria-label="More information"
          onClick={(e) => e.preventDefault()}
        >
          <Info className="h-3.5 w-3.5 text-white" aria-hidden />
          <span className="pointer-events-none absolute left-1/2 top-full z-50 mt-2 w-max max-w-[15rem] -translate-x-1/2 rounded-lg border border-white/10 bg-black/90 px-3 py-1.5 text-[11px] font-medium leading-snug text-white/70 opacity-0 shadow-lg backdrop-blur transition duration-200 group-hover/info:opacity-100 group-focus/info:opacity-100">
            {hint}
          </span>
        </span>
        <span className="sr-only">{hint}</span>
      </label>
      <span className="inline-flex h-6 items-center rounded-md bg-ink-600 px-2.5 text-[13px] font-semibold tabular-nums text-white focus-within:bg-ink-500">
        {value}
      </span>
    </div>
  );
}

/**
 * The number inside a value chip, typed as well as dragged. Keystrokes are held
 * in a draft string rather than pushed through the number on every one: parsing
 * mid-word would fight the reader ("30" is not 3 then 0 to them), and
 * reformatting under the caret would move it. The draft commits on blur or
 * Enter, and Escape throws it away.
 *
 * Only the range is enforced on what was typed, not the slider's step — someone
 * who types 3,250 means 3,250.
 */
function ValueInput({
  value,
  min,
  max,
  onChange,
  ariaLabel,
  prefix,
  suffix,
}: {
  value: number | null;
  min: number;
  max: number;
  onChange: (n: number | null) => void;
  ariaLabel: string;
  prefix?: React.ReactNode;
  suffix?: React.ReactNode;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const text = draft ?? (value === null ? "" : formatNumber(value));

  const commit = (raw: string) => {
    setDraft(null);
    const digits = raw.replace(/\D/g, "");
    onChange(digits === "" ? null : Math.min(max, Math.max(min, Number(digits))));
  };

  // Sized to its own text, so the chip hugs the number as it did when it was
  // static. Commas are narrower than the tabular digits they sit between.
  const ch = Array.from(text).reduce((w, c) => w + (c === "," ? 0.42 : 1), 0);

  return (
    <>
      {prefix}
      <input
        type="text"
        inputMode="numeric"
        aria-label={ariaLabel}
        value={text}
        placeholder="—"
        // The outline is killed inline because globals.css rings every focused
        // input, and a utility class only ties on specificity with it. The chip
        // lights up instead — a ring around a number inside a chip reads as a
        // second control.
        style={{ width: `${Math.max(1, ch)}ch`, outline: "none" }}
        onChange={(e) => setDraft(e.target.value.replace(/[^\d,]/g, ""))}
        onFocus={(e) => e.currentTarget.select()}
        onBlur={(e) => commit(e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            e.currentTarget.blur();
          } else if (e.key === "Escape") {
            setDraft(null);
            e.currentTarget.blur();
          }
        }}
        className="bg-transparent text-right font-semibold tabular-nums text-white placeholder:font-normal placeholder:text-[#6E6E6E]"
      />
      {suffix}
    </>
  );
}

/**
 * The unit beside a value chip's number — "Km", "₹" — greyed as in the Figma.
 * The rupee sign leads, as it does in prose; a measure or a count follows.
 */
function Unit({ children, side }: { children: React.ReactNode; side: "left" | "right" }) {
  return (
    <span className={`font-normal text-[#A5A5A5] ${side === "left" ? "mr-1.5" : "ml-1.5"}`}>
      {children}
    </span>
  );
}

/**
 * How hard the track's curve bends. The value is not the position: a slider
 * running to 40,000 outpatients spends most of itself on numbers nobody has,
 * while every answer a real practice would give is crushed into its first
 * centimetre. Bending it exponentially hands the low end most of the track and
 * lets the high end pass quickly — 3 is steep enough to feel, gentle enough
 * that the top still moves in useful increments.
 */
const CURVE = 3;
/** Positions per track. Fine enough that the knob lands where the pointer did. */
const STEPS = 1000;

/** Track position (0..1) to the value under it. */
function valueAt(position: number, min: number, max: number) {
  return min + (max - min) * (Math.expm1(CURVE * position) / Math.expm1(CURVE));
}

/**
 * The increment to land on at a given value. One fixed step cannot serve a bent
 * track: 500 outpatients is a sensible jump at 30,000 and a useless one at 300.
 * Stepping by a tenth of the value's own magnitude keeps about three
 * significant digits the whole way up — 10 at 300, 100 at 3,000, 1,000 at
 * 30,000 — and never goes finer than the control's own step, which is a floor
 * rather than the increment now.
 */
function stepAt(value: number, floor: number) {
  const magnitude = 10 ** Math.floor(Math.log10(Math.abs(value) || 1));
  return Math.max(floor, magnitude / 10);
}

/** Value to where its knob sits (0..1). The inverse of `valueAt`. */
function positionOf(value: number, min: number, max: number) {
  const frac = Math.min(1, Math.max(0, (value - min) / (max - min)));
  return Math.log1p(frac * Math.expm1(CURVE)) / CURVE;
}

/**
 * Native range input dressed as the Figma's track: a bar that fades out toward
 * the left, ending in a cap concentric with a white knob, over tick marks that
 * show through the part not yet covered.
 *
 * The bar and the knob are drawn as elements rather than as the input's track
 * and thumb pseudo-elements — see .roi-fill in globals.css for why the cap
 * cannot be a percentage-width background. The input itself stays on top and
 * keeps every native behaviour; only its own paint is gone.
 */
function Slider({
  id,
  min,
  max,
  step,
  value,
  onChange,
  fill,
  valueText,
}: {
  id: string;
  min: number;
  max: number;
  step: number;
  value: number | null;
  onChange: (n: number) => void;
  fill: string;
  valueText: string;
}) {
  // A control can still be cleared back to nothing: the knob rests at the low
  // end and the bar is faded back, which reads as untouched rather than as a
  // deliberate minimum.
  const unset = value === null;
  const shown = value ?? min;
  // Rounded before it reaches an attribute: the raw double differs in its last
  // bit between the server and the browser, which React reports as a hydration
  // mismatch. Four places is finer than a pixel on any width this renders at.
  const frac = Math.round(positionOf(shown, min, max) * 10000) / 10000;

  /** Land a value on the grid its own size warrants, inside the range. */
  const snap = (n: number) => {
    const grid = stepAt(n, step);
    return Math.min(max, Math.max(min, min + Math.round((n - min) / grid) * grid));
  };

  return (
    <div
      className="roi-slider"
      data-unset={unset || undefined}
      style={{ "--frac": frac, "--roi-fill": fill } as React.CSSProperties}
    >
      <div className="roi-ticks" aria-hidden>
        {Array.from({ length: 8 }).map((_, i) => (
          <span key={i} />
        ))}
      </div>
      <div className="roi-fill" aria-hidden />
      <div className="roi-thumb" aria-hidden>
        {/* Two facing arrows, the Figma's grip. */}
        <svg viewBox="0 0 18 9" className="h-[9px] w-[18px]" fill="#8B8B8B">
          <path d="M0.4 4.5 7.8 0.3V8.7Z" />
          <path d="M17.6 4.5 10.2 0.3V8.7Z" />
        </svg>
      </div>
      <input
        id={id}
        type="range"
        // The input measures the track, not the number: 0..STEPS of travel that
        // `valueAt` bends into a value. Its own value would climb in a straight
        // line, which is the thing being got rid of.
        min={0}
        max={STEPS}
        step={1}
        value={Math.round(frac * STEPS)}
        aria-valuetext={unset ? "not set" : valueText}
        onChange={(e) =>
          onChange(snap(valueAt(Number(e.target.value) / STEPS, min, max)))
        }
        // A press that lands exactly where the knob already is fires no change
        // event, so an untouched slider would stay unanswered even though the
        // reader just chose its minimum. Commit the shown value on release too.
        onPointerUp={() => onChange(shown)}
        // Keys move by the increment for wherever the knob is, rather than by
        // one position, which at the dense end of the curve would round back to
        // where it started. Tab is not among them: moving through a control is
        // not answering it.
        onKeyDown={(e) => {
          const unit = stepAt(shown, step);
          const by =
            e.key === "ArrowRight" || e.key === "ArrowUp"
              ? unit
              : e.key === "ArrowLeft" || e.key === "ArrowDown"
                ? -unit
                : e.key === "PageUp"
                  ? unit * 10
                  : e.key === "PageDown"
                    ? -unit * 10
                    : null;
          const next =
            by !== null
              ? shown + by
              : e.key === "Home"
                ? min
                : e.key === "End"
                  ? max
                  : null;
          if (next === null) return;
          e.preventDefault();
          onChange(snap(next));
        }}
        className="roi-range"
      />
    </div>
  );
}

/**
 * The standing figure from the Figma, at its own 15×24 geometry. The two arm
 * strokes reach a hair past the box on each side; the viewport clips them, as
 * the Figma's own clip path does.
 */
const FIGURE_HEAD =
  "M5.2678 2.25C5.2678 1.6532 5.5029 1.0809 5.9216 0.659C6.3402 0.237 6.9079 0 7.4999 0C8.0919 0 8.6597 0.237 9.0783 0.659C9.4969 1.0809 9.7321 1.6532 9.7321 2.25C9.7321 2.8467 9.4969 3.419 9.0783 3.8409C8.6597 4.2629 8.0919 4.5 7.4999 4.5C6.9079 4.5 6.3402 4.2629 5.9216 3.8409C5.5029 3.419 5.2678 2.8467 5.2678 2.25Z";
const FIGURE_BODY =
  "M7.1279 16.5V22.5C7.1279 23.3296 6.4629 24 5.6398 24C4.8167 24 4.1517 23.3296 4.1517 22.5V12.0421L2.8217 14.2734C2.3985 14.9812 1.4824 15.2109 0.7802 14.7843C0.078 14.3578 -0.1498 13.4343 0.2734 12.7265L2.9845 8.1796C3.7936 6.825 5.2445 5.9953 6.8117 5.9953H8.1928C9.76 5.9953 11.2109 6.825 12.02 8.1796L14.7311 12.7265C15.1543 13.4343 14.9264 14.3578 14.2242 14.7843C13.522 15.2109 12.6059 14.9812 12.1828 14.2734L10.8481 12.0421V22.5C10.8481 23.3296 10.1831 24 9.36 24C8.5369 24 7.8719 23.3296 7.8719 22.5V16.5H7.1279Z";

/** One figure, greyed like the other units, marking a chip as a headcount. */
function PeopleUnit() {
  return (
    <span className="ml-1.5 inline-flex text-[#A5A5A5]" aria-hidden>
      <svg viewBox="0 0 15 24" className="h-[13px] w-[8.5px]" fill="currentColor">
        <path d={FIGURE_HEAD} />
        <path d={FIGURE_BODY} />
      </svg>
    </span>
  );
}

/** Ten figures, the first `filled` of them solid and the rest faded back. */
function FigureRow({ filled, tone }: { filled: number; tone: "accent" | "white" }) {
  return (
    <div className="mt-2.5 flex gap-[2px] sm:gap-1.5" aria-hidden>
      {Array.from({ length: 10 }).map((_, i) => (
        <svg
          key={i}
          viewBox="0 0 15 24"
          className={`h-4 w-[clamp(6px,2.2vw,10px)] shrink-0 sm:h-5 sm:w-[13px] ${
            tone === "accent" ? "text-accent" : "text-white"
          } ${i < filled ? "" : "opacity-30"}`}
          fill="currentColor"
        >
          <path d={FIGURE_HEAD} />
          <path d={FIGURE_BODY} />
        </svg>
      ))}
    </div>
  );
}

/**
 * The dial face, to the Figma geometry scaled into a 234×118 box: centre
 * (117, 117), radius 105, a 20-wide band, cut flat at the centre line — which is
 * what makes the hub a half-disc and squares off the ends of the arc. Declared
 * at module scope because both the track and the reading are the same arc drawn
 * twice.
 */
const GAUGE_ARC = "M12 117A105 105 0 0 1 222 117";

/** Half-circle tick gauge for the impact figure, with the reading on its face. */
function ImpactGauge({ pct }: { pct: number }) {
  const value = Math.min(100, Math.max(0, pct));
  // Rounded before it reaches an attribute: the raw double differs in its last
  // bit between the server and the browser engines, which React reports as a
  // hydration mismatch.
  const filled = Math.round(value * 100) / 100;
  // 0% points the needle at the left end of the arc, 100% at the right end.
  const angle = Math.round((filled * 1.8 - 90) * 100) / 100;

  return (
    <div className="relative mx-auto w-full max-w-[234px]">
      <svg
        viewBox="0 0 234 118"
        className="w-full"
        role="img"
        aria-label={`${pct.toFixed(2)} percent of local burden addressed`}
      >
        {/* The ticks are one dashed path, not eighty <line> elements: a 20-wide
            band broken every 2 units is the same picture for a fraction of the
            DOM, and it stays evenly spaced at any width. */}
        <path
          d={GAUGE_ARC}
          fill="none"
          stroke="#FFFFFF"
          strokeOpacity={0.22}
          strokeWidth={20}
          strokeDasharray="2 2"
        />
        {/* The reading, drawn solid over the ticks. pathLength renames the arc's
            length to 100, so the dash array below is literally the percentage —
            no arc-length arithmetic, and it cannot drift from the needle. */}
        <path
          d={GAUGE_ARC}
          fill="none"
          stroke="#2563EB"
          strokeWidth={20}
          pathLength={100}
          strokeDasharray={`${filled} 100`}
        />
        <circle cx="117" cy="117" r="17" fill="#FF383C" />
        <circle cx="117" cy="117" r="7.5" fill="#A5A5A5" />
        {/* Needle over the hub, as in the Figma: grey shaft, blue tip. */}
        <g transform={`rotate(${angle} 117 117)`}>
          <line
            x1="117"
            y1="112"
            x2="117"
            y2="86"
            stroke="#A5A5A5"
            strokeWidth={2}
            strokeLinecap="round"
          />
          <line
            x1="117"
            y1="92"
            x2="117"
            y2="86"
            stroke="#2563EB"
            strokeWidth={2}
            strokeLinecap="round"
          />
        </g>
      </svg>
      <p className="pointer-events-none absolute inset-x-0 top-[55%] -translate-y-1/2 text-center text-[clamp(1.5rem,2.4vw,1.875rem)] font-semibold tabular-nums text-white">
        {pct ? `${pct.toFixed(2)}%` : "—"}
      </p>
    </div>
  );
}

interface Props {
  defaultSpecialty?: string;
  /** Retained for backward compatibility — unused in the new ROI model. */
  courseTuitionInr?: number;
  /** Course slug used as an extra hint for prefill matching. */
  courseSlug?: string;
  /** Course name used as an extra hint for prefill matching. */
  courseName?: string;
  ctaHref?: string;
  onCtaClick?: () => void;
  lockSpecialty?: boolean;
  compact?: boolean;
  defaultPincode?: string;
  defaultRadiusKm?: number;
  defaultExpectedPatients?: number;
  /**
   * Two screens instead of one, for the phone's Visualise your future panel:
   * the inputs first, then — as soon as an outlook comes back — the outlook on
   * its own screen (numbers first, then the map), with "Edit inputs" to go
   * back. Off everywhere else, which keeps the side-by-side layout.
   */
  stepFlow?: boolean;
  /**
   * Shown above the first field (the inputs screen only, in step flow). A
   * function gets how far the reader has got, so a step list can light each
   * step as it is done.
   */
  inputsIntro?: React.ReactNode | ((progress: VufProgress) => React.ReactNode);
  /** Override the bottom CTA label. Defaults differ by mode:
   *  - link mode (no onCtaClick): "Know more"
   *  - button mode (onCtaClick set): "Speak to Legends of Medicine Concierge" */
  ctaLabel?: string;
}

/**
 * Pick the ROI specialization that best matches the course context. The course
 * taxonomy ("cornea-ocular-surface", "phaco-refractive-surgery", …) does not
 * line up 1:1 with the ROI specialization slugs from the backend ("cataract",
 * "glaucoma", …), so try exact-slug first and then fall back to substring
 * matching across the course's specialty / slug / name. Returns null when
 * nothing matches so the caller can keep its own default.
 */
function pickBestSpecMatch(
  specs: Specialization[],
  hints: { specialty?: string; courseSlug?: string; courseName?: string },
): string | null {
  if (specs.length === 0) return null;
  const haystack = [hints.specialty, hints.courseSlug, hints.courseName]
    .filter(Boolean)
    .map((s) => String(s).toLowerCase())
    .join(" ");
  if (!haystack) return null;

  const exact = specs.find(
    (s) => s.slug.toLowerCase() === hints.specialty?.toLowerCase(),
  );
  if (exact) return exact.slug;

  // Substring match in either direction — handles e.g. course slug
  // "corneal-transplant" → ROI spec "cornea", or course specialty
  // "phaco-refractive-surgery" matching itself, or label "Cataract" appearing
  // in the course name. Score by longest token hit so "cornea" beats "ear".
  let best: { slug: string; score: number } | null = null;
  for (const s of specs) {
    const slugLc = s.slug.toLowerCase();
    const labelLc = s.label.toLowerCase();
    const candidates = [slugLc, labelLc, ...slugLc.split("-"), ...labelLc.split(/\s+/)];
    for (const tok of candidates) {
      if (tok.length < 4) continue; // skip noise like "and", "of"
      if (haystack.includes(tok)) {
        const score = tok.length;
        if (!best || score > best.score) best = { slug: s.slug, score };
      }
    }
  }
  return best?.slug ?? null;
}

/**
 * What the panel opens on when the caller pre-fills nothing. Only the practice
 * profile is seeded — plausible mid-range numbers the reader adjusts rather
 * than types from scratch.
 *
 * Specialization and location are deliberately absent. Those two say who the
 * reader is and where they practise; seeding them puts an answer in their
 * mouth and, worse, makes the first outlook look like a projection about them
 * when it is really about a cataract surgeon in Nariman Point.
 */
const DEFAULTS = {
  radiusKm: 7,
  annualOutpatients: 3_000,
  opFeeInr: 500,
  annualInpatients: 300,
  ipFeeInr: 75_000,
} as const;

/** Where the answers wait while the reader logs in from the wall (this browser only). */
const VUF_DRAFT_KEY = "lom.vuf.draft";
/** A kept copy older than this is ignored: they have moved on. */
const VUF_DRAFT_MAX_AGE_MS = 60 * 60 * 1000;

/** Which of the three steps the reader has done. */
export type VufProgress = {
  specialisation: boolean;
  location: boolean;
  outlook: boolean;
};

/**
 * Whether answers are waiting for this page from the signup wall — so a phone
 * panel that holds the calculator can open itself when the reader comes back
 * from logging in, instead of leaving the answers in a closed panel.
 */
export function hasVufDraft(path: string): boolean {
  try {
    const raw = window.localStorage.getItem(VUF_DRAFT_KEY);
    if (!raw) return false;
    const d = JSON.parse(raw) as Partial<VufDraft>;
    return (
      d.path === path &&
      Number.isFinite(d.savedAt) &&
      Date.now() - (d.savedAt as number) <= VUF_DRAFT_MAX_AGE_MS
    );
  } catch {
    return false;
  }
}

/**
 * The phone panel's answers and outlook, kept on this device.
 *
 * The panel unmounts the calculator when it closes, the phone's Back button
 * leaves the page, and a phone closes the browser tab whenever it likes —
 * every one of those used to throw away everything typed and the outlook it
 * produced. Kept here (per page, in localStorage so a closed tab does not lose
 * it), they are put back the next time the panel opens, outlook included,
 * without asking the server again. Older than a week, it is let go.
 */
const VUF_SESSION_KEY = "lom.vuf.session";
const VUF_SESSION_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

type VufSession = Omit<VufDraft, "savedAt"> & {
  savedAt: number;
  view: "inputs" | "outlook";
  result: RoiResult | null;
  pinLookup: PincodeLookup | null;
  /** The specialisation list, so the chosen one is named straight away. */
  specs: Specialization[];
  /** The inputs `result` was computed from, so it is not asked for again. */
  calcKey: string | null;
};

/**
 * Forget this page's kept answers and outlook — for when the reader closes the
 * phone panel themselves (X, a tap outside, a swipe down): closing means done,
 * so it opens fresh next time. The signup wall's copy goes too, or the panel
 * would reopen itself on the next visit.
 */
export function clearVufSaved(path: string): void {
  try {
    window.localStorage.removeItem(`${VUF_SESSION_KEY}:${path}`);
    const raw = window.localStorage.getItem(VUF_DRAFT_KEY);
    if (raw && (JSON.parse(raw) as Partial<VufDraft>).path === path) {
      window.localStorage.removeItem(VUF_DRAFT_KEY);
    }
  } catch {
    /* storage blocked: nothing was kept */
  }
}

/** True when the element is actually laid out (not inside display:none). */
function isRendered(el: HTMLElement | null): boolean {
  return !!el && el.getClientRects().length > 0;
}

type VufDraft = {
  path: string;
  savedAt: number;
  specSlug: string;
  locationQuery: string;
  pincode: string;
  radiusKm: number | null;
  annualOutpatients: number | null;
  opFeeInr: number | null;
  annualInpatients: number | null;
  ipFeeInr: number | null;
  hasGenerated: boolean;
};

export function PracticeGrowthCalculator({
  defaultSpecialty,
  courseSlug,
  courseName,
  ctaHref = "#get-started",
  onCtaClick,
  lockSpecialty = false,
  compact = false,
  defaultPincode,
  defaultRadiusKm,
  defaultExpectedPatients = 300,
  ctaLabel,
  stepFlow = false,
  inputsIntro,
}: Props) {
  /** Which of the two screens is showing, when `stepFlow` is on. */
  const [view, setView] = useState<"inputs" | "outlook">("inputs");
  /** The phone's pincode list shows the first few rows until asked for all. */
  const [showAllPins, setShowAllPins] = useState(false);
  const onInputs = stepFlow && view === "inputs";
  const onOutlook = stepFlow && view === "outlook";
  // Unique per instance: the calculator can be on screen twice at once (the
  // homepage section and the phone's Visualise your future sheet), and a
  // repeated id would send a label tap to the other copy's field.
  const idBase = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const gid = (name: string) => `${name}-${idBase}`;
  const [specs, setSpecs] = useState<Specialization[]>([]);
  // The caller wins where it has an opinion — a course page passes its own
  // specialty, which is that page's subject rather than a guess. Where it says
  // nothing these stay empty and the reader answers them; `missing` below keeps
  // the outlook button shut until they have.
  const [specSlug, setSpecSlug] = useState<string>(defaultSpecialty ?? "");
  const [pincode, setPincode] = useState<string>(defaultPincode ?? "");
  const [radiusKm, setRadiusKm] = useState<number | null>(
    defaultRadiusKm != null ? Math.max(1, defaultRadiusKm) : DEFAULTS.radiusKm,
  );

  // Practice profile. The backend ROI model has no fee inputs, so revenue is
  // derived here from what the reader actually sets (see `projectedRevenue`
  // below); the backend still owns population and disease burden.
  //
  // These open on DEFAULTS rather than empty, so the outlook button is live on
  // arrival. Null stays meaningful: a control cleared back to nothing is still
  // "not answered", and the button shuts again until it is.
  const [annualOutpatients, setAnnualOutpatients] = useState<number | null>(
    DEFAULTS.annualOutpatients,
  );
  const [opFeeInr, setOpFeeInr] = useState<number | null>(DEFAULTS.opFeeInr);
  const [annualInpatients, setAnnualInpatients] = useState<number | null>(
    DEFAULTS.annualInpatients,
  );
  const [ipFeeInr, setIpFeeInr] = useState<number | null>(DEFAULTS.ipFeeInr);

  // What we send the backend as "patients treated". Its contract caps this at
  // 2000, so clamp rather than pass the raw annual volume and risk a 400.
  const expectedPatients = useMemo(
    () => Math.max(10, Math.min(2000, Math.round(annualInpatients ?? 0))),
    [annualInpatients],
  );

  /**
   * The four answers, in one object.
   *
   * Sent with the calculation as well as drawn, because the route saves the
   * outlook against the account and the account's copy is the one the
   * dashboard shows. Without these it would save the backend's figures, which
   * are a different question's answer — see `roiDerived.ts`.
   */
  const practice: PracticeProfile = useMemo(
    () => ({
      annualOutpatients: annualOutpatients ?? 0,
      opFeeInr: opFeeInr ?? 0,
      annualInpatients: annualInpatients ?? 0,
      ipFeeInr: ipFeeInr ?? 0,
    }),
    [annualOutpatients, opFeeInr, annualInpatients, ipFeeInr],
  );

  const [pinLookup, setPinLookup] = useState<PincodeLookup | null>(null);
  const [pinError, setPinError] = useState<string | null>(null);
  const [pinLoading, setPinLoading] = useState(false);

  // ─── location box: one field for a pincode OR a place name ────────────────
  // Digits keep the original behaviour (typed straight into `pincode`); letters
  // run the place typeahead, and picking a row fills `pincode` for us — so
  // everything downstream still keys off a 6-digit pincode exactly as before.
  const [locationQuery, setLocationQuery] = useState<string>(defaultPincode ?? "");
  const [places, setPlaces] = useState<PlaceSuggestion[]>([]);
  const [placesOpen, setPlacesOpen] = useState(false);
  const [placesLoading, setPlacesLoading] = useState(false);
  const [highlight, setHighlight] = useState(-1);
  // The query values we wrote ourselves — the prefilled default, and the label
  // written after a pick — neither of which should open a dropdown. Held as a
  // value to compare against rather than a flag to consume, because Strict Mode
  // double-invokes the mount effect and a one-shot flag leaks the second run.
  const selfSetQuery = useRef<string>(defaultPincode ?? "");
  const locationBoxRef = useRef<HTMLDivElement | null>(null);

  const [result, setResult] = useState<RoiResult | null>(null);
  /**
   * Whether the reader has asked for an outlook yet. Before that the panel shows
   * nothing at all; after it, every control is live and recalculates on its own,
   * so the button is a starting gun rather than a submit.
   */
  const [hasGenerated, setHasGenerated] = useState(false);
  const [calcError, setCalcError] = useState<string | null>(null);
  const [calcLoading, setCalcLoading] = useState(false);
  const [coverageSort, setCoverageSort] = useState<CoverageSortKey>("distance-asc");

  /**
   * The signup wall. The server owns the decision — these three only remember
   * what it last said, so the panel can show the wall and stop asking again.
   *
   * `lockedPincode` is why the second one exists: while the wall is up for a
   * location, every slider nudge would otherwise fire another request that is
   * certain to be refused. Holding the location it applies to lets a control
   * change be ignored outright while a NEW location still gets asked about.
   */
  const [lockedReason, setLockedReason] = useState<
    "pincodes" | "controlChanges" | null
  >(null);
  const [lockedPincode, setLockedPincode] = useState<string | null>(null);
  const [quota, setQuota] = useState<RoiQuota | null>(null);

  // ─── keep the reader's answers across the login wall ─────────────────────
  // The wall sends them to /login or /signup, which leaves this page and drops
  // everything typed here. While the wall is up, the answers are kept in this
  // browser's localStorage (signup verifies in a new tab); when the calculator
  // opens again on the same page they are put back once and the copy removed.
  const restoredDraft = useRef(false);
  const draftKept = useRef(false);
  /** The calculator's outer box; also tells a CSS-hidden copy from the one on screen. */
  const rootRef = useRef<HTMLElement | null>(null);
  /** The inputs the result on screen was computed from (see `calcKey`). */
  const lastCalcKey = useRef<string | null>(null);
  /** The pincode details put back with the panel, so they are not fetched again. */
  const restoredPin = useRef<PincodeLookup | null>(null);

  useEffect(() => {
    // A copy hidden by CSS — the homepage's desktop calculator is still in the
    // page on a phone, under `hidden sm:block` — must not take the answers:
    // it would remove them before the phone's panel (the copy the reader
    // actually uses) ever opens. The copy on screen takes them.
    if (!isRendered(rootRef.current)) return;
    let raw: string | null = null;
    try {
      raw = window.localStorage.getItem(VUF_DRAFT_KEY);
    } catch {
      return;
    }
    if (!raw) return;
    let d: VufDraft | null = null;
    try {
      d = JSON.parse(raw) as VufDraft;
    } catch {
      d = null;
    }
    // Another page's calculator leaves the copy for the page it came from.
    if (d && d.path !== window.location.pathname) return;
    try {
      window.localStorage.removeItem(VUF_DRAFT_KEY);
    } catch {
      /* ignore */
    }
    if (!d) return;
    if (!Number.isFinite(d.savedAt) || Date.now() - d.savedAt > VUF_DRAFT_MAX_AGE_MS) return;
    restoredDraft.current = true;
    if (d.specSlug) setSpecSlug(d.specSlug);
    if (d.locationQuery) {
      selfSetQuery.current = d.locationQuery;
      setLocationQuery(d.locationQuery);
    }
    if (d.pincode) setPincode(d.pincode);
    setRadiusKm(d.radiusKm);
    setAnnualOutpatients(d.annualOutpatients);
    setOpFeeInr(d.opFeeInr);
    setAnnualInpatients(d.annualInpatients);
    setIpFeeInr(d.ipFeeInr);
    if (d.hasGenerated) {
      setHasGenerated(true);
      // Back from logging in / signing up: the phone panel goes straight to
      // the outlook (the map first) as soon as it is worked out again, rather
      // than leaving them on the inputs they had already filled in.
      if (stepFlow) revealOnResult.current = true;
    }
    // Mount only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ─── the phone panel: put back what was there when it last closed ────────
  useEffect(() => {
    if (!stepFlow || restoredDraft.current) return;
    let s: VufSession | null = null;
    try {
      const raw = window.localStorage.getItem(`${VUF_SESSION_KEY}:${window.location.pathname}`);
      s = raw ? (JSON.parse(raw) as VufSession) : null;
    } catch {
      s = null;
    }
    if (!s || s.path !== window.location.pathname) return;
    if (!Number.isFinite(s.savedAt) || Date.now() - s.savedAt > VUF_SESSION_MAX_AGE_MS) return;
    // Treated like a restored draft, so the specialty the page suggests does
    // not overwrite the reader's own choice when the list loads.
    restoredDraft.current = true;
    if (s.specSlug) setSpecSlug(s.specSlug);
    if (s.locationQuery) {
      selfSetQuery.current = s.locationQuery;
      setLocationQuery(s.locationQuery);
    }
    if (s.pincode) setPincode(s.pincode);
    setRadiusKm(s.radiusKm);
    setAnnualOutpatients(s.annualOutpatients);
    setOpFeeInr(s.opFeeInr);
    setAnnualInpatients(s.annualInpatients);
    setIpFeeInr(s.ipFeeInr);
    if (s.pinLookup) {
      restoredPin.current = s.pinLookup;
      setPinLookup(s.pinLookup);
    }
    if (Array.isArray(s.specs) && s.specs.length > 0) setSpecs(s.specs);
    if (s.result) {
      setResult(s.result);
      lastCalcKey.current = s.calcKey;
    }
    if (s.hasGenerated) setHasGenerated(true);
    if (s.view === "outlook" && s.result) setView("outlook");
    // Mount only: this is the panel opening.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!lockedReason) {
      // The wall lifted without leaving the page: nothing to carry over.
      if (draftKept.current) {
        draftKept.current = false;
        try {
          window.localStorage.removeItem(VUF_DRAFT_KEY);
        } catch {
          /* ignore */
        }
      }
      return;
    }
    const draft: VufDraft = {
      path: window.location.pathname,
      savedAt: Date.now(),
      specSlug,
      locationQuery,
      pincode,
      radiusKm,
      annualOutpatients,
      opFeeInr,
      annualInpatients,
      ipFeeInr,
      hasGenerated,
    };
    try {
      window.localStorage.setItem(VUF_DRAFT_KEY, JSON.stringify(draft));
      draftKept.current = true;
    } catch {
      /* storage blocked: nothing to keep, the calculator still works */
    }
  }, [
    lockedReason,
    specSlug,
    locationQuery,
    pincode,
    radiusKm,
    annualOutpatients,
    opFeeInr,
    annualInpatients,
    ipFeeInr,
    hasGenerated,
  ]);

  // ─── load specializations once ────────────────────────────────────────────
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/roi/specializations", { cache: "no-store" });
        const body = await res.json();
        if (cancelled) return;
        const list: Specialization[] =
          body?.success && Array.isArray(body.data) && body.data.length > 0
            ? body.data
            : FALLBACK_SPECIALIZATIONS;
        setSpecs(list);
        // Prefer the explicit defaultSpecialty when it's a real ROI slug;
        // otherwise fuzzy-match the broader course context (slug + name) so
        // course pages prefill the closest specialization instead of always
        // falling back to the first item in the list.
        // Only when the seeded slug is not one the server actually offers —
        // otherwise the default stands.
        if (!list.some((s) => s.slug === specSlug)) {
          const match = pickBestSpecMatch(list, {
            specialty: defaultSpecialty,
            courseSlug,
            courseName,
          });
          // Only caller context earns a pre-selection. With nothing to match
          // on, `match` is null and the field stays empty — falling back to the
          // first item in the list would be a guess wearing the reader's name.
          if (match && !restoredDraft.current) setSpecSlug(match);
        }
      } catch {
        if (cancelled) return;
        setSpecs(FALLBACK_SPECIALIZATIONS);
        if (!FALLBACK_SPECIALIZATIONS.some((s) => s.slug === specSlug)) {
          const match = pickBestSpecMatch(FALLBACK_SPECIALIZATIONS, {
            specialty: defaultSpecialty,
            courseSlug,
            courseName,
          });
          // Only caller context earns a pre-selection. With nothing to match
          // on, `match` is null and the field stays empty — falling back to the
          // first item in the list would be a guess wearing the reader's name.
          if (match && !restoredDraft.current) setSpecSlug(match);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
    // We only want this on mount; specSlug seed is consumed once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ─── place typeahead (debounced) ──────────────────────────────────────────
  useEffect(() => {
    const q = locationQuery.trim();

    // A digits-only entry is a pincode being typed: feed it straight through so
    // the six-digit path behaves exactly as it did before this box existed.
    if (/^\d+$/.test(q)) setPincode(q.slice(0, 6));

    if (q === selfSetQuery.current) return;
    if (q.length < 2) {
      setPlaces([]);
      setPlacesOpen(false);
      setHighlight(-1);
      return;
    }

    let cancelled = false;
    setPlacesLoading(true);
    const handle = window.setTimeout(async () => {
      try {
        const res = await fetch(`/api/roi/places?q=${encodeURIComponent(q)}`, {
          cache: "no-store",
        });
        const body = await res.json();
        if (cancelled) return;
        const list: PlaceSuggestion[] =
          body?.success && Array.isArray(body.data) ? body.data : [];
        setPlaces(list);
        setHighlight(list.length > 0 ? 0 : -1);
        setPlacesOpen(list.length > 0);
      } catch {
        if (cancelled) return;
        setPlaces([]);
        setPlacesOpen(false);
        setHighlight(-1);
      } finally {
        if (!cancelled) setPlacesLoading(false);
      }
    }, 200);

    return () => {
      cancelled = true;
      window.clearTimeout(handle);
    };
  }, [locationQuery]);

  // Clicking anywhere outside the box dismisses the list.
  useEffect(() => {
    if (!placesOpen) return;
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      if (!locationBoxRef.current?.contains(e.target as Node)) setPlacesOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("touchstart", onPointerDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("touchstart", onPointerDown);
    };
  }, [placesOpen]);

  /** Take the pincode off the chosen row and hand it to the existing flow. */
  const selectPlace = useCallback((s: PlaceSuggestion) => {
    const label = `${s.place} — ${s.pincode}`;
    selfSetQuery.current = label;
    setLocationQuery(label);
    setPincode(s.pincode);
    setPlaces([]);
    setPlacesOpen(false);
    setHighlight(-1);
    // On a touch screen, picking a place is the end of typing: put the
    // keyboard away so the rest of the form (and the button) can be seen.
    // A mouse and keyboard user keeps focus in the box, as before.
    if (window.matchMedia("(pointer: coarse)").matches) {
      const el = document.activeElement;
      if (el instanceof HTMLElement) el.blur();
    }
  }, []);

  const onLocationKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "Escape") {
        setPlacesOpen(false);
        return;
      }
      if (places.length === 0) return;
      if (!placesOpen) {
        if (e.key === "ArrowDown") {
          e.preventDefault();
          setPlacesOpen(true);
        }
        return;
      }
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setHighlight((h) => (h + 1) % places.length);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setHighlight((h) => (h - 1 + places.length) % places.length);
      } else if (e.key === "Enter" && highlight >= 0) {
        e.preventDefault();
        selectPlace(places[highlight]);
      }
    },
    [places, placesOpen, highlight, selectPlace],
  );

  // ─── pincode lookup (debounced) ───────────────────────────────────────────
  useEffect(() => {
    // Put back with the phone panel: already known, nothing to look up.
    if (restoredPin.current && restoredPin.current.pincode === pincode) {
      setPinLookup(restoredPin.current);
      setPinError(null);
      return;
    }
    if (!/^\d{6}$/.test(pincode)) {
      setPinLookup(null);
      setPinError(pincode ? "Enter a valid 6-digit pincode" : null);
      return;
    }
    let cancelled = false;
    setPinLoading(true);
    setPinError(null);
    const handle = window.setTimeout(async () => {
      try {
        const res = await fetch(`/api/roi/pincode/${pincode}`, { cache: "no-store" });
        const body = await res.json();
        if (cancelled) return;
        if (body?.success && body.data) {
          setPinLookup(body.data as PincodeLookup);
        } else {
          setPinLookup(null);
          setPinError(body?.error ? friendlyError(body.error) : "Pincode not found");
        }
      } catch (err) {
        if (cancelled) return;
        setPinLookup(null);
        setPinError(friendlyError(err instanceof Error ? err.message : "Pincode lookup failed"));
      } finally {
        if (!cancelled) setPinLoading(false);
      }
    }, 400);
    return () => {
      cancelled = true;
      window.clearTimeout(handle);
    };
  }, [pincode]);

  // ─── ROI calculation (debounced; depends on all inputs) ───────────────────
  /**
   * The inputs a calculation is asked for, as one comparable value. When the
   * result on screen was computed from exactly these, nothing is asked again —
   * an outlook put back when the phone panel reopens is the same answer, and
   * asking again would spend one of the visitor's free outlooks on nothing.
   */
  const calcKey = useMemo(
    () => JSON.stringify([specSlug, pincode, radiusKm, expectedPatients, practice]),
    [specSlug, pincode, radiusKm, expectedPatients, practice],
  );

  const computeRoi = useCallback(async () => {
    if (!specSlug || !/^\d{6}$/.test(pincode) || !pinLookup || radiusKm === null) {
      setResult(null);
      return;
    }
    // Already walled on this exact location: the answer will not change, so
    // spend nothing. Moving to a different location clears this below and asks
    // again, because the reason may not apply there.
    if (lockedReason && lockedPincode === pincode) return;

    setCalcLoading(true);
    setCalcError(null);
    try {
      const res = await fetch("/api/roi/calculate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          specializationSlug: specSlug,
          pincode,
          radiusKm,
          expectedPatients,
          practice,
        }),
      });
      const body = await res.json();

      // The free allowance is used up. The last result stays on screen behind
      // the wall rather than being cleared — what they have already been shown
      // is theirs, and a blank panel would read as a failure instead of a limit.
      if (body?.locked) {
        setLockedReason(body.reason ?? "pincodes");
        setLockedPincode(pincode);
        if (body.quota) setQuota(body.quota as RoiQuota);
        setCalcError(null);
        return;
      }

      if (body?.success && body.data) {
        setResult(body.data as RoiResult);
        lastCalcKey.current = calcKey;
        // Kept for the dashboard, whose Horizon pane opens on the last outlook
        // a doctor ran. Never awaited and never allowed to throw: it is a
        // convenience, and the calculator must not care whether it worked.
        // Your Match: an outlook was run for this specialty.
        {
          const specLabel = specs.find((sp) => sp.slug === specSlug)?.label ?? specSlug;
          const words = specialtyWords(`${specLabel} ${specSlug}`);
          if (words.length) trackActivity({ k: "outlook", name: specLabel, words });
        }
        saveOutlook(
          { ...(body.data as RoiResult), district: pinLookup?.district ?? null },
          practice,
        );
        setLockedReason(null);
        setLockedPincode(null);
        if (body.quota) setQuota(body.quota as RoiQuota);
      } else {
        setResult(null);
        setCalcError(friendlyError(body?.error || "Calculation failed"));
      }
    } catch (err) {
      setResult(null);
      setCalcError(friendlyError(err instanceof Error ? err.message : "Calculation failed"));
    } finally {
      setCalcLoading(false);
    }
  }, [
    specSlug,
    pincode,
    pinLookup,
    radiusKm,
    expectedPatients,
    practice,
    lockedReason,
    lockedPincode,
    calcKey,
  ]);

  // A different location is a different question, so let it be asked. Without
  // this the guard above would keep refusing to call for a location the server
  // never ruled on.
  useEffect(() => {
    if (lockedPincode && lockedPincode !== pincode) {
      setLockedReason(null);
      setLockedPincode(null);
    }
  }, [pincode, lockedPincode]);

  const calcTimer = useRef<number | null>(null);
  useEffect(() => {
    if (!hasGenerated) return;
    // Already showing the answer to exactly these inputs.
    if (result && calcKey === lastCalcKey.current) return;
    if (calcTimer.current) window.clearTimeout(calcTimer.current);
    calcTimer.current = window.setTimeout(computeRoi, 250);
    return () => {
      if (calcTimer.current) window.clearTimeout(calcTimer.current);
    };
    // `result` is read, not reacted to: a result landing must not re-ask.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [computeRoi, hasGenerated, calcKey]);

  // ─── the phone panel: keep what is there for when it reopens ─────────────
  useEffect(() => {
    if (!stepFlow) return;
    const s: VufSession = {
      path: window.location.pathname,
      savedAt: Date.now(),
      specSlug,
      locationQuery,
      pincode,
      radiusKm,
      annualOutpatients,
      opFeeInr,
      annualInpatients,
      ipFeeInr,
      hasGenerated,
      view,
      result,
      pinLookup,
      specs,
      calcKey: result ? lastCalcKey.current : null,
    };
    try {
      window.localStorage.setItem(`${VUF_SESSION_KEY}:${s.path}`, JSON.stringify(s));
    } catch {
      /* storage blocked or full: the panel simply starts fresh next time */
    }
  }, [
    stepFlow,
    specSlug,
    locationQuery,
    pincode,
    radiusKm,
    annualOutpatients,
    opFeeInr,
    annualInpatients,
    ipFeeInr,
    hasGenerated,
    view,
    result,
    pinLookup,
    specs,
  ]);

  /** Everything the outlook is built from, in the order the panel asks for it.
      Nothing is pre-filled, so the button waits for all of it — a projection
      from half a practice profile would be a number the reader never gave. */
  const missing: string[] = [];
  if (!specSlug) missing.push("a specialisation");
  if (!/^\d{6}$/.test(pincode)) missing.push("a location");
  if (radiusKm === null) missing.push("a radius");
  if (
    annualOutpatients === null ||
    opFeeInr === null ||
    annualInpatients === null ||
    ipFeeInr === null
  ) {
    missing.push("your volume and fees");
  }
  /** Enough to compute with. The pincode lookup can still be in flight — the
      effect above re-runs when it lands, so the first result arrives either way. */
  const canGenerate = missing.length === 0;
  /** The map only exists once there is a real catchment behind it. */
  const showMap = hasGenerated && result !== null;
  /**
   * The cards and the notes under them wait for the same thing, so the whole
   * outlook arrives at once, fully filled in — rather than cards of dashes and
   * half-known figures landing first with the map catching up after. A failed
   * calculation still opens the panel, because that is where its error is said.
   */
  const showOutlook = showMap || (hasGenerated && !calcLoading && calcError !== null);

  const activeSpec = useMemo(
    () => specs.find((s) => s.slug === specSlug) ?? null,
    [specs, specSlug],
  );

  // Area of the serviceable circle (pi * r^2), shown live while dragging.
  const areaSqKm = useMemo(
    () => (radiusKm === null ? 0 : Math.PI * radiusKm * radiusKm),
    [radiusKm],
  );
  const areaLabel = useMemo(
    () => (radiusKm === null ? null : formatSqKm(areaSqKm)),
    [radiusKm, areaSqKm],
  );

  // The pincode's own footprint, which the radius circle may be smaller or
  // larger than. Null when the backend has no boundary polygon for it.
  const pincodeAreaSqKm = pinLookup?.areaSqKm ?? null;
  const pincodeAreaLabel =
    pincodeAreaSqKm !== null ? formatSqKm(pincodeAreaSqKm) : null;

  // ─── derived display values (use backend result when present) ─────────────
  const serviceablePopulation = result?.serviceablePopulation ?? 0;
  const prevalenceCount = result?.prevalenceCount ?? 0;

  // Revenue and impact are computed from the four practice-profile inputs
  // rather than read off the result: the backend prices a single "patients
  // treated" figure at one average selling price and has no notion of an
  // OP/IP split, so it cannot answer what the reader is being asked here.
  const projectedRevenue = useMemo(() => practiceRevenue(practice), [practice]);

  /** Share of the local disease burden this practice volume could reach. */
  const impactPct = useMemo(
    () => practiceImpactPct(practice, prevalenceCount),
    [practice, prevalenceCount],
  );

  /** Figures in the burden row, one per ~2% of the catchment. */
  const burdenFigures = useMemo(() => {
    if (!serviceablePopulation || !prevalenceCount) return 0;
    const pct = (prevalenceCount / serviceablePopulation) * 100;
    return Math.max(1, Math.min(10, Math.round(pct / 2)));
  }, [prevalenceCount, serviceablePopulation]);

  // ─── additional geographical info ─────────────────────────────────────────
  // The radius rarely stops at the pincode boundary: it clips neighbours, and it may
  // not even cover all of the pincode it starts in. The backend already returns that
  // split per pincode, so show it rather than leave one aggregate number to be
  // taken on trust.
  const coverage = useMemo(() => result?.breakdown ?? [], [result]);
  const coverageOthers = coverage.filter((c) => c.pincode !== result?.pincode).length;
  // No breakdown means the catchment found no grid cells and the backend fell back to
  // area x density. Say so rather than hide the section: the headline number changes
  // meaning, and silently dropping the panel just looks like a bug.
  const densityFallback =
    !coverage.length && result?.serviceablePopulationSource === "density";
  const coverageSummary = densityFallback
    ? "Estimated by area × density — no grid cells in this radius"
    : !coverage.length
      ? null
      : coverageOthers === 0
        ? `Stays inside ${result?.pincode} — no neighbouring pincode is touched`
        : `Your selected radius covers parts of ${coverageOthers} additional ` +
          `pincode${coverageOthers === 1 ? "" : "s"} beyond ${result?.pincode}`;

  /**
   * Pincodes the circle touches. The backend counts them directly on
   * `pincodesInRadius`; where an older one does not send it, the breakdown rows
   * are that same set, one per pincode. Null rather than 0 when neither is
   * available — the density fallback returns no rows at all, and printing "0
   * pincodes" there would state something the result does not know.
   */
  const pincodesCovered = useMemo(() => {
    if (result?.pincodesInRadius != null) return result.pincodesInRadius;
    return coverage.length > 0 ? coverage.length : null;
  }, [result?.pincodesInRadius, coverage.length]);

  /**
   * The coverage table at the foot of the panel. It sits below the fold, so the
   * Serviceable Area card — which prints the very count the table breaks down —
   * doubles as the way in. Held by ref rather than lifted into state: <details>
   * keeps its own open flag, and mirroring it here would only give us two.
   */
  const coverageRef = useRef<HTMLDetailsElement>(null);

  /**
   * Below lg the form and the outlook are stacked, so the outlook arrives below
   * the button that asked for it, a long scroll down. After the reader presses
   * the button, the outlook is brought up to them as soon as it lands, so it
   * reads as the answer on the same screen. Only after a press: re-runs from
   * moving a slider leave the page where it is.
   */
  const outputRef = useRef<HTMLDivElement | null>(null);
  const revealOnResult = useRef(false);
  useEffect(() => {
    if (!revealOnResult.current || calcLoading) return;
    if (!result && !calcError && !lockedReason) return;
    revealOnResult.current = false;
    if (stepFlow) {
      setView("outlook");
      return;
    }
    if (!window.matchMedia("(max-width: 1023px)").matches) return;
    const el = outputRef.current;
    if (!el) return;
    // A frame later, so the map and the cards have their height before the
    // scroll is measured.
    requestAnimationFrame(() => el.scrollIntoView({ behavior: "smooth", block: "start" }));
  }, [result, calcLoading, calcError, lockedReason, stepFlow]);

  /** Each screen of the step flow opens at its top, inside the panel. */
  useEffect(() => {
    if (!stepFlow) return;
    const root = rootRef.current;
    let el: HTMLElement | null = root?.parentElement ?? null;
    while (el && !(el.scrollHeight > el.clientHeight && /(auto|scroll)/.test(getComputedStyle(el).overflowY))) {
      el = el.parentElement;
    }
    if (el) el.scrollTo({ top: 0 });
  }, [view, stepFlow]);
  const hasCoveragePanel =
    !compact && showMap && (coverage.length > 0 || densityFallback);

  const revealCoverage = useCallback(() => {
    const el = coverageRef.current;
    if (!el) return;
    el.open = true;
    // block:"start" over "center": open, the panel runs taller than the viewport,
    // and centring it would push its own heading off the top. html carries
    // scroll-padding-top for the sticky header, which scrollIntoView honours.
    el.scrollIntoView({ behavior: "smooth", block: "start" });
    // Land the keyboard on what just opened, without a second scroll fighting
    // the one above.
    el.querySelector("summary")?.focus({ preventScroll: true });
  }, []);

  /** The card row's contents, identical whether or not it opens anything. */
  const pincodesCoveredRow = (
    <>
      <span className="inline-flex items-center gap-1.5">
        <MapPin className="h-4 w-4 shrink-0 text-[#A5A5A5]" aria-hidden />
        <span className="text-[17px] font-bold tabular-nums text-white">
          {pincodesCovered ?? "—"}
        </span>
      </span>
      <span className="text-[11px] text-[#A5A5A5] group-hover/pin:text-white">
        {pincodesCovered === 1 ? "Pincode covered" : "Pincodes covered"}
      </span>
    </>
  );

  // The rows in whatever order the reader picked. Sorted off a copy — the array
  // is the backend result itself, and sorting in place would mutate state.
  const sortedCoverage = useMemo(() => {
    const chosen = COVERAGE_SORTS.find((s) => s.key === coverageSort) ?? COVERAGE_SORTS[0];
    return [...coverage].sort(chosen.compare);
  }, [coverage, coverageSort]);

  const reconciledPrevalence = useMemo(() => {
    const pct = result?.prevalencePct ?? 0;
    if (!coverage.length || !pct) return new Map<string, number>();
    const raw = coverage.map((c) => c.inCirclePop * pct / 100);
    const floored = raw.map(Math.floor);
    let remainder = prevalenceCount - floored.reduce((a, b) => a + b, 0);
    const indices = raw.map((v, i) => ({ i, frac: v - floored[i] }));
    indices.sort((a, b) => b.frac - a.frac);
    for (const { i } of indices) {
      if (remainder <= 0) break;
      floored[i]++;
      remainder--;
    }
    const m = new Map<string, number>();
    coverage.forEach((c, i) => m.set(c.pincode, floored[i]));
    return m;
  }, [coverage, prevalenceCount, result?.prevalencePct]);

  /**
   * Where the map draws the circle. The backend's own centre when it sends one —
   * the population-weighted centroid it actually measured from, which for a big
   * or scattered pincode is nowhere near the geometric middle. The home row's
   * coordinate is the same point, and stands in on an older backend.
   */
  const mapCenter = useMemo(() => {
    if (result?.center) return result.center;
    const home = coverage.find((c) => c.pincode === result?.pincode);
    return home?.lat != null && home?.lon != null ? { lat: home.lat, lon: home.lon } : null;
  }, [result, coverage]);

  /** The pincodes the map can plot: whichever rows came back with coordinates. */
  const mapPoints = useMemo<CatchmentPoint[]>(
    () =>
      coverage
        .filter((c): c is CatchmentContribution & { lat: number; lon: number } =>
          c.lat != null && c.lon != null,
        )
        .map((c) => ({
          pincode: c.pincode,
          label: c.office ? cleanAreaName(c.office) : c.pincode,
          lat: c.lat,
          lon: c.lon,
          exposurePct: c.exposurePct,
          people: formatPeopleShort(c.inCirclePop),
          peopleCount: c.inCirclePop,
          isHome: c.pincode === result?.pincode,
        })),
    [coverage, result?.pincode],
  );

  const regionLabel =
    pinLookup?.city ||
    pinLookup?.district ||
    pinLookup?.region ||
    result?.region ||
    "";


  const placeLabel = [pinLookup?.city, pinLookup?.district, pinLookup?.state]
    .filter(Boolean)
    .join(", ");

  return (
    <section
      ref={rootRef}
      aria-labelledby={gid("growth-title")}
      className={
        compact
          ? "h-full overflow-hidden rounded-xl bg-ink-800"
          : // `overflow-clip` in the phone panel: it clips the rounded corners
            // just the same, but unlike `overflow-hidden` it does not stop the
            // Generate button from sticking to the foot of the panel.
            `${stepFlow ? "overflow-clip" : "overflow-hidden"} rounded-[16px] bg-ink-800`
      }
    >
      <h2 id={gid("growth-title")} className="sr-only">
        Estimate your practice growth
      </h2>

      <div className="grid lg:grid-cols-[372px_minmax(0,1fr)]">
        {/* ─────────── LEFT: practice profile ─────────── */}
        <div className={`space-y-2.5 border-b border-white/[0.07] px-4 py-3.5 sm:px-5 lg:flex lg:flex-col lg:border-b-0 lg:border-r ${showOutlook ? "lg:pb-[46px]" : ""} ${onOutlook ? "hidden" : ""} ${onInputs ? "border-b-0" : ""}`}>
          {typeof inputsIntro === "function"
            ? inputsIntro({
                specialisation: !!specSlug,
                location: /^\d{6}$/.test(pincode) && !pinError,
                outlook: hasGenerated && result !== null,
              })
            : inputsIntro}
          {/* Specialization */}
          <div>
            <label
              htmlFor={gid("growth-specialty")}
              className="inline-flex items-center gap-1.5 whitespace-nowrap text-[clamp(12.5px,3.6vw,14px)] text-white sm:gap-2 sm:text-[14px]"
            >
              Specialisation
              <span
          className="group/info relative -m-1 inline-flex cursor-help rounded-full p-1 outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
          tabIndex={0}
          role="button"
          aria-label="More information"
          onClick={(e) => e.preventDefault()}
        >
                <Info className="h-3.5 w-3.5 text-white" aria-hidden />
                <span className="pointer-events-none absolute left-1/2 top-full z-50 mt-2 w-max max-w-[15rem] -translate-x-1/2 rounded-lg border border-white/10 bg-black/90 px-3 py-1.5 text-[11px] font-medium leading-snug text-white/70 opacity-0 shadow-lg backdrop-blur transition duration-200 group-hover/info:opacity-100 group-focus/info:opacity-100">
                  Begin with the specialisation you practise or intend to pursue.
                </span>
              </span>
              <span className="sr-only">Begin with the specialisation you practise or intend to pursue.</span>
            </label>
            {/* The site's own dropdown, not the browser's: the list opens
                inside the field's width, in the brand's terracotta rather than
                the system blue, and scrolls on its own inside the panel. There
                is no "no specialty" row to pick back into — the placeholder
                only shows while nothing is chosen. */}
            <ThemedSelect
              id={gid("growth-specialty")}
              className="mt-2"
              value={specSlug}
              onChange={setSpecSlug}
              options={specs.map((s) => ({ value: s.slug, label: s.label }))}
              placeholder="Select a specialisation"
              disabled={lockSpecialty || specs.length === 0}
              triggerClassName="h-[40px] rounded-[8.5px] border border-[#4A4A4A] bg-ink-600 px-4 text-[14px] font-medium text-white outline-none hover:border-white/30 focus-visible:ring-2 focus-visible:ring-accent"
            />
          </div>

          {/* Practice location */}
          <div>
            <label
              htmlFor={gid("growth-location")}
              className="inline-flex items-center gap-1.5 whitespace-nowrap text-[clamp(12.5px,3.6vw,14px)] text-white sm:gap-2 sm:text-[14px]"
            >
              Practice Location
              <span
          className="group/info relative -m-1 inline-flex cursor-help rounded-full p-1 outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
          tabIndex={0}
          role="button"
          aria-label="More information"
          onClick={(e) => e.preventDefault()}
        >
                <Info className="h-3.5 w-3.5 text-white" aria-hidden />
                <span className="pointer-events-none absolute left-1/2 top-full z-50 mt-2 w-max max-w-[15rem] -translate-x-1/2 rounded-lg border border-white/10 bg-black/90 px-3 py-1.5 text-[11px] font-medium leading-snug text-white/70 opacity-0 shadow-lg backdrop-blur transition duration-200 group-hover/info:opacity-100 group-focus/info:opacity-100">
                  Enter where you practise or intend to practise to map the population around it.
                </span>
              </span>
              <span className="sr-only">Enter where you practise or intend to practise to map the population around it.</span>
            </label>
            <div ref={locationBoxRef} className="relative mt-2">
              <input
                id={gid("growth-location")}
                type="text"
                role="combobox"
                aria-expanded={placesOpen}
                aria-controls={gid("growth-location-list")}
                aria-autocomplete="list"
                aria-activedescendant={
                  placesOpen && highlight >= 0
                    ? `${gid("growth-location-opt")}-${highlight}`
                    : undefined
                }
                autoComplete="off"
                value={locationQuery}
                onChange={(e) => setLocationQuery(e.target.value.slice(0, 60))}
                onKeyDown={onLocationKeyDown}
                onFocus={(e) => {
                  // A picked place reads "Anna Nagar — 600040"; select it so the
                  // next keystroke starts a fresh search instead of editing it.
                  if (/[^\d\s]/.test(e.currentTarget.value)) e.currentTarget.select();
                  if (places.length > 0) setPlacesOpen(true);
                }}
                placeholder="e.g. 560102 or Whitefield"
                className="h-[40px] w-full rounded-[8.5px] border border-[#4A4A4A] bg-ink-600 px-4 pr-11 text-[14px] font-medium text-white outline-none transition placeholder:text-white/40 focus:ring-2 focus:ring-accent"
              />
              <LocateFixed
                aria-hidden
                className="pointer-events-none absolute right-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-white/70"
              />

              {placesOpen && places.length > 0 && (
                <ul
                  id={gid("growth-location-list")}
                  role="listbox"
                  aria-label="Matching places"
                  className="no-scrollbar absolute left-0 right-0 top-full z-30 mt-1.5 max-h-64 overflow-y-auto rounded-lg border border-accent/40 bg-ink-850 py-1 shadow-2xl shadow-black/60"
                >
                  {places.map((s, i) => {
                    const isActive = i === highlight;
                    return (
                      <li
                        key={`${s.pincode}-${s.place}`}
                        id={`${gid("growth-location-opt")}-${i}`}
                        role="option"
                        aria-selected={s.pincode === pincode}
                        onMouseEnter={() => setHighlight(i)}
                        onMouseDown={(e) => {
                          // Commit on mousedown, before the input can blur.
                          e.preventDefault();
                          selectPlace(s);
                        }}
                        className={`flex cursor-pointer items-center justify-between gap-3 px-3 py-2 text-sm transition ${
                          isActive ? "bg-accent text-white" : "text-white/85 hover:bg-accent/10"
                        }`}
                      >
                        <span className="min-w-0">
                          <span className="block truncate font-medium">{s.place}</span>
                          <span
                            className={`block text-[11px] ${
                              isActive ? "text-white/75" : "text-white/45"
                            }`}
                          >
                            {formatPeopleShort(s.population)} people
                          </span>
                        </span>
                        <span className="shrink-0 text-xs font-semibold tabular-nums">
                          {s.pincode}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
            <p className="mt-1.5 min-h-[1.125rem] text-[13px]">
              {placesLoading ? (
                <span className="text-white/45">Searching places…</span>
              ) : pinLoading ? (
                <span className="text-white/45">Looking up pincode…</span>
              ) : pinError ? (
                <span className="text-red-300">{pinError}</span>
              ) : placeLabel ? (
                <span className="text-[#A5A5A5]">{placeLabel}</span>
              ) : null}
            </p>
          </div>

          {/* Service radius — blue track, the one geographic control. */}
          <div>
            <Field
              htmlFor={gid("growth-radius")}
              label="Service Radius"
              hint={
                areaLabel
                  ? `Covers about ${areaLabel} square kilometres`
                  : "Set how far patients are likely to travel to reach your practice."
              }
              value={
                <ValueInput
                  value={radiusKm}
                  min={1}
                  max={100}
                  onChange={setRadiusKm}
                  ariaLabel="Service radius in kilometres"
                  suffix={<Unit side="right">Km</Unit>}
                />
              }
            />
            <Slider
              id={gid("growth-radius")}
              min={1}
              max={100}
              step={1}
              value={radiusKm}
              onChange={setRadiusKm}
              fill="#297DEA"
              valueText={`${radiusKm} kilometres, ${areaLabel ?? "—"} square kilometres`}
            />
          </div>

          {/* The Figma cuts the column into three: where the practice is, what
              its outpatients bring, what its inpatients bring. */}
          <hr className="border-t border-[#4A4A4A]" />

          {/* Practice volume + pricing */}
          <div>
            <Field
              htmlFor={gid("growth-op")}
              label="Annual Outpatients"
              hint="Set the number of outpatients you expect to care for each year."
              value={
                <ValueInput
                  value={annualOutpatients}
                  min={0}
                  max={40000}
                  onChange={setAnnualOutpatients}
                  ariaLabel="Annual outpatients"
                  suffix={<PeopleUnit />}
                />
              }
            />
            <Slider
              id={gid("growth-op")}
              min={0}
              max={40000}
              step={10}
              value={annualOutpatients}
              onChange={setAnnualOutpatients}
              fill="rgba(183,90,68,0.8)"
              valueText={`${formatNumber(annualOutpatients ?? 0)} outpatients a year`}
            />
          </div>

          <div>
            <Field
              htmlFor={gid("growth-op-fee")}
              label="Average Consultation Fee"
              hint="Set the average fee you intend to charge."
              value={
                <ValueInput
                  value={opFeeInr}
                  min={0}
                  max={5000}
                  onChange={setOpFeeInr}
                  ariaLabel="Average consultation fee in rupees"
                  prefix={<Unit side="left">₹</Unit>}
                />
              }
            />
            <Slider
              id={gid("growth-op-fee")}
              min={0}
              max={5000}
              step={10}
              value={opFeeInr}
              onChange={setOpFeeInr}
              fill="rgba(183,90,68,0.8)"
              valueText={`${formatNumber(opFeeInr ?? 0)} rupees per consultation`}
            />
          </div>

          {/* The Figma cuts the column into three: where the practice is, what
              its outpatients bring, what its inpatients bring. */}
          <hr className="border-t border-[#4A4A4A]" />

          <div>
            <Field
              htmlFor={gid("growth-ip")}
              label="Annual Procedures"
              hint="Set the number of procedures you expect to perform each year."
              value={
                <ValueInput
                  value={annualInpatients}
                  min={0}
                  max={20000}
                  onChange={setAnnualInpatients}
                  ariaLabel="Annual procedures"
                  suffix={<PeopleUnit />}
                />
              }
            />
            <Slider
              id={gid("growth-ip")}
              min={0}
              max={20000}
              step={10}
              value={annualInpatients}
              onChange={setAnnualInpatients}
              fill="rgba(183,90,68,0.8)"
              valueText={`${formatNumber(annualInpatients ?? 0)} procedures a year`}
            />
          </div>

          {/* Room under the last slider: on large screens the button below sits
              on `mt-auto`, which is 0 once the column is full (e.g. when the
              "free location left" line shows), so this keeps a gap every time. */}
          <div className="lg:pb-3">
            <Field
              htmlFor={gid("growth-ip-fee")}
              label="Average Procedure Fee"
              hint="Set the average fee you intend to charge."
              value={
                <ValueInput
                  value={ipFeeInr}
                  min={0}
                  max={200000}
                  onChange={setIpFeeInr}
                  ariaLabel="Average procedure fee in rupees"
                  prefix={<Unit side="left">₹</Unit>}
                />
              }
            />
            <Slider
              id={gid("growth-ip-fee")}
              min={0}
              max={200000}
              step={100}
              value={ipFeeInr}
              onChange={setIpFeeInr}
              fill="rgba(183,90,68,0.8)"
              valueText={`${formatNumber(ipFeeInr ?? 0)} rupees per procedure`}
            />
          </div>

          {/* Opens the panel up the first time. Afterwards every control is live,
              so this becomes a way to re-run rather than the only way to see
              anything — which is why it stays enabled and does not change label. */}
          {/* Phone panel: the form is longer than the screen, so the button
              stays pinned to the foot of the panel while the reader scrolls —
              the next step is always in sight. Everywhere else this wrapper
              is `contents` and the button sits where it always did. */}
          <div
            className={
              onInputs
                ? "sticky bottom-0 z-20 -mx-4 space-y-1.5 border-t border-white/[0.07] bg-ink-800/95 px-4 pb-3 pt-2.5 backdrop-blur-sm sm:-mx-5 sm:px-5"
                : "contents"
            }
          >
          <button
            type="button"
            onClick={() => {
              // The first click only arms the effect above, which then runs the
              // calculation — calling it here as well would fire two identical
              // requests. Once armed the effect no longer reacts to this button,
              // so later clicks re-run it directly.
              // Phone panel: the signup wall and the outlook live on the second
              // screen. When the free outlooks are used up for this location,
              // or the answer to exactly these inputs is already there, asking
              // again changes nothing — so nothing would move and the wall
              // would never be seen. Go to that screen instead.
              if (
                stepFlow &&
                hasGenerated &&
                ((lockedReason && lockedPincode === pincode) ||
                  (result && calcKey === lastCalcKey.current))
              ) {
                setView("outlook");
                return;
              }
              revealOnResult.current = true;
              if (!hasGenerated) setHasGenerated(true);
              else void computeRoi();
            }}
            disabled={calcLoading || !canGenerate}
            className={`mt-0.5 inline-flex h-10 w-full shrink-0 items-center ${showOutlook ? "lg:!mt-auto" : ""} justify-center gap-2.5 rounded-xl bg-accent px-6 text-[14px] font-semibold text-white transition hover:bg-accent-deep disabled:cursor-not-allowed disabled:opacity-40`}
          >
            {calcLoading ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
                Generating Your Outlook...
              </>
            ) : hasGenerated && result ? (
              <>
                <p className="h-5 w-5" aria-hidden>✓</p>
                Your Outlook Is Ready 
              </>
            ) : (
              <>
                <Sparkles className="h-5 w-5" aria-hidden />
                Generate Your Outlook
              </>
            )}
          </button>
          {!canGenerate && (
            <p className="text-center text-[12px] text-white/35">
              Set {missing.length > 1 ? missing.slice(0, -1).join(", ") + " and " : ""}
              {missing[missing.length - 1]} to begin.
            </p>
          )}
          </div>

          {/* Says what is left, and only once there is something to say. Shown
              on the last free location rather than every time, so it lands as a
              heads-up instead of a running meter nobody asked for. */}
          {canGenerate &&
            !lockedReason &&
            quota !== null &&
            quota.freePincodes - quota.pincodesUsed <= 1 && (
              <p className="text-center text-[12px] text-white/40">
                {quota.pincodesUsed >= quota.freePincodes
                  ? "Last free location — an account opens up every pincode."
                  : "1 free location left — an account opens up every pincode."}
              </p>
            )}
        </div>

        {/* ─────────── RIGHT: catchment + results ─────────── */}
        {/* `z-0` is doing real work: it makes this column its own stacking
            context. The layers inside it are numbered in the thousands to clear
            Leaflet's own panes, and without a context of their own those
            numbers compete with the whole page — the signup wall painted over
            the sticky header and its blur ghosted the nav links. Contained
            here, the column as a whole sits below the header where it belongs,
            and the wall still covers the map inside it. */}
        <div ref={outputRef} className={`relative z-0 flex min-w-0 scroll-mt-20 flex-col ${onInputs ? "hidden" : ""} ${onOutlook && lockedReason ? "min-h-[440px]" : ""}`}>
          {/* The outlook screen's header: back to the inputs, and what this
              outlook was worked out for, on one line. */}
          {onOutlook ? (
            <div className="order-first flex items-center gap-2.5 border-b border-white/[0.07] px-3.5 py-3">
              <button
                type="button"
                onClick={() => setView("inputs")}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-[10px] bg-ink-700 px-3 py-2 text-[13px] font-medium text-white/90 transition hover:bg-ink-600"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden /> Edit inputs
              </button>
              <p className="min-w-0 flex-1 truncate text-right text-[12px] text-white/55">
                {[specs.find((sp) => sp.slug === specSlug)?.label, pinLookup?.city || pinLookup?.district || regionLabel, radiusKm !== null ? `${radiusKm} km` : null]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
          ) : null}
          {/* Catchment view. Empty until the reader asks for an outlook — no map,
              no rings, no numbers, because a catchment nobody chose is a figure
              nobody should read. Once there is a result the map takes over and
              every overlay comes with it. The overlays need z-index: Leaflet's
              own control layers sit at 1000 in this same stacking context. */}
          <div className={`relative z-0 flex-1 overflow-hidden bg-[#0f0f10] lg:min-h-[300px] ${onOutlook ? "order-1 h-[clamp(320px,92vw,420px)] flex-none" : "min-h-[240px]"}`}>
            {/* The phone's outlook screen: a bar across the top of the box holds
                the place, the pincode breakdown button and the radius control,
                and the map fills the rest — so nothing is laid over the map
                and its own place names stay readable. */}
            {onOutlook ? (
              <div aria-hidden className="absolute inset-x-0 top-0 z-[1050] h-[52px] border-b border-white/[0.07] bg-ink-850" />
            ) : null}
            {/* z-0 above is load-bearing: Leaflet numbers its own panes up to
                1000 and its controls above that, and with no stacking context
                of its own the map would compare those against the whole page —
                painting over the sticky header and over the analysis tab
                that overlaps its bottom edge. A stacking context at z-0 keeps
                all of that arithmetic inside this box.

                Faint texture under both states, so the empty panel is not a
                flat void. It is a grid, not a pretend map. */}
            <div
              aria-hidden
              className="absolute inset-0 opacity-[0.13] [background-image:linear-gradient(to_right,#6b7280_1px,transparent_1px),linear-gradient(to_bottom,#6b7280_1px,transparent_1px)] [background-size:56px_56px]"
            />

            {showMap && mapCenter && radiusKm !== null ? (
              <>
                <div className={onOutlook ? "absolute inset-x-0 bottom-0 top-[52px]" : "contents"}>
                  <CatchmentMap
                    center={mapCenter}
                    radiusKm={radiusKm}
                    points={mapPoints}
                    className={onOutlook ? "roi-map-compact" : undefined}
                  />
                </div>

                <span className={`pointer-events-none absolute left-5 top-5 z-[1100] items-center gap-2 rounded-full bg-black/70 py-2 pl-3 pr-4 text-[13px] text-white backdrop-blur-sm ${onOutlook ? "hidden" : "inline-flex"}`}>
                  {/* Same lit orb as the empty state, at chip scale, so the
                      placeholder and the live map read as one thing. */}
                  <span className="relative inline-flex h-5 w-5 shrink-0 items-center justify-center">
                    <span
                      aria-hidden
                      className="how-orb-halo absolute inset-0 rounded-full bg-spark/50 blur-[6px]"
                    />
                    <Image
                      src="/visualize-orb-48.webp"
                      alt=""
                      width={150}
                      height={150}
                      unoptimized
                      aria-hidden
                      className="how-orb-core relative h-5 w-5 object-contain"
                    />
                  </span>
                  Your Future is here...
                </span>

                {/* The radius setter, and the reason it no longer looks like a
                    zoom. It used to be a white +/- stack, which is exactly what
                    every map's zoom control looks like — so "+" appearing to
                    zoom the view *out* read as wired backwards. It is not: a
                    wider radius is a bigger circle, and the map refits to hold
                    it. What was missing was any sign that the buttons move a
                    distance rather than a magnification, so the kilometres are
                    on the control now, minus on the left and plus on the right
                    like the slider it mirrors, in the same dark glass as the
                    other overlays rather than the map's white.

                    One kilometre a press, the same step as that slider. It
                    moved in fives while the readout said 1 km, so the first
                    press jumped to 6 and skipped past every radius a small
                    practice actually has. */}
                <div className={`absolute z-[1100] flex items-center gap-0.5 rounded-full p-1 text-white ring-1 ring-white/15 ${onOutlook ? "right-3 top-[6px] bg-ink-700" : "right-5 top-5 bg-black/70 backdrop-blur-sm"}`}>
                  <button
                    type="button"
                    onClick={() => setRadiusKm((r) => Math.max(1, (r ?? 6) - 1))}
                    disabled={radiusKm <= 1}
                    aria-label="Narrow the service radius by one kilometre"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full text-white/75 transition hover:bg-white/10 hover:text-white disabled:pointer-events-none disabled:opacity-35"
                  >
                    <Minus className="h-4 w-4" aria-hidden />
                  </button>
                  <span aria-hidden className="px-1.5 text-center leading-none">
                    <span className="block text-[13px] font-semibold tabular-nums">
                      {radiusKm} km
                    </span>
                    <span className="mt-0.5 block text-[9px] font-semibold uppercase tracking-wider text-white/45">
                      Radius
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setRadiusKm((r) => Math.min(100, (r ?? 0) + 1))}
                    disabled={radiusKm >= 100}
                    aria-label="Widen the service radius by one kilometre"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full text-white/75 transition hover:bg-white/10 hover:text-white disabled:pointer-events-none disabled:opacity-35"
                  >
                    <Plus className="h-4 w-4" aria-hidden />
                  </button>
                </div>

                {/* The way into the coverage table, on the map it describes.
                    That table is the answer to the question the map itself
                    raises — which pincodes is this circle actually taking in —
                    and it sat far below the fold with nothing up here pointing
                    at it. It glows on the same beat as the orb above it because
                    it is the one thing in this pane that is asking to be
                    pressed; the rest of the overlay is caption. */}
                {hasCoveragePanel && (
                  <button
                    type="button"
                    onClick={revealCoverage}
                    aria-controls={gid("coverage-breakdown")}
                    title="Additional geographical info"
                    aria-label="Additional geographical info — show the pincode coverage breakdown"
                    className={`group/geo absolute left-5 z-[1100] inline-flex h-9 w-9 items-center justify-center rounded-full bg-black/70 text-white/85 ring-1 ring-spark/30 backdrop-blur-sm transition hover:text-white hover:ring-spark/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-spark ${
                      onOutlook ? "!left-3 top-2" : "top-[4.25rem]"
                    }`}
                  >
                    <span
                      aria-hidden
                      className="how-orb-halo pointer-events-none absolute inset-0 rounded-full bg-spark/40 blur-[7px]"
                    />
                    <Layers className="relative h-4 w-4" aria-hidden />
                    {/* Names itself on hover: an icon alone on a map is a
                        guess, and this one leaves the pane when pressed. */}
                    <span className="pointer-events-none absolute left-full top-1/2 ml-2 -translate-y-1/2 whitespace-nowrap rounded-full bg-black/80 px-2.5 py-1 text-[11px] font-medium text-white/85 opacity-0 backdrop-blur-sm transition duration-200 group-hover/geo:opacity-100">
                      Additional geographical info
                    </span>
                  </button>
                )}

                {/* Sits a line above the bottom edge to clear the map's
                    attribution, which is required and cannot leave the corner. */}
                <p className={`pointer-events-none absolute z-[1100] text-[12px] ${
                  onOutlook
                    ? `top-0 block h-[52px] truncate leading-[52px] text-white/80 ${hasCoveragePanel ? "left-[56px]" : "left-3.5"} right-[148px]`
                    : "bottom-8 left-5 max-w-[46%] leading-relaxed text-white/45 sm:max-w-xs"
                }`}>
                  {placeLabel || regionLabel || "Pick a location"}
                </p>
              </>
            ) : (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 p-6 text-center">
                {/* The empty panel is mostly background, so the placeholder is
                    sized to hold it: the same lit orb the "Visualize your
                    Future" chip uses, at panel scale rather than chip scale.
                    Unoptimized because Next's image pipeline would otherwise
                    flatten the animation to a single frame. */}
                <span className="relative inline-flex h-20 w-20 shrink-0 items-center justify-center sm:h-28 sm:w-28">
                  <span
                    aria-hidden
                    className="how-orb-halo absolute inset-0 rounded-full bg-spark/40 blur-[28px]"
                  />
                  <Image
                    src="/visualize-orb.webp"
                    alt=""
                    width={300}
                    height={300}
                    unoptimized
                    aria-hidden
                    className="how-orb-core relative h-20 w-20 object-contain sm:h-28 sm:w-28"
                  />
                </span>
                <span className="inline-flex items-center gap-2.5 text-[18px] font-medium tracking-tight text-white/85 sm:text-[22px]">
                  {hasGenerated && (calcLoading || pinLoading) && (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                  )}
                  Your Future Takes Shape Here
                </span>
                {!hasGenerated && (
                  <p className="max-w-[20rem] text-[13px] leading-relaxed text-white/35">
                    Choose your specialisation, set your practice location and
                    numbers to map your patient reach and clinical impact.
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Clinical Impact Analysis — the cards exist only once the outlook
              the reader asked for has come back, and arrive with the map.
              Before that they would be five headings over five dashes, which
              reads as a panel that failed to load rather than one waiting for
              an answer.

              Called "ROI Analysis" until it was pointed out that a doctor
              reading a panel about patients reached and disease burden is not
              being shown a return on investment. */}
          {showOutlook && (
            <div className={`relative p-3.5 sm:p-4 ${onOutlook ? "order-2 border-t border-white/[0.07]" : "border-t border-white/[0.07]"}`}>
              <span className={`inline-flex items-center gap-2 text-white/85 ${onOutlook ? "mb-2.5 text-[14px] font-semibold" : "absolute -top-[17px] left-5 rounded-t-lg bg-ink-800 px-4 py-2 text-[13px]"}`}>
                Your Practice Outlook
                <ChevronDown className="h-3.5 w-3.5 text-white/50" aria-hidden />
              </span>

              {/* Column widths and the 10px gutter are the Figma's. On wide
                  screens the four cards sit two rows by two — area and
                  population on top, revenue and burden beneath — and the gauge
                  keeps the right-hand column to itself, across both rows,
                  because it is one dial and does not stack. The two wrappers
                  below dissolve into that grid there (lg:contents) and only
                  stack their cards on narrower screens. */}
              {/* Below lg: two columns. Population and disease burden — the
                  burden is a share of that population — sit side by side on one
                  row; the area leads across the full width, and the financials
                  and the gauge follow. */}
              <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-[229fr_257fr_257fr]">
                {/* The ground, and who is standing on it */}
                <div className="contents">
                  {/* The circle before any population is counted into it: how
                      much ground it covers, and how many pincodes that ground
                      is spread across. It leads the grid because it is the
                      premise every other card is measured over. */}
                  <div className="relative order-1 col-span-2 flex-1 rounded-xl bg-ink-600 p-3.5 lg:order-none lg:col-span-1 lg:col-start-1 lg:row-start-1">
                    <div
                      aria-hidden
                      className="pointer-events-none absolute inset-0 overflow-hidden rounded-xl"
                    >
                      <div className="absolute -left-20 -top-10 h-40 w-52 rounded-full bg-white/[0.07] blur-3xl" />
                    </div>
                    <p className="relative inline-flex items-center gap-1.5 text-[13px] text-[#A5A5A5]">
                      Your Practice Geography
                      <span
          className="group/info relative -m-1 inline-flex cursor-help rounded-full p-1 outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
          tabIndex={0}
          role="button"
          aria-label="More information"
          onClick={(e) => e.preventDefault()}
        >
                        <Info className="h-3 w-3 text-[#A5A5A5]" aria-hidden />
                        <span className="pointer-events-none absolute left-0 top-full z-50 mt-2 w-max max-w-[15rem] rounded-lg border border-white/10 bg-black/90 px-3 py-1.5 text-[11px] font-medium leading-snug text-white/70 opacity-0 shadow-lg backdrop-blur transition duration-200 group-hover/info:opacity-100 group-focus/info:opacity-100">
                          Based on the practice location and radius you set, the total practice area and number of pincodes within reach are shown here.
                        </span>
                      </span>
                    </p>
                    <p className="relative mt-1.5 text-xl font-bold tabular-nums text-white">
                      {areaLabel ? <>{areaLabel} km&sup2;</> : "—"}
                    </p>
                    <p className="relative text-[11px] text-[#A5A5A5]">
                      Serviceable area based on your selected practice radius
                    </p>
                    {/* Centre-aligned rather than baseline: a baseline row would
                        hang the pin below the digits it sits beside.

                        A button rather than a paragraph wherever the table
                        exists: this count and that table are the same fact, so
                        the number is the natural way down to it. The group-hover
                        classes on the shared children are inert in the other
                        branch, which has no group to hover. */}
                    {hasCoveragePanel ? (
                      <button
                        type="button"
                        onClick={revealCoverage}
                        aria-controls={gid("coverage-breakdown")}
                        aria-label={`${pincodesCovered ?? "No"} pincodes covered — show the coverage breakdown`}
                        className="group/pin relative mt-2.5 flex w-full flex-wrap items-center gap-x-2 rounded-sm text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/70 focus-visible:ring-offset-2 focus-visible:ring-offset-ink-600"
                      >
                        {pincodesCoveredRow}
                        <ChevronRight
                          aria-hidden
                          className="h-3.5 w-3.5 shrink-0 text-[#A5A5A5] transition group-hover/pin:translate-x-0.5 group-hover/pin:text-white"
                        />
                      </button>
                    ) : (
                      <p className="relative mt-2.5 flex flex-wrap items-center gap-x-2">
                        {pincodesCoveredRow}
                      </p>
                    )}
                  </div>

                  <div className="order-2 flex min-w-0 flex-1 flex-col rounded-xl bg-ink-600 p-3 sm:p-3.5 lg:order-none lg:col-start-2 lg:row-start-1">
                    <p className="inline-flex items-center gap-1.5 text-[12px] text-[#A5A5A5] sm:text-[13px]">
                      Catchment Population
                      <span
          className="group/info relative -m-1 inline-flex cursor-help rounded-full p-1 outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
          tabIndex={0}
          role="button"
          aria-label="More information"
          onClick={(e) => e.preventDefault()}
        >
                        <Info className="h-3 w-3 text-[#A5A5A5]" aria-hidden />
                        <span className="pointer-events-none absolute left-1/2 top-full z-50 mt-2 w-max max-w-[15rem] -translate-x-1/2 rounded-lg border border-white/10 bg-black/90 px-3 py-1.5 text-[11px] font-medium leading-snug text-white/70 opacity-0 shadow-lg backdrop-blur transition duration-200 group-hover/info:opacity-100 group-focus/info:opacity-100">
                          This shows the estimated number of people living within your practice radius.
                        </span>
                      </span>
                    </p>
                    <p className="mt-1.5 text-xl font-bold tabular-nums text-white">
                      {serviceablePopulation
                        ? `${formatPeopleShort(serviceablePopulation)}+`
                        : "—"}
                    </p>
                    <p className="text-[11px] text-[#A5A5A5]">
                      People within your practice radius
                    </p>
                    <div className="mt-auto"><FigureRow filled={serviceablePopulation ? 10 : 0} tone="accent" /></div>
                  </div>
                </div>

                {/* The need, and what meeting it is worth */}
                <div className="contents">
                  <div className="order-3 flex min-w-0 flex-1 flex-col rounded-xl bg-accent p-3 sm:p-3.5 lg:order-none lg:col-start-2 lg:row-start-2">
                    <p className="inline-flex items-center gap-1.5 text-[12px] text-white sm:text-[13px]">
                      Estimated Disease Burden
                      <span
          className="group/info relative -m-1 inline-flex cursor-help rounded-full p-1 outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
          tabIndex={0}
          role="button"
          aria-label="More information"
          onClick={(e) => e.preventDefault()}
        >
                        <Info className="h-3 w-3 text-white" aria-hidden />
                        <span className="pointer-events-none absolute right-0 top-full z-50 mt-2 w-max max-w-[15rem] rounded-lg border border-white/10 bg-black/90 px-3 py-1.5 text-[11px] font-medium leading-snug text-white/70 opacity-0 shadow-lg backdrop-blur transition duration-200 group-hover/info:opacity-100 group-focus/info:opacity-100">
                          Estimated from the population within your practice radius and the disease prevalence for the specialisation you selected.
                        </span>
                      </span>
                    </p>
                    <p className="mt-1.5 text-xl font-bold tabular-nums text-white">
                      {prevalenceCount ? `${formatPeopleShort(prevalenceCount)}+` : "—"}
                    </p>
                    <p className="text-[11px] text-white">
                      People who need care within your practice radius
                    </p>
                    <FigureRow filled={burdenFigures} tone="white" />
                  </div>

                  {/* flex-1 is the one departure from the original: this card
                      used to be the whole column, and now shares it with the
                      burden card above. */}
                  <div className="relative order-4 col-span-2 flex flex-1 flex-col justify-center rounded-xl bg-ink-600 p-3.5 lg:order-none lg:col-span-1 lg:col-start-1 lg:row-start-2">
                    <div
                      aria-hidden
                      className="pointer-events-none absolute inset-0 overflow-hidden rounded-xl"
                    >
                      <div className="absolute -top-28 left-0 right-0 h-56 rounded-[50%] bg-white/[0.06] blur-3xl" />
                    </div>
                    <p className="relative inline-flex items-center gap-1.5 text-[13px] text-[#A5A5A5]">
                      Projected Practice Financials
                      <span
          className="group/info relative -m-1 inline-flex cursor-help rounded-full p-1 outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
          tabIndex={0}
          role="button"
          aria-label="More information"
          onClick={(e) => e.preventDefault()}
        >
                        <Info className="h-3 w-3 text-[#A5A5A5]" aria-hidden />
                        <span className="pointer-events-none absolute left-0 top-full z-50 mt-2 w-max max-w-[15rem] rounded-lg border border-white/10 bg-black/90 px-3 py-1.5 text-[11px] font-medium leading-snug text-white/70 opacity-0 shadow-lg backdrop-blur transition duration-200 group-hover/info:opacity-100 group-focus/info:opacity-100">
                          This projects the annual gross fees from the outpatient and procedure volumes and average fees you set.
                        </span>
                      </span>
                    </p>
                    <p className="relative mt-2.5 text-3xl font-bold leading-none tabular-nums text-white">
                      {hasGenerated ? formatINRShort(projectedRevenue) : "—"}
                    </p>
                    <p className="relative mt-3 text-[12px] leading-relaxed text-[#A5A5A5]">
                      Estimated annually based on the volumes and fees you set.
                    </p>
                  </div>
                </div>

                {/* Impact — the right-hand column, across both rows */}
                <div className="order-5 col-span-2 flex flex-col rounded-xl bg-ink-600 p-3.5 lg:order-none lg:col-span-1 lg:col-start-3 lg:row-span-2 lg:row-start-1">
                  <p className="inline-flex items-center gap-2 text-[13px] text-[#A5A5A5]">
                    Your Clinical Impact
                    <span
          className="group/info relative -m-1 inline-flex cursor-help rounded-full p-1 outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
          tabIndex={0}
          role="button"
          aria-label="More information"
          onClick={(e) => e.preventDefault()}
        >
                      <Info className="h-3.5 w-3.5 text-[#A5A5A5]" aria-hidden />
                      <span className="pointer-events-none absolute right-0 top-full z-50 mt-2 w-max max-w-[15rem] rounded-lg border border-white/10 bg-black/90 px-3 py-1.5 text-[11px] font-medium leading-snug text-white/70 opacity-0 shadow-lg backdrop-blur transition duration-200 group-hover/info:opacity-100 group-focus/info:opacity-100">
                        This compares the number of patients you expect to care for each year with the estimated disease burden within your practice radius.
                      </span>
                    </span>
                  </p>
                  <div className="flex flex-1 items-center">
                    <ImpactGauge pct={impactPct} />
                  </div>
                  <p className="mt-3 text-center text-[12px] text-[#A5A5A5]">
                    Of the local disease burden you could address annually
                  </p>
                </div>
              </div>

              {calcError && (
                <p className="mt-3 text-center text-xs text-red-300" role="alert">
                  {calcError}
                </p>
              )}

              <p className="mt-3 flex items-center justify-center gap-2 text-center text-[12px] text-white/35">
                <Info className="h-3.5 w-3.5 shrink-0" aria-hidden />
                Estimates are based on aggregated healthcare data &amp; Industry Benchmarks
              </p>
            </div>
          )}

          {/* The CTA is not part of the outlook, so it stays put whether or not
              there is one to read. */}
          {(onCtaClick || ctaLabel) && (
            <div className={`flex justify-center border-t border-white/[0.07] p-4 sm:p-5 ${onOutlook ? "order-3" : ""}`}>
              {onCtaClick ? (
                <button
                  type="button"
                  onClick={onCtaClick}
                  className="rounded-[10px] bg-accent px-7 py-3 text-sm font-semibold text-white transition hover:bg-accent-deep"
                >
                  {ctaLabel ?? "Speak to Legends of Medicine Concierge"}
                </button>
              ) : (
                <a
                  href={ctaHref}
                  className="rounded-[10px] bg-accent px-7 py-3 text-sm font-semibold text-white transition hover:bg-accent-deep"
                >
                  {ctaLabel}
                </a>
              )}
            </div>
          )}

          {/* The wall, over the whole results column: map, cards and all. It is
              the last child so it paints above them, and it covers the column
              rather than the page because the inputs on the left stay usable —
              a reader can see exactly what they were about to ask for. */}
          {lockedReason && (
            <RoiSignupGate reason={lockedReason} quota={quota} />
          )}
        </div>
      </div>

      {/* ─────────── Method + per-pincode breakdown ─────────── */}
      {/* Both notes explain a population count, so they wait for one to exist —
          otherwise the resting panel carries a footer about numbers it is not
          showing, and pushes its own controls off the bottom of the screen. */}
      {!compact && showMap && !onInputs && (
        <div className={`border-t border-white/[0.07] ${onOutlook ? "space-y-2.5 p-3" : "p-4 sm:p-5"}`}>
          {(coverage.length > 0 || densityFallback) && (
            /* Collapsed like the method note under it. The table can run to
               dozens of rows, so left open it buries everything under a scroll
               of detail nobody has asked for yet; the summary line keeps the one
               fact worth reading at a glance. It leads the two because it is the
               one a reader comes looking for — the Serviceable Area card sends
               them straight here. Native <details>, so that arrives open on a
               keyboard, on touch, and with no JS at all. */
            <details
              id={gid("coverage-breakdown")}
              ref={coverageRef}
              className={`group bg-ink-850 ${onOutlook ? "rounded-xl ring-1 ring-white/[0.06]" : "rounded-lg"}`}
            >
              <summary className={`flex cursor-pointer list-none items-center justify-between transition hover:brightness-110 [&::-webkit-details-marker]:hidden ${onOutlook ? "gap-3 px-3.5 py-3" : "gap-3 px-5 py-2.5"}`}>
                {onOutlook ? (
                  /* Phone: an icon, the title, and the one-line summary under it. */
                  <>
                    <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent/15 ring-1 ring-accent/25">
                      <Layers className="h-4 w-4 text-accent-soft" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[clamp(13px,3.7vw,14.5px)] font-semibold leading-snug text-white">
                        Additional Geographical Info
                      </span>
                      <span className="mt-0.5 block text-[clamp(11px,3.1vw,12px)] leading-snug text-white/55">
                        {coverageSummary}
                      </span>
                    </span>
                  </>
                ) : (
                <span className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                  <span className="text-sm font-semibold text-white">
                    Additional Geographical Info
                  </span>
                  <span className="text-xs text-white/60">{coverageSummary}</span>
                </span>
                )}
                <ChevronDown
                  aria-hidden
                  className="h-4 w-4 shrink-0 text-white/45 transition-transform duration-200 group-open:rotate-180"
                />
              </summary>

              <div className={onOutlook ? "px-3.5 pb-3.5" : "px-5 pb-5"}>
                {densityFallback ? (
                  <p className="rounded-lg bg-ink-800 p-3 text-xs leading-relaxed text-white/60">
                    No population-grid cells fall inside this radius, so the catchment
                    above is an area × density estimate rather than a pincode-by-pincode
                    count. This happens in sparsely populated areas where the grid has
                    nothing to measure — widen the radius for a counted figure.
                  </p>
                ) : (
                  <>
                    <p className={`leading-relaxed text-white/45 ${onOutlook ? "text-[11.5px]" : "mt-1 text-xs"}`}>
                      The model centres your selected radius on the mapped centre point
                      of your practice pincode and accounts for every surrounding pincode
                      that overlaps it. Use the coverage and care-need estimates to
                      identify where the opportunity to extend care lies and decide where
                      awareness, referral and access efforts should focus.
                    </p>

                    {/* One control, on the right, above the column headers it reorders.
                        Native select: it opens without JS and gets the OS picker on
                        touch, where a custom menu over a scrolling table would fight
                        the finger. */}
                    <div className={`flex items-center justify-end gap-2 ${onOutlook ? "mt-3" : "mt-4"}`}>
                      <label
                        htmlFor={gid("coverage-sort")}
                        className="text-[11px] uppercase tracking-wider text-white/40"
                      >
                        Sort
                      </label>
                      <select
                        id={gid("coverage-sort")}
                        value={coverageSort}
                        onChange={(e) => setCoverageSort(e.target.value as CoverageSortKey)}
                        className="cursor-pointer rounded-md bg-ink-800 px-2 py-1 text-xs text-white/80 ring-1 ring-white/10 transition hover:text-white focus:outline-none focus:ring-1 focus:ring-accent"
                      >
                        {COVERAGE_SORTS.map((s) => (
                          <option key={s.key} value={s.key} className="bg-ink-800 text-white">
                            {s.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    {onOutlook ? (
                      /* Phone: one row per pincode, nothing to scroll sideways.
                         Pincode and area on the left, people who need care on the
                         right, and the coverage bar with distance and share under
                         them. The first six, then "Show all". */
                      <>
                        <ul className="mt-2 divide-y divide-white/[0.06] overflow-hidden rounded-lg bg-ink-800/60 ring-1 ring-white/5">
                          {(showAllPins ? sortedCoverage : sortedCoverage.slice(0, 6)).map((c) => {
                            const isHome = c.pincode === result?.pincode;
                            const pct = c.exposurePct >= 99.95 ? "100%" : `${c.exposurePct.toFixed(1)}%`;
                            return (
                              <li key={c.pincode} className={`px-3 py-2.5 ${isHome ? "bg-accent/10" : ""}`}>
                                <div className="flex items-start justify-between gap-3">
                                  <div className="min-w-0">
                                    <p className="flex items-center gap-2 text-[13px] font-semibold tabular-nums text-white">
                                      {c.pincode}
                                      {isHome ? (
                                        <span className="rounded-full bg-accent/20 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-accent-soft">
                                          yours
                                        </span>
                                      ) : null}
                                    </p>
                                    <p className="mt-0.5 truncate text-[12px] text-white/60">
                                      {c.office ? cleanAreaName(c.office) : "—"}
                                    </p>
                                  </div>
                                  <div className="shrink-0 text-right">
                                    <p className="text-[13px] font-semibold tabular-nums text-white">
                                      {formatNumber(reconciledPrevalence.get(c.pincode) ?? 0)}
                                    </p>
                                    <p className="text-[10.5px] text-white/45">need care</p>
                                  </div>
                                </div>
                                <div className="mt-2 flex items-center gap-2">
                                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
                                    <div
                                      className="h-full rounded-full bg-accent"
                                      style={{ width: `${Math.max(2, Math.min(100, c.exposurePct))}%` }}
                                    />
                                  </div>
                                  <span className="shrink-0 text-[11px] tabular-nums text-white/55">
                                    {isHome ? "centre" : `${c.distanceKm.toFixed(1)} km`} · {pct} covered
                                  </span>
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                        {sortedCoverage.length > 6 ? (
                          <button
                            type="button"
                            onClick={() => setShowAllPins((v) => !v)}
                            className="mt-2 w-full rounded-lg bg-ink-800 py-2 text-[12.5px] font-medium text-accent-soft ring-1 ring-white/10 transition hover:bg-ink-700"
                          >
                            {showAllPins ? "Show fewer" : `Show all ${sortedCoverage.length} pincodes`}
                          </button>
                        ) : null}
                      </>
                    ) : (
                    <div className="mt-2 max-h-72 overflow-y-auto rounded-lg ring-1 ring-white/5">
                      <table className="w-full border-collapse text-left text-xs">
                        <thead className="sticky top-0 z-10 bg-ink-800">
                          <tr className="text-[11px] uppercase tracking-wider text-white/45">
                            <th scope="col" className="px-3 py-2 font-medium">Pincode</th>
                            <th scope="col" className="px-3 py-2 font-medium">Area</th>
                            <th scope="col" className="px-3 py-2 text-right font-medium">
                              Distance
                            </th>
                            <th scope="col" className="px-3 py-2 font-medium">Coverage</th>
                            <th scope="col" className="px-3 py-2 text-right font-medium">
                              People Who Need Care
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {sortedCoverage.map((c) => {
                            const isHome = c.pincode === result?.pincode;
                            return (
                              <tr
                                key={c.pincode}
                                className={
                                  isHome
                                    ? "border-t border-white/5 bg-accent/10"
                                    : "border-t border-white/5"
                                }
                              >
                                <td className="whitespace-nowrap px-3 py-2 font-medium tabular-nums text-white">
                                  {c.pincode}
                                  {isHome && (
                                    <span className="ml-2 rounded-full bg-accent/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-accent-soft">
                                      yours
                                    </span>
                                  )}
                                </td>
                                <td className="px-3 py-2 text-white/70">
                                  {c.office ? cleanAreaName(c.office) : "—"}
                                </td>
                                {/* The circle is centred on this pincode's population-weighted
                                    point while distances are measured to India Post's geometric
                                    centre, so its own row lands ~0.5 km from itself. That gap is
                                    an artefact of two different centres, not a real distance —
                                    name the row for what it is instead of printing it. */}
                                <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums text-white/70">
                                  {isHome ? (
                                    <span className="text-white/50">centre</span>
                                  ) : (
                                    `${c.distanceKm.toFixed(1)} km`
                                  )}
                                </td>
                                <td className="px-3 py-2">
                                  <div className="flex items-center gap-2">
                                    <div
                                      className="h-1.5 w-16 shrink-0 overflow-hidden rounded-full bg-white/10"
                                      aria-hidden="true"
                                    >
                                      <div
                                        className="h-full rounded-full bg-accent"
                                        style={{
                                          width: `${Math.max(2, Math.min(100, c.exposurePct))}%`,
                                        }}
                                      />
                                    </div>
                                    <span className="tabular-nums text-white/80">
                                      {c.exposurePct >= 99.95
                                        ? "100%"
                                        : `${c.exposurePct.toFixed(1)}%`}
                                    </span>
                                  </div>
                                </td>
                                <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums text-white">
                                  {formatNumber(reconciledPrevalence.get(c.pincode) ?? 0)}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                    )}
                    <p className={`mt-3 text-xs text-white/55 ${onOutlook ? "text-center" : "text-right"}`}>
                      {formatNumber(coverage.length)} pincode
                      {coverage.length === 1 ? "" : "s"} ·{" "}
                      <span className="font-semibold text-white/80">
                        {formatNumber(prevalenceCount)}
                      </span>{" "}
                      people estimated to need care within your practice radius
                    </p>
                  </>
                )}
              </div>
            </details>
          )}

          {/* Collapsed by default: reassurance-on-demand, not something the
              reader needs before the numbers above — which is why it sits under
              the table rather than over it, where it was the first thing anyone
              scrolling this far met. Native <details> so it works without JS,
              on keyboard, and on touch. */}
          <details
            className={`group bg-ink-850 ${onOutlook ? "rounded-xl ring-1 ring-white/[0.06]" : `rounded-lg ${hasCoveragePanel ? "mt-3" : ""}`}`}
          >
            <summary className={`flex cursor-pointer list-none items-center justify-between transition hover:brightness-110 [&::-webkit-details-marker]:hidden ${onOutlook ? "gap-3 px-3.5 py-3" : "gap-3 px-5 py-2.5"}`}>
              {/* Same treatment as the breakdown row above it: two sibling
                  accordions that sit one above the other have to read as a
                  pair, and one of them dimmed looks disabled rather than
                  secondary. */}
              {onOutlook ? (
                <>
                  <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent/15 ring-1 ring-accent/25">
                    <Sparkles className="h-4 w-4 text-accent-soft" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[clamp(13px,3.7vw,14.5px)] font-semibold leading-snug text-white">
                      How the Intelligence Layer Is Built
                    </span>
                    <span className="mt-0.5 block text-[clamp(11px,3.1vw,12px)] leading-snug text-white/55">
                      Data sources and method
                    </span>
                  </span>
                </>
              ) : (
              <span className="text-sm font-semibold text-white">
                How the Intelligence Layer Is Built
              </span>
              )}
              <ChevronDown
                aria-hidden
                className="h-4 w-4 shrink-0 text-white/45 transition-transform duration-200 group-open:rotate-180"
              />
            </summary>
            <p className={`leading-relaxed text-white/55 ${onOutlook ? "px-3.5 pb-3.5 text-[12px]" : "px-5 pb-4 text-xs"}`}>
              India is mapped into approximately 200 m population cells, allowing the
              model to estimate the people within your selected radius cell by
              cell&mdash;not by multiplying area by average density. It combines Google
              Open Buildings, GHSL, WorldPop and Meta HRSL, maps the results to 2025
              pincode boundaries and calibrates them against ground-truth data from
              hundreds of pincodes. The resulting population is then combined with
              prevalence data for the selected specialisation to estimate how many people
              may need care. These are modelled estimates, not census counts.
            </p>
          </details>
        </div>
      )}
    </section>
  );
}
