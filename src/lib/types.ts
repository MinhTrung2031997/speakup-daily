import type { SayGrade, SayItBetter } from './sayItBetter';
import type { HuntLevel } from './wordHunt';
import type { RolePlayFeedback, StoryRetellCheck } from './roleplay';

export interface Profile {
  name: string;
  job: string;
  city: string;
  hobbies: string;
  goals: string;
  level: string;
  facts: string;
}

export interface Topic {
  id: string;
  name: string;
  emoji: string;
  active: boolean;
  custom?: boolean;
  /** Favourite: picked 3× as often for the daily question. */
  favorite?: boolean;
}

export interface Settings {
  model: string;
  dark: boolean;
  voiceURI: string;
  rate: number;
  onboarded: boolean;
  fastMode: boolean;
  /** Read the question aloud when it opens (default on). */
  askAloud?: boolean;
  /** Listening mode: hide the question text until answered. */
  listeningMode?: boolean;
  /** Demo mode (sample AI answers). Saved per device, not in the database. */
  demo: boolean;
}

export interface DailyQuestion {
  id: string;
  date: string; // YYYY-MM-DD (local)
  topicId: string;
  topicName: string;
  question: string;
  starters: string[];
  /** Suggested answer versions, oldest first, max 5 (daily_questions.suggested = {...latest, versions}). */
  suggestions?: SuggestedAnswer[];
  /** The catalogue seed question this was based on (so seeds don't repeat). */
  seed?: string;
  /** "Delete this whole day": kept (so Today / the plan don't break) but hidden from History and Replay. */
  hidden?: boolean;
  createdAt: number;
}

export interface PhraseItem {
  phrase: string;
  meaning: string;
  example: string;
}

export interface Correction {
  original: string;
  better: string;
  why: string;
}

export interface Upgrade {
  natural: string;
  structure: { point: string; reason: string; example: string; wrapUp: string };
  phrases: PhraseItem[];
  corrections: Correction[];
  encouragement: string;
}

export interface FluencyStats {
  words: number;
  seconds: number; // speaking time used for WPM
  wpm: number;
  fillers: number;
  fillerWords: Record<string, number>; // filler -> count
  restarts: number;
  restartExamples: string[];
  pauses: number; // gaps > 2s between recognised phrases
  longestPause: number; // seconds
  /** 'audio' when fillers/pauses were counted by Gemini from the recording (else Chrome's transcript timing). */
  source?: 'audio' | 'transcript';
  tip: string;
  createdAt: number;
}

export interface RetryResult {
  attempt: string;
  used: string[];
  missed: string[];
  score: number; // 0-100
  tip: string;
  praise: string;
  fluency?: FluencyStats;
  pronunciation?: PronunciationResult;
}

export interface Entry {
  id: string;
  date: string;
  questionId: string;
  question: string;
  topicName: string;
  answer: string;
  upgrade?: Upgrade;
  retry?: RetryResult;
  /** Fluency stats from speaking the original answer (only when the mic was used). */
  fluency?: FluencyStats;
  /** Set when this entry came from the Answer builder (answer = the learner's "say it your way" try). */
  builder?: BuilderInfo;
  /** Pronunciation check of the spoken answer (builder: of the "say it your way" try). */
  pronunciation?: PronunciationResult;
  /** Set when this answer was a Replay (answering an old daily question again). */
  replay?: ReplayInfo;
  createdAt: number;
}

export interface ReplayInfo {
  /** The first (oldest) answer to the same question, compared against. */
  firstAnswerId?: string;
  /** The 2 due phrases he was asked to use. */
  targets: string[];
  compare?: {
    improved: string[];
    fixNext: string;
    wordsUsed: string[];
    structureOld: string;
    structureNew: string;
    score: { old: number; new: number };
    upgradedSentence: string;
    targets: { phrase: string; level: UsageLevel; fix: string }[];
  };
}

export type QuestionType = 'Opinion' | 'Experience' | 'Compare' | 'Describe' | 'Hypothetical' | 'Small talk';
export type BuilderLevel = 'Simple' | 'Natural' | 'Fluent';
export type BuilderLength = 20 | 30 | 45 | 60 | 90 | 120;

