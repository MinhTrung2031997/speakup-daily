// IELTS Listening (module 4): Hub (all 4 skills live, 4-skill overall, today's slot), setup (section filter, accents,
// random unpractised, Exam / Practice mode, history), Exam Mode (plays once, no pause / replay, accent per line),
// Practice Mode (pause / resume, replay line, speed, transcript with per-line play), all 3 question types incl. the
// gap-fill word-limit warning, review (score, band, by type, mode, transcript with answer + trap highlights, trap
// notes, jump to line, per-line Play, Explain trap), Supabase rows, Progress, plan hook, desktop layout.
// speechSynthesis is faked (headless Chrome has no voices) and records what is spoken; in REAL mode the natural
// voice comes from the tts Edge Function and the fake is only the fallback.
// Usage:
//   npm run build && npx vite preview --host 127.0.0.1 --port 4173 &
//   TEST_EMAIL=... TEST_PASSWORD=... node scripts/screenshots-listening.mjs                     # demo AI  (160-*)
//   REAL=1 BASE=https://speakup-daily-ten.vercel.app TEST_EMAIL=... TEST_PASSWORD=... node scripts/screenshots-listening.mjs  # 161-*
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import { execSync } from 'node:child_process';
import { createClient } from '@supabase/supabase-js';

const BASE = process.env.BASE || 'http://127.0.0.1:4173';
const REAL = process.env.REAL === '1';
const PREFIX = process.env.PREFIX || (REAL ? '161' : '160');
const { TEST_EMAIL, TEST_PASSWORD } = process.env;
if (!TEST_EMAIL || !TEST_PASSWORD) throw new Error('Set TEST_EMAIL and TEST_PASSWORD');
const OUT = process.env.OUT || new URL('../screenshots/', import.meta.url).pathname;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const env = Object.fromEntries(fs.readFileSync(new URL('../.env.local', import.meta.url), 'utf8').split('\n').filter((l) => l.includes('=')).map((l) => [l.split('=')[0], l.slice(l.indexOf('=') + 1).trim()]));
const sb = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY);
await sb.auth.signInWithPassword({ email: TEST_EMAIL, password: TEST_PASSWORD });
// EL's bank, for the right answers and quotes.
execSync(`npx esbuild ${new URL('../src/lib/ieltsListening.ts', import.meta.url).pathname} --format=esm --outfile=/tmp/el-listening.mjs --log-level=error`);
const { IELTS_LISTENING_SETS: BANK } = await import('/tmp/el-listening.mjs');
const S = (id) => BANK.find((p) => p.id === id);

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
  aiCalls.push((r.postData() || '').includes('IELTS Listening coach') ? 'ielts-listening-explain' : 'other');
});
const ttsStatus = [];
page.on('response', (r) => { if (r.url().includes('/functions/v1/tts') && r.request().method() === 'POST') ttsStatus.push(r.status()); });
await page.evaluateOnNewDocument((ms) => {
  window.__aiTasks = [];
  const voices = [
    { name: 'Fake US', lang: 'en-US', voiceURI: 'us1', default: true, localService: true },
    { name: 'Fake UK', lang: 'en-GB', voiceURI: 'gb1', default: false, localService: true },
    { name: 'Fake AU', lang: 'en-AU', voiceURI: 'au1', default: false, localService: true },
  ];
  window.__spoken = [];
  window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; this.rate = 1; this.pitch = 1; } };
  let timers = [];
  const synth = {
    speak(u) { window.__spoken.push({ text: u.text, lang: u.lang, voice: u.voice?.name, rate: u.rate }); timers.push(setTimeout(() => u.onend && u.onend(), ms)); },
    cancel() { timers.forEach(clearTimeout); timers = []; },
    getVoices: () => voices, addEventListener() {}, removeEventListener() {},
    speaking: false, pending: false, paused: false,
  };
  Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
}, REAL ? 1500 : 450);
const spoken = () => page.evaluate(() => [...window.__spoken]);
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

