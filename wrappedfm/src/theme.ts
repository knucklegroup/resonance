// wrappedfm design system v2 — "the mixtape zine".
// Warm ink + cream paper base, one vivid accent per chapter, journey
// paper → ink → butter → cobalt → paper → cherry → ink → mint → ink → ink → orange.
// Type: Bricolage Grotesque (poster display), IBM Plex Mono (data),
// Caveat (handwritten annotations). Shapes + real artwork carry the visuals.
import type {WrappedData} from './data/types';

export type ChapterTheme = {
  bg: string;
  fg: string;
  accent: string;
  accent2: string;
  // Lightened twin of accent, fitted to 4.5:1 — the ONLY accent for text.
  // Graphics (bars, shapes, strokes) keep raw approximate cover hues.
  accentText: string;
  pattern: 'dots' | 'grid' | 'stripes' | 'flat';
  watermark?: string; // giant outline numeral, type as texture
};

export const INK = '#181310';
export const PAPER = '#F5EEE1';
export const ORANGE = '#FF4D00';
export const CHERRY = '#E8394B';
export const BUTTER = '#FFC53D';
export const COBALT = '#2B49E8';
export const MINT = '#3ECFA0';
export const LIME = '#B8E92E';

export const FONTS = {
  display: '"Bricolage Grotesque", "Noto Sans CJK JP", "Noto Sans JP", "Arial Black", sans-serif',
  mono: '"IBM Plex Mono", "Noto Sans CJK JP", "Noto Sans JP", "Courier New", monospace',
  hand: '"Caveat", "Segoe Script", cursive',
};

export const FILM = {
  width: 1080,
  height: 1920,
  fps: 30,
};

// Scene table — 11 chapters, 60.0s net after 10 cross cuts.
export const CUT = 18; // transition length in frames
// Chapter lengths scale together: durations sum to 3330 frames so the film
// lands on exactly 105s (1:45) at 30fps after the 10×18f transitions.
export const SCENE_DEFS: {id: string; label: string; dur: number}[] = [
  {id: 'intro', label: 'Overture', dur: 235},
  {id: 'minutes', label: 'The total', dur: 303},
  {id: 'months', label: 'The year', dur: 278},
  {id: 'artist', label: 'Number one', dur: 336},
  {id: 'artists', label: 'Hall of fame', dur: 278},
  {id: 'tracks', label: 'On rotation', dur: 336},
  {id: 'albums', label: 'Record wall', dur: 311},
  {id: 'genres', label: 'All the sounds', dur: 303},
  {id: 'clock', label: 'The clock', dur: 311},
  {id: 'receipt', label: 'The receipt', dur: 320},
  {id: 'outro', label: 'Sign-off', dur: 319},
];

// Absolute start frame of each scene under TransitionSeries semantics:
// start_i = Σ_{j<i} dur_j − i·CUT
export const SCENE_STARTS: number[] = (() => {
  const out: number[] = [];
  let acc = 0;
  SCENE_DEFS.forEach((s, i) => {
    out.push(acc - i * CUT);
    acc += s.dur;
  });
  return out;
})();

export const FILM_DURATION =
  SCENE_DEFS.reduce((a, s) => a + s.dur, 0) - (SCENE_DEFS.length - 1) * CUT;

