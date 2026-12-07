// Permanent delete on the 4 History tabs (Daily / Answers / Chats / Listening): per-card delete, Daily
// "answer only" vs "whole day", the optional phrases checkbox (ticked + unticked), Select mode bulk delete,
// recordings removed from the private bucket, today back to "not answered", and rollback on failure.
// Seeds its own throwaway sessions (tagged "[del-e2e]") into the test account. Usage:
//   npm run build && npx vite preview --host 127.0.0.1 --port 4173 &
//   TEST_EMAIL=... TEST_PASSWORD=... node scripts/screenshots-delete.mjs                                   # 170-*
//   REAL=1 BASE=https://speakup-daily-ten.vercel.app TEST_EMAIL=... TEST_PASSWORD=... node scripts/screenshots-delete.mjs  # 171-*
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

const BASE = process.env.BASE || 'http://127.0.0.1:4173';
const REAL = process.env.REAL === '1';
const PREFIX = process.env.PREFIX || (REAL ? '171' : '170');
const { TEST_EMAIL, TEST_PASSWORD } = process.env;
if (!TEST_EMAIL || !TEST_PASSWORD) throw new Error('Set TEST_EMAIL and TEST_PASSWORD');
const OUT = process.env.OUT || new URL('../screenshots/', import.meta.url).pathname;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const env = Object.fromEntries(fs.readFileSync(new URL('../.env.local', import.meta.url), 'utf8').split('\n').filter((l) => l.includes('=')).map((l) => [l.split('=')[0], l.slice(l.indexOf('=') + 1).trim()]));
const sb = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY);
const uid = (await sb.auth.signInWithPassword({ email: TEST_EMAIL, password: TEST_PASSWORD })).data.user.id;
const id = () => crypto.randomUUID();
const local = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const today = local(new Date());
const dayAgo = (n) => local(new Date(Date.now() - n * 864e5));
const TAG = '[del-e2e]';
const must = (r, what) => { if (r.error) throw new Error(`${what}: ${r.error.message}`); return r.data; };

// ---------- clean up an earlier run, then seed ----------
async function cleanup() {
  const qs = (await sb.from('daily_questions').select('id').like('question', `${TAG}%`)).data || [];
  const ans = (await sb.from('answers').select('id').like('question', `${TAG}%`)).data || [];
  const recs = (await sb.from('recordings').select('id,path').in('answer_id', ans.map((x) => x.id).concat(['00000000-0000-0000-0000-000000000000']))).data || [];
  if (recs.length) { await sb.storage.from('recordings').remove(recs.map((r) => r.path)); await sb.from('recordings').delete().in('id', recs.map((r) => r.id)); }
  await sb.from('answers').delete().like('question', `${TAG}%`);
  await sb.from('daily_questions').delete().in('id', qs.map((x) => x.id).concat(['00000000-0000-0000-0000-000000000000']));
  await sb.from('chat_sessions').delete().like('question', `${TAG}%`);
  await sb.from('partner_sessions').delete().like('title', `%${TAG}%`);
  const ls = (await sb.from('listening_sessions').select('id').like('topic', `${TAG}%`)).data || [];
  const lrecs = (await sb.from('recordings').select('id,path').in('listening_id', ls.map((x) => x.id).concat(['00000000-0000-0000-0000-000000000000']))).data || [];
  if (lrecs.length) { await sb.storage.from('recordings').remove(lrecs.map((r) => r.path)); await sb.from('recordings').delete().in('id', lrecs.map((r) => r.id)); }
  await sb.from('listening_sessions').delete().like('topic', `${TAG}%`);
  await sb.from('phrases').delete().like('phrase', 'del-e2e %');
  await sb.from('word_hunt_uses').delete().like('phrase', 'del-e2e %');
}
await cleanup();

