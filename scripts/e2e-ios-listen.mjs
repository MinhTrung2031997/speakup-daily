// iPad/iOS Listen bug: multi-sentence Listen must play every sentence after ONE tap.
// Emulates the iOS Safari autoplay policy in Playwright (WebKit + Chromium): media play() is refused unless it is
// called within ~1 s of a tap or the element already played inside a tap (iOS "blesses" that element).
// Seeds a throwaway answer with a 4-sentence upgrade ("[ios-e2e]"), opens it in History > Answers and taps Listen.
// Usage (local, fake TTS clips served by the preview):
//   npm run build && npx vite preview --host 127.0.0.1 --port 4173 &
//   TEST_EMAIL=... TEST_PASSWORD=... node scripts/e2e-ios-listen.mjs
// Prod (real Gemini TTS):  REAL=1 BASE=https://speakup-daily-ten.vercel.app TEST_EMAIL=... TEST_PASSWORD=... node scripts/e2e-ios-listen.mjs
// EXPECT_BUG=1 against an old build proves the emulation reproduces "one sentence, then stops".
import fs from 'node:fs';
import crypto from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

const PW = process.env.PLAYWRIGHT || '/workspace/pw-tools/node_modules/playwright/index.mjs';
const { webkit, chromium } = await import(PW);
const BASE = process.env.BASE || 'http://127.0.0.1:4173';
const REAL = process.env.REAL === '1';
const EXPECT_BUG = process.env.EXPECT_BUG === '1';
const BROWSERS = (process.env.BROWSERS || 'webkit,chromium').split(',');
const PREFIX = process.env.PREFIX || (REAL ? '181' : '180');
const OUT = new URL('../screenshots/', import.meta.url).pathname;
const { TEST_EMAIL, TEST_PASSWORD } = process.env;
if (!TEST_EMAIL || !TEST_PASSWORD) throw new Error('Set TEST_EMAIL and TEST_PASSWORD');
const env = Object.fromEntries(fs.readFileSync(new URL('../.env.local', import.meta.url), 'utf8').split('\n').filter((l) => l.includes('=')).map((l) => [l.split('=')[0], l.slice(l.indexOf('=') + 1).trim()]));
const sb = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY);
const uid = (await sb.auth.signInWithPassword({ email: TEST_EMAIL, password: TEST_PASSWORD })).data.user.id;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// The model answer read aloud (4 sentences; fixed text so real TTS clips are cached after the first run).
const SENTENCES = [
  'Honestly, I think working from home suits me better.',
  'The main reason is that I can focus without constant interruptions.',
  'For example, last week I finished a big report in half the time.',
  'So overall, I would choose remote work if I had the option.',
];
const NATURAL = SENTENCES.join(' ');

// Fake TTS clips (local only): a 0.7 s tone WAV in dist/, one URL per sentence (query string).
if (!REAL) {
  const sr = 8000, n = Math.round(sr * 0.7), buf = Buffer.alloc(44 + n);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n, 4); buf.write('WAVE', 8); buf.write('fmt ', 12); buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22); buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr, 28); buf.writeUInt16LE(1, 32); buf.writeUInt16LE(8, 34);
  buf.write('data', 36); buf.writeUInt32LE(n, 40);
  for (let i = 0; i < n; i++) buf[44 + i] = 128 + Math.round(40 * Math.sin((2 * Math.PI * 440 * i) / sr));
  fs.mkdirSync(new URL('../dist/__e2e/', import.meta.url), { recursive: true });
  fs.writeFileSync(new URL('../dist/__e2e/clip.wav', import.meta.url), buf);
}

// iOS Safari autoplay policy emulation + playback log (runs before the app).
const POLICY = () => {
  const w = window;
  w.__plays = []; w.__ended = []; w.__spoken = []; w.__noBless = false;
  let tapUntil = 0;
  for (const ev of ['touchend', 'click', 'keydown', 'pointerup']) document.addEventListener(ev, () => { tapUntil = performance.now() + 1000; }, true);
  const orig = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () {
    const src = this.src || '';
    const allowed = performance.now() <= tapUntil || (this.__blessed && !w.__noBless);
    const label = src.startsWith('data:') ? 'silent' : decodeURIComponent((src.split('t=')[1] || src.split('/').pop() || '').split('&')[0]).slice(0, 40);
    if (!allowed) { w.__plays.push({ label, ok: false }); return Promise.reject(new DOMException('The request is not allowed by the user agent', 'NotAllowedError')); }
    this.__blessed = true;
    if (!this.__logged) {
      this.__logged = true;
      this.addEventListener('ended', () => w.__ended.push(this.__label));
      for (const t of ['play', 'playing', 'pause', 'ended', 'error', 'emptied', 'abort']) this.addEventListener(t, () => (w.__ev = w.__ev || []).push(`${Math.round(performance.now())} ${t} ${this.__label}`));
    }
    this.__label = label;
    w.__plays.push({ label, ok: true });
    return orig.call(this);
  };
  // Headless browsers have no voices: a speechSynthesis stand-in that "speaks" for 300 ms and logs the text.
  if ('speechSynthesis' in w) {
    const ss = w.speechSynthesis;
    const q = []; let cur = null;
    const next = () => { cur = q.shift() || null; if (!cur) return; w.__spoken.push(cur.text); cur.onstart?.({}); const u = cur; setTimeout(() => { if (cur === u) { u.onend?.({}); next(); } }, 300); };
    ss.speak = (u) => { q.push(u); if (!cur) next(); };
    ss.cancel = () => { const all = [cur, ...q].filter(Boolean); q.length = 0; cur = null; all.forEach((u) => u.onerror?.({ error: 'canceled' })); };
    Object.defineProperty(ss, 'speaking', { get: () => !!cur }); Object.defineProperty(ss, 'pending', { get: () => q.length > 0 });
  }
};

