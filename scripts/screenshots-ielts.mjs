// IELTS Hub + IELTS Speaking mock (module 1): goal bar, 4-skill tracker, full mock Parts 1-3 with the Part 2
// prep/talk timers, prep hint, live Part 3 follow-up, band report, Supabase rows, Today's plan hook, Progress.
// Needs a confirmed throwaway user. Usage:
//   npm run build && npx vite preview --host 127.0.0.1 --port 4173 &
//   WAV=.tmp/speech-loop.wav FULLTALK=1 TEST_EMAIL=... TEST_PASSWORD=... node scripts/screenshots-ielts.mjs        # demo AI (130-*)
//   REAL=1 BASE=https://speakup-daily-ten.vercel.app WAV=.tmp/speech-loop.wav TEST_EMAIL=... TEST_PASSWORD=... node scripts/screenshots-ielts.mjs  # 131-*
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import { createClient } from '@supabase/supabase-js';

const BASE = process.env.BASE || 'http://127.0.0.1:4173';
const REAL = process.env.REAL === '1';
const WAV = process.env.WAV || '';
const FULLTALK = process.env.FULLTALK === '1';
const PREFIX = process.env.PREFIX || (REAL ? '131' : '130');
const { TEST_EMAIL, TEST_PASSWORD } = process.env;
if (!TEST_EMAIL || !TEST_PASSWORD) throw new Error('Set TEST_EMAIL and TEST_PASSWORD');
const OUT = process.env.OUT || new URL('../screenshots/', import.meta.url).pathname;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const env = Object.fromEntries(fs.readFileSync(new URL('../.env.local', import.meta.url), 'utf8').split('\n').filter((l) => l.includes('=')).map((l) => [l.split('=')[0], l.slice(l.indexOf('=') + 1).trim()]));
const sb = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY);
const { data: auth } = await sb.auth.signInWithPassword({ email: TEST_EMAIL, password: TEST_PASSWORD });
const uidSelf = auth.user.id;

const args = ['--no-sandbox', '--disable-gpu', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'];
if (WAV) args.push(`--use-file-for-fake-audio-capture=${WAV}`);
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: 'new', args });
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
  aiCalls.push(b.includes("rough notes") ? 'ielts-prep' : b.includes('ONE short, natural follow-up') ? 'ielts-followup' : b.includes('IELTS Speaking examiner coaching') ? 'ielts-eval' : b.includes('recording of a Vietnamese learner') ? 'pronunciation' : 'other');
});
const tasks = () => (REAL ? Promise.resolve([...aiCalls]) : page.evaluate(() => [...window.__aiTasks]));
const resetTasks = async () => { aiCalls.length = 0; await page.evaluate(() => { window.__aiTasks = []; }); };

await page.evaluateOnNewDocument(() => {
  window.__aiTasks = [];
  window.__speechPlans = [];
  class FakeSR {
    constructor() { this._t = []; this._res = []; }
    _emit(r) {
      const results = { length: this._res.length + 1 };
      this._res.forEach((x, i) => (results[i] = x));
      results[this._res.length] = r;
      if (r.isFinal) this._res.push(r);
      this.onresult && this.onresult({ resultIndex: this._res.length - (r.isFinal ? 1 : 0), results });
    }
    start() {
      const plan = window.__speechPlans.shift() || [];
      let t = 0;
      for (const [silence, speakMs, text] of plan) { t += silence + speakMs; this._t.push(setTimeout(() => this._emit({ isFinal: true, 0: { transcript: text }, length: 1 }), t)); }
    }
    stop() { this._t.forEach(clearTimeout); setTimeout(() => this.onend && this.onend(), 30); }
    abort() { this.stop(); }
  }
  window.SpeechRecognition = FakeSR;
  window.webkitSpeechRecognition = FakeSR;
});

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
const clickChip = (testId, label) => page.evaluate((id, l) => [...document.querySelectorAll(`[data-testid="${id}"] button`)].find((b) => b.textContent.trim() === l).click(), testId, label);
const mic = () => page.evaluate(() => { const b = document.querySelector('button[title="Answer by voice"]'); b.scrollIntoView({ block: 'center' }); b.click(); });
const stopMic = () => page.evaluate(() => document.querySelector('button[title="Stop recording"]')?.click());
const say = async (text, ms = 3500) => {
  await page.evaluate((t) => window.__speechPlans.push([[300, 1500, t]]), text);
  await mic();
  await sleep(ms);
  await stopMic();
  await page.waitForFunction(() => !document.querySelector('button[title="Stop recording"]'), { timeout: 10000 });
  await sleep(900); // the audio clip lands after stop
};
const next = async () => { await page.waitForFunction(() => !document.querySelector('[data-testid="ielts-next"]')?.disabled, { timeout: 30000 }); await page.click('[data-testid="ielts-next"]'); };

