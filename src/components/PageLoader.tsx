export function PageLoader({ label = "Preparing your experience" }: { label?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-[100] flex items-center justify-center overflow-hidden bg-ink-950"
    >
      {/* Top progress bar */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] overflow-hidden bg-white/5">
        <div className="loader-progress h-full w-1/3 bg-gradient-to-r from-transparent via-accent to-accent-soft" />
      </div>

      {/* Ambient glow */}
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute left-1/2 top-1/2 h-[320px] w-[320px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent/15 blur-[90px] sm:h-[520px] sm:w-[520px] sm:blur-[120px]" />
        <div className="absolute left-1/2 top-1/2 h-[180px] w-[180px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent-soft/10 blur-[60px] sm:h-[260px] sm:w-[260px] sm:blur-[80px]" />
      </div>

      {/* Subtle grid */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-[0.06]"
        style={{
          backgroundImage:
            "linear-gradient(rgba(255,255,255,0.6) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.6) 1px, transparent 1px)",
          backgroundSize: "48px 48px",
          maskImage: "radial-gradient(circle at center, black 30%, transparent 70%)",
          WebkitMaskImage: "radial-gradient(circle at center, black 30%, transparent 70%)",
        }}
      />

      {/* Centered brand stack. Smaller on a phone — the mark, the name and
          the line under it are sized to the screen width there — and the size
          it always was from sm up. */}
      <div className="relative flex flex-col items-center gap-[clamp(16px,5vw,20px)] px-6 sm:gap-7">
        <div className="relative flex h-[clamp(64px,20vw,80px)] w-[clamp(64px,20vw,80px)] items-center justify-center sm:h-28 sm:w-28">
          {/* Outer rotating arc */}
          <span className="absolute inset-0 animate-[loader-spin_2.4s_linear_infinite] rounded-full border border-transparent [border-top-color:theme(colors.accent.DEFAULT)] [border-right-color:rgba(124,92,255,0.35)]" />
          {/* Inner reverse arc */}
          <span className="absolute inset-2 animate-[loader-spin-reverse_3.2s_linear_infinite] sm:inset-3 rounded-full border border-transparent [border-bottom-color:theme(colors.accent.soft)] [border-left-color:rgba(167,139,250,0.25)]" />
          {/* Soft glow ring */}
          <span className="absolute inset-4 rounded-full bg-accent/15 blur-md sm:inset-5" />
          {/* Brand mark — the Legends of Medicine icon (transparent) */}
          <img
            src="/brand/lom-icon-loading.svg"
            alt=""
            aria-hidden
            width={400}
            height={400}
            className="relative block h-[clamp(32px,10vw,40px)] w-[clamp(32px,10vw,40px)] [animation:loader-pulse_2.4s_ease-in-out_infinite] sm:h-14 sm:w-14"
          />
        </div>

        <div className="flex flex-col items-center gap-1.5 sm:gap-2">
          <h2 className="loader-shimmer whitespace-nowrap font-serif text-[clamp(18px,5.6vw,22px)] tracking-wide sm:text-3xl">
            Legends of Medicine
          </h2>
          <div className="flex items-center gap-1.5 whitespace-nowrap text-[clamp(8.5px,2.6vw,10px)] uppercase tracking-[0.2em] text-white/45 sm:gap-2 sm:text-[11px] sm:tracking-[0.3em]">
            <span className="h-[2px] w-2 rounded-full bg-accent/70 sm:h-[3px] sm:w-3" />
            <span>{label}</span>
            <span className="h-[2px] w-2 rounded-full bg-accent/70 sm:h-[3px] sm:w-3" />
          </div>
        </div>

        {/* Dots */}
        <div className="flex items-center gap-1.5" aria-hidden>
          <span className="loader-dot h-1 w-1 rounded-full bg-accent sm:h-1.5 sm:w-1.5" />
          <span className="loader-dot loader-dot-2 h-1 w-1 rounded-full bg-accent sm:h-1.5 sm:w-1.5" />
          <span className="loader-dot loader-dot-3 h-1 w-1 rounded-full bg-accent sm:h-1.5 sm:w-1.5" />
        </div>
      </div>

      <span className="sr-only">{label}</span>
    </div>
  );
}