const S = {}; // ids by name
const files = []; // storage paths we created
async function file(kind, recId, date) {
  const path = `${uid}/${kind}/${date}/${recId}.webm`;
  must(await sb.storage.from('recordings').upload(path, new Blob([new Uint8Array(40000)], { type: 'audio/webm' }), { contentType: 'audio/webm' }), 'upload');
  files.push(path);
  return path;
}
async function question(name, date, text, versions = 0) {
  const q = S[name] = id();
  must(await sb.from('daily_questions').insert({ id: q, user_id: uid, question: `${TAG} ${text}`, question_date: date, topic_name: 'Food & cooking', created_at: `${date}T09:00:00Z` }), 'question');
  for (let i = 0; i < versions; i++) must(await sb.from('suggested_answers').insert({ id: id(), user_id: uid, question_id: q, data: { answer: `Suggested answer ${i + 1} for ${text}`, parts: [{ label: 'Point', text: 'x' }], phrases: [], ideas: {}, createdAt: Date.now() } }), 'version');
  return q;
}
async function answer(name, qName, date, text, { rec = false, upgrade = false, phraseFrom = null, hunt = false } = {}) {
  const a = S[name] = id();
  const qt = `${TAG} ${text}`;
  must(await sb.from('answers').insert({ id: a, user_id: uid, question_id: qName ? S[qName] : null, question: qt, topic_name: 'Food & cooking', answer: `My answer about ${text}, honestly I think it is great.`, answer_date: date, created_at: `${date}T10:00:00Z` }), 'answer');
  if (upgrade) must(await sb.from('answer_upgrades').insert({ id: S[`${name}-up`] = id(), user_id: uid, answer_id: a, data: { band: '6.5', style: 'natural', seconds: 60, createdAt: Date.now() } }), 'upgrade');
  must(await sb.from('answer_reviews').insert({ user_id: uid, answer_id: a, due_at: today }), 'review');
  if (rec) { const r = S[`${name}-rec`] = id(); const path = S[`${name}-path`] = await file('answer', r, date); must(await sb.from('recordings').insert({ id: r, user_id: uid, kind: 'answer', answer_id: a, question_id: qName ? S[qName] : null, path, mime_type: 'audio/webm', duration_seconds: 2, bytes: 40000 }), 'rec'); }
  if (hunt) must(await sb.from('word_hunt_uses').insert({ id: S[`${name}-hunt`] = id(), user_id: uid, hunt_date: date, phrase: `del-e2e use ${name}`, answer_ref: `answer:${a}`, source: 'daily', level: 'natural', evidence: '', note: '', better: '', question: qt }), 'hunt');
  return a;
}
async function phrase(name, p, source, origin) {
  must(await sb.from('phrases').insert({ id: S[name] = id(), user_id: uid, phrase: `del-e2e ${p}`, source, origin, added_date: dayAgo(3), due: today }), 'phrase');
}

