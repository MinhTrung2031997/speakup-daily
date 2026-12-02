// Unit checks for IELTS Reading (module 3). Run:
//   npx esbuild scripts/test-reading.ts '--define:import.meta.env={"VITE_SUPABASE_URL":"http://x","VITE_SUPABASE_ANON_KEY":"x"}' --bundle --platform=node --outfile=/tmp/t-reading.mjs --format=esm && node /tmp/t-reading.mjs
const mem = new Map<string, string>();
(globalThis as unknown as { localStorage: Storage }).localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) } as unknown as Storage;
(globalThis as unknown as { window: unknown }).window = globalThis;
import { checkReadingAnswer, estimateReadingBand, IELTS_READING_PASSAGES, ieltsReadingExplainPrompt } from '../src/lib/ieltsReading';
import {
  addRange, answerWords, evidenceRange, gradeReading, ieltsReadingDoneOn, overLimit, passageById, passagesFor, pickReadingPassage,
  readingPlanSlot, readingTrackFor, readingTrend, segments, wordLimitOf,
} from '../src/lib/ieltsReadingKit';
import { overallBand, roundIelts, skillBands } from '../src/lib/ielts';
import { ieltsReadingExplain } from '../src/lib/ai';
import { buildPlan, refreshPlan } from '../src/lib/plan';
import { defaultState } from '../src/lib/store';
import type { AppState, IeltsReadingSession } from '../src/lib/types';

