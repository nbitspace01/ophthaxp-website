"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, BookOpen, ChevronRight, Target } from "lucide-react";
import { BottomSheet } from "@/components/BottomSheet";
import { readOutlook, type OutlookSnapshot } from "@/lib/outlookSnapshot";
import { formatINRShort, formatPeopleShort } from "@/lib/utils";
import { THREAD } from "./thread";
import { WaitlistButton } from "./WaitlistButton";
import { PathwaysPanel } from "./PathwaysPanel";
import { CaseroomPane } from "./CaseroomPane";

/**
 * Your Space on a phone, in the home page's "Growth tools" style
 * (MobileGrowthTools): short blocks instead of long panes. One main card, the
 * rest two to a row, and details opening in a panel from the foot of the
 * screen, so the doctor stays where they are. Phones only (each block is
 * `sm:hidden`); from sm up the page is as it was. Every card goes where the
 * desktop version goes.
 */

const cardCls = "rounded-2xl bg-ink-900 ring-1 ring-white/10";

// ─── tools ──────────────────────────────────────────────────────────────────

export function MobileTools({
  joinedTools,
  outlook: serverOutlook,
}: {
  joinedTools: string[];
  /** The account's stored outlook; else this browser's copy, as on desktop (HorizonPanel). */
  outlook: OutlookSnapshot | null;
}) {
  const [outlook, setOutlook] = useState<OutlookSnapshot | null>(serverOutlook);
  useEffect(() => {
    if (serverOutlook) return;
    setOutlook(readOutlook());
  }, [serverOutlook]);
  /** Which tool's summary is open from the foot (Caseroom). */
  const [sheet, setSheet] = useState<string | null>(null);

  const lead = THREAD.find((item) => item.key === "horizon");
  const others = THREAD.filter((item) => item.key !== "horizon" && item.key !== "pathways");
  if (!lead) return null;
  const LeadIcon = lead.icon;
  const sheetItem = others.find((item) => item.key === sheet);

  /* The latest outlook's four figures, the same ones the desktop pane lists. */
  const figures = outlook
    ? [
        { label: "Catchment", value: formatPeopleShort(outlook.serviceablePopulation) },
        { label: "Disease burden", value: formatPeopleShort(outlook.prevalenceCount) },
        { label: "Potential", value: formatINRShort(outlook.projectedRevenue) },
        { label: "Impact", value: `${outlook.impactPct.toFixed(2)}%` },
      ]
    : null;

  return (
    <div className="mt-8 sm:hidden">
      <h2 className="text-center font-serif text-[clamp(21px,6.4vw,26px)] leading-tight text-white">Your tools</h2>

      {/* The main tool: what it gives, and Open. */}
      <Link
        href={lead.href}
        className={`relative mt-[clamp(14px,4.6vw,20px)] block overflow-hidden p-[clamp(14px,4.4vw,20px)] transition active:scale-[0.99] ${cardCls}`}
      >
        <span
          aria-hidden
          className="pointer-events-none absolute -bottom-10 -right-10 h-48 w-56 rounded-full bg-[radial-gradient(closest-side,rgba(183,90,68,0.22),rgba(183,90,68,0))]"
        />
        <span className="relative flex items-center gap-2.5">
          <LeadIcon className="h-5 w-5 text-accent-soft" strokeWidth={1.6} aria-hidden />
          <span className="font-serif text-[clamp(16px,4.9vw,19px)] leading-tight text-white">{lead.name}</span>
        </span>
        {figures ? (
          /* An outlook exists: its figures, small, instead of the description. */
          <span className="relative mt-3 grid grid-cols-2 gap-x-3 gap-y-2">
            {figures.map((f) => (
              <span key={f.label} className="min-w-0">
                <span className="block truncate text-[10.5px] uppercase tracking-[0.1em] text-white/45">{f.label}</span>
                <span className="block text-[14px] font-semibold tabular-nums text-white">{f.value}</span>
              </span>
            ))}
          </span>
        ) : (
          <span className="relative mt-1.5 block text-[clamp(12.5px,3.6vw,14px)] text-white/60">{lead.blurb}</span>
        )}
        <span className="relative mt-3 inline-flex items-center gap-1.5 text-[clamp(12.5px,3.6vw,14px)] font-semibold text-accent-soft">
          {figures ? "Explore the outlook" : "Open"} <ArrowRight className="h-4 w-4" aria-hidden />
        </span>
      </Link>

      {/* The other tools, two to a row. */}
      <ul className="mt-[clamp(8px,2.6vw,12px)] grid grid-cols-2 gap-[clamp(8px,2.6vw,12px)]">
        {others.map((tool) => {
          const Icon = tool.icon;
          const head = (
            <>
              <span className="flex items-center gap-1.5">
                <Icon className="h-4 w-4 shrink-0 text-white/80" strokeWidth={1.6} aria-hidden />
                <span className="truncate text-[clamp(13px,3.7vw,14.5px)] font-semibold text-white">{tool.name}</span>
              </span>
              <span className="mt-1.5 block text-[clamp(11px,3.1vw,12.5px)] leading-snug text-white/50">{tool.blurb}</span>
            </>
          );
          return (
            <li key={tool.key}>
              {tool.comingSoon ? (
                /* Not built yet: "Count me in", the same button as the desktop pane. */
                <div className={`flex h-full flex-col p-[clamp(12px,3.6vw,16px)] ${cardCls}`}>
                  {head}
                  <span className="mt-auto pt-2.5">
                    <WaitlistButton tool={tool.key} label={tool.name} joined={joinedTools.includes(tool.key)} compact />
                  </span>
                </div>
              ) : tool.key === "caseroom" ? (
                /* Caseroom: its progress summary opens from the foot, with
                   "Work a case" inside it — the same pane as on desktop. */
                <button
                  type="button"
                  aria-haspopup="dialog"
                  onClick={() => setSheet(tool.key)}
                  className={`flex h-full w-full flex-col p-[clamp(12px,3.6vw,16px)] text-left transition active:scale-[0.99] ${cardCls}`}
                >
                  {head}
                  <span className="mt-auto inline-flex items-center gap-1 pt-2.5 text-[clamp(11.5px,3.2vw,13px)] font-semibold text-accent-soft">
                    Your progress <ChevronRight className="h-3.5 w-3.5" aria-hidden />
                  </span>
                </button>
              ) : (
                <Link
                  href={tool.href}
                  className={`flex h-full flex-col p-[clamp(12px,3.6vw,16px)] transition active:scale-[0.99] ${cardCls}`}
                >
                  {head}
                  <span className="mt-auto inline-flex items-center gap-1 pt-2.5 text-[clamp(11.5px,3.2vw,13px)] font-semibold text-accent-soft">
                    Open <ChevronRight className="h-3.5 w-3.5" aria-hidden />
                  </span>
                </Link>
              )}
            </li>
          );
        })}
      </ul>

      {sheetItem ? (
        <BottomSheet title={sheetItem.name} subtitle={sheetItem.eyebrow} onClose={() => setSheet(null)}>
          <div className="px-2 pb-2">
            <CaseroomPane item={sheetItem} active />
          </div>
        </BottomSheet>
      ) : null}
    </div>
  );
}

