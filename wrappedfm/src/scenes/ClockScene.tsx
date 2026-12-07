import React from 'react';
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import {Backdrop} from '../components/Backdrop';
import {ChapterTag, HandNote, Mono} from '../components/Type';
import {alpha, FONTS, resolveThemes} from '../theme';
import type {WrappedData} from '../data/types';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const DAY_FULL = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

// 09 · The clock — 24-hour radial dial + weekday strip, ink.
export const ClockScene: React.FC<{data: WrappedData}> = ({data}) => {
  const theme = resolveThemes(data.palette, data)[8];
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const hourly = data.hourly.length === 24 ? data.hourly : new Array(24).fill(0);
  const max = Math.max(...hourly, 1);
  const peak = hourly.indexOf(max);
  const weekday = data.weekday.length === 7 ? data.weekday : new Array(7).fill(0);
  const busiestDay = weekday.indexOf(Math.max(...weekday, 1));

  const CX = 540;
  const CY = 985;
  const R0 = 250; // inner radius where bars start
  const RMAX = 240; // longest bar (kept inside the frame)

  return (
    <Backdrop theme={theme} art={data.topTracks[4]?.art ?? data.topTracks[0]?.art} tint={data.topTracks[4]?.color ?? data.topTracks[0]?.color}>
      <AbsoluteFill style={{padding: '150px 64px 0'}}>
        <ChapterTag theme={theme} num="09" label="when you listen" delay={2} />

        {/* radial dial */}
        <div style={{position: 'absolute', left: 0, top: 0, width: 1080, height: 1920}}>
          {hourly.map((v, h) => {
            const len = 40 + (v / max) * RMAX;
            const p = spring({frame: frame - 14 - h * 2, fps, config: {damping: 22}});
            const isPeak = h === peak;
            return (
              <div
                key={h}
                style={{
                  position: 'absolute',
                  left: CX - 15,
                  top: CY - len,
                  width: 30,
                  height: len,
                  borderRadius: 15,
                  background: isPeak ? '#F5EEE1' : theme.accent,
                  opacity: isPeak ? 1 : 0.9,
                  transformOrigin: '50% 100%',
                  transform: `rotate(${(h / 24) * 360}deg) translateY(${-(R0 + 8)}px) scaleY(${Math.max(0.06, p)})`,
                }}
              />
            );
          })}
          {/* hour labels pinned to the dial edges — 00:00 at the top, clockwise */}
          {([
            {h: 0, pos: {left: '50%', top: 312, transform: 'translateX(-50%)'}},
            {h: 12, pos: {left: '50%', top: 1648, transform: 'translateX(-50%)'}},
            {h: 6, pos: {right: 48, top: 1008}},
            {h: 18, pos: {left: 48, top: 906}},
          ] as const).map(({h, pos}) => (
            <span
              key={h}
              style={{
                position: 'absolute',
                ...pos,
                fontFamily: FONTS.mono,
                fontWeight: 700,
                fontSize: 26,
                color: alpha(theme.fg, 0.6),
              }}
            >
              {String(h).padStart(2, '0')}:00
            </span>
          ))}
          {/* centre readout */}
          <div
            style={{
              position: 'absolute',
              left: CX,
              top: CY,
              transform: 'translate(-50%, -50%)',
              textAlign: 'center',
              width: 420,
            }}
          >
            <div
              style={{
                fontFamily: FONTS.display,
                fontWeight: 800,
                fontSize: 128,
                lineHeight: 0.95,
                color: theme.accentText,
                opacity: spring({frame: frame - 10, fps, config: {damping: 20}}),
              }}
            >
              {String(peak).padStart(2, '0')}:00
            </div>
            <div
              style={{
                fontFamily: FONTS.mono,
                fontSize: 27,
                letterSpacing: '0.1em',
                textTransform: 'uppercase',
                color: alpha(theme.fg, 0.66),
                marginTop: 10,
              }}
            >
              peak hour
            </div>
          </div>
        </div>

        {/* weekday strip */}
        <div
          style={{
            position: 'absolute',
            left: 64,
            right: 64,
            bottom: 300,
            display: 'flex',
            gap: 12,
          }}
        >
          {weekday.map((v, i) => {
            const p = interpolate(frame, [50 + i * 3, 62 + i * 3], [0, 1], {
              extrapolateLeft: 'clamp',
              extrapolateRight: 'clamp',
            });
            const isBusiest = i === busiestDay;
            return (
              <div
                key={i}
                style={{
                  flex: 1,
                  textAlign: 'center',
                  padding: '14px 0',
                  borderRadius: 12,
                  background: isBusiest ? theme.accent : alpha(theme.fg, 0.08),
                  color: isBusiest ? theme.bg : theme.fg,
                  opacity: p,
                  transform: `translateY(${(1 - p) * 14}px)`,
                }}
              >
                <div style={{fontFamily: FONTS.mono, fontWeight: 700, fontSize: 25}}>
                  {DAYS[i]}
                </div>
              </div>
            );
          })}
        </div>

        <div style={{position: 'absolute', left: 64, right: 64, bottom: 150, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end'}}>
          <HandNote
            theme={theme}
            text={`night owl — ${data.stats.nightOwlPct}% of it after dark`}
            size={56}
            delay={60}
            rotate={-2}
          />
          <Mono theme={theme} size={26} delay={64}>
            {`${DAY_FULL[busiestDay]}s ran loudest`}
          </Mono>
        </div>
      </AbsoluteFill>
    </Backdrop>
  );
};
