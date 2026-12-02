// IELTS Reading (module 3): Hub Reading card, setup (track toggle, passage list, random unpractised, timed/untimed,
// history), split-screen workspace (passage A-D, highlighter, countdown + pause + overtime, answered counter, all 4
// question types incl. gap-fill word-limit warning), review (score, band, by type, click-to-highlight evidence,
// paraphrase map, Ask why), Supabase rows, Hub (3-skill overall) + Progress + plan hook, desktop split-screen.
// Usage:
//   npm run build && npx vite preview --host 127.0.0.1 --port 4173 &
//   TEST_EMAIL=... TEST_PASSWORD=... node scripts/screenshots-reading.mjs                     # demo AI  (150-*)
//   REAL=1 BASE=https://speakup-daily-ten.vercel.app TEST_EMAIL=... TEST_PASSWORD=... node scripts/screenshots-reading.mjs  # 151-*
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import { execSync } from 'node:child_process';
import { createClient } from '@supabase/supabase-js';

const BASE = process.env.BASE || 'http://127.0.0.1:4173';
const REAL = process.env.REAL === '1';
const PREFIX = process.env.PREFIX || (REAL ? '151' : '150');
const { TEST_EMAIL, TEST_PASSWORD } = process.env;
if (!TEST_EMAIL || !TEST_PASSWORD) throw new Error('Set TEST_EMAIL and TEST_PASSWORD');
const OUT = process.env.OUT || new URL('../screenshots/', import.meta.url).pathname;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const env = Object.fromEntries(fs.readFileSync(new URL('../.env.local', import.meta.url), 'utf8').split('\n').filter((l) => l.includes('=')).map((l) => [l.split('=')[0], l.slice(l.indexOf('=') + 1).trim()]));
const sb = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY);
await sb.auth.signInWithPassword({ email: TEST_EMAIL, password: TEST_PASSWORD });
// EL's bank, for the right answers and evidence quotes.
execSync(`npx esbuild ${new URL('../src/lib/ieltsReading.ts', import.meta.url).pathname} --format=esm --outfile=/tmp/el-reading.mjs --log-level=error`);
const { IELTS_READING_PASSAGES: BANK } = await import('/tmp/el-reading.mjs');
const P = (id) => BANK.find((p) => p.id === id);

const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('dialog', (d) => d.accept());
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const aiCalls = [];
page.on('request', (r) => {
  if (!r.url().includes('/functions/v1/ai') || r.method() !== 'POST') return;
  aiCalls.push((r.postData() || '').includes('IELTS Reading coach') ? 'ielts-reading-explain' : 'other');
});
await page.evaluateOnNewDocument(() => { window.__aiTasks = []; });
const tasks = () => (REAL ? Promise.resolve([...aiCalls]) : page.evaluate(() => [...window.__aiTasks]));

const results = [];
const ok = (name, cond, extra = '') => { results.push(`${cond ? 'PASS' : 'FAIL'} ${name}${extra ? ` (${extra})` : ''}`); console.log(results.at(-1)); };
const clickText = async (text, scope = 'button, a') => {
  const done = await page.evaluate((t, sel) => {
    const el = [...document.querySelectorAll(sel)].find((b) => b.textContent.trim().includes(t) && !b.disabled);
    if (el) { el.scrollIntoView({ block: 'center' }); el.click(); return true; }
    return false;
  }, text, scope);
  if (!done) throw new Error(`Could not click "${text}"`);
};
const waitText = (t, timeout = 60000) => page.waitForFunction((x) => document.body.innerText.toLowerCase().includes(x.toLowerCase()), { timeout }, t);
const bodyHas = (t) => page.evaluate((x) => document.body.innerText.toLowerCase().includes(x.toLowerCase()), t);
const count = (sel) => page.evaluate((s) => document.querySelectorAll(s).length, sel);
const txt = (sel) => page.$eval(sel, (e) => e.innerText.replace(/\s+/g, ' ').trim()).catch(() => '');
const pressed = (testId) => page.evaluate((id) => [...document.querySelectorAll(`[data-testid="${id}"] button[aria-pressed="true"]`)].map((b) => b.textContent.trim()), testId);
const clickChip = (testId, label) => page.evaluate((id, l) => { const b = [...document.querySelectorAll(`[data-testid="${id}"] button`)].find((x) => x.textContent.trim().startsWith(l)); b.scrollIntoView({ block: 'center' }); b.click(); }, testId, label);
const shot = async (name) => { await sleep(500); await page.screenshot({ path: `${OUT}${name}.png`, fullPage: true }); console.log('saved', name); };
const shotSel = async (name, sel) => {
  await sleep(400);
  const el = await page.$(sel);
  if (!el) { await page.screenshot({ path: `${OUT}${name}.png`, fullPage: true }); return; }
  await el.evaluate((e) => e.scrollIntoView({ block: 'start' }));
  await el.screenshot({ path: `${OUT}${name}.png` });
  console.log('saved', name);
};
const noHScroll = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
const visible = (sel) => page.$eval(sel, (e) => !!(e.offsetWidth || e.offsetHeight)).catch(() => false);
const roundIelts = (a) => { const w = Math.floor(a), f = a - w; return f >= 0.75 ? w + 1 : f >= 0.25 ? w + 0.5 : w; };