// Chapter palettes — the colour journey (base fields; accentText computed below).
const BASE_THEMES: Array<Omit<ChapterTheme, 'accentText'>> = [
  {bg: PAPER, fg: INK, accent: ORANGE, accent2: COBALT, pattern: 'dots', watermark: '01'},
  {bg: INK, fg: PAPER, accent: BUTTER, accent2: LIME, pattern: 'grid', watermark: '02'},
  {bg: BUTTER, fg: INK, accent: ORANGE, accent2: COBALT, pattern: 'flat', watermark: '03'},
  {bg: COBALT, fg: PAPER, accent: LIME, accent2: BUTTER, pattern: 'dots', watermark: '04'},
  {bg: PAPER, fg: INK, accent: CHERRY, accent2: COBALT, pattern: 'stripes', watermark: '05'},
  {bg: CHERRY, fg: INK, accent: PAPER, accent2: BUTTER, pattern: 'dots', watermark: '06'},
  {bg: INK, fg: PAPER, accent: MINT, accent2: ORANGE, pattern: 'grid', watermark: '07'},
  {bg: MINT, fg: INK, accent: INK, accent2: CHERRY, pattern: 'flat', watermark: '08'},
  {bg: INK, fg: PAPER, accent: LIME, accent2: ORANGE, pattern: 'dots', watermark: '09'},
  {bg: INK, fg: PAPER, accent: ORANGE, accent2: LIME, pattern: 'grid'},
  {bg: ORANGE, fg: INK, accent: PAPER, accent2: BUTTER, pattern: 'dots', watermark: '11'},
];

// Cover-driven themes: every chapter goes dark (washed toward a harmonious
// cover hue first) so all type stays paper-white; accents keep raw
// approximate cover hues for graphics, while text takes a lightened twin
// fitted purely by contrast. Falls back to THEMES with no usable palette.

