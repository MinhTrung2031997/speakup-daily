// Unit checks for the deep IELTS upgrade + band suggested answer. Run:
//   npx esbuild scripts/test-upgrade.ts '--define:import.meta.env={"VITE_SUPABASE_URL":"http://x","VITE_SUPABASE_ANON_KEY":"x"}' --bundle --platform=node --outfile=.tmp/test-upgrade.mjs --format=esm && node .tmp/test-upgrade.mjs
(globalThis as unknown as { localStorage: Storage }).localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} } as unknown as Storage;
(globalThis as unknown as { window: unknown }).window = globalThis;
import { deepUpgrade, bandSuggestedAnswer, isWorkTopic } from '../src/lib/ai';
import { deepUpgradePrompt, suggestedAnswerBandPrompt, targetWordRange, BAND_GUIDE, STYLE_GUIDE } from '../src/lib/upgrade';
import { loadAnswerOptions, optionsLabel, BANDS, SECONDS, STYLES } from '../src/lib/answerPrefs';
import { defaultState } from '../src/lib/store';

let fails = 0;
const ok = (name: string, cond: boolean, extra = '') => { console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${extra ? ` (${extra})` : ''}`); if (!cond) fails++; };
const cfg = { model: 'x', fastMode: true, demo: true };
const profile = { ...defaultState().profile, name: 'Trung', job: 'software developer' };

ok('chips: 3 styles, 4 bands, 30/60/90/120s', STYLES.join() === 'Simple,Natural,Fluent' && BANDS.join() === '5.5,6.0,6.5,7.0' && SECONDS.join() === '30,60,90,120');
ok('every band + style has a guide', BANDS.every((b) => !!BAND_GUIDE[b]) && STYLES.every((s) => !!STYLE_GUIDE[s]));
ok('word ranges grow with time', SECONDS.map((s) => targetWordRange(s).min).every((m, i, a) => i === 0 || m > a[i - 1]));
ok('default options', JSON.stringify(loadAnswerOptions()) === JSON.stringify({ band: '6.5', style: 'Natural', seconds: 60 }));
ok('version label', optionsLabel({ band: '7.0', style: 'Fluent', seconds: 90 }) === 'IELTS 7.0 · Fluent · 90s');
ok('work topic detection', isWorkTopic('💼 Work & Career') && !isWorkTopic('🍜 Food & Culture'));

const p = deepUpgradePrompt({ profileText: 'Name: Trung', question: 'Q?', answer: 'I like rain', options: { style: 'Fluent', band: '7.0', seconds: 90, earlier: ['OLD VERSION TEXT'], pronunciationScore: 72, topicIsWork: false } });
ok('deep prompt: band, style, length, earlier, audio score', /Target IELTS band: 7.0/.test(p) && /Style: Fluent/.test(p) && p.includes('90 seconds') && p.includes('OLD VERSION TEXT') && p.includes('72/100'));
const sp = suggestedAnswerBandPrompt({ profileText: 'x', question: 'Q?', starters: ['a'], options: { style: 'Simple', band: '5.5', seconds: 30 } });
ok('suggested prompt asks for bandNotes', sp.includes('bandNotes') && /Target IELTS band: 5.5/.test(sp));

const d = await deepUpgrade(cfg, profile, '🍜 Food & Culture', 'Do you like rainy days?', 'I very like rainy days because I can sleep.', { band: '6.5', style: 'Natural', seconds: 60 });
ok('deep: answer + 4 sub-scores', !!d.answer && [d.ielts.fluency, d.ielts.vocabulary, d.ielts.grammar, d.ielts.pronunciation].every((s) => s.band >= 3 && s.band <= 9));
ok('deep: half-band steps', [d.ielts.overall, d.ielts.grammar.band].every((b) => b * 2 === Math.round(b * 2)));
ok('deep: pronunciation from text when no audio', d.ielts.pronunciation.source === 'text');
ok('deep: 3-5 jumps with valid categories', d.jumps.length >= 3 && d.jumps.length <= 5 && d.jumps.every((j) => ['linking', 'vocabulary', 'grammar', 'flow', 'detail'].includes(j.category)));
ok('deep: phrases + corrections + structure', d.phrases.length >= 2 && d.corrections.length >= 1 && !!d.structure.point);
ok('deep: keeps options', d.band === '6.5' && d.style === 'Natural' && d.seconds === 60);
const d2 = await deepUpgrade(cfg, profile, 'Food', 'Q?', 'I like it.', { band: '7.0', style: 'Fluent', seconds: 120, pronunciationScore: 80 });
ok('deep: audio pronunciation source', d2.ielts.pronunciation.source === 'audio');

const s = await bandSuggestedAnswer(cfg, profile, 'Travel', 'Q?', ['beach'], { band: '6.0', style: 'Simple', seconds: 30 }, 'disagree');
ok('suggested: answer + parts + bandNotes', !!s.answer && s.parts.length >= 3 && s.bandNotes.length >= 2 && s.phrases.length >= 1);

console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
process.exit(fails ? 1 : 0);