/** IELTS-style options for the deep upgrade and the suggested answer (Dec 2026). */
export type IeltsBand = '5.5' | '6.0' | '6.5' | '7.0';
export type AnswerStyle = BuilderLevel; // Simple | Natural | Fluent (same chips as Suggested answer)
export type TargetLength = 30 | 60 | 90 | 120;
export interface AnswerOptions { band: IeltsBand; style: AnswerStyle; seconds: TargetLength }

/** One IELTS sub-score: band (4.0-8.5 in 0.5 steps) + a short note. */
export interface BandScore { band: number; note: string }

/** One deep upgrade of a daily answer (answer_upgrades; many per answer, each deletable). Shape follows EL's upgrade.ts. */
export interface DeepUpgrade {
  id: string;
  answerId: string;
  band: IeltsBand;
  style: AnswerStyle;
  seconds: TargetLength;
  /** His answer text at the time of the upgrade. */
  original: string;
  /** Estimate of his ORIGINAL answer on the 4 IELTS Speaking criteria. */
  ielts: {
    overall: number;
    summary: string;
    /** EL's one-line #1 blocker to the next band (older upgrades: fall back to summary). */
    blocker?: string;
    fluency: BandScore;
    vocabulary: BandScore;
    grammar: BandScore;
    /** 'audio' = his pronunciation check was used; 'text' = estimated from the transcript only. */
    pronunciation: BandScore & { source: 'audio' | 'text' };
  };
  answer: string;
  structure: { point: string; reason: string; example: string; wrapUp: string };
  /** "What jumped the band": before -> after with a one-line why. */
  jumps: { from: string; to: string; category: 'linking' | 'vocabulary' | 'grammar' | 'flow' | 'detail'; why: string }[];
  corrections: Correction[];
  phrases: PhraseItem[];
  encouragement: string;
  createdAt: number;
}

export interface BuilderPart {
  slot: string;
  text: string;
}

/** Answer builder data saved with an Entry (answers.builder jsonb). */
export interface BuilderInfo {
  qtype: QuestionType;
  slots: string[];
  /** slot -> chosen or typed idea */
  picks: Record<string, string>;
  level: BuilderLevel;
  seconds: BuilderLength;
  /** The model answer split into its labelled parts. */
  parts: BuilderPart[];
  /** 'auto' = the AI chose the ideas (shown as labels), 'starters' = built from the daily idea starters. */
  source?: 'picked' | 'auto' | 'starters';
}

/** A suggested model answer for a daily question (daily_questions.suggested jsonb, cached). */
export interface SuggestedAnswer {
  /** Version id (older single suggestions get one on load). */
  id: string;
  /** Stance asked for ("➕ Another angle" rotates agree / disagree / it depends). */
  stance?: string;
  qtype: QuestionType;
  slots: string[];
  /** slot -> idea used */
  ideas: Record<string, string>;
  level: BuilderLevel;
  seconds: BuilderLength;
  /** Target IELTS band (versions made with the band / style / length picker). */
  band?: IeltsBand;
  /** What makes this version hit the band (EL's bandNotes). */
  bandNotes?: string[];
  answer: string;
  parts: BuilderPart[];
  phrases: PhraseItem[];
  createdAt: number;
}

export type UsageLevel = 'natural' | 'understandable' | 'off';
export type ReviewDrill = 'use' | 'fill' | 'situation' | 'speed' | 'replay';
export type PhraseOrigin = 'answer' | 'suggested' | 'builder' | 'listen' | 'manual' | 'words' | 'say' | 'roleplay' | 'story';

export interface ReviewLog {
  date: string;
  sentence: string;
  /** Back-compat: ok === (level === 'natural'). */
  ok: boolean;
  feedback: string;
  level?: UsageLevel;
  drill?: ReviewDrill;
}

export interface Phrase extends PhraseItem {
  id: string;
  source: string; // question it came from
  createdAt: number;
  addedDate: string;
  stage: number; // 0..5 (5 = mastered)
  due: string; // YYYY-MM-DD
  reviews: ReviewLog[];
  /** Where it was collected from (auto-collect vs typed in). */
  origin?: PhraseOrigin;
  /** True after the first "natural" grade on a spoken (mic) sentence. */
  learnedByVoice?: boolean;
}

export interface ChatMessage {
  role: 'user' | 'model';
  text: string;
  nudge?: string;
}

export interface ChatFeedback {
  summary: string;
  goodPoints: string[];
  improve: string[];
  phrasesUsed: string[];
}

