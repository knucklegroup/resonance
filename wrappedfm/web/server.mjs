// WrappedFM web server — enter a Last.fm username, get an animated wrapped.
// Zero dependencies, plain node:http. Serves web/public and exposes:
//   GET /api/wrapped?user=NAME      SSE stream: stage events, then done/error
//   GET /api/img?u=URL              image proxy (iTunes/Last.fm art for canvas)
// Run: npm run web

import {createServer} from 'node:http';
import {readFileSync, existsSync, createReadStream} from 'node:fs';
import {join, extname, normalize} from 'node:path';
import {spawnSync} from 'node:child_process';

const ROOT = new URL('./public/', import.meta.url).pathname;
const PORT = Number(process.env.PORT || 3300);

// ── .env (LASTFM_API_KEY) ──────────────────────────────────────────────────
for (const p of ['.env', '../.env']) {
  try {
    for (const line of readFileSync(new URL(p, import.meta.url), 'utf8').split('\n')) {
      const m = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
    }
    break;
  } catch { /* try next */ }
}

// ── small helpers ──────────────────────────────────────────────────────────
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const toNum = (v) => Number(String(v ?? '0').replace(/,/g, '')) || 0;
const words = (s) =>
  String(s || '').toLowerCase().replace(/[&×✕]/g, ' ')
    // Keep CJK + hangul so Japanese/Korean/Chinese titles match word-wise.
    .replace(/[^a-z0-9 \u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uac00-\ud7af]/g, ' ')
    .split(/\s+/).filter(Boolean);
const sanitizeQuery = (s) => String(s || '').replace(/[&]/g, ' and ')
  .replace(/[×✕]/g, ' ').replace(/\s+/g, ' ').trim();
const queryVariants = (title, artist) => {
  const a0 = sanitizeQuery(artist);
  const first = a0.split(' ').filter(Boolean)[0] ?? '';
  return [...new Set([`${title} ${a0}`, `${title}`, first ? `${title} ${first}` : `${title}`])]
    .map((s) => s.trim()).filter(Boolean);
};
const UA = {'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36'};

async function mapLimited(items, fn, {batch = 5, pause = 140} = {}) {
  const out = [];
  for (let i = 0; i < items.length; i += batch) {
    out.push(...await Promise.all(items.slice(i, i + batch).map((it, j) => fn(it, i + j).catch(() => null))));
    if (i + batch < items.length) await sleep(pause);
  }
  return out;
}

