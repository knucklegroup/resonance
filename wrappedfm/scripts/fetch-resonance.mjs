// Fetch a Wrapped payload from the resonance server itself — the
// Last.fm-free counterpart to fetch-lastfm.mjs.
//
// Usage:
//   RESONANCE_API_KEY=xxx node scripts/fetch-resonance.mjs --user knucklehead
//   RESONANCE_API_KEY=xxx node scripts/fetch-resonance.mjs --user knucklehead --period all --api https://resonance.env.pm --limit 50
//
// Writes public/wrapped.json as Remotion input props: { "data": WrappedData }.
//
// What it pulls (all real, no invented numbers):
//   - wrapped?period=…                     → totals, top 5s (with album
//     pairings), streaks, 24x7 clock, 26-week activity grid, averages
//   - stats/{artists,tracks,albums}        → deeper tops (limit, default 50)
//   - loves                                → loved-track count (self only,
//     so run it with the account owner's own key)
//   - monthly buckets are derived from the activity grid, hourly/weekday
//     from the clock, shares from the tops
//
// Honest gaps vs the Last.fm fetcher (documented, not papered over):
//   - genre spectrum: resonance stores no genre catalog, so topGenres is
//     empty and normalize.ts falls back to demo genres for that chapter;
//     art/audio/color fields are left for fetch-itunes.mjs as before
//   - album credits beyond the wrapped top 5 have no artist pairing in
//     the stats endpoint, so topAlbums carries the paired top 5 only
//
// Auth: any personal credential works (PAT, API key, or session token) —
// it rides the Authorization: Bearer header like every other client.

import {writeFileSync, mkdirSync} from 'node:fs';

const argv = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = argv.indexOf(`--${name}`);
  return i === -1 || i + 1 >= argv.length ? fallback : argv[i + 1];
};

const apiBase = (process.env.RESONANCE_API_URL || flag('api', 'http://127.0.0.1:4040')).replace(/\/+$/, '');
const apiKey = process.env.RESONANCE_API_KEY || flag('key', '');
const username = flag('user', process.env.RESONANCE_USER || '');
const period = flag('period', 'year');
const limit = Math.min(200, Math.max(10, parseInt(flag('limit', '50'), 10) || 50));

