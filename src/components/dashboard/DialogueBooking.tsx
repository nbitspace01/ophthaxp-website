"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { CheckCircle2, Lock, X } from "lucide-react";
import { useSheetDrag } from "../useSheetDrag";
import { waitForBookingConfirmation } from "@/lib/confirmBooking";
import { SlotChoiceHint } from "@/components/SlotChoiceHint";

/**
 * "Book your Dialogue slot" and "Confirm and pay", done inside Your Space.
 *
 * The application card used to send the applicant off to the apply page for
 * these two steps. This popup does them over Your Space instead: pick a time
 * from the Legend's availability, then pay. Paying still happens on the
 * provider's own secure page (a hosted checkout is the provider's to run), but
 * the provider now sends them back to Your Space, where the card updates.
 *
 * Nothing about booking is decided here. Every step is the same server route
 * the apply page uses — slots, hold, move, checkout, confirm — so the rules
 * (calendar check, hold, Caseroom first, never charging twice) are the
 * server's and stay in one place.
 */

interface Slot {
  start: string;
  end: string;
  label: string;
  timeZone: string;
  durationMinutes: number;
}

interface Held {
  id: number;
  /** 'pending_payment' while only held; 'confirmed' once paid. */
  status?: string;
  startsAt: string;
  label: string;
  timeZone: string;
  legendName?: string;
}

type View = "loading" | "slots" | "pay" | "confirming" | "done";

export interface DialogueBookingProps {
  applicationId: number;
  courseSlug: string;
  courseName: string;
  mentorName?: string;
  /** The Dialogue fee in rupees, as the apply page shows it. */
  feeInr?: string;
  /** The card's button words: "Book your Dialogue slot" / "Confirm and pay". */
  label: string;
  /** Where the card used to send them; offered when something needs the full page. */
  fallbackHref: string;
}

