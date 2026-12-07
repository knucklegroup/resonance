import React from 'react';
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import {Backdrop} from '../components/Backdrop';
import {ChapterTag, HandNote, Odometer, Poster} from '../components/Type';
import {Spark} from '../components/Shapes';
import {alpha, FONTS, resolveThemes} from '../theme';
import type {WrappedData} from '../data/types';

// 02 · The total — giant rolling odometer on ink.
export const MinutesScene: React.FC<{data: WrappedData}> = ({data}) => {
  const theme = resolveThemes(data.palette, data)[1];
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const days = (data.totalMinutes / 1440).toFixed(1);
  const yearShare = Math.min(1, data.totalMinutes / 525600); // minutes in a year
  const ringP = spring({frame: frame - 42, fps, config: {damping: 22}});
  const CIRC = 2 * Math.PI * 42;
  const facts = [
    {v: data.totalScrobbles.toLocaleString('en-US'), l: 'scrobbles'},
    {v: data.totalArtists.toLocaleString('en-US'), l: 'artists heard'},
    {v: String(data.stats.avgPerDay), l: 'a day, on average'},
  ];
  return (
    <Backdrop theme={theme} art={data.topTracks[1]?.art} tint={data.topTracks[1]?.color}>
      <AbsoluteFill style={{padding: '150px 64px 0'}}>
        <ChapterTag theme={theme} num="02" label="the total" delay={2} />
        <div style={{marginTop: 64}}>
          <Odometer theme={theme} to={data.totalMinutes} size={196} delay={8} />
        </div>
        <div style={{marginTop: 18}}>
          <Poster theme={theme} lines={['minutes of', 'pure sound']} size={100} delay={16} accentWords={['sound']} />
        </div>
        <div style={{marginTop: 26, marginLeft: 6}}>
          <HandNote
            theme={theme}
            text={`that's ${days} days nonstop`}
            size={62}
            delay={34}
            rotate={-2}
          />
        </div>

        {/* share-of-year ring gauge — full-width flex column so the ring
            and its (wider) caption share one center line */}
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: 1105,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
          }}
        >
          <div style={{position: 'relative', width: 330, height: 330}}>
            <svg
              width={330}
              height={330}
              viewBox="0 0 100 100"
              style={{transform: 'rotate(-90deg)', display: 'block'}}
            >
              <circle cx="50" cy="50" r="42" fill="none" stroke={alpha(theme.fg, 0.16)} strokeWidth={8} />
              <circle
                cx="50"
                cy="50"
                r="42"
                fill="none"
                stroke={theme.accent}
                strokeWidth={8}
                strokeLinecap="round"
                strokeDasharray={CIRC}
                strokeDashoffset={CIRC * (1 - yearShare * ringP)}
              />
            </svg>
            <div
              style={{
                position: 'absolute',
                inset: 0,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <span
                style={{
                  fontFamily: FONTS.display,
                  fontWeight: 800,
                  fontSize: 72,
                  color: theme.fg,
                  opacity: ringP,
                }}
              >
                {(yearShare * 100).toFixed(1)}%
              </span>
              <span
                style={{
                  fontFamily: FONTS.mono,
                  fontSize: 25,
                  letterSpacing: '0.08em',
                  color: alpha(theme.fg, 0.62),
                  marginTop: 6,
                }}
              >
                OF YOUR YEAR
              </span>
            </div>
          </div>
          <div
            style={{
              textAlign: 'center',
              fontFamily: FONTS.mono,
              fontSize: 22,
              color: alpha(theme.fg, 0.5),
              marginTop: 10,
              whiteSpace: 'nowrap',
            }}
          >
            {`525,600 min in a year — you spent ${Math.round(data.totalMinutes).toLocaleString('en-US')}`}
          </div>
        </div>

        {/* fact rule: three stats on one line, thin separators */}
        <div
          style={{
            position: 'absolute',
            left: 64,
            right: 64,
            bottom: 210,
            display: 'flex',
            alignItems: 'stretch',
          }}
        >
          {facts.map((f, i) => {
            const p = interpolate(frame, [40 + i * 6, 54 + i * 6], [0, 1], {
              extrapolateLeft: 'clamp',
              extrapolateRight: 'clamp',
            });
            return (
              <React.Fragment key={f.l}>
                {i > 0 && (
                  <div style={{width: 2, background: alpha(theme.fg, 0.25), margin: '0 34px'}} />
                )}
                <div
                  style={{
                    flex: 1,
                    opacity: p,
                    transform: `translateY(${interpolate(p, [0, 1], [18, 0])}px)`,
                  }}
                >
                  <div
                    style={{
                      fontFamily: FONTS.mono,
                      fontWeight: 700,
                      fontSize: 42,
                      color: theme.fg,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {f.v}
                  </div>
                  <div
                    style={{
                      fontFamily: FONTS.mono,
                      fontSize: 25,
                      color: alpha(theme.fg, 0.6),
                      marginTop: 6,
                    }}
                  >
                    {f.l}
                  </div>
                </div>
              </React.Fragment>
            );
          })}
        </div>

        {/* sweep rule */}
        <div
          style={{
            position: 'absolute',
            left: 64,
            right: 64,
            bottom: 160,
            height: 8,
            borderRadius: 5,
            background: alpha(theme.fg, 0.15),
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              width: `${interpolate(frame, [30, 120], [0, 100], {
                extrapolateLeft: 'clamp',
                extrapolateRight: 'clamp',
              })}%`,
              height: '100%',
              background: theme.accent2,
            }}
          />
        </div>
        <div style={{position: 'absolute', right: 70, top: 320, opacity: 0.9}}>
          <Spark size={64} color={theme.accent} delay={20} rotate={18} />
        </div>
      </AbsoluteFill>
    </Backdrop>
  );
};
