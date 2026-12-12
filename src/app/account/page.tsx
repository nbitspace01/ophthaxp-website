import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Lock, Share2 } from "lucide-react";
import { buildMetadata } from "@/lib/seo";
import { getSessionUser } from "@/lib/session";
import { doctorName } from "@/lib/utils";
import { fetchCoursesFromBackend } from "@/lib/courses";
import { outlookOwnerKey, readOutlookForOwner } from "@/lib/outlookApi";
import { parseOutlook } from "@/lib/outlookSnapshot";
import { pickYourMatch, specialtyWords } from "@/lib/yourMatch";
import type { YourMatchCandidate } from "@/components/dashboard/PathwaysPanel";
import { waitlistFor } from "@/lib/waitlistApi";
import { PageHeading } from "@/components/dashboard/PageHeading";
import { YourSpace } from "@/components/dashboard/YourSpace";
import { ToolCard } from "@/components/dashboard/ToolCard";
import { PointerGlow } from "@/components/dashboard/PointerGlow";
import { MobilePathways, MobileTools } from "@/components/dashboard/MobileDashboard";

import { THREAD } from "@/components/dashboard/thread";
import { PaymentReturnNotice } from "@/components/dashboard/PaymentReturnNotice";
import { MobileTabBar } from "@/components/MobileTabBar";
import { nextActionFor } from "@/lib/applicationStatus";
import {
  ApplicationList,
  loadApplications,
  type ApplicationRow,
} from "@/components/dashboard/Applications";
import {
  PathwaysPanel,
  type PathwayMatch,
  type PathwayRecord,
} from "@/components/dashboard/PathwaysPanel";

export const metadata: Metadata = buildMetadata({
  title: "Your Space",
  description: "Where your work with Legends of Medicine stands.",
  alternates: { canonical: "/account" },
  robots: { index: false, follow: false },
});

/**
 * The whole dashboard, on one page.
 *
 * Your Space, the Growth Lab and Pathways were three routes to begin with. They
 * are three sections now because everything a doctor has here fits on a single
 * scroll, and a page load is a poor price for the question "what else is
 * there". The header's tabs jump between them and light up as you pass — see
 * `DashboardNav`.
 *
 * Both reads happen once, at the top, and feed the Pathways section below.
 */
