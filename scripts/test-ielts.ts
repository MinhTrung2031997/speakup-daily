// Unit checks for the IELTS track (module 1). Run:
//   npx esbuild scripts/test-ielts.ts '--define:import.meta.env={"VITE_SUPABASE_URL":"http://x","VITE_SUPABASE_ANON_KEY":"x"}' --bundle --platform=node --outfile=.tmp/test-ielts.mjs --format=esm && node .tmp/test-ielts.mjs
(globalThis as unknown as { localStorage: Storage }).localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} } as unknown as Storage;
(globalThis as unknown as { window: unknown }).window = globalThis;
import { roundIelts, overallBand, buildSteps, pickSet, ieltsPlanSlot, skillBands, goalOf, speakingTrend } from '../src/lib/ielts';
import { IELTS_SPEAKING_SETS, ieltsSpeakingEvalPrompt, ieltsPart2PrepHintPrompt, ieltsPart3FollowUpPrompt } from '../src/lib/ieltsSpeaking';
import { ieltsEvaluate, ieltsFollowUp, ieltsPrepHint } from '../src/lib/ai';
import { buildPlan, refreshPlan } from '../src/lib/plan';
import { defaultState } from '../src/lib/store';
import type { AppState, IeltsSpeakingSession } from '../src/lib/types';

let fails = 0;
const ok = (name: string, cond: boolean, extra = '') => { console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${extra ? ` (${extra})` : ''}`); if (!cond) fails++; };
const cfg = { model: 'x', fastMode: true, demo: true };

// Official rounding
const cases: [number, number][] = [[6, 6], [6.1, 6], [6.125, 6], [6.25, 6.5], [6.375, 6.5], [6.5, 6.5], [6.625, 6.5], [6.75, 7], [6.875, 7], [5.24, 5], [6.249999999, 6.5], [6.7499999, 7]];
for (const [a, want] of cases) ok(`roundIelts(${a}) = ${want}`, roundIelts(a) === want, String(roundIelts(a)));
ok('overall of 4 skills (6.5, 6, 6, 6.5 -> 6.25 -> 6.5)', overallBand([6.5, 6, 6, 6.5]) === 6.5);
ok('overall (7, 6.5, 6.5, 6.5 -> 6.625 -> 6.5)', overallBand([7, 6.5, 6.5, 6.5]) === 6.5);
ok('overall (7, 7, 6.5, 7 -> 6.875 -> 7)', overallBand([7, 7, 6.5, 7]) === 7);
ok('overall ignores unscored skills', overallBand([6, null, null, null]) === 6 && overallBand([null, null, null, null]) === null);

// EL's bank
ok('12 sets, each 4 + cue card (4 bullets) + 4', IELTS_SPEAKING_SETS.length === 12 && IELTS_SPEAKING_SETS.every((s) => s.part1.length === 4 && s.part2.bullets.length === 4 && s.part3.length === 4));
ok('unique set ids', new Set(IELTS_SPEAKING_SETS.map((s) => s.id)).size === 12);
const set = IELTS_SPEAKING_SETS[0];
const full = buildSteps(set, 'full');
ok('full mock = 4 + 1 + 4 with one live follow-up in Part 3', full.length === 9 && full.filter((s) => s.part === 2).length === 1 && full.filter((s) => s.followUp).length === 1 && full.findIndex((s) => s.followUp) === 6);
ok('single parts', buildSteps(set, 'part1').length === 4 && buildSteps(set, 'part2').length === 1 && buildSteps(set, 'part3').length === 4);

// prompts
const ep = ieltsSpeakingEvalPrompt({ topic: 'X', turns: [{ part: 2, question: 'Q', answer: 'A', seconds: 95 }], targetBand: '7.0', pronunciationScore: 71 });
ok('eval prompt: target, audio score, rounding rule', ep.includes('Band 7.0') && ep.includes('71/100') && ep.includes('6.25 -> 6.5'));
ok('prep prompt has bullets + notes', ieltsPart2PrepHintPrompt(set.part2, 'park, friends').includes('park, friends'));
ok('follow-up prompt reacts to answer', ieltsPart3FollowUpPrompt('T', 'Q?', 'Because buses are slow').includes('Because buses are slow'));

// AI wrappers (demo mode)
const ev = await ieltsEvaluate(cfg, { topic: set.topic, turns: [{ part: 1, question: set.part1[0], answer: 'I grew up in Hue.' }, { part: 2, question: set.part2.prompt, answer: 'The street I like is Bui Vien.', seconds: 100 }], targetBand: '6.5' });
const avg = (ev.criteria.fluency.band + ev.criteria.vocabulary.band + ev.criteria.grammar.band + ev.criteria.pronunciation.band) / 4;
ok('eval: overall recomputed with official rounding', ev.overall === roundIelts(avg), `${avg} -> ${ev.overall}`);
ok('eval: 3 blockers, part notes only for parts done, upgrade + phrases', ev.topBlockers.length === 3 && ev.partNotes.every((n) => n.part === 1 || n.part === 2) && !!ev.weakestUpgrade.upgraded && ev.phrases.length > 0);
ok('eval: text-estimated pronunciation without audio', ev.pronunciationSource === 'text');
const ev2 = await ieltsEvaluate(cfg, { topic: 'x', turns: [{ part: 2, question: 'q', answer: 'a' }], targetBand: '8.0', pronunciationScore: 80 });
ok('eval: audio source + target 8.0 passes through', ev2.pronunciationSource === 'audio' && ev2.targetBand === '8.0');
const hint = await ieltsPrepHint(cfg, set.part2, 'market');
ok('prep hint: 4 cues + 3 transitions', hint.cues.length === 4 && hint.transitions.length === 3);
ok('follow-up from his answer', (await ieltsFollowUp(cfg, 'T', 'Q?', 'Buses are too slow here.')).includes('Buses are too slow here'));

// set picking + tracker
const sess = (n: number, setId: string, date: string, overall: number): IeltsSpeakingSession => ({ id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`, date, setId, mode: 'part2', targetBand: '6.5', turns: [], prepNotes: '', eval: { ...ev, overall }, createdAt: Date.parse(`${date}T10:00:00`) + n });
const base = (): AppState => ({ ...defaultState(), settings: { ...defaultState().settings, onboarded: true } });
const s1 = { ...base(), ieltsSpeaking: IELTS_SPEAKING_SETS.slice(0, 11).map((x, i) => sess(i, x.id, '2026-11-20', 6)) };
ok('random picks the only unpractised set', pickSet(s1).id === IELTS_SPEAKING_SETS[11].id);
const s2 = { ...base(), ieltsSpeaking: IELTS_SPEAKING_SETS.map((x, i) => sess(i, x.id, '2026-11-20', 6)) };
ok('all practised -> least recent', pickSet(s2).id === IELTS_SPEAKING_SETS[0].id);
const s3 = { ...base(), ieltsSpeaking: [sess(1, 'food', '2026-11-28', 5.5), sess(2, 'travel', '2026-11-30', 6.5)] };
ok('tracker: latest Speaking band', skillBands(s3).speaking === 6.5 && skillBands(s3).writing === null);
ok('trend oldest first', speakingTrend(s3).map((x) => x.band).join() === '5.5,6.5');
ok('default goal 6.5 Academic', goalOf(base()).targetBand === '6.5' && goalOf(base()).track === 'Academic');

