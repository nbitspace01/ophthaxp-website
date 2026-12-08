import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans, Playfair_Display, Anton, Great_Vibes } from "next/font/google";
import "./globals.css";
import { buildMetadata, organizationJsonLd, websiteJsonLd, jsonLdHtml } from "@/lib/seo";
import { CookieConsent } from "@/components/CookieConsent";

/* UI + body: the geometric-humanist grotesque the Figma sets everything in. */
const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  display: "swap",
});

/* Program titles and the trailer card — high-contrast serif.
   Weights are pinned rather than left to the variable axis: the full
   `ital,wght@0,400..900;1,400..900` request fails to resolve here and
   next/font degrades to fallback-only faces without raising, which shows up
   as every `font-serif` element silently rendering in the sans. */
const playfair = Playfair_Display({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  style: ["normal"],
  variable: "--font-playfair",
  display: "swap",
});

/* Display: the heavy condensed face used for "Become Legendary" and the
   Access / Knowledge / Breakthrough words. Single weight by design. */
const anton = Anton({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-anton",
  display: "swap",
});

/* One english-roundhand script, for one job: the signature above the rule on
   the certificate in the Elite Community band. Nothing else on the site is
   allowed to be set in it. */
const greatVibes = Great_Vibes({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-signature",
  display: "swap",
});

export const metadata: Metadata = buildMetadata();

export const viewport: Viewport = {
  themeColor: "#000000",
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${jakarta.variable} ${playfair.variable} ${anton.variable} ${greatVibes.variable}`}>
      {/* suppressHydrationWarning on <body> only. Browser extensions —
          ColorZilla's cz-shortcut-listen, Grammarly's data-gr-* — write their
          own attributes onto <body> before React hydrates, and React then
          reports them as a server/client mismatch. The flag is one level deep:
          it silences attribute and text mismatches on <body> itself and on
          nothing inside it, so a genuine hydration bug in a component still
          warns as loudly as before. */}
      <body className="font-sans antialiased" suppressHydrationWarning>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: jsonLdHtml(organizationJsonLd()) }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: jsonLdHtml(websiteJsonLd()) }}
        />
        {children}
        <CookieConsent />
      </body>
    </html>
  );
}
