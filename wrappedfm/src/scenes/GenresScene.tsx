import React from 'react';
import {AbsoluteFill, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import {Backdrop} from '../components/Backdrop';
import {ChapterTag, HandNote, Mono, Poster} from '../components/Type';
import {ShapeField} from '../components/Shapes';
import {alpha, FONTS, resolveThemes} from '../theme';
import type {WrappedData} from '../data/types';

// 08 · All the sounds — the genre spectrum, aggregated across the whole
// year's top artists (not one band's tags). Rows spread to fill the chapter.
export const GenresScene: React.FC<{data: WrappedData}> = ({data}) => {
  const theme = resolveThemes(data.palette, data)[7];
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const genres = data.topGenres.slice(0, 10);
  const max = Math.max(...genres.map((g) => g.count), 1);
  const sum = genres.reduce((a, g) => a + g.count, 0) || 1;
  return (
    <Backdrop theme={theme} art={data.topTracks[3]?.art ?? data.topTracks[0]?.art} tint={data.topTracks[3]?.color ?? data.topTracks[0]?.color}>
      <AbsoluteFill style={{padding: '150px 64px 0'}}>
        <ChapterTag theme={theme} num="08" label="the sound spectrum" delay={2} />
        <div style={{marginTop: 36}}>
          <Poster theme={theme} lines={['every sound', 'you touched']} size={100} delay={6} accentWords={['touched']} />
        </div>

        {/* radar — one vertex per genre, radius is share of sound */}
        <div
          style={{
            position: 'absolute',
            left: 64,
            right: 64,
            top: 596,
            bottom: 336,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {(() => {
            const n = Math.max(genres.length, 3);
            const R = 270;
            const CX = 476;
            const CY = 494;
            const grow = spring({frame: frame - 16, fps, config: {damping: 16}});
            const pt = (i: number, r: number) => {
              const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
              return [CX + r * Math.cos(a), CY + r * Math.sin(a)] as const;
            };
            const pal = data.palette && data.palette.length ? data.palette : [theme.accent];
            const shade = (i: number) => pal[i % pal.length];
            const poly = genres
              .map((g, i) => pt(i, Math.max(8, R * (g.count / max)) * grow).join(','))
              .join(' ');
            const ring = (f: number) =>
              Array.from({length: n}, (_, i) => pt(i, R * f).join(',')).join(' ');
            return (
              <svg
                width={952}
                height={988}
                viewBox="0 0 952 988"
                style={{display: 'block', overflow: 'visible'}}
              >
                {[0.33, 0.66, 1].map((f) => (
                  <polygon
                    key={f}
                    points={ring(f)}
                    fill="none"
                    stroke={alpha(theme.fg, 0.18)}
                    strokeWidth={2}
                  />
                ))}
                <polygon
                  points={poly}
                  fill={alpha(theme.accent, 0.22)}
                  stroke="none"
                />
                {genres.map((g, i) => {
                  const j = (i + 1) % genres.length;
                  const [x1, y1] = pt(i, Math.max(8, R * (g.count / max)) * grow);
                  const [x2, y2] = pt(j, Math.max(8, R * (genres[j].count / max)) * grow);
                  const dp = spring({frame: frame - 22 - i * 3, fps, config: {damping: 14}});
                  const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
                  const lx = CX + (R + 66) * Math.cos(a);
                  const ly = CY + (R + 66) * Math.sin(a);
                  const anchor = Math.cos(a) > 0.3 ? 'start' : Math.cos(a) < -0.3 ? 'end' : 'middle';
                  return (
                    <g key={g.name} opacity={dp}>
                      <line
                        x1={x1}
                        y1={y1}
                        x2={x2}
                        y2={y2}
                        stroke={shade(i)}
                        strokeWidth={7}
                        strokeLinecap="round"
                      />
                      <circle cx={x1} cy={y1} r={11} fill={shade(i)} />
                      <text
                        x={lx}
                        y={ly - 8}
                        textAnchor={anchor}
                        fill={theme.fg}
                        fontFamily={FONTS.mono}
                        fontWeight={700}
                        fontSize={24}
                      >
                        {g.name}
                      </text>
                      <text
                        x={lx}
                        y={ly + 20}
                        textAnchor={anchor}
                        fill={theme.accentText}
                        fontFamily={FONTS.mono}
                        fontWeight={700}
                        fontSize={22}
                      >
                        {Math.round((g.count / sum) * 100)}%
                      </text>
                    </g>
                  );
                })}
              </svg>
            );
          })()}
        </div>

        <div style={{position: 'absolute', left: 64, right: 64, bottom: 276}}>
          <Mono theme={theme} size={26} delay={40}>
            {`aggregated across your top artists — every style, not just one band's tag`}
          </Mono>
        </div>

        <div style={{position: 'absolute', left: 64, bottom: 150}}>
          <HandNote
            theme={theme}
            text={`${genres[0]?.name ?? 'your sound'} led the pack at ${Math.round(((genres[0]?.count ?? 0) / sum) * 100)}%`}
            size={56}
            delay={54}
            rotate={-2}
            color={theme.accentText}
          />
        </div>
      </AbsoluteFill>
      <ShapeField theme={theme} seed={11} count={8} opacity={0.3} />
    </Backdrop>
  );
};