/** Answers question i (0-based, in passage order) of the open passage; right=false picks a wrong option. */
async function answer(p, i, right, gapText) {
  const q = p.questions[i];
  const sel = `[data-testid="reading-q"][data-qid="${q.id}"]`;
  if (q.type === 'tfng') {
    const want = right ? q.answer : ['TRUE', 'FALSE', 'NOT GIVEN'].find((x) => x !== q.answer);
    await page.evaluate((s, w) => [...document.querySelectorAll(`${s} [data-testid="q-tfng-option"]`)].find((b) => b.textContent.trim() === w).click(), sel, want);
  } else if (q.type === 'mcq') {
    const want = right ? q.answer : q.options.find((x) => x !== q.answer);
    await page.evaluate((s, w) => [...document.querySelectorAll(`${s} label`)].find((l) => l.textContent.trim() === w).querySelector('input').click(), sel, want);
  } else if (q.type === 'heading') {
    await page.select(`${sel} select`, right ? q.answer : q.options.find((x) => x !== q.answer));
  } else {
    await page.$eval(`${sel} input`, (e) => { e.scrollIntoView({ block: 'center' }); e.focus(); e.select(); });
    await page.keyboard.press('Backspace');
    await page.type(`${sel} input`, gapText ?? (right ? q.answer : 'wrongword'));
  }
}
/** Selects chars [a, b) of paragraph `pid` and presses Highlight. */
async function highlight(pid, a, b) {
  await page.evaluate((id, s, e) => {
    const el = document.querySelector(`[data-para="${id}"]`);
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const at = (off) => { let n, pos = 0; w.currentNode = el; while ((n = w.nextNode())) { if (off <= pos + n.length) return [n, off - pos]; pos += n.length; } };
    const r = document.createRange(); r.setStart(...at(s)); r.setEnd(...at(e));
    const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r);
  }, pid, a, b);
  await page.waitForSelector('[data-testid="reading-highlight-btn"]:not([disabled])', { timeout: 5000 });
  await page.$eval('[data-testid="reading-highlight-btn"]', (e) => e.click());
  await sleep(200);
}

