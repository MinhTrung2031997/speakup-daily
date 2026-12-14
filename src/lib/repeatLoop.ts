// "Repeat until I stop": play something to the end, wait a short gap, play it again, until Stop,
// leaving the page or hiding it. Pure logic (unit-tested in scripts/test-repeat.ts).

export const LOOP_GAP_MS = 2000; // time to shadow / repeat out loud before it plays again
export const REPEAT_KEY = 'speakup.repeat';

export type OnceResult = 'done' | 'stopped' | 'blocked';

export interface LoopDeps {
  /** Play the text once from `from` (0 = the start). */
  playOnce: (from: number) => Promise<{ status: OnceResult; at: number }>;
  /** Is Repeat on right now? (read at the end of each loop, so toggling mid-play works) */
  repeatOn: () => boolean;
  /** Stop pressed / left the page / hidden. */
  cancelled: () => boolean;
  /** Wait `ms`, resolving early when cancelled. */
  wait: (ms: number) => Promise<void>;
  onLoop?: (n: number) => void;
  gapMs?: number;
}

/**
 * Returns when playback is over: 'done' (finished and Repeat off), 'stopped', or 'blocked' with the
 * index to resume from ("Tap to continue"). A run that never finishes cleanly (nothing played at all)
 * never loops, so a missing voice can't spin forever.
 */
export async function runLoop(deps: LoopDeps, from = 0): Promise<{ status: OnceResult; at: number; loops: number }> {
  let loops = 0;
  let start = from;
  for (;;) {
    const r = await deps.playOnce(start);
    if (deps.cancelled() || r.status === 'stopped') return { status: 'stopped', at: r.at, loops };
    if (r.status === 'blocked') return { status: 'blocked', at: r.at, loops };
    loops++;
    if (!deps.repeatOn()) return { status: 'done', at: r.at, loops };
    deps.onLoop?.(loops);
    await deps.wait(deps.gapMs ?? LOOP_GAP_MS);
    if (deps.cancelled()) return { status: 'stopped', at: 0, loops };
    start = 0; // each new loop starts from the first sentence
  }
}

/** Cancellable wait: resolves after `ms` or as soon as `cancel()` is called through the returned handle. */
export function cancellableWait(): { wait: (ms: number) => Promise<void>; cancel: () => void } {
  let pending: (() => void) | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  return {
    wait: (ms) => new Promise<void>((resolve) => {
      pending = () => { if (timer) clearTimeout(timer); pending = null; resolve(); };
      timer = setTimeout(() => { pending = null; resolve(); }, ms);
    }),
    cancel: () => { pending?.(); },
  };
}

export function readRepeatPref(): boolean {
  try { return localStorage.getItem(REPEAT_KEY) === '1'; } catch { return false; }
}
export function writeRepeatPref(on: boolean) {
  try { localStorage.setItem(REPEAT_KEY, on ? '1' : '0'); } catch { /* ignore */ }
}
