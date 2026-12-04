import type { Program } from "@/types";
import type { OutlookSnapshot } from "@/lib/outlookSnapshot";

/**
 * "Your Match": the programme recommended from what the doctor has done.
 *
 * The signals used are the ones the site records today:
 *
 *  1. Specialty — the specialty of their latest Visualise your future outlook
 *     against each programme's specialties (or its name). The strongest signal:
 *     someone sizing a cataract practice is shown a cataract programme.
 *  2. Location — the place of that outlook against the city of the programme's
 *     Legend. A tie-breaker between programmes of the same specialty.
 *  3. Applications — a programme already applied for is never the match.
 *
 * With no outlook, or no programme that matches it, the match is what it was
 * before: the first programme not yet applied for. Viewed topics, watched
 * Legend videos and tool usage are not recorded anywhere yet; they can be added
 * here as further signals once they are.
 *
 * The reason is returned with the match, so the panel can say why this one.
 */

/** Specialty words that identify an area of ophthalmology. */
const SPECIALTY_WORDS = [
  "cataract",
  "phaco",
  "cornea",
  "ocular surface",
  "glaucoma",
  "retina",
  "vitreo",
  "refractive",
  "oculoplasty",
  "oculoplastic",
  "paediatric",
  "pediatric",
  "squint",
  "strabismus",
  "neuro",
  "uveitis",
  "practice mastery",
  "practice management",
];

function norm(text: string | null | undefined): string {
  return String(text ?? "")
    .toLowerCase()
    .replace(/[-_|&,/]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** The specialty words found in a piece of text. */
export function specialtyWords(text: string): string[] {
  const t = norm(text);
  return SPECIALTY_WORDS.filter((w) => t.includes(w));
}

/** "Aruppukottai Court, Virudhunagar, TAMIL NADU" → "Virudhunagar". */
export function shortPlace(outlook: Pick<OutlookSnapshot, "place" | "region">): string {
  const parts = String(outlook.place || outlook.region || "")
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  return parts[1] || parts[0] || "";
}

export interface YourMatch {
  program: Program;
  /** Why this one, in a sentence. Null when it is the plain fallback. */
  reason: string | null;
}

export function pickYourMatch(input: {
  programs: Program[];
  /** Lower-cased names of programmes already applied for. */
  applied: Set<string>;
  outlook: OutlookSnapshot | null;
}): YourMatch | null {
  const { programs, applied, outlook } = input;
  if (!programs.length) return null;

  const open = programs.filter((p) => !applied.has(p.name.trim().toLowerCase()));
  const fallback: YourMatch = { program: open[0] ?? programs[0], reason: null };
  if (!outlook || !open.length) return fallback;

  const wanted = specialtyWords(outlook.specialization);
  if (!wanted.length) return fallback;
  const where = norm(`${outlook.place ?? ""} ${outlook.region ?? ""}`);

  /* Scored, so the closest match wins: the programme's specialty tag matching
     counts most, its name matching as well counts next (a programme that
     matches on both beats one tagged loosely), and a Legend in the same place
     breaks a tie. Equal scores keep the programmes' own order. */
  let best: { program: Program; score: number; local: boolean } | null = null;
  for (const program of open) {
    const tagWords = specialtyWords([...(program.specialties ?? []), program.specialty ?? ""].join(" "));
    const nameWords = specialtyWords(program.name);
    const byTag = wanted.some((w) => tagWords.includes(w));
    const byName = wanted.some((w) => nameWords.includes(w));
    if (!byTag && !byName) continue;
    const city = norm(program.faculty?.city);
    const local = Boolean(city) && where.includes(city);
    const score = (byTag ? 10 : 0) + (byName ? 6 : 0) + (local ? 2 : 0);
    if (!best || score > best.score) best = { program, score, local };
  }
  if (!best) return fallback;

  const place = shortPlace(outlook);
  const parts = [`Matched to your Visualise your future outlook: ${outlook.specialization}${place ? ` · ${place}` : ""}`];
  if (best.local && best.program.faculty?.city) parts.push(`Your Legend is based in ${best.program.faculty.city}`);
  return { program: best.program, reason: `${parts.join(". ")}.` };
}
