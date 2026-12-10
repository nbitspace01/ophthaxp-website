"use client";

import { useEffect, useRef, type ReactNode } from "react";
import styles from "./medxpanse.module.css";

/**
 * The MedXpanse page: heading, line, eight initiative marks (each shows
 * "Building" on hover / keyboard focus; none links anywhere) and the canvas
 * field — fine rulings fanning from one glowing origin. Same drawing as the
 * handed-over HTML; still when the visitor prefers reduced motion.
 */

const MARKS: ReactNode[] = [
  // Paired blades
  <>
    <path opacity=".78" d="m6 6 4-4v24l-4 4z" />
    <path d="m19 6 4-4v24l-4 4z" />
  </>,
  <>
    <path fillRule="evenodd" d="M3 3h26v26H3zM9 9v14h14V9z" />
    <path d="M23 3h6v6h-6z" fill="#151617" />
  </>,
  <>
    <path d="M4 22C4 12 29 20 28 8" fill="none" stroke="currentColor" strokeWidth="2.7" />
    <circle cx="5" cy="22" r="4" />
    <circle cx="27" cy="8" r="3" />
  </>,
  <path d="M3 21A13 13 0 0 1 21 3zM29 11A13 13 0 0 1 11 29z" />,
  <path d="M2 5c11 0 14 6 14 11C9 16 2 14 2 5zm14 11c0-8 6-12 14-12 0 8-5 12-14 12zm0 0c6 3 8 10 2 15-6-4-8-11-2-15z" />,
  <>
    <path d="m2 25 11-23 2 16z" />
    <path opacity=".65" d="M13 2 30 22l-15-4z" />
    <path opacity=".83" d="m2 25 13-7 15 4z" />
  </>,
  <g>
    {[
      [5, 7, 2], [15, 7, 2], [25, 7, 2],
      [5, 16, 2], [15, 16, 4.2], [25, 16, 2],
      [5, 25, 2], [15, 25, 2], [25, 25, 2],
    ].map(([cx, cy, r], i) => (
      <circle key={i} cx={cx} cy={cy} r={r} />
    ))}
  </g>,
  <path d="M2 27v-8h8v-8h8V3h12v6h-7v8h-8v8H8v4z" />,
];

type Sheet = { lift: number; spread: number; bend: number; phase: number; n: number };

const SHEETS: Sheet[] = [
  { lift: -0.69, spread: 0.36, bend: 0.22, phase: 0.5, n: 87 },
  { lift: -0.14, spread: 0.32, bend: 0.32, phase: 1.9, n: 69 },
  { lift: 0.37, spread: 0.3, bend: 0.21, phase: 3.5, n: 84 },
];

