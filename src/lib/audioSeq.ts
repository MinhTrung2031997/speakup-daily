// Playback primitives that never hang (pure logic, unit-tested in scripts/test-audio.ts).
// iOS/iPadOS Safari only lets an <audio> element play() inside a tap, unless that same element already
// played inside a tap. So every natural-voice clip goes through ONE shared element (unlocked on the first
// tap, see tts.ts), and every wait has a watchdog: a rejected play(), a stalled load or a missing `ended`
// always resolves, so the Listen button always goes back to idle.

export type ClipResult = 'ended' | 'blocked' | 'failed' | 'stopped';

/** The parts of HTMLAudioElement we use (a fake in unit tests). */
export interface MediaLike {
  src: string;
  currentTime: number;
  readonly duration: number;
  readonly ended: boolean;
  readonly paused: boolean;
  playbackRate: number;
  defaultPlaybackRate: number;
  play(): Promise<void>;
  pause(): void;
  load?(): void;
  addEventListener(type: string, fn: () => void): void;
  removeEventListener(type: string, fn: () => void): void;
}

export interface ClipOpts {
  rate?: number;
  /** Cut the last 0.35 s (an interrupted line, so the next speaker cuts in). */
  clipEnd?: boolean;
  onStart?: () => void;
  /** Max wait for play() to start (load + decode). */
  startTimeoutMs?: number;
  /** Extra time after the expected end before giving up on `ended`. */
  graceMs?: number;
}

/** How long to wait for the rest of a clip: remaining duration at this rate + grace. */
export function remainingMs(duration: number, currentTime: number, rate = 1, graceMs = 3000): number {
  if (!Number.isFinite(duration) || duration <= 0) return 30000 + graceMs; // unknown length (stream): generous
  return Math.max(0, (duration - (currentTime || 0)) / (rate || 1)) * 1000 + graceMs;
}

/**
 * Play `url` on `a` and resolve when it ends ('ended'), the browser refuses ('blocked'), it errors / stalls /
 * never ends ('failed'), or it is paused or `stop()` is called ('stopped'). Always resolves.
 */
export function playClip(a: MediaLike, url: string, opts: ClipOpts = {}): { done: Promise<ClipResult>; stop: () => void } {
  const rate = opts.rate && opts.rate > 0 ? opts.rate : 1;
  const grace = opts.graceMs ?? 3000;
  let finish: (r: ClipResult) => void = () => {};
  let settled = false;
  let started = false;
  let live = false; // our own 'play' event seen (ignore a stale 'pause' queued by the previous clip)
  let timer: ReturnType<typeof setTimeout> | undefined;
  const handlers: [string, () => void][] = [];
  try { a.pause(); } catch { /* ignore */ }
  const on = (t: string, fn: () => void) => { handlers.push([t, fn]); a.addEventListener(t, fn); };
  const arm = (ms: number) => { if (timer) clearTimeout(timer); timer = setTimeout(() => { try { a.pause(); } catch { /* ignore */ } finish('failed'); }, ms); };
  const done = new Promise<ClipResult>((resolve) => {
    finish = (r) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      handlers.forEach(([t, fn]) => a.removeEventListener(t, fn));
      resolve(r);
    };
  });
  const setRate = () => { try { a.defaultPlaybackRate = rate; a.playbackRate = rate; } catch { /* ignore */ } };
  const rearm = () => { if (started) arm(remainingMs(a.duration, a.currentTime, rate, grace)); };
  on('ended', () => finish('ended'));
  on('error', () => finish('failed'));
  on('loadedmetadata', () => { setRate(); rearm(); });
  on('playing', () => { setRate(); rearm(); });
  on('play', () => { live = true; });
  on('pause', () => {
    if (settled || !live) return;
    const nearEnd = Number.isFinite(a.duration) && a.duration > 0 && a.currentTime >= a.duration - (opts.clipEnd ? 0.5 : 0.15);
    if (a.ended || nearEnd) setTimeout(() => finish('ended'), 250); // 'ended' normally follows at once
    else finish('stopped');
  });
  if (opts.clipEnd) on('timeupdate', () => { if (a.duration && a.currentTime >= a.duration - 0.35) { a.pause(); finish('ended'); } });

  a.src = url;
  setRate();
  arm(opts.startTimeoutMs ?? 15000); // load + start
  let p: Promise<void> | undefined;
  try { p = a.play(); } catch (e) { finish((e as Error)?.name === 'NotAllowedError' ? 'blocked' : 'failed'); }
  Promise.resolve(p).then(() => {
    if (settled) return;
    started = true;
    opts.onStart?.();
    rearm();
  }, (e: unknown) => finish((e as Error)?.name === 'NotAllowedError' ? 'blocked' : (e as Error)?.name === 'AbortError' ? 'stopped' : 'failed'));

  return { done, stop: () => { try { a.pause(); } catch { /* ignore */ } finish('stopped'); } };
}