// ── Last.fm ───────────────────────────────────────────────────────────────
const LFM = 'https://ws.audioscrobbler.com/2.0/';
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTH_NAMES = ['january','february','march','april','may','june','july','august','september','october','november','december'];
const JUNK_TAGS = new Set(['seen live','favorites','favourite','favourites','favorite','all','favorites 1','my fav tracks','check out','need to rate','want to see live','male vocalists','female vocalists','american','british','canadian','german','australian','singer-songwriter','under 2000 listeners']);
const normTag = (n) => String(n || '').toLowerCase().replace(/[\s_]+/g, '-').replace(/[^a-z0-9&\-'"]/g, '');
const lfmImg = (arr) => {
  if (!Array.isArray(arr)) return undefined;
  const url = [...arr].reverse().find((i) => i?.['#text'])?.['#text'];
  if (!url || url.includes('2a96cbd8b46e442fc41c2b86b821562f')) return undefined;
  return url;
};

async function lfmCall(user, apiKey, method, extra = {}, attempt = 0) {
  const params = new URLSearchParams({method, user, api_key: apiKey, format: 'json', ...extra});
  let res;
  try {
    res = await fetch(`${LFM}?${params}`, {headers: UA});
  } catch (e) {
    // Network blip: retry, but API-level refusals below never retry.
    if (attempt >= 2) throw new Error(`Last.fm unreachable (${method})`);
    await sleep(600 * (attempt + 1));
    return lfmCall(user, apiKey, method, extra, attempt + 1);
  }
  let json = null;
  try { json = JSON.parse(await res.text()); } catch { /* non-JSON body */ }
  const apiMessage = json?.message;
  if (!res.ok || (json && json.error)) {
    if (json?.error === 6 || /user not found/i.test(apiMessage || '')) {
      throw new Error(`No Last.fm user "${user}" — check the spelling?`);
    }
    throw new Error(apiMessage ? `Last.fm: ${apiMessage}` : `Last.fm ${method} failed: HTTP ${res.status}`);
  }
  return json;
}

async function buildWrapped(user, apiKey, period, onStage) {
  onStage?.('reading', 'Reading your year');
  const [artists, tracks, albums, recent1, recent2, recent3, loved] = await Promise.all([
    lfmCall(user, apiKey, 'user.getTopArtists', {period, limit: '1000'}),
    lfmCall(user, apiKey, 'user.getTopTracks', {period, limit: '1000', extended: '1'}),
    lfmCall(user, apiKey, 'user.getTopAlbums', {period, limit: '1000'}),
    lfmCall(user, apiKey, 'user.getRecentTracks', {limit: '200', page: '1'}),
    lfmCall(user, apiKey, 'user.getRecentTracks', {limit: '200', page: '2'}),
    lfmCall(user, apiKey, 'user.getRecentTracks', {limit: '200', page: '3'}),
    lfmCall(user, apiKey, 'user.getLovedTracks', {limit: '1'}).catch(() => null),
  ]);
  const artistRows = artists?.topartists?.artist ?? [];
  const trackRows = tracks?.toptracks?.track ?? [];
  const albumRows = albums?.topalbums?.album ?? [];
  if (!trackRows.length) throw new Error(`No scrobbles found for "${user}" in this period`);
  const totalScrobbles = trackRows.reduce((a, t) => a + toNum(t.playcount), 0);
  const totalMinutes = Math.round(totalScrobbles * 3.5);

  const recents = [recent1, recent2, recent3].map((r) => r?.recenttracks?.track ?? []).flat().filter((t) => t?.date?.uts);
  const hourly = new Array(24).fill(0);
  const weekday = new Array(7).fill(0);
  let night = 0;
  for (const t of recents) {
    const d = new Date(Number(t.date.uts) * 1000);
    hourly[d.getHours()] += 1;
    weekday[(d.getDay() + 6) % 7] += 1;
    if ([23, 0, 1, 2, 3, 4, 5].includes(d.getHours())) night += 1;
  }
  if (hourly.every((v) => v === 0)) { hourly[19] = 100; hourly[20] = 88; hourly[18] = 72; hourly[21] = 64; }
  const nightOwlPct = recents.length ? Math.round((night / recents.length) * 100) : 0;

  onStage?.('tags', 'Mapping your genres');
  const top10 = artistRows.slice(0, 10);
  const tagLists = await mapLimited(top10, (a) => lfmCall(user, apiKey, 'artist.getTopTags', {artist: a.name, autocorrect: '1'}));
  const genreAcc = new Map();
  const artistTags = [];
  tagLists.forEach((res, i) => {
    const tags = (res?.toptags?.tag ?? []).filter((t) => toNum(t.count) > 0);
    const chips = [];
    for (const t of tags) {
      const key = normTag(t.name);
      if (!key || JUNK_TAGS.has(key) || chips.includes(key)) continue;
      if (chips.length < 3) chips.push(key);
      genreAcc.set(key, (genreAcc.get(key) ?? 0) + toNum(t.count));
    }
    artistTags.push({name: top10[i].name, tags: chips});
  });
  const topGenres = [...genreAcc.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([name, count]) => ({name, count}));
  const genreSum = topGenres.reduce((a, g) => a + g.count, 0) || 1;

  onStage?.('albums', 'Finding your albums');
  const trackMeta = await mapLimited(trackRows.slice(0, 15),
    (t) => lfmCall(user, apiKey, 'track.getInfo', {artist: t.artist?.name ?? t.artist?.['#text'] ?? '', track: t.name}));
  const albumByTrack = new Map();
  trackMeta.forEach((info, i) => {
    if (!info) return;
    albumByTrack.set(`${trackRows[i].artist?.name ?? ''}|${trackRows[i].name}`, {
      album: info?.track?.album?.title,
      albumArt: lfmImg(info?.track?.album?.image),
    });
  });

  onStage?.('year', 'Charting your year');
  let monthly = [];
  let longestStreakDays = 0;
  try {
    const now = Math.floor(Date.now() / 1000);
    const WEEK = 7 * 86400;
    const windows = Array.from({length: 52}, (_, i) => {
      const to = now - (51 - i) * WEEK;
      return {from: to - WEEK + 1, to};
    });
    const weeklyCounts = await mapLimited(windows,
      (w) => lfmCall(user, apiKey, 'user.getWeeklyArtistChart', {from: String(w.from), to: String(w.to)}),
      {batch: 8, pause: 100});
    const counts = weeklyCounts.map((c) => (c?.weeklyartistchart?.artist ?? []).reduce((a, x) => a + toNum(x.playcount), 0));
    monthly = new Array(12).fill(0);
    windows.forEach((w, i) => { monthly[new Date(Math.floor((w.from + w.to) / 2) * 1000).getMonth()] += counts[i]; });
    if (monthly.every((v) => v === 0)) monthly = [];
    let run = 0;
    for (const c of counts) { if (c > 0) run += 7; else run = 0; longestStreakDays = Math.max(longestStreakDays, run); }
  } catch { monthly = []; }

  const top5Plays = artistRows.slice(0, 5).reduce((a, x) => a + toNum(x.playcount), 0);
  const topTracks = trackRows.slice(0, 15).map((t) => {
    const meta = albumByTrack.get(`${t.artist?.name ?? ''}|${t.name}`) ?? {};
    return {artist: t.artist?.name ?? '', title: t.name ?? '', playcount: toNum(t.playcount),
      album: meta.album, lfmImage: meta.albumArt ?? lfmImg(t.image)};
  });
  const topAlbums = albumRows.slice(0, 10).map((a) => ({
    artist: a.artist?.name ?? '', title: a.name ?? '',
    playcount: toNum(a.playcount), lfmImage: lfmImg(a.image)}));
  return {
    user, period: period === '12month' ? 'Last 12 months' : period,
    totalScrobbles, totalMinutes,
    totalArtists: artistRows.length, totalTracks: trackRows.length, totalAlbums: albumRows.length,
    topArtists: artistRows.slice(0, 10).map((a, i) => ({name: a.name, playcount: toNum(a.playcount), tags: artistTags[i]?.tags ?? []})),
    topTracks, topAlbums, hourly, weekday, monthly, topGenres,
    stats: {
      avgPerDay: Math.round(totalScrobbles / 365), longestStreakDays,
      peakHour: String(hourly.indexOf(Math.max(...hourly))).padStart(2, '0') + ':00',
      totalHours: Math.round(totalMinutes / 60), nightOwlPct,
      busiestDay: DAY_NAMES[weekday.indexOf(Math.max(...weekday))],
      busiestMonth: monthly.length ? MONTH_NAMES[monthly.indexOf(Math.max(...monthly))] : '—',
      lovedTracks: toNum(loved?.lovedtracks?.['@attr']?.total),
      top5SharePct: totalScrobbles ? Math.round((top5Plays / totalScrobbles) * 100) : 0,
      topGenreSharePct: Math.round(((topGenres[0]?.count ?? 0) / genreSum) * 100),
    },
    generatedAt: new Date().toISOString(),
  };
}

// ── Apple Music via the keyless iTunes Search API ─────────────────────────
// No auth, no token: one search call returns candidates with cover art AND
// 30s preview URLs inline. The official Apple Music API needs a paid
// developer membership + JWT, so this public endpoint is the right source.
//   search (entity=song)  → tracks with artworkUrl100 + previewUrl
//   search (entity=album) → albums with artworkUrl100
// Previews allow plain GETs from anywhere (CORS *), so the browser plays
// them straight off Apple's CDN — no proxy needed.
const ITUNES = 'https://itunes.apple.com/search';
const ITUNES_CC = 'US';

async function itunes(entity, term, timeoutMs = 25000) {
  const url = `${ITUNES}?${new URLSearchParams({term, media: 'music', entity, limit: '25', country: ITUNES_CC})}`;
  for (let attempt = 0; attempt < 3; attempt++) {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), timeoutMs);
    try {
      const res = await fetch(url, {headers: {'User-Agent': UA['User-Agent']}, signal: ctl.signal});
      if (res.status === 403 || res.status === 429) {
        clearTimeout(t);
        await sleep(2500);
        continue;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (e) {
      if (attempt >= 2) throw e;
      await sleep(900 * (attempt + 1));
    } finally {
      clearTimeout(t);
    }
  }
}

const itunesArt = (u, size = 600) =>
  typeof u === 'string' && u ? u.replace(/100x100bb\.jpg$/, `${size}x${size}bb.jpg`) : undefined;

function itunesTrack(c) {
  return {
    id: c.trackId,
    title: c.trackName ?? '',
    artist: c.artistName ?? '',
    credits: c.artistName ?? '',
    album: c.collectionName ?? '',
    image: itunesArt(c.artworkUrl100),
    audio: typeof c.previewUrl === 'string' && c.previewUrl.startsWith('https://') ? c.previewUrl : undefined,
    durationSec: Math.round((c.trackTimeMillis ?? 0) / 1000),
  };
}

async function searchItunes(title, artist, entity) {
  // Pool every variant: order shuffles run to run, and the right upload is
  // sometimes only in variant 2 or 3. Dedupe, most-specific first.
  const seen = new Set();
  const items = [];
  for (const q of queryVariants(title, artist)) {
    try {
      const data = await itunes(entity, sanitizeQuery(q));
      for (const c of data?.results ?? []) {
        const key = entity === 'song' ? (c.trackId ?? c.trackName) : (c.collectionId ?? c.collectionName);
        if (key != null && !seen.has(key)) { seen.add(key); items.push(c); }
      }
      if (items.length >= 40) break;
    } catch { /* next variant */ }
  }
  return items;
}

async function searchSongs(title, artist) {
  return (await searchItunes(title, artist, 'song')).map(itunesTrack).filter((c) => c.id != null);
}

async function searchAlbums(title, artist) {
  return (await searchItunes(title, artist, 'album'))
    .map((c) => ({title: c.collectionName ?? '', artist: c.artistName ?? '',
      credits: c.artistName ?? '', image: itunesArt(c.artworkUrl100)}))
    .filter((c) => c.image);
}

async function fetchBytes(url, cap = 8 * 1024 * 1024) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 20000);
  try {
    const r = await fetch(url, {headers: UA, signal: ctl.signal});
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const buf = Buffer.from(await r.arrayBuffer());
    if (!buf.length || buf.length > cap) throw new Error('bad size');
    return buf;
  } finally {
    clearTimeout(t);
  }
}

