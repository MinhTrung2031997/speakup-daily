// Deep answer upgrade & IELTS band-targeted prompts for SpeakUp Daily.
// No-import TypeScript (house style). Each prompt builder returns a string ending with "JSON shape: ...".

export type UpgradeStyle = 'Simple' | 'Natural' | 'Fluent';
export type IeltsBand = '5.5' | '6.0' | '6.5' | '7.0';
export type UpgradeLength = 20 | 30 | 45 | 60 | 90 | 120;

export type UpgradeOptions = {
  style: UpgradeStyle;
  band?: IeltsBand;
  seconds: UpgradeLength;
  earlier?: string[];
  /** Optional pronunciation score (0-100) if audio was already scored. */
  pronunciationScore?: number;
  /** True only when the question's topic is about work, career, or tech. */
  topicIsWork?: boolean;
};

export const STYLE_GUIDE: Record<UpgradeStyle, string> = {
  Simple: 'Clear, easy everyday spoken English (around B1). Short sentences, common words, easy to say without stumbling.',
  Natural: 'Warm, relaxed everyday spoken English, like talking to friends on Discord. Contractions, natural phrasing, friendly tone.',
  Fluent: 'Smooth, confident, well-connected spoken English with effortless rhythm and natural nuance—still conversational, never stiff.',
};

export const BAND_GUIDE: Record<IeltsBand, string> = {
  '5.5': [
    'Target IELTS 5.5:',
    '- Flow & linking: clear main point and simple reasons; mostly short, direct sentences linked with basic connectors ("and", "but", "because", "so", "also").',
    '- Vocabulary: clear everyday words with 1–2 easy collocations; nothing fancy or hard to pronounce.',
    '- Grammar: mostly accurate simple and basic compound sentences; keep structures comfortable and easy to speak aloud.',
  ].join('\n'),
  '6.0': [
    'Target IELTS 6.0:',
    '- Flow & linking: clear Point -> Reason -> Example -> Wrap-up using natural spoken transitions ("actually", "the main reason is", "for example", "at the end of the day").',
    '- Vocabulary: accurate everyday words plus 2–3 natural spoken phrases or phrasal verbs; avoid repeating the same basic word.',
    '- Grammar: mix of simple and complex sentences ("if", "when", "even though", relative clauses) that stay easy to say out loud.',
  ].join('\n'),
  '6.5': [
    'Target IELTS 6.5:',
    '- Flow & linking: smooth progression with varied spoken discourse markers ("honestly", "what I mean is", "on top of that", "that being said"); ideas feel developed, not rushed.',
    '- Vocabulary: natural collocations and phrasal verbs ("grow on me", "cut back on", "worth the hassle") plus specific concrete details instead of vague words like "good" or "nice".',
    '- Grammar: confident complex structures (conditionals, contrast clauses, past-vs-present comparisons) with natural spoken rhythm.',
  ].join('\n'),
  '7.0': [
    'Target IELTS 7.0 (REAL SPOKEN English, NOT an essay):',
    '- Flow & linking: effortless spoken flow with natural hedging and nuance ("to be fair", "it kind of depends", "I\'d lean toward", "the trade-off is"); ideas link smoothly without robotic signposting.',
    '- Vocabulary: precise, idiomatic spoken collocations and phrasal verbs used naturally—sounds like a sharp, relaxed person talking on Discord or in a great IELTS interview.',
    '- Grammar: flexible sentence rhythm—mix short punchy lines with smooth complex clauses naturally.',
    '- STRICTLY AVOID textbook/essay clichés: never use "moreover", "furthermore", "in conclusion", "nowadays", "plays a pivotal role", "a myriad of", "ubiquitous", or "it is undeniable that".',
  ].join('\n'),
};

export function targetWordRange(seconds: number): { min: number; max: number; label: string } {
  if (seconds <= 20) return { min: 40, max: 60, label: '~20 seconds' };
  if (seconds <= 30) return { min: 60, max: 85, label: '~30 seconds' };
  if (seconds <= 45) return { min: 90, max: 130, label: '~45 seconds' };
  if (seconds <= 60) return { min: 120, max: 165, label: '~1 minute' };
  if (seconds <= 90) return { min: 185, max: 235, label: '~90 seconds' };
  return { min: 240, max: 300, label: '~2 minutes (extended)' };
}

const NO_TECH_RULE =
  'Do NOT mention software engineering, coding, tech, or the learner\'s job unless the topic itself is about work or tech. Keep it about everyday life.';

