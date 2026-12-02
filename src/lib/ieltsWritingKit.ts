// IELTS Writing (module 2) helpers around EL's bank (lib/ieltsWriting.ts): task metadata, prompt lookup + text for the
// AI, filters, word count, chart scales, random unpractised pick, Friday plan slot, local draft autosave.
import { IELTS_TASK1_ACADEMIC, IELTS_TASK1_GENERAL, IELTS_TASK2_PROMPTS, type Task1AcademicPrompt, type Task1GeneralPrompt, type Task2Prompt, type WritingTaskNum, type WritingTrack } from './ieltsWriting';
import type { AppState, IeltsTargetBand, IeltsTrack, IeltsWritingOutline, IeltsWritingSession, IeltsWritingTask } from './types';

export const WRITING_TASKS: IeltsWritingTask[] = ['task2', 'task1_academic', 'task1_general'];
export const WRITING_META: Record<IeltsWritingTask, { label: string; short: string; minWords: number; minutes: number; taskNum: WritingTaskNum; track: WritingTrack }> = {
  task2: { label: 'Task 2 · Essay', short: 'Task 2', minWords: 250, minutes: 40, taskNum: 2, track: 'academic' },
  task1_academic: { label: 'Task 1 · Academic report', short: 'Task 1 Academic', minWords: 150, minutes: 20, taskNum: 1, track: 'academic' },
  task1_general: { label: 'Task 1 · General Training letter', short: 'Task 1 General', minWords: 150, minutes: 20, taskNum: 1, track: 'general' },
};
export const isWritingTask = (x: unknown): x is IeltsWritingTask => typeof x === 'string' && (WRITING_TASKS as string[]).includes(x);
/** Task 1 flavour from the Hub track. */
export const task1For = (track: IeltsTrack): IeltsWritingTask => (track === 'General Training' ? 'task1_general' : 'task1_academic');

export type WritingPrompt =
  | { task: 'task2'; id: string; title: string; filter: string; p: Task2Prompt }
  | { task: 'task1_academic'; id: string; title: string; filter: string; p: Task1AcademicPrompt }
  | { task: 'task1_general'; id: string; title: string; filter: string; p: Task1GeneralPrompt };

export const TYPE_LABEL: Record<string, string> = {
  opinion: 'Opinion', discussion: 'Discussion', 'problem-solution': 'Problem–solution', 'advantages-disadvantages': 'Advantages–disadvantages', 'two-part': 'Two-part question',
  bar: 'Bar chart', line: 'Line graph', table: 'Table', formal: 'Formal', 'semi-formal': 'Semi-formal', informal: 'Informal',
};
export const FILTERS: Record<IeltsWritingTask, string[]> = {
  task2: ['opinion', 'discussion', 'problem-solution', 'advantages-disadvantages', 'two-part'],
  task1_academic: ['bar', 'line', 'table'],
  task1_general: ['formal', 'semi-formal', 'informal'],
};

export function promptsFor(task: IeltsWritingTask): WritingPrompt[] {
  if (task === 'task2') return IELTS_TASK2_PROMPTS.map((p) => ({ task, id: p.id, title: p.topic, filter: p.type, p }));
  if (task === 'task1_academic') return IELTS_TASK1_ACADEMIC.map((p) => ({ task, id: p.id, title: p.topic, filter: p.chartType, p }));
  return IELTS_TASK1_GENERAL.map((p) => ({ task, id: p.id, title: p.topic, filter: p.tone, p }));
}
export const ALL_PROMPTS: WritingPrompt[] = WRITING_TASKS.flatMap(promptsFor);
export const findPrompt = (id: string): WritingPrompt | undefined => ALL_PROMPTS.find((x) => x.id === id);

const num = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1));
/** Chart / table data as plain text, so the examiner AI sees the exact numbers. */
export function chartAsText(c: Task1AcademicPrompt['chart']): string {
  const head = `${c.title}${c.unit ? ` (unit: ${c.unit})` : ''}`;
  const rows = c.labels.map((l, i) => `- ${l}: ${c.series.map((s) => `${s.name} = ${num(s.values[i])}`).join('; ')}`);
  return `${head}\n${rows.join('\n')}`;
}
/** The full prompt text sent to EL's outline / eval prompts. */
export function promptText(w: WritingPrompt): string {
  if (w.task === 'task2') return w.p.question;
  if (w.task === 'task1_academic') return `${w.p.question}\n\nData:\n${chartAsText(w.p.chart)}`;
  return `${w.p.situation}\nIn your letter:\n${w.p.bullets.map((b) => `- ${b}`).join('\n')}\nTone: ${w.p.tone}. Begin your letter with a suitable greeting (Dear ...,).`;
}

