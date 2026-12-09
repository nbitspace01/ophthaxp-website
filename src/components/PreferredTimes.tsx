"use client";

import { useMemo, useState } from "react";
import { CalendarClock, Check, ChevronRight, Clock, Pencil } from "lucide-react";
import { BottomSheet } from "./BottomSheet";
import { WheelColumn, WheelGroup } from "./WheelPicker";

/**
 * No Dialogue time is open: instead of ending the journey there, ask for three
 * times that suit the applicant, and send them to the team to confirm.
 *
 * Kept on the application (`preferred_slots`) as plain readable lines, so the
 * admin screens show them as written, each with its machine-readable time in
 * brackets so the form can be opened again and changed:
 *
 *   1. Mon, 15 Dec 2026 · 10:00 AM [2026-12-15T10:00]
 *
 * (Older entries end "… AM IST [...]"; only the bracket is ever read back.)
 *
 * The same rules as a booked call: inside 9:00 AM – 7:00 PM (the last start is
 * 6:30 PM, so a 30-minute call ends by 7:00), at least 24 hours from now, and
 * three different times. Times are India time (IST), the zone the Legends'
 * hours are kept in.
 */

const COUNT = 3;
const IST_OFFSET_MIN = 330;
const MIN_NOTICE_MS = 24 * 60 * 60 * 1000;


interface Choice {
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
}

/** The instant a wall time in IST names. */
function istInstant({ date, time }: Choice): number {
  const [y, mo, d] = date.split("-").map(Number);
  const [h, mi] = time.split(":").map(Number);
  return Date.UTC(y, mo - 1, d, h, mi) - IST_OFFSET_MIN * 60_000;
}

