// The complete IELTS weekly rotation for Today's Plan (ES's rule), one place for all 4 skills:
//   Mon + Thu Speaking · Tue Listening · Wed Reading · Fri Writing · Sat mini mock (Speaking or Writing,
//   whichever is lower) · Sun the weakest scored skill.
// Adaptive rule: once all 4 skills have a band, if one lags 0.5+ below every other skill, Thursday's
// (second) Speaking slot becomes that skill with a "Boost weakest skill" badge until it catches up.
import { ieltsPlanSlot, skillBands, SKILLS, type IeltsSkill } from './ielts';
import { listeningPlanSlot } from './ieltsListeningKit';
import { readingPlanSlot } from './ieltsReadingKit';
import { writingPlanSlot } from './ieltsWritingKit';
import type { AppState, PlanItem, PlanItemKind } from './types';

export const SKILL_KIND: Record<IeltsSkill, PlanItemKind> = { speaking: 'ielts', writing: 'ielts-writing', reading: 'ielts-reading', listening: 'ielts-listening' };
export const SKILL_NAME: Record<IeltsSkill, string> = { speaking: 'Speaking', writing: 'Writing', reading: 'Reading', listening: 'Listening' };
const SKILL_SLOT: Record<IeltsSkill, { title: string; detail: string; mins: number; link: string }> = {
  speaking: { title: 'IELTS Speaking: Part 2 cue card', detail: '1 minute to prepare, then talk for up to 2 minutes. You get a band score.', mins: 6, link: '/ielts/speaking?mode=part2' },
  writing: { title: 'IELTS Writing: Task 2 essay', detail: '40 minutes, 250+ words. Scored on the 4 official criteria with a higher-band rewrite.', mins: 40, link: '/ielts/writing?task=task2' },
  reading: { title: 'IELTS Reading: timed mini-passage', detail: '6 questions with the proof sentence shown afterwards.', mins: 10, link: '/ielts/reading' },
  listening: { title: 'IELTS Listening: one exam section', detail: 'Played once like the real test, then the transcript with the answer and the trap highlighted.', mins: 8, link: '/ielts/listening' },
};
const sessionsOf = (s: AppState, k: IeltsSkill) => (k === 'speaking' ? s.ieltsSpeaking : k === 'writing' ? s.ieltsWriting : k === 'reading' ? s.ieltsReading : s.ieltsListening)?.length || 0;
const fmt = (b: number) => b.toFixed(1);

/** Lowest-band scored skill (ties: Listening, Reading, Writing, Speaking). Null when nothing is scored. */
export function weakestSkill(s: AppState): { skill: IeltsSkill; band: number } | null {
  const b = skillBands(s);
  const order: IeltsSkill[] = ['listening', 'reading', 'writing', 'speaking'];
  let best: { skill: IeltsSkill; band: number } | null = null;
  for (const k of order) { const v = b[k]; if (v != null && (!best || v < best.band)) best = { skill: k, band: v }; }
  return best;
}

/** ES's adaptive rule: all 4 scored and one skill is 0.5+ below every other skill. */
export function laggingSkill(s: AppState): { skill: IeltsSkill; band: number; gap: number } | null {
  const b = skillBands(s);
  if (SKILLS.some((k) => b[k] == null)) return null;
  const w = weakestSkill(s)!;
  const nextLowest = Math.min(...SKILLS.filter((k) => k !== w.skill).map((k) => b[k]!));
  const gap = Math.round((nextLowest - w.band) * 100) / 100;
  return gap >= 0.5 ? { ...w, gap } : null;
}

const item = (skill: IeltsSkill, slot: { title: string; detail: string; mins: number; link: string }, badge?: string): PlanItem =>
  ({ id: SKILL_KIND[skill], kind: SKILL_KIND[skill], title: slot.title, detail: slot.detail, mins: slot.mins, link: slot.link, ...(badge ? { badge } : {}), done: false });

/** The IELTS item(s) for `date` (not on light days; the caller decides). */
export function ieltsPlanItems(s: AppState, date: string): PlanItem[] {
  const dow = new Date(`${date}T12:00:00`).getDay();
  const lag = laggingSkill(s);
  const boost = lag ? `Boost weakest skill: ${SKILL_NAME[lag.skill]} ${fmt(lag.band)}` : '';
  switch (dow) {
    case 1: return [item('speaking', ieltsPlanSlot(date)!)];
    case 2: return [item('listening', listeningPlanSlot(date)!)];
    case 3: return [item('reading', readingPlanSlot(date)!)];
    case 4: return lag ? [item(lag.skill, SKILL_SLOT[lag.skill], boost)] : [item('speaking', ieltsPlanSlot(date)!)];
    case 5: return [item('writing', writingPlanSlot(date)!)];
    case 6: {
      const b = skillBands(s);
      if (b.writing != null && (b.speaking == null || b.writing < b.speaking)) {
        return [item('writing', { title: 'IELTS Writing mini mock: Task 1 + Task 2', detail: '60 minutes, like the real test. Writing is your lower of Speaking / Writing.', mins: 60, link: '/ielts/writing?task=task2' }, `Mini mock: Writing ${fmt(b.writing)}`)];
      }
      return [item('speaking', ieltsPlanSlot(date)!)];
    }
    default: {
      const w = weakestSkill(s);
      if (w) return [item(w.skill, SKILL_SLOT[w.skill], `Weakest skill this week: ${SKILL_NAME[w.skill]} ${fmt(w.band)}`)];
      // Nothing scored yet: the least practised skill (Listening first).
      const k = (['listening', 'reading', 'writing', 'speaking'] as IeltsSkill[]).sort((a, c) => sessionsOf(s, a) - sessionsOf(s, c))[0];
      return [item(k, SKILL_SLOT[k], `Try your first ${SKILL_NAME[k]} score`)];
    }
  }
}
