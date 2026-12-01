/**
 * Above the "Confirm this time" button, in the apply page and in Your Space's
 * booking popup: what to do next, or which time is about to be booked. The
 * next move is said where the button is, so nobody is left wondering after
 * picking a time.
 */
export function SlotChoiceHint({ label }: { label?: string }) {
  return label ? (
    <p className="mt-5 rounded-xl bg-accent/10 px-4 py-2.5 text-sm text-white ring-1 ring-accent/40">
      Selected: <span className="font-semibold">{label}</span>
    </p>
  ) : (
    <p className="mt-5 text-sm text-white/55">Pick a time above, then confirm it.</p>
  );
}