const id = crypto.randomUUID();
const cleanup = () => sb.from('answers').delete().like('question', '[ios-e2e]%');
await cleanup();
const up = { natural: NATURAL, structure: { point: 'Remote work suits me', reason: 'focus', example: 'report', wrapUp: 'choose remote' }, phrases: [], corrections: [], encouragement: 'Nice!' };
const ins = await sb.from('answers').insert({ id, user_id: uid, question: '[ios-e2e] Would you rather work from home or in an office?', topic_name: 'Work & study', answer: 'I like home more because quiet.', upgrade: up, answer_date: new Date().toISOString().slice(0, 10) });
if (ins.error) throw new Error(ins.error.message);

const results = [];
const ok = (name, cond, extra = '') => { results.push(`${cond ? 'PASS' : 'FAIL'} ${name}${extra ? ` (${extra})` : ''}`); console.log(results.at(-1)); };

async function run(kind) {
  const browser = kind === 'webkit' ? await webkit.launch() : await chromium.launch({ args: ['--autoplay-policy=user-gesture-required'] });
  const ctx = await browser.newContext(kind === 'webkit'
    ? { serviceWorkers: 'block', viewport: { width: 820, height: 1180 }, deviceScaleFactor: 2, isMobile: false, hasTouch: true, userAgent: 'Mozilla/5.0 (iPad; CPU OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1' }
    : { serviceWorkers: 'block', viewport: { width: 1280, height: 900 } });
  // (the app's service worker would hide requests from Playwright routing)
  await ctx.addInitScript(POLICY);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  let fail404 = '';
  if (!REAL) {
    await page.route('**/functions/v1/tts', async (route) => {
      const body = JSON.parse(route.request().postData() || '{}');
      await sleep(150); // generation time
      if (fail404 && body.text === fail404) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ url: `${BASE}/__e2e/missing.wav?t=${encodeURIComponent(body.text)}` }) });
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ url: `${BASE}/__e2e/clip.wav?t=${encodeURIComponent(body.text)}` }) });
    });
  }
  const tag = `${kind}`;
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('speakup.todayMode', 'daily'); });
  await page.reload({ waitUntil: 'networkidle' });
  await page.fill('#email', TEST_EMAIL);
  await page.fill('#password', TEST_PASSWORD);
  await page.click('form button.btn-primary');
  await page.waitForFunction(() => document.body.innerText.includes('Answer builder'), null, { timeout: 60000 });
  if (await page.locator('text=Not now').count()) await page.locator('text=Not now').first().click().catch(() => {});

  const openCard = async () => {
    await page.goto(`${BASE}/history`, { waitUntil: 'networkidle' });
    const card = page.locator(`[data-testid="history-card"][data-session="${id}"]`);
    await card.waitFor({ timeout: 30000 });
    await card.locator('button').first().click();
    await page.locator('[data-testid="listen-play"]').first().waitFor({ timeout: 10000 });
    await page.evaluate(() => { window.__plays = []; window.__ended = []; window.__spoken = []; });
  };
  const waitIdle = async (ms) => page.waitForFunction(() => !document.querySelector('[data-testid="listen-stop"]'), null, { timeout: ms }).then(() => true, () => false);
  const log = () => page.evaluate(() => ({ plays: window.__plays, ended: window.__ended, spoken: window.__spoken, ev: window.__ev }));
  if (process.env.DEBUG) page.on('console', (m) => console.log('  console:', m.text().slice(0, 200)));

  // 1) One tap on Listen plays all 4 sentences
  await openCard();
  const t0 = Date.now();
  await page.locator('[data-testid="listen-play"]').first().click();
  await page.locator('[data-testid="listen-stop"]').first().waitFor({ timeout: 5000 }).catch(() => {});
  await sleep(1500);
  await page.screenshot({ path: `${OUT}${PREFIX}-${tag}-1-playing.png` });
  const idle = await waitIdle(REAL ? 150000 : 30000);
  const L = await log();
  const real = L.plays.filter((p) => p.label !== 'silent');
  const blockedN = real.filter((p) => !p.ok).length;
  const endedN = L.ended.filter((x) => x !== 'silent').length;
  if (process.env.DEBUG) console.log(JSON.stringify(L, null, 1));
  if (EXPECT_BUG) {
    ok(`[${kind}] OLD build: emulated iOS refuses sentence 2 (bug reproduced)`, endedN <= 1 && blockedN >= 1, `played ${endedN}/4, refused ${blockedN}, spoken by browser ${L.spoken.length}`);
  } else {
    ok(`[${kind}] one tap: all 4 sentences play to the end, none refused`, idle && endedN === 4 && blockedN === 0, `ended ${endedN}, refused ${blockedN}, browser voice ${L.spoken.length}, ${((Date.now() - t0) / 1000).toFixed(1)}s`);
    ok(`[${kind}] Listen button back to idle`, idle && (await page.locator('[data-testid="listen-play"]').count()) > 0);
  }
  if (EXPECT_BUG || REAL) { await browser.close(); return errors; }

  // 2) A clip that fails to load -> that sentence and the rest on the browser voice, no hang
  await openCard();
  fail404 = SENTENCES[1];
  await page.evaluate(() => { /* fresh clip URLs */ });
  // new text => new URL fetch: reuse the same text but the cached URL map lives in the page; reload to clear it
  await page.reload({ waitUntil: 'networkidle' });
  await openCard();
  await page.locator('[data-testid="listen-play"]').first().click();
  const idle2 = await waitIdle(30000);
  const L2 = await log();
  ok(`[${kind}] a broken clip falls back to the browser voice for the rest, never hangs`, idle2 && L2.ended.filter((x) => x !== 'silent').length === 1 && L2.ended[0]?.startsWith('Honestly') && L2.spoken.length === 3 && L2.spoken[0] === SENTENCES[1], `natural ${L2.ended.filter((x) => x !== 'silent').length}, browser ${JSON.stringify(L2.spoken.map((s) => s.slice(0, 12)))}`);
  fail404 = '';

  // 3) Element loses its unlock (strict policy) -> "Tap to continue" appears, a tap resumes from the refused sentence
  await page.reload({ waitUntil: 'networkidle' });
  await openCard();
  await page.evaluate(() => { window.__noBless = true; });
  await page.locator('[data-testid="listen-play"]').first().click();
  const cont = await page.locator('[data-testid="listen-continue"]').first().waitFor({ timeout: 20000 }).then(() => true, () => false);
  await page.screenshot({ path: `${OUT}${PREFIX}-${tag}-2-tap-to-continue.png` });
  const L3 = await log();
  const before = L3.ended.filter((x) => x !== 'silent').length;
  ok(`[${kind}] refused play shows "Tap to continue" (never stops silently)`, cont && before >= 1 && before < 4, `${before} sentence(s) played before the refusal`);
  let rounds = 0;
  while (rounds < 6 && (await page.locator('[data-testid="listen-continue"]').count())) {
    await page.locator('[data-testid="listen-continue"]').first().click();
    await page.waitForFunction(() => document.querySelector('[data-testid="listen-continue"]') || document.querySelector('[data-testid="listen-play"]'), null, { timeout: 20000 });
    await sleep(300);
    rounds++;
  }
  const L4 = await log();
  const heard = L4.ended.filter((x) => x !== 'silent');
  ok(`[${kind}] each "Tap to continue" resumes from the refused sentence until the end`, (await page.locator('[data-testid="listen-play"]').count()) > 0 && rounds >= 1 && heard.length === 4 && new Set(heard).size === 4, `${rounds} tap(s); heard ${heard.map((x) => x.slice(0, 8)).join(' | ')}`);

  // 4) Stop mid-way -> idle at once, nothing keeps playing
  await page.evaluate(() => { window.__noBless = false; });
  await page.reload({ waitUntil: 'networkidle' });
  await openCard();
  await page.locator('[data-testid="listen-play"]').first().click();
  await page.waitForFunction(() => window.__ended.filter((x) => x !== 'silent').length >= 1, null, { timeout: 15000 });
  await page.locator('[data-testid="listen-stop"]').first().click();
  await sleep(1500);
  const L5 = await log();
  ok(`[${kind}] Stop: button idle, playback stops`, (await page.locator('[data-testid="listen-play"]').count()) > 0 && L5.ended.filter((x) => x !== 'silent').length <= 2);
  ok(`[${kind}] no page errors`, errors.length === 0, errors.slice(0, 2).join(' | '));
  await browser.close();
  return errors;
}

try {
  for (const b of BROWSERS) {
    try { await run(b); } catch (e) { ok(`[${b}] run finished`, false, e.message.split('\n')[0]); }
  }
} finally {
  await cleanup();
}
const failed = results.filter((r) => r.startsWith('FAIL'));
console.log(failed.length ? `\n${failed.length} FAILED` : '\nALL PASSED');
process.exit(failed.length ? 1 : 0);
