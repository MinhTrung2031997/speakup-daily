/**
 * Permanent delete for practice sessions: pure state helpers (unit-tested in scripts/test-delete.ts).
 *
 * The database side is one atomic RPC (delete_my_sessions, own rows only); the client removes the same
 * things from the in-memory state optimistically and puts them back if the RPC fails.
 */
import type { AppState, DailyQuestion, Entry, Phrase } from './types';
import { setById } from './ielts';

export type DeleteKind =
  | 'phrase' | 'answer' | 'question' | 'chat' | 'partner' | 'listen' | 'quickfire' | 'say'
  | 'ielts_speaking' | 'ielts_writing' | 'ielts_reading' | 'ielts_listening';
export interface DeleteTarget { kind: DeleteKind; ids: string[] }

export const DELETE_KINDS: DeleteKind[] = ['phrase', 'answer', 'question', 'chat', 'partner', 'listen', 'quickfire', 'say', 'ielts_speaking', 'ielts_writing', 'ielts_reading', 'ielts_listening'];

/** Word-tracker refs that point at an answer / a Say-it-better session (word_hunt_uses.answer_ref). */
export const ANSWER_REF_PREFIXES = ['answer', 'retry', 'builder', 'replay'];

/** Merge targets of the same kind, drop empties and duplicates. */
export function normalizeTargets(targets: DeleteTarget[]): DeleteTarget[] {
  const m = new Map<DeleteKind, Set<string>>();
  for (const t of targets) {
    if (!DELETE_KINDS.includes(t.kind)) continue;
    const set = m.get(t.kind) || new Set<string>();
    t.ids.filter(Boolean).forEach((id) => set.add(id));
    m.set(t.kind, set);
  }
  return DELETE_KINDS.filter((k) => m.get(k)?.size).map((k) => ({ kind: k, ids: [...m.get(k)!] }));
}

const idsOf = (targets: DeleteTarget[], kind: DeleteKind) => new Set(targets.filter((t) => t.kind === kind).flatMap((t) => t.ids));

/** The state without the targeted sessions (and everything that hangs off them). */
export function removeSessions(s: AppState, raw: DeleteTarget[]): AppState {
  const t = normalizeTargets(raw);
  if (!t.length) return s;
  const phrases = idsOf(t, 'phrase');
  const ans = idsOf(t, 'answer'), qs = idsOf(t, 'question'), chats = idsOf(t, 'chat'), partner = idsOf(t, 'partner');
  const listens = idsOf(t, 'listen'), quick = idsOf(t, 'quickfire'), say = idsOf(t, 'say');
  const isp = idsOf(t, 'ielts_speaking'), iwr = idsOf(t, 'ielts_writing'), ird = idsOf(t, 'ielts_reading'), ili = idsOf(t, 'ielts_listening');
  const ownerIds = new Set([...ans, ...quick, ...isp]);
  const huntRefs = new Set([...[...ans].flatMap((id) => ANSWER_REF_PREFIXES.map((p) => `${p}:${id}`)), ...[...say].map((id) => `say:${id}`)]);
  const keep = <T,>(list: T[] | undefined, drop: (x: T) => boolean): T[] => {
    const l = list || [];
    return l.some(drop) ? l.filter((x) => !drop(x)) : l;
  };
  const out: AppState = { ...s };
  if (phrases.size) out.phrases = keep(s.phrases, (p) => phrases.has(p.id));
  if (ans.size) {
    out.entries = keep(s.entries, (e) => ans.has(e.id));
    out.deepUpgrades = keep(s.deepUpgrades, (x) => ans.has(x.answerId));
    out.answerReviews = keep(s.answerReviews, (x) => ans.has(x.answerId));
  }
  if (qs.size) {
    out.questions = s.questions.map((q) => (qs.has(q.id) && (!q.hidden || q.suggestions?.length) ? { ...q, hidden: true, suggestions: [] } : q));
  }
  if (ownerIds.size || listens.size || qs.size) {
    out.recordings = keep(s.recordings, (r) => (!!r.answerId && ownerIds.has(r.answerId)) || (!!r.listeningId && listens.has(r.listeningId)) || (!!r.questionId && qs.has(r.questionId)));
  }
  if (huntRefs.size && s.hunt) {
    const uses = keep(s.hunt.uses, (u) => huntRefs.has(u.ref));
    if (uses !== s.hunt.uses) out.hunt = { ...s.hunt, uses };
  }
  if (chats.size) out.chats = keep(s.chats, (c) => chats.has(c.id));
  if (partner.size && s.partner) {
    const sessions = keep(s.partner.sessions, (x) => partner.has(x.id));
    if (sessions !== s.partner.sessions) out.partner = { ...s.partner, sessions };
  }
  if (listens.size) out.listens = keep(s.listens, (l) => listens.has(l.id));
  if (quick.size) out.quickfire = keep(s.quickfire, (x) => quick.has(x.id));
  if (say.size) out.saySessions = keep(s.saySessions, (x) => say.has(x.id));
  if (isp.size) out.ieltsSpeaking = keep(s.ieltsSpeaking, (x) => isp.has(x.id));
  if (iwr.size) {
    const rest = keep(s.ieltsWriting, (x) => iwr.has(x.id));
    out.ieltsWriting = rest.some((x) => x.revisionOf && iwr.has(x.revisionOf))
      ? rest.map((x) => (x.revisionOf && iwr.has(x.revisionOf) ? (({ revisionOf: _r, ...r }) => r)(x) : x))
      : rest;
  }
  if (ird.size) out.ieltsReading = keep(s.ieltsReading, (x) => ird.has(x.id));
  if (ili.size) out.ieltsListening = keep(s.ieltsListening, (x) => ili.has(x.id));
  return out;
}

