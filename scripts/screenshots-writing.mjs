// IELTS Writing (module 2): Hub Writing card, setup (task / track / type filter / prompt / target / timer), timed
// workspace (countdown, pause, live word count, outline helper, draft autosave + restore after reload), band report
// (4 criteria, blocker, word-count note, inline fixes, upgraded essay views, Listen, phrase save), revise & re-submit,
// Task 1 Academic charts (bar / line / table) and a General Training letter, Supabase rows, Hub + Progress, plan hook.
// Usage:
//   npm run build && npx vite preview --host 127.0.0.1 --port 4173 &
//   TEST_EMAIL=... TEST_PASSWORD=... node scripts/screenshots-writing.mjs                     # demo AI  (140-*)
//   REAL=1 BASE=https://speakup-daily-ten.vercel.app TEST_EMAIL=... TEST_PASSWORD=... node scripts/screenshots-writing.mjs  # 141-*
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import { createClient } from '@supabase/supabase-js';

const BASE = process.env.BASE || 'http://127.0.0.1:4173';
const REAL = process.env.REAL === '1';
const PREFIX = process.env.PREFIX || (REAL ? '141' : '140');
const { TEST_EMAIL, TEST_PASSWORD } = process.env;
if (!TEST_EMAIL || !TEST_PASSWORD) throw new Error('Set TEST_EMAIL and TEST_PASSWORD');
const OUT = process.env.OUT || new URL('../screenshots/', import.meta.url).pathname;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const env = Object.fromEntries(fs.readFileSync(new URL('../.env.local', import.meta.url), 'utf8').split('\n').filter((l) => l.includes('=')).map((l) => [l.split('=')[0], l.slice(l.indexOf('=') + 1).trim()]));
const sb = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY);
await sb.auth.signInWithPassword({ email: TEST_EMAIL, password: TEST_PASSWORD });

const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('dialog', (d) => d.accept());
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const aiCalls = [];
page.on('request', (r) => {
  if (!r.url().includes('/functions/v1/ai') || r.method() !== 'POST') return;
  const b = r.postData() || '';
  aiCalls.push(b.includes('IELTS Writing coach helping a learner plan') ? 'ielts-writing-outline' : b.includes('IELTS Writing examiner') ? 'ielts-writing-eval' : 'other');
});
await page.evaluateOnNewDocument(() => { window.__aiTasks = []; });
const tasks = () => (REAL ? Promise.resolve([...aiCalls]) : page.evaluate(() => [...window.__aiTasks]));
const resetTasks = async () => { aiCalls.length = 0; await page.evaluate(() => { window.__aiTasks = []; }); };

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
/** Screenshot of the section whose heading contains `title` (or the whole page). */
const shot = async (name, title) => {
  await sleep(500);
  if (title) {
    // Section shots: keep the sticky header/tab bar from being painted over the section.
    await page.addStyleTag({ content: 'header, nav { position: static !important; }' });
    const box = await page.evaluate((t) => {
      const h = [...document.querySelectorAll('h2, p')].find((x) => x.textContent.includes(t) && x.closest('section'));
      const el = h?.closest('section');
      if (!el) return null;
      el.scrollIntoView({ block: 'start' });
      const r = el.getBoundingClientRect();
      return { x: 0, y: r.top + window.scrollY - 8, width: window.innerWidth, height: r.height + 16 };
    }, title);
    if (box) { await page.screenshot({ path: `${OUT}${name}.png`, clip: box, captureBeyondViewport: true }); console.log('saved', name); return; }
  }
  await page.screenshot({ path: `${OUT}${name}.png`, fullPage: true });
  console.log('saved', name);
};




