/**
 * Supabase data layer.
 *
 * The UI keeps working with one in-memory AppState (same shape as the old browser-storage
 * version). This module:
 *   - loadState():  reads every table for the signed-in user and builds an AppState
 *   - syncChanges(): diffs two AppStates and writes only what changed
 *   - importLegacy(): copies an old browser/JSON backup into the database (deduped by client_id)
 *   - saveShadowAttempt(), resetAll()
 * Items are compared by reference, so every state change must be immutable (it already is).
 */
import type { Json } from '../../supabase/database.types';
import { CATALOGUE as TOPIC_CATALOGUE, mergeCatalogue } from './topics';

import { supabase } from './supabase';
import { cleanPhrase } from './diff';
import { isUuid, todayStr, uid } from './date';
import { getDemoMode } from './gemini';
import { IELTS_TARGETS } from './ielts';
import { isWritingTask } from './ieltsWritingKit';
import { isReadingTrack } from './ieltsReadingKit';
import { isListeningMode, isSection } from './ieltsListeningKit';
import type { IeltsGoal, IeltsListeningSession, IeltsReadingSession, IeltsSpeakingSession, IeltsTargetBand, IeltsWritingSession,
  ReplayInfo,
  AppState, BuilderInfo, ListenSession, ChatFeedback, ChatMessage, ChatSession, DailyQuestion, Entry, FluencyStats, Phrase, Profile,
  PronunciationResult, RecordingItem, RecordingKind, RetryResult, ReviewLog, Settings, ShadowAttemptInput, SoundItem, SuggestedAnswer, Topic, Upgrade, WordSession, SaySession, HuntDay, HuntUse, OverusedSwap, PartnerSession, StoryEntry, DailyPlan, PlanItem, AnswerReview, QuickFireRound, DeepUpgrade,
} from './types';

export const PRESET_TOPICS: Topic[] = TOPIC_CATALOGUE.map((t) => ({ id: t.id, name: t.name, emoji: t.emoji, active: true }));

export const DEFAULT_PROFILE: Profile = { name: '', job: '', city: '', hobbies: '', goals: '', level: 'B1–B2 (intermediate)', facts: '' };

const j = (v: unknown) => v as unknown as Json;
const ts = (ms: number | undefined) => new Date(ms && Number.isFinite(ms) ? ms : Date.now()).toISOString();
const ms = (iso: string) => Date.parse(iso) || Date.now();
const date = (d: string | undefined) => (d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : todayStr());
const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : Number(v) || d);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const phraseKey = (p: string) => cleanPhrase(p).toLowerCase();
type TopicRowIn = { id: string; slug: string; name: string; emoji: string; active: boolean; is_custom: boolean; favorite?: boolean; sort_order: number };
type QuestionRowIn = { id: string; topic_id: string | null; topic_name: string; question: string; starters: string[]; suggested?: Json; seed?: string | null; question_date: string; created_at: string };
type AnswerRowIn = { id: string; question_id: string | null; question: string; topic_name: string; answer: string; upgrade: Json; retry: Json; builder: Json; pronunciation: Json; replay?: Json; answer_date: string; created_at: string };
type PhraseRowIn = { id: string; phrase: string; meaning: string; example: string; source: string; added_date: string; stage: number; due: string; created_at: string; origin?: string; learned_by_voice?: boolean };
type ReviewRowIn = { phrase_id: string; review_date: string; sentence: string; ok: boolean; feedback: string; level?: 'natural' | 'understandable' | 'off' | null; drill?: ReviewLog['drill'] | null };

function check<T extends { error: { message: string } | null }>(r: T, what: string): T {
  if (r.error) throw new Error(`${what}: ${r.error.message}`);
  return r;
}

function chunks<T>(arr: T[], size = 400): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

/** Read every row of a table (PostgREST returns at most 1000 rows per request). */
async function fetchAll<R>(table: string, columns: string, order: string): Promise<R[]> {
  const out: R[] = [];
  const page = 1000;
  for (let from = 0; ; from += page) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const r = await (supabase.from(table as any) as any).select(columns).order(order, { ascending: true }).range(from, from + page - 1);
    if (r.error) throw new Error(`Load ${table}: ${r.error.message}`);
    out.push(...(r.data as R[]));
    if (!r.data || r.data.length < page) break;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Topic slug <-> uuid map (the app uses slugs like 'work' as topic ids)
// ---------------------------------------------------------------------------
const topicIds = new Map<string, string>(); // slug -> uuid
const topicSlugs = new Map<string, string>(); // uuid -> slug
function rememberTopic(slug: string, id: string) {
  topicIds.set(slug, id);
  topicSlugs.set(id, slug);
}

// ---------------------------------------------------------------------------
// Row mappers
// ---------------------------------------------------------------------------
function fluencyFromRow(r: FluencyRow): FluencyStats {
  return {
    words: r.words,
    seconds: num(r.duration_seconds),
    wpm: num(r.wpm),
    fillers: r.filler_count,
    fillerWords: (r.filler_words && typeof r.filler_words === 'object' && !Array.isArray(r.filler_words) ? r.filler_words : {}) as Record<string, number>,
    restarts: r.restarts,
    restartExamples: r.restart_examples || [],
    pauses: r.long_pauses,
    longestPause: num(r.longest_pause_seconds),
    tip: r.tip,
    createdAt: ms(r.created_at),
  };
}

function fluencyRow(userId: string, answerId: string, kind: 'answer' | 'retry', f: FluencyStats, day: string) {
  return {
    user_id: userId,
    answer_id: answerId,
    kind,
    words: Math.max(0, Math.round(num(f.words))),
    duration_seconds: clamp(num(f.seconds), 0, 99999),
    wpm: clamp(num(f.wpm), 0, 99999),
    filler_count: Math.max(0, Math.round(num(f.fillers))),
    filler_words: j(f.fillerWords || {}),
    restarts: Math.max(0, Math.round(num(f.restarts))),
    restart_examples: f.restartExamples || [],
    long_pauses: Math.max(0, Math.round(num(f.pauses))),
    longest_pause_seconds: clamp(num(f.longestPause), 0, 9999),
    tip: f.tip || '',
    recorded_date: date(day),
    created_at: ts(f.createdAt),
  };
}

/** daily_questions.suggested: {versions: [...]} (new) or a single suggestion object (Nov 17 build). */
export function suggestionsFrom(raw: unknown, qid: string): SuggestedAnswer[] {
  if (!raw || typeof raw !== 'object') return [];
  const o = raw as { versions?: unknown; answer?: unknown };
  const list = Array.isArray(o.versions) ? o.versions : o.answer ? [o] : [];
  return (list as SuggestedAnswer[])
    .filter((v) => v && typeof v.answer === 'string' && Array.isArray(v.parts))
    .map((v, i) => ({ ...v, id: v.id || `${qid}-v${i + 1}`, phrases: Array.isArray(v.phrases) ? v.phrases : [], ideas: v.ideas || {} }));
}

type SuggestedRow = { id: string; question_id: string; data: Json; created_at: string };
function suggestedFromRow(r: SuggestedRow): SuggestedAnswer | null {
  const v = r.data as unknown as SuggestedAnswer;
  if (!v || typeof v.answer !== 'string' || !Array.isArray(v.parts)) return null;
  return { ...v, id: r.id, phrases: Array.isArray(v.phrases) ? v.phrases : [], ideas: v.ideas || {}, createdAt: v.createdAt || ms(r.created_at) };
}
function suggestedRow(userId: string, questionId: string, v: SuggestedAnswer) {
  const { id, ...data } = v;
  return { id, user_id: userId, question_id: questionId, data: j(data), created_at: ts(v.createdAt), updated_at: new Date().toISOString() };
}

function questionRow(userId: string, q: DailyQuestion, clientId?: string) {
  return {
    id: q.id,
    user_id: userId,
    ...(clientId ? { client_id: clientId } : {}),
    topic_id: topicIds.get(q.topicId) ?? null,
    topic_name: q.topicName || '',
    question: q.question || '(no question)',
    starters: q.starters || [],
    question_date: date(q.date),
    ...(q.seed ? { seed: q.seed.slice(0, 300) } : {}),
    // Versions live in suggested_answers (one row each, deleted permanently on their own); the old jsonb stays empty.
    suggested: null,
    created_at: ts(q.createdAt),
  };
}

function answerRow(userId: string, e: Entry, questionId: string | null, clientId?: string) {
  const retry = e.retry ? (({ fluency: _f, ...rest }) => rest)(e.retry) : null;
  return {
    id: e.id,
    user_id: userId,
    ...(clientId ? { client_id: clientId } : {}),
    question_id: questionId,
    question: e.question || '',
    topic_name: e.topicName || '',
    answer: e.answer || '',
    upgrade: e.upgrade ? j(e.upgrade) : null,
    retry: retry ? j(retry) : null,
    retry_score: e.retry ? clamp(Math.round(num(e.retry.score)), 0, 100) : null,
    builder: e.builder ? j(e.builder) : null,
    ...(e.replay ? { replay: j(e.replay) } : {}),
    pronunciation: e.pronunciation ? j(e.pronunciation) : null,
    input_mode: e.fluency ? 'voice' : 'text',
    answer_date: date(e.date),
    created_at: ts(e.createdAt),
  };
}

function wordSessionRow(userId: string, w: WordSession) {
  return {
    id: w.id,
    user_id: userId,
    session_date: date(w.date),
    topic: (w.topic || '').slice(0, 80),
    words: j(w.words || []),
    progress: j({ current: w.current || 0, items: w.items || [] }),
    completed_at: w.completedAt ? ts(w.completedAt) : null,
    created_at: ts(w.createdAt),
    updated_at: new Date().toISOString(),
  };
}

type WordSessionRowIn = { id: string; session_date: string; topic: string; words: Json; progress: Json; completed_at: string | null; created_at: string };
function wordSessionFromRow(r: WordSessionRowIn): WordSession {
  const p = (r.progress && typeof r.progress === 'object' && !Array.isArray(r.progress) ? r.progress : {}) as { current?: number; items?: unknown };
  return {
    id: r.id, date: r.session_date, topic: r.topic || '',
    words: (Array.isArray(r.words) ? r.words : []) as unknown as WordSession['words'],
    current: Number(p.current) || 0,
    items: (Array.isArray(p.items) ? p.items : []) as WordSession['items'],
    ...(r.completed_at ? { completedAt: ms(r.completed_at) } : {}),
    createdAt: ms(r.created_at),
  };
}

const qnum = (v: number | null | undefined, lo: number, hi: number) => (v == null || !Number.isFinite(v) ? null : Math.round(clamp(v, lo, hi) * 100) / 100);
function quickfireRow(userId: string, x: QuickFireRound) {
  return {
    id: x.id,
    user_id: userId,
    round_date: date(x.date),
    level: x.level === 'open' ? 'open' : 'easy',
    start_limit: clamp(x.startLimit || 3, 1, 10),
    avg_start: qnum(x.avgStart, 0, 999),
    fillers_per_min: qnum(x.fillersPerMin, 0, 9999),
    longest_pause: qnum(x.longestPause, 0, 999),
    misses: clamp(Math.round(x.misses || 0), 0, 8),
    answers: j(x.answers.slice(0, 12)),
    best_index: x.bestIndex,
    worst_index: x.worstIndex,
    filler_source: x.fillerSource,
    created_at: ts(x.createdAt),
  };
}
type QuickfireRowIn = { id: string; round_date: string; level: string; start_limit: number; avg_start: number | null; fillers_per_min: number | null; longest_pause: number | null; misses: number; answers: Json; best_index: number | null; worst_index: number | null; filler_source: string; created_at: string };
const nOrNull = (v: unknown) => (v == null || !Number.isFinite(Number(v)) ? null : Number(v));
function quickfireFromRow(r: QuickfireRowIn): QuickFireRound {
  return {
    id: r.id, date: r.round_date, level: r.level === 'open' ? 'open' : 'easy', startLimit: Number(r.start_limit) || 3,
    avgStart: nOrNull(r.avg_start), fillersPerMin: nOrNull(r.fillers_per_min), longestPause: nOrNull(r.longest_pause), misses: r.misses || 0,
    answers: (Array.isArray(r.answers) ? r.answers : []) as unknown as QuickFireRound['answers'],
    bestIndex: r.best_index, worstIndex: r.worst_index,
    fillerSource: (['gemini', 'chrome', 'mixed'].includes(r.filler_source) ? r.filler_source : 'chrome') as QuickFireRound['fillerSource'],
    createdAt: ms(r.created_at),
  };
}

const band1 = (v: number | null | undefined) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.round(clamp(v, 0, 9) * 2) / 2 : null);
function ieltsSpeakingRow(userId: string, x: IeltsSpeakingSession) {
  const c = x.eval?.criteria;
  return {
    id: x.id,
    user_id: userId,
    session_date: date(x.date),
    set_id: (x.setId || 'unknown').slice(0, 40),
    mode: (['full', 'part1', 'part2', 'part3'].includes(x.mode) ? x.mode : 'full'),
    target_band: IELTS_TARGETS.includes(x.targetBand) ? x.targetBand : '6.5',
    turns: j(x.turns.slice(0, 16).map((t) => ({ ...t, answer: (t.answer || '').slice(0, 6000) }))),
    prep_notes: (x.prepNotes || '').slice(0, 2000),
    prep_hint: x.prepHint ? j(x.prepHint) : null,
    eval: j(x.eval || {}),
    overall: band1(x.eval?.overall),
    fluency: band1(c?.fluency.band),
    vocabulary: band1(c?.vocabulary.band),
    grammar: band1(c?.grammar.band),
    pronunciation: band1(c?.pronunciation.band),
    part2_audio_path: x.part2AudioPath && x.part2AudioPath.startsWith(`${userId}/`) ? x.part2AudioPath : null,
    created_at: ts(x.createdAt),
  };
}
type IeltsRowIn = { id: string; session_date: string; set_id: string; mode: string; target_band: string; turns: Json; prep_notes: string; prep_hint: Json | null; eval: Json; part2_audio_path: string | null; created_at: string };
function ieltsSpeakingFromRow(r: IeltsRowIn): IeltsSpeakingSession | null {
  const e = r.eval as unknown as IeltsSpeakingSession['eval'];
  if (!e || typeof e !== 'object' || !e.criteria) return null;
  return {
    id: r.id, date: r.session_date, setId: r.set_id, mode: r.mode as IeltsSpeakingSession['mode'], targetBand: r.target_band as IeltsTargetBand,
    turns: (Array.isArray(r.turns) ? r.turns : []) as unknown as IeltsSpeakingSession['turns'], prepNotes: r.prep_notes || '',
    ...(r.prep_hint ? { prepHint: r.prep_hint as unknown as NonNullable<IeltsSpeakingSession['prepHint']> } : {}),
    eval: { ...e, partNotes: Array.isArray(e.partNotes) ? e.partNotes : [], topBlockers: Array.isArray(e.topBlockers) ? e.topBlockers : [], phrases: Array.isArray(e.phrases) ? e.phrases : [] },
    ...(r.part2_audio_path ? { part2AudioPath: r.part2_audio_path } : {}),
    createdAt: ms(r.created_at),
  };
}

