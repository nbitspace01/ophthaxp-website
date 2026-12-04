"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { readActivity, type ActivityEvent } from "@/lib/activity";
import { matchesFromActivity, type MatchCandidate } from "@/lib/activityMatch";
import { ArrowRight } from "lucide-react";
import { PointerGlow } from "./PointerGlow";

/**
 * "Map what comes next" — the small card beside Explore Programmes.
 *
 * Two views of the same question, behind one toggle:
 *
 *   **Discovery** — the programme we would point this doctor at next.
 *   **Record**    — what they have actually applied for, and where it stands.
 *
 * They are a toggle rather than two cards because they answer the same question
 * from opposite ends, and because a doctor mid-application wants the record
 * while a doctor between programmes wants the suggestion; whichever they are,
 * the other one is clutter.
 */

export interface PathwayMatch {
  name: string;
  slug: string;
  /** The programme's own promise — its headline, tagline or description. */
  blurb: string;
  /** Who leads it. Absent where the course row has no linked doctor. */
  mentor?: string;
  /** "12 weeks", "6 months" — whichever the row actually states. */
  duration?: string;
  /** The programme's own highlights, used as the chips on the matched pane. */
  tags?: string[];
  /** Why this programme was matched, from the doctor's activity (lib/yourMatch.ts). */
  reason?: string;
}

export interface PathwayRecord {
  total: number;
  submitted: number;
  /** The most recent application's status headline, as the account page phrases it. */
  latestTitle: string | null;
  latestBody: string | null;
}

type View = "discovery" | "record";

/** A programme Your Match may pick: what to score it on and what to show. */
export type YourMatchCandidate = MatchCandidate & Pick<PathwayMatch, "blurb" | "mentor">;

