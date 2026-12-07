import React from 'react';
import {Audio, interpolate, Sequence, useCurrentFrame} from 'remotion';
import {resolveAsset} from '../data/asset';
import {FONTS, SCENE_STARTS, type ChapterTheme} from '../theme';
import type {WrappedTrack} from '../data/types';

// ─── The mixtape ────────────────────────────────────────────────────────────
// One continuous mixtape across the whole film, roughly one clip per chapter.
// Every segment plays a song that's on screen in its chapter: the intro
// opens with the #1 song, the artist spotlight plays that artist's biggest
// song, the countdown replays the #1 hero, and the rest walk down the chart
// in rank order. Handovers land on chapter starts with DJ crossfades — the
// music never restarts, never double-plays mid-transition.
const XF = 24; // crossfade half-window (frames)
const TAIL = 42; // end fade-out length

type Segment = {track: WrappedTrack; from: number; len: number; cutLocal: number | null};

// One entry per chapter (SCENE_STARTS.length); -1 where no clip fits.
const mixtapeOrder = (tracks: WrappedTrack[], topArtist?: string): number[] => {
  const withAudio = tracks.filter((t) => t.audio);
  const idxOf = (t?: WrappedTrack) => (t && t.audio ? withAudio.indexOf(t) : -1);
  const order: number[] = new Array(SCENE_STARTS.length).fill(-1);
  const used = new Set<number>();
  const fresh = (): number => {
    for (let k = 0; k < withAudio.length; k++) {
      if (!used.has(k)) {
        used.add(k);
        return k;
      }
    }
    return -1;
  };
  const specific = (t?: WrappedTrack): number => {
    const i = idxOf(t);
    if (i >= 0 && !used.has(i)) {
      used.add(i);
      return i;
    }
    return fresh();
  };
  order[0] = specific(tracks[0]); // ch0 intro: the year's #1 song
  order[3] = specific(tracks.find((t) => topArtist != null && t.artist === topArtist && !!t.audio)); // ch3: #1 artist's own song
  const hero = idxOf(tracks[0]);
  order[5] = hero; // ch5 countdown: the #1 hero reprise (dup allowed)
  for (let s = 0; s < order.length; s++) {
    if (order[s] < 0) order[s] = fresh();
  }
  return order;
};

const mixtapeSegments = (tracks: WrappedTrack[], duration: number, topArtist?: string): Segment[] => {
  const withAudio = tracks.filter((t) => t.audio);
  if (withAudio.length === 0) return [];
  const order = mixtapeOrder(tracks, topArtist).filter((i) => i >= 0);
  const n = order.length;
  if (n === 0) return [];
  // Hand-over points: chapter starts when every chapter has a clip, else
  // evenly spread across the film.
  const cuts =
    n >= SCENE_STARTS.length
      ? SCENE_STARTS.slice(0, n)
      : Array.from({length: n}, (_, i) => Math.round((i * duration) / n));
  return order.slice(0, n).map((oi, i) => {
    const from = i === 0 ? 0 : cuts[i] - XF;
    const end = i === n - 1 ? duration : cuts[i + 1] + XF;
    return {
      track: withAudio[oi],
      from,
      len: end - from,
      // handover centre in local frames (null on the closing segment)
      cutLocal: i === n - 1 ? null : cuts[i + 1] - from,
    };
  });
};