try {
  await page.goto(BASE, { waitUntil: 'networkidle0' });
  await page.evaluate((real) => { localStorage.clear(); if (!real) localStorage.setItem('speakup.demo', '1'); }, REAL);
  await page.reload({ waitUntil: 'networkidle0' });
  await waitText('Sign in to keep your practice saved');
  await page.type('#email', TEST_EMAIL);
  await page.type('#password', TEST_PASSWORD);
  await page.click('form button.btn-primary');
  await waitText('Answer builder', 30000);
  if (await bodyHas('We found practice saved')) await clickText('Not now').catch(() => {});
  const before = (await sb.from('ielts_reading_sessions').select('id')).data?.length || 0;

  // ---- Hub ----
  await page.evaluate(() => [...document.querySelectorAll('nav a')].find((a) => a.getAttribute('href') === '/ielts').click());
  await page.waitForSelector('[data-testid="ielts-reading-card"]', { timeout: 15000 });
  ok('hub: Reading card live, only Listening coming next', (await count('[data-testid^="coming-"]')) === 1 && !!(await page.$('[data-testid="coming-listening"]')) && !!(await page.$('[data-testid="hub-reading-start"]')));
  await clickChip('ielts-goal', 'Academic');
  await sleep(1200);
  ok('hub: launch button follows the track', /Academic/.test(await txt('[data-testid="hub-reading-start"]')));
  await page.click('[data-testid="hub-reading-start"]');
  await page.waitForSelector('[data-testid="reading-setup"]');

  // ---- Setup ----
  ok('setup: defaults to the Hub track (Academic) + Timed', (await pressed('reading-track')).join() === 'Academic' && (await pressed('reading-timing')).join() === 'Timed');
  const acadIds = await page.$$eval('[data-testid="reading-passage"]', (els) => els.map((e) => e.dataset.id));
  ok('setup: 4 Academic passages with topic, words, minutes', acadIds.length === 4 && acadIds.every((x) => x.startsWith('acad-')) && /\d+ words · 10 min · 6 questions/.test(await txt('[data-testid="reading-passage"]')));
  await clickChip('reading-track', 'General');
  await sleep(200);
  const genIds = await page.$$eval('[data-testid="reading-passage"]', (els) => els.map((e) => e.dataset.id));
  ok('setup: toggle to General Training -> 4 general passages (8 min)', genIds.length === 4 && genIds.every((x) => x.startsWith('gen-')) && /8 min/.test(await txt('[data-testid="reading-passage"]')));
  await clickChip('reading-track', 'Academic');
  ok('setup: no horizontal scroll at 390px', await noHScroll());
  await shot(`${PREFIX}-1-setup`);

  // ---- Workspace (Academic, timed) ----
  const naps = P('acad-naps');
  await page.click('[data-testid="reading-passage"][data-id="acad-naps"]');
  await page.waitForSelector('[data-testid="reading-timer"]');
  ok('workspace: 10:00 countdown, 0 / 6 answered', /^(10:00|9:5\d)$/.test(await txt('[data-testid="reading-timer"]')) && (await txt('[data-testid="reading-progress"]')) === '0 / 6 answered', await txt('[data-testid="reading-timer"]'));
  ok('workspace: paragraphs A-D', (await page.$$eval('[data-testid="reading-para"]', (e) => e.map((x) => x.dataset.id).join(''))) === 'ABCD');
  ok('mobile: tabs, passage shown, questions hidden', (await visible('[data-testid="reading-tabs"]')) && (await visible('[data-testid="reading-passage-view"]')) && !(await visible('[data-testid="reading-questions"]')));
  ok('mobile workspace: no horizontal scroll', await noHScroll());
  await page.click('[data-testid="reading-pause"]');
  const t1 = await txt('[data-testid="reading-timer"]'); await sleep(2200);
  ok('pause freezes the timer', (await txt('[data-testid="reading-timer"]')) === t1 && /Resume/.test(await txt('[data-testid="reading-pause"]')));
  await page.click('[data-testid="reading-pause"]'); await sleep(2200);
  ok('resume runs it again', (await txt('[data-testid="reading-timer"]')) !== t1);

  // Highlighter
  await highlight('B', 0, 40);
  const hl1 = await page.$$eval('[data-testid="user-hl"]', (e) => e.map((x) => x.textContent).join(''));
  ok('highlight a selection', hl1 === naps.paragraphs[1].text.slice(0, 40), hl1);
  await highlight('B', 30, 70);
  ok('overlapping highlight merges', (await count('[data-testid="user-hl"]')) === 1 && (await page.$eval('[data-testid="user-hl"]', (e) => e.textContent)) === naps.paragraphs[1].text.slice(0, 70));
  await page.$eval('[data-testid="user-hl"]', (e) => e.click()); await sleep(200);
  ok('tap a highlight removes it', (await count('[data-testid="user-hl"]')) === 0);
  await highlight('A', 0, 50); await highlight('C', 10, 60);
  ok('two highlights in two paragraphs', (await count('[data-testid="user-hl"]')) === 2);
  await shotSel(`${PREFIX}-2-highlight`, '[data-testid="reading-passage-view"]');
  await page.$eval('[data-testid="reading-clear-hl"]', (e) => e.click()); await sleep(200);
  ok('Clear highlights', (await count('[data-testid="user-hl"]')) === 0);
  await highlight('D', 0, 45);

  // Questions: 4 right (gap, mcq, tfng q5, heading) + 2 wrong TFNG (q1, q4)
  await page.click('[data-testid="reading-tab-questions"]');
  await page.waitForSelector('[data-testid="reading-questions"]', { visible: true });
  ok('all 4 question types render (TFNG pills, MCQ radios, heading select, gap input)', (await count('[data-testid="q-tfng-option"]')) === 9 && (await count('[data-testid="q-mcq-option"]')) === naps.questions.find((q) => q.type === 'mcq').options.length && (await count('[data-testid="q-heading-select"]')) === 1 && (await count('[data-testid="q-gap-input"]')) === 1);
  const gi = naps.questions.findIndex((q) => q.type === 'gap');
  ok('gap shows the word limit', (await txt('[data-testid="gap-limit"]')) === naps.questions[gi].wordLimit);
  await answer(naps, gi, true, 'far too many words');
  ok('gap: live warning over the word limit', await visible('[data-testid="gap-warning"]'));
  await shotSel(`${PREFIX}-3-gap-warning`, `[data-testid="reading-q"][data-qid="${naps.questions[gi].id}"]`);
  await answer(naps, gi, true);
  ok('gap: warning clears within the limit', !(await page.$('[data-testid="gap-warning"]')));
  for (let i = 0; i < 6; i++) if (i !== gi) await answer(naps, i, !(i === 0 || i === 3));
  ok('TFNG pill pressed state', (await count('[data-testid="q-tfng-option"][aria-pressed="true"]')) === 3);
  ok('progress: 6 / 6 answered', (await txt('[data-testid="reading-progress"]')) === '6 / 6 answered');
  ok('questions tab: no horizontal scroll', await noHScroll());
  await shot(`${PREFIX}-4-questions`);

  // Overtime: shift the clock 11 minutes -> red +mm:ss, still editable
  await page.evaluate(() => { const o = Date.now.bind(Date); Date.now = () => o() + 11 * 60000; });
  await sleep(1300);
  ok('overtime shows +time in red and does not lock', (await page.$eval('[data-testid="reading-timer"]', (e) => e.dataset.over)) === '1' && /^\+\d+:\d\d$/.test(await txt('[data-testid="reading-timer"]')) && !(await page.$eval('[data-testid="q-gap-input"]', (e) => e.disabled)), await txt('[data-testid="reading-timer"]'));
  await shotSel(`${PREFIX}-5-overtime`, 'section.sticky');

  // ---- Submit + review ----
  await page.click('[data-testid="reading-submit"]');
  await page.waitForSelector('[data-testid="reading-score"]');
  ok('review: 4 / 6, band 6.5 (academic curve), saved', (await txt('[data-testid="reading-score"]')) === '4 / 6' && (await txt('[data-testid="reading-band"]')) === '6.5' && !!(await page.$('[data-testid="reading-saved"]')), `${await txt('[data-testid="reading-score"]')} ${await txt('[data-testid="reading-band"]')}`);
  ok('review: accuracy by type', /TFNG 1\/3/.test(await txt('[data-testid="reading-bytype"]')) && /Gap-fill 1\/1/.test(await txt('[data-testid="reading-bytype"]')) && /MCQ 1\/1/.test(await txt('[data-testid="reading-bytype"]')) && /Headings 1\/1/.test(await txt('[data-testid="reading-bytype"]')), await txt('[data-testid="reading-bytype"]'));
  ok('review: time taken shows over time', /over time/.test(await txt('section.card')) || /over time/.test(await page.evaluate(() => document.body.innerText)));
  ok('review: 2 wrong with the correct answer shown', (await count('[data-testid="reading-review-q"][data-correct="0"]')) === 2 && (await count('[data-testid="reading-correct-answer"]')) === 2);
  ok('review: paraphrase map + explanation on every question', (await count('[data-testid="reading-paraphrase"]')) === 6 && (await count('[data-testid="reading-explanation"]')) === 6);
  ok('review: no horizontal scroll', await noHScroll());
  await shot(`${PREFIX}-6-review`);
  await sleep(3000);
  let rows = (await sb.from('ielts_reading_sessions').select('id,track,passage_id,passage_title,timed,duration_sec,correct_count,total_count,estimated_band,answers,explains').order('created_at', { ascending: false })).data || [];
  const r0 = rows[0];
  ok('row saved: academic, acad-naps, 4/6, 6.5, timed, 6 answers, over 600s', rows.length === before + 1 && r0.track === 'academic' && r0.passage_id === 'acad-naps' && r0.correct_count === 4 && r0.total_count === 6 && Number(r0.estimated_band) === 6.5 && r0.timed === true && r0.answers.length === 6 && r0.duration_sec > 600, JSON.stringify({ n: rows.length, c: r0?.correct_count, b: r0?.estimated_band, d: r0?.duration_sec }));

  // Click-to-highlight evidence (q1, wrong)
  const q1 = naps.questions[0];
  await page.evaluate((id) => document.querySelector(`[data-testid="reading-review-q"][data-qid="${id}"] [data-testid="reading-show-evidence"]`).click(), q1.id);
  await sleep(700);
  const evTxt = await page.$$eval('[data-testid="evidence-mark"]', (e) => e.map((x) => x.textContent).join(''));
  const evPara = await page.$eval('[data-testid="evidence-mark"]', (e) => e.closest('[data-testid="reading-para"]').dataset.id).catch(() => '');
  ok('Show in passage: switches to the passage tab and marks the exact evidence quote', (await visible('[data-testid="reading-passage-view"]')) && evTxt === q1.evidenceQuote && evPara === q1.evidenceParagraph, `${evPara}: ${evTxt.slice(0, 50)}`);
  await shot(`${PREFIX}-7-evidence-mobile`);
  // heading question evidence
  const hq = naps.questions.find((q) => q.type === 'heading');
  await page.click('[data-testid="reading-tab-questions"]');
  await page.evaluate((id) => document.querySelector(`[data-testid="reading-review-q"][data-qid="${id}"] button`).click(), hq.id);
  await sleep(500);
  ok('tapping a question also jumps to its evidence', (await page.$$eval('[data-testid="evidence-mark"]', (e) => e.map((x) => x.textContent).join(''))) === hq.evidenceQuote);

  // Ask why on the wrong q1
  await page.click('[data-testid="reading-tab-questions"]');
  await page.evaluate((id) => document.querySelector(`[data-testid="reading-review-q"][data-qid="${id}"] [data-testid="reading-ask-why"]`).click(), q1.id);
  await page.waitForSelector(`[data-testid="reading-review-q"][data-qid="${q1.id}"] [data-testid="reading-why"]`, { timeout: 90000 });
  const why = await txt(`[data-testid="reading-review-q"][data-qid="${q1.id}"] [data-testid="reading-why"]`);
  ok('Ask why: explanation + trap + tip', why.length > 40 && /Trap:/.test(why) && /👉/.test(why), why.slice(0, 160));
  ok('Ask why: ielts-reading-explain AI call', (await tasks()).includes('ielts-reading-explain'), (await tasks()).join());
  await shotSel(`${PREFIX}-8-ask-why`, `[data-testid="reading-review-q"][data-qid="${q1.id}"]`);
  await sleep(3000);
  rows = (await sb.from('ielts_reading_sessions').select('id,explains').order('created_at', { ascending: false })).data || [];
  ok('Ask why saved to the session row', !!rows[0]?.explains?.[q1.id]?.explanation);

  // Retry
  await page.click('[data-testid="reading-retry"]');
  await page.waitForSelector('[data-testid="reading-timer"]');
  ok('Retry: same passage, fresh answers', (await txt('[data-testid="reading-progress"]')) === '0 / 6 answered' && (await page.$$eval('[data-testid="reading-para"]', (e) => e.length)) === 4 && (await txt('h2')).includes(naps.title));
  await page.click('[data-testid="reading-quit"]');
  await page.waitForSelector('[data-testid="reading-setup"]');
  ok('setup: acad-naps now ✓ 6.5', /✓ 6\.5/.test(await txt('[data-testid="reading-passage"][data-id="acad-naps"]')));

  // ---- General Training, untimed, random unpractised ----
  await clickChip('reading-track', 'General');
  await clickChip('reading-timing', 'Untimed');
  const genDone = new Set(((await sb.from('ielts_reading_sessions').select('passage_id')).data || []).map((x) => x.passage_id));
  await page.click('[data-testid="reading-random"]');
  await page.waitForSelector('[data-testid="reading-timer"]');
  const gTitle = await txt('[data-testid="reading-passage-view"] h2');
  const gp = BANK.find((p) => p.title === gTitle);
  ok('Random unpractised: a General passage not done before (if any left)', !!gp && gp.track === 'general' && (BANK.filter((p) => p.track === 'general').every((p) => genDone.has(p.id)) || !genDone.has(gp.id)), gp?.id);
  await sleep(1500);
  ok('untimed: counts up', /^0:0[1-3]$/.test(await txt('[data-testid="reading-timer"]')) && /untimed/.test(await txt('section.sticky')), await txt('[data-testid="reading-timer"]'));
  await page.click('[data-testid="reading-tab-questions"]');
  for (let i = 0; i < 6; i++) await answer(gp, i, i >= 2);
  await page.click('[data-testid="reading-submit"]');
  await page.waitForSelector('[data-testid="reading-score"]');
  ok('General 4/6 -> band 6.0 (stricter curve than Academic 6.5)', (await txt('[data-testid="reading-score"]')) === '4 / 6' && (await txt('[data-testid="reading-band"]')) === '6.0', await txt('[data-testid="reading-band"]'));
  await shot(`${PREFIX}-9-general-review`);
  await sleep(3000);
  rows = (await sb.from('ielts_reading_sessions').select('track,passage_id,timed,estimated_band').order('created_at', { ascending: false })).data || [];
  ok('row saved: general, untimed, 6.0', rows.length === before + 2 && rows[0].track === 'general' && rows[0].passage_id === gp.id && rows[0].timed === false && Number(rows[0].estimated_band) === 6);

  // ---- Hub, Progress, plan, history after reload ----
  await page.goto(`${BASE}/ielts`, { waitUntil: 'networkidle0' });
  await page.waitForSelector('[data-testid="skill-reading"]', { timeout: 30000 });
  ok('hub tracker: Reading = latest band 6.0 (after reload)', (await txt('[data-testid="skill-reading"]')).startsWith('6.0'), await txt('[data-testid="skill-reading"]'));
  const vals = (await Promise.all(['speaking', 'writing', 'reading', 'listening'].map((k) => txt(`[data-testid="skill-${k}"]`)))).map(parseFloat).filter(Number.isFinite);
  const hubOverall = await txt('[data-testid="ielts-hub-overall"]');
  ok('hub overall = official rounding of all scored skills', parseFloat(hubOverall) === roundIelts(vals.reduce((a, b) => a + b, 0) / vals.length) && new RegExp(`Average of ${vals.length} scored skill`).test(await txt('[data-testid="ielts-tracker"]')), `${vals.join('+')} -> ${hubOverall}`);
  ok('hub shows Speaking + Writing + Reading cards', !!(await page.$('[data-testid="ielts-speaking-card"]')) && !!(await page.$('[data-testid="ielts-writing-card"]')) && !!(await page.$('[data-testid="ielts-reading-card"]')));
  ok('hub Reading card: band, count, trend, recent', (await txt('[data-testid="hub-reading-band"]')) === '6.0' && /\d+ sessions?/.test(await txt('[data-testid="hub-reading-count"]')) && !!(await page.$('[data-testid="ielts-reading-card"] [data-testid="ielts-trend"]')) && (await count('[data-testid="ielts-reading-card"] li')) >= 2);
  await shot(`${PREFIX}-10-hub`);
  await page.goto(`${BASE}/progress`, { waitUntil: 'networkidle0' });
  await page.waitForSelector('[data-testid="progress-ielts-reading"]', { timeout: 20000 });
  ok('Progress shows the Reading band + trend', (await txt('[data-testid="progress-ielts-reading"]')).includes('6.0') && !!(await page.$('[data-testid="progress-ielts-reading"] [data-testid="ielts-trend"]')));
  await shotSel(`${PREFIX}-11-progress`, '[data-testid="progress-ielts"]');
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle0' });
  await sleep(2500);
  const planItem = await page.$eval('[data-testid="plan-item"][data-kind="ielts-reading"]', (e) => e.getAttribute('data-done')).catch(() => null);
  const dow = new Date().getDay();
  if (dow === 3) ok(`Wednesday plan: Reading item ticked, or absent because today's plan was made before this release (${planItem})`, planItem === '1' || planItem === null, String(planItem));
  else ok(`no Reading plan item today (day ${dow})`, planItem === null, String(planItem));
  await page.goto(`${BASE}/ielts/reading`, { waitUntil: 'networkidle0' });
  await page.waitForSelector('[data-testid="reading-history"]', { timeout: 20000 });
  ok('history lists both sessions', (await count('[data-testid="reading-history"] li')) >= 2);
  await page.evaluate((t) => [...document.querySelectorAll('[data-testid="reading-history"] button')].find((b) => b.textContent.includes(t)).click(), naps.title);
  await page.waitForSelector('[data-testid="reading-score"]');
  ok('reopen graded review from history (Ask why kept after reload)', (await txt('[data-testid="reading-score"]')).endsWith('/ 6') && (await count('[data-testid="reading-why"]')) >= 1);

  // ---- Desktop split-screen ----
  await page.setViewport({ width: 1280, height: 900, deviceScaleFactor: 1 });
  await page.waitForSelector('[data-testid="reading-score"]', { timeout: 20000 });
  await page.evaluate((id) => document.querySelector(`[data-testid="reading-review-q"][data-qid="${id}"] [data-testid="reading-show-evidence"]`).click(), naps.questions[2].id);
  await sleep(800);
  ok('desktop review: passage + questions side by side, evidence marked', (await visible('[data-testid="reading-passage-view"]')) && (await visible('[data-testid="reading-review-q"]')) && !(await visible('[data-testid="reading-tabs"]')) && (await page.$$eval('[data-testid="evidence-mark"]', (e) => e.map((x) => x.textContent).join(''))) === naps.questions[2].evidenceQuote);
  await page.screenshot({ path: `${OUT}${PREFIX}-12-desktop-review.png` });
  await page.click('[data-testid="reading-new"]');
  await page.waitForSelector('[data-testid="reading-setup"]');
  await clickChip('reading-track', 'Academic');
  await clickChip('reading-timing', 'Timed');
  await page.click('[data-testid="reading-passage"][data-id="acad-maps"]');
  await page.waitForSelector('[data-testid="reading-questions"]');
  const pBox = await page.$eval('[data-testid="reading-passage-view"]', (e) => e.getBoundingClientRect().toJSON());
  const qBox = await page.$eval('[data-testid="reading-questions"]', (e) => e.getBoundingClientRect().toJSON());
  ok('desktop workspace: passage left, questions right, both visible', pBox.width > 300 && qBox.width > 300 && qBox.left > pBox.right - 5 && Math.abs(qBox.top - pBox.top) < 120, `${Math.round(pBox.left)}-${Math.round(pBox.right)} | ${Math.round(qBox.left)}`);
  ok('desktop: each column scrolls on its own', await page.$$eval('.lg\\:overflow-y-auto', (els) => els.filter((e) => getComputedStyle(e).overflowY === 'auto').length >= 2));
  await highlight('B', 5, 60);
  await answer(P('acad-maps'), 0, true);
  await answer(P('acad-maps'), 4, true);
  await page.screenshot({ path: `${OUT}${PREFIX}-13-desktop-workspace.png` });
  console.log('saved', `${PREFIX}-13-desktop-workspace`);
  await page.click('[data-testid="reading-quit"]');
  await page.waitForSelector('[data-testid="reading-setup"]');
  rows = (await sb.from('ielts_reading_sessions').select('id')).data || [];
  ok('quit does not save a session', rows.length === before + 2);
} catch (e) {
  ok('unexpected error', false, String(e));
  await page.screenshot({ path: `/tmp/reading-fail-${PREFIX}.png`, fullPage: true }).catch(() => {});
}
const real = errors.filter((e) => !/favicon|Failed to load resource: the server responded with a status of (400|401|429|502)/.test(e));
console.log(real.length ? `PAGE ERRORS:\n${real.join('\n')}` : 'No page errors');
console.log(results.filter((r) => r.startsWith('FAIL')).length ? 'SOME TESTS FAILED' : 'ALL PASSED');
await browser.close();
