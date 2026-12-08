"use client";

import { useEffect, useRef, useState, type RefObject } from "react";

const EASE = "cubic-bezier(.22,.61,.36,1)";
const MS = 340;

/**
 * Drag for a panel that comes up from the foot of a phone's screen, like a
 * profile sheet in an app: swipe up on it to open it to the full screen,
 * swipe down to bring it back to its own height and, where `onClose` is
 * given, swipe it down from there to close it.
 *
 * Every bottom popup uses this (BottomSheet, and the forms that slide up on a
 * phone), so they all move the same way. A new one gets it with one line:
 *
 *   const expanded = useSheetDrag(panelRef, { onClose });
 *
 * and, when `expanded`, square top corners in place of its rounded ones.
 *
 * What it leaves alone, so it never fights the content:
 * - a list inside the panel that is scrolled down: a swipe scrolls it;
 * - once the panel fills the screen, a swipe up scrolls its content;
 * - a sideways swipe (a step's picture), and a touch on a form field;
 * - a screen from `sm` up, where these popups sit in the middle.
 *
 * Phones only, touch only. It sets the panel's height inline while dragging
 * and hands it back once the panel has settled at its own height.
 */
export function useSheetDrag(
  panelRef: RefObject<HTMLElement | null>,
  { onClose, enabled = true }: { onClose?: () => void; enabled?: boolean } = {},
) {
  const [expanded, setExpanded] = useState(false);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const panel = panelRef.current;
    if (!panel || !enabled) return;
    setExpanded(false);

    let mode: "idle" | "pending" | "drag" | "skip" = "idle";
    let isExpanded = false;
    /** The list under the finger, if any (null: the header, or no list). */
    let scroller: HTMLElement | null = null;
    let startX = 0, startY = 0, startH = 0, lastY = 0, lastT = 0, vel = 0;
    /** The panel's own height, to come back to from the full screen. */
    let naturalH = 0;
    let timer = 0;

    const fullH = () => window.visualViewport?.height ?? window.innerHeight;
    const setH = (h: number, animate: boolean) => {
      panel.style.transition = animate ? `height ${MS}ms ${EASE}, border-radius ${MS}ms ${EASE}` : "none";
      panel.style.maxHeight = "none";
      panel.style.height = `${h}px`;
    };
    /** Back to sizing itself once it has settled at its own height. */
    const release = () => {
      if (isExpanded) return;
      panel.style.height = "";
      panel.style.maxHeight = "";
      panel.style.transition = "";
    };
    const settle = (h: number, then?: () => void) => {
      setH(h, true);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => then?.(), MS + 10);
    };
    const setFull = (v: boolean) => {
      isExpanded = v;
      setExpanded(v);
    };

    /** The nearest list that scrolls, between the finger and the panel. */
    const scrollerOf = (el: HTMLElement | null) => {
      for (let n = el; n && n !== panel.parentElement; n = n.parentElement) {
        const oy = getComputedStyle(n).overflowY;
        if ((oy === "auto" || oy === "scroll") && n.scrollHeight > n.clientHeight + 1) return n;
        if (n === panel) break;
      }
      return null;
    };

    const onStart = (e: TouchEvent) => {
      const target = e.target as HTMLElement;
      if (
        e.touches.length !== 1 ||
        !window.matchMedia("(max-width: 639px)").matches ||
        target.closest('input, select, textarea, [contenteditable], [role="listbox"]')
      ) {
        mode = "skip";
        return;
      }
      const t = e.touches[0];
      startX = t.clientX;
      startY = lastY = t.clientY;
      lastT = e.timeStamp;
      vel = 0;
      scroller = scrollerOf(target);
      startH = panel.getBoundingClientRect().height;
      if (!isExpanded && !panel.style.height) naturalH = startH;
      mode = "pending";
    };

    const onMove = (e: TouchEvent) => {
      if (mode === "idle" || mode === "skip") return;
      const t = e.touches[0];
      if (mode === "pending") {
        const dx = t.clientX - startX;
        const dy = t.clientY - startY;
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        if (Math.abs(dx) > Math.abs(dy)) {
          mode = "skip";
          return;
        }
        // No list under the finger (the header, or content that fits):
        // always drag. A list: up opens the panel to the full screen (once
        // full, up scrolls); down drags only from the list's top, so
        // scrolling back up is never caught.
        const atTop = !scroller || scroller.scrollTop <= 0;
        const take = !scroller || (dy < 0 ? !isExpanded && atTop : atTop);
        if (!take) {
          mode = "skip";
          return;
        }
        mode = "drag";
        startY = lastY = t.clientY;
        lastT = e.timeStamp;
      }
      e.preventDefault();
      vel = (t.clientY - lastY) / Math.max(1, e.timeStamp - lastT);
      lastY = t.clientY;
      lastT = e.timeStamp;
      setH(Math.max(60, Math.min(fullH(), startH - (t.clientY - startY))), false);
    };

    const onEnd = () => {
      if (mode !== "drag") {
        mode = "idle";
        return;
      }
      mode = "idle";
      const h = panel.getBoundingClientRect().height;
      const max = fullH();
      const nat = naturalH || startH;
      if (isExpanded) {
        // From the full screen: a swipe down brings it back to its height.
        if (vel > 0.35 || h < max - 90) {
          setFull(false);
          settle(nat, release);
        } else settle(max);
      } else if (vel < -0.35 || h > nat + 60) {
        setFull(true);
        settle(max);
      } else if (closeRef.current && (vel > 0.5 || h < nat - 110)) {
        // Swiped down from its own height: closes, as its X does.
        settle(0, () => closeRef.current?.());
      } else {
        settle(nat, release);
      }
    };

    // While open at the full screen, it keeps to the screen as it turns.
    const onResize = () => {
      if (isExpanded) setH(fullH(), false);
    };

    panel.addEventListener("touchstart", onStart, { passive: true });
    panel.addEventListener("touchmove", onMove, { passive: false });
    panel.addEventListener("touchend", onEnd);
    panel.addEventListener("touchcancel", onEnd);
    window.addEventListener("resize", onResize);
    return () => {
      window.clearTimeout(timer);
      panel.removeEventListener("touchstart", onStart);
      panel.removeEventListener("touchmove", onMove);
      panel.removeEventListener("touchend", onEnd);
      panel.removeEventListener("touchcancel", onEnd);
      window.removeEventListener("resize", onResize);
    };
  }, [panelRef, enabled]);

  return expanded;
}
