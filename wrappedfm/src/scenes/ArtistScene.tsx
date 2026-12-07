import React from 'react';
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import {Backdrop} from '../components/Backdrop';
import {ChapterTag, HandNote, Mono, Odometer} from '../components/Type';
import {Cover} from '../components/Cover';
import {Squiggle, Spark} from '../components/Shapes';
import {alpha, FONTS, fit, resolveThemes} from '../theme';
import type {WrappedData} from '../data/types';

// 04 · Number one — the spotlight on your top artist, cobalt.
export const ArtistScene: React.FC<{data: WrappedData}> = ({data}) => {
  const theme = resolveThemes(data.palette, data)[3];
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const artist = data.topArtists[0];
  if (!artist) return null;
  const p = spring({frame: frame - 10, fps, config: {damping: 20, stiffness: 90}});
  const name = artist.name;
  return (
    <Backdrop theme={theme} art={data.topArtists[0]?.art} tint={data.topArtists[0]?.color}>
      <AbsoluteFill style={{padding: '150px 64px 0'}}>
        <ChapterTag theme={theme} num="04" label="the one you kept coming back to" delay={2} />

        {/* art tilted in with perspective */}
        <div
          style={{
            marginTop: 56,
            perspective: 1400,
            display: 'flex',
            justifyContent: 'center',
          }}
        >
          <div
            style={{
              opacity: p,
              transform: `rotateY(${interpolate(p, [0, 1], [-16, 0])}deg) rotate(-2.5deg) scale(${0.92 + p * 0.08})`,
            }}
          >
            <Cover
              art={artist.art}
              letter={name}
              size={470}
              radius={22}
              theme={theme}
              shadow="print"
            />
          </div>
        </div>

        {/* handwritten circle badge overlapping the art */}
        <div
          style={{
            position: 'absolute',
            right: 70,
            top: 560,
            transform: 'rotate(6deg)',
          }}
        >
          <HandNote
            theme={theme}
            text="your #1"
            size={64}
            delay={26}
            rotate={0}
            flourish="circle"
          />
        </div>

        {/* name */}
        <div style={{marginTop: 54}}>
          <div
            style={{
              fontFamily: FONTS.display,
              fontWeight: 800,
              fontSize: fit(name, 132, 62),
              lineHeight: 0.98,
              letterSpacing: '-0.02em',
              textTransform: 'uppercase',
              color: theme.fg,
              opacity: spring({frame: frame - 22, fps, config: {damping: 20}}),
              transform: `translateY(${interpolate(
                spring({frame: frame - 22, fps, config: {damping: 20}}),
                [0, 1],
                [70, 0],
              )}px)`,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {name}
          </div>
          <div style={{marginTop: 14, width: 340}}>
            <Squiggle width={340} color={theme.accent} delay={30} />
          </div>
        </div>

        {/* plays + tags */}
        <div
          style={{
            marginTop: 30,
            display: 'flex',
            alignItems: 'center',
            gap: 36,
          }}
        >
          <div>
            <Odometer theme={theme} to={artist.playcount} size={92} delay={30} />
            <Mono theme={theme} size={27} delay={36}>
              plays this year
            </Mono>
          </div>
          <div style={{display: 'flex', flexWrap: 'wrap', gap: 12, maxWidth: 420}}>
            {(artist.tags && artist.tags.length > 0
              ? artist.tags
              : data.topGenres.slice(0, 3).map((g) => g.name)
            )
              .slice(0, 3)
              .map((t, i) => (
              <span
                key={t}
                style={{
                  fontFamily: FONTS.mono,
                  fontWeight: 700,
                  fontSize: 25,
                  letterSpacing: '0.06em',
                  textTransform: 'uppercase',
                  color: theme.fg,
                  border: `3px solid ${alpha(theme.fg, 0.7)}`,
                  borderRadius: 999,
                  padding: '10px 22px',
                  opacity: interpolate(frame, [36 + i * 4, 46 + i * 4], [0, 1], {
                    extrapolateLeft: 'clamp',
                    extrapolateRight: 'clamp',
                  }),
                }}
              >
                {t}
              </span>
            ))}
          </div>
        </div>

        {/* the track that did it — this artist's own top track, not just #1 */}
        <div style={{position: 'absolute', left: 64, right: 64, bottom: 245}}>
          {(() => {
            const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
            const want = norm(name);
            const ht =
              data.topTracks.find((t) => {
                const have = norm(t.artist);
                if (!have || !want) return false;
                if (have.includes(want) || want.includes(have)) return true;
                const hw = new Set(have.match(/[a-z0-9]+/g) ?? []);
                return (want.match(/[a-z0-9]+/g) ?? []).some((w) => w.length > 2 && hw.has(w));
              }) ?? data.topTracks[0];
            if (!ht) return null;
            const hp = spring({frame: frame - 52, fps, config: {damping: 18}});
            return (
              <div style={{opacity: hp, transform: `translateY(${(1 - hp) * 24}px)`}}>
                <div
                  style={{
                    fontFamily: FONTS.mono,
                    fontSize: 24,
                    letterSpacing: '0.12em',
                    color: alpha(theme.fg, 0.65),
                    marginBottom: 12,
                  }}
                >
                  THE TRACK THAT DID IT
                </div>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 20,
                    background: alpha(theme.fg, 0.12),
                    borderRadius: 16,
                    padding: '14px 20px',
                  }}
                >
                  <Cover art={ht.art} letter={ht.title} size={96} radius={10} theme={theme} shadow="none" />
                  <div style={{flex: 1, minWidth: 0}}>
                    <div
                      style={{
                        fontFamily: FONTS.display,
                        fontWeight: 800,
                        fontSize: fit(ht.title, 40, 26),
                        lineHeight: 1.05,
                        color: theme.fg,
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {ht.title}
                    </div>
                    <div
                      style={{
                        fontFamily: FONTS.mono,
                        fontSize: 24,
                        color: alpha(theme.fg, 0.65),
                        marginTop: 4,
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {ht.artist}
                    </div>
                  </div>
                  <span
                    style={{
                      fontFamily: FONTS.mono,
                      fontWeight: 700,
                      fontSize: 30,
                      color: theme.accentText,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {ht.playcount.toLocaleString('en-US')}×
                  </span>
                </div>
              </div>
            );
          })()}
        </div>

        <div style={{position: 'absolute', left: 64, bottom: 165}}>
          <Mono theme={theme} size={27} delay={48}>
            {`${data.totalArtists.toLocaleString('en-US')} artists heard in total — this one never left`}
          </Mono>
        </div>
      </AbsoluteFill>
      <div style={{position: 'absolute', left: 50, bottom: 420, opacity: 0.75}}>
        <Spark size={70} color={theme.accent2} delay={40} rotate={-8} />
      </div>
    </Backdrop>
  );
};
