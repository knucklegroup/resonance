"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import Script from "next/script";

import { useAuth } from "@/lib/auth";
import { useApi } from "@/lib/use-api";
import { siteUrl } from "@/lib/site";
import { useArtworks } from "@/lib/use-artwork";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

export interface Wrapped {
  total_plays: number;
  minutes: number;
  total_artists: number;
  total_tracks: number;
  total_albums: number;
  days_active: number;
  avg_daily_plays: number;
  longest_streak: number;
  streak_days: number;
  new_artists: number;
  top_artists: { artist: string; plays: number }[];
  top_tracks: { artist: string; track: string; plays: number }[];
  top_albums: { artist: string; album: string; plays: number }[];
  listening_clock: number[][];
  monthly: number[];
}

type Period = "month" | "year" | "all";

const PERIODS = [
  { id: "month", label: "Month" },
  { id: "year", label: "Year" },
  { id: "all", label: "All time" },
] as const;

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const PLAYER_SCRIPT = "/wrapped-player/player.js";

function hourLabel(h: number): string {
  const ap = h < 12 ? "AM" : "PM";
  const n = h % 12 === 0 ? 12 : h % 12;
  return `${n} ${ap}`;
}

export default function WrappedPage() {
  const { session } = useAuth();
  const router = useRouter();
  const [period, setPeriod] = useState<Period>("year");
  const [copied, setCopied] = useState(false);
  const [artStatus, setArtStatus] = useState("");
  const dispatchedRef = useRef("");

  useEffect(() => {
    if (session === null) router.replace("/login");
  }, [session, router]);

  const wrapped = useApi<Wrapped>(
    session ? `/api/v1/users/${session.username}/wrapped?period=${period}` : null,
  );
  const loves = useApi<{ items: unknown[] }>(
    session ? `/api/v1/users/${session.username}/loves` : null,
  );
  const data = wrapped.data;

  // Cover art for the film's top entries, fetched once per period so the
  // bundle gets a single complete payload (it remounts on every update).
  const artItems = useMemo(() => {
    if (!data) return [];
    const items: { artist: string; track?: string | null; album?: string | null }[] = [];
    for (const a of data.top_artists.slice(0, 8)) items.push({ artist: a.artist });
    for (const t of data.top_tracks.slice(0, 8)) items.push({ artist: t.artist, track: t.track });
    for (const a of data.top_albums.slice(0, 5)) items.push({ artist: a.artist, album: a.album });
    return items;
  }, [data]);
  const art = useArtworks(artItems, session?.token ?? null);
  const artKey = (artist: string, track?: string | null, album?: string | null) =>
    `${artist}|||${track ?? ""}|||${album ?? ""}`;

  const filmData = useMemo(() => {
    if (!data || !session) return null;
    const hourly = Array.from({ length: 24 }, (_, h) =>
      (data.listening_clock[h] ?? []).reduce<number>(
        (a, b) => a + (typeof b === "number" ? b : 0),
        0,
      ),
    );
    const weekday = Array.from(
      { length: 7 },
      (_, d) => hourly.reduce((a, n, h) => a + (typeof data.listening_clock[h]?.[d] === "number" ? data.listening_clock[h][d] : 0), 0),
    );
    const monthly = Array.isArray(data.monthly) && data.monthly.length === 12 ? data.monthly : new Array(12).fill(0);
    const total = data.total_plays || 0;
    const nightPlays = hourly.reduce((a, n, h) => a + ([23, 0, 1, 2, 3, 4].includes(h) ? n : 0), 0);
    const peakHour = hourly.indexOf(Math.max(0, ...hourly));
    const busiestDay = WEEKDAYS[weekday.indexOf(Math.max(0, ...weekday))] ?? "—";
    const busiestMonthIdx = monthly.indexOf(Math.max(0, ...monthly));
    return {
      user: session.username,
      period: period === "all" ? "All time" : period === "year" ? "Last 12 months" : "Last 30 days",
      totalScrobbles: total,
      totalMinutes: data.minutes || 0,
      totalArtists: data.total_artists || 0,
      totalTracks: data.total_tracks || 0,
      totalAlbums: data.total_albums || 0,
      topArtists: data.top_artists.map((a) => ({
        name: a.artist,
        playcount: a.plays,
        art: art[artKey(a.artist)]?.artist_image?.url,
      })),
      topTracks: data.top_tracks.map((t) => ({
        artist: t.artist,
        title: t.track,
        playcount: t.plays,
        art: art[artKey(t.artist, t.track)]?.cover?.url,
      })),
      topAlbums: data.top_albums.map((a) => ({
        artist: a.artist,
        title: a.album,
        playcount: a.plays,
        art: art[artKey(a.artist, undefined, a.album)]?.cover?.url,
      })),
      hourly,
      weekday,
      monthly,
      topGenres: [],
      stats: {
        avgPerDay: data.avg_daily_plays || 0,
        longestStreakDays: data.longest_streak || 0,
        peakHour: hourLabel(peakHour),
        totalHours: Math.round((data.minutes || 0) / 60),
        nightOwlPct: total > 0 ? Math.round((nightPlays / total) * 100) : 0,
        busiestDay,
        busiestMonth: busiestMonthIdx >= 0 ? MONTHS[busiestMonthIdx] : "—",
        lovedTracks: 0,
        top5SharePct: total > 0 ? Math.round((data.top_artists.slice(0, 5).reduce((a, b) => a + b.plays, 0) / total) * 100) : 0,
        topGenreSharePct: 0,
      },
      generatedAt: new Date().toISOString(),
    };
  }, [data, session, art, period]);

  // Hand the film one complete payload: the bundle remounts on every
  // update, so progressive art would restart playback mid-film. Delivery
  // waits for the bundle's own ready flag — dispatching on script load
  // alone races its mount — and primes sessionStorage, which the bundle
  // also reads on (re)mount.
  useEffect(() => {
    if (!filmData || !session || loves.loading) return;
    const key = `${session.username}:${period}:${filmData.totalScrobbles}`;
    if (dispatchedRef.current === key) return;
    const withLoves = {
      ...filmData,
      stats: { ...filmData.stats, lovedTracks: loves.data?.items.length ?? 0 },
    };
    let tries = 0;
    const id = window.setInterval(() => {
      const ready =
        (window as unknown as { __playerReady?: boolean }).__playerReady === true;
      if (!ready && tries++ < 40) return;
      window.clearInterval(id);
      if (!ready) return;
      try {
        sessionStorage.setItem("wrappedfm-data", JSON.stringify({ data: withLoves }));
      } catch {
        /* private mode: the event alone suffices */
      }
      window.dispatchEvent(new CustomEvent("wrappedfm:data", { detail: { data: withLoves } }));
      dispatchedRef.current = key;
    }, 250);
    return () => window.clearInterval(id);
  }, [filmData, loves.data, loves.loading, session, period]);

  useEffect(() => {
    setArtStatus("");
    dispatchedRef.current = "";
  }, [period]);

  if (!session) return null;

  const embedSnippet = `<img src="${siteUrl()}/user/${session.username}/playback.svg" alt="Now playing on resonance" />`;

  async function copyEmbed() {
    try {
      await navigator.clipboard.writeText(embedSnippet);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard unavailable */
    }
  }

  function replay() {
    window.dispatchEvent(new Event("wrappedfm:replay"));
  }

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-4 sm:gap-6">
      <link
        rel="stylesheet"
        href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500;12..96,600;12..96,700;12..96,800&family=IBM+Plex+Mono:wght@400;500;600;700&family=Caveat:wght@500;600;700&display=swap"
      />
      <style>{`
        #wrapped-stage { position: relative; width: min(100%, 420px); margin-inline: auto; background: #000; border-radius: 12px; overflow: hidden; }
        #wrapped-stage #player-root { width: 100%; aspect-ratio: 9 / 16; }
        #pp-btn { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); z-index: 3; width: 84px; height: 84px; border-radius: 50%; border: 2px solid rgba(255,255,255,.9); background: rgba(0,0,0,.55); color: #fff; font-size: 28px; cursor: pointer; animation: pp-in .25s ease; }
        #pp-btn:active { transform: translate(-50%, -50%) scale(.94); }
        @keyframes pp-in { from { opacity: 0; transform: translate(-50%, -50%) scale(.85); } to { opacity: 1; transform: translate(-50%, -50%) scale(1); } }
        #pp-tap { position: absolute; inset: 0; z-index: 1; cursor: pointer; }
        #pp-hint { position: absolute; left: 50%; bottom: 9%; transform: translateX(-50%); z-index: 3; font-family: monospace; font-size: 13px; letter-spacing: .08em; color: #fff; background: rgba(0,0,0,.55); padding: 6px 12px; border-radius: 999px; }
      `}</style>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
            Your Wrapped
          </p>
          <h1 className="font-heading text-2xl font-bold sm:text-3xl">A year in listening</h1>
        </div>
        <ToggleGroup
          className="justify-start"
          size="sm"
          spacing={1}
          value={[period]}
          onValueChange={(v) => {
            if (v[0]) setPeriod(v[0] as typeof period);
          }}
          aria-label="Wrapped period"
        >
          <ToggleGroupItem value="month" className="h-9 px-4 text-sm">
            Month
          </ToggleGroupItem>
          <ToggleGroupItem value="year" className="h-9 px-4 text-sm">
            Year
          </ToggleGroupItem>
          <ToggleGroupItem value="all" className="h-9 px-4 text-sm">
            All time
          </ToggleGroupItem>
        </ToggleGroup>
      </div>

      {wrapped.loading || !data ? (
        <div className="flex flex-col gap-3">
          <Skeleton className="mx-auto aspect-[9/16] w-full max-w-[420px] rounded-xl" />
        </div>
      ) : (
        <>
          <div id="wrapped-stage">
            <div id="player-root" />
          </div>
          <Script src="/wrapped-player/player.js" strategy="afterInteractive" />
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Button size="sm" variant="outline" onClick={replay}>
              Replay film
            </Button>
            <Button size="sm" variant="outline" onClick={() => void copyEmbed()}>
              {copied ? "Copied!" : "Copy embed code"}
            </Button>
          </div>
          <p className="text-center text-xs text-muted-foreground">
            The full Wrapped film, scored with your resonance library. Tap the sides to skip
            chapters. Genre chapter uses demo data — resonance doesn&apos;t track genres.
          </p>
          {wrapped.error && (
            <p className="text-center text-sm text-destructive">Couldn&apos;t load Wrapped: {wrapped.error}</p>
          )}
        </>
      )}
    </div>
  );
}
