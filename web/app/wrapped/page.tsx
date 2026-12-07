"use client";

/* Resonance Wrapped — the wrappedfm web experience, one to one:
   loading screen with stages and quips, the full Remotion story,
   end screen with canvas share card and replay. Data comes from the
   resonance server instead of Last.fm (no landing form: the signed-in
   user is already known). Screen copy, quips, share card and donate
   block are wrappedfm's own. */

import { useRouter } from "next/navigation";
import Script from "next/script";
import { useCallback, useEffect, useRef, useState } from "react";

import { useAuth } from "@/lib/auth";
import { useApi } from "@/lib/use-api";
import { loadFilmAssets, artworkKey, type AssetItem, type FilmAssets } from "@/lib/film-assets";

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

type Screen = "loading" | "story" | "end";

const QUIPS = [
  "Rome wasn’t built in a day… and neither was your taste.",
  "Counting scrobbles. Judging none. Okay, judging a little.",
  "Your guilty pleasures are safe with us. Probably.",
  "Polishing your top 5 like they pay rent.",
  "Opening a year’s worth of 2am decisions…",
  "Sorting your phases — every single one of them.",
  "That one song you played 200 times and told no one about? Found it.",
  "Teaching the charts to read.",
  "Converting questionable decisions into beautiful graphs.",
  "Your repeat button called — it wants a credit.",
  "Bribing the genres to sit still for the radar.",
  "This is taking a while because your taste is… extensive.",
  "Yes, February really happened.",
  "Almost there — the receipt printer is warming up.",
];

const DONATIONS: [string, string][] = [
  ["BNB · BEP-20", "0xE0dcDc2f72970431Ab048f66B296ee89341F5F31"],
  ["SOL · Solana", "DRsMvhWLz46n7HLwXrE32sQGdymqCFxMZGi6vr68xY8g"],
  ["TRX · TRC-20", "TQd7H6RzZGGg9f5Tshx6nULbZovpRHypCK"],
  ["LTC · Litecoin", "ltc1qrhyhmm0cv33zrjct4w4e8j9c6z6x50jtr7wdal"],
];

function fmt(n: number): string {
  return Number(n || 0).toLocaleString("en-US");
}

