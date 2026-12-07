import React from 'react';
import {AbsoluteFill} from 'remotion';
import {Backdrop} from '../components/Backdrop';
import {ChapterTag, Mono, Poster} from '../components/Type';
import {RankRow} from '../components/Rows';
import {resolveThemes} from '../theme';
import type {WrappedData} from '../data/types';

// 05 · Hall of fame — artists 2–5 with relative play bars, cream.
export const ArtistsScene: React.FC<{data: WrappedData}> = ({data}) => {
  const theme = resolveThemes(data.palette, data)[4];
  const top = data.topArtists.slice(0, 5);
  const first = top[0]?.playcount ?? 1;
  return (
    <Backdrop theme={theme} art={data.topArtists[1]?.art} tint={data.topArtists[1]?.color}>
      <AbsoluteFill style={{padding: '150px 64px 0'}}>
        <ChapterTag theme={theme} num="05" label="hall of fame" delay={2} />
        <div style={{marginTop: 36}}>
          <Poster theme={theme} lines={['your regulars']} size={118} delay={6} />
        </div>
        <div style={{marginTop: 52, display: 'flex', flexDirection: 'column', gap: 40}}>
          {top.slice(1, 5).map((a, i) => (
            <RankRow
              key={a.name}
              theme={theme}
              rank={i + 2}
              title={a.name}
              sub={`${a.playcount.toLocaleString('en-US')} plays this year`}
              value={`${Math.round((a.playcount / first) * 100)}% of #1`}
              share={a.playcount / first}
              art={a.art}
              delay={18 + i * 4}
              coverSize={190}
            />
          ))}
        </div>
        <div style={{position: 'absolute', left: 64, right: 64, bottom: 165}}>
          <Mono theme={theme} size={27} delay={44}>
            {`${data.totalArtists.toLocaleString('en-US')} artists in total · top 5 played ${data.stats.top5SharePct}% of everything`}
          </Mono>
        </div>
      </AbsoluteFill>
    </Backdrop>
  );
};