// Which cover drives each chapter (mirrors the Backdrop art mapping).
// Single source of truth so theme resolution sees the real backdrop.
export function chapterMedia(data: WrappedData, i: number): {art?: string; tint?: string} {
  const T = (k: number) => data.topTracks[k];
  const A = (k: number) => data.topAlbums[k];
  const R = (k: number) => data.topArtists[k];
  switch (i) {
    case 0:
      return {art: T(0)?.art, tint: T(0)?.color};
    case 1:
      return {art: T(1)?.art, tint: T(1)?.color};
    case 2:
      return {art: T(2)?.art, tint: T(2)?.color};
    case 3:
      return {art: R(0)?.art, tint: R(0)?.color};
    case 4:
      return {art: R(1)?.art, tint: R(1)?.color};
    case 5:
      return {art: T(0)?.art, tint: T(0)?.color};
    case 6:
      return {art: A(0)?.art, tint: A(0)?.color};
    case 7:
      return {art: T(3)?.art ?? T(0)?.art, tint: T(3)?.color ?? T(0)?.color};
    case 8:
      return {art: T(4)?.art ?? T(0)?.art, tint: T(4)?.color ?? T(0)?.color};
    case 9:
      return {art: A(1)?.art ?? T(0)?.art, tint: A(1)?.color ?? T(0)?.color};
    default:
      return {art: R(0)?.art ?? T(0)?.art, tint: R(0)?.color ?? T(0)?.color};
  }
}
function lum(hex: string): number {
  const c = hex.replace('#', '');
  const f = (i: number) => {
    const v = parseInt(c.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * f(0) + 0.7152 * f(2) + 0.0722 * f(4);
}

export function contrastRatio(a: string, b: string): number {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

export function mix(hex: string, toward: [number, number, number], t: number): string {
  const c = hex.replace('#', '');
  const ch = [0, 2, 4].map((i) => {
    const v = parseInt(c.slice(i, i + 2), 16);
    return Math.round(v + (toward[i / 2] - v) * t);
  });
  return `#${ch.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

// Nudge a color toward white (dark field) or black (light field) until it
// reaches min contrast. Falls back to plain white/black — always passing.
export function fitContrast(fg: string, bg: string, min = 3): string {
  if (!/^#[0-9a-f]{6}$/i.test(fg) || !/^#[0-9a-f]{6}$/i.test(bg)) return fg;
  if (contrastRatio(fg, bg) >= min) return fg;
  const toWhite = lum(bg) < 0.4;
  for (let t = 0.1; t <= 1.01; t += 0.1) {
    const cand = mix(fg, toWhite ? [255, 255, 255] : [0, 0, 0], Math.min(1, t));
    if (contrastRatio(cand, bg) >= min) return cand;
  }
  return toWhite ? '#ffffff' : '#000000';
}

// Field recipe for all-white type: wash toward a harmonious cover hue,
// then pull 55% toward ink. Hue survives, luminance drops.
function darkField(fieldHex: string, washHex: string): string {
  const washed = mix(fieldHex, hexToRgb(washHex), 0.3);
  return mix(washed, hexToRgb(INK), 0.55);
}

export const THEMES: ChapterTheme[] = BASE_THEMES.map((t) => {
  const bg = darkField(t.bg, t.accent);
  return {...t, bg, fg: PAPER, accentText: fitContrast(t.accent, bg, 4.5)};
});

function hueOf(hex: string): number {
  const c = hex.replace('#', '');
  const r = parseInt(c.slice(0, 2), 16) / 255;
  const g = parseInt(c.slice(2, 4), 16) / 255;
  const b = parseInt(c.slice(4, 6), 16) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  if (mx === mn) return -1; // achromatic: no meaningful hue
  const d = mx - mn;
  if (mx === r) return ((g - b) / d + (g < b ? 6 : 0)) * 60;
  if (mx === g) return ((b - r) / d + 2) * 60;
  return ((r - g) / d + 4) * 60;
}

const isHex = (c: unknown): c is string => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);

function hueDist(a: string, b: string): number {
  const ha = hueOf(a), hb = hueOf(b);
  if (ha < 0 || hb < 0) return 180;
  const d = Math.abs(ha - hb) % 360;
  return d > 180 ? 360 - d : d;
}

export function resolveThemes(palette?: string[], data?: WrappedData): ChapterTheme[] {
  const clean = (Array.isArray(palette) ? palette : [])
    .filter((c): c is string => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c));
  if (!clean.length) return THEMES;
  return THEMES.map((t, i) => {
    const base = BASE_THEMES[i % BASE_THEMES.length];
    // The visible backdrop is the chapter's own cover (blurred) under a
    // tinted veil — so judge contrast against THAT, not the bare field.
    const media = data ? chapterMedia(data, i) : {};
    const tint = media.tint && isHex(media.tint) ? media.tint : undefined;
    const wash =
      [...clean].sort((a, b) => hueDist(a, base.bg) - hueDist(b, base.bg))[0] ?? clean[0];
    // The visible backdrop IS the chapter's cover color (blur + tint veil),
    // so ground the field in it, then darken for white type.
    const hueBase = tint ?? wash;
    let bg = mix(base.bg, hexToRgb(hueBase), 0.45);
    let guard = 0;
    while (lum(bg) > 0.09 && guard++ < 6) bg = mix(bg, hexToRgb(INK), 0.3);
    // Graphics rotate through the palette: structural variety that can't
    // collapse. Only an invisibility guard intervenes (below 1.4:1 the mark
    // would vanish, so lift it just enough to survive). Text safety still
    // comes from accentText, not from muting the graphics.
    let accent = clean[i % clean.length];
    if (contrastRatio(accent, bg) < 1.4) accent = fitContrast(accent, bg, 1.4);
    const accent2 = clean[(i + 2) % clean.length];
    // Text leans white: fitted purely by contrast, then lifted toward paper.
    const accentText = mix(fitContrast(accent, bg, 4.5), [255, 255, 255], 0.3);
    return {
      ...t,
      bg,
      fg: PAPER,
      accent,
      accent2,
      accentText,
    };
  });
}

export function hexToRgb(hex: string): [number, number, number] {
  const c = hex.replace('#', '');
  return [0, 2, 4].map((i) => parseInt(c.slice(i, i + 2), 16)) as [number, number, number];
}

// hex → rgba(hex, a)
export function alpha(hex: string, a: number): string {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${a})`;
}

// Shrink a display size so `text` fits roughly one line inside maxWidth.
export function fit(text: string, base: number, min = 28): number {
  const chars = Math.max(1, text.length);
  const maxWidth = 952; // 1080 − 2×64
  const est = maxWidth / (chars * 0.56); // display face ≈ 0.56em advance
  return Math.max(min, Math.min(base, Math.round(est)));
}
