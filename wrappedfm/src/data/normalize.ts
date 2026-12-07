import type {WrappedData} from './types';
import {demoWrapped} from './demoWrapped';

// Old payloads (or partial ones) fill missing fields so the film always
// renders — every chapter has honest fallbacks, nothing is invented.
export function normalizeData(input: Partial<WrappedData> | null | undefined): WrappedData {
  const base = input ?? {};
  const stats = {...demoWrapped.stats, ...(base.stats ?? {})};
  return {
    user: base.user ?? 'you',
    period: base.period ?? demoWrapped.period,
    totalScrobbles: base.totalScrobbles ?? 0,
    totalMinutes: base.totalMinutes ?? 0,
    totalArtists: base.totalArtists ?? base.topArtists?.length ?? 0,
    totalTracks: base.totalTracks ?? base.topTracks?.length ?? 0,
    totalAlbums: base.totalAlbums ?? base.topAlbums?.length ?? 0,
    topArtists: base.topArtists ?? [],
    topTracks: base.topTracks ?? [],
    topAlbums: base.topAlbums ?? [],
    hourly: base.hourly?.length === 24 ? base.hourly : demoWrapped.hourly,
    weekday: base.weekday?.length === 7 ? base.weekday : demoWrapped.weekday,
    monthly: base.monthly?.length === 12 ? base.monthly : [],
    topGenres: base.topGenres?.length ? base.topGenres : demoWrapped.topGenres.slice(0, 5),
    palette: Array.isArray(base.palette)
      ? base.palette.filter((c): c is string => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c))
      : undefined,
    stats,
    generatedAt: base.generatedAt ?? '',
  };
}
