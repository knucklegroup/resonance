"use client";

import { useEffect } from "react";

import { API_BASE } from "@/lib/api";

/**
 * Live now-playing updates over the server's SSE stream
 * (`nowplaying-name:<username>`, resolved server-side so the client never
 * needs the user id). Calls onUpdate the moment a publish lands, reconnects
 * with backoff when the stream drops, and refetches when the tab becomes
 * visible again. Replaces fixed-interval polling.
 */
export function useNowPlayingLive(
  username: string | null | undefined,
  token: string | null | undefined,
  onUpdate: () => void,
) {
  useEffect(() => {
    if (!username || !token) return;
    let stopped = false;
    let backoffMs = 1000;
    let timer: number | null = null;

    const connect = async () => {
      if (stopped) return;
      try {
        const res = await fetch(
          `${API_BASE}/api/v1/stream?topic=${encodeURIComponent(`nowplaying-name:${username}`)}`,
          {
            headers: { Authorization: `Bearer ${token}`, Accept: "text/event-stream" },
          },
        );
        if (!res.ok || !res.body) throw new Error(`stream failed: ${res.status}`);
        backoffMs = 1000;
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        for (;;) {
          const { value, done } = await reader.read();
          if (stopped) {
            void reader.cancel().catch(() => undefined);
            return;
          }
          buffer += decoder.decode(value, { stream: !done });
          let boundary = buffer.search(/\r?\n\r?\n/);
          while (boundary >= 0) {
            const frame = buffer.slice(0, boundary);
            const delimiter = buffer.match(/\r?\n\r?\n/)?.[0] ?? "\n\n";
            buffer = buffer.slice(boundary + delimiter.length);
            if (/^(event|data):/m.test(frame)) onUpdate();
            boundary = buffer.search(/\r?\n\r?\n/);
          }
          if (done) break;
        }
      } catch {
        // Fall through to reconnect below.
      }
      if (!stopped) {
        timer = window.setTimeout(() => {
          void connect();
        }, Math.min(backoffMs, 30_000));
        backoffMs *= 2;
      }
    };

    void connect();
    const onVisible = () => {
      if (document.visibilityState === "visible") onUpdate();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      if (timer !== null) window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [username, token, onUpdate]);
}