export function DialogueBookingButton(props: DialogueBookingProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-5 inline-flex h-9 items-center self-start whitespace-nowrap rounded-full bg-accent px-4 text-[13px] font-semibold text-white transition hover:bg-accent-deep sm:mt-6 sm:h-auto sm:px-6 sm:py-3 sm:text-[15px]"
      >
        {props.label} →
      </button>
      {open ? <DialogueBookingDialog {...props} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function DialogueBookingDialog({
  applicationId,
  courseSlug,
  courseName,
  mentorName,
  feeInr,
  fallbackHref,
  onClose,
}: DialogueBookingProps & { onClose: () => void }) {
  const router = useRouter();
  const legend = mentorName || "your Legend";

  const [view, setView] = useState<View>("loading");
  const [held, setHeld] = useState<Held | null>(null);
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [slot, setSlot] = useState<Slot | null>(null);
  const [slotsNotice, setSlotsNotice] = useState<string | null>(null);
  const [slotsError, setSlotsError] = useState<string | null>(null);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Set when the server says Caseroom comes first: that needs the full page. */
  const [needsFullPage, setNeedsFullPage] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [stalled, setStalled] = useState(false);
  const [doneLabel, setDoneLabel] = useState<string | null>(null);
  const [paymentRef, setPaymentRef] = useState<string | null>(null);

  const dialogRef = useRef<HTMLDivElement>(null);
  const working = busy || view === "confirming";

  // Closing re-reads Your Space, so the card shows whatever changed.
  const close = useCallback(() => {
    if (working) return;
    onClose();
    router.refresh();
  }, [working, onClose, router]);

  /* Phones: swipe up to the full screen, down back to its height, and down
     again to close — as the X does, so not while a booking is going through. */
  const expanded = useSheetDrag(dialogRef, { onClose: working ? undefined : close });

  // Esc closes; the page behind does not scroll while this is open. Set up
  // once: the latest `close` is read through a ref.
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeRef.current();
    };
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialogRef.current?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, []);

  const loadSlots = useCallback(async () => {
    setLoadingSlots(true);
    setSlotsError(null);
    try {
      const res = await fetch(`/api/booking/slots?course=${encodeURIComponent(courseSlug)}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setSlotsError(data?.error || "Times could not be loaded just now.");
        setSlots([]);
        return;
      }
      setSlots(data.slots ?? []);
      setSlotsNotice(data.notice ?? null);
    } catch {
      setSlotsError("Times could not be loaded just now. Please try again.");
      setSlots([]);
    } finally {
      setLoadingSlots(false);
    }
  }, [courseSlug]);

  // Where they are: a time already held goes straight to paying for it.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/booking/appointments?applicationId=${applicationId}`);
        const data = await res.json().catch(() => ({}));
        if (cancelled) return;
        const appointment: Held | null = res.ok ? data?.appointment ?? null : null;
        if (appointment?.status === "confirmed") {
          setDoneLabel(appointment.label);
          setView("done");
          return;
        }
        setHeld(appointment);
        setView(appointment ? "pay" : "slots");
      } catch {
        if (!cancelled) setView("slots");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [applicationId]);

  useEffect(() => {
    if (view === "slots" && slots === null && !loadingSlots) void loadSlots();
  }, [view, slots, loadingSlots, loadSlots]);

  /** Hold the chosen time (or move the held call to it). */
  const takeSlot = async () => {
    if (!slot) return setError(held ? "Pick the time you'd like instead." : "Pick a time to continue.");
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = held
        ? await fetch("/api/booking/reschedule", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ applicationId, start: slot.start, end: slot.end }),
          })
        : await fetch("/api/booking/appointments", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              applicationId,
              course: courseSlug,
              legendName: mentorName,
              start: slot.start,
              end: slot.end,
              timeZone: slot.timeZone,
            }),
          });
      const data = await res.json().catch(() => ({}));

      // Caseroom has to be done first; that lives on the full application page.
      if (res.status === 409 && data?.step === 2) {
        setError(data.error);
        setNeedsFullPage(true);
        return;
      }
      // Taken while they were deciding: a fresh list is the useful answer.
      if (res.status === 409) {
        setError(data?.error || "That time has just been taken. Here are the times still open.");
        if (data?.appointment) setHeld(data.appointment);
        setSlot(null);
        setSlots(null);
        return;
      }
      if (!res.ok) {
        setError(data?.error || "The booking could not be made. Please try again.");
        return;
      }

      setHeld(data.appointment ?? held);
      setSlot(null);
      setSlots(null);
      if (held) setNotice("Your call has been moved. The new time is held for you.");
      setView("pay");
    } catch {
      setError("The booking could not be made. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const confirmPaid = useCallback(async () => {
    setView("confirming");
    setStalled(false);
    setError(null);
    const result = await waitForBookingConfirmation(applicationId);
    if (result.status === "confirmed") {
      setDoneLabel(result.label ?? held?.label ?? null);
      if (result.paymentRef) setPaymentRef(result.paymentRef);
      setView("done");
      return;
    }
    setView("pay");
    if (result.status === "stalled") setStalled(true);
    else setError(result.error);
  }, [applicationId, held]);

  /**
   * Off to the provider's secure page, coming back to Your Space.
   *
   * `busy` is cleared only on the ways that stay here: on the way out the
   * button must stay locked, or a second click would open a second checkout.
   */
  const pay = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/payments/checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ applicationId, courseSlug, returnTo: "account" }),
      });
      const data = await res.json().catch(() => ({}));

      // The hold lapsed while they sat here. Back to the times.
      if (res.status === 409 && !data?.alreadyPaid) {
        setBusy(false);
        setError(data?.error || "That time is no longer available. Please pick another.");
        setHeld(null);
        setSlots(null);
        setView("slots");
        return;
      }
      // Paid already (a stale tab): confirm what they own, never charge twice.
      if (data?.alreadyPaid) {
        setBusy(false);
        void confirmPaid();
        return;
      }
      if (!res.ok || !data?.url) {
        setBusy(false);
        setError(data?.error || "We could not open the payment page. Please try again.");
        return;
      }
      // Leaving the site for the provider's page; it sends them back to Your Space.
      window.location.href = data.url;
    } catch {
      setBusy(false);
      setError("We could not open the payment page. Please try again.");
    }
  };

  const sameInstant = (a: string, b: string) => Date.parse(a) === Date.parse(b);
  const heldRow =
    held && !(slots ?? []).some((s) => sameInstant(s.start, held.startsAt)) ? held : null;
  const rows = [
    ...(slots ?? []).map((s) => ({ key: s.start, start: s.start, label: s.label, sub: `${s.durationMinutes} minutes`, slot: s as Slot | null })),
    ...(heldRow ? [{ key: `held-${heldRow.id}`, start: heldRow.startsAt, label: heldRow.label, sub: "", slot: null as Slot | null }] : []),
  ].sort((a, b) => Date.parse(a.start) - Date.parse(b.start));

  if (typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center sm:p-6" onClick={close}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="dialogue-booking-title"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className={`relative flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden ${expanded ? "rounded-none" : "rounded-t-[22px]"} bg-ink-900 ring-1 ring-white/[0.1] focus:outline-none sm:rounded-[22px]`}
      >
        <div className="flex items-start justify-between gap-4 border-b border-white/10 px-6 pb-4 pt-6 sm:px-8">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-accent-soft">Dialogue</p>
            <h2 id="dialogue-booking-title" className="mt-1 truncate font-sans text-[20px] font-bold leading-[1.25] text-white">
              {courseName}
            </h2>
            <p className="mt-0.5 text-sm text-white/55">with {legend}</p>
          </div>
          <button
            type="button"
            onClick={close}
            disabled={working}
            aria-label="Close"
            className="shrink-0 rounded-full p-2 text-white/60 transition hover:bg-white/5 hover:text-white disabled:opacity-40"
          >
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pb-6 pt-5 sm:px-8">
          {error ? (
            <p role="alert" className="mb-4 rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-300 ring-1 ring-red-500/30">
              {error}
              {needsFullPage ? (
                <>
                  {" "}
                  <a href={fallbackHref} className="font-semibold underline underline-offset-2">
                    Open your application
                  </a>
                </>
              ) : null}
            </p>
          ) : null}

          {view === "loading" ? <Spinner text="Loading your booking…" /> : null}

          {view === "slots" ? (
            <div>
              <h3 className="text-[17px] font-semibold text-white">
                {held ? "Prefer a different time?" : `Pick a time with ${legend}`}
              </h3>
              <p className="mt-1.5 text-sm text-white/60">
                {held
                  ? "Your current time stays yours until the new one is held."
                  : `These are the times ${legend} is free. Choosing one puts it in both your calendars.`}
              </p>

              {slotsError ? (
                <div className="mt-4 rounded-xl bg-amber-500/10 px-3 py-3 text-sm leading-relaxed text-amber-200 ring-1 ring-amber-500/30">
                  {slotsError}
                </div>
              ) : null}

              {loadingSlots || (slots === null && !slotsError) ? (
                <div role="status" aria-live="polite">
                  <p className="mt-4 text-sm text-white/50">Checking their calendar…</p>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2" aria-hidden>
                    {Array.from({ length: 4 }).map((_, i) => (
                      <div key={i} className="h-[62px] animate-pulse rounded-xl bg-ink-800 ring-1 ring-white/10" />
                    ))}
                  </div>
                </div>
              ) : null}

              {!loadingSlots && slots && rows.length === 0 && !slotsError ? (
                <div className="mt-4 rounded-xl bg-ink-800 px-3 py-3 text-sm leading-relaxed text-white/70 ring-1 ring-white/10">
                  No times are open in the next few weeks. Our team will be in touch to arrange one with you directly.
                </div>
              ) : null}

              {rows.length > 0 ? (
                // Scrolls on its own so the button below stays in view.
                <div
                  role="group"
                  aria-label="Available times"
                  className="-mx-1 mt-4 grid max-h-[min(40vh,360px)] gap-2 overflow-y-auto overscroll-contain px-1 py-1 sm:grid-cols-2 [scrollbar-color:rgba(255,255,255,0.25)_transparent] [scrollbar-width:thin]"
                >
                  {rows.map((row) =>
                    row.slot === null ? (
                      <div key={row.key} aria-disabled className="cursor-not-allowed rounded-xl bg-ink-800/60 px-4 py-3 text-left text-sm text-white/45 ring-1 ring-white/10">
                        <span className="block">{row.label}</span>
                        <span className="mt-0.5 flex items-center gap-1.5 text-xs text-white/40">
                          <Lock className="h-3 w-3 shrink-0" aria-hidden /> Held for you
                        </span>
                      </div>
                    ) : (
                      <button
                        key={row.key}
                        type="button"
                        onClick={() => setSlot(row.slot)}
                        className={`rounded-xl px-4 py-3 text-left text-sm ring-1 transition ${
                          slot?.start === row.start
                            ? "bg-accent/15 text-white ring-accent/50"
                            : "bg-ink-800 text-white/75 ring-white/10 hover:bg-ink-700 hover:ring-white/20"
                        }`}
                      >
                        <span className="block">{row.label}</span>
                        <span className="mt-0.5 block text-xs text-white/40">{row.sub}</span>
                      </button>
                    ),
                  )}
                </div>
              ) : null}

              {slotsNotice ? <p className="mt-3 text-xs leading-relaxed text-white/40">{slotsNotice}</p> : null}
              {rows.length > 0 ? (
                <p className="mt-3 text-xs text-white/40">Times shown in {slots?.[0]?.timeZone || held?.timeZone}.</p>
              ) : null}

              {/* The next move, said where the button is: pick, then confirm. */}
              {rows.some((r) => r.slot) ? <SlotChoiceHint label={slot?.label} /> : null}

              <div className="mt-5 flex flex-wrap items-center gap-3">
                {held ? (
                  <SecondaryButton onClick={() => { setSlot(null); setError(null); setView("pay"); }} disabled={busy}>
                    Keep my time
                  </SecondaryButton>
                ) : null}
                {rows.some((r) => r.slot) ? (
                  <PrimaryButton busy={busy} busyLabel={held ? "Moving…" : "Booking…"} onClick={takeSlot}>
                    {held ? (<>Move my call<span className="hidden sm:inline">&nbsp;to this time</span></>) : (<>Confirm<span className="hidden sm:inline">&nbsp;this</span>&nbsp;time</>)}
                  </PrimaryButton>
                ) : null}
                {slots && !loadingSlots ? (
                  <SecondaryButton onClick={() => setSlots(null)} disabled={busy}>
                    Refresh times
                  </SecondaryButton>
                ) : null}
              </div>
            </div>
          ) : null}

          {view === "pay" || view === "confirming" ? (
            <div>
              <h3 className="text-[17px] font-semibold text-white">Confirm and pay</h3>
              {notice ? (
                <p className="mt-3 rounded-xl bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300 ring-1 ring-emerald-400/30">{notice}</p>
              ) : null}
              <dl className="mt-4 grid gap-2 rounded-xl bg-ink-800 px-4 py-4 text-sm ring-1 ring-white/10">
                <Row label="Programme" value={courseName} />
                <Row label="Legend" value={mentorName || "—"} />
                <Row label="Your slot" value={held?.label || "your selected time"} />
                <Row label="Booking fee" value={feeInr ? `₹${feeInr}` : "—"} />
              </dl>

              {view === "confirming" ? (
                <Spinner text="Confirming your payment — this takes a few seconds. Please keep this open." />
              ) : stalled ? (
                <div className="mt-4 rounded-xl bg-amber-500/10 px-4 py-3 text-sm leading-relaxed text-amber-200 ring-1 ring-amber-500/30">
                  <strong className="block text-amber-100">Payment pending</strong>
                  Your payment is taking longer than usual to reach us. Nothing is lost — your time is still held
                  and your payment is recorded. Check again in a moment.
                </div>
              ) : (
                <p className="mt-3 text-xs leading-relaxed text-white/45">
                  This time is held for you. It goes into {legend}&rsquo;s calendar once the fee is paid. You&rsquo;ll
                  pay on our payment provider&rsquo;s secure page and come straight back to Your Space.
                </p>
              )}

              {view === "confirming" ? null : (
                <div className="mt-5 flex flex-wrap items-center gap-3">
                  {stalled ? (
                    <PrimaryButton busy={false} busyLabel="" onClick={() => void confirmPaid()}>
                      Check again
                    </PrimaryButton>
                  ) : (
                    <>
                      <SecondaryButton onClick={() => { setError(null); setSlots(null); setView("slots"); }} disabled={busy}>
                        Change time
                      </SecondaryButton>
                      <PrimaryButton busy={busy} busyLabel={<>Opening<span className="hidden sm:inline">&nbsp;payment</span>…</>} onClick={pay}>
                        {feeInr ? `Pay ₹${feeInr}` : "Pay"}<span className="hidden sm:inline">&nbsp;and confirm</span>
                      </PrimaryButton>
                    </>
                  )}
                </div>
              )}
            </div>
          ) : null}

          {view === "done" ? (
            <div className="py-2 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500/15 ring-1 ring-emerald-400/40">
                <CheckCircle2 className="h-7 w-7 text-emerald-400" aria-hidden />
              </div>
              <h3 className="mt-4 font-sans font-extrabold tracking-[-0.015em] text-[22px] text-white">Your Dialogue is booked</h3>
              <p className="mt-2 text-sm text-white/70">
                Your call with {legend}
                {doneLabel ? (
                  <>
                    {" "}on <span className="text-white">{doneLabel}</span>
                  </>
                ) : null}{" "}
                is confirmed. It is in your calendar and theirs.
              </p>
              {paymentRef ? <p className="mt-2 break-all font-mono text-[11px] text-white/35">Payment reference {paymentRef}</p> : null}
              <div className="mt-5 flex justify-center">
                <PrimaryButton busy={false} busyLabel="" onClick={close}>
                  Done
                </PrimaryButton>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>,
    document.body,
  );
}

function Spinner({ text }: { text: string }) {
  return (
    <div role="status" aria-live="polite" className="mt-4 flex items-start gap-3 rounded-xl bg-ink-800 px-4 py-3 text-sm leading-relaxed text-white/75 ring-1 ring-white/10">
      <span aria-hidden className="mt-0.5 h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-white/25 border-t-white/80" />
      <span>{text}</span>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="text-white/50">{label}</dt>
      <dd className="truncate text-right text-white">{value}</dd>
    </div>
  );
}

function PrimaryButton({
  busy,
  busyLabel,
  children,
  onClick,
}: {
  busy: boolean;
  busyLabel: React.ReactNode;
  children: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy}
      className="inline-flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-accent px-6 py-3 text-[15px] font-semibold text-white transition hover:bg-accent-deep disabled:cursor-not-allowed disabled:opacity-60 sm:flex-none"
    >
      {busy ? (
        <>
          <span aria-hidden className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
          <span>{busyLabel}</span>
        </>
      ) : (
        <span>{children}</span>
      )}
    </button>
  );
}

function SecondaryButton({ children, onClick, disabled }: { children: React.ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-white/15 px-5 py-3 text-sm font-medium text-white/80 transition hover:border-white/25 hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
    >
      {children}
    </button>
  );
}
