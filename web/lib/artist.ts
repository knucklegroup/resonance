/**
 * Artist profile pipeline for the web, mirroring the Android ArtistRepository
 * stages: Deezer identity, then parallel top tracks (+iTunes fallback),
 * releases (+iTunes fallback), related artists, and archival facts
 * (MusicBrainz + Wikidata in parallel, merged with Wikidata priority).
 * All providers allow browser CORS; failures degrade to partial profiles.
 */

export interface ArtistTrack {
  title: string;
  preview?: string | null;
  art?: string | null;
  durationMs?: number | null;
}

export interface ArtistRelease {
  title: string;
  art?: string | null;
  year?: number | null;
  kind?: string | null;
}

export interface RelatedArtist {
  name: string;
  art?: string | null;
}

export interface ArtistFacts {
  facts: string[];
  genres: string[];
  bio?: string | null;
  realName?: string | null;
  hometown?: string | null;
  knownAs?: string | null;
  birthDate?: string | null;
  deathDate?: string | null;
}

export type ArtistLoadState = "loading" | "partial" | "complete" | "offline" | "error" | "not-found";

export interface ArtistProfile {
  name: string;
  imageUrl?: string | null;
  fanCount?: number | null;
  albumCount?: number | null;
  deezerId?: number | null;
  topTracks: ArtistTrack[];
  releases: ArtistRelease[];
  related: RelatedArtist[];
  facts: ArtistFacts;
  loadState: ArtistLoadState;
  statusMessage?: string | null;
}

export function blankProfile(name: string): ArtistProfile {
  return {
    name,
    topTracks: [],
    releases: [],
    related: [],
    facts: { facts: [], genres: [] },
    loadState: "loading",
  };
}

function norm(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function headliner(artist: string): string {
  return artist.split(/&|feat\.?|ft\.|,|×|✕|、|，/i)[0]?.trim() || artist.trim();
}

function creditMembers(credit: string): string[] {
  const folded = norm(credit)
    .replace(/[×✕✖＆、]/g, "&")
    .replace(/ x /g, " & ");
  const base = folded
    .split(/[,/&;]/)
    .map((m) => m.trim())
    .filter((m) => m.length >= 3);
  // Hyphenated stage names are one member spelled two ways
  // ("Vishal-Shekhar" vs catalog "Vishal & Shekhar").
  const parts = base.flatMap((m) =>
    m.split(/[-–—]/).map((p) => p.trim()).filter((p) => p.length >= 3 && p.length < m.length),
  );
  return [...new Set([...base, ...parts])];
}

function sharesMember(a: string, b: string): boolean {
  const ma = creditMembers(a);
  if (ma.length === 0) return false;
  const mb = new Set(creditMembers(b));
  return ma.some((m) => mb.has(m));
}

export function sameArtist(a: string, b: string): boolean {
  const x = norm(a);
  const y = norm(b);
  if (!x || !y) return false;
  return x === y || x.includes(y) || y.includes(x) || sharesMember(a, b);
}

/** Junk-tag blocklist ported from the Android GenreFilter. */
const NON_MUSICAL = new Set(
  [
    "bollywood", "tollywood", "kollywood", "mollywood", "sandalwood",
    "filmi", "film", "film composer", "film music", "film score",
    "films/games", "hindi film music", "indian film music", "soundtrack",
    "soundtracks", "movie soundtrack", "original soundtrack",
    "original motion picture soundtrack", "motion picture soundtrack",
    "background score", "ost", "score", "indian", "regional indian",
    "desi", "world", "world music", "worldwide", "hindi", "tamil",
    "telugu", "punjabi", "marathi", "bengali", "malayalam", "kannada",
    "pakistani", "american", "british", "canadian", "australian",
    "korean", "japanese", "playback", "playback singer", "singer",
    "vocalist", "composer", "music director", "lyricist", "songwriter",
    "musician", "male vocalists", "female vocalists", "seen live",
    "favorite", "favorites", "favourites", "compilation", "various artists",
  ].map((s) => s.toLowerCase()),
);

const DECADE_RE = /^\d{2,4}s?$/;

export function cleanGenre(raw: string | null | undefined, artist = "", track = ""): string | null {
  const trimmed = (raw ?? "").trim();
  if (!trimmed || trimmed === "null") return null;
  const lower = trimmed.toLowerCase();
  if (lower.startsWith("mb_")) return null;
  if (NON_MUSICAL.has(lower)) return null;
  if (DECADE_RE.test(lower)) return null;
  if (lower.includes("soundtrack") || lower.includes("motion picture") || lower.includes("film music")) {
    return null;
  }
  const want = norm(`${artist} ${track}`);
  if (want && (lower === want || norm(lower) === want)) return null;
  return trimmed
    .split(" ")
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w))
    .join(" ");
}