const count = (sel) => page.evaluate((s) => document.querySelectorAll(s).length, sel);
const txt = (sel) => page.$eval(sel, (e) => e.innerText.replace(/\s+/g, ' ').trim()).catch(() => '');
const pressed = (testId) => page.evaluate((id) => [...document.querySelectorAll(`[data-testid="${id}"] button[aria-pressed="true"]`)].map((b) => b.textContent.trim()), testId);
const clickChip = (testId, label) => page.evaluate((id, l) => { const b = [...document.querySelectorAll(`[data-testid="${id}"] button`)].find((x) => x.textContent.trim().startsWith(l)); b.scrollIntoView({ block: 'center' }); b.click(); }, testId, label);
const shotSel = async (name, sel) => {
  await sleep(400);
  await page.addStyleTag({ content: 'header, nav { position: static !important; }' });
  const el = await page.$(sel);
  if (!el) { await page.screenshot({ path: `${OUT}${name}.png`, fullPage: true }); return; }
  await el.evaluate((e) => e.scrollIntoView({ block: 'start' }));
  await el.screenshot({ path: `${OUT}${name}.png` });
  console.log('saved', name);
};
const noHScroll = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
const typeInto = async (sel, text) => { await page.click(sel); await page.type(sel, text, { delay: 0 }); };
const waitReport = () => page.waitForSelector('[data-testid="writing-report"]', { timeout: 180000 });

