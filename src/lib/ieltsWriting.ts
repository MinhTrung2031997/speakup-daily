// IELTS Writing (Task 2 + Task 1 Academic & General Training) prompt bank and grading prompts.
// No-import TypeScript (house style). Each prompt builder returns a string ending with "JSON shape: ...".

export type WritingTrack = 'academic' | 'general';
export type WritingTaskNum = 1 | 2;
export type Task2Type = 'opinion' | 'discussion' | 'problem-solution' | 'advantages-disadvantages' | 'two-part';
export type LetterTone = 'formal' | 'semi-formal' | 'informal';

export type Task2Prompt = {
  id: string;
  topic: string;
  type: Task2Type;
  question: string;
  minWords: 250;
  minutes: 40;
  hints: [string, string, string];
};

export type ChartSeries = {
  name: string;
  values: number[];
};

export type Task1AcademicPrompt = {
  id: string;
  topic: string;
  chartType: 'bar' | 'line' | 'table';
  question: string;
  minWords: 150;
  minutes: 20;
  chart: {
    title: string;
    unit: string;
    labels: string[];
    series: ChartSeries[];
  };
};

export type Task1GeneralPrompt = {
  id: string;
  topic: string;
  tone: LetterTone;
  situation: string;
  bullets: [string, string, string];
  minWords: 150;
  minutes: 20;
};

export const IELTS_TASK2_PROMPTS: Task2Prompt[] = [
  {
    id: 't2-transport',
    topic: 'Cities & Transport',
    type: 'opinion',
    question: 'Some people believe that governments should invest more money in public transport than in building new roads. To what extent do you agree or disagree?',
    minWords: 250,
    minutes: 40,
    hints: ['Traffic jams and air quality in big cities', 'Cost and convenience for commuters', 'Whether rural areas still need better roads'],
  },
  {
    id: 't2-health',
    topic: 'Health & Lifestyle',
    type: 'discussion',
    question: 'Some people think that keeping healthy is mainly the responsibility of each individual, while others believe governments should play a bigger role. Discuss both views and give your own opinion.',
    minWords: 250,
    minutes: 40,
    hints: ['Personal choices: diet, sleep, exercise', 'Government role: parks, food labels, healthcare', 'How both sides work together'],
  },
  {
    id: 't2-skills',
    topic: 'Education',
    type: 'opinion',
    question: 'Schools should spend more time teaching practical life skills, such as cooking and managing money, rather than focusing only on academic subjects. Do you agree or disagree?',
    minWords: 250,
    minutes: 40,
    hints: ['Everyday skills young adults actually lack', 'Why core academic subjects still matter', 'Finding a realistic balance in the timetable'],
  },
  {
    id: 't2-tourism',
    topic: 'Tourism & Culture',
    type: 'advantages-disadvantages',
    question: 'International tourism has grown rapidly in many countries. Do the advantages of this trend outweigh the disadvantages?',
    minWords: 250,
    minutes: 40,
    hints: ['Jobs, local income, cultural exchange', 'Crowding, rising prices, environmental wear', 'Whether smart rules can limit the harm'],
  },
  {
    id: 't2-plastic',
    topic: 'Environment',
    type: 'problem-solution',
    question: 'In many cities, household waste and single-use plastic continue to increase every year. What are the main causes of this problem, and what measures can be taken to reduce it?',
    minWords: 250,
    minutes: 40,
    hints: ['Convenience, delivery packaging, cheap plastics', 'Solutions: fees/bans, better recycling, refill habits', 'Role of both shops and consumers'],
  },
  {
    id: 't2-worklife',
    topic: 'Work & Free Time',
    type: 'two-part',
    question: 'Many people today work longer hours and have less time for family and hobbies than in the past. Why is this happening, and what effects does it have on individuals and society?',
    minWords: 250,
    minutes: 40,
    hints: ['Rising living costs and competitive workplaces', 'Stress, weaker family ties, less community life', 'Long-term health and burnout effects'],
  },
  {
    id: 't2-ads',
    topic: 'Shopping & Advertising',
    type: 'opinion',
    question: 'Advertising encourages people to buy things they do not really need, so it does more harm than good. To what extent do you agree or disagree?',
    minWords: 250,
    minutes: 40,
    hints: ['Impulse buying and financial pressure', 'Useful side: discovering new products and comparing prices', 'How informed consumers can still choose'],
  },
  {
    id: 't2-generations',
    topic: 'Family & Society',
    type: 'advantages-disadvantages',
    question: 'In some countries, young adults are living with their parents for longer than previous generations did. What are the advantages and disadvantages of this trend?',
    minWords: 250,
    minutes: 40,
    hints: ['Saving money, emotional support, helping parents', 'Less independence and privacy', 'Cultural norms vs housing costs'],
  },
  {
    id: 't2-food',
    topic: 'Food & Traditions',
    type: 'two-part',
    question: 'Traditional home-cooked meals are becoming less common in many families. What are the reasons for this change, and is it a positive or negative development?',
    minWords: 250,
    minutes: 40,
    hints: ['Busy schedules and affordable delivery/street food', 'Impact on health, budgets, and family time', 'Whether convenience frees up time for other things'],
  },
  {
    id: 't2-parks',
    topic: 'Urban Life',
    type: 'discussion',
    question: 'Some people think that space in crowded cities should be used for housing and businesses, while others argue that parks and green spaces are more important. Discuss both views and give your own opinion.',
    minWords: 250,
    minutes: 40,
    hints: ['Housing shortages and economic growth', 'Mental health, cooler air, community space', 'Mixing green areas into new developments'],
  },
  {
    id: 't2-news',
    topic: 'Media & Information',
    type: 'discussion',
    question: 'Some people prefer getting their news from social media, while others trust traditional newspapers and television more. Discuss both views and give your own opinion.',
    minWords: 250,
    minutes: 40,
    hints: ['Speed and varied voices on social media', 'Fact-checking and depth in traditional outlets', 'Risk of rumors vs slow reporting'],
  },
  {
    id: 't2-languages',
    topic: 'Languages & Culture',
    type: 'opinion',
    question: 'Learning a foreign language should be mandatory for all primary school students. To what extent do you agree or disagree?',
    minWords: 250,
    minutes: 40,
    hints: ['Younger learners pick up pronunciation faster', 'Career, travel, and cultural benefits', 'Possible workload or teacher shortages'],
  },
];