const ARTIST_WORDS = [
  "singer", "musician", "composer", "band", "duo", "trio", "rapper",
  "songwriter", "music", "artist", "vocalist", "lyricist", "disc jockey",
  "record producer", "playback", "orchestra", "ensemble", "pianist",
  "guitarist", "violinist", "drummer",
];

export function looksLikeArtistDescription(description: string): boolean {
  const desc = description.toLowerCase();
  if (!desc.trim()) return false;
  if (desc.includes("discography") || desc.includes("filmography") || desc.includes("list of")) {
    return false;
  }
  if (/\bdj\b/.test(desc)) return true;
  return ARTIST_WORDS.some((w) => desc.includes(w));
}

export function pickBestEntityId(
  name: string,
  candidates: { id: string; label: string; matchText?: string; description: string }[],
): string | null {
  const wanted = norm(name).replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
  if (!wanted) return null;
  const compact = wanted.replace(/ /g, "");
  let loose: string | null = null;
  for (const c of candidates) {
    const id = c.id.trim();
    if (!id || !looksLikeArtistDescription(c.description)) continue;
    const terms = [c.label, c.matchText ?? ""].map((t) =>
      norm(t).replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim(),
    );
    if (terms.some((t) => t && (t === wanted || t.replace(/ /g, "") === compact))) return id;
    if (loose === null && terms.some((t) => t && (t.includes(wanted) || wanted.includes(t)))) {
      loose = id;
    }
  }
  return loose;
}

