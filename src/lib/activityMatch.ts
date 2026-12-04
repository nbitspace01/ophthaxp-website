import type { ActivityEvent, ActivityKind } from "@/lib/activity";

/**
 * Your Match from activity: score each programme the doctor has not applied
 * for by what they have done, and pick the highest.
 *
 * How much each thing counts, before it fades:
 *   outlook (ran Visualise your future)  6   — the strongest sign of intent
 *   programme (viewed its page)          5
 *   video (played its film)              4
 *   legend (opened the Legend's profile) 4
 *   filter (tapped a specialty)          2
 *
 * An action counts in full for the programme it was about (its page, its film,
 * its Legend) and at 40% for every other programme in the same specialty. Older
 * actions count less: the weight halves every 14 days, so what someone is
 * looking at now outweighs what they looked at last month.
 */

const WEIGHT: Record<ActivityKind, number> = {
  outlook: 6,
  programme: 5,
  video: 4,
  legend: 4,
  filter: 2,
};
const HALF_LIFE_DAYS = 14;
const SAME_SPECIALTY = 0.4;

export interface MatchCandidate {
  slug: string;
  name: string;
  /** Specialty words from its tags and name. */
  words: string[];
  /** The specialty words in its name alone: a closer match than a tag. */
  nameWords?: string[];
  /** The Legend's slug, to credit a profile visit. */
  legendSlug?: string;
}

export interface ActivityMatch {
  slug: string;
  reason: string;
}

/** "glaucoma" → "Glaucoma", "ocular surface" → "Ocular Surface". */
function title(word: string): string {
  return word.replace(/\b\w/g, (ch) => ch.toUpperCase());
}

/**
 * The reason an action gives. `similar` is the specialty word it shares with a
 * programme it was not about — viewing the Glaucoma programme makes another
 * glaucoma programme "similar", and says so rather than naming the other one.
 */
function label(e: ActivityEvent, similar?: string): string {
  const what = e.name || (e.words?.[0] ?? "");
  if (similar && (e.k === "programme" || e.k === "video" || e.k === "legend")) {
    return `viewed similar ${title(similar)} programmes`;
  }
  switch (e.k) {
    case "outlook":
      return `ran a ${what} outlook`;
    case "programme":
      return `viewed ${what}`;
    case "video":
      return `watched the ${what} film`;
    case "legend":
      return `opened ${what}'s profile`;
    case "filter":
      return `looked at ${what} programmes`;
  }
}

/** The single best match, or null with nothing to go on. */
export function matchFromActivity(
  candidates: MatchCandidate[],
  events: ActivityEvent[],
  now = Date.now(),
): ActivityMatch | null {
  return matchesFromActivity(candidates, events, 1, now)[0] ?? null;
}

/**
 * The best `limit` matches, best first, each with its own reason. Only
 * programmes the activity actually points at are returned — none at all when
 * there is no activity, rather than a programme picked for no reason.
 */
export function matchesFromActivity(
  candidates: MatchCandidate[],
  events: ActivityEvent[],
  limit = 3,
  now = Date.now(),
): ActivityMatch[] {
  if (!candidates.length || !events.length) return [];

  const scored: { slug: string; score: number; why: Map<string, number> }[] = [];
  for (const c of candidates) {
    let score = 0;
    const why = new Map<string, number>();
    for (const e of events) {
      const fade = Math.pow(0.5, Math.max(0, now - e.at) / 86_400_000 / HALF_LIFE_DAYS);
      const w = WEIGHT[e.k] * fade;
      let got = 0;
      let similar: string | undefined;
      if ((e.k === "programme" || e.k === "video") && e.slug && e.slug === c.slug) got = w;
      else if (e.k === "legend" && e.slug && c.legendSlug && e.slug === c.legendSlug) got = w;
      else if (e.words?.length) {
        // How closely the specialty matches: all of the action's specialty
        // words found on the programme counts in full, half of them half.
        const share = e.words.filter((word) => c.words.includes(word)).length / e.words.length;
        // A programme named for the specialty edges out one only tagged with it.
        const named = e.words.some((word) => c.nameWords?.includes(word)) ? 1.15 : 1;
        if (share > 0) {
          got = (e.k === "outlook" || e.k === "filter" ? w : w * SAME_SPECIALTY) * share * named;
          similar = e.words.find((word) => c.words.includes(word));
        }
      }
      if (got > 0) {
        score += got;
        const l = label(e, similar);
        why.set(l, (why.get(l) ?? 0) + got);
      }
    }
    if (score > 0) scored.push({ slug: c.slug, score, why });
  }

  // Highest first; equal scores keep the programmes' own order (stable sort).
  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((m) => {
      const top = [...m.why.entries()].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([l]) => l);
      return { slug: m.slug, reason: `Because you ${top.join(" and ")}.` };
    });
}
