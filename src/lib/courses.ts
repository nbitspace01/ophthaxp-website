import type {
  CourseFaq,
  CourseFormatPhase,
  CourseModule,
  Doctor,
  Faculty,
  Program,
} from "@/types";
import { cache } from "react";
import { DOCTORS, PROGRAMS } from "@/lib/data";
import { byFeaturedStamp, featuredStamp } from "@/lib/utils";

const NOCODE_BASE = process.env.NOCODE_API_BASE_URL || "";
const NOCODE_APP_ID = process.env.NOCODE_APP_ID || "";
const NOCODE_ORG_ID = process.env.NOCODE_ORG_ID || "";
const NOCODE_API_KEY = process.env.NOCODE_API_KEY || "";
// In the merged setup both courses and doctors live in one module ("doctors").
// Keep the legacy NOCODE_COURSES_MODULE override for backwards compat, but
// default it to the doctors module so a single create-module covers both.
const NOCODE_DOCTORS_MODULE = process.env.NOCODE_DOCTORS_MODULE || "doctors";
const NOCODE_MODULE = process.env.NOCODE_COURSES_MODULE || NOCODE_DOCTORS_MODULE;

const isBackendConfigured = Boolean(NOCODE_BASE && NOCODE_APP_ID);

type RawRecord = Record<string, unknown>;

function pickString(rec: RawRecord, ...keys: string[]): string | undefined {
  for (const k of keys) {
    const v = rec[k];
    if (typeof v === "string" && v.trim()) return v;
  }
  return undefined;
}

/**
 * A person's name as shown on the site, so every Legend reads the same way
 * whatever was typed in the admin panel:
 *   - a bare middle initial gets its full stop ("Dr. Srinivas K Rao" -> "Dr. Srinivas K. Rao")
 *   - the title is always "Dr. " ("Dr Amar Agarwal", "Dr.Rajanarayanan" -> "Dr. ...")
 *   - stray and doubled spaces go.
 * Only the display changes; the stored value is left as entered.
 */
function formatPersonName(name: string): string;
function formatPersonName(name: string | undefined): string | undefined;
function formatPersonName(name: string | undefined): string | undefined {
  return name
    ?.replace(/\s+/g, " ")
    .trim()
    // "Dr" then a full stop or a space; a name that merely starts "Dr" (Drishti) is left alone.
    .replace(/^dr(?:\.\s*|\s+)(?=\S)/i, "Dr. ")
    .replace(/(^|\s)([A-Z])(?=\s)/g, "$1$2.");
}

function pickNumber(rec: RawRecord, ...keys: string[]): number | undefined {
  for (const k of keys) {
    const v = rec[k];
    if (typeof v === "number" && !Number.isNaN(v)) return v;
    if (typeof v === "string" && v.trim() && !Number.isNaN(Number(v))) return Number(v);
  }
  return undefined;
}

/**
 * A link copied from a rendered page ("Copy image address") is a Next.js
 * optimiser link, `…/_next/image?url=<original>&w=384&q=75`: a small, resized
 * preview that looks blurred when shown large. Use the original it wraps.
 */
function unwrapNextImage(value: string): string {
  for (let i = 0; i < 3; i++) {
    let inner: string | null = null;
    try {
      const u = new URL(value, "http://x");
      if (u.pathname.endsWith("/_next/image")) inner = u.searchParams.get("url");
    } catch {
      return value;
    }
    if (!inner) return value;
    value = inner;
  }
  return value;
}

/**
 * A link copied from the home page hero carries the crop this site adds there
 * (HERO_FACE_CROP: a 640px face close-up). Stored as a Legend or course image
 * it shows that close-up blown up. Drop only our own crop, so the original
 * upload is used; any other Cloudinary transformation is kept as entered.
 */
