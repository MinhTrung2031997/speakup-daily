// Unit checks for IELTS Listening (module 4) + the complete 4-skill rotation / adaptive plan. Run:
//   npx esbuild scripts/test-listening.ts '--define:import.meta.env={"VITE_SUPABASE_URL":"http://x","VITE_SUPABASE_ANON_KEY":"x"}' --bundle --platform=node --outfile=/tmp/t-listening.mjs --format=esm && node /tmp/t-listening.mjs
const mem = new Map<string, string>();
(globalThis as unknown as { localStorage: Storage }).localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) } as unknown as Storage;
(globalThis as unknown as { window: unknown }).window = globalThis;
import { checkListeningAnswer, estimateListeningBand, IELTS_LISTENING_SETS, ieltsListeningTrapPrompt } from '../src/lib/ieltsListening';
import {
  accentsOf, gradeListening, ieltsListeningDoneOn, lineMarks, lineSegments, listeningPlanSlot, listeningSetById, listeningSetsFor, listeningTrend,
  overLimitL, pickListeningSet, quoteRange, speakersOf,
} from '../src/lib/ieltsListeningKit';
import { ieltsPlanItems, laggingSkill, weakestSkill } from '../src/lib/ieltsPlan';
import { overallBand, skillBands } from '../src/lib/ielts';
import { ieltsListeningExplain } from '../src/lib/ai';
import { buildPlan, refreshPlan } from '../src/lib/plan';
import { defaultState } from '../src/lib/store';
import type { AppState, IeltsListeningSession } from '../src/lib/types';