/** Put back items from `before` that `removeSessions` took out, keeping everything that changed since. */
export function restoreSessions(cur: AppState, before: AppState): AppState {
  function merge<T>(c: T[] | undefined, b: T[] | undefined, key: (x: T) => string): T[] {
    const cl = c || [], bl = b || [];
    const cm = new Map(cl.map((x) => [key(x), x]));
    const bk = new Set(bl.map(key));
    return [...bl.map((x) => cm.get(key(x)) ?? x), ...cl.filter((x) => !bk.has(key(x)))];
  }
  const id = (x: { id: string }) => x.id;
  const bq = new Map(before.questions.map((q) => [q.id, q]));
  return {
    ...cur,
    phrases: merge(cur.phrases, before.phrases, id),
    entries: merge(cur.entries, before.entries, id),
    deepUpgrades: merge(cur.deepUpgrades, before.deepUpgrades, id),
    answerReviews: merge(cur.answerReviews, before.answerReviews, (x) => x.answerId),
    questions: cur.questions.map((q) => {
      const b = bq.get(q.id);
      return b && q.hidden && (!b.hidden || (!!b.suggestions?.length && !q.suggestions?.length)) ? { ...q, hidden: b.hidden, suggestions: b.suggestions } : q;
    }),
    recordings: merge(cur.recordings, before.recordings, id),
    hunt: cur.hunt && before.hunt ? { ...cur.hunt, uses: merge(cur.hunt.uses, before.hunt.uses, id) } : cur.hunt,
    chats: merge(cur.chats, before.chats, id),
    partner: cur.partner && before.partner ? { ...cur.partner, sessions: merge(cur.partner.sessions, before.partner.sessions, id) } : cur.partner,
    listens: merge(cur.listens, before.listens, id),
    quickfire: merge(cur.quickfire, before.quickfire, id),
    saySessions: merge(cur.saySessions, before.saySessions, id),
    ieltsSpeaking: merge(cur.ieltsSpeaking, before.ieltsSpeaking, id),
    ieltsWriting: merge(cur.ieltsWriting, before.ieltsWriting, id).map((x) => before.ieltsWriting?.find((b) => b.id === x.id && b.revisionOf && !x.revisionOf) || x),
    ieltsReading: merge(cur.ieltsReading, before.ieltsReading, id),
    ieltsListening: merge(cur.ieltsListening, before.ieltsListening, id),
  };
}

