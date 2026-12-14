// Unit tests for "Repeat until I stop" (src/lib/repeatLoop.ts).
import { cancellableWait, LOOP_GAP_MS, runLoop, type OnceResult } from '../src/lib/repeatLoop';

let pass = 0, fail = 0;
const ok = (name: string, cond: boolean, extra = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${extra ? ` (${extra})` : ''}`); };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// plays `results` in order (default 'done'); records the `from` of each play
function player(results: { status: OnceResult; at: number }[] = []) {
  const froms: number[] = [];
  return { froms, playOnce: async (from: number) => { froms.push(from); return results.shift() || { status: 'done' as const, at: 3 }; } };
}
const noWait = async () => {};

{
  const p = player();
  const r = await runLoop({ ...p, repeatOn: () => false, cancelled: () => false, wait: noWait });
  ok('Repeat off: plays once and finishes', r.status === 'done' && p.froms.length === 1);
}
{
  const p = player(); let n = 0;
  const r = await runLoop({ ...p, repeatOn: () => n < 3, cancelled: () => false, wait: noWait, onLoop: () => { n++; } });
  ok('Repeat on: plays again and again until turned off', r.status === 'done' && p.froms.length === 4, `${p.froms.length} plays`);
  ok('each loop restarts from the first sentence', p.froms.every((f) => f === 0));
}
{
  const gaps: number[] = [];
  const p = player(); let plays = 0;
  await runLoop({ ...p, repeatOn: () => ++plays < 3, cancelled: () => false, wait: async (ms) => { gaps.push(ms); } });
  ok('gap between loops is 2 s', gaps.length === 2 && gaps.every((g) => g === LOOP_GAP_MS) && LOOP_GAP_MS === 2000, gaps.join());
}
{
  const p = player([{ status: 'blocked', at: 2 }]);
  const r = await runLoop({ ...p, repeatOn: () => true, cancelled: () => false, wait: noWait });
  ok('blocked -> "Tap to continue" from that sentence, no loop', r.status === 'blocked' && r.at === 2 && p.froms.length === 1);
  const p2 = player();
  await runLoop({ ...p2, repeatOn: () => false, cancelled: () => false, wait: noWait }, 2);
  ok('resume starts from the refused sentence', p2.froms[0] === 2);
}
{
  const p = player([{ status: 'stopped', at: 1 }]);
  const r = await runLoop({ ...p, repeatOn: () => true, cancelled: () => false, wait: noWait });
  ok('Stop during playback ends the loop', r.status === 'stopped' && p.froms.length === 1);
}
{
  // Stop during the gap: the cancellable wait resolves early and the loop ends without another play
  const p = player();
  const g = cancellableWait();
  let stopped = false;
  const t0 = Date.now();
  const run = runLoop({ ...p, repeatOn: () => true, cancelled: () => stopped, wait: g.wait });
  await sleep(20);
  stopped = true; g.cancel();
  const r = await run;
  ok('Stop during the gap cancels immediately', r.status === 'stopped' && p.froms.length === 1 && Date.now() - t0 < 400, `${Date.now() - t0}ms`);
}
{
  // leaving the page / hiding it = cancelled
  const p = player(); let left = false;
  const r = await runLoop({ ...p, repeatOn: () => true, cancelled: () => left, wait: async () => { left = true; } });
  ok('leaving / hiding the page stops the loop', r.status === 'stopped' && p.froms.length === 1);
}
{
  const g = cancellableWait();
  const t0 = Date.now();
  await g.wait(60);
  ok('cancellable wait waits the full gap when not cancelled', Date.now() - t0 >= 55);
}

console.log(fail ? `\n${fail} FAILED (${pass} passed)` : `\nALL ${pass} PASSED`);
process.exit(fail ? 1 : 0);
