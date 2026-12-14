// History: copyable question / answer text (drag-select doesn't open the card, click still opens),
// Hear it on History questions, and Repeat (plays again from the start until Stop, cached clips, no new TTS calls).
// Runs in Playwright Chromium (desktop) and WebKit (iPad UA, touch). Local runs use fake TTS clips and count TTS calls;
// REAL=1 on prod uses the real Gemini voice (TTS calls can't be counted there: clips come from the cache).
// Usage:
//   npm run build && npx vite preview --host 127.0.0.1 --port 4173 &
//   TEST_EMAIL=... TEST_PASSWORD=... node scripts/e2e-history-copy-loop.mjs                                   # 190-*
//   REAL=1 BASE=https://speakup-daily-ten.vercel.app TEST_EMAIL=... TEST_PASSWORD=... node scripts/e2e-history-copy-loop.mjs   # 191-*
import fs from 'node:fs';
import crypto from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

const { webkit, chromium } = await import(process.env.PLAYWRIGHT || '/workspace/pw-tools/node_modules/playwright/index.mjs');
const BASE = process.env.BASE || 'http://127.0.0.1:4173';
const REAL = process.env.REAL === '1';
const PREFIX = process.env.PREFIX || (REAL ? '191' : '190');
const BROWSERS = (process.env.BROWSERS || 'chromium,webkit').split(',');
const OUT = new URL('../screenshots/', import.meta.url).pathname;
const { TEST_EMAIL, TEST_PASSWORD } = process.env;
if (!TEST_EMAIL || !TEST_PASSWORD) throw new Error('Set TEST_EMAIL and TEST_PASSWORD');
const env = Object.fromEntries(fs.readFileSync(new URL('../.env.local', import.meta.url), 'utf8').split('\n').filter((l) => l.includes('=')).map((l) => [l.split('=')[0], l.slice(l.indexOf('=') + 1).trim()]));
const sb = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY);
const uid = (await sb.auth.signInWithPassword({ email: TEST_EMAIL, password: TEST_PASSWORD })).data.user.id;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const TAG = '[copy-e2e]';

const QUESTION = `${TAG} On Discord, do you usually prefer voice chat, text chat, or just lurking?`;
const ANSWER = 'To be honest, I visit Discord because I want to talk with others and improve my own skills with friends.';
const UPGRADED = 'Honestly, I love Discord because it lets me talk with people from all over the world. The main reason is that voice chat feels much more natural than typing. For example, last night I practised English with a friend for an hour.';

if (!REAL) {
  const sr = 8000, n = Math.round(sr * 0.6), buf = Buffer.alloc(44 + n);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n, 4); buf.write('WAVE', 8); buf.write('fmt ', 12); buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22); buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr, 28); buf.writeUInt16LE(1, 32); buf.writeUInt16LE(8, 34);
  buf.write('data', 36); buf.writeUInt32LE(n, 40);
  for (let i = 0; i < n; i++) buf[44 + i] = 128 + Math.round(40 * Math.sin((2 * Math.PI * 440 * i) / sr));
  fs.mkdirSync(new URL('../dist/__e2e/', import.meta.url), { recursive: true });
  fs.writeFileSync(new URL('../dist/__e2e/clip.wav', import.meta.url), buf);
}