/** His answers on a daily card (same rule as History: by question id, or the same text for old rows). */
export function dailyAnswers(entries: Entry[], q: DailyQuestion): Entry[] {
  return entries.filter((e) => !e.builder && (e.questionId === q.id || (!e.questionId && e.question === q.question)));
}

export type DailyDeleteMode = 'answers' | 'day';
/** "Delete my answer": answers (+ upgrades, reviews, recordings). "Delete this whole day": also the suggested versions, and hides the question. */
export function dailyDeleteTargets(q: DailyQuestion, answers: Entry[], mode: DailyDeleteMode): DeleteTarget[] {
  const t: DeleteTarget[] = [];
  if (answers.length) t.push({ kind: 'answer', ids: answers.map((e) => e.id) });
  if (mode === 'day') t.push({ kind: 'question', ids: [q.id] });
  return t;
}

/** Plain-English "what will be removed" line for the confirm popup. */
export function dailyDeleteSummary(answers: Entry[], versions: number, recordings: number, mode: DailyDeleteMode): string {
  const parts: string[] = [];
  if (answers.length) parts.push(`${answers.length === 1 ? 'your answer' : `your ${answers.length} answers`} with ${answers.length === 1 ? 'its' : 'their'} upgrades and feedback`);
  if (recordings) parts.push(`${recordings} recording${recordings === 1 ? '' : 's'}`);
  if (mode === 'day' && versions) parts.push(`${versions} suggested answer${versions === 1 ? '' : 's'}`);
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0] || 'this day';
  return mode === 'day'
    ? `Removes ${list}, and hides the question from History and Replay. This can't be undone.`
    : `Removes ${list}. The question and its suggested answers stay. This can't be undone.`;
}

/** "Delete 3 sessions?" */
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Recording count tied to the targets (shown in confirm popups). */
export function recordingsFor(s: AppState, targets: DeleteTarget[]): number {
  return s.recordings.length - removeSessions({ ...s, recordings: s.recordings }, targets).recordings.length;
}

// ---- "Also remove phrases saved from this session (N)" ----
// Phrases only remember where they came from by their `source` text (the question, "Listen: <title>", ...),
// so a phrase counts as "saved only from this session" when no remaining session has the same source.
const phraseGroup = (p: Phrase) => (p.origin === 'suggested' ? 'q' : !p.origin || p.origin === 'answer' || p.origin === 'builder' ? 'a' : 'x');
const phraseKey = (p: Phrase) => `${phraseGroup(p)}|${p.source}`;
const sceneTitle = (t: string) => t.replace(/^\S+\s+/u, '');

/** Every phrase source key the sessions in this state can explain. */
export function sessionSources(s: AppState): Set<string> {
  const k = new Set<string>();
  s.entries.forEach((e) => k.add(`a|${e.question}`));
  s.questions.forEach((q) => { if (q.suggestions?.length) k.add(`q|${q.question}`); });
  s.listens.forEach((l) => k.add(`x|Listen: ${l.drill.title}`));
  (s.partner?.sessions || []).forEach((x) => { k.add(`x|Role-play: ${sceneTitle(x.title)}`); k.add(`x|Role-play: ${x.title}`); });
  (s.saySessions || []).forEach((x) => k.add(`x|Say it better · ${x.date}`));
  (s.ieltsSpeaking || []).forEach((x) => k.add(`a|IELTS Speaking: ${setById(x.setId)?.topic || x.setId}`));
  (s.ieltsWriting || []).forEach((x) => k.add(`a|IELTS Writing: ${x.promptTitle || x.promptId}`));
  return k;
}

/** Phrases whose only origin is among the targeted sessions (never manual / Words / Story bank ones). */
export function phrasesOnlyFrom(s: AppState, targets: DeleteTarget[]): Phrase[] {
  const t = normalizeTargets(targets).filter((x) => x.kind !== 'phrase');
  if (!t.length) return [];
  const before = sessionSources(s);
  const after = sessionSources(removeSessions(s, t));
  const gone = new Set([...before].filter((k) => !after.has(k)));
  return gone.size ? s.phrases.filter((p) => gone.has(phraseKey(p))) : [];
}