// Daily: D1 answer-only (phrases checkbox UNticked); D2 whole day (checkbox TICKED); D3 suggested-only; D5/D6 bulk.
await question('q1', dayAgo(1), 'What dish reminds you of home?', 2);
await answer('a1', 'q1', dayAgo(1), 'What dish reminds you of home?', { rec: true, upgrade: true, hunt: true });
await phrase('p1', 'comfort food', `${TAG} What dish reminds you of home?`, 'answer');
await question('q2', dayAgo(2), 'Do you prefer street food or restaurants?', 1);
await answer('a2', 'q2', dayAgo(2), 'Do you prefer street food or restaurants?', { rec: true, upgrade: true });
await phrase('p2', 'bang for your buck', `${TAG} Do you prefer street food or restaurants?`, 'answer');
await phrase('p2s', 'a hole-in-the-wall place', `${TAG} Do you prefer street food or restaurants?`, 'suggested');
await question('q3', dayAgo(3), 'How often do you cook?', 1);
await question('q5', dayAgo(4), 'What snack do you love?', 1);
await question('q6', dayAgo(5), 'Who cooks in your family?', 1);
// Answers tab: an answer on a separate (older) question.
await question('q4', dayAgo(12), 'Describe your favourite cafe.', 0);
await answer('a4', 'q4', dayAgo(2), 'Describe your favourite cafe.', { rec: true });
// Chats tab: a daily chat + a role-play (single), and another chat + a Discord group (bulk).
for (const [n, q] of [['c1', 'Chat about breakfast'], ['c2', 'Chat about dinner']]) {
  must(await sb.from('chat_sessions').insert({ id: S[n] = id(), user_id: uid, topic_name: 'Food & cooking', question: `${TAG} ${q}`, session_date: dayAgo(1) }), 'chat');
  must(await sb.from('chat_messages').insert([{ user_id: uid, session_id: S[n], position: 0, role: 'model', text: 'What did you eat?' }, { user_id: uid, session_id: S[n], position: 1, role: 'user', text: 'Pho with my family.' }]), 'msgs');
}
for (const [n, kind, title] of [['ps1', 'scene', `☕ Ordering coffee ${TAG}`], ['ps2', 'discord', `Weekend plans ${TAG}`]]) {
  must(await sb.from('partner_sessions').insert({ id: S[n] = id(), user_id: uid, session_date: dayAgo(1), kind, ref: 'cafe', title, voice_only: false, turns: [{ role: 'ai', text: 'Hi!' }, { role: 'user', text: 'A latte please.' }], feedback: { score: 7, summary: 'ok', goalMet: true, phrasesUsed: [], phrasesMissed: [], fixes: [], nextTimeTry: 'Ask for oat milk.' } }), 'partner');
}
// Listening tab: L1 single (has a retell recording + a "Listen:" phrase -> checkbox shown, left unticked), L2/L3 bulk.
const drill = (t) => ({ title: `${TAG} ${t}`, lines: [{ speaker: 'Sam', text: 'Two coffees please.' }, { speaker: 'Mia', text: 'Sure, anything else?' }], questions: [], phrases: [] });
for (const [n, t] of [['l1', 'At the bakery'], ['l2', 'At the station'], ['l3', 'At the gym']]) {
  must(await sb.from('listening_sessions').insert({ id: S[n] = id(), user_id: uid, topic: `${TAG} Food`, accent: 'US', speed: 1, level: 'B1', drill: drill(t), session_date: dayAgo(1) }), 'listen');
}
{ const r = S['l1-rec'] = id(); const path = S['l1-path'] = await file('retell', r, dayAgo(1)); must(await sb.from('recordings').insert({ id: r, user_id: uid, kind: 'retell', listening_id: S.l1, path, mime_type: 'audio/webm', duration_seconds: 2, bytes: 40000 }), 'lrec'); }
await phrase('pl1', 'a sourdough loaf', `Listen: ${TAG} At the bakery`, 'listen');
console.log('seeded', Object.keys(S).length, 'ids,', files.length, 'files');

// ---------- browser ----------
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && !/Couldn't delete|Failed to load resource|net::ERR_FAILED|Delete: /.test(m.text()) && errors.push(m.text()));
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
let failRpc = false;
await page.setRequestInterception(true);
page.on('request', (r) => { if (failRpc && r.url().includes('/rpc/delete_my_sessions')) { failRpc = false; r.abort('failed'); } else r.continue(); });

const results = [];
const ok = (name, cond, extra = '') => { results.push(`${cond ? 'PASS' : 'FAIL'} ${name}${extra ? ` (${extra})` : ''}`); console.log(results.at(-1)); };
const waitText = (t, timeout = 60000) => page.waitForFunction((x) => document.body.innerText.toLowerCase().includes(x.toLowerCase()), { timeout }, t);
const bodyHas = (t) => page.evaluate((x) => document.body.innerText.toLowerCase().includes(x.toLowerCase()), t);
const tap = (sel) => page.$eval(sel, (e) => { e.scrollIntoView({ block: 'center' }); e.click(); });
const txt = (sel) => page.$eval(sel, (e) => e.textContent.trim()).catch(() => '');
const has = (sel) => page.$(sel).then((x) => !!x);
const card = (sid) => `[data-testid="history-card"][data-session="${sid}"]`;
const noHScroll = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
const shot = async (name) => { await sleep(400); await page.screenshot({ path: `${OUT}${PREFIX}-${name}.png` }); console.log('saved', name); };
const saved = () => page.waitForFunction(() => document.documentElement.dataset.saving === '0', { timeout: 30000 }).catch(() => {});
const rows = async (t, col, v) => ((await sb.from(t).select(col).eq(col, v)).data || []).length;
const fileExists = async (path) => { const dir = path.slice(0, path.lastIndexOf('/')); const name = path.slice(path.lastIndexOf('/') + 1); return ((await sb.storage.from('recordings').list(dir, { search: name })).data || []).some((f) => f.name === name); };
const openTab = async (tab) => {
  await page.goto(`${BASE}/history${tab === 'answers' ? '' : `?tab=${tab}`}`, { waitUntil: 'networkidle0' });
  await page.waitForFunction(() => document.querySelector('[data-testid="history-card"]') || /No .* yet|match/.test(document.body.innerText), { timeout: 30000 });
  await sleep(300);
};
const dialog = () => page.waitForSelector('[data-testid="confirm-dialog"]', { timeout: 5000 });
const confirmOk = async () => { await tap('[data-testid="confirm-ok"]'); await page.waitForSelector('[data-testid="confirm-dialog"]', { hidden: true }); };
const toastText = () => page.waitForSelector('[data-testid="toast"]', { timeout: 15000 }).then(() => txt('[data-testid="toast"]'));
const storageLine = async () => { await page.goto(`${BASE}/settings`, { waitUntil: 'networkidle0' }); await page.waitForSelector('[data-testid="storage-line"]', { timeout: 30000 }); const t = await txt('[data-testid="storage-line"]'); return { t, n: parseInt(/Recordings: (\d+)/.exec(t)?.[1] || '-1', 10) }; };