function ieltsWritingRow(userId: string, x: IeltsWritingSession) {
  return {
    id: x.id,
    user_id: userId,
    session_date: date(x.date),
    task_type: isWritingTask(x.taskType) ? x.taskType : 'task2',
    prompt_id: (x.promptId || 'unknown').slice(0, 40),
    prompt_title: (x.promptTitle || '').slice(0, 200),
    target_band: IELTS_TARGETS.includes(x.targetBand) ? x.targetBand : '6.5',
    essay_text: (x.essay || '').slice(0, 12000),
    word_count: Math.round(clamp(x.wordCount || 0, 0, 3000)),
    duration_sec: Math.round(clamp(x.durationSec || 0, 0, 36000)),
    timed: !!x.timed,
    overall_band: band1(x.eval?.overall),
    criteria: j(x.eval?.criteria || {}),
    eval: j(x.eval || {}),
    outline: x.outline ? j(x.outline) : null,
    revision_of: x.revisionOf && isUuid(x.revisionOf) ? x.revisionOf : null,
    created_at: ts(x.createdAt),
  };
}
type WritingRowIn = { id: string; session_date: string; task_type: string; prompt_id: string; prompt_title: string; target_band: string; essay_text: string; word_count: number; duration_sec: number; timed: boolean; eval: Json; outline: Json | null; revision_of: string | null; created_at: string };
function ieltsWritingFromRow(r: WritingRowIn): IeltsWritingSession | null {
  const e = r.eval as unknown as IeltsWritingSession['eval'];
  if (!e || typeof e !== 'object' || !e.criteria || !isWritingTask(r.task_type)) return null;
  return {
    id: r.id, date: r.session_date, taskType: r.task_type, promptId: r.prompt_id, promptTitle: r.prompt_title || '', targetBand: r.target_band as IeltsTargetBand,
    essay: r.essay_text || '', wordCount: r.word_count || 0, durationSec: r.duration_sec || 0, timed: !!r.timed,
    ...(r.outline ? { outline: r.outline as unknown as NonNullable<IeltsWritingSession['outline']> } : {}),
    eval: { ...e, inlineFixes: Array.isArray(e.inlineFixes) ? e.inlineFixes : [], phrases: Array.isArray(e.phrases) ? e.phrases : [], upgradedEssay: e.upgradedEssay || '', blocker: e.blocker || '', wordCountNote: e.wordCountNote || '' },
    ...(r.revision_of ? { revisionOf: r.revision_of } : {}),
    createdAt: ms(r.created_at),
  };
}

function ieltsReadingRow(userId: string, x: IeltsReadingSession) {
  const total = Math.round(clamp(x.total || x.answers.length || 1, 1, 100));
  return {
    id: x.id,
    user_id: userId,
    session_date: date(x.date),
    track: isReadingTrack(x.track) ? x.track : 'academic',
    passage_id: (x.passageId || 'unknown').slice(0, 60),
    passage_title: (x.passageTitle || '').slice(0, 200),
    timed: !!x.timed,
    duration_sec: Math.round(clamp(x.durationSec || 0, 0, 36000)),
    correct_count: Math.round(clamp(x.correct || 0, 0, total)),
    total_count: total,
    estimated_band: band1(x.band),
    answers: j(x.answers.slice(0, 60).map((a) => ({ ...a, answer: (a.answer || '').slice(0, 200) }))),
    explains: j(x.explains || {}),
    created_at: ts(x.createdAt),
  };
}
type ReadingRowIn = { id: string; session_date: string; track: string; passage_id: string; passage_title: string; timed: boolean; duration_sec: number; correct_count: number; total_count: number; estimated_band: number | null; answers: Json; explains: Json; created_at: string };
function ieltsReadingFromRow(r: ReadingRowIn): IeltsReadingSession | null {
  if (!isReadingTrack(r.track) || !Array.isArray(r.answers)) return null;
  const ex = r.explains && typeof r.explains === 'object' && !Array.isArray(r.explains) ? (r.explains as unknown as IeltsReadingSession['explains']) : undefined;
  return {
    id: r.id, date: r.session_date, track: r.track, passageId: r.passage_id, passageTitle: r.passage_title || '', timed: !!r.timed, durationSec: r.duration_sec || 0,
    correct: r.correct_count, total: r.total_count, band: Number(r.estimated_band) || 0, answers: r.answers as unknown as IeltsReadingSession['answers'],
    ...(ex && Object.keys(ex).length ? { explains: ex } : {}),
    createdAt: ms(r.created_at),
  };
}

function ieltsListeningRow(userId: string, x: IeltsListeningSession) {
  const total = Math.round(clamp(x.total || x.answers.length || 1, 1, 100));
  return {
    id: x.id,
    user_id: userId,
    session_date: date(x.date),
    section: isSection(x.section) ? x.section : 1,
    set_id: (x.setId || 'unknown').slice(0, 60),
    set_title: (x.setTitle || '').slice(0, 200),
    mode: isListeningMode(x.mode) ? x.mode : 'practice',
    duration_sec: Math.round(clamp(x.durationSec || 0, 0, 36000)),
    correct_count: Math.round(clamp(x.correct || 0, 0, total)),
    total_count: total,
    estimated_band: band1(x.band),
    answers: j(x.answers.slice(0, 60).map((a) => ({ ...a, answer: (a.answer || '').slice(0, 200) }))),
    explains: j(x.explains || {}),
    created_at: ts(x.createdAt),
  };
}
type ListeningRowIn = { id: string; session_date: string; section: number; set_id: string; set_title: string; mode: string; duration_sec: number; correct_count: number; total_count: number; estimated_band: number | null; answers: Json; explains: Json; created_at: string };
function ieltsListeningFromRow(r: ListeningRowIn): IeltsListeningSession | null {
  if (!isSection(r.section) || !isListeningMode(r.mode) || !Array.isArray(r.answers)) return null;
  const ex = r.explains && typeof r.explains === 'object' && !Array.isArray(r.explains) ? (r.explains as unknown as IeltsListeningSession['explains']) : undefined;
  return {
    id: r.id, date: r.session_date, section: r.section, setId: r.set_id, setTitle: r.set_title || '', mode: r.mode, durationSec: r.duration_sec || 0,
    correct: r.correct_count, total: r.total_count, band: Number(r.estimated_band) || 0, answers: r.answers as unknown as IeltsListeningSession['answers'],
    ...(ex && Object.keys(ex).length ? { explains: ex } : {}),
    createdAt: ms(r.created_at),
  };
}

type DeepRowIn = { id: string; answer_id: string; data: Json; created_at: string };
function deepFromRow(r: DeepRowIn): DeepUpgrade | null {
  const d = r.data as unknown as DeepUpgrade;
  if (!d || typeof d.answer !== 'string') return null;
  return { ...d, id: r.id, answerId: r.answer_id, jumps: Array.isArray(d.jumps) ? d.jumps : [], corrections: Array.isArray(d.corrections) ? d.corrections : [], phrases: Array.isArray(d.phrases) ? d.phrases : [], createdAt: d.createdAt || ms(r.created_at) };
}
function deepRow(userId: string, x: DeepUpgrade) {
  const { id, answerId, ...data } = x;
  return { id, user_id: userId, answer_id: answerId, data: j(data), created_at: ts(x.createdAt) };
}

function sayRow(userId: string, x: SaySession) {
  return {
    id: x.id,
    user_id: userId,
    session_date: date(x.date),
    input: (x.input || '').slice(0, 1000) || '…',
    input_lang: x.inputLang === 'en' ? 'en' : 'vi',
    result: j(x.result),
    picked: x.picked == null ? null : clamp(Math.round(x.picked), 0, 2),
    shadowed: !!x.shadowed,
    grade: x.grade ? j(x.grade) : null,
    created_at: ts(x.createdAt),
    updated_at: new Date().toISOString(),
  };
}

