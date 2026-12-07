/* Resonance Wrapped — share-card kit. One 1080x1350 card per film
   scene, drawn on canvas from the same film payload the player gets.
   One system for all cards: ink ground, paper type, ember accent, real
   artwork blurred into the backdrop, small wordmark header, no giant
   headings. The receipt card is the single exception: paper ground,
   ink type, like the film's receipt scene. */

export interface CardArtist {
  name?: string;
  playcount?: number;
  art?: string;
}

export interface CardTrack {
  artist?: string;
  title?: string;
  playcount?: number;
  art?: string;
}

export interface CardAlbum {
  artist?: string;
  title?: string;
  playcount?: number;
  art?: string;
}

export interface CardGenre {
  name?: string;
  count?: number;
}

export interface CardStats {
  avgPerDay?: number;
  longestStreakDays?: number;
  peakHour?: string;
  totalHours?: number;
  nightOwlPct?: number;
  busiestDay?: string;
  busiestMonth?: string;
  lovedTracks?: number;
  top5SharePct?: number;
  topGenreSharePct?: number;
}

export interface CardFilm {
  user?: string;
  period?: string;
  totalScrobbles?: number;
  totalMinutes?: number;
  totalArtists?: number;
  totalTracks?: number;
  totalAlbums?: number;
  topArtists?: CardArtist[];
  topTracks?: CardTrack[];
  topAlbums?: CardAlbum[];
  monthly?: number[];
  topGenres?: CardGenre[];
  stats?: CardStats;
}

export const SCENE_CARDS: { id: string; label: string; kicker: string }[] = [
  { id: "intro", label: "Year", kicker: "01 · Overture" },
  { id: "minutes", label: "Minutes", kicker: "02 · The total" },
  { id: "months", label: "Months", kicker: "03 · The year" },
  { id: "artist", label: "Top artist", kicker: "04 · Number one" },
  { id: "artists", label: "Artists", kicker: "05 · Hall of fame" },
  { id: "tracks", label: "Tracks", kicker: "06 · On rotation" },
  { id: "albums", label: "Albums", kicker: "07 · Record wall" },
  { id: "genres", label: "Genres", kicker: "08 · All the sounds" },
  { id: "clock", label: "Clock", kicker: "09 · The clock" },
  { id: "receipt", label: "Receipt", kicker: "10 · The receipt" },
  { id: "outro", label: "Sign-off", kicker: "11 · Sign-off" },
];

export const CARD_W = 1080;
export const CARD_H = 1350;

const INK = "#14100b";
const PAPER = "#F5EEE1";
const EMBER = "#FF4D00";
const DIM = "rgba(245,238,225,0.62)";
const FAINT = "rgba(245,238,225,0.14)";
const MARGIN = 84;
const MAXW = CARD_W - MARGIN * 2;
const FOOT_Y = 1280;

const DISPLAY = '"Bricolage Grotesque", sans-serif';
const MONO = '"IBM Plex Mono", monospace';

export function fmtNum(n: number | undefined | null): string {
  return (typeof n === "number" && Number.isFinite(n) ? Math.round(n) : 0).toLocaleString("en-US");
}

function loadImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!url) {
      resolve(null);
      return;
    }
    const img = new Image();
    // Anonymous CORS: pixel readback (toBlob) taints the canvas when any
    // drawn image lacks CORS headers, so require them up front. Artwork
    // hosts (iTunes, Deezer CDN) serve `Access-Control-Allow-Origin: *`;
    // anything else fails closed here and stays out of the card.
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

/** Preload every artwork URL the cards may draw, keyed by URL. */
export async function loadCardArt(film: CardFilm): Promise<Map<string, HTMLImageElement>> {
  const urls = new Set<string>();
  for (const a of film.topArtists ?? []) if (a.art) urls.add(a.art);
  for (const t of film.topTracks ?? []) if (t.art) urls.add(t.art);
  for (const a of film.topAlbums ?? []) if (a.art) urls.add(a.art);
  const out = new Map<string, HTMLImageElement>();
  await Promise.all(
    [...urls].slice(0, 15).map(async (u) => {
      const img = await loadImage(u);
      if (img) out.set(u, img);
    }),
  );
  return out;
}