/** Wikidata `+1983-03-15T00:00:00Z` or MusicBrainz `1983-03-15`/`1983-03`/`1983` → kept precision. */
export function normalizeIsoDate(raw: string | null | undefined, precision = 11): string | null {
  const clean = (raw ?? "").trim();
  if (!clean || clean === "null") return null;
  const m = /^[+]?(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?/.exec(clean);
  if (!m) return null;
  const year = parseInt(m[1], 10);
  if (!(year >= 1800 && year <= 2100)) return null;
  const month = m[2] ? parseInt(m[2], 10) : null;
  const day = m[3] ? parseInt(m[3], 10) : null;
  if (precision >= 11 && month !== null && day !== null && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
    const d = new Date(Date.UTC(year, month - 1, day));
    if (d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day) {
      return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
  }
  if (precision >= 10 && month !== null && month >= 1 && month <= 12) {
    return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}`;
  }
  return `${String(year).padStart(4, "0")}`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function formatIsoDate(iso: string | null | undefined): string | null {
  const clean = (iso ?? "").trim();
  if (!clean) return null;
  const full = /^(\d{4})-(\d{2})-(\d{2})$/.exec(clean);
  if (full) {
    const d = new Date(Date.UTC(+full[1], +full[2] - 1, +full[3]));
    if (d.getUTCFullYear() === +full[1] && d.getUTCMonth() === +full[2] - 1) {
      return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
    }
    return null;
  }
  const ym = /^(\d{4})-(\d{2})$/.exec(clean);
  if (ym) {
    const m = +ym[2];
    if (m >= 1 && m <= 12) return `${MONTHS[m - 1]} ${ym[1]}`;
    return null;
  }
  return /^\d{4}$/.test(clean) ? clean : null;
}

function fullYearsBetween(fromIso: string, to: Date): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(fromIso);
  if (!m) return null;
  let age = to.getUTCFullYear() - +m[1];
  const monthNow = to.getUTCMonth() + 1;
  const dayNow = to.getUTCDate();
  if (monthNow < +m[2] || (monthNow === +m[2] && dayNow < +m[3])) age -= 1;
  return age;
}

export function formatBirthDetail(birthDate: string | null | undefined, deathDate: string | null | undefined, today = new Date()): string | null {
  const formatted = formatIsoDate(birthDate);
  if (!formatted) return null;
  if (deathDate) return formatted;
  if (birthDate && /^\d{4}-\d{2}-\d{2}$/.test(birthDate)) {
    const age = fullYearsBetween(birthDate, today);
    if (age !== null && age >= 1 && age <= 130) return `${formatted} (Age ${age})`;
  }
  return formatted;
}

const BIO_REAL_NAME_RE = /^([^,(]{2,60}?)\s*,\s*(?:also\s+)?(?:popularly\s+|better\s+|widely\s+)?known\s+(?:professionally|mononymously|popularly|simply)?\s*as\b/i;

function pickDistinctRealName(candidate: string | null | undefined, stageName: string): string | null {
  const clean = (candidate ?? "").trim();
  if (!clean || clean === "null") return null;
  if (norm(clean) === norm(stageName) || !norm(clean)) return null;
  return clean;
}

export function extractRealNameFromBio(bio: string | null | undefined, stageName: string): string | null {
  const cleanBio = (bio ?? "").trim();
  if (!cleanBio) return null;
  const m = BIO_REAL_NAME_RE.exec(cleanBio);
  if (!m) return null;
  return pickDistinctRealName(m[1], stageName);
}

function datePrecision(iso: string | null | undefined): number {
  if (!iso || !iso.trim()) return 0;
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return 3;
  if (/^\d{4}-\d{2}$/.test(iso)) return 2;
  if (/^\d{4}$/.test(iso)) return 1;
  return 0;
}

function pickMorePreciseDate(preferred: string | null | undefined, fallback: string | null | undefined): string | null {
  return datePrecision(preferred) >= datePrecision(fallback) ? (preferred ?? fallback ?? null) : (fallback ?? null);
}

function isLifespanFact(fact: string): boolean {
  return (
    fact.startsWith("Born ") || fact.startsWith("Formed ") || fact.startsWith("Died ") || fact.startsWith("Disbanded ")
  );
}

export function mergeFacts(musicBrainz: ArtistFacts, wikidata: ArtistFacts): ArtistFacts {
  const pick = (a?: string | null, b?: string | null) => {
    const x = (a ?? "").trim();
    if (x) return x;
    const y = (b ?? "").trim();
    return y || null;
  };
  const bio = pick(wikidata.bio, musicBrainz.bio);
  const realName = pick(wikidata.realName, musicBrainz.realName);
  const hometown = pick(wikidata.hometown, musicBrainz.hometown);
  const knownAs = pick(wikidata.knownAs, musicBrainz.knownAs);
  const birthDate = pickMorePreciseDate(wikidata.birthDate, musicBrainz.birthDate);
  const deathDate = pickMorePreciseDate(wikidata.deathDate, musicBrainz.deathDate);
  const rawLifespan = [...musicBrainz.facts.filter(isLifespanFact), ...wikidata.facts.filter(isLifespanFact)];
  const lifespan = [...new Set(rawLifespan)].filter((f) => !(birthDate && (f.startsWith("Born ") || f.startsWith("Died "))));
  const mbNotes = bio ? [] : musicBrainz.facts.filter((f) => !isLifespanFact(f));
  return {
    facts: [...new Set([...lifespan, ...mbNotes])],
    genres: musicBrainz.genres.length > 0 ? musicBrainz.genres : wikidata.genres,
    bio,
    realName,
    hometown,
    knownAs,
    birthDate,
    deathDate,
  };
}

async function fetchJson(url: string, ms = 12000, headers: Record<string, string> = {}): Promise<unknown | null> {
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(url, { headers: { accept: "application/json", ...headers }, signal: ctrl.signal });
    if (!res.ok) return null;
    return (await res.json()) as unknown;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

interface DeezerArtistHit {
  id?: number;
  name?: string;
  picture_xl?: string;
  picture_big?: string;
  nb_fan?: number;
  nb_album?: number;
}

async function deezerArtistSearch(name: string): Promise<DeezerArtistHit[]> {
  const hit = (await fetchJson(
    `https://api.deezer.com/search/artist?q=${encodeURIComponent(name)}&limit=5`,
  )) as { data?: DeezerArtistHit[] } | null;
  return Array.isArray(hit?.data) ? hit.data : [];
}

export function pickBestDeezerArtist(name: string, hits: DeezerArtistHit[]): DeezerArtistHit | null {
  let loose: DeezerArtistHit | null = null;
  for (const hit of hits) {
    if (typeof hit.name !== "string") continue;
    if (!sameArtist(name, hit.name)) {
      // Headliner fallback: a collab credit rarely exists as one entry.
      if (norm(headliner(name)) && sameArtist(headliner(name), hit.name) && loose === null) loose = hit;
      continue;
    }
    return hit;
  }
  return loose;
}

