import type { FaqItem } from "@/components/FaqGrid";
import {
  COMING_SOON,
  DEFAULT_HOMEPAGE,
  type HomepageContent,
  type JourneyCard,
  type PathStep,
} from "@/lib/homepageContent";

/**
 * Reads the homepage text from the admin's "Homepage" tab.
 *
 * - An editable field left empty, or no record at all, shows "Coming soon" —
 *   never built-in text (the team asked that missing content say so).
 * - Section headings, button texts and links are fixed: they are not on the
 *   tab and always come from homepageContent.ts.
 * - If the backend cannot be reached or answers with an error, the page keeps
 *   its full text (homepageContent.ts) rather than "Coming soon" everywhere:
 *   an outage is not missing content.
 * The newest record wins, so a second record added by mistake is harmless.
 */

const NOCODE_BASE = process.env.NOCODE_API_BASE_URL || "";
const NOCODE_APP_ID = process.env.NOCODE_APP_ID || "";
const NOCODE_ORG_ID = process.env.NOCODE_ORG_ID || "";
const NOCODE_API_KEY = process.env.NOCODE_API_KEY || "";
const HOMEPAGE_MODULE = process.env.NOCODE_HOMEPAGE_MODULE || "homepage";

type Row = Record<string, unknown>;

/** Trimmed text, or the fallback when it is empty or not text. */
function text(row: Row, key: string, fallback: string): string {
  const v = row[key];
  return typeof v === "string" && v.trim() ? v.trim() : fallback;
}

/** A JSON list field, which may arrive as an array or as JSON text. */
function list(row: Row, key: string): unknown[] {
  const v = row[key];
  if (Array.isArray(v)) return v;
  if (typeof v === "string" && v.trim()) {
    try {
      const parsed = JSON.parse(v);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/** Each item made of the named text parts; items missing a required part are dropped. */
function objects<T extends Record<string, string>>(
  row: Row,
  key: string,
  parts: (keyof T)[],
  required: (keyof T)[],
): T[] {
  return list(row, key)
    .map((item) => {
      const o = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;
      return Object.fromEntries(parts.map((p) => [p, str(o[p as string])])) as T;
    })
    .filter((item) => required.every((p) => item[p]));
}

/**
 * One record from the Homepage tab, merged over the fallback. Exported for tests.
 *
 * Section headings, button texts and links, and the film heading (it shows the
 * Featured Programme) are fixed: they are not on the tab, so they always come
 * from homepageContent.ts, even if an older record still holds a value.
 */
export function mergeHomepage(row: Row | null): HomepageContent {
  const d = DEFAULT_HOMEPAGE;
  // No record (or the backend could not be reached) is treated as every
  // editable field being empty: each shows "Coming soon", never built-in text.
  const r: Row = row ?? {};

  const taglines = list(r, "heroTaglines").map(str).filter(Boolean);
  const faqs: FaqItem[] = objects<{ category: string; question: string; answer: string }>(
    r,
    "faqs",
    ["category", "question", "answer"],
    ["question", "answer"],
  ).map((f) => ({ tag: f.category || "General", q: f.question, a: f.answer }));

  // The headline is two words; with both empty it reads "Coming soon" once.
  const titleLead = text(r, "heroTitleLead", "");
  const titleHighlight = text(r, "heroTitleHighlight", "");

  return {
    hero: {
      titleLead: titleLead || (titleHighlight ? "" : COMING_SOON),
      titleHighlight,
      subtitle: text(r, "heroSubtitle", COMING_SOON),
      taglines: taglines.length ? taglines : [COMING_SOON],
      ctaLabel: d.hero.ctaLabel,
      ctaLink: d.hero.ctaLink,
    },
    journey: {
      heading: d.journey.heading,
      // Empty = the section says "Coming soon" (see JourneySection).
      cards: objects<{ title: string; subtitle: string; body: string }>(
        r,
        "journeyCards",
        ["title", "subtitle", "body"],
        ["title"],
      ) as JourneyCard[],
    },
    film: { heading: d.film.heading },
    programmes: {
      heading: d.programmes.heading,
      intro: text(r, "programmesIntro", COMING_SOON),
      programmesCtaLabel: d.programmes.programmesCtaLabel,
      legendsCtaLabel: d.programmes.legendsCtaLabel,
    },
    path: {
      eyebrow: d.path.eyebrow,
      heading: d.path.heading,
      // Empty = the section says "Coming soon" (see HowItWorks emptyText).
      steps: objects<{ label: string; title: string; description: string }>(
        r,
        "pathSteps",
        ["label", "title", "description"],
        ["title"],
      ) as PathStep[],
    },
    roi: {
      heading: d.roi.heading,
      subtitle: text(r, "roiSubtitle", COMING_SOON),
      closingHeading: d.roi.closingHeading,
      closingText: text(r, "closingText", COMING_SOON),
      conciergeCtaLabel: d.roi.conciergeCtaLabel,
      programmesCtaLabel: d.roi.programmesCtaLabel,
    },
    certificates: {
      eyebrow: d.certificates.eyebrow,
      titleLead: d.certificates.titleLead,
      titleHighlight: d.certificates.titleHighlight,
      text: text(r, "certText", COMING_SOON),
      ctaLabel: d.certificates.ctaLabel,
    },
    faq: {
      heading: d.faq.heading,
      subtitle: text(r, "faqSubtitle", COMING_SOON),
      // Empty = the section says "Coming soon" (see FaqSection).
      items: faqs,
    },
  };
}

/** The homepage text: the Homepage tab's newest record over the fallback. Never throws. */
export async function fetchHomepageContent(): Promise<HomepageContent> {
  if (!NOCODE_BASE || !NOCODE_APP_ID) return DEFAULT_HOMEPAGE;
  const url = `${NOCODE_BASE}/api/data/${encodeURIComponent(HOMEPAGE_MODULE)}?sortBy=id&sortOrder=DESC&page=1&limit=1`;
  const headers: Record<string, string> = { "app-id": NOCODE_APP_ID };
  if (NOCODE_API_KEY) headers["x-api-key"] = NOCODE_API_KEY;
  if (NOCODE_ORG_ID) headers["org-id"] = NOCODE_ORG_ID;
  try {
    const res = await fetch(url, { cache: "no-store", headers });
    if (!res.ok) return DEFAULT_HOMEPAGE;
    const json = await res.json().catch(() => null);
    const rows = [json?.data?.rows, json?.data?.data, json?.data].find(Array.isArray) as Row[] | undefined;
    return mergeHomepage(rows?.[0] ?? null);
  } catch (err) {
    console.error("[homepage] could not read the Homepage tab; using the fallback text", err);
    return DEFAULT_HOMEPAGE;
  }
}