export const IELTS_TASK1_ACADEMIC: Task1AcademicPrompt[] = [
  {
    id: 't1a-commute',
    topic: 'City Commuting',
    chartType: 'bar',
    question: 'The bar chart shows the percentage of residents using four modes of transport to commute in a city in 2010 and 2024. Summarise the information by selecting and reporting the main features, and make comparisons where relevant.',
    minWords: 150,
    minutes: 20,
    chart: {
      title: 'Commuting Modes (% of residents)',
      unit: '%',
      labels: ['Motorbike', 'Car', 'Bus / Metro', 'Bicycle / Walk'],
      series: [
        { name: '2010', values: [54, 18, 16, 12] },
        { name: '2024', values: [38, 22, 29, 11] },
      ],
    },
  },
  {
    id: 't1a-coffee',
    topic: 'Coffee & Tea Spending',
    chartType: 'line',
    question: 'The line graph shows average monthly spending (in USD) on coffee shops and home-brewed drinks per household between 2018 and 2024. Summarise the information by selecting and reporting the main features, and make comparisons where relevant.',
    minWords: 150,
    minutes: 20,
    chart: {
      title: 'Monthly Drink Spending (USD)',
      unit: 'USD',
      labels: ['2018', '2019', '2020', '2021', '2022', '2023', '2024'],
      series: [
        { name: 'Coffee shops', values: [42, 46, 28, 35, 49, 56, 61] },
        { name: 'Home-brewed', values: [18, 19, 31, 29, 25, 24, 23] },
      ],
    },
  },
  {
    id: 't1a-freetime',
    topic: 'Free Time by Age',
    chartType: 'table',
    question: 'The table shows the average number of hours per week spent on four leisure activities by three age groups in 2024. Summarise the information by selecting and reporting the main features, and make comparisons where relevant.',
    minWords: 150,
    minutes: 20,
    chart: {
      title: 'Weekly Leisure Hours by Age Group',
      unit: 'hrs/wk',
      labels: ['Streaming / TV', 'Exercise', 'Reading', 'Meeting friends'],
      series: [
        { name: 'Ages 18–30', values: [11.5, 4.2, 2.1, 6.8] },
        { name: 'Ages 31–50', values: [8.4, 3.6, 3.5, 4.1] },
        { name: 'Ages 51+', values: [13.2, 4.8, 6.4, 3.9] },
      ],
    },
  },
  {
    id: 't1a-energy',
    topic: 'Electricity Sources',
    chartType: 'bar',
    question: 'The bar chart compares the share of electricity generated from four energy sources in a country in 2015 and 2025. Summarise the information by selecting and reporting the main features, and make comparisons where relevant.',
    minWords: 150,
    minutes: 20,
    chart: {
      title: 'Electricity Share by Source (%)',
      unit: '%',
      labels: ['Coal', 'Natural gas', 'Hydro', 'Solar & Wind'],
      series: [
        { name: '2015', values: [46, 28, 22, 4] },
        { name: '2025', values: [29, 25, 21, 25] },
      ],
    },
  },
  {
    id: 't1a-library',
    topic: 'Library Visits vs E-books',
    chartType: 'line',
    question: 'The line graph shows the number of physical book loans and e-book downloads (in thousands) at a city library from 2019 to 2024. Summarise the information by selecting and reporting the main features, and make comparisons where relevant.',
    minWords: 150,
    minutes: 20,
    chart: {
      title: 'City Library Loans (thousands)',
      unit: 'k',
      labels: ['2019', '2020', '2021', '2022', '2023', '2024'],
      series: [
        { name: 'Physical books', values: [120, 62, 78, 95, 92, 88] },
        { name: 'E-books', values: [34, 86, 98, 108, 124, 138] },
      ],
    },
  },
  {
    id: 't1a-visitors',
    topic: 'Regional Tourism',
    chartType: 'table',
    question: 'The table shows international visitor numbers (in millions) and average stay length (in days) across four destinations in 2024. Summarise the information by selecting and reporting the main features, and make comparisons where relevant.',
    minWords: 150,
    minutes: 20,
    chart: {
      title: 'International Visitors in 2024',
      unit: '',
      labels: ['Destination A', 'Destination B', 'Destination C', 'Destination D'],
      series: [
        { name: 'Visitors (millions)', values: [18.4, 12.6, 9.2, 6.5] },
        { name: 'Avg stay (days)', values: [6.2, 8.5, 4.8, 10.1] },
      ],
    },
  },
];