export interface ChatSession {
  id: string;
  date: string;
  topicName: string;
  question: string;
  messages: ChatMessage[];
  feedback?: ChatFeedback;
  createdAt: number;
}

export interface AppState {
  version: 1;
  profile: Profile;
  topics: Topic[];
  settings: Settings;
  questions: DailyQuestion[];
  entries: Entry[];
  phrases: Phrase[];
  chats: ChatSession[];
  listens: ListenSession[];
  /** Words session (Word of the day): one per day, newest last. */
  wordSessions: WordSession[];
  /** "Say it better" sessions, oldest first. */
  saySessions: SaySession[];
  /** Word tracker: daily target words, how answers used them, cached swaps for overused words. */
  hunt: HuntState;
  /** Voice partner (Chat tab): role-play / Discord sessions and the Story bank. */
  partner: PartnerState;
  /** Today's plan, one per local day (daily_plans), oldest first. */
  plans: DailyPlan[];
  /** Old daily answers coming back on a 1/3/7/21-day schedule (answer_reviews). */
  answerReviews: AnswerReview[];
  /** Reply speed meter rounds (quickfire_rounds), oldest first. */
  quickfire: QuickFireRound[];
  /** Deep (IELTS) upgrades of daily answers, oldest first. */
  deepUpgrades: DeepUpgrade[];
  /** IELTS goal (ielts_goals): target band + track. Undefined = defaults (6.5, Academic). */
  ieltsGoal?: IeltsGoal;
  /** IELTS Speaking mock sessions (ielts_speaking_sessions), oldest first. */
  ieltsSpeaking: IeltsSpeakingSession[];
  /** IELTS Writing sessions (ielts_writing_sessions), oldest first. */
  ieltsWriting: IeltsWritingSession[];
  /** IELTS Reading sessions (ielts_reading_sessions), oldest first. */
  ieltsReading: IeltsReadingSession[];
  ieltsListening: IeltsListeningSession[];
  sounds: SoundItem[];
  /** Saved mic recordings (recordings table + private bucket), oldest first. Kept permanently. */
  recordings: RecordingItem[];
  /** Pronunciation scores of shadowing takes (read-only, for Progress). */
  shadowPron: { id: string; score: number; createdAt: number }[];
  speakingLog: Record<string, number>; // date -> seconds spoken
  activityLog: Record<string, number>; // date -> count of practice actions
}

export type RecordingKind = 'answer' | 'retry' | 'builder' | 'retell' | 'shadowing' | 'quickfire' | 'ielts';

/** One answer in a quick-fire round (Reply speed meter). Times in seconds. */
export interface QuickFireAnswer {
  q: string;
  level: 'easy' | 'open';
  /** Time to first word after the question audio ended (waveform onset); null = never spoke. */
  start: number | null;
  /** Did not start within the round's limit (3 s, or 2 s when harder). Still recorded. */
  missed: boolean;
  /** Recording length and time from first to last sound. */
  seconds: number;
  speechSeconds: number;
  fillers: number;
  fillersPerMin: number;
  fillerSource: 'gemini' | 'chrome';
  longestPause: number;
  transcript: string;
  /** recordings.id of the saved clip (best + worst answer only). */
  recordingId?: string;
}

/** A Reply speed meter round: 8 quick questions (quickfire_rounds). */
export interface QuickFireRound {
  id: string;
  date: string;
  level: 'easy' | 'open';
  startLimit: number;
  avgStart: number | null;
  fillersPerMin: number | null;
  longestPause: number | null;
  misses: number;
  answers: QuickFireAnswer[];
  bestIndex: number | null;
  worstIndex: number | null;
  fillerSource: 'gemini' | 'chrome' | 'mixed';
  createdAt: number;
}

/** One saved mic clip (Opus/WebM in the private `recordings` bucket at `<user_id>/<kind>/<date>/<id>.webm`). */
export interface RecordingItem {
  id: string;
  kind: RecordingKind;
  answerId?: string;
  questionId?: string;
  listeningId?: string;
  questionType?: string;
  path: string;
  mimeType: string;
  seconds: number;
  bytes: number;
  starred: boolean;
  createdAt: number;
}

/** One shadowing take, saved to the shadowing_attempts table (recording optional). */
export interface ShadowAttemptInput {
  sourceText: string;
  sentenceIndex: number;
  sentence: string;
  transcript: string;
  score: number | null;
  seconds: number;
  /** Object URL of the recorded audio; uploaded to the private `recordings` bucket if present. */
  audioUrl?: string;
  /** Row id (so a later pronunciation check can be attached to the same row). */
  id?: string;
}

