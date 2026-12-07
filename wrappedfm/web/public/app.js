/* wrappedfm web — landing, loading, and Remotion Player wiring.
   The story itself is the real WrappedFilm composition (web/player/entry.jsx),
   played live with @remotion/player. No reimplementation, no render wait. */
'use strict';

const $ = (id) => document.getElementById(id);
const landing = $('landing'), loading = $('loading'),
  story = $('story'), end = $('end');

const fmt = (n) => Number(n || 0).toLocaleString('en-US');
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));

function show(elm) {
  for (const s of [landing, loading, story, end]) s.hidden = s !== elm;
  document.body.classList.toggle('locked', elm === story);
  window.scrollTo(0, 0);
}

let DATA = null;
let CACHED = false;

/* Spoiler-free satire while the pipeline works: shuffles every few seconds,
   never names anything from your library. */
const QUIPS = [
  'Rome wasn’t built in a day… and neither was your taste.',
  'Counting scrobbles. Judging none. Okay, judging a little.',
  'Your guilty pleasures are safe with us. Probably.',
  'Polishing your top 5 like they pay rent.',
  'Opening a year’s worth of 2am decisions…',
  'Sorting your phases — every single one of them.',
  'That one song you played 200 times and told no one about? Found it.',
  'Teaching the charts to read.',
  'Converting questionable decisions into beautiful graphs.',
  'Your repeat button called — it wants a credit.',
  'Bribing the genres to sit still for the radar.',
  'This is taking a while because your taste is… extensive.',
  'Yes, February really happened.',
  'Almost there — the receipt printer is warming up.',
];
let quipTimer = null;
function startQuips() {
  stopQuips();
  const el = $('quip');
  if (!el) return;
  const pool = [...QUIPS];
  const say = () => {
    if (!pool.length) pool.push(...QUIPS);
    el.textContent = pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
  };
  say();
  quipTimer = setInterval(say, 4000);
}
function stopQuips() {
  if (quipTimer) { clearInterval(quipTimer); quipTimer = null; }
}

function loadWrapped(user, period) {
  return new Promise((resolve, reject) => {
    startQuips();
    const es = new EventSource(`/api/wrapped?user=${encodeURIComponent(user)}&period=${encodeURIComponent(period)}`);
    const stageEl = $('stage');
    // Spoiler-free loader copy: phases only, never names, plus a real bar.
    const PHASES = {
      reading: ['Reading your year…', 8],
      tags: ['Mapping your genres…', 25],
      albums: ['Finding your albums…', 40],
      year: ['Charting your twelve months…', 55],
      art: ['Matching artwork…', null],
    };
    es.addEventListener('stage', (ev) => {
      try {
        const d = JSON.parse(ev.data);
        const [copy, base] = PHASES[d.stage] || ['Working…', 60];
        stageEl.textContent = copy;
        const fill = $('loadfill');
        if (fill) {
          const pct = d.stage === 'art' && d.total
            ? 55 + Math.round((45 * d.done) / d.total)
            : base;
          fill.style.width = `${Math.min(99, pct ?? 60)}%`;
        }
      } catch { /* ignore */ }
    });
    es.addEventListener('done', (ev) => {
      es.close();
      stopQuips();
      try {
        const body = JSON.parse(ev.data);
        resolve({data: body.data, cached: !!body.cached});
      } catch (e) { reject(e); }
    });
    es.addEventListener('error', (ev) => {
      es.close();
      stopQuips();
      let msg = 'Something broke — is the username right?';
      try { const d = JSON.parse(ev.data); if (d && d.error) msg = d.error; } catch { /* keep default */ }
      reject(new Error(msg));
    });
    setTimeout(() => {
      try {
        if (es.readyState !== EventSource.CLOSED) { es.close(); stopQuips(); reject(new Error('Timed out — try again?')); }
      } catch { /* ignore */ }
    }, 1000 * 60 * 8);
  });
}

function setError(msg) {
  const e = $('form-error');
  e.hidden = !msg;
  e.textContent = msg || '';
}

