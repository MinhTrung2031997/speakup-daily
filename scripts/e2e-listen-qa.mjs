// Q+A Listen: Listen on an answer reads the QUESTION (examiner voice), pauses ~1 s, then the ANSWER; Repeat loops the pair.
// Q+A chip toggles answer-only (remembered). Runs in Chromium + WebKit. Local: fake TTS clips, TTS calls counted.
// REAL=1 on prod: real Gemini voice; clips are matched to text through the tts responses (url -> text).
//   TEST_EMAIL=... TEST_PASSWORD=... node scripts/e2e-listen-qa.mjs                                   # 200-*
//   REAL=1 BASE=https://speakup-daily-ten.vercel.app TEST_EMAIL=... TEST_PASSWORD=... node scripts/e2e-listen-qa.mjs   # 201-*
import fs from 'node:fs';
import crypto from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

const { webkit, chromium } = await import(process.env.PLAYWRIGHT || '/workspace/pw-tools/node_modules/playwright/index.mjs');
const BASE = process.env.BASE || 'http://127.0.0.1:4173';
const REAL = process.env.REAL === '1';
const PREFIX = process.env.PREFIX || (REAL ? '201' : '200');
const BROWSERS = (process.env.BROWSERS || 'chromium,webkit').split(',');
const OUT = new URL('../screenshots/', import.meta.url).pathname;
const { TEST_EMAIL, TEST_PASSWORD } = process.env;
if (!TEST_EMAIL || !TEST_PASSWORD) throw new Error('Set TEST_EMAIL and TEST_PASSWORD');
const env = Object.fromEntries(fs.readFileSync(new URL('../.env.local', import.meta.url), 'utf8').split('\n').filter((l) => l.includes('=')).map((l) => [l.split('=')[0], l.slice(l.indexOf('=') + 1).trim()]));
const sb = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY);
const uid = (await sb.auth.signInWithPassword({ email: TEST_EMAIL, password: TEST_PASSWORD })).data.user.id;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const TAG = '[qa-e2e]';
const QUESTION = `${TAG} On Discord, do you usually prefer voice chat, text chat, or just lurking?`;
const UPGRADED = 'Honestly, I love Discord because it lets me talk with people from all over the world. The main reason is that voice chat feels much more natural than typing.';

if (!REAL) {
  const sr = 8000, n = Math.round(sr * 0.6), buf = Buffer.alloc(44 + n);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n, 4); buf.write('WAVE', 8); buf.write('fmt ', 12); buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22); buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr, 28); buf.writeUInt16LE(1, 32); buf.writeUInt16LE(8, 34);
  buf.write('data', 36); buf.writeUInt32LE(n, 40);
  for (let i = 0; i < n; i++) buf[44 + i] = 128 + Math.round(40 * Math.sin((2 * Math.PI * 440 * i) / sr));
  fs.mkdirSync(new URL('../dist/__e2e/', import.meta.url), { recursive: true });
  fs.writeFileSync(new URL('../dist/__e2e/clip.wav', import.meta.url), buf);
}

// Log every clip that starts playing: {t, src}
const LOG = () => {
  const w = window; w.__starts = [];
  const t0 = performance.now();
  const orig = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () {
    const a = this;
    if (!a.__l) { a.__l = 1; a.addEventListener('playing', () => { if (!(a.src || '').startsWith('data:')) w.__starts.push({ t: Math.round(performance.now() - t0), src: a.src }); }); }
    return orig.call(this);
  };
};

const cleanup = async () => {
  await sb.from('answers').delete().like('question', `${TAG}%`);
  await sb.from('daily_questions').delete().like('question', `${TAG}%`);
};
await cleanup();
const today = new Date().toISOString().slice(0, 10);
const qid = crypto.randomUUID(), aid = crypto.randomUUID();
let r = await sb.from('daily_questions').insert({ id: qid, user_id: uid, question: QUESTION, question_date: today, topic_name: 'Discord small talk' });
if (r.error) throw new Error(r.error.message);
r = await sb.from('answers').insert({ id: aid, user_id: uid, question_id: qid, question: QUESTION, topic_name: 'Discord small talk', answer: 'I like voice chat.', answer_date: today,
  upgrade: { natural: UPGRADED, structure: { point: 'x', reason: 'y', example: 'z', wrapUp: 'w' }, phrases: [], corrections: [], encouragement: 'Nice!' } });
if (r.error) throw new Error(r.error.message);

const results = [];
const ok = (name, cond, extra = '') => { results.push(`${cond ? 'PASS' : 'FAIL'} ${name}${extra ? ` (${extra})` : ''}`); console.log(results.at(-1)); };

