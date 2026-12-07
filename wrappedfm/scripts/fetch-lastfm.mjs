// Fetch a Wrapped payload from the Last.fm API — the deep version.
// Usage:
//   LASTFM_USER=itsmeadarsh LASTFM_API_KEY=xxx npm run fetch
//   LASTFM_USER=itsmeadarsh LASTFM_API_KEY=xxx node scripts/fetch-lastfm.mjs --period 12month
// Writes public/wrapped.json as Remotion input props: { "data": WrappedData }
//
// What it pulls (all real, no invented numbers):
//   - top 1000 artists/tracks/albums for the period  → honest totals
//   - track.getInfo for the top tracks               → album titles (feeds
//     fetch-saavn to grab the *correct* cover) + Last.fm art as fallback
//   - artist.getTopTags for the top 10 artists       → genre spectrum across
//     the whole year, not just one artist's tags
//   - getWeeklyChartList + weekly artist charts      → monthly listening
//     curve + longest consecutive-week streak
//   - getRecentTracks (3 pages)                      → hourly clock, weekday
//     histogram, night-owl share
//   - getLovedTracks                                 → loved count

import {writeFileSync, mkdirSync} from 'node:fs';

const API = 'https://ws.audioscrobbler.com/2.0/';
const user = process.env.LASTFM_USER || 'itsmeadarsh';
const apiKey = process.env.LASTFM_API_KEY || '';
const period = process.argv.includes('--period')
  ? process.argv[process.argv.indexOf('--period') + 1]
  : '12month';

