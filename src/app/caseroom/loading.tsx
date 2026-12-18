import { TypingDots } from "@/components/caseroom/atoms";

/** Same as CaseroomShell's own loading screen, shown while the route renders. */
export default function CaseroomLoading() {
  return (
    <div className="grid place-items-center py-32 text-center">
      <TypingDots label="Opening Caseroom" />
      <p className="mt-5 font-sans font-bold text-lg text-white">Caseroom</p>
    </div>
  );
}