try {
  await page.goto(BASE, { waitUntil: 'networkidle0' });
  await page.evaluate((real) => { localStorage.clear(); if (!real) localStorage.setItem('speakup.demo', '1'); localStorage.setItem('speakup.todayMode', 'daily'); }, REAL);
  await page.reload({ waitUntil: 'networkidle0' });
  await waitText('Sign in to keep your practice saved');
  await page.type('#email', TEST_EMAIL);
  await page.type('#password', TEST_PASSWORD);
  await page.click('form button.btn-primary');
  await waitText('Answer builder', 30000);
  if (await bodyHas('We found practice saved')) await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent.includes('Not now'))?.click());
  // Today's question (generated on first open of the day) + an answer to it, for the "back to not answered" check.
  await page.waitForFunction(() => document.querySelector('p.text-xl'), { timeout: 120000 });
  await sleep(1500); await saved();
  const tq = (await sb.from('daily_questions').select('id,question').eq('question_date', today).order('created_at', { ascending: false }).limit(1)).data?.[0];
  ok('today\'s question exists', !!tq, tq?.question);
  S.qt = tq.id;
  must(await sb.from('answers').insert({ id: S.at = id(), user_id: uid, question_id: tq.id, question: tq.question, topic_name: 'Food & cooking', answer: 'Today I had pho for breakfast.', answer_date: today }), 'today answer');
  const st0 = await storageLine();
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle0' });
  await page.waitForSelector('[data-testid="plan-item"][data-kind="question"]', { timeout: 30000 });
  await page.waitForFunction(() => document.querySelector('[data-testid="plan-item"][data-kind="question"]')?.dataset.done === '1', { timeout: 15000 }).catch(() => {});
  ok('today: plan "question" step ticked before the delete', (await page.$eval('[data-testid="plan-item"][data-kind="question"]', (e) => e.dataset.done)) === '1');
  await saved();

  // ===== Daily tab =====
  await openTab('daily');
  ok('daily: seeded cards listed with a trash button each', (await has(`${card(S.q1)} [data-testid="session-delete"]`)) && (await has(`${card(S.q2)} [data-testid="session-delete"]`)) && (await has(`${card(S.q3)} [data-testid="session-delete"]`)));
  ok('daily: no horizontal scroll at 390px', await noHScroll());
  await shot('1-daily');

  // D1: "Delete my answer", phrases checkbox shown but left unticked
  await tap(`${card(S.q1)} [data-testid="session-delete"]`);
  await dialog();
  const ch1 = await page.$$eval('[data-testid="confirm-choice"]', (els) => els.map((e) => e.dataset.id));
  ok('daily popup: "Delete my answer" + "Delete this whole day"', ch1.join() === 'answers,day', ch1.join());
  ok('popup says saved phrases stay', /Saved phrases stay in your reviews/.test(await txt('#confirm-body')));
  ok('answer-only detail: question + suggested answers stay', /question and its suggested answers stay/.test(await txt('[data-testid="confirm-detail"]')), await txt('[data-testid="confirm-detail"]'));
  const cb1 = await txt('[data-testid="confirm-checkbox"]');
  ok('phrases checkbox shown with N, unticked by default', /Also remove phrases saved from this session \(1\)/.test(cb1) && !(await page.$eval('[data-testid="confirm-checkbox"] input', (e) => e.checked)), cb1);
  ok('popup fits 390px', await page.$eval('[data-testid="confirm-dialog"]', (e) => e.getBoundingClientRect().right <= window.innerWidth + 1));
  await shot('2-daily-popup');
  await confirmOk();
  ok('optimistic: answer gone from the card at once', !(/🎙️ Answered/.test(await txt(card(S.q1)))) && /suggested/.test(await txt(card(S.q1))), await txt(card(S.q1)));
  ok('success toast', /Deleted/.test(await toastText()));
  await saved(); await sleep(800);
  ok('DB: answer, upgrade, review, recording row gone', (await rows('answers', 'id', S.a1)) + (await rows('answer_upgrades', 'id', S['a1-up'])) + (await rows('answer_reviews', 'answer_id', S.a1)) + (await rows('recordings', 'id', S['a1-rec'])) === 0);
  ok('storage: the answer recording file is gone', !(await fileExists(S['a1-path'])));
  ok('DB: word-tracker use from that answer gone', (await rows('word_hunt_uses', 'id', S['a1-hunt'])) === 0);
  ok('DB: question + 2 suggested answers kept, not hidden', (await rows('daily_questions', 'id', S.q1)) === 1 && ((await sb.from('suggested_answers').select('id').eq('question_id', S.q1)).data || []).length === 2 && !(await sb.from('daily_questions').select('hidden').eq('id', S.q1).single()).data.hidden);
  ok('unticked: phrase saved from it is kept', (await rows('phrases', 'id', S.p1)) === 1);

  // D2: "Delete this whole day" with the phrases checkbox ticked (answer + suggested phrase = 2)
  await tap(`${card(S.q2)} [data-testid="session-delete"]`);
  await dialog();
  await page.$eval('[data-testid="confirm-choice"][data-id="day"] input', (e) => e.click());
  await sleep(150);
  ok('whole-day detail lists suggested answer + hides the question', /1 suggested answer.*hides the question/.test(await txt('[data-testid="confirm-detail"]')), await txt('[data-testid="confirm-detail"]'));
  const cb2 = await txt('[data-testid="confirm-checkbox"]');
  ok('whole day: checkbox counts answer + suggested phrases (2)', /\(2\)/.test(cb2), cb2);
  await page.$eval('[data-testid="confirm-checkbox"] input', (e) => e.click());
  await shot('3-whole-day-ticked');
  await confirmOk();
  ok('whole day: card disappears', !(await has(card(S.q2))));
  await toastText(); await saved(); await sleep(800);
  ok('DB: answer + upgrade + review + recording + suggested version gone', (await rows('answers', 'id', S.a2)) + (await rows('answer_upgrades', 'id', S['a2-up'])) + (await rows('answer_reviews', 'answer_id', S.a2)) + (await rows('recordings', 'id', S['a2-rec'])) === 0 && ((await sb.from('suggested_answers').select('id').eq('question_id', S.q2)).data || []).length === 0);
  ok('storage: whole-day recording file gone', !(await fileExists(S['a2-path'])));
  ok('DB: question kept but hidden (Today/plan never break)', (await sb.from('daily_questions').select('hidden').eq('id', S.q2).single()).data?.hidden === true);
  ok('ticked: both phrases saved only from that day removed', (await rows('phrases', 'id', S.p2)) + (await rows('phrases', 'id', S.p2s)) === 0);

  // D3: suggested-only card -> only "whole day", no phrases checkbox (N = 0)
  await tap(`${card(S.q3)} [data-testid="session-delete"]`);
  await dialog();
  const ch3 = await page.$$eval('[data-testid="confirm-choice"]', (els) => els.map((e) => e.dataset.id));
  ok('suggested-only card: only "Delete this whole day"', ch3.join() === 'day', ch3.join());
  ok('N = 0: no phrases checkbox', !(await has('[data-testid="confirm-checkbox"]')));
  await tap('[data-testid="confirm-cancel"]');
  ok('cancel keeps the card', await has(card(S.q3)));

  // Today's answer -> "Delete my answer" -> Today back to "not answered"
  await tap(`${card(S.qt)} [data-testid="session-delete"]`);
  await dialog(); await confirmOk(); await toastText(); await saved(); await sleep(800);
  ok('today: answer row deleted', (await rows('answers', 'id', S.at)) === 0);
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle0' });
  await page.waitForSelector('[data-testid="plan-item"][data-kind="question"]', { timeout: 30000 });
  await saved(); await sleep(1000);
  ok('today: plan "question" step unticked again', (await page.$eval('[data-testid="plan-item"][data-kind="question"]', (e) => e.dataset.done)) === '0');
  const dp = (await sb.from('daily_plans').select('question_done,left_text').eq('plan_date', today).single()).data;
  ok('today: saved plan (what reminders read) says question not done', dp?.question_done === false && /1 question/.test(dp?.left_text || ''), JSON.stringify(dp));
  ok('today: question still there, answer box back', (await bodyHas(tq.question)) && !(await bodyHas('Your answer was saved')), '');
  await shot('4-today-not-answered');

  // Bulk on Daily: q5 + q6
  await openTab('daily');
  await tap('[data-testid="select-mode"]');
  ok('select mode: checkboxes, trash buttons hidden', (await page.$$('[data-testid="select-item"]')).length > 0 && !(await has('[data-testid="session-delete"]')));
  await tap(`${card(S.q5)} [data-testid="select-item"]`);
  await tap(`${card(S.q6)} [data-testid="select-item"]`);
  ok('"Delete selected (2)"', /Delete selected \(2\)/.test(await txt('[data-testid="delete-selected"]')), await txt('[data-testid="delete-selected"]'));
  ok('select bar: no horizontal scroll', await noHScroll());
  await shot('5-daily-select');
  await tap('[data-testid="delete-selected"]');
  await dialog();
  ok('bulk popup: one confirm for 2 days', /Delete 2 days permanently/.test(await txt('#confirm-title')), await txt('#confirm-title'));
  await confirmOk(); await toastText(); await saved(); await sleep(600);
  ok('bulk: both cards gone, select mode closed', !(await has(card(S.q5))) && !(await has(card(S.q6))) && !(await has('[data-testid="select-bar"]')));
  ok('bulk DB: both hidden + versions gone', ((await sb.from('daily_questions').select('id').in('id', [S.q5, S.q6]).eq('hidden', true)).data || []).length === 2 && ((await sb.from('suggested_answers').select('id').in('question_id', [S.q5, S.q6])).data || []).length === 0);

  // ===== Answers tab =====
  await openTab('answers');
  ok('answers: card has a trash button', await has(`${card(S.a4)} [data-testid="session-delete"]`));
  ok('answers: no horizontal scroll', await noHScroll());
  await tap(`${card(S.a4)} [data-testid="session-delete"]`);
  await dialog();
  ok('answers popup says what goes (recording too)', /upgrades, feedback and review schedule, plus 1 recording/.test(await txt('#confirm-body')), await txt('#confirm-body'));
  await shot('6-answers-popup');
  await confirmOk(); await toastText(); await saved(); await sleep(600);
  ok('answers: card gone; row, recording row and file gone', !(await has(card(S.a4))) && (await rows('answers', 'id', S.a4)) === 0 && (await rows('recordings', 'id', S['a4-rec'])) === 0 && !(await fileExists(S['a4-path'])));

  // Rollback: the delete request fails -> error toast, card comes back, nothing removed
  await openTab('chats');
  ok('chats: daily chat + role-play listed with trash', (await has(`${card(S.c1)} [data-testid="session-delete"]`)) && (await has(`${card(S.ps1)} [data-testid="session-delete"]`)));
  ok('chats: no horizontal scroll', await noHScroll());
  failRpc = true;
  await tap(`${card(S.c1)} [data-testid="session-delete"]`);
  await dialog(); await confirmOk();
  const errT = await page.waitForSelector('[data-testid="toast"][data-kind="error"]', { timeout: 15000 }).then(() => txt('[data-testid="toast"][data-kind="error"]'));
  ok('rollback: error toast', /Couldn't delete.*Nothing was removed/.test(errT), errT);
  await page.waitForSelector(card(S.c1), { timeout: 5000 }).catch(() => {});
  ok('rollback: card back in the list, row still in the DB', (await has(card(S.c1))) && (await rows('chat_sessions', 'id', S.c1)) === 1);
  await shot('7-rollback');
  await sleep(7500); // let the error toast go

  // Chats: single delete of the daily chat, then bulk chat + Discord group
  await tap(`${card(S.c1)} [data-testid="session-delete"]`);
  await dialog(); await confirmOk(); await toastText(); await saved(); await sleep(600);
  ok('chats: chat + its messages gone', !(await has(card(S.c1))) && (await rows('chat_sessions', 'id', S.c1)) === 0 && (await rows('chat_messages', 'session_id', S.c1)) === 0);
  await tap(`${card(S.ps1)} [data-testid="session-delete"]`);
  await dialog(); await confirmOk(); await toastText(); await saved(); await sleep(600);
  ok('chats: role-play gone', !(await has(card(S.ps1))) && (await rows('partner_sessions', 'id', S.ps1)) === 0);
  await tap('[data-testid="select-mode"]');
  await tap(`${card(S.c2)} [data-testid="select-item"]`);
  await tap(`${card(S.ps2)} [data-testid="select-item"]`);
  await tap('[data-testid="delete-selected"]');
  await dialog();
  ok('chats bulk popup', /Delete 2 chats permanently/.test(await txt('#confirm-title')));
  await confirmOk(); await toastText(); await saved(); await sleep(600);
  ok('chats bulk: chat + Discord group gone', (await rows('chat_sessions', 'id', S.c2)) + (await rows('partner_sessions', 'id', S.ps2)) === 0 && !(await has(card(S.c2))));

  // ===== Listening tab =====
  await openTab('listening');
  ok('listening: drill card with trash', await has(`${card(S.l1)} [data-testid="session-delete"]`));
  ok('listening: no horizontal scroll', await noHScroll());
  await tap(`${card(S.l1)} [data-testid="session-delete"]`);
  await dialog();
  ok('listening popup: recording + checkbox (1) unticked', /plus 1 recording/.test(await txt('#confirm-body')) && /\(1\)/.test(await txt('[data-testid="confirm-checkbox"]')) && !(await page.$eval('[data-testid="confirm-checkbox"] input', (e) => e.checked)));
  await shot('8-listening-popup');
  await confirmOk(); await toastText(); await saved(); await sleep(600);
  ok('listening: drill + retell recording row + file gone, phrase kept (unticked)', !(await has(card(S.l1))) && (await rows('listening_sessions', 'id', S.l1)) === 0 && (await rows('recordings', 'id', S['l1-rec'])) === 0 && !(await fileExists(S['l1-path'])) && (await rows('phrases', 'id', S.pl1)) === 1);
  await tap('[data-testid="select-mode"]');
  await tap(`${card(S.l2)} [data-testid="select-item"]`);
  await tap(`${card(S.l3)} [data-testid="select-item"]`);
  await shot('9-listening-select');
  await tap('[data-testid="delete-selected"]');
  await dialog(); await confirmOk(); await toastText(); await saved(); await sleep(600);
  ok('listening bulk: both drills gone', (await rows('listening_sessions', 'id', S.l2)) + (await rows('listening_sessions', 'id', S.l3)) === 0 && !(await has(card(S.l2))) && !(await has(card(S.l3))));

  // Storage meter + Progress / IELTS still fine after reload
  const st1 = await storageLine();
  ok('storage meter went down by the 4 deleted recordings', st1.n === st0.n - 4 + 0, `${st0.t} -> ${st1.t}`);
  await page.goto(`${BASE}/progress`, { waitUntil: 'networkidle0' }); await sleep(1500);
  ok('Progress renders after deletes', !(await bodyHas('Something went wrong')) && (await bodyHas('Progress')));
  await page.goto(`${BASE}/ielts`, { waitUntil: 'networkidle0' }); await sleep(1500);
  ok('IELTS Hub renders after deletes', await has('[data-testid="ielts-listening-card"]'));
  await page.goto(`${BASE}/replay`, { waitUntil: 'networkidle0' }); await sleep(1000);
  ok('Replay works (hidden days not offered)', !(await bodyHas('Do you prefer street food or restaurants?')));
  ok('No page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
} catch (e) {
  ok('run finished', false, e.message);
  await page.screenshot({ path: `${OUT}${PREFIX}-error.png` }).catch(() => {});
} finally {
  await cleanup().catch(() => {});
  await browser.close();
}
const failed = results.filter((r) => r.startsWith('FAIL'));
console.log(failed.length ? `\n${failed.length} FAILED` : '\nALL PASSED');
process.exit(failed.length ? 1 : 0);