async function deezerArtistDetail(id: number): Promise<DeezerArtistHit | null> {
  const hit = (await fetchJson(`https://api.deezer.com/artist/${id}`)) as DeezerArtistHit | null;
  return hit && typeof hit === "object" ? hit : null;
}

async function deezerTop(id: number): Promise<ArtistTrack[]> {
  const hit = (await fetchJson(`https://api.deezer.com/artist/${id}/top?limit=15`)) as {
    data?: { title?: string; preview?: string; duration?: number; album?: { cover_xl?: string; cover_big?: string } }[];
  } | null;
  const rows = Array.isArray(hit?.data) ? hit.data : [];
  return rows
    .filter((t) => typeof t.title === "string" && t.title)
    .map((t) => ({
      title: t.title as string,
      preview: typeof t.preview === "string" ? t.preview : null,
      art: t.album?.cover_xl || t.album?.cover_big || null,
      durationMs: typeof t.duration === "number" ? t.duration * 1000 : null,
    }));
}

async function deezerAlbums(id: number): Promise<ArtistRelease[]> {
  const hit = (await fetchJson(`https://api.deezer.com/artist/${id}/albums?limit=30`)) as {
    data?: { title?: string; cover_xl?: string; cover_big?: string; release_date?: string; record_type?: string }[];
  } | null;
  const rows = Array.isArray(hit?.data) ? hit.data : [];
  const seen = new Set<string>();
  const out: ArtistRelease[] = [];
  for (const a of rows) {
    if (typeof a.title !== "string" || !a.title || seen.has(norm(a.title))) continue;
    seen.add(norm(a.title));
    out.push({
      title: a.title,
      art: a.cover_xl || a.cover_big || null,
      year: typeof a.release_date === "string" ? parseInt(a.release_date.slice(0, 4), 10) || null : null,
      kind: typeof a.record_type === "string" ? a.record_type : null,
    });
    if (out.length >= 12) break;
  }
  return out;
}

async function deezerRelated(id: number): Promise<RelatedArtist[]> {
  const hit = (await fetchJson(`https://api.deezer.com/artist/${id}/related?limit=12`)) as {
    data?: { name?: string; picture_medium?: string }[];
  } | null;
  const rows = Array.isArray(hit?.data) ? hit.data : [];
  return rows
    .filter((a) => typeof a.name === "string" && a.name)
    .slice(0, 12)
    .map((a) => ({ name: a.name as string, art: a.picture_medium || null }));
}

async function itunesSongs(name: string): Promise<ArtistTrack[]> {
  const hit = (await fetchJson(
    `https://itunes.apple.com/search?term=${encodeURIComponent(name)}&entity=song&attribute=artistTerm&limit=15`,
  )) as { results?: { trackName?: string; artistName?: string; previewUrl?: string; artworkUrl100?: string }[] } | null;
  const rows = Array.isArray(hit?.results) ? hit.results : [];
  const want = norm(headliner(name)).split(" ").filter((w) => w.length > 2);
  return rows
    .filter((t) => {
      if (typeof t.trackName !== "string" || !t.trackName || typeof t.artistName !== "string") return false;
      if (want.length === 0) return true;
      const got = new Set(norm(t.artistName).split(" "));
      return want.some((w) => got.has(w) || [...got].some((g) => g.includes(w) || w.includes(g)));
    })
    .slice(0, 10)
    .map((t) => ({
      title: t.trackName as string,
      preview: typeof t.previewUrl === "string" ? t.previewUrl : null,
      art: typeof t.artworkUrl100 === "string" ? t.artworkUrl100.replace("100x100bb", "600x600bb") : null,
    }));
}

