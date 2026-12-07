import React from 'react';
import {AbsoluteFill, Img} from 'remotion';
import {alpha, FONTS, type ChapterTheme} from '../theme';
import {resolveAsset} from '../data/asset';

// Chapter backdrop: blurred cover art washed with that cover's own lifted
// color, then one quiet pattern + optional giant outline numeral (type as
// texture). Without art it stays the flat field it always was.
export const Backdrop: React.FC<{
  theme: ChapterTheme;
  art?: string;
  tint?: string;
  children?: React.ReactNode;
}> = ({theme, art, tint, children}) => {
  const src = art ? resolveAsset(art) : undefined;
  const veil = tint && /^#[0-9a-f]{6}$/i.test(tint) ? alpha(tint, 0.6) : alpha(theme.bg, 0.7);
  return (
    <AbsoluteFill style={{backgroundColor: theme.bg, overflow: 'hidden'}}>
      {src && (
        <>
          <Img
            src={src}
            style={{
              position: 'absolute',
              inset: '-8%',
              width: '116%',
              height: '116%',
              objectFit: 'cover',
              filter: 'blur(48px) saturate(1.25)',
            }}
          />
          <AbsoluteFill style={{backgroundColor: veil}} />
        </>
      )}
      {theme.pattern === 'dots' && <Dots theme={theme} />}
      {theme.pattern === 'grid' && <Grid theme={theme} />}
      {theme.pattern === 'stripes' && <Stripes theme={theme} />}
      {theme.watermark && <Watermark theme={theme} text={theme.watermark} />}
      {children}
    </AbsoluteFill>
  );
};

const Dots: React.FC<{theme: ChapterTheme}> = ({theme}) => (
  <AbsoluteFill
    style={{
      backgroundImage: `radial-gradient(circle, ${alpha(theme.fg, 0.13)} 2.4px, transparent 2.8px)`,
      backgroundSize: '54px 54px',
    }}
  />
);

const Grid: React.FC<{theme: ChapterTheme}> = ({theme}) => (
  <AbsoluteFill
    style={{
      backgroundImage: `linear-gradient(${alpha(theme.fg, 0.07)} 1.5px, transparent 1.5px), linear-gradient(90deg, ${alpha(theme.fg, 0.07)} 1.5px, transparent 1.5px)`,
      backgroundSize: '96px 96px',
    }}
  />
);

const Stripes: React.FC<{theme: ChapterTheme}> = ({theme}) => (
  <AbsoluteFill
    style={{
      backgroundImage: `repeating-linear-gradient(-45deg, ${alpha(theme.fg, 0.06)} 0 3px, transparent 3px 26px)`,
    }}
  />
);

const Watermark: React.FC<{theme: ChapterTheme; text: string}> = ({theme, text}) => (
  <div
    style={{
      position: 'absolute',
      right: -40,
      top: 150,
      fontFamily: FONTS.display,
      fontWeight: 800,
      fontSize: 620,
      lineHeight: 0.8,
      letterSpacing: '-0.04em',
      color: 'transparent',
      WebkitTextStroke: `3px ${alpha(theme.fg, 0.14)}`,
      pointerEvents: 'none',
    }}
  >
    {text}
  </div>
);
