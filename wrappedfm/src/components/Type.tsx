import React from 'react';
import {interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import {alpha, FONTS, type ChapterTheme} from '../theme';

// Chapter label: mono chip + label + rule.
export const ChapterTag: React.FC<{
  theme: ChapterTheme;
  num: string;
  label: string;
  delay?: number;
}> = ({theme, num, label, delay = 0}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const p = spring({frame: frame - delay, fps, config: {damping: 20}});
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 16,
        opacity: p,
        transform: `translateY(${interpolate(p, [0, 1], [14, 0])}px)`,
      }}
    >
      <span
        style={{
          fontFamily: FONTS.mono,
          fontWeight: 700,
          fontSize: 26,
          letterSpacing: '0.08em',
          color: theme.bg,
          background: theme.fg,
          padding: '8px 18px',
          borderRadius: 10,
        }}
      >
        {num}
      </span>
      <span
        style={{
          fontFamily: FONTS.mono,
          fontSize: 27,
          letterSpacing: '0.14em',
          textTransform: 'uppercase',
          color: alpha(theme.fg, 0.66),
        }}
      >
        {label}
      </span>
      <span style={{flex: 1, height: 3, background: alpha(theme.fg, 0.35)}} />
    </div>
  );
};

// Poster headline — per-line clip-mask reveal, optional word accents.
export const Poster: React.FC<{
  theme: ChapterTheme;
  lines: string[];
  size?: number;
  delay?: number;
  align?: 'left' | 'center';
  accentWords?: string[];
}> = ({theme, lines, size = 132, delay = 4, align = 'left', accentWords = []}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const accentSet = new Set(accentWords.map((w) => w.toLowerCase()));
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: align === 'center' ? 'center' : 'flex-start',
      }}
    >
      {lines.map((line, i) => {
        const p = spring({
          frame: frame - delay - i * 3,
          fps,
          config: {damping: 21, stiffness: 130},
        });
        const words = line.split(' ');
        return (
          <div
            key={line + i}
            style={{
              overflow: 'hidden',
              padding: '0 0 6px',
              width: align === 'center' ? 'auto' : '100%',
            }}
          >
            <div
              style={{
                fontFamily: FONTS.display,
                fontWeight: 800,
                fontSize: size,
                lineHeight: 0.98,
                letterSpacing: '-0.02em',
                textTransform: 'uppercase',
                color: theme.fg,
                display: 'flex',
                gap: size * 0.22,
                whiteSpace: 'nowrap',
                transform: `translateY(${interpolate(p, [0, 1], [size * 0.86, 0])}px)`,
              }}
            >
              {words.map((w, wi) => (
                <span
                  key={wi}
                  style={{
                    color: accentSet.has(w.toLowerCase().replace(/\W/g, ''))
                      ? theme.accentText
                      : undefined,
                  }}
                >
                  {w}
                </span>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
};

// Small mono data line.
export const Mono: React.FC<{
  theme: ChapterTheme;
  children: React.ReactNode;
  size?: number;
  delay?: number;
  align?: 'left' | 'center';
}> = ({theme, children, size = 28, delay = 0, align = 'left'}) => {
  const frame = useCurrentFrame();
  const p = interpolate(frame, [delay, delay + 10], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  return (
    <div
      style={{
        fontFamily: FONTS.mono,
        fontSize: size,
        color: alpha(theme.fg, 0.72),
        opacity: p,
        transform: `translateY(${interpolate(p, [0, 1], [10, 0])}px)`,
        textAlign: align,
      }}
    >
      {children}
    </div>
  );
};

// Rolling odometer — each digit column rolls through its final value.
export const Odometer: React.FC<{
  theme: ChapterTheme;
  to: number;
  delay?: number;
  size?: number;
  color?: string;
}> = ({theme, to, delay = 6, size = 200, color}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const p = spring({frame: frame - delay, fps, config: {damping: 24, stiffness: 80}});
  const chars = Math.round(to).toLocaleString('en-US').split('');
  const H = size * 1.04;
  return (
    <div style={{display: 'flex', height: H, alignItems: 'center', overflow: 'hidden'}}>
      {chars.map((c, i) => {
        if (c === ',') {
          return (
            <span
              key={i}
              style={{
                fontFamily: FONTS.display,
                fontWeight: 800,
                fontSize: size,
                lineHeight: 1,
                color: color ?? theme.accentText,
                opacity: p,
              }}
            >
              ,
            </span>
          );
        }
        const v = Number(c);
        const y = -v * H * p;
        return (
          <span
            key={i}
            style={{
              display: 'inline-block',
              height: H,
              overflow: 'hidden',
            }}
          >
            <span
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                transform: `translateY(${y}px)`,
              }}
            >
              {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => (
                <span
                  key={d}
                  style={{
                    fontFamily: FONTS.display,
                    fontWeight: 800,
                    fontSize: size,
                    lineHeight: `${H}px`,
                    height: H,
                    color: color ?? theme.accentText,
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {d}
                </span>
              ))}
            </span>
          </span>
        );
      })}
    </div>
  );
};

// Handwritten note with a draw-on flourish (ellipse / underline / arrow).
export const HandNote: React.FC<{
  theme: ChapterTheme;
  text: string;
  delay?: number;
  size?: number;
  rotate?: number;
  color?: string;
  flourish?: 'circle' | 'underline' | 'none';
}> = ({theme, text, delay = 0, size = 54, rotate = -3, color, flourish = 'underline'}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const p = spring({frame: frame - delay, fps, config: {damping: 16, stiffness: 110}});
  const draw = interpolate(frame, [delay + 8, delay + 30], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const ink = color ?? theme.accentText;
  return (
    <div
      style={{
        position: 'relative',
        opacity: p,
        transform: `rotate(${rotate}deg) scale(${0.9 + p * 0.1})`,
        display: 'inline-block',
        padding: flourish === 'circle' ? '10px 26px' : '2px 6px',
      }}
    >
      <span
        style={{
          fontFamily: FONTS.hand,
          fontWeight: 700,
          fontSize: size,
          lineHeight: 1,
          color: ink,
          whiteSpace: 'nowrap',
        }}
      >
        {text}
      </span>
      {flourish === 'circle' && (
        <svg
          viewBox="0 0 300 120"
          style={{
            position: 'absolute',
            inset: '-4% -6%',
            width: '112%',
            height: '116%',
            overflow: 'visible',
          }}
        >
          <path
            d="M36,78 C10,42 78,10 156,10 C242,10 296,38 288,66 C280,102 196,112 122,108 C56,104 18,88 30,60"
            fill="none"
            stroke={ink}
            strokeWidth={7}
            strokeLinecap="round"
            strokeDasharray={900}
            strokeDashoffset={900 - 900 * draw}
          />
        </svg>
      )}
      {flourish === 'underline' && (
        <svg
          viewBox="0 0 300 22"
          style={{
            position: 'absolute',
            left: '2%',
            bottom: -12,
            width: '100%',
            height: 22,
            overflow: 'visible',
          }}
        >
          <path
            d="M4,14 C60,4 120,18 180,10 C230,4 260,14 296,8"
            fill="none"
            stroke={ink}
            strokeWidth={6}
            strokeLinecap="round"
            strokeDasharray={320}
            strokeDashoffset={320 - 320 * draw}
          />
        </svg>
      )}
    </div>
  );
};

// Rubber-stamp label that thunks in with a slight overshoot.
export const Stamp: React.FC<{
  theme: ChapterTheme;
  lines: string[];
  delay?: number;
  rotate?: number;
  color?: string;
}> = ({theme, lines, delay = 0, rotate = -8, color}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const p = spring({frame: frame - delay, fps, config: {damping: 11, stiffness: 160}});
  const ink = color ?? theme.accentText;
  return (
    <div
      style={{
        display: 'inline-flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 4,
        padding: '14px 26px',
        border: `6px solid ${ink}`,
        borderRadius: 14,
        transform: `rotate(${rotate}deg) scale(${interpolate(p, [0, 1], [1.7, 1])})`,
        opacity: p,
      }}
    >
      {lines.map((l) => (
        <span
          key={l}
          style={{
            fontFamily: FONTS.mono,
            fontWeight: 700,
            fontSize: 30,
            letterSpacing: '0.18em',
            color: ink,
            lineHeight: 1.1,
          }}
        >
          {l}
        </span>
      ))}
    </div>
  );
};
