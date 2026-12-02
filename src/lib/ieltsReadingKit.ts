// IELTS Reading (module 3) helpers around EL's bank (lib/ieltsReading.ts): passages per track, grading with
// checkReadingAnswer + estimateReadingBand, accuracy by question type, gap-fill word limits, highlight ranges,
// random unpractised pick, Wednesday plan slot.
import { checkReadingAnswer, estimateReadingBand, IELTS_READING_PASSAGES, type ReadingPassage, type ReadingQuestion } from './ieltsReading';
import type { AppState, IeltsReadingAnswer, IeltsReadingQType, IeltsReadingSession, IeltsReadingTrack, IeltsTrack } from './types';

export const READING_TRACKS: IeltsReadingTrack[] = ['academic', 'general'];
export const TRACK_LABEL: Record<IeltsReadingTrack, string> = { academic: 'Academic', general: 'General Training' };
export const isReadingTrack = (x: unknown): x is IeltsReadingTrack => x === 'academic' || x === 'general';
/** Reading track from the Hub goal. */
export const readingTrackFor = (t: IeltsTrack): IeltsReadingTrack => (t === 'General Training' ? 'general' : 'academic');

export const QTYPE_LABEL: Record<IeltsReadingQType, string> = { tfng: 'True / False / Not Given', mcq: 'Multiple choice', heading: 'Matching headings', gap: 'Gap-fill' };
export const QTYPE_SHORT: Record<IeltsReadingQType, string> = { tfng: 'TFNG', mcq: 'MCQ', heading: 'Headings', gap: 'Gap-fill' };
export const QTYPES: IeltsReadingQType[] = ['tfng', 'mcq', 'heading', 'gap'];

export const passagesFor = (track: IeltsReadingTrack): ReadingPassage[] => IELTS_READING_PASSAGES.filter((p) => p.track === track);
export const passageById = (id: string): ReadingPassage | undefined => IELTS_READING_PASSAGES.find((p) => p.id === id);
export const passageWords = (p: ReadingPassage) => p.paragraphs.reduce((a, x) => a + (x.text.match(/\S+/g) || []).length, 0);

/** Max words allowed by an IELTS word limit ("ONE WORD ONLY" -> 1, "NO MORE THAN TWO WORDS" -> 2, "ONE WORD OR A NUMBER" -> 1). */
export function wordLimitOf(limit?: string): number | null {
  if (!limit) return null;
  const n: Record<string, number> = { ONE: 1, TWO: 2, THREE: 3, FOUR: 4 };
  const m = limit.toUpperCase().match(/\b(ONE|TWO|THREE|FOUR)\b/);
  return m ? n[m[1]] : null;
}
/** Words in a gap answer (a hyphenated word or a number counts as one). */
export const answerWords = (a: string) => (a.trim().match(/[^\s]+/g) || []).filter((t) => /[\p{L}\p{N}]/u.test(t)).length;
export const overLimit = (q: ReadingQuestion, a: string) => { const n = wordLimitOf(q.wordLimit); return n != null && answerWords(a) > n; };

export interface ReadingGrade {
  answers: IeltsReadingAnswer[];
  correct: number;
  total: number;
  band: number;
  byType: Partial<Record<IeltsReadingQType, { correct: number; total: number }>>;
}
/** Grade with EL's checkReadingAnswer (exact match against EL's accepted answers, so an over-limit answer never matches); band from estimateReadingBand for the passage's track. */
export function gradeReading(p: ReadingPassage, given: Record<string, string>): ReadingGrade {
  const answers: IeltsReadingAnswer[] = p.questions.map((q) => {
    const a = (given[q.id] || '').trim();
    return { qid: q.id, type: q.type, answer: a, correct: !!a && checkReadingAnswer(q, a) };
  });
  const byType: ReadingGrade['byType'] = {};
  for (const a of answers) { const t = (byType[a.type] ||= { correct: 0, total: 0 }); t.total++; if (a.correct) t.correct++; }
  const correct = answers.filter((a) => a.correct).length;
  return { answers, correct, total: answers.length, band: estimateReadingBand(correct, answers.length, p.track), byType };
}
export function byTypeOf(s: IeltsReadingSession): ReadingGrade['byType'] {
  const out: ReadingGrade['byType'] = {};
  for (const a of s.answers) { const t = (out[a.type] ||= { correct: 0, total: 0 }); t.total++; if (a.correct) t.correct++; }
  return out;
}