// ---------- Listen tab ----------
export type Accent = 'US' | 'UK';

export interface ListenLine {
  speaker: 'Alex' | 'Sam';
  text: string;
}

export interface ListenQuestion {
  q: string;
  options: string[];
  /** Index of the correct option (0-3). */
  answer: number;
}

export interface ListenDrill {
  title: string;
  lines: ListenLine[];
  questions: ListenQuestion[];
  dictation: string;
  keyIdeas: string[];
  phrases: PhraseItem[];
}

export interface RetellResult {
  retell: string;
  ideasCovered: string[];
  ideasMissed: string[];
  phrasesUsed: string[];
  score: number; // 0-100
  tip: string;
  praise: string;
  modelRetell: string;
  fluency?: FluencyStats;
}

/** One listening drill, saved to the listening_sessions table. */
export interface ListenSession {
  id: string;
  date: string;
  topic: string;
  accent: Accent;
  speed: number;
  level: BuilderLevel;
  drill: ListenDrill;
  /** Chosen option per question (-1 = not answered). */
  answers?: number[];
  questionScore?: number; // 0-3
  dictationText?: string;
  dictationAccuracy?: number; // 0-100
  retell?: RetellResult;
  /** Pronunciation check of the retell. */
  pronunciation?: PronunciationResult;
  createdAt: number;
}

// ---------- Pronunciation (audio check) ----------
export interface PronWord {
  /** Target word as it should be said. */
  word: string;
  /** Roughly what the learner said, e.g. "wor" for "work" ('' if unclear). */
  heard: string;
  /** final-consonant | th | s-sh | stress | vowel | other */
  issue: string;
  /** One short coaching tip, e.g. "stress the 2nd syllable: de-VEL-op". */
  tip: string;
  ipa?: string;
}

export interface PronunciationResult {
  score: number; // 0-100
  /** What Gemini heard, word for word, including fillers. */
  transcript: string;
  clarity: string;
  intonation: string;
  pace: string;
  wpm?: number;
  fillers: Record<string, number>;
  fillerTotal: number;
  longPauses: number; // > 1.5s
  longestPause?: number;
  words: PronWord[];
  rhythmTip: string;
  wellDone: string;
  /** Seconds of audio that were checked. */
  seconds: number;
  createdAt: number;
}

/** A problem word saved to "Sounds to fix" (pronunciation_items), reviewed with the phrase SRS. */
export interface SoundItem {
  id: string;
  word: string;
  note: string;
  ipa: string;
  issue: string;
  heard: string;
  timesSeen: number;
  lastSeen: string;
  stage: number;
  due: string;
  createdAt: number;
}

/** One word of a Words session (shape of WORD_BANK entries in words.ts). */
export interface WordCard {
  phrase: string;
  meaning: string;
  vi: string;
  example: string;
  example2: string;
  topic: string;
  level: string;
  kind: string;
  collocations: string[];
  wrongPair?: string;
  useItQuestion: string;
}

/** Progress on one word: 1 Hear it, 2 Notice it, 3 Say it, 4 Use it. */
export interface WordProgress {
  step: 1 | 2 | 3 | 4;
  shadowed?: boolean;
  cloze?: 'right' | 'wrong';
  level?: UsageLevel;
  sentence?: string;
  feedback?: string;
  better?: string;
  voiced?: boolean;
  done?: boolean;
}

export interface WordSession {
  id: string;
  date: string;
  topic: string;
  words: WordCard[];
  current: number;
  items: WordProgress[];
  completedAt?: number;
  createdAt: number;
}

/** One "Say it better" session: his Vietnamese thought, the 3 English versions, and what he did with them. */
export interface SaySession {
  id: string;
  date: string;
  input: string;
  inputLang: 'vi' | 'en';
  result: SayItBetter;
  /** Index (0..2) of the version he picked. */
  picked?: number;
  shadowed?: boolean;
  grade?: SayGrade & { transcript: string; voiced: boolean; gradedAt: number };
  createdAt: number;
}

