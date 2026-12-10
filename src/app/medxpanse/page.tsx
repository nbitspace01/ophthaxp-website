import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { MedXpanse } from "@/components/medxpanse/MedXpanse";

/**
 * MedXpanse, the holding company: one screen, no scrolling. Built from the
 * handed-over HTML (canvas field + eight initiative marks); its own title,
 * tab icon and link preview, none of the LoM header or footer.
 */
const NAME = "MedXpanse";
const DESCRIPTION =
  "Engineering the Intelligence Layer of Medicine. Building companies that turn medical knowledge, judgement and experience into systems that scale human expertise.";
/** The MEDXPANSE wordmark card supplied by MedXpanse (public/medxpanse-share.jpg, 1200×630). */
const SHARE_IMAGE = { url: "/medxpanse-share.jpg", width: 1200, height: 630, alt: NAME };

/**
 * The address the visitor actually opened (medxpanse.com, www, the LoM domain's
 * /medxpanse, a preview URL, localhost), so no domain is written into the code
 * and the share image always resolves on the same host.
 */
function requestOrigin(): URL | undefined {
  const h = headers();
  const host = (h.get("host") ?? h.get("x-forwarded-host") ?? "").split(",")[0].trim();
  if (!host) return undefined;
  const proto =
    (h.get("x-forwarded-proto") ?? "").split(",")[0].trim() ||
    (/^(localhost|127\.0\.0\.1)(:|$)/.test(host) ? "http" : "https");
  try {
    return new URL(`${proto}://${host}`);
  } catch {
    return undefined;
  }
}

export function generateMetadata(): Metadata {
  return {
    metadataBase: requestOrigin(),
    title: { absolute: NAME },
    description: DESCRIPTION,
    // Replace the site-wide LoM names so "Legends of Medicine" appears nowhere here.
    applicationName: NAME,
    authors: [{ name: NAME }],
    creator: NAME,
    publisher: NAME,
    keywords: [NAME, "medical intelligence", "healthcare technology", "medical expertise"],
    // The MedXpanse tree mark (supplied by MedXpanse). Set here: the site-wide metadata names
    // the LoM icons, and those would otherwise show on this page too.
    icons: {
      icon: [
        { url: "/medxpanse-favicon-32.png", type: "image/png", sizes: "32x32" },
        { url: "/medxpanse-favicon-512.png", type: "image/png", sizes: "512x512" },
      ],
      shortcut: [{ url: "/medxpanse-favicon-32.png", type: "image/png" }],
      apple: [{ url: "/medxpanse-apple-icon.png", sizes: "180x180" }],
    },
    // Its own link preview (WhatsApp, LinkedIn…): without this the page shares
    // as "Legends of Medicine" with the LoM card set for the rest of the site.
    openGraph: {
      type: "website",
      siteName: NAME,
      title: NAME,
      description: DESCRIPTION,
      images: [SHARE_IMAGE],
    },
    twitter: {
      card: "summary_large_image",
      title: NAME,
      description: DESCRIPTION,
      images: [SHARE_IMAGE.url],
    },
  };
}

export const viewport: Viewport = {
  themeColor: "#101112",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function MedXpansePage() {
  return <MedXpanse />;
}