/* Site accent follows the film: first cover color from the server palette. */
function applyPalette(palette) {
  try {
    const hex = Array.isArray(palette) ? palette.find((c) => /^#[0-9a-f]{6}$/i.test(c)) : null;
    if (hex) document.documentElement.style.setProperty('--accent', hex);
  } catch { /* keep default accent */ }
}

/* Decode every album/track cover before the film rolls so artwork never
   pops in late. Fire-and-forget — the story starts immediately either way. */
function preloadAssets(d) {
  try {
    const seen = new Set();
    const arts = [];
    for (const t of d.topTracks ?? []) {
      if (typeof t.art === 'string' && t.art && !seen.has(t.art)) { seen.add(t.art); arts.push(t.art); }
    }
    for (const a of d.topAlbums ?? []) {
      if (typeof a.art === 'string' && a.art && !seen.has(a.art)) { seen.add(a.art); arts.push(a.art); }
    }
    for (const u of arts) {
      try {
        const img = new Image();
        img.decoding = 'async';
        img.src = u;
      } catch { /* one bad cover must not stop the rest */ }
    }
  } catch { /* preloading is best-effort */ }
}

function beginStory() {
  if (!DATA) return;
  stopQuips();
  preloadAssets(DATA);
  applyPalette(DATA.palette);
  try {
    sessionStorage.setItem('wrappedfm-data', JSON.stringify({data: DATA}));
  } catch {
    show(landing);
    setError('Browser storage is blocked — allow site data and try again.');
    return;
  }
  show(story);
  if (window.__playerReady) {
    // Player already mounted: hand it the new data (remounts per user).
    window.dispatchEvent(new CustomEvent('wrappedfm:data', {detail: {data: DATA}}));
    return;
  }
  if (document.querySelector('script[data-player]')) return; // load in flight
  const s = document.createElement('script');
  s.src = '/player.js';
  s.dataset.player = '1';
  s.onerror = () => {
    show(landing);
    setError('Player failed to load — try again?');
  };
  document.body.appendChild(s);
}

$('go').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const user = $('user').value.trim();
  if (!user) return;
  setError('');
  $('stage').textContent = 'Contacting Last.fm…';
  const lf = $('loadfill');
  if (lf) lf.style.width = '2%';
  show(loading);
  try {
    const res = await loadWrapped(user, $('period').value);
    DATA = res.data;
    CACHED = res.cached;
  } catch (e) {
    show(landing);
    setError(e.message || 'Failed — check the username?');
    return;
  }
  beginStory();
});

$('replay').addEventListener('click', () => {
  show(story);
  window.dispatchEvent(new CustomEvent('wrappedfm:replay'));
});

/* Share card: canvas-rendered 9:16 summary → native share sheet,
   download fallback where sharing files isn't supported. */