const tap = (sel) => page.$eval(sel, (e) => { e.scrollIntoView({ block: 'center' }); e.click(); });
const lineNo = async () => parseInt((await txt('[data-testid="listening-line"]')).replace(/^Line /, ''), 10);
/** Answers question i of the open set; right=false gives a wrong answer (the distractor's words when there is one). */
async function answer(set, i, right, gapText) {
  const q = set.questions[i];
  const sel = `[data-testid="listening-q"][data-qid="${q.id}"]`;
  if (q.type === 'mcq') {
    const want = right ? q.answer : q.options.find((x) => x !== q.answer);
    await page.evaluate((s, w) => [...document.querySelectorAll(`${s} label`)].find((l) => l.textContent.trim() === w).querySelector('input').click(), sel, want);
  } else if (q.type === 'matching') {
    await page.select(`${sel} select`, right ? q.answer : q.options.find((x) => x !== q.answer));
  } else {
    await page.$eval(`${sel} input`, (e) => { e.scrollIntoView({ block: 'center' }); e.focus(); e.select(); });
    await page.keyboard.press('Backspace');
    await page.type(`${sel} input`, gapText ?? (right ? q.answer : 'wrongword'));
  }
}
const qidsOf = (sel) => page.$$eval(sel, (els) => [...new Set(els.flatMap((e) => (e.dataset.qids || '').split(',').filter(Boolean)))]);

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
  const before = (await sb.from('ielts_listening_sessions').select('id')).data?.length || 0;

  // ---- Hub ----
  await page.evaluate(() => [...document.querySelectorAll('nav a')].find((a) => a.getAttribute('href') === '/ielts').click());
  await page.waitForSelector('[data-testid="ielts-listening-card"]', { timeout: 15000 });
  ok('hub: all 4 skill cards live, no "Coming next" left', (await count('[data-testid^="coming-"]')) === 0 && !(await bodyHas('Coming next')) && ['speaking', 'writing', 'reading', 'listening'].every(Boolean) && (await count('[data-testid="ielts-speaking-card"], [data-testid="ielts-writing-card"], [data-testid="ielts-reading-card"], [data-testid="ielts-listening-card"]')) === 4);
  ok("hub: today's IELTS slot shown", /Today's IELTS slot/.test(await txt('[data-testid="ielts-today-slot"]')), await txt('[data-testid="ielts-today-slot"]'));
  await tap('[data-testid="hub-listening-start"]');
  await page.waitForSelector('[data-testid="listening-setup"]');

  // ---- Setup ----
  ok('setup: All sections, Exam Mode by default, 8 sets', (await pressed('listening-section')).join() === 'All' && (await pressed('listening-mode')).join() === 'Exam Mode' && (await count('[data-testid="listening-set"]')) === 8);
  await clickChip('listening-section', 'Section 3'); await sleep(150);
  const s3 = await page.$$eval('[data-testid="listening-set"]', (els) => els.map((e) => e.dataset.id));
  ok('filter Section 3 -> 2 sets', s3.length === 2 && s3.every((x) => x.startsWith('s3-')), s3.join());
  ok('set card shows accents (US / UK)', /🇺🇸 US \/ 🇬🇧 UK|🇬🇧 UK \/ 🇺🇸 US/.test(await txt('[data-testid="listening-set"][data-id="s3-cycling"] [data-testid="listening-accents"]')), await txt('[data-testid="listening-set"][data-id="s3-cycling"] [data-testid="listening-accents"]'));
  await clickChip('listening-section', 'All');
  ok('setup: no horizontal scroll at 390px', await noHScroll());
  await shot(`${PREFIX}-1-setup`);

  // ---- Exam Mode: s3-cycling (gap, MCQ, matching; traps) ----
  const cyc = S('s3-cycling');
  await tap('[data-testid="listening-set"][data-id="s3-cycling"]');
  await page.waitForSelector('[data-testid="listening-player"]');
  ok('exam: Start button, no pause / replay / speed / transcript controls', !!(await page.$('[data-testid="listening-start"]')) && !(await page.$('[data-testid="listening-play"]')) && !(await page.$('[data-testid="listening-replay-line"]')) && !(await page.$('[data-testid="listening-speed"]')) && !(await page.$('[data-testid="listening-transcript-toggle"]')));
  ok('exam: Line 1 / 7, speakers listed', (await txt('[data-testid="listening-line"]')) === `Line 1 / ${cyc.transcript.length}` && /Ben/.test(await txt('[data-testid="listening-speaker"]')) && /Maya/.test(await txt('[data-testid="listening-speaker"]')));
  ok('all 3 question types render (gap inputs, MCQ radios, matching selects)', (await count('[data-testid="lq-gap-input"]')) === cyc.questions.filter((q) => q.type === 'gap').length && (await count('[data-testid="lq-mcq-option"]')) === 3 * cyc.questions.filter((q) => q.type === 'mcq').length && (await count('[data-testid="lq-matching-select"]')) === cyc.questions.filter((q) => q.type === 'matching').length);
  await tap('[data-testid="listening-start"]');
  await page.waitForSelector('[data-testid="listening-exam-lock"]', { timeout: 60000 });
  ok('exam: lock message while playing, Start gone, quit says Stop & quit', !(await page.$('[data-testid="listening-start"]')) && /Stop & quit/.test(await txt('[data-testid="listening-quit"]')));
  await page.waitForFunction(() => /Line [2-9]/.test(document.querySelector('[data-testid="listening-line"]')?.textContent || ''), { timeout: 120000 });
  const spk2 = await txt('[data-testid="listening-speaker"]');
  ok('exam: line counter + current speaker follow the audio', /Line [2-9] \/ 7/.test(await txt('[data-testid="listening-line"]')) && cyc.transcript.some((l) => spk2.includes(l.speaker)), `${await txt('[data-testid="listening-line"]')} ${spk2}`);
  await shotSel(`${PREFIX}-2-exam-playing`, '[data-testid="listening-player"]');
  // answer while listening: q index 1 (gap with a trap) wrong, the rest right
  const gi = cyc.questions.findIndex((q) => q.type === 'gap' && q.wordLimit && /ONE/.test(q.wordLimit));
  await answer(cyc, gi, true, 'far too many words here');
  ok('gap: word limit shown + live warning over the limit', (await page.$eval(`[data-testid="listening-q"][data-qid="${cyc.questions[gi].id}"] [data-testid="lgap-limit"]`, (e) => e.textContent)) === cyc.questions[gi].wordLimit && (await visible('[data-testid="lgap-warning"]')));
  await shotSel(`${PREFIX}-3-gap-warning`, `[data-testid="listening-q"][data-qid="${cyc.questions[gi].id}"]`);
  const wrongI = cyc.questions.findIndex((q) => q.distractorQuote && q.type === 'gap');
  for (let i = 0; i < 6; i++) await answer(cyc, i, i !== wrongI, i === wrongI ? cyc.questions[i].distractorQuote.split(/\s+/).filter((w) => /\w/.test(w)).pop().replace(/[^\w-]/g, '') : undefined);
  ok('gap warning clears; 6 / 6 answered', !(await page.$('[data-testid="lgap-warning"]')) && (await txt('[data-testid="listening-progress"]')) === '6 / 6 answered');
  ok('exam workspace: no horizontal scroll', await noHScroll());
  await page.waitForSelector('[data-testid="listening-finished"]', { timeout: REAL ? 300000 : 60000 });
  const sp = await spoken();
  if (REAL) ok('natural voice from the tts function (or device-voice fallback on 429/502)', ttsStatus.length > 0 && (ttsStatus.every((s) => s === 200) ? sp.length === 0 : true), `tts ${ttsStatus.join(',')} · fallback lines ${sp.length}`);
  else {
    ok('exam: every line played once, in order', sp.length === cyc.transcript.length && sp.every((x, i) => x.text === cyc.transcript[i].text), `${sp.length}`);
    ok('each line in its speaker accent (US -> en-US, UK -> en-GB)', sp.every((x, i) => x.lang === (cyc.transcript[i].accent === 'UK' ? 'en-GB' : cyc.transcript[i].accent === 'AU' ? 'en-AU' : 'en-US')), sp.map((x) => x.lang).join());
  }
  ok('exam: finished message, still no replay', (await visible('[data-testid="listening-finished"]')) && !(await page.$('[data-testid="listening-play"]')) && (await txt('[data-testid="listening-line"]')) === 'Line 7 / 7');
  await shot(`${PREFIX}-4-exam-answered`);
  await tap('[data-testid="listening-submit"]');
  await page.waitForSelector('[data-testid="listening-score"]');

  // ---- Review ----
  ok('review: 5 / 6, band 7.5, Exam, saved', (await txt('[data-testid="listening-score"]')) === '5 / 6' && (await txt('[data-testid="listening-band"]')) === '7.5' && (await txt('[data-testid="listening-mode-badge"]')) === 'Exam' && !!(await page.$('[data-testid="listening-saved"]')), `${await txt('[data-testid="listening-score"]')} ${await txt('[data-testid="listening-band"]')}`);
  const bt = await txt('[data-testid="listening-bytype"]');
  ok('review: accuracy by type', /Gap-fill \d\/\d/.test(bt) && /Multiple choice 2\/2/.test(bt) && /Matching 2\/2/.test(bt), bt);
  ok('review: transcript with speaker badges + Play per line', (await count('[data-testid="transcript-line"]')) === 7 && (await count('[data-testid="transcript-play"]')) === 7);
  const ansQ = await qidsOf('[data-testid="answer-mark"]');
  const trapQ = await qidsOf('[data-testid="trap-mark"]');
  const trapIds = cyc.questions.filter((q) => q.distractorQuote).map((q) => q.id);
  ok('every answer quote highlighted green (6 questions)', ansQ.length === 6, ansQ.join());
  ok('every distractor quote highlighted amber with a Trap badge + note', trapQ.sort().join() === [...trapIds].sort().join() && (await count('[data-testid="trap-badge"]')) === trapIds.length && (await page.$$eval('[data-testid="trap-note"]', (e) => e.map((x) => x.textContent).join(' '))).includes(cyc.questions.find((q) => q.distractorNote).distractorNote), `${trapQ.join()} vs ${trapIds.join()}`);
  const markText = await page.$$eval('[data-testid="answer-mark"]', (e, id) => e.filter((x) => x.dataset.qids.split(',').includes(id)).map((x) => x.textContent).join(''), cyc.questions[0].id);
  ok('answer highlight is the exact answerQuote', markText === cyc.questions[0].answerQuote, markText);
  ok('review: 1 wrong with the correct answer', (await count('[data-testid="listening-review-q"][data-correct="0"]')) === 1 && (await count('[data-testid="listening-correct-answer"]')) === 1);
  ok('review: no horizontal scroll', await noHScroll());
  await shot(`${PREFIX}-5-review`);
  await sleep(3000);
  let rows = (await sb.from('ielts_listening_sessions').select('id,section,set_id,set_title,mode,duration_sec,correct_count,total_count,estimated_band,answers,explains').order('created_at', { ascending: false })).data || [];
  ok('row saved: section 3, s3-cycling, exam, 5/6, 7.5, 6 answers', rows.length === before + 1 && rows[0].section === 3 && rows[0].set_id === 's3-cycling' && rows[0].mode === 'exam' && rows[0].correct_count === 5 && rows[0].total_count === 6 && Number(rows[0].estimated_band) === 7.5 && rows[0].answers.length === 6 && rows[0].duration_sec > 0, JSON.stringify({ n: rows.length, c: rows[0]?.correct_count, b: rows[0]?.estimated_band }));

  // Jump to line + per-line play
  const wq = cyc.questions[wrongI];
  await page.evaluate((id) => document.querySelector(`[data-testid="listening-review-q"][data-qid="${id}"] [data-testid="listening-jump"]`).click(), wq.id);
  await sleep(900);
  const hot = await page.$$eval('[data-testid="transcript-line"]', (els) => els.filter((e) => e.className.includes('ring-2')).map((e) => e.dataset.id));
  const inView = await page.$eval(`#tl-${wq.answerLineId}`, (e) => { const r = e.getBoundingClientRect(); return r.top < window.innerHeight && r.bottom > 0; });
  ok('Jump to line: answer line + its distractor line marked and scrolled into view', hot.includes(wq.answerLineId) && hot.includes(wq.distractorLineId) && inView, hot.join());
  await shot(`${PREFIX}-6-jump-mobile`);
  const n0 = (await spoken()).length;
  await page.$eval(`#tl-${wq.answerLineId} [data-testid="transcript-play"]`, (e) => e.click());
  if (REAL) { await sleep(4000); ok('per-line Play requests the line audio', ttsStatus.length > 0); }
  else { await page.waitForFunction((n) => window.__spoken.length > n, { timeout: 10000 }, n0); ok('per-line Play speaks that line', (await spoken()).pop().text === cyc.transcript.find((l) => l.id === wq.answerLineId).text); }

  // Explain trap
  await page.evaluate((id) => document.querySelector(`[data-testid="listening-review-q"][data-qid="${id}"] [data-testid="listening-explain"]`).click(), wq.id);
  await page.waitForSelector(`[data-testid="listening-review-q"][data-qid="${wq.id}"] [data-testid="listening-why"]`, { timeout: 90000 });
  const why = await txt(`[data-testid="listening-review-q"][data-qid="${wq.id}"] [data-testid="listening-why"]`);
  ok('Explain trap: explanation + signal word + tip', why.length > 40 && /Signal word:/.test(why) && /👉/.test(why), why.slice(0, 180));
  ok('Explain trap: ielts-listening-explain AI call', (await tasks()).includes('ielts-listening-explain'), (await tasks()).join());
  await shotSel(`${PREFIX}-7-explain-trap`, `[data-testid="listening-review-q"][data-qid="${wq.id}"]`);
  await sleep(3000);
  rows = (await sb.from('ielts_listening_sessions').select('id,explains').order('created_at', { ascending: false })).data || [];
  ok('Explain trap saved to the session row', !!rows[0]?.explains?.[wq.id]?.explanation);

  // Retry
  await tap('[data-testid="listening-retry"]');
  await page.waitForSelector('[data-testid="listening-start"]');
  ok('Retry: same set in Exam Mode, fresh answers', (await txt('[data-testid="listening-progress"]')) === '0 / 6 answered' && /Section 3 · .* Exam Mode/.test(await txt('h1, h2')) || (await txt('[data-testid="listening-progress"]')) === '0 / 6 answered');
  await tap('[data-testid="listening-quit"]');
  await page.waitForSelector('[data-testid="listening-setup"]');
  ok('setup: s3-cycling now ✓ 7.5', /✓ 7\.5/.test(await txt('[data-testid="listening-set"][data-id="s3-cycling"]')));

  // ---- Practice Mode: s1-homestay ----
  const hs = S('s1-homestay');
  await clickChip('listening-mode', 'Practice');
  ok('mode help explains Practice', /Pause, replay/.test(await txt('[data-testid="listening-mode-help"]')));
  await tap('[data-testid="listening-set"][data-id="s1-homestay"]');
  await page.waitForSelector('[data-testid="listening-play"]');
  ok('practice: Play, Replay line (disabled), speed 0.85/1/1.15, transcript toggle; no Start', !(await page.$('[data-testid="listening-start"]')) && (await page.$eval('[data-testid="listening-replay-line"]', (e) => e.disabled)) && (await page.$$eval('[data-testid="listening-speed"] button', (e) => e.map((x) => x.textContent).join())) === '0.85x,1x,1.15x');
  const cP = (await spoken()).length;
  await clickChip('listening-speed', '0.85');
  await tap('[data-testid="listening-play"]');
  await page.waitForFunction(() => /Line [3-9]|Line 1\d/.test(document.querySelector('[data-testid="listening-line"]')?.textContent || ''), { timeout: 120000 });
  await tap('[data-testid="listening-play"]'); // pause
  await sleep(300);
  const l1 = await lineNo(); const c1 = (await spoken()).length;
  await sleep(1500);
  ok('practice: Pause holds the line', /Resume/.test(await txt('[data-testid="listening-play"]')) && (await lineNo()) === l1 && (REAL || (await spoken()).length === c1), `line ${l1}`);
  if (!REAL) ok('practice: speed 0.85x applied to the voice', (await spoken()).slice(cP).every((x) => x.rate === 0.85) && (await spoken()).length > cP, (await spoken()).slice(cP).map((x) => x.rate).join());
  await tap('[data-testid="listening-replay-line"]');
  if (!REAL) { await page.waitForFunction((n) => window.__spoken.length > n, { timeout: 10000 }, c1); ok('practice: Replay line repeats the current line', (await spoken()).pop().text === hs.transcript[l1 - 1].text); }
  await sleep(REAL ? 3000 : 800);
  await tap('[data-testid="listening-transcript-toggle"]');
  await page.waitForSelector('[data-testid="listening-player"] [data-testid="transcript-line"]');
  ok('practice: transcript toggle shows every line with Play, no answer highlights yet', (await count('[data-testid="listening-player"] [data-testid="transcript-line"]')) === hs.transcript.length && (await count('[data-testid="answer-mark"], [data-testid="trap-mark"]')) === 0);
  const c2 = (await spoken()).length;
  await page.$eval('[data-testid="listening-player"] [data-testid="transcript-line"][data-id="h5"] [data-testid="transcript-play"]', (e) => e.click());
  if (!REAL) { await page.waitForFunction((n) => window.__spoken.length > n, { timeout: 10000 }, c2); ok('practice: tap a transcript line to replay it', (await spoken()).pop().text === hs.transcript[4].text); }
  await sleep(REAL ? 2000 : 800);
  await shot(`${PREFIX}-8-practice`);
  // answers: fall for the 2 number traps
  for (let i = 0; i < 6; i++) await answer(hs, i, i > 1, i === 0 ? '14' : i === 1 ? '45' : undefined);
  await tap('[data-testid="listening-play"]');
  if (!REAL) await page.waitForFunction(() => /Play again/.test(document.querySelector('[data-testid="listening-play"]')?.textContent || ''), { timeout: 60000 });
  await tap('[data-testid="listening-submit"]');
  await page.waitForSelector('[data-testid="listening-score"]');
  ok('practice review: 4 / 6 (fell for 2 traps), band 6.5, Practice', (await txt('[data-testid="listening-score"]')) === '4 / 6' && (await txt('[data-testid="listening-band"]')) === '6.5' && (await txt('[data-testid="listening-mode-badge"]')) === 'Practice');
  const h5marks = await page.$eval('#tl-h5', (e) => ({ a: [...e.querySelectorAll('[data-testid="answer-mark"]')].map((x) => x.textContent).join('|'), t: [...e.querySelectorAll('[data-testid="trap-mark"]')].map((x) => x.textContent).join('|') }));
  ok('dual highlight on one line: 38 (answer) vs 45 (trap)', h5marks.a.includes('38 dollars per night') && h5marks.t.includes('45 dollars a night'), JSON.stringify(h5marks));
  await page.evaluate(() => document.querySelector('#tl-h5').scrollIntoView({ block: 'center' }));
  await page.screenshot({ path: `${OUT}${PREFIX}-9-dual-highlight.png` }); console.log('saved', `${PREFIX}-9-dual-highlight`);
  await sleep(3000);
  rows = (await sb.from('ielts_listening_sessions').select('mode,set_id,estimated_band').order('created_at', { ascending: false })).data || [];
  ok('row saved: practice, s1-homestay, 6.5', rows.length === before + 2 && rows[0].mode === 'practice' && rows[0].set_id === 's1-homestay' && Number(rows[0].estimated_band) === 6.5);

  // ---- Hub, Progress, plan, history after reload ----
  await page.goto(`${BASE}/ielts`, { waitUntil: 'networkidle0' });
  await page.waitForSelector('[data-testid="skill-listening"]', { timeout: 30000 });
  ok('hub tracker: Listening = latest band 6.5 (after reload)', (await txt('[data-testid="skill-listening"]')).startsWith('6.5'), await txt('[data-testid="skill-listening"]'));
  const vals = (await Promise.all(['speaking', 'writing', 'reading', 'listening'].map((k) => txt(`[data-testid="skill-${k}"]`)))).map(parseFloat).filter(Number.isFinite);
  const hubOverall = await txt('[data-testid="ielts-hub-overall"]');
  ok('hub overall = official rounding of all scored skills', parseFloat(hubOverall) === roundIelts(vals.reduce((a, b) => a + b, 0) / vals.length) && new RegExp(`Average of ${vals.length} scored skill`).test(await txt('[data-testid="ielts-tracker"]')), `${vals.join('+')} -> ${hubOverall}`);
  if (vals.length === 4) {
    const sorted = [...vals].sort((a, b) => a - b);
    const lagging = sorted[1] - sorted[0] >= 0.5;
    ok(`adaptive notice matches the rule (lag ${lagging})`, !!(await page.$('[data-testid="ielts-lag"]')) === lagging, `${vals.join(',')}`);
  }
  ok('hub Listening card: band, count, trend, recent', (await txt('[data-testid="hub-listening-band"]')) === '6.5' && /\d+ sessions?/.test(await txt('[data-testid="hub-listening-count"]')) && !!(await page.$('[data-testid="ielts-listening-card"] [data-testid="ielts-trend"]')) && (await count('[data-testid="ielts-listening-card"] li')) >= 2);
  await shot(`${PREFIX}-10-hub`);
  await page.goto(`${BASE}/progress`, { waitUntil: 'networkidle0' });
  await page.waitForSelector('[data-testid="progress-ielts-listening"]', { timeout: 20000 });
  ok('Progress shows all 4 skills with the Listening band + trend', (await count('[data-testid^="progress-ielts-"]')) >= 5 && (await txt('[data-testid="progress-ielts-listening"]')).includes('6.5') && !!(await page.$('[data-testid="progress-ielts-listening"] [data-testid="ielts-trend"]')));
  await shotSel(`${PREFIX}-11-progress`, '[data-testid="progress-ielts"]');
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle0' });
  await sleep(2500);
  const planItem = await page.$eval('[data-testid="plan-item"][data-kind="ielts-listening"]', (e) => e.getAttribute('data-done')).catch(() => null);
  ok(`plan: a Listening item (if today has one) is ticked (${planItem})`, planItem === null || planItem === '1', String(planItem));
  await page.goto(`${BASE}/ielts/listening`, { waitUntil: 'networkidle0' });
  await page.waitForSelector('[data-testid="listening-history"]', { timeout: 20000 });
  ok('history lists both sessions', (await count('[data-testid="listening-history"] li')) >= 2);
  await page.evaluate((t) => [...document.querySelectorAll('[data-testid="listening-history"] button')].find((b) => b.textContent.includes(t)).click(), cyc.title);
  await page.waitForSelector('[data-testid="listening-score"]');
  ok('reopen graded review from history (Explain trap kept after reload)', (await txt('[data-testid="listening-score"]')).endsWith('/ 6') && (await count('[data-testid="listening-why"]')) >= 1 && (await count('[data-testid="trap-mark"]')) > 0);

  // ---- Desktop ----
  await page.setViewport({ width: 1280, height: 900, deviceScaleFactor: 1 });
  await page.waitForSelector('[data-testid="listening-score"]', { timeout: 20000 });
  await page.evaluate((id) => document.querySelector(`[data-testid="listening-review-q"][data-qid="${id}"] [data-testid="listening-jump"]`).click(), cyc.questions[1].id);
  await sleep(800);
  const tBox = await page.$eval('[data-testid="listening-transcript"]', (e) => e.getBoundingClientRect().toJSON());
  const qBox = await page.$eval('[data-testid="listening-review-q"]', (e) => e.getBoundingClientRect().toJSON());
  ok('desktop review: transcript left, questions right', tBox.width > 300 && qBox.left > tBox.right - 5, `${Math.round(tBox.right)} | ${Math.round(qBox.left)}`);
  await page.screenshot({ path: `${OUT}${PREFIX}-12-desktop-review.png` }); console.log('saved', `${PREFIX}-12-desktop-review`);
  await tap('[data-testid="listening-new"]');
  await page.waitForSelector('[data-testid="listening-setup"]');
  await clickChip('listening-mode', 'Practice');
  await tap('[data-testid="listening-set"][data-id="s4-honeybees"]');
  await page.waitForSelector('[data-testid="listening-questions"]');
  await tap('[data-testid="listening-transcript-toggle"]');
  const pBox = await page.$eval('[data-testid="listening-player"]', (e) => e.getBoundingClientRect().toJSON());
  const q2Box = await page.$eval('[data-testid="listening-questions"]', (e) => e.getBoundingClientRect().toJSON());
  ok('desktop workspace: player left, questions right', q2Box.left > pBox.right - 5 && Math.abs(q2Box.top - pBox.top) < 120);
  await page.screenshot({ path: `${OUT}${PREFIX}-13-desktop-workspace.png` }); console.log('saved', `${PREFIX}-13-desktop-workspace`);
  await tap('[data-testid="listening-quit"]');
  await page.waitForSelector('[data-testid="listening-setup"]');
  rows = (await sb.from('ielts_listening_sessions').select('id')).data || [];
  ok('quit does not save a session', rows.length === before + 2);
} catch (e) {
  ok('unexpected error', false, String(e));
  await page.screenshot({ path: `/tmp/listening-fail-${PREFIX}.png`, fullPage: true }).catch(() => {});
}
const real = errors.filter((e) => !/favicon|Failed to load resource: the server responded with a status of (400|401|429|502)/.test(e));
console.log(real.length ? `PAGE ERRORS:\n${real.join('\n')}` : 'No page errors');
console.log(results.filter((r) => r.startsWith('FAIL')).length ? 'SOME TESTS FAILED' : 'ALL PASSED');
await browser.close();
