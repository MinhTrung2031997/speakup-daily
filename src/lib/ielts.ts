// IELTS track helpers: official band rounding, the 4-skill tracker, set picking, Speaking plan slot.
import { IELTS_SPEAKING_SETS, type IeltsSpeakingSet } from './ieltsSpeaking';
import { writingTrend } from './ieltsWritingKit';
import { readingTrend } from './ieltsReadingKit';
import { listeningTrend } from './ieltsListeningKit';
import type { AppState, IeltsGoal, IeltsSpeakingMode, IeltsSpeakingSession, IeltsTargetBand, IeltsTrack } from './types';

export const IELTS_TARGETS: IeltsTargetBand[] = ['5.5', '6.0', '6.5', '7.0', '7.5', '8.0'];
export const IELTS_TRACKS: IeltsTrack[] = ['Academic', 'General Training'];
export const DEFAULT_GOAL: IeltsGoal = { targetBand: '6.5', track: 'Academic', updatedAt: 0 };
export const goalOf = (s: AppState): IeltsGoal => s.ieltsGoal || DEFAULT_GOAL;

/**
 * Official IELTS rounding of an average to the nearest half band:
 * x.25 -> x.5, x.75 -> (x+1).0, below .25 -> x.0, .25-.74 -> x.5.
 */
export function roundIelts(avg: number): number {
  if (!Number.isFinite(avg)) return 0;
  const x = Math.round(avg * 1000) / 1000; // kill float noise (6.249999 -> 6.25)
  const whole = Math.floor(x);
  const frac = x - whole;
  return frac >= 0.75 ? whole + 1 : frac >= 0.25 ? whole + 0.5 : whole;
}

/** Overall band from the skill bands that have a score (null = not scored yet). */
export function overallBand(bands: (number | null | undefined)[]): number | null {
  const xs = bands.filter((b): b is number => typeof b === 'number' && Number.isFinite(b) && b > 0);
  if (!xs.length) return null;
  return roundIelts(xs.reduce((a, b) => a + b, 0) / xs.length);
}

export type IeltsSkill = 'speaking' | 'writing' | 'reading' | 'listening';
export const SKILLS: IeltsSkill[] = ['speaking', 'writing', 'reading', 'listening'];

/** Latest estimated band per skill (all 4 skills). */
export function skillBands(s: AppState): Record<IeltsSkill, number | null> {
  const sp = [...(s.ieltsSpeaking || [])].filter((x) => x.eval?.overall > 0).sort((a, b) => a.createdAt - b.createdAt).pop();
  const wr = writingTrend(s).pop();
  const rd = readingTrend(s).pop();
  const ls = listeningTrend(s).pop();
  return { speaking: sp ? sp.eval.overall : null, writing: wr ? wr.band : null, reading: rd ? rd.band : null, listening: ls ? ls.band : null };
}

/** Speaking band history, oldest first. */
export const speakingTrend = (s: AppState) => [...(s.ieltsSpeaking || [])].filter((x) => x.eval?.overall > 0).sort((a, b) => a.createdAt - b.createdAt)
  .map((x) => ({ date: x.date, band: x.eval.overall, mode: x.mode, id: x.id }));

export const setById = (id: string): IeltsSpeakingSet | undefined => IELTS_SPEAKING_SETS.find((x) => x.id === id);

/** A set he hasn't practised yet (random), or the least recently practised one when all are done. */
export function pickSet(s: AppState, rand = Math.random): IeltsSpeakingSet {
  const last = new Map<string, number>();
  for (const x of s.ieltsSpeaking || []) last.set(x.setId, Math.max(last.get(x.setId) || 0, x.createdAt));
  const fresh = IELTS_SPEAKING_SETS.filter((x) => !last.has(x.id));
  if (fresh.length) return fresh[Math.floor(rand() * fresh.length) % fresh.length];
  return [...IELTS_SPEAKING_SETS].sort((a, b) => (last.get(a.id) || 0) - (last.get(b.id) || 0))[0];
}

/** EL's prompts take 5.5-7.0; above 7.0 we still pass the real target (the prompt text handles any band). */
export const promptBand = (b: IeltsTargetBand) => b as '5.5' | '6.0' | '6.5' | '7.0';

/** ES's weekly rotation (module 1): Mon + Thu = Part 2 cue card (+ Part 3), Sat = full mini mock. */
export function ieltsPlanSlot(date: string): { mode: IeltsSpeakingMode; title: string; detail: string; mins: number; link: string } | null {
  const dow = new Date(`${date}T12:00:00`).getDay();
  if (dow === 1 || dow === 4) return { mode: 'part2', title: 'IELTS Speaking: Part 2 cue card', detail: '1 minute to prepare, then talk for up to 2 minutes. You get a band score.', mins: 6, link: '/ielts/speaking?mode=part2' };
  if (dow === 6) return { mode: 'full', title: 'IELTS Speaking mini mock', detail: 'Parts 1, 2 and 3 with a full band report.', mins: 14, link: '/ielts/speaking?mode=full' };
  return null;
}

export const ieltsDoneOn = (s: AppState, d: string) => (s.ieltsSpeaking || []).some((x: IeltsSpeakingSession) => x.date === d);

export const MODE_LABEL: Record<IeltsSpeakingMode, string> = { full: 'Full mock', part1: 'Part 1', part2: 'Part 2 cue card', part3: 'Part 3' };
export const fmtBand = (b: number | null | undefined) => (typeof b === 'number' && b > 0 ? b.toFixed(1) : '–');

// ---- mock flow ----
export type Step = { part: 1 | 2 | 3; question: string; followUp?: boolean };
export const PREP_SECONDS = 60;
export const TALK_SECONDS = 120;
export const SWEET_FROM = 90;

/** The questions for a set + mode. Part 3's 2nd question is a live follow-up (filled in when reached). */
export function buildSteps(set: IeltsSpeakingSet, mode: IeltsSpeakingMode): Step[] {
  const p1: Step[] = set.part1.map((q) => ({ part: 1 as const, question: q }));
  const p2: Step[] = [{ part: 2, question: set.part2.prompt }];
  const p3: Step[] = [{ part: 3, question: set.part3[0] }, { part: 3, question: '', followUp: true }, { part: 3, question: set.part3[1] }, { part: 3, question: set.part3[2] }];
  return mode === 'part1' ? p1 : mode === 'part2' ? p2 : mode === 'part3' ? p3 : [...p1, ...p2, ...p3];
}
