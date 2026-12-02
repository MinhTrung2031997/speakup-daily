// IELTS Listening helpers around EL's bank (lib/ieltsListening.ts): set picking, grading, word limits,
// transcript highlight segments (answer + distractor quotes), trends, Today's Plan slot.
import { checkListeningAnswer, estimateListeningBand, IELTS_LISTENING_SETS, type ListeningQuestion, type ListeningSet, type SpeakerAccent } from './ieltsListening';
import { answerWords, wordLimitOf } from './ieltsReadingKit';
import type { AppState, IeltsListeningAnswer, IeltsListeningMode, IeltsListeningQType, IeltsListeningSection, IeltsListeningSession } from './types';

export const SECTIONS: IeltsListeningSection[] = [1, 2, 3, 4];
export const SECTION_INFO: Record<IeltsListeningSection, string> = {
  1: 'Everyday conversation', 2: 'Everyday monologue', 3: 'Study discussion', 4: 'Academic lecture',
};
export const MODE_LABEL: Record<IeltsListeningMode, string> = { exam: 'Exam', practice: 'Practice' };
export const isListeningMode = (x: unknown): x is IeltsListeningMode => x === 'exam' || x === 'practice';
export const isSection = (x: unknown): x is IeltsListeningSection => x === 1 || x === 2 || x === 3 || x === 4;
export const LQTYPE_LABEL: Record<IeltsListeningQType, string> = { gap: 'Gap-fill', mcq: 'Multiple choice', matching: 'Matching' };
export const LQTYPES: IeltsListeningQType[] = ['gap', 'mcq', 'matching'];
export const SPEEDS = [0.85, 1, 1.15] as const;
export const ACCENT_FLAG: Record<SpeakerAccent, string> = { US: '🇺🇸', UK: '🇬🇧', AU: '🇦🇺' };

export const listeningSetsFor = (section: IeltsListeningSection | 'all'): ListeningSet[] => IELTS_LISTENING_SETS.filter((x) => section === 'all' || x.section === section);
export const listeningSetById = (id: string): ListeningSet | undefined => IELTS_LISTENING_SETS.find((x) => x.id === id);
/** Distinct accents in speaking order, e.g. ['UK', 'US']. */
export const accentsOf = (set: ListeningSet): SpeakerAccent[] => [...new Set(set.transcript.map((l) => l.accent))];
/** Distinct speakers in order with their accent. */
export const speakersOf = (set: ListeningSet) => [...new Map(set.transcript.map((l) => [l.speaker, l.accent] as const)).entries()].map(([name, accent]) => ({ name, accent }));

export const overLimitL = (q: ListeningQuestion, a: string) => { const n = wordLimitOf(q.wordLimit); return q.type === 'gap' && n != null && answerWords(a) > n; };

export interface ListeningGrade {
  answers: IeltsListeningAnswer[];
  correct: number;
  total: number;
  band: number;
  byType: Partial<Record<IeltsListeningQType, { correct: number; total: number }>>;
}
/** Grade with EL's checkListeningAnswer (exact accepted answers) and estimateListeningBand. */
export function gradeListening(set: ListeningSet, given: Record<string, string>): ListeningGrade {
  const answers: IeltsListeningAnswer[] = set.questions.map((q) => {
    const a = (given[q.id] || '').trim();
    return { qid: q.id, type: q.type, answer: a, correct: !!a && checkListeningAnswer(q, a) };
  });
  const correct = answers.filter((a) => a.correct).length;
  return { answers, correct, total: answers.length, band: estimateListeningBand(correct, answers.length), byType: tally(answers) };
}
function tally(answers: IeltsListeningAnswer[]): ListeningGrade['byType'] {
  const out: ListeningGrade['byType'] = {};
  for (const a of answers) { const t = (out[a.type] ||= { correct: 0, total: 0 }); t.total++; if (a.correct) t.correct++; }
  return out;
}
export const listeningByType = (s: IeltsListeningSession) => tally(s.answers);