async function itunesAlbums(name: string): Promise<ArtistRelease[]> {
  const hit = (await fetchJson(
    `https://itunes.apple.com/search?term=${encodeURIComponent(name)}&entity=album&attribute=artistTerm&limit=25`,
  )) as { results?: { collectionName?: string; artistName?: string; artworkUrl100?: string; releaseDate?: string }[] } | null;
  const rows = Array.isArray(hit?.results) ? hit.results : [];
  const want = norm(headliner(name)).split(" ").filter((w) => w.length > 2);
  const seen = new Set<string>();
  const out: ArtistRelease[] = [];
  for (const a of rows) {
    if (typeof a.collectionName !== "string" || !a.collectionName || seen.has(norm(a.collectionName))) continue;
    const artistOk =
      want.length === 0 ||
      (typeof a.artistName === "string" &&
        want.some((w) => {
          const got = new Set(norm(a.artistName as string).split(" "));
          return got.has(w) || [...got].some((g) => g.includes(w) || w.includes(g));
        }));
    if (!artistOk) continue;
    seen.add(norm(a.collectionName));
    out.push({
      title: a.collectionName,
      art: typeof a.artworkUrl100 === "string" ? a.artworkUrl100.replace("100x100bb", "600x600bb") : null,
      year: typeof a.releaseDate === "string" ? parseInt(a.releaseDate.slice(0, 4), 10) || null : null,
      kind: "album",
    });
    if (out.length >= 12) break;
  }
  return out;
}

interface MbArtist {
  name?: string;
  type?: string;
  gender?: string;
  disambiguation?: string;
  genres?: { name?: string; count?: number }[];
  tags?: { name?: string; count?: number }[];
  "life-span"?: { begin?: string; end?: string };
  area?: { name?: string };
  "begin-area"?: { name?: string };
}

function scoredNames(items: { name?: string; count?: number }[] | undefined, minCount: number): string[] {
  if (!Array.isArray(items)) return [];
  const out: string[] = [];
  for (const item of items) {
    if ((item.count ?? 0) < minCount) continue;
    const name = (item.name ?? "").trim();
    if (name && name !== "null") out.push(name);
  }
  return out;
}

function mbBestMatch(name: string, artists: MbArtist[]): MbArtist | null {
  const wanted = norm(name);
  if (!wanted) return null;
  const compact = wanted.replace(/ /g, "");
  let loose: MbArtist | null = null;
  for (const a of artists) {
    const n = norm(a.name ?? "");
    if (!n) continue;
    if (n === wanted || n.replace(/ /g, "") === compact) return a;
    if (loose === null && (n.includes(wanted) || wanted.includes(n))) loose = a;
  }
  return loose;
}

function mbIsPerson(a: MbArtist): boolean {
  const type = (a.type ?? "").trim();
  const gender = (a.gender ?? "").trim();
  return (!!type && type.toLowerCase() === "person") || (!type && !!gender);
}

async function musicBrainzFacts(name: string): Promise<ArtistFacts | null> {
  // Browsers cannot set the User-Agent MusicBrainz wants, so this is
  // best-effort: a miss or rate-limit simply yields Wikidata-only facts.
  const search = (await fetchJson(
    `https://musicbrainz.org/ws/2/artist?query=${encodeURIComponent(`artist:("${name}")`)}&limit=5&fmt=json`,
    12000,
  )) as { artists?: (MbArtist & { id?: string })[] } | null;
  const artists = Array.isArray(search?.artists) ? search.artists : [];
  const pick = mbBestMatch(name, artists);
  const mbid = pick && typeof (pick as { id?: string }).id === "string" ? (pick as { id: string }).id : null;
  let detail: MbArtist | null = pick;
  if (mbid) {
    const got = (await fetchJson(
      `https://musicbrainz.org/ws/2/artist/${encodeURIComponent(mbid)}?inc=genres+tags&fmt=json`,
      12000,
    )) as MbArtist | null;
    if (got && typeof got === "object") detail = got;
  }
  if (!detail) return null;
  const isPerson = mbIsPerson(detail);
  const life = detail["life-span"] ?? {};
  const facts: string[] = [];
  const yearOf = (s?: string) => {
    const m = /^(\d{4})/.exec((s ?? "").trim());
    const y = m ? parseInt(m[1], 10) : NaN;
    return y >= 1800 && y <= 2100 ? y : null;
  };
  const beginYear = yearOf(life.begin);
  const endYear = yearOf(life.end);
  if (beginYear !== null) facts.push(isPerson ? `Born ${beginYear}` : `Formed ${beginYear}`);
  if (endYear !== null) facts.push(isPerson ? `Died ${endYear}` : `Disbanded ${endYear}`);
  const dis = (detail.disambiguation ?? "").trim();
  if (dis && dis !== "null") facts.push(dis[0].toUpperCase() + dis.slice(1));
  const scored = scoredNames(detail.genres, 0);
  const genrePool = scored.length > 0 ? scored : scoredNames(detail.tags, 1);
  const genres = genrePool
    .map((g) => cleanGenre(g, name))
    .filter((g): g is string => !!g)
    .filter((g, i, arr) => arr.indexOf(g) === i)
    .slice(0, 3);
  const pickText = (v?: string) => {
    const t = (v ?? "").trim();
    return t && t !== "null" ? t : null;
  };
  const hometown = pickText(detail["begin-area"]?.name) ?? pickText(detail.area?.name) ?? null;
  const knownAs = dis && dis !== "null" ? dis[0].toUpperCase() + dis.slice(1) : null;
  return {
    facts,
    genres,
    bio: null,
    realName: null,
    hometown,
    knownAs,
    birthDate: isPerson ? normalizeIsoDate(life.begin) : null,
    deathDate: isPerson ? normalizeIsoDate(life.end) : null,
  };
}