export function PathwaysPanel({
  match: serverMatch,
  record,
  candidates = [],
  outlookEvent,
}: {
  match: PathwayMatch | null;
  record: PathwayRecord;
  /** The programmes not applied for, for Your Match to score. */
  candidates?: YourMatchCandidate[];
  /** The outlook saved on the account, counted with this browser's activity. */
  outlookEvent?: ActivityEvent;
}) {
  /* Your Match from what the doctor has done (lib/activityMatch.ts): pages
     viewed, Legends opened, filters, films, outlooks. Worked out in the browser,
     where the activity is kept; until then — or with nothing to go on — the
     match the page sent is shown. */
  /** The top three, best first; null until the browser's activity is read. */
  const [matches, setMatches] = useState<PathwayMatch[] | null>(null);
  useEffect(() => {
    const events = readActivity();
    if (outlookEvent) events.push(outlookEvent);
    const found = matchesFromActivity(candidates, events, 3);
    setMatches(
      found.flatMap((m) => {
        const c = candidates.find((x) => x.slug === m.slug);
        return c ? [{ name: c.name, slug: c.slug, blurb: c.blurb, mentor: c.mentor, reason: m.reason }] : [];
      }),
    );
    // Once, on arrival: the activity is read as it stands when the page opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Somebody with an application open is far more likely to have come here to
  // check it, so that is what opens.
  const [view, setView] = useState<View>(record.total > 0 ? "record" : "discovery");

  return (
    /* The cursor light and the warmed outline, as on the cards beside it — but
       no lift. This panel is not one link: it holds tabs and a link of its own,
       and a card that rises under the pointer promises that clicking anywhere
       on it does something. */
    <section className="group relative flex flex-col overflow-hidden rounded-[22px] bg-ink-900/70 p-6 ring-1 ring-white/[0.08] transition duration-300 hover:ring-accent/25 sm:p-8">
      <PointerGlow />

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/45">
            Pathways
          </p>
          <p className="mt-1.5 text-sm text-white/45">Map what comes next</p>
        </div>

        <div
          role="tablist"
          aria-label="What to show"
          className="flex shrink-0 rounded-full bg-black/50 p-1 ring-1 ring-white/10"
        >
          {(["discovery", "record"] as View[]).map((key) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={view === key}
              onClick={() => setView(key)}
              className={`whitespace-nowrap rounded-full px-4 py-1.5 text-sm transition ${
                view === key
                  ? "bg-white/[0.09] text-white"
                  : "text-white/45 hover:text-white/70"
              }`}
            >
              {key === "discovery" ? "Your Match" : "Record"}
            </button>
          ))}
        </div>
      </div>

      <hr className="mt-6 border-white/[0.07]" />

      <div className="mt-8 flex flex-1 flex-col">
        {view === "discovery" ? (
          <Discovery matches={matches} programmesAvailable={Boolean(serverMatch) || candidates.length > 0} />
        ) : (
          <Record record={record} />
        )}
      </div>
    </section>
  );
}

/**
 * Your Match: up to three programmes suggested from what the doctor has done,
 * best first, each saying why. With nothing done yet it says so, and points to
 * the two things that create a match — rather than suggesting a programme for
 * no reason.
 */
function Discovery({
  matches,
  programmesAvailable,
}: {
  matches: PathwayMatch[] | null;
  programmesAvailable: boolean;
}) {
  const eyebrow = (
    <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/45">Suggested for you</p>
  );

  if (!programmesAvailable) {
    return (
      <>
        {eyebrow}
        <p className="mt-4 text-sm leading-relaxed text-white/55">
          The programme list is not loading just now. Everything on offer is one card over.
        </p>
        <Cta href="#explore-programmes" label="Browse programmes" />
      </>
    );
  }

  // Reading this browser's activity: a moment, so nothing flashes in and out.
  if (matches === null) {
    return (
      <>
        {eyebrow}
        <div className="mt-4 grid gap-2.5" aria-hidden>
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-[58px] animate-pulse rounded-xl bg-white/[0.04]" />
          ))}
        </div>
      </>
    );
  }

  if (matches.length === 0) {
    return (
      <>
        {eyebrow}
        <div className="mt-4 rounded-xl bg-white/[0.03] px-4 py-5 ring-1 ring-white/[0.07]">
          <p className="text-[15px] font-semibold text-white">No match yet</p>
          <p className="mt-1.5 text-[13px] leading-relaxed text-white/55">
            Explore the programmes or run Visualise your future — your matches will appear here,
            based on what you look at.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link
              href="#explore-programmes"
              className="rounded-full bg-accent px-4 py-2 text-[13px] font-semibold text-white transition hover:bg-accent-deep"
            >
              Explore programmes
            </Link>
            <Link
              href="/account/horizon"
              className="rounded-full bg-white/[0.06] px-4 py-2 text-[13px] font-semibold text-white/85 ring-1 ring-white/10 transition hover:bg-white/[0.1]"
            >
              Visualise your future
            </Link>
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      {eyebrow}
      <ol className="mt-4 grid gap-2.5">
        {matches.map((m, i) => (
          <li key={m.slug}>
            <Link
              href={`/programmes/${m.slug}`}
              className={`group/match flex items-start gap-3 rounded-xl px-3.5 py-3 ring-1 transition ${
                i === 0
                  ? "bg-accent/10 ring-accent/25 hover:bg-accent/15"
                  : "bg-white/[0.03] ring-white/[0.07] hover:bg-white/[0.06]"
              }`}
            >
              <span
                className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full text-[11.5px] font-bold tabular-nums ${
                  i === 0 ? "bg-accent text-white" : "bg-white/10 text-white/75"
                }`}
              >
                {i + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[14.5px] font-semibold leading-snug text-white">{m.name}</span>
                {m.reason ? (
                  <span className="mt-1 block text-[12.5px] leading-relaxed text-white/60">{m.reason}</span>
                ) : null}
                {m.mentor ? <span className="mt-0.5 block text-[12px] text-white/40">with {m.mentor}</span> : null}
              </span>
              <ArrowRight
                className="mt-1 h-4 w-4 shrink-0 text-accent transition group-hover/match:translate-x-0.5"
                aria-hidden
              />
            </Link>
          </li>
        ))}
      </ol>
    </>
  );
}

function Record({ record }: { record: PathwayRecord }) {
  if (record.total === 0) {
    return (
      <>
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/45">
          Your record
        </p>
        <p className="mt-4 text-sm leading-relaxed text-white/55">
          Nothing applied for yet. The moment you start an application it is kept here, half
          finished and all.
        </p>
        <Cta href="#explore-programmes" label="Find a programme" />
      </>
    );
  }

  return (
    <>
      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/45">
        Your record
      </p>
      <p className="mt-3 font-sans text-xl font-bold leading-tight text-white">
        {record.total} {record.total === 1 ? "application" : "applications"}
        {record.submitted > 0 ? (
          <span className="text-white/35"> · {record.submitted} submitted</span>
        ) : null}
      </p>
      {record.latestTitle ? (
        <div className="mt-4">
          <p className="text-sm font-semibold text-white">{record.latestTitle}</p>
          {record.latestBody ? (
            <p className="mt-1 text-sm leading-relaxed text-white/55">{record.latestBody}</p>
          ) : null}
        </div>
      ) : null}
      <Cta href="#applications" label="See your applications" />
    </>
  );
}

/**
 * The one link out of this card, always pinned to the bottom of it.
 *
 * `#explore-programmes` is the Explore Programmes card sitting beside this one
 * — the single sanctioned way from the dashboard onto the programmes site. A
 * CTA here that went to `/programmes` itself would be a second front door.
 */
function Cta({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="group mt-auto inline-flex items-center gap-2 pt-8 text-sm font-semibold text-accent transition hover:text-accent-soft"
    >
      {label}
      <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" aria-hidden />
    </Link>
  );
}
