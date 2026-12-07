import React from 'react';
import {AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig} from 'remotion';
import {
  TransitionSeries,
  linearTiming,
  type TransitionPresentation,
} from '@remotion/transitions';
import {slide} from '@remotion/transitions/slide';
import {wipe} from '@remotion/transitions/wipe';
import {clockWipe} from '@remotion/transitions/clock-wipe';
import {iris} from '@remotion/transitions/iris';
import {
  CUT,
  FILM,
  FILM_DURATION,
  FONTS,
  SCENE_DEFS,
  SCENE_STARTS,
  resolveThemes,
  alpha,
} from './theme';
import type {WrappedData} from './data/types';
import {demoWrapped} from './data/demoWrapped';
import {normalizeData} from './data/normalize';
import {IntroScene} from './scenes/IntroScene';
import {MinutesScene} from './scenes/MinutesScene';
import {MonthsScene} from './scenes/MonthsScene';
import {ArtistScene} from './scenes/ArtistScene';
import {ArtistsScene} from './scenes/ArtistsScene';
import {TracksScene} from './scenes/TracksScene';
import {AlbumsScene} from './scenes/AlbumsScene';
import {GenresScene} from './scenes/GenresScene';
import {ClockScene} from './scenes/ClockScene';
import {ReceiptScene} from './scenes/ReceiptScene';
import {OutroScene} from './scenes/OutroScene';
import {Mixtape, NowPlaying, mixtapeIndexAt} from './components/Music';

const SCENES = [
  IntroScene,
  MinutesScene,
  MonthsScene,
  ArtistScene,
  ArtistsScene,
  TracksScene,
  AlbumsScene,
  GenresScene,
  ClockScene,
  ReceiptScene,
  OutroScene,
];

// One varied move per cut — no dissolve-only montage.
const PRESENTATIONS: TransitionPresentation<any>[] = [
  slide({direction: 'from-bottom'}),
  wipe({direction: 'from-left'}),
  slide({direction: 'from-right'}),
  wipe({direction: 'from-bottom'}),
  wipe({direction: 'from-right'}),
  slide({direction: 'from-bottom'}),
  wipe({direction: 'from-top'}),
  clockWipe({width: FILM.width, height: FILM.height}),
  slide({direction: 'from-right'}),
  iris({width: FILM.width, height: FILM.height}),
];

const fadeTiming = linearTiming({durationInFrames: CUT});

export const WrappedFilm: React.FC<{data?: WrappedData}> = ({
  data: rawData = demoWrapped,
}) => {
  const data = normalizeData(rawData);
  return (
    <AbsoluteFill style={{backgroundColor: '#181310'}}>
      <TransitionSeries>
        {SCENES.map((Scene, i) => (
          <React.Fragment key={SCENE_DEFS[i].id}>
            {i > 0 && (
              <TransitionSeries.Transition
                presentation={PRESENTATIONS[i - 1]}
                timing={fadeTiming}
              />
            )}
            <TransitionSeries.Sequence
              durationInFrames={SCENE_DEFS[i].dur}
              name={SCENE_DEFS[i].label}
            >
              <Scene data={data} />
            </TransitionSeries.Sequence>
          </React.Fragment>
        ))}
      </TransitionSeries>

      {/* the mixtape: continuous music under every chapter */}
      <Mixtape tracks={data.topTracks} duration={FILM_DURATION} topArtist={data.topArtists[0]?.name} />

      <FilmChrome total={SCENES.length} data={data} />
    </AbsoluteFill>
  );
};

const FilmChrome: React.FC<{total: number; data: WrappedData}> = ({data}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  void fps;
  // chapter index at this frame
  let idx = 0;
  for (let i = 0; i < SCENE_STARTS.length; i++) {
    if (frame >= SCENE_STARTS[i]) idx = i;
  }
  const theme = resolveThemes(data.palette, data)[idx];
  const progress = interpolate(frame, [0, FILM_DURATION], [0, 1], {
    extrapolateRight: 'clamp',
  });
  const mixIdx = mixtapeIndexAt(frame, data.topTracks, FILM_DURATION, data.topArtists[0]?.name);
  const nowPlaying = mixIdx >= 0 ? data.topTracks[mixIdx] : undefined;

  return (
    <>
      {/* top: wordmark + chapter segments */}
      <div
        style={{
          position: 'absolute',
          top: 44,
          left: 48,
          right: 48,
          display: 'flex',
          alignItems: 'center',
          gap: 22,
        }}
      >
        <span
          style={{
            fontFamily: FONTS.mono,
            fontWeight: 700,
            fontSize: 26,
            letterSpacing: '0.1em',
            color: theme.fg,
          }}
        >
          wrappedfm
        </span>
        <div style={{flex: 1, display: 'flex', gap: 7}}>
          {SCENE_DEFS.map((s, i) => {
            const local = Math.min(
              1,
              Math.max(0, (frame - SCENE_STARTS[i]) / s.dur),
            );
            return (
              <div
                key={s.id}
                style={{
                  flex: 1,
                  height: 7,
                  borderRadius: 99,
                  background: alpha(theme.fg, 0.28),
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    width: `${local * 100}%`,
                    height: '100%',
                    borderRadius: 99,
                    background: i === idx ? theme.accent : alpha(theme.fg, 0.55),
                  }}
                />
              </div>
            );
          })}
        </div>
        <span
          style={{
            fontFamily: FONTS.mono,
            fontWeight: 700,
            fontSize: 25,
            color: alpha(theme.fg, 0.8),
            whiteSpace: 'nowrap',
          }}
        >
          {String(idx + 1).padStart(2, '0')}/{String(SCENE_DEFS.length).padStart(2, '0')}
        </span>
      </div>

      {/* bottom: now playing + progress */}
      <div
        style={{
          position: 'absolute',
          bottom: 44,
          left: 48,
          right: 48,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 24,
        }}
      >
        <NowPlaying theme={theme} track={nowPlaying} />
        <span
          style={{
            fontFamily: FONTS.mono,
            fontWeight: 700,
            fontSize: 25,
            color: alpha(theme.fg, 0.8),
            whiteSpace: 'nowrap',
          }}
        >
          {Math.round(progress * 100)}%
        </span>
      </div>
    </>
  );
};

export const FILM_META = {
  ...FILM,
  durationInFrames: FILM_DURATION,
};
