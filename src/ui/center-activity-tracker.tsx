"use client";

import { useEffect, useRef } from "react";
import type { CenterActivityKind } from "@/db/schema";

type ClientActivity = Exclude<CenterActivityKind, "application-launch">;

export function sendCenterActivity(
  kind: ClientActivity,
  target: string,
  version = "",
) {
  // The LAN portal can run on HTTP, where crypto.randomUUID is unavailable.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  const id = [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join("-");
  const send = () =>
    fetch("/api/stats/center-activity", {
      method: "POST",
      headers: { "content-type": "application/json", "x-qnexus-activity": "1" },
      body: JSON.stringify({ id, kind, target, version }),
      keepalive: true,
    });
  void send()
    .then((response) => {
      if (response.status >= 500) return send();
    }, send)
    .catch(() => {});
}

export function CenterActivityTracker({
  kind,
  target = "",
  version = "",
}: {
  kind: Exclude<ClientActivity, "course-complete">;
  target?: string;
  version?: string;
}) {
  const lastTracked = useRef("");
  useEffect(() => {
    const key = `${kind}:${target}:${version}`;
    function recordVisible() {
      if (document.visibilityState !== "visible" || lastTracked.current === key)
        return;
      lastTracked.current = key;
      sendCenterActivity(kind, target, version);
    }
    recordVisible();
    document.addEventListener("visibilitychange", recordVisible);
    return () =>
      document.removeEventListener("visibilitychange", recordVisible);
  }, [kind, target, version]);
  return null;
}