// ─── pathways ───────────────────────────────────────────────────────────────

/** Your match (opens the full Pathways panel from the foot) and Programmes. */
export function MobilePathways({
  panel,
  legends,
  programmes,
}: {
  /** The Pathways panel's props, shown whole in the popup. */
  panel: React.ComponentProps<typeof PathwaysPanel>;
  legends: number;
  programmes: number;
}) {
  const [open, setOpen] = useState(false);
  const smallCls = `flex h-full flex-col p-[clamp(12px,3.6vw,16px)] text-left transition active:scale-[0.99] ${cardCls}`;

  return (
    <div className="mt-6 grid grid-cols-2 gap-[clamp(8px,2.6vw,12px)] sm:hidden">
      <button type="button" aria-haspopup="dialog" onClick={() => setOpen(true)} className={smallCls}>
        <span className="flex items-center gap-1.5">
          <Target className="h-4 w-4 shrink-0 text-accent-soft" strokeWidth={1.6} aria-hidden />
          <span className="text-[clamp(13px,3.7vw,14.5px)] font-semibold text-white">Your match</span>
        </span>
        <span className="mt-1.5 block text-[clamp(11px,3.1vw,12.5px)] leading-snug text-white/50">
          {panel.match?.name || "The programme that fits you"}
        </span>
        <span className="mt-auto inline-flex items-center gap-1 pt-2.5 text-[clamp(11.5px,3.2vw,13px)] font-semibold text-accent-soft">
          See it <ChevronRight className="h-3.5 w-3.5" aria-hidden />
        </span>
      </button>

      <Link href="/programmes" className={smallCls}>
        <span className="flex items-center gap-1.5">
          <BookOpen className="h-4 w-4 shrink-0 text-white/80" strokeWidth={1.6} aria-hidden />
          <span className="text-[clamp(13px,3.7vw,14.5px)] font-semibold text-white">Programmes</span>
        </span>
        <span className="mt-1.5 block text-[clamp(11px,3.1vw,12.5px)] leading-snug text-white/50">
          {programmes} {programmes === 1 ? "programme" : "programmes"}
          {legends ? ` · ${legends} ${legends === 1 ? "Legend" : "Legends"}` : ""}
        </span>
        <span className="mt-auto inline-flex items-center gap-1 pt-2.5 text-[clamp(11.5px,3.2vw,13px)] font-semibold text-accent-soft">
          Explore <ChevronRight className="h-3.5 w-3.5" aria-hidden />
        </span>
      </Link>

      {open ? (
        <BottomSheet title="Your match" subtitle="Pathways" onClose={() => setOpen(false)}>
          <div className="px-2 pb-2">
            <PathwaysPanel {...panel} />
          </div>
        </BottomSheet>
      ) : null}
    </div>
  );
}

// ─── applications ───────────────────────────────────────────────────────────

export interface MobileApplicationItem {
  id: string;
  title: string;
  status: string;
  /** Classes for the status chip (the desktop card's tone). */
  statusCls: string;
  /** The full desktop card, rendered on the server, shown in the popup. */
  card: React.ReactNode;
}

/** One short row per application; tapping it opens the full card from the foot. */
export function MobileApplicationRows({ items }: { items: MobileApplicationItem[] }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const open = items.find((item) => item.id === openId);

  return (
    <div className="sm:hidden">
      <ul className={`divide-y divide-white/[0.07] overflow-hidden ${cardCls}`}>
        {items.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              aria-haspopup="dialog"
              onClick={() => setOpenId(item.id)}
              className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition active:bg-white/[0.03]"
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-semibold text-white">{item.title}</span>
                <span className={`mt-1.5 inline-flex rounded-full px-2 py-0.5 text-[10.5px] font-semibold ring-1 ${item.statusCls}`}>
                  {item.status}
                </span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-white/40" aria-hidden />
            </button>
          </li>
        ))}
      </ul>

      {open ? (
        <BottomSheet title={open.title} subtitle={open.status} onClose={() => setOpenId(null)}>
          <div className="px-2 pb-2">{open.card}</div>
        </BottomSheet>
      ) : null}
    </div>
  );
}