// Today's plan hook (ES rotation): Mon + Thu cue card, Sat mini mock, none on other days / light days
const MON = '2026-11-30', TUE = '2026-12-01', THU = '2026-12-03', SAT = '2026-12-05', WED = '2026-12-02';
ok('slot Mon/Thu = part2, Sat = full, Tue/Wed none', ieltsPlanSlot(MON)?.mode === 'part2' && ieltsPlanSlot(THU)?.mode === 'part2' && ieltsPlanSlot(SAT)?.mode === 'full' && !ieltsPlanSlot(TUE) && !ieltsPlanSlot(WED));
const pMon = buildPlan(base(), MON);
const item = pMon.items.find((i) => i.kind === 'ielts');
ok('Monday plan has the IELTS item', !!item && item.link === '/ielts/speaking?mode=part2' && !item.done);
ok('Wednesday plan has no IELTS item', !buildPlan(base(), WED).items.some((i) => i.kind === 'ielts'));
ok('Saturday = mini mock', buildPlan(base(), SAT).items.find((i) => i.kind === 'ielts')?.link === '/ielts/speaking?mode=full');
ok('leftText mentions it', /IELTS speaking/.test(pMon.leftText), pMon.leftText);
const after = { ...base(), ieltsSpeaking: [sess(9, 'food', MON, 6)] };
const ref = refreshPlan(after, pMon, MON);
ok('ticks when a session is saved that day', !!ref.items.find((i) => i.kind === 'ielts')?.done && !/IELTS/.test(ref.leftText));
const other = refreshPlan({ ...base(), ieltsSpeaking: [sess(9, 'food', TUE, 6)] }, pMon, MON);
ok('a session on another day does not tick it', !other.items.find((i) => i.kind === 'ielts')?.done);
// light day (history but missed yesterday) -> no IELTS item
const light = { ...base(), entries: [{ id: '00000000-0000-4000-8000-000000000001', date: '2026-11-20', questionId: 'q', question: 'Q?', topicName: 'Food', answer: 'x', createdAt: 0 }] };
ok('light day: no IELTS item', !buildPlan(light as AppState, MON).items.some((i) => i.kind === 'ielts'));

console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
process.exit(fails ? 1 : 0);
