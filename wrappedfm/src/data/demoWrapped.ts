import type {WrappedData} from './types';

// Rich offline demo for itsmeadarsh-shaped listening.
// Replace by running: LASTFM_USER=itsmeadarsh LASTFM_API_KEY=xxx npm run fetch
// then: npm run fetch:itunes  (correct album art + 30s previews via Apple Music)
// which writes public/wrapped.json (passed as Remotion props at render).
// Art/audio paths below point at the local public/ files so the demo renders
// fully offline — covers, handwritten chapters and the five-track mixtape.
export const demoWrapped: WrappedData = {
  user: 'itsmeadarsh',
  period: 'Last 12 months',
  totalScrobbles: 18432,
  totalMinutes: 61240,
  totalArtists: 486,
  totalTracks: 2310,
  totalAlbums: 742,
  topArtists: [
    {
      name: 'Tame Impala',
      playcount: 1214,
      art: 'art/track-0.jpg',
      audio: 'audio/track-0.m4a',
      tags: ['psychadelic', 'modern psyche', 'indie'],
    },
    {
      name: 'Glass Animals',
      playcount: 986,
      art: 'art/track-1.jpg',
      audio: 'audio/track-1.m4a',
      tags: ['indie pop', 'chillwave', 'indietronica'],
    },
    {
      name: 'The Weeknd',
      playcount: 874,
      art: 'art/track-4.jpg',
      audio: 'audio/track-4.m4a',
      tags: ['r&b', 'canadian pop', 'pop'],
    },
    {
      name: 'ODESZA',
      playcount: 763,
      art: 'art/track-3.jpg',
      audio: 'audio/track-3.m4a',
      tags: ['electronic', 'house', 'indie dance'],
    },
    {
      name: 'Fred again..',
      playcount: 701,
      art: 'art/track-2.jpg',
      audio: 'audio/track-2.m4a',
      tags: ['house', 'uk dance', 'electro house'],
    },
  ],
  topTracks: [
    {
      artist: 'Tame Impala',
      title: 'Borderline',
      playcount: 214,
      album: 'The Slow Rush',
      art: 'art/track-0.jpg',
      audio: 'audio/track-0.m4a',
    },
    {
      artist: 'Glass Animals',
      title: 'Heat Waves',
      playcount: 187,
      album: 'Dreamland',
      art: 'art/track-1.jpg',
      audio: 'audio/track-1.m4a',
    },
    {
      artist: 'Fred again..',
      title: 'Delilah (pull me out of this)',
      playcount: 164,
      album: 'Actual Life 3',
      art: 'art/track-2.jpg',
      audio: 'audio/track-2.m4a',
    },
    {
      artist: 'ODESZA',
      title: 'Say My Name',
      playcount: 149,
      album: 'In Return',
      art: 'art/track-3.jpg',
      audio: 'audio/track-3.m4a',
    },
    {
      artist: 'The Weeknd',
      title: 'Blinding Lights',
      playcount: 138,
      album: 'After Hours',
      art: 'art/track-4.jpg',
      audio: 'audio/track-4.m4a',
    },
  ],
  topAlbums: [
    {artist: 'Tame Impala', title: 'The Slow Rush', playcount: 640, art: 'art/album-0.jpg'},
    {artist: 'ODESZA', title: 'A Moment Apart', playcount: 512, art: 'art/album-1.jpg'},
    {artist: 'Glass Animals', title: 'Dreamland', playcount: 488, art: 'art/album-2.jpg'},
    {artist: 'Fred again..', title: 'Actual Life 3', playcount: 402, art: 'art/album-3.jpg'},
    {artist: 'The Weeknd', title: 'After Hours', playcount: 377, art: 'art/album-4.jpg'},
  ],
  hourly: [
    4, 2, 1, 1, 2, 4, 8, 14, 20, 26, 30, 34, 38, 36, 34, 40, 52, 68, 84, 96,
    100, 88, 60, 30,
  ],
  weekday: [2860, 3104, 2748, 3210, 3388, 1522, 1600],
  monthly: [
    1180, 1320, 1490, 1685, 1810, 1602, 1720, 1898, 1754, 2010, 1655, 1498,
  ],
  topGenres: [
    {name: 'indietronica', count: 3200},
    {name: 'alt-pop', count: 2800},
    {name: 'house', count: 2100},
    {name: 'synth-pop', count: 1800},
    {name: 'chillwave', count: 1400},
    {name: 'indie rock', count: 1180},
    {name: 'modern psyche', count: 940},
    {name: 'r&b', count: 810},
    {name: 'uk dance', count: 640},
    {name: 'hip hop', count: 480},
  ],
  stats: {
    avgPerDay: 51,
    longestStreakDays: 68,
    peakHour: '21:00',
    totalHours: 1021,
    nightOwlPct: 24,
    busiestDay: 'Friday',
    busiestMonth: 'October',
    lovedTracks: 89,
    top5SharePct: 23,
    topGenreSharePct: 17,
  },
  generatedAt: 'demo',
};
