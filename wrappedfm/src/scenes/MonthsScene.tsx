import React from 'react';
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import {Backdrop} from '../components/Backdrop';
import {ChapterTag, HandNote, Mono, Poster} from '../components/Type';
import {alpha, FONTS, hexToRgb, mix, resolveThemes} from '../theme';
import type {WrappedData} from '../data/types';

const MONTHS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
const MONTH_NAMES = [
  'january', 'february', 'march', 'april', 'may', 'june',
  'july', 'august', 'september', 'october', 'november', 'december',
];

// 03 · The year — twelve monthly bars from real weekly charts.
export const MonthsScene: React.FC<{data: WrappedData}> = ({data}) => {
  const theme = resolveThemes(data.palette, data)[2];
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const vals = data.monthly.length === 12 ? data.monthly : new Array(12).fill(0);
  const max = Math.max(...vals, 1);
  const peak = vals.indexOf(max);
  const sum = vals.reduce((a, b) => a + b, 0);
  const H = 560;
  return (
    <Backdrop theme={theme} art={data.topTracks[2]?.art} tint={data.topTracks[2]?.color}>
      <AbsoluteFill style={{padding: '150px 64px 0'}}>
        <ChapterTag theme={theme} num="03" label="the year, charted" delay={2} />
        <div style={{marginTop: 40}}>
          <Poster theme={theme} lines={['the months,', 'on record']} size={110} delay={6} accentWords={['record']} />
        </div>

        {/* chart */}
        <div
          style={{
            position: 'absolute',
            left: 64,
            right: 64,
            top: 640,
            height: H + 90,
          }}
        >
          <div style={{display: 'flex', alignItems: 'flex-end', gap: 14, height: H}}>
            {vals.map((v, i) => {
              const p = spring({frame: frame - 14 - i * 3, fps, config: {damping: 18}});
              const h = Math.max(10, H * (v / max));
              const isPeak = i === peak && sum > 0;
              return (
                <div key={i} style={{flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center'}}>
                  {isPeak && (
                    <div
                      style={{
                        fontFamily: FONTS.mono,
                        fontWeight: 700,
                        fontSize: 26,
                        color: theme.accentText,
                        marginBottom: 10,
                        opacity: p,
                      }}
                    >
                      {Math.round(v).toLocaleString('en-US')}
                    </div>
                  )}
                  <div
                    style={{
                      width: '100%',
                      height: h * p,
                      borderRadius: 12,
                      background:
                        isPeak || sum === 0
                          ? theme.accent
                          : mix(theme.accent, [255, 255, 255], 0.15 + 0.4 * (1 - v / max)),
                    }}
                  />
                </div>
              );
            })}
          </div>
          <div
            style={{
              display: 'flex',
              gap: 14,
              marginTop: 16,
              borderTop: `3px solid ${alpha(theme.fg, 0.6)}`,
              paddingTop: 14,
            }}
          >
            {MONTHS.map((m, i) => (
              <span
                key={i}
                style={{
                  flex: 1,
                  textAlign: 'center',
                  fontFamily: FONTS.mono,
                  fontWeight: 700,
                  fontSize: 26,
                  color: i === peak && sum > 0 ? theme.accentText : alpha(theme.fg, sum > 0 ? 0.6 : 0.3),
                }}
              >
                {m}
              </span>
            ))}
          </div>
        </div>

        <div style={{position: 'absolute', left: 64, bottom: 170}}>
          {sum > 0 ? (
            <HandNote
              theme={theme}
              text={`${MONTH_NAMES[peak]} was the peak — ${Math.round((vals[peak] / sum) * 100)}% of the year`}
              size={54}
              delay={44}
              rotate={-2}
            />
          ) : (
            <Mono theme={theme} size={28} delay={30}>
              weekly chart data not available for this account yet
            </Mono>
          )}
        </div>
      </AbsoluteFill>
    </Backdrop>
  );
};
