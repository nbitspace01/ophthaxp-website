/**
 * The address of a resized, re-encoded copy of an image, from Next's image
 * optimizer (the same route `next/image` uses), for places that need a plain
 * URL rather than an <Image>: a CSS background, a size probe, a poster.
 *
 * Why it matters: the card pictures and posters are 1.5–3.5 MB originals.
 * Loading the original just to read its proportions, or to paint a blurred
 * backdrop, downloaded megabytes per picture on every page view.
 *
 * Images the optimizer cannot or should not touch come back unchanged:
 * data/blob URLs, SVG, and GIF (animated; the optimizer would freeze it).
 */

/** Widths the optimizer accepts (Next's default imageSizes + deviceSizes). */
const ALLOWED_WIDTHS = [16, 32, 48, 64, 96, 128, 256, 384, 640, 750, 828, 1080, 1200, 1920, 2048, 3840];

/** The smallest allowed width that is at least `width`. */
function allowedWidth(width: number): number {
  return ALLOWED_WIDTHS.find((w) => w >= width) ?? ALLOWED_WIDTHS[ALLOWED_WIDTHS.length - 1];
}

export function optimizedImageUrl(src: string | null | undefined, width: number, quality = 75): string {
  if (!src) return "";
  if (/^(data|blob):/i.test(src)) return src;
  if (/\.(svg|gif)(\?|#|$)/i.test(src)) return src;
  if (src.startsWith("/_next/image")) return src;
  // Only addresses the optimizer accepts (next.config: https hosts, or a path on
  // this site). Plain http on another host, or a relative path without a
  // leading "/", is used as given rather than broken.
  if (!(src.startsWith("/") || src.toLowerCase().startsWith("https://"))) return src;
  return `/_next/image?url=${encodeURIComponent(src)}&w=${allowedWidth(width)}&q=${quality}`;
}
