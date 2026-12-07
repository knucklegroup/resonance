import React from 'react';
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import {Backdrop} from '../components/Backdrop';
import {ChapterTag, HandNote, Mono} from '../components/Type';
import {Cassette} from '../components/Cover';
import {EqBars} from '../components/Music';
import {Ticker} from '../components/Rows';
import {Spark} from '../components/Shapes';
import {alpha, FONTS, INK, resolveThemes} from '../theme';
import type {WrappedData} from '../data/types';

// 11 · Sign-off — big year, genres, cassette mascot, marquee.
export const OutroScene: React.FC<{data: WrappedData}> = ({data}) => {
  const theme = resolveThemes(data.palette, data)[10];
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const year = '2026'.split('');
  return (
    <Backdrop theme={theme} art={data.topArtists[0]?.art ?? data.topTracks[0]?.art} tint={data.topArtists[0]?.color ?? data.topTracks[0]?.color}>
      <AbsoluteFill
        style={{
          padding: '150px 64px 430px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
        }}
      >
        <div>
          <ChapterTag theme={theme} num="11" label="that's a wrap" delay={2} />

        {/* the year, digits flipping in */}
        <div style={{marginTop: 40, perspective: 1200, display: 'flex', gap: 18, justifyContent: 'flex-start'}}>
          {year.map((d, i) => {
            const p = spring({frame: frame - 8 - i * 4, fps, config: {damping: 15, stiffness: 120}});
            return (
              <span
                key={i}
                style={{
                  display: 'inline-block',
                  fontFamily: FONTS.display,
                  fontWeight: 800,
                  fontSize: 264,
                  lineHeight: 0.92,
                  color: theme.fg,
                  transformOrigin: '50% 100%',
                  transform: `rotateX(${interpolate(p, [0, 1], [86, 0])}deg)`,
                  opacity: p,
                }}
              >
                {d}
              </span>
            );
          })}
          <div style={{alignSelf: 'flex-start', marginTop: 30}}>
            <Spark size={64} color={theme.accent2} delay={26} rotate={14} />
          </div>
        </div>

        <div style={{marginTop: 8, marginLeft: 4}}>
          <HandNote theme={theme} text="see you next year — keep scrobbling" size={72} delay={26} rotate={-2} color={theme.fg} flourish="underline" />
        </div>

        {/* genre pills — all of them */}
        <div style={{marginTop: 30, display: 'flex', flexWrap: 'wrap', gap: 14}}>
          {data.topGenres.slice(0, 6).map((g, i) => {
            const p = spring({frame: frame - 34 + i * 4, fps, config: {damping: 16}});
            return (
              <span
                key={g.name}
                style={{
                  fontFamily: FONTS.mono,
                  fontWeight: 700,
                  fontSize: 28,
                  color: INK,
                  background: theme.fg,
                  padding: '12px 26px',
                  borderRadius: 999,
                  opacity: p,
                  transform: `scale(${0.7 + p * 0.3})`,
                }}
              >
                {g.name}
              </span>
            );
          })}
          </div>
        </div>

        {/* cassette mascot */}
        <div style={{display: 'flex', justifyContent: 'center'}}>
          {(() => {
            const p = spring({frame: frame - 44, fps, config: {damping: 18}});
            return (
              <div style={{opacity: p, transform: `rotate(${(1 - p) * -8}deg) scale(${0.9 + p * 0.1})`}}>
                <Cassette theme={theme} width={540} label="wrappedfm — 2026" sub="SIDE A→B" />
              </div>
            );
          })()}
        </div>

        {/* the whole year in one line */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'center',
            gap: 44,
          }}
        >
          {[
            {v: data.totalScrobbles.toLocaleString('en-US'), l: 'scrobbles'},
            {v: String(data.topGenres.length), l: 'genres touched'},
            {v: data.totalArtists.toLocaleString('en-US'), l: 'artists'},
          ].map((s, i) => (
            <div key={s.l} style={{textAlign: 'center', opacity: interpolate(frame, [64 + i * 4, 74 + i * 4], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'})}}>
              <div style={{fontFamily: FONTS.mono, fontWeight: 700, fontSize: 34, color: theme.fg}}>{s.v}</div>
              <div style={{fontFamily: FONTS.mono, fontSize: 24, color: alpha(theme.fg, 0.7), marginTop: 4}}>{s.l}</div>
            </div>
          ))}
        </div>
      </AbsoluteFill>

      <AbsoluteFill style={{padding: '0 64px', justifyContent: 'flex-end', paddingBottom: 165}}>
        <div style={{marginBottom: 24}}>
          <EqBars theme={theme} bars={26} height={70} color={theme.fg} />
        </div>
        <Ticker
          theme={theme}
          text={`${data.totalScrobbles.toLocaleString('en-US')} SCROBBLES · EVERY GENRE TOUCHED · SEE YOU NEXT YEAR`}
          size={29}
          durationInFrames={190}
        />
        <div style={{marginTop: 20}}>
          <Mono theme={theme} size={23} delay={40}>
            made with resonance scrobbles · wrappedfm
          </Mono>
        </div>
      </AbsoluteFill>
    </Backdrop>
  );
};