/** IELTS-style word count: whitespace-separated tokens with at least one letter or digit (hyphenated = 1, numbers count). */
export function countWords(text: string): number {
  return (text.match(/\S+/g) || []).filter((t) => /[\p{L}\p{N}]/u.test(t)).length;
}

/** A "nice" axis for bar/line charts: step = 1/2/2.5/5 x 10^n, at most 6 steps (<= 7 ticks). */
export function niceScale(maxValue: number): { max: number; step: number; ticks: number[] } {
  const m = Math.max(1, maxValue);
  const raw = m / 6;
  const p = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * p).find((k) => k >= raw) || 10 * p;
  const max = Math.ceil(m / step - 1e-9) * step;
  const ticks: number[] = [];
  for (let v = 0; v <= max + 1e-9; v += step) ticks.push(Math.round(v * 1000) / 1000);
  return { max, step, ticks };
}

/** A prompt he hasn't written yet (random, within the filter), else the least recently written one. */
export function pickWritingPrompt(s: AppState, task: IeltsWritingTask, filter = 'all', rand = Math.random): WritingPrompt {
  const list = promptsFor(task).filter((x) => filter === 'all' || x.filter === filter);
  const pool = list.length ? list : promptsFor(task);
  const last = new Map<string, number>();
  for (const x of s.ieltsWriting || []) last.set(x.promptId, Math.max(last.get(x.promptId) || 0, x.createdAt));
  const fresh = pool.filter((x) => !last.has(x.id));
  if (fresh.length) return fresh[Math.floor(rand() * fresh.length) % fresh.length];
  return [...pool].sort((a, b) => (last.get(a.id) || 0) - (last.get(b.id) || 0))[0];
}

export const writingTrend = (s: AppState) => [...(s.ieltsWriting || [])].filter((x) => x.eval?.overall > 0).sort((a, b) => a.createdAt - b.createdAt)
  .map((x) => ({ date: x.date, band: x.eval.overall, task: x.taskType, id: x.id }));

/** ES's rotation: Friday = IELTS Writing (a timed Task 2 essay). */
export function writingPlanSlot(date: string): { title: string; detail: string; mins: number; link: string } | null {
  const dow = new Date(`${date}T12:00:00`).getDay();
  if (dow === 5) return { title: 'IELTS Writing: Task 2 essay', detail: '40 minutes, 250+ words. Scored on the 4 official criteria with a higher-band rewrite.', mins: 40, link: '/ielts/writing?task=task2' };
  return null;
}
export const ieltsWritingDoneOn = (s: AppState, d: string) => (s.ieltsWriting || []).some((x: IeltsWritingSession) => x.date === d);

export const fmtClock = (sec: number) => { const s = Math.max(0, Math.round(sec)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

// ---- local draft autosave (survives an accidental refresh) ----
export const DRAFT_KEY = 'speakup.ieltsWriting.draft';
export interface WritingDraft {
  task: IeltsWritingTask;
  promptId: string;
  targetBand: IeltsTargetBand;
  timed: boolean;
  essay: string;
  /** Seconds written so far (pauses excluded). */
  elapsed: number;
  paused: boolean;
  outline?: IeltsWritingOutline;
  notes?: string;
  revisionOf?: string;
  savedAt: number;
}
export function loadDraft(): WritingDraft | null {
  try {
    const d = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null') as WritingDraft | null;
    if (!d || !isWritingTask(d.task) || !findPrompt(d.promptId) || typeof d.essay !== 'string') return null;
    if (Date.now() - (d.savedAt || 0) > 3 * 24 * 3600 * 1000) return null; // stale after 3 days
    return d;
  } catch { return null; }
}
export const saveDraft = (d: WritingDraft) => { try { localStorage.setItem(DRAFT_KEY, JSON.stringify(d)); } catch { /* storage full / private mode */ } };
export const clearDraft = () => { try { localStorage.removeItem(DRAFT_KEY); } catch { /* ignore */ } };
