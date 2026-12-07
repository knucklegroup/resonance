import React from 'react';
import {AbsoluteFill, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import {Backdrop} from '../components/Backdrop';
import {ChapterTag, HandNote, Poster} from '../components/Type';
import {MiniRow, Ticker} from '../components/Rows';
import {Vinyl} from '../components/Cover';
import {alpha, FONTS, fit, resolveThemes} from '../theme';
import type {WrappedData} from '../data/types';

// 06 · On rotation — spinning vinyl hero + the top-11 countdown, cherry.
export const TracksScene: React.FC<{data: WrappedData}> = ({data}) => {
  const theme = resolveThemes(data.palette, data)[5];
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const hero = data.topTracks[0];
  if (!hero) return null;
  const p = spring({frame: frame - 8, fps, config: {damping: 19}});
  const rest = data.topTracks.slice(1, 11);
  return (
    <Backdrop theme={theme} art={data.topTracks[0]?.art} tint={data.topTracks[0]?.color}>
      <AbsoluteFill style={{padding: '150px 64px 0'}}>
        <ChapterTag theme={theme} num="06" label="songs on repeat" delay={2} />

        {/* vinyl hero */}
        <div style={{marginTop: 32, display: 'flex', alignItems: 'center', gap: 38}}>
          <div
            style={{
              opacity: p,
              transform: `translateX(${(1 - p) * -60}px)`,
            }}
          >
            <Vinyl art={hero.art} size={300} theme={theme} />
          </div>
          <div style={{flex: 1, minWidth: 0}}>
            <span
              style={{
                display: 'inline-block',
                fontFamily: FONTS.mono,
                fontWeight: 700,
                fontSize: 26,
                letterSpacing: '0.12em',
                color: theme.bg,
                background: theme.accent,
                padding: '8px 18px',
                borderRadius: 10,
                opacity: p,
              }}
            >
              #1 MOST PLAYED
            </span>
            <div
              style={{
                marginTop: 18,
                fontFamily: FONTS.display,
                fontWeight: 800,
                fontSize: fit(hero.title, 76, 40),
                lineHeight: 1.0,
                letterSpacing: '-0.015em',
                textTransform: 'uppercase',
                color: theme.fg,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {hero.title}
            </div>
            <div
              style={{
                marginTop: 12,
                fontFamily: FONTS.mono,
                fontWeight: 700,
                fontSize: 30,
                color: alpha(theme.fg, 0.72),
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {hero.artist} · {hero.playcount.toLocaleString('en-US')} plays
            </div>
          </div>
        </div>
        <div style={{marginTop: 14, marginLeft: 8}}>
          <HandNote
            theme={theme}
            text={`${hero.playcount} plays this year, all accounted for`}
            size={48}
            delay={24}
            rotate={-2}
          />
        </div>

        {/* ranks 2–11 in two columns */}
        <div
          style={{
            marginTop: 28,
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 14,
          }}
        >
          {rest.slice(0, 10).map((t, i) => (
            <MiniRow
              key={`${t.title}-${t.artist}`}
              theme={theme}
              rank={i + 2}
              title={t.title}
              sub={t.artist}
              value={`${t.playcount}×`}
              art={t.art}
              delay={26 + i * 3}
              compact
            />
          ))}
        </div>

        {/* bottom ticker */}
        <div style={{position: 'absolute', left: 64, right: 64, bottom: 168}}>
          <Ticker
            theme={theme}
            text="ON ROTATION · NO SKIPS · ALL GENRES WELCOME"
            size={28}
            durationInFrames={200}
          />
        </div>
      </AbsoluteFill>
    </Backdrop>
  );
};