const P1 = ['I grew up in Da Nang, and what I love most is the beach right next to the city.', 'Yes, a lot. There are many new cafes and the roads are much busier now.', 'Not many, to be honest. I only know the family next door.', 'Mostly yes, I ride my motorbike everywhere, but traffic is bad at rush hour.'];
const P2 = 'The place I want to talk about is the night market near my home in Da Nang. It is a long street with food stalls on both sides and colourful lights. I go there almost every Friday with my friends after work. We usually try street food like grilled squid and banh xeo, and sometimes we listen to live music. I enjoy it because it helps me relax after a busy week and it feels very lively.';
const P3 = ['I think young people move to big cities because there are more jobs and better salaries there.', 'Well, I guess some older people would disagree, because they prefer a quiet life and they have family in the countryside.', 'People greeting each other and small local shops make a place feel friendly.', 'I would say public transport, because traffic jams waste a lot of time every day.'];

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
  const hadSessions = (await sb.from('ielts_speaking_sessions').select('id')).data?.length || 0;

  // ---- Nav + hub ----
  ok('IELTS in the bottom nav', await page.evaluate(() => [...document.querySelectorAll('nav a')].some((a) => a.getAttribute('href') === '/ielts' && /IELTS/.test(a.textContent))));
  ok('no horizontal scroll at 390px', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  await page.evaluate(() => [...document.querySelectorAll('nav a')].find((a) => a.getAttribute('href') === '/ielts').click());
  await page.waitForSelector('[data-testid="ielts-tracker"]', { timeout: 15000 });
  ok('hub: 4 skills + overall', (await count('[data-testid^="skill-"]')) === 4 && !!(await page.$('[data-testid="ielts-hub-overall"]')));
  ok('hub: all 4 skill cards live, no "Coming next"', (await count('[data-testid^="coming-"]')) === 0 && !!(await page.$('[data-testid="ielts-writing-card"]')) && !!(await page.$('[data-testid="ielts-reading-card"]')) && !!(await page.$('[data-testid="ielts-listening-card"]')));
  await clickChip('ielts-goal', '7.0');
  await clickChip('ielts-goal', 'General Training');
  await sleep(2500);
  const g = (await sb.from('ielts_goals').select('target_band,track').maybeSingle()).data;
  ok('goal saved to Supabase', g?.target_band === '7.0' && g?.track === 'General Training', JSON.stringify(g));
  await shot(`${PREFIX}-1-hub`);

  // ---- Full mock ----
  await page.$eval('[data-testid="hub-full-mock"]', (e) => e.click());
  await page.waitForSelector('[data-testid="ielts-setup"]', { timeout: 10000 });
  ok('setup: 12 sets + random', (await count('[data-testid="ielts-set"] option')) === 13);
  ok('setup: target defaults to the hub goal (7.0)', await page.evaluate(() => [...document.querySelectorAll('[data-testid="ielts-target"] button')].find((b) => b.getAttribute('aria-pressed') === 'true')?.textContent === '7.0'));
  ok('setup: Full mock preselected', await page.evaluate(() => [...document.querySelectorAll('[data-testid="ielts-mode"] button')].find((b) => b.getAttribute('aria-pressed') === 'true')?.textContent === 'Full mock'));
  await page.select('[data-testid="ielts-set"]', 'hometown');
  await shot(`${PREFIX}-2-setup`, 'The examiner reads');
  await resetTasks();
  await page.click('[data-testid="ielts-start"]');
  // Part 1
  for (let i = 0; i < 4; i++) {
    await page.waitForSelector('[data-testid="ielts-q-text"]', { timeout: 30000 });
    if (i === 0) { ok('Part 1 question shown', /grow up/i.test(await txt('[data-testid="ielts-q-text"]'))); await shot(`${PREFIX}-3-part1`, 'Question 1 of 4'); }
    await say(P1[i]);
    await next();
  }
  // Part 2
  await page.waitForSelector('[data-testid="prep-timer"]', { timeout: 15000 });
  const t0 = await txt('[data-testid="prep-timer"]');
  await sleep(2200);
  const t1 = await txt('[data-testid="prep-timer"]');
  ok('prep timer counts down from 1:00', /^(1:00|0:5\d)$/.test(t0) && t1 < t0, `${t0} -> ${t1}`);
  await page.type('[data-testid="prep-notes"]', 'night market, Fridays, friends, street food, relax');
  await page.click('[data-testid="prep-hint"]');
  await page.waitForSelector('[data-testid="prep-hint-result"]', { timeout: 60000 });
  ok('prep hint: 4 cues + 3 transitions (ieltsPart2PrepHintPrompt)', (await count('[data-testid="prep-hint-result"] ul:first-of-type li')) === 4 && (await count('[data-testid="prep-hint-result"] ul:last-of-type li')) === 3, (await txt('[data-testid="prep-hint-result"]')).slice(0, 160));
  await shot(`${PREFIX}-4-prep`, 'Cue card');
  await page.evaluate((t) => window.__speechPlans.push([[400, 2000, t]]), P2);
  await page.click('[data-testid="start-talk"]');
  await page.waitForSelector('button[title="Stop recording"]', { timeout: 10000 });
  ok('talk: mic starts automatically', true);
  await sleep(4000);
  const tt = await txt('[data-testid="talk-timer"]');
  ok('talk timer counts up', /^0:0[3-5]$/.test(tt), tt);
  if (FULLTALK) {
    await page.waitForFunction(() => /Sweet spot/.test(document.querySelector('[data-testid="sweet-spot"]')?.textContent || ''), { timeout: 100000 });
    ok('sweet-spot indicator at 1:30', /1:3\d/.test(await txt('[data-testid="talk-timer"]')), await txt('[data-testid="talk-timer"]'));
    await shot(`${PREFIX}-5-talk-sweet`, 'Cue card');
    await page.waitForFunction(() => !document.querySelector('button[title="Stop recording"]'), { timeout: 40000 });
    ok('mic stops cleanly at 2:00', /2:00/.test(await txt('[data-testid="talk-timer"]')) && /Time/.test(await txt('[data-testid="sweet-spot"]')), await txt('[data-testid="talk-timer-row"]'));
  } else {
    await sleep(6000);
    await stopMic();
    await page.waitForFunction(() => !document.querySelector('button[title="Stop recording"]'), { timeout: 10000 });
    await shot(`${PREFIX}-5-talk`, 'Cue card');
  }
  await sleep(1200);
  await next();
  // Part 3
  for (let i = 0; i < 4; i++) {
    await page.waitForSelector('[data-testid="ielts-q-text"]', { timeout: 60000 });
    const q = await txt('[data-testid="ielts-q-text"]');
    if (i === 1) {
      ok('Part 3 follow-up written from his answer (ieltsPart3FollowUpPrompt)', (await tasks()).includes('ielts-followup') && !/^What makes a neighborhood/.test(q), q);
      await shot(`${PREFIX}-6-followup`, 'follow-up');
    }
    await say(P3[i]);
    await next();
  }
  // Scoring -> report
  await page.waitForSelector('[data-testid="ielts-report"]', { timeout: 180000 });
  const calls = await tasks();
  ok('AI calls: prep hint, follow-up, eval', calls.includes('ielts-prep') && calls.includes('ielts-followup') && calls.includes('ielts-eval'), JSON.stringify(calls));
  const overall = await txt('[data-testid="ielts-overall"]');
  ok('report: overall band (0.5 steps)', /^\d\.[05]$/.test(overall), overall);
  ok('report: 4 criteria', (await count('[data-testid="ielts-criterion"]')) === 4, await txt('[data-testid="ielts-band"]'));
  ok('report: top 3 blockers', (await count('[data-testid="ielts-blockers"] li')) === 3);
  ok('report: part-by-part notes', (await count('[data-testid="ielts-part-notes"] p.font-semibold')) >= 2);
  ok('report: Part 2 recording playable', await page.evaluate(() => /Your Part 2 talk/.test(document.querySelector('[data-testid="ielts-part-notes"]')?.innerText || '')));
  ok('report: target-band rewrite with Listen', !!(await page.$('[data-testid="ielts-upgrade"]')) && /Listen/.test(await txt('[data-testid="ielts-upgrade"]')));
  const critSum = await page.$$eval('[data-testid="ielts-criterion"] div.text-xl', (els) => els.map((e) => parseFloat(e.textContent)));
  const avg = critSum.reduce((a, b) => a + b, 0) / 4;
  const want = (() => { const w = Math.floor(avg), f = avg - w; return f >= 0.75 ? w + 1 : f >= 0.25 ? w + 0.5 : w; })();
  ok('overall = official rounding of the 4 criteria', parseFloat(overall) === want, `${critSum.join('/')} avg ${avg} -> ${want}`);
  await page.evaluate(() => document.querySelector('[data-testid="ielts-save-phrase"]:not([disabled])')?.click());
  await sleep(400);
  ok('one-tap phrase save', (await count('[data-testid="ielts-save-phrase"][disabled]')) >= 1);
  await shot(`${PREFIX}-7-report`);
  await shot(`${PREFIX}-8-band`, 'rounded the IELTS way');
  await sleep(5000); // background saves

  // Supabase
  const rows = (await sb.from('ielts_speaking_sessions').select('id,set_id,mode,target_band,overall,fluency,vocabulary,grammar,pronunciation,part2_audio_path,turns').order('created_at', { ascending: false })).data || [];
  const row = rows[0];
  ok('session row saved', rows.length === hadSessions + 1 && row?.set_id === 'hometown' && row?.mode === 'full' && row?.target_band === '7.0', JSON.stringify({ n: rows.length, set: row?.set_id, overall: row?.overall, p: row?.pronunciation }));
  ok('row: 9 turns incl. the follow-up, 4 sub-bands', Array.isArray(row?.turns) && row.turns.length === 9 && row.turns.some((t) => t.followUp) && [row.fluency, row.vocabulary, row.grammar, row.pronunciation].every((x) => x > 0));
  ok('row: Part 2 audio path in my folder', !!row?.part2_audio_path && row.part2_audio_path.startsWith(`${uidSelf}/ielts/`), row?.part2_audio_path || 'none');
  const recs = (await sb.from('recordings').select('kind,question_type').eq('answer_id', row?.id)).data || [];
  ok('recordings: Part 2 + other answers (kind ielts)', recs.some((r) => r.question_type === 'part2') && recs.filter((r) => r.kind === 'ielts').length >= 5, recs.map((r) => r.question_type).join(','));

  // Hub updates, plan hook, progress, reload
  await page.goto(`${BASE}/ielts`, { waitUntil: 'networkidle0' });
  await page.waitForSelector('[data-testid="skill-speaking"]', { timeout: 30000 });
  const sp = await txt('[data-testid="skill-speaking"]');
  ok('hub tracker shows the new Speaking band after reload', sp.startsWith(overall), sp);
  const skillVals = (await Promise.all(['speaking', 'writing', 'reading', 'listening'].map((k) => txt(`[data-testid="skill-${k}"]`)))).map((t) => parseFloat(t)).filter((x) => Number.isFinite(x));
  const hubWant = (() => { const a = skillVals.reduce((x, y) => x + y, 0) / skillVals.length, w = Math.floor(a), f = a - w; return f >= 0.75 ? w + 1 : f >= 0.25 ? w + 0.5 : w; })();
  ok('hub overall from all scored skills', parseFloat(await txt('[data-testid="ielts-hub-overall"]')) === hubWant, `${skillVals.join('+')} -> ${await txt('[data-testid="ielts-hub-overall"]')}`);
  ok('hub trend', !!(await page.$('[data-testid="ielts-trend"]')));
  await shot(`${PREFIX}-9-hub-after`);
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle0' });
  await sleep(2500);
  const planItem = await page.$eval('[data-testid="plan-item"][data-kind="ielts"]', (e) => e.getAttribute('data-done')).catch(() => null);
  // The rotation (incl. Sunday's weakest skill and the adaptive Thursday swap) can put this item on any day; plans are fixed per day.
  ok(`plan: the IELTS Speaking item, when today's plan has one, is ticked (${planItem})`, planItem === null || planItem === '1', String(planItem));
  await page.goto(`${BASE}/progress`, { waitUntil: 'networkidle0' });
  await page.waitForSelector('[data-testid="progress-ielts"]', { timeout: 20000 });
  ok('Progress shows the IELTS Speaking band', (await txt('[data-testid="progress-ielts"]')).includes(overall));
  await page.goto(`${BASE}/ielts/speaking`, { waitUntil: 'networkidle0' });
  await page.waitForSelector('[data-testid="ielts-history"]', { timeout: 20000 });
  await page.evaluate(() => document.querySelector('[data-testid="ielts-history"] button').click());
  await page.waitForSelector('[data-testid="ielts-report"]', { timeout: 10000 });
  ok('past mock reopens from history', (await txt('[data-testid="ielts-overall"]')) === overall);
} catch (e) {
  ok('unexpected error', false, String(e));
  await page.screenshot({ path: `/tmp/ielts-fail-${PREFIX}.png`, fullPage: true }).catch(() => {});
}
const real = errors.filter((e) => !/favicon|Failed to load resource: the server responded with a status of (400|401|429|502)/.test(e));
console.log(real.length ? `PAGE ERRORS:\n${real.join('\n')}` : 'No page errors');
console.log(results.filter((r) => r.startsWith('FAIL')).length ? 'SOME TESTS FAILED' : 'ALL PASSED');
await browser.close();
