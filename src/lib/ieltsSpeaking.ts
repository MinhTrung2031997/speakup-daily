// IELTS Speaking (Parts 1, 2 & 3) question bank and grading prompts for SpeakUp Daily.
// No-import TypeScript (house style). Each prompt builder returns a string ending with "JSON shape: ...".

export type IeltsSpeakingPart = 1 | 2 | 3;

export type CueCard = {
  prompt: string;
  bullets: [string, string, string, string];
  closing: string;
};

export type IeltsSpeakingSet = {
  id: string;
  topic: string;
  part1: [string, string, string, string];
  part2: CueCard;
  part3: [string, string, string, string];
};

export const IELTS_SPEAKING_SETS: IeltsSpeakingSet[] = [
  {
    id: 'hometown',
    topic: 'Hometown & Neighborhood',
    part1: [
      'Where did you grow up, and what do you like most about it?',
      'Has your neighborhood changed much over the last few years?',
      'Do you know many of your neighbors?',
      'Is it an easy place to get around?',
    ],
    part2: {
      prompt: 'Describe a street or area in your city that you enjoy visiting.',
      bullets: [
        'Where it is and what it looks like',
        'How often you go there',
        'What you usually do there',
        'And explain why you enjoy spending time there',
      ],
      closing: 'Do your friends like going there too?',
    },
    part3: [
      'Why do you think more young people are moving to big cities nowadays?',
      'What makes a neighborhood feel friendly and safe?',
      'Should cities spend more money on parks or on public transport?',
      'How do you think cities in your country will change in the next 20 years?',
    ],
  },
  {
    id: 'food',
    topic: 'Food & Cooking',
    part1: [
      'Do you prefer cooking at home or eating out?',
      'What kind of food did you enjoy most as a child?',
      'Are there any foods you dislike?',
      'Do you usually eat meals with other people or alone?',
    ],
    part2: {
      prompt: 'Describe a memorable meal you had with family or friends.',
      bullets: [
        'When and where you had it',
        'Who was with you',
        'What you ate and drank',
        'And explain why it was memorable for you',
      ],
      closing: 'Would you like to go back to that place?',
    },
    part3: [
      'Why are traditional dishes important to a country’s culture?',
      'Do you think people eat healthier today than in the past?',
      'How have food delivery apps changed the way families eat together?',
      'Should schools teach children how to cook basic meals?',
    ],
  },
  {
    id: 'travel',
    topic: 'Travel & Trips',
    part1: [
      'Do you enjoy traveling to new places?',
      'Do you prefer traveling with friends, with family, or alone?',
      'What is one thing you always pack for a trip?',
      'Have you ever had a trip that did not go as planned?',
    ],
    part2: {
      prompt: 'Describe a short trip you took that you really enjoyed.',
      bullets: [
        'Where you went and how you got there',
        'Who you went with',
        'What you did during the trip',
        'And explain why you enjoyed it so much',
      ],
      closing: 'Would you recommend that place to others?',
    },
    part3: [
      'What are the main benefits and drawbacks of tourism for a local town?',
      'Why do some people prefer relaxing holidays while others want adventure?',
      'Do you think international travel helps people understand other cultures better?',
      'How has social media changed the way people choose travel destinations?',
    ],
  },
  {
    id: 'skill',
    topic: 'Learning a Skill',
    part1: [
      'What is a practical skill you use almost every day?',
      'Do you prefer learning new things from videos, books, or a teacher?',
      'Was there a skill you tried to learn as a child and gave up on?',
      'How do you stay motivated when something feels difficult?',
    ],
    part2: {
      prompt: 'Describe a useful skill you learned outside of school.',
      bullets: [
        'What the skill is',
        'How and when you learned it',
        'What was difficult about learning it',
        'And explain why this skill is useful to you now',
      ],
      closing: 'Would you like to teach this skill to someone else?',
    },
    part3: [
      'What skills do you think are most important for young adults today?',
      'Is it harder for older people to learn new skills than for younger people?',
      'Do you think practical skills are valued as much as academic degrees?',
      'How has the internet made self-learning easier or harder?',
    ],
  },
  {
    id: 'person',
    topic: 'People & Relationships',
    part1: [
      'Do you prefer having a few close friends or a large circle of friends?',
      'How do you usually stay in touch with old friends?',
      'What qualities do you look for in a good friend?',
      'Who do you usually talk to when you need advice?',
    ],
    part2: {
      prompt: 'Describe a person who helped you when you really needed it.',
      bullets: [
        'Who the person is and how you know them',
        'What problem you were facing',
        'How they helped you',
        'And explain how you felt about their help',
      ],
      closing: 'Are you still in touch with this person?',
    },
    part3: [
      'Why do some people find it hard to ask for help?',
      'Do you think people in big cities help strangers less than people in small towns?',
      'How can parents teach children to be kind and helpful?',
      'Has online communication made friendships stronger or weaker?',
    ],
  },
  {
    id: 'freetime',
    topic: 'Free Time & Hobbies',
    part1: [
      'How do you usually spend your weekends?',
      'Do you have enough free time during the week?',
      'What did you enjoy doing in your free time when you were younger?',
      'Is there a new hobby you would like to try this year?',
    ],
    part2: {
      prompt: 'Describe an activity you enjoy doing to relax after a busy day.',
      bullets: [
        'What the activity is',
        'Where and when you usually do it',
        'Whether you do it alone or with others',
        'And explain why it helps you relax',
      ],
      closing: 'Have you been doing this for a long time?',
    },
    part3: [
      'Why do many people feel guilty when they take time to rest?',
      'Are hobbies today more expensive than they used to be?',
      'How important is it for adults to have a hobby completely separate from work?',
      'Do you think people spend too much of their free time on screens?',
    ],
  },
  {
    id: 'money',
    topic: 'Shopping & Money',
    part1: [
      'Do you prefer shopping online or in physical stores?',
      'Are you the kind of person who compares prices before buying?',
      'What is something small you bought recently that made you happy?',
      'Do you usually pay by cash or digitally?',
    ],
    part2: {
      prompt: 'Describe something you bought that you were really happy with.',
      bullets: [
        'What it was and where you bought it',
        'Why you decided to buy it',
        'How you use it in your daily life',
        'And explain why you are so satisfied with it',
      ],
      closing: 'Would you buy the same brand again?',
    },
    part3: [
      'Why do people sometimes buy things they do not really need?',
      'Do you think cashless payments make it harder to control spending?',
      'How does advertising influence what young people buy?',
      'Should financial literacy be taught in high school?',
    ],
  },
  {
    id: 'health',
    topic: 'Health & Daily Habits',
    part1: [
      'What do you do to stay healthy during a normal week?',
      'Do you usually get enough sleep?',
      'Did you play any sports when you were in school?',
      'Is it easy to find healthy food near where you live?',
    ],
    part2: {
      prompt: 'Describe a healthy habit you have or would like to start.',
      bullets: [
        'What the habit is',
        'How often you do it (or plan to do it)',
        'What makes it easy or hard to keep up',
        'And explain how it affects your daily life',
      ],
      closing: 'Do any of your friends share this habit?',
    },
    part3: [
      'Why do so many people struggle to keep a healthy routine?',
      'Who is more responsible for public health: individuals or governments?',
      'Do fitness apps and trackers actually help people stay active?',
      'How has modern work life affected people’s physical and mental health?',
    ],
  },
  {
    id: 'media',
    topic: 'Movies, Music & Books',
    part1: [
      'What kind of music do you usually listen to?',
      'Do you prefer watching movies at home or in a cinema?',
      'Have you read any good books or articles recently?',
      'Do you like rewatching movies you have already seen?',
    ],
    part2: {
      prompt: 'Describe a movie, show, or book that left a strong impression on you.',
      bullets: [
        'What it is about',
        'When and how you found it',
        'Which part you remember most clearly',
        'And explain why it stayed with you',
      ],
      closing: 'Have you recommended it to anyone?',
    },
    part3: [
      'Why do stories—in movies or books—have such a strong effect on people?',
      'Do you think streaming platforms are hurting local cinemas?',
      'Are young people reading less than previous generations, or just reading differently?',
      'Should films based on real history stay completely accurate?',
    ],
  },
  {
    id: 'nature',
    topic: 'Weather & Nature',
    part1: [
      'What kind of weather do you enjoy most?',
      'Does the weather affect your mood or daily plans?',
      'Do you spend much time outdoors in nature?',
      'What is the best season to visit your city?',
    ],
    part2: {
      prompt: 'Describe a natural place (a park, beach, or mountain) you like to visit.',
      bullets: [
        'Where it is located',
        'What you can see and do there',
        'Who you usually go with',
        'And explain how you feel when you are there',
      ],
      closing: 'Is that place crowded on weekends?',
    },
    part3: [
      'Why is access to green spaces so important in crowded cities?',
      'What simple actions can ordinary people take to protect the environment?',
      'Do you think extreme weather is changing how people plan their lives?',
      'Should national parks limit the number of visitors each year?',
    ],
  },
  {
    id: 'decision',
    topic: 'Choices & Life Decisions',
    part1: [
      'Are you good at making quick decisions, or do you like to take your time?',
      'What is a small decision you have to make every day?',
      'Do you usually ask other people before making a big choice?',
      'Have you ever changed your mind about something important?',
    ],
    part2: {
      prompt: 'Describe an important decision you made that turned out well.',
      bullets: [
        'What the decision was',
        'Why it was not an easy choice',
        'What happened after you made it',
        'And explain why you are glad you made that choice',
      ],
      closing: 'Would you make the same choice again?',
    },
    part3: [
      'Why do people sometimes feel overwhelmed when they have too many choices?',
      'At what age should young people be allowed to make major life decisions?',
      'Do you think people learn more from good decisions or from mistakes?',
      'How do family expectations influence career or life choices in your country?',
    ],
  },
  {
    id: 'event',
    topic: 'Celebrations & Events',
    part1: [
      'What is your favorite holiday or celebration of the year?',
      'Do you enjoy going to big parties or prefer small gatherings?',
      'How do people in your family usually celebrate birthdays?',
      'Do you like giving gifts or receiving them more?',
    ],
    part2: {
      prompt: 'Describe a celebration or public event you attended and enjoyed.',
      bullets: [
        'What the event was and when it happened',
        'Who you went with',
        'What happened during the event',
        'And explain why you enjoyed it',
      ],
      closing: 'Would you go to a similar event again?',
    },
    part3: [
      'Why are national holidays and festivals important for society?',
      'Have traditional celebrations become too commercialized?',
      'Why do some people prefer traveling during holidays instead of staying home?',
      'How do big public events bring a community together?',
    ],
  },
];