type SayRowIn = { id: string; session_date: string; input: string; input_lang: string; result: Json; picked: number | null; shadowed: boolean; grade: Json; created_at: string };
function sayFromRow(r: SayRowIn): SaySession {
  return {
    id: r.id, date: r.session_date, input: r.input, inputLang: r.input_lang === 'en' ? 'en' : 'vi',
    result: r.result as unknown as SaySession['result'],
    ...(r.picked != null ? { picked: r.picked } : {}),
    ...(r.shadowed ? { shadowed: true } : {}),
    ...(r.grade ? { grade: r.grade as unknown as SaySession['grade'] } : {}),
    createdAt: ms(r.created_at),
  };
}

const HUNT_LEVELS = ['natural', 'forced', 'misused', 'absent'];
const HUNT_SOURCES = ['daily', 'retry', 'replay', 'builder', 'say', 'words'];
const huntDayRow = (userId: string, d: HuntDay) => ({ id: d.id, user_id: userId, hunt_date: date(d.date), targets: j(d.targets), created_at: ts(d.createdAt) });
const huntUseRow = (userId: string, u: HuntUse) => ({
  id: u.id, user_id: userId, hunt_date: date(u.date), phrase: u.phrase.slice(0, 200), answer_ref: u.ref.slice(0, 100),
  source: HUNT_SOURCES.includes(u.source) ? u.source : 'daily', level: HUNT_LEVELS.includes(u.level) ? u.level : 'absent',
  evidence: (u.evidence || '').slice(0, 1000), note: (u.note || '').slice(0, 500), better: (u.better || '').slice(0, 1000), question: (u.question || '').slice(0, 1000), created_at: ts(u.createdAt),
});

// Today's plan + answer reviews
const planRow = (userId: string, p: DailyPlan) => ({
  user_id: userId, plan_date: date(p.date), items: j(p.items), light: p.light, question: p.question || null,
  streak: Math.max(0, Math.round(num(p.streak))), question_done: p.questionDone, reviews_done: p.reviewsDone, streak_day: p.streakDay,
  left_text: (p.leftText || '').slice(0, 200), left_mins: Math.max(0, Math.round(num(p.leftMins))), reviews_left: Math.max(0, Math.round(num(p.reviewsLeft))),
  completed_at: p.completedAt ? ts(p.completedAt) : null, created_at: ts(p.createdAt), updated_at: ts(p.updatedAt),
});
type PlanRowIn = { plan_date: string; items: Json; light: boolean; question: string | null; streak: number; question_done: boolean; reviews_done: boolean; streak_day: boolean; left_text: string | null; left_mins: number; reviews_left: number; completed_at: string | null; created_at: string; updated_at: string };
const planFromRow = (r: PlanRowIn): DailyPlan => ({
  date: r.plan_date, items: (Array.isArray(r.items) ? r.items : []) as unknown as PlanItem[], light: r.light, ...(r.question ? { question: r.question } : {}),
  streak: r.streak, questionDone: r.question_done, reviewsDone: r.reviews_done, streakDay: r.streak_day, leftText: r.left_text || '', leftMins: r.left_mins,
  reviewsLeft: r.reviews_left, ...(r.completed_at ? { completedAt: ms(r.completed_at) } : {}), createdAt: ms(r.created_at), updatedAt: ms(r.updated_at),
});
const answerReviewRow = (userId: string, r: AnswerReview) => ({
  user_id: userId, answer_id: r.answerId, due_at: r.dueAt === '9999-12-31' ? r.dueAt : date(r.dueAt), interval_step: Math.max(0, Math.min(4, Math.round(r.step))),
  last_result: r.lastResult, last_reviewed_on: r.lastReviewedOn || null, reviews: r.reviews, created_at: ts(r.createdAt), updated_at: ts(r.updatedAt),
});
type AnswerReviewRowIn = { answer_id: string; due_at: string; interval_step: number; last_result: string; last_reviewed_on: string | null; reviews: number; created_at: string; updated_at: string };
const answerReviewFromRow = (r: AnswerReviewRowIn): AnswerReview => ({
  answerId: r.answer_id, dueAt: r.due_at, step: r.interval_step, lastResult: r.last_result as AnswerReview['lastResult'],
  ...(r.last_reviewed_on ? { lastReviewedOn: r.last_reviewed_on } : {}), reviews: r.reviews, createdAt: ms(r.created_at), updatedAt: ms(r.updated_at),
});

const partnerRow = (userId: string, x: PartnerSession) => ({
  id: x.id, user_id: userId, session_date: date(x.date), kind: x.kind === 'discord' ? 'discord' : 'scene', ref: (x.ref || '').slice(0, 120), title: (x.title || '').slice(0, 200),
  voice_only: !!x.voiceOnly, turns: j(x.turns.slice(-80).map((t) => ({ ...t, text: t.text.slice(0, 2000) }))), feedback: x.feedback ? j(x.feedback) : null,
  created_at: ts(x.createdAt), updated_at: ts(x.updatedAt),
});
type PartnerRowIn = { id: string; session_date: string; kind: string; ref: string; title: string; voice_only: boolean; turns: Json; feedback: Json | null; created_at: string; updated_at: string };
const partnerFromRow = (r: PartnerRowIn): PartnerSession => ({
  id: r.id, date: r.session_date, kind: r.kind === 'discord' ? 'discord' : 'scene', ref: r.ref, title: r.title, voiceOnly: !!r.voice_only,
  turns: (Array.isArray(r.turns) ? r.turns : []) as unknown as PartnerSession['turns'],
  ...(r.feedback && typeof r.feedback === 'object' ? { feedback: r.feedback as unknown as PartnerSession['feedback'] } : {}),
  createdAt: ms(r.created_at), updatedAt: ms(r.updated_at),
});
const storyRow = (userId: string, x: StoryEntry) => ({
  user_id: userId, slot_id: x.slot.slice(0, 60), transcript: x.transcript.slice(0, 6000), polished: x.polished.slice(0, 4000), structure: x.structure.slice(0, 300),
  phrases_to_keep: j(x.phrasesToKeep), beats: j(x.beats), retell: (x.retell || '').slice(0, 6000), retell_check: x.check ? j(x.check) : null,
  retells: Math.max(0, Math.round(x.retells || 0)), created_at: ts(x.createdAt), updated_at: ts(x.updatedAt),
});
type StoryRowIn = { slot_id: string; transcript: string; polished: string; structure: string; phrases_to_keep: Json; beats: Json; retell: string; retell_check: Json | null; retells: number; created_at: string; updated_at: string };
const storyFromRow = (r: StoryRowIn): StoryEntry => ({
  slot: r.slot_id, transcript: r.transcript, polished: r.polished, structure: r.structure,
  phrasesToKeep: (Array.isArray(r.phrases_to_keep) ? r.phrases_to_keep : []) as string[], beats: (Array.isArray(r.beats) ? r.beats : []) as string[],
  retell: r.retell, ...(r.retell_check && typeof r.retell_check === 'object' ? { check: r.retell_check as unknown as StoryEntry['check'] } : {}),
  retells: num(r.retells), createdAt: ms(r.created_at), updatedAt: ms(r.updated_at),
});
const swapRow = (userId: string, w: OverusedSwap) => ({ user_id: userId, word: w.word.slice(0, 60), swaps: j(w.swaps), created_at: ts(w.createdAt) });

function listenRow(userId: string, l: ListenSession) {
  return {
    id: l.id,
    user_id: userId,
    topic: (l.topic || '').slice(0, 120),
    accent: l.accent === 'UK' ? 'UK' : 'US',
    speed: clamp(num(l.speed, 1), 0.5, 2),
    level: l.level || 'Natural',
    drill: j(l.drill),
    answers: l.answers ? j(l.answers) : null,
    question_score: l.questionScore == null ? null : clamp(Math.round(num(l.questionScore)), 0, 3),
    dictation_text: l.dictationText ?? null,
    dictation_accuracy: l.dictationAccuracy == null ? null : clamp(Math.round(num(l.dictationAccuracy)), 0, 100),
    retell: l.retell ? j(l.retell) : null, // includes the retell's fluency stats
    retell_score: l.retell ? clamp(Math.round(num(l.retell.score)), 0, 100) : null,
    pronunciation: l.pronunciation ? j(l.pronunciation) : null,
    session_date: date(l.date),
    created_at: ts(l.createdAt),
  };
}

function soundRow(userId: string, x: SoundItem) {
  return {
    id: x.id,
    user_id: userId,
    word: (x.word || '?').slice(0, 80),
    note: (x.note || '').slice(0, 300),
    ipa: (x.ipa || '').slice(0, 80),
    issue: (x.issue || '').slice(0, 40),
    heard: (x.heard || '').slice(0, 80),
    times_seen: Math.max(0, Math.round(num(x.timesSeen, 1))),
    last_seen: date(x.lastSeen),
    stage: clamp(Math.round(num(x.stage)), 0, 5),
    next_review: /^\d{4}-\d{2}-\d{2}$/.test(x.due) ? x.due : todayStr(),
    created_at: ts(x.createdAt),
  };
}

function phraseRow(userId: string, p: Phrase, clientId?: string) {
  return {
    id: p.id,
    user_id: userId,
    ...(clientId ? { client_id: clientId } : {}),
    phrase: cleanPhrase(p.phrase).slice(0, 200) || p.phrase.slice(0, 200),
    meaning: p.meaning || '',
    example: p.example || '',
    source: p.source || '',
    added_date: date(p.addedDate),
    stage: clamp(Math.round(num(p.stage)), 0, 5),
    due: date(p.due),
    last_reviewed_at: p.reviews?.length ? `${date(p.reviews[p.reviews.length - 1].date)}T12:00:00Z` : null,
    created_at: ts(p.createdAt),
    origin: p.origin || 'answer',
    learned_by_voice: !!p.learnedByVoice,
  };
}

function reviewRows(userId: string, phraseId: string, reviews: ReviewLog[]) {
  return reviews.map((r) => ({ user_id: userId, phrase_id: phraseId, review_date: date(r.date), sentence: r.sentence || '', ok: !!r.ok, feedback: r.feedback || '', level: r.level ?? null, drill: r.drill ?? null }));
}

function chatRow(userId: string, c: ChatSession, clientId?: string) {
  return {
    id: c.id,
    user_id: userId,
    ...(clientId ? { client_id: clientId } : {}),
    topic_name: c.topicName || '',
    question: c.question || '',
    feedback: c.feedback ? j(c.feedback) : null,
    session_date: date(c.date),
    created_at: ts(c.createdAt),
  };
}

function messageRows(userId: string, sessionId: string, msgs: ChatMessage[], from = 0) {
  return msgs.slice(from).map((m, i) => ({
    user_id: userId,
    session_id: sessionId,
    position: from + i,
    role: m.role === 'model' ? 'model' : 'user',
    text: m.text || '',
    nudge: m.nudge ?? null,
  }));
}

function settingsRow(userId: string, s: Settings) {
  return {
    user_id: userId,
    model: s.model || 'gemini-flash-lite-latest',
    dark: !!s.dark,
    voice_uri: s.voiceURI || '',
    rate: clamp(num(s.rate, 1), 0.5, 2),
    onboarded: !!s.onboarded,
    fast_mode: s.fastMode !== false,
    ask_aloud: s.askAloud !== false,
    listening_mode: !!s.listeningMode,
  };
}

