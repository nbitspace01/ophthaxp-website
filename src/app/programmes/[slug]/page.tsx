import type { Metadata } from "next";
import Link from "next/link";
import { optimizedImageUrl } from "@/lib/imageUrl";
import { notFound } from "next/navigation";
import { ArrowLeft, BadgeCheck, Check, Clock, MonitorSmartphone, Users } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { LegendTrailer } from "@/components/LegendTrailer";
import { CourseMastery } from "@/components/CourseMastery";
import { CourseRoadmap } from "@/components/CourseRoadmap";
import { PracticeGrowthCalculator } from "@/components/PracticeGrowthCalculator";
import { VisualiseCardSheet } from "@/components/VisualiseCardSheet";
import { HowItWorks, resolvePathSteps } from "@/components/HowItWorks";
import { ProgrammeSheetsMobile } from "@/components/ProgrammeSheetsMobile";
import { FaqGrid } from "@/components/FaqGrid";
import { CourseStickyFooter } from "@/components/CourseStickyFooter";
import { CourseApplyButton } from "@/components/CourseApplyButton";
import { TrackActivity } from "@/components/TrackActivity";
import { specialtyWords } from "@/lib/yourMatch";
import { SmartFitImage } from "@/components/SmartFitImage";
import { LegendPopupLink } from "@/components/LegendPopupLink";
import {
  certificateName,
  HOUSE_SIGNATORY,
} from "@/components/CertificatePlate";
import { getSessionUser } from "@/lib/session";
import { findApplicationForCourse, isConfigured as isApplyConfigured } from "@/lib/applyApi";
import { plainName } from "@/lib/utils";
import {
  fetchCourseFromBackend,
  fetchCourseSlugsFromBackend,
  fetchAllDoctorsFromBackend,
  fetchRelatedDoctors,
} from "@/lib/courses";
import type { CourseModule, Doctor, Faculty } from "@/types";
import { buildMetadata, SITE_NAME, SITE_URL, jsonLdHtml } from "@/lib/seo";

export const dynamic = "force-dynamic";

/* The page column, shared with every section on the home page: 1200px of
   content inside 120px gutters at the 1440 design width. */
const SHELL = "mx-auto max-w-[1600px] px-5 sm:px-16 lg:px-24";
const SECTION = `${SHELL} py-10 sm:py-24`;
/* Figma sets the section headings at 46px — a step above the home page's 41.6,
   which is why this is spelled out rather than reusing the shared clamp. */
const HEADING =
  "text-[clamp(1.4rem,6.6vw,1.75rem)] font-extrabold leading-tight tracking-[-0.015em] text-white sm:text-[clamp(1.75rem,3.4vw,2.875rem)]";


/* Shown when the course row carries no highlights of its own. */
const DEFAULT_INCLUSIONS = [
  "Legend Mentorship",
  "Hands-on Clinical Exposure",
  "Programme Certification",
  "Lifetime Professional Network",
];

export async function generateStaticParams() {
  const slugs = await fetchCourseSlugsFromBackend();
  return slugs.map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: {
  params: { slug: string };
}): Promise<Metadata> {
  const p = await fetchCourseFromBackend(params.slug);
  if (!p) return buildMetadata({ title: "Programme not found" });
  return buildMetadata({
    title: p.headline ? `${plainName(p.name)} — ${p.headline}` : plainName(p.name),
    description: p.tagline || p.description,
    alternates: { canonical: `/programmes/${p.slug}` },
  });
}

function formatDuration(minutes?: number): string | null {
  if (!minutes || minutes <= 0) return null;
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hrs && mins) return `${hrs}hr ${mins}mins`;
  if (hrs) return `${hrs}hr`;
  return `${mins}mins`;
}

function formatLaunch(p: {
  launchMonth?: string;
  launchYear?: number;
  startDate?: string;
  startDateSet?: boolean;
}) {
  if (p.launchMonth && p.launchYear) return `${p.launchMonth} ${p.launchYear}`;
  if (p.launchMonth) return `${p.launchMonth}`;
  // Only a start date that was entered: an empty one is today's placeholder,
  // which made "Starting From" show the current month for every course.
  if (p.startDate && p.startDateSet !== false) {
    const d = new Date(p.startDate);
    if (!Number.isNaN(d.getTime())) {
      return d.toLocaleDateString("en-IN", { month: "short", year: "numeric" });
    }
  }
  return null;
}

/**
 * A role short enough to set under a signature.
 *
 * `faculty.title` is a biography line - "Director, Darshan Eye Care, Chennai |
 * Internationally Acclaimed Cornea & Cataract Specialist" - and the plate has
 * 146px of rule to caption. Squeezed to fit, that is a pixel and a half a
 * letter, which reads as a smudge rather than as a credential.
 *
 * So the first segment is taken where the title is written in parts, and
 * anything still too long gives way to the role this person holds on this
 * programme - shorter, and the truer caption for a signature on its
 * certificate either way.
 */
/** Shown wherever a programme value has not been entered yet. */
const COMING_SOON = "Coming soon";

const ROLE_FITS = 32;
function signatureRole(title?: string): string {
  const first = String(title ?? "").split(/[|\u00b7\u2014]/)[0].trim();
  return first && first.length <= ROLE_FITS ? first : "Programme Mentor";
}

