import React, {useCallback, useEffect, useRef, useState} from 'react';
import {createRoot} from 'react-dom/client';
import {Player} from '@remotion/player';
import {WrappedFilm, FILM_META} from '../../src/WrappedFilm';
import {SCENE_STARTS} from '../../src/theme';

// Plays the exact WrappedFilm composition (all 11 scenes + mixtape) in the
// browser. Mounted ONCE per page load; new data arrives via the
// 'wrappedfm:data' event (or sessionStorage on first mount) and remounts the
// Player with a per-user key, so a new username never reuses the old tree.
//
// One centered play/pause button, no other chrome: it never shows on load,
// flashes briefly when you resume, and stays put while paused. A 400ms poll
// keeps it honest even if a player event is ever missed.
function loadStored() {
  try {
    return JSON.parse(sessionStorage.getItem('wrappedfm-data') || 'null')?.data ?? null;
  } catch {
    return null;
  }
}

function App() {
  const ref = useRef(null);
  const [data, setData] = useState(loadStored);
  // Bumps every time new data arrives so the Player remounts even when the
  // username is unchanged (a fresh generate must never replay stale audio).
  const [ver, setVer] = useState(0);
  // Attaches play/pause/ended listeners to whichever Player instance is
  // mounted. The mount effect captures only the first instance, so without
  // this a remount would leave the new Player unobserved: no end screen,
  // no pause button — just a film that replays when poked.
  const attachRef = useRef(null);
  const setPlayer = useCallback((instance) => {
    ref.current = instance;
    attachRef.current?.(instance);
  }, []);
  // Fired once per run when the film reaches its final frame, however it
  // gets there: native 'ended', a pause landing exactly on the end, or a
  // buffering stall resolving there. Without this backstop the story sits
  // at 100% with a play button that just replays on tap.
  const endFired = useRef(false);
  const [playing, setPlaying] = useState(false);
  const [flash, setFlash] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const hideTimer = useRef(null);
  const pressTimer = useRef(null);
  const longFired = useRef(false);
  const stateRef = useRef({playing: false, seen: false});

  // Jump between chapters: left third goes back (or restarts the chapter
  // when more than ~1.5s in), right side skips ahead.
  const goChapter = (dir) => {
    const player = ref.current;
    if (!player) return;
    const frame = player.getCurrentFrame();
    const passed = SCENE_STARTS.filter((s) => s <= frame);
    const cur = passed.length ? passed[passed.length - 1] : 0;
    if (dir < 0) {
      if (frame - cur > 45) {
        player.seekTo(cur);
      } else {
        const idx = SCENE_STARTS.indexOf(cur);
        player.seekTo(idx > 0 ? SCENE_STARTS[idx - 1] : 0);
      }
    } else {
      const nxt = SCENE_STARTS.find((s) => s > frame + 2);
      player.seekTo(nxt ?? FILM_META.durationInFrames - 1);
    }
  };

  useEffect(() => {
    const showButton = () => {
      clearTimeout(hideTimer.current);
      setFlash(true);
    };
    const hideSoon = () => {
      clearTimeout(hideTimer.current);
      hideTimer.current = setTimeout(() => setFlash(false), 900);
    };
    const onPlay = () => {
      const first = !stateRef.current.seen;
      stateRef.current.seen = true;
      stateRef.current.playing = true;
      setPlaying(true);
      setBlocked(false);
      if (first) setFlash(false);
      else {
        setFlash(true);
        hideSoon();
      }
    };
    const onPause = () => {
      stateRef.current.playing = false;
      setPlaying(false);
      showButton();
    };
    const onEnded = () => {
      if (endFired.current) return;
      endFired.current = true;
      stateRef.current.playing = false;
      setPlaying(false);
      showButton();
      window.dispatchEvent(new CustomEvent('wrappedfm:ended'));
    };
    const sync = () => {
      let p = false;
      let frame = 0;
      try {
        p = !!ref.current?.isPlaying();
        frame = ref.current?.getCurrentFrame() ?? 0;
      } catch { /* player mid-remount */ }
      const lastFrame = FILM_META.durationInFrames - 1;
      // Rewound (replay, chapter jump back) → re-arm for the next finish.
      if (frame < lastFrame - 1) endFired.current = false;
      if (p === stateRef.current.playing) {
        if (!p && !endFired.current && frame >= lastFrame) onEnded();
        return;
      }
      if (p) onPlay();
      else {
        onPause();
        if (!endFired.current && frame >= lastFrame) onEnded();
      }
    };
    let live = null;
    const attach = (instance) => {
      if (live) {
        live.removeEventListener('play', onPlay);
        live.removeEventListener('pause', onPause);
        live.removeEventListener('ended', onEnded);
        live = null;
      }
      if (instance) {
        instance.addEventListener('play', onPlay);
        instance.addEventListener('pause', onPause);
        instance.addEventListener('ended', onEnded);
        live = instance;
      }
    };
    attachRef.current = attach;
    attach(ref.current);
    const poll = setInterval(sync, 400);
    // Audible autoplay needs a recent user gesture; after a minute-long
    // fetch there usually isn't one. If nothing is playing a few seconds
    // in, say so instead of sitting on a silent frame.
    const blockTimer = setTimeout(() => {
      if (!stateRef.current.playing && !stateRef.current.seen) setBlocked(true);
    }, 2800);
    const replay = () => {
      ref.current?.seekTo(0);
      ref.current?.play();
    };
    const stop = () => {
      ref.current?.pause();
    };
    // Fresh data after the player mounted (regenerate / demo swap): swap the
    // payload and remount, resetting the tap-to-play state for the new run.
    const onData = (ev) => {
      // Apple Music previews play directly off Apple's CDN — no proxy needed.
      const next = ev?.detail?.data ?? null;
      if (!next) return;
      endFired.current = false;
      stateRef.current.seen = false;
      stateRef.current.playing = false;
      setPlaying(false);
      setFlash(false);
      setBlocked(false);
      setData(next);
      setVer((v) => v + 1);
      // Same blocked-autoplay grace as first mount: if the remounted player
      // still isn't playing a few seconds in, say so instead of sitting
      // on a silent frame.
      setTimeout(() => {
        if (!stateRef.current.playing && !stateRef.current.seen) setBlocked(true);
      }, 2800);
    };
    window.addEventListener('wrappedfm:replay', replay);
    window.addEventListener('wrappedfm:stop', stop);
    window.addEventListener('wrappedfm:data', onData);
    window.__playerReady = true;
    return () => {
      clearTimeout(hideTimer.current);
      clearTimeout(pressTimer.current);
      clearInterval(poll);
      clearTimeout(blockTimer);
      delete window.__playerReady;
      attachRef.current = null;
      if (live) {
        live.removeEventListener('play', onPlay);
        live.removeEventListener('pause', onPause);
        live.removeEventListener('ended', onEnded);
      }
      window.removeEventListener('wrappedfm:replay', replay);
      window.removeEventListener('wrappedfm:stop', stop);
      window.removeEventListener('wrappedfm:data', onData);
    };
  }, []);

  if (!data) return <div style={{padding: 24}}>No data — go back and enter a username.</div>;
  return (
    <div style={{position: 'relative', width: '100%', height: '100%'}}>
      <Player
        ref={setPlayer}
        key={`${data.user || 'anon'}-${ver}`}
        component={WrappedFilm}
        inputProps={{data}}
        durationInFrames={FILM_META.durationInFrames}
        fps={FILM_META.fps}
        compositionWidth={FILM_META.width}
        compositionHeight={FILM_META.height}
        autoPlay
        acknowledgeRemotionLicense
        style={{width: '100%', height: '100%'}}
      />
      {/* story tap zones: left third rewinds a chapter, right skips ahead,
          tap resumes while paused, press-and-hold pauses while playing */}
      <div
        id="pp-tap"
        aria-hidden="true"
        onPointerDown={() => {
          longFired.current = false;
          clearTimeout(pressTimer.current);
          pressTimer.current = setTimeout(() => {
            longFired.current = true;
            ref.current?.pause();
          }, 350);
        }}
        onPointerUp={(e) => {
          clearTimeout(pressTimer.current);
          if (longFired.current) return;
          const player = ref.current;
          if (!player) return;
          // First tap ever starts playback (blocked-autoplay case). After
          // that, taps always navigate — even while paused — and the visible
          // center button is the way back to play.
          if (!stateRef.current.seen) {
            player.play();
            return;
          }
          goChapter(e.clientX < window.innerWidth * 0.3 ? -1 : 1);
        }}
        onPointerLeave={() => clearTimeout(pressTimer.current)}
        onPointerCancel={() => clearTimeout(pressTimer.current)}
      />
      {flash && (
        <button
          id="pp-btn"
          aria-label={playing ? 'Pause' : 'Play'}
          onClick={() => ref.current?.toggle()}
        >
          {playing ? '❚❚' : '▶'}
        </button>
      )}
      {blocked && !playing && <div id="pp-hint">tap for sound</div>}
    </div>
  );
}

createRoot(document.getElementById('player-root')).render(<App />);