export const IELTS_TASK1_GENERAL: Task1GeneralPrompt[] = [
  {
    id: 't1g-noise',
    topic: 'Apartment Noise',
    tone: 'semi-formal',
    situation: 'Your neighbor in your apartment building has been playing loud music late at night for the past two weeks. Write a letter to your building manager.',
    bullets: [
      'Describe the problem and when it happens',
      'Explain how it is affecting you',
      'Say what action you would like the manager to take',
    ],
    minWords: 150,
    minutes: 20,
  },
  {
    id: 't1g-friend-visit',
    topic: 'Hosting a Friend',
    tone: 'informal',
    situation: 'An English-speaking friend is visiting your city for the first time next month and asked for advice. Write a letter to your friend.',
    bullets: [
      'Say how excited you are about their visit',
      'Suggest two places to see or foods to try',
      'Offer to meet them and explain your schedule',
    ],
    minWords: 150,
    minutes: 20,
  },
  {
    id: 't1g-refund',
    topic: 'Damaged Delivery',
    tone: 'formal',
    situation: 'You recently bought a piece of furniture online, and it arrived damaged. Write a letter to the store’s customer service manager.',
    bullets: [
      'Give details of what you ordered and when it arrived',
      'Describe the damage clearly',
      'State whether you want a replacement or a refund',
    ],
    minWords: 150,
    minutes: 20,
  },
  {
    id: 't1g-course',
    topic: 'Evening Class Inquiry',
    tone: 'semi-formal',
    situation: 'You want to join an evening language or cooking course at a local community center, but you need more information. Write a letter to the course coordinator.',
    bullets: [
      'Say which course you are interested in and why',
      'Ask about the schedule, fees, and class size',
      'Explain any special requirement or question you have',
    ],
    minWords: 150,
    minutes: 20,
  },
  {
    id: 't1g-apology',
    topic: 'Missed Dinner',
    tone: 'informal',
    situation: 'You had to miss a close friend’s birthday dinner at the last minute because of an unexpected problem. Write a letter to your friend.',
    bullets: [
      'Apologize for missing the dinner',
      'Explain what happened',
      'Suggest a way to make it up to them soon',
    ],
    minWords: 150,
    minutes: 20,
  },
  {
    id: 't1g-park',
    topic: 'Local Park Improvement',
    tone: 'formal',
    situation: 'The public park near your home is poorly maintained and lacks lighting in the evening. Write a letter to your local city council.',
    bullets: [
      'Explain how you and your neighbors use the park',
      'Describe the main problems you have noticed',
      'Suggest practical improvements the council could make',
    ],
    minWords: 150,
    minutes: 20,
  },
];