/** "10:00 AM" from "10:00". */
function timeLabel(time: string): string {
  const [h, m] = time.split(":").map(Number);
  const hh = h % 12 === 0 ? 12 : h % 12;
  return `${hh}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

/** "Mon, 15 Dec 2026 · 10:00 AM" (India time; the site serves India only, so no zone mark). */
export function choiceLabel(c: Choice): string {
  const [y, mo, d] = c.date.split("-").map(Number);
  const day = new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, mo - 1, d)));
  return `${day} · ${timeLabel(c.time)}`;
}

export function formatPreferred(choices: Choice[]): string {
  return choices.map((c, i) => `${i + 1}. ${choiceLabel(c)} [${c.date}T${c.time}]`).join("\n");
}

export function parsePreferred(text: string | undefined | null): Choice[] {
  if (!text) return [];
  const out: Choice[] = [];
  for (const m of text.matchAll(/\[(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})\]/g)) {
    out.push({ date: m[1], time: m[2] });
  }
  return out.slice(0, COUNT);
}

/** Today's date in IST, plus `days`, as YYYY-MM-DD. */
function istDate(days: number): string {
  const d = new Date(Date.now() + IST_OFFSET_MIN * 60_000 + days * 86_400_000);
  return d.toISOString().slice(0, 10);
}

// ─── what the phone wheels offer ──────────────────────────────────────────────
/** Start hours: 9 AM … 6 PM (a call starting 6:30 PM still ends by 7:00). */
const HOURS = [9, 10, 11, 12, 13, 14, 15, 16, 17, 18];
const hourLabel = (h: number) => `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? "AM" : "PM"}`;
const MINUTES = [0, 30];
/** Days on the wheel: tomorrow and the 60 after it (IST), before the 24-hour filter. */
const DAY_SPAN = 61;

/** "Tomorrow", or "Wed 10 Dec". */
function dayLabel(key: string): string {
  if (key === istDate(1)) return "Tomorrow";
  const [y, m, d] = key.split("-").map(Number);
  return new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" })
    .format(new Date(Date.UTC(y, m - 1, d)))
    .replace(",", "");
}

const hhmm = (h: number, m: number) => `${String(h).padStart(2, "0")}:${m === 30 ? "30" : "00"}`;

/**
 * What the wheels may offer, given the earliest allowed moment (24 hours from
 * when the popup opened): only days, hours and minutes at or after it. So a
 * time that is too soon is never on the wheel, and never needs a message.
 */
function allowed(earliest: number) {
  const mins = (date: string, h: number) => MINUTES.filter((m) => istInstant({ date, time: hhmm(h, m) }) >= earliest);
  const hours = (date: string) => HOURS.filter((h) => mins(date, h).length > 0);
  const days = Array.from({ length: DAY_SPAN }, (_, i) => istDate(i + 1)).filter((d) => hours(d).length > 0);
  return { days, hours, mins };
}

interface WheelPick {
  date: string;
  hour: number;
  min: number;
}

/** The pick moved to the nearest allowed day, hour and minute. */
function settle(p: WheelPick, a: ReturnType<typeof allowed>): WheelPick {
  const date = a.days.includes(p.date) ? p.date : a.days[0];
  const hs = a.hours(date);
  const hour = hs.includes(p.hour) ? p.hour : (hs.find((h) => h >= p.hour) ?? hs[hs.length - 1]);
  const ms = a.mins(date, hour);
  const min = ms.includes(p.min) ? p.min : ms[0];
  return { date, hour, min };
}

/** "Tue 16 Dec · 10:00 AM", for an option's row. */
function shortLabel(c: Choice): string {
  const [y, m, d] = c.date.split("-").map(Number);
  const day = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" })
    .format(new Date(Date.UTC(y, m - 1, d)))
    .replace(",", "");
  return `${day} · ${timeLabel(c.time)}`;
}

export function PreferredTimes({
  legendName,
  saved,
  onSave,
}: {
  legendName: string;
  /** What is on the application already (`preferred_slots`). */
  saved?: string | null;
  /** Writes the text to the application. Resolves false when it could not. */
  onSave: (text: string) => Promise<boolean>;
}) {
  const initial = useMemo(() => parsePreferred(saved), [saved]);
  const [sent, setSent] = useState<Choice[]>(initial);
  const [editing, setEditing] = useState(initial.length < COUNT);
  const [choices, setChoices] = useState<Choice[]>(() =>
    Array.from({ length: COUNT }, (_, i) => initial[i] ?? { date: "", time: "" }),
  );
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);


  const set = (i: number, patch: Partial<Choice>) =>
    setChoices((list) => list.map((c, j) => (j === i ? { ...c, ...patch } : c)));

  // ─── the phone wheels ─────────────────────────────────────────────────────
  const [wheelFor, setWheelFor] = useState<number | null>(null);
  /** 24 hours from when the popup opened: nothing earlier is offered. */
  const [earliest, setEarliest] = useState(() => Date.now() + MIN_NOTICE_MS);
  const range = useMemo(() => allowed(earliest), [earliest]);
  const [pick, setPick] = useState<WheelPick>({ date: istDate(1), hour: 10, min: 0 });

  /** Opens the wheels on option `i`, at its current choice (or tomorrow, 10:00 AM), moved to the nearest allowed time. */
  const openWheel = (i: number) => {
    const c = choices[i];
    const [h, m] = c.time ? c.time.split(":").map(Number) : [10, 0];
    const now = Date.now() + MIN_NOTICE_MS;
    setEarliest(now);
    setPick(settle({ date: c.date || istDate(1), hour: h, min: m }, allowed(now)));
    setError(null);
    setWheelFor(i);
  };

  const setFromWheel = () => {
    if (wheelFor === null) return;
    set(wheelFor, { date: pick.date, time: hhmm(pick.hour, pick.min) });
    setWheelFor(null);
  };

  const wheelHours = range.hours(pick.date);
  const wheelMins = range.mins(pick.date, pick.hour);

  const submit = async () => {
    const missing = choices.findIndex((c) => !c.date || !c.time);
    if (missing >= 0) return setError(`Please choose a day and a time for option ${missing + 1}.`);
    const now = Date.now();
    const tooSoon = choices.findIndex((c) => istInstant(c) < now + MIN_NOTICE_MS);
    if (tooSoon >= 0) return setError(`Option ${tooSoon + 1} is less than 24 hours away. Please pick a later time.`);
    const keys = choices.map((c) => `${c.date}T${c.time}`);
    if (new Set(keys).size < keys.length) return setError("Please choose three different times.");

    setBusy(true);
    setError(null);
    const ordered = [...choices].sort((a, b) => istInstant(a) - istInstant(b));
    const ok = await onSave(formatPreferred(ordered));
    setBusy(false);
    if (!ok) return setError("Your times could not be sent just now. Please try again.");
    setSent(ordered);
    setChoices(ordered);
    setEditing(false);
  };

  if (!editing && sent.length) {
    return (
      <div className="mt-5 rounded-xl bg-emerald-500/[0.07] p-4 ring-1 ring-emerald-400/25">
        <p className="flex items-center gap-2 text-sm font-semibold text-emerald-200">
          <Check className="h-4 w-4" aria-hidden /> Your preferred times are with our team
        </p>
        <p className="mt-1.5 text-[13px] leading-relaxed text-white/65">
          We&rsquo;ll confirm one of them with {legendName} and email you. You can change them until then.
        </p>
        <ol className="mt-3 grid gap-1.5">
          {sent.map((c, i) => (
            <li key={i} className="rounded-lg bg-ink-800 px-3 py-2 text-[13.5px] text-white ring-1 ring-white/10">
              <span className="mr-2 text-white/40">{i + 1}.</span>
              {choiceLabel(c).replace(/ IST$/, "")}
            </li>
          ))}
        </ol>
        <button
          type="button"
          onClick={() => setEditing(true)}
          className="mt-3 inline-flex items-center gap-1.5 text-[13px] font-medium text-white/70 transition hover:text-white"
        >
          <Pencil className="h-3.5 w-3.5" aria-hidden /> Change my times
        </button>
      </div>
    );
  }

  return (
    <div className="mt-5 rounded-xl bg-ink-800 p-4 ring-1 ring-white/10">
      <p className="flex items-center gap-2 text-sm font-semibold text-white">
        <CalendarClock className="h-4 w-4 text-accent-soft" aria-hidden />
        Choose three times that suit you
      </p>
      <p className="mt-1.5 text-[13px] leading-relaxed text-white/65">
        We&rsquo;ll confirm one of them with {legendName} and email you. Between 9:00 AM and
        7:00 PM, at least 24 hours from now.
      </p>

      {/* Each option is one row; tapping it opens the wheels (a bottom panel on
          phones, a box in the middle of the screen from sm up). */}
      {/* `minmax(0,1fr)` + `min-w-0`: a grid row otherwise refuses to shrink
          below its text's full width, and on a 320px phone the rows ran out
          past the card's edge. Now they fit; a long label is cut with "…". */}
      <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-2.5">
        {choices.map((c, i) => {
          const done = Boolean(c.date && c.time);
          return (
            <button
              key={i}
              type="button"
              onClick={() => openWheel(i)}
              aria-haspopup="dialog"
              className={`flex w-full min-w-0 items-center gap-2.5 rounded-xl px-3 py-3 text-left ring-1 transition active:scale-[0.99] ${
                done ? "bg-accent/10 ring-accent/45" : "bg-ink-900 ring-white/10"
              }`}
            >
              <span
                className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-[12px] font-bold min-[360px]:h-8 min-[360px]:w-8 ${
                  done ? "bg-accent text-white" : "bg-white/10 text-white/70"
                }`}
              >
                {done ? <Check className="h-4 w-4" aria-hidden /> : i + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[10.5px] font-semibold uppercase tracking-[0.12em] text-white/45">
                  Option {i + 1} <span className="text-accent">*</span>
                </span>
                <span className={`mt-0.5 block truncate text-[clamp(12.5px,4vw,14px)] font-semibold ${done ? "text-white" : "text-accent-soft"}`}>
                  {done ? shortLabel(c) : "Choose day & time"}
                </span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-white/40 max-[339px]:hidden" aria-hidden />
            </button>
          );
        })}
      </div>

      {wheelFor !== null ? (
        <BottomSheet
          title={`Option ${wheelFor + 1}`}
          subtitle="Choose a day and time"
          steady={false}
          centered
          onClose={() => setWheelFor(null)}
        >
          <div className="px-1 pb-1">
            {/* Which of the three options this is: the open one is the long dot. */}
            <div className="flex items-center justify-center gap-1.5" aria-hidden>
              {choices.map((c, i) => (
                <span
                  key={i}
                  className={`h-1.5 rounded-full transition-all duration-300 ${
                    i === wheelFor ? "w-6 bg-accent" : c.date && c.time ? "w-1.5 bg-accent/50" : "w-1.5 bg-white/20"
                  }`}
                />
              ))}
            </div>

            {/* What is being chosen, read as it is turned. */}
            {(() => {
              const [dayPart, timePart] = choiceLabel({ date: pick.date, time: hhmm(pick.hour, pick.min) }).split(" · ");
              return (
                <div
                  aria-live="polite"
                  className="mt-2.5 flex items-center gap-2.5 rounded-xl bg-gradient-to-br from-accent/25 via-accent/[0.08] to-transparent p-2.5 ring-1 ring-accent/35 sm:mt-3 sm:gap-3 sm:rounded-2xl sm:p-4"
                >
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-accent/90 text-white shadow-[0_8px_20px_-8px_rgba(183,90,68,0.9)] sm:h-11 sm:w-11 sm:rounded-xl">
                    <CalendarClock className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-bold leading-tight text-white sm:text-[18px]">
                      {dayPart.replace(/ \d{4}$/, "")}
                      <span className="font-semibold text-accent-soft"> · {timePart}</span>
                    </span>
                    <span className="mt-0.5 block truncate text-[12px] text-white/60 sm:text-[13px]">
                      30 min with {legendName || "your Legend"}
                    </span>
                  </span>
                </div>
              );
            })()}

            {/* Column headings over the wheels. */}
            <div
              className="mt-3 grid gap-1 px-1 text-center text-[10px] font-semibold uppercase tracking-[0.14em] text-white/40 sm:mt-4 sm:text-[10.5px]"
              style={{ gridTemplateColumns: "1.6fr 1fr 0.8fr" }}
              aria-hidden
            >
              <span>Day</span>
              <span>Hour</span>
              <span>Min</span>
            </div>
            <div className="relative mt-1 rounded-xl bg-black/30 px-1.5 py-0.5 ring-1 ring-white/[0.06] sm:rounded-2xl sm:py-1">
              {/* An accent edge on the chosen row, over the shared band. */}
              <span
                aria-hidden
                className="pointer-events-none absolute left-1.5 top-1/2 z-10 h-6 w-[3px] -translate-y-1/2 rounded-full bg-accent"
              />
            <WheelGroup columns="1.6fr 1fr 0.8fr">
              <WheelColumn
                rows={3}
                label="Day"
                items={range.days.map(dayLabel)}
                index={Math.max(0, range.days.indexOf(pick.date))}
                onChange={(i) => setPick((p) => settle({ ...p, date: range.days[i] }, range))}
              />
              {/* Keyed by what they depend on: a new day (or hour) can offer a
                  different list, so the wheel starts afresh on it. */}
              <WheelColumn
                key={`h-${pick.date}`}
                rows={3}
                label="Hour"
                items={wheelHours.map(hourLabel)}
                index={Math.max(0, wheelHours.indexOf(pick.hour))}
                onChange={(i) => setPick((p) => settle({ ...p, hour: wheelHours[i] }, range))}
              />
              <WheelColumn
                key={`m-${pick.date}-${pick.hour}`}
                rows={3}
                label="Minutes"
                items={wheelMins.map((m) => (m === 30 ? "30" : "00"))}
                index={Math.max(0, wheelMins.indexOf(pick.min))}
                onChange={(i) => setPick((p) => settle({ ...p, min: wheelMins[i] }, range))}
              />
            </WheelGroup>
            </div>
            <p className="mt-2.5 flex items-center justify-center gap-1.5 text-center text-[11.5px] text-white/45 sm:mt-3 sm:text-[12px]">
              <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden />
              9:00 AM – 7:00 PM · at least 24 hours from now
            </p>
            <button
              type="button"
              onClick={setFromWheel}
              className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-full bg-accent px-5 py-3 text-[14.5px] font-semibold sm:mt-4 sm:py-3.5 sm:text-[15px] text-white shadow-[0_12px_30px_-12px_rgba(183,90,68,0.9)] transition hover:bg-accent-deep active:scale-[0.99]"
            >
              <Check className="h-4 w-4" aria-hidden />
              Set option {wheelFor + 1}
            </button>
          </div>
        </BottomSheet>
      ) : null}

      {error ? (
        <p role="alert" className="mt-3 rounded-lg bg-red-500/10 px-3 py-2 text-[13px] text-red-300 ring-1 ring-red-500/30">
          {error}
        </p>
      ) : null}

      <div className="mt-4 flex items-center gap-3">
        {sent.length ? (
          <button
            type="button"
            onClick={() => {
              setChoices(Array.from({ length: COUNT }, (_, i) => sent[i] ?? { date: "", time: "" }));
              setError(null);
              setEditing(false);
            }}
            className="px-1 py-2 text-[13px] font-medium text-white/55 transition hover:text-white"
          >
            Cancel
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => void submit()}
          disabled={busy}
          className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-accent px-5 py-3 text-[14.5px] font-semibold text-white transition hover:bg-accent-deep disabled:opacity-60"
        >
          {busy ? (
            <>
              <span aria-hidden className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
              Sending…
            </>
          ) : sent.length ? (
            "Update my times"
          ) : (
            "Send my preferred times"
          )}
        </button>
      </div>
    </div>
  );
}