export function deepUpgradePrompt(params: {
  profileText: string;
  question: string;
  answer: string;
  options: UpgradeOptions;
}): string {
  const { profileText, question, answer, options } = params;
  const words = targetWordRange(options.seconds);
  const styleRule = STYLE_GUIDE[options.style];
  const bandRule = options.band ? `\n${BAND_GUIDE[options.band]}` : '';
  const jobRule = options.topicIsWork ? '' : `\n- ${NO_TECH_RULE}`;
  const earlierRule =
    options.earlier && options.earlier.length
      ? `\n- Give a fresh phrasing clearly different from these earlier upgraded versions:\n${options.earlier
          .slice(-4)
          .map((v, i) => `  ${i + 1}. ${v}`)
          .join('\n')}`
      : '';
  const pronHint =
    typeof options.pronunciationScore === 'number'
      ? `Audio pronunciation score from earlier check: ${options.pronunciationScore}/100. Use this when estimating the pronunciation band.`
      : 'No audio pronunciation score was provided; estimate the pronunciation/delivery band cautiously from phrasing clarity and note that it is text-estimated.';

  return `Learner profile:
${profileText}

Question: ${question}
The learner's answer (may be a speech transcript with missing punctuation): """${answer}"""

Target settings:
- Style: ${options.style} — ${styleRule}
- Length: ${words.label} (${words.min}–${words.max} words)${options.band ? `\n- Target IELTS band: ${options.band}` : ''}${bandRule}

${pronHint}

Help the learner upgrade THEIR OWN answer deeply so they can see exactly how to move up a band. Keep their meaning, opinion, and story. Never invent a different opinion or fake specific dates/numbers.${jobRule}${earlierRule}

Return all of these fields:
1. "ielts": honest, encouraging IELTS Speaking estimate of the LEARNER'S ORIGINAL answer on the 4 real criteria (each band in 0.5 steps from 4.0 to 8.5, plus one short plain-English "note"):
   - "overall": rounded to nearest 0.5
   - "fluency": { "band": number, "note": string } (flow, idea development, connectors)
   - "vocabulary": { "band": number, "note": string } (word choice, collocations, repetition)
   - "grammar": { "band": number, "note": string } (sentence variety, accuracy)
   - "pronunciation": { "band": number, "note": string } (delivery/clarity; mention if estimated from text)
   - "summary": one warm, practical sentence naming where they are now.
   - "blocker": one punchy, concrete line (max 14 words) naming the #1 thing holding them back from the next 0.5 band.
   - "targetBand": "${options.band || options.style}"
2. "natural": rewrite THEIR answer to hit the target style, band, and word count (${words.min}–${words.max} words), structured as Point -> Reason -> Example -> Wrap-up. Must sound like a real person speaking aloud (contractions, natural rhythm), never a written essay.
3. "structure": the exact sentences from "natural" split into { "point", "reason", "example", "wrapUp" }.
4. "bandJumps": 3–5 specific changes that pushed the answer up to the target band/style:
   - "from": exact short phrase/clause from the learner's answer (or "(missing)" if a connector/detail was added)
   - "to": the upgraded phrase/clause from "natural"
   - "category": one of "linking" | "vocabulary" | "grammar" | "flow" | "detail"
   - "why": one short, simple sentence explaining why this raises the band.
5. "phrases": 3–5 useful natural phrases that appear WORD-FOR-WORD in "natural" (skip basic linkers like "and", "so", "because"). Each has "phrase", "meaning", and a new short "example".
6. "corrections": 2–3 gentle fixes of real grammar or unnatural wording from their answer: "original", "better", "why".
7. "encouragement": one warm sentence praising something specific they already did well.

JSON shape: {"ielts": {"overall": number, "targetBand": string, "summary": string, "blocker": string, "fluency": {"band": number, "note": string}, "vocabulary": {"band": number, "note": string}, "grammar": {"band": number, "note": string}, "pronunciation": {"band": number, "note": string}}, "natural": string, "structure": {"point": string, "reason": string, "example": string, "wrapUp": string}, "bandJumps": [{"from": string, "to": string, "category": "linking" | "vocabulary" | "grammar" | "flow" | "detail", "why": string}], "phrases": [{"phrase": string, "meaning": string, "example": string}], "corrections": [{"original": string, "better": string, "why": string}], "encouragement": string}`;
}

export function suggestedAnswerBandPrompt(params: {
  profileText: string;
  question: string;
  starters: string[];
  options: UpgradeOptions;
  stance?: string;
}): string {
  const { profileText, question, starters, options, stance } = params;
  const words = targetWordRange(options.seconds);
  const styleRule = STYLE_GUIDE[options.style];
  const bandRule = options.band ? `\n${BAND_GUIDE[options.band]}` : '';
  const jobRule = options.topicIsWork ? '' : `\n- ${NO_TECH_RULE}`;
  const stanceRule = stance ? `\n- Angle / stance to take: ${stance}` : '';
  const startersRule = starters.length ? `\nIdea starters to weave in naturally: ${starters.join('; ')}` : '';
  const earlierRule =
    options.earlier && options.earlier.length
      ? `\n- Take a fresh angle and phrasing different from these earlier suggested versions:\n${options.earlier
          .slice(-4)
          .map((v, i) => `  ${i + 1}. ${v}`)
          .join('\n')}`
      : '';

  return `Learner profile:
${profileText}

Question: ${question}${startersRule}

Target settings:
- Style: ${options.style} — ${styleRule}
- Length: ${words.label} (${words.min}–${words.max} words)${options.band ? `\n- Target IELTS band: ${options.band}` : ''}${bandRule}${stanceRule}${jobRule}${earlierRule}

Write a natural SPOKEN suggested answer the learner can listen to, shadow, and learn phrases from.
- Follow Point -> Reason -> Example -> Wrap-up (for 90s–120s, add a second reason or a quick contrast/counterpoint so it stays engaging).
- Sound like a real person talking out loud, with contractions and natural rhythm—never a textbook essay.
- Include 2–3 short "bandNotes" showing what makes this answer hit the chosen band/style (e.g., a connector, a collocation, or a sentence pattern).
- Include 3–5 useful phrases that appear WORD-FOR-WORD in "answer", each with a short simple "meaning" and a new short "example".

JSON shape: {"answer": string, "parts": [{"slot": string, "text": string}], "bandNotes": [string], "phrases": [{"phrase": string, "meaning": string, "example": string}]}`;
}