// Log clip plays / ends (label = the spoken text) — counts loops.
const LOG = () => {
  const w = window;
  w.__ended = []; w.__plays = [];
  const orig = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () {
    const src = this.src || '';
    const label = src.startsWith('data:') ? 'silent' : decodeURIComponent((src.split('t=')[1] || src.split('/').pop() || '').split('&')[0]).slice(0, 60);
    w.__plays.push(label);
    if (!this.__logged) { this.__logged = true; this.addEventListener('ended', () => { const s = this.src || ''; w.__ended.push(s.startsWith('data:') ? 'silent' : decodeURIComponent((s.split('t=')[1] || s.split('/').pop() || '').split('&')[0]).slice(0, 60)); }); }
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
r = await sb.from('answers').insert({ id: aid, user_id: uid, question_id: qid, question: QUESTION, topic_name: 'Discord small talk', answer: ANSWER, answer_date: today,
  upgrade: { natural: UPGRADED, structure: { point: 'x', reason: 'y', example: 'z', wrapUp: 'w' }, phrases: [], corrections: [], encouragement: 'Nice!' } });
if (r.error) throw new Error(r.error.message);

const results = [];
const ok = (name, cond, extra = '') => { results.push(`${cond ? 'PASS' : 'FAIL'} ${name}${extra ? ` (${extra})` : ''}`); console.log(results.at(-1)); };

async function run(kind) {
  const browser = kind === 'webkit' ? await webkit.launch() : await chromium.launch();
  const ctx = await browser.newContext(kind === 'webkit'
    ? { serviceWorkers: 'block', viewport: { width: 820, height: 1180 }, hasTouch: true, userAgent: 'Mozilla/5.0 (iPad; CPU OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1' }
    : { serviceWorkers: 'block', viewport: { width: 1280, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] });
  await ctx.addInitScript(LOG);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => { if (!/due to access control checks/.test(String(e))) errors.push(String(e)); });
  let ttsCalls = [];
  if (!REAL) {
    await page.route('**/functions/v1/tts', async (route) => {
      const body = JSON.parse(route.request().postData() || '{}');
      ttsCalls.push(body.text);
      await sleep(80);
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ url: `${BASE}/__e2e/clip.wav?t=${encodeURIComponent(body.text)}` }) });
    });
  }
  const T = `[${kind}]`;
  const card = `[data-testid="history-card"][data-session="${qid}"]`;
  const acard = `[data-testid="history-card"][data-session="${aid}"]`;
  const isOpen = async (sel) => page.$eval(sel, (e) => e.tagName === 'DETAILS' ? e.open : !!e.querySelector('.border-t'));

  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('speakup.todayMode', 'daily'); });
  await page.reload({ waitUntil: 'networkidle' });
  await page.fill('#email', TEST_EMAIL);
  await page.fill('#password', TEST_PASSWORD);
  await page.click('form button.btn-primary');
  await page.waitForFunction(() => document.body.innerText.includes('Answer builder'), null, { timeout: 60000 });
  if (await page.locator('text=Not now').count()) await page.locator('text=Not now').first().click().catch(() => {});

  const openDetail = async () => {
    await page.locator(`${card} [data-testid="card-open"]`).first().click();
    await sleep(400);
    const fb = page.locator(`${card} summary`, { hasText: 'Feedback, upgrade and retry' }).first();
    if (await fb.count()) { await fb.click(); await sleep(400); }
  };
  const openTab = async (tab) => {
    await page.goto(`${BASE}/history${tab === 'answers' ? '' : `?tab=${tab}`}`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[data-testid="history-card"]', { timeout: 30000 });
  };

  // ---- 1) copyable text ----
  for (const [tab, sel] of [['daily', card], ['answers', acard]]) {
    await openTab(tab);
    const q = page.locator(`${sel} [data-testid="card-text"] p.font-medium`).first();
    await q.waitFor({ timeout: 10000 });
    const style = await q.evaluate((e) => { const cs = getComputedStyle(e); return { cursor: cs.cursor, us: cs.userSelect || cs.webkitUserSelect, inBtn: !!e.closest('button, summary') }; });
    ok(`${T} ${tab}: question text selectable, text cursor, not inside a button`, (style.us === 'text' || style.us === 'auto') && style.cursor === 'text' && !style.inBtn, JSON.stringify(style));
    const wasOpen = await isOpen(sel);
    // drag across the question text
    const box = await q.boundingBox();
    await page.mouse.move(box.x + 4, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + Math.min(box.width - 4, 260), box.y + box.height / 2, { steps: 12 });
    await page.mouse.up();
    await sleep(300);
    const selected = await page.evaluate(() => window.getSelection()?.toString() || '');
    ok(`${T} ${tab}: drag selects the question text`, selected.trim().length > 5 && QUESTION.includes(selected.trim().replace(/^\[copy-e2e\]\s*/, '').slice(0, 10)) || selected.includes('Discord'), JSON.stringify(selected.slice(0, 50)));
    ok(`${T} ${tab}: selecting text does not open the card`, (await isOpen(sel)) === wasOpen);
    await page.screenshot({ path: `${OUT}${PREFIX}-${kind}-${tab}-selected.png` });
    if (kind === 'chromium' && selected.trim()) {
      await page.keyboard.press('Control+C');
      const clip = await page.evaluate(() => navigator.clipboard.readText().catch(() => ''));
      ok(`${T} ${tab}: Ctrl+C copies the selection`, clip.trim() === selected.trim(), JSON.stringify(clip.slice(0, 40)));
    }
    await page.evaluate(() => window.getSelection()?.removeAllRanges());
    // plain click on the text opens it
    await q.click({ position: { x: 20, y: 8 } });
    await sleep(400);
    ok(`${T} ${tab}: a plain click on the text still opens the card`, (await isOpen(sel)) !== wasOpen);
    // chevron closes it
    await page.locator(`${sel} [data-testid="card-open"]`).first().click();
    await sleep(300);
    ok(`${T} ${tab}: the chevron button closes it again`, (await isOpen(sel)) === wasOpen);
  }
  // copy icon
  await openTab('daily');
  if (kind === 'chromium') {
    await page.locator(`${card} [data-testid="copy-text"]`).first().click();
    const clip = await page.evaluate(() => navigator.clipboard.readText().catch(() => ''));
    ok(`${T} copy icon copies the question`, clip === QUESTION, JSON.stringify(clip.slice(0, 40)));
  }
  const sw = await page.evaluate(() => [Math.round(Math.max(...[...document.querySelectorAll('[data-testid="history-card"], [data-testid="history-card"] *')].map((e) => e.getBoundingClientRect().right))), window.innerWidth]);
  ok(`${T} no horizontal scroll at this width`, sw[0] <= sw[1] + 1, sw.join(' vs '));

  // ---- 2) Hear it on the History list ----
  const hear = page.locator(`${card} [data-testid="ask-aloud"]`).first();
  ok(`${T} daily list card has Hear it + Repeat`, (await hear.count()) > 0 && (await page.locator(`${card} [data-testid="repeat-toggle"]`).count()) > 0);
  await page.evaluate(() => { window.__ended = []; });
  ttsCalls = [];
  await hear.click();
  const played = await page.waitForFunction((q) => window.__ended.some((x) => x.startsWith(q.slice(0, 30))), QUESTION, { timeout: REAL ? 90000 : 15000 }).then(() => true, () => false);
  ok(`${T} Hear it on the list plays the question`, played);
  await page.waitForFunction((sel) => document.querySelector(`${sel} [data-testid="ask-aloud"]`)?.dataset.state === 'idle', card, { timeout: 30000 }).catch(() => {});
  ok(`${T} Hear it returns to idle`, (await hear.getAttribute('data-state')) === 'idle');
  ok(`${T} Hear it does not open the card`, !(await isOpen(card)));

  // ---- 3) Repeat on Listen (upgraded answer) ----
  await openDetail();
  const rep = page.locator(`${card} [data-testid="repeat-toggle"]`).last(); // the Listen player of the upgraded answer
  const listen = page.locator(`${card} [data-testid="listen-play"]`).first();
  ok(`${T} detail: question Hear it with Repeat, upgraded answer Listen with Repeat`, (await page.locator(`${card} [data-testid="ask-aloud"]`).count()) >= 2 && (await listen.count()) > 0 && (await rep.count()) > 0);
  await rep.click();
  ok(`${T} Repeat toggles on`, (await rep.getAttribute('data-on')) === '1');
  await page.reload({ waitUntil: 'networkidle' });
  await openTab('daily');
  await openDetail();
  ok(`${T} Repeat preference remembered after reload`, (await page.locator(`${card} [data-testid="repeat-toggle"]`).last().getAttribute('data-on')) === '1');
  const detailText = await page.locator(card).innerText();
  ok(`${T} detail text is selectable`, /text/.test(await page.$eval(`${card} [data-testid="card-text"]`, (e) => getComputedStyle(e).userSelect)), detailText.length > 0 ? '' : 'empty');

  await page.evaluate(() => { window.__ended = []; window.__plays = []; });
  ttsCalls = [];
  const first = 'Honestly, I love Discord';
  await page.locator(`${card} [data-testid="listen-play"]`).first().click();
  const looped = await page.waitForFunction((f) => window.__plays.filter((x) => x.startsWith(f)).length >= 3, first, { timeout: REAL ? 240000 : 30000 }).then(() => true, () => false);
  const plays1 = await page.evaluate((f) => window.__plays.filter((x) => x.startsWith(f)).length, first);
  ok(`${T} Repeat: Listen starts again from the first sentence (3+ passes)`, looped, `${plays1} passes of sentence 1`);
  if (!REAL) ok(`${T} loops reuse cached clips: no new TTS calls after the first pass`, ttsCalls.length <= 3, `${ttsCalls.length} TTS calls`);
  const counter = await page.locator(`${card} [data-testid="play-count"]`).last().textContent().catch(() => '');
  ok(`${T} counter "Played N×" while repeating`, /Played \d+×/.test(counter || ''), counter);
  await page.screenshot({ path: `${OUT}${PREFIX}-${kind}-repeat-looping.png` });
  // another player (the question's Hear it) stops the repeating Listen
  await page.locator(`${card} [data-testid="ask-aloud"]`).last().click();
  await sleep(500);
  ok(`${T} starting another player stops the repeat`, (await page.locator(`${card} [data-testid="listen-stop"]`).count()) === 0 && (await page.locator(`${card} [data-testid="listen-play"]`).count()) > 0);
  await page.locator(`${card} [data-testid="ask-aloud"]`).last().click().catch(() => {});
  await sleep(500);
  // repeat again, then open another card -> stops
  await page.locator(`${card} [data-testid="listen-play"]`).first().click();
  await page.waitForSelector(`${card} [data-testid="listen-stop"]`, { timeout: 10000 });
  await sleep(800);
  const other = page.locator('[data-testid="history-card"] [data-testid="card-open"]').nth(1);
  if (await other.count()) await other.click(); else await page.locator(`${card} [data-testid="card-open"]`).first().click();
  await sleep(600);
  const stillLooping = await page.locator('[data-testid="listen-stop"]').count();
  const pl0 = await page.evaluate(() => window.__plays.length);
  await sleep(REAL ? 30000 : 6000);
  ok(`${T} opening another card stops the repeat`, stillLooping === 0 && (await page.evaluate(() => window.__plays.length)) === pl0, `${stillLooping} stop buttons`);
  await openTab('daily');
  await openDetail();
  await page.locator(`${card} [data-testid="listen-play"]`).first().click();
  await page.waitForSelector(`${card} [data-testid="listen-stop"]`, { timeout: 10000 });
  await sleep(1500);
  await page.locator(`${card} [data-testid="listen-stop"]`).first().click();
  await sleep(300);
  const after = await page.evaluate(() => window.__plays.length);
  await sleep(3000);
  const later = await page.evaluate(() => window.__plays.length);
  ok(`${T} Stop ends the repeat (nothing plays after)`, later === after && (await page.locator(`${card} [data-testid="listen-play"]`).count()) > 0, `${after} -> ${later}`);

  // Stop during the gap between loops
  await page.evaluate(() => { window.__ended = []; window.__plays = []; });
  await page.locator(`${card} [data-testid="listen-play"]`).first().click();
  await page.waitForFunction(() => window.__ended.filter((x) => x !== 'silent').length >= 3, null, { timeout: REAL ? 240000 : 30000 }).catch(() => {});
  await sleep(150); // likely inside the 0.8 s gap
  await page.locator(`${card} [data-testid="listen-stop"]`).first().click().catch(() => {});
  const g0 = await page.evaluate(() => window.__plays.length);
  await sleep(2500);
  ok(`${T} Stop during the gap: no new loop`, (await page.evaluate(() => window.__plays.length)) === g0 && (await page.locator(`${card} [data-testid="listen-play"]`).count()) > 0);

  // Repeat off: plays once
  await page.locator(`${card} [data-testid="repeat-toggle"]`).last().click();
  await page.evaluate(() => { window.__ended = []; window.__plays = []; });
  await page.locator(`${card} [data-testid="listen-play"]`).first().click();
  await page.waitForFunction((sel) => !!document.querySelector(`${sel} [data-testid="listen-play"]`) && !document.querySelector(`${sel} [data-testid="listen-stop"]`), card, { timeout: REAL ? 240000 : 30000 }).catch(() => {});
  await sleep(2000);
  const once = await page.evaluate((f) => window.__plays.filter((x) => x.startsWith(f)).length, first);
  ok(`${T} Repeat off: plays once`, once === 1, `${once}`);

  // leaving the page stops a repeat
  await page.locator(`${card} [data-testid="repeat-toggle"]`).last().click();
  await page.locator(`${card} [data-testid="listen-play"]`).first().click();
  await sleep(1000);
  await page.goto(`${BASE}/progress`, { waitUntil: 'networkidle' });
  await sleep(500);
  const paused = await page.evaluate(() => [...document.querySelectorAll('audio')].every((a) => a.paused));
  ok(`${T} leaving the page stops playback`, paused);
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
