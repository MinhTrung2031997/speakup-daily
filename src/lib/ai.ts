import { generateJSON, type GeminiConfig, type GeminiTurn } from './gemini';
import * as LP from './learnPrompts';
import * as SB from './sayItBetter';
import * as WH from './wordHunt';
import { deepUpgradePrompt, suggestedAnswerBandPrompt, targetWordRange } from './upgrade';
import { ieltsPart2PrepHintPrompt, ieltsPart3FollowUpPrompt, ieltsSpeakingEvalPrompt, type CueCard, type SpeakingTurn } from './ieltsSpeaking';
import { promptBand, roundIelts } from './ielts';
import { ieltsWritingEvalPrompt, ieltsWritingOutlinePrompt } from './ieltsWriting';
import { countWords, findPrompt, promptText, WRITING_META } from './ieltsWritingKit';
import { ieltsReadingExplainPrompt } from './ieltsReading';
import { ieltsListeningTrapPrompt } from './ieltsListening';
import { listeningSetById } from './ieltsListeningKit';
import { passageById } from './ieltsReadingKit';
import type { UsageLevel } from './learnPrompts';
import type { AnswerOptions, DeepUpgrade, IeltsBand, IeltsSpeakingEval, IeltsTargetBand, IeltsListeningWhy, IeltsReadingWhy, IeltsWritingEval, IeltsWritingFixCategory, IeltsWritingOutline, IeltsWritingTask, BuilderLength, BuilderLevel, BuilderPart, ChatFeedback, ChatMessage, Correction, ListenDrill, ListenLine, PhraseItem, Profile, PronunciationResult, PronWord, QuestionType, RetellResult, RetryResult, Upgrade } from './types';

const TONE = `You are "Coach Mia", a warm, encouraging English speaking coach for a Vietnamese learner (around B1–B2).
The learner knows a lot of vocabulary but struggles to USE it naturally and logically when speaking.
Always use short, simple English in explanations. Be kind and positive. Never shame mistakes.
Always reply with valid JSON only, exactly in the requested shape.`;

export function profileText(p: Profile): string {
  const lines = [
    p.name && `Name: ${p.name}`,
    p.job && `Job: ${p.job}`,
    p.city && `City: ${p.city}`,
    p.hobbies && `Hobbies: ${p.hobbies}`,
    p.goals && `Goals: ${p.goals}`,
    p.level && `English level: ${p.level}`,
    p.facts && `Facts about me: ${p.facts}`,
  ].filter(Boolean);
  return lines.length ? lines.join('\n') : '(The learner has not filled in a profile yet.)';
}

const str = (v: unknown, d = ''): string => (typeof v === 'string' ? v.trim() : d);
const arr = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);

function phraseList(v: unknown): PhraseItem[] {
  return arr<Record<string, unknown>>(v)
    .map((p) => ({ phrase: str(p?.phrase), meaning: str(p?.meaning), example: str(p?.example) }))
    .filter((p) => p.phrase);
}

// ---------- Daily question ----------
export interface QuestionResult {
  question: string;
  starters: string[];
}

// Trung (2026-11-26): daily questions mentioned "as a software engineer" far too often. Only bring the job
// in when the topic itself is about work or tech; otherwise the AI never sees it.
const WORK_TOPIC = /work|career|job|tech|software|engineer|coding|AI\b|office|interview|meeting/i;
const NO_JOB_RULE = `- Do NOT mention the learner's job, profession, coding, software or tech unless the topic itself is about work or tech. Never start with "As a ...". Keep it about everyday life, people, places, feelings, opinions and experiences anyone could talk about.`;

export const isWorkTopic = (topic: string) => WORK_TOPIC.test(topic);

/** The profile the AI sees for a topic: no job unless the topic is about work or tech. */
export function profileForTopic(p: Profile, topic: string): Profile {
  return WORK_TOPIC.test(topic) ? p : { ...p, job: '' };
}

export async function generateQuestion(cfg: GeminiConfig, fullProfile: Profile, topic: string, past: string[], seed = ''): Promise<QuestionResult> {
  const workTopic = WORK_TOPIC.test(topic);
  const profile: Profile = workTopic ? fullProfile : { ...fullProfile, job: '' };
  const jobRule = workTopic ? '' : `\n${NO_JOB_RULE}`;
  const prompt = seed
    ? `Learner profile:
${profileText(profile)}

Topic: ${topic}
Seed question: "${seed}"

Use the seed question as today's question. You may lightly personalise the wording to the learner's real life (city, hobbies), but keep the same meaning and the same kind of question, keep it 1–2 short sentences, easy B1 words, natural and casual like a Discord chat message. If it already fits, return it unchanged.${jobRule}

Also write 3 short "idea starters": hints (3–8 words each) that help the learner think of WHAT to say, based on their profile. Hints only, not full answers.

JSON shape: {"question": string, "starters": [string, string, string]}`
    : `Learner profile:
${profileText(profile)}

Topic: ${topic}

Write ONE conversation question that is clearly about this topic (use the profile only to personalise it, never to change the subject), like a friendly message someone would post in a casual Discord voice/text chat.
- Natural, casual, open-ended (not yes/no), 1–2 short sentences, easy B1 words.
- It should invite a personal opinion or story. Vary the angle from day to day.${jobRule}
- It must be clearly different from all of these past questions:
${past.length ? past.slice(-60).map((q) => `  - ${q}`).join('\n') : '  (none yet)'}

Also write 3 short "idea starters": hints (3–8 words each) that help the learner think of WHAT to say, based on their profile. Hints only, not full answers.

JSON shape: {"question": string, "starters": [string, string, string]}`;
  const r = await generateJSON<Record<string, unknown>>(cfg, 'question', TONE, [{ role: 'user', text: prompt }], seed ? 0.5 : 1.0);
  const question = str(r.question) || seed;
  if (!question) throw new Error('The AI did not return a question. Please try again.');
  return { question, starters: arr<string>(r.starters).map((s) => str(s)).filter(Boolean).slice(0, 3) };
}

// ---------- Upgrade my answer ----------
export async function upgradeAnswer(cfg: GeminiConfig, profile: Profile, question: string, answer: string): Promise<Upgrade> {
  const prompt = `Learner profile:
${profileText(profile)}

Question: ${question}
The learner's answer (may be a speech transcript with no punctuation): """${answer}"""

Help the learner say THEIR OWN idea more naturally. Keep their meaning, opinion and facts. Do not invent a different opinion.
1. "natural": rewrite it as a natural SPOKEN answer at B2–C1 level, 70–130 words, using the structure Point → Reason → Example → Wrap-up. Sound like a real person talking on Discord (contractions, friendly), not an essay. If the learner gave no example, write a short, general one that fits their profile, and never invent specific events, dates or numbers.
2. "structure": the same answer split into its 4 parts (each part is the exact sentence(s) from "natural").
3. "phrases": 3–5 useful natural phrases or linking words that appear WORD-FOR-WORD in "natural" (e.g. "the thing is", "on top of that", "to be honest"). Skip basic linkers like "for example", "because", "and", "so"; prefer natural spoken chunks a B1 learner would not use yet. For each: short simple meaning and a new short example sentence.
4. "corrections": 2–3 gentle corrections of real mistakes or unnatural parts from the learner's answer: "original" (their words), "better" (more natural), "why" (one short simple sentence). If there are few mistakes, point out a more natural word choice.
5. "encouragement": one warm sentence praising something specific they did well.

JSON shape: {"natural": string, "structure": {"point": string, "reason": string, "example": string, "wrapUp": string}, "phrases": [{"phrase": string, "meaning": string, "example": string}], "corrections": [{"original": string, "better": string, "why": string}], "encouragement": string}`;
  const r = await generateJSON<Record<string, unknown>>(cfg, 'upgrade', TONE, [{ role: 'user', text: prompt }], 0.7);
  const natural = str(r.natural);
  if (!natural) throw new Error('The AI did not return an upgraded answer. Please try again.');
  const s = (r.structure || {}) as Record<string, unknown>;
  return {
    natural,
    structure: { point: str(s.point), reason: str(s.reason), example: str(s.example), wrapUp: str(s.wrapUp ?? s.wrap_up) },
    phrases: phraseList(r.phrases).slice(0, 5),
    corrections: arr<Record<string, unknown>>(r.corrections)
      .map((c): Correction => ({ original: str(c?.original), better: str(c?.better), why: str(c?.why) }))
      .filter((c) => c.better)
      .slice(0, 3),
    encouragement: str(r.encouragement),
  };
}

// ---------- Say it again ----------
export async function scoreRetry(
  cfg: GeminiConfig,
  question: string,
  natural: string,
  phrases: string[],
  attempt: string,
  structure = 'Point, Reason, Example, Wrap-up',
  task = 'retry',
): Promise<RetryResult> {
  const prompt = `Question: ${question}
Model answer the learner studied: """${natural}"""
Target phrases: ${JSON.stringify(phrases)}
The learner's new attempt WITHOUT looking (may be a speech transcript): """${attempt}"""

Check which target phrases they used (allow small variations, e.g. tense or a missing word). Score 0–100 for how natural, fluent and well-structured (${structure}) the attempt is, being encouraging.
Give ONE practical tip for sounding more fluent (fewer fillers, better linking, clearer structure) and one short specific praise.

JSON shape: {"used": [string], "missed": [string], "score": number, "tip": string, "praise": string}`;
  const r = await generateJSON<Record<string, unknown>>(cfg, task, TONE, [{ role: 'user', text: prompt }], 0.4);
  const score = Math.max(0, Math.min(100, Math.round(Number(r.score) || 0)));
  return {
    attempt,
    used: arr<string>(r.used).map((x) => str(x)).filter(Boolean),
    missed: arr<string>(r.missed).map((x) => str(x)).filter(Boolean),
    score,
    tip: str(r.tip),
    praise: str(r.praise),
  };
}