export default async function AccountPage({
  searchParams,
}: {
  searchParams?: { application?: string; payment?: string };
}) {
  const user = getSessionUser();

  // Back from paying in the booking popup: ?application=ID&payment=return|cancelled.
  const returningApplication = Number(searchParams?.application);
  const paymentReturn =
    Number.isInteger(returningApplication) &&
    returningApplication > 0 &&
    (searchParams?.payment === "return" || searchParams?.payment === "cancelled")
      ? { applicationId: returningApplication, payment: searchParams.payment as "return" | "cancelled" }
      : null;
  const name = doctorName(user?.firstName, user?.lastName);
  const today = new Date().toLocaleDateString("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  // The account's own copy of the last outlook, so it is on the page before the
  // browser has done anything — and so a doctor signing in from a second device
  // sees what they ran on the first. Null here is not "none": the browser may
  // still hold one, which the pane falls back to.
  const ownerKey = user ? outlookOwnerKey(user.email) : null;

  // Independent, so they wait together rather than one after the other. A
  // programme list that fails to load costs the suggestion card, not the page.
  //
  // The waitlist is read here rather than in the button so the two unbuilt
  // tools open in their settled state — a doctor who signed up last week should
  // not watch "Count me in" correct itself after hydration.
  const [rows, programs, storedOutlook, joinedTools] = await Promise.all([
    user ? loadApplications(user.email).catch(() => [] as ApplicationRow[]) : [],
    fetchCoursesFromBackend().catch(() => []),
    ownerKey ? readOutlookForOwner(ownerKey) : Promise.resolve(null),
    user ? waitlistFor(user.email).catch(() => [] as string[]) : ([] as string[]),
  ]);

  /** Each Legend who teaches a programme, once, with their photo. */
  const legends: { name: string; image?: string }[] = [];
  for (const program of programs) {
    const name = program.faculty?.name || program.mentorName;
    if (!name || legends.some((l) => l.name === name)) continue;
    legends.push({ name, image: program.faculty?.imageUrl || program.doctorImage });
  }

  const applied = new Set(rows.map((row) => row.courseName.trim().toLowerCase()).filter(Boolean));

  /* Your Match: the programme recommended from their activity — the specialty
     and place of their latest Visualise your future outlook — never one they
     have already applied for (lib/yourMatch.ts). With no outlook to go on it is
     the first programme they have not applied for, as before. */
  const outlook = parseOutlook(storedOutlook);
  const picked = pickYourMatch({ programs, applied, outlook });
  const suggestion = picked?.program;
  /** "Ocular|Surface" — the admin's line break — reads as a space here. */
  const matchName = suggestion ? suggestion.name.replace(/\s*\|\s*/g, " ").replace(/\s+/g, " ").trim() : "";
  const matchBlurb = suggestion
    ? (suggestion.headline || suggestion.tagline || suggestion.description || "").replace(/\s*\|\s*/g, " ").trim()
    : "";

  const match: PathwayMatch | null = suggestion
    ? {
        name: matchName,
        slug: suggestion.slug,
        // Left out when it only repeats the name.
        blurb: matchBlurb.toLowerCase() === matchName.toLowerCase() ? "" : matchBlurb,
        reason: picked?.reason ?? undefined,
        mentor: suggestion.faculty?.name || suggestion.mentorName,
        duration: durationLabel(suggestion.durationMonths, suggestion.durationWeeks),
        // The programme's own highlights, which are already written as short
        // phrases. Three is what fits on one line without wrapping oddly.
        tags: suggestion.highlights?.slice(0, 3),
      }
    : null;

  /* Every programme not applied for, for Your Match to score in the browser
     against what the doctor has done (lib/activityMatch.ts). */
  const clean = (text: string) => text.replace(/\s*\|\s*/g, " ").replace(/\s+/g, " ").trim();
  const candidates: YourMatchCandidate[] = programs
    .filter((program) => !applied.has(program.name.trim().toLowerCase()))
    .map((program) => {
      const name = clean(program.name);
      const blurb = clean(program.headline || program.tagline || program.description || "");
      return {
        slug: program.slug,
        name,
        words: specialtyWords([...(program.specialties ?? []), program.specialty ?? "", program.name].join(" ")),
        nameWords: specialtyWords(program.name),
        legendSlug: program.faculty?.slug,
        blurb: blurb.toLowerCase() === name.toLowerCase() ? "" : blurb,
        mentor: program.faculty?.name || program.mentorName,
      };
    });
  /* The outlook saved on the account counts as activity too, so a doctor on a
     new device is still matched by it. */
  const outlookEvent = outlook
    ? {
        k: "outlook" as const,
        name: outlook.specialization,
        words: specialtyWords(outlook.specialization),
        at: Date.parse(outlook.savedAt) || Date.now(),
      }
    : undefined;

  const latest = rows[0];
  const record: PathwayRecord = {
    total: rows.length,
    // Only applications really sent — not ones with just the details saved.
    submitted: rows.filter((row) => row.fullySubmitted).length,
    latestTitle: latest?.headline.title ?? null,
    latestBody: latest?.headline.body ?? null,
  };

  const tools = THREAD.filter((item) => item.key !== "pathways");

  /* Phones: the one thing to do next, at the top (the meeting: key actions up
     front, less scrolling). The first application waiting on the doctor;
     otherwise their first outlook; otherwise finding a programme. */
  const waiting = rows
    .map((row) => ({
      row,
      action: nextActionFor({
        applicationStatus: row.submitted ? "submitted" : "draft",
        currentStep: row.currentStep,
        leadStatus: row.leadStatus,
      }),
    }))
    .find((x) => x.action.primary);
  const nextStep: { eyebrow: string; title: string; body: string; label: string; href: string } | null = waiting
    ? {
        eyebrow: waiting.row.courseName,
        title: waiting.row.headline.title,
        body: waiting.row.headline.body,
        label: waiting.action.label,
        href: waiting.row.resumeTo,
      }
    : !outlook
      ? {
          eyebrow: "Visualise your future",
          title: "Run your first outlook",
          body: "See the patients you can reach and the impact you can make, for your own pincode. It takes about a minute.",
          label: "Start",
          href: "/account/horizon",
        }
      : rows.length === 0
        ? {
            eyebrow: "Pathways",
            title: "Find your programme",
            body: "See the programmes matched to what you have looked at.",
            label: "See your match",
            href: "#pathways",
          }
        : null;

  return (
    <>
      <section id="your-space" aria-labelledby="your-space-title" className="dash-section">
        <PageHeading
          level={1}
          id="your-space-title"
          eyebrow="Your space"
          title="Curated for the Legend in you."
          aside={
            <>
              <p className="flex items-center gap-2 text-sm text-white/60 sm:justify-end">
                <Lock className="h-3.5 w-3.5 text-white/30" aria-hidden />
                Welcome back, {name}
              </p>
              {/* Phones: left out, so the next step and its button are in view. */}
              <p className="mt-1.5 hidden text-sm text-white/35 sm:block">{today}</p>
            </>
          }
        />

        {nextStep ? (
          /* Phones only: the card the page opens on. */
          <Link
            href={nextStep.href}
            className="relative mt-5 block overflow-hidden rounded-2xl bg-ink-900 p-4 ring-1 ring-accent/30 transition active:scale-[0.99] sm:hidden"
          >
            <span
              aria-hidden
              className="pointer-events-none absolute -right-10 -top-12 h-40 w-48 rounded-full bg-[radial-gradient(closest-side,rgba(183,90,68,0.25),rgba(183,90,68,0))]"
            />
            <span className="relative block text-[10.5px] font-semibold uppercase tracking-[0.18em] text-accent-soft">
              Your next step
            </span>
            <span className="relative mt-1 block truncate text-[11.5px] text-white/45">{nextStep.eyebrow}</span>
            <span className="relative mt-2 block text-[17px] font-bold leading-snug text-white">{nextStep.title}</span>
            {/* Two lines at most, so the button stays on the first screen. */}
            <span className="relative mt-1 line-clamp-2 text-[13px] leading-relaxed text-white/60">{nextStep.body}</span>
            <span className="relative mt-3 inline-flex h-9 items-center gap-2 rounded-full bg-accent px-4 text-[13px] font-semibold text-white">
              {nextStep.label}
              <ArrowRight className="h-4 w-4" aria-hidden />
            </span>
          </Link>
        ) : null}

        {/* Phones: the tools as compact cards, as on the home page. */}
        <MobileTools joinedTools={joinedTools} outlook={outlook} />

        <div className="hidden sm:block">
          <YourSpace
            match={match}
            outlook={outlook}
            joinedTools={joinedTools}
          />
        </div>
      </section>

      <section
        id="growth-lab"
        aria-labelledby="growth-lab-title"
        /* Phones have the same three tools in the row above (Your Space), so
           these cards are shown from sm up only. */
        className="dash-section mt-24 hidden sm:block lg:mt-32"
      >
        <PageHeading
          id="growth-lab-title"
          eyebrow="Growth lab"
          title="Tools that chase breakthroughs."
        />

        <div className="mt-10 grid gap-6 lg:mt-14 lg:grid-cols-3">
          {tools.map((item) => (
            <ToolCard key={item.key} item={item} joined={joinedTools.includes(item.key)} />
          ))}
        </div>
      </section>

      <section
        id="pathways"
        aria-labelledby="pathways-title"
        className="dash-section mt-12 sm:mt-24 lg:mt-32"
      >
        <PageHeading id="pathways-title" eyebrow="Pathways" title="Mastery, passed forward." />

        {/* Phones: two small cards, as on the home page. */}
        <MobilePathways
          panel={{ match, record, candidates, outlookEvent }}
          legends={legends.length}
          programmes={programs.length}
        />

        <div className="mt-10 hidden gap-6 sm:grid lg:mt-14 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          {/* The one way from the dashboard onto the programmes site, and the
              only one the whole signed-in space is meant to have besides the
              logo. It carries an id because everything else that used to say
              "browse programmes" now points here instead of leaving. */}
          <Link
            id="explore-programmes"
            href="/programmes"
            /* Same hover as the Growth Lab cards: the light that follows the
               cursor, a step up, a warmed outline. It is the same kind of
               object — a whole card that is one link — so it should answer the
               pointer the same way. */
            className="group relative flex min-h-[380px] flex-col overflow-hidden rounded-[22px] bg-ink-900/70 p-6 ring-1 ring-white/[0.08] transition duration-300 ease-out hover:-translate-y-1 hover:shadow-[0_22px_60px_-24px_rgba(0,0,0,0.95)] hover:ring-accent/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 sm:p-8"
          >
            <PointerGlow />

            <span
              aria-hidden
              className="pointer-events-none absolute -bottom-[3.5rem] -right-[1.75rem] h-[19rem] w-[19rem] rounded-full bg-[radial-gradient(circle,rgba(183,90,68,0.07),rgba(183,90,68,0.03)_44%,rgba(183,90,68,0)_72%)] opacity-80 transition duration-500 group-hover:opacity-100"
            />

            <div className="relative flex items-start justify-between gap-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/45 transition duration-300 group-hover:text-white/65">
                Your path to mastery
              </p>
              <Share2
                className="h-[18px] w-[18px] shrink-0 text-white/35 transition duration-300 group-hover:text-accent"
                strokeWidth={1.6}
                aria-hidden
              />
            </div>

            {/* What there is to explore, in the space under the label: the
                Legends who teach the programmes, as a row of overlapping round
                photos, and a line saying how many programmes and Legends there
                are. Decoration inside one link: the whole card goes to the
                programmes. */}
            {legends.length ? (
              /* The space under the label, filled with who is behind the
                 programmes: a small pill saying how many, then the Legends
                 themselves as portrait tiles with their names. */
              <div className="relative mt-6 sm:mt-7">
                <p className="inline-flex max-w-full items-center gap-2 rounded-2xl bg-white/[0.04] px-3.5 py-1.5 text-[clamp(11.5px,3.2vw,13px)] leading-snug ring-1 ring-white/[0.08] sm:rounded-full">
                  <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                  <span className="min-w-0">
                    <span className="font-semibold text-white">
                      Taught by {legends.length} {legends.length === 1 ? "Legend" : "Legends"}
                    </span>
                    <span className="text-white/50">
                      {" "}· {programs.length} {programs.length === 1 ? "programme" : "programmes"} to choose from
                    </span>
                  </span>
                </p>
                {/* The Legends side by side, each a small round photo with the
                    name under it. */}
                <ul className="mt-5 grid max-w-[600px] grid-cols-5 gap-2 sm:gap-4">
                  {legends.slice(0, 5).map((legend) => (
                    <li key={legend.name} title={legend.name} className="flex min-w-0 flex-col items-center text-center">
                      <div className="relative h-[clamp(44px,12vw,64px)] w-[clamp(44px,12vw,64px)] overflow-hidden rounded-full bg-ink-850 ring-2 ring-white/10 transition duration-500 group-hover:ring-accent/40">
                        {legend.image ? (
                          <Image
                            src={legend.image}
                            alt=""
                            fill
                            sizes="64px"
                            className="object-cover object-top transition duration-700 group-hover:scale-[1.05]"
                          />
                        ) : (
                          <span className="flex h-full w-full items-center justify-center bg-gradient-to-br from-accent-deep/60 to-black text-[14px] font-semibold text-white/80">
                            {legend.name.replace(/^dr\.?\s*/i, "").charAt(0)}
                          </span>
                        )}
                      </div>
                      {/* Names from sm up; a phone column is too narrow for one,
                          and the name is on the photo's title there. */}
                      <p className="mt-2 hidden w-full truncate text-[11.5px] font-medium leading-tight text-white/65 sm:block">
                        {legend.name}
                      </p>
                    </li>
                  ))}
                </ul>
                {legends.length > 5 ? (
                  <p className="mt-2 text-[12px] text-accent-soft">+{legends.length - 5} more Legends</p>
                ) : null}
              </div>
            ) : null}

            <div className="relative mt-auto pt-8">
              <h3 className="font-sans font-extrabold tracking-[-0.015em] text-[clamp(1.5rem,2.6vw,2.25rem)] leading-[1.25] text-white">
                Explore Programmes
              </h3>
              <p className="mt-4 max-w-md text-sm leading-relaxed text-white/55">
                Find the programme that belongs in your next chapter.
              </p>
              <span className="mt-7 inline-flex items-center gap-2 text-sm font-semibold text-accent">
                Explore pathways
                <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" aria-hidden />
              </span>
            </div>
          </Link>

          <PathwaysPanel match={match} record={record} candidates={candidates} outlookEvent={outlookEvent} />
        </div>

        <div id="applications" className="dash-section mt-10 sm:mt-16 lg:mt-20">
          <h3 className="font-sans font-extrabold tracking-[-0.015em] text-lg text-white sm:text-xl">Your applications</h3>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-white/45">
            Everything you have started or submitted, where it has got to, and what you have been
            charged.
          </p>
          <div className="mt-5 sm:mt-8">
            {/* Always here, so it survives the refresh that follows confirming. */}
            <PaymentReturnNotice value={paymentReturn} />
            <ApplicationList rows={rows} />
          </div>

          <p className="mt-10 text-xs leading-relaxed text-white/40">
            Something look wrong? Reply to any email from us and a real person will pick it up.
          </p>
        </div>
      </section>
      {/* Phones: the same bottom bar as the homepage, so Your Space moves like
          the rest of the site in the hand. */}
      <MobileTabBar />
    </>
  );
}

function durationLabel(months?: number, weeks?: number): string | undefined {
  if (months && months > 0) return `${months} ${months === 1 ? "month" : "months"}`;
  if (weeks && weeks > 0) return `${weeks} ${weeks === 1 ? "week" : "weeks"}`;
  return undefined;
}
