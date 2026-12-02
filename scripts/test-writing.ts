// Unit checks for IELTS Writing (module 2). Run:
//   npx esbuild scripts/test-writing.ts '--define:import.meta.env={"VITE_SUPABASE_URL":"http://x","VITE_SUPABASE_ANON_KEY":"x"}' --bundle --platform=node --outfile=.tmp/test-writing.mjs --format=esm && node .tmp/test-writing.mjs
const mem = new Map<string, string>();
(globalThis as unknown as { localStorage: Storage }).localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) } as unknown as Storage;
(globalThis as unknown as { window: unknown }).window = globalThis;
import { IELTS_TASK1_ACADEMIC, IELTS_TASK1_GENERAL, IELTS_TASK2_PROMPTS, ieltsWritingEvalPrompt, ieltsWritingOutlinePrompt } from '../src/lib/ieltsWriting';
import { chartAsText, clearDraft, countWords, DRAFT_KEY, FILTERS, findPrompt, loadDraft, niceScale, pickWritingPrompt, promptsFor, promptText, saveDraft, task1For, writingPlanSlot, writingTrend, WRITING_META } from '../src/lib/ieltsWritingKit';
import { overallBand, roundIelts, skillBands } from '../src/lib/ielts';
import { ieltsWritingEvaluate, ieltsWritingOutline } from '../src/lib/ai';
import { buildPlan, refreshPlan } from '../src/lib/plan';
import { defaultState } from '../src/lib/store';
import type { AppState, IeltsSpeakingSession, IeltsWritingSession } from '../src/lib/types';

