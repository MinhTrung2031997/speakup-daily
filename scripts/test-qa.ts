// Unit tests for Q+A Listen (src/lib/qaSequence.ts) and its loop with Repeat (src/lib/repeatLoop.ts).
import { buildQASteps, playSteps, QA_PAUSE_MS, type QAStep } from '../src/lib/qaSequence';
import { runLoop } from '../src/lib/repeatLoop';
import { examinerVoice } from '../src/lib/qaVoice';

let pass = 0, fail = 0;
const ok = (name: string, cond: boolean, extra = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${extra ? ` (${extra})` : ''}`); };
const label = (s: QAStep) => (s.part === 'answer' ? `A${s.sentence + 1}` : s.part === 'pause' ? 'pause' : 'Q');

const Q = 'Do you prefer voice chat or text chat?';
const A = ['I prefer voice chat.', 'It feels more natural.', 'So I use it every day.'];

ok('Q+A steps: question, pause, then answer sentences', buildQASteps(Q, A, true).map(label).join() === 'Q,pause,A1,A2,A3');
ok('toggle off: answer only', buildQASteps(Q, A, false).map(label).join() === 'A1,A2,A3');
ok('no question: answer only', buildQASteps(undefined, A, true).map(label).join() === 'A1,A2,A3' && buildQASteps('  ', A, true).length === 3);
ok('pause is ~1 s', QA_PAUSE_MS === 1000);
ok('examiner voice differs from the answer voice, same accent', examinerVoice('US') !== 'Puck' && examinerVoice('UK') !== 'Aoede');

function recorder(results: Record<string, 'done' | 'stopped' | 'blocked'> = {}) {
  const log: string[] = [];
  return {
    log,
    deps: {
      speak: async (t: string, s: QAStep) => { log.push(label(s)); return results[label(s)] || 'done'; },
      pause: async (ms: number) => { log.push(`pause${ms}`); },
      cancelled: () => false,
    },
  };
}
{
  const r = recorder();
  const res = await playSteps(buildQASteps(Q, A, true), 0, r.deps);
  ok('plays Q, 1 s pause, A1..A3 in order', res.status === 'done' && r.log.join() === 'Q,pause1000,A1,A2,A3', r.log.join());
}
{
  const r = recorder({ A2: 'blocked' });
  const steps = buildQASteps(Q, A, true);
  const res = await playSteps(steps, 0, r.deps);
  ok('blocked mid-answer reports that step', res.status === 'blocked' && res.at === 3, `${res.status} @${res.at}`);
  const r2 = recorder();
  await playSteps(steps, res.at, r2.deps);
  ok('"Tap to continue" resumes from the refused step', r2.log.join() === 'A2,A3', r2.log.join());
}
{
  const r = recorder({ Q: 'blocked' });
  const res = await playSteps(buildQASteps(Q, A, true), 0, r.deps);
  ok('blocked on the question: nothing else plays', res.status === 'blocked' && res.at === 0 && r.log.join() === 'Q');
}
{
  let stop = false;
  const log: string[] = [];
  const res = await playSteps(buildQASteps(Q, A, true), 0, {
    speak: async (_t, s) => { log.push(label(s)); return 'done'; },
    pause: async () => { log.push('pause'); stop = true; },
    cancelled: () => stop,
  });
  ok('Stop during the Q→A pause: the answer does not start', res.status === 'stopped' && log.join() === 'Q,pause', log.join());
}
{
  // Repeat loops the whole pair: Q, pause, A…, 2 s gap, Q again
  const log: string[] = [];
  let passes = 0;
  const steps = buildQASteps(Q, A, true);
  const r = await runLoop({
    playOnce: (from) => playSteps(steps, from, { speak: async (_t, s) => { log.push(label(s)); return 'done'; }, pause: async () => { log.push('pause'); }, cancelled: () => false }),
    repeatOn: () => passes < 2,
    cancelled: () => false,
    wait: async (ms) => { log.push(`gap${ms}`); },
    onLoop: () => { passes++; },
  });
  ok('Repeat: the pair loops (Q pause A | gap | Q pause A …)', r.loops === 3 && log.join() === 'Q,pause,A1,A2,A3,gap2000,Q,pause,A1,A2,A3,gap2000,Q,pause,A1,A2,A3', log.join());
}
{
  // blocked on loop 2's question -> resume from the question
  let n = 0;
  const steps = buildQASteps(Q, A, true);
  const r = await runLoop({
    playOnce: (from) => playSteps(steps, from, { speak: async (_t, s) => (label(s) === 'Q' && ++n === 2 ? 'blocked' : 'done'), pause: async () => {}, cancelled: () => false }),
    repeatOn: () => true, cancelled: () => false, wait: async () => {},
  });
  ok('blocked at the start of a loop: resume from the question', r.status === 'blocked' && r.at === 0 && r.loops === 1);
}

console.log(fail ? `\n${fail} FAILED (${pass} passed)` : `\nALL ${pass} PASSED`);
process.exit(fail ? 1 : 0);
