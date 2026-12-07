// Unit checks for permanent session delete (pure state helpers + plan untick). Run:
//   npx esbuild scripts/test-delete.ts --bundle --platform=node --format=esm --outfile=/tmp/t-delete.mjs '--define:import.meta.env={"VITE_SUPABASE_URL":"http://x","VITE_SUPABASE_ANON_KEY":"x"}' && node /tmp/t-delete.mjs
const mem = new Map<string, string>();
(globalThis as unknown as { localStorage: Storage }).localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) } as unknown as Storage;
(globalThis as unknown as { window: unknown }).window = globalThis;
import { dailyAnswers, dailyDeleteSummary, dailyDeleteTargets, normalizeTargets, phrasesOnlyFrom, removeSessions, restoreSessions, sessionSources } from '../src/lib/deleteSessions';
import { buildPlan, questionDoneOn, refreshPlan, untickAfterDelete, missingAnswerReviews } from '../src/lib/plan';
import { defaultState } from '../src/lib/store';
import { todayStr, addDays } from '../src/lib/date';
import { fluencyRecords, streak } from '../src/lib/stats';
import { skillBands } from '../src/lib/ielts';
import type { AppState, Entry, Phrase } from '../src/lib/types';

let fails = 0;
const ok = (name: string, cond: boolean, extra = '') => { console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${extra ? ` (${extra})` : ''}`); if (!cond) fails++; };
const T = todayStr(), Y = addDays(T, -1);
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const sug = (id: string) => ({ id, answer: 'Suggested text', parts: [], phrases: [], ideas: {}, createdAt: 1 }) as never;
const entry = (id: string, qid: string, question: string, date: string, extra: Partial<Entry> = {}): Entry => ({ id, date, questionId: qid, question, topicName: 'Food', answer: 'My answer', createdAt: Date.parse(`${date}T10:00:00`), ...extra });
const phrase = (id: string, p: string, source: string, origin: Phrase['origin']): Phrase => ({ id, phrase: p, meaning: '', example: '', source, origin, createdAt: 1, addedDate: Y, stage: 0, due: T, reviews: [] });

const QT = 'What did you eat today?', QY = 'Where would you travel?';
const base: AppState = {
  ...defaultState(),
  questions: [
    { id: U(1), date: Y, topicId: 'food', topicName: 'Food', question: QY, starters: [], suggestions: [sug(U(91)), sug(U(92))], createdAt: 1 },
    { id: U(2), date: T, topicId: 'food', topicName: 'Food', question: QT, starters: [], suggestions: [sug(U(93))], createdAt: 2 },
    { id: U(3), date: addDays(T, -3), topicId: 'food', topicName: 'Food', question: 'Suggested only?', starters: [], suggestions: [sug(U(94))], createdAt: 0 },
  ],
  entries: [
    entry(U(11), U(1), QY, Y, { fluency: { words: 50, seconds: 30, wpm: 100, fillers: 1, fillerWords: {}, restarts: 0, restartExamples: [], pauses: 0, longestPause: 0, tip: '', createdAt: 1 } }),
    entry(U(12), U(1), QY, T, { replay: { baseId: U(11) } as never }),
    entry(U(13), U(2), QT, T),
    entry(U(14), '', 'Builder question', T, { builder: { qtype: 'opinion' } as never }),
  ],
  deepUpgrades: [{ id: U(21), answerId: U(11) } as never, { id: U(22), answerId: U(13) } as never],
  answerReviews: [{ answerId: U(11), dueAt: T, step: 0, lastResult: 'new', reviews: 0, createdAt: 1, updatedAt: 1 } as never],
  recordings: [
    { id: U(31), kind: 'answer', answerId: U(11), questionId: U(1), path: 'u/answer/a.webm', mimeType: 'audio/webm', seconds: 3, bytes: 1000, starred: false, createdAt: 1 },
    { id: U(32), kind: 'retry', answerId: U(13), questionId: U(2), path: 'u/retry/b.webm', mimeType: 'audio/webm', seconds: 3, bytes: 2000, starred: false, createdAt: 1 },
    { id: U(33), kind: 'retell', listeningId: U(41), path: 'u/retell/c.webm', mimeType: 'audio/webm', seconds: 3, bytes: 3000, starred: false, createdAt: 1 },
    { id: U(34), kind: 'shadowing', path: 'u/shadowing/d.webm', mimeType: 'audio/webm', seconds: 3, bytes: 4000, starred: false, createdAt: 1 },
  ],
  listens: [{ id: U(41), date: Y, topic: 'Food', accent: 'US', speed: 1, level: 'B1', drill: { title: 'At the market', lines: [], questions: [], phrases: [] }, createdAt: 1 } as never],
  chats: [{ id: U(51), date: Y, topicName: 'Food', question: 'Chat about food', messages: [{ role: 'model', text: 'Hi' }, { role: 'user', text: 'Hello' }], createdAt: 1 }],
  partner: { sessions: [{ id: U(61), date: T, kind: 'scene', ref: 'cafe', title: '☕ Ordering coffee', voiceOnly: false, turns: [{ role: 'user', text: 'A latte please' }], feedback: { score: 7 } as never, createdAt: 1, updatedAt: 1 }], stories: [] },
  hunt: { days: [], uses: [
    { id: U(71), date: Y, phrase: 'to be honest', ref: `answer:${U(11)}`, source: 'daily', level: 'natural', evidence: '', note: '', better: '', question: QY, createdAt: 1 } as never,
    { id: U(72), date: T, phrase: 'to be honest', ref: `retry:${U(13)}`, source: 'retry', level: 'natural', evidence: '', note: '', better: '', question: QT, createdAt: 1 } as never,
    { id: U(73), date: T, phrase: 'keep', ref: `say:${U(99)}`, source: 'say', level: 'natural', evidence: '', note: '', better: '', question: '', createdAt: 1 } as never,
  ], swaps: [] },
  phrases: [
    phrase(U(81), 'mouth-watering', QY, 'answer'),
    phrase(U(82), 'a feast for the eyes', QY, 'suggested'),
    phrase(U(83), 'haggle', 'Listen: At the market', 'listen'),
    phrase(U(84), 'my go-to', 'Added by you', 'manual'),
    phrase(U(85), 'a flat white', 'Role-play: Ordering coffee', 'roleplay'),
    phrase(U(86), 'tasty', QT, 'answer'),
  ],
  activityLog: { [Y]: 2, [T]: 1 },
  speakingLog: { [Y]: 60 },
};

// ---- targets ----
ok('normalizeTargets merges kinds, drops empties / unknown', JSON.stringify(normalizeTargets([{ kind: 'answer', ids: ['a'] }, { kind: 'chat', ids: [] }, { kind: 'answer', ids: ['a', 'b'] }, { kind: 'nope' as never, ids: ['x'] }])) === JSON.stringify([{ kind: 'answer', ids: ['a', 'b'] }]));
const qy = base.questions[0], qt = base.questions[1], qs = base.questions[2];
const ay = dailyAnswers(base.entries, qy);
ok('daily card answers: by question id, builder excluded', ay.map((e) => e.id).join() === [U(11), U(12)].join() && dailyAnswers(base.entries, qt).length === 1);
ok('"answer only" targets: answers, no question', JSON.stringify(dailyDeleteTargets(qy, ay, 'answers')) === JSON.stringify([{ kind: 'answer', ids: [U(11), U(12)] }]));
ok('"whole day" targets: answers + question', JSON.stringify(dailyDeleteTargets(qy, ay, 'day')) === JSON.stringify([{ kind: 'answer', ids: [U(11), U(12)] }, { kind: 'question', ids: [U(1)] }]));
ok('suggested-only card: whole day is just the question', JSON.stringify(dailyDeleteTargets(qs, [], 'day')) === JSON.stringify([{ kind: 'question', ids: [U(3)] }]));
ok('summary (answer only) says question + suggestions stay', /your 2 answers.*1 recording.*suggested answers stay/.test(dailyDeleteSummary(ay, 2, 1, 'answers')), dailyDeleteSummary(ay, 2, 1, 'answers'));
ok('summary (whole day) lists suggested answers and hiding', /2 suggested answers.*hides the question/.test(dailyDeleteSummary(ay, 2, 1, 'day')), dailyDeleteSummary(ay, 2, 1, 'day'));

// ---- answer only ----
const a1 = removeSessions(base, dailyDeleteTargets(qy, ay, 'answers'));
ok('answer only: answers gone, others kept', a1.entries.map((e) => e.id).join() === [U(13), U(14)].join());
ok('answer only: deep upgrades + answer reviews of those answers gone', a1.deepUpgrades.map((x) => x.id).join() === U(22) && a1.answerReviews.length === 0);
ok('answer only: their recordings gone (storage meter drops)', !a1.recordings.some((r) => r.id === U(31)) && a1.recordings.length === 3 && a1.recordings.reduce((n, r) => n + r.bytes, 0) === 9000);
ok('answer only: word-tracker uses from that answer gone', a1.hunt.uses.map((u) => u.id).join() === [U(72), U(73)].join());
ok('answer only: question + suggestions kept, not hidden', a1.questions[0].suggestions?.length === 2 && !a1.questions[0].hidden);
ok('answer only: phrases untouched', a1.phrases.length === base.phrases.length);
ok('deleted answers never come back as reviews', missingAnswerReviews(a1).every((r) => r.answerId !== U(11) && r.answerId !== U(12)));
ok('Progress fluency stats recompute (record gone)', fluencyRecords(base).length === 1 && fluencyRecords(a1).length === 0);

// ---- whole day ----
const d1 = removeSessions(base, dailyDeleteTargets(qy, ay, 'day'));
ok('whole day: question kept but hidden, suggestions removed', d1.questions.length === 3 && d1.questions[0].hidden === true && (d1.questions[0].suggestions || []).length === 0);
ok('whole day: other days untouched', d1.questions[1] === base.questions[1] && d1.questions[2] === base.questions[2]);
ok('whole day: question-linked recordings gone', !d1.recordings.some((r) => r.questionId === U(1)));
const s1 = removeSessions(base, [{ kind: 'question', ids: [U(3)] }]);
ok('suggested-only whole day: card disappears (no answers, no versions)', s1.questions[2].hidden === true && !s1.questions[2].suggestions?.length);

// ---- other tabs ----
const l1 = removeSessions(base, [{ kind: 'listen', ids: [U(41)] }]);
ok('listening drill + its retell recording gone', l1.listens.length === 0 && !l1.recordings.some((r) => r.listeningId === U(41)) && l1.recordings.length === 3);
const c1 = removeSessions(base, [{ kind: 'chat', ids: [U(51)] }, { kind: 'partner', ids: [U(61)] }]);
ok('chat + role-play gone, rest identical', c1.chats.length === 0 && c1.partner.sessions.length === 0 && c1.entries === base.entries && c1.recordings === base.recordings);
ok('unrelated collections keep identity (sync diff stays quiet)', a1.chats === base.chats && a1.listens === base.listens && a1.phrases === base.phrases);
ok('shadowing recordings never touched', [a1, d1, l1, c1].every((x) => x.recordings.some((r) => r.id === U(34))));

// ---- phrases saved only from a session ----
const pAns = phrasesOnlyFrom(base, dailyDeleteTargets(qy, ay, 'answers')).map((p) => p.id);
ok('answer only: offers the answer phrase, not the suggested one (question stays)', pAns.join() === U(81), pAns.join());
const pDay = phrasesOnlyFrom(base, dailyDeleteTargets(qy, ay, 'day')).map((p) => p.id).sort();
ok('whole day: offers answer + suggested phrases', pDay.join() === [U(81), U(82)].join(), pDay.join());
ok('listening drill: offers its "Listen:" phrase', phrasesOnlyFrom(base, [{ kind: 'listen', ids: [U(41)] }]).map((p) => p.id).join() === U(83));
ok('role-play: offers its phrase (emoji title matched)', phrasesOnlyFrom(base, [{ kind: 'partner', ids: [U(61)] }]).map((p) => p.id).join() === U(85));
ok('chat with no phrases: N = 0 (checkbox hidden)', phrasesOnlyFrom(base, [{ kind: 'chat', ids: [U(51)] }]).length === 0);
ok('manual phrases are never offered', ![pAns, pDay].flat().includes(U(84)));
const twin: AppState = { ...base, entries: [...base.entries, entry(U(15), U(9), QY, T)] };
ok('phrase also explained by another session is NOT offered', !phrasesOnlyFrom(twin, dailyDeleteTargets(qy, ay, 'answers')).some((p) => p.id === U(81)));
const withPh = removeSessions(base, [...dailyDeleteTargets(qy, ay, 'answers'), { kind: 'phrase', ids: [U(81)] }]);
ok('ticked: phrase removed along with the answer', !withPh.phrases.some((p) => p.id === U(81)) && withPh.phrases.length === base.phrases.length - 1);
ok('sessionSources lists daily, listen, role-play keys', ['a|' + QY, 'q|' + QY, 'x|Listen: At the market', 'x|Role-play: Ordering coffee'].every((k) => sessionSources(base).has(k)));

// ---- rollback ----
const r1 = restoreSessions(d1, base);
ok('rollback restores entries / upgrades / reviews / recordings / uses / question', JSON.stringify(r1.entries) === JSON.stringify(base.entries) && r1.deepUpgrades.length === 2 && r1.answerReviews.length === 1
  && r1.recordings.length === 4 && r1.hunt.uses.length === 3 && !r1.questions[0].hidden && r1.questions[0].suggestions?.length === 2);
const r2 = restoreSessions(removeSessions(base, [{ kind: 'phrase', ids: [U(81)] }, { kind: 'listen', ids: [U(41)] }, { kind: 'chat', ids: [U(51)] }, { kind: 'partner', ids: [U(61)] }]), base);
ok('rollback restores phrases, drills, chats, role-plays', r2.phrases.length === 6 && r2.listens.length === 1 && r2.chats.length === 1 && r2.partner.sessions.length === 1);
const later = { ...d1, entries: [...d1.entries, entry(U(16), U(2), QT, T)] };
ok('rollback keeps changes made after the delete', restoreSessions(later, base).entries.some((e) => e.id === U(16)) && restoreSessions(later, base).entries.length === 5);

// ---- Today's plan + streak ----
const withPlan0 = { ...base, plans: [] };
const plan = refreshPlan(withPlan0, buildPlan(withPlan0, T), T);
const st0 = { ...base, plans: [plan] };
ok('today\'s question step ticked before delete', questionDoneOn(st0, T) && !!plan.items.find((i) => i.kind === 'question')?.done && plan.questionDone);
const tAns = dailyAnswers(st0.entries, qt);
const del0 = untickAfterDelete(removeSessions(st0, dailyDeleteTargets(qt, tAns, 'answers')), T);
const p1 = del0.plans.find((p) => p.date === T)!;
ok('delete today\'s answer -> today back to "not answered"', !questionDoneOn(del0, T) && !p1.items.find((i) => i.kind === 'question')?.done && !p1.questionDone && /1 question/.test(p1.leftText), p1.leftText);
ok('plan without a matching delete stays identical', untickAfterDelete(removeSessions(st0, [{ kind: 'chat', ids: [U(51)] }]), T).plans[0] === plan);
const pastPlan = { ...plan, date: Y, questionDone: true, streakDay: true, items: plan.items.map((i) => ({ ...i, done: true })) };
const st1 = { ...st0, plans: [pastPlan, plan] };
const del1 = untickAfterDelete(removeSessions(st1, dailyDeleteTargets(qy, ay, 'day')), T);
ok('past day plans are left as they were', del1.plans[0] === pastPlan);
ok('streak stays (activity history kept), no errors', streak(del1).current === streak(st1).current);
ok('IELTS bands recompute without errors', (() => { try { skillBands(removeSessions(base, [{ kind: 'ielts_speaking', ids: [U(1)] }])); return true; } catch { return false; } })());
ok('empty delete is a no-op', removeSessions(base, []) === base);

console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
if (fails) process.exit(1);