export function MedXpanse() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const paper = canvasRef.current;
    const ctx = paper?.getContext("2d");
    if (!paper || !ctx) return;

    // One screen, no scrolling, while this page is open.
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let w = 0, h = 0, ox = 0, oy = 0, reach = 0, rise = 0;
    let frame = 0, last = -100, elapsed = 0;

    // Seeded, so the field looks the same on every visit.
    let seed = 3781;
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const nodes = Array.from({ length: 166 }, () => ({
      s: Math.floor(random() * 3),
      u: random(),
      v: random(),
      r: 0.3 + random() ** 3 * 1.4,
      a: 0.13 + random() * 0.52,
    }));

    const coords = (s: Sheet, u: number, v: number, time: number): [number, number] => {
      const fold = Math.sin(3.8 * v + s.phase + 1.65 * u + time * 0.07);
      const ripple = Math.sin(v * 5 + s.phase + time * 0.05);
      return [
        ox + reach * (v + 0.065 * v * v * Math.sin(4 * v + u * 3 + s.phase)),
        oy +
          rise *
            (s.lift * v +
              (u - 0.5) * 2 * s.spread * v ** 1.22 +
              s.bend * v * fold +
              0.13 * v * v * ripple * Math.cos(u * 3.14)),
      ];
    };

    const draw = (time: number) => {
      ctx.clearRect(0, 0, w, h);
      for (const s of SHEETS) {
        for (let i = 0; i < s.n; i++) {
          const u = i / (s.n - 1);
          const edge = Math.pow(Math.abs(2 * u - 1), 5);
          const gleam = 0.5 + 0.5 * Math.cos(u * 8 + s.phase);
          ctx.strokeStyle = `rgba(197,201,200,${0.065 + 0.21 * gleam + 0.18 * edge})`;
          ctx.lineWidth = 0.42 + 0.24 * edge;
          ctx.beginPath();
          ctx.moveTo(ox, oy);
          for (let k = 1; k <= 88; k++) {
            const [x, y] = coords(s, u, k / 71, time);
            ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
        // Transverse traces appear intermittently across a fold.
        for (let j = 1; j < 33; j++) {
          const v = j / 32;
          const alpha = 0.04 + 0.035 * Math.sin(j + time * 0.12);
          ctx.strokeStyle = `rgba(185,190,190,${alpha})`;
          ctx.lineWidth = 0.5;
          ctx.beginPath();
          for (let k = 0; k <= 30; k++) {
            const [x, y] = coords(s, k / 30, v, time);
            if (k) ctx.lineTo(x, y);
            else ctx.moveTo(x, y);
          }
          ctx.stroke();
        }
      }
      for (const n of nodes) {
        const v = (n.v + time * 0.00065) % 1;
        const [x, y] = coords(SHEETS[n.s], n.u, v, time);
        ctx.fillStyle = `rgba(230,230,221,${n.a * Math.min(v * 10, 1)})`;
        ctx.beginPath();
        ctx.arc(x, y, n.r, 0, Math.PI * 2);
        ctx.fill();
      }
      const r = 20 + 1.3 * Math.sin(time * 0.2);
      const glow = ctx.createRadialGradient(ox, oy, 0, ox, oy, r);
      glow.addColorStop(0, "rgba(247,246,228,.8)");
      glow.addColorStop(0.15, "rgba(224,226,213,.30)");
      glow.addColorStop(1, "rgba(210,211,203,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(ox - r, oy - r, 2 * r, 2 * r);
      ctx.beginPath();
      ctx.arc(ox, oy, 1.9, 0, Math.PI * 2);
      ctx.fillStyle = "#fffced";
      ctx.fill();
    };

    // About 15 frames a second: the field drifts, it doesn't need more.
    const tick = (t: number) => {
      if (t - last >= 66) {
        elapsed += Math.min(100, t - last) / 1000;
        draw(elapsed);
        last = t;
      }
      frame = requestAnimationFrame(tick);
    };
    const start = () => {
      cancelAnimationFrame(frame);
      last = performance.now();
      draw(elapsed);
      if (!reduced.matches && !document.hidden) frame = requestAnimationFrame(tick);
    };
    const size = () => {
      w = paper.clientWidth;
      h = paper.clientHeight;
      const px = Math.min(window.devicePixelRatio || 1, 2);
      paper.width = w * px;
      paper.height = h * px;
      ctx.setTransform(px, 0, 0, px, 0, 0);
      const mobile = w <= 700 && w < h;
      ox = w * (mobile ? 0.23 : 0.604);
      oy = h * (mobile ? 0.775 : 0.523);
      reach = w * (mobile ? 0.93 : 0.56);
      rise = mobile ? Math.min(h * 0.33, w * 0.65) : Math.min(w * 0.57, h * 0.95);
      start();
    };

    window.addEventListener("resize", size);
    reduced.addEventListener("change", start);
    document.addEventListener("visibilitychange", start);
    size();

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", size);
      reduced.removeEventListener("change", start);
      document.removeEventListener("visibilitychange", start);
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  return (
    <main className={styles.root}>
      <canvas ref={canvasRef} className={styles.canvas} aria-hidden="true" />
      <p className={styles.brand}>MEDXPANSE</p>
      <article className={styles.article}>
        <h1 className={styles.title}>
          <span>Engineering the </span>
          <span>Intelligence Layer </span>
          <span>of Medicine.</span>
        </h1>
        <p className={styles.lead}>
          Building companies that turn medical knowledge, judgement and experience into systems
          that scale human expertise.
        </p>
        <div className={styles.identities} role="group" aria-label="Initiatives">
          {MARKS.map((mark, i) => (
            <span key={i} className={styles.mark} tabIndex={0} role="img" aria-label="Building">
              <svg viewBox="0 0 32 32" aria-hidden="true">
                {mark}
              </svg>
              <span className={styles.label} aria-hidden="true">
                Building
              </span>
            </span>
          ))}
        </div>
      </article>
    </main>
  );
}
