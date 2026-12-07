import React from 'react';
import {interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import {alpha, type ChapterTheme} from '../theme';

// Four-point sparkle star.
export const Spark: React.FC<{
  size: number;
  color: string;
  delay?: number;
  rotate?: number;
  opacity?: number;
}> = ({size, color, delay = 0, rotate = 0, opacity = 1}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const p = spring({frame: frame - delay, fps, config: {damping: 12, stiffness: 140}});
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      style={{
        opacity: opacity * p,
        transform: `rotate(${rotate + (1 - p) * -90}deg) scale(${0.4 + p * 0.6})`,
      }}
    >
      <path
        d="M50 0 C55 32 68 45 100 50 C68 55 55 68 50 100 C45 68 32 55 0 50 C32 45 45 32 50 0 Z"
        fill={color}
      />
    </svg>
  );
};

// Rounded plus/cross.
export const Cross: React.FC<{size: number; color: string; delay?: number}> = ({
  size,
  color,
  delay = 0,
}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const p = spring({frame: frame - delay, fps, config: {damping: 14}});
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" style={{opacity: p, transform: `scale(${p})`}}>
      <path
        d="M36 6 h28 v30 h30 v28 h-30 v30 h-28 v-30 h-30 v-28 h30 Z"
        fill={color}
      />
    </svg>
  );
};

// Outlined ring with a rotating dash.
export const Ring: React.FC<{
  size: number;
  color: string;
  width?: number;
  spin?: number; // degrees per second
}> = ({size, color, width = 8, spin = 12}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const deg = (frame / fps) * spin;
  return (
    <svg width={size} height={size} viewBox="0 0 100 100">
      <circle
        cx="50"
        cy="50"
        r="40"
        fill="none"
        stroke={color}
        strokeWidth={width}
        strokeDasharray="6 10"
        transform={`rotate(${deg} 50 50)`}
      />
    </svg>
  );
};

// Hand-drawn squiggle wave.
export const Squiggle: React.FC<{
  width: number;
  color: string;
  height?: number;
  delay?: number;
}> = ({width, color, height = 26, delay = 0}) => {
  const frame = useCurrentFrame();
  const draw = interpolate(frame, [delay, delay + 24], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 300 24"
      preserveAspectRatio="none"
      style={{overflow: 'visible'}}
    >
      <path
        d="M0,12 C15,0 30,24 45,12 C60,0 75,24 90,12 C105,0 120,24 135,12 C150,0 165,24 180,12 C195,0 210,24 225,12 C240,0 255,24 270,12 C285,0 295,18 300,12"
        fill="none"
        stroke={color}
        strokeWidth={6}
        strokeLinecap="round"
        strokeDasharray={480}
        strokeDashoffset={480 - 480 * draw}
      />
    </svg>
  );
};

// Semicircle arc (sunrise motif).
export const Arc: React.FC<{size: number; color: string; width?: number}> = ({
  size,
  color,
  width = 10,
}) => {
  return (
    <svg width={size} height={size / 2} viewBox="0 0 100 50">
      <path d="M6,50 A44,44 0 0 1 94,50" fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" />
    </svg>
  );
};

// Half circle (flat side down).
export const HalfDisc: React.FC<{size: number; color: string; flip?: boolean}> = ({
  size,
  color,
  flip = false,
}) => (
  <svg width={size} height={size / 2} viewBox="0 0 100 50" style={{transform: flip ? 'rotate(180deg)' : undefined}}>
    <path d="M0,50 A50,50 0 0 1 100,50 Z" fill={color} />
  </svg>
);

// Scattered drifting shape field — the film's confetti layer, transform-only.
export const ShapeField: React.FC<{
  theme: ChapterTheme;
  seed?: number;
  count?: number;
  opacity?: number;
}> = ({theme, seed = 3, count = 12, opacity = 0.85}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const rand = (n: number) => {
    const x = Math.sin((seed + 1) * 12.9898 + n * 78.233) * 43758.5453;
    return x - Math.floor(x);
  };
  const items = Array.from({length: count}).map((_, i) => {
    const left = rand(i * 4) * 92 + 2;
    const top = rand(i * 4 + 1) * 88 + 2;
    const size = 26 + rand(i * 4 + 2) * 54;
    const spin = (rand(i * 4 + 3) - 0.5) * 2;
    const which = i % 3;
    const color = i % 4 === 0 ? theme.accent : alpha(theme.fg, 0.85);
    return (
      <div
        key={i}
        style={{
          position: 'absolute',
          left: `${left}%`,
          top: `${top}%`,
          transform: `translateY(${Math.sin(frame / (fps * 1.6) + i * 1.3) * 14}px) rotate(${spin * frame}deg)`,
          opacity,
        }}
      >
        {which === 0 ? (
          <Spark size={size} color={color} />
        ) : which === 1 ? (
          <Cross size={size * 0.7} color={color} />
        ) : (
          <Ring size={size} color={color} width={7} />
        )}
      </div>
    );
  });
  return <div style={{position: 'absolute', inset: 0, pointerEvents: 'none'}}>{items}</div>;
};
