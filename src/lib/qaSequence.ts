// Listen on an answer: the QUESTION first, a short pause, then the ANSWER sentence by sentence.
// Steps are indexed so "Tap to continue" can resume from the exact step that was refused. Pure (unit-tested).

export const QA_PAUSE_MS = 1000;
export const QA_KEY = 'speakup.listenQA';

export type QAStep = { part: 'question'; text: string } | { part: 'pause' } | { part: 'answer'; text: string; sentence: number };

/** The steps of one play: [question, pause, answer sentences…] when the question is included, else the answer only. */
export function buildQASteps(question: string | undefined, sentences: string[], includeQuestion: boolean): QAStep[] {
  const answers: QAStep[] = sentences.map((text, sentence) => ({ part: 'answer', text, sentence }));
  const q = (question || '').trim();
  if (!includeQuestion || !q) return answers;
  return [{ part: 'question', text: q }, { part: 'pause' }, ...answers];
}

export type StepResult = 'done' | 'stopped' | 'blocked';

/**
 * Play steps from `from`. A refused step ('blocked') stops and reports its index. `cancelled()` is checked
 * between steps (and inside the pause). Always resolves.
 */
export async function playSteps(steps: QAStep[], from: number, deps: {
  speak: (text: string, step: QAStep) => Promise<StepResult>;
  pause: (ms: number) => Promise<void>;
  cancelled: () => boolean;
  onStep?: (i: number, step: QAStep) => void;
  prefetch?: (step: QAStep) => void;
  pauseMs?: number;
}): Promise<{ status: StepResult; at: number }> {
  for (let i = Math.max(0, from); i < steps.length; i++) {
    if (deps.cancelled()) return { status: 'stopped', at: i };
    const s = steps[i];
    deps.onStep?.(i, s);
    for (const n of steps.slice(i + 1, i + 3)) deps.prefetch?.(n);
    if (s.part === 'pause') { await deps.pause(deps.pauseMs ?? QA_PAUSE_MS); continue; }
    const r = await deps.speak(s.text, s);
    if (deps.cancelled() || r === 'stopped') return { status: 'stopped', at: i };
    if (r === 'blocked') return { status: 'blocked', at: i };
  }
  return { status: 'done', at: steps.length };
}

export function readQAPref(): boolean {
  try { return localStorage.getItem(QA_KEY) !== '0'; } catch { return true; } // on by default
}
export function writeQAPref(on: boolean) {
  try { localStorage.setItem(QA_KEY, on ? '1' : '0'); } catch { /* ignore */ }
}