function loadImg(url) {
  return new Promise((resolve) => {
    if (!url) { resolve(null); return; }
    const img = new Image();
    const to = setTimeout(() => resolve(null), 10000);
    img.onload = () => { clearTimeout(to); resolve(img); };
    img.onerror = () => { clearTimeout(to); resolve(null); };
    img.src = `/api/img?u=${encodeURIComponent(url)}`;
  });
}
async function makeShareCard(d) {
  const W = 1080, H = 1920;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const cx = cv.getContext('2d');
  const pal = Array.isArray(d.palette) && d.palette.length ? d.palette : ['#FF4D00'];
  const accent = pal[0];
  cx.fillStyle = '#14100b';
  cx.fillRect(0, 0, W, H);
  const arts = (d.topTracks || []).slice(0, 3).map((t) => t.art);
  const imgs = await Promise.all(arts.map(loadImg));
  const hero = imgs.find(Boolean);
  if (hero) {
    cx.save();
    try { cx.filter = 'blur(70px) brightness(0.55)'; } catch { /* older canvas */ }
    cx.drawImage(hero, -100, -100, W + 200, W + 200);
    cx.restore();
  }
  const PAPER = '#F5EEE1';
  const MARGIN = 80;
  const MAXW = W - MARGIN * 2;
  // Shrink-to-fit so values are never clipped: full info stays visible, with
  // an ellipsis fallback for absurd strings that can't fit even at min size.
  const fitText = (text, base, min, weight, family, maxW = MAXW) => {
    let size = base;
    const set = (s) => {
      cx.font = `${weight} ${s}px ${family}`;
    };
    set(size);
    while (size > min && cx.measureText(text).width > maxW) {
      size -= 2;
      set(size);
    }
    if (cx.measureText(text).width <= maxW) return text;
    let s = text;
    while (s.length > 1 && cx.measureText(`${s}…`).width > maxW) s = s.slice(0, -1);
    return `${s}…`;
  };
  cx.fillStyle = PAPER;
  cx.textBaseline = 'alphabetic';
  cx.font = '700 40px "IBM Plex Mono", monospace';
  cx.fillText('wrappedfm', 80, 130);
  cx.font = '800 150px "Bricolage Grotesque", sans-serif';
  cx.fillText('MY', 76, 330);
  cx.fillText('WRAPPED', 76, 480);
  cx.fillStyle = accent;
  cx.fillRect(80, 530, 320, 14);
  cx.fillStyle = PAPER;
  cx.fillText(fitText(`@${d.user} · ${d.period}`, 34, 22, 600, '"IBM Plex Mono", monospace'), 80, 600);
  const genre = d.topGenres?.[0];
  const genreShare = d.stats?.topGenreSharePct;
  const label = (k, yPos) => {
    cx.fillStyle = accent;
    cx.font = '700 30px "IBM Plex Mono", monospace';
    cx.fillText(k, 80, yPos);
  };
  const value = (v, yPos, size = 52) => {
    cx.fillStyle = PAPER;
    cx.fillText(fitText(v, size, 30, 800, '"Bricolage Grotesque", sans-serif'), 78, yPos);
  };
  label('#1 ARTIST', 740);
  value(`${d.topArtists[0]?.name || '—'} · ${fmt(d.topArtists[0]?.playcount)} plays`, 818);
  label('TOP TRACKS', 900);
  (d.topTracks || []).slice(0, 3).forEach((t, i) => {
    cx.fillStyle = PAPER;
    const line = `${i + 1}. ${t.title || '—'} — ${t.artist || ''} · ${fmt(t.playcount)} plays`;
    cx.font = '600 38px "IBM Plex Mono", monospace';
    cx.fillText(fitText(line, 38, 24, 600, '"IBM Plex Mono", monospace'), 80, 950 + i * 54);
  });
  label('TOP GENRE', 1120);
  value(genre ? `${genre.name} · ${genreShare ?? Math.round((genre.count / ((d.topGenres || []).reduce((a, g) => a + (g.count || 0), 0) || 1)) * 100)}% of your sound` : '—', 1198);
  label('TIME IN', 1280);
  value(`${fmt(d.totalMinutes)} minutes · ${fmt(d.totalScrobbles)} scrobbles`, 1358);
  const tiles = imgs.filter(Boolean).slice(0, 3);
  tiles.forEach((img, i) => {
    cx.drawImage(img, 80 + i * 320, 1400, 280, 280);
  });
  cx.fillStyle = PAPER;
  cx.font = '600 30px "IBM Plex Mono", monospace';
  cx.fillText('made with wrappedfm', 80, 1820);
  return new Promise((resolve) => cv.toBlob(resolve, 'image/png'));
}
$('share').addEventListener('click', async () => {
  if (!DATA) return;
  const btn = $('share');
  btn.disabled = true;
  btn.textContent = 'Making card…';
  try {
    const blob = await makeShareCard(DATA);
    if (!blob) throw new Error('card failed');
    const file = new File([blob], `wrappedfm-${DATA.user}.png`, {type: 'image/png'});
    if (navigator.canShare && navigator.canShare({files: [file]})) {
      await navigator.share({files: [file], title: 'My WrappedFM'});
    } else {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = file.name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    }
  } catch {
    /* user cancelled the sheet, or canvas blocked — stay on the page */
  }
  btn.disabled = false;
  btn.textContent = 'Share card';
});
$('close').addEventListener('click', () => {
  window.dispatchEvent(new CustomEvent('wrappedfm:stop'));
  show(landing);
});
/* Donation address copy buttons. */
for (const b of document.querySelectorAll('[data-copy]')) {
  b.addEventListener('click', async () => {
    const addr = b.dataset.copy || '';
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(addr);
      else throw new Error('no clipboard');
      b.textContent = 'Copied';
    } catch {
      b.textContent = 'Select + copy';
    }
    setTimeout(() => { b.textContent = 'Copy'; }, 1600);
  });
}
$('again').addEventListener('click', () => show(landing));
window.addEventListener('wrappedfm:ended', () => {
  if (!DATA) return;
  $('end-sub').textContent = `${DATA.user} · ${fmt(DATA.totalScrobbles)} scrobbles · top artist ${DATA.topArtists[0]?.name || '—'}${CACHED ? ' · cached' : ' · fresh'}`;
  show(end);
});