function fitText(
  cx: CanvasRenderingContext2D,
  text: string,
  base: number,
  min: number,
  weight: number,
  family: string,
  maxW = MAXW,
): string {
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
}

function drawCover(
  cx: CanvasRenderingContext2D,
  img: HTMLImageElement | null | undefined,
  x: number,
  y: number,
  s: number,
): void {
  if (img) {
    cx.drawImage(img, x, y, s, s);
  } else {
    cx.fillStyle = FAINT;
    cx.fillRect(x, y, s, s);
  }
}

/** Blurred artwork backdrop + dark scrim so paper type always reads. */
function backdrop(cx: CanvasRenderingContext2D, img: HTMLImageElement | null | undefined): void {
  cx.fillStyle = INK;
  cx.fillRect(0, 0, CARD_W, CARD_H);
  if (img) {
    cx.save();
    try {
      cx.filter = "blur(60px) brightness(0.5)";
    } catch {
      /* older canvas */
    }
    cx.drawImage(img, -120, -120, CARD_W + 240, CARD_W + 240);
    cx.restore();
    cx.fillStyle = "rgba(20,16,11,0.5)";
    cx.fillRect(0, 0, CARD_W, CARD_H);
  }
}

function header(cx: CanvasRenderingContext2D, film: CardFilm): void {
  cx.textBaseline = "alphabetic";
  cx.textAlign = "left";
  cx.fillStyle = PAPER;
  cx.font = `700 34px ${MONO}`;
  cx.fillText("wrappedfm", MARGIN, 116);
  cx.fillStyle = DIM;
  cx.font = `600 28px ${MONO}`;
  const right = `@${film.user ?? "you"} · ${film.period ?? "Last 12 months"}`;
  cx.textAlign = "right";
  cx.fillText(fitText(cx, right, 28, 18, 600, MONO, 560), CARD_W - MARGIN, 116);
  cx.textAlign = "left";
}

function kicker(cx: CanvasRenderingContext2D, text: string, y: number): void {
  cx.fillStyle = EMBER;
  cx.font = `700 30px ${MONO}`;
  cx.fillText(text.toUpperCase(), MARGIN, y);
}

function footer(cx: CanvasRenderingContext2D, ink = false): void {
  cx.fillStyle = ink ? "rgba(20,16,11,0.6)" : DIM;
  cx.font = `600 26px ${MONO}`;
  cx.fillText("made with resonance scrobbles · wrappedfm", MARGIN, FOOT_Y);
}

function headline(
  cx: CanvasRenderingContext2D,
  text: string,
  y: number,
  base: number,
  color: string = PAPER,
): string {
  cx.fillStyle = color;
  const line = fitText(cx, text, base, 40, 800, DISPLAY);
  cx.font = `800 ${base}px ${DISPLAY}`;
  // Re-measure: fitText leaves the font at the fitted size.
  cx.fillText(line, MARGIN - 4, y);
  return line;
}

function statRow(
  cx: CanvasRenderingContext2D,
  label: string,
  value: string,
  y: number,
): void {
  cx.fillStyle = EMBER;
  cx.font = `700 28px ${MONO}`;
  cx.fillText(label.toUpperCase(), MARGIN, y);
  cx.fillStyle = PAPER;
  cx.font = `800 54px ${DISPLAY}`;
  cx.fillText(fitText(cx, value, 54, 30, 800, DISPLAY), MARGIN - 2, y + 66);
}

function listRow(
  cx: CanvasRenderingContext2D,
  rank: string,
  title: string,
  sub: string,
  y: number,
  thumb?: HTMLImageElement | null,
): void {
  if (thumb) {
    drawCover(cx, thumb, MARGIN, y - 96, 120);
  }
  const x = thumb ? MARGIN + 150 : MARGIN;
  cx.fillStyle = EMBER;
  cx.font = `700 28px ${MONO}`;
  cx.fillText(rank, x, y - 62);
  cx.fillStyle = PAPER;
  cx.font = `800 44px ${DISPLAY}`;
  cx.fillText(fitText(cx, title, 44, 24, 800, DISPLAY, MAXW - (x - MARGIN) - 200), x - 2, y);
  cx.fillStyle = DIM;
  cx.font = `600 28px ${MONO}`;
  cx.textAlign = "right";
  cx.fillText(sub, CARD_W - MARGIN, y);
  cx.textAlign = "left";
}

function bars(
  cx: CanvasRenderingContext2D,
  entries: { label: string; value: number }[],
  y: number,
  rowH: number,
  maxBarW: number,
): void {
  const max = Math.max(1, ...entries.map((e) => e.value));
  entries.forEach((e, i) => {
    const ry = y + i * rowH;
    cx.fillStyle = PAPER;
    cx.font = `700 30px ${MONO}`;
    cx.fillText(fitText(cx, e.label.toUpperCase(), 30, 18, 700, MONO, 300), MARGIN, ry);
    cx.fillStyle = FAINT;
    cx.fillRect(MARGIN + 330, ry - 26, maxBarW, 22);
    cx.fillStyle = EMBER;
    cx.fillRect(MARGIN + 330, ry - 26, Math.max(8, (e.value / max) * maxBarW), 22);
  });
}

type Renderer = (cx: CanvasRenderingContext2D, film: CardFilm, imgs: Map<string, HTMLImageElement>) => void;
const img = (imgs: Map<string, HTMLImageElement>, url?: string): HTMLImageElement | undefined =>
  url ? imgs.get(url) : undefined;

const renderIntro: Renderer = (cx, film, imgs) => {
  backdrop(cx, img(imgs, film.topTracks?.[0]?.art));
  header(cx, film);
  kicker(cx, "01 · Overture", 210);
  cx.fillStyle = PAPER;
  cx.font = `800 230px ${DISPLAY}`;
  cx.fillText(fmtNum(film.totalScrobbles), MARGIN - 8, 470);
  cx.fillStyle = EMBER;
  cx.font = `700 44px ${MONO}`;
  cx.fillText("SCROBBLES", MARGIN, 540);
  const stats: [string, string][] = [
    ["MINUTES", fmtNum(film.totalMinutes)],
    ["ARTISTS", fmtNum(film.totalArtists)],
    ["TRACKS", fmtNum(film.totalTracks)],
  ];
  stats.forEach(([label, value], i) => {
    const x = MARGIN + i * 300;
    cx.fillStyle = EMBER;
    cx.font = `700 28px ${MONO}`;
    cx.fillText(label, x, 680);
    cx.fillStyle = PAPER;
    cx.font = `800 72px ${DISPLAY}`;
    cx.fillText(value, x - 2, 770);
  });
  cx.fillStyle = DIM;
  cx.font = `600 30px ${MONO}`;
  cx.fillText(
    fitText(cx, `top artist ${film.topArtists?.[0]?.name ?? "—"} · top track ${film.topTracks?.[0]?.title ?? "—"}`, 30, 18, 600, MONO),
    MARGIN,
    900,
  );
  footer(cx);
};

const renderMinutes: Renderer = (cx, film, imgs) => {
  backdrop(cx, img(imgs, film.topArtists?.[0]?.art));
  header(cx, film);
  kicker(cx, "02 · The total", 210);
  cx.fillStyle = PAPER;
  cx.font = `800 230px ${DISPLAY}`;
  cx.fillText(fmtNum(film.totalMinutes), MARGIN - 8, 470);
  cx.fillStyle = EMBER;
  cx.font = `700 44px ${MONO}`;
  cx.fillText("MINUTES", MARGIN, 540);
  statRow(cx, "Hours immersed", fmtNum(film.stats?.totalHours), 700);
  statRow(cx, "Plays per day", `${fmtNum(film.stats?.avgPerDay)}`, 830);
  statRow(cx, "Loved tracks", fmtNum(film.stats?.lovedTracks), 960);
  footer(cx);
};

const MONTH_NAMES = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];

const renderMonths: Renderer = (cx, film, imgs) => {
  backdrop(cx, img(imgs, film.topAlbums?.[0]?.art));
  header(cx, film);
  kicker(cx, "03 · The year", 210);
  const monthly = Array.isArray(film.monthly) && film.monthly.length === 12 ? film.monthly : new Array(12).fill(0);
  const max = Math.max(1, ...monthly);
  const base = 950;
  const top = 420;
  const slotW = MAXW / 12;
  const barW = Math.min(56, slotW - 18);
  monthly.forEach((v, i) => {
    const h = Math.max(6, ((v / max) * (base - top)));
    const x = MARGIN + i * slotW + (slotW - barW) / 2;
    cx.fillStyle = i === monthly.indexOf(max) && v > 0 ? EMBER : "rgba(245,238,225,0.35)";
    cx.fillRect(x, base - h, barW, h);
    cx.fillStyle = DIM;
    cx.font = `700 28px ${MONO}`;
    cx.textAlign = "center";
    cx.fillText(MONTH_NAMES[i], MARGIN + i * slotW + slotW / 2, base + 48);
    cx.textAlign = "left";
  });
  cx.fillStyle = PAPER;
  cx.font = `800 64px ${DISPLAY}`;
  cx.fillText(fitText(cx, `busiest: ${film.stats?.busiestMonth ?? "—"}`, 64, 30, 800, DISPLAY), MARGIN - 2, 1080);
  footer(cx);
};

const renderArtist: Renderer = (cx, film, imgs) => {
  const a = film.topArtists?.[0];
  backdrop(cx, img(imgs, a?.art));
  header(cx, film);
  kicker(cx, "04 · Number one", 210);
  drawCover(cx, img(imgs, a?.art), MARGIN, 260, 380);
  cx.fillStyle = EMBER;
  cx.font = `700 30px ${MONO}`;
  cx.fillText("YOUR #1 ARTIST", MARGIN, 730);
  headline(cx, a?.name ?? "—", 850, 120);
  cx.fillStyle = PAPER;
  cx.font = `800 64px ${DISPLAY}`;
  cx.fillText(`${fmtNum(a?.playcount)} plays`, MARGIN - 2, 950);
  cx.fillStyle = DIM;
  cx.font = `600 30px ${MONO}`;
  cx.fillText(
    fitText(cx, `top 5 artists are ${film.stats?.top5SharePct ?? 0}% of everything`, 30, 18, 600, MONO),
    MARGIN,
    1020,
  );
  footer(cx);
};

const renderArtists: Renderer = (cx, film, imgs) => {
  backdrop(cx, img(imgs, film.topArtists?.[0]?.art));
  header(cx, film);
  kicker(cx, "05 · Hall of fame", 210);
  (film.topArtists ?? []).slice(0, 5).forEach((a, i) => {
    listRow(cx, `#${i + 1}`, a.name ?? "—", `${fmtNum(a.playcount)} plays`, 400 + i * 168, img(imgs, a.art));
  });
  footer(cx);
};

const renderTracks: Renderer = (cx, film, imgs) => {
  const hero = film.topTracks?.[0];
  backdrop(cx, img(imgs, hero?.art));
  header(cx, film);
  kicker(cx, "06 · On rotation", 210);
  drawCover(cx, img(imgs, hero?.art), MARGIN, 250, 300);
  cx.fillStyle = EMBER;
  cx.font = `700 30px ${MONO}`;
  cx.fillText("#1 MOST PLAYED", MARGIN, 640);
  headline(cx, hero?.title ?? "—", 740, 96);
  cx.fillStyle = DIM;
  cx.font = `600 30px ${MONO}`;
  cx.fillText(
    fitText(cx, `${hero?.artist ?? "—"} · ${fmtNum(hero?.playcount)} plays`, 30, 18, 600, MONO),
    MARGIN,
    800,
  );
  (film.topTracks ?? []).slice(1, 5).forEach((t, i) => {
    cx.fillStyle = PAPER;
    cx.font = `600 32px ${MONO}`;
    cx.fillText(
      fitText(cx, `${i + 2}. ${t.title ?? "—"} — ${t.artist ?? ""} · ${fmtNum(t.playcount)}`, 32, 20, 600, MONO),
      MARGIN,
      890 + i * 56,
    );
  });
  footer(cx);
};

const renderAlbums: Renderer = (cx, film, imgs) => {
  const hero = film.topAlbums?.[0];
  backdrop(cx, img(imgs, hero?.art));
  header(cx, film);
  kicker(cx, "07 · Record wall", 210);
  drawCover(cx, img(imgs, hero?.art), MARGIN, 260, 400);
  headline(cx, hero?.title ?? "—", 770, 96);
  cx.fillStyle = DIM;
  cx.font = `600 30px ${MONO}`;
  cx.fillText(
    fitText(cx, `${hero?.artist ?? "—"} · ${fmtNum(hero?.playcount)} plays`, 30, 18, 600, MONO),
    MARGIN,
    830,
  );
  (film.topAlbums ?? []).slice(1, 5).forEach((a, i) => {
    drawCover(cx, img(imgs, a?.art), MARGIN + i * 225, 900, 190);
  });
  footer(cx);
};

const renderGenres: Renderer = (cx, film, imgs) => {
  backdrop(cx, img(imgs, film.topTracks?.[1]?.art ?? film.topTracks?.[0]?.art));
  header(cx, film);
  kicker(cx, "08 · All the sounds", 210);
  headline(cx, film.topGenres?.[0]?.name ?? "YOUR SOUND", 360, 110);
  bars(
    cx,
    (film.topGenres ?? []).slice(0, 6).map((g) => ({ label: g.name ?? "—", value: g.count ?? 0 })),
    470,
    108,
    MAXW - 350,
  );
  cx.fillStyle = DIM;
  cx.font = `600 30px ${MONO}`;
  cx.fillText(
    fitText(cx, `top genre is ${film.stats?.topGenreSharePct ?? 0}% of your year`, 30, 18, 600, MONO),
    MARGIN,
    1150,
  );
  footer(cx);
};

const renderClock: Renderer = (cx, film, imgs) => {
  backdrop(cx, img(imgs, film.topArtists?.[1]?.art ?? film.topArtists?.[0]?.art));
  header(cx, film);
  kicker(cx, "09 · The clock", 210);
  statRow(cx, "Peak hour", film.stats?.peakHour ?? "—", 380);
  statRow(cx, "Busiest day", film.stats?.busiestDay ?? "—", 510);
  statRow(cx, "Night owl share", `${film.stats?.nightOwlPct ?? 0}%`, 640);
  statRow(cx, "Longest streak", `${fmtNum(film.stats?.longestStreakDays)} days`, 770);
  statRow(cx, "Avg per day", fmtNum(film.stats?.avgPerDay), 900);
  footer(cx);
};

const renderReceipt: Renderer = (cx, film) => {
  const RECEIPT_INK = "#181310";
  cx.fillStyle = PAPER;
  cx.fillRect(0, 0, CARD_W, CARD_H);
  cx.textAlign = "center";
  cx.fillStyle = RECEIPT_INK;
  cx.font = `800 54px ${DISPLAY}`;
  cx.fillText("RESONANCE WRAPPED", CARD_W / 2, 130);
  cx.font = `600 28px ${MONO}`;
  cx.fillText(`@${film.user ?? "you"} · ${film.period ?? "Last 12 months"}`, CARD_W / 2, 178);
  cx.textAlign = "left";
  const dash = (y: number) => {
    cx.fillStyle = "rgba(20,16,11,0.35)";
    for (let x = MARGIN; x < CARD_W - MARGIN; x += 18) cx.fillRect(x, y, 9, 2);
  };
  dash(220);
  (film.topTracks ?? []).slice(0, 8).forEach((t, i) => {
    const y = 285 + i * 74;
    cx.fillStyle = RECEIPT_INK;
    cx.font = `700 30px ${MONO}`;
    cx.fillText(
      fitText(cx, `${i + 1}. ${t.title ?? "—"} — ${t.artist ?? ""}`, 30, 18, 700, MONO, 640),
      MARGIN,
      y,
    );
    cx.textAlign = "right";
    cx.fillText(`${fmtNum(t.playcount)}`, CARD_W - MARGIN, y);
    cx.textAlign = "left";
  });
  dash(285 + 8 * 74 - 20);
  cx.font = `700 30px ${MONO}`;
  cx.fillText(`TOTAL  ${fmtNum(film.totalScrobbles)} scrobbles`, MARGIN, 285 + 8 * 74 + 40);
  cx.fillText(`TIME   ${fmtNum(film.totalMinutes)} minutes`, MARGIN, 285 + 8 * 74 + 86);
  cx.textAlign = "center";
  cx.font = `600 26px ${MONO}`;
  cx.fillStyle = "rgba(20,16,11,0.6)";
  cx.fillText("thanks for listening · made with resonance scrobbles", CARD_W / 2, FOOT_Y);
  cx.textAlign = "left";
};

