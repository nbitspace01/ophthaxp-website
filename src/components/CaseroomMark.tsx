/**
 * The Caseroom logo mark (the client's "C"), drawn in the current text colour.
 *
 * The artwork is a white mark on a transparent background
 * (`/brand/caseroom-mark.png`, cut from the client's Caseroom Logo Booklet).
 * It is used as a mask rather than an <img>, so it takes `currentColor` like
 * the icon it replaces: white in the header, terracotta when its tab is
 * selected, dimmed when the row around it is dimmed.
 *
 * Drop-in for the lucide icon it replaced: it accepts the same `className`
 * (sizes such as `h-4 w-4`) and ignores `strokeWidth`. Rendered as an <i>, not
 * a <span> or <svg>, so the `[&>span]` / `[&>svg]` size rules some containers
 * set for their other icons do not resize it.
 */
export function CaseroomMark({
  className = "h-5 w-5",
}: {
  className?: string;
  /** Accepted so it can stand in for a lucide icon; has no effect. */
  strokeWidth?: number | string;
  "aria-hidden"?: boolean | "true" | "false";
}) {
  return (
    <i
      aria-hidden
      className={`inline-block shrink-0 bg-current not-italic ${className}`}
      style={{
        WebkitMaskImage: "url(/brand/caseroom-mark.png)",
        maskImage: "url(/brand/caseroom-mark.png)",
        WebkitMaskSize: "contain",
        maskSize: "contain",
        WebkitMaskRepeat: "no-repeat",
        maskRepeat: "no-repeat",
        WebkitMaskPosition: "center",
        maskPosition: "center",
      }}
    />
  );
}