export const Mixtape: React.FC<{tracks: WrappedTrack[]; duration: number; topArtist?: string}> = ({
  tracks,
  duration,
  topArtist,
}) => {
  const segments = mixtapeSegments(tracks, duration, topArtist);
  if (segments.length === 0) return null;
  return (
    <>
      {segments.map((seg, i) => {
        const volume = (f: number) => {
          const fadeIn =
            i === 0
              ? interpolate(f, [0, 14], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'})
              : interpolate(f, [0, 2 * XF], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
          if (seg.cutLocal === null) {
            const fadeOut = interpolate(f, [seg.len - TAIL, seg.len], [1, 0], {
              extrapolateLeft: 'clamp',
              extrapolateRight: 'clamp',
            });
            return Math.min(fadeIn, fadeOut);
          }
          const fadeOut = interpolate(f, [seg.cutLocal - XF, seg.cutLocal + XF], [1, 0], {
            extrapolateLeft: 'clamp',
            extrapolateRight: 'clamp',
          });
          return Math.min(fadeIn, fadeOut);
        };
        return (
          <Sequence key={seg.track.title} from={seg.from} durationInFrames={seg.len}>
            <Audio src={resolveAsset(seg.track.audio!)} volume={volume} />
          </Sequence>
        );
      })}
    </>
  );
};

// Which mixtape track plays at a given film frame (for the chrome readout).
// Must mirror the Mixtape (same topArtist) or readout and audio disagree.
export const mixtapeIndexAt = (
  frame: number,
  tracks: WrappedTrack[],
  duration: number,
  topArtist?: string,
): number => {
  const segments = mixtapeSegments(tracks, duration, topArtist);
  if (segments.length === 0) return -1;
  let idx = 0;
  for (let i = 0; i < segments.length; i++) {
    if (frame >= segments[i].from) idx = i;
  }
  return tracks.indexOf(segments[idx].track);
};

// ─── Equalizer ──────────────────────────────────────────────────────────────
export const EqBars: React.FC<{
  theme: ChapterTheme;
  bars?: number;
  height?: number;
  color?: string;
  speed?: number;
}> = ({theme, bars = 32, height = 110, color, speed = 1}) => {
  const frame = useCurrentFrame();
  return (
    <div style={{display: 'flex', alignItems: 'flex-end', gap: 7, height}}>
      {Array.from({length: bars}).map((_, i) => {
        const v =
          0.22 +
          0.78 *
            Math.abs(
              Math.sin(frame / (8.4 / speed) + i * 0.83) * 0.62 +
                Math.sin(frame / (4.9 / speed) + i * 1.61) * 0.38,
            );
        return (
          <div
            key={i}
            style={{
              flex: 1,
              height: height * v,
              borderRadius: 4,
              background: color ?? theme.accent,
            }}
          />
        );
      })}
    </div>
  );
};


// Spinning cassette reel — the "now playing" mark.
export const Reel: React.FC<{size: number; color: string}> = ({size, color}) => {
  const frame = useCurrentFrame();
  return (
    <svg width={size} height={size} viewBox="0 0 100 100">
      <g transform={`rotate(${(frame * 6) % 360} 50 50)`}>
        <circle cx="50" cy="50" r="30" fill="none" stroke={color} strokeWidth="7" />
        <circle cx="50" cy="50" r="7" fill={color} />
        <line x1="50" y1="20" x2="50" y2="38" stroke={color} strokeWidth="6" />
        <line
          x1="50"
          y1="20"
          x2="50"
          y2="38"
          stroke={color}
          strokeWidth="6"
          transform="rotate(120 50 50)"
        />
        <line
          x1="50"
          y1="20"
          x2="50"
          y2="38"
          stroke={color}
          strokeWidth="6"
          transform="rotate(240 50 50)"
        />
      </g>
    </svg>
  );
};

// "Now playing" readout used by the film chrome.
export const NowPlaying: React.FC<{
  theme: ChapterTheme;
  track?: WrappedTrack;
}> = ({theme, track}) => (
  <div style={{display: 'flex', alignItems: 'center', gap: 12, minWidth: 0}}>
    {track?.audio ? <Reel size={34} color={theme.accent} /> : null}
    <span
      style={{
        fontFamily: FONTS.mono,
        fontSize: 25,
        color: theme.fg,
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        opacity: 0.9,
      }}
    >
      {track
        ? `NOW PLAYING · ${track.title} — ${track.artist}`
        : 'NOW PLAYING · your scrobbles'}
    </span>
  </div>
);