const WD_API = "https://www.wikidata.org/w/api.php";

async function wdSearch(name: string): Promise<{ id: string; label: string; matchText?: string; description: string }[]> {
  const hit = (await fetchJson(
    `${WD_API}?action=wbsearchentities&search=${encodeURIComponent(name)}&language=en&limit=8&format=json&origin=*`,
  )) as { search?: { id?: string; label?: string; match?: { text?: string }; description?: string }[] } | null;
  return (Array.isArray(hit?.search) ? hit.search : []).map((s) => ({
    id: typeof s.id === "string" ? s.id : "",
    label: typeof s.label === "string" ? s.label : "",
    matchText: s.match && typeof s.match.text === "string" ? s.match.text : "",
    description: typeof s.description === "string" ? s.description : "",
  }));
}

function wdClaimIds(claims: unknown, prop: string): string[] {
  const arr = (claims as Record<string, unknown> | null)?.[prop];
  if (!Array.isArray(arr)) return [];
  const out: string[] = [];
  for (const claim of arr) {
    if (typeof claim !== "object" || claim === null) continue;
    const rank = (claim as Record<string, unknown>).rank;
    if (rank === "deprecated") continue;
    const id = (claim as { mainsnak?: { datavalue?: { value?: { id?: unknown } } } }).mainsnak?.datavalue?.value?.id;
    if (typeof id === "string" && id) out.push(id);
  }
  return out;
}

function wdClaimIsoDate(claims: unknown, prop: string): string | null {
  const arr = (claims as Record<string, unknown> | null)?.[prop];
  if (!Array.isArray(arr)) return null;
  const ordered = arr
    .filter((c): c is Record<string, unknown> => typeof c === "object" && c !== null && c.rank !== "deprecated")
    .sort((a, b) => (a.rank === "preferred" ? 0 : 1) - (b.rank === "preferred" ? 0 : 1));
  for (const claim of ordered) {
    const time = (claim as { mainsnak?: { datavalue?: { value?: { time?: unknown } } } }).mainsnak?.datavalue?.value?.time;
    if (typeof time === "string" && time) return normalizeIsoDate(time, 11);
  }
  return null;
}

function wdClaimYear(claims: unknown, prop: string): number | null {
  const arr = (claims as Record<string, unknown> | null)?.[prop];
  if (!Array.isArray(arr)) return null;
  for (const claim of arr) {
    if (typeof claim !== "object" || claim === null) continue;
    const time = (claim as { mainsnak?: { datavalue?: { value?: { time?: unknown } } } }).mainsnak?.datavalue?.value?.time;
    if (typeof time !== "string" || !time) continue;
    const m = /^\+?(\d{4})-/.exec(time);
    const y = m ? parseInt(m[1], 10) : NaN;
    if (y >= 1800 && y <= 2100) return y;
  }
  return null;
}

function wdBirthName(claims: unknown): string | null {
  const arr = (claims as Record<string, unknown> | null)?.["P1477"];
  if (!Array.isArray(arr)) return null;
  let fallback: string | null = null;
  for (const claim of arr) {
    if (typeof claim !== "object" || claim === null) continue;
    if ((claim as Record<string, unknown>).rank === "deprecated") continue;
    const value = (claim as { mainsnak?: { datavalue?: { value?: { text?: unknown; language?: unknown } } } }).mainsnak
      ?.datavalue?.value;
    const text = typeof value?.text === "string" ? value.text.trim() : "";
    if (!text || text === "null") continue;
    const lang = typeof value?.language === "string" ? value.language.toLowerCase() : "";
    if (lang === "en" || lang === "mul") return text;
    fallback = fallback ?? text;
  }
  return fallback;
}

