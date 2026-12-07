export type WrappedArtist = {
  name: string;
  playcount: number;
  art?: string; // public/art/… (local file for Remotion staticFile)
  audio?: string; // public/audio/… preview clip
  color?: string; // lifted dominant cover color (#rrggbb) — tints this artist's veil
  tags?: string[]; // top 3 genre tags of this artist (Last.fm)
};

export type WrappedTrack = {
  artist: string;
  title: string;
  playcount: number;
  album?: string; // album title (Last.fm track.getInfo) — drives correct art matching
  art?: string;
  audio?: string;
  color?: string; // lifted dominant cover color (#rrggbb) — tints this track's veil
};

export type WrappedAlbum = {
  artist: string;
  title: string;
  playcount: number;
  art?: string;
  color?: string; // lifted dominant cover color (#rrggbb) — tints this album's veil
};

export type WrappedStats = {
  avgPerDay: number;
  longestStreakDays: number;
  peakHour: string;
  totalHours: number;
  nightOwlPct: number; // share of scrobbles between 23:00–05:00
  busiestDay: string; // weekday name, e.g. "Friday"
  busiestMonth: string; // month name, e.g. "October"
  lovedTracks: number; // loved tracks on Last.fm
  top5SharePct: number; // share of plays by the top 5 artists
  topGenreSharePct: number; // share of the #1 genre across tagged plays
};

export type WrappedData = {
  user: string; // used for fetching only — never rendered on screen
  period: string;
  totalScrobbles: number;
  totalMinutes: number;
  totalArtists: number;
  totalTracks: number;
  totalAlbums: number;
  topArtists: WrappedArtist[];
  topTracks: WrappedTrack[];
  topAlbums: WrappedAlbum[];
  hourly: number[]; // 24 buckets, 0-23
  weekday: number[]; // 7 buckets, Mon..Sun
  monthly: number[]; // 12 buckets, Jan..Dec (scrobbles)
  topGenres: {name: string; count: number}[]; // aggregated across top artists
  palette?: string[]; // dominant cover colors (server-extracted) — drives film accents
  stats: WrappedStats;
  generatedAt: string;
};