function topicRows(userId: string, topics: Topic[]) {
  return topics.map((t, i) => ({
    user_id: userId,
    slug: t.id,
    name: (t.name || 'Topic').slice(0, 80),
    emoji: t.emoji || '💬',
    active: !!t.active,
    is_custom: !!t.custom,
    favorite: !!t.favorite,
    sort_order: i + 1,
  }));
}

// Row types (only the columns we read)
interface FluencyRow {
  answer_id: string | null; kind: string; words: number; duration_seconds: number; wpm: number; filler_count: number;
  filler_words: Json; restarts: number; restart_examples: string[]; long_pauses: number; longest_pause_seconds: number;
  tip: string; created_at: string;
}

// ---------------------------------------------------------------------------
// Load
// ---------------------------------------------------------------------------
export async function loadState(userId: string): Promise<AppState> {
  const [profileR, settingsR] = await Promise.all([
    supabase.from('profiles').select('*').eq('user_id', userId).maybeSingle(),
    supabase.from('user_settings').select('*').eq('user_id', userId).maybeSingle(),
  ]);
  check(profileR, 'Load profile');
  check(settingsR, 'Load settings');

  const [topics, questions, answers, fluency, phrases, reviews, chats, messages, activity, listens, sounds, shadowPron, recordings] = await Promise.all([
    fetchAll<TopicRowIn>('topics', 'id,slug,name,emoji,active,is_custom,favorite,sort_order', 'sort_order')
      .catch(() => fetchAll<TopicRowIn>('topics', 'id,slug,name,emoji,active,is_custom,sort_order', 'sort_order')),
    fetchAll<QuestionRowIn>('daily_questions', 'id,topic_id,topic_name,question,starters,suggested,seed,question_date,created_at', 'created_at')
      .catch(() => fetchAll<QuestionRowIn>('daily_questions', 'id,topic_id,topic_name,question,starters,suggested,question_date,created_at', 'created_at'))
      .catch(() => fetchAll<QuestionRowIn>('daily_questions', 'id,topic_id,topic_name,question,starters,question_date,created_at', 'created_at')),
    fetchAll<AnswerRowIn>('answers', 'id,question_id,question,topic_name,answer,upgrade,retry,builder,pronunciation,replay,answer_date,created_at', 'created_at')
      .catch(() => fetchAll<AnswerRowIn>('answers', 'id,question_id,question,topic_name,answer,upgrade,retry,builder,pronunciation,answer_date,created_at', 'created_at'))
      // Before the pronunciation migration: load without the column.
      .catch(() => fetchAll<{ id: string; question_id: string | null; question: string; topic_name: string; answer: string; upgrade: Json; retry: Json; builder: Json; pronunciation: Json; answer_date: string; created_at: string }>('answers', 'id,question_id,question,topic_name,answer,upgrade,retry,builder,answer_date,created_at', 'created_at')),
    fetchAll<FluencyRow>('fluency_stats', 'answer_id,kind,words,duration_seconds,wpm,filler_count,filler_words,restarts,restart_examples,long_pauses,longest_pause_seconds,tip,created_at', 'created_at'),
    fetchAll<PhraseRowIn>('phrases', 'id,phrase,meaning,example,source,added_date,stage,due,created_at,origin,learned_by_voice', 'created_at')
      .catch(() => fetchAll<PhraseRowIn>('phrases', 'id,phrase,meaning,example,source,added_date,stage,due,created_at', 'created_at')),
    fetchAll<ReviewRowIn>('phrase_reviews', 'phrase_id,review_date,sentence,ok,feedback,level,drill,created_at', 'created_at')
      .catch(() => fetchAll<ReviewRowIn>('phrase_reviews', 'phrase_id,review_date,sentence,ok,feedback,created_at', 'created_at')),
    fetchAll<{ id: string; topic_name: string; question: string; feedback: Json; session_date: string; created_at: string }>('chat_sessions', 'id,topic_name,question,feedback,session_date,created_at', 'created_at'),
    fetchAll<{ session_id: string; position: number; role: string; text: string; nudge: string | null }>('chat_messages', 'session_id,position,role,text,nudge', 'position'),
    fetchAll<{ activity_date: string; seconds_spoken: number; practice_count: number }>('daily_activity', 'activity_date,seconds_spoken,practice_count', 'activity_date'),
    fetchAll<{ id: string; topic: string; accent: string; speed: number; level: string; drill: Json; answers: Json; question_score: number | null; dictation_text: string | null; dictation_accuracy: number | null; retell: Json; pronunciation?: Json; session_date: string; created_at: string }>(
      'listening_sessions', 'id,topic,accent,speed,level,drill,answers,question_score,dictation_text,dictation_accuracy,retell,pronunciation,session_date,created_at', 'created_at',
    ).catch(() => []), // the table may not exist yet on an old database; Listen still works for new sessions
    fetchAll<{ id: string; word: string; note: string; ipa: string; issue: string; heard: string; times_seen: number; last_seen: string; stage: number; next_review: string; created_at: string }>(
      'pronunciation_items', 'id,word,note,ipa,issue,heard,times_seen,last_seen,stage,next_review,created_at', 'created_at',
    ).catch(() => []),
    fetchAll<{ id: string; created_at: string; pron_score: unknown }>('shadowing_attempts', 'id,created_at,pron_score:pronunciation->score', 'created_at').catch(() => []),
    fetchAll<RecordingRow>('recordings', RECORDING_COLS, 'created_at').catch(() => []),
  ]);
  const wordRows = await fetchAll<WordSessionRowIn>('word_sessions', 'id,session_date,topic,words,progress,completed_at,created_at', 'created_at').catch(() => []);
  const deepRows = await fetchAll<DeepRowIn>('answer_upgrades', 'id,answer_id,data,created_at', 'created_at').catch(() => []);
  const ieltsRows = await fetchAll<IeltsRowIn>('ielts_speaking_sessions', 'id,session_date,set_id,mode,target_band,turns,prep_notes,prep_hint,eval,part2_audio_path,created_at', 'created_at').catch(() => []);
  const writingRows = await fetchAll<WritingRowIn>('ielts_writing_sessions', 'id,session_date,task_type,prompt_id,prompt_title,target_band,essay_text,word_count,duration_sec,timed,eval,outline,revision_of,created_at', 'created_at').catch(() => []);
  const readingRows = await fetchAll<ReadingRowIn>('ielts_reading_sessions', 'id,session_date,track,passage_id,passage_title,timed,duration_sec,correct_count,total_count,estimated_band,answers,explains,created_at', 'created_at').catch(() => []);
  const listeningRows = await fetchAll<ListeningRowIn>('ielts_listening_sessions', 'id,session_date,section,set_id,set_title,mode,duration_sec,correct_count,total_count,estimated_band,answers,explains,created_at', 'created_at').catch(() => []);
  // "Delete this whole day" hides a question (column added Dec 7; older databases simply have none).
  const hiddenQ = new Set(((await supabase.from('daily_questions').select('id').eq('hidden', true).then((r) => r.data, () => null)) || []).map((r) => r.id));
  const goalRow = await supabase.from('ielts_goals').select('target_band,track,updated_at').maybeSingle().then((r) => r.data, () => null);
  const quickfireRows = await fetchAll<QuickfireRowIn>('quickfire_rounds', 'id,round_date,level,start_limit,avg_start,fillers_per_min,longest_pause,misses,answers,best_index,worst_index,filler_source,created_at', 'created_at').catch(() => []);
  const sayRows = await fetchAll<SayRowIn>('say_sessions', 'id,session_date,input,input_lang,result,picked,shadowed,grade,created_at', 'created_at').catch(() => []);
  const huntDays = await fetchAll<{ id: string; hunt_date: string; targets: Json; created_at: string }>('word_hunt_days', 'id,hunt_date,targets,created_at', 'created_at').catch(() => []);
  const huntUses = await fetchAll<{ id: string; hunt_date: string; phrase: string; answer_ref: string; source: string; level: string; evidence: string; note: string; better: string; question: string; created_at: string }>(
    'word_hunt_uses', 'id,hunt_date,phrase,answer_ref,source,level,evidence,note,better,question,created_at', 'created_at').catch(() => []);
  const planRows = await fetchAll<PlanRowIn>('daily_plans', 'plan_date,items,light,question,streak,question_done,reviews_done,streak_day,left_text,left_mins,reviews_left,completed_at,created_at,updated_at', 'plan_date').catch(() => []);
  const answerReviewRows = await fetchAll<AnswerReviewRowIn>('answer_reviews', 'answer_id,due_at,interval_step,last_result,last_reviewed_on,reviews,created_at,updated_at', 'created_at').catch(() => []);
  const partnerRows = await fetchAll<PartnerRowIn>('partner_sessions', 'id,session_date,kind,ref,title,voice_only,turns,feedback,created_at,updated_at', 'created_at').catch(() => []);
  const storyRows = await fetchAll<StoryRowIn>('story_bank', 'slot_id,transcript,polished,structure,phrases_to_keep,beats,retell,retell_check,retells,created_at,updated_at', 'created_at').catch(() => []);
  const huntSwaps = await fetchAll<{ word: string; swaps: Json; created_at: string }>('overused_swaps', 'word,swaps,created_at', 'created_at').catch(() => []);
  const versionRows = await fetchAll<SuggestedRow>('suggested_answers', 'id,question_id,data,created_at', 'created_at').catch(() => null);
  const versionsByQ = new Map<string, SuggestedAnswer[]>();
  for (const r of versionRows || []) {
    const v = suggestedFromRow(r);
    if (v) versionsByQ.set(r.question_id, [...(versionsByQ.get(r.question_id) || []), v]);
  }
  // Table rows win; the old jsonb is only read if the table can't be read (old database).
  const versionsOf = (q: QuestionRowIn) => (versionRows ? versionsByQ.get(q.id) || [] : suggestionsFrom(q.suggested, q.id));

  topicIds.clear();
  topicSlugs.clear();
  topics.forEach((t) => rememberTopic(t.slug, t.id));
  // Bring saved topics up to the current catalogue (new topics added, old preset names renamed; on/off + favourite kept).
  const savedTopics: Topic[] = topics.map((t) => ({ id: t.slug, name: t.name, emoji: t.emoji, active: t.active, ...(t.is_custom ? { custom: true } : {}), ...(t.favorite ? { favorite: true } : {}) }));
  const mergedTopics = mergeCatalogue(savedTopics);
  const sig = (l: Topic[]) => l.map((t) => `${t.id}|${t.name}|${t.emoji}|${t.active}|${!!t.custom}|${!!t.favorite}`).join('\n');
  if (sig(savedTopics) !== sig(mergedTopics)) {
    try {
      const r = await supabase.from('topics').upsert(topicRows(userId, mergedTopics), { onConflict: 'user_id,slug' }).select('id,slug');
      r.data?.forEach((t) => rememberTopic(t.slug, t.id));
    } catch { /* the next normal save retries */ }
  }

  const p = profileR.data;
  const s = settingsR.data;
  const flu = new Map<string, FluencyStats>();
  fluency.forEach((f) => f.answer_id && (f.kind === 'answer' || f.kind === 'retry') && flu.set(`${f.answer_id}:${f.kind}`, fluencyFromRow(f)));
  const revBy = new Map<string, ReviewLog[]>();
  reviews.forEach((r) => revBy.set(r.phrase_id, [...(revBy.get(r.phrase_id) || []), { date: r.review_date, sentence: r.sentence, ok: r.ok, feedback: r.feedback, ...(r.level ? { level: r.level } : {}), ...(r.drill ? { drill: r.drill } : {}) }]));
  const msgBy = new Map<string, ChatMessage[]>();
  messages.forEach((m) => {
    const list = msgBy.get(m.session_id) || [];
    list.push({ role: m.role === 'model' ? 'model' : 'user', text: m.text, ...(m.nudge ? { nudge: m.nudge } : {}) });
    msgBy.set(m.session_id, list);
  });

  const speakingLog: Record<string, number> = {};
  const activityLog: Record<string, number> = {};
  activity.forEach((a) => {
    if (num(a.seconds_spoken)) speakingLog[a.activity_date] = num(a.seconds_spoken);
    if (a.practice_count) activityLog[a.activity_date] = a.practice_count;
  });

  return {
    version: 1,
    profile: p ? { name: p.name, job: p.job, city: p.city, hobbies: p.hobbies, goals: p.goals, level: p.level, facts: p.facts } : { ...DEFAULT_PROFILE },
    topics: mergedTopics,
    settings: {
      model: s?.model || 'gemini-flash-lite-latest',
      dark: !!s?.dark,
      voiceURI: s?.voice_uri || '',
      rate: num(s?.rate, 1),
      onboarded: !!s?.onboarded,
      fastMode: s?.fast_mode !== false,
      askAloud: (s as { ask_aloud?: boolean } | null)?.ask_aloud !== false,
      listeningMode: !!(s as { listening_mode?: boolean } | null)?.listening_mode,
      demo: getDemoMode(),
    },
    questions: questions.map((q) => ({
      id: q.id, date: q.question_date, topicId: (q.topic_id && topicSlugs.get(q.topic_id)) || '', topicName: q.topic_name,
      question: q.question, starters: q.starters || [], ...(q.seed ? { seed: q.seed } : {}), ...(versionsOf(q).length ? { suggestions: versionsOf(q) } : {}), ...(hiddenQ.has(q.id) ? { hidden: true } : {}), createdAt: ms(q.created_at),
    })),
    entries: answers.map((a) => {
      const retryFlu = flu.get(`${a.id}:retry`);
      const retry = a.retry ? ({ ...(a.retry as unknown as RetryResult), ...(retryFlu ? { fluency: retryFlu } : {}) }) : undefined;
      const fl = flu.get(`${a.id}:answer`);
      return {
        id: a.id, date: a.answer_date, questionId: a.question_id || '', question: a.question, topicName: a.topic_name, answer: a.answer,
        ...(a.upgrade ? { upgrade: a.upgrade as unknown as Upgrade } : {}),
        ...(retry ? { retry } : {}),
        ...(fl ? { fluency: fl } : {}),
        ...(a.builder ? { builder: a.builder as unknown as BuilderInfo } : {}),
        ...((a as { replay?: Json }).replay ? { replay: (a as { replay?: Json }).replay as unknown as ReplayInfo } : {}),
        ...(a.pronunciation ? { pronunciation: a.pronunciation as unknown as PronunciationResult } : {}),
        createdAt: ms(a.created_at),
      } as Entry;
    }),
    // The UI shows the newest phrases first.
    phrases: phrases.reverse().map((x) => ({
      id: x.id, phrase: x.phrase, meaning: x.meaning, example: x.example, source: x.source, createdAt: ms(x.created_at),
      addedDate: x.added_date, stage: x.stage, due: x.due, reviews: revBy.get(x.id) || [],
      origin: (x.origin as Phrase['origin']) || 'answer', learnedByVoice: !!x.learned_by_voice,
    })),
    chats: chats.map((c) => ({
      id: c.id, date: c.session_date, topicName: c.topic_name, question: c.question, messages: msgBy.get(c.id) || [],
      ...(c.feedback ? { feedback: c.feedback as unknown as ChatFeedback } : {}), createdAt: ms(c.created_at),
    })),
    listens: listens.map((l) => ({
      id: l.id, date: l.session_date, topic: l.topic, accent: l.accent === 'UK' ? 'UK' : 'US', speed: num(l.speed, 1),
      level: (['Simple', 'Natural', 'Fluent'].includes(l.level) ? l.level : 'Natural') as ListenSession['level'],
      drill: l.drill as unknown as ListenSession['drill'],
      ...(Array.isArray(l.answers) ? { answers: l.answers as number[] } : {}),
      ...(l.question_score != null ? { questionScore: l.question_score } : {}),
      ...(l.dictation_text != null ? { dictationText: l.dictation_text } : {}),
      ...(l.dictation_accuracy != null ? { dictationAccuracy: l.dictation_accuracy } : {}),
      ...(l.retell ? { retell: l.retell as unknown as ListenSession['retell'] } : {}),
      ...(l.pronunciation ? { pronunciation: l.pronunciation as unknown as PronunciationResult } : {}),
      createdAt: ms(l.created_at),
    })),
    wordSessions: wordRows.map(wordSessionFromRow),
    saySessions: sayRows.map(sayFromRow),
    partner: { sessions: partnerRows.map(partnerFromRow), stories: storyRows.map(storyFromRow) },
    plans: planRows.map(planFromRow),
    answerReviews: answerReviewRows.map(answerReviewFromRow),
    quickfire: quickfireRows.map(quickfireFromRow),
    ieltsSpeaking: ieltsRows.map(ieltsSpeakingFromRow).filter((x): x is IeltsSpeakingSession => !!x),
    ieltsWriting: writingRows.map(ieltsWritingFromRow).filter((x): x is IeltsWritingSession => !!x),
    ieltsReading: readingRows.map(ieltsReadingFromRow).filter((x): x is IeltsReadingSession => !!x),
    ieltsListening: listeningRows.map(ieltsListeningFromRow).filter((x): x is IeltsListeningSession => !!x),
    ...(goalRow ? { ieltsGoal: { targetBand: (IELTS_TARGETS.includes(goalRow.target_band as IeltsTargetBand) ? goalRow.target_band : '6.5') as IeltsTargetBand, track: (goalRow.track === 'General Training' ? 'General Training' : 'Academic') as IeltsGoal['track'], updatedAt: ms(goalRow.updated_at) } } : {}),
    deepUpgrades: deepRows.map(deepFromRow).filter((x): x is DeepUpgrade => !!x),
    hunt: {
      days: huntDays.map((d) => ({ id: d.id, date: d.hunt_date, targets: (Array.isArray(d.targets) ? d.targets : []) as unknown as HuntDay['targets'], createdAt: ms(d.created_at) })),
      uses: huntUses.map((u) => ({ id: u.id, date: u.hunt_date, phrase: u.phrase, ref: u.answer_ref, source: u.source as HuntUse['source'], level: u.level as HuntUse['level'], evidence: u.evidence, note: u.note, better: u.better, question: u.question, createdAt: ms(u.created_at) })),
      swaps: huntSwaps.map((w) => ({ word: w.word, swaps: (Array.isArray(w.swaps) ? w.swaps : []) as unknown as OverusedSwap['swaps'], createdAt: ms(w.created_at) })),
    },
    // "Sounds to fix", newest first like phrases.
    sounds: sounds.reverse().map((x) => ({
      id: x.id, word: x.word, note: x.note, ipa: x.ipa, issue: x.issue, heard: x.heard, timesSeen: x.times_seen,
      lastSeen: x.last_seen, stage: x.stage, due: x.next_review, createdAt: ms(x.created_at),
    })),
    recordings: recordings.map(recordingFromRow),
    shadowPron: shadowPron
      .filter((x) => x.pron_score != null && Number.isFinite(Number(x.pron_score)))
      .map((x) => ({ id: x.id, score: Number(x.pron_score), createdAt: ms(x.created_at) })),
    speakingLog,
    activityLog,
  };
}

