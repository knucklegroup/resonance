import React from 'react';
import {AbsoluteFill, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import {Backdrop} from '../components/Backdrop';
import {ChapterTag, Mono, Poster} from '../components/Type';
import {Cover} from '../components/Cover';
import {alpha, FONTS, fit, resolveThemes} from '../theme';
import type {WrappedData} from '../data/types';

// 07 · Record wall — number one big, next four in a grid, covers fly in.
export const AlbumsScene: React.FC<{data: WrappedData}> = ({data}) => {
  const theme = resolveThemes(data.palette, data)[6];
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const albums = data.topAlbums.slice(0, 5);
  const hero = albums[0];
  const rest = albums.slice(1, 5);
  const scatter = (i: number) => ({
    x: [220, -260, 180, -200][i % 4],
    y: [-320, -360, 240, 260][i % 4],
    r: [14, -18, -10, 16][i % 4],
  });
  return (
    <Backdrop theme={theme} art={data.topAlbums[0]?.art} tint={data.topAlbums[0]?.color}>
      <AbsoluteFill style={{padding: '150px 64px 0'}}>
        <ChapterTag theme={theme} num="07" label="albums on repeat" delay={2} />
        <div style={{marginTop: 36}}>
          <Poster theme={theme} lines={['the record', 'wall']} size={126} delay={6} accentWords={['wall']} />
        </div>

        <div style={{marginTop: 44, display: 'flex', gap: 40}}>
          {/* number one album */}
          {hero && (
            <div style={{width: 450}}>
              {(() => {
                const p = spring({frame: frame - 12, fps, config: {damping: 20}});
                return (
                  <div
                    style={{
                      opacity: p,
                      transform: `rotate(${(1 - p) * -6}deg) scale(${0.92 + p * 0.08})`,
                    }}
                  >
                    <Cover art={hero.art} letter={hero.title} size={450} radius={18} fit="contain" theme={theme} />
                  </div>
                );
              })()}
              <div
                style={{
                  marginTop: 22,
                  fontFamily: FONTS.display,
                  fontWeight: 800,
                  fontSize: fit(hero.title, 44, 28),
                  lineHeight: 1.02,
                  textTransform: 'uppercase',
                  color: theme.fg,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {hero.title}
              </div>
              <div
                style={{
                  marginTop: 8,
                  fontFamily: FONTS.mono,
                  fontSize: 26,
                  lineHeight: 1.2,
                  color: alpha(theme.fg, 0.62),
                }}
              >
                {hero.artist} · {hero.playcount.toLocaleString('en-US')} plays
              </div>
            </div>
          )}

          {/* next four */}
          <div style={{flex: 1, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 26, alignContent: 'start'}}>
            {rest.map((a, i) => {
              const s = scatter(i);
              const p = spring({frame: frame - 18 - i * 3, fps, config: {damping: 17}});
              return (
                <div key={a.title + i} style={{minWidth: 0, overflow: 'hidden'}}>
                  <div
                    style={{
                      opacity: p,
                      transform: `translate(${(1 - p) * s.x}px, ${(1 - p) * s.y}px) rotate(${(1 - p) * s.r}deg)`,
                    }}
                  >
                    <Cover art={a.art} letter={a.title} size={214} radius={12} theme={theme} shadow="none" />
                  </div>
                  <div
                    style={{
                      marginTop: 10,
                      minHeight: 58,
                      fontFamily: FONTS.mono,
                      fontWeight: 700,
                      fontSize: 24,
                      lineHeight: 1.2,
                      color: theme.fg,
                      display: '-webkit-box',
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: 'vertical',
                      overflow: 'hidden',
                    }}
                  >
                    {a.title}
                  </div>
                  <div
                    style={{
                      fontFamily: FONTS.mono,
                      fontSize: 21,
                      color: alpha(theme.fg, 0.58),
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {a.playcount.toLocaleString('en-US')} plays
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div style={{position: 'absolute', left: 64, right: 64, bottom: 165}}>
          <Mono theme={theme} size={27} delay={46}>
            {`${data.totalAlbums.toLocaleString('en-US')} records touched · ${data.totalTracks.toLocaleString('en-US')} different tracks all year`}
          </Mono>
        </div>
      </AbsoluteFill>
    </Backdrop>
  );
};