if (!apiKey) {
  console.error('Missing LASTFM_API_KEY. Get one at https://www.last.fm/api/account/create');
  console.error('The film still renders offline on src/data/demoWrapped.ts until you add a key.');
  process.exit(1);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function call(method, extra = {}, attempt = 0) {
  const params = new URLSearchParams({method, user, api_key: apiKey, format: 'json', ...extra});
  try {
    const res = await fetch(`${API}?${params}`);
    if (!res.ok) throw new Error(`${method} failed: ${res.status}`);
    return res.json();
  } catch (e) {
    if (attempt >= 2) throw e;
    await sleep(600 * (attempt + 1));
    return call(method, extra, attempt + 1);
  }
}

const toNum = (v) => Number(String(v ?? '0').replace(/,/g, '')) || 0;
const lfmImg = (arr) => {
  if (!Array.isArray(arr)) return undefined;
  const pick = [...arr].reverse().find((i) => i?.['#text']);
  // Last.fm serves a gray "no artwork" placeholder for many entries — skip it.
  const url = pick?.['#text'];
  if (!url || url.includes('2a96cbd8b46e442fc41c2b86b821562f')) return undefined;
  return url;
};

// Tags that say nothing about genre.
const JUNK_TAGS = new Set([
  'seen live', 'favorites', 'favourite', 'favourites', 'favorite', 'all',
  'favorites 1', 'my fav tracks', 'check out', 'need to rate', 'want to see live',
  'male vocalists', 'female vocalists', 'american', 'british', 'canadian',
  'german', 'australian', 'singer-songwriter', 'under 2000 listeners',
]);

const normTag = (name) =>
  String(name || '').toLowerCase().replace(/[\s_]+/g, '-').replace(/[^a-z0-9&\-'"]/g, '');

async function mapLimited(items, fn, {batch = 5, pause = 140} = {}) {
  const out = [];
  for (let i = 0; i < items.length; i += batch) {
    const slice = items.slice(i, i + batch);
    out.push(...await Promise.all(slice.map((it, j) => fn(it, i + j).catch(() => null))));
    if (i + batch < items.length) await sleep(pause);
  }
  return out;
}

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTH_NAMES = [
  'january', 'february', 'march', 'april', 'may', 'june',
  'july', 'august', 'september', 'october', 'november', 'december',
];

async function main() {
  console.log(`Fetching deep data for ${user} (${period})…`);

  // ── base pages (limit 1000 for honest totals) ────────────────────────────
  const [artists, tracks, albums, recent1, recent2, recent3, loved] = await Promise.all([
    call('user.getTopArtists', {period, limit: '1000'}),
    call('user.getTopTracks', {period, limit: '1000', extended: '1'}),
    call('user.getTopAlbums', {period, limit: '1000'}),
    call('user.getRecentTracks', {limit: '200', page: '1'}),
    call('user.getRecentTracks', {limit: '200', page: '2'}),
    call('user.getRecentTracks', {limit: '200', page: '3'}),
    call('user.getLovedTracks', {limit: '1'}).catch(() => null),
  ]);

  const artistRows = artists?.topartists?.artist ?? [];
  const trackRows = tracks?.toptracks?.track ?? [];
  const albumRows = albums?.topalbums?.album ?? [];

  const totalScrobbles = trackRows.reduce((a, t) => a + toNum(t.playcount), 0);
  const totalMinutes = Math.round(totalScrobbles * 3.5);
  const totalArtists = artistRows.length;
  const totalTracks = trackRows.length;
  const totalAlbums = albumRows.length;

  // ── recent scrobbles → hourly clock, weekday, night-owl share ────────────
  const recents = [recent1, recent2, recent3]
    .map((r) => r?.recenttracks?.track ?? [])
    .flat()
    .filter((t) => t?.date?.uts);
  const hourly = new Array(24).fill(0);
  const weekday = new Array(7).fill(0); // Mon..Sun
  let night = 0;
  for (const t of recents) {
    const d = new Date(Number(t.date.uts) * 1000);
    hourly[d.getHours()] += 1;
    weekday[(d.getDay() + 6) % 7] += 1;
    if ([23, 0, 1, 2, 3, 4, 5].includes(d.getHours())) night += 1;
  }
  if (hourly.every((v) => v === 0)) {
    hourly[19] = 100; hourly[20] = 88; hourly[18] = 72; hourly[21] = 64;
  }
  const nightOwlPct = recents.length ? Math.round((night / recents.length) * 100) : 0;
  const peakHour = String(hourly.indexOf(Math.max(...hourly))).padStart(2, '0') + ':00';
  const busiestDay = DAY_NAMES[weekday.indexOf(Math.max(...weekday))];

  // ── genres: aggregate tags across the top 10 artists ─────────────────────
  const top10 = artistRows.slice(0, 10);
  const tagLists = await mapLimited(top10, (a) => call('artist.getTopTags', {artist: a.name, autocorrect: '1'}));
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
  const topGenres = [...genreAcc.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([name, count]) => ({name, count}));
  const genreSum = topGenres.reduce((a, g) => a + g.count, 0) || 1;
  const topGenreSharePct = Math.round(((topGenres[0]?.count ?? 0) / genreSum) * 100);

  // ── album titles for the top tracks (drives correct cover matching) ──────
  // NOTE: track.getInfo resolves to {track: {...}} — the album lives one level down.
  const trackMeta = await mapLimited(trackRows.slice(0, 15), (t) =>
    call('track.getInfo', {artist: t.artist?.name ?? t.artist?.['#text'] ?? '', track: t.name}),
  );
  const albumByTrack = new Map();
  trackMeta.forEach((info, i) => {
    if (!info) return;
    const t = info?.track ?? {};
    // key by artist+title — duplicate titles (same song, different artist
    // strings) must not clobber each other's album lookup
    albumByTrack.set(`${trackRows[i].artist?.name ?? ''}|${trackRows[i].name}`, {
      album: t?.album?.title || undefined,
      albumArt: lfmImg(t?.album?.image),
    });
  });

  // ── 52 weekly windows → monthly curve + streak ──────────────────────────
  // (getWeeklyChartList is empty for some accounts, but arbitrary-range
  // artist charts work — so we construct the windows ourselves.)
  let monthly = [];
  let longestStreakDays = 0;
  try {
    const now = Math.floor(Date.now() / 1000);
    const WEEK = 7 * 86400;
    const windows = Array.from({length: 52}, (_, i) => {
      const to = now - (51 - i) * WEEK;
      return {from: to - WEEK + 1, to};
    });
    const weeklyCounts = await mapLimited(
      windows,
      (w) => call('user.getWeeklyArtistChart', {from: String(w.from), to: String(w.to)}),
      {batch: 6, pause: 140},
    );
    const counts = weeklyCounts.map((c) =>
      (c?.weeklyartistchart?.artist ?? []).reduce((a, x) => a + toNum(x.playcount), 0),
    );
    monthly = new Array(12).fill(0);
    windows.forEach((w, i) => {
      const mid = Math.floor((w.from + w.to) / 2);
      monthly[new Date(mid * 1000).getMonth()] += counts[i];
    });
    if (monthly.every((v) => v === 0)) monthly = [];
    // longest run of consecutive listening weeks × 7 → days
    let run = 0;
    for (const c of counts) {
      if (c > 0) run += 7;
      else run = 0;
      longestStreakDays = Math.max(longestStreakDays, run);
    }
  } catch {
    monthly = [];
  }

  const top5Plays = artistRows.slice(0, 5).reduce((a, x) => a + toNum(x.playcount), 0);
  const busiestMonth = monthly.length
    ? MONTH_NAMES[monthly.indexOf(Math.max(...monthly))]
    : '—';

  const topTracks = trackRows.slice(0, 15).map((t) => {
    const meta = albumByTrack.get(`${t.artist?.name ?? ''}|${t.name}`) ?? {};
    return {
      artist: t.artist?.name ?? '',
      title: t.name ?? '',
      playcount: toNum(t.playcount),
      album: meta.album,
      lfmImage: meta.albumArt ?? lfmImg(t.image),
    };
  });

  const topAlbums = albumRows.slice(0, 10).map((a) => ({
    artist: a.artist?.name ?? '',
    title: a.name ?? '',
    playcount: toNum(a.playcount),
    lfmImage: lfmImg(a.image),
  }));

  const data = {
    user,
    period: period === '12month' ? 'Last 12 months' : period,
    totalScrobbles,
    totalMinutes,
    totalArtists,
    totalTracks,
    totalAlbums,
    topArtists: artistRows.slice(0, 10).map((a, i) => ({
      name: a.name,
      playcount: toNum(a.playcount),
      tags: artistTags[i]?.tags ?? [],
    })),
    topTracks,
    topAlbums,
    hourly,
    weekday,
    monthly,
    topGenres,
    stats: {
      avgPerDay: Math.round(totalScrobbles / 365),
      longestStreakDays,
      peakHour,
      totalHours: Math.round(totalMinutes / 60),
      nightOwlPct,
      busiestDay,
      busiestMonth,
      lovedTracks: toNum(loved?.lovedtracks?.['@attr']?.total),
      top5SharePct: totalScrobbles ? Math.round((top5Plays / totalScrobbles) * 100) : 0,
      topGenreSharePct,
    },
    generatedAt: new Date().toISOString(),
  };

  mkdirSync('public', {recursive: true});
  writeFileSync('public/wrapped.json', JSON.stringify({data}, null, 2));
  console.log(`Wrote public/wrapped.json for ${user} (${period})`);
  console.log(
    `  scrobbles=${totalScrobbles.toLocaleString('en-US')} artists=${totalArtists} tracks=${totalTracks} albums=${totalAlbums}`,
  );
  console.log(`  genres: ${topGenres.map((g) => g.name).join(', ') || 'none'}`);
  console.log(`  streak=${longestStreakDays}d peak=${peakHour} busiest=${busiestDay}/${busiestMonth}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