export type SpeakingTurn = {
  part: IeltsSpeakingPart;
  question: string;
  answer: string;
  seconds?: number;
};

/**
 * Grade a full IELTS Speaking mock (Parts 1–3) or any single part on the 4 official criteria.
 * Rounds overall to nearest 0.5 (standard IELTS rule: .25 -> .5, .75 -> next whole band).
 */
export function ieltsSpeakingEvalPrompt(params: {
  topic: string;
  turns: SpeakingTurn[];
  targetBand: '5.5' | '6.0' | '6.5' | '7.0';
  pronunciationScore?: number;
}): string {
  const { topic, turns, targetBand, pronunciationScore } = params;
  const transcript = turns
    .map(
      (t, i) =>
        `[${i + 1}] Part ${t.part}${t.seconds ? ` (${t.seconds}s)` : ''}\nExaminer: ${t.question}\nCandidate: """${t.answer}"""`,
    )
    .join('\n\n');
  const pronNote =
    typeof pronunciationScore === 'number'
      ? `Audio pronunciation score: ${pronunciationScore}/100. Factor this into the Pronunciation band.`
      : 'No audio pronunciation score provided; estimate Pronunciation cautiously from transcript rhythm/clarity and state that it is text-estimated.';

  return `You are a supportive, realistic IELTS Speaking examiner coaching a Vietnamese learner aiming for Band ${targetBand}.
Topic: ${topic}
${pronNote}

Candidate's responses:
${transcript}

Evaluate strictly and honestly using official IELTS Speaking criteria (0.5 steps from 4.0 to 8.5):
- Fluency & Coherence: flow, length of turns, development of ideas, natural connectors, self-correction.
- Lexical Resource: range, precision, natural collocations, paraphrasing, avoiding repetition.
- Grammatical Range & Accuracy: mix of simple and complex structures, tense control, error frequency.
- Pronunciation: clarity, natural phrasing/rhythm (note if text-estimated).
- Overall band: average of the 4 criteria rounded to the nearest 0.5 (e.g. 6.25 -> 6.5, 6.75 -> 7.0).

Also pick the candidate's WEAKEST response above and rewrite THEIR OWN idea at spoken Band ${targetBand} (natural spoken English with contractions and real rhythm—never essay clichés like "moreover", "furthermore", "in conclusion", "plays a pivotal role").

Return concise, practical coaching in simple English.

JSON shape: {"overall": number, "targetBand": string, "criteria": {"fluency": {"band": number, "note": string}, "vocabulary": {"band": number, "note": string}, "grammar": {"band": number, "note": string}, "pronunciation": {"band": number, "note": string}}, "partNotes": [{"part": 1 | 2 | 3, "strength": string, "fix": string}], "topBlockers": [string, string, string], "weakestUpgrade": {"question": string, "original": string, "upgraded": string, "changes": [{"from": string, "to": string, "why": string}]}, "phrases": [{"phrase": string, "meaning": string, "example": string}], "encouragement": string}`;
}

