import React from 'react';
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import {Backdrop} from '../components/Backdrop';
import {ChapterTag, HandNote, Poster} from '../components/Type';
import {EqBars} from '../components/Music';
import {ShapeField, Spark} from '../components/Shapes';
import {Ticker} from '../components/Rows';
import {Cover} from '../components/Cover';
import {resolveThemes} from '../theme';
import type {WrappedData} from '../data/types';

// 01 · Overture — cream poster, cover filmstrip, handwritten kicker.
export const IntroScene: React.FC<{data: WrappedData}> = ({data}) => {
  const theme = resolveThemes(data.palette, data)[0];
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const covers = data.topTracks.slice(0, 5);
  return (
    <Backdrop theme={theme} art={data.topTracks[0]?.art} tint={data.topTracks[0]?.color}>
      <AbsoluteFill style={{padding: '150px 64px 0'}}>
        <ChapterTag theme={theme} num="01" label="a year of scrobbles" />
        <div style={{marginTop: 44}}>
          <Poster theme={theme} lines={['Your year', 'in sound']} size={176} accentWords={['sound']} />
        </div>
        <div style={{marginTop: 20, marginLeft: 8}}>
          <HandNote theme={theme} text="the mixtape edition" size={66} delay={16} rotate={-3} />
        </div>
      </AbsoluteFill>

      {/* drifting filmstrip of real covers */}
      <div
        style={{
          position: 'absolute',
          top: 830,
          left: 0,
          right: 0,
          height: 420,
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            position: 'absolute',
            display: 'flex',
            gap: 32,
            left: 10,
            top: 16,
            transform: `translateX(${-interpolate(frame, [0, 140], [0, 60], {extrapolateRight: 'extend'})}px)`,
          }}
        >
          {covers.map((t, i) => {
            const p = spring({frame: frame - 10 - i * 3, fps, config: {damping: 17}});
            const tilt = i % 2 === 0 ? -4 : 3;
            return (
              <div
                key={t.title}
                style={{
                  opacity: p,
                  transform: `scale(${0.85 + p * 0.15}) rotate(${tilt + (1 - p) * 10}deg)`,
                }}
              >
                <Cover
                  art={t.art}
                  letter={t.title}
                  size={350}
                  radius={20}
                  rotate={0}
                  theme={theme}
                  shadow={i % 2 === 0 ? 'print' : 'none'}
                />
              </div>
            );
          })}
        </div>
      </div>

      <AbsoluteFill style={{padding: '0 64px', justifyContent: 'flex-end', paddingBottom: 148}}>
        <div style={{display: 'flex', alignItems: 'center', gap: 20, marginBottom: 24}}>
          <Spark size={54} color={theme.accent} delay={24} rotate={12} />
          <EqBars theme={theme} bars={24} height={86} />
        </div>
        <Ticker
          theme={theme}
          text={data.topArtists.slice(0, 5).map((a) => a.name.toUpperCase()).join('  ·  ')}
          size={30}
          durationInFrames={140}
        />
      </AbsoluteFill>

      <ShapeField theme={theme} seed={5} count={7} opacity={0.5} />
    </Backdrop>
  );
};