export interface HuntTarget { phrase: string; meaning: string }
/** The (up to 3) words to try to use on one day. */
export interface HuntDay { id: string; date: string; targets: HuntTarget[]; createdAt: number }
export type HuntSource = 'daily' | 'retry' | 'replay' | 'builder' | 'say' | 'words';
/** How one spoken answer used one target word. Only 'natural' counts toward "active" (3 different answers). */
export interface HuntUse {
  id: string;
  date: string;
  phrase: string;
  /** Identifies the answer (e.g. answer:<entryId>, retry:<entryId>, say:<sessionId>), so one answer counts once. */
  ref: string;
  source: HuntSource;
  level: HuntLevel;
  evidence: string;
  note: string;
  better: string;
  question: string;
  createdAt: number;
}
export interface OverusedSwap { word: string; swaps: { phrase: string; example: string }[]; createdAt: number }
export interface HuntState { days: HuntDay[]; uses: HuntUse[]; swaps: OverusedSwap[] }

/* ---------- Voice partner (Chat tab presets; EL's content in roleplay.ts) ---------- */
export interface PartnerTurn {
  role: 'ai' | 'user';
  /** Discord friend name (AI lines in the Discord group). */
  speaker?: string;
  text: string;
  /** A canned "you still there?" nudge after a missed 5-second start (not sent to the model). */
  nudge?: boolean;
}

export interface PartnerSession {
  id: string;
  date: string;
  kind: 'scene' | 'discord';
  /** Scene id, or the Discord topic. */
  ref: string;
  title: string;
  voiceOnly: boolean;
  turns: PartnerTurn[];
  feedback?: RolePlayFeedback;
  createdAt: number;
  updatedAt: number;
}

export interface StoryEntry {
  slot: string;
  transcript: string;
  polished: string;
  structure: string;
  phrasesToKeep: string[];
  beats: string[];
  retell: string;
  check?: StoryRetellCheck;
  retells: number;
  createdAt: number;
  updatedAt: number;
}

export interface PartnerState {
  sessions: PartnerSession[];
  stories: StoryEntry[];
}

// ---- Today's plan ----
export type PlanItemKind = 'question' | 'reviews' | 'redo' | 'extra' | 'ielts' | 'ielts-writing' | 'ielts-reading' | 'ielts-listening';
/** The rotating extra, picked from the weakest area in the last 7 days. */
export type PlanExtra = 'speed' | 'voice' | 'listen' | 'scene' | 'discord' | 'say';
export interface PlanItem {
  id: string;
  kind: PlanItemKind;
  extra?: PlanExtra;
  title: string;
  detail: string;
  mins: number;
  link: string;
  /** reviews: how many phrase reviews make the step done. */
  target?: number;
  /** redo: the answer under review (answer_reviews.answer_id). */
  answerId?: string;
  /** IELTS: why this slot is here (e.g. "Boost weakest skill: Listening 5.5"). */
  badge?: string;
  done: boolean;
  doneAt?: number;
}
export interface DailyPlan {
  date: string;
  items: PlanItem[];
  /** Light day after a missed day: the daily question + 3 reviews only. */
  light: boolean;
  /** Why the extra was picked (shown on the card). */
  weak?: string;
  question?: string;
  /** Plan streak when this was last saved (for the reminder text). */
  streak: number;
  questionDone: boolean;
  reviewsDone: boolean;
  /** Daily question + due reviews done: counts for the streak. */
  streakDay: boolean;
  leftText: string;
  leftMins: number;
  reviewsLeft: number;
  completedAt?: number;
  createdAt: number;
  updatedAt: number;
}
export interface AnswerReview {
  answerId: string;
  dueAt: string;
  /** 0..3 = next gap 1/3/7/21 days; 4 = done. */
  step: number;
  lastResult: 'new' | 'better' | 'same' | 'worse';
  lastReviewedOn?: string;
  reviews: number;
  createdAt: number;
  updatedAt: number;
}


