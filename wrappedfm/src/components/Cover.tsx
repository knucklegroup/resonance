import React from 'react';
import {Img, useCurrentFrame, useVideoConfig} from 'remotion';
import {resolveAsset} from '../data/asset';
import {alpha, FONTS, type ChapterTheme} from '../theme';

// Album artwork with a typographic fallback tile when art is missing.
// fit="contain" shows the whole image uncropped (wide fallbacks like video
// thumbnails keep their edge text); the tile bands blend into dark bg.
export const Cover: React.FC<{
  art?: string;
  letter: string;
  size: number | string;
  radius?: number;
  rotate?: number;
  shadow?: 'print' | 'none';
  fit?: 'cover' | 'contain';
  theme: ChapterTheme;
  opacity?: number;
}> = ({art, letter, size, radius = 14, rotate = 0, shadow = 'print', fit = 'cover', theme, opacity = 1}) => {
  const isStr = typeof size === 'string';
  const missing = !art;
  return (
    <div
      style={{
        width: isStr ? size : size,
        aspectRatio: '1',
        borderRadius: radius,
        overflow: 'hidden',
        flexShrink: 0,
        opacity,
        transform: rotate ? `rotate(${rotate}deg)` : undefined,
        boxShadow:
          shadow === 'print'
            ? `10px 10px 0 ${'rgba(0,0,0,0.28)'}`
            : undefined,
        background: missing ? theme.bg : fit === 'contain' ? '#181310' : theme.accent2,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {art ? (
        <Img
          src={resolveAsset(art)}
          style={{width: '100%', height: '100%', objectFit: fit, display: 'block'}}
        />
      ) : (
        <span
          style={{
            fontFamily: FONTS.display,
            fontWeight: 800,
            fontSize: typeof size === 'number' ? size * 0.42 : 90,
            color: theme.accent,
          }}
        >
          {letter.charAt(0).toUpperCase()}
        </span>
      )}
    </div>
  );
};

// Spinning vinyl record: grooves and sheen turn at a true 33⅓ RPM while the
// centre label stays upright and readable.
export const Vinyl: React.FC<{
  art?: string;
  size: number;
  theme: ChapterTheme;
  rpm?: number;
}> = ({art, size, theme, rpm = 100 / 3}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const deg = ((frame / fps) * 360 * (rpm / 60)) % 360;
  const groove = theme.fg === '#181310' ? '#2A231E' : '#201A15';
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: '50%',
        position: 'relative',
        flexShrink: 0,
        background: `repeating-radial-gradient(circle at 50% 50%, ${groove} 0 6px, #17120E 6px 9px)`,
        boxShadow: '8px 8px 0 rgba(0,0,0,0.28)',
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          position: 'absolute',
          inset: 0,
          transform: `rotate(${deg}deg)`,
        }}
      >
        {/* sheen wedge so the spin reads */}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            borderRadius: '50%',
            background: `conic-gradient(from 0deg, rgba(255,255,255,0.16) 0deg, transparent 38deg, transparent 180deg, rgba(255,255,255,0.10) 205deg, transparent 230deg)`,
          }}
        />
        {/* centre label = the artwork, counter-rotated to stay upright */}
        <div
          style={{
            position: 'absolute',
            width: size * 0.44,
            height: size * 0.44,
            left: size * 0.28,
            top: size * 0.28,
            borderRadius: '50%',
            overflow: 'hidden',
            background: theme.accent,
            transform: `rotate(${-deg}deg)`,
          }}
        >
          {art ? (
            <Img
              src={resolveAsset(art)}
              style={{width: '100%', height: '100%', objectFit: 'cover'}}
            />
          ) : (
            <div
              style={{
                width: '100%',
                height: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontFamily: FONTS.mono,
                fontWeight: 700,
                fontSize: size * 0.09,
                color: theme.fg,
              }}
            >
              SIDE A
            </div>
          )}
        </div>
        <div
          style={{
            position: 'absolute',
            width: size * 0.045,
            height: size * 0.045,
            borderRadius: '50%',
            background: '#17120E',
            left: size * 0.4775,
            top: size * 0.4775,
          }}
        />
      </div>
    </div>
  );
};