/** A set he hasn't done yet (random), else the least recently done one. */
export function pickListeningSet(s: AppState, section: IeltsListeningSection | 'all', rand = Math.random): ListeningSet {
  const pool = listeningSetsFor(section);
  const last = new Map<string, number>();
  for (const x of s.ieltsListening || []) last.set(x.setId, Math.max(last.get(x.setId) || 0, x.createdAt));
  const fresh = pool.filter((x) => !last.has(x.id));
  if (fresh.length) return fresh[Math.floor(rand() * fresh.length) % fresh.length];
  return [...pool].sort((a, b) => (last.get(a.id) || 0) - (last.get(b.id) || 0))[0];
}
export function listeningBestBands(s: AppState): Map<string, number> {
  const m = new Map<string, number>();
  for (const x of s.ieltsListening || []) m.set(x.setId, Math.max(m.get(x.setId) || 0, x.band));
  return m;
}
export const listeningTrend = (s: AppState) => [...(s.ieltsListening || [])].filter((x) => x.band > 0).sort((a, b) => a.createdAt - b.createdAt)
  .map((x) => ({ date: x.date, band: x.band, id: x.id }));
export const ieltsListeningDoneOn = (s: AppState, d: string) => (s.ieltsListening || []).some((x) => x.date === d);

/** ES's rotation: Tuesday = IELTS Listening section. */
export function listeningPlanSlot(date: string): { title: string; detail: string; mins: number; link: string } | null {
  const dow = new Date(`${date}T12:00:00`).getDay();
  if (dow === 2) return { title: 'IELTS Listening: one exam section', detail: 'Played once like the real test, then the transcript with the answer and the trap highlighted.', mins: 8, link: '/ielts/listening' };
  return null;
}

// ---- transcript highlights ----
export type QuoteMark = { start: number; end: number; kind: 'answer' | 'trap'; qid: string };
/** Where `quote` sits in `text` (exact per EL; case-insensitive fallback). */
export function quoteRange(text: string, quote: string): [number, number] | null {
  if (!quote) return null;
  let i = text.indexOf(quote);
  if (i < 0) i = text.toLowerCase().indexOf(quote.toLowerCase());
  return i < 0 ? null : [i, i + quote.length];
}
/** Every answer + distractor quote per transcript line. */
export function lineMarks(set: ListeningSet): Map<string, QuoteMark[]> {
  const m = new Map<string, QuoteMark[]>();
  const add = (lineId: string | undefined, quote: string | undefined, kind: QuoteMark['kind'], qid: string) => {
    const line = set.transcript.find((l) => l.id === lineId);
    const r = line && quote ? quoteRange(line.text, quote) : null;
    if (!line || !r) return;
    const list = m.get(line.id) || [];
    list.push({ start: r[0], end: r[1], kind, qid });
    m.set(line.id, list);
  };
  for (const q of set.questions) {
    add(q.answerLineId, q.answerQuote, 'answer', q.id);
    add(q.distractorLineId, q.distractorQuote, 'trap', q.id);
  }
  return m;
}
export type LineSeg = { text: string; start: number; answer: string[]; trap: string[] };
/** Splits a line into segments tagged with the question ids whose answer / trap quote covers them. */
export function lineSegments(text: string, marks: QuoteMark[]): LineSeg[] {
  const cuts = new Set<number>([0, text.length]);
  for (const k of marks) { cuts.add(k.start); cuts.add(k.end); }
  const pts = [...cuts].filter((x) => x >= 0 && x <= text.length).sort((a, b) => a - b);
  const out: LineSeg[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b] = [pts[i], pts[i + 1]];
    if (b <= a) continue;
    const cover = marks.filter((k) => a >= k.start && b <= k.end);
    out.push({ text: text.slice(a, b), start: a, answer: cover.filter((k) => k.kind === 'answer').map((k) => k.qid), trap: cover.filter((k) => k.kind === 'trap').map((k) => k.qid) });
  }
  return out;
}