async function run(kind) {
  const browser = kind === 'webkit' ? await webkit.launch() : await chromium.launch();
  const ctx = await browser.newContext(kind === 'webkit'
    ? { serviceWorkers: 'block', viewport: { width: 820, height: 1180 }, hasTouch: true }
    : { serviceWorkers: 'block', viewport: { width: 1280, height: 900 } });
  await ctx.addInitScript(LOG);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => { if (!/due to access control checks/.test(String(e))) errors.push(String(e)); });
  const urlText = new Map(); // clip url (no query) -> {text, voice}
  let ttsCalls = [];
  if (!REAL) {
    await page.route('**/functions/v1/tts', async (route) => {
      const body = JSON.parse(route.request().postData() || '{}');
      ttsCalls.push({ text: body.text, voice: body.voice || '' });
      const url = `${BASE}/__e2e/clip.wav?t=${encodeURIComponent(body.text)}&v=${encodeURIComponent(body.voice || '')}`;
      await sleep(60);
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ url }) });
    });
  } else {
    page.on('response', async (res) => {
      if (!res.url().includes('/functions/v1/tts')) return;
      try { const body = JSON.parse(res.request().postData() || '{}'); const out = await res.json(); if (out?.url) urlText.set(out.url.split('?')[0], { text: body.text, voice: body.voice || '' }); ttsCalls.push({ text: body.text, voice: body.voice || '' }); } catch { /* ignore */ }
    });
  }
  const label = (src) => {
    if (!REAL) { const u = new URL(src); return { text: decodeURIComponent(u.searchParams.get('t') || ''), voice: u.searchParams.get('v') || '' }; }
    return urlText.get(src.split('?')[0]) || { text: '?', voice: '' };
  };
  const seq = async () => (await page.evaluate(() => window.__starts)).map((x) => ({ ...x, ...label(x.src) }));
  const part = (x) => (x.text === QUESTION ? 'Q' : x.text && x.text.length > 3 && UPGRADED.includes(x.text.replace(/\s+/g, ' ').trim().slice(0, 20)) ? 'A' : '?');
  const T = `[${kind}]`;
  const card = `[data-testid="history-card"][data-session="${qid}"]`;

  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('speakup.todayMode', 'daily'); });
  await page.reload({ waitUntil: 'networkidle' });
  await page.fill('#email', TEST_EMAIL); await page.fill('#password', TEST_PASSWORD); await page.click('form button.btn-primary');
  await page.waitForFunction(() => document.body.innerText.includes('Answer builder'), null, { timeout: 60000 });
  if (await page.locator('text=Not now').count()) await page.locator('text=Not now').first().click().catch(() => {});
  const openDetail = async () => {
    await page.goto(`${BASE}/history?tab=daily`, { waitUntil: 'networkidle' });
    await page.waitForSelector(card, { timeout: 30000 });
    await page.locator(`${card} [data-testid="card-open"]`).first().click();
    await sleep(400);
    const fb = page.locator(`${card} summary`, { hasText: 'Feedback, upgrade and retry' }).first();
    if (await fb.count()) { await fb.click(); await sleep(400); }
    await page.locator(`${card} [data-testid="listen-play"]`).first().waitFor({ timeout: 10000 });
  };
  // the upgraded answer's player = the listen player that has the Q+A chip
  const player = () => page.locator(`${card} div:has(> [data-testid="qa-toggle"])`).last();
  const btn = (id) => player().locator(`[data-testid="${id}"]`);
  const waitIdle = (ms) => page.waitForFunction((c) => { const p = [...document.querySelectorAll(`${c} [data-testid="qa-toggle"]`)].pop()?.parentElement; return p && !p.querySelector('[data-testid="listen-stop"]'); }, card, { timeout: ms }).then(() => true, () => false);

  await openDetail();
  ok(`${T} upgraded answer Listen has the Q+A chip, on by default`, (await btn('qa-toggle').count()) === 1 && (await btn('qa-toggle').getAttribute('data-on')) === '1');
  ok(`${T} question shown above the answer for highlighting`, (await page.locator(`${card} [data-testid="qa-question"]`).count()) >= 1);

  // 1) Q then A, once (Repeat off)
  if ((await btn('repeat-toggle').getAttribute('data-on')) === '1') await btn('repeat-toggle').click();
  await page.evaluate(() => { window.__starts = []; });
  ttsCalls = [];
  await btn('listen-play').click();
  const sawQ = await page.waitForFunction((c) => [...document.querySelectorAll(`${c} [data-testid="qa-part"]`)].some((e) => e.dataset.part === 'question'), card, { timeout: REAL ? 60000 : 10000 }).then(() => true, () => false);
  const qHl = await page.locator(`${card} [data-testid="qa-question"]`).last().getAttribute('data-active').catch(() => '');
  await page.screenshot({ path: `${OUT}${PREFIX}-${kind}-1-question.png` });
  const sawA = await page.waitForFunction((c) => [...document.querySelectorAll(`${c} [data-testid="qa-part"]`)].some((e) => e.dataset.part === 'answer'), card, { timeout: REAL ? 90000 : 10000 }).then(() => true, () => false);
  await page.screenshot({ path: `${OUT}${PREFIX}-${kind}-2-answer.png` });
  const idle = await waitIdle(REAL ? 180000 : 20000);
  const s1 = await seq();
  const order = s1.map(part).join('');
  ok(`${T} Listen plays the question, then the answer`, idle && /^QA+/.test(order), order);
  const qi = s1.findIndex((x) => part(x) === 'Q'), ai = s1.findIndex((x) => part(x) === 'A');
  const gap = qi >= 0 && ai > qi ? s1[ai].t - s1[qi].t : -1;
  ok(`${T} ~1 s pause between question and answer (question clip + ≥1 s)`, gap > 0, `${gap} ms from question start to answer start`);
  ok(`${T} label shows Question then Answer while playing`, sawQ && sawA);
  ok(`${T} question text highlighted while the question plays`, qHl === '1', qHl);
  const qv = s1.find((x) => part(x) === 'Q')?.voice || '', av = s1.find((x) => part(x) === 'A')?.voice || '';
  if (!REAL) ok(`${T} question uses a different (examiner) voice from the answer`, qv && qv !== av, `question voice ${qv || '(default)'}, answer voice ${av || '(default)'}`);
  else console.log(`${T} voices: question ${qv || '(default)'} / answer ${av || '(default)'}`);

  // 2) Repeat on: the pair loops
  await btn('repeat-toggle').click();
  await page.evaluate(() => { window.__starts = []; });
  ttsCalls = [];
  await btn('listen-play').click();
  const tEnd = Date.now() + (REAL ? 400000 : 40000);
  let s2 = [];
  while (Date.now() < tEnd) { s2 = await seq(); if (s2.map(part).join('').split('Q').length - 1 >= 3) break; await sleep(500); }
  const order2 = s2.map(part).join('');
  const qCount = order2.split('Q').length - 1;
  ok(`${T} Repeat loops the Q+A pair (question starts 3+ times)`, qCount >= 3 && /^QA/.test(order2) && !/QQ/.test(order2) && order2.indexOf("A") > order2.indexOf("Q"), order2);
  const cnt = await player().locator('[data-testid="play-count"]').textContent().catch(() => '');
  ok(`${T} counter counts pairs`, /Played \d+×/.test(cnt || ''), cnt);
  if (!REAL) ok(`${T} no extra TTS calls on later loops`, ttsCalls.length <= 3, `${ttsCalls.length} TTS calls: ${ttsCalls.map((c) => (c.text === QUESTION ? 'Q' : 'A') + (c.voice ? `(${c.voice})` : '')).join(',')}`);
  await page.screenshot({ path: `${OUT}${PREFIX}-${kind}-3-looping.png` });
  await btn('listen-stop').click();
  await sleep(300);
  const n0 = (await seq()).length;
  await sleep(REAL ? 12000 : 5000);
  ok(`${T} Stop ends the Q+A repeat`, (await seq()).length === n0 && (await btn('listen-play').count()) === 1);

  // 3) toggle off: answer only, remembered
  await btn('qa-toggle').click();
  ok(`${T} Q+A chip toggles off`, (await btn('qa-toggle').getAttribute('data-on')) === '0');
  await page.reload({ waitUntil: 'networkidle' });
  await openDetail();
  ok(`${T} Q+A off remembered after reload`, (await btn('qa-toggle').getAttribute('data-on')) === '0');
  if ((await btn('repeat-toggle').getAttribute('data-on')) === '1') await btn('repeat-toggle').click();
  await page.evaluate(() => { window.__starts = []; });
  await btn('listen-play').click();
  await waitIdle(REAL ? 180000 : 20000);
  await sleep(500);
  const s3 = (await seq()).map(part).join('');
  ok(`${T} Q+A off: answer only`, /^A+$/.test(s3), s3);
  ok(`${T} no page errors`, errors.length === 0, errors.slice(0, 2).join(' | '));
  await browser.close();
}

try {
  for (const b of BROWSERS) {
    try { await run(b); } catch (e) { ok(`[${b}] run finished`, false, e.message.split('\n')[0]); }
  }
} finally {
  await cleanup();
}
const failed = results.filter((x) => x.startsWith('FAIL'));
console.log(failed.length ? `\n${failed.length} FAILED` : '\nALL PASSED');
process.exit(failed.length ? 1 : 0);