// Drawn cassette-tape object with spinning reels — the outro mascot.
export const Cassette: React.FC<{
  theme: ChapterTheme;
  width: number;
  label: string;
  sub: string;
}> = ({theme, width, label, sub}) => {
  const frame = useCurrentFrame();
  const spin = (frame * 4) % 360;
  const height = width * 0.62;
  const ink = theme.fg;
  const screw = width * 0.034;
  return (
    <div
      style={{
        width,
        height,
        borderRadius: width * 0.055,
        background: 'linear-gradient(165deg, #33291c 0%, #1c140c 55%, #120d08 100%)',
        border: `5px solid ${ink}`,
        position: 'relative',
        padding: width * 0.05,
        boxShadow: '10px 10px 0 rgba(0,0,0,0.25)',
      }}
    >
      {/* top spine highlight */}
      <div
        style={{
          position: 'absolute',
          top: width * 0.018,
          left: width * 0.06,
          right: width * 0.06,
          height: 3,
          borderRadius: 2,
          background: alpha(ink, 0.22),
        }}
      />
      {/* window with two reels, tape pack + tape run */}
      <div
        style={{
          position: 'absolute',
          left: '50%',
          top: width * 0.09,
          transform: 'translateX(-50%)',
          width: width * 0.56,
          height: width * 0.3,
          borderRadius: 10,
          background: '#0e0a07',
          border: `4px solid ${ink}`,
          overflow: 'hidden',
        }}
      >
        {[0, 1].map((i) => (
          <svg
            key={i}
            width={width * 0.19}
            height={width * 0.19}
            viewBox="0 0 100 100"
            style={{
              position: 'absolute',
              top: width * 0.048,
              left: i === 0 ? width * 0.045 : undefined,
              right: i === 1 ? width * 0.045 : undefined,
            }}
          >
            <g transform={`rotate(${i === 0 ? spin : -spin} 50 50)`}>
              {i === 0 && <circle cx="50" cy="50" r="27" fill="none" stroke="#6b4423" strokeWidth="13" />}
              <circle cx="50" cy="50" r="34" fill="none" stroke={ink} strokeWidth="7" />
              {[0, 60, 120, 180, 240, 300].map((a) => (
                <rect
                  key={a}
                  x="46.5"
                  y="14"
                  width="7"
                  height="24"
                  fill={ink}
                  transform={`rotate(${a} 50 50)`}
                />
              ))}
              <circle cx="50" cy="50" r="10" fill={ink} />
              <circle cx="50" cy="50" r="4" fill="#0e0a07" />
            </g>
          </svg>
        ))}
        {/* tape run across the window bottom */}
        <div
          style={{
            position: 'absolute',
            bottom: width * 0.03,
            left: width * 0.08,
            right: width * 0.08,
            height: width * 0.022,
            background: '#6b4423',
            borderRadius: 2,
          }}
        />
      </div>
      {/* label stripe */}
      <div
        style={{
          position: 'absolute',
          left: width * 0.05,
          right: width * 0.05,
          bottom: width * 0.055,
          height: width * 0.16,
          background: theme.accent,
          border: `4px solid ${ink}`,
          borderRadius: 8,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: `0 ${width * 0.035}px`,
        }}
      >
        <span
          style={{
            fontFamily: FONTS.mono,
            fontWeight: 700,
            fontSize: width * 0.052,
            color: '#181310',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {label}
        </span>
        <span
          style={{
            fontFamily: FONTS.mono,
            fontWeight: 700,
            fontSize: width * 0.044,
            color: '#181310',
            opacity: 0.75,
          }}
        >
          {sub}
        </span>
      </div>
      {/* corner screws with cross slots */}
      {[
        {left: width * 0.028, top: width * 0.028},
        {right: width * 0.028, top: width * 0.028},
        {left: width * 0.028, bottom: width * 0.028},
        {right: width * 0.028, bottom: width * 0.028},
      ].map((pos, i) => (
        <div
          key={i}
          style={{
            position: 'absolute',
            width: screw,
            height: screw,
            borderRadius: '50%',
            background: 'radial-gradient(circle at 35% 30%, #9a9187, #4a443c 70%)',
            ...pos,
          }}
        >
          <div
            style={{
              position: 'absolute',
              left: '15%',
              right: '15%',
              top: '46%',
              height: '8%',
              background: '#2b251e',
            }}
          />
          <div
            style={{
              position: 'absolute',
              top: '15%',
              bottom: '15%',
              left: '46%',
              width: '8%',
              background: '#2b251e',
            }}
          />
        </div>
      ))}
    </div>
  );
};