// Average color via ffmpeg: 1px scale of the decoded image is the mean.
function avgRgb(buf) {
  try {
    const r = spawnSync('/usr/bin/ffmpeg',
      ['-v', 'error', '-i', 'pipe:0', '-vf', 'scale=1:1', '-pix_fmt', 'rgb24', '-f', 'rawvideo', 'pipe:1'],
      {input: buf, timeout: 15000, maxBuffer: 64 * 1024});
    if (r.status !== 0 || !r.stdout || r.stdout.length < 3) return null;
    return [r.stdout[0], r.stdout[1], r.stdout[2]];
  } catch {
    return null;
  }
}

// Bright cover colors: keep the cover's own hue, but lift dull/dark averages
// into vivid mid-tones so accents never go muddy on ink OR paper.
// Near-gray covers are skipped (nothing to lift).
function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  const l = (mx + mn) / 2;
  if (mx === mn) return [0, 0, l];
  const d = mx - mn;
  const s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  let h = 0;
  if (mx === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
  else if (mx === g) h = ((b - r) / d + 2) / 6;
  else h = ((r - g) / d + 4) / 6;
  return [h, s, l];
}
function hslToRgb(h, s, l) {
  const f = (n) => {
    const k = (n + h * 12) % 12;
    const a = s * Math.min(l, 1 - l);
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, Math.min(9 - k, 1)))));
  };
  return [f(0), f(8), f(4)];
}
function vividHex([R, G, B]) {
  let [h, s, l] = rgbToHsl(R, G, B);
  if (s < 0.12) return null;
  s = Math.max(s, 0.55);
  l = Math.min(0.62, Math.max(0.45, l));
  const [r, g, b] = hslToRgb(h, s, l);
  const hex = [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');
  return {hex: `#${hex}`, s};
}
// Near-duplicate covers (same artwork family) collapse to one entry.
function distinctHex(cols) {
  const out = [];
  for (const c of cols) {
    const v = [1, 3, 5].map((i) => parseInt(c.hex.slice(i, i + 2), 16));
    if (out.every((o) => {
      const u = [1, 3, 5].map((i) => parseInt(o.hex.slice(i, i + 2), 16));
      const d = Math.hypot(v[0] - u[0], v[1] - u[1], v[2] - u[2]);
      return d >= 32;
    })) out.push(c);
  }
  return out;
}
const DERIV = new Set(['karaoke','instrumental','tribute','cover','remix','sped','slowed','reverb','8d','lofi']);

// "Stateside + Zara Larsson" on Last.fm is just "Stateside" on the provider,
// with Zara in the credits. The core before a collab/feat marker is what's
// required; the rest must still show up in the title or credits.
function splitTitleCore(title) {
  let core = String(title || ''), extra = '';
  const plus = core.split(/\s+[+×✕]\s+/);
  if (plus.length > 1) { core = plus[0]; extra += ' ' + plus.slice(1).join(' '); }
  const feat = core.split(/\s*[([]\s*(?:feat\.?|ft\.?|featuring)\b/i);
  if (feat.length > 1) { extra += ' ' + feat.slice(1).join(' '); core = feat[0]; }
  else {
    const f2 = core.split(/\s+(?:feat\.?|ft\.?|featuring)\b/i);
    if (f2.length > 1) { extra += ' ' + f2.slice(1).join(' '); core = f2[0]; }
  }
  core = core.replace(/[([]\s*$/, '').trim();
  if (!core) core = String(title || '');
  return {core, extra};
}

function scoreSong(wantTitle, wantArtist, wantAlbum, cand) {
  const {core, extra} = splitTitleCore(wantTitle);
  const tw = words(core);
  // A provider version field ("Remaster", "feat. X") joins the title words.
  const cw = words(`${cand.title} ${cand.version ?? ''}`);
  if (!tw.length) return 0;
  if (tw.filter((w) => cw.includes(w)).length / tw.length < 1) return 0;
  const hay = words(cand.credits ?? cand.artist);
  const aw = words(wantArtist);
  const artistHit = aw.length ? aw.filter((w) => hay.includes(w)).length / aw.length : 0;
  // The collab/feat tail must show up somewhere (title or credits), or a
  // same-artist wrong song with a one-word core would slip through the gate.
  const extraW = words(extra);
  if (extraW.length) {
    const pool = new Set([...cw, ...hay]);
    const cov = extraW.filter((w) => pool.has(w)).length / extraW.length;
    if (cov < 0.5) return 0.2;
  }
  const a1 = words(wantAlbum), a2 = words(cand.album);
  const albumHit = wantAlbum && a1.length ? a1.filter((w) => a2.includes(w)).length / a1.length : 0;
  let score = 0.5 + artistHit * 0.28 + albumHit * 0.22;
  const wantW = new Set(tw);
  if (cw.some((w) => !wantW.has(w) && DERIV.has(w))) score -= 0.4;
  score -= Math.min(0.12, Math.max(0, cw.length - tw.length - 2) * 0.02);
  // Skip absurdly long uploads unless the title asks for one.
  if ((cand.durationSec ?? 0) > 900 && !/mix|loop|hour|sleep/i.test(wantTitle)) score -= 0.3;
  return score;
}

async function enrich(data, onStage) {
  const total = data.topTracks.length + data.topAlbums.length;
  let done = 0;
  // Spoiler-free: counts only, never titles — the story must not leak here.
  const tick = () => onStage?.('art', '', ++done, total);
  // An artwork URL claimed by one album must not dress a different album.
  // Same-album reuse is legitimate (variants share the cover), so the claim
  // map is keyed by URL and compared against album titles.
  const usedArt = new Map();
  const claimArt = (url, album) => {
    if (!url) return false;
    if (!usedArt.has(url)) {
      usedArt.set(url, album);
      return true;
    }
    return usedArt.get(url) === album;
  };
  // Pass 1 — searches run 5-wide in parallel; pass 2 claims art sequentially
  // in chart order so ties resolve deterministically, exactly as before.
  const failures = [];
  const rankedAll = await mapLimited(
    data.topTracks,
    async (t) => {
      const r = await searchSongs(t.title, t.artist).then(
        (list) => list
          .map((c) => ({c, s: scoreSong(t.title, t.artist, t.album, c)}))
          .filter((x) => x.s >= 0.6)
          .sort((a, b) => b.s - a.s),
        (e) => {
          failures.push(`${t.title} — ${t.artist} (${String(e.message || e).slice(0, 100)})`);
          return [];
        },
      );
      tick();
      return r;
    },
    {batch: 5, pause: 150},
  );
  for (let i = 0; i < data.topTracks.length; i++) {
    const t = data.topTracks[i];
    const ranked = rankedAll[i] ?? [];
    const pick = ranked.find(({c}) => !c.image || claimArt(c.image, t.album)) ?? ranked[0] ?? null;
    if (pick) {
      if (pick.c.image) t.art = pick.c.image;
      // Preview URLs arrive inline with search results, so every matched
      // track takes the best candidate that has one (no extra calls).
      const sounding = [pick, ...ranked.slice(0, 3)].find(({c}) => c.audio);
      if (sounding) t.audio = sounding.c.audio;
      else console.error(`[itunes] no audio: ${t.title} — ${t.artist}`);
    }
    if (!t.art && t.lfmImage) {
      t.art = t.lfmImage;
      claimArt(t.lfmImage, t.album);
    }
  }
  for (const f of failures) console.error(`[itunes] search failed: ${f}`);
  const albumHits = await mapLimited(
    data.topAlbums,
    async (a) => {
      const cands = await searchAlbums(a.title, a.artist).then(
        (r) => r,
        () => [],
      );
      tick();
      return cands;
    },
    {batch: 5, pause: 150},
  );
  for (let i = 0; i < data.topAlbums.length; i++) {
    const a = data.topAlbums[i];
    const cands = albumHits[i] ?? [];
    const aw = words(a.artist), tw = words(a.title);
    const hits = cands.filter((c) => {
      const cw = words(`${c.title} ${c.version ?? ''}`);
      return tw.length > 0 && tw.every((w) => cw.includes(w)) &&
        (aw.length ? aw.some((w) => words(c.credits ?? c.artist).includes(w)) : true);
    });
    const hit = hits.find((c) => !c.image || claimArt(c.image, a.title)) ?? hits[0];
    a.art = hit?.image ?? a.lfmImage;
    if (a.art) claimArt(a.art, a.title);
  }
  for (const a of data.topArtists) {
    const name = words(a.name);
    const match = data.topTracks.find((t) => {
      const tw = words(t.artist);
      return tw.length > 0 && name.some((w) => tw.includes(w));
    });
    if (match) { a.art = match.art; a.audio = match.audio; }
  }

  // Cover colors, decoded with the system ffmpeg (1px scale = average):
  // every sampled cover keeps its own lifted color (drives that chapter's
  // tinted veil) and together they form the film palette. Falls back to
  // defaults when ffmpeg or the art is unavailable.
  const colorCache = new Map();
  const colorFor = async (url) => {
    if (!url || colorCache.has(url)) return colorCache.get(url);
    const p = (async () => {
      try {
        const rgb = avgRgb(await fetchBytes(url));
        if (!rgb) return undefined;
        return vividHex(rgb)?.hex;
      } catch {
        return undefined;
      }
    })();
    colorCache.set(url, p);
    return p;
  };
  try {
    if (existsSync('/usr/bin/ffmpeg')) {
      const targets = [
        ...data.topTracks.slice(0, 8).map((t) => ({o: t, url: t.art})),
        ...data.topAlbums.slice(0, 4).map((a) => ({o: a, url: a.art})),
      ];
      const cols = [];
      for (const {o, url} of targets) {
        const hex = await colorFor(url);
        if (hex) {
          o.color = hex;
          cols.push(hex);
        }
      }
      for (const a of data.topArtists) {
        const name = words(a.name);
        const match = data.topTracks.find((t) => {
          const tw = words(t.artist);
          return tw.length > 0 && name.some((w) => tw.includes(w));
        });
        if (match) a.color = match.color;
      }
      const ranked = [...new Set(cols)].sort(
        (a, b) => cols.indexOf(a) - cols.indexOf(b),
      );
      const asObjs = ranked.map((hex) => ({hex, s: 1}));
      const unique = distinctHex(asObjs);
      if (unique.length) data.palette = unique.slice(0, 6).map((c) => c.hex);
    }
  } catch { /* keep default film themes */ }
  for (const t of data.topTracks) delete t.lfmImage;
  for (const a of data.topAlbums) delete a.lfmImage;
  return data;
}

// ── cache + in-flight coalescing ───────────────────────────────────────────
const cache = new Map(); // key -> {at, data}
const inflight = new Map(); // key -> Promise
const listeners = new Map(); // key -> Set<send> for live SSE stage events
// Bump when the payload shape grows (palette, …) so older cached payloads
// never serve: they would render with missing features.
const CACHE_V = 'itunes1';
const cacheKey = (user, period) => `${user.toLowerCase()}|${period}|${CACHE_V}`;
const TTL = 30 * 60 * 1000;
const PERIODS = new Set(['12month']);

// ── static ─────────────────────────────────────────────────────────────────
const MIME = {'.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.m4a': 'audio/mp4', '.mp4': 'video/mp4'};
function serveStatic(req, res) {
  const path = decodeURIComponent(req.url.split('?')[0]);
  const file = normalize(join(ROOT, path === '/' ? 'index.html' : path.slice(1)));
  if (!file.startsWith(ROOT) || !existsSync(file)) {
    res.writeHead(404, {'Content-Type': 'text/plain'}); res.end('not found'); return;
  }
  const noCache = ['.html', '.js', '.json'].includes(extname(file));
  res.writeHead(200, {'Content-Type': MIME[extname(file)] || 'application/octet-stream',
    ...(noCache ? {'Cache-Control': 'no-cache'} : {'Cache-Control': 'public, max-age=3600'})});
  createReadStream(file).pipe(res);
}

// ── routes ─────────────────────────────────────────────────────────────────
const server = createServer(async (req, res) => {
  try {
    const u = new URL(req.url, 'http://x');
    // Remotion render assets (local render payloads reference art/*.jpg, audio/*.m4a).
    if (u.pathname === '/art/' || u.pathname.startsWith('/art/') ||
        u.pathname === '/audio/' || u.pathname.startsWith('/audio/')) {
      const rel = decodeURIComponent(u.pathname.slice(1));
      const file = normalize(join(ROOT, '..', '..', 'public', rel));
      const base = normalize(join(ROOT, '..', '..', 'public'));
      if (!file.startsWith(base + '/') || !existsSync(file)) {
        res.writeHead(404, {'Content-Type': 'text/plain'}); res.end('not found'); return;
      }
      res.writeHead(200, {'Content-Type': MIME[extname(file)] || 'application/octet-stream',
        'Cache-Control': 'public, max-age=3600'});
      createReadStream(file).pipe(res);
      return;
    }
    if (u.pathname === '/api/img') {
      const target = u.searchParams.get('u') || '';
      const okHost = /^https:\/\/(is[0-9]-ssl\.mzstatic\.com|lastfm-img\.freetls\.fastly\.net|lastfm\.freetls\.fastly\.net|cdn[0-9]*\.last\.fm)/;
      if (!okHost.test(target)) { res.writeHead(400); res.end('bad host'); return; }
      const ctl = new AbortController();
      const t = setTimeout(() => ctl.abort(), 20000);
      try {
        const r = await fetch(target, {headers: {'User-Agent': 'Mozilla/5.0'}, signal: ctl.signal});
        if (!r.ok || !(r.headers.get('content-type') || '').startsWith('image/')) throw new Error('bad image');
        res.writeHead(200, {'Content-Type': r.headers.get('content-type'), 'Cache-Control': 'public, max-age=86400'});
        const buf = Buffer.from(await r.arrayBuffer());
        if (buf.length > 8 * 1024 * 1024) throw new Error('too big');
        res.end(buf);
      } catch { res.writeHead(502); res.end('fetch failed'); }
      finally { clearTimeout(t); }
      return;
    }
    if (u.pathname === '/api/wrapped') {
      const user = (u.searchParams.get('user') || '').trim();
      const period = PERIODS.has(u.searchParams.get('period')) ? u.searchParams.get('period') : '12month';
      const apiKey = process.env.LASTFM_API_KEY || '';
      if (!user) { res.writeHead(400, {'Content-Type': 'application/json'}); res.end(JSON.stringify({error: 'missing user'})); return; }
      if (!apiKey) { res.writeHead(500, {'Content-Type': 'application/json'}); res.end(JSON.stringify({error: 'server missing LASTFM_API_KEY'})); return; }
      const key = cacheKey(user, period);
      res.writeHead(200, {'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive'});
      const send = (event, data) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      const hit = cache.get(key);
      if (hit && Date.now() - hit.at < TTL) { send('done', {data: hit.data, cached: true}); res.end(); return; }
      if (!inflight.has(key)) {
        const subs = new Set();
        listeners.set(key, subs);
        const emit = (stage, label, done, total) => { for (const s of subs) s('stage', {stage, label, done, total}); };
        inflight.set(key, (async () => {
          const data = await buildWrapped(user, apiKey, period, emit);
          await enrich(data, emit);
          cache.set(key, {at: Date.now(), data});
          return data;
        })().finally(() => { inflight.delete(key); listeners.delete(key); }));
      }
      listeners.get(key)?.add(send);
      req.on('close', () => listeners.get(key)?.delete(send));
      try {
        const data = await inflight.get(key);
        send('done', {data, cached: false});
      } catch (e) {
        send('error', {error: String(e.message || e).slice(0, 300)});
      }
      res.end();
      return;
    }
    serveStatic(req, res);
  } catch (e) {
    res.writeHead(500, {'Content-Type': 'application/json'});
    res.end(JSON.stringify({error: String(e.message || e).slice(0, 200)}));
  }
});

server.listen(PORT, '0.0.0.0', () => console.log(`wrapped web on http://localhost:${PORT}`));