if (!apiKey) {
  console.error('Missing RESONANCE_API_KEY (or --key): create one in resonance Settings → API keys,');
  console.error('or paste a session token. The film still renders offline on src/data/demoWrapped.ts.');
  process.exit(1);
}
if (!username) {
  console.error('Missing --user <username> (or RESONANCE_USER).');
  process.exit(1);
}
if (!['day', 'week', 'month', 'year', 'all'].includes(period)) {
  console.error(`Unknown --period ${period}; want day|week|month|year|all.`);
  process.exit(1);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function call(path, attempt = 0) {
  const res = await fetch(`${apiBase}${path}`, {
    headers: {authorization: `Bearer ${apiKey}`, accept: 'application/json'},
  }).catch((e) => {
    throw new Error(`${path} failed: ${e.message}`);
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    if ((res.status === 429 || res.status >= 500) && attempt < 2) {
      await sleep(600 * (attempt + 1));
      return call(path, attempt + 1);
    }
    throw new Error(`${path} failed: HTTP ${res.status} ${detail.slice(0, 200)}`);
  }
  return res.json();
}

const sum = (xs) => xs.reduce((a, b) => a + b, 0);
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const hourLabel = (h) => {
  const ap = h < 12 ? 'AM' : 'PM';
  const n = h % 12 === 0 ? 12 : h % 12;
  return `${n} ${ap}`;
};

async function main() {
  const enc = encodeURIComponent(username);
  const wrapped = await call(`/api/v1/users/${enc}/wrapped?period=${period}`);
  const [artists, tracks, albums] = await Promise.all([
    call(`/api/v1/users/${enc}/stats/artists`),
    call(`/api/v1/users/${enc}/stats/tracks`),
    call(`/api/v1/users/${enc}/stats/albums`),
  ]);
  const loves = await call(`/api/v1/users/${enc}/loves`).catch(() => ({items: []}));

  const clock = Array.isArray(wrapped.listening_clock) ? wrapped.listening_clock : [];
  const hourly = Array.from({length: 24}, (_, h) => sum((clock[h] || []).map(Number)));
  const weekday = Array.from(
    {length: 7},
    (_, d) => sum(hourly.map((_, h) => Number((clock[h] || [])[d] || 0))),
  );

  // Monthly buckets come straight from the wrapped response (it covers the
  // full requested period); the 26-week activity grid is only a fallback.
  let monthly = Array.isArray(wrapped.monthly) && wrapped.monthly.length === 12
    ? wrapped.monthly.map((n) => Number(n) || 0)
    : new Array(12).fill(0);
  const activity = wrapped.activity || {};
  if (monthly.reduce((a, b) => a + b, 0) === 0 && activity.start && Array.isArray(activity.weeks)) {
    const start = new Date(`${activity.start}T00:00:00Z`);
    if (!Number.isNaN(start.getTime())) {
      const flat = activity.weeks.flat();
      flat.forEach((plays, i) => {
        if (typeof plays !== 'number' || plays <= 0) return;
        const d = new Date(start.getTime() + i * 86400000);
        monthly[d.getUTCMonth()] += plays;
      });
    }
  }

  const total = wrapped.total_plays || 0;
  const topArtistRows = (artists.items || []).slice(0, limit);
  const top5Plays = topArtistRows.slice(0, 5).reduce((a, r) => a + (r.plays || 0), 0);
  const nightHours = new Set([23, 0, 1, 2, 3, 4]);
  const nightPlays = hourly.reduce((a, n, h) => a + (nightHours.has(h) ? n : 0), 0);
  const peakHour = hourly.indexOf(Math.max(...hourly, 0));
  const busiestDay = WEEKDAYS[weekday.indexOf(Math.max(...weekday, 0))] || '—';
  const busiestMonthIdx = monthly.indexOf(Math.max(...monthly, 0));
  const busiestMonth = total > 0 && busiestMonthIdx >= 0 ? MONTHS[busiestMonthIdx] : '—';

  // Pair track albums from the wrapped top 5 (the stats endpoint only
  // carries "artist - title" strings, split on the first separator).
  const albumByTrack = new Map(
    (wrapped.top_tracks || []).map((t) => [`${t.artist}|||${t.track}`, t.album || null]),
  );
  const topTracks = (tracks.items || []).slice(0, limit).map((r) => {
    const sep = String(r.name || '').indexOf(' - ');
    const artist = sep === -1 ? '' : r.name.slice(0, sep);
    const title = sep === -1 ? r.name : r.name.slice(sep + 3);
    return {
      artist,
      title,
      playcount: r.plays || 0,
      album: albumByTrack.get(`${artist}|||${title}`) || undefined,
    };
  });

  const data = {
    user: username,
    period,
    totalScrobbles: total,
    totalMinutes: wrapped.minutes || 0,
    totalArtists: wrapped.total_artists || 0,
    totalTracks: wrapped.total_tracks || 0,
    totalAlbums: wrapped.total_albums || 0,
    topArtists: topArtistRows.map((r) => ({name: r.name, playcount: r.plays || 0})),
    topTracks,
    topAlbums: (wrapped.top_albums || []).map((a) => ({
      artist: a.artist,
      title: a.album,
      playcount: a.plays || 0,
    })),
    hourly,
    weekday,
    monthly,
    topGenres: [],
    stats: {
      avgPerDay: wrapped.avg_daily_plays || 0,
      longestStreakDays: wrapped.longest_streak || 0,
      peakHour: hourLabel(peakHour),
      totalHours: Math.round((wrapped.minutes || 0) / 60),
      nightOwlPct: total > 0 ? Math.round((nightPlays / total) * 100) : 0,
      busiestDay,
      busiestMonth,
      lovedTracks: (loves.items || []).length,
      top5SharePct: total > 0 ? Math.round((top5Plays / total) * 100) : 0,
      topGenreSharePct: 0,
    },
    generatedAt: new Date().toISOString(),
  };

  mkdirSync(new URL('../public/', import.meta.url), {recursive: true});
  writeFileSync(new URL('../public/wrapped.json', import.meta.url), `${JSON.stringify({data}, null, 2)}\n`);
  console.log(`wrote public/wrapped.json: ${total} plays, ${data.topArtists.length} artists, ${data.topTracks.length} tracks, period=${period}`);
  if (data.topGenres.length === 0) {
    console.log('note: resonance stores no genre catalog — the film falls back to demo genres for that chapter');
  }
}

main().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
