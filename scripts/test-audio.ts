// Unit tests for the never-hang playback primitives (src/lib/audioSeq.ts), incl. a simulated iOS autoplay policy.
import { playClip, playSequence, remainingMs, silentWavDataUri, speechWatchdogMs, withTimeout, type MediaLike, type ItemResult } from '../src/lib/audioSeq';

let pass = 0, fail = 0;
const ok = (name: string, cond: boolean, extra = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${extra ? ` (${extra})` : ''}`); };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Mode = 'ok' | 'reject' | 'hang' | 'noend' | 'error';
// Simulated iOS Safari: play() is refused unless called during a tap or the element already played during one.
let inTap = false;
class FakeMedia implements MediaLike {
  src = ''; currentTime = 0; duration = NaN; ended = false; paused = true; playbackRate = 1; defaultPlaybackRate = 1;
  blessed = false; plays: string[] = [];
  private ls = new Map<string, Set<() => void>>();
  constructor(public mode: (src: string) => Mode = () => 'ok', public clipS = 0.05, public ios = false) {}
  addEventListener(t: string, fn: () => void) { if (!this.ls.has(t)) this.ls.set(t, new Set()); this.ls.get(t)!.add(fn); }
  removeEventListener(t: string, fn: () => void) { this.ls.get(t)?.delete(fn); }
  emit(t: string) { [...(this.ls.get(t) || [])].forEach((f) => f()); }
  listeners() { let n = 0; this.ls.forEach((s) => { n += s.size; }); return n; }
  pause() { if (!this.paused) { this.paused = true; setTimeout(() => this.emit('pause'), 0); } }
  play(): Promise<void> {
    if (this.ios && !inTap && !this.blessed) return Promise.reject(Object.assign(new Error('not allowed'), { name: 'NotAllowedError' }));
    if (this.ios && inTap) this.blessed = true;
    const m = this.mode(this.src);
    if (m === 'reject') return Promise.reject(Object.assign(new Error('not allowed'), { name: 'NotAllowedError' }));
    if (m === 'hang') return new Promise(() => {});
    if (m === 'error') { setTimeout(() => this.emit('error'), 5); return new Promise(() => {}); }
    const src = this.src; this.plays.push(src);
    this.paused = false; this.ended = false; this.currentTime = 0;
    setTimeout(() => { this.emit('play'); this.duration = this.clipS; this.emit('loadedmetadata'); this.emit('playing'); }, 1);
    if (m === 'ok') setTimeout(() => { if (this.src !== src || this.paused) return; this.currentTime = this.clipS; this.paused = true; this.ended = true; this.emit('pause'); this.emit('ended'); }, this.clipS * 1000 + 5);
    return Promise.resolve();
  }
}

// ---- playClip ----
{
  const a = new FakeMedia();
  let started = false;
  const r = await playClip(a, 'u1', { onStart: () => { started = true; }, rate: 1.25 }).done;
  ok('clip plays to the end', r === 'ended' && started && a.playbackRate === 1.25 && a.defaultPlaybackRate === 1.25);
  ok('listeners cleaned up', a.listeners() === 0, `${a.listeners()}`);
}
ok('play() rejected (NotAllowedError) -> blocked', (await playClip(new FakeMedia(() => 'reject'), 'u').done) === 'blocked');
{
  const t0 = Date.now();
  const r = await playClip(new FakeMedia(() => 'hang'), 'u', { startTimeoutMs: 120 }).done;
  ok('play() never settles -> failed after the start watchdog', r === 'failed' && Date.now() - t0 < 400, `${Date.now() - t0}ms`);
}
{
  const t0 = Date.now();
  const r = await playClip(new FakeMedia(() => 'noend', 0.05), 'u', { graceMs: 100 }).done;
  ok('no `ended` event -> failed after duration + grace', r === 'failed' && Date.now() - t0 >= 140 && Date.now() - t0 < 600, `${Date.now() - t0}ms`);
}
ok('media error -> failed', (await playClip(new FakeMedia(() => 'error'), 'u').done) === 'failed');
{
  const a = new FakeMedia(() => 'ok', 0.5);
  const c = playClip(a, 'u');
  await sleep(30);
  c.stop();
  ok('stop() -> stopped', (await c.done) === 'stopped' && a.paused);
}
{
  // previous clip still playing when the next starts: its queued 'pause' must not end the new clip
  const a = new FakeMedia(() => 'ok', 0.08);
  a.paused = false;
  const r = await playClip(a, 'u2').done;
  ok('stale pause from the previous clip is ignored', r === 'ended');
}
{
  const a = new FakeMedia(() => 'noend', 1);
  const t0 = Date.now();
  const r = await playClip(a, 'u', { clipEnd: true }).done.then((x) => x);
  void t0; ok('clipEnd clip watchdog still resolves', r === 'failed' || r === 'ended');
}

// ---- simulated iOS: root cause + fix ----
{
  const texts = ['One.', 'Two.', 'Three.'];
  // OLD: a new element per sentence, created after the await (outside the tap)
  const old: ItemResult[] = [];
  inTap = true; const first = new FakeMedia(() => 'ok', 0.03, true); const p0 = playClip(first, 's0').done; inTap = false;
  old.push((await p0) === 'ended' ? 'natural' : 'blocked');
  for (const t of texts.slice(1)) { const r = await playClip(new FakeMedia(() => 'ok', 0.03, true), t).done; old.push(r === 'ended' ? 'natural' : 'blocked'); }
  ok('iOS sim, OLD new-Audio-per-sentence: sentence 2 is refused', old.join() === 'natural,blocked,blocked', old.join());
  // NEW: one shared element, unlocked by a silent play inside the tap; then every sentence after awaits
  const shared = new FakeMedia(() => 'ok', 0.03, true);
  inTap = true; void shared.play(); inTap = false; // unlockAudio() in the tap
  await sleep(50);
  const res = await playSequence(texts, {
    cancelled: () => false,
    playOne: async (t) => { await sleep(10); const r = await playClip(shared, t).done; return r === 'ended' ? 'natural' : r === 'blocked' ? 'blocked' : 'none'; },
  });
  ok('iOS sim, NEW shared unlocked element: all 3 sentences play', res.status === 'done' && shared.plays.slice(-3).join() === texts.join(), shared.plays.join('|'));
  // Not unlocked at all -> blocked at 0 (UI shows "Tap to continue"), then a tap resumes from there
  const cold = new FakeMedia(() => 'ok', 0.03, true);
  const r1 = await playSequence(texts, { cancelled: () => false, playOne: async (t) => { const r = await playClip(cold, t).done; return r === 'ended' ? 'natural' : r === 'blocked' ? 'blocked' : 'none'; } });
  ok('iOS sim, never tapped: blocked at sentence 1, never hangs', r1.status === 'blocked' && r1.at === 0);
  inTap = true; void cold.play(); inTap = false; await sleep(50);
  const r2 = await playSequence(texts.slice(r1.at), { cancelled: () => false, playOne: async (t) => { const r = await playClip(cold, t).done; return r === 'ended' ? 'natural' : 'blocked'; } });
  ok('"Tap to continue" resumes and finishes', r2.status === 'done');
}

// ---- playSequence ----
{
  const seen: number[] = []; const pre: string[] = [];
  const r = await playSequence(['a', 'b', 'c'], { cancelled: () => false, onItem: (i) => seen.push(i), prefetch: (x) => pre.push(x), playOne: async () => 'natural' });
  ok('sequence: every item, prefetching the next ones', r.status === 'done' && seen.join() === '0,1,2' && pre.includes('b') && pre.includes('c'));
}
{
  let rest = -1;
  const r = await playSequence(['a', 'b', 'c', 'd'], { cancelled: () => false, playOne: async (_x, i) => (i === 1 ? 'browser' : 'natural'), speakRest: async (_it, from) => { rest = from; } });
  ok('a clip failed -> the rest goes to the browser voice in one queue', r.status === 'done' && rest === 2);
}
{
  let restCalled = false;
  const r = await playSequence(['a', 'b', 'c'], { cancelled: () => false, playOne: async (_x, i) => (i === 1 ? 'blocked' : 'natural'), speakRest: async () => { restCalled = true; } });
  ok('blocked -> reports where (for "Tap to continue")', r.status === 'blocked' && r.at === 1 && !restCalled);
}
{
  let stop = false;
  const r = await playSequence(['a', 'b', 'c'], { cancelled: () => stop, playOne: async (_x, i) => { if (i === 1) stop = true; return 'natural'; } });
  ok('stop mid-way -> cancelled', r.status === 'cancelled' && r.at === 1);
}
ok('none -> ends cleanly', (await playSequence(['a', 'b'], { cancelled: () => false, playOne: async () => 'none' })).status === 'none');

// ---- helpers ----
ok('withTimeout: never-settling promise -> fallback', (await withTimeout(new Promise<string>(() => {}), 50, 'timeout')) === 'timeout');
ok('withTimeout: value passes through', (await withTimeout(Promise.resolve('v'), 50, 'x')) === 'v');
ok('withTimeout: rejection -> fallback', (await withTimeout(Promise.reject(new Error('x')), 50, 'fb')) === 'fb');
ok('remainingMs = remaining / rate + grace', remainingMs(10, 4, 2, 3000) === 6000);
ok('remainingMs unknown duration is bounded', remainingMs(NaN, 0) === 33000);
ok('speechWatchdogMs >= 4 s and grows with text', speechWatchdogMs('hi') === 4000 && speechWatchdogMs('word '.repeat(60)) > 40000);
{
  const d = silentWavDataUri();
  const raw = Buffer.from(d.split(',')[1], 'base64');
  ok('silent WAV data URI is a valid RIFF/WAVE', d.startsWith('data:audio/wav;base64,') && raw.toString('ascii', 0, 4) === 'RIFF' && raw.toString('ascii', 8, 12) === 'WAVE' && raw.length === 44 + 400);
}

console.log(fail ? `\n${fail} FAILED (${pass} passed)` : `\nALL ${pass} PASSED`);
process.exit(fail ? 1 : 0);