let fails = 0;
const ok = (name: string, cond: boolean, extra = '') => { console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${extra ? ` (${extra})` : ''}`); if (!cond) fails++; };
const cfg = { model: 'x', fastMode: true, demo: true };

// ---- EL's bank ----
ok('12 Task 2 prompts, all 5 essay types, 3 hints each', IELTS_TASK2_PROMPTS.length === 12 && FILTERS.task2.every((t) => IELTS_TASK2_PROMPTS.some((p) => p.type === t)) && IELTS_TASK2_PROMPTS.every((p) => p.hints.length === 3 && p.minWords === 250 && p.minutes === 40));
ok('6 Academic Task 1 with bar, line and table', IELTS_TASK1_ACADEMIC.length === 6 && ['bar', 'line', 'table'].every((t) => IELTS_TASK1_ACADEMIC.filter((p) => p.chartType === t).length === 2));
ok('6 General Task 1 letters, 3 tones, 3 bullets', IELTS_TASK1_GENERAL.length === 6 && ['formal', 'semi-formal', 'informal'].every((t) => IELTS_TASK1_GENERAL.some((p) => p.tone === t)) && IELTS_TASK1_GENERAL.every((p) => p.bullets.length === 3));
const ids = [...IELTS_TASK2_PROMPTS, ...IELTS_TASK1_ACADEMIC, ...IELTS_TASK1_GENERAL].map((p) => p.id);
ok('24 unique prompt ids (<= 40 chars for the DB)', new Set(ids).size === 24 && ids.every((x) => x.length <= 40));

// ---- chart / table data ----
for (const p of IELTS_TASK1_ACADEMIC) {
  const c = p.chart;
  ok(`chart ${p.id}: every series has one value per label, finite >= 0`, c.series.length >= 1 && c.series.every((s) => s.values.length === c.labels.length && s.values.every((v) => Number.isFinite(v) && v >= 0)));
  const sc = niceScale(Math.max(...c.series.flatMap((s) => s.values)));
  ok(`chart ${p.id}: axis covers the max with 3-7 ticks`, sc.max >= Math.max(...c.series.flatMap((s) => s.values)) && sc.ticks.length >= 3 && sc.ticks.length <= 7 && sc.ticks[0] === 0, `${sc.max}/${sc.step}`);
}
ok('niceScale(54) -> 60 step 10', niceScale(54).max === 60 && niceScale(54).step === 10);
ok('niceScale(138) -> 150 step 50? or 140 step 20', [140, 150].includes(niceScale(138).max), String(niceScale(138).max));
ok('niceScale(13.2) -> 14/15', niceScale(13.2).max >= 13.2 && niceScale(13.2).max <= 15);
const commute = findPrompt('t1a-commute')!;
const txt = chartAsText((commute as Extract<typeof commute, { task: 'task1_academic' }>).p.chart);
ok('chartAsText includes every label and value', /Motorbike: 2010 = 54; 2024 = 38/.test(txt) && /Bicycle \/ Walk: 2010 = 12; 2024 = 11/.test(txt) && /unit: %/.test(txt), txt.split('\n')[1]);
ok('decimals kept in chart text', /Ages 51\+ = 13\.2/.test(promptText(findPrompt('t1a-freetime')!)));
ok('Academic prompt text = question + data', promptText(commute).startsWith('The bar chart shows') && /Data:/.test(promptText(commute)));
const letter = promptText(findPrompt('t1g-noise')!);
ok('General prompt text = situation + 3 bullets + tone', /building manager/.test(letter) && (letter.match(/^- /gm) || []).length === 3 && /Tone: semi-formal/.test(letter));
ok('Task 2 prompt text = the question', promptText(findPrompt('t2-transport')!) === IELTS_TASK2_PROMPTS[0].question);
ok('promptsFor sizes 12 / 6 / 6', promptsFor('task2').length === 12 && promptsFor('task1_academic').length === 6 && promptsFor('task1_general').length === 6);
ok('Task 1 follows the Hub track', task1For('Academic') === 'task1_academic' && task1For('General Training') === 'task1_general');
ok('meta: 250/40 and 150/20', WRITING_META.task2.minWords === 250 && WRITING_META.task2.minutes === 40 && WRITING_META.task1_general.minWords === 150 && WRITING_META.task1_academic.minutes === 20);

// ---- word count ----
ok('word count basics', countWords('') === 0 && countWords('   ') === 0 && countWords('One two three.') === 3);
ok('hyphenated + contractions = 1 word each', countWords("It's a well-known, long-term issue.") === 5);
ok('numbers count, lone punctuation does not', countWords('In 2024 it rose to 61 USD — a 45% jump !') === 10, String(countWords('In 2024 it rose to 61 USD — a 45% jump !')));
ok('new lines and tabs split words', countWords('Dear Sir,\n\nI am\twriting') === 5);
ok('Vietnamese diacritics count', countWords('Phở bò rất ngon') === 4);

// ---- rounding with 2 skills ----
ok('Speaking 6.5 + Writing 6.0 -> 6.25 -> 6.5', overallBand([6.5, 6, null, null]) === 6.5);
ok('Speaking 7.0 + Writing 6.0 -> 6.5', overallBand([7, 6, null, null]) === 6.5);
ok('Speaking 6.0 + Writing 5.5 -> 5.75 -> 6.0', overallBand([6, 5.5, null, null]) === 6);
ok('Speaking 5.5 + Writing 5.5 -> 5.5', overallBand([5.5, 5.5, null, null]) === 5.5);
ok('Writing only -> its own band', overallBand([null, 6.5, null, null]) === 6.5);
ok('criteria 6/6.5/6/5.5 = 6.0, 6.5/7/7/6.5 = 6.75 -> 7, 6.5/6.5/7/6.5 = 6.625 -> 6.5', roundIelts((6 + 6.5 + 6 + 5.5) / 4) === 6 && roundIelts((6.5 + 7 + 7 + 6.5) / 4) === 7 && roundIelts((6.5 + 6.5 + 7 + 6.5) / 4) === 6.5);
const base = (): AppState => ({ ...defaultState(), settings: { ...defaultState().settings, onboarded: true } });
const ev = (b: number) => ({ overall: b, targetBand: '6.5', blocker: '', wordCountNote: '', criteria: { taskResponse: { band: b, note: '' }, coherence: { band: b, note: '' }, vocabulary: { band: b, note: '' }, grammar: { band: b, note: '' } }, inlineFixes: [], upgradedEssay: '', phrases: [], encouragement: '' });
const wsess = (i: number, promptId: string, date: string, band: number): IeltsWritingSession => ({ id: `00000000-0000-4000-8000-00000000010${i}`, date, taskType: findPrompt(promptId)!.task, promptId, promptTitle: findPrompt(promptId)!.title, targetBand: '6.5', essay: 'x', wordCount: 260, durationSec: 2000, timed: true, eval: ev(band), createdAt: 1000 + i });
const ssess = (band: number): IeltsSpeakingSession => ({ id: '00000000-0000-4000-8000-000000000201', date: '2026-11-30', setId: 'food', mode: 'part2', targetBand: '6.5', turns: [], prepNotes: '', eval: { overall: band, targetBand: '6.5', criteria: { fluency: { band, note: '' }, vocabulary: { band, note: '' }, grammar: { band, note: '' }, pronunciation: { band, note: '' } }, pronunciationSource: 'text', partNotes: [], topBlockers: [], weakestUpgrade: { question: '', original: '', upgraded: '', changes: [] }, phrases: [], encouragement: '' }, createdAt: 5 });
const both = { ...base(), ieltsSpeaking: [ssess(6.5)], ieltsWriting: [wsess(1, 't2-health', '2026-11-27', 5.5), wsess(2, 't2-transport', '2026-11-28', 6)] };
const sb = skillBands(both);
ok('tracker: latest Writing band + Speaking', sb.writing === 6 && sb.speaking === 6.5 && sb.reading === null, JSON.stringify(sb));
ok('hub overall with both skills = 6.5', overallBand(Object.values(sb)) === 6.5);
ok('writing trend oldest first', writingTrend(both).map((x) => x.band).join() === '5.5,6');

// ---- random unpractised ----
const done11 = { ...base(), ieltsWriting: IELTS_TASK2_PROMPTS.slice(0, 11).map((p, i) => wsess(i % 10, p.id, '2026-11-20', 6)) };
ok('random picks the only unpractised Task 2', pickWritingPrompt(done11, 'task2').id === IELTS_TASK2_PROMPTS[11].id);
ok('random respects the type filter', pickWritingPrompt(base(), 'task2', 'problem-solution').p && (pickWritingPrompt(base(), 'task2', 'problem-solution') as { filter: string }).filter === 'problem-solution');
ok('random Academic line chart', (pickWritingPrompt(base(), 'task1_academic', 'line') as { filter: string }).filter === 'line');

// ---- Today's plan: Friday = Writing ----
const MON = '2026-11-30', FRI = '2026-12-04', SAT = '2026-12-05';
ok('slot only on Friday', !!writingPlanSlot(FRI) && !writingPlanSlot(MON) && !writingPlanSlot(SAT) && !writingPlanSlot('2026-12-02'));
const pFri = buildPlan(base(), FRI);
const wi = pFri.items.find((i) => i.kind === 'ielts-writing');
ok('Friday plan has the Writing item (Task 2 link)', !!wi && wi.link === '/ielts/writing?task=task2' && !wi.done && /IELTS essay/.test(pFri.leftText), pFri.leftText);
ok('Friday has no Speaking item; Monday has no Writing item', !pFri.items.some((i) => i.kind === 'ielts') && !buildPlan(base(), MON).items.some((i) => i.kind === 'ielts-writing'));
const tick = refreshPlan({ ...base(), ieltsWriting: [wsess(3, 't1g-noise', FRI, 6)] }, pFri, FRI);
ok('ticks when a Writing session is saved that Friday', !!tick.items.find((i) => i.kind === 'ielts-writing')?.done && !/IELTS essay/.test(tick.leftText));
ok('a Writing session on another day does not tick it', !refreshPlan({ ...base(), ieltsWriting: [wsess(3, 't1g-noise', MON, 6)] }, pFri, FRI).items.find((i) => i.kind === 'ielts-writing')?.done);
ok('a Speaking session does not tick the Writing item', !refreshPlan({ ...base(), ieltsSpeaking: [{ ...ssess(6), date: FRI }] }, pFri, FRI).items.find((i) => i.kind === 'ielts-writing')?.done);
const light = { ...base(), entries: [{ id: '00000000-0000-4000-8000-000000000001', date: '2026-11-20', questionId: 'q', question: 'Q?', topicName: 'Food', answer: 'x', createdAt: 0 }] };
ok('light day: no Writing item', !buildPlan(light as AppState, FRI).items.some((i) => i.kind === 'ielts-writing'));

// ---- prompt builders ----
const op = ieltsWritingOutlinePrompt({ taskNum: 2, track: 'academic', promptText: promptText(findPrompt('t2-transport')!), learnerNotes: 'metro, traffic', targetBand: '7.0' });
ok('outline prompt: Task 2 label, band, notes, never writes the essay, JSON shape', /Task 2 \(250\+ words\)/.test(op) && /Band 7\.0/.test(op) && /metro, traffic/.test(op) && /never write full essay/.test(op) && /JSON shape: \{"paragraphs"/.test(op));
const op1 = ieltsWritingOutlinePrompt({ taskNum: 1, track: 'general', promptText: letter, targetBand: '6.0' });
ok('outline prompt: Task 1 general, no notes -> (none yet)', /Task 1 \(general, 150\+ words\)/.test(op1) && /\(none yet\)/.test(op1));
const essay = 'Some people think roads matter more. I disagree. Public transport moves more people and cuts pollution.';
const epr = ieltsWritingEvalPrompt({ taskNum: 1, track: 'academic', promptText: promptText(commute), essay, wordCount: countWords(essay), targetBand: '6.5' });
ok('eval prompt: Task Achievement, Academic report, word count, min 150, essay, data, JSON', /Task Achievement/.test(epr) && /Academic Report/.test(epr) && epr.includes(`learner wrote ${countWords(essay)} words`) && countWords(essay) === 16 && /minimum 150 words/.test(epr) && epr.includes(essay) && /Motorbike/.test(epr) && /"inlineFixes"/.test(epr) && /"upgradedEssay"/.test(epr), String(countWords(essay)));
const ep2 = ieltsWritingEvalPrompt({ taskNum: 2, track: 'academic', promptText: 'Q', essay: 'E', wordCount: 1, targetBand: '7.0' });
ok('eval prompt Task 2: Task Response + 250', /Task Response/.test(ep2) && /minimum 250 words/.test(ep2) && /Band 7\.0/.test(ep2));

// ---- AI wrappers (demo mode) ----
const o = await ieltsWritingOutline(cfg, { promptId: 't2-transport', targetBand: '6.5', notes: 'metro' });
ok('outline wrapper: 4 paragraphs + 4 collocations', o.paragraphs.length === 4 && o.vocab.length === 4 && o.paragraphs.every((p) => p.label && p.bullets.length));
const long = Array.from({ length: 30 }, (_, i) => `Sentence number ${i + 1} explains one more idea about public transport and roads.`).join(' ');
const e = await ieltsWritingEvaluate(cfg, { promptId: 't2-transport', essay: long, targetBand: '7.0' });
ok('eval wrapper: overall recomputed with official rounding', e.overall === roundIelts((e.criteria.taskResponse.band + e.criteria.coherence.band + e.criteria.vocabulary.band + e.criteria.grammar.band) / 4), String(e.overall));
ok('eval wrapper: blocker, wordCountNote, 4 fixes with valid categories, upgraded essay, phrases', !!e.blocker && /words/.test(e.wordCountNote) && e.inlineFixes.length === 4 && e.inlineFixes.every((f) => ['task', 'cohesion', 'vocabulary', 'grammar'].includes(f.category)) && e.upgradedEssay.length > 50 && e.phrases.length >= 3 && e.targetBand === '7.0');
const short = await ieltsWritingEvaluate(cfg, { promptId: 't1g-noise', essay: 'Dear Sir, my neighbour plays loud music every night. Please help me. Thanks.', targetBand: '6.0' });
ok('short letter: under-length note', /under the 150-word/.test(short.wordCountNote), short.wordCountNote);
let threw = false; try { await ieltsWritingEvaluate(cfg, { promptId: 'nope', essay: 'x', targetBand: '6.0' }); } catch { threw = true; }
ok('unknown prompt id throws', threw);

// ---- draft autosave ----
saveDraft({ task: 'task2', promptId: 't2-transport', targetBand: '6.5', timed: true, essay: 'Hello world', elapsed: 125, paused: false, savedAt: Date.now() });
ok('draft round-trips', loadDraft()?.essay === 'Hello world' && loadDraft()?.elapsed === 125);
saveDraft({ task: 'task2', promptId: 't2-transport', targetBand: '6.5', timed: true, essay: 'old', elapsed: 1, paused: false, savedAt: Date.now() - 4 * 86400000 });
ok('stale draft (>3 days) ignored', loadDraft() === null);
mem.set(DRAFT_KEY, '{"task":"task9","promptId":"zzz","essay":"x","savedAt":' + Date.now() + '}');
ok('invalid draft ignored', loadDraft() === null);
clearDraft();
ok('clearDraft', !mem.has(DRAFT_KEY));

console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
process.exit(fails ? 1 : 0);
