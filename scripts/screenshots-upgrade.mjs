// Deep IELTS upgrade + always-available suggested answer (style / band / speaking-time chips, saved versions, delete).
// Needs a confirmed throwaway user. Usage:
//   npm run build && npx vite preview --host 127.0.0.1 --port 4173 &
//   TEST_EMAIL=... TEST_PASSWORD=... node scripts/screenshots-upgrade.mjs          # demo (mock) AI
//   REAL=1 BASE=https://... TEST_EMAIL=... TEST_PASSWORD=... node scripts/screenshots-upgrade.mjs   # real AI
import puppeteer from 'puppeteer-core';

const BASE = process.env.BASE || 'http://127.0.0.1:4173';
const REAL = process.env.REAL === '1';
const PREFIX = process.env.PREFIX || (REAL ? '121' : '120');
const { TEST_EMAIL, TEST_PASSWORD } = process.env;
if (!TEST_EMAIL || !TEST_PASSWORD) throw new Error('Set TEST_EMAIL and TEST_PASSWORD');
const OUT = process.env.OUT || new URL('../screenshots/', import.meta.url).pathname;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  headless: 'new',
  args: ['--no-sandbox', '--disable-gpu', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'],
});
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('dialog', (d) => d.accept());
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });

// Count AI calls: demo mode logs the task name; real mode, classify the edge-function prompts.
const aiCalls = [];
let lastDeepPrompt = '';
page.on('request', (r) => {
  if (!r.url().includes('/functions/v1/ai') || r.method() !== 'POST') return;
  const b = r.postData() || '';
  aiCalls.push(b.includes('bandJumps') ? 'deep-upgrade' : b.includes('bandNotes') ? 'band-suggested' : 'other');
  if (b.includes('bandJumps')) lastDeepPrompt = b;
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
const pickChips = (testId, labels) => page.evaluate((id, ls) => {
  const root = document.querySelector(`[data-testid="${id}"]`);
  for (const l of ls) [...root.querySelectorAll('button')].find((b) => b.textContent.trim() === l).click();
}, testId, labels);
const confirmDelete = async () => { await page.waitForSelector('[data-testid="confirm-ok"]', { timeout: 5000 }); await page.click('[data-testid="confirm-ok"]'); await sleep(400); };

try {
  await page.goto(BASE, { waitUntil: 'networkidle0' });
  await page.evaluate((real) => { localStorage.clear(); if (!real) localStorage.setItem('speakup.demo', '1'); localStorage.setItem('speakup.todayMode', 'daily'); }, REAL);
  await page.reload({ waitUntil: 'networkidle0' });
  await waitText('Sign in to keep your practice saved');
  await page.type('#email', TEST_EMAIL);
  await page.type('#password', TEST_PASSWORD);
  await page.click('form button.btn-primary');
  await waitText('Answer builder', 30000);
  if (await bodyHas('We found practice saved')) await clickText('Not now').catch(() => {});
  await waitText('Idea starters', 90000);
  const answeredAlready = !!(await page.$('[data-testid="deep-upgrade"]')) || (await bodyHas('Upgrade again'));
  console.log('Q:', await page.evaluate(() => document.querySelector('p.text-xl')?.textContent || ''), answeredAlready ? '(already answered)' : '');

  // ---- Suggested answer: always there, same chips ----
  ok('no auto-generated suggestion on Today', (await count('#suggested-answer [data-version]')) === 0 || answeredAlready);
  ok('suggested panel visible before answering', !!(await page.$('[data-testid="suggested-panel"] [data-testid="suggested-options"]')));
  const chipsText = await page.$eval('[data-testid="suggested-options"]', (e) => e.innerText.replace(/\s+/g, ' '));
  ok('suggested chips: style, band, speaking time', /Simple Natural Fluent/.test(chipsText) && /5.5 6.0 6.5 7.0/.test(chipsText) && /30s 60s 90s 120s/.test(chipsText), chipsText);
  const sv0 = await count('#suggested-answer [data-version]');
  await pickChips('suggested-options', ['Fluent', '7.0', '90s']);
  await resetTasks();
  let t0 = Date.now();
  await sleep(200);
  console.log('generate button:', await page.$eval('[data-testid="suggested-generate"]', (e) => `${e.textContent} disabled=${e.disabled}`));
  await page.click('[data-testid="suggested-generate"]');
  await page.waitForFunction((n) => document.querySelectorAll('#suggested-answer [data-version]').length > n || /Try again/.test(document.body.innerText), { timeout: 150000 }, sv0);
  await page.waitForSelector('#suggested-answer [data-open] [data-part]', { timeout: 20000 });
  const label = await page.$eval('#suggested-answer [data-open] [data-testid="version-label"]', (e) => e.textContent);
  ok('suggested version saved with its label', /IELTS 7.0 · Fluent · 90s/.test(label), `${label}, ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  ok('suggested bandNotes shown', !!(await page.$('#suggested-answer [data-testid="band-notes"]')), await page.$eval('#suggested-answer [data-testid="band-notes"]', (e) => e.innerText.split('\n').slice(0, 2).join(' | ')).catch(() => ''));
  ok('band-suggested AI call only (1, or 2 with the length follow-up)', (await tasks()).length <= 2 && (await tasks()).every((t) => t === 'band-suggested'), JSON.stringify(await tasks()));
  const words = (await page.$eval('#suggested-answer [data-open]', (e) => [...e.querySelectorAll('[data-part] p:last-child')].map((p) => p.textContent).join(' '))).split(/\s+/).length;
  console.log('suggested words:', words);
  ok('Listen + shadowing on suggested', await page.$eval('#suggested-answer [data-open]', (e) => /shadow/i.test(e.innerText)));
  await shot(`${PREFIX}-1-suggested-before`, 'Suggested answer');

  await pickChips('suggested-options', ['Simple', '5.5', '30s']);
  await sleep(200);
  await page.click('[data-testid="suggested-generate"]');
  await page.waitForFunction((n) => document.querySelectorAll('#suggested-answer [data-version]').length > n + 1, { timeout: 150000 }, sv0);
  ok('second suggested version kept (no cap)', (await count('#suggested-answer [data-version]')) === sv0 + 2);
  await page.click('#suggested-answer [data-open] [data-testid="version-delete"]');
  await confirmDelete();
  ok('suggested version deleted after confirm', (await count('#suggested-answer [data-version]')) === sv0 + 1);

  // ---- Deep upgrade ----
  const box = await page.$('textarea');
  await box.click({ clickCount: 3 });
  await page.keyboard.press('Backspace');
  await box.type('I very like rainy days because I can stay home and sleep. Also the weather is cool and I drink coffee and watch movie.');
  ok('upgrade chips on the answer card', !!(await page.$('[data-testid="upgrade-options"]')));
  await pickChips('upgrade-options', ['Natural', '6.0', '60s']);
  const dv0 = await count('[data-testid="deep-version"]');
  await resetTasks();
  t0 = Date.now();
  await page.click('[data-testid="upgrade-btn"]');
  await page.waitForFunction((n) => document.querySelectorAll('[data-testid="deep-version"]').length > n || /Try again/.test(document.body.innerText), { timeout: 150000 }, dv0);
  await page.waitForSelector('[data-testid="band-bar"]', { timeout: 10000 });
  const bar = await page.$eval('[data-testid="band-bar"]', (e) => e.innerText.replace(/\s+/g, ' '));
  ok('band bar: overall + 4 sub-scores + main blocker', /Fluency/.test(bar) && /Vocab/.test(bar) && /Grammar/.test(bar) && /Pronunciation/.test(bar) && /Main blocker/.test(bar), `${((Date.now() - t0) / 1000).toFixed(1)}s · ${bar.slice(0, 160)}`);
  ok('deep-upgrade AI call only (1, or 2 with the length follow-up)', (await tasks()).length <= 2 && (await tasks()).every((t) => t === 'deep-upgrade'), JSON.stringify(await tasks()));
  const jumps = await count('[data-testid="band-jumps"] li');
  const blk = await page.$eval('[data-testid="band-blocker"]', (e) => e.innerText.replace(/\s+/g, ' ')).catch(() => '');
  const blkText = blk.replace(/^Main blocker[^:]*:\s*/, '');
  ok('main blocker line uses the short blocker field (<=14 words)', !!blkText && blkText.split(' ').length <= 14, blk);
  ok('what jumped the band: 3-5 diffs with tags', jumps >= 3 && jumps <= 5, `${jumps}: ${await page.$eval('[data-testid="band-jumps"] li', (e) => e.innerText.replace(/\s+/g, ' '))}`);
  ok('reusable phrases (2-3)', (await count('[data-testid="deep-phrases"] li')) >= 2);
  ok('Listen + Shadow + Re-answer under the answer', !!(await page.$('[data-testid="deep-shadow"]')) && !!(await page.$('[data-testid="deep-reanswer"]')));
  const dlabel = await page.$eval('[data-testid="deep-upgrade"]', (e) => e.getAttribute('data-version-label'));
  ok('deep version label', dlabel === 'IELTS 6.0 · Natural · 60s', dlabel);
  await shot(`${PREFIX}-2-band-bar`, 'Main blocker');
  await shot(`${PREFIX}-3-upgraded`, 'Upgraded answer');
  await shot(`${PREFIX}-4-jumps`, 'What jumped the band');

  const before = await page.$eval('[data-testid="deep-phrases"] [data-testid="save-phrase"]', (e) => e.textContent);
  await page.evaluate(() => [...document.querySelectorAll('[data-testid="deep-phrases"] [data-testid="save-phrase"]')].find((b) => !b.disabled)?.click());
  await sleep(500);
  ok('one-tap save to Phrase Bank', (await count('[data-testid="deep-phrases"] [data-testid="save-phrase"]:disabled')) >= 1, before);
  await shot(`${PREFIX}-5-phrases`, 'Reusable phrases');

  // Upgrade again with other options -> a new saved version; earlier versions passed to the prompt
  await pickChips('upgrade-options', ['Fluent', '7.0', '120s']);
  await resetTasks();
  await page.click('[data-testid="upgrade-btn"]');
  await page.waitForFunction((n) => document.querySelectorAll('[data-testid="deep-version"]').length > n + 1 || /Try again/.test(document.body.innerText), { timeout: 180000 }, dv0);
  const dlabel2 = await page.$eval('[data-testid="deep-upgrade"]', (e) => e.getAttribute('data-version-label'));
  ok('second upgrade saved as a new version', dlabel2 === 'IELTS 7.0 · Fluent · 120s' && (await count('[data-testid="deep-version"]')) === dv0 + 2, dlabel2);
  if (REAL) ok('earlier version sent to the prompt', /earlier|already/i.test(lastDeepPrompt.slice(lastDeepPrompt.indexOf('Learner') > 0 ? 0 : 0)));
  const longWords = (await page.$eval('[data-testid="deep-upgrade"]', (e) => e.querySelector('section:nth-of-type(2)')?.innerText || '')).split(/\s+/).length;
  console.log('120s answer section words ~', longWords);
  await shot(`${PREFIX}-6-versions`, 'Upgraded answer');

  // Switch back to V(prev) and Re-answer
  const pills = await page.$$('[data-testid="deep-version"]');
  await pills[pills.length - 2].click();
  await sleep(300);
  ok('switch version', (await page.$eval('[data-testid="deep-upgrade"]', (e) => e.getAttribute('data-version-label'))) === 'IELTS 6.0 · Natural · 60s');
  await page.click('[data-testid="deep-reanswer"]');
  await sleep(800);
  ok('Re-answer opens "Say it again" with the model hidden', (await bodyHas('Answer again without looking')) || !!(await page.$('textarea[placeholder^="Answer again"]')));
  await shot(`${PREFIX}-7-reanswer`, 'Say it again');
  await clickText('Show answer');

  // Delete the 6.0 version with the confirm popup
  const dels = await page.$$('[data-testid="deep-delete"]');
  await dels[dels.length - 2].click();
  await confirmDelete();
  ok('deep version deleted after confirm', (await count('[data-testid="deep-version"]')) === dv0 + 1);
  await sleep(5000); // background save

  // Reload: versions persist (Supabase), suggested stays available after answering
  await page.reload({ waitUntil: 'networkidle0' });
  await waitText('Idea starters', 60000);
  await page.waitForSelector('[data-testid="deep-version"]', { timeout: 20000 }).catch(() => {});
  ok('deep versions persisted after reload', (await count('[data-testid="deep-version"]')) === dv0 + 1, `${await count('[data-testid="deep-version"]')}`);
  ok('suggested versions persisted + panel still open after answering', (await count('#suggested-answer [data-version]')) === sv0 + 1 && !!(await page.$('[data-testid="suggested-generate"]')));
  await shot(`${PREFIX}-8-after-reload`);
} catch (e) {
  ok('unexpected error', false, String(e));
  await page.screenshot({ path: `/tmp/upgrade-fail-${PREFIX}.png`, fullPage: true }).catch(() => {});
}
const real = errors.filter((e) => !/favicon|Failed to load resource: the server responded with a status of (400|401)/.test(e));
console.log(real.length ? `PAGE ERRORS:\n${real.join('\n')}` : 'No page errors');
console.log(results.filter((r) => r.startsWith('FAIL')).length ? 'SOME TESTS FAILED' : 'ALL PASSED');
await browser.close();