let fails = 0;
const ok = (name: string, cond: boolean, extra = '') => { console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${extra ? ` (${extra})` : ''}`); if (!cond) fails++; };
const cfg = { model: 'x', fastMode: true, demo: true };
const allQ = IELTS_LISTENING_SETS.flatMap((s) => s.questions.map((q) => ({ s, q })));

// ---- EL's bank ----
ok('8 sets, 2 per section', IELTS_LISTENING_SETS.length === 8 && [1, 2, 3, 4].every((n) => listeningSetsFor(n as 1).length === 2) && listeningSetsFor('all').length === 8);
ok('48 questions, 6 per set, unique ids', allQ.length === 48 && IELTS_LISTENING_SETS.every((s) => s.questions.length === 6 && new Set(s.questions.map((q) => q.id)).size === 6));
ok('unique set ids (<= 60 chars), unique line ids per set', new Set(IELTS_LISTENING_SETS.map((s) => s.id)).size === 8 && IELTS_LISTENING_SETS.every((s) => s.id.length <= 60 && new Set(s.transcript.map((l) => l.id)).size === s.transcript.length));
ok('every line has a US/UK/AU accent and fits the TTS limit (600 chars)', IELTS_LISTENING_SETS.every((s) => s.transcript.every((l) => ['US', 'UK', 'AU'].includes(l.accent) && l.text.length <= 600 && l.speaker)));
ok('question types: gap, mcq (3 options), matching (with options)', allQ.every(({ q }) => q.type === 'gap' ? !!q.wordLimit : q.type === 'mcq' ? q.options?.length === 3 && q.options.includes(q.answer) : (q.options || []).includes(q.answer)));
ok('bank covers all 3 types', ['gap', 'mcq', 'matching'].every((t) => allQ.some(({ q }) => q.type === t)), ['gap', 'mcq', 'matching'].map((t) => allQ.filter(({ q }) => q.type === t).length).join('/'));
let aOk = 0, dOk = 0, dAll = 0;
for (const { s, q } of allQ) {
  const al = s.transcript.find((l) => l.id === q.answerLineId);
  if (al && al.text.includes(q.answerQuote) && q.answerQuote.length > 1) aOk++; else ok(`answer quote ${s.id}/${q.id}`, false, q.answerQuote);
  if (q.distractorLineId || q.distractorQuote) {
    dAll++;
    const dl = s.transcript.find((l) => l.id === q.distractorLineId);
    if (dl && q.distractorQuote && dl.text.includes(q.distractorQuote) && !!q.distractorNote) dOk++; else ok(`distractor quote ${s.id}/${q.id}`, false, q.distractorQuote);
  }
}
ok('all 48 answer quotes are exact substrings of their line', aOk === 48, `${aOk}/48`);
ok('all 18 distractor quotes are exact substrings of their line (with a note)', dOk === 18 && dAll === 18, `${dOk}/${dAll}`);
ok('every answer passes its own checker', allQ.every(({ q }) => checkListeningAnswer(q, q.answer) && (q.acceptedAnswers || []).every((a) => checkListeningAnswer(q, a))));
ok('every question has an explanation', allQ.every(({ q }) => q.explanation.length > 5));

// ---- checkListeningAnswer ----
const hs = listeningSetById('s1-homestay')!;
const q1 = hs.questions[0], q2 = hs.questions[1], q4 = hs.questions[3], mcq = hs.questions[2];
ok('gap number: 15 / 15th / fifteenth accepted, distractor 14 rejected', checkListeningAnswer(q1, '15') && checkListeningAnswer(q1, '15th') && checkListeningAnswer(q1, 'Fifteenth') && !checkListeningAnswer(q1, '14'));
ok('price: $38 and "38 dollars" accepted, 45 rejected', checkListeningAnswer(q2, '$38') && checkListeningAnswer(q2, '38 dollars') && !checkListeningAnswer(q2, '45'));
ok('time: 10, 10:00, "10:00 a.m." accepted; 2:00 rejected', checkListeningAnswer(q4, '10') && checkListeningAnswer(q4, '10:00') && checkListeningAnswer(q4, '10:00 a.m.') && !checkListeningAnswer(q4, '2:00'));
ok('MCQ: case-insensitive, wrong option rejected, blank rejected', checkListeningAnswer(mcq, 'shared SHUTTLE bus') && !checkListeningAnswer(mcq, 'Local taxi') && !checkListeningAnswer(mcq, '  '));

// ---- word limit ----
ok('word-limit warning: 2 words for ONE NUMBER; A TIME has no count limit', overLimitL(q1, '15 th') && !overLimitL(q1, '15') && !overLimitL(mcq, 'Shared shuttle bus') && (() => { const t = allQ.find(({ q }) => q.wordLimit === 'A TIME')?.q; return !t || !overLimitL(t, '10:30 a.m.'); })());
const two = allQ.find(({ q }) => q.wordLimit === 'TWO WORDS')?.q;
ok('TWO WORDS allows 2, warns on 3', !two || (!overLimitL(two, 'a b') && overLimitL(two, 'a b c')));

// ---- estimateListeningBand ----
const bands = [6, 5, 4, 3, 2, 1, 0].map((c) => estimateListeningBand(c, 6));
ok('6/6=8.5 5/6=7.5 4/6=6.5 3/6=5.5 2/6=5.0 1/6=4.5 0/6=4.5', bands.join() === '8.5,7.5,6.5,5.5,5,4.5,4.5', bands.join());
ok('0.5 steps; total 0 -> 5.0; 40/40 -> 8.5, 30/40 -> 7.0, 32/40 -> 7.5', bands.every((b) => Number.isInteger(b * 2)) && estimateListeningBand(0, 0) === 5 && estimateListeningBand(40, 40) === 8.5 && estimateListeningBand(30, 40) === 7 && estimateListeningBand(32, 40) === 7.5, `${estimateListeningBand(30, 40)}`);

// ---- gradeListening ----
const right = Object.fromEntries(hs.questions.map((q) => [q.id, q.answer]));
const g6 = gradeListening(hs, right);
ok('grade: all right -> 6/6 8.5, byType totals 6', g6.correct === 6 && g6.band === 8.5 && Object.values(g6.byType).reduce((a, x) => a + x!.total, 0) === 6);
const g4 = gradeListening(hs, { ...right, [q1.id]: '14', [q2.id]: '45' });
ok('grade: falling for 2 traps -> 4/6 6.5, gap 2 wrong', g4.correct === 4 && g4.band === 6.5 && g4.answers.filter((a) => !a.correct).every((a) => a.type === 'gap'));
ok('grade: blank -> 0/6 4.5', gradeListening(hs, {}).correct === 0 && gradeListening(hs, {}).band === 4.5);
ok('accents + speakers', accentsOf(hs).join() === 'UK,US' && speakersOf(hs).map((x) => `${x.name}:${x.accent}`).join() === 'Host:UK,Guest:US');

// ---- transcript highlights ----
const marks = lineMarks(hs);
ok('lineMarks: every answer + distractor quote mapped', [...marks.values()].flat().filter((m) => m.kind === 'answer').length === 6 && [...marks.values()].flat().filter((m) => m.kind === 'trap').length === hs.questions.filter((q) => q.distractorQuote).length);
const h5 = hs.transcript.find((l) => l.id === 'h5')!;
const segs = lineSegments(h5.text, marks.get('h5')!);
ok('h5: answer (38) and trap (45) on the same line, segments rebuild the text', segs.map((x) => x.text).join('') === h5.text && segs.some((x) => x.answer.includes(q2.id) && x.text.includes('38')) && segs.some((x) => x.trap.includes(q2.id) && x.text.includes('45')));
ok('every set: all 6 answers + all traps mapped', IELTS_LISTENING_SETS.every((s) => { const m = [...lineMarks(s).values()].flat(); return m.filter((x) => x.kind === 'answer').length === 6 && m.filter((x) => x.kind === 'trap').length === s.questions.filter((q) => q.distractorQuote).length; }));
ok('quoteRange case-insensitive fallback', JSON.stringify(quoteRange('Hello World', 'world')) === '[6,11]' && quoteRange('abc', 'zz') === null);

// ---- AppState helpers ----
const base = (): AppState => ({ ...defaultState(), settings: { ...defaultState().settings, onboarded: true } });
let n = 0;
const lsess = (setId: string, date: string, band: number, correct = 4): IeltsListeningSession => ({ id: `00000000-0000-4000-8000-0000000004${String(++n).padStart(2, '0')}`, date, section: listeningSetById(setId)!.section, setId, setTitle: listeningSetById(setId)!.title, mode: 'exam', durationSec: 300, correct, total: 6, band, answers: [], createdAt: 1000 + n });
const ev = (b: number) => ({ overall: b, criteria: {} }) as never;
/** State with the given skill bands (null = not scored). */
const withBands = (sp: number | null, wr: number | null, rd: number | null, ls: number | null): AppState => ({
  ...base(),
  ieltsSpeaking: sp == null ? [] : [{ id: 's', date: '2026-11-30', eval: ev(sp), createdAt: 1 } as never],
  ieltsWriting: wr == null ? [] : [{ id: 'w', date: '2026-11-30', eval: ev(wr), createdAt: 1 } as never],
  ieltsReading: rd == null ? [] : [{ id: 'r', date: '2026-11-30', band: rd, answers: [], createdAt: 1 } as never],
  ieltsListening: ls == null ? [] : [lsess('s1-badminton', '2026-11-30', ls)],
});

// ---- tracker: 4 skills ----
const four = withBands(6.5, 6, 7, 5.5);
ok('tracker: latest Listening band', skillBands(four).listening === 5.5 && skillBands({ ...four, ieltsListening: [lsess('s2-market', '2026-11-20', 7), lsess('s3-cycling', '2026-11-29', 6)] }).listening === 6);
ok('4-skill overall: 6.5+6+7+5.5 = 6.25 -> 6.5', overallBand(Object.values(skillBands(four))) === 6.5);
ok('4-skill overall: 6+6+6+6.5 = 6.125 -> 6.0; 6.5+6.5+7+7 = 6.75 -> 7.0; 5.5+6+6+6 = 5.875 -> 6.0', overallBand([6, 6, 6, 6.5]) === 6 && overallBand([6.5, 6.5, 7, 7]) === 7 && overallBand([5.5, 6, 6, 6]) === 6);
ok('4-skill overall: 7+7+6.5+6.5 = 6.75 -> 7; 6+6.5+6.5+6.5 = 6.375 -> 6.5; 5+5.5+5.5+5.5 = 5.375 -> 5.5', overallBand([7, 7, 6.5, 6.5]) === 7 && overallBand([6, 6.5, 6.5, 6.5]) === 6.5 && overallBand([5, 5.5, 5.5, 5.5]) === 5.5);
ok('listening trend oldest first', listeningTrend({ ...base(), ieltsListening: [lsess('s2-market', '2026-11-20', 6), lsess('s3-cycling', '2026-11-29', 7)] }).map((x) => x.band).join() === '6,7');

// ---- random unpractised ----
const done1 = { ...base(), ieltsListening: [lsess('s4-honeybees', '2026-11-20', 6)] };
ok('random picks the unpractised Section 4 set', pickListeningSet(done1, 4).id === 's4-roman-concrete');
ok('random stays in the section; All picks any', [0, 0.5, 0.99].every((r) => pickListeningSet(base(), 2, () => r).section === 2) && !!pickListeningSet(base(), 'all'));

// ---- Today's plan: full rotation ----
const MON = '2026-11-30', TUE = '2026-12-01', WED = '2026-12-02', THU = '2026-12-03', FRI = '2026-12-04', SAT = '2026-12-05', SUN = '2026-12-06';
const kinds = (s: AppState, d: string) => buildPlan(s, d).items.filter((i) => i.kind.startsWith('ielts')).map((i) => i.kind).join();
ok('rotation (no scores): Mon S, Tue L, Wed R, Thu S, Fri W, Sat S, Sun L (least practised)', [MON, TUE, WED, THU, FRI, SAT, SUN].map((d) => kinds(base(), d)).join(' ') === 'ielts ielts-listening ielts-reading ielts ielts-writing ielts ielts-listening', [MON, TUE, WED, THU, FRI, SAT, SUN].map((d) => kinds(base(), d)).join(' '));
ok('exactly one IELTS item per day', [MON, TUE, WED, THU, FRI, SAT, SUN].every((d) => buildPlan(base(), d).items.filter((i) => i.kind.startsWith('ielts')).length === 1));
ok('slot only on Tuesday', !!listeningPlanSlot(TUE) && !listeningPlanSlot(MON) && !listeningPlanSlot(WED) && !listeningPlanSlot(SUN));
const pTue = buildPlan(base(), TUE);
const li = pTue.items.find((i) => i.kind === 'ielts-listening');
ok('Tuesday plan has the Listening item', !!li && li.link === '/ielts/listening' && !li.done && /IELTS listening/.test(pTue.leftText), pTue.leftText);
const tick = refreshPlan({ ...base(), ieltsListening: [lsess('s2-botanical', TUE, 6)] }, pTue, TUE);
ok('Tuesday Listening ticks when a Listening session is saved that day', !!tick.items.find((i) => i.kind === 'ielts-listening')?.done && !/IELTS listening/.test(tick.leftText));
ok('a Listening session on another day does not tick it', !refreshPlan({ ...base(), ieltsListening: [lsess('s2-botanical', MON, 6)] }, pTue, TUE).items.find((i) => i.kind === 'ielts-listening')?.done);
ok('a Reading session does not tick the Listening item', !refreshPlan({ ...base(), ieltsReading: [{ id: 'r', date: TUE, band: 6, answers: [], createdAt: 1 } as never] }, pTue, TUE).items.find((i) => i.kind === 'ielts-listening')?.done);
ok('ieltsListeningDoneOn', ieltsListeningDoneOn({ ...base(), ieltsListening: [lsess('s2-botanical', TUE, 6)] }, TUE) && !ieltsListeningDoneOn(base(), TUE));
const light = { ...base(), entries: [{ id: '00000000-0000-4000-8000-000000000001', date: '2026-11-20', questionId: 'q', question: 'Q?', topicName: 'Food', answer: 'x', createdAt: 0 }] } as AppState;
ok('light day: no IELTS item (Tue, Sun)', !buildPlan(light, TUE).items.some((i) => i.kind.startsWith('ielts')) && !buildPlan(light, SUN).items.some((i) => i.kind.startsWith('ielts')));

// Sunday weakest skill
const sun1 = ieltsPlanItems(withBands(6.5, 6, null, null), SUN)[0];
ok('Sunday: weakest scored skill (Writing 6.0 < Speaking 6.5) with badge', sun1.kind === 'ielts-writing' && sun1.badge === 'Weakest skill this week: Writing 6.0', JSON.stringify(sun1));
const sun2 = ieltsPlanItems(four, SUN)[0];
ok('Sunday: Listening 5.5 is the weakest of 4', sun2.kind === 'ielts-listening' && /Listening 5\.5/.test(sun2.badge || ''));
ok('Sunday tie: Listening before Reading', ieltsPlanItems(withBands(7, 7, 6, 6), SUN)[0].kind === 'ielts-listening');
const sunPlan = buildPlan(withBands(6, 7, 7, null), SUN);
ok('Sunday plan item ticks when that skill is saved', !!refreshPlan({ ...withBands(6, 7, 7, null), ieltsSpeaking: [{ id: 's', date: SUN, eval: ev(6), createdAt: 1 } as never] }, sunPlan, SUN).items.find((i) => i.kind === 'ielts')?.done);
ok('weakestSkill null with no scores', weakestSkill(base()) === null);

// Saturday mini mock
ok('Saturday: Speaking mock by default; Writing mock when Writing < Speaking', ieltsPlanItems(base(), SAT)[0].link === '/ielts/speaking?mode=full' && ieltsPlanItems(withBands(7, 6, null, null), SAT)[0].kind === 'ielts-writing' && ieltsPlanItems(withBands(6, 7, null, null), SAT)[0].kind === 'ielts');

// Adaptive 0.5+ lag swap
ok('no lag until all 4 skills are scored', laggingSkill(withBands(7, 7, 7, null)) === null && laggingSkill(withBands(5, 7, 7, null)) === null);
const lag = laggingSkill(four);
ok('lag: Listening 5.5 is 0.5 below the next lowest (Writing 6.0)', !!lag && lag.skill === 'listening' && lag.band === 5.5 && lag.gap === 0.5, JSON.stringify(lag));
ok('no lag when the gap is < 0.5 or two skills share the lowest band', laggingSkill(withBands(6.5, 6, 7, 6)) === null && laggingSkill(withBands(6, 6.5, 6.5, 6.5)) !== null && laggingSkill(withBands(6, 6, 7, 7)) === null);
const thu = ieltsPlanItems(four, THU)[0];
ok('Thursday swaps Speaking -> lagging Listening with the boost badge', thu.kind === 'ielts-listening' && thu.link === '/ielts/listening' && thu.badge === 'Boost weakest skill: Listening 5.5', JSON.stringify(thu));
ok('Monday still Speaking (only one weekday slot swaps)', ieltsPlanItems(four, MON)[0].kind === 'ielts' && !ieltsPlanItems(four, MON)[0].badge);
ok('Thursday stays Speaking without a lag', ieltsPlanItems(withBands(6.5, 6.5, 6.5, 6.5), THU)[0].kind === 'ielts' && !ieltsPlanItems(withBands(6.5, 6.5, 6.5, 6.5), THU)[0].badge);
ok('lagging Reading -> Thursday Reading', ieltsPlanItems(withBands(7, 7, 6, 7), THU)[0].kind === 'ielts-reading');
const spLag = ieltsPlanItems(withBands(5.5, 6.5, 6.5, 6.5), THU)[0];
ok('lagging Speaking keeps Thursday Speaking but adds the badge', spLag.kind === 'ielts' && spLag.badge === 'Boost weakest skill: Speaking 5.5');
ok('swap stops once it catches up', ieltsPlanItems(withBands(6.5, 6, 7, 6), THU)[0].kind === 'ielts');
const pThu = buildPlan(four, THU);
ok('Thursday boost item in the built plan + ticks on a Listening save', pThu.items.some((i) => i.kind === 'ielts-listening' && i.badge) && !!refreshPlan({ ...four, ieltsListening: [...four.ieltsListening, lsess('s3-cycling', THU, 6)] }, pThu, THU).items.find((i) => i.kind === 'ielts-listening')?.done);

// ---- prompt + wrapper ----
const pr = ieltsListeningTrapPrompt({ title: 'T', answerLine: 'A', distractorLine: 'D', question: 'Q', userAnswer: '', correctAnswer: '15' });
ok('EL prompt: answers, distractor line, JSON shape', /Learner's answer: "\(blank\)"/.test(pr) && /Distractor line: "D"/.test(pr) && /"signalWord"/.test(pr));
ok('EL prompt omits the distractor line when there is none', !/Distractor line/.test(ieltsListeningTrapPrompt({ title: 'T', answerLine: 'A', question: 'Q', userAnswer: 'x', correctAnswer: 'y' })));
const w = await ieltsListeningExplain(cfg, { setId: 's1-homestay', questionId: q1.id, userAnswer: '14' });
ok('explain wrapper (demo): explanation + signal word + tip', /15/.test(w.explanation) && /14/.test(w.explanation) && w.signalWord === 'actually' && w.tip.length > 10, JSON.stringify(w));
const ai = (globalThis as unknown as { __aiTasks?: string[] }).__aiTasks;
ok('task name recorded as ielts-listening-explain', !ai || ai.includes('ielts-listening-explain'));
let threw = false; try { await ieltsListeningExplain(cfg, { setId: 'nope', questionId: 'x', userAnswer: '' }); } catch { threw = true; }
ok('unknown set throws', threw);

console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
process.exit(fails ? 1 : 0);