/** Optional 5-minute planning helper: turns a prompt + rough idea into a clean paragraph outline without writing the essay. */
export function ieltsWritingOutlinePrompt(params: {
  taskNum: WritingTaskNum;
  track: WritingTrack;
  promptText: string;
  learnerNotes?: string;
  targetBand: '5.5' | '6.0' | '6.5' | '7.0';
}): string {
  const { taskNum, track, promptText, learnerNotes, targetBand } = params;
  const label = taskNum === 2 ? 'IELTS Writing Task 2 (250+ words)' : `IELTS Writing Task 1 (${track}, 150+ words)`;

  return `You are an IELTS Writing coach helping a learner plan a ${label} response aimed at Band ${targetBand}.

Prompt:
${promptText}

Learner's rough ideas: """${learnerNotes || '(none yet)'}"""

Create a concise 4-part paragraph plan (bullet notes only—never write full essay paragraphs) plus 4 natural, topic-relevant collocations or linking expressions suitable for Band ${targetBand}. Keep explanations short and clear.

JSON shape: {"paragraphs": [{"label": string, "goal": string, "bullets": [string]}], "vocab": [{"phrase": string, "meaning": string}]}`;
}

/**
 * Grade an IELTS Writing Task 1 or Task 2 response on the 4 official criteria,
 * give inline sentence fixes, and rewrite the learner's OWN essay at the target band.
 */
export function ieltsWritingEvalPrompt(params: {
  taskNum: WritingTaskNum;
  track: WritingTrack;
  promptText: string;
  essay: string;
  wordCount: number;
  targetBand: '5.5' | '6.0' | '6.5' | '7.0';
}): string {
  const { taskNum, track, promptText, essay, wordCount, targetBand } = params;
  const minWords = taskNum === 2 ? 250 : 150;
  const taskCriterion = taskNum === 2 ? 'Task Response' : 'Task Achievement';
  const taskLabel = taskNum === 2 ? 'IELTS Writing Task 2 Essay' : `IELTS Writing Task 1 (${track === 'academic' ? 'Academic Report' : 'General Training Letter'})`;

  return `You are a supportive, realistic IELTS Writing examiner coaching a Vietnamese learner aiming for Band ${targetBand}.

Task: ${taskLabel} (minimum ${minWords} words; learner wrote ${wordCount} words)
Prompt:
${promptText}

Learner's writing:
"""${essay}"""

Evaluate honestly on the 4 official IELTS Writing criteria (0.5 steps from 4.0 to 8.5):
1. "taskResponse" (${taskCriterion}): did they answer every part of the prompt clearly? For Task 1 Academic, did they include a clear Overview and accurate comparisons? For Task 1 General, did they cover all 3 bullets in the right tone? For Task 2, is their position clear and supported?
2. "coherence" (Coherence & Cohesion): clear paragraphing, logical flow, natural linking without overusing mechanical signposts.
3. "vocabulary" (Lexical Resource): precision, natural collocations, paraphrasing, spelling.
4. "grammar" (Grammatical Range & Accuracy): mix of simple and complex sentences, punctuation, error control.
- "overall": average of the 4 criteria rounded to nearest 0.5 (e.g. 6.25 -> 6.5, 6.75 -> 7.0).
- "blocker": one punchy line (max 14 words) naming the #1 thing stopping them from reaching the next 0.5 band.
- "wordCountNote": short note confirming length is fine, OR explaining the impact if under ${minWords} words.

Then provide:
- "inlineFixes": 4–6 exact before-and-after fixes from their writing:
  - "original": exact short sentence/clause from their text
  - "better": clearer, higher-band version
  - "category": "task" | "cohesion" | "vocabulary" | "grammar"
  - "why": one short plain-English sentence
- "upgradedEssay": rewrite THEIR OWN essay/letter at Band ${targetBand} (${minWords}+ words, clean paragraphs). Keep their ideas and opinion; improve clarity, cohesion, collocations, and grammar without sounding bloated or robotic.
- "phrases": 3–5 reusable collocations or linking phrases that appear WORD-FOR-WORD in "upgradedEssay", each with "phrase", "meaning", and a new short "example".
- "encouragement": one warm sentence praising something specific they did well.

JSON shape: {"overall": number, "targetBand": string, "blocker": string, "wordCountNote": string, "criteria": {"taskResponse": {"band": number, "note": string}, "coherence": {"band": number, "note": string}, "vocabulary": {"band": number, "note": string}, "grammar": {"band": number, "note": string}}, "inlineFixes": [{"original": string, "better": string, "category": "task" | "cohesion" | "vocabulary" | "grammar", "why": string}], "upgradedEssay": string, "phrases": [{"phrase": string, "meaning": string, "example": string}], "encouragement": string}`;
}
