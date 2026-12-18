import { TypingDots } from "@/components/caseroom/atoms";

/**
 * Shown the moment "Start a case" is pressed, while the server renders the
 * case route. Without it the click sat on "Preparing…" until that render came
 * back. Same screen the case player shows while it writes the patient, so the
 * hand-over is seamless.
 */
export default function CaseLoading() {
  return (
    <div className="grid place-items-center py-32 text-center">
      <TypingDots label="Writing a fresh patient" />
      <p className="mt-5 font-sans font-bold text-lg text-white">Writing a fresh patient…</p>
      <p className="mt-2 text-sm text-white/40">Grounded in a real published case report.</p>
    </div>
  );
}