/** A passage he hasn't done yet (random), else the least recently done one. */
export function pickReadingPassage(s: AppState, track: IeltsReadingTrack, rand = Math.random): ReadingPassage {
  const pool = passagesFor(track);
  const last = new Map<string, number>();
  for (const x of s.ieltsReading || []) last.set(x.passageId, Math.max(last.get(x.passageId) || 0, x.createdAt));
  const fresh = pool.filter((x) => !last.has(x.id));
  if (fresh.length) return fresh[Math.floor(rand() * fresh.length) % fresh.length];
  return [...pool].sort((a, b) => (last.get(a.id) || 0) - (last.get(b.id) || 0))[0];
}
export function bestBands(s: AppState): Map<string, number> {
  const m = new Map<string, number>();
  for (const x of s.ieltsReading || []) m.set(x.passageId, Math.max(m.get(x.passageId) || 0, x.band));
  return m;
}
export const readingTrend = (s: AppState) => [...(s.ieltsReading || [])].filter((x) => x.band > 0).sort((a, b) => a.createdAt - b.createdAt)
  .map((x) => ({ date: x.date, band: x.band, id: x.id }));

/** ES's rotation: Wednesday = IELTS Reading mini-passage. */
export function readingPlanSlot(date: string): { title: string; detail: string; mins: number; link: string } | null {
  const dow = new Date(`${date}T12:00:00`).getDay();
  if (dow === 3) return { title: 'IELTS Reading: timed mini-passage', detail: '6 questions (True / False / Not Given, headings, gap-fill) with the proof sentence shown afterwards.', mins: 10, link: '/ielts/reading' };
  return null;
}
export const ieltsReadingDoneOn = (s: AppState, d: string) => (s.ieltsReading || []).some((x) => x.date === d);

// ---- highlight ranges (character offsets inside one paragraph) ----
export type Range2 = [number, number];
/** Adds a range and merges overlaps. */
export function addRange(list: Range2[], r: Range2): Range2[] {
  const [a, b] = r[0] <= r[1] ? r : [r[1], r[0]];
  if (b <= a) return list;
  const all = [...list, [a, b] as Range2].sort((x, y) => x[0] - y[0]);
  const out: Range2[] = [];
  for (const x of all) { const l = out[out.length - 1]; if (l && x[0] <= l[1]) l[1] = Math.max(l[1], x[1]); else out.push([x[0], x[1]]); }
  return out;
}
export type Seg = { text: string; start: number; mine: boolean; evidence: boolean };
/** Splits a paragraph into segments marked as his highlight and/or the evidence quote. */
export function segments(text: string, mine: Range2[], evidence?: Range2 | null): Seg[] {
  const cuts = new Set<number>([0, text.length]);
  for (const [a, b] of mine) { cuts.add(Math.max(0, a)); cuts.add(Math.min(text.length, b)); }
  if (evidence) { cuts.add(evidence[0]); cuts.add(evidence[1]); }
  const pts = [...cuts].filter((x) => x >= 0 && x <= text.length).sort((a, b) => a - b);
  const out: Seg[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b] = [pts[i], pts[i + 1]];
    if (b <= a) continue;
    out.push({ text: text.slice(a, b), start: a, mine: mine.some(([x, y]) => a >= x && b <= y), evidence: !!evidence && a >= evidence[0] && b <= evidence[1] });
  }
  return out;
}
/** Where a question's evidence quote sits in its paragraph (exact substring per EL; falls back to a case-insensitive match). */
export function evidenceRange(p: ReadingPassage, q: ReadingQuestion): Range2 | null {
  const para = p.paragraphs.find((x) => x.id === q.evidenceParagraph);
  if (!para) return null;
  let i = para.text.indexOf(q.evidenceQuote);
  if (i < 0) i = para.text.toLowerCase().indexOf(q.evidenceQuote.toLowerCase());
  return i < 0 ? null : [i, i + q.evidenceQuote.length];
}
