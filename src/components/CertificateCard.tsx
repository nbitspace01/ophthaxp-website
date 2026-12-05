/**
 * The dark Legends of Medicine certificate, with its black shadow card behind
 * it. Shared by the homepage's Recognition section and the phone's
 * Certificate popup, so both show the same certificate.
 *
 * `compact` is the popup's size: less padding and slightly smaller type, so
 * the certificate sits comfortably in a phone-width panel.
 */
export function CertificateCard({
  recipientName,
  compact = false,
}: {
  recipientName: string;
  compact?: boolean;
}) {
  return (
    <div className={`cert-float relative w-full ${compact ? "max-w-[236px]" : "max-w-[460px]"}`} style={{ filter: "none" }}>
      {/* Shadow card behind */}
      <div
        className="absolute inset-0 rounded-[16px] bg-black"
        style={{ transform: compact ? "translate(6px, 6px)" : "translate(14px, 14px)", opacity: 1 }}
      />
      {/* Main dark card */}
      <div
        className={`relative rounded-[16px] bg-[#1A1716] text-center ${compact ? "px-4 py-5" : "px-10 py-10"}`}
        style={{ border: "1.5px solid #8B4433" }}
      >
        <div
          className="pointer-events-none absolute inset-[10px] rounded-[10px]"
          style={{ border: "1px solid #8B4433", opacity: 0.45 }}
        />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/brand/lom-icon-loading.svg"
          alt="Legends of Medicine"
          className={`mx-auto w-auto ${compact ? "mb-2 h-5" : "mb-4 h-7"}`}
        />
        <p className="text-[9px] font-semibold uppercase tracking-[0.28em] text-white">Legends of Medicine</p>
        <p
          className={`font-bold uppercase tracking-[0.08em] text-white ${
            compact ? "mt-3 text-[13px]" : "mt-6 text-[1.05rem] sm:text-[1.25rem]"
          }`}
        >
          {recipientName}
        </p>
        <p className="mt-2 text-[11px] leading-[1.6] text-white/60">Specialty Development Programme</p>
        <p
          className={`leading-none text-[#C97B50] ${compact ? "mt-3 text-[0.95rem]" : "mt-6 text-[1.35rem]"}`}
          style={{ fontFamily: "Georgia, 'Times New Roman', serif", fontStyle: "italic" }}
        >
          Legends of Medicine
        </p>
        <p className={`text-[8px] font-semibold uppercase tracking-[0.26em] text-white/30 ${compact ? "mt-2.5" : "mt-4"}`}>
          Cohort 2026
        </p>
      </div>
    </div>
  );
}