const SPECIALTY_LABELS: Record<string, string> = {
  cataract: "Cataract",
  refractive: "Refractive",
  "cornea-ocular-surface": "Cornea",
  "glaucoma": "Glaucoma",
  "retina-vitreo-retinal-surgery": "Retina",
  "phaco-refractive-surgery": "Cataract & Refractive",
  "pediatric-ophthalmology": "Paediatric",
  "oculoplasty": "Oculoplasty",
  "ophthalmology-practice-mastery": "Practice Mastery",
};

function specialtyLabel(specialty: string): string {
  return SPECIALTY_LABELS[specialty.toLowerCase()] ?? specialty.split("-")[0].toUpperCase();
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
  };
}

export default async function ProgramDetailPage({ params }: { params: { slug: string } }) {
  const p = await fetchCourseFromBackend(params.slug);
  if (!p) notFound();

  const related = await fetchRelatedDoctors(p.relatedDoctorSlugs ?? []);

  // Resolve a faculty record for the hero, even when the backend course
  // doesn't have a `doctorSlug` reference set. Priority:
  //   1. p.faculty (already attached server-side via doctorSlug)
  //   2. First doctor from relatedDoctorSlugs (already fetched as `related`)
  //   3. Legacy lookup: any doctor whose courseSlug or slug equals p.slug
  let faculty: Faculty | undefined = p.faculty;
  if (!faculty && related[0]) {
    faculty = doctorToFaculty(related[0]);
  }
  if (!faculty) {
    // Unfiltered: a live course keeps its mentor credit even if that Legend
    // has since been switched off the /doctors index.
    const allDoctors = await fetchAllDoctorsFromBackend();
    const match = allDoctors.find(
      (d) => d.courseSlug === p.slug || d.slug === p.slug,
    );
    if (match) faculty = doctorToFaculty(match);
  }

  const durationLabel = formatDuration(p.durationMinutes);
  const launchLabel = formatLaunch(p);
  // Hero stat: prefer whole-month/week fellowship duration, fall back to the
  // lesson-length label so the strip always shows something meaningful.
  const heroDuration = p.durationMonths
    ? `${p.durationMonths} ${p.durationMonths === 1 ? "Month" : "Months"}`
    : p.durationWeeks
      ? `${p.durationWeeks} ${p.durationWeeks === 1 ? "Week" : "Weeks"}`
      : durationLabel;
  const heroImage = p.doctorImage || p.heroImage;
  // Fallback mentor name for the hero credit line when no faculty record could
  // be resolved. Skip it if it just duplicates the course title/headline.
  const mentorName =
    p.mentorName && p.mentorName !== p.name && p.mentorName !== p.headline
      ? p.mentorName
      : undefined;
  const legendName = faculty?.name || mentorName || p.name;

  // The roadmap runs off the `modules` field when the admin has filled it in.
  // Courses that predate it still have `courseFormat`, whose phases carry the
  // same shape minus the per-module outcome list.
  const modules: CourseModule[] =
    p.modules && p.modules.length > 0
      ? p.modules
      : (p.courseFormat ?? []).map((f) => ({
          title: f.phase,
          description: f.description,
          outcomes: [],
        }));

  // The roadmap shows only the modules. The "What You'll Be Able To Do"
  // (whatYouWillLearn) and "How the Programme Is Taught" (curriculumHighlights)
  // boxes that used to close it out are gone: both fields are hidden from the
  // client admin panel, so old values in them showed on the site with no way
  // for the client to edit or remove them.
  const roadmapItems: (CourseModule & {
    badge?: "check";
    outcomesLabel?: string;
  })[] = modules;

  // The roadmap draws itself from the phases, or one step per month when there
  // are none; with neither it has nothing to show, so a "coming soon" note
  // stands in for it.
  const roadmapMonths =
    p.durationMonths ?? (p.durationWeeks ? Math.round(p.durationWeeks / 4.33) : undefined);
  const hasRoadmap = roadmapItems.length > 0 || (!!roadmapMonths && roadmapMonths > 0);

  // The FAQ deck speaks q/a; the `faqs` column on the course row is
  // question/answer, so it is mapped rather than duplicated in two shapes.
  const faqItems = (p.faqs ?? [])
    .filter((f) => f.question && f.answer)
    .map((f) => ({ q: f.question, a: f.answer }));

  const inclusions = p.highlights.length > 0 ? p.highlights.slice(0, 4) : DEFAULT_INCLUSIONS;

  // The certificate is drawn rather than fetched, so it can be made out to
  // whoever is reading it. The page is force-dynamic already, so the session
  // is read here and the right name is in the first HTML - no fetch after
  // hydration and no flash of somebody else's name.
  const viewer = getSessionUser();

  // "Begin" only before they start: someone who already has an application to
  // this programme sees "Continue", and the same link takes /apply/[slug] back
  // to the step they stopped on. Only looked up for a signed-in reader.
  const hasApplication =
    viewer && isApplyConfigured()
      ? Boolean(await findApplicationForCourse(viewer.email, String(p.id)).catch(() => null))
      : false;
  const enrollLabel = hasApplication ? "Continue your application" : "Begin your application";

  const recipientName = certificateName(viewer?.firstName, viewer?.lastName);
  // Signed by the Legend who teaches this programme, not by the house. The
  // hand above the rule is that name set in roundhand, never a facsimile, so
  // the printed line and the signature can never disagree.
  const signatory = faculty?.name
    ? { name: faculty.name, role: signatureRole(faculty.title) }
    : mentorName
      ? { name: `Dr. ${mentorName.replace(/^Dr\.?\s+/i, "")}`, role: "Programme Mentor" }
      : HOUSE_SIGNATORY;
  const priceText = p.priceInr
    ? new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(p.priceInr)
    : null;

  const courseLd = {
    "@context": "https://schema.org",
    "@type": "Course",
    name: plainName(p.name),
    description: p.tagline || p.description,
    provider: { "@type": "Organization", name: SITE_NAME, sameAs: SITE_URL },
    hasCourseInstance: {
      "@type": "CourseInstance",
      courseMode: "blended",
      startDate: p.startDate,
      duration: p.durationMonths ? `P${p.durationMonths}M` : `P${p.durationWeeks}W`,
    },
    instructor: faculty
      ? {
          "@type": "Person",
          name: faculty.name,
          jobTitle: faculty.title,
        }
      : undefined,
    offers: p.priceInr
      ? {
          "@type": "Offer",
          price: p.priceInr,
          priceCurrency: "INR",
          availability: "https://schema.org/InStock",
          url: `${SITE_URL}/programmes/${p.slug}`,
        }
      : undefined,
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdHtml(courseLd) }}
      />
      <Navbar />
      {/* Your Match: this programme was viewed. */}
      <TrackActivity
        event={{
          k: "programme",
          slug: p.slug,
          name: p.name.replace(/\s*\|\s*/g, " ").replace(/\s+/g, " ").trim(),
          words: specialtyWords([...(p.specialties ?? []), p.specialty ?? "", p.name].join(" ")),
        }}
      />
      <main className="bg-ink-950 text-white">
        {/* Somebody part-way through an application sees the way back in
            first, above everything else, instead of having to find the
            button in the hero card or wait for the sticky bar. */}
        {hasApplication ? (
          <div className="border-b border-accent/30 bg-accent/[0.12]">
            <div className="mx-auto flex max-w-[1500px] items-center justify-between gap-3 px-4 py-2.5 sm:px-8 sm:py-3 lg:px-16">
              <p className="min-w-0 text-[12.5px] leading-snug text-white/85 sm:text-sm">
                <span className="font-semibold text-white">Your application is in progress.</span>
                <span className="hidden sm:inline"> Pick up where you left off.</span>
              </p>
              <Link
                href={`/apply/${p.slug}`}
                className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-accent px-4 text-[12.5px] font-semibold text-white shadow-lg shadow-accent/25 transition hover:bg-accent-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-ink-950 sm:h-10 sm:px-5 sm:text-sm"
              >
                Continue application <span aria-hidden>→</span>
              </Link>
            </div>
          </div>
        ) : null}

        {/* ══════════════════════════════════════════════════════════════
            § 1 — HERO   Portrait column left, copy column right
        ══════════════════════════════════════════════════════════════ */}
        <section aria-labelledby="program-title" className="relative bg-black">
          {/* Phones and tablets: the picture as its own block at the top, the copy
              below it. It used to sit behind the copy across the whole screen,
              and a poster with words of its own then ran into the title. */}
          {heroImage && (
            /* At the picture's own shape, full width: a fixed 4:3 box with the
               picture fitted inside left wide posters in bands of black. Capped
               so a tall portrait cannot take the whole screen. */
            <div className="relative w-full overflow-hidden lg:hidden">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={optimizedImageUrl(heroImage, 1200)} alt="" className="relative block h-auto max-h-[62svh] w-full object-cover object-top" aria-hidden />
              <span aria-hidden className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black to-transparent" />
            </div>
          )}

          {/* Desktop: two-column grid — image left, content right */}
          <div className="lg:grid lg:grid-cols-[56%_44%] lg:h-[650px] lg:items-center overflow-hidden border-b border-[#181818]">
            {/* Image column — desktop only */}
            {/* A photo shaped like the column fills it (head kept in view); one of a
                very different shape, e.g. a tall portrait, is shown whole over its
                blurred copy instead of being cut down to a zoomed face. */}
            <div className="hidden lg:grid lg:place-items-center lg:self-stretch lg:h-full relative overflow-hidden group bg-black" style={{ isolation: "isolate" }}>
              {/* Radial glows (::before) — faint at rest, vivid on hover */}
              <span aria-hidden className="pointer-events-none absolute inset-0 z-[1] opacity-[.12] group-hover:opacity-100 transition-opacity duration-[650ms]" style={{ background: "radial-gradient(circle at 31% 43%,rgba(106,165,203,.2),transparent 29%),radial-gradient(circle at 69% 44%,rgba(183,90,68,.18),transparent 28%)" }} />
              {heroImage ? (
                <SmartFitImage
                  src={heroImage}
                  alt={legendName}
                  className="absolute inset-0 z-0 h-full w-full brightness-[1.01] contrast-[1.025] group-hover:brightness-[1.13] group-hover:contrast-[1.07]"
                  style={{
                    transformOrigin: "50% 48%",
                    transition: "transform .85s cubic-bezier(.22,.61,.36,1), filter .7s ease",
                  }}
                />
              ) : (
                <div className="absolute inset-0 bg-gradient-to-br from-accent/15 via-ink-900 to-black" />
              )}
              {/* Edge fades (::after) */}
              <span aria-hidden className="pointer-events-none absolute inset-0 z-[2]" style={{ background: "linear-gradient(90deg,transparent 79%,#050505 100%),linear-gradient(0deg,#050505 0%,transparent 15%)" }} />
            </div>

            {/* Content column */}
            <div className="relative flex items-start px-5 pb-12 pt-2 sm:px-10 sm:pt-6 lg:min-h-0 lg:justify-start lg:pt-0 lg:pb-0 lg:pr-[62px] lg:pl-[26px]">
              <div className="w-full text-left">
              <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-accent mb-4">
                {p.specialty ? `LEGACY TRANSFER PROGRAMME / ${specialtyLabel(p.specialty)}` : "LEGACY TRANSFER PROGRAMME"}
              </p>
              <h1
                id="program-title"
                className="mb-[14px] font-sans text-[clamp(1.6rem,8.2vw,2rem)] font-extrabold leading-[1.15] tracking-[-0.02em] text-white sm:pr-14 sm:text-[46px] sm:leading-[1.08] sm:tracking-[-0.025em]"
              >
                {(p.name || p.headline || "").split("|").map((line, i) => (
                  <span key={i}>{i > 0 && <br />}{line}</span>
                ))}
              </h1>

              {faculty?.name ? (
                /* Opens the Legend's key details in a popup, which links on to
                   their full page. Only the public fields are passed. */
                <LegendPopupLink
                  legend={{
                    slug: faculty.slug,
                    name: faculty.name,
                    title: faculty.title,
                    qualification: faculty.qualification,
                    city: faculty.city,
                    imageUrl: faculty.imageUrl,
                    bio: faculty.bio,
                    experienceYears: faculty.experienceYears,
                  }}
                  className="inline-flex items-center gap-1 text-[15px] text-[#a7a7aa] transition hover:text-white"
                >
                  with{" "}
                  <span className="font-semibold text-white">
                    Dr. {faculty.name.replace(/^Dr\.?\s+/i, "")}
                  </span>
                  <span className="text-accent" aria-hidden>↗</span>
                </LegendPopupLink>
              ) : mentorName ? (
                <p className="text-[15px] text-[#a7a7aa]">
                  with{" "}
                  <span className="font-semibold text-white">
                    Dr. {mentorName.replace(/^Dr\.?\s+/i, "")}
                  </span>
                </p>
              ) : null}

              {/* Phones: one flowing paragraph, justified edge to edge. A line
                  break typed in the admin ends a line early, and a line that
                  ends in a break is never justified — so on a phone the
                  breaks fold into spaces. From sm up they are kept. */}
              <p className="mt-[17px] max-w-[470px] whitespace-pre-line break-words text-[14px] leading-[1.6] text-[#b7b7bb] mb-[14px] max-sm:whitespace-normal max-sm:text-justify max-sm:[text-align-last:left]">
                {p.tagline || "The full programme details are coming soon."}
              </p>

              {/* Explore Programme Arc first (jumps to the arc further down,
                  smooth-scrolled by the page's CSS), then the film link as it
                  was. Side by side when both labels fit on one line; on a narrow
                  phone or with large phone text, each takes the full width. */}
              <div className="flex flex-wrap items-stretch gap-2 sm:items-center sm:gap-4">
                <a
                  href="#programme-arc"
                  className="inline-flex items-center justify-center rounded-[10px] bg-accent px-[clamp(6px,2vw,16px)] py-[clamp(10px,3vw,12px)] text-center text-[clamp(11px,3.3vw,13.5px)] font-bold leading-tight text-white no-underline transition hover:bg-accent-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-black flex-[1_1_auto] sm:flex-none sm:whitespace-nowrap"
                >
                  Explore Programme Arc
                </a>
                {p.trailerVideoUrl && (
                  <a
                    href="#legend-video"
                    className="inline-flex items-center justify-center gap-[clamp(4px,1.4vw,10px)] rounded-[10px] border border-[#3a3a3a] px-[clamp(6px,2vw,16px)] py-[clamp(10px,3vw,12px)] text-center text-[clamp(11px,3.3vw,13.5px)] font-bold leading-tight text-white no-underline transition hover:border-white/40 flex-[1_1_auto] sm:flex-none sm:whitespace-nowrap"
                  >
                    <span aria-hidden className="shrink-0 text-[0.7em] sm:flex sm:h-[22px] sm:w-[22px] sm:items-center sm:justify-center sm:rounded-full sm:border sm:border-[#3a3a3a] sm:text-[7px]">▶</span>
                    Watch Programme Film
                  </a>
                )}
              </div>


              {/* Stat strip — duration · cohort · launch */}
              {/* Always all three; a value not entered yet reads "Coming soon". */}
              {(
                <div className="mt-[18px] mb-[16px] grid grid-cols-3 border-t border-b border-[#2b2b2b] py-[16px] text-left">
                  {[
                    { value: heroDuration || COMING_SOON, label: "Duration" },
                    { value: p.cohortSize ? String(p.cohortSize) : COMING_SOON, label: "Cohort Size" },
                    { value: launchLabel || COMING_SOON, label: "Starting From" },
                  ]
                    .map((stat, i) => {
                      const s = stat as { value: string; label: string };
                      return (
                        <div key={s.label} className={i > 0 ? "border-l border-[#2b2b2b] pl-[22px]" : ""}>
                          <p className="text-[10px] uppercase tracking-[0.11em] text-[#717175]">
                            {s.label}
                          </p>
                          <p className="mt-2 text-[13px] font-bold text-white">
                            {s.value}
                          </p>
                        </div>
                      );
                    })}
                </div>
              )}

              {/* Enrollment card */}
              <div className="mt-4 w-full rounded-[12px] border border-[#343434] bg-[#1b1b1b] px-[14px] pt-[12px] pb-[13px]">
                <div>
                  <CourseApplyButton
                    courseId={p.id}
                    courseSlug={p.slug}
                    courseName={plainName(p.name)}
                    mentorName={faculty?.name}
                    brochureUrl={p.brochureUrl}
                    label={enrollLabel}
                    variant="accent"
                    block
                  />
                </div>
                <p className="mt-[10px] text-center text-[12px] leading-[1.45] text-[#929296] lg:whitespace-nowrap">
                  Every phase in the programme is designed to translate into your clinical practice.
                </p>
              </div>
            </div>
          </div>
          </div>{/* end lg:grid */}
        </section>

        {/* ══════════════════════════════════════════════════════════════
            § 2 — MEET YOUR LEGEND   Documentary trailer
        ══════════════════════════════════════════════════════════════ */}
        {(p.trailerVideoUrl || heroImage) && (
          <section
            id="legend-video"
            aria-labelledby="legend-title"
            className={`scroll-mt-24 ${SHELL} py-8 sm:py-10`}
          >
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-accent">
              The Programme Film
            </p>
            <h2 id="legend-title" className={`mt-3 ${HEADING}`}>
              What Becomes Possible
            </h2>
            <div className="relative mt-5 sm:mt-7 mx-auto sm:max-w-[85%]">
              <LegendTrailer
                src={p.trailerVideoUrl}
                poster={p.filmThumbnailUrl || heroImage}
                name={legendName}
              />
              {!p.trailerVideoUrl && (
                <div className="pointer-events-none absolute inset-0 flex items-end justify-start rounded-[12px] bg-gradient-to-t from-black/80 via-black/20 to-transparent p-5 sm:p-8">
                  <span className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-black/50 px-4 py-2 text-[12px] font-semibold uppercase tracking-[0.14em] text-white backdrop-blur">
                    Programme film coming soon
                  </span>
                </div>
              )}
            </div>
          </section>
        )}

        {/* § 4 — THE DIFFERENCE IT MAKES   Shared ROI calculator */}
        {(() => {
          const specialtyWord = p.specialty
            ? SPECIALTY_LABELS[p.specialty.toLowerCase()]?.split(" ")[0] ??
              p.specialty.split("-")[0].charAt(0).toUpperCase() + p.specialty.split("-")[0].slice(1)
            : "Medicine";
          return (
            /* Phones: a card that opens the calculator in a popup (inputs,
               then the outlook). The inline calculator from sm up. */
            <div className={`${SHELL} sm:hidden`}>
              <VisualiseCardSheet
                title={`Your Future in ${specialtyWord}`}
                courseName={plainName(p.name)}
                courseSlug={p.slug}
                defaultSpecialty={p.specialty}
              />
            </div>
          );
        })()}
        <div className={`${SHELL} hidden sm:block`}>
          <div className="mb-8">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-accent">
              A Working View of the Future
            </p>
            <h2 className={`mt-3 ${HEADING}`}>
              Your Future in{" "}
              {p.specialty
                ? SPECIALTY_LABELS[p.specialty.toLowerCase()]?.split(" ")[0] ??
                  p.specialty.split("-")[0].charAt(0).toUpperCase() + p.specialty.split("-")[0].slice(1)
                : "Medicine"}
              , Visualised
            </h2>
          </div>
          <PracticeGrowthCalculator
            courseName={plainName(p.name)}
            courseSlug={p.slug}
            defaultSpecialty={p.specialty}
          />
        </div>

        {/* § 5 — THE ROADMAP (the target of "Explore Programme Arc") */}
        <div id="programme-arc" className="scroll-mt-24">
        {hasRoadmap ? (
          <CourseRoadmap
            items={roadmapItems}
            durationMonths={roadmapMonths}
            subtitle={p.eligibility || undefined}
          />
        ) : (
          <section aria-labelledby="arc-soon-title" className={SECTION}>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-accent">
              Roadmap to Mastery
            </p>
            <h2 id="arc-soon-title" className={`mt-3 ${HEADING}`}>
              The Programme Arc
            </h2>
            <p className="mt-4 max-w-[640px] text-[15px] leading-[1.7] text-[#A5A5A5] max-sm:text-justify">
              The phase-by-phase journey of this programme is being finalised and is coming soon.
            </p>
          </section>
        )}
        </div>

        {/* § 6 — YOUR PATH INTO THE PROGRAMME */}
        {/* The three cards per course from the admin (Your Path Card 1-3);
            each input left blank keeps the standard one. The heading and
            the note under the cards are fixed. */}
        {/* Phones: Your Path and the Certificate as two buttons, each opening
            its section in a popup — as on the homepage. */}
        <div className={`${SHELL} -mt-4 pb-8 sm:hidden`}>
          <ProgrammeSheetsMobile
            pathHeading="Your Path into the Programme"
            pathSteps={resolvePathSteps(p.pathSteps)}
            pathNote="The Dialogue carries a fee. If you join the cohort, it is adjusted in full against the programme fee."
            certificateTitle="Certificate"
            certificateSubtitle="The Recognition"
            certificate={
              <div className="overflow-hidden rounded-2xl bg-[#DED0BB] px-[clamp(16px,5vw,22px)] pb-[clamp(20px,6vw,26px)] pt-[clamp(16px,5vw,22px)]">
                <h3 className="text-[clamp(22px,6.6vw,26px)] font-bold leading-tight tracking-tight text-[#1A1410]">
                  Among the{" "}
                  <em className="font-normal" style={{ fontFamily: "var(--font-playfair), serif", fontStyle: "italic" }}>Few</em>
                </h3>
                <p className="mt-2 whitespace-pre-line break-words text-justify text-[clamp(12.5px,3.6vw,14px)] leading-[1.65] text-[#4A3F35] hyphens-none">
                  {p.certificateText || COMING_SOON}
                </p>
                <div className="mt-5 flex justify-center pr-1.5">
                  <div className="cert-float relative w-full max-w-[236px]" style={{ filter: "none" }}>
                    <div className="absolute inset-0 translate-x-[6px] translate-y-[6px] rounded-[14px] bg-black" />
                    <div className="relative rounded-[14px] bg-[#1A1716] px-4 py-5 text-center" style={{ border: "1.5px solid #8B4433" }}>
                      <div className="pointer-events-none absolute inset-[8px] rounded-[9px]" style={{ border: "1px solid #8B4433", opacity: 0.45 }} />
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src="/brand/lom-icon-loading.svg" alt="Legends of Medicine" className="mx-auto mb-2 h-5 w-auto" />
                      <p className="text-[8px] font-semibold uppercase tracking-[0.26em] text-white">Legends of Medicine</p>
                      <p className="mt-3 text-[13px] font-bold uppercase tracking-[0.06em] text-white">{recipientName}</p>
                      <p className="mt-1.5 text-[10px] leading-[1.5] text-white/60">{p.headline || plainName(p.name)}</p>
                      <p className="mt-0.5 text-[9px] text-white/40">Guided by {signatory.name}</p>
                      <p className="mt-3 text-[0.95rem] leading-none text-[#C97B50]" style={{ fontFamily: "Georgia, 'Times New Roman', serif", fontStyle: "italic" }}>{signatory.name}</p>
                      {(p.launchYear || (p.startDate && p.startDateSet !== false)) && (
                        <p className="mt-2.5 text-[7.5px] font-semibold uppercase tracking-[0.26em] text-white/30">
                          Cohort {p.launchYear ?? new Date(p.startDate).getFullYear()}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            }
          />
        </div>

        <div className="hidden sm:block">
        <HowItWorks
          heading="Your Path into the Programme"
          align="left"
          steps={p.pathSteps}
        />
        <p className={`${SHELL} -mt-8 mb-6 text-center text-[14px] font-sans leading-relaxed text-[#888]`}>
          The Dialogue carries a fee. If you join the cohort, it is adjusted in full against the programme fee.
        </p>

        {/* The plate is ours and it is drawn live, so it carries the reader's
            own name and this programme's mentor. */}
        <section aria-labelledby="cert-title" className="mx-auto max-w-[1600px] py-24">
          {/* Beige recognition card — full-width of the max-width container, padding inside */}
          <div className="overflow-hidden rounded-[20px] bg-[#DED0BB] lg:grid lg:grid-cols-[42%_58%] lg:items-center lg:min-h-[440px]">
            {/* Left — text */}
            <div className="px-5 py-7 sm:px-16 sm:py-14 lg:px-24 lg:py-16">
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#B05A3A]">
                The Recognition
              </p>
              <h2 id="cert-title" className="mt-2 text-[clamp(1.6rem,7vw,2rem)] font-bold leading-tight tracking-tight text-[#1A1410] sm:mt-3 sm:text-[clamp(2rem,4vw,3rem)]">
                Among the{" "}
                <em className="font-normal not-italic" style={{ fontFamily: "var(--font-playfair), serif", fontStyle: "italic" }}>Few</em>
              </h2>
              {/* Written per course in the admin (Certificate · Description);
                  "Coming soon" until it is filled in, like the other course
                  details. */}
              <p className="mt-2.5 whitespace-pre-line break-words text-justify text-[13.5px] leading-[1.65] text-[#4A3F35] hyphens-none sm:mt-4 sm:text-[17px] sm:leading-[1.8]">
                {p.certificateText || COMING_SOON}
              </p>
            </div>
            {/* Right — dark certificate card */}
            <div className="grid place-items-center px-5 pb-9 pt-1 sm:px-16 sm:pb-14 sm:pt-0 lg:px-16 lg:py-16">
              <div className="cert-float relative w-full max-w-[268px] -rotate-2 sm:max-w-[460px] sm:rotate-0" style={{ filter: "none" }}>
                <div className="absolute inset-0 translate-x-[7px] translate-y-[8px] rounded-[16px] bg-black/85 sm:translate-x-[14px] sm:translate-y-[14px] sm:bg-black" />
                <div className="relative rounded-[16px] bg-[#1A1716] px-5 py-6 text-center sm:px-10 sm:py-10" style={{ border: "1.5px solid #8B4433" }}>
                  <div className="pointer-events-none absolute inset-[10px] rounded-[10px]" style={{ border: "1px solid #8B4433", opacity: 0.45 }} />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/brand/lom-icon-loading.svg" alt="Legends of Medicine" className="mx-auto mb-3 h-6 w-auto sm:mb-4 sm:h-7" />
                  <p className="text-[9px] font-semibold uppercase tracking-[0.28em] text-white">Legends of Medicine</p>
                  <p className="mt-4 text-[1rem] font-bold uppercase tracking-[0.06em] text-white sm:mt-6 sm:text-[1.25rem]">{recipientName}</p>
                  <p className="mt-2 text-[11px] leading-[1.6] text-white/60">{p.headline || plainName(p.name)}</p>
                  <p className="mt-0.5 text-[10px] text-white/40">Guided by {signatory.name}</p>
                  <p className="mt-4 text-[1.15rem] leading-none text-[#C97B50] sm:mt-6 sm:text-[1.35rem]" style={{ fontFamily: "Georgia, 'Times New Roman', serif", fontStyle: "italic" }}>{signatory.name}</p>
                  {(p.launchYear || (p.startDate && p.startDateSet !== false)) && (
                    <p className="mt-4 text-[8px] font-semibold uppercase tracking-[0.26em] text-white/30">
                      Cohort {p.launchYear ?? new Date(p.startDate).getFullYear()}
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>
        </div>

        {/* ══════════════════════════════════════════════════════════════
            § 7 — INVESTMENT
        ══════════════════════════════════════════════════════════════ */}
        {(
          <section aria-labelledby="investment-title" className={SECTION}>
            {/* Phones: the fee as a ticket — the price under a warm glow, a
                perforated tear line, the four facts as a list with icons, then
                the same two buttons. From sm up, the card as designed. */}
            <div className="relative overflow-hidden rounded-[18px] bg-[linear-gradient(160deg,#1c1310_0%,#111010_45%,#0c0c0c_100%)] ring-1 ring-accent/20 sm:hidden">
              <span
                aria-hidden
                className="pointer-events-none absolute -right-12 -top-16 h-48 w-48 rounded-full bg-[radial-gradient(closest-side,rgba(207,108,81,0.28),rgba(207,108,81,0))]"
              />
              <div className="relative px-5 pb-5 pt-5">
                <p className="text-[10.5px] font-semibold uppercase tracking-[0.18em] text-accent-soft">Programme Fee</p>
                <p className="mt-2 text-[clamp(2rem,10vw,2.5rem)] font-bold leading-none tracking-tight text-white">
                  {priceText ? `₹${priceText}` : "Fee announced soon"}
                </p>
                <p className="mt-2.5 text-justify text-[12.5px] leading-[1.6] text-white/55">
                  Covers the complete {heroDuration ? heroDuration.toLowerCase() + " " : ""}programme journey, including all Legend-led engagements, and access to the LoM learning ecosystem.
                </p>
              </div>

              {/* Tear line: a dashed rule between two notches cut in the sides. */}
              <div aria-hidden className="relative h-5">
                <span className="absolute -left-2.5 top-0 h-5 w-5 rounded-full bg-black ring-1 ring-accent/20" />
                <span className="absolute -right-2.5 top-0 h-5 w-5 rounded-full bg-black ring-1 ring-accent/20" />
                <span className="absolute inset-x-5 top-1/2 border-t border-dashed border-white/15" />
              </div>

              <div className="relative px-5 pb-5 pt-2">
                <dl className="divide-y divide-white/[0.06]">
                  {[
                    { Icon: Clock, label: "Duration", value: heroDuration || COMING_SOON },
                    { Icon: MonitorSmartphone, label: "Format", value: p.format ?? "Hybrid · Live virtual & in-person" },
                    { Icon: Users, label: "Cohort", value: p.cohortSize ? `${p.cohortSize} doctors` : COMING_SOON },
                    { Icon: BadgeCheck, label: "Admission", value: p.admissionText ?? "Following a Dialogue with the Legend" },
                  ].map(({ Icon, label, value }) => (
                    <div key={label} className="flex items-start gap-3 py-2.5">
                      <span className="mt-px grid h-7 w-7 shrink-0 place-items-center rounded-full bg-accent/15 ring-1 ring-accent/20">
                        <Icon className="h-3.5 w-3.5 text-accent-soft" aria-hidden />
                      </span>
                      <dt className="w-[clamp(62px,19.5vw,76px)] shrink-0 pt-[5px] text-[10px] font-semibold uppercase tracking-[0.12em] text-white/40">{label}</dt>
                      <dd className="min-w-0 flex-1 pt-[3px] text-[13px] font-medium leading-snug text-white">{value}</dd>
                    </div>
                  ))}
                </dl>

                <div className="mt-4 flex flex-col gap-2">
                  <CourseApplyButton
                    courseId={p.id}
                    courseSlug={p.slug}
                    courseName={plainName(p.name)}
                    mentorName={faculty?.name}
                    brochureUrl={p.brochureUrl}
                    label={enrollLabel}
                    variant="accent"
                    block
                  />
                  <Link
                    href="/contact"
                    className="inline-flex h-10 items-center justify-center whitespace-nowrap rounded-[12px] border border-white/15 bg-white/[0.02] px-6 text-[13.5px] font-semibold text-white transition active:bg-white/[0.06]"
                  >
                    Speak to Concierge
                  </Link>
                </div>
              </div>
            </div>

            <div className="hidden rounded-[16px] border border-[#2A2A2A] bg-[#0F0F0F] sm:block lg:flex">
              {/* Left — fee + description */}
              <div className="flex flex-col border-b border-[#2A2A2A] p-5 sm:p-8 lg:w-[52%] lg:border-b-0">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-accent">
                  Programme Fee
                </p>
                <div className="flex flex-1 flex-col justify-center">
                  <p className="mt-2 text-[clamp(1.9rem,3.8vw,3rem)] font-bold leading-none text-white">
                    {priceText ? `₹${priceText}` : "Fee announced soon"}
                  </p>
                  <p className="mt-3 text-[13px] leading-[1.6] text-[#888]">
                    Covers the complete {heroDuration ? heroDuration.toLowerCase() + " " : ""}programme journey, including all Legend-led engagements, and access to the LoM learning ecosystem.
                  </p>
                </div>
              </div>

              {/* Inset vertical divider — hidden on mobile, doesn't touch card top/bottom */}
              <div className="hidden lg:block w-px self-stretch my-8 bg-[#2A2A2A]" />
              {/* Right — stats grid + buttons */}
              <div className="flex flex-col justify-between p-5 sm:p-7 lg:w-[48%]">
                <div className="grid grid-cols-2 gap-x-4 sm:gap-x-0">
                  <div className="py-3 sm:py-5 sm:pr-8">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#666]">Duration</p>
                    <p className="mt-1 text-[13.5px] font-medium leading-snug text-white sm:mt-1.5 sm:text-[14px]">{heroDuration || COMING_SOON}</p>
                    <div className="mt-3 h-px bg-[#2A2A2A] sm:mt-4" />
                  </div>
                  <div className="py-3 sm:py-5 sm:pl-8">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#666]">Format</p>
                    <p className="mt-1 text-[13.5px] font-medium leading-snug text-white sm:mt-1.5 sm:text-[14px]">{p.format ?? "Hybrid · Live virtual & in-person"}</p>
                    <div className="mt-3 h-px bg-[#2A2A2A] sm:mt-4" />
                  </div>
                  <div className="py-3 sm:py-5 sm:pr-8">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#666]">Cohort</p>
                    <p className="mt-1 text-[13.5px] font-medium leading-snug text-white sm:mt-1.5 sm:text-[14px]">
                      {p.cohortSize ? `${p.cohortSize} doctors` : COMING_SOON}
                    </p>
                    <div className="mt-3 h-px bg-[#2A2A2A] sm:mt-4" />
                  </div>
                  <div className="py-3 sm:py-5 sm:pl-8">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#666]">Admission</p>
                    <p className="mt-1 text-[13.5px] font-medium leading-snug text-white sm:mt-1.5 sm:text-[14px]">{p.admissionText ?? "Following a Dialogue with the Legend"}</p>
                    <div className="mt-3 h-px bg-[#2A2A2A] sm:mt-4" />
                  </div>
                </div>

                <div className="mt-4 flex flex-col gap-2.5 sm:mt-5 sm:flex-row sm:gap-3">
                  <CourseApplyButton
                    courseId={p.id}
                    courseSlug={p.slug}
                    courseName={plainName(p.name)}
                    mentorName={faculty?.name}
                    brochureUrl={p.brochureUrl}
                    label={enrollLabel}
                    variant="accent"
                    block
                  />
                  <Link
                    href="/contact"
                    className="inline-flex h-12 items-center justify-center whitespace-nowrap rounded-[12px] border border-[#3A3A3A] bg-transparent px-6 text-sm font-semibold text-white transition hover:border-white/40"
                  >
                    Speak to Concierge
                  </Link>
                </div>
              </div>
            </div>
            <p className="mt-3 text-[11px] leading-relaxed text-[#666] sm:mt-4 sm:leading-normal sm:text-[#555]">
              Any Dialogue fee already paid will be adjusted in full against the programme fee upon joining the cohort.
            </p>
          </section>
        )}

        {/* ══════════════════════════════════════════════════════════════
            § 7 — SUPPORTING DETAIL   FAQs · Certificate · other Legends
        ══════════════════════════════════════════════════════════════ */}
        <section aria-labelledby="course-faq-title" className={SECTION}>
          <h2 id="course-faq-title" className={`sm:text-center ${HEADING}`}>
            Frequently asked questions
          </h2>
          {faqItems.length > 0 ? (
            <p className="mt-1.5 text-[12.5px] text-white/45 sm:hidden">Tap a question to read the answer.</p>
          ) : null}
          {faqItems.length > 0 ? (
            <div className="mt-5 sm:mt-16">
              <FaqGrid key={p.slug} items={faqItems} label={plainName(p.name)} />
            </div>
          ) : (
            <p className="mt-4 max-w-[560px] text-left text-[13.5px] leading-[1.7] text-[#A5A5A5] sm:mx-auto sm:mt-6 sm:text-center sm:text-[15px]">
              Questions about this programme are coming soon. Until then,{" "}
              <Link href="/contact" className="text-white underline-offset-4 hover:underline">
                speak to our concierge
              </Link>
              .
            </p>
          )}
        </section>

        <div className={`${SHELL} pb-28 sm:pb-24`}>
          <Link
            href="/programmes"
            className="inline-flex items-center gap-2 text-sm text-[#A5A5A5] transition hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to all courses
          </Link>
        </div>
      </main>
      <Footer />
      <CourseStickyFooter
        courseId={p.id}
        courseName={plainName(p.name)}
        courseSlug={p.slug}
        facultyTitle={p.specialistTitle || faculty?.title}
        facultyName={faculty?.name}
        // Fallback chain: explicit faculty image → the course row's own
        // doctorImage/imageUrl → the hero image. Covers merged-module rows
        // where doctor-side `slug`/`name` were left blank so attachFaculty()
        // couldn't link a faculty record, but the row's portrait was still
        // uploaded against the course-side `imageUrl`/`doctorImage` field.
        facultyImageUrl={faculty?.imageUrl || p.doctorImage || p.heroImage}
        brochureUrl={p.brochureUrl}
        applyLabel={hasApplication ? "Continue application" : undefined}
        revealEarly={hasApplication}
      />
    </>
  );
}
