/**
 * Back from the payment page: wait for the money to actually arrive.
 *
 * The same check the apply page makes (ApplyWizard's waitForPayment), for the
 * places outside it that also take payment — Your Space's booking popup and
 * the notice Your Space shows on the way back from the provider. The confirm
 * endpoint answers 402 until the provider's webhook reaches the platform, so
 * this asks again every few seconds for about a minute.
 *
 * Running out of attempts is not a failure: the payment is recorded against
 * the lead either way and the slot stays held. It only means the confirmation
 * was not seen in time, so the caller offers another look, never a second
 * payment.
 *
 * Browser only.
 */
export type ConfirmResult =
  | { status: "confirmed"; label?: string; paymentRef?: string }
  /** Paid, but the held time went while they were paying; the team rebooks. */
  | { status: "taken"; error: string }
  | { status: "error"; error: string }
  /** Not confirmed yet; nothing is lost. */
  | { status: "stalled" };

const ATTEMPTS = 20;
const INTERVAL_MS = 3000;

export async function waitForBookingConfirmation(applicationId: number): Promise<ConfirmResult> {
  for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
    try {
      const res = await fetch("/api/booking/confirm", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ applicationId }),
      });
      const data = await res.json().catch(() => ({}));

      if (res.ok) {
        return {
          status: "confirmed",
          label: data?.appointment?.label,
          paymentRef: data?.paymentRef ? String(data.paymentRef) : undefined,
        };
      }
      if (res.status === 409) {
        return {
          status: "taken",
          error:
            data?.error ||
            "Your payment went through, but that time has since been taken. Our team will be " +
              "in touch to rebook you.",
        };
      }
      // 402 is the expected answer while the webhook is in flight.
      if (res.status !== 402) {
        return { status: "error", error: data?.error || "We could not confirm your booking. Please try again." };
      }
    } catch {
      // A dropped request is worth another go; the loop is the retry.
    }
    await new Promise((resolve) => setTimeout(resolve, INTERVAL_MS));
  }
  return { status: "stalled" };
}