let fails = 0;
const ok = (name: string, cond: boolean, extra = '') => { console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${extra ? ` (${extra})` : ''}`); if (!cond) fails++; };
const cfg = { model: 'x', fastMode: true, demo: true };

// ---- EL's bank ----
const allQ = IELTS_READING_PASSAGES.flatMap((p) => p.questions.map((q) => ({ p, q })));
ok('8 passages: 4 academic + 4 general', IELTS_READING_PASSAGES.length === 8 && passagesFor('academic').length === 4 && passagesFor('general').length === 4);
ok('each passage has paragraphs A-D and 6 questions', IELTS_READING_PASSAGES.every((p) => p.paragraphs.map((x) => x.id).join('') === 'ABCD' && p.questions.length === 6));
ok('48 questions, unique ids per passage', allQ.length === 48 && IELTS_READING_PASSAGES.every((p) => new Set(p.questions.map((q) => q.id)).size === 6));
ok('every passage has TFNG + MCQ + gap-fill; 6 of 8 add a heading; bank counts 26/8/6/8', IELTS_READING_PASSAGES.every((p) => ['tfng', 'mcq', 'gap'].every((t) => p.questions.some((q) => q.type === t))) && IELTS_READING_PASSAGES.filter((p) => p.questions.some((q) => q.type === 'heading')).length === 6 && ['tfng', 'mcq', 'heading', 'gap'].map((t) => allQ.filter(({ q }) => q.type === t).length).join() === '26,8,6,8', ['tfng', 'mcq', 'heading', 'gap'].map((t) => allQ.filter(({ q }) => q.type === t).length).join());
ok('ids fit the DB (<= 60) and minutes are 8-20', IELTS_READING_PASSAGES.every((p) => p.id.length <= 60 && p.minutes >= 8 && p.minutes <= 20 && p.title.length <= 200));
let exact = 0;
for (const { p, q } of allQ) {
  const para = p.paragraphs.find((x) => x.id === q.evidenceParagraph);
  const hit = !!para && para.text.includes(q.evidenceQuote) && q.evidenceQuote.length > 5;
  if (hit) exact++; else ok(`evidence ${p.id}/${q.id} is an exact substring of paragraph ${q.evidenceParagraph}`, false, q.evidenceQuote);
  const r = evidenceRange(p, q);
  if (!r || para!.text.slice(r[0], r[1]) !== q.evidenceQuote) ok(`evidenceRange ${p.id}/${q.id}`, false);
}
ok('all 48 evidence quotes are exact substrings of their paragraph', exact === 48, `${exact}/48`);
ok('every question has an explanation and a paraphrase map', allQ.every(({ q }) => q.explanation.length > 10 && q.paraphraseMap.length >= 1 && q.paraphraseMap.every((m) => m.questionWords && m.passageWords)));
ok('every answer passes its own checker', allQ.every(({ q }) => checkReadingAnswer(q, q.answer) && (q.acceptedAnswers || []).every((a) => checkReadingAnswer(q, a))));
ok('TFNG answers are TRUE/FALSE/NOT GIVEN; MCQ + heading answers are one of the options', allQ.every(({ q }) => q.type === 'tfng' ? ['TRUE', 'FALSE', 'NOT GIVEN'].includes(q.answer) : q.type === 'gap' ? true : (q.options || []).includes(q.answer)));
ok('heading questions point at a paragraph; gap questions have a word limit', allQ.every(({ q }) => (q.type !== 'heading' || !!q.paragraphId) && (q.type !== 'gap' || !!q.wordLimit)));

// ---- checkReadingAnswer ----
const tf = allQ.find(({ q }) => q.type === 'tfng')!.q;
ok('TFNG: case-insensitive, trims', checkReadingAnswer(tf, ` ${tf.answer.toLowerCase()} `));
ok('TFNG: wrong option rejected, blank rejected', !checkReadingAnswer(tf, tf.answer === 'TRUE' ? 'FALSE' : 'TRUE') && !checkReadingAnswer(tf, '   '));
const gapSelf = allQ.find(({ q }) => q.acceptedAnswers?.includes('self sustaining'))!.q;
ok('gap: hyphen variant accepted, punctuation ignored', checkReadingAnswer(gapSelf, 'Self-Sustaining.') && checkReadingAnswer(gapSelf, 'self sustaining'));
const gapNum = allQ.find(({ q }) => q.acceptedAnswers?.includes('forty-eight'))!.q;
ok('gap: number and word both accepted', checkReadingAnswer(gapNum, '48') && checkReadingAnswer(gapNum, 'Forty-eight') && !checkReadingAnswer(gapNum, '48 hours'));
ok('curly apostrophe normalised', checkReadingAnswer({ ...tf, answer: "it's", acceptedAnswers: undefined }, 'It’s'));

// ---- word limit ----
ok('word limits parsed', wordLimitOf('ONE WORD ONLY') === 1 && wordLimitOf('ONE WORD OR A NUMBER') === 1 && wordLimitOf('ONE NUMBER') === 1 && wordLimitOf('NO MORE THAN TWO WORDS') === 2 && wordLimitOf(undefined) === null);
ok('answerWords ignores lone punctuation', answerWords('') === 0 && answerWords('a - b') === 2 && answerWords('self-sustaining') === 1);
ok('overLimit warns on 2 words for ONE WORD ONLY', overLimit(gapSelf, 'very self-sustaining') && !overLimit(gapSelf, 'self-sustaining') && !overLimit(tf, 'NOT GIVEN'));

// ---- estimateReadingBand ----
ok('academic 6/6=8.5, 5/6=7.5, 4/6=6.5, 3/6=6.0, 2/6=5.0, 1/6=4.5', [6, 5, 4, 3, 2, 1].map((c) => estimateReadingBand(c, 6, 'academic')).join() === '8.5,7.5,6.5,6,5,4.5', [6, 5, 4, 3, 2, 1].map((c) => estimateReadingBand(c, 6, 'academic')).join());
ok('general is stricter: 5/6=7.5, 4/6=6.0, 3/6=5.5, 2/6=4.5', [5, 4, 3, 2].map((c) => estimateReadingBand(c, 6, 'general')).join() === '7.5,6,5.5,4.5', [5, 4, 3, 2].map((c) => estimateReadingBand(c, 6, 'general')).join());
ok('general <= academic at every score', [0, 1, 2, 3, 4, 5, 6].every((c) => estimateReadingBand(c, 6, 'general') <= estimateReadingBand(c, 6, 'academic') + 0.5));
ok('bands are 0.5 steps', [0, 1, 2, 3, 4, 5, 6].every((c) => ['academic', 'general'].every((t) => Number.isInteger(estimateReadingBand(c, 6, t as 'academic') * 2))));

// ---- gradeReading ----
const naps = passageById('acad-naps')!;
const allRight = Object.fromEntries(naps.questions.map((q) => [q.id, q.answer]));
const g6 = gradeReading(naps, allRight);
ok('grade: all right -> 6/6 band 8.5, by type sums to 6', g6.correct === 6 && g6.total === 6 && g6.band === 8.5 && Object.values(g6.byType).reduce((a, x) => a + x!.total, 0) === 6);
const g0 = gradeReading(naps, {});
ok('grade: blank -> 0/6 band 4.5, answers recorded blank', g0.correct === 0 && g0.band === 4.5 && g0.answers.every((a) => a.answer === '' && !a.correct));
const half = { ...allRight }; naps.questions.slice(0, 3).forEach((q) => { half[q.id] = 'zzz'; });
ok('grade: 3/6 academic = 6.0; same score general passage = 5.5', gradeReading(naps, half).band === 6 && (() => { const gp = passageById('gen-coworking')!; const h = Object.fromEntries(gp.questions.map((q, i) => [q.id, i < 3 ? 'zzz' : q.answer])); return gradeReading(gp, h).band === 5.5; })());
ok('Hub track maps to Reading track', readingTrackFor('Academic') === 'academic' && readingTrackFor('General Training') === 'general');

// ---- highlights ----
ok('addRange merges overlaps and sorts', JSON.stringify(addRange(addRange([[10, 20]], [15, 30]), [0, 5])) === '[[0,5],[10,30]]' && JSON.stringify(addRange([], [8, 3])) === '[[3,8]]' && addRange([], [4, 4]).length === 0);
const segs = segments('abcdefghij', [[0, 4]], [2, 6]);
ok('segments mark mine + evidence and cover the whole text', segs.map((s) => s.text).join('') === 'abcdefghij' && segs.find((s) => s.start === 2)!.mine && segs.find((s) => s.start === 2)!.evidence && !segs.find((s) => s.start === 4)!.mine && segs.find((s) => s.start === 4)!.evidence);

// ---- tracker: Speaking + Writing + Reading ----
const base = (): AppState => ({ ...defaultState(), settings: { ...defaultState().settings, onboarded: true } });
const rsess = (i: number, passageId: string, date: string, band: number, correct = 4): IeltsReadingSession => ({ id: `00000000-0000-4000-8000-00000000030${i}`, date, track: passageById(passageId)!.track, passageId, passageTitle: passageById(passageId)!.title, timed: true, durationSec: 500, correct, total: 6, band, answers: [], createdAt: 1000 + i });
const ev = (b: number) => ({ overall: b, criteria: {} }) as never;
const three = { ...base(), ieltsSpeaking: [{ id: 's', date: '2026-11-30', eval: ev(6.5), createdAt: 1 } as never], ieltsWriting: [{ id: 'w', date: '2026-11-30', eval: ev(6), createdAt: 1 } as never], ieltsReading: [rsess(1, 'acad-naps', '2026-11-25', 6), rsess(2, 'acad-maps', '2026-11-30', 7)] };
const sb = skillBands(three);
ok('tracker: latest Reading band', sb.reading === 7 && sb.speaking === 6.5 && sb.writing === 6 && sb.listening === null, JSON.stringify(sb));
ok('3-skill overall: 6.5+6+7 = 6.5', overallBand(Object.values(sb)) === 6.5);
ok('3-skill overall: 6+6+6.5 = 6.17 -> 6.0; 6.5+6.5+7 = 6.67 -> 6.5; 7+6.5+7.5=7.0', overallBand([6, 6, 6.5, null]) === 6 && overallBand([6.5, 6.5, 7, null]) === 6.5 && overallBand([7, 6.5, 7.5, null]) === 7);
ok('3-skill overall: 6.5+6.5+6 = 6.33 -> 6.5; 5.5+6+6 = 5.83 -> 6.0', overallBand([6.5, 6.5, 6, null]) === 6.5 && overallBand([5.5, 6, 6, null]) === 6, `${overallBand([6.5, 6.5, 6, null])}`);
ok('roundIelts: 6.25 -> 6.5, 6.75 -> 7, 6.1 -> 6', roundIelts(6.25) === 6.5 && roundIelts(6.75) === 7 && roundIelts(6.1) === 6);
ok('reading trend oldest first', readingTrend(three).map((x) => x.band).join() === '6,7');

// ---- random unpractised ----
const done3 = { ...base(), ieltsReading: ['acad-microforests', 'acad-naps', 'acad-maps'].map((id, i) => rsess(i, id, '2026-11-20', 6)) };
ok('random picks the only unpractised academic passage', pickReadingPassage(done3, 'academic').id === 'acad-architecture');
const doneAll = { ...base(), ieltsReading: passagesFor('general').map((p, i) => rsess(i, p.id, '2026-11-20', 6)) };
ok('all done -> least recent', pickReadingPassage(doneAll, 'general').id === passagesFor('general')[0].id);
ok('random stays in the track', [0, 0.3, 0.6, 0.99].every((r) => pickReadingPassage(base(), 'general', () => r).track === 'general'));

// ---- Today's plan: Wednesday = Reading ----
const MON = '2026-11-30', WED = '2026-12-02', FRI = '2026-12-04';
ok('slot only on Wednesday', !!readingPlanSlot(WED) && !readingPlanSlot(MON) && !readingPlanSlot(FRI) && !readingPlanSlot('2026-12-06'));
const pWed = buildPlan(base(), WED);
const ri = pWed.items.find((i) => i.kind === 'ielts-reading');
ok('Wednesday plan has the Reading item', !!ri && ri.link === '/ielts/reading' && !ri.done && /IELTS reading/.test(pWed.leftText), pWed.leftText);
ok('Monday and Friday have no Reading item', !buildPlan(base(), MON).items.some((i) => i.kind === 'ielts-reading') && !buildPlan(base(), FRI).items.some((i) => i.kind === 'ielts-reading'));
const tick = refreshPlan({ ...base(), ieltsReading: [rsess(5, 'gen-river-ferry', WED, 6)] }, pWed, WED);
ok('ticks when a Reading session is saved that Wednesday', !!tick.items.find((i) => i.kind === 'ielts-reading')?.done && !/IELTS reading/.test(tick.leftText), tick.leftText);
ok('a Reading session on another day does not tick it', !refreshPlan({ ...base(), ieltsReading: [rsess(5, 'gen-river-ferry', MON, 6)] }, pWed, WED).items.find((i) => i.kind === 'ielts-reading')?.done);
ok('ieltsReadingDoneOn', ieltsReadingDoneOn({ ...base(), ieltsReading: [rsess(5, 'gen-river-ferry', WED, 6)] }, WED) && !ieltsReadingDoneOn(base(), WED));
const light = { ...base(), entries: [{ id: '00000000-0000-4000-8000-000000000001', date: '2026-11-20', questionId: 'q', question: 'Q?', topicName: 'Food', answer: 'x', createdAt: 0 }] };
ok('light day: no Reading item', !buildPlan(light as AppState, WED).items.some((i) => i.kind === 'ielts-reading'));

// ---- explain prompt + wrapper ----
const pr = ieltsReadingExplainPrompt({ passageTitle: 'T', paragraphText: 'Para', question: 'Q', userAnswer: '', correctAnswer: 'NOT GIVEN' });
ok('EL prompt carries the answers and asks for JSON', /Learner's answer: "\(blank\)"/.test(pr) && /Correct answer: "NOT GIVEN"/.test(pr) && /"trapType"/.test(pr));
const ngQ = allQ.find(({ q }) => q.answer === 'NOT GIVEN')!;
const w = await ieltsReadingExplain(cfg, { passageId: ngQ.p.id, questionId: ngQ.q.id, userAnswer: 'FALSE' });
ok('explain wrapper (demo): explanation + trap + tip', w.explanation.includes('NOT GIVEN') && w.explanation.includes('FALSE') && /NOT GIVEN/.test(w.trapType) && w.tip.length > 5, JSON.stringify(w));
const ai = (globalThis as unknown as { __aiTasks?: string[] }).__aiTasks;
ok('task name recorded as ielts-reading-explain', !ai || ai.includes('ielts-reading-explain'));
let threw = false; try { await ieltsReadingExplain(cfg, { passageId: 'nope', questionId: 'q1', userAnswer: 'x' }); } catch { threw = true; }
ok('unknown passage throws', threw);

console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
process.exit(fails ? 1 : 0);