// ---------- Answer builder (prompts by EL, tested Nov 16, 2026) ----------
export const QUESTION_TYPES: { type: QuestionType; label: string; hint: string; emoji: string }[] = [
  { type: 'Opinion', label: 'Opinion', hint: 'Is X good or bad?', emoji: '💭' },
  { type: 'Experience', label: 'Experience', hint: 'Tell me about a time…', emoji: '📖' },
  { type: 'Compare', label: 'Compare', hint: 'A or B?', emoji: '⚖️' },
  { type: 'Describe', label: 'Describe', hint: 'What is X like?', emoji: '🖼️' },
  { type: 'Hypothetical', label: 'What would you do', hint: 'What would you do if…?', emoji: '🔮' },
  { type: 'Small talk', label: 'Small talk', hint: 'Light everyday chat', emoji: '☕' },
];

/** Default answer structure per question type (used if the AI leaves "slots" out). */
export const DEFAULT_SLOTS: Record<QuestionType, string[]> = {
  Opinion: ['Stance', 'Reason', 'Example', 'Wrap-up'],
  Experience: ['Situation', 'What happened', 'How I felt', 'Lesson'],
  Compare: ['Both sides', 'My pick', 'Why'],
  Describe: ['Overview', 'Detail 1', 'Detail 2', 'Why it matters'],
  Hypothetical: ['My choice', 'Reason', 'My plan'],
  'Small talk': ['Quick answer', 'A bit more', 'Question back'],
};

// ~130 wpm; 120s = "Extended" (about 250-300 words).
export const LENGTH_WORDS: Record<BuilderLength, number> = { 20: 50, 30: 70, 45: 110, 60: 140, 90: 220, 120: 270 };
export const LENGTH_LABEL: Record<BuilderLength, string> = { 20: '20s', 30: '30s', 45: '45s', 60: '1 min', 90: '90s', 120: 'Extended' };
export const lengthText = (s: BuilderLength) => (s === 120 ? 'Extended (2 min)' : s === 60 ? '~1 min' : `~${s}s`);

/**
 * Longer answers get more parts (EL/ES, Nov 17): 90s+ = 2 reasons + 2 short examples + a personal touch
 * before the wrap-up; Extended (120s) also adds a short counterpoint ("On the other hand…").
 */
export function expandSlots(slots: string[], seconds: BuilderLength): string[] {
  if (seconds < 90 || slots.length < 2) return slots;
  const body = slots.slice(0, -1);
  const last = slots[slots.length - 1];
  const out: string[] = [];
  const hasReason = body.includes('Reason');
  const hasExample = body.includes('Example');
  for (const s of body) {
    out.push(s);
    if (s === 'Example') out.push('Reason 2', 'Example 2');
    if (s === 'Reason' && !hasExample) out.push('Example', 'Reason 2', 'Example 2');
  }
  if (!hasReason && !hasExample) out.push('Second point', 'Short example');
  out.push('Personal touch');
  if (seconds >= 120) out.push('On the other hand');
  out.push(last);
  return out;
}

/** "➕ Another angle": rotate the stance between versions. */
const STANCES = ['disagree', 'it depends', 'agree'] as const;
export function nextStance(used: (string | undefined)[]): string {
  return STANCES.find((s) => !used.includes(s)) || STANCES[used.length % STANCES.length];
}
const LEVEL_TEXT: Record<BuilderLevel, string> = { Simple: 'Simple (B1)', Natural: 'Natural (B2)', Fluent: 'Fluent (C1)' };

export interface BuilderQuestion {
  question: string;
  slots: string[];
}

export async function builderQuestion(cfg: GeminiConfig, profile: Profile, topic: string, qtype: QuestionType, past: string[]): Promise<BuilderQuestion> {
  const prompt = `Learner profile:
${profileText(profile)}

Topic: ${topic}
Question type: ${qtype}

Write ONE casual conversation question of this type, like a friendly message in a Discord voice chat.
- It must clearly be about the topic; use the profile only to personalise it.
- It must truly match the question type: Opinion = is X good/bad, should X happen; Experience = tell me about a time; Compare = A or B; Describe = what is X like; Hypothetical = what would you do if; Small talk = light everyday chat.
- 1-2 short sentences, easy B1 words, open-ended (not yes/no).
- Clearly different from these past questions: ${past.length ? past.slice(-40).map((q) => `"${q}"`).join('; ') : '(none yet)'}
Also return "slots": the answer structure for this question type, in order:
- Opinion: ["Stance","Reason","Example","Wrap-up"]
- Experience: ["Situation","What happened","How I felt","Lesson"]
- Compare: ["Both sides","My pick","Why"]
- Describe: ["Overview","Detail 1","Detail 2","Why it matters"]
- Hypothetical: ["My choice","Reason","My plan"]
- Small talk: ["Quick answer","A bit more","Question back"]
JSON shape: {"question": string, "slots": [string]}`;
  const r = await generateJSON<Record<string, unknown>>(cfg, 'builder-question', TONE, [{ role: 'user', text: prompt }], 1.0);
  const question = str(r.question);
  if (!question) throw new Error('The AI did not return a question. Please try again.');
  const slots = arr<string>(r.slots).map((x) => str(x)).filter(Boolean).slice(0, 5);
  return { question, slots: slots.length >= 2 ? slots : DEFAULT_SLOTS[qtype] };
}

export interface IdeaRow {
  slot: string;
  options: string[];
}

export async function builderIdeas(cfg: GeminiConfig, profile: Profile, qtype: QuestionType, question: string, slots: string[]): Promise<IdeaRow[]> {
  const prompt = `Learner profile:
${profileText(profile)}

Question (${qtype}): ${question}
Answer parts: ${JSON.stringify(slots)}

For EACH answer part, give 4 short idea options the learner can tap (3-8 words each, plain English, no full sentences).
- Options must be meaningfully different (e.g. for a stance: agree, disagree, it depends, mixed).
- Make at least 2 options per part fit the learner's real life from the profile; never state invented specific events, dates or numbers.
- Use everyday words a B1 learner already knows passively.
JSON shape: {"rows": [{"slot": string, "options": [string, string, string, string]}]}`;
  const r = await generateJSON<Record<string, unknown>>(cfg, 'builder-ideas', TONE, [{ role: 'user', text: prompt }], 0.9);
  const rows = arr<Record<string, unknown>>(r.rows).map((x) => ({ slot: str(x?.slot), options: arr<string>(x?.options).map((o) => str(o)).filter(Boolean).slice(0, 5) }));
  // Keep the slot order we asked for; match rows by name, then by position.
  const out = slots.map((slot, i) => {
    const row = rows.find((x) => x.slot.toLowerCase() === slot.toLowerCase()) || rows[i];
    return { slot, options: row?.options || [] };
  });
  if (!out.some((x) => x.options.length)) throw new Error('The AI did not return any ideas. Please try again.');
  return out;
}

export interface BuilderAnswer {
  answer: string;
  parts: BuilderPart[];
  phrases: PhraseItem[];
  /** slot -> the idea actually used (the learner's picks, or what the AI chose). */
  ideas: Record<string, string>;
  /** The answer parts used (longer answers add parts, see expandSlots). */
  slots: string[];
}

/** Where the ideas come from: the learner's picks, the AI (auto-pick), or the daily question's idea starters. */
export type IdeaSource = 'picked' | 'auto' | 'starters';

