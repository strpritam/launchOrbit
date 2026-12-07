"use client";

import { useEffect } from "react";
import type { ReactNode } from "react";

function sendEvent(startupId: string, eventType: "product_view" | "outbound_click") {
  const eventId = window.crypto.randomUUID();
  void fetch("/api/analytics/events", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ event_id: eventId, startup_id: startupId, event_type: eventType }),
    keepalive: true,
  });
}

export function StartupTracking({ startupId, enabled }: { startupId: string; enabled: boolean }) {
  useEffect(() => {
    if (!enabled) return;
    const key = `launchorbit-view:${startupId}`;
    if (window.sessionStorage.getItem(key)) return;
    window.sessionStorage.setItem(key, "1");
    sendEvent(startupId, "product_view");
  }, [enabled, startupId]);

  return null;
}

export function TrackedWebsiteLink({ startupId, href, children, enabled }: { startupId: string; href: string; children: ReactNode; enabled: boolean }) {
  return <a className="button-outline" href={href} target="_blank" rel="noreferrer" onClick={() => { if (enabled) sendEvent(startupId, "outbound_click"); }}>{children}</a>;
}