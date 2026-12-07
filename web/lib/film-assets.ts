/**
 * Film payload assets: cover art (via the resonance metadata endpoint)
 * and 30s audio previews (via the iTunes Search API, which allows CORS)
 * for the embedded Wrapped film. One shot per period — the player bundle
 * remounts on every payload update, so progressive loading would restart
 * playback mid-film.
 */

export interface AssetItem {
  artist: string;
  track?: string | null;
  album?: string | null;
  plays?: number;
}

export interface GenreCount {
  name: string;
  count: number;
}

export interface ArtEntry {
  cover?: string;
  artistImage?: string;
}

export interface FilmAssets {
  art: Record<string, ArtEntry>;
  audio: Record<string, string>;
  /** Listening-weighted top genres (plays summed per iTunes genre). */
  genres: GenreCount[];
}

export function artworkKey(artist: string, track?: string | null, album?: string | null): string {
  return `${artist}|||${track ?? ""}|||${album ?? ""}`;
}

function norm(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function headliner(artist: string): string {
  return artist.split(/&|feat\.?|ft\.?|,|×|✕|、|，/i)[0] ?? artist;
}

interface ItunesTrack {
  trackName?: unknown;
  artistName?: unknown;
  previewUrl?: unknown;
  primaryGenreName?: unknown;
}

/** Verified-correct iTunes match: preview URL plus catalog genre. */
export interface PreviewMatch {
  url: string | null;
  genre: string | null;
}

/**
 * Pick the preview whose title and artist both check out. Title match runs
 * BOTH directions: scrobbles carry packaging the catalog drops ("Home
 * (feat. …)" vs catalog "Home") and vice versa. Conservative on purpose:
 * a wrong song with sound is worse than a silent chapter.
 */
export function matchPreview(
  artist: string,
  track: string,
  results: ItunesTrack[],
): string | null {
  return matchPreviewFull(artist, track, results)?.url ?? null;
}

function matchPreviewFull(
  artist: string,
  track: string,
  results: ItunesTrack[],
): PreviewMatch | null {
  const wantTitle = new Set(norm(track).split(" ").filter(Boolean));
  if (wantTitle.size === 0) return null;
  const wantHead = norm(headliner(artist)).split(" ").filter((w) => w.length > 2);
  const covers = (a: Set<string>, b: Set<string>) =>
    [...a].every((w) => b.has(w)) || [...b].every((w) => a.has(w));
  for (const r of results) {
    if (typeof r.trackName !== "string" || typeof r.artistName !== "string") continue;
    const gotTitle = new Set(norm(r.trackName).split(" ").filter(Boolean));
    if (!covers(wantTitle, gotTitle)) continue;
    const gotArtist = new Set(norm(r.artistName).split(" ").filter(Boolean));
    const artistOk =
      wantHead.length === 0 || wantHead.some((w) => gotArtist.has(w) || [...gotArtist].some((g) => g.includes(w) || w.includes(g)));
    if (!artistOk) continue;
    return {
      url: typeof r.previewUrl === "string" && r.previewUrl.startsWith("https://") ? r.previewUrl : null,
      genre: typeof r.primaryGenreName === "string" && r.primaryGenreName.trim() ? r.primaryGenreName.trim() : null,
    };
  }
  return null;
}

async function fetchJson(url: string, token: string | null, ms: number): Promise<unknown> {
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), ms);
  try {
    const headers: Record<string, string> = { accept: "application/json" };
    if (token) headers.authorization = `Bearer ${token}`;
    const res = await fetch(url, { headers, signal: ctrl.signal });
    if (!res.ok) return null;
    return (await res.json()) as unknown;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function loadFilmAssets(
  items: AssetItem[],
  token: string | null,
  onProgress: (done: number, total: number, phase: string) => void,
  timeoutMs = 45000,
): Promise<FilmAssets> {
  const art: Record<string, ArtEntry> = {};
  const audio: Record<string, string> = {};
  let done = 0;
  const total = items.length * 2;
  const tick = (phase: string) => {
    done += 1;
    onProgress(done, total, phase);
  };
  const jobs: Promise<void>[] = items.map(async (item) => {
    const key = artworkKey(item.artist, item.track, item.album);
    const qp = new URLSearchParams({ artist: item.artist });
    if (item.track) qp.set("track", item.track);
    if (item.album) qp.set("album", item.album);
    const hit = (await fetchJson(`/api/v1/metadata/artwork?${qp}`, token, 12000)) as {
      cover?: { url?: string };
      artist_image?: { url?: string };
    } | null;
    const entry: ArtEntry = {};
    if (typeof hit?.cover?.url === "string") entry.cover = hit.cover.url;
    if (typeof hit?.artist_image?.url === "string") entry.artistImage = hit.artist_image.url;
    if (entry.cover || entry.artistImage) art[key] = entry;
    tick("Fetching covers");
  });
  const deadline = new Promise<void>((resolve) => {
    window.setTimeout(resolve, timeoutMs);
  });
  await Promise.race([Promise.allSettled(jobs), deadline]);
  onProgress(total, total, "Cueing audio");
  const genrePlays = new Map<string, number>();
  const audioJobs: Promise<void>[] = items
    .filter((i) => i.track)
    .slice(0, 12)
    .map(async (item) => {
      const qp = new URLSearchParams({
        term: `${item.artist} ${item.track}`,
        entity: "song",
        limit: "5",
      });
      const hit = (await fetchJson(`https://itunes.apple.com/search?${qp}`, null, 10000)) as {
        results?: ItunesTrack[];
      } | null;
      const match = matchPreviewFull(item.artist, item.track ?? "", hit?.results ?? []);
      if (match?.url) audio[artworkKey(item.artist, item.track, null)] = match.url;
      // Genre rides the same verified match: only a correctly identified
      // song contributes its catalog genre, weighted by its plays.
      if (match?.genre && (item.plays ?? 0) > 0) {
        genrePlays.set(match.genre, (genrePlays.get(match.genre) ?? 0) + (item.plays ?? 0));
      }
    });
  await Promise.race([Promise.allSettled(audioJobs), deadline]);
  const genres: GenreCount[] = [...genrePlays.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || (a.name < b.name ? -1 : 1))
    .slice(0, 8);
  return { art, audio, genres };
}
