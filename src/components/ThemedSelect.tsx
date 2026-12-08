"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

export type ThemedSelectOption = {
  value: string;
  label: string;
};

type Props = {
  id?: string;
  value: string;
  options: ThemedSelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
  /** Replaces the trigger's own look (size, border, fill), e.g. to match the
      calculator's fields. The open state still adds the accent border. */
  triggerClassName?: string;
  disabled?: boolean;
};

export function ThemedSelect({
  id,
  value,
  options,
  onChange,
  placeholder = "Select…",
  ariaLabel,
  className,
  triggerClassName,
  disabled = false,
}: Props) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState<number>(-1);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const listRef = useRef<HTMLUListElement | null>(null);

  const selected = options.find((o) => o.value === value);

  useEffect(() => {
    if (!open) return;
    const onDocPointer = (e: MouseEvent) => {
      if (!wrapperRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDocPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  useEffect(() => {
    if (open) {
      const idx = options.findIndex((o) => o.value === value);
      setActiveIndex(idx >= 0 ? idx : 0);
    }
  }, [open, options, value]);

  // Keyboard lands in the list when it opens, so the arrows move through it.
  useEffect(() => {
    if (open) listRef.current?.focus({ preventScroll: true });
  }, [open]);

  // The highlighted row stays in view as the arrows move it.
  useEffect(() => {
    if (!open || activeIndex < 0) return;
    const el = listRef.current?.children[activeIndex] as HTMLElement | undefined;
    el?.scrollIntoView({ block: "nearest" });
  }, [open, activeIndex]);

  const onTriggerKey = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      setOpen(true);
    }
  };

  const onListKey = (e: React.KeyboardEvent<HTMLUListElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((i) => Math.min(options.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => Math.max(0, i - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const next = options[activeIndex];
      if (next) {
        onChange(next.value);
        setOpen(false);
      }
    } else if (e.key === "Home") {
      e.preventDefault();
      setActiveIndex(0);
    } else if (e.key === "End") {
      e.preventDefault();
      setActiveIndex(options.length - 1);
    } else if (e.key === "Tab") {
      setOpen(false);
    }
  };

  return (
    <div ref={wrapperRef} className={cn("relative", className)}>
      <button
        id={id}
        type="button"
        role="combobox"
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={onTriggerKey}
        className={
          triggerClassName
            ? cn(
                "flex w-full items-center justify-between gap-2 text-left transition",
                triggerClassName,
                disabled ? "cursor-not-allowed opacity-80" : "cursor-pointer",
                open && "!border-accent ring-2 ring-accent/40",
              )
            : cn(
                "flex w-full cursor-pointer items-center justify-between gap-2 rounded-[10px] border bg-ink-800 px-3.5 py-2.5 text-left text-[15px] text-white transition sm:px-4 sm:py-3",
                open
                  ? "border-accent"
                  : "border-transparent hover:bg-ink-700",
              )
        }
      >
        <span className={cn("truncate", selected ? "text-white" : "text-white/50")}>
          {selected?.label ?? placeholder}
        </span>
        <ChevronDown
          aria-hidden
          className={cn(
            "h-4 w-4 shrink-0 text-white/40 transition-transform",
            open && "rotate-180",
          )}
        />
      </button>

      {open && (
        <ul
          ref={listRef}
          role="listbox"
          tabIndex={-1}
          aria-activedescendant={
            activeIndex >= 0 ? `${id ?? "themed-select"}-opt-${activeIndex}` : undefined
          }
          onKeyDown={onListKey}
          className="absolute left-0 right-0 top-full z-30 mt-1.5 max-h-64 overflow-y-auto overscroll-contain rounded-[10px] border border-accent/40 bg-ink-850 py-1 shadow-2xl shadow-black/60 outline-none [scrollbar-color:rgba(183,90,68,0.6)_transparent] [scrollbar-width:thin]"
        >
          {options.map((o, i) => {
            const isSelected = o.value === value;
            const isActive = i === activeIndex;
            return (
              <li
                key={o.value}
                id={`${id ?? "themed-select"}-opt-${i}`}
                role="option"
                aria-selected={isSelected}
                onMouseEnter={() => setActiveIndex(i)}
                onMouseDown={(e) => {
                  e.preventDefault();
                  onChange(o.value);
                  setOpen(false);
                }}
                className={cn(
                  "flex cursor-pointer items-center justify-between gap-2 px-4 py-2.5 text-sm transition",
                  isActive
                    ? "bg-accent text-white"
                    : isSelected
                      ? "bg-white/[0.06] text-white"
                      : "text-white/80 hover:bg-white/[0.06]",
                )}
              >
                <span className="truncate">{o.label}</span>
                {isSelected && (
                  <Check aria-hidden className="h-4 w-4 shrink-0" />
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