const renderOutro: Renderer = (cx, film, imgs) => {
  backdrop(cx, img(imgs, film.topTracks?.[0]?.art));
  header(cx, film);
  kicker(cx, "11 · Sign-off", 210);
  cx.fillStyle = PAPER;
  cx.font = `800 150px ${DISPLAY}`;
  cx.fillText("THAT'S", MARGIN - 6, 470);
  cx.fillText("YOUR YEAR", MARGIN - 6, 620);
  cx.fillStyle = EMBER;
  cx.fillRect(MARGIN, 660, 320, 14);
  statRow(cx, "Top artist", film.topArtists?.[0]?.name ?? "—", 800);
  statRow(cx, "Top track", film.topTracks?.[0]?.title ?? "—", 930);
  statRow(cx, "Top genre", film.topGenres?.[0]?.name ?? "—", 1060);
  footer(cx);
};

const RENDERERS: Record<string, Renderer> = {
  intro: renderIntro,
  minutes: renderMinutes,
  months: renderMonths,
  artist: renderArtist,
  artists: renderArtists,
  tracks: renderTracks,
  albums: renderAlbums,
  genres: renderGenres,
  clock: renderClock,
  receipt: renderReceipt,
  outro: renderOutro,
};

/** Draw one scene card. Waits for display fonts so canvas type matches the film. */
export async function renderSceneCard(id: string, film: CardFilm): Promise<Blob> {
  const render = RENDERERS[id];
  if (!render) throw new Error(`unknown scene card: ${id}`);
  try {
    await document.fonts.ready;
  } catch {
    /* system faces fallback */
  }
  const imgs = await loadCardArt(film);
  const cv = document.createElement("canvas");
  cv.width = CARD_W;
  cv.height = CARD_H;
  const cx = cv.getContext("2d");
  if (!cx) throw new Error("canvas unavailable");
  render(cx, film, imgs);
  const blob: Blob | null = await new Promise((resolve) => cv.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("card render failed");
  return blob;
}

/** Share one card image (system sheet where available) or download it. */
export async function shareCardBlob(blob: Blob, filename: string, title: string): Promise<"shared" | "downloaded"> {
  const file = new File([blob], filename, { type: "image/png" });
  try {
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title });
      return "shared";
    }
    throw new Error("no system share");
  } catch {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    return "downloaded";
  }
}

/** Share every scene card: one multi-file sheet where supported, else serial downloads. */
export async function shareAllSceneCards(film: CardFilm): Promise<"shared" | "downloaded"> {
  const blobs = await Promise.all(SCENE_CARDS.map((s) => renderSceneCard(s.id, film)));
  const files = blobs.map((blob, i) => new File([blob], `wrapped-${film.user ?? "you"}-${SCENE_CARDS[i].id}.png`, { type: "image/png" }));
  try {
    if (navigator.canShare?.({ files })) {
      await navigator.share({ files, title: "My Wrapped scenes" });
      return "shared";
    }
    throw new Error("no system share");
  } catch {
    for (const file of files) {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(file);
      a.download = file.name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      await new Promise((resolve) => window.setTimeout(resolve, 400));
    }
    return "downloaded";
  }
}