async function wdLabels(ids: string[]): Promise<Record<string, string>> {
  if (ids.length === 0) return {};
  const hit = (await fetchJson(
    `${WD_API}?action=wbgetentities&ids=${encodeURIComponent(ids.slice(0, 45).join("|"))}&props=labels&languages=en|mul&format=json&origin=*`,
  )) as { entities?: Record<string, { labels?: Record<string, { value?: string }> }> } | null;
  const out: Record<string, string> = {};
  for (const [id, entity] of Object.entries(hit?.entities ?? {})) {
    const label = entity.labels?.en?.value ?? entity.labels?.mul?.value;
    if (typeof label === "string" && label) out[id] = label;
  }
  return out;
}

async function wikipediaSummary(title: string): Promise<string | null> {
  const slug = title.replace(/ /g, "_");
  const hit = (await fetchJson(
    `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(slug)}`,
  )) as { extract?: string } | null;
  const extract = typeof hit?.extract === "string" ? hit.extract.trim() : "";
  return extract || null;
}

function distinctRealName(candidate: string | null | undefined, stageName: string): string | null {
  const clean = (candidate ?? "").trim();
  if (!clean || clean === "null" || !norm(clean) || norm(clean) === norm(stageName)) return null;
  return clean;
}

async function wikidataFacts(name: string): Promise<ArtistFacts | null> {
  const candidates = await wdSearch(name);
  const entityId = pickBestEntityId(name, candidates);
  if (!entityId) return null;
  const hit = (await fetchJson(
    `${WD_API}?action=wbgetentities&ids=${encodeURIComponent(entityId)}&props=labels|claims|descriptions|sitelinks&languages=en|mul&sitefilter=enwiki&format=json&origin=*`,
  )) as { entities?: Record<string, {
    labels?: Record<string, { value?: string }>;
    claims?: Record<string, unknown>;
    descriptions?: Record<string, { value?: string }>;
    sitelinks?: Record<string, { title?: string }>;
  }> } | null;
  const entity = hit?.entities?.[entityId];
  if (!entity) return null;
  const claims = entity.claims ?? {};
  const isPerson = wdClaimIds(claims, "P31").includes("Q5");
  const birthIso = wdClaimIsoDate(claims, "P569");
  const deathIso = wdClaimIsoDate(claims, "P570");
  const birthYear = birthIso ? parseInt(birthIso.slice(0, 4), 10) || null : null;
  const deathYear = deathIso ? parseInt(deathIso.slice(0, 4), 10) || null : null;
  const inception = wdClaimYear(claims, "P571");
  const dissolved = wdClaimYear(claims, "P576");
  const startYear = isPerson ? birthYear : (inception ?? birthYear);
  const endYear = isPerson ? deathYear : dissolved;
  const facts: string[] = [];
  if (startYear !== null && startYear !== undefined) facts.push(isPerson ? `Born ${startYear}` : `Formed ${startYear}`);
  if (endYear) facts.push(isPerson ? `Died ${endYear}` : `Disbanded ${endYear}`);
  const genreIds = wdClaimIds(claims, "P136");
  const hometownId = [...wdClaimIds(claims, "P19"), ...wdClaimIds(claims, "P740"), ...wdClaimIds(claims, "P551")][0];
  const labelIds = [...new Set([...genreIds, ...(hometownId ? [hometownId] : [])])];
  const labels = await wdLabels(labelIds);
  const genres = genreIds
    .map((id) => labels[id])
    .map((g) => cleanGenre(g, name))
    .filter((g): g is string => !!g)
    .filter((g, i, arr) => arr.indexOf(g) === i)
    .slice(0, 3);
  const hometown = hometownId && labels[hometownId] ? labels[hometownId].trim() || null : null;
  const enwikiTitle = entity.sitelinks?.enwiki?.title;
  const enDesc = entity.descriptions?.en?.value?.trim() || entity.descriptions?.mul?.value?.trim() || null;
  const wdDescription = enDesc && enDesc !== "null" ? enDesc : null;
  const bio = enwikiTitle ? await wikipediaSummary(enwikiTitle) : null;
  const cleanBio = bio ?? wdDescription;
  const wdLabel = entity.labels?.en?.value ?? entity.labels?.mul?.value;
  const realName =
    distinctRealName(wdBirthName(claims), name) ??
    distinctRealName(wdLabel, name) ??
    extractRealNameFromBio(cleanBio, name);
  const informative =
    facts.length > 0 || genres.length > 0 || !!cleanBio || !!realName || !!hometown || !!wdDescription || !!birthIso;
  if (!informative) return null;
  return {
    facts,
    genres,
    bio: cleanBio,
    realName,
    hometown,
    knownAs: wdDescription,
    birthDate: isPerson || inception == null ? birthIso : null,
    deathDate: isPerson || dissolved == null ? deathIso : null,
  };
}