// ---------------------------------------------------------------------------
// Diff + save
// ---------------------------------------------------------------------------
function byId<T extends { id: string }>(list: T[]) {
  return new Map(list.map((x) => [x.id, x]));
}

/** Write the difference between two states to the database. */
export async function syncChanges(userId: string, prev: AppState, next: AppState): Promise<void> {
  if (prev === next) return;

  if (prev.profile !== next.profile) {
    check(await supabase.from('profiles').upsert({ user_id: userId, ...next.profile }), 'Save profile');
  }
  const { demo: _a, ...ps } = prev.settings;
  const { demo: _b, ...ns } = next.settings;
  if (JSON.stringify(ps) !== JSON.stringify(ns)) {
    check(await supabase.from('user_settings').upsert(settingsRow(userId, next.settings)), 'Save settings');
  }

  // Topics (small list: upsert all when anything changes)
  if (prev.topics !== next.topics) {
    const r = check(await supabase.from('topics').upsert(topicRows(userId, next.topics), { onConflict: 'user_id,slug' }).select('id,slug'), 'Save topics');
    r.data?.forEach((t) => rememberTopic(t.slug, t.id));
    const keep = new Set(next.topics.map((t) => t.id));
    const gone = prev.topics.filter((t) => !keep.has(t.id)).map((t) => t.id);
    if (gone.length) {
      check(await supabase.from('topics').delete().eq('user_id', userId).in('slug', gone), 'Delete topics');
      gone.forEach((slug) => topicIds.delete(slug));
    }
  }

  // Questions
  if (prev.questions !== next.questions) {
    const old = byId(prev.questions);
    const changed = next.questions.filter((q) => old.get(q.id) !== q);
    for (const c of chunks(changed)) check(await supabase.from('daily_questions').upsert(c.map((q) => questionRow(userId, q))), 'Save questions');
    const ids = new Set(next.questions.map((q) => q.id));
    const gone = prev.questions.filter((q) => !ids.has(q.id)).map((q) => q.id);
    for (const c of chunks(gone)) check(await supabase.from('daily_questions').delete().in('id', c), 'Delete questions');
    // Suggested-answer versions (after the questions, for the foreign key). A removed version is deleted for good.
    const oldV = new Map(prev.questions.flatMap((q) => (q.suggestions || []).map((v) => [v.id, v] as const)));
    const newV = next.questions.flatMap((q) => (q.suggestions || []).map((v) => ({ q: q.id, v })));
    const changedV = newV.filter(({ v }) => oldV.get(v.id) !== v && isUuid(v.id));
    for (const c of chunks(changedV)) check(await supabase.from('suggested_answers').upsert(c.map(({ q, v }) => suggestedRow(userId, q, v))), 'Save suggested answers');
    const keepV = new Set(newV.map(({ v }) => v.id));
    const goneV = [...oldV.keys()].filter((id) => !keepV.has(id) && isUuid(id));
    for (const c of chunks(goneV)) check(await supabase.from('suggested_answers').delete().in('id', c), 'Delete suggested answers');
  }

  // Answers (+ their fluency stats)
  if (prev.entries !== next.entries) {
    const old = byId(prev.entries);
    const qids = new Set(next.questions.map((q) => q.id));
    const changed = next.entries.filter((e) => old.get(e.id) !== e);
    for (const c of chunks(changed)) {
      check(await supabase.from('answers').upsert(c.map((e) => answerRow(userId, e, qids.has(e.questionId) ? e.questionId : null))), 'Save answers');
    }
    for (const e of changed) {
      const o = old.get(e.id);
      for (const [kind, f, of] of [['answer', e.fluency, o?.fluency], ['retry', e.retry?.fluency, o?.retry?.fluency]] as const) {
        if (f === of) continue;
        if (f) check(await supabase.from('fluency_stats').upsert(fluencyRow(userId, e.id, kind, f, e.date), { onConflict: 'answer_id,kind' }), 'Save fluency');
        else if (of) check(await supabase.from('fluency_stats').delete().eq('answer_id', e.id).eq('kind', kind), 'Delete fluency');
      }
    }
    const ids = new Set(next.entries.map((e) => e.id));
    const gone = prev.entries.filter((e) => !ids.has(e.id)).map((e) => e.id);
    for (const c of chunks(gone)) check(await supabase.from('answers').delete().in('id', c), 'Delete answers');
  }

  // Deep (IELTS) upgrades: after answers, since each row points at its answer.
  if ((prev.deepUpgrades || []) !== (next.deepUpgrades || [])) {
    const old = byId(prev.deepUpgrades || []);
    const answerIds = new Set(next.entries.map((e) => e.id));
    const changed = (next.deepUpgrades || []).filter((x) => old.get(x.id) !== x && isUuid(x.id) && isUuid(x.answerId) && answerIds.has(x.answerId));
    for (const c of chunks(changed)) check(await supabase.from('answer_upgrades').upsert(c.map((x) => deepRow(userId, x))), 'Save answer upgrades');
    const ids = new Set((next.deepUpgrades || []).map((x) => x.id));
    const gone = (prev.deepUpgrades || []).filter((x) => !ids.has(x.id)).map((x) => x.id);
    for (const c of chunks(gone)) check(await supabase.from('answer_upgrades').delete().in('id', c), 'Delete answer upgrades');
  }

  // Phrases (+ new review logs)
  if (prev.phrases !== next.phrases) {
    const old = byId(prev.phrases);
    const ids = new Set(next.phrases.map((p) => p.id));
    const gone = prev.phrases.filter((p) => !ids.has(p.id)).map((p) => p.id);
    // Delete first so a removed-then-re-added phrase doesn't hit the unique (user, lower(phrase)) index.
    for (const c of chunks(gone)) check(await supabase.from('phrases').delete().in('id', c), 'Delete phrases');
    const changed = next.phrases.filter((p) => old.get(p.id) !== p);
    for (const c of chunks(changed)) check(await supabase.from('phrases').upsert(c.map((p) => phraseRow(userId, p))), 'Save phrases');
    const newReviews = changed.flatMap((p) => reviewRows(userId, p.id, p.reviews.slice(old.get(p.id)?.reviews.length ?? 0)));
    for (const c of chunks(newReviews)) check(await supabase.from('phrase_reviews').insert(c), 'Save reviews');
  }

  // Chats (+ messages)
  if (prev.chats !== next.chats) {
    const old = byId(prev.chats);
    const changed = next.chats.filter((c) => old.get(c.id) !== c);
    for (const c of chunks(changed)) check(await supabase.from('chat_sessions').upsert(c.map((x) => chatRow(userId, x))), 'Save chats');
    for (const c of changed) {
      const om = old.get(c.id)?.messages || [];
      const first = c.messages.findIndex((m, i) => om[i] !== m);
      if (first >= 0) check(await supabase.from('chat_messages').upsert(messageRows(userId, c.id, c.messages, first), { onConflict: 'session_id,position' }), 'Save messages');
      if (c.messages.length < om.length) check(await supabase.from('chat_messages').delete().eq('session_id', c.id).gte('position', c.messages.length), 'Trim messages');
    }
    const ids = new Set(next.chats.map((c) => c.id));
    const gone = prev.chats.filter((c) => !ids.has(c.id)).map((c) => c.id);
    for (const c of chunks(gone)) check(await supabase.from('chat_sessions').delete().in('id', c), 'Delete chats');
  }

  // Words sessions (one per day)
  if ((prev.wordSessions || []) !== (next.wordSessions || [])) {
    const old = byId(prev.wordSessions || []);
    const changed = (next.wordSessions || []).filter((w) => old.get(w.id) !== w && isUuid(w.id));
    for (const c of chunks(changed)) check(await supabase.from('word_sessions').upsert(c.map((w) => wordSessionRow(userId, w)), { onConflict: 'user_id,session_date' }), 'Save words session');
  }

  // Word tracker (days: one per date; uses: one per answer+phrase; swaps: one per word)
  {
    const pn = prev.hunt || { days: [], uses: [], swaps: [] };
    const nn = next.hunt || { days: [], uses: [], swaps: [] };
    if (pn.days !== nn.days) {
      const old = byId(pn.days);
      const changed = nn.days.filter((d) => old.get(d.id) !== d && isUuid(d.id));
      for (const c of chunks(changed)) check(await supabase.from('word_hunt_days').upsert(c.map((d) => huntDayRow(userId, d)), { onConflict: 'user_id,hunt_date' }), 'Save word-hunt day');
    }
    if (pn.uses !== nn.uses) {
      const old = byId(pn.uses);
      const changed = nn.uses.filter((u) => old.get(u.id) !== u && isUuid(u.id));
      for (const c of chunks(changed)) check(await supabase.from('word_hunt_uses').upsert(c.map((u) => huntUseRow(userId, u)), { onConflict: 'user_id,answer_ref,phrase' }), 'Save word-hunt uses');
    }
    if (pn.swaps !== nn.swaps) {
      const old = new Map(pn.swaps.map((w) => [w.word, w]));
      const changed = nn.swaps.filter((w) => old.get(w.word) !== w);
      for (const c of chunks(changed)) check(await supabase.from('overused_swaps').upsert(c.map((w) => swapRow(userId, w)), { onConflict: 'user_id,word' }), 'Save swaps');
    }
  }

  // Today's plan (one row per local day) and answer reviews (one row per reviewed answer)
  if ((prev.plans || []) !== (next.plans || [])) {
    const old = new Map((prev.plans || []).map((x) => [x.date, x]));
    const changed = (next.plans || []).filter((x) => old.get(x.date) !== x);
    for (const c of chunks(changed)) check(await supabase.from('daily_plans').upsert(c.map((x) => planRow(userId, x)), { onConflict: 'user_id,plan_date' }), "Save today's plan");
  }
  if ((prev.answerReviews || []) !== (next.answerReviews || [])) {
    const old = new Map((prev.answerReviews || []).map((x) => [x.answerId, x]));
    const answerIds = new Set(next.entries.map((e) => e.id));
    const changed = (next.answerReviews || []).filter((x) => old.get(x.answerId) !== x && isUuid(x.answerId) && answerIds.has(x.answerId));
    for (const c of chunks(changed)) check(await supabase.from('answer_reviews').upsert(c.map((x) => answerReviewRow(userId, x)), { onConflict: 'user_id,answer_id' }), 'Save answer review');
  }

  // Voice partner: role-play / Discord sessions (history can be deleted) and the Story bank (one row per slot)
  {
    const pn = prev.partner || { sessions: [], stories: [] };
    const nn = next.partner || { sessions: [], stories: [] };
    if (pn.sessions !== nn.sessions) {
      const old = byId(pn.sessions);
      const changed = nn.sessions.filter((x) => old.get(x.id) !== x && isUuid(x.id));
      for (const c of chunks(changed)) check(await supabase.from('partner_sessions').upsert(c.map((x) => partnerRow(userId, x))), 'Save conversation');
      const ids = new Set(nn.sessions.map((x) => x.id));
      const gone = pn.sessions.filter((x) => !ids.has(x.id)).map((x) => x.id);
      for (const c of chunks(gone)) check(await supabase.from('partner_sessions').delete().in('id', c), 'Delete conversation');
    }
    if (pn.stories !== nn.stories) {
      const old = new Map(pn.stories.map((x) => [x.slot, x]));
      const changed = nn.stories.filter((x) => old.get(x.slot) !== x);
      for (const c of chunks(changed)) check(await supabase.from('story_bank').upsert(c.map((x) => storyRow(userId, x)), { onConflict: 'user_id,slot_id' }), 'Save story');
      const slots = new Set(nn.stories.map((x) => x.slot));
      const gone = pn.stories.filter((x) => !slots.has(x.slot)).map((x) => x.slot);
      for (const c of chunks(gone)) check(await supabase.from('story_bank').delete().in('slot_id', c), 'Delete story');
    }
  }

  if (next.ieltsGoal && prev.ieltsGoal !== next.ieltsGoal) {
    check(await supabase.from('ielts_goals').upsert({ user_id: userId, target_band: next.ieltsGoal.targetBand, track: next.ieltsGoal.track, updated_at: new Date().toISOString() }), 'Save IELTS goal');
  }
  if ((prev.ieltsListening || []) !== (next.ieltsListening || [])) {
    const old = byId(prev.ieltsListening || []);
    const changed = (next.ieltsListening || []).filter((x) => old.get(x.id) !== x && isUuid(x.id));
    for (const c of chunks(changed)) check(await supabase.from('ielts_listening_sessions').upsert(c.map((x) => ieltsListeningRow(userId, x))), 'Save IELTS listening session');
    const ids = new Set((next.ieltsListening || []).map((x) => x.id));
    const gone = (prev.ieltsListening || []).filter((x) => !ids.has(x.id)).map((x) => x.id);
    for (const c of chunks(gone)) check(await supabase.from('ielts_listening_sessions').delete().in('id', c), 'Delete IELTS listening session');
  }
  if ((prev.ieltsReading || []) !== (next.ieltsReading || [])) {
    const old = byId(prev.ieltsReading || []);
    const changed = (next.ieltsReading || []).filter((x) => old.get(x.id) !== x && isUuid(x.id));
    for (const c of chunks(changed)) check(await supabase.from('ielts_reading_sessions').upsert(c.map((x) => ieltsReadingRow(userId, x))), 'Save IELTS reading session');
    const ids = new Set((next.ieltsReading || []).map((x) => x.id));
    const gone = (prev.ieltsReading || []).filter((x) => !ids.has(x.id)).map((x) => x.id);
    for (const c of chunks(gone)) check(await supabase.from('ielts_reading_sessions').delete().in('id', c), 'Delete IELTS reading session');
  }
  if ((prev.ieltsWriting || []) !== (next.ieltsWriting || [])) {
    const old = byId(prev.ieltsWriting || []);
    const changed = (next.ieltsWriting || []).filter((x) => old.get(x.id) !== x && isUuid(x.id));
    for (const c of chunks(changed)) check(await supabase.from('ielts_writing_sessions').upsert(c.map((x) => ieltsWritingRow(userId, x))), 'Save IELTS writing session');
    const ids = new Set((next.ieltsWriting || []).map((x) => x.id));
    const gone = (prev.ieltsWriting || []).filter((x) => !ids.has(x.id)).map((x) => x.id);
    for (const c of chunks(gone)) check(await supabase.from('ielts_writing_sessions').delete().in('id', c), 'Delete IELTS writing session');
  }
  if ((prev.ieltsSpeaking || []) !== (next.ieltsSpeaking || [])) {
    const old = byId(prev.ieltsSpeaking || []);
    const changed = (next.ieltsSpeaking || []).filter((x) => old.get(x.id) !== x && isUuid(x.id));
    for (const c of chunks(changed)) check(await supabase.from('ielts_speaking_sessions').upsert(c.map((x) => ieltsSpeakingRow(userId, x))), 'Save IELTS speaking session');
    const ids = new Set((next.ieltsSpeaking || []).map((x) => x.id));
    const gone = (prev.ieltsSpeaking || []).filter((x) => !ids.has(x.id)).map((x) => x.id);
    for (const c of chunks(gone)) check(await supabase.from('ielts_speaking_sessions').delete().in('id', c), 'Delete IELTS speaking session');
  }
  // "Say it better" sessions (history can be deleted)
  if ((prev.quickfire || []) !== (next.quickfire || [])) {
    const old = byId(prev.quickfire || []);
    const changed = (next.quickfire || []).filter((x) => old.get(x.id) !== x && isUuid(x.id));
    for (const c of chunks(changed)) check(await supabase.from('quickfire_rounds').upsert(c.map((x) => quickfireRow(userId, x))), 'Save speed round');
    const ids = new Set((next.quickfire || []).map((x) => x.id));
    const gone = (prev.quickfire || []).filter((x) => !ids.has(x.id)).map((x) => x.id);
    for (const c of chunks(gone)) check(await supabase.from('quickfire_rounds').delete().in('id', c), 'Delete speed round');
  }
  if ((prev.saySessions || []) !== (next.saySessions || [])) {
    const old = byId(prev.saySessions || []);
    const changed = (next.saySessions || []).filter((x) => old.get(x.id) !== x && isUuid(x.id));
    for (const c of chunks(changed)) check(await supabase.from('say_sessions').upsert(c.map((x) => sayRow(userId, x))), 'Save say-it-better session');
    const ids = new Set((next.saySessions || []).map((x) => x.id));
    const gone = (prev.saySessions || []).filter((x) => !ids.has(x.id)).map((x) => x.id);
    for (const c of chunks(gone)) check(await supabase.from('say_sessions').delete().in('id', c), 'Delete say-it-better session');
  }

  // Listening sessions
  if (prev.listens !== next.listens) {
    const old = byId(prev.listens);
    const changed = next.listens.filter((l) => old.get(l.id) !== l);
    for (const c of chunks(changed)) check(await supabase.from('listening_sessions').upsert(c.map((l) => listenRow(userId, l))), 'Save listening');
    const ids = new Set(next.listens.map((l) => l.id));
    const gone = prev.listens.filter((l) => !ids.has(l.id)).map((l) => l.id);
    for (const c of chunks(gone)) check(await supabase.from('listening_sessions').delete().in('id', c), 'Delete listening');
  }

  // Sounds to fix
  if (prev.sounds !== next.sounds) {
    const old = byId(prev.sounds);
    const ids = new Set(next.sounds.map((x) => x.id));
    const gone = prev.sounds.filter((x) => !ids.has(x.id)).map((x) => x.id);
    for (const c of chunks(gone)) check(await supabase.from('pronunciation_items').delete().in('id', c), 'Delete sounds');
    const changed = next.sounds.filter((x) => old.get(x.id) !== x);
    for (const c of chunks(changed)) check(await supabase.from('pronunciation_items').upsert(c.map((x) => soundRow(userId, x))), 'Save sounds');
  }

  // Daily activity (streaks, minutes spoken)
  if (prev.speakingLog !== next.speakingLog || prev.activityLog !== next.activityLog) {
    const days = new Set([...Object.keys(next.speakingLog), ...Object.keys(next.activityLog)]);
    const rows = [...days]
      .filter((d) => prev.speakingLog[d] !== next.speakingLog[d] || prev.activityLog[d] !== next.activityLog[d])
      .map((d) => ({ user_id: userId, activity_date: d, seconds_spoken: Math.max(0, num(next.speakingLog[d])), practice_count: Math.max(0, Math.round(num(next.activityLog[d]))) }));
    for (const c of chunks(rows)) check(await supabase.from('daily_activity').upsert(c, { onConflict: 'user_id,activity_date' }), 'Save activity');
  }
}

