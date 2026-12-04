"use client";

import { useEffect } from "react";
import { trackActivity, type ActivityEvent } from "@/lib/activity";

/**
 * Records one visit for Your Match when the page it sits on is shown — a
 * programme page, for instance. Renders nothing.
 */
export function TrackActivity({ event }: { event: Omit<ActivityEvent, "at"> }) {
  const key = `${event.k}:${event.slug ?? ""}`;
  useEffect(() => {
    trackActivity(event);
    // Once per page shown; the event's fields do not change while it is up.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return null;
}