export type ArtistStage = "identity" | "catalog" | "facts" | "done";

export async function loadArtistProfile(
  rawName: string,
  onStage?: (profile: ArtistProfile, stage: ArtistStage) => void,
): Promise<ArtistProfile> {
  const name = rawName.trim();
  let profile = blankProfile(name);
  if (!name) {
    profile = { ...profile, loadState: "not-found", statusMessage: "No artist name given." };
    onStage?.(profile, "done");
    return profile;
  }
  const emit = (stage: ArtistStage) => onStage?.(profile, stage);
  const patch = (part: Partial<ArtistProfile>) => {
    profile = { ...profile, ...part };
  };

  // Stage 1: identity (photo, fan/album counts, Deezer id).
  const hits = await deezerArtistSearch(name).catch(() => []);
  const hit = pickBestDeezerArtist(name, hits);
  const detail = hit?.id !== undefined ? await deezerArtistDetail(hit.id).catch(() => null) : null;
  const canonical = (typeof detail?.name === "string" && detail.name) || hit?.name || name;
  const imageUrl = detail?.picture_xl || detail?.picture_big || hit?.picture_xl || hit?.picture_big || null;
  patch({
    deezerId: detail?.id ?? hit?.id ?? null,
    name: canonical,
    imageUrl,
    fanCount: typeof detail?.nb_fan === "number" ? detail.nb_fan : null,
    albumCount: typeof detail?.nb_album === "number" ? detail.nb_album : null,
  });
  emit("identity");

  const deezerId = profile.deezerId ?? null;
  // Stage 2: tracks, releases, related artists and archival facts together.
  const [top, albums, related, mbFacts, wdFacts] = await Promise.all([
    (async () => {
      let tracks: ArtistTrack[] = [];
      if (deezerId !== null) tracks = await deezerTop(deezerId).catch(() => []);
      if (tracks.length === 0) tracks = await itunesSongs(canonical).catch(() => []);
      return tracks;
    })(),
    (async () => {
      let releases: ArtistRelease[] = [];
      if (deezerId !== null) releases = await deezerAlbums(deezerId).catch(() => []);
      if (releases.length === 0) releases = await itunesAlbums(canonical).catch(() => []);
      return releases;
    })(),
    (async () => (deezerId === null ? [] : deezerRelated(deezerId).catch(() => [])))(),
    musicBrainzFacts(canonical).catch(() => null),
    wikidataFacts(canonical).catch(() => null),
  ]);
  const emptyFacts: ArtistFacts = { facts: [], genres: [] };
  const facts = mergeFacts(mbFacts ?? emptyFacts, wdFacts ?? emptyFacts);
  // Cross-fill the portrait: when the artist image is missing (transient
  // provider miss), fall back to the artist's own top track or album cover
  // so the header never renders blank. Same rule as the Wrapped film.
  const portrait = imageUrl ?? top[0]?.art ?? albums[0]?.art ?? null;
  if (portrait !== imageUrl) patch({ imageUrl: portrait });
  patch({ topTracks: top, releases: albums, related, facts });
  emit("catalog");

  const hasAny =
    !!profile.imageUrl ||
    top.length > 0 ||
    albums.length > 0 ||
    related.length > 0 ||
    facts.facts.length > 0 ||
    facts.genres.length > 0 ||
    !!facts.bio ||
    !!facts.realName ||
    !!facts.hometown ||
    !!facts.birthDate;
  const hasComplete =
    !!profile.imageUrl && (top.length > 0 || albums.length > 0) && (facts.genres.length > 0 || !!facts.bio);
  patch({
    loadState: hasAny ? (hasComplete ? "complete" : "partial") : "not-found",
    statusMessage: hasAny ? null : "No catalogue entry found for this artist.",
  });
  emit("done");
  return profile;
}