// ---------------------------------------------------------------------------
// Shadowing attempts (+ optional recording upload)
// ---------------------------------------------------------------------------
const EXT: Record<string, string> = { 'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/mp4': 'm4a', 'audio/mpeg': 'mp3', 'audio/wav': 'wav', 'audio/aac': 'aac' };

export async function saveShadowAttempt(userId: string, a: ShadowAttemptInput): Promise<RecordingItem | null> {
  const id = a.id && isUuid(a.id) ? a.id : uid();
  let recording_path: string | null = null;
  let shadowRec: RecordingItem | null = null;
  if (a.audioUrl) {
    try {
      const blob = await (await fetch(a.audioUrl)).blob();
      const type = (blob.type || 'audio/webm').split(';')[0];
      if (blob.size > 0 && blob.size < 10 * 1024 * 1024) {
        const path = `${userId}/shadowing/${todayStr()}/${id}.${EXT[type] || 'webm'}`;
        const up = await supabase.storage.from('recordings').upload(path, blob, { contentType: type, upsert: false });
        if (!up.error) {
          recording_path = path;
          shadowRec = { id: uid(), kind: 'shadowing', path, mimeType: type, seconds: Math.max(0, num(a.seconds)), bytes: blob.size, starred: false, createdAt: Date.now() };
        } else console.warn('Recording upload failed:', up.error.message);
      }
    } catch (e) {
      console.warn('Recording upload failed:', e);
    }
  }
  check(await supabase.from('shadowing_attempts').insert({
    id,
    user_id: userId,
    source_text: a.sourceText,
    sentence_index: Math.max(0, a.sentenceIndex),
    sentence: a.sentence || '(sentence)',
    transcript: a.transcript || '',
    score: a.score == null ? null : clamp(Math.round(a.score), 0, 100),
    duration_seconds: clamp(num(a.seconds), 0, 99999),
    recording_path,
  }), 'Save shadowing attempt');
  // Also list the take in `recordings` (play back / star / storage use). Best effort.
  if (shadowRec) {
    const r = await supabase.from('recordings').insert(recordingRow(userId, shadowRec));
    if (r.error) { console.warn('Recording row not saved:', r.error.message); return null; }
  }
  return shadowRec;
}