/** Optional 1-minute Part 2 prep helper: turn the learner's quick keywords into a clean 4-bullet speaking map. */
export function ieltsPart2PrepHintPrompt(cueCard: CueCard, learnerNotes: string): string {
  return `You are an IELTS Speaking coach helping a learner organize their 1-minute Part 2 cue card notes before speaking for 2 minutes.

Cue card: ${cueCard.prompt}
Bullets:
${cueCard.bullets.map((b, i) => `${i + 1}. ${b}`).join('\n')}

Learner's rough notes: """${learnerNotes || '(none yet)'}"""

Turn their notes (or suggest simple everyday ideas if empty) into 4 ultra-short speaking cues (max 8 words per bullet) plus 3 natural spoken openers/transitions they can glance at while speaking. Keep it personal and everyday—never write a full script.

JSON shape: {"cues": [string, string, string, string], "transitions": [string, string, string]}`;
}

/** Generate one natural examiner follow-up question in Part 3 based on what the learner actually said. */
export function ieltsPart3FollowUpPrompt(topic: string, lastQuestion: string, lastAnswer: string): string {
  return `You are an IELTS Speaking examiner in Part 3 (topic: ${topic}).
You asked: "${lastQuestion}"
Candidate answered: """${lastAnswer}"""

Write ONE short, natural follow-up question (1 sentence, clear B1–B2 wording) that reacts directly to their point and asks them to explain why, compare, or look at the other side—just like a real IELTS examiner.

JSON shape: {"followUp": string}`;
}
