"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { waitForBookingConfirmation } from "@/lib/confirmBooking";

/**
 * Back in Your Space from the payment provider, after paying from the booking
 * popup (`/account?application=ID&payment=return|cancelled`).
 *
 * `payment=return` is only a hint that they came back: the booking is
 * confirmed on the strength of the money, by asking the server (the same check
 * the apply page makes), and the cards are re-read once it is.
 */
type State = "confirming" | "confirmed" | "stalled" | "cancelled" | "error";

interface PaymentReturn {
  applicationId: number;
  payment: "return" | "cancelled";
}

/**
 * Always rendered by the page, with `value` set only on the way back from the
 * provider. The first value is kept, so the message stands through the
 * re-read of the page that follows confirming.
 */
export function PaymentReturnNotice({ value }: { value: PaymentReturn | null }) {
  const [kept] = useState(value);
  return kept ? <Notice applicationId={kept.applicationId} payment={kept.payment} /> : null;
}

function Notice({ applicationId, payment }: PaymentReturn) {
  const router = useRouter();
  const [state, setState] = useState<State>(payment === "cancelled" ? "cancelled" : "confirming");
  const [message, setMessage] = useState<string | null>(null);
  const [label, setLabel] = useState<string | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const started = useRef(false);

  const check = useCallback(async () => {
    setState("confirming");
    setMessage(null);
    const result = await waitForBookingConfirmation(applicationId);
    if (result.status === "confirmed") {
      setLabel(result.label ?? null);
      setState("confirmed");
      router.refresh(); // the card moves on to Dialogue booked
      return;
    }
    if (result.status === "stalled") {
      setState("stalled");
      return;
    }
    setMessage(result.error);
    setState("error");
  }, [applicationId, router]);

  useEffect(() => {
    if (started.current) return; // once per arrival, never a second poll on top
    started.current = true;
    boxRef.current?.scrollIntoView({ block: "center" });
    // The query stays in the address on purpose: Next keys the page on it, so
    // tidying it away would remount this notice (and drop "booked") the moment
    // the cards are re-read. A manual reload simply checks again, and the
    // server answers an already-booked call as booked — never a second charge.
    if (payment === "return") void check();
  }, [payment, check]);

  const tone =
    state === "confirmed"
      ? "bg-emerald-500/10 text-emerald-200 ring-emerald-400/30"
      : state === "error"
        ? "bg-red-500/10 text-red-300 ring-red-500/30"
        : state === "confirming"
          ? "bg-ink-800 text-white/75 ring-white/10"
          : "bg-amber-500/10 text-amber-200 ring-amber-500/30";

  return (
    <div ref={boxRef} role="status" aria-live="polite" className={`mb-6 flex items-start gap-3 rounded-xl px-4 py-3 text-sm leading-relaxed ring-1 ${tone}`}>
      {state === "confirming" ? (
        <span aria-hidden className="mt-0.5 h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-white/25 border-t-white/80" />
      ) : state === "confirmed" ? (
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden />
      ) : null}
      <div className="min-w-0">
        {state === "confirming" ? (
          <>Confirming your payment — this takes a few seconds. Please keep this page open.</>
        ) : state === "confirmed" ? (
          <>
            <strong className="block text-emerald-100">Your Dialogue is booked</strong>
            Payment received{label ? ` — your call is on ${label}` : ""}. It is in your calendar and your Legend&rsquo;s.
          </>
        ) : state === "stalled" ? (
          <>
            <strong className="block text-amber-100">Payment pending</strong>
            Your payment is taking longer than usual to reach us. Nothing is lost — your time is still held and
            your payment is recorded.{" "}
            <button type="button" onClick={() => void check()} className="font-semibold underline underline-offset-2">
              Check again
            </button>
          </>
        ) : state === "cancelled" ? (
          <>
            <strong className="block text-amber-100">Payment failed or cancelled</strong>
            No payment was taken. Your time is still held for a short while — use &ldquo;Confirm and pay&rdquo; on
            the card below whenever you&rsquo;re ready.
          </>
        ) : (
          <>{message}</>
        )}
      </div>
    </div>
  );
}
