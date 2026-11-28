/** Strip pipe-break markers for use in plain-string contexts (alt text, page titles, sentences). */
export function plainName(name: string): string {
  return name.replace(/\|/g, " ");
}

export function cn(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}

export function formatINR(n: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(n);
}

/**
 * How a signed-in clinician is addressed across the dashboard.
 *
 * Everybody who applies here is a doctor, so the honorific is the right default
 * — but it is only added when they have not already typed it into their own
 * name, which people often do.
 */
export function doctorName(first?: string, last?: string): string {
  const full = [first, last].map((part) => part?.trim()).filter(Boolean).join(" ");
  if (!full) return "Doctor";
  return /^dr\b\.?/i.test(full) ? full : `Dr. ${full}`;
}

/**
 * Head-counts the way an Indian reader scans them: 1.4 L, 2.6 Cr.
 *
 * Crores and lakhs rather than millions because every number this site shows a
 * doctor is about their own district, and that is the register those are
 * discussed in locally.
 */
export function formatPeopleShort(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return "—";
  if (n >= 1_00_00_000) return `${(n / 1_00_00_000).toFixed(1)} Cr`;
  if (n >= 1_00_000) return `${(n / 1_00_000).toFixed(1)} L`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(Math.round(n));
}

/** Money on the same scale, to two places — ₹50.20 Cr reads as a figure, ₹50.2 Cr as a rounding. */
export function formatINRShort(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return "₹0";
  if (n >= 1_00_00_000) return `₹${(n / 1_00_00_000).toFixed(2)} Cr`;
  if (n >= 1_00_000) return `₹${(n / 1_00_000).toFixed(2)} L`;
  return `₹${Math.round(n).toLocaleString("en-IN")}`;
}

/**
 * Sort key for "Featured" rows: the time Featured was last switched on
 * (`featuredAt`, stamped by the admin), so the newest-featured leads. A row
 * that is not featured, or was featured before stamping existed, gets
 * -Infinity and keeps its place behind the stamped ones.
 */
export function featuredStamp(isFeatured?: boolean, featuredAt?: string): number {
  const t = isFeatured && featuredAt ? Date.parse(featuredAt) : NaN;
  return Number.isNaN(t) ? -Infinity : t;
}

/** Compare two featured stamps, newest first; equal (incl. both unstamped) is 0. */
export function byFeaturedStamp(a: number, b: number): number {
  return a === b ? 0 : b > a ? 1 : -1;
}

/**
 * A same-site path that is safe to redirect to, or "" when it is not.
 * "Starts with / but not //" is not enough: browsers read a backslash as a
 * slash, so "/\\evil.com" leaves the site, and a tab or newline inside "//" is
 * dropped by the URL parser. Both are refused.
 */
export function safeRedirectPath(raw: string | null | undefined): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return "";
  if (/[\\\u0000-\u001f\u007f]/.test(raw)) return "";
  return raw;
}

/**
 * What a phone box keeps as the reader types or pastes: digits, spaces, and a
 * "+" only as the first character (for "+91 98765 43210"). Letters and other
 * symbols never reach the box. Capped at 15 characters after cleaning, so a
 * pasted "Call me: 98400 12345" keeps the number rather than the words.
 */
export function cleanPhoneInput(raw: string): string {
  return raw
    .replace(/[^\d+ ]/g, "")
    .replace(/^\s+/, "")
    .replace(/(?!^)\+/g, "")
    .replace(/\s{2,}/g, " ")
    .slice(0, 15);
}

/** `onInput` for an uncontrolled phone box: strips what `cleanPhoneInput` refuses. */
export function keepPhoneChars(e: { currentTarget: HTMLInputElement }): void {
  const el = e.currentTarget;
  const cleaned = cleanPhoneInput(el.value);
  if (cleaned === el.value) return;
  // Keep the cursor where it was, less what was removed, so a stray letter
  // typed mid-number does not throw the cursor to the end.
  const caret = el.selectionStart ?? el.value.length;
  const at = Math.max(0, Math.min(cleaned.length, caret - (el.value.length - cleaned.length)));
  el.value = cleaned;
  try {
    el.setSelectionRange(at, at);
  } catch {
    /* not focusable right now: the value is what matters */
  }
}
