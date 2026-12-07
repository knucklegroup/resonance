import React from 'react';
import {interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import {alpha, FONTS, fit, type ChapterTheme} from '../theme';
import {Cover} from './Cover';

// Ranked row: big numeral, artwork, title, playcount and a relative bar.
export const RankRow: React.FC<{
  theme: ChapterTheme;
  rank: number;
  title: string;
  sub: string;
  value: string;
  share?: number; // 0–1 relative bar
  art?: string;
  delay: number;
  from?: 'left' | 'right';
  coverSize?: number;
}> = ({theme, rank, title, sub, value, share, art, delay, from = 'right', coverSize = 152}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const p = spring({frame: frame - delay, fps, config: {damping: 19}});
  const x = interpolate(p, [0, 1], [from === 'right' ? 90 : -90, 0]);
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 24,
        opacity: p,
        transform: `translateX(${x}px)`,
      }}
    >
      <span
        style={{
          fontFamily: FONTS.display,
          fontWeight: 800,
          fontSize: 108,
          lineHeight: 0.9,
          color: theme.accentText,
          width: 132,
          flexShrink: 0,
          textAlign: 'center',
        }}
      >
        {rank}
      </span>
      <Cover art={art} letter={title} size={coverSize} radius={12} theme={theme} shadow="none" />
      <div style={{flex: 1, minWidth: 0}}>
        <div
          style={{
            fontFamily: FONTS.display,
            fontWeight: 800,
            fontSize: fit(title, coverSize === 152 ? 52 : 46, 32),
            lineHeight: 1.04,
            letterSpacing: '-0.01em',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            color: theme.fg,
          }}
        >
          {title}
        </div>
        <div
          style={{
            fontFamily: FONTS.mono,
            fontSize: 26,
            color: alpha(theme.fg, 0.62),
            marginTop: 8,
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {sub}
        </div>
        {share !== undefined && (
          <div
            style={{
              marginTop: 12,
              height: 10,
              borderRadius: 6,
              background: alpha(theme.fg, 0.14),
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                width: `${Math.max(3, share * 100)}%`,
                height: '100%',
                borderRadius: 6,
                background: theme.accent,
              }}
            />
          </div>
        )}
      </div>
      <span
        style={{
          fontFamily: FONTS.mono,
          fontWeight: 700,
          fontSize: 30,
          color: theme.fg,
          whiteSpace: 'nowrap',
        }}
      >
        {value}
      </span>
    </div>
  );
};

// Compact ranked row (denser lists).
export const MiniRow: React.FC<{
  theme: ChapterTheme;
  rank: number;
  title: string;
  sub: string;
  value: string;
  art?: string;
  delay: number;
  compact?: boolean;
}> = ({theme, rank, title, sub, value, art, delay, compact = false}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const p = spring({frame: frame - delay, fps, config: {damping: 19}});
  const cover = compact ? 84 : 124;
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: compact ? 16 : 22,
        padding: compact ? '14px 18px' : '20px 26px',
        borderRadius: 16,
        background: alpha(theme.fg, 0.07),
        opacity: p,
        transform: `translateY(${interpolate(p, [0, 1], [26, 0])}px)`,
        minWidth: 0,
        overflow: 'hidden',
      }}
    >
      <Cover art={art} letter={title} size={cover} radius={12} theme={theme} shadow="none" />
      <div style={{flex: 1, minWidth: 0}}>
        <div
          style={{
            fontFamily: FONTS.display,
            fontWeight: 800,
            fontSize: fit(title, compact ? 40 : 46, 28),
            lineHeight: 1.05,
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            color: theme.fg,
          }}
        >
          {title}
        </div>
        <div
          style={{
            fontFamily: FONTS.mono,
            fontSize: compact ? 22 : 25,
            color: alpha(theme.fg, 0.6),
            marginTop: 6,
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {sub}
        </div>
      </div>
      <div style={{textAlign: 'right', flexShrink: 0}}>
        <div
          style={{
            fontFamily: FONTS.mono,
            fontWeight: 700,
            fontSize: compact ? 28 : 32,
            color: theme.accentText,
          }}
        >
          {value}
        </div>
        <div
          style={{
            fontFamily: FONTS.mono,
            fontSize: compact ? 20 : 22,
            color: alpha(theme.fg, 0.5),
            marginTop: 2,
          }}
        >
          #{rank}
        </div>
      </div>
    </div>
  );
};

// Infinite mono ticker (one linear loop, transforms only).
export const Ticker: React.FC<{
  theme: ChapterTheme;
  text: string;
  size?: number;
  durationInFrames?: number;
  color?: string;
}> = ({theme, text, size = 28, durationInFrames = 300, color}) => {
  const frame = useCurrentFrame();
  const x = interpolate(frame, [0, durationInFrames], [0, -50]);
  const unit = `${text}\u00A0\u00A0\u00A0✦\u00A0\u00A0\u00A0`;
  return (
    <div style={{overflow: 'hidden', whiteSpace: 'nowrap'}}>
      <div
        style={{
          display: 'inline-block',
          fontFamily: FONTS.mono,
          fontWeight: 700,
          fontSize: size,
          letterSpacing: '0.08em',
          color: color ?? alpha(theme.fg, 0.8),
          transform: `translateX(${x}%)`,
        }}
      >
        <span>{unit.repeat(4)}</span>
        <span>{unit.repeat(4)}</span>
      </div>
    </div>
  );
};