export default function WrappedPage() {
  const { session } = useAuth();
  const router = useRouter();
  const [screen, setScreen] = useState<Screen>("loading");
  const [stage, setStage] = useState("Warming up the tape…");
  const [progress, setProgress] = useState(2);
  const [quip, setQuip] = useState(QUIPS[0]);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  const [endSub, setEndSub] = useState("");
  const [sharing, setSharing] = useState(false);
  const [copiedAddr, setCopiedAddr] = useState<string | null>(null);
  const dispatchedRef = useRef("");
  const filmRef = useRef<Record<string, unknown> | null>(null);

  useEffect(() => {
    if (session === null) router.replace("/login");
  }, [session, router]);

  const wrapped = useApi<Wrapped>(
    session ? `/api/v1/users/${session.username}/wrapped?period=year` : null,
  );
  const loves = useApi<{ items: unknown[] }>(
    session ? `/api/v1/users/${session.username}/loves` : null,
  );

  // Quips rotate while loading, never naming anything from the library.
  useEffect(() => {
    if (screen !== "loading") return;
    const pool = [...QUIPS];
    const id = window.setInterval(() => {
      if (!pool.length) pool.push(...QUIPS);
      setQuip(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
    }, 4000);
    return () => window.clearInterval(id);
  }, [screen, nonce]);

  // The film's faces, loaded only while this page is mounted (the
  // bundle itself ships no fonts).
  useEffect(() => {
    if (typeof document === "undefined") return;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href =
      "https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500;12..96,600;12..96,700;12..96,800&family=IBM+Plex+Mono:wght@400;500;600;700&family=Caveat:wght@500;600;700&display=swap";
    document.head.appendChild(link);
    return () => {
      if (link.parentNode === document.head) document.head.removeChild(link);
    };
  }, []);

  const buildFilmData = useCallback(
    (
      data: Wrapped,
      username: string,
      assets: FilmAssets,
      lovedCount: number,
      deepTracks: { artist: string; title: string; plays: number; album?: string }[],
    ): Record<string, unknown> => {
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
      const monthly =
        Array.isArray(data.monthly) && data.monthly.length === 12 ? data.monthly : new Array(12).fill(0);
      const total = data.total_plays || 0;
      const nightPlays = hourly.reduce((a, n, h) => a + ([23, 0, 1, 2, 3, 4].includes(h) ? n : 0), 0);
      const peakHour = hourly.indexOf(Math.max(0, ...hourly));
      const busiestDay = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"][
        weekday.indexOf(Math.max(0, ...weekday))
      ] ?? "—";
      const busiestMonthIdx = monthly.indexOf(Math.max(0, ...monthly));
      const months = [
        "January", "February", "March", "April", "May", "June",
        "July", "August", "September", "October", "November", "December",
      ];
      const ap = peakHour < 12 ? "AM" : "PM";
      const n = peakHour % 12 === 0 ? 12 : peakHour % 12;
      return {
        user: username,
        period: "Last 12 months",
        totalScrobbles: total,
        totalMinutes: data.minutes || 0,
        totalArtists: data.total_artists || 0,
        totalTracks: data.total_tracks || 0,
        totalAlbums: data.total_albums || 0,
        topArtists: data.top_artists.map((a) => ({
          name: a.artist,
          playcount: a.plays,
          art: assets.art[artworkKey(a.artist)]?.artistImage,
        })),
        topTracks: deepTracks.map((t) => ({
          artist: t.artist,
          title: t.title,
          playcount: t.plays,
          art: assets.art[artworkKey(t.artist, t.title)]?.cover,
          audio: assets.audio[artworkKey(t.artist, t.title)],
        })),
        topAlbums: data.top_albums.map((a) => ({
          artist: a.artist,
          title: a.album,
          playcount: a.plays,
          art: assets.art[artworkKey(a.artist, undefined, a.album)]?.cover,
        })),
        hourly,
        weekday,
        monthly,
        topGenres:
          assets.genres.length > 0
            ? assets.genres.map((g) => ({ name: g.name.toUpperCase(), count: g.count }))
            : [{ name: "YOUR SOUND", count: total || 1 }],
        stats: {
          avgPerDay: data.avg_daily_plays || 0,
          longestStreakDays: data.longest_streak || 0,
          peakHour: `${n} ${ap}`,
          totalHours: Math.round((data.minutes || 0) / 60),
          nightOwlPct: total > 0 ? Math.round((nightPlays / total) * 100) : 0,
          busiestDay,
          busiestMonth: busiestMonthIdx >= 0 ? months[busiestMonthIdx] : "—",
          lovedTracks: lovedCount,
          top5SharePct:
            total > 0
              ? Math.round(
                  (data.top_artists.slice(0, 5).reduce((a, b) => a + b.plays, 0) / total) * 100,
                )
              : 0,
          topGenreSharePct:
            assets.genres.length > 0 && total > 0
              ? Math.round((assets.genres[0].count / total) * 1000) / 10
              : 0,
        },
        generatedAt: new Date().toISOString(),
      };
    },
    [],
  );

  // Pipeline: wrapped → loves → covers+audio, one complete payload.
  // The bundle remounts on every update, so nothing dispatches twice.
  useEffect(() => {
    if (screen !== "loading" || !session) return;
    let live = true;
    const fail = (message: string) => {
      if (!live) return;
      setError(message);
    };
    (async () => {
      setStage("Reading your year…");
      setProgress(8);
      const fail = (message: string) => {
        if (live) setError(message);
      };
      const token = session.token;
      const apiGet = async <T,>(path: string): Promise<T> => {
        const res = await fetch(path, { headers: { authorization: `Bearer ${token}` } });
        if (!res.ok) throw new Error(`request failed: ${res.status}`);
        return (await res.json()) as T;
      };
      try {
        const [w, l, trackStats] = await Promise.all([
          apiGet<Wrapped>(`/api/v1/users/${session.username}/wrapped?period=year`),
          apiGet<{ items: unknown[] }>(`/api/v1/users/${session.username}/loves`),
          apiGet<{ items: { name: string; plays: number }[] }>(
            `/api/v1/users/${session.username}/stats/tracks`,
          ),
        ]);
        if (!live) return;
        // The wrapped top 5 is a teaser; the film's track chapters and
        // mixtape want depth, so pull the full top list. (The stats
        // endpoint carries no album pairing; art resolves without it.)
        const deepTracks = (trackStats.items ?? []).slice(0, 15).map((r) => {
          const sep = r.name.indexOf(" - ");
          const artist = sep === -1 ? "" : r.name.slice(0, sep);
          const title = sep === -1 ? r.name : r.name.slice(sep + 3);
          return { artist, title, plays: r.plays };
        }).filter((t) => t.artist && t.title);
        const items: AssetItem[] = [];
        for (const a of (w.top_artists ?? []).slice(0, 8)) items.push({ artist: a.artist });
        for (const t of deepTracks.slice(0, 12))
          items.push({ artist: t.artist, track: t.title, plays: t.plays });
        for (const a of (w.top_albums ?? []).slice(0, 5))
          items.push({ artist: a.artist, album: a.album });
        setStage("Matching artwork…");
        const assets = await loadFilmAssets(
          items,
          token,
          (done, total, phase) => {
            if (!live) return;
            if (phase.includes("audio")) {
              setStage("Cueing audio…");
              setProgress(70 + Math.round((28 * done) / Math.max(1, total)));
            } else {
              setStage("Matching artwork…");
              setProgress(20 + Math.round((50 * done) / Math.max(1, total)));
            }
          },
          60000,
        );
        if (!live) return;
        const film = buildFilmData(w, session.username, assets, l.items?.length ?? 0, deepTracks) as Record<
          string,
          unknown
        >;
        // Decode covers up front so artwork never pops in late.
        try {
          const seen = new Set<string>();
          const urls: string[] = [];
          for (const t of (film.topTracks as { art?: string }[]) ?? []) {
            if (typeof t.art === "string" && t.art && !seen.has(t.art)) {
              seen.add(t.art);
              urls.push(t.art);
            }
          }
          for (const a of (film.topAlbums as { art?: string }[]) ?? []) {
            if (typeof a.art === "string" && a.art && !seen.has(a.art)) {
              seen.add(a.art);
              urls.push(a.art);
            }
          }
          await Promise.all(
            urls.map(
              (u) =>
                new Promise<void>((resolve) => {
                  const img = new Image();
                  const to = window.setTimeout(() => resolve(), 8000);
                  img.onload = () => {
                    window.clearTimeout(to);
                    resolve();
                  };
                  img.onerror = () => {
                    window.clearTimeout(to);
                    resolve();
                  };
                  img.src = u;
                }),
            ),
          );
        } catch {
          /* preloading is best-effort */
        }
        if (!live) return;
        setProgress(100);
        filmRef.current = film;
        try {
          sessionStorage.setItem("wrappedfm-data", JSON.stringify({ data: film }));
        } catch {
          /* private mode: the event alone suffices */
        }
        let tries = 0;
        const id = window.setInterval(() => {
          const ready =
            (window as unknown as { __playerReady?: boolean }).__playerReady === true;
          if (!ready && tries++ < 40) return;
          window.clearInterval(id);
          if (!ready || !live) return;
          window.dispatchEvent(new CustomEvent("wrappedfm:data", { detail: { data: film } }));
          setScreen("story");
        }, 250);
      } catch (err) {
        fail(err instanceof Error ? err.message : "Something broke — try again?");
      }
    })();
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, screen, nonce]);

  // Film end → end screen with live stats.
  useEffect(() => {
    const onEnded = () => {
      const film = filmRef.current as {
        user?: string;
        totalScrobbles?: number;
        topArtists?: { name?: string }[];
      } | null;
      if (!film) return;
      setEndSub(
        `${film.user ?? ""} · ${fmt(film.totalScrobbles ?? 0)} scrobbles · top artist ${film.topArtists?.[0]?.name || "—"}`,
      );
      setScreen("end");
    };
    window.addEventListener("wrappedfm:ended", onEnded);
    return () => window.removeEventListener("wrappedfm:ended", onEnded);
  }, []);

  function closeStory() {
    window.dispatchEvent(new CustomEvent("wrappedfm:stop"));
    router.push("/dashboard");
  }

  function replay() {
    setScreen("story");
    window.dispatchEvent(new CustomEvent("wrappedfm:replay"));
  }

  function loadImage(url: string): Promise<HTMLImageElement | null> {
    return new Promise((resolve) => {
      if (!url) {
        resolve(null);
        return;
      }
      const img = new Image();
      img.crossOrigin = "anonymous";
      const to = window.setTimeout(() => resolve(null), 10000);
      img.onload = () => {
        window.clearTimeout(to);
        resolve(img);
      };
      img.onerror = () => {
        window.clearTimeout(to);
        resolve(null);
      };
      img.src = url;
    });
  }

  async function shareCard() {
    const film = filmRef.current as {
      user?: string;
      totalMinutes?: number;
      totalScrobbles?: number;
      topArtists?: { name?: string; playcount?: number }[];
      topTracks?: { title?: string; artist?: string; playcount?: number; art?: string }[];
      topGenres?: { name?: string; count?: number }[];
      stats?: { topGenreSharePct?: number };
    } | null;
    if (!film || sharing) return;
    setSharing(true);
    try {
      const W = 1080;
      const H = 1920;
      const cv = document.createElement("canvas");
      cv.width = W;
      cv.height = H;
      const cx = cv.getContext("2d");
      if (!cx) return;
      const pal = ["#FF4D00"];
      const accent = pal[0];
      cx.fillStyle = "#14100b";
      cx.fillRect(0, 0, W, H);
      const arts = (film.topTracks || []).slice(0, 3).map((t) => t.art);
      const imgs = await Promise.all((arts.filter(Boolean) as string[]).map(loadImage));
      const hero = imgs.find(Boolean);
      if (hero) {
        cx.save();
        try {
          cx.filter = "blur(70px) brightness(0.55)";
        } catch {
          /* older canvas */
        }
        cx.drawImage(hero, -100, -100, W + 200, W + 200);
        cx.restore();
      }
      const PAPER = "#F5EEE1";
      const MARGIN = 80;
      const MAXW = W - MARGIN * 2;
      const fitText = (
        text: string,
        base: number,
        min: number,
        weight: number,
        family: string,
        maxW = MAXW,
      ) => {
        let size = base;
        const set = (s: number) => {
          cx.font = `${weight} ${s}px ${family}`;
        };
        set(size);
        while (size > min && cx.measureText(text).width > maxW) {
          size -= 2;
          set(size);
        }
        if (cx.measureText(text).width <= maxW) return text;
        let s = text;
        while (s.length > 1 && cx.measureText(`${s}…`).width > maxW) s = s.slice(0, -1);
        return `${s}…`;
      };
      cx.fillStyle = PAPER;
      cx.textBaseline = "alphabetic";
      cx.font = '700 40px "IBM Plex Mono", monospace';
      cx.fillText("wrappedfm", 80, 130);
      cx.font = '800 150px "Bricolage Grotesque", sans-serif';
      cx.fillText("MY", 76, 330);
      cx.fillText("WRAPPED", 76, 480);
      cx.fillStyle = accent;
      cx.fillRect(80, 530, 320, 14);
      cx.fillStyle = PAPER;
      cx.fillText(fitText(`@${film.user} · Last 12 months`, 34, 22, 600, '"IBM Plex Mono", monospace'), 80, 600);
      const label = (k: string, yPos: number) => {
        cx.fillStyle = accent;
        cx.font = '700 30px "IBM Plex Mono", monospace';
        cx.fillText(k, 80, yPos);
      };
      const value = (v: string, yPos: number, size = 52) => {
        cx.fillStyle = PAPER;
        cx.fillText(fitText(v, size, 30, 800, '"Bricolage Grotesque", sans-serif'), 78, yPos);
      };
      label("#1 ARTIST", 740);
      value(
        `${film.topArtists?.[0]?.name || "—"} · ${fmt(film.topArtists?.[0]?.playcount ?? 0)} plays`,
        818,
      );
      label("TOP TRACKS", 900);
      (film.topTracks || []).slice(0, 3).forEach((t, i) => {
        cx.fillStyle = PAPER;
        const line = `${i + 1}. ${t.title || "—"} — ${t.artist || ""} · ${fmt(t.playcount ?? 0)} plays`;
        cx.font = '600 38px "IBM Plex Mono", monospace';
        cx.fillText(fitText(line, 38, 24, 600, '"IBM Plex Mono", monospace'), 80, 950 + i * 54);
      });
      label("TOP GENRE", 1120);
      // Resonance stores no genre catalog, so the share card honestly
      // reports none instead of the film's demo fallback.
      value("—", 1198);
      label("TIME IN", 1280);
      value(`${fmt(film.totalMinutes ?? 0)} minutes · ${fmt(film.totalScrobbles ?? 0)} scrobbles`, 1358);
      const tiles = imgs.filter(Boolean).slice(0, 3) as HTMLImageElement[];
      tiles.forEach((img, i) => {
        cx.drawImage(img, 80 + i * 320, 1400, 280, 280);
      });
      cx.fillStyle = PAPER;
      cx.font = '600 30px "IBM Plex Mono", monospace';
      cx.fillText("made with wrappedfm", 80, 1820);
      const blob: Blob | null = await new Promise((resolve) => cv.toBlob(resolve, "image/png"));
      if (!blob) return;
      const file = new File([blob], `wrappedfm-${film.user}.png`, { type: "image/png" });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: "My WrappedFM" });
      } else {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = file.name;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      }
    } catch {
      /* user cancelled the sheet, or canvas blocked — stay on the page */
    } finally {
      setSharing(false);
    }
  }

  async function copyAddr(addr: string) {
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(addr);
      else throw new Error("no clipboard");
      setCopiedAddr(addr);
    } catch {
      setCopiedAddr(`${addr} (select + copy)`);
    }
    window.setTimeout(() => setCopiedAddr(null), 1600);
  }

  if (!session) return null;

  return (
    <div id="wfm-phone">
      <style>{`
        #wfm-phone { width: 100%; max-width: 480px; min-height: 100dvh; margin-inline: auto; background: #14100b; color: #F5EEE1; position: relative; overflow: hidden; display: flex; flex-direction: column; font-family: "IBM Plex Mono", monospace; font-weight: 700; }
        #wfm-phone .screen { padding: 28px 24px 40px; display: flex; flex-direction: column; gap: 14px; flex: 1; }
        #wfm-phone .brand { font-weight: 700; letter-spacing: .02em; font-size: 15px; }
        #wfm-phone h1, #wfm-phone h2 { font-family: "Bricolage Grotesque", sans-serif; font-weight: 800; line-height: .95; margin: 10px 0 0; }
        #wfm-phone h1 { font-size: clamp(56px, 15vw, 84px); }
        #wfm-phone h2 { font-size: clamp(44px, 12vw, 64px); }
        #wfm-phone .accent { color: #FF4D00; }
        #wfm-phone .hand { font-family: "Caveat", cursive; font-size: 30px; color: #FF4D00; margin: 0; }
        #wfm-phone .mono { font-size: 14px; }
        #wfm-phone .dim { opacity: .6; font-size: 13px; }
        #wfm-phone .error { color: #E8394B; font-size: 13px; }
        #wfm-phone button { font-family: "Bricolage Grotesque", sans-serif; font-weight: 700; font-size: 19px; padding: 15px; border: 3px solid #181310; border-radius: 0; background: #FF4D00; color: #181310; cursor: pointer; box-shadow: 5px 5px 0 #181310; }
        #wfm-phone button:active { transform: translate(3px, 3px); box-shadow: 2px 2px 0 #181310; }
        #wfm-phone button.ghost { background: transparent; box-shadow: none; font-size: 16px; color: #F5EEE1; border-color: #F5EEE1; }
        #wfm-phone button:disabled { opacity: .6; cursor: wait; }
        #wfm-phone .spinner { width: 54px; height: 54px; border-radius: 50%; border: 6px solid rgba(245,238,225,.2); border-top-color: #FF4D00; animation: wfm-spin 1s linear infinite; margin: 30px auto 10px; }
        @keyframes wfm-spin { to { transform: rotate(360deg); } }
        #wfm-phone .loadbar { height: 8px; border: 2px solid #F5EEE1; border-radius: 6px; overflow: hidden; margin: 6px 0 2px; }
        #wfm-phone .loadfill { display: block; height: 100%; width: 0; background: #FF4D00; border-radius: 4px; transition: width .4s ease; }
        #wfm-phone .quip { text-align: center; min-height: 40px; max-width: 420px; font-style: italic; }
        #wfm-phone .story-full { position: relative; padding: 0; gap: 0; max-width: none; background: #000; flex: 1; display: flex; flex-direction: column; min-height: 60dvh; }
        #wfm-phone .story-top { display: flex; justify-content: space-between; align-items: center; padding: 14px 16px 10px; color: #F5EEE1; }
        #wfm-phone .story-top button { background: transparent; border: 2px solid #F5EEE1; color: #F5EEE1; box-shadow: none; padding: 6px 14px; font-size: 16px; }
        #wfm-phone .don-row { display: flex; align-items: center; gap: 8px; }
        #wfm-phone .don-row span { flex-shrink: 0; font-size: 12px; min-width: 108px; }
        #wfm-phone .don-row code { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; opacity: .75; }
        #wfm-phone .don-row button { padding: 6px 10px; font-size: 13px; flex-shrink: 0; }
        #wrapped-stage { position: relative; background: #000; overflow: hidden; flex: 1; min-height: 52dvh; }
        #wrapped-stage #player-root { width: 100%; aspect-ratio: 9 / 16; min-height: 52dvh; }
        #pp-btn { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); z-index: 3; width: 84px; height: 84px; border-radius: 50%; border: 2px solid rgba(255,255,255,.9); background: rgba(0,0,0,.55); color: #fff; font-size: 28px; cursor: pointer; animation: pp-in .25s ease; box-shadow: none; }
        #pp-btn:active { transform: translate(-50%, -50%) scale(.94); }
        @keyframes pp-in { from { opacity: 0; transform: translate(-50%, -50%) scale(.85); } to { opacity: 1; transform: translate(-50%, -50%) scale(1); } }
        #pp-tap { position: absolute; inset: 0; z-index: 1; cursor: pointer; }
        #pp-hint { position: absolute; left: 50%; bottom: 9%; transform: translateX(-50%); z-index: 3; font-family: monospace; font-size: 13px; letter-spacing: .08em; color: #fff; background: rgba(0,0,0,.55); padding: 6px 12px; border-radius: 999px; }
        @media (prefers-reduced-motion: reduce) {
          #wfm-phone .spinner { animation: none; }
        }
      `}</style>
      <Script src="/wrapped-player/player.js" strategy="afterInteractive" />

      {screen === "loading" && (
        <div className="screen">
          <p className="brand">wrappedfm</p>
          <div className="spinner" aria-hidden="true" />
          <p className="mono" style={{ textAlign: "center" }}>{stage}</p>
          <div className="loadbar" aria-hidden="true">
            <i className="loadfill" style={{ width: `${Math.min(99, progress)}%` }} />
          </div>
          <p className="quip">{quip}</p>
          <p className="dim" style={{ textAlign: "center" }}>Real work, ~1–2 min on first run. Cached after that.</p>
          {error && (
            <>
              <p className="error" role="alert">{error}</p>
              <button type="button" onClick={() => setNonce((n) => n + 1)}>Try again</button>
            </>
          )}
        </div>
      )}

      {/* The story (and its #player-root) always stays mounted: the
          bundle mounts on script load, and mounting it with no root in
          the DOM crashes it so no ready flag ever arrives. */}
      <div className="screen story-full" style={{ display: screen === "story" ? undefined : "none" }}>
        <div className="story-top">
          <span className="brand">wrappedfm</span>
          <button type="button" onClick={closeStory} aria-label="Close story">✕</button>
        </div>
        <div id="wrapped-stage">
          <div id="player-root" />
        </div>
      </div>

      {screen === "end" && (
        <div className="screen">
          <p className="brand">wrappedfm</p>
          <h2>THAT&apos;S YOUR YEAR</h2>
          <p className="mono">{endSub}</p>
          <button type="button" onClick={() => void shareCard()} disabled={sharing}>
            {sharing ? "Making card…" : "Share card"}
          </button>
          <button type="button" onClick={replay}>↻ Replay</button>
          <div>
            <p className="mono dim">LIKE THE WRAPPED? FUEL THE NEXT ONE ↓</p>
            <p className="mono dim">Donate crypto to keep WrappedFM running — servers and API costs add up, every coin helps.</p>
            {DONATIONS.map(([label, addr]) => (
              <div className="don-row" key={label}>
                <span className="mono">{label}</span>
                <code>{addr}</code>
                <button
                  type="button"
                  onClick={() => void copyAddr(addr)}
                >
                  {copiedAddr === addr ? "Copied" : copiedAddr?.startsWith(addr) ? "Select + copy" : "Copy"}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );

}
