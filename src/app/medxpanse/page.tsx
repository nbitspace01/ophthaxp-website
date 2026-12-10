import type { Metadata, Viewport } from "next";
import { MedXpanse } from "@/components/medxpanse/MedXpanse";

/**
 * MedXpanse, the holding company: one screen, no scrolling. Built from the
 * handed-over HTML (canvas field + eight initiative marks); its own title and
 * tab icon (icon.svg in this folder), none of the LoM header or footer.
 */
export const metadata: Metadata = {
  title: { absolute: "MedXpanse" },
  description:
    "Engineering the Intelligence Layer of Medicine. Building companies that turn medical knowledge, judgement and experience into systems that scale human expertise.",
};

export const viewport: Viewport = {
  themeColor: "#101112",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function MedXpansePage() {
  return <MedXpanse />;
}