// ---------- IELTS track (module 1: Speaking) ----------
export type IeltsTargetBand = '5.5' | '6.0' | '6.5' | '7.0' | '7.5' | '8.0';
export type IeltsTrack = 'Academic' | 'General Training';
export interface IeltsGoal { targetBand: IeltsTargetBand; track: IeltsTrack; updatedAt: number }
export type IeltsSpeakingMode = 'full' | 'part1' | 'part2' | 'part3';
export interface IeltsTurn {
  part: 1 | 2 | 3;
  question: string;
  answer: string;
  /** Speaking time (seconds) from the mic, when recorded. */
  seconds?: number;
  /** Part 3: this question was written live from his previous answer (ieltsPart3FollowUpPrompt). */
  followUp?: boolean;
}
export interface IeltsSpeakingEval {
  overall: number;
  targetBand: string;
  criteria: { fluency: BandScore; vocabulary: BandScore; grammar: BandScore; pronunciation: BandScore };
  pronunciationSource: 'audio' | 'text';
  partNotes: { part: 1 | 2 | 3; strength: string; fix: string }[];
  topBlockers: string[];
  weakestUpgrade: { question: string; original: string; upgraded: string; changes: { from: string; to: string; why: string }[] };
  phrases: PhraseItem[];
  encouragement: string;
}
export interface IeltsSpeakingSession {
  id: string;
  date: string;
  setId: string;
  mode: IeltsSpeakingMode;
  targetBand: IeltsTargetBand;
  turns: IeltsTurn[];
  prepNotes: string;
  prepHint?: { cues: string[]; transitions: string[] };
  eval: IeltsSpeakingEval;
  /** Storage path of his Part 2 talk (recordings bucket), when recorded. */
  part2AudioPath?: string;
  createdAt: number;
}

// ---------- IELTS track (module 2: Writing) ----------
export type IeltsWritingTask = 'task1_academic' | 'task1_general' | 'task2';
export type IeltsWritingFixCategory = 'task' | 'cohesion' | 'vocabulary' | 'grammar';
export interface IeltsWritingOutline {
  paragraphs: { label: string; goal: string; bullets: string[] }[];
  vocab: { phrase: string; meaning: string }[];
}
export interface IeltsWritingEval {
  /** Recomputed from the 4 criteria with the official rounding. */
  overall: number;
  targetBand: string;
  blocker: string;
  wordCountNote: string;
  criteria: { taskResponse: BandScore; coherence: BandScore; vocabulary: BandScore; grammar: BandScore };
  inlineFixes: { original: string; better: string; category: IeltsWritingFixCategory; why: string }[];
  upgradedEssay: string;
  phrases: PhraseItem[];
  encouragement: string;
}
export interface IeltsWritingSession {
  id: string;
  date: string;
  taskType: IeltsWritingTask;
  promptId: string;
  promptTitle: string;
  targetBand: IeltsTargetBand;
  essay: string;
  wordCount: number;
  /** Seconds spent writing (timer, pauses excluded). */
  durationSec: number;
  timed: boolean;
  outline?: IeltsWritingOutline;
  eval: IeltsWritingEval;
  /** Set when this is a revised re-submit of an earlier session. */
  revisionOf?: string;
  createdAt: number;
}

// ---------- IELTS track (module 3: Reading) ----------
export type IeltsReadingTrack = 'academic' | 'general';
export type IeltsReadingQType = 'tfng' | 'mcq' | 'heading' | 'gap';
export interface IeltsReadingAnswer { qid: string; type: IeltsReadingQType; answer: string; correct: boolean }
export interface IeltsReadingWhy { explanation: string; trapType: string; tip: string }
export interface IeltsReadingSession {
  id: string;
  date: string;
  track: IeltsReadingTrack;
  passageId: string;
  passageTitle: string;
  timed: boolean;
  /** Seconds spent (pauses excluded). */
  durationSec: number;
  correct: number;
  total: number;
  /** estimateReadingBand(correct, total, track). */
  band: number;
  answers: IeltsReadingAnswer[];
  /** "Ask why" AI explanations, by question id. */
  explains?: Record<string, IeltsReadingWhy>;
  createdAt: number;
}

// ---- IELTS Listening (module 4) ----
export type IeltsListeningSection = 1 | 2 | 3 | 4;
export type IeltsListeningMode = 'exam' | 'practice';
export type IeltsListeningQType = 'gap' | 'mcq' | 'matching';
export interface IeltsListeningAnswer { qid: string; type: IeltsListeningQType; answer: string; correct: boolean }
export interface IeltsListeningWhy { explanation: string; signalWord: string; tip: string }
export interface IeltsListeningSession {
  id: string;
  date: string;
  section: IeltsListeningSection;
  setId: string;
  setTitle: string;
  mode: IeltsListeningMode;
  durationSec: number;
  correct: number;
  total: number;
  band: number;
  answers: IeltsListeningAnswer[];
  /** "Explain trap" results per question id. */
  explains?: Record<string, IeltsListeningWhy>;
  createdAt: number;
}
