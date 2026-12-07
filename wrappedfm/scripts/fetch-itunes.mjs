// Enrich wrapped.json with iTunes cover art + 30s previews — direct, no auth.
//
// Hits the keyless iTunes Search API (the official Apple Music API needs a
// paid developer membership + JWT, so this public endpoint is the source):
//   search (entity=song)  → tracks with artworkUrl100 + previewUrl inline
//   search (entity=album) → albums with artworkUrl100
// Then: node scripts/fetch-itunes.mjs
// Writes public/art/*.jpg + public/audio/*.m4a and updates public/wrapped.json.
//
// Matching strategy (same rules as the live server):
//   1. The Last.fm pass stores each top track's ALBUM TITLE (track.getInfo).
//   2. Songs are matched only when every core title word is present in the
//      candidate AND the artist overlaps; album-title agreement scores
//      highest. A cover is never taken from a weak match.
//   3. Albums are searched by their album title with the same word rule.
//   4. No confident match → the correct Last.fm artwork is downloaded
//      instead (lower res, but the correct cover, never a wrong one).
//
// Previews are ~30s m4a files served with open CORS — downloaded as-is.

import {readFileSync, writeFileSync, mkdirSync, existsSync} from 'node:fs';
import {execFileSync} from 'node:child_process';

const ITUNES = 'https://itunes.apple.com/search';
const ITUNES_CC = 'US';
const FORCE_AUDIO = process.argv.includes('--force-audio');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36';
const words = (s) =>
  String(s || '')
    .toLowerCase()
    .replace(/[&×✕]/g, ' ')
    // Keep CJK + hangul so Japanese/Korean/Chinese titles match word-wise.
    .replace(/[^a-z0-9 \u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uac00-\ud7af]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
const sanitizeQuery = (s) =>
  String(s || '')
    .replace(/[&]/g, ' and ')
    .replace(/[×✕]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const queryVariants = (title, artist) => {
  const a0 = sanitizeQuery(artist);
  const first = a0.split(' ').filter(Boolean)[0] ?? '';
  return [...new Set([`${title} ${a0}`, `${title}`, first ? `${title} ${first}` : `${title}`])]
    .map((s) => s.trim())
    .filter(Boolean);
};

function dl(url, dest) {
  execFileSync('curl', ['-sL', '--max-time', '120', '-A', UA, '-o', dest, url], {stdio: 'pipe'});
}

async function itunes(entity, term) {
  const url = `${ITUNES}?${new URLSearchParams({term, media: 'music', entity, limit: '25', country: ITUNES_CC})}`;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url, {headers: {'User-Agent': UA}});
      if (res.status === 403 || res.status === 429) {
        await sleep(2500);
        continue;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${entity} search`);
      return await res.json();
    } catch (e) {
      if (attempt >= 2) throw e;
      await sleep(900 * (attempt + 1));
    }
  }
}

const itunesArt = (u, size = 600) =>
  typeof u === 'string' && u ? u.replace(/100x100bb\.jpg$/, `${size}x${size}bb.jpg`) : undefined;

function itunesTrack(c) {
  return {
    id: c.trackId,
    title: c.trackName ?? '',
    artist: c.artistName ?? '',
    credits: c.artistName ?? '',
    album: c.collectionName ?? '',
    image: itunesArt(c.artworkUrl100),
    audio: typeof c.previewUrl === 'string' && c.previewUrl.startsWith('https://') ? c.previewUrl : undefined,
    durationSec: Math.round((c.trackTimeMillis ?? 0) / 1000),
  };
}

async function searchMusic(title, artist, entity) {
  const seen = new Set();
  const items = [];
  for (const q of queryVariants(title, artist)) {
    try {
      const data = await itunes(entity, sanitizeQuery(q));
      for (const c of data?.results ?? []) {
        const key = entity === 'song' ? (c.trackId ?? c.trackName) : (c.collectionId ?? c.collectionName);
        if (key != null && !seen.has(key)) { seen.add(key); items.push(c); }
      }
      if (items.length >= 40) break;
    } catch { /* next variant */ }
  }
  return items;
}

// "Stateside + Zara Larsson" on Last.fm is just "Stateside" on iTunes, with
// Zara in the credits. The core before a collab/feat marker is what's
// required; the rest must still show up in the title or credits.
function splitTitleCore(title) {
  let core = String(title || ''), extra = '';
  const plus = core.split(/\s+[+×✕]\s+/);
  if (plus.length > 1) { core = plus[0]; extra += ' ' + plus.slice(1).join(' '); }
  const feat = core.split(/\s*[([]\s*(?:feat\.?|ft\.?|featuring)\b/i);
  if (feat.length > 1) { extra += ' ' + feat.slice(1).join(' '); core = feat[0]; }
  else {
    const f2 = core.split(/\s+(?:feat\.?|ft\.?|featuring)\b/i);
    if (f2.length > 1) { extra += ' ' + f2.slice(1).join(' '); core = f2[0]; }
  }
  core = core.replace(/[([]\s*$/, '').trim();
  if (!core) core = String(title || '');
  return {core, extra};
}

const DERIVATIVE_WORDS = ['karaoke', 'instrumental', 'tribute', 'cover', 'remix', 'sped', 'slowed', 'reverb', '8d', 'lofi'];
function scoreSong(wantTitle, wantArtist, wantAlbum, cand) {
  const {core, extra} = splitTitleCore(wantTitle);
  const tw = words(core);
  const cw = words(cand.title);
  if (!tw.length) return 0;
  const titleHit = tw.filter((w) => cw.includes(w)).length / tw.length;
  if (titleHit < 1) return 0; // every core title word must be present — no random covers
  const hay = words(cand.credits ?? cand.artist);
  const aw = words(wantArtist);
  const artistHit = aw.length ? aw.filter((w) => hay.includes(w)).length / aw.length : 0;
  const extraW = words(extra);
  if (extraW.length) {
    const pool = new Set([...cw, ...hay]);
    const cov = extraW.filter((w) => pool.has(w)).length / extraW.length;
    if (cov < 0.5) return 0.2;
  }
  const albumHit = wantAlbum
    ? (() => {
        const a1 = words(wantAlbum);
        const a2 = words(cand.album);
        return a1.length ? a1.filter((w) => a2.includes(w)).length / a1.length : 0;
      })()
    : 0;
  let score = titleHit * 0.5 + artistHit * 0.28 + albumHit * 0.22;
  // Prefer the original over karaoke/instrumental/tribute uploads: penalize
  // derivative markers the wanted title doesn't ask for, plus wordy extras.
  const wantW = new Set(tw);
  const extraDerivative = cw.filter((w) => !wantW.has(w) && DERIVATIVE_WORDS.includes(w));
  if (extraDerivative.length) score -= 0.4;
  const extraWords = Math.max(0, cw.length - tw.length - 2);
  score -= Math.min(0.12, extraWords * 0.02);
  if ((cand.durationSec ?? 0) > 900 && !/mix|loop|hour|sleep/i.test(wantTitle)) score -= 0.3;
  return score;
}

async function main() {
  const raw = JSON.parse(readFileSync('public/wrapped.json', 'utf8'));
  const data = raw.data;
  mkdirSync('public/art', {recursive: true});
  mkdirSync('public/audio', {recursive: true});

  // ── Tracks: art (strict match) + audio ──────────────────────────────────
  // An artwork URL claimed by one album must not dress a different album.
  const usedArt = new Map();
  const claimArt = (url, album) => {
    if (!url) return false;
    if (!usedArt.has(url)) {
      usedArt.set(url, album);
      return true;
    }
    return usedArt.get(url) === album;
  };
  for (let i = 0; i < data.topTracks.length; i++) {
    const t = data.topTracks[i];
    try {
      const list = (await searchMusic(t.title, t.artist, 'song')).map(itunesTrack).filter((c) => c.id != null);
      const ranked = list
        .map((c) => ({c, s: scoreSong(t.title, t.artist, t.album, c)}))
        .filter((x) => x.s >= 0.6)
        .sort((a, b) => b.s - a.s);
      const best = (ranked.find(({c}) => !c.image || claimArt(c.image, t.album)) ?? ranked[0] ?? {}).c;
      const bestScore = ranked.length ? ranked[0].s : 0;
      if (best && bestScore >= 0.6) {
        if (best.image) {
          const artPath = `public/art/track-${i}.jpg`;
          dl(best.image, artPath);
          if (existsSync(artPath)) t.art = `art/track-${i}.jpg`;
        }
        // Previews arrive inline, so every matched track gets one (the film's
        // mixtape plays roughly one clip per chapter; the rest are spare).
        if (!t.audio || !existsSync(`public/${t.audio}`) || FORCE_AUDIO) {
          const sounding = [best, ...ranked.slice(0, 3).map((x) => x.c)].find((c) => c.audio);
          if (sounding) {
            const dest = `public/audio/track-${i}.m4a`;
            dl(sounding.audio, dest);
            if (existsSync(dest)) t.audio = `audio/track-${i}.m4a`;
          }
        }
        console.log(`track ${i}: "${best.title}" score=${bestScore.toFixed(2)} (album: ${best.album || '—'})`);
      } else if (t.lfmImage) {
        const artPath = `public/art/track-${i}.jpg`;
        dl(t.lfmImage, artPath);
        if (existsSync(artPath)) t.art = `art/track-${i}.jpg`;
        console.log(`track ${i}: no confident match (best=${bestScore.toFixed(2)}) — using Last.fm art`);
      } else {
        console.log(`track ${i}: no match and no Last.fm fallback (best=${bestScore.toFixed(2)})`);
      }
    } catch (e) {
      console.log(`track ${i}: ${e.message}`);
    }
    await sleep(900);
  }

  // ── Albums: art by album-title search ────────────────────────────────────
  for (let i = 0; i < data.topAlbums.length; i++) {
    const a = data.topAlbums[i];
    try {
      const cands = (await searchMusic(a.title, a.artist, 'album'))
        .map((c) => ({title: c.collectionName ?? '', artist: c.artistName ?? '',
          credits: c.artistName ?? '', image: itunesArt(c.artworkUrl100)}))
        .filter((c) => c.image);
      const aw = words(a.artist);
      const tw = words(a.title);
      const hits = cands.filter((c) => {
        const cw = words(c.title);
        const artistOk = aw.length ? aw.some((w) => words(c.credits ?? c.artist).includes(w)) : true;
        return tw.length > 0 && tw.every((w) => cw.includes(w)) && artistOk;
      });
      const hit = hits.find((c) => !c.image || claimArt(c.image, a.title)) ?? hits[0];
      if (hit?.image) {
        const artPath = `public/art/album-${i}.jpg`;
        dl(hit.image, artPath);
        if (existsSync(artPath)) a.art = `art/album-${i}.jpg`;
        console.log(`album ${i}: "${hit.title}" — ${hit.artist}`);
      } else if (a.lfmImage) {
        const artPath = `public/art/album-${i}.jpg`;
        dl(a.lfmImage, artPath);
        if (existsSync(artPath)) a.art = `art/album-${i}.jpg`;
        console.log(`album ${i}: no match — using Last.fm art`);
      } else {
        console.log(`album ${i}: no match`);
      }
    } catch (e) {
      console.log(`album ${i}: ${e.message}`);
    }
    await sleep(700);
  }

  // ── Artists: reuse their top track's art + audio as the portrait clip ───
  for (const a of data.topArtists) {
    const name = words(a.name);
    const match = data.topTracks.find((t) => {
      const tw = words(t.artist);
      return tw.length > 0 && name.some((w) => tw.includes(w));
    });
    if (match) {
      a.art = match.art;
      a.audio = match.audio;
    }
  }

  // lfmImage was scaffolding for this pass; don't ship it into the film data
  for (const t of data.topTracks) delete t.lfmImage;
  for (const a of data.topAlbums) delete a.lfmImage;

  writeFileSync('public/wrapped.json', JSON.stringify({data}, null, 2));
  console.log('Enriched public/wrapped.json');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