/** Guess the question type from its wording (no AI call); Opinion when unsure. */
export function inferQuestionType(q: string): QuestionType {
  const t = q.toLowerCase();
  if (/\b(what would you|would you rather|if you (could|had|were|won)|imagine)\b/.test(t)) return 'Hypothetical';
  if (/\b(tell me about a time|have you ever|the last time|a time when|what happened when|describe a time)\b/.test(t)) return 'Experience';
  if (/\b(prefer|which is better|which do you|\bvs\.?\b|better:)/.test(t)) return 'Compare';
  if (/\b(what('s| is| are) .{1,40} like|describe)\b/.test(t)) return 'Describe';
  if (/\b(do you think|should|is it|are .{1,30} (good|bad)|agree|opinion|worth it|overrated|replace)\b/.test(t)) return 'Opinion';
  if (/\b(how was your|what are you up to|weekend|any plans|how's your)\b/.test(t)) return 'Small talk';
  return 'Opinion';
}

export async function builderAnswer(
  cfg: GeminiConfig,
  profile: Profile,
  qtype: QuestionType,
  question: string,
  slots: string[],
  picks: Record<string, string>,
  level: BuilderLevel,
  seconds: BuilderLength,
  source: IdeaSource = 'picked',
  more: { earlier?: string[]; stance?: string } = {},
): Promise<BuilderAnswer> {
  // Longer answers: extra parts on top of the learner's / default parts.
  const baseSlots = slots;
  slots = expandSlots(slots, seconds);
  const extra = slots.filter((s) => !baseSlots.includes(s));
  const wantIdeas = source !== 'picked' || extra.length > 0;
  const lengthLines = [
    seconds >= 90 ? 'Give 2 reasons and 2 short examples, and add a short personal touch before the wrap-up.' : '',
    seconds >= 120 ? 'Also include a short counterpoint ("On the other hand…") before the wrap-up. Do not pad: every part adds a new idea.' : '',
    source === 'picked' && extra.length ? `For the extra parts (${extra.join(', ')}), add a closely related idea of your own that fits the picked ones.` : '',
  ].filter(Boolean).join('\n');
  const earlier = (more.earlier || []).filter((t) => t.trim());
  const versionLines = earlier.length
    ? `Write a NEW version with a different angle or stance and different phrases from these: ${earlier.map((t, i) => `\nVersion ${i + 1}: "${t.slice(0, 900)}"`).join('')}\n${more.stance ? `Stance for this version: ${more.stance} (if the question has no stance, take a clearly different angle). ` : ''}Do not reuse the phrases or examples above.`
    : more.stance ? `Stance for this version: ${more.stance}.` : '';
  // Ideas line by source (EL's notes, Nov 17): picked ideas, idea starters, or the AI chooses (saves the ideas call).
  const ideasLine =
    source === 'auto'
      ? 'The learner skipped picking ideas. For each answer part, choose one natural, realistic idea that fits their profile; still never invent specific events, dates or numbers.'
      : source === 'starters'
        ? `The learner was given these idea starters: ${JSON.stringify(picks)}\nThe learner did not pick ideas. Choose the most natural stance yourself and build the answer from the idea starters given.`
        : `The learner picked these ideas (part -> idea): ${JSON.stringify(picks)}`;
  const prompt = `Learner profile:
${profileText(profile)}

Question (${qtype}): ${question}
Answer parts in order: ${JSON.stringify(slots)}
${ideasLine}
Level: ${LEVEL_TEXT[level]}. Target length: about ${seconds} seconds of speech (~${LENGTH_WORDS[seconds]} words, about 130 words per minute).${seconds >= 90 ? ` Length matters: write ${LENGTH_WORDS[seconds]} words in total (at least ${Math.round(LENGTH_WORDS[seconds] * 0.85)}), about ${Math.round(LENGTH_WORDS[seconds] / slots.length)} words (2-3 sentences) for each part.` : ''}${lengthLines ? `\n${lengthLines}` : ''}${versionLines ? `\n${versionLines}` : ''}

Write a natural SPOKEN answer, like a real person on Discord (contractions, friendly), built ONLY from ${source === 'picked' ? 'the picked ideas' : 'these ideas'}, in the order of the answer parts. Do not add new opinions, events, dates or numbers; you may add small natural connecting words and a general example.
Level guide: Simple = short sentences, B1 words; Natural = B2, a few idioms; Fluent = C1, varied linking and idioms.
Then:
- "parts": the answer split into the answer parts (exact sentences from "answer"): one entry for EACH answer part, in this exact order, every part with text.
- "phrases": 3-5 natural spoken chunks that appear WORD-FOR-WORD in "answer". Skip basic linkers (for example, because, and, so, but). Each with a short simple meaning and a new short example.${wantIdeas ? '\n- "ideas": for each answer part, the idea you used, as a short label (3-8 plain words).' : ''}
JSON shape: {"answer": string, "parts": [{"slot": string, "text": string}], "phrases": [{"phrase": string, "meaning": string, "example": string}]${wantIdeas ? ', "ideas": {"<part>": string}' : ''}}`;
  let r = await generateJSON<Record<string, unknown>>(cfg, 'builder-answer', TONE, [{ role: 'user', text: prompt }], 0.7);
  // Long answers: the model tends to stop early. One follow-up if it is far too short or skipped parts.
  if (seconds >= 90) {
    const n = str(r.answer).split(/\s+/).filter(Boolean).length;
    const got = new Set(arr<Record<string, unknown>>(r.parts).map((p) => str(p?.slot).toLowerCase()));
    const missing = slots.filter((s) => !got.has(s.toLowerCase()));
    if (n && (n < LENGTH_WORDS[seconds] * 0.75 || missing.length)) {
      try {
        const fix = await generateJSON<Record<string, unknown>>(cfg, 'builder-answer', TONE, [
          { role: 'user', text: prompt },
          { role: 'model', text: JSON.stringify(r) },
          { role: 'user', text: `Too short: ${n} words${missing.length ? ` and these parts are missing: ${missing.join(', ')}` : ''}. Rewrite it to about ${LENGTH_WORDS[seconds]} words (at least ${Math.round(LENGTH_WORDS[seconds] * 0.85)}), with every answer part in order (${slots.join(', ')}), 2-3 sentences each. Same rules, same JSON shape.` },
        ], 0.7);
        if (str(fix.answer).split(/\s+/).length > n) r = fix;
      } catch { /* keep the first answer */ }
    }
  }
  const answer = str(r.answer);
  if (!answer) throw new Error('The AI did not return a model answer. Please try again.');
  const parts = arr<Record<string, unknown>>(r.parts).map((p) => ({ slot: str(p?.slot), text: str(p?.text) })).filter((p) => p.text);
  // Only keep phrases that really appear in the answer, so the highlight and the scoring line up.
  const low = answer.toLowerCase();
  const all = phraseList(r.phrases);
  const exact = all.filter((p) => low.includes(p.phrase.toLowerCase().replace(/[.,!?…"']+$/, '')));
  const rawIdeas = r.ideas && typeof r.ideas === 'object' && !Array.isArray(r.ideas) ? (r.ideas as Record<string, unknown>) : {};
  const ideaFor = (slot: string) => str(rawIdeas[slot]) || str(Object.entries(rawIdeas).find(([k]) => k.toLowerCase() === slot.toLowerCase())?.[1]);
  const ideas = Object.fromEntries(slots.map((s) => [s, (source === 'picked' && picks[s]) || ideaFor(s)]).filter(([, v]) => v));
  return { answer, parts, phrases: (exact.length ? exact : all).slice(0, 5), ideas, slots };
}

// ---------- Listen tab (prompts by EL, tested Nov 16, 2026) ----------
export const LISTEN_LENGTHS: Record<number, number> = { 45: 110, 75: 190, 120: 300 };

export async function listenDrill(cfg: GeminiConfig, profile: Profile, topic: string, level: BuilderLevel, seconds = 75, past: string[] = []): Promise<ListenDrill> {
  const words = LISTEN_LENGTHS[seconds] || 190;
  const prompt = `Learner profile:
${profileText(profile)}

Topic: ${topic}
Level: ${LEVEL_TEXT[level]}

Write a short, natural spoken dialogue (about ${seconds} seconds, ~${words} words) between two friends, Alex and Sam, chatting casually like on a Discord voice call. It must clearly be about the topic.
- Real spoken English: contractions, short turns, reactions ("Oh nice", "Wait, really?"), 1-2 common idioms or phrasal verbs.
- About 9 turns (8-10), taking turns Alex, Sam, Alex... No narration, no names inside the lines.
- Level guide: Simple = B1 words, short sentences; Natural = B2; Fluent = C1, faster-sounding, more idioms.${past.length ? `\n- Make it clearly different from these earlier dialogues: ${past.slice(-10).map((t) => `"${t}"`).join('; ')}` : ''}
Then:
- "questions": 3 multiple-choice questions (4 options, one correct, "answer" = index 0-3): one about the main idea, one about a detail, one about a speaker's feeling or opinion. The answer must be clear from the audio alone.
- "dictation": ONE key sentence copied WORD-FOR-WORD from a line, 8-14 words.
- "keyIdeas": 3-4 short key ideas that are clearly stated in the lines (no guesses), for scoring a retell.
- "phrases": 3-4 natural spoken chunks that appear WORD-FOR-WORD in the lines (skip basic linkers), each with a simple meaning and a new short example.
JSON shape: {"title": string, "lines": [{"speaker": "Alex"|"Sam", "text": string}], "questions": [{"q": string, "options": [string,string,string,string], "answer": number}], "dictation": string, "keyIdeas": [string], "phrases": [{"phrase": string, "meaning": string, "example": string}]}`;
  const r = await generateJSON<Record<string, unknown>>(cfg, 'listen-drill', TONE, [{ role: 'user', text: prompt }], 0.9);
  const lines: ListenLine[] = arr<Record<string, unknown>>(r.lines)
    .map((l, i) => ({ speaker: (/sam/i.test(str(l?.speaker)) ? 'Sam' : /alex/i.test(str(l?.speaker)) ? 'Alex' : i % 2 ? 'Sam' : 'Alex') as ListenLine['speaker'], text: str(l?.text) }))
    .filter((l) => l.text);
  if (lines.length < 3) throw new Error('The AI did not return a dialogue. Please try again.');
  const questions = arr<Record<string, unknown>>(r.questions)
    .map((q) => {
      const options = arr<string>(q?.options).map((o) => str(o)).filter(Boolean).slice(0, 4);
      const answer = Math.round(Number(q?.answer));
      return { q: str(q?.q ?? q?.question), options, answer: answer >= 0 && answer < options.length ? answer : 0 };
    })
    .filter((q) => q.q && q.options.length >= 2)
    .slice(0, 3);
  const all = lines.map((l) => l.text).join(' ');
  let dictation = str(r.dictation);
  // The dictation sentence must really be in the audio; otherwise use the longest line that fits.
  const flat = (t: string) => t.toLowerCase().replace(/[^a-z0-9' ]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!dictation || !flat(all).includes(flat(dictation))) {
    const cands = lines.flatMap((l) => l.text.match(/[^.!?]+[.!?]*/g) || []).map((x) => x.trim()).filter((x) => { const n = x.split(/\s+/).length; return n >= 6 && n <= 16; });
    dictation = cands.sort((a, b) => b.length - a.length)[0] || lines[0].text;
  }
  const low = all.toLowerCase();
  const ph = phraseList(r.phrases);
  const exact = ph.filter((p) => low.includes(p.phrase.toLowerCase().replace(/[.,!?…"']+$/, '')));
  return {
    title: str(r.title) || 'Listening drill',
    lines,
    questions,
    dictation,
    keyIdeas: arr<string>(r.keyIdeas).map((x) => str(x)).filter(Boolean).slice(0, 4),
    phrases: (exact.length ? exact : ph).slice(0, 4),
  };
}

export async function scoreRetell(cfg: GeminiConfig, drill: ListenDrill, retell: string): Promise<RetellResult> {
  const prompt = `Dialogue the learner heard:
${drill.lines.map((l) => `${l.speaker}: ${l.text}`).join('\n')}
Key ideas: ${JSON.stringify(drill.keyIdeas)}
Target phrases: ${JSON.stringify(drill.phrases.map((p) => p.phrase))}
The learner's 60-second retell (speech transcript, may have no punctuation): """${retell}"""

Score the retell kindly. Count which key ideas they covered (meaning matters, not exact words) and which target phrases they used (allow small variations).
Give ONE practical fluency tip and one short specific praise about something actually visible in the transcript (never claim things you cannot know, like how long or smoothly they spoke). Score 0 ideas covered means a score under 30. Then write a 4-sentence model retell in simple natural spoken English (third person: "Alex and Sam were talking about...") that the learner can shadow.
JSON shape: {"ideasCovered": [string], "ideasMissed": [string], "phrasesUsed": [string], "score": number (0-100), "tip": string, "praise": string, "modelRetell": string}`;
  const r = await generateJSON<Record<string, unknown>>(cfg, 'listen-retell', TONE, [{ role: 'user', text: prompt }], 0.4);
  const list = (v: unknown) => arr<string>(v).map((x) => str(x)).filter(Boolean);
  return {
    retell,
    ideasCovered: list(r.ideasCovered),
    ideasMissed: list(r.ideasMissed),
    phrasesUsed: list(r.phrasesUsed),
    score: Math.max(0, Math.min(100, Math.round(Number(r.score) || 0))),
    tip: str(r.tip),
    praise: str(r.praise),
    modelRetell: str(r.modelRetell),
  };
}

// ---------- Conversation practice ----------
function chatSystem(profile: Profile, topic: string, question: string, phrases: string[]): string {
  return `${TONE}

You are now role-playing a friendly person chatting with the learner in a casual Discord voice channel.
Learner profile:
${profileText(profile)}

Today's topic: ${topic}
Today's question: ${question}
Phrases the learner is practising: ${phrases.length ? phrases.join('; ') : '(none yet)'}

Rules for each reply:
- "reply": 1–3 short, natural, casual sentences (like a real Discord friend). React to what they said, share a tiny bit about yourself, then ask ONE natural follow-up question. Use B1–B2 words. No lists, no lectures.
- "nudge": optional, very short tip (max 15 words) encouraging the learner to try one of the practice phrases in their next message, or "" if not needed. Do not nudge every time.
JSON shape: {"reply": string, "nudge": string}`;
}

function toTurns(messages: ChatMessage[]): GeminiTurn[] {
  const turns: GeminiTurn[] = messages.map((m) => ({ role: m.role, text: m.text }));
  // Gemini expects the conversation to start with a user turn.
  if (!turns.length || turns[0].role !== 'user') turns.unshift({ role: 'user', text: "Hey! Let's chat." });
  return turns;
}

export async function chatReply(
  cfg: GeminiConfig,
  profile: Profile,
  topic: string,
  question: string,
  phrases: string[],
  messages: ChatMessage[],
): Promise<ChatMessage> {
  const turns = toTurns(messages);
  if (!messages.length) turns[0].text = "Hey! Start our chat: greet me casually and ask me today's question in your own words.";
  const r = await generateJSON<Record<string, unknown>>(cfg, messages.length ? 'chat' : 'chat-start', chatSystem(profile, topic, question, phrases), turns, 0.9);
  const reply = str(r.reply);
  if (!reply) throw new Error('Your chat partner went quiet. Please try again.');
  return { role: 'model', text: reply, nudge: str(r.nudge) || undefined };
}

export async function chatFeedback(cfg: GeminiConfig, topic: string, phrases: string[], messages: ChatMessage[]): Promise<ChatFeedback> {
  const transcript = messages.map((m) => `${m.role === 'user' ? 'Learner' : 'Partner'}: ${m.text}`).join('\n');
  const prompt = `Topic: ${topic}
Practice phrases: ${JSON.stringify(phrases)}
Chat transcript:
${transcript}

Give brief, warm feedback on the LEARNER's messages only.
JSON shape: {"summary": string (1–2 sentences), "goodPoints": [2 short strings], "improve": [2 short strings, each with a concrete better way to say something they said], "phrasesUsed": [practice phrases they actually used]}`;
  const r = await generateJSON<Record<string, unknown>>(cfg, 'chat-feedback', TONE, [{ role: 'user', text: prompt }], 0.5);
  return {
    summary: str(r.summary),
    goodPoints: arr<string>(r.goodPoints).map((x) => str(x)).filter(Boolean),
    improve: arr<string>(r.improve).map((x) => str(x)).filter(Boolean),
    phrasesUsed: arr<string>(r.phrasesUsed).map((x) => str(x)).filter(Boolean),
  };
}

// ---------- Phrase review ----------
export interface ReviewResult {
  ok: boolean;
  feedback: string;
  better: string;
}

export async function checkSentence(cfg: GeminiConfig, phrase: string, meaning: string, sentence: string): Promise<ReviewResult> {
  const prompt = `Target phrase: "${phrase}" (meaning: ${meaning})
The learner's own sentence: """${sentence}"""

Did they use the phrase correctly and naturally (small grammar slips are OK if the phrase itself is used correctly)?
JSON shape: {"ok": boolean, "feedback": string (1–2 short, kind sentences), "better": string (a more natural version of their sentence using the phrase)}`;
  const r = await generateJSON<Record<string, unknown>>(cfg, 'review', TONE, [{ role: 'user', text: prompt }], 0.3);
  return { ok: r.ok === true || r.ok === 'true', feedback: str(r.feedback), better: str(r.better) };
}

export async function testKey(cfg: GeminiConfig): Promise<string> {
  const r = await generateJSON<Record<string, unknown>>(cfg, 'ping', 'Reply with JSON only.', [{ role: 'user', text: 'Say hello to an English learner in 5 words. JSON shape: {"message": string}' }], 0.5);
  return str(r.message) || 'Connected!';
}

// ---------- Pronunciation (audio) ----------
/** 1 = same word, 0 = nothing in common (Levenshtein). */
function similarity(a: string, b: string): number {
  if (a === b) return 1;
  if (!a.length || !b.length) return 0;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return 1 - prev[b.length] / Math.max(a.length, b.length);
}
export const PRON_ISSUES = ['final-consonant', 'th', 's-sh', 'stress', 'vowel', 'other'] as const;

/**
 * Pronunciation, fluency and rhythm feedback from the learner's own recording (Gemini inline audio).
 * `expected` = the text they were trying to say (shadowing / builder model answer), if any;
 * `transcript` = what Chrome speech recognition heard (a hint only; it auto-corrects a lot).
 * One call returns: score, short notes, 3–5 problem words, ONE rhythm/linking tip, fillers, long pauses, WPM.
 */
export async function pronunciationCheck(
  cfg: GeminiConfig,
  audio: { mimeType: string; data: string; seconds: number; measured?: { pauses: number; longestPause: number; speechSeconds: number } },
  opts: { expected?: string; transcript?: string; context?: string; accent?: 'US' | 'UK' },
): Promise<PronunciationResult> {
  const accent = opts.accent === 'UK' ? 'UK' : 'US';
  const accentName = accent === 'UK' ? 'British (UK)' : 'American (US)';
  const prompt = `You are listening to a recording of a Vietnamese learner of English (B1–B2) speaking${opts.context ? ` (${opts.context})` : ''}.
${opts.expected ? `They were trying to say: """${opts.expected.slice(0, 1500)}"""` : 'They were answering freely (no script).'}
${opts.transcript ? `Browser speech recognition heard (a rough hint only: it auto-corrects mistakes and drops fillers, so trust the AUDIO, not this text): """${opts.transcript.slice(0, 1500)}"""` : ''}
The recording is about ${Math.round(audio.seconds)} seconds long.
The learner is copying a standard ${accentName} accent: judge sounds against that accent and write every tip and IPA for it.

Step 1 – transcribe EXACTLY what you hear, word for word, including every hesitation (um, uh, er) and filler phrase (like, you know, I mean). Use normal spelling.
Step 2 – coach their pronunciation. Prioritise the problems Vietnamese speakers typically have:
1. dropped or swallowed FINAL consonants and endings (-s, -ed, -k, -t, -nths: "asked" said as "ask", "months" as "mon"),
2. "th" said as t/d/s/z ("think" as "tink", "three" as "tree", "the" as "de"),
3. s vs sh confusion (see/she, sort/short),
4. wrong WORD STRESS and flat sentence intonation.
Only report problems you clearly hear in THIS audio. Do not invent problems, do not repeat these examples unless you really hear them, and never comment on grammar or word choice.

Rules:
- "words": the 3 to 5 most useful problem words (fewer if the speech was good; never more than 5). "word" = the word they MEANT, spelled correctly (if the hint or your transcript contains the mispronounced form, e.g. "tree" for three or "ask" for asked, still give the intended word). For each: "heard" = roughly what it sounded like (simple spelling), "issue" = one of ${JSON.stringify(PRON_ISSUES)}, "tip" = ONE short, simple, practical tip for that word (max 14 words; show stress with capitals, e.g. "de-VEL-op"), "ipa" = standard ${accent} IPA of the word.
- "rhythmTip": ONE linking/rhythm tip for the whole answer using a phrase they actually said (e.g. "want to → wanna", "a lot of → a-lo-dəv"). Max 20 words.
- "wellDone": one specific thing they did well (max 15 words).
- "clarity", "intonation", "pace": one short sentence each (max 14 words).
- "fillers": counts of every hesitation/filler you transcribed, e.g. {"um": 2, "uh": 1, "like": 1, "you know": 1}. Count "like"/"so" only when used as a filler. {} if none.
- "longPauses": number of silent gaps longer than 1.5 seconds between words (ignore silence at the very start and end). "longestPause": the longest gap in seconds (0 if none).
- "wpm": speaking speed in words per minute if you can estimate it, else 0.
- "score": 0–100 overall pronunciation (85+ very clear, 70–84 clear with a few slips, 50–69 understandable but effortful, under 50 hard to understand). If there is no speech: score 0, empty lists.
Keep every note short and kind: this is coaching, not a wall of red.
JSON shape: {"transcript": string, "fillers": {"<filler>": number}, "longPauses": number, "longestPause": number, "wpm": number, "score": number, "clarity": string, "intonation": string, "pace": string, "words": [{"word": string, "heard": string, "issue": string, "tip": string, "ipa": string}], "rhythmTip": string, "wellDone": string}`;
  const turns: GeminiTurn[] = [{ role: 'user', text: prompt, audio: { mimeType: audio.mimeType, data: audio.data } }];
  const r = await generateJSON<Record<string, unknown>>(cfg, 'pronunciation', TONE, turns, 0.2);
  const n = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  const fillers: Record<string, number> = {};
  const rawF = r.fillers && typeof r.fillers === 'object' && !Array.isArray(r.fillers) ? (r.fillers as Record<string, unknown>) : {};
  for (const [k, v] of Object.entries(rawF)) {
    const key = k.toLowerCase().replace(/[^a-z ]/g, '').trim();
    const c = Math.max(0, Math.round(n(v)));
    if (key && c) fillers[key] = (fillers[key] || 0) + c;
  }
  // Models sometimes return the word as it sounded ("tink"); map it back to the word the learner meant
  // using the script / speech-recognition hint (which spells words correctly).
  const hintWords = Array.from(new Set(`${opts.expected || ''} ${opts.transcript || ''}`.toLowerCase().match(/[a-z']+/g) || []));
  const fixWord = (w: string): string => {
    const k = w.toLowerCase();
    if (!hintWords.length || hintWords.includes(k)) return w;
    let best = '', bestSim = 0;
    for (const h of hintWords) { const sim = similarity(k, h); if (sim > bestSim) { best = h; bestSim = sim; } }
    return bestSim >= 0.6 ? best : w;
  };
  const seen = new Set<string>();
  const words: PronWord[] = arr<Record<string, unknown>>(r.words)
    .map((w) => ({
      word: fixWord(str(w?.word).replace(/^[^\p{L}']+|[^\p{L}']+$/gu, '')),
      heard: str(w?.heard),
      issue: (PRON_ISSUES as readonly string[]).includes(str(w?.issue)) ? str(w?.issue) : 'other',
      tip: str(w?.tip),
      ipa: str(w?.ipa).replace(/^\/|\/$/g, ''),
    }))
    // A "th" problem reported on a word with no "th" is the heard form ("tree", "tink"): restore it.
    .map((w) => {
      if (w.issue !== 'th' || /th/i.test(w.word) || !/^[td]/i.test(w.word)) return w;
      const fixed = w.word.replace(/^[td]/i, 'th');
      // Only when the repaired word was really said/meant (so "to"/"do" never become "tho").
      return hintWords.includes(fixed.toLowerCase()) ? { ...w, heard: w.heard || w.word, word: fixed } : w;
    })
    .filter((w) => w.word && w.tip && !seen.has(w.word.toLowerCase()) && seen.add(w.word.toLowerCase()))
    .slice(0, 5);
  const transcript = str(r.transcript) || opts.transcript || '';
  // Pauses and speed: measured from the waveform when possible (models are poor at timing silence).
  const m = audio.measured;
  const fillerWords = Object.values(fillers).reduce((a, b) => a + b, 0);
  const spoken = transcript.split(/\s+/).filter((w) => /[a-z]/i.test(w)).length - fillerWords;
  const rawWpm = m && m.speechSeconds >= 3 && spoken > 3 ? Math.round((spoken / m.speechSeconds) * 60) : 0;
  const measuredWpm = rawWpm >= 40 && rawWpm <= 260 ? rawWpm : 0; // outside this range the measurement is not trustworthy
  const wpm = measuredWpm || Math.round(n(r.wpm));
  return {
    score: Math.max(0, Math.min(100, Math.round(n(r.score)))),
    transcript,
    clarity: str(r.clarity),
    intonation: str(r.intonation),
    pace: str(r.pace),
    wpm: wpm > 20 && wpm < 400 ? wpm : undefined,
    fillers,
    fillerTotal: Object.values(fillers).reduce((a, b) => a + b, 0),
    longPauses: m ? m.pauses : Math.max(0, Math.round(n(r.longPauses))),
    longestPause: m ? (m.longestPause || undefined) : n(r.longestPause) > 0 ? Math.round(n(r.longestPause) * 10) / 10 : undefined,
    words,
    rhythmTip: str(r.rhythmTip),
    wellDone: str(r.wellDone),
    seconds: audio.seconds,
    createdAt: Date.now(),
  };
}

// ---------- Replay + Learn highlighted words (EL's prompts, see learnPrompts.ts) ----------
const LEVELS: UsageLevel[] = ['natural', 'understandable', 'off'];
const level = (v: unknown): UsageLevel => (LEVELS.includes(v as UsageLevel) ? (v as UsageLevel) : 'off');

export interface WordCheck { used: boolean; level: UsageLevel; feedback: string; betterSentence: string }

/** Grade a spoken/typed sentence that should use `phrase` on 3 levels (natural / understandable / off). */
export async function checkWordUsage(cfg: GeminiConfig, phrase: string, meaning: string, sentence: string): Promise<WordCheck> {
  const r = await generateJSON<Record<string, unknown>>(cfg, 'wordcheck', TONE, [{ role: 'user', text: LP.checkWordUsagePrompt(phrase, meaning, sentence) }], 0.4);
  return { used: r.used === true || r.used === 'true', level: level(r.level), feedback: str(r.feedback), betterSentence: str(r.betterSentence) };
}

export async function compareAnswers(cfg: GeminiConfig, question: string, oldAnswer: string, newAnswer: string, bank: string[], targets: string[]): Promise<LP.CompareResult> {
  const r = await generateJSON<Record<string, unknown>>(cfg, 'compare', TONE, [{ role: 'user', text: LP.compareAnswersPrompt(question, oldAnswer, newAnswer, bank.slice(0, 80), targets) }], 0.4);
  const sc = (r.score || {}) as Record<string, unknown>;
  const clamp10 = (v: unknown) => Math.max(1, Math.min(10, Math.round(Number(v) || 5)));
  const tg = arr<Record<string, unknown>>(r.targets);
  return {
    improved: arr<unknown>(r.improved).map((x) => str(x)).filter(Boolean).slice(0, 3),
    fixNext: str(r.fixNext),
    // Never trust the model's list alone: keep only bank phrases really present in the new answer.
    wordsUsed: LP.filterWordsUsed(bank, arr<unknown>(r.wordsUsed).map((x) => str(x)), newAnswer),
    structureOld: str(r.structureOld),
    structureNew: str(r.structureNew),
    score: { old: clamp10(sc.old), new: clamp10(sc.new) },
    upgradedSentence: str(r.upgradedSentence),
    targets: targets.map((p, i) => {
      const t = tg.find((x) => str(x.phrase).toLowerCase() === p.toLowerCase()) || tg[i] || {};
      return { phrase: p, level: level(t.level), fix: str(t.fix) };
    }),
  };
}

export async function fillInBlank(cfg: GeminiConfig, phrase: string, meaning: string, source: string): Promise<LP.FillBlank> {
  let last: LP.FillBlank | null = null;
  for (let i = 0; i < 2; i++) {
    const r = await generateJSON<Record<string, unknown>>(cfg, 'fillblank', TONE, [{ role: 'user', text: LP.fillInBlankPrompt(phrase, meaning, source) }], 0.8);
    let f: LP.FillBlank = { sentence: str(r.sentence), blanked: str(r.blanked), options: arr<unknown>(r.options).map((x) => str(x)), answer: Math.round(Number(r.answer)) };
    f = LP.repairFillBlank(f, phrase);
    if (!LP.fillBlankProblem(f, phrase, source)) return f;
    last = f;
  }
  // Last resort: build the blank ourselves from the generated sentence if it contains the phrase.
  if (last && last.sentence.toLowerCase().includes(phrase.toLowerCase())) {
    const i = last.sentence.toLowerCase().indexOf(phrase.toLowerCase());
    const blanked = `${last.sentence.slice(0, i)}____${last.sentence.slice(i + phrase.length)}`;
    const opts = [...new Set([phrase, ...last.options.filter((o) => o.toLowerCase() !== phrase.toLowerCase())])].slice(0, 4);
    if (opts.length === 4) return { ...last, blanked, options: opts, answer: 0 };
  }
  throw new Error('Could not make a good fill-in-the-blank for this phrase. Try another one.');
}

export async function situationPrompt(cfg: GeminiConfig, profile: Profile, phrases: { phrase: string; meaning?: string }[]): Promise<LP.Situation> {
  const list = phrases.map((p) => p.phrase);
  for (let i = 0; i < 2; i++) {
    const r = await generateJSON<Record<string, unknown>>(cfg, 'situation', TONE, [{ role: 'user', text: LP.situationPromptText(profileText(profile), phrases) }], 0.9);
    const intended = list.find((p) => p.toLowerCase() === str(r.intended).toLowerCase()) || '';
    const s: LP.Situation = { setting: r.setting === 'daily' ? 'daily' : 'work', scene: str(r.scene), sayThis: str(r.sayThis), intended, alsoOk: arr<unknown>(r.alsoOk).map((x) => str(x)).filter((x) => list.includes(x) && x !== intended) };
    if (s.scene && intended && !LP.sceneLeaks(s.scene, list)) return s;
  }
  throw new Error('Could not write a situation. Please try again.');
}

export async function speedRound(cfg: GeminiConfig, phrases: { phrase: string; meaning?: string }[], transcript: string): Promise<LP.SpeedResult> {
  const r = await generateJSON<Record<string, unknown>>(cfg, 'speedround', TONE, [{ role: 'user', text: LP.speedRoundPrompt(phrases, transcript) }], 0.4);
  const res = arr<Record<string, unknown>>(r.results);
  return {
    results: phrases.map((p, i) => {
      const x = res.find((y) => str(y.phrase).toLowerCase() === p.phrase.toLowerCase()) || res[i] || {};
      return { phrase: p.phrase, level: level(x.level), feedback: str(x.feedback), better: str(x.better) };
    }),
    tip: str(r.tip),
  };
}

/** Meanings + examples for phrases that have none (one batched call; cached on the phrase). */
export async function phraseMeanings(cfg: GeminiConfig, phrases: string[]): Promise<Record<string, { meaning: string; example: string }>> {
  if (!phrases.length) return {};
  const prompt = `For each English phrase below, give a short, simple meaning (B1 words, max 12 words) and one natural everyday example sentence.
Phrases: ${JSON.stringify(phrases.slice(0, 20))}
JSON shape: {"items": [{"phrase": string, "meaning": string, "example": string}]}`;
  const r = await generateJSON<Record<string, unknown>>(cfg, 'meanings', TONE, [{ role: 'user', text: prompt }], 0.3);
  const out: Record<string, { meaning: string; example: string }> = {};
  for (const it of arr<Record<string, unknown>>(r.items)) {
    const p = phrases.find((x) => x.toLowerCase() === str(it.phrase).toLowerCase());
    if (p && str(it.meaning)) out[p] = { meaning: str(it.meaning), example: str(it.example) };
  }
  return out;
}

// ---------- "Say it better" from Vietnamese (EL's prompts, see sayItBetter.ts) ----------
const STYLES = ['casual', 'neutral', 'polished'] as const;

/** Vietnamese (or mixed) thought -> what he meant, the word-for-word trap, 3 natural English versions, one tip. */
export async function sayItBetter(cfg: GeminiConfig, input: string, context = ''): Promise<SB.SayItBetter> {
  const text = input.trim().slice(0, 600);
  let last = '';
  for (let attempt = 0; attempt < 2; attempt++) {
    const r = await generateJSON<Record<string, unknown>>(cfg, 'sayitbetter', TONE, [{ role: 'user', text: SB.sayItBetterPrompt(text, context) }], 0.5);
    const versions = arr<Record<string, unknown>>(r.versions).map((v, i) => {
      const english = str(v.english);
      let keyPhrase = str(v.keyPhrase).replace(/^["“]|["”]$/g, '');
      // The key phrase must really be inside the sentence (so it can be checked and learned); otherwise fall back to a chunk of it.
      if (!keyPhrase || !english.toLowerCase().includes(keyPhrase.toLowerCase())) keyPhrase = english.split(/\s+/).slice(0, 4).join(' ').replace(/[.,!?;:]+$/, '');
      const s = str(v.style) as SB.SayVersion['style'];
      return { style: (STYLES as readonly string[]).includes(s) ? s : STYLES[i] || 'neutral', english, keyPhrase, meaning: str(v.meaning), whyNatural: str(v.whyNatural) } as SB.SayVersion;
    }).filter((v) => v.english).slice(0, 3);
    if (versions.length === 3) {
      return { understood: str(r.understood), literalTrap: str(r.literalTrap), versions, tip: str(r.tip) };
    }
    last = `got ${versions.length} versions`;
  }
  throw new Error(`I couldn't write 3 versions (${last}). Please try again.`);
}

/** Grade his own re-say of the idea on 3 levels. Review dates are set in code (srs.ts), never by the AI. */
export async function gradeSayIt(cfg: GeminiConfig, meaning: string, target: string, keyPhrase: string, transcript: string): Promise<SB.SayGrade> {
  const r = await generateJSON<Record<string, unknown>>(cfg, 'saygrade', TONE, [{ role: 'user', text: SB.gradeSayItBetterPrompt(meaning, target, keyPhrase, transcript.trim().slice(0, 600)) }], 0.3);
  return {
    meaningKept: r.meaningKept === true || r.meaningKept === 'true',
    level: level(r.level),
    usedKeyPhrase: r.usedKeyPhrase === true || r.usedKeyPhrase === 'true',
    feedback: str(r.feedback),
    betterSentence: str(r.betterSentence),
  };
}

// ---------- Word tracker (EL's prompts, see wordHunt.ts) ----------
const HUNT_LEVELS = ['natural', 'forced', 'misused', 'absent'] as const;

/** Grade how a spoken answer used each target word. Code guards: a word that is not really in the transcript is "absent". */
export async function wordHunt(cfg: GeminiConfig, question: string, transcript: string, targets: { phrase: string; meaning: string }[]): Promise<WH.HuntResult[]> {
  const text = transcript.trim().slice(0, 4000);
  const r = await generateJSON<Record<string, unknown>>(cfg, 'wordhunt', TONE, [{ role: 'user', text: WH.wordHuntPrompt(question, text, targets) }], 0.2);
  const res = arr<Record<string, unknown>>(r.results);
  return targets.map((t, i) => {
    const x = res.find((y) => str(y.word).toLowerCase() === t.phrase.toLowerCase()) || res[i] || {};
    let lv = str(x.level).toLowerCase() as WH.HuntLevel;
    if (!(HUNT_LEVELS as readonly string[]).includes(lv)) lv = 'absent';
    // Never trust "natural/forced/misused" if the phrase is not in the transcript at all.
    if (lv !== 'absent' && !LP.phraseInText(t.phrase, text, 1)) lv = 'absent';
    const evidence = lv === 'absent' ? '' : str(x.evidence).slice(0, 300);
    return { word: t.phrase, level: lv, evidence, note: str(x.note).slice(0, 300), better: lv === 'forced' || lv === 'misused' ? str(x.better).slice(0, 300) : '' };
  });
}

export async function overusedSwaps(cfg: GeminiConfig, word: string, sentences: string[]): Promise<WH.Swap['swaps']> {
  const r = await generateJSON<Record<string, unknown>>(cfg, 'overusedswaps', TONE, [{ role: 'user', text: WH.overusedSwapsPrompt(word, sentences) }], 0.5);
  const swaps = arr<Record<string, unknown>>(r.swaps).map((s) => ({ phrase: str(s.phrase), example: str(s.example) })).filter((s) => s.phrase).slice(0, 3);
  if (!swaps.length) throw new Error('No swaps came back. Please try again.');
  return swaps;
}

/**
 * Reply speed meter: what was said in one short quick-fire answer, with every filler counted from the AUDIO
 * (Chrome's transcript drops most of them). Light prompt, no coaching.
 */
export async function quickFireFillers(
  cfg: GeminiConfig,
  audio: { mimeType: string; data: string; seconds: number },
  opts: { question: string },
): Promise<{ transcript: string; fillers: Record<string, number>; total: number }> {
  // No browser transcript hint here: with one the model tends to copy it (fillers dropped) instead of listening.
  const prompt = `Quick-fire speaking drill. A Vietnamese learner of English answered this question out loud: "${opts.question.slice(0, 200)}".
The recording is about ${Math.round(audio.seconds)} seconds long.
Transcribe EXACTLY what you hear, word for word, including every hesitation (um, uh, er, ah, hmm) and filler phrase (like, you know, I mean, kind of, sort of, well, so, actually, basically). Count "like"/"so"/"well"/"actually" only when used as a filler, not when they carry meaning.
If there is no speech, return an empty transcript and {}.
JSON shape: {"transcript": string, "fillers": {"<filler>": number}}`;
  const r = await generateJSON<Record<string, unknown>>(cfg, 'quickfire-fillers', 'You transcribe short learner recordings precisely. Reply with JSON only.', [{ role: 'user', text: prompt, audio: { mimeType: audio.mimeType, data: audio.data } }], 0.1);
  const fillers: Record<string, number> = {};
  const raw = r.fillers && typeof r.fillers === 'object' && !Array.isArray(r.fillers) ? (r.fillers as Record<string, unknown>) : {};
  for (const [k, v] of Object.entries(raw)) {
    const key = k.toLowerCase().replace(/[^a-z ]/g, '').trim();
    const c = Math.max(0, Math.min(50, Math.round(Number(v) || 0)));
    if (key && c) fillers[key] = (fillers[key] || 0) + c;
  }
  return { transcript: typeof r.transcript === 'string' ? r.transcript : '', fillers, total: Object.values(fillers).reduce((a, b) => a + b, 0) };
}


// ---------- Deep (IELTS) upgrade + band-targeted suggested answer (EL's prompts in upgrade.ts) ----------
const halfBand = (v: unknown, d = 5): number => {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return d;
  return Math.min(9, Math.max(3, Math.round(n * 2) / 2));
};
const wordCount = (t: string) => t.split(/\s+/).filter(Boolean).length;
const JUMP_CATS = ['linking', 'vocabulary', 'grammar', 'flow', 'detail'] as const;

export type DeepUpgradeResult = Omit<DeepUpgrade, 'id' | 'answerId' | 'createdAt' | 'original'>;

/** Deep upgrade of the learner's OWN answer to a target band / style / length, with the band estimate and "what jumped the band". */
export async function deepUpgrade(
  cfg: GeminiConfig,
  profile: Profile,
  topic: string,
  question: string,
  answer: string,
  opts: AnswerOptions & { earlier?: string[]; pronunciationScore?: number },
): Promise<DeepUpgradeResult> {
  const work = isWorkTopic(topic);
  const prompt = deepUpgradePrompt({
    profileText: profileText(profileForTopic(profile, topic)),
    question,
    answer,
    options: { style: opts.style, band: opts.band, seconds: opts.seconds, earlier: opts.earlier, pronunciationScore: opts.pronunciationScore, topicIsWork: work },
  });
  const range = targetWordRange(opts.seconds);
  let r = await generateJSON<Record<string, unknown>>(cfg, 'deep-upgrade', TONE, [{ role: 'user', text: prompt }], 0.7);
  // The model tends to stop early on long targets: one follow-up when it is far too short.
  const n0 = wordCount(str(r.natural));
  if (n0 && n0 < range.min * 0.8) {
    try {
      const fix = await generateJSON<Record<string, unknown>>(cfg, 'deep-upgrade', TONE, [
        { role: 'user', text: prompt },
        { role: 'model', text: JSON.stringify(r) },
        { role: 'user', text: `"natural" is too short: ${n0} words. Rewrite it to ${range.min}-${range.max} words by developing HIS ideas (a second reason, a short example, a personal touch). Keep everything else consistent. Same JSON shape.` },
      ], 0.7);
      if (wordCount(str(fix.natural)) > n0) r = fix;
    } catch { /* keep the first answer */ }
  }
  const natural = str(r.natural);
  if (!natural) throw new Error('The AI did not return an upgraded answer. Please try again.');
  const ie = (r.ielts || {}) as Record<string, unknown>;
  const sub = (k: string) => {
    const o = (ie[k] || {}) as Record<string, unknown>;
    return { band: halfBand(o.band), note: str(o.note) };
  };
  const st = (r.structure || {}) as Record<string, unknown>;
  const low = natural.toLowerCase();
  const phrases = phraseList(r.phrases);
  const exact = phrases.filter((p) => low.includes(p.phrase.toLowerCase().replace(/[.,!?…"']+$/, '')));
  return {
    band: opts.band,
    style: opts.style,
    seconds: opts.seconds,
    ielts: {
      overall: halfBand(ie.overall),
      summary: str(ie.summary),
      blocker: str(ie.blocker),
      fluency: sub('fluency'),
      vocabulary: sub('vocabulary'),
      grammar: sub('grammar'),
      pronunciation: { ...sub('pronunciation'), source: typeof opts.pronunciationScore === 'number' ? 'audio' : 'text' },
    },
    answer: natural,
    structure: { point: str(st.point), reason: str(st.reason), example: str(st.example), wrapUp: str(st.wrapUp ?? st.wrap_up) },
    jumps: arr<Record<string, unknown>>(r.bandJumps)
      .map((j) => {
        const c = str(j?.category).toLowerCase();
        return { from: str(j?.from) || '(missing)', to: str(j?.to), category: ((JUMP_CATS as readonly string[]).includes(c) ? c : 'flow') as DeepUpgrade['jumps'][number]['category'], why: str(j?.why) };
      })
      .filter((j) => j.to)
      .slice(0, 5),
    corrections: arr<Record<string, unknown>>(r.corrections)
      .map((c): Correction => ({ original: str(c?.original), better: str(c?.better), why: str(c?.why) }))
      .filter((c) => c.better)
      .slice(0, 3),
    phrases: (exact.length ? exact : phrases).slice(0, 5),
    encouragement: str(r.encouragement),
  };
}

/** A suggested answer for a band / style / length (EL's suggestedAnswerBandPrompt). */
export async function bandSuggestedAnswer(
  cfg: GeminiConfig,
  profile: Profile,
  topic: string,
  question: string,
  starters: string[],
  opts: AnswerOptions & { earlier?: string[] },
  stance?: string,
): Promise<{ answer: string; parts: BuilderPart[]; bandNotes: string[]; phrases: PhraseItem[] }> {
  const prompt = suggestedAnswerBandPrompt({
    profileText: profileText(profileForTopic(profile, topic)),
    question,
    starters,
    options: { style: opts.style, band: opts.band as IeltsBand, seconds: opts.seconds, earlier: opts.earlier, topicIsWork: isWorkTopic(topic) },
    stance,
  });
  const range = targetWordRange(opts.seconds);
  let r = await generateJSON<Record<string, unknown>>(cfg, 'band-suggested', TONE, [{ role: 'user', text: prompt }], 0.7);
  const n0 = wordCount(str(r.answer));
  if (n0 && n0 < range.min * 0.8) {
    try {
      const fix = await generateJSON<Record<string, unknown>>(cfg, 'band-suggested', TONE, [
        { role: 'user', text: prompt },
        { role: 'model', text: JSON.stringify(r) },
        { role: 'user', text: `Too short: ${n0} words. Rewrite "answer" to ${range.min}-${range.max} words (add a second reason, a short example or a quick contrast). Same rules, same JSON shape.` },
      ], 0.7);
      if (wordCount(str(fix.answer)) > n0) r = fix;
    } catch { /* keep the first answer */ }
  }
  const answer = str(r.answer);
  if (!answer) throw new Error('The AI did not return a model answer. Please try again.');
  const parts = arr<Record<string, unknown>>(r.parts).map((p) => ({ slot: str(p?.slot) || 'Answer', text: str(p?.text) })).filter((p) => p.text);
  const low = answer.toLowerCase();
  const all = phraseList(r.phrases);
  const exact = all.filter((p) => low.includes(p.phrase.toLowerCase().replace(/[.,!?…"']+$/, '')));
  return {
    answer,
    parts: parts.length ? parts : [{ slot: 'Answer', text: answer }],
    bandNotes: arr<unknown>(r.bandNotes).map((x) => str(x)).filter(Boolean).slice(0, 4),
    phrases: (exact.length ? exact : all).slice(0, 5),
  };
}

// ---------- IELTS Speaking (EL's ieltsSpeaking.ts prompts) ----------
export async function ieltsPrepHint(cfg: GeminiConfig, card: CueCard, notes: string): Promise<{ cues: string[]; transitions: string[] }> {
  const r = await generateJSON<Record<string, unknown>>(cfg, 'ielts-prep', TONE, [{ role: 'user', text: ieltsPart2PrepHintPrompt(card, notes.trim()) }], 0.6);
  const cues = arr<unknown>(r.cues).map((x) => str(x)).filter(Boolean).slice(0, 4);
  const transitions = arr<unknown>(r.transitions).map((x) => str(x)).filter(Boolean).slice(0, 3);
  if (!cues.length) throw new Error('The AI did not return any cues. Please try again.');
  return { cues, transitions };
}

export async function ieltsFollowUp(cfg: GeminiConfig, topic: string, lastQuestion: string, lastAnswer: string): Promise<string> {
  const r = await generateJSON<Record<string, unknown>>(cfg, 'ielts-followup', TONE, [{ role: 'user', text: ieltsPart3FollowUpPrompt(topic, lastQuestion, lastAnswer.trim() || '(no answer)') }], 0.7);
  const q = str(r.followUp).replace(/^["“]|["”]$/g, '').trim();
  if (!q) throw new Error('No follow-up question.');
  return q;
}

/** Band report. The overall band is recomputed from the 4 criteria with the official rounding (roundIelts). */
export async function ieltsEvaluate(cfg: GeminiConfig, p: { topic: string; turns: SpeakingTurn[]; targetBand: IeltsTargetBand; pronunciationScore?: number }): Promise<IeltsSpeakingEval> {
  const prompt = ieltsSpeakingEvalPrompt({ topic: p.topic, turns: p.turns, targetBand: promptBand(p.targetBand), ...(typeof p.pronunciationScore === 'number' ? { pronunciationScore: p.pronunciationScore } : {}) });
  const r = await generateJSON<Record<string, unknown>>(cfg, 'ielts-eval', TONE, [{ role: 'user', text: prompt }], 0.4);
  const c = (r.criteria || {}) as Record<string, unknown>;
  const crit = (k: string) => {
    const o = (c[k] || {}) as Record<string, unknown>;
    const n = Number(o.band);
    return { band: Number.isFinite(n) && n > 0 ? Math.min(9, Math.max(1, Math.round(n * 2) / 2)) : 0, note: str(o.note) };
  };
  const criteria = { fluency: crit('fluency'), vocabulary: crit('vocabulary'), grammar: crit('grammar'), pronunciation: crit('pronunciation') };
  const scored = Object.values(criteria).map((x) => x.band).filter((b) => b > 0);
  if (!scored.length) throw new Error('The AI did not return band scores. Please try again.');
  const overall = roundIelts(scored.reduce((a, b) => a + b, 0) / scored.length);
  const w = (r.weakestUpgrade || {}) as Record<string, unknown>;
  const parts = new Set(p.turns.map((t) => t.part));
  return {
    overall,
    targetBand: p.targetBand,
    criteria,
    pronunciationSource: typeof p.pronunciationScore === 'number' ? 'audio' : 'text',
    partNotes: arr<Record<string, unknown>>(r.partNotes)
      .map((n) => ({ part: (Number(n?.part) === 2 ? 2 : Number(n?.part) === 3 ? 3 : 1) as 1 | 2 | 3, strength: str(n?.strength), fix: str(n?.fix) }))
      .filter((n) => parts.has(n.part) && (n.strength || n.fix)),
    topBlockers: arr<unknown>(r.topBlockers).map((x) => str(x)).filter(Boolean).slice(0, 3),
    weakestUpgrade: {
      question: str(w.question), original: str(w.original), upgraded: str(w.upgraded),
      changes: arr<Record<string, unknown>>(w.changes).map((x) => ({ from: str(x?.from), to: str(x?.to), why: str(x?.why) })).filter((x) => x.to).slice(0, 5),
    },
    phrases: phraseList(r.phrases).slice(0, 5),
    encouragement: str(r.encouragement),
  };
}

// ---------- IELTS Writing (EL's ieltsWriting.ts prompts) ----------
function writingPromptOf(promptId: string) {
  const w = findPrompt(promptId);
  if (!w) throw new Error('Unknown IELTS Writing prompt.');
  return { w, meta: WRITING_META[w.task as IeltsWritingTask], text: promptText(w) };
}

/** Optional 5-minute planner: paragraph plan + 4 collocations (never the essay itself). */
export async function ieltsWritingOutline(cfg: GeminiConfig, p: { promptId: string; targetBand: IeltsTargetBand; notes?: string }): Promise<IeltsWritingOutline> {
  const { meta, text } = writingPromptOf(p.promptId);
  const prompt = ieltsWritingOutlinePrompt({ taskNum: meta.taskNum, track: meta.track, promptText: text, ...(p.notes?.trim() ? { learnerNotes: p.notes.trim().slice(0, 1000) } : {}), targetBand: promptBand(p.targetBand) });
  const r = await generateJSON<Record<string, unknown>>(cfg, 'ielts-writing-outline', TONE, [{ role: 'user', text: prompt }], 0.6);
  const paragraphs = arr<Record<string, unknown>>(r.paragraphs)
    .map((x) => ({ label: str(x?.label), goal: str(x?.goal), bullets: arr<unknown>(x?.bullets).map((b) => str(b)).filter(Boolean).slice(0, 5) }))
    .filter((x) => x.label || x.bullets.length).slice(0, 5);
  const vocab = arr<Record<string, unknown>>(r.vocab).map((x) => ({ phrase: str(x?.phrase), meaning: str(x?.meaning) })).filter((x) => x.phrase).slice(0, 4);
  if (!paragraphs.length) throw new Error('The AI did not return an outline. Please try again.');
  return { paragraphs, vocab };
}

const FIX_CATS: IeltsWritingFixCategory[] = ['task', 'cohesion', 'vocabulary', 'grammar'];
/** Band report. The overall band is recomputed from the 4 criteria with the official rounding (roundIelts). */
export async function ieltsWritingEvaluate(cfg: GeminiConfig, p: { promptId: string; essay: string; targetBand: IeltsTargetBand }): Promise<IeltsWritingEval> {
  const { meta, text } = writingPromptOf(p.promptId);
  const essay = p.essay.trim();
  const prompt = ieltsWritingEvalPrompt({ taskNum: meta.taskNum, track: meta.track, promptText: text, essay: essay.slice(0, 12000), wordCount: countWords(essay), targetBand: promptBand(p.targetBand) });
  const r = await generateJSON<Record<string, unknown>>(cfg, 'ielts-writing-eval', TONE, [{ role: 'user', text: prompt }], 0.4);
  const c = (r.criteria || {}) as Record<string, unknown>;
  const crit = (k: string) => {
    const o = (c[k] || {}) as Record<string, unknown>;
    const n = Number(o.band);
    return { band: Number.isFinite(n) && n > 0 ? Math.min(9, Math.max(1, Math.round(n * 2) / 2)) : 0, note: str(o.note) };
  };
  const criteria = { taskResponse: crit('taskResponse'), coherence: crit('coherence'), vocabulary: crit('vocabulary'), grammar: crit('grammar') };
  const scored = Object.values(criteria).map((x) => x.band).filter((b) => b > 0);
  if (!scored.length) throw new Error('The AI did not return band scores. Please try again.');
  return {
    overall: roundIelts(scored.reduce((a, b) => a + b, 0) / scored.length),
    targetBand: p.targetBand,
    blocker: str(r.blocker),
    wordCountNote: str(r.wordCountNote),
    criteria,
    inlineFixes: arr<Record<string, unknown>>(r.inlineFixes)
      .map((x) => ({ original: str(x?.original), better: str(x?.better), category: (FIX_CATS.includes(x?.category as IeltsWritingFixCategory) ? x.category : 'grammar') as IeltsWritingFixCategory, why: str(x?.why) }))
      .filter((x) => x.better && x.better !== x.original).slice(0, 6),
    upgradedEssay: str(r.upgradedEssay).replace(/\r\n/g, '\n').trim(),
    phrases: phraseList(r.phrases).slice(0, 5),
    encouragement: str(r.encouragement),
  };
}

// ---------- IELTS Reading (EL's ieltsReading.ts "Ask why" prompt) ----------
/** Tailored explanation of a Reading answer (why the right answer matches the text + the trap he fell into). */
export async function ieltsReadingExplain(cfg: GeminiConfig, p: { passageId: string; questionId: string; userAnswer: string }): Promise<IeltsReadingWhy> {
  const passage = passageById(p.passageId);
  const q = passage?.questions.find((x) => x.id === p.questionId);
  if (!passage || !q) throw new Error('Unknown IELTS Reading question.');
  const para = passage.paragraphs.find((x) => x.id === q.evidenceParagraph);
  const question = q.type === 'heading' ? `${q.prompt} (Paragraph ${q.paragraphId || q.evidenceParagraph}) Options: ${(q.options || []).join(' | ')}`
    : q.type === 'mcq' ? `${q.prompt} Options: ${(q.options || []).join(' | ')}`
    : q.type === 'gap' ? `${q.prompt} (${q.wordLimit || 'word limit'})`
    : `${q.prompt} (TRUE / FALSE / NOT GIVEN)`;
  const prompt = ieltsReadingExplainPrompt({ passageTitle: passage.title, paragraphText: para?.text || '', question, userAnswer: p.userAnswer.trim().slice(0, 200), correctAnswer: q.answer });
  const r = await generateJSON<Record<string, unknown>>(cfg, 'ielts-reading-explain', TONE, [{ role: 'user', text: prompt }], 0.4);
  const explanation = str(r.explanation);
  if (!explanation) throw new Error('The AI did not return an explanation. Please try again.');
  return { explanation, trapType: str(r.trapType), tip: str(r.tip) };
}

// ---------- IELTS Listening (EL's ieltsListening.ts "Explain trap" prompt) ----------
/** Why the answer was what the speaker meant, the signal word, and a tip for this trap. */
export async function ieltsListeningExplain(cfg: GeminiConfig, p: { setId: string; questionId: string; userAnswer: string }): Promise<IeltsListeningWhy> {
  const set = listeningSetById(p.setId);
  const q = set?.questions.find((x) => x.id === p.questionId);
  if (!set || !q) throw new Error('Unknown IELTS Listening question.');
  const line = (id?: string) => { const l = set.transcript.find((x) => x.id === id); return l ? `${l.speaker}: ${l.text}` : ''; };
  const question = q.type === 'gap' ? `${q.prompt} (${q.wordLimit || 'word limit'})` : `${q.prompt} Options: ${(q.options || []).join(' | ')}`;
  const prompt = ieltsListeningTrapPrompt({ title: set.title, answerLine: line(q.answerLineId), ...(q.distractorLineId ? { distractorLine: line(q.distractorLineId) } : {}), question, userAnswer: p.userAnswer.trim().slice(0, 200), correctAnswer: q.answer });
  const r = await generateJSON<Record<string, unknown>>(cfg, 'ielts-listening-explain', TONE, [{ role: 'user', text: prompt }], 0.4);
  const explanation = str(r.explanation);
  if (!explanation) throw new Error('The AI did not return an explanation. Please try again.');
  return { explanation, signalWord: str(r.signalWord), tip: str(r.tip) };
}