function stripSiteCrop(value: string): string {
  if (!/^https:\/\/res\.cloudinary\.com\//i.test(value)) return value;
  const marker = `${CLOUDINARY_UPLOAD}${HERO_FACE_CROP}/`;
  return value.includes(marker) ? value.replace(marker, CLOUDINARY_UPLOAD) : value;
}

/**
 * Normalise a media URL coming from the nocode backend. Public-file URLs
 * (relative or absolute) are routed through the same-origin `/_proxy/files/*`
 * rewrite defined in next.config.mjs — that lets HTTPS pages load assets from
 * an HTTP backend without mixed-content blocking and without leaking the
 * backend host. Other absolute URLs pass through; other relative paths are
 * resolved against the backend base.
 */
function absoluteUrl(value?: string): string | undefined {
  if (!value) return undefined;
  if (value.startsWith("data:")) return value;
  value = stripSiteCrop(unwrapNextImage(value));
  const fileMatch = /\/api\/public\/files\/(.+)$/i.exec(value);
  if (fileMatch) return `/api/media/${fileMatch[1]}`;
  if (/^https?:\/\//i.test(value)) return value;
  if (!NOCODE_BASE) return value;
  return value.startsWith("/") ? `${NOCODE_BASE}${value}` : `${NOCODE_BASE}/${value}`;
}

/**
 * Coerce one array element to a display string. Plain strings pass through;
 * objects are probed for common text-bearing keys (text/value/label/name/
 * description/title/item) so a curriculum item stored as `{text: "..."}` or
 * `{label: "..."}` still renders correctly instead of "[object Object]".
 * Anything else falls back to JSON so the value is at least visible.
 */
function coerceArrayItem(v: unknown): string {
  if (v == null) return "";
  if (typeof v === "string") return v;
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  if (typeof v === "object") {
    const obj = v as Record<string, unknown>;
    for (const k of ["text", "value", "label", "name", "description", "title", "item"]) {
      const candidate = obj[k];
      if (typeof candidate === "string" && candidate.trim()) return candidate;
    }
    try {
      return JSON.stringify(v);
    } catch {
      return "";
    }
  }
  return "";
}

/**
 * Parse a PostgreSQL array literal like `{"item one","item two","item three"}`.
 * Returns null when the input doesn't look like one so the caller can fall
 * through to other formats (JSON array, comma-separated list, etc.).
 */
function parsePgArrayLiteral(s: string): string[] | null {
  const trimmed = s.trim();
  if (!trimmed.startsWith("{") || !trimmed.endsWith("}")) return null;
  const inner = trimmed.slice(1, -1);
  if (!inner.trim()) return [];
  const out: string[] = [];
  let i = 0;
  while (i < inner.length) {
    while (i < inner.length && (inner[i] === "," || inner[i] === " ")) i++;
    if (i >= inner.length) break;
    if (inner[i] === '"') {
      i++;
      let buf = "";
      while (i < inner.length && inner[i] !== '"') {
        if (inner[i] === "\\" && i + 1 < inner.length) {
          buf += inner[i + 1];
          i += 2;
        } else {
          buf += inner[i];
          i++;
        }
      }
      i++; // closing quote
      out.push(buf);
    } else {
      let buf = "";
      while (i < inner.length && inner[i] !== ",") {
        buf += inner[i];
        i++;
      }
      const v = buf.trim();
      if (v && v !== "NULL") out.push(v);
    }
  }
  return out;
}

function pickStringArray(rec: RawRecord, ...keys: string[]): string[] {
  for (const k of keys) {
    const v = rec[k];
    if (Array.isArray(v)) {
      return v.map(coerceArrayItem).map((s) => s.trim()).filter(Boolean);
    }
    if (typeof v === "string" && v.trim()) {
      try {
        const parsed = JSON.parse(v);
        if (Array.isArray(parsed)) {
          return parsed.map(coerceArrayItem).map((s) => s.trim()).filter(Boolean);
        }
      } catch {
        const pg = parsePgArrayLiteral(v);
        if (pg) return pg.map((s) => s.trim()).filter(Boolean);
        return v.split(/[\n,;]/).map((s) => s.trim()).filter(Boolean);
      }
    }
  }
  return [];
}

/**
 * Read a JSON-stored array of objects (jsonb field type in the admin).
 * Accepts either an already-parsed array or a JSON string.
 */
function pickObjectArray<T>(rec: RawRecord, ...keys: string[]): T[] {
  for (const k of keys) {
    const v = rec[k];
    if (Array.isArray(v)) return v as T[];
    if (typeof v === "string" && v.trim()) {
      // 1. Plain JSON array string: `[{...},{...}]`
      try {
        const parsed = JSON.parse(v);
        if (Array.isArray(parsed)) return parsed as T[];
      } catch {
        // fall through
      }
      // 2. Postgres array literal containing JSON-encoded objects:
      //    `{"{\"question\":\"...\",\"answer\":\"...\"}", "{...}"}`
      const pg = parsePgArrayLiteral(v);
      if (pg && pg.length > 0) {
        const out: T[] = [];
        for (const elem of pg) {
          try {
            const parsed = JSON.parse(elem);
            if (parsed && typeof parsed === "object") out.push(parsed as T);
          } catch {
            // skip non-JSON elements
          }
        }
        if (out.length > 0) return out;
      }
    }
  }
  return [];
}

/**
 * Coerce one arbitrary value into a list of display strings. Same tolerance as
 * `pickStringArray`, but reads a value directly rather than a record key — the
 * roadmap's per-module `outcomes` arrive nested inside a jsonb object, where
 * the admin may have typed them as a real array, a JSON string, a Postgres
 * array literal, or one bullet per line.
 */
function toStringList(v: unknown): string[] {
  if (Array.isArray(v)) {
    return v.map(coerceArrayItem).map((x) => x.trim()).filter(Boolean);
  }
  if (typeof v === "string" && v.trim()) {
    try {
      const parsed = JSON.parse(v);
      if (Array.isArray(parsed)) {
        return parsed.map(coerceArrayItem).map((x) => x.trim()).filter(Boolean);
      }
    } catch {
      // not JSON — fall through
    }
    const pg = parsePgArrayLiteral(v);
    if (pg) return pg.map((x) => x.trim()).filter(Boolean);
    return v.split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
  }
  return [];
}

/**
 * Read the roadmap modules. Optional: courses that predate the field fall back
 * to `courseFormat` on the page, so an empty list here is not an error.
 */
function pickModules(rec: RawRecord): CourseModule[] {
  // Only read from courseFormat / course_format — legacy "modules" field is ignored.
  // Empty or stub-only courseFormat returns [] so the roadmap falls back to duration months.
  const raw = pickObjectArray<RawRecord>(rec, "courseFormat", "course_format");
  return raw
    .filter((m): m is RawRecord => Boolean(m) && typeof m === "object")
    .map((m) => ({
      title: pickString(m, "title", "name", "module", "heading") ?? "",
      subtitle: pickString(m, "subtitle", "sub_title", "subTitle") ?? undefined,
      description:
        pickString(m, "description", "summary", "detail", "text", "body") ?? "",
      phase: pickString(m, "phase", "phaseLabel", "phase_label", "tag") ?? undefined,
      type: (m.type === "legend-edge" || m.type === "technical-core"
        ? m.type
        : m.type === "technical" || m.type === "core"
        ? "technical-core"
        : m.type === "legend" || m.type === "edge"
        ? "legend-edge"
        : undefined) as CourseModule["type"],
      judgement: pickString(m, "judgement", "judgment", "the_judgement") ?? undefined,
      insideTheWork: pickString(m, "insideTheWork", "inside_the_work", "insideWork") ?? undefined,
      appliedInPractice: pickString(m, "appliedInPractice", "applied_in_practice", "applied") ?? undefined,
      whatChanges: pickString(m, "whatChanges", "what_changes", "changes") ?? undefined,
      outcomes: toStringList(
        m.outcomes ??
          m.learningOutcomes ??
          m.learning_outcomes ??
          m.points ??
          m.bullets ??
          m.items,
      ),
    }))
    // Only show entries that have at least one arc quadrant field filled in.
    .filter((m) => !!(m.title && (m.judgement || m.insideTheWork || m.appliedInPractice || m.whatChanges)));
}

/**
 * Recover a doctor reference from the course row's `doctorSlug` field. The
 * nocode backend sometimes stores this reference cleanly (a slug string or a
 * numeric row id) but often stores a corrupted, multiply-nested JSON blob:
 *   {"slug":null,"name":null,"id":"{\"slug\":null,...\"id\":\"{\\\"slug\\\":
 *    \\\"dr-srinivas-k-rao\\\",\\\"name\\\":\\\"Dr. Srinivas K. Rao\\\",...}\"}"}
 * where only the innermost object carries the real values. Recursively unwrap
 * it, preferring the deepest (innermost) non-null slug/name/title/city.
 */
function parseDoctorReference(v: unknown): {
  slug?: string;
  name?: string;
  title?: string;
  city?: string;
} {
  const best: { slug?: string; name?: string; title?: string; city?: string } = {};
  const visit = (node: unknown, depth: number): void => {
    if (node == null || depth > 8) return;
    if (typeof node === "number") {
      if (!best.slug) best.slug = String(node);
      return;
    }
    if (typeof node === "string") {
      const s = node.trim();
      if (!s) return;
      if (s.startsWith("{")) {
        try {
          visit(JSON.parse(s), depth + 1);
          return;
        } catch {
          // not JSON — fall through and treat as a plain slug
        }
      }
      if (!best.slug) best.slug = s;
      return;
    }
    if (typeof node === "object") {
      const o = node as Record<string, unknown>;
      // Recurse into a nested `id` blob FIRST so innermost values win.
      if (typeof o.id === "string" && o.id.trim().startsWith("{")) {
        visit(o.id, depth + 1);
      }
      for (const key of ["slug", "name", "title", "city"] as const) {
        const val = o[key];
        if (typeof val === "string" && val.trim() && !best[key]) best[key] = val.trim();
      }
      if (!best.slug) {
        if (typeof o.id === "string" && o.id.trim() && !o.id.trim().startsWith("{")) {
          best.slug = o.id.trim();
        } else if (typeof o.id === "number") {
          best.slug = String(o.id);
        }
      }
    }
  };
  visit(v, 0);
  return best;
}

/**
 * Map a raw record from the nocode-backend public module endpoint into the
 * Program shape this app already uses. Field names map flexibly so the user
 * can name them either camelCase or snake_case in the admin panel.
 */
/**
 * The course's Page Link as the admin typed it, made safe for a URL:
 * "Building Models of Impact" → "building-models-of-impact". An already-clean
 * slug comes back unchanged, so existing links keep working.
 */
export function toUrlSlug(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function mapRecordToProgram(rec: RawRecord): Program | null {
  if (process.env.NODE_ENV !== "production") {
    const thumb = rec["filmThumbnail"] ?? rec["filmThumbnailUrl"] ?? rec["thumbnailUrl"];
    if (thumb !== undefined) console.log("[courses] filmThumbnail raw value:", thumb);
    else console.log("[courses] filmThumbnail keys available:", Object.keys(rec).filter(k => k.toLowerCase().includes("thumb") || k.toLowerCase().includes("film")));
  }
  // Merged module: prefer the course-specific slug/name when present, fall
  // back to the doctor-level slug/name for legacy single-purpose `courses` modules.
  const rawSlug = pickString(rec, "courseSlug", "course_slug", "slug", "Slug");
  const slug = rawSlug ? toUrlSlug(rawSlug) : undefined;
  const name = pickString(
    rec,
    "courseName",
    "course_name",
    "name",
    "title",
    "courseName",
  );
  if (!slug || !name) return null;

  const heroImage = absoluteUrl(
    pickString(rec, "heroImage", "hero_image", "courseHeroImage", "course_hero_image"),
  );
  const doctorImageFallback = absoluteUrl(
    pickString(rec, "doctorImage", "doctor_image", "imageUrl", "image_url"),
  );
  // The `doctorSlug` reference field frequently arrives as a corrupted nested
  // JSON blob — parse it robustly to recover the linked doctor's slug + name.
  const doctorRef = parseDoctorReference(rec.doctorSlug ?? rec.doctor_slug);

  // Multi-select: the API returns a list (["glaucoma","retina-..."]). Keep all
  // of them so filters match any one; `specialty` stays the first for display.
  const specialties = pickStringArray(rec, "specialty", "Specialty") as Program["specialty"][];

  return {
    id: String(pickString(rec, "id") ?? rec.id ?? slug),
    slug,
    name,
    specialty: specialties[0] ?? ("ophthalmology-practice-mastery" as Program["specialty"]),
    specialties,
    description:
      pickString(rec, "description", "summary", "bio", "shortBio") || "",
    durationWeeks: pickNumber(rec, "durationWeeks", "duration_weeks", "duration") ?? 0,
    cohortSize: pickNumber(rec, "cohortSize", "cohort_size", "seats") ?? 0,
    startDate:
      pickString(rec, "startDate", "start_date", "starts_at") ||
      new Date().toISOString().slice(0, 10),
    startDateSet: !!pickString(rec, "startDate", "start_date", "starts_at"),
    priceInr: pickNumber(rec, "priceInr", "price_inr", "price", "fee") ?? 0,
    dialogueFeeInr: pickNumber(rec, "dialogueFeeInr", "dialogue_fee_inr"),
    sopQuestions: pickStringArray(rec, "sopQuestions", "sop_questions"),
    caseroomRequired: pickBool(rec, "caseroomRequired", "caseroom_required") ?? false,
    caseroomCases: pickCases(rec.caseroomCases ?? rec.caseroom_cases),
    caseroomAutoCount: pickNumber(rec, "caseroomAutoCount", "caseroom_auto_count") ?? 0,
    highlights: pickStringArray(rec, "highlights", "Highlights"),
    headline: pickString(rec, "headline", "Headline"),
    tagline: pickString(rec, "tagline", "Tagline"),
    heroImage: heroImage ?? doctorImageFallback,
    cardImage: absoluteUrl(pickString(rec, "cardImage", "card_image", "thumbnailImage", "thumbnail_image", "thumbnail")) ?? undefined,
    doctorImage: heroImage ?? doctorImageFallback,
    specialistTitle: pickString(rec, "specialistTitle", "specialist_title", "title"),
    city: pickString(rec, "city", "location"),
    experienceYears: pickNumber(rec, "experienceYears", "experience_years", "experience"),
    bio: pickString(rec, "bio", "shortBio", "short_bio"),
    lessonsCount: pickNumber(rec, "lessonsCount", "lessons_count", "lessons"),
    durationMinutes: pickNumber(rec, "durationMinutes", "duration_minutes", "totalMinutes"),
    durationMonths: pickNumber(rec, "durationMonths", "duration_months", "months", "durationInMonths"),
    launchMonth: pickString(rec, "launchMonth", "launch_month"),
    launchYear: pickNumber(rec, "launchYear", "launch_year"),
    trailerVideoUrl: absoluteUrl(
      pickString(
        rec,
        "trailerVideo",
        "trailer_video",
        "trailerVideoUrl",
        "trailer_video_url",
        "trailerUrl",
        "trailer_url",
        "videoUrl",
      ),
    ),
    // "Thumbnail Image" (filmThumbnail) is the poster box the admin panel shows
    // and the client edits, so it wins. filmThumbnailUrl is hidden from that
    // panel; when it won, an old value in it silently overrode every new
    // upload. It is now only the fallback for a course with no Thumbnail Image.
    filmThumbnailUrl: absoluteUrl(
      pickString(
        rec,
        "filmThumbnail",
        "film_thumbnail",
        "filmThumbnailUrl",
        "film_thumbnail_url",
        "thumbnailUrl",
        "thumbnail_url",
        "thumbnail",
      ),
    ),
    pricePerDayInr: pickNumber(rec, "pricePerDayInr", "price_per_day_inr", "pricePerDay"),
    billingPeriod: pickString(rec, "billingPeriod", "billing_period") as Program["billingPeriod"],
    moneyBackDays: pickNumber(rec, "moneyBackDays", "money_back_days"),
    relatedDoctorSlugs: pickStringArray(
      rec,
      "relatedDoctorSlugs",
      "related_doctor_slugs",
      "relatedDoctors",
    ),
    eligibility: pickString(rec, "eligibility", "Eligibility"),
    whatYouWillLearn: pickStringArray(
      rec,
      "whatYouWillLearn",
      "what_you_will_learn",
      "learningOutcomes",
      "learning_outcomes",
    ),
    curriculumHighlights: pickStringArray(
      rec,
      "curriculumHighlights",
      "curriculum_highlights",
    ),
    courseFormat: pickObjectArray<CourseFormatPhase>(
      rec,
      "courseFormat",
      "course_format",
    ),
    modules: pickModules(rec),
    faqs: pickObjectArray<CourseFaq>(rec, "faqs", "faq"),
    certificateNote: pickString(rec, "certificateNote", "certificate_note"),
    format: pickString(rec, "format"),
    admissionText: pickString(rec, "admissionText", "admission_text"),
    certificateText: pickString(rec, "certificateText", "certificate_text"),
    // Always the three cards; a blank input keeps that card's standard one.
    pathSteps: [1, 2, 3].map((n) => ({
      label: pickString(rec, `path${n}Label`),
      title: pickString(rec, `path${n}Title`),
      description: pickString(rec, `path${n}Description`),
      image: absoluteUrl(pickString(rec, `path${n}Image`)),
    })),
    sampleCertificateImage: absoluteUrl(
      pickString(
        rec,
        "sampleCertificateImage",
        "sample_certificate_image",
        "certificateImage",
        "certificate_image",
      ),
    ),
    ctaLabel: pickString(rec, "ctaLabel", "cta_label"),
    brochureUrl: absoluteUrl(pickString(rec, "brochureUrl", "brochure_url", "brochure")),
    isNew: pickBool(rec, "isNew", "is_new"),
    isFeatured: pickBool(rec, "isFeatured", "is_featured"),
    isFeaturedProgramme: pickBool(rec, "isFeaturedProgramme", "is_featured_programme"),
    featuredAt: pickString(rec, "featuredAt", "featured_at"),
    isActive: pickBool(rec, "isActive", "is_active"),
    // The backend stores `doctorSlug` (a `type: reference` field) as the
    // doctor's numeric row id — not the slug string — so coerce whatever
    // shape it comes back in to a string the matcher can compare.
    doctorSlug: doctorRef.slug,
    // Doctor name for the hero credit line. Prefer the name recovered from the
    // `doctorSlug` reference blob, then any explicit mentor-name field. This
    // survives even when the doctor record itself can't be resolved into
    // `faculty` (e.g. a broken reference id that matches no doctor row).
    mentorName: formatPersonName(
      doctorRef.name ||
        pickString(
          rec,
          "mentorName",
          "mentor_name",
          "doctorName",
          "doctor_name",
          "facultyName",
          "faculty_name",
        ),
    ),
    // Who a Star books a call with. Read off the course row first because in
    // the merged setup a course and its doctor are the same record; when they
    // are not, attachFaculty fills it from the linked doctor instead.
    mentorEmail: pickString(
      rec,
      "mentorEmail",
      "mentor_email",
      "legendEmail",
      "legend_email",
      "doctorEmail",
      "doctor_email",
      "email",
    ),
  };
}

function pickBool(rec: RawRecord, ...keys: string[]): boolean | undefined {
  for (const k of keys) {
    const v = rec[k];
    if (typeof v === "boolean") return v;
    if (typeof v === "string") {
      const s = v.trim().toLowerCase();
      if (s === "true" || s === "1" || s === "yes") return true;
      if (s === "false" || s === "0" || s === "no") return false;
    }
    if (typeof v === "number") return v !== 0;
  }
  return undefined;
}

function mapRecordToDoctor(rec: RawRecord): Doctor | null {
  const slug = pickString(rec, "slug", "Slug");
  const name = formatPersonName(pickString(rec, "name", "fullName"));
  if (!slug || !name) return null;
  // specialty is TEXT[] (multi-value) in the DB; the API returns an array.
  // Fall back to splitting a legacy comma-separated string for older records.
  const specialty: Doctor["specialty"] = Array.isArray(rec.specialty)
    ? (rec.specialty as string[]).map((s) => s.trim()).filter(Boolean) as Doctor["specialty"]
    : (
        (pickString(rec, "specialty", "Specialty") ?? "")
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean) as Doctor["specialty"]
      );

  const heroImages = pickStringArray(rec, "heroImages", "hero_images")
    .map((u) => absoluteUrl(u))
    .filter((u): u is string => Boolean(u));

  return {
    id: String(pickString(rec, "id") ?? rec.id ?? slug),
    slug,
    name,
    title: pickString(rec, "title", "designation") ?? "",
    specialty:
      specialty.length > 0
        ? specialty
        : (["ophthalmology-practice-mastery"] as Doctor["specialty"]),
    city: pickString(rec, "city", "location") ?? "",
    experienceYears: pickNumber(rec, "experienceYears", "experience_years") ?? 0,
    imageUrl: absoluteUrl(pickString(rec, "imageUrl", "image_url", "image")) ?? "",
    bio: pickString(rec, "bio", "shortBio") ?? "",
    heroImages,
    showInHeroSection: pickBool(rec, "showInHeroSection", "show_in_hero_section"),
    heroFocusY: pickNumber(rec, "heroFocusY", "hero_focus_y"),
    heroZoom: pickNumber(rec, "heroZoom", "hero_zoom"),
    trailerVideoUrl: absoluteUrl(
      pickString(rec, "trailerVideoUrl", "trailer_video_url", "trailerVideo", "trailer_video"),
    ),
    isFeatured: pickBool(rec, "isFeatured", "is_featured"),
    featuredAt: pickString(rec, "featuredAt", "featured_at"),
    isNew: pickBool(rec, "isNew", "is_new"),
    // Profile page hero. Every one is optional; the page falls back to the
    // fields above when one is empty.
    profileImage: absoluteUrl(pickString(rec, "profileImage", "profile_image")),
    profileTagline: pickString(rec, "profileTagline", "profile_tagline"),
    profileTaglineHighlight: pickString(rec, "profileTaglineHighlight", "profile_tagline_highlight"),
    profileHighlight1: pickString(rec, "profileHighlight1", "profile_highlight_1"),
    profileHighlight2Title: pickString(rec, "profileHighlight2Title", "profile_highlight_2_title"),
    profileHighlight2Text: pickString(rec, "profileHighlight2Text", "profile_highlight_2_text"),
    profileHighlight3Title: pickString(rec, "profileHighlight3Title", "profile_highlight_3_title"),
    profileHighlight3Text: pickString(rec, "profileHighlight3Text", "profile_highlight_3_text"),
    // "The Master at Work": up to three films, each a title, poster and video.
    films: [1, 2, 3]
      .map((n) => ({
        title: pickString(rec, `film${n}Title`, `film_${n}_title`) ?? "",
        image: absoluteUrl(pickString(rec, `film${n}Image`, `film_${n}_image`)),
        video: absoluteUrl(pickString(rec, `film${n}Video`, `film_${n}_video`)),
      }))
      .filter((f) => f.image || f.video),
    storyColumn1: pickString(rec, "storyColumn1", "story_column_1"),
    storyQuote: pickString(rec, "storyQuote", "story_quote"),
    storyColumn2: pickString(rec, "storyColumn2", "story_column_2"),
    storyColumn3: pickString(rec, "storyColumn3", "story_column_3"),
    storyHighlight: pickString(rec, "storyHighlight", "story_highlight"),
    storyColumn3After: pickString(rec, "storyColumn3After", "story_column_3_after"),
    programmeIntro: pickString(rec, "programmeIntro", "programme_intro"),
    programmeImage: absoluteUrl(pickString(rec, "programmeImage", "programme_image")),
    programmeVideo: absoluteUrl(pickString(rec, "programmeVideo", "programme_video")),
    // Merged course-side fields
    qualification: pickString(rec, "qualification"),
    email: pickString(rec, "email"),
    phone: pickString(rec, "phone"),
    courseName: pickString(rec, "courseName", "course_name"),
    courseSlug: pickString(rec, "courseSlug", "course_slug"),
    specialistTitle: pickString(rec, "specialistTitle", "specialist_title"),
    doctorImage: absoluteUrl(
      pickString(rec, "doctorImage", "doctor_image", "courseHeroImage", "course_hero_image"),
    ),
    description: pickString(rec, "description", "fullDescription", "full_description"),
    lessonsCount: pickNumber(rec, "lessonsCount", "lessons_count", "lessons"),
    durationMinutes: pickNumber(rec, "durationMinutes", "duration_minutes"),
    durationWeeks: pickNumber(rec, "durationWeeks", "duration_weeks"),
    cohortSize: pickNumber(rec, "cohortSize", "cohort_size"),
    startDate: pickString(rec, "startDate", "start_date"),
    priceInr: pickNumber(rec, "priceInr", "price_inr", "price"),
    pricePerDayInr: pickNumber(rec, "pricePerDayInr", "price_per_day_inr", "pricePerDay"),
    billingPeriod: pickString(rec, "billingPeriod", "billing_period") as Doctor["billingPeriod"],
    moneyBackDays: pickNumber(rec, "moneyBackDays", "money_back_days"),
    highlights: pickStringArray(rec, "highlights"),
    learningOutcomes: pickStringArray(rec, "learningOutcomes", "learning_outcomes"),
    brochureUrl: absoluteUrl(pickString(rec, "brochureUrl", "brochure_url", "brochure")),
    relatedDoctorSlugs: pickStringArray(
      rec,
      "relatedDoctorSlugs",
      "related_doctor_slugs",
      "relatedDoctors",
    ),
    isActive: pickBool(rec, "isActive", "is_active"),
  };
}

/**
 * One backend GET per URL per page render.
 *
 * A page asks for the same lists from several places — generateMetadata and
 * the page itself both load the course, and the faculty, related-Legend and
 * featured-programme lookups each load every Legend — and with `no-store`
 * every one of those was its own round trip: six backend calls for one
 * programme page, one after another. React's `cache` shares the answer within
 * a single render only, so each visit still reads fresh data (an admin edit
 * shows on the next load, exactly as before); only the repeats are gone.
 * Outside a render (route handlers) it simply calls through.
 */
const fetchJson = cache(fetchJsonUncached);

async function fetchJsonUncached(url: string): Promise<{ ok: boolean; json: any }> {
  try {
    console.log("[courses] GET", url);
    const headers: Record<string, string> = {};
    if (NOCODE_API_KEY) headers["x-api-key"] = NOCODE_API_KEY;
    if (NOCODE_APP_ID) headers["app-id"] = NOCODE_APP_ID;
    if (NOCODE_ORG_ID) headers["org-id"] = NOCODE_ORG_ID;
    const res = await fetch(url, { cache: "no-store", headers });
    const text = await res.text();
    let json: any = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      console.error("[courses] non-JSON response from", url, text.slice(0, 200));
    }
    if (!res.ok) {
      console.error("[courses] non-OK", res.status, url, json);
      return { ok: false, json };
    }
    return { ok: true, json };
  } catch (err) {
    // Next.js signals internal control flow (static->dynamic bailout,
    // redirects, notFound) by throwing an error with a `digest` tag from
    // *inside* fetch/notFound/redirect. Swallowing those here would hide the
    // signal from the framework and break rendering, so let them propagate.
    const digest = (err as { digest?: string } | null)?.digest;
    if (typeof digest === "string" && (digest === "DYNAMIC_SERVER_USAGE" || digest.startsWith("NEXT_"))) {
      throw err;
    }
    console.error("[courses] fetch failed:", url, err);
    return { ok: false, json: null };
  }
}

function extractRows(json: any): RawRecord[] {
  if (!json) return [];
  const candidates = [json?.data?.rows, json?.data?.data, json?.data, json?.rows];
  for (const c of candidates) {
    if (Array.isArray(c)) return c as RawRecord[];
  }
  return [];
}

/**
 * Every course row the module holds, switched on or not.
 *
 * Internal: the pages want `fetchCoursesFromBackend` below, which drops the
 * inactive ones. This exists because a lookup by slug must still be able to
 * find a course the admin has since switched off — a Star part-way through an
 * application to it should not walk into a 404.
 */
async function listAllPrograms(): Promise<Program[]> {
  if (!isBackendConfigured) return PROGRAMS;

  // 1. Try the dedicated courses module first.
  const primaryUrl = `${NOCODE_BASE}/api/data/${encodeURIComponent(
    NOCODE_MODULE,
  )}?limit=100`;
  const { ok, json } = await fetchJson(primaryUrl);
  let programs: Program[] = [];
  if (ok) {
    const rows = extractRows(json);
    programs = rows.map(mapRecordToProgram).filter((p): p is Program => !!p);
    console.log(
      `[courses] fetched ${programs.length} programs from "${NOCODE_MODULE}"`,
    );
  }

  // 2. Fallback: derive programs from the doctors module when the dedicated
  // courses module is empty / missing / a different module. Each doctor record
  // is itself a mentorship offering in the merged setup, so we map it through
  // the same mapper (which already falls back to doctor-side field names).
  if (programs.length === 0 && NOCODE_MODULE !== NOCODE_DOCTORS_MODULE) {
    console.log(
      `[courses] "${NOCODE_MODULE}" returned 0 programs — falling back to doctors module "${NOCODE_DOCTORS_MODULE}"`,
    );
    const fallbackUrl = `${NOCODE_BASE}/api/data/${encodeURIComponent(
      NOCODE_DOCTORS_MODULE,
    )}?limit=100`;
    const fallback = await fetchJson(fallbackUrl);
    if (fallback.ok) {
      const rows = extractRows(fallback.json);
      programs = rows.map(mapRecordToProgram).filter((p): p is Program => !!p);
      console.log(
        `[courses] derived ${programs.length} programs from doctors module`,
      );
    }
  }

  // No local mock when the backend returns nothing (it used to fill in demo
  // courses in dev): the pages show their "Our programmes are being updated"
  // notice instead, in dev as on the live site — the same as the Legends,
  // whose list has never had a mock fallback.
  if (programs.length === 0) {
    console.log(`[courses] backend returned no programs — showing the "being updated" notice`);
  }

  return programs;
}

/**
 * The courses the site should actually show.
 *
 * The module is the admin's working set — courses being drafted, courses that
 * have run their course — and `isActive` is the switch that says which of them
 * the public gets. Listing the lot meant a half-written programme appeared on
 * /programs beside the live ones. Same rule as `selectDisplayDoctors`: a row
 * that has never had the column filled in counts as active, so an older course
 * predating the switch does not vanish.
 *
 * The filter sits here rather than in each page so /programs, the homepage,
 * the account suggestion, /api/programs, the sitemap and the prerendered slug
 * list all agree on what exists.
 */
export async function fetchCoursesFromBackend(): Promise<Program[]> {
  const all = await listAllPrograms();
  // After the mock fallback inside listAllPrograms, never before it: a module
  // whose rows are every one of them inactive should come back empty, not
  // resurrect the local mock as though the backend were down.
  const active = all.filter((p) => p.isActive !== false);
  if (active.length !== all.length) {
    console.log(`[courses] hiding ${all.length - active.length} inactive course(s)`);
  }
  // `isFeatured` on -> the course leads every list, the one switched on most
  // recently first (featuredAt), same rule as selectDisplayDoctors. Otherwise
  // the backend's order stays.
  return active
    .map((p, i) => ({ p, i }))
    .sort(
      (a, b) =>
        Number(Boolean(b.p.isFeatured)) - Number(Boolean(a.p.isFeatured)) ||
        byFeaturedStamp(featuredStamp(a.p.isFeatured, a.p.featuredAt), featuredStamp(b.p.isFeatured, b.p.featuredAt)) ||
        a.i - b.i,
    )
    .map(({ p }) => p);
}

function doctorToFaculty(d: Doctor): Faculty {
  return {
    slug: d.slug,
    name: d.name,
    title: d.title,
    city: d.city || undefined,
    imageUrl: d.imageUrl || undefined,
    qualification: d.qualification,
    bio: d.bio || undefined,
    experienceYears: d.experienceYears || undefined,
    email: d.email || undefined,
  };
}

/**
 * Look up the doctor referenced by `program.doctorSlug` (or fall back to the
 * course's relatedDoctorSlugs[0]) and attach it as `program.faculty`. Also
 * fills in display fields (city, experienceYears, bio, doctorImage) when the
 * course record itself didn't carry them — convenient when authors keep all
 * doctor metadata in the doctors module.
 */
async function attachFaculty(program: Program, loadedDoctors?: Doctor[]): Promise<Program> {
  const refSlug =
    program.doctorSlug ||
    program.relatedDoctorSlugs?.[0] ||
    undefined;
  if (!refSlug) return program;

  // Unfiltered on purpose — see fetchAllDoctorsFromBackend. A caller that has
  // already loaded the list (in parallel with the courses) passes it in.
  const doctors = loadedDoctors ?? (await fetchAllDoctorsFromBackend());
  // `doctorSlug` may be the doctor's slug OR its numeric row id (the nocode
  // backend stores reference fields as INTEGER FKs), so match against both.
  const refStr = String(refSlug);
  const doctor = doctors.find(
    (d) => d.slug === refStr || String(d.id) === refStr,
  );
  if (!doctor) return program;

  return {
    ...program,
    faculty: doctorToFaculty(doctor),
    mentorEmail: program.mentorEmail || doctor.email || undefined,
    mentorName: program.mentorName || doctor.name || undefined,
    // Use doctor's portrait as the course hero when the course didn't supply one
    heroImage: program.heroImage || doctor.imageUrl,
    doctorImage: program.doctorImage || doctor.imageUrl,
    specialistTitle: program.specialistTitle || doctor.title,
    city: program.city || doctor.city,
    experienceYears: program.experienceYears ?? doctor.experienceYears,
    bio: program.bio || doctor.bio,
  };
}

export async function fetchCourseFromBackend(slug: string): Promise<Program | null> {
  if (!isBackendConfigured) {
    return PROGRAMS.find((p) => p.slug === slug) ?? null;
  }

  // Use the records endpoint with a slug filter
  const url = `${NOCODE_BASE}/api/data/${encodeURIComponent(
    NOCODE_MODULE,
  )}?slug=${encodeURIComponent(slug)}&limit=1`;
  const { ok, json } = await fetchJson(url);
  if (ok) {
    const rows = extractRows(json);
    if (rows[0]) {
      const mapped = mapRecordToProgram(rows[0]);
      if (mapped && mapped.slug === toUrlSlug(slug)) return await attachFaculty(mapped);
    }
  }

  // Fallback: list all + find by slug. Deliberately the unfiltered list — see
  // listAllPrograms. Compared normalised, so a Page Link typed with spaces or
  // capitals still opens its page.
  const wanted = toUrlSlug(slug);
  const all = await listAllPrograms();
  const found = all.find((p) => p.slug === wanted);
  return found ? await attachFaculty(found) : null;
}

/**
 * The live slug of the course an application belongs to.
 *
 * "Continue where you left off" used to trust the path saved on the
 * application, so a course whose Page Link was renamed (or a draft saved from
 * an old URL) sent the applicant to a 404. Looked up by id first, then by the
 * saved slug, and null when neither still exists.
 */
export async function resolveCourseSlug(
  courseId?: string | number | null,
  slugHint?: string | null,
): Promise<string | null> {
  const all = await listAllPrograms();
  if (courseId != null && String(courseId) !== "") {
    const byId = all.find((p) => String(p.id) === String(courseId));
    if (byId) return byId.slug;
  }
  if (slugHint) {
    const wanted = toUrlSlug(slugHint);
    const bySlug = all.find((p) => p.slug === wanted);
    if (bySlug) return bySlug.slug;
  }
  return null;
}

export async function fetchCourseSlugsFromBackend(): Promise<string[]> {
  const all = await fetchCoursesFromBackend();
  return all.map((p) => p.slug);
}

/**
 * Every doctor row the module holds, switched on or not.
 *
 * The listings want `fetchDoctorsFromBackend` below. This one exists for the
 * lookups that must still resolve a Legend the admin has switched off: a live
 * course keeps its mentor credit and its booking email either way, because
 * taking a Legend off the index should not quietly break the course page or
 * the apply flow underneath it.
 */
export async function fetchAllDoctorsFromBackend(): Promise<Doctor[]> {
  if (!isBackendConfigured) return DOCTORS;
  const url = `${NOCODE_BASE}/api/data/${encodeURIComponent(
    NOCODE_DOCTORS_MODULE,
  )}?limit=100`;
  const { ok, json } = await fetchJson(url);
  if (!ok) {
    console.warn(
      `[courses] doctors module fetch failed — returning empty list. ` +
        `Make sure module "${NOCODE_DOCTORS_MODULE}" exists in app_id=${NOCODE_APP_ID} on the nocode backend ` +
        `and that nocode-backend is running on ${NOCODE_BASE}.`,
    );
    return [];
  }
  const rows = extractRows(json);
  console.log(`[courses] fetched ${rows.length} doctor rows`);
  return rows.map(mapRecordToDoctor).filter((d): d is Doctor => !!d);
}

/**
 * The Legends the site should actually show.
 *
 * `isActive` is the admin's switch for which rows the public gets, and until
 * now only the homepage rail honoured it — /doctors, /api/doctors, the hero
 * marquee and the sitemap listed the working set entire. A row that has never
 * had the column filled in counts as active, so nothing predating the switch
 * disappears.
 */
export async function fetchDoctorsFromBackend(): Promise<Doctor[]> {
  const all = await fetchAllDoctorsFromBackend();
  const active = all.filter((d) => d.isActive !== false);
  if (active.length !== all.length) {
    console.log(`[courses] hiding ${all.length - active.length} inactive doctor(s)`);
  }
  return active;
}

/**
 * The doctors the homepage rail should show, driven by the module's own
 * switches rather than by the page:
 *
 *   - `isActive` off  -> the row drops out entirely.
 *   - `isFeatured` on -> the row leads the list.
 *
 * A row that carries neither value is treated as active and unfeatured, so a
 * column the admin has never filled in still renders instead of blanking the
 * section. Ordering is otherwise left as the backend returned it.
 *
 * This sorts rather than filters on `isFeatured`: with one flagged row out of
 * ten, a hard filter would leave a single card and empty every specialty tab
 * but its own.
 */
export function selectDisplayDoctors(doctors: Doctor[]): Doctor[] {
  // Featured first, and among them the one switched on most recently first
  // (featuredAt, stamped by the admin). Featured rows with no stamp follow,
  // in the module's own order; so does everyone else.
  return doctors
    .filter((d) => d.isActive !== false)
    .map((d, i) => ({ d, i }))
    .sort(
      (a, b) =>
        Number(Boolean(b.d.isFeatured)) - Number(Boolean(a.d.isFeatured)) ||
        byFeaturedStamp(featuredStamp(a.d.isFeatured, a.d.featuredAt), featuredStamp(b.d.isFeatured, b.d.featuredAt)) ||
        a.i - b.i,
    )
    .map(({ d }) => d);
}

/**
 * Recrop a Cloudinary portrait around the detected face.
 *
 * The hero band lines seven portraits up side by side, and the photos are
 * framed differently from one another - some head-and-shoulders, some from the
 * waist - so cropping them all from the top leaves the heads at different
 * heights and different sizes. Cloudinary already holds these images and can
 * find the face itself, so the crop is asked for in the URL rather than tuned
 * by hand per Legend.
 *
 * `g_face` centres the crop on the face and `z_` sets how much of the frame
 * the face fills, which is what evens out head size: the zoom is relative to
 * the detected face, not to the photo. The delivered aspect is deliberately
 * wider than any column the band renders, so `object-fit: cover` only ever
 * trims the sides - the vertical framing that does the aligning survives at
 * every breakpoint.
 *
 * Anything not on Cloudinary, and anything already carrying transformations,
 * is left alone.
 */
const CLOUDINARY_UPLOAD = "/image/upload/";
const HERO_FACE_CROP = "c_fill,g_face,z_0.72,ar_2:3,w_640,q_auto,f_auto";

export function heroFaceCrop(src: string): string {
  if (!/^https:\/\/res\.cloudinary\.com\//i.test(src)) return src;
  const at = src.indexOf(CLOUDINARY_UPLOAD);
  if (at < 0) return src;
  const head = src.slice(0, at + CLOUDINARY_UPLOAD.length);
  const tail = src.slice(at + CLOUDINARY_UPLOAD.length);
  // A leading transformation segment means someone has already asked for a
  // specific crop; stacking ours on top would fight it.
  if (/^[a-z]{1,2}_[^/]*\//.test(tail)) return src;
  return `${head}${HERO_FACE_CROP}/${tail}`;
}

/** One portrait in the homepage hero band, with its crop settings. */
export type HeroImage = {
  src: string;
  alt: string;
  /** Percentage down the photo to crop from; 0 (or unset) keeps the old top crop. */
  focusY?: number;
  /** Percentage to enlarge the photo by; 100 (or unset) leaves it alone. */
  zoom?: number;
};

/**
 * Build the list of images shown in the homepage Hero marquee.
 * Only includes doctors whose `showInHeroSection` switch is ON.
 * Each such doctor contributes their `heroImages[]` if set, otherwise their
 * single `imageUrl`. Returns [] when no doctors are flagged — caller can fall
 * back to a static placeholder list.
 */
export async function fetchHeroImagesFromBackend(): Promise<HeroImage[]> {
  const doctors = await fetchDoctorsFromBackend();
  const out: HeroImage[] = [];
  for (const d of doctors) {
    if (!d.showInHeroSection) continue;
    // The Card Photo is the home hero image; the old hero image list is only
    // the fallback for a Legend with no Card Photo.
    const list = d.imageUrl ? [d.imageUrl] : d.heroImages ?? [];
    list.forEach((src, i) => {
      if (!src) return;
      // A hand-set focus point means the face crop got this photo wrong, so it
      // takes over completely: the original image, positioned by hand.
      const manual = typeof d.heroFocusY === "number";
      out.push({
        src: manual ? src : heroFaceCrop(src),
        alt: `${d.name} portrait ${i + 1}`,
        // A face-cropped photo already has the face in the middle of the
        // frame, so the column just centres it.
        focusY: manual ? d.heroFocusY : 50,
        zoom: manual ? d.heroZoom : undefined,
      });
    });
  }
  return out;
}

export async function fetchRelatedDoctors(slugs: string[]): Promise<Doctor[]> {
  if (slugs.length === 0) return [];
  const all = await fetchDoctorsFromBackend();
  const set = new Set(slugs);
  return all.filter((d) => set.has(d.slug));
}

/** What the home page's "Featured Programme" video section shows. */
export type FeaturedProgramme = {
  slug: string;
  /** Course name as one line ("|" line breaks in the admin become spaces). */
  programme: string;
  /** The Legend who teaches it, or "" when none is linked. */
  legend: string;
  /** The course film; empty means no play button. */
  videoSrc?: string;
  /** Still shown before play: film poster, else hero image, else card image. */
  posterSrc?: string;
};

/**
 * The course switched on as "Featured Programme" in the admin, for the home
 * page's section 3. The admin allows one at a time; should two ever be on
 * (e.g. set outside the client panel), the first in the listing order wins.
 * Null when none is chosen: the section then keeps its standard content.
 */
export async function fetchFeaturedProgrammeFromBackend(): Promise<FeaturedProgramme | null> {
  const programs = await fetchCoursesFromBackend(); // active courses only
  const chosen = programs.find((p) => p.isFeaturedProgramme);
  if (!chosen) return null;
  const p = await attachFaculty(chosen);
  return {
    slug: p.slug,
    programme: plainCourseName(p.name),
    legend: formatPersonName(p.faculty?.name || p.mentorName || "") ?? "",
    videoSrc: p.trailerVideoUrl || undefined,
    posterSrc: p.filmThumbnailUrl || p.heroImage || p.cardImage || undefined,
  };
}

function plainCourseName(name: string): string {
  return name.split("|").map((s) => s.trim()).filter(Boolean).join(" ").replace(/\s+/g, " ");
}

/**
 * The course a lead or booking refers to, by row id or page link, looked up on
 * the server. Used so the brochure link, names and the Legend's calendar come
 * from the course record, never from what a browser sent.
 */
export async function findCourseByIdOrSlug(ref: string | undefined | null): Promise<Program | null> {
  const key = String(ref ?? "").trim();
  if (!key) return null;
  // Both lists at once rather than one after the other: booking, payments and
  // leads all wait on this lookup, and the faculty step needs the Legends.
  const [all, doctors] = await Promise.all([fetchCoursesFromBackend(), fetchAllDoctorsFromBackend()]);
  const bySlug = toUrlSlug(key);
  const found = all.find((p) => String(p.id) === key || p.slug === bySlug);
  return found ? await attachFaculty(found, doctors) : null;
}

/** The Legend requires Caseroom and the cases are written for each applicant (not typed on the course). */
export function usesAutoCases(course: Program | null | undefined): boolean {
  return Boolean(course?.caseroomRequired && (course.caseroomAutoCount ?? 0) > 0);
}

/** There is a Caseroom step: required, with automatic or hand-written cases. */
export function hasCaseroom(course: Program | null | undefined): boolean {
  return usesAutoCases(course) || Boolean(course?.caseroomRequired && course.caseroomCases?.length);
}

/** Caseroom cases from the course: a JSON list of {title, prompt} (or of plain prompts). At most two. */
function pickCases(raw: unknown): Array<{ title: string; prompt: string }> {
  let v: unknown = raw;
  for (let i = 0; i < 2 && typeof v === "string"; i += 1) {
    try {
      v = JSON.parse(v as string);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(v)) return [];
  return v
    .map((c, i) =>
      typeof c === "string"
        ? { title: `Case ${i + 1}`, prompt: c.trim() }
        : { title: String((c as any)?.title ?? `Case ${i + 1}`).trim(), prompt: String((c as any)?.prompt ?? (c as any)?.question ?? "").trim() },
    )
    .filter((c) => c.prompt)
    .slice(0, 2);
}

/** This course's Dialogue fee in rupees: its own when set, else the standard fee. Null = cannot charge. */
export async function dialogueFeeForCourse(ref: string | undefined | null): Promise<number | null> {
  const course = await findCourseByIdOrSlug(ref).catch(() => null);
  const own = Number(course?.dialogueFeeInr);
  if (Number.isFinite(own) && own > 0) return Math.round(own);
  const raw = Number(process.env.APPLY_EXPLORATORY_FEE_INR);
  return Number.isFinite(raw) && raw > 0 ? Math.round(raw) : null;
}

/** The Legend's calendar address for a course (server only), or "" when none is set. */
export async function legendEmailForCourse(ref: string | undefined | null): Promise<string> {
  return (await bookingCourseFor(ref)).legendEmail;
}

/**
 * What booking needs from a course — the Legend's calendar address and the
 * course's row id — from ONE lookup. Asking for the two separately loaded the
 * whole course list twice, one after the other, on every slots request.
 */
export async function bookingCourseFor(
  ref: string | undefined | null,
): Promise<{ legendEmail: string; courseId: string }> {
  const course = (await findCourseByIdOrSlug(ref)) ?? (ref ? await fetchCourseFromBackend(String(ref)) : null);
  return {
    legendEmail: (course?.mentorEmail || course?.faculty?.email || "").trim(),
    courseId: course?.id ? String(course.id) : "",
  };
}

/**
 * The platform row id of a course, for booking: hours a Legend set for one
 * course only are offered for that course. "" when the course is not found.
 */
export async function courseIdForRef(ref: string | undefined | null): Promise<string> {
  const course = await findCourseByIdOrSlug(ref);
  return course?.id ? String(course.id) : "";
}

/** A Legend as the browser may see it: the private contact fields removed. */
export function publicDoctor(d: Doctor): Doctor {
  const { email: _email, phone: _phone, ...rest } = d;
  return rest as Doctor;
}

/** A course as the browser may see it: the Legend's contact address removed. */
export function publicProgram(p: Program): Program {
  const { mentorEmail: _mentorEmail, ...rest } = p;
  if (!rest.faculty) return rest as Program;
  const { email: _facultyEmail, ...faculty } = rest.faculty;
  return { ...rest, faculty: faculty as Faculty } as Program;
}
