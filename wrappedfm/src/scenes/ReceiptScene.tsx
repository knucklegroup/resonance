import React from 'react';
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import {Backdrop} from '../components/Backdrop';
import {ChapterTag, HandNote, Stamp} from '../components/Type';
import {alpha, FONTS, PAPER, resolveThemes} from '../theme';
import type {WrappedData} from '../data/types';

const LEAD = ' . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .';

// 10 · The receipt — a printed ticket of the year, line by line.
export const ReceiptScene: React.FC<{data: WrappedData}> = ({data}) => {
  const theme = resolveThemes(data.palette, data)[9];
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  // The ticket feeds in fast, then sits rock still: endless whole-layer drift
  // plus a big blurred shadow repaints every frame and shimmers. Motion is
  // pixel-snapped below for the same reason.
  const paperIn = spring({frame: frame - 4, fps, config: {damping: 22}});
  const feed = interpolate(frame, [4, 90], [0, -46], {extrapolateRight: 'clamp'});
  const s = data.stats;
  const genreSum = data.topGenres.reduce((a, x) => a + x.count, 0) || 1;

  const items = data.topArtists.slice(0, 3).map((a, i) => ({
    n: String(i + 1).padStart(2, '0'),
    label: a.name.toUpperCase(),
    value: `${a.playcount.toLocaleString('en-US')}×`,
    delay: 14 + i * 3,
  }));
  const tracks = data.topTracks.slice(0, 2).map((t, i) => ({
    n: String(i + 4).padStart(2, '0'),
    label: t.title.toUpperCase(),
    value: `${t.playcount.toLocaleString('en-US')}×`,
    delay: 24 + i * 3,
  }));
  const totals = [
    {label: 'MINUTES', value: data.totalMinutes.toLocaleString('en-US'), delay: 48},
    {label: 'SCROBBLES', value: data.totalScrobbles.toLocaleString('en-US'), delay: 51},
    {label: 'STREAK', value: `${s.longestStreakDays} DAYS`, delay: 54},
    {label: 'LOVED', value: String(s.lovedTracks), delay: 57},
  ];

  const Line: React.FC<{delay: number; children: React.ReactNode; bold?: boolean}> = ({
    delay,
    children,
    bold,
  }) => {
    const p = interpolate(frame, [delay, delay + 6], [0, 1], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    });
    return (
      <div
        style={{
          display: 'flex',
          alignItems: 'baseline',
          gap: 10,
          opacity: p,
          transform: `translateX(${Math.round((1 - p) * -14)}px)`,
          fontFamily: FONTS.mono,
          fontWeight: 700,
          fontSize: bold ? 34 : 29,
          color: alpha(PAPER, 0.92),
          whiteSpace: 'nowrap',
          lineHeight: 1.75,
        }}
      >
        {children}
      </div>
    );
  };

  return (
    <Backdrop theme={theme} art={data.topAlbums[1]?.art ?? data.topTracks[0]?.art} tint={data.topAlbums[1]?.color ?? data.topTracks[0]?.color}>
      <AbsoluteFill style={{padding: '150px 64px 0'}}>
        <ChapterTag theme={theme} num="10" label="the receipt" delay={0} />
      </AbsoluteFill>

      {/* receipt paper */}
      <div
        style={{
          position: 'absolute',
          left: 100,
          right: 100,
          top: 268,
          bottom: 260,
          opacity: paperIn,
          transform: `translateY(${Math.round((1 - paperIn) * -90 + feed)}px)`,
        }}
      >
        <div
          style={{
            width: '100%',
            height: '100%',
            background: '#251C14',
            color: PAPER,
            clipPath:
              'polygon(0 0, 100% 0, 100% calc(100% - 22px), 95% 100%, 90% calc(100% - 22px), 85% 100%, 80% calc(100% - 22px), 75% 100%, 70% calc(100% - 22px), 65% 100%, 60% calc(100% - 22px), 55% 100%, 50% calc(100% - 22px), 45% 100%, 40% calc(100% - 22px), 35% 100%, 30% calc(100% - 22px), 25% 100%, 20% calc(100% - 22px), 15% 100%, 10% calc(100% - 22px), 5% 100%, 0 calc(100% - 22px))',
            padding: '46px 56px 70px',
            display: 'flex',
            flexDirection: 'column',
            boxShadow: '0 24px 60px rgba(0,0,0,0.45)',
          }}
        >
          <div style={{textAlign: 'center', fontFamily: FONTS.mono, fontWeight: 700, fontSize: 36, letterSpacing: '0.18em'}}>
            ★ WRAPPEDFM ★
          </div>
          <div style={{textAlign: 'center', fontFamily: FONTS.mono, fontSize: 25, color: alpha(PAPER, 0.6), marginTop: 8}}>
            FY 2026 · EVERY GENRE WELCOME
          </div>
          <div style={{borderTop: `3px dashed ${alpha(PAPER, 0.5)}`, margin: '26px 0 20px'}} />

          {items.map((it) => (
            <Line key={it.n} delay={it.delay}>
              <span>{it.n}</span>
              <span style={{flex: 1, overflow: 'hidden', textOverflow: 'ellipsis'}}>{LEAD.slice(0, 4)}</span>
              <span>{it.label}</span>
              <span style={{flex: 1, overflow: 'hidden', opacity: 0.55}}>{' .' + LEAD.slice(1)}</span>
              <span>{it.value}</span>
            </Line>
          ))}
          {tracks.map((it) => (
            <Line key={it.n} delay={it.delay}>
              <span>{it.n}</span>
              <span style={{flex: 1, overflow: 'hidden', textOverflow: 'ellipsis'}}>{LEAD.slice(0, 4)}</span>
              <span style={{maxWidth: 420, overflow: 'hidden', textOverflow: 'ellipsis'}}>{it.label}</span>
              <span style={{flex: 1, overflow: 'hidden', opacity: 0.55}}>{' .' + LEAD.slice(1)}</span>
              <span>{it.value}</span>
            </Line>
          ))}
          {data.topGenres.slice(0, 3).map((g, i) => (
            <Line key={g.name} delay={32 + i * 3}>
              <span style={{color: alpha(PAPER, 0.55)}}>{'··'}</span>
              <span style={{flex: 1, overflow: 'hidden', opacity: 0.55}}>{LEAD}</span>
              <span style={{maxWidth: 380, overflow: 'hidden', textOverflow: 'ellipsis'}}>{g.name}</span>
              <span style={{flex: 1, overflow: 'hidden', opacity: 0.55}}>{' .' + LEAD.slice(1)}</span>
              <span>{Math.round((g.count / genreSum) * 100)}%</span>
            </Line>
          ))}

          <div style={{borderTop: `3px dashed ${alpha(PAPER, 0.5)}`, margin: '22px 0 18px'}} />
          {totals.map((t) => (
            <Line key={t.label} delay={t.delay}>
              <span>{t.label}</span>
              <span style={{flex: 1, overflow: 'hidden', opacity: 0.55}}>{LEAD}</span>
              <span>{t.value}</span>
            </Line>
          ))}

          <div style={{borderTop: `3px dashed ${alpha(PAPER, 0.5)}`, margin: '22px 0 24px'}} />
          <Line delay={62} bold>
            <span>TOTAL</span>
            <span style={{flex: 1, overflow: 'hidden', opacity: 0.55}}>{LEAD}</span>
            <span
              style={{
                fontFamily: FONTS.display,
                fontWeight: 800,
                fontSize: 56,
                letterSpacing: 0,
                flexShrink: 0,
              }}
            >
              {data.totalMinutes.toLocaleString('en-US')} MIN
            </span>
          </Line>

          {/* barcode */}
          <div style={{marginTop: 'auto', display: 'flex', flexDirection: 'column', alignItems: 'center'}}>
            <div
              style={{
                width: 420,
                height: 74,
                background: `repeating-linear-gradient(90deg, ${PAPER} 0 3px, transparent 3px 7px, ${PAPER} 7px 12px, transparent 12px 15px, ${PAPER} 15px 16px, transparent 16px 22px)`,
                opacity: interpolate(frame, [70, 80], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}),
              }}
            />
            <div style={{fontFamily: FONTS.mono, fontSize: 24, letterSpacing: '0.5em', marginTop: 8, opacity: 0.7}}>
              2026
            </div>
          </div>
        </div>

        {/* stamp */}
        <div style={{position: 'absolute', right: -20, bottom: 130}}>
          <Stamp theme={theme} lines={['PAID IN', 'FULL']} delay={74} rotate={-12} />
        </div>
        <div style={{position: 'absolute', left: 8, bottom: 40}}>
          <HandNote
            theme={theme}
            text="no skips, no refunds"
            size={52}
            delay={80}
            rotate={-3}
          />
        </div>
      </div>
    </Backdrop>
  );
};