/** Resolve `p`, or `fallback` after `ms` (never hang on a promise that never settles). */
export function withTimeout<T>(p: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise<T>((resolve) => {
    const t = setTimeout(() => resolve(fallback), ms);
    p.then((v) => { clearTimeout(t); resolve(v); }, () => { clearTimeout(t); resolve(fallback); });
  });
}

export type ItemResult = 'natural' | 'browser' | 'blocked' | 'none';

/**
 * Speak items in order. `playOne` speaks one item (natural voice, browser voice for that item if the clip
 * fails). Once an item had to use the browser voice, the REST goes to `speakRest` in one go (one
 * speechSynthesis queue: no per-sentence waits that iOS can drop). If the browser refuses to play
 * ('blocked'), stop and report where, so the UI can show "Tap to continue" (a tap unlocks audio again).
 * `cancelled()` is checked between items. Always resolves.
 */
export async function playSequence<T>(items: T[], deps: {
  playOne: (item: T, i: number) => Promise<ItemResult>;
  speakRest?: (items: T[], from: number) => Promise<void>;
  cancelled: () => boolean;
  onItem?: (i: number) => void;
  prefetch?: (item: T) => void;
}): Promise<{ status: 'done' | 'cancelled' | 'blocked' | 'none'; at: number }> {
  for (let i = 0; i < items.length; i++) {
    if (deps.cancelled()) return { status: 'cancelled', at: i };
    deps.onItem?.(i);
    for (const n of items.slice(i + 1, i + 3)) deps.prefetch?.(n);
    const r = await deps.playOne(items[i], i);
    if (deps.cancelled()) return { status: 'cancelled', at: i };
    if (r === 'blocked') return { status: 'blocked', at: i };
    if (r === 'none') return { status: 'none', at: i };
    if (r === 'browser' && deps.speakRest && i + 1 < items.length) {
      await deps.speakRest(items, i + 1);
      return { status: deps.cancelled() ? 'cancelled' : 'done', at: items.length };
    }
  }
  return { status: 'done', at: items.length };
}

/** Rough speaking time for a text at `rate` (for speechSynthesis watchdogs). */
export function speechWatchdogMs(text: string, rate = 1): number {
  const words = text.split(/\s+/).filter(Boolean).length;
  return Math.max(4000, (words / (2.6 * (rate || 1))) * 1000 * 2 + 3000);
}

/** A short silent WAV as a data: URI (used to unlock the shared <audio> element inside a tap). */
export function silentWavDataUri(ms = 50, sampleRate = 8000): string {
  const n = Math.max(1, Math.round((sampleRate * ms) / 1000));
  const buf = new Uint8Array(44 + n);
  const dv = new DataView(buf.buffer);
  const str = (o: number, s: string) => { for (let i = 0; i < s.length; i++) buf[o + i] = s.charCodeAt(i); };
  str(0, 'RIFF'); dv.setUint32(4, 36 + n, true); str(8, 'WAVE'); str(12, 'fmt ');
  dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
  dv.setUint32(24, sampleRate, true); dv.setUint32(28, sampleRate, true); dv.setUint16(32, 1, true); dv.setUint16(34, 8, true);
  str(36, 'data'); dv.setUint32(40, n, true);
  buf.fill(128, 44); // 8-bit PCM silence
  let s = '';
  buf.forEach((b) => { s += String.fromCharCode(b); });
  return `data:audio/wav;base64,${btoa(s)}`;
}
