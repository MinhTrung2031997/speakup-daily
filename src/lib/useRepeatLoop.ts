// Repeat toggle (persisted in localStorage, shared by every Listen / Hear it) + the loop runner for players.
import { useCallback, useEffect, useRef, useState } from 'react';
import { cancellableWait, LOOP_GAP_MS, readRepeatPref, runLoop, writeRepeatPref, type OnceResult } from './repeatLoop';
import { onPlaybackStart, stopVoice } from './tts';

const listeners = new Set<(on: boolean) => void>();

/** The Repeat preference: one setting for the whole app, remembered across visits. */
export function useRepeatPref(): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(readRepeatPref);
  useEffect(() => { listeners.add(setOn); return () => { listeners.delete(setOn); }; }, []);
  const set = useCallback((v: boolean) => { writeRepeatPref(v); listeners.forEach((l) => l(v)); }, []);
  return [on, set];
}

export interface LoopRun {
  /** Play from `from` (sentence index); loops while Repeat is on. */
  start: (from?: number) => Promise<{ status: OnceResult; at: number }>;
  /** Stop right now, also during the gap between loops. */
  stop: () => void;
  looping: boolean;
  /** How many times it has played in this run (1 = first play). */
  plays: number;
}

/** `allowRepeat` false: play once even if Repeat is on (e.g. the question auto-play on Today). */
export function useLoopRunner(playOnce: (from: number) => Promise<{ status: OnceResult; at: number }>, opts: { allowRepeat?: boolean } = {}): LoopRun {
  const [repeat] = useRepeatPref();
  const repeatRef = useRef(repeat);
  repeatRef.current = repeat && opts.allowRepeat !== false;
  const [looping, setLooping] = useState(false);
  const [plays, setPlays] = useState(0);
  const run = useRef(0);
  const own = useRef(false); // true while this runner's own playback is starting / playing
  const active = useRef(false); // true from start() until the run ends (incl. the gap)
  const gap = useRef(cancellableWait());
  const playRef = useRef(playOnce);
  playRef.current = playOnce;

  const stop = useCallback(() => { run.current++; active.current = false; gap.current.cancel(); cancelPauses(); stopVoice(); setLooping(false); }, []);
  // Another player started (or another card opened and stopped the voice): only one plays at a time.
  useEffect(() => onPlaybackStart(() => { if (active.current && !own.current) stop(); }), [stop]);
  useEffect(() => {
    const onHide = () => { if (document.visibilityState === 'hidden') stop(); };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', stop);
    return () => { document.removeEventListener('visibilitychange', onHide); window.removeEventListener('pagehide', stop); run.current++; gap.current.cancel(); };
  }, [stop]);

  const start = useCallback(async (from = 0) => {
    const id = ++run.current;
    active.current = true;
    setPlays(0);
    gap.current.cancel();
    gap.current = cancellableWait();
    const g = gap.current;
    const r = await runLoop({
      playOnce: async (f) => {
        own.current = true;
        try { const r = await playRef.current(f); if (r.status === 'done' && run.current === id) setPlays((n) => n + 1); return r; } finally { own.current = false; }
      },
      repeatOn: () => repeatRef.current,
      cancelled: () => run.current !== id,
      wait: async (ms) => { if (run.current === id) setLooping(true); await g.wait(ms); if (run.current === id) setLooping(false); },
      onLoop: () => {},
      gapMs: LOOP_GAP_MS,
    }, from);
    if (run.current === id) { setLooping(false); active.current = false; }
    return { status: run.current === id ? r.status : 'stopped', at: r.at };
  }, []);
  return { start, stop, looping, plays };
}

// Short pauses inside a play (the ~1 s between question and answer) end at once when any player stops.
const pauseCancels = new Set<() => void>();
function cancelPauses() { [...pauseCancels].forEach((f) => f()); }
export function cancellableWaitShared(ms: number): Promise<void> {
  return new Promise((resolve) => {
    let off = () => {};
    const done = () => { clearTimeout(t); pauseCancels.delete(done); off(); resolve(); };
    const t = setTimeout(done, ms);
    pauseCancels.add(done);
    off = onPlaybackStart(() => done());
  });
}