// ---------------------------------------------------------------------------
// Answer recordings (kept permanently; ⭐ = favourite)
// ---------------------------------------------------------------------------
type RecordingRow = {
  id: string; kind: string; answer_id: string | null; question_id: string | null; listening_id: string | null; question_type: string | null;
  path: string; mime_type: string; duration_seconds: number | string; bytes: number; starred: boolean; created_at: string;
};
const RECORDING_COLS = 'id,kind,answer_id,question_id,listening_id,question_type,path,mime_type,duration_seconds,bytes,starred,created_at';
const uuidOrNull = (v?: string) => (v && isUuid(v) ? v : null);

function recordingFromRow(r: RecordingRow): RecordingItem {
  return {
    id: r.id, kind: r.kind as RecordingKind, path: r.path, mimeType: r.mime_type, seconds: Number(r.duration_seconds) || 0, bytes: r.bytes || 0,
    starred: !!r.starred, createdAt: ms(r.created_at),
    ...(r.answer_id ? { answerId: r.answer_id } : {}), ...(r.question_id ? { questionId: r.question_id } : {}),
    ...(r.listening_id ? { listeningId: r.listening_id } : {}), ...(r.question_type ? { questionType: r.question_type } : {}),
  };
}

function recordingRow(userId: string, r: RecordingItem) {
  return {
    id: r.id, user_id: userId, kind: r.kind, answer_id: uuidOrNull(r.answerId), question_id: uuidOrNull(r.questionId), listening_id: uuidOrNull(r.listeningId),
    question_type: r.questionType || null, path: r.path, mime_type: r.mimeType, duration_seconds: clamp(Math.round(num(r.seconds) * 100) / 100, 0, 99999),
    bytes: Math.max(0, Math.round(r.bytes)), starred: r.starred, created_at: ts(r.createdAt),
  };
}

export interface RecordingMeta { kind: RecordingKind; answerId?: string; questionId?: string; listeningId?: string; questionType?: string }

const sleep = (msec: number) => new Promise((r) => setTimeout(r, msec));

/** Upload one clip + its row. Retries once; throws if it still fails (the answer itself is already saved). */
export async function uploadRecording(userId: string, clip: { blob: Blob; mimeType: string; seconds: number }, meta: RecordingMeta): Promise<RecordingItem> {
  const type = (clip.mimeType || clip.blob.type || 'audio/webm').split(';')[0];
  if (!clip.blob.size || clip.blob.size > 10 * 1024 * 1024) throw new Error('Recording is empty or too large');
  const id = uid();
  const path = `${userId}/${meta.kind}/${todayStr()}/${id}.${EXT[type] || 'webm'}`;
  const item: RecordingItem = { id, ...meta, path, mimeType: type, seconds: clip.seconds, bytes: clip.blob.size, starred: false, createdAt: Date.now() };
  let lastErr: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt) await sleep(1500);
    try {
      const up = await supabase.storage.from('recordings').upload(path, clip.blob, { contentType: type, upsert: true });
      if (up.error) throw new Error(up.error.message);
      const row = await supabase.from('recordings').upsert(recordingRow(userId, item));
      if (row.error) throw new Error(row.error.message);
      return item;
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}

export async function setRecordingStarred(id: string, starred: boolean): Promise<void> {
  check(await supabase.from('recordings').update({ starred }).eq('id', id), 'Star recording');
}

/** Delete the audio (Storage API) and its row. */
export async function deleteRecordingItem(r: RecordingItem): Promise<void> {
  const rm = await supabase.storage.from('recordings').remove([r.path]);
  if (rm.error) throw new Error(`Delete recording: ${rm.error.message}`);
  check(await supabase.from('recordings').delete().eq('id', r.id), 'Delete recording');
  if (r.kind === 'shadowing') await supabase.from('shadowing_attempts').update({ recording_path: null }).eq('recording_path', r.path);
}

// ---------------------------------------------------------------------------
// Permanent session delete (one atomic RPC, own rows only) + recording files
// ---------------------------------------------------------------------------
const PENDING_KEY = (userId: string) => `speakup.pendingAudioDelete.${userId}`;
function pendingPaths(userId: string): string[] {
  try { const v = JSON.parse(localStorage.getItem(PENDING_KEY(userId)) || '[]'); return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []; } catch { return []; }
}
function setPendingPaths(userId: string, paths: string[]) {
  try { if (paths.length) localStorage.setItem(PENDING_KEY(userId), JSON.stringify([...new Set(paths)].slice(0, 2000))); else localStorage.removeItem(PENDING_KEY(userId)); } catch { /* ignore */ }
}

/** Remove storage objects (own folder only). Returns the paths that could not be removed. */
export async function removeStoragePaths(userId: string, paths: string[]): Promise<string[]> {
  const own = [...new Set(paths)].filter((p) => p.startsWith(`${userId}/`));
  const failed: string[] = [];
  for (const c of chunks(own, 100)) {
    const r = await supabase.storage.from('recordings').remove(c).catch((e) => ({ error: e as Error }));
    if (r.error) failed.push(...c);
  }
  own.forEach((p) => signed.delete(p));
  return failed;
}

/** Retry audio files whose removal failed after an earlier delete (called on load). */
export async function retryPendingAudioDeletes(userId: string): Promise<void> {
  const p = pendingPaths(userId);
  if (p.length) setPendingPaths(userId, await removeStoragePaths(userId, p));
}