const ESSAY = `Nowadays, traffic in big cities like Ho Chi Minh City is getting worse every year. Some people think the government should spend more money on public transport instead of building new roads. I mostly agree with this idea, because public transport can solve the problem in a more lasting way.

Firstly, new roads usually fill up with cars and motorbikes again after a few years. When a road is wider, more people decide to drive, so the traffic jam comes back. On the other hand, one metro train can carry hundreds of people at the same time, and it does not create much pollution. For example, the new metro line in my city already helps many office workers go to work faster and they do not need to breathe the smoke from motorbikes.

Secondly, public transport is cheaper for ordinary people. Not everyone can afford a car, and the cost of fuel and parking is going up. If buses are clean, safe and on time, students and workers will use them every day, and the city will become cleaner and quieter.

However, I think roads are still important in the countryside, where there are fewer people and a metro is too expensive. In these areas, the government should improve the roads so farmers can bring their products to the market.

In conclusion, I believe that in big cities the government should invest more in public transport than in new roads, but it should not forget the rural areas that still need better roads.`;
const LETTER = `Dear Mr Nam,

I am writing to tell you about a problem with my neighbour in apartment 12B. For the last two weeks, he has played very loud music late at night, usually from 11 pm until 2 am, and sometimes even on weekdays.

This noise is affecting me a lot. I start work at 7 am, so I need to sleep early, but I cannot fall asleep until the music stops. As a result, I feel tired at work and I made some mistakes last week. My little daughter also wakes up and cries because of the noise.

I have already knocked on his door once and asked him politely to turn it down, but nothing changed. I would be grateful if you could speak to him and remind him about the building rules on quiet hours after 10 pm. If the problem continues, perhaps you could send him a written warning.

Thank you for your help. I look forward to hearing from you soon.

Yours sincerely,
Trung Nguyen`;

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
  const before = (await sb.from('ielts_writing_sessions').select('id')).data?.length || 0;

  // ---- Hub ----
  await page.evaluate(() => [...document.querySelectorAll('nav a')].find((a) => a.getAttribute('href') === '/ielts').click());
  await page.waitForSelector('[data-testid="ielts-writing-card"]', { timeout: 15000 });
  ok('hub: Writing + Reading cards live, only Listening coming next', (await count('[data-testid^="coming-"]')) === 1 && !!(await page.$('[data-testid="coming-listening"]')) && !(await page.$('[data-testid="coming-writing"]')));
  await clickChip('ielts-goal', '6.5');
  await clickChip('ielts-goal', 'General Training');
  await sleep(1500);
  ok('hub: Task 1 button follows the track (General -> Letter)', /Letter/.test(await txt('[data-testid="hub-writing-task1"]')));
  await page.click('[data-testid="hub-writing-task1"]');
  await page.waitForSelector('[data-testid="writing-setup"]', { timeout: 10000 });
  ok('setup: Task 1 + General Training preselected from the Hub track', (await pressed('writing-task'))[0]?.startsWith('Task 1') && (await pressed('writing-track'))[0]?.startsWith('General'), JSON.stringify(await pressed('writing-track')));
  ok('setup: target defaults to the Hub goal (6.5)', (await pressed('writing-target'))[0] === '6.5');
  ok('setup: 6 letters + random', (await count('[data-testid="writing-prompt-select"] option')) === 7);
  await clickChip('writing-filter', 'Formal');
  ok('type filter: formal letters only', (await count('[data-testid="writing-prompt-select"] option')) === 3);
  await clickChip('writing-filter', 'All');
  await page.select('[data-testid="writing-prompt-select"]', 't1g-noise');
  await page.waitForSelector('[data-testid="writing-letter"]');
  ok('General letter card: situation + 3 bullets + tone badge', (await count('[data-testid="writing-bullets"] li')) === 3 && /Semi-formal tone/.test(await txt('[data-testid="writing-tone"]')));
  ok('no horizontal scroll (setup, 390px)', await noHScroll());
  await shotSel(`${PREFIX}-1-setup-letter`, '[data-testid="writing-prompt-card"]');

  // Academic toggle + chart previews
  await clickChip('writing-track', 'Academic');
  ok('track toggle -> 6 Academic prompts', (await count('[data-testid="writing-prompt-select"] option')) === 7 && !(await bodyHas('(your Hub track)')));
  for (const [id, kind] of [['t1a-commute', 'bar'], ['t1a-coffee', 'line'], ['t1a-freetime', 'table']]) {
    await page.select('[data-testid="writing-prompt-select"]', id);
    await sleep(300);
    if (kind === 'bar') ok('bar chart: 8 bars (4 labels x 2 years) + legend + value labels', (await count('[data-testid="writing-chart"][data-chart="bar"] [data-testid="chart-bar"]')) === 8 && (await count('[data-testid="chart-legend"] > span')) === 2 && (await page.$eval('[data-testid="writing-chart"]', (e) => e.textContent)).includes('54'));
    if (kind === 'line') ok('line graph: 2 lines x 7 points', (await count('[data-testid="writing-chart"][data-chart="line"] [data-testid="chart-line"]')) === 2 && (await count('[data-testid="writing-chart"] circle')) === 14);
    if (kind === 'table') ok('table: 4 rows x 3 age groups, decimals', (await count('[data-testid="writing-table"] tbody tr')) === 4 && (await count('[data-testid="writing-table"] thead th')) === 4 && /13\.2/.test(await txt('[data-testid="writing-table"]')));
    const fits = await page.$eval('[data-testid="writing-figure"]', (f) => f.getBoundingClientRect().right <= window.innerWidth + 1 && [f, ...f.querySelectorAll('div')].every((d) => d.scrollWidth <= d.clientWidth + 1));
    ok(`${kind}: fits the 390px card`, fits && (await noHScroll()));
    await shotSel(`${PREFIX}-2-${kind}`, '[data-testid="writing-prompt-card"]');
  }

  // ---- Task 2 timed essay ----
  await clickChip('writing-task', 'Task 2');
  ok('Task 2: 12 prompts + random', (await count('[data-testid="writing-prompt-select"] option')) === 13);
  await clickChip('writing-filter', 'Opinion');
  ok('Opinion filter: 4 prompts', (await count('[data-testid="writing-prompt-select"] option')) === 5, String(await count('[data-testid="writing-prompt-select"] option')));
  await page.select('[data-testid="writing-prompt-select"]', 't2-transport');
  await clickChip('writing-target', '7.0');
  await resetTasks();
  await page.click('[data-testid="writing-start"]');
  await page.waitForSelector('[data-testid="writing-essay"]', { timeout: 10000 });
  const t0 = await txt('[data-testid="writing-timer"]');
  await sleep(2300);
  const t1 = await txt('[data-testid="writing-timer"]');
  ok('countdown from 40:00', /^(40:00|39:5\d)$/.test(t0) && t1 < t0 && /^39:5\d$/.test(t1), `${t0} -> ${t1}`);
  await page.click('[data-testid="writing-pause"]');
  const p0 = await txt('[data-testid="writing-timer"]');
  await sleep(2200);
  ok('pause freezes the timer', (await txt('[data-testid="writing-timer"]')) === p0 && /Resume/.test(await txt('[data-testid="writing-pause"]')), p0);
  await page.click('[data-testid="writing-pause"]');
  await page.evaluate(() => { document.querySelector('[data-testid="writing-hints"]').open = true; });
  ok('idea hints: 3', (await count('[data-testid="writing-hints"] li')) === 3);
  await typeInto('[data-testid="writing-outline-notes"]', 'metro line, traffic, cheaper, rural roads');
  await page.click('[data-testid="writing-outline-btn"]');
  await page.waitForSelector('[data-testid="writing-outline"]', { timeout: 60000 });
  const paras = await count('[data-testid="outline-paragraph"]');
  ok('outline helper: paragraph plan + 4 collocations (ieltsWritingOutlinePrompt)', paras >= 3 && paras <= 5 && (await count('[data-testid="outline-vocab"] li')) === 4, (await txt('[data-testid="writing-outline"]')).slice(0, 160));
  ok('outline is a plan, not an essay (short bullets)', await page.evaluate(() => [...document.querySelectorAll('[data-testid="outline-paragraph"] li')].every((li) => li.textContent.split(/\s+/).length <= 25)));
  await shotSel(`${PREFIX}-3-outline`, '[data-testid="writing-outline-card"]');
  const half = ESSAY.slice(0, ESSAY.indexOf('Secondly'));
  await typeInto('[data-testid="writing-essay"]', half);
  const w1 = await page.$eval('[data-testid="writing-words"]', (e) => [e.textContent, e.dataset.met]);
  ok('live word count under 250 (not green)', /^\d+ \/ 250\+ words$/.test(w1[0]) && w1[1] === '0', w1[0]);
  await sleep(5500); // autosave tick
  const preReload = await tasks();
  await page.reload({ waitUntil: 'networkidle0' });
  await page.waitForSelector('[data-testid="writing-restored"]', { timeout: 15000 });
  const restoredText = await page.$eval('[data-testid="writing-essay"]', (e) => e.value);
  ok('draft restored after reload (text + timer)', restoredText === half && /^39:/.test(await txt('[data-testid="writing-timer"]')), `${restoredText.length} chars, ${await txt('[data-testid="writing-timer"]')}`);
  await page.focus('[data-testid="writing-essay"]');
  await page.evaluate(() => { const t = document.querySelector('[data-testid="writing-essay"]'); t.setSelectionRange(t.value.length, t.value.length); });
  await page.type('[data-testid="writing-essay"]', ESSAY.slice(half.length), { delay: 0 });
  const w2 = await page.$eval('[data-testid="writing-words"]', (e) => [e.textContent, e.dataset.met, getComputedStyle(e).color]);
  ok('word count turns green at 250+', w2[1] === '1' && /✓/.test(w2[0]) && /rgb\(5, 150, 105\)|rgb\(16, 185, 129\)|rgb\(52, 211, 153\)/.test(w2[2]), `${w2[0]} ${w2[2]}`);
  ok('no horizontal scroll (workspace)', await noHScroll());
  await shotSel(`${PREFIX}-4-workspace`, 'section.card:has([data-testid="writing-essay"])');
  await page.click('[data-testid="writing-submit"]');
  await waitReport();
  const calls = [...(REAL ? [] : preReload), ...(await tasks())];
  ok('AI calls: outline + eval', calls.includes('ielts-writing-outline') && calls.includes('ielts-writing-eval'), JSON.stringify(calls));
  const overall = await txt('[data-testid="writing-overall"]');
  ok('report: overall band in 0.5 steps', /^\d\.[05]$/.test(overall), overall);
  const crit = await page.$$eval('[data-testid="writing-criterion"]', (els) => els.map((e) => [parseFloat(e.querySelector('div').textContent), e.innerText]));
  ok('report: 4 criteria incl. Task Response', crit.length === 4 && /Task Response/.test(crit[0][1]) && /Coherence & Cohesion/.test(crit[1][1]) && /Lexical Resource/.test(crit[2][1]) && /Grammatical Range/.test(crit[3][1]));
  const avg = crit.reduce((a, c) => a + c[0], 0) / 4;
  const want = (() => { const w = Math.floor(avg), f = avg - w; return f >= 0.75 ? w + 1 : f >= 0.25 ? w + 0.5 : w; })();
  ok('overall = official rounding of the 4 criteria', parseFloat(overall) === want, `${crit.map((c) => c[0]).join('/')} avg ${avg} -> ${want}`);
  ok('report: main blocker (<= ~14 words)', !!(await txt('[data-testid="writing-blocker"]')) && (await txt('[data-testid="writing-blocker"]')).replace(/^.*?band:\s*/, '').split(' ').length <= 18, await txt('[data-testid="writing-blocker"]'));
  ok('report: word-count note', !!(await txt('[data-testid="writing-wordnote"]')), await txt('[data-testid="writing-wordnote"]'));
  const nf = await count('[data-testid="writing-fix"]');
  ok('report: 4-6 inline fixes with category + reason', nf >= 4 && nf <= 6 && (await count('[data-testid="writing-fix"] .chip')) === nf, String(nf));
  ok('report: upgraded essay (Band 7.0)', /Band 7\.0/.test(await txt('[data-testid="writing-upgraded"] h2')) && (await txt('[data-testid="essay-upgraded"]')).split(' ').length > 150, `${(await txt('[data-testid="essay-upgraded"]')).split(' ').length} words`);
  ok('report: Listen button', !!(await page.$('[data-testid="writing-upgraded"] [data-testid="listen-play"]')));
  await clickChip('writing-essay-view', 'Side by side');
  ok('side-by-side shows both essays', !!(await page.$('[data-testid="writing-side"] [data-testid="essay-mine"]')) && !!(await page.$('[data-testid="writing-side"] [data-testid="essay-upgraded"]')));
  await clickChip('writing-essay-view', 'Mine');
  ok('toggle: Mine = my original essay', (await txt('[data-testid="essay-mine"]')).startsWith('Nowadays, traffic'));
  await clickChip('writing-essay-view', 'Upgraded');
  const marks = await count('[data-testid="essay-upgraded"] mark');
  ok('phrases highlighted in the upgraded essay', marks >= 1, String(marks));
  const phrasesBefore = await page.evaluate(() => document.querySelectorAll('[data-testid="writing-save-phrase"][disabled]').length);
  const totalPh = await count('[data-testid="writing-save-phrase"]');
  await page.evaluate(() => document.querySelector('[data-testid="writing-save-phrase"]:not([disabled])')?.click());
  await sleep(400);
  ok('one-tap phrase save', phrasesBefore === totalPh ? totalPh > 0 : (await count('[data-testid="writing-save-phrase"][disabled]')) === phrasesBefore + 1, phrasesBefore === totalPh ? 'all already in Phrase Bank' : '');
  ok('report: no horizontal scroll', await noHScroll());
  await shot(`${PREFIX}-5-report`);
  await shotSel(`${PREFIX}-6-band`, '[data-testid="writing-band"]');
  await shotSel(`${PREFIX}-7-fixes`, '[data-testid="writing-fixes"]');
  await sleep(3000);
  let rows = (await sb.from('ielts_writing_sessions').select('id,task_type,prompt_id,prompt_title,target_band,essay_text,word_count,duration_sec,timed,overall_band,criteria,eval,outline,revision_of').order('created_at', { ascending: false })).data || [];
  const r1 = rows[0];
  ok('Supabase row: task2 essay saved', rows.length === before + 1 && r1.task_type === 'task2' && r1.prompt_id === 't2-transport' && r1.target_band === '7.0' && r1.essay_text.startsWith('Nowadays') && r1.word_count >= 250 && r1.timed === true && r1.duration_sec >= 5, JSON.stringify({ n: rows.length, wc: r1?.word_count, dur: r1?.duration_sec, band: r1?.overall_band }));
  ok('row: overall_band + criteria + eval + outline', String(r1.overall_band) === String(parseFloat(overall)) && r1.criteria?.taskResponse?.band > 0 && r1.eval?.upgradedEssay?.length > 100 && Array.isArray(r1.outline?.paragraphs));

  // Revise & re-submit
  await page.click('[data-testid="writing-revise"]');
  await page.waitForSelector('[data-testid="writing-essay"]', { timeout: 10000 });
  ok('revise: my essay is preloaded, untimed', (await page.$eval('[data-testid="writing-essay"]', (e) => e.value)).startsWith('Nowadays') && /untimed/.test(await txt('section.card:has([data-testid="writing-essay"])')));
  await page.focus('[data-testid="writing-essay"]');
  await page.evaluate(() => { const t = document.querySelector('[data-testid="writing-essay"]'); t.setSelectionRange(t.value.length, t.value.length); });
  await page.type('[data-testid="writing-essay"]', ' In the long run, a good metro network benefits everyone.', { delay: 0 });
  await page.click('[data-testid="writing-submit"]');
  await waitReport();
  ok('re-submit: new report linked to the first one', /Revision: was/.test(await txt('[data-testid="writing-revision-of"]')), await txt('[data-testid="writing-revision-of"]'));
  const overall2 = await txt('[data-testid="writing-overall"]');
  await sleep(3000);
  rows = (await sb.from('ielts_writing_sessions').select('id,revision_of,task_type').order('created_at', { ascending: false })).data || [];
  ok('row: revision saved with revision_of', rows.length === before + 2 && rows[0].revision_of === r1.id);

  // ---- Task 1 General letter (submit) ----
  await page.goto(`${BASE}/ielts/writing?task=task1_general`, { waitUntil: 'networkidle0' });
  await page.waitForSelector('[data-testid="writing-setup"]', { timeout: 15000 });
  await page.select('[data-testid="writing-prompt-select"]', 't1g-noise');
  await clickChip('writing-timing', 'Untimed');
  await page.click('[data-testid="writing-start"]');
  await page.waitForSelector('[data-testid="writing-essay"]');
  ok('untimed mode counts up', /^0:0\d$/.test(await txt('[data-testid="writing-timer"]')));
  await typeInto('[data-testid="writing-essay"]', LETTER);
  ok('letter: 150+ words green', (await page.$eval('[data-testid="writing-words"]', (e) => e.dataset.met)) === '1', await txt('[data-testid="writing-words"]'));
  await page.click('[data-testid="writing-submit"]');
  await waitReport();
  ok('letter report: Task Achievement criterion', /Task Achievement/.test(await txt('[data-testid="writing-band"]')));
  const overall3 = await txt('[data-testid="writing-overall"]');
  await shotSel(`${PREFIX}-8-letter-band`, '[data-testid="writing-band"]');
  await sleep(3000);
  rows = (await sb.from('ielts_writing_sessions').select('id,task_type,timed').order('created_at', { ascending: false })).data || [];
  ok('row: Task 1 General letter saved (untimed)', rows.length === before + 3 && rows[0].task_type === 'task1_general' && rows[0].timed === false);

  // ---- Hub, Progress, plan, history after reload ----
  await page.goto(`${BASE}/ielts`, { waitUntil: 'networkidle0' });
  await page.waitForSelector('[data-testid="skill-writing"]', { timeout: 30000 });
  const wb = await txt('[data-testid="skill-writing"]');
  ok('hub tracker: Writing = latest session band (after reload)', wb.startsWith(overall3), `${wb} vs ${overall3}`);
  const hubOverall = await txt('[data-testid="ielts-hub-overall"]');
  const skillVals = (await Promise.all(['speaking', 'writing', 'reading', 'listening'].map((k) => txt(`[data-testid="skill-${k}"]`)))).map((t) => parseFloat(t)).filter((x) => Number.isFinite(x));
  const exp = (() => { const a = skillVals.reduce((x, y) => x + y, 0) / skillVals.length, w = Math.floor(a), f = a - w; return f >= 0.75 ? w + 1 : f >= 0.25 ? w + 0.5 : w; })();
  ok('hub overall = official rounding of all scored skills', parseFloat(hubOverall) === exp && new RegExp(`Average of ${skillVals.length} scored skill`).test(await txt('[data-testid="ielts-tracker"]')), `${skillVals.join('+')} -> ${hubOverall}`);
  ok('hub Writing card: band, count, trend, recent', (await txt('[data-testid="hub-writing-band"]')) === overall3 && /\d+ sessions?/.test(await txt('[data-testid="hub-writing-count"]')) && !!(await page.$('[data-testid="ielts-writing-card"] [data-testid="ielts-trend"]')) && (await count('[data-testid="ielts-writing-card"] li')) >= 3);
  await shot(`${PREFIX}-9-hub`);
  await page.goto(`${BASE}/progress`, { waitUntil: 'networkidle0' });
  await page.waitForSelector('[data-testid="progress-ielts-writing"]', { timeout: 20000 });
  ok('Progress shows the Writing band + trend', (await txt('[data-testid="progress-ielts-writing"]')).includes(overall3) && !!(await page.$('[data-testid="progress-ielts-writing"] [data-testid="ielts-trend"]')));
  await shotSel(`${PREFIX}-10-progress`, '[data-testid="progress-ielts"]');
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle0' });
  await sleep(2500);
  const planItem = await page.$eval('[data-testid="plan-item"][data-kind="ielts-writing"]', (e) => e.getAttribute('data-done')).catch(() => null);
  const dow = new Date().getDay();
  if (dow === 5) ok("Friday plan: IELTS Writing item ticked", planItem === '1', String(planItem));
  else ok(`no Writing plan item today (day ${dow})`, planItem === null, String(planItem));
  await page.goto(`${BASE}/ielts/writing`, { waitUntil: 'networkidle0' });
  await page.waitForSelector('[data-testid="writing-history"]', { timeout: 20000 });
  ok('history lists the 3 new sessions', (await count('[data-testid="writing-history"] li')) >= 3);
  await page.evaluate(() => [...document.querySelectorAll('[data-testid="writing-history"] button')].find((b) => /Public Transport|Cities & Transport/.test(b.textContent)).click());
  await waitReport();
  ok('reopen a graded essay from history', (await txt('[data-testid="writing-overall"]')) === overall2 && !!(await page.$('[data-testid="writing-fixes"]')));

  // Desktop layout (side-by-side + 2-column workspace)
  await page.setViewport({ width: 1280, height: 900, deviceScaleFactor: 1 });
  await waitReport();
  await clickChip('writing-essay-view', 'Side by side');
  await sleep(400);
  const cols = await page.$eval('[data-testid="writing-side"]', (e) => getComputedStyle(e).gridTemplateColumns.split(' ').length);
  ok('desktop: side-by-side is 2 columns', cols === 2, String(cols));
  await shotSel(`${PREFIX}-11-desktop-side`, '[data-testid="writing-upgraded"]');
  await page.goto(`${BASE}/ielts/writing?task=task1_academic`, { waitUntil: 'networkidle0' });
  await page.waitForSelector('[data-testid="writing-setup"]');
  await page.select('[data-testid="writing-prompt-select"]', 't1a-library');
  await page.click('[data-testid="writing-start"]');
  await page.waitForSelector('[data-testid="writing-chart"]');
  ok('Academic workspace: 20:00 countdown + chart', /^(20:00|19:5\d)$/.test(await txt('[data-testid="writing-timer"]')) && (await txt('[data-testid="writing-words"]')).includes('150+'));
  await shot(`${PREFIX}-12-desktop-academic`);
  await page.click('[data-testid="writing-discard"]');
  await sleep(500);
  ok('discard clears the draft', await page.evaluate(() => !localStorage.getItem('speakup.ieltsWriting.draft')));
} catch (e) {
  ok('unexpected error', false, String(e));
  await page.screenshot({ path: `/tmp/writing-fail-${PREFIX}.png`, fullPage: true }).catch(() => {});
}
const real = errors.filter((e) => !/favicon|Failed to load resource: the server responded with a status of (400|401|429|502)/.test(e));
console.log(real.length ? `PAGE ERRORS:\n${real.join('\n')}` : 'No page errors');
console.log(results.filter((r) => r.startsWith('FAIL')).length ? 'SOME TESTS FAILED' : 'ALL PASSED');
await browser.close();
