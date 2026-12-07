import React from 'react';
import {Composition} from 'remotion';
import {loadFont as loadBricolage} from '@remotion/google-fonts/BricolageGrotesque';
import {loadFont as loadPlexMono} from '@remotion/google-fonts/IBMPlexMono';
import {loadFont as loadCaveat} from '@remotion/google-fonts/Caveat';
import {WrappedFilm, FILM_META} from './WrappedFilm';
import {demoWrapped} from './data/demoWrapped';

// Fonts are inlined through @remotion/google-fonts so renders never fall
// back to system faces (the old build silently rendered Arial).
loadBricolage('normal', {
  weights: ['500', '600', '700', '800'],
  subsets: ['latin'],
});
loadPlexMono('normal', {
  weights: ['400', '500', '600', '700'],
  subsets: ['latin'],
});
loadCaveat('normal', {
  weights: ['500', '600', '700'],
  subsets: ['latin'],
});
// Japanese artist names (e.g. 米津玄師) fall through to the system CJK
// face — Noto Sans CJK JP is installed on render machines, and the
// @remotion/google-fonts NotoSansJP build splits Japanese into ~120
// numbered subsets, so loading it as a webfont is impractical here.
// The FONTS stacks in theme.ts list the CJK fallback explicitly.

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="WrappedFilm"
      component={WrappedFilm}
      durationInFrames={FILM_META.durationInFrames}
      fps={FILM_META.fps}
      width={FILM_META.width}
      height={FILM_META.height}
      defaultProps={{data: demoWrapped}}
    />
  );
};