export interface DeleteResult { deleted: number; paths: string[]; audioPending: number }
/** Delete sessions for good: rows (atomic RPC) then their recording files. Throws if the rows were not deleted. */
export async function deleteSessionsRemote(userId: string, targets: { kind: string; ids: string[] }[]): Promise<DeleteResult> {
  const clean = targets.map((t) => ({ kind: t.kind, ids: t.ids.filter(isUuid) })).filter((t) => t.ids.length);
  if (!clean.length) return { deleted: 0, paths: [], audioPending: 0 };
  const r = await supabase.rpc('delete_my_sessions', { p_targets: j(clean) });
  if (r.error) throw new Error(`Delete: ${r.error.message}`);
  const out = (r.data || {}) as { deleted?: number; paths?: string[] };
  const paths = Array.isArray(out.paths) ? out.paths : [];
  const failed = await removeStoragePaths(userId, paths);
  if (failed.length) setPendingPaths(userId, [...pendingPaths(userId), ...failed]);
  return { deleted: Number(out.deleted) || 0, paths, audioPending: failed.length };
}

const signed = new Map<string, { url: string; until: number }>();
/** Short-lived signed URL for playback (cached for ~50 minutes). */
export async function recordingUrl(path: string): Promise<string> {
  const c = signed.get(path);
  if (c && c.until > Date.now()) return c.url;
  const r = await supabase.storage.from('recordings').createSignedUrl(path, 3600);
  if (r.error || !r.data?.signedUrl) throw new Error(r.error?.message || 'No playback URL');
  signed.set(path, { url: r.data.signedUrl, until: Date.now() + 50 * 60 * 1000 });
  return r.data.signedUrl;
}

/** Attach a pronunciation check to a saved shadowing attempt. */
export async function saveShadowPronunciation(id: string, p: PronunciationResult): Promise<void> {
  check(await supabase.from('shadowing_attempts').update({ pronunciation: j(p) }).eq('id', id), 'Save shadowing pronunciation');
}

// ---------------------------------------------------------------------------
// Import old browser data / JSON backups (deduped with client_id)
// ---------------------------------------------------------------------------
export interface ImportSummary { questions: number; answers: number; phrases: number; chats: number }

async function clientMap(table: 'daily_questions' | 'answers' | 'phrases' | 'chat_sessions'): Promise<Map<string, string>> {
  const rows = await fetchAll<{ id: string; client_id: string | null }>(table, 'id,client_id', 'created_at');
  return new Map(rows.filter((r) => r.client_id).map((r) => [r.client_id as string, r.id]));
}

const isBlankProfile = (p: Profile) => !p.name && !p.job && !p.city && !p.hobbies && !p.goals && !p.facts;

export async function importLegacy(userId: string, legacy: AppState, current: AppState): Promise<ImportSummary> {
  const [qMap, aMap, pMap, cMap] = await Promise.all([clientMap('daily_questions'), clientMap('answers'), clientMap('phrases'), clientMap('chat_sessions')]);
  const sum: ImportSummary = { questions: 0, answers: 0, phrases: 0, chats: 0 };

  /** Decide the database id for a legacy item; returns [id, isNew]. */
  const resolve = (legacyId: string, existingIds: Set<string>, map: Map<string, string>): [string, boolean] => {
    if (existingIds.has(legacyId)) return [legacyId, false]; // already in the database (backup from the cloud version)
    const known = map.get(legacyId);
    if (known) return [known, false]; // imported before
    const id = isUuid(legacyId) ? legacyId : uid();
    map.set(legacyId, id);
    return [id, true];
  };

  // Profile, settings and topics: only fill what's still empty / default.
  if (!isBlankProfile(legacy.profile)) {
    // Fill only the fields that are still empty in the account.
    const merged = { ...current.profile };
    let changed = false;
    for (const k of Object.keys(DEFAULT_PROFILE) as (keyof Profile)[]) {
      const v = legacy.profile[k];
      if (v && (!merged[k] || (k === 'level' && merged[k] === DEFAULT_PROFILE.level))) { merged[k] = v; changed = changed || v !== current.profile[k]; }
    }
    if (changed) check(await supabase.from('profiles').upsert({ user_id: userId, ...merged }), 'Import profile');
  }
  if (!current.settings.onboarded) {
    check(await supabase.from('user_settings').upsert(settingsRow(userId, { ...current.settings, ...legacy.settings, onboarded: true })), 'Import settings');
    // Adopt the old active/inactive choices and custom topics.
    const merged: Topic[] = current.topics.map((t) => {
      const o = legacy.topics.find((x) => x.id === t.id);
      return o ? { ...t, active: o.active } : t;
    });
    legacy.topics.filter((t) => !merged.some((m) => m.id === t.id || m.name.toLowerCase() === t.name.toLowerCase())).forEach((t) => merged.push({ ...t, custom: true }));
    const r = check(await supabase.from('topics').upsert(topicRows(userId, merged), { onConflict: 'user_id,slug' }).select('id,slug'), 'Import topics');
    r.data?.forEach((t) => rememberTopic(t.slug, t.id));
  } else {
    const extra = legacy.topics.filter((t) => t.custom && !current.topics.some((m) => m.id === t.id || m.name.toLowerCase() === t.name.toLowerCase()));
    if (extra.length) {
      const rows = topicRows(userId, extra).map((r, i) => ({ ...r, sort_order: current.topics.length + i + 1 }));
      const r = check(await supabase.from('topics').upsert(rows, { onConflict: 'user_id,slug' }).select('id,slug'), 'Import topics');
      r.data?.forEach((t) => rememberTopic(t.slug, t.id));
    }
  }

  // Questions
  const qIds = new Set(current.questions.map((q) => q.id));
  const qResolved = new Map<string, string>();
  const qRows = [];
  for (const q of legacy.questions) {
    const [id, fresh] = resolve(q.id, qIds, qMap);
    qResolved.set(q.id, id);
    if (fresh) qRows.push(questionRow(userId, { ...q, id }, q.id));
  }
  for (const c of chunks(qRows)) check(await supabase.from('daily_questions').upsert(c, { onConflict: 'user_id,client_id', ignoreDuplicates: true }), 'Import questions');
  sum.questions = qRows.length;

  // Answers + fluency
  const aIds = new Set(current.entries.map((e) => e.id));
  const aRows = [];
  const fRows = [];
  for (const e of legacy.entries) {
    const [id, fresh] = resolve(e.id, aIds, aMap);
    if (!fresh) continue;
    aRows.push(answerRow(userId, { ...e, id }, qResolved.get(e.questionId) ?? null, e.id));
    if (e.fluency) fRows.push(fluencyRow(userId, id, 'answer', e.fluency, e.date));
    if (e.retry?.fluency) fRows.push(fluencyRow(userId, id, 'retry', e.retry.fluency, e.date));
  }
  for (const c of chunks(aRows)) check(await supabase.from('answers').upsert(c, { onConflict: 'user_id,client_id', ignoreDuplicates: true }), 'Import answers');
  for (const c of chunks(fRows)) check(await supabase.from('fluency_stats').upsert(c, { onConflict: 'answer_id,kind', ignoreDuplicates: true }), 'Import fluency');
  sum.answers = aRows.length;

  // Phrases + reviews (skip phrases already in the bank)
  const pIds = new Set(current.phrases.map((p) => p.id));
  const have = new Set(current.phrases.map((p) => phraseKey(p.phrase)));
  const pRows = [];
  const rRows = [];
  for (const p of legacy.phrases) {
    const key = phraseKey(p.phrase);
    if (!key) continue;
    const [id, fresh] = resolve(p.id, pIds, pMap);
    if (!fresh || have.has(key)) continue;
    have.add(key);
    pRows.push(phraseRow(userId, { ...p, id, reviews: p.reviews || [] }, p.id));
    rRows.push(...reviewRows(userId, id, p.reviews || []));
  }
  for (const c of chunks(pRows)) check(await supabase.from('phrases').upsert(c, { onConflict: 'user_id,client_id', ignoreDuplicates: true }), 'Import phrases');
  for (const c of chunks(rRows)) check(await supabase.from('phrase_reviews').insert(c), 'Import reviews');
  sum.phrases = pRows.length;

  // Chats + messages
  const cIds = new Set(current.chats.map((c) => c.id));
  const cRows = [];
  const mRows = [];
  for (const c of legacy.chats) {
    const [id, fresh] = resolve(c.id, cIds, cMap);
    if (!fresh) continue;
    cRows.push(chatRow(userId, { ...c, id }, c.id));
    mRows.push(...messageRows(userId, id, c.messages || []));
  }
  for (const c of chunks(cRows)) check(await supabase.from('chat_sessions').upsert(c, { onConflict: 'user_id,client_id', ignoreDuplicates: true }), 'Import chats');
  for (const c of chunks(mRows)) check(await supabase.from('chat_messages').upsert(c, { onConflict: 'session_id,position', ignoreDuplicates: true }), 'Import messages');
  sum.chats = cRows.length;

  // Daily activity: keep the larger value per day, so importing twice changes nothing.
  const days = new Set([...Object.keys(legacy.speakingLog), ...Object.keys(legacy.activityLog)]);
  const actRows = [...days].filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).map((d) => ({
    user_id: userId,
    activity_date: d,
    seconds_spoken: Math.max(num(current.speakingLog[d]), num(legacy.speakingLog[d])),
    practice_count: Math.max(num(current.activityLog[d]), Math.round(num(legacy.activityLog[d]))),
  }));
  for (const c of chunks(actRows)) check(await supabase.from('daily_activity').upsert(c, { onConflict: 'user_id,activity_date' }), 'Import activity');

  return sum;
}

// ---------------------------------------------------------------------------
// Delete all practice data (keeps the account)
// ---------------------------------------------------------------------------
export async function resetAll(userId: string): Promise<void> {
  // Children cascade: answers -> fluency_stats, phrases -> phrase_reviews, chat_sessions -> chat_messages.
  for (const t of ['recordings', 'shadowing_attempts', 'fluency_stats', 'answers', 'phrases', 'chat_sessions', 'daily_questions', 'daily_activity', 'listening_sessions', 'pronunciation_items', 'word_sessions', 'say_sessions', 'word_hunt_days', 'word_hunt_uses', 'overused_swaps', 'partner_sessions', 'story_bank', 'daily_plans', 'answer_reviews', 'quickfire_rounds', 'answer_upgrades', 'ielts_speaking_sessions', 'ielts_writing_sessions', 'ielts_reading_sessions', 'ielts_listening_sessions', 'ielts_goals'] as const) {
    check(await supabase.from(t).delete().eq('user_id', userId), `Delete ${t}`);
  }
  check(await supabase.from('topics').delete().eq('user_id', userId).eq('is_custom', true), 'Delete custom topics');
  check(await supabase.from('topics').upsert(topicRows(userId, PRESET_TOPICS), { onConflict: 'user_id,slug' }), 'Reset topics');
  check(await supabase.from('profiles').upsert({ user_id: userId, ...DEFAULT_PROFILE }), 'Reset profile');
  check(await supabase.from('user_settings').upsert({ user_id: userId, onboarded: false }), 'Reset settings');
  // Recordings (best effort): every '<user_id>/<kind>/<date>/<file>' object.
  for (const kind of ['shadowing', 'answer', 'retry', 'builder', 'retell', 'quickfire', 'ielts']) {
    try {
      const folder = `${userId}/${kind}`;
      const { data: days } = await supabase.storage.from('recordings').list(folder, { limit: 1000 });
      for (const d of days || []) {
        const { data: files } = await supabase.storage.from('recordings').list(`${folder}/${d.name}`, { limit: 1000 });
        const paths = (files || []).map((f) => `${folder}/${d.name}/${f.name}`);
        if (paths.length) await supabase.storage.from('recordings').remove(paths);
      }
    } catch { /* ignore */ }
  }
}
