// IELTS Reading passages (Academic & General Training), verified questions, paraphrase maps, and band estimator.
// No-import TypeScript (house style). Every evidenceQuote is an exact substring of its evidenceParagraph.

export type ReadingTrack = 'academic' | 'general';
export type ReadingQuestionType = 'tfng' | 'mcq' | 'heading' | 'gap';

export type ReadingParagraph = {
  id: 'A' | 'B' | 'C' | 'D';
  text: string;
};

export type ParaphrasePair = {
  questionWords: string;
  passageWords: string;
};

export type ReadingQuestion = {
  id: string;
  type: ReadingQuestionType;
  prompt: string;
  options?: string[];
  wordLimit?: string;
  paragraphId?: 'A' | 'B' | 'C' | 'D';
  answer: string;
  acceptedAnswers?: string[];
  evidenceParagraph: 'A' | 'B' | 'C' | 'D';
  evidenceQuote: string;
  paraphraseMap: ParaphrasePair[];
  explanation: string;
};

export type ReadingPassage = {
  id: string;
  track: ReadingTrack;
  topic: string;
  title: string;
  minutes: number;
  paragraphs: ReadingParagraph[];
  questions: ReadingQuestion[];
};

export const IELTS_READING_PASSAGES: ReadingPassage[] = [
  // ================= ACADEMIC =================
  {
    id: 'acad-microforests',
    track: 'academic',
    topic: 'Urban Ecology',
    title: 'Pocket Forests in Crowded Cities',
    minutes: 10,
    paragraphs: [
      {
        id: 'A',
        text: 'In densely built cities, finding room for large public parks is rarely possible. Over the past decade, urban planners have turned to "micro-forests"—dense plots of native trees planted on spaces as small as a tennis court. The method, pioneered by Japanese botanist Akira Miyawaki, packs three to four saplings into every square meter so that young trees compete for sunlight and grow upward rapidly.',
      },
      {
        id: 'B',
        text: 'Unlike conventional city parks, which often rely on a handful of decorative species and regular mowing, micro-forests mimic natural woodlands. Planners first test the local soil and enrich it with compost or straw before planting up to forty native tree and shrub varieties together. After the first two or three years of watering and weeding, the miniature woodland becomes largely self-sustaining.',
      },
      {
        id: 'C',
        text: 'Field studies in the Netherlands and India suggest that these tiny plots cool surrounding streets by up to two degrees Celsius during heatwaves and absorb rainwater far faster than paved ground. They also attract up to eighteen times more insect and bird species than nearby grass lawns of the same size.',
      },
      {
        id: 'D',
        text: 'Critics point out that micro-forests are expensive to establish per square meter because soil preparation and dense planting require skilled labor. Even so, city councils increasingly view them as a practical tool: while a pocket forest cannot replace a regional nature reserve, it brings shade and wildlife directly to neighborhoods that previously had none.',
      },
    ],
    questions: [
      {
        id: 'mf-1',
        type: 'tfng',
        prompt: 'Micro-forests require at least the space of a football field to grow properly.',
        options: ['TRUE', 'FALSE', 'NOT GIVEN'],
        answer: 'FALSE',
        evidenceParagraph: 'A',
        evidenceQuote: 'dense plots of native trees planted on spaces as small as a tennis court.',
        paraphraseMap: [{ questionWords: 'at least the space of a football field', passageWords: 'spaces as small as a tennis court' }],
        explanation: 'Paragraph A contradicts the statement: they can be planted on areas as small as a tennis court.',
      },
      {
        id: 'mf-2',
        type: 'tfng',
        prompt: 'Akira Miyawaki received an international government prize for his planting method.',
        options: ['TRUE', 'FALSE', 'NOT GIVEN'],
        answer: 'NOT GIVEN',
        evidenceParagraph: 'A',
        evidenceQuote: 'The method, pioneered by Japanese botanist Akira Miyawaki, packs three to four saplings into every square meter',
        paraphraseMap: [{ questionWords: 'pioneered by', passageWords: 'pioneered by Japanese botanist Akira Miyawaki' }],
        explanation: 'Paragraph A names Miyawaki as the pioneer, but never mentions any prize or award.',
      },
      {
        id: 'mf-3',
        type: 'heading',
        paragraphId: 'B',
        prompt: 'Choose the best heading for Paragraph B.',
        options: [
          'How micro-forests are prepared and maintained',
          'Why decorative trees live longer in cities',
          'The cost of hiring city gardeners',
          'Countries where micro-forests failed',
        ],
        answer: 'How micro-forests are prepared and maintained',
        evidenceParagraph: 'B',
        evidenceQuote: 'Planners first test the local soil and enrich it with compost or straw before planting up to forty native tree and shrub varieties together.',
        paraphraseMap: [{ questionWords: 'prepared and maintained', passageWords: 'test the local soil and enrich it... first two or three years of watering and weeding' }],
        explanation: 'Paragraph B explains soil prep, dense native planting, and the short early care period.',
      },
      {
        id: 'mf-4',
        type: 'gap',
        prompt: 'Complete the sentence: After two to three years of early care, a micro-forest becomes mostly _________.',
        wordLimit: 'ONE WORD ONLY',
        answer: 'self-sustaining',
        acceptedAnswers: ['self-sustaining', 'self sustaining'],
        evidenceParagraph: 'B',
        evidenceQuote: 'After the first two or three years of watering and weeding, the miniature woodland becomes largely self-sustaining.',
        paraphraseMap: [{ questionWords: 'mostly', passageWords: 'largely' }],
        explanation: 'Paragraph B states the woodland becomes "largely self-sustaining" after two or three years.',
      },
      {
        id: 'mf-5',
        type: 'mcq',
        prompt: 'What is the main drawback of micro-forests mentioned in Paragraph D?',
        options: [
          'They attract too many insects into homes.',
          'Their high upfront cost per square meter.',
          'They block sunlight from nearby apartments.',
          'They cannot survive in hot climates.',
        ],
        answer: 'Their high upfront cost per square meter.',
        evidenceParagraph: 'D',
        evidenceQuote: 'Critics point out that micro-forests are expensive to establish per square meter because soil preparation and dense planting require skilled labor.',
        paraphraseMap: [{ questionWords: 'high upfront cost', passageWords: 'expensive to establish' }],
        explanation: 'Paragraph D says critics highlight the high cost of establishing them per square meter.',
      },
      {
        id: 'mf-6',
        type: 'tfng',
        prompt: 'Micro-forests support far more wildlife than an equal area of plain city grass.',
        options: ['TRUE', 'FALSE', 'NOT GIVEN'],
        answer: 'TRUE',
        evidenceParagraph: 'C',
        evidenceQuote: 'They also attract up to eighteen times more insect and bird species than nearby grass lawns of the same size.',
        paraphraseMap: [
          { questionWords: 'wildlife', passageWords: 'insect and bird species' },
          { questionWords: 'equal area of plain city grass', passageWords: 'nearby grass lawns of the same size' },
        ],
        explanation: 'Paragraph C confirms they attract up to 18 times more insect and bird species than lawns of the same size.',
      },
    ],
  },
  {
    id: 'acad-naps',
    track: 'academic',
    topic: 'Sleep & Health',
    title: 'The Science of the Short Afternoon Nap',
    minutes: 10,
    paragraphs: [
      {
        id: 'A',
        text: 'For much of the twentieth century, daytime napping in industrialized countries was often dismissed as a sign of laziness. Recent sleep research, however, paints a very different picture: a natural dip in alertness occurs in most adults between 1:00 and 3:00 p.m., driven by the body’s internal clock rather than simply by a heavy lunch.',
      },
      {
        id: 'B',
        text: 'Neuroscientists emphasize that nap length matters more than most people realize. A brief rest of 15 to 25 minutes keeps the sleeper in light stages of sleep, boosting memory, reaction time, and mood without leaving them groggy. Once a nap stretches beyond 30 minutes, the brain enters deep slow-wave sleep, and waking suddenly from it causes "sleep inertia"—a heavy, disoriented feeling that can linger for half an hour.',
      },
      {
        id: 'C',
        text: 'Timing is equally important. Taking even a short nap after 4:00 p.m. reduces the brain’s built-up "sleep pressure," making it harder to fall asleep at bedtime. Researchers also note that people who suffer from chronic insomnia are usually advised to skip daytime naps altogether so they can consolidate their rest at night.',
      },
      {
        id: 'D',
        text: 'Interestingly, a few trials have tested the "coffee nap," in which a person drinks a cup of coffee immediately before lying down for 20 minutes. Because caffeine takes roughly 20 minutes to reach the brain, it begins working just as the nap ends, producing sharper alertness than either coffee or a nap alone.',
      },
    ],
    questions: [
      {
        id: 'nap-1',
        type: 'tfng',
        prompt: 'The afternoon drop in energy is caused solely by eating a large lunch.',
        options: ['TRUE', 'FALSE', 'NOT GIVEN'],
        answer: 'FALSE',
        evidenceParagraph: 'A',
        evidenceQuote: 'driven by the body’s internal clock rather than simply by a heavy lunch.',
        paraphraseMap: [{ questionWords: 'drop in energy', passageWords: 'dip in alertness' }],
        explanation: 'Paragraph A says the dip is driven by the body’s internal clock, not simply by a heavy lunch.',
      },
      {
        id: 'nap-2',
        type: 'gap',
        prompt: 'Waking abruptly from deep sleep during a long nap causes a groggy state known as sleep _________.',
        wordLimit: 'ONE WORD ONLY',
        answer: 'inertia',
        acceptedAnswers: ['inertia'],
        evidenceParagraph: 'B',
        evidenceQuote: 'waking suddenly from it causes "sleep inertia"—a heavy, disoriented feeling that can linger for half an hour.',
        paraphraseMap: [{ questionWords: 'waking abruptly', passageWords: 'waking suddenly' }],
        explanation: 'Paragraph B names this heavy, disoriented feeling "sleep inertia".',
      },
      {
        id: 'nap-3',
        type: 'mcq',
        prompt: 'Why do researchers advise against napping after 4:00 p.m.?',
        options: [
          'It raises blood pressure during the evening.',
          'It makes falling asleep at night more difficult.',
          'It completely removes the benefits of caffeine.',
          'It causes vivid dreams.',
        ],
        answer: 'It makes falling asleep at night more difficult.',
        evidenceParagraph: 'C',
        evidenceQuote: 'Taking even a short nap after 4:00 p.m. reduces the brain’s built-up "sleep pressure," making it harder to fall asleep at bedtime.',
        paraphraseMap: [{ questionWords: 'more difficult', passageWords: 'harder' }],
        explanation: 'Paragraph C explains late naps reduce sleep pressure and make bedtime sleep harder.',
      },
      {
        id: 'nap-4',
        type: 'tfng',
        prompt: 'People with long-term insomnia are generally encouraged to take short 20-minute naps.',
        options: ['TRUE', 'FALSE', 'NOT GIVEN'],
        answer: 'FALSE',
        evidenceParagraph: 'C',
        evidenceQuote: 'people who suffer from chronic insomnia are usually advised to skip daytime naps altogether',
        paraphraseMap: [{ questionWords: 'long-term insomnia', passageWords: 'chronic insomnia' }],
        explanation: 'Paragraph C says the opposite: they are usually advised to skip daytime naps completely.',
      },
      {
        id: 'nap-5',
        type: 'tfng',
        prompt: 'Most European companies now provide dedicated nap rooms for their employees.',
        options: ['TRUE', 'FALSE', 'NOT GIVEN'],
        answer: 'NOT GIVEN',
        evidenceParagraph: 'A',
        evidenceQuote: 'For much of the twentieth century, daytime napping in industrialized countries was often dismissed as a sign of laziness.',
        paraphraseMap: [{ questionWords: 'European companies', passageWords: '(not mentioned)' }],
        explanation: 'The passage never mentions European companies or office nap rooms.',
      },
      {
        id: 'nap-6',
        type: 'heading',
        paragraphId: 'D',
        prompt: 'Choose the best heading for Paragraph D.',
        options: [
          'Combining caffeine with a brief rest',
          'Why coffee harms deep sleep',
          'How to wake up without an alarm',
          'A history of afternoon tea',
        ],
        answer: 'Combining caffeine with a brief rest',
        evidenceParagraph: 'D',
        evidenceQuote: 'a few trials have tested the "coffee nap," in which a person drinks a cup of coffee immediately before lying down for 20 minutes.',
        paraphraseMap: [{ questionWords: 'brief rest', passageWords: 'lying down for 20 minutes' }],
        explanation: 'Paragraph D focuses on the "coffee nap" and why caffeine plus a 20-minute nap boosts alertness.',
      },
    ],
  },
  {
    id: 'acad-maps',
    track: 'academic',
    topic: 'History & Culture',
    title: 'Why Renaissance Maps Were Full of Sea Monsters',
    minutes: 10,
    paragraphs: [
      {
        id: 'A',
        text: 'Pick up a European sea chart from the sixteenth century and you are likely to see giant whales, horned serpents, and ship-crushing octopuses swimming across the oceans. Modern viewers often assume these drawings were pure fantasy, placed there simply because mapmakers feared the unknown.',
      },
      {
        id: 'B',
        text: 'Historians of cartography tell a more nuanced story. In many cases, sailors genuinely reported sightings of unfamiliar marine animals—such as narwhals, walruses, or giant squid—and artists who had never left dry land tried to sketch them from verbal descriptions. A walrus described as having tusks and whiskers could easily become a fanged sea dragon on paper.',
      },
      {
        id: 'C',
        text: 'There was also a commercial motive. Large wall maps were luxury items bought by wealthy merchants and royal courts, not working tools carried aboard wooden ships. Mapmakers competed fiercely for buyers, and an empty expanse of blue ocean looked dull. Vivid illustrations made a map feel valuable and dramatic.',
      },
      {
        id: 'D',
        text: 'By the late seventeenth century, sea monsters began to vanish. As global trade routes expanded and scientific observation became fashionable, buyers preferred clean, measured charts packed with compass lines and depth soundings. The blank ocean was no longer a canvas for imagination; it had become a space to be measured.',
      },
    ],
    questions: [
      {
        id: 'map-1',
        type: 'tfng',
        prompt: 'Most sixteenth-century map artists personally sailed across the oceans to sketch marine life.',
        options: ['TRUE', 'FALSE', 'NOT GIVEN'],
        answer: 'FALSE',
        evidenceParagraph: 'B',
        evidenceQuote: 'artists who had never left dry land tried to sketch them from verbal descriptions.',
        paraphraseMap: [{ questionWords: 'personally sailed', passageWords: 'never left dry land' }],
        explanation: 'Paragraph B states the artists had never left dry land and relied on spoken descriptions.',
      },
      {
        id: 'map-2',
        type: 'mcq',
        prompt: 'According to Paragraph C, who mainly purchased large illustrated wall maps?',
        options: [
          'Ship captains navigating new trade routes',
          'Rich merchants and royal households',
          'University biology professors',
          'Local fishermen',
        ],
        answer: 'Rich merchants and royal households',
        evidenceParagraph: 'C',
        evidenceQuote: 'Large wall maps were luxury items bought by wealthy merchants and royal courts, not working tools carried aboard wooden ships.',
        paraphraseMap: [{ questionWords: 'rich merchants and royal households', passageWords: 'wealthy merchants and royal courts' }],
        explanation: 'Paragraph C notes they were luxury items for wealthy merchants and royal courts.',
      },
      {
        id: 'map-3',
        type: 'gap',
        prompt: 'In the late seventeenth century, buyers started preferring charts filled with compass lines and depth _________.',
        wordLimit: 'ONE WORD ONLY',
        answer: 'soundings',
        acceptedAnswers: ['soundings'],
        evidenceParagraph: 'D',
        evidenceQuote: 'buyers preferred clean, measured charts packed with compass lines and depth soundings.',
        paraphraseMap: [{ questionWords: 'filled with', passageWords: 'packed with' }],
        explanation: 'Paragraph D mentions "compass lines and depth soundings".',
      },
      {
        id: 'map-4',
        type: 'tfng',
        prompt: 'Mapmakers were legally fined if their drawings proved to be inaccurate.',
        options: ['TRUE', 'FALSE', 'NOT GIVEN'],
        answer: 'NOT GIVEN',
        evidenceParagraph: 'C',
        evidenceQuote: 'Mapmakers competed fiercely for buyers, and an empty expanse of blue ocean looked dull.',
        paraphraseMap: [{ questionWords: 'legally fined', passageWords: '(not mentioned)' }],
        explanation: 'No laws or fines against mapmakers are mentioned anywhere in the passage.',
      },
      {
        id: 'map-5',
        type: 'heading',
        paragraphId: 'B',
        prompt: 'Choose the best heading for Paragraph B.',
        options: [
          'How real animal sightings turned into monsters',
          'Why sailors refused to share their stories',
          'The cost of printing colored maps',
          'Ancient myths about sunken islands',
        ],
        answer: 'How real animal sightings turned into monsters',
        evidenceParagraph: 'B',
        evidenceQuote: 'A walrus described as having tusks and whiskers could easily become a fanged sea dragon on paper.',
        paraphraseMap: [{ questionWords: 'real animal sightings', passageWords: 'sightings of unfamiliar marine animals' }],
        explanation: 'Paragraph B explains how second-hand descriptions of real sea creatures became dramatic drawings.',
      },
      {
        id: 'map-6',
        type: 'tfng',
        prompt: 'Scientific habits and growing global trade contributed to the disappearance of sea monsters from maps.',
        options: ['TRUE', 'FALSE', 'NOT GIVEN'],
        answer: 'TRUE',
        evidenceParagraph: 'D',
        evidenceQuote: 'As global trade routes expanded and scientific observation became fashionable, buyers preferred clean, measured charts',
        paraphraseMap: [{ questionWords: 'growing global trade', passageWords: 'global trade routes expanded' }],
        explanation: 'Paragraph D links expanded trade routes and scientific observation to the disappearance of monsters.',
      },
    ],
  },
  {
    id: 'acad-architecture',
    track: 'academic',
    topic: 'Design & Psychology',
    title: 'How Everyday Buildings Quietly Shape Our Mood',
    minutes: 10,
    paragraphs: [
      {
        id: 'A',
        text: 'People spend nearly ninety percent of their lives indoors, yet few stop to notice how room proportions, daylight, and street fronts affect how they feel. Environmental psychologists have spent the past twenty years measuring these subtle reactions using heart-rate monitors and eye-tracking glasses.',
      },
      {
        id: 'B',
        text: 'One consistent finding involves street-level design. When pedestrians walk past long, blank glass or concrete walls, their walking speed increases and stress markers rise slightly—a pattern researchers call "boredom stress." By contrast, streets lined with varied shopfronts, doorways, and plants hold people’s attention and make walks feel shorter and calmer.',
      },
      {
        id: 'C',
        text: 'Inside buildings, ceiling height plays a surprising role. Studies by Joan Meyers-Levy found that higher ceilings encourage broader, more creative thinking, whereas lower ceilings help people focus on fine details and careful calculations. Neither is universally better; each suits a different kind of task.',
      },
      {
        id: 'D',
        text: 'Natural light may have the strongest effect of all. Hospital studies show that patients recovering in rooms with sunny views of trees tend to need slightly less pain medication and leave earlier than those facing a brick wall. Good design, researchers argue, is not merely decoration—it is a quiet form of public health.',
      },
    ],
    questions: [
      {
        id: 'arch-1',
        type: 'tfng',
        prompt: 'Walking past long blank walls tends to make pedestrians slow down and relax.',
        options: ['TRUE', 'FALSE', 'NOT GIVEN'],
        answer: 'FALSE',
        evidenceParagraph: 'B',
        evidenceQuote: 'When pedestrians walk past long, blank glass or concrete walls, their walking speed increases and stress markers rise slightly',
        paraphraseMap: [{ questionWords: 'slow down and relax', passageWords: 'walking speed increases and stress markers rise' }],
        explanation: 'Paragraph B shows the opposite: people walk faster and show slightly higher stress.',
      },
      {
        id: 'arch-2',
        type: 'mcq',
        prompt: 'According to Paragraph C, what are lower ceilings most helpful for?',
        options: [
          'Brainstorming big creative ideas',
          'Tasks requiring close attention to detail',
          'Reducing indoor noise levels',
          'Helping patients recover faster',
        ],
        answer: 'Tasks requiring close attention to detail',
        evidenceParagraph: 'C',
        evidenceQuote: 'whereas lower ceilings help people focus on fine details and careful calculations.',
        paraphraseMap: [{ questionWords: 'close attention to detail', passageWords: 'focus on fine details' }],
        explanation: 'Paragraph C states lower ceilings support focus on fine details and careful calculations.',
      },
      {
        id: 'arch-3',
        type: 'gap',
        prompt: 'Hospital patients in sunlit rooms overlooking trees often require less pain _________.',
        wordLimit: 'ONE WORD ONLY',
        answer: 'medication',
        acceptedAnswers: ['medication'],
        evidenceParagraph: 'D',
        evidenceQuote: 'patients recovering in rooms with sunny views of trees tend to need slightly less pain medication',
        paraphraseMap: [{ questionWords: 'require', passageWords: 'need' }],
        explanation: 'Paragraph D says those patients tend to need slightly less pain "medication".',
      },
      {
        id: 'arch-4',
        type: 'tfng',
        prompt: 'High-ceilinged rooms are always more expensive to heat and cool than low-ceilinged ones.',
        options: ['TRUE', 'FALSE', 'NOT GIVEN'],
        answer: 'NOT GIVEN',
        evidenceParagraph: 'C',
        evidenceQuote: 'Neither is universally better; each suits a different kind of task.',
        paraphraseMap: [{ questionWords: 'heat and cool', passageWords: '(not mentioned)' }],
        explanation: 'Energy costs for heating or cooling are never discussed in the passage.',
      },
      {
        id: 'arch-5',
        type: 'tfng',
        prompt: 'Researchers have used wearable devices to study how people react to buildings.',
        options: ['TRUE', 'FALSE', 'NOT GIVEN'],
        answer: 'TRUE',
        evidenceParagraph: 'A',
        evidenceQuote: 'measuring these subtle reactions using heart-rate monitors and eye-tracking glasses.',
        paraphraseMap: [{ questionWords: 'wearable devices', passageWords: 'heart-rate monitors and eye-tracking glasses' }],
        explanation: 'Paragraph A specifically mentions heart-rate monitors and eye-tracking glasses.',
      },
      {
        id: 'arch-6',
        type: 'heading',
        paragraphId: 'D',
        prompt: 'Choose the best heading for Paragraph D.',
        options: [
          'The healing value of daylight and natural views',
          'Why brick buildings last longer than glass',
          'How to choose bedroom paint colors',
          'Hospital waiting times in big cities',
        ],
        answer: 'The healing value of daylight and natural views',
        evidenceParagraph: 'D',
        evidenceQuote: 'Natural light may have the strongest effect of all. Hospital studies show that patients recovering in rooms with sunny views of trees tend to need slightly less pain medication',
        paraphraseMap: [{ questionWords: 'healing value', passageWords: 'recovering... need slightly less pain medication and leave earlier' }],
        explanation: 'Paragraph D focuses on natural light, views of trees, and faster hospital recovery.',
      },
    ],
  },

  // ================= GENERAL TRAINING =================
  {
    id: 'gen-sports-center',
    track: 'general',
    topic: 'Community Notice',
    title: 'Greenway Community Sports Center: Member Guide',
    minutes: 8,
    paragraphs: [
      {
        id: 'A',
        text: 'Welcome to Greenway Community Sports Center. Our main gym, indoor lap pool, and badminton courts are open daily from 6:00 a.m. to 10:00 p.m., including public holidays (closing early at 6:00 p.m. on New Year’s Day). Every new member receives one complimentary 30-minute fitness induction during their first month.',
      },
      {
        id: 'B',
        text: 'Badminton and squash courts must be booked online up to seven days in advance. If your plans change, please cancel at least four hours before your slot; late cancellations or no-shows incur a $5 fee. Walk-in players may use any empty court, provided they check in at reception first.',
      },
      {
        id: 'C',
        text: 'Day lockers are free to use with your membership wristband, but all items must be cleared before closing time. Any padlock or belongings left overnight are moved to Lost Property at reception and held for 14 days before being donated to local charities.',
      },
      {
        id: 'D',
        text: 'Members may freeze their monthly pass for up to 60 days per calendar year at no cost—ideal for long trips or injury recovery. Simply email membership@greenwaycenter.org at least five working days before your next billing date.',
      },
    ],
    questions: [
      {
        id: 'gs-1',
        type: 'tfng',
        prompt: 'The sports center is closed on all public holidays.',
        options: ['TRUE', 'FALSE', 'NOT GIVEN'],
        answer: 'FALSE',
        evidenceParagraph: 'A',
        evidenceQuote: 'open daily from 6:00 a.m. to 10:00 p.m., including public holidays',
        paraphraseMap: [{ questionWords: 'closed on all public holidays', passageWords: 'open daily... including public holidays' }],
        explanation: 'Paragraph A says it is open on public holidays (with an early 6 p.m. close on New Year’s Day).',
      },
      {
        id: 'gs-2',
        type: 'gap',
        prompt: 'To avoid a $5 charge, court bookings must be canceled at least _________ hours beforehand.',
        wordLimit: 'ONE WORD OR A NUMBER',
        answer: 'four',
        acceptedAnswers: ['four', '4'],
        evidenceParagraph: 'B',
        evidenceQuote: 'please cancel at least four hours before your slot; late cancellations or no-shows incur a $5 fee.',
        paraphraseMap: [{ questionWords: 'charge', passageWords: 'fee' }],
        explanation: 'Paragraph B states cancellations must be made at least four hours before the slot.',
      },
      {
        id: 'gs-3',
        type: 'tfng',
        prompt: 'Walk-in visitors are never allowed to use the badminton courts.',
        options: ['TRUE', 'FALSE', 'NOT GIVEN'],
        answer: 'FALSE',
        evidenceParagraph: 'B',
        evidenceQuote: 'Walk-in players may use any empty court, provided they check in at reception first.',
        paraphraseMap: [{ questionWords: 'never allowed', passageWords: 'may use any empty court' }],
        explanation: 'Paragraph B allows walk-in players to use empty courts after checking in at reception.',
      },
      {
        id: 'gs-4',
        type: 'mcq',
        prompt: 'What happens to belongings left in a locker overnight after two weeks?',
        options: [
          'They are mailed to the member’s home address.',
          'They are given away to local charities.',
          'The member pays a daily storage fee.',
          'They are thrown away immediately.',
        ],
        answer: 'They are given away to local charities.',
        evidenceParagraph: 'C',
        evidenceQuote: 'held for 14 days before being donated to local charities.',
        paraphraseMap: [
          { questionWords: 'two weeks', passageWords: '14 days' },
          { questionWords: 'given away', passageWords: 'donated' },
        ],
        explanation: 'Paragraph C states items are held for 14 days and then donated to local charities.',
      },
      {
        id: 'gs-5',
        type: 'tfng',
        prompt: 'There is a small administrative charge for freezing a membership during a holiday.',
        options: ['TRUE', 'FALSE', 'NOT GIVEN'],
        answer: 'FALSE',
        evidenceParagraph: 'D',
        evidenceQuote: 'Members may freeze their monthly pass for up to 60 days per calendar year at no cost',
        paraphraseMap: [{ questionWords: 'small administrative charge', passageWords: 'at no cost' }],
        explanation: 'Paragraph D confirms freezing a pass up to 60 days per year is free ("at no cost").',
      },
      {
        id: 'gs-6',
        type: 'tfng',
        prompt: 'Personal trainers are available for private swimming lessons on Sundays.',
        options: ['TRUE', 'FALSE', 'NOT GIVEN'],
        answer: 'NOT GIVEN',
        evidenceParagraph: 'A',
        evidenceQuote: 'Every new member receives one complimentary 30-minute fitness induction during their first month.',
        paraphraseMap: [{ questionWords: 'private swimming lessons', passageWords: '(not mentioned)' }],
        explanation: 'The guide mentions a free fitness induction, not private swimming lessons.',
      },
    ],
  },
  {
    id: 'gen-river-ferry',
    track: 'general',
    topic: 'Travel Guide',
    title: 'City River Bus: Weekend Passenger Guide',
    minutes: 8,
    paragraphs: [
      {
        id: 'A',
        text: 'The City River Bus runs along five central piers every 30 minutes on Saturdays and Sundays, from 7:30 a.m. until 8:30 p.m. A single ride costs 15,000 VND regardless of distance, and children under one meter tall travel free when accompanied by an adult.',
      },
      {
        id: 'B',
        text: 'Tickets can be bought at the pier kiosk or through the official River Bus app. Because weekend sunset sailings (4:30 p.m. to 6:30 p.m.) regularly sell out, passengers are strongly advised to reserve online at least one day ahead. Boarding closes five minutes before departure.',
      },
      {
        id: 'C',
        text: 'Each vessel has air-conditioned indoor seating as well as a small open deck at the back—the favorite spot for photos. Folding bicycles are welcome on board at no extra charge, though full-size bikes and motorbikes cannot be carried.',
      },
      {
        id: 'D',
        text: 'During heavy tropical rainstorms, departures may be delayed or temporarily paused for passenger safety. If your sailing is canceled by the operator, you can either switch to the next available boat or claim a full refund at the ticket desk within seven days.',
      },
    ],
    questions: [
      {
        id: 'rf-1',
        type: 'tfng',
        prompt: 'The ticket price depends on how many piers you travel past.',
        options: ['TRUE', 'FALSE', 'NOT GIVEN'],
        answer: 'FALSE',
        evidenceParagraph: 'A',
        evidenceQuote: 'A single ride costs 15,000 VND regardless of distance',
        paraphraseMap: [{ questionWords: 'depends on how many piers', passageWords: 'regardless of distance' }],
        explanation: 'Paragraph A states the fare is flat (15,000 VND) regardless of distance.',
      },
      {
        id: 'rf-2',
        type: 'mcq',
        prompt: 'Why should passengers book sunset trips in advance?',
        options: [
          'Online tickets are half price after 4:30 p.m.',
          'The pier ticket desk closes in the afternoon.',
          'Those sailings frequently run out of seats.',
          'Boats only depart if ten people book.',
        ],
        answer: 'Those sailings frequently run out of seats.',
        evidenceParagraph: 'B',
        evidenceQuote: 'Because weekend sunset sailings (4:30 p.m. to 6:30 p.m.) regularly sell out, passengers are strongly advised to reserve online at least one day ahead.',
        paraphraseMap: [{ questionWords: 'frequently run out of seats', passageWords: 'regularly sell out' }],
        explanation: 'Paragraph B explains sunset sailings regularly sell out.',
      },
      {
        id: 'rf-3',
        type: 'tfng',
        prompt: 'Passengers can bring a folding bicycle on the ferry without paying extra.',
        options: ['TRUE', 'FALSE', 'NOT GIVEN'],
        answer: 'TRUE',
        evidenceParagraph: 'C',
        evidenceQuote: 'Folding bicycles are welcome on board at no extra charge',
        paraphraseMap: [{ questionWords: 'without paying extra', passageWords: 'at no extra charge' }],
        explanation: 'Paragraph C confirms folding bicycles are allowed at no extra charge.',
      },
      {
        id: 'rf-4',
        type: 'gap',
        prompt: 'If a boat is canceled due to weather, passengers have up to _________ days to ask for a full refund.',
        wordLimit: 'ONE WORD OR A NUMBER',
        answer: 'seven',
        acceptedAnswers: ['seven', '7'],
        evidenceParagraph: 'D',
        evidenceQuote: 'claim a full refund at the ticket desk within seven days.',
        paraphraseMap: [{ questionWords: 'ask for', passageWords: 'claim' }],
        explanation: 'Paragraph D says refunds can be claimed within seven days.',
      },
      {
        id: 'rf-5',
        type: 'tfng',
        prompt: 'Hot drinks and snacks are sold inside the air-conditioned cabin.',
        options: ['TRUE', 'FALSE', 'NOT GIVEN'],
        answer: 'NOT GIVEN',
        evidenceParagraph: 'C',
        evidenceQuote: 'Each vessel has air-conditioned indoor seating as well as a small open deck at the back',
        paraphraseMap: [{ questionWords: 'drinks and snacks', passageWords: '(not mentioned)' }],
        explanation: 'The guide describes seating and the open deck, but never mentions food or drink sales.',
      },
      {
        id: 'rf-6',
        type: 'heading',
        paragraphId: 'D',
        prompt: 'Choose the best heading for Paragraph D.',
        options: [
          'Weather delays and refund options',
          'Best photo spots along the river',
          'How to download the River Bus app',
          'Discount passes for weekday commuters',
        ],
        answer: 'Weather delays and refund options',
        evidenceParagraph: 'D',
        evidenceQuote: 'During heavy tropical rainstorms, departures may be delayed or temporarily paused for passenger safety.',
        paraphraseMap: [{ questionWords: 'refund options', passageWords: 'switch to the next available boat or claim a full refund' }],
        explanation: 'Paragraph D covers storm delays, cancellations, rebooking, and refunds.',
      },
    ],
  },
  {
    id: 'gen-monsoon-home',
    track: 'general',
    topic: 'Practical Advice',
    title: 'Preparing Your Apartment for the Rainy Season',
    minutes: 8,
    paragraphs: [
      {
        id: 'A',
        text: 'Sudden tropical downpours can catch apartment residents off guard, turning a small balcony drain blockage into indoor water damage within minutes. Taking thirty minutes to inspect your home before the wettest months begin can prevent costly repairs later.',
      },
      {
        id: 'B',
        text: 'Start outside on your balcony. Clear fallen leaves and dust from floor drains, and check that sliding glass tracks are free of grit so doors shut tightly. If wind-driven rain often slips under your balcony door, a cheap rubber weather-strip from any hardware store seals the gap effectively.',
      },
      {
        id: 'C',
        text: 'Indoors, humidity is the quieter enemy. Clothes, leather shoes, and wooden cabinets quickly develop mold when indoor air stays damp. Opening windows briefly on dry mornings creates cross-ventilation, while placing small moisture-absorber boxes inside wardrobes keeps fabrics fresh without running the air conditioner all day.',
      },
      {
        id: 'D',
        text: 'Finally, check your electrical safety. Move power strips off the floor onto a shelf or mount them to the wall, especially near balconies and windows. Keep a charged power bank and a small flashlight in one easy-to-reach drawer in case a heavy storm briefly knocks out building power.',
      },
    ],
    questions: [
      {
        id: 'mh-1',
        type: 'tfng',
        prompt: 'A blocked balcony drain can cause water to enter the apartment very quickly during heavy rain.',
        options: ['TRUE', 'FALSE', 'NOT GIVEN'],
        answer: 'TRUE',
        evidenceParagraph: 'A',
        evidenceQuote: 'turning a small balcony drain blockage into indoor water damage within minutes.',
        paraphraseMap: [{ questionWords: 'very quickly', passageWords: 'within minutes' }],
        explanation: 'Paragraph A warns that a small drain blockage can cause indoor water damage within minutes.',
      },
      {
        id: 'mh-2',
        type: 'gap',
        prompt: 'An inexpensive rubber _________ can stop rain from blowing underneath a balcony door.',
        wordLimit: 'ONE WORD ONLY',
        answer: 'weather-strip',
        acceptedAnswers: ['weather-strip', 'weather strip'],
        evidenceParagraph: 'B',
        evidenceQuote: 'a cheap rubber weather-strip from any hardware store seals the gap effectively.',
        paraphraseMap: [{ questionWords: 'inexpensive', passageWords: 'cheap' }],
        explanation: 'Paragraph B recommends a cheap rubber "weather-strip" to seal the gap.',
      },
      {
        id: 'mh-3',
        type: 'mcq',
        prompt: 'What does Paragraph C suggest as a low-energy way to prevent wardrobe mold?',
        options: [
          'Running the air conditioner 24 hours a day',
          'Putting moisture-absorber boxes inside wardrobes',
          'Washing leather shoes every week',
          'Keeping all windows shut all month',
        ],
        answer: 'Putting moisture-absorber boxes inside wardrobes',
        evidenceParagraph: 'C',
        evidenceQuote: 'placing small moisture-absorber boxes inside wardrobes keeps fabrics fresh without running the air conditioner all day.',
        paraphraseMap: [{ questionWords: 'low-energy way', passageWords: 'without running the air conditioner all day' }],
        explanation: 'Paragraph C recommends moisture-absorber boxes instead of running AC all day.',
      },
      {
        id: 'mh-4',
        type: 'tfng',
        prompt: 'Landlords are legally required to replace damaged balcony weather-strips.',
        options: ['TRUE', 'FALSE', 'NOT GIVEN'],
        answer: 'NOT GIVEN',
        evidenceParagraph: 'B',
        evidenceQuote: 'a cheap rubber weather-strip from any hardware store seals the gap effectively.',
        paraphraseMap: [{ questionWords: 'landlords', passageWords: '(not mentioned)' }],
        explanation: 'The passage never mentions landlords or legal duties.',
      },
      {
        id: 'mh-5',
        type: 'tfng',
        prompt: 'Power strips near windows should be kept flat on the floor for stability.',
        options: ['TRUE', 'FALSE', 'NOT GIVEN'],
        answer: 'FALSE',
        evidenceParagraph: 'D',
        evidenceQuote: 'Move power strips off the floor onto a shelf or mount them to the wall, especially near balconies and windows.',
        paraphraseMap: [{ questionWords: 'kept flat on the floor', passageWords: 'Move power strips off the floor' }],
        explanation: 'Paragraph D advises moving power strips OFF the floor.',
      },
      {
        id: 'mh-6',
        type: 'heading',
        paragraphId: 'C',
        prompt: 'Choose the best heading for Paragraph C.',
        options: [
          'Managing indoor dampness and mold',
          'Choosing the right balcony plants',
          'How to repair a leaking roof',
          'Preparing an emergency storm kit',
        ],
        answer: 'Managing indoor dampness and mold',
        evidenceParagraph: 'C',
        evidenceQuote: 'Indoors, humidity is the quieter enemy. Clothes, leather shoes, and wooden cabinets quickly develop mold when indoor air stays damp.',
        paraphraseMap: [{ questionWords: 'indoor dampness', passageWords: 'humidity... indoor air stays damp' }],
        explanation: 'Paragraph C focuses on indoor humidity, cross-ventilation, and stopping mold.',
      },
    ],
  },
  {
    id: 'gen-coworking',
    track: 'general',
    topic: 'Workplace Info',
    title: 'Choosing a Local Study & Work Space: Two Passes Compared',
    minutes: 8,
    paragraphs: [
      {
        id: 'A',
        text: 'For people who get distracted at home or tired of noisy cafes, neighborhood study spaces offer a middle ground. Two popular options in District 3—QuietLeaf and LoftHub—both sell flexible monthly passes, yet they cater to noticeably different routines.',
      },
      {
        id: 'B',
        text: 'QuietLeaf focuses on silent, library-style focus. Phone calls are restricted to four soundproof booths near the entrance, and background music is kept off. Its Flex Pass ($45/month) covers weekday access from 8:00 a.m. to 8:00 p.m., unlimited filtered water and tea, and 50 free black-and-white printed pages.',
      },
      {
        id: 'C',
        text: 'LoftHub is livelier and built for collaboration. Open tables encourage small group discussions, and a barista counter serves discounted espresso drinks. Its Anytime Pass ($68/month) includes 24/7 keycard entry, weekend access, and two hours of free meeting-room booking each week.',
      },
      {
        id: 'D',
        text: 'Both spaces let newcomers try a single day pass ($6 at QuietLeaf, $9 at LoftHub) and deduct that fee from your first month if you sign up within 48 hours. Before committing, visitors should test the space at the exact time of day they normally plan to work, as afternoon crowding can change the atmosphere.',
      },
    ],
    questions: [
      {
        id: 'cw-1',
        type: 'tfng',
        prompt: 'At QuietLeaf, members can take phone calls freely at any open desk.',
        options: ['TRUE', 'FALSE', 'NOT GIVEN'],
        answer: 'FALSE',
        evidenceParagraph: 'B',
        evidenceQuote: 'Phone calls are restricted to four soundproof booths near the entrance',
        paraphraseMap: [{ questionWords: 'freely at any open desk', passageWords: 'restricted to four soundproof booths' }],
        explanation: 'Paragraph B states phone calls are only allowed inside the four soundproof booths.',
      },
      {
        id: 'cw-2',
        type: 'tfng',
        prompt: 'QuietLeaf’s Flex Pass includes weekend entry.',
        options: ['TRUE', 'FALSE', 'NOT GIVEN'],
        answer: 'FALSE',
        evidenceParagraph: 'B',
        evidenceQuote: 'Its Flex Pass ($45/month) covers weekday access from 8:00 a.m. to 8:00 p.m.',
        paraphraseMap: [{ questionWords: 'weekend entry', passageWords: 'weekday access' }],
        explanation: 'Paragraph B says the Flex Pass covers weekday access (whereas LoftHub includes weekends).',
      },
      {
        id: 'cw-3',
        type: 'mcq',
        prompt: 'Which feature is included in LoftHub’s Anytime Pass?',
        options: [
          '50 free printed pages every month',
          'Completely silent desks with no music',
          'Two hours of meeting-room use per week',
          'Free espresso drinks all day',
        ],
        answer: 'Two hours of meeting-room use per week',
        evidenceParagraph: 'C',
        evidenceQuote: 'includes 24/7 keycard entry, weekend access, and two hours of free meeting-room booking each week.',
        paraphraseMap: [{ questionWords: 'meeting-room use', passageWords: 'meeting-room booking' }],
        explanation: 'Paragraph C lists two hours of free meeting-room booking each week (espresso is discounted, not free).',
      },
      {
        id: 'cw-4',
        type: 'gap',
        prompt: 'If you join within _________ hours of trying a day pass, the trial cost is taken off your first monthly bill.',
        wordLimit: 'ONE NUMBER',
        answer: '48',
        acceptedAnswers: ['48', 'forty-eight'],
        evidenceParagraph: 'D',
        evidenceQuote: 'deduct that fee from your first month if you sign up within 48 hours.',
        paraphraseMap: [
          { questionWords: 'join', passageWords: 'sign up' },
          { questionWords: 'taken off', passageWords: 'deduct' },
        ],
        explanation: 'Paragraph D says the day-pass fee is deducted if you sign up within 48 hours.',
      },
      {
        id: 'cw-5',
        type: 'tfng',
        prompt: 'LoftHub offers free underground motorbike parking for monthly members.',
        options: ['TRUE', 'FALSE', 'NOT GIVEN'],
        answer: 'NOT GIVEN',
        evidenceParagraph: 'C',
        evidenceQuote: 'Its Anytime Pass ($68/month) includes 24/7 keycard entry, weekend access, and two hours of free meeting-room booking each week.',
        paraphraseMap: [{ questionWords: 'motorbike parking', passageWords: '(not mentioned)' }],
        explanation: 'Parking is never mentioned for either space.',
      },
      {
        id: 'cw-6',
        type: 'tfng',
        prompt: 'The passage recommends trying a space at the same hour you usually work.',
        options: ['TRUE', 'FALSE', 'NOT GIVEN'],
        answer: 'TRUE',
        evidenceParagraph: 'D',
        evidenceQuote: 'visitors should test the space at the exact time of day they normally plan to work',
        paraphraseMap: [{ questionWords: 'same hour you usually work', passageWords: 'exact time of day they normally plan to work' }],
        explanation: 'Paragraph D recommends testing at the exact time of day you plan to work.',
      },
    ],
  },
];

/** Case-insensitive, whitespace/punctuation-tolerant answer check for all Reading question types. */
export function checkReadingAnswer(q: ReadingQuestion, userAnswer: string): boolean {
  const norm = (s: string) =>
    s
      .toLowerCase()
      .replace(/[’']/g, "'")
      .replace(/[^a-z0-9'\- ]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  const got = norm(userAnswer);
  if (!got) return false;
  const accepted = q.acceptedAnswers && q.acceptedAnswers.length ? q.acceptedAnswers : [q.answer];
  return accepted.some((a) => norm(a) === got);
}

/** Map a Reading drill accuracy ratio to a realistic IELTS Reading band in 0.5 steps. */
export function estimateReadingBand(correct: number, total: number, track: ReadingTrack): number {
  if (total <= 0) return 5.0;
  const pct = correct / total;
  if (track === 'academic') {
    if (pct >= 0.95) return 8.5;
    if (pct >= 0.85) return 8.0;
    if (pct >= 0.78) return 7.5;
    if (pct >= 0.70) return 7.0;
    if (pct >= 0.60) return 6.5;
    if (pct >= 0.50) return 6.0;
    if (pct >= 0.40) return 5.5;
    if (pct >= 0.30) return 5.0;
    return 4.5;
  }
  // General Training curve is slightly stricter at top bands
  if (pct >= 0.97) return 8.5;
  if (pct >= 0.90) return 8.0;
  if (pct >= 0.83) return 7.5;
  if (pct >= 0.76) return 7.0;
  if (pct >= 0.67) return 6.5;
  if (pct >= 0.58) return 6.0;
  if (pct >= 0.48) return 5.5;
  if (pct >= 0.38) return 5.0;
  return 4.5;
}

/** Optional AI coach prompt when the learner taps "Explain why" on a missed Reading question. */
export function ieltsReadingExplainPrompt(params: {
  passageTitle: string;
  paragraphText: string;
  question: string;
  userAnswer: string;
  correctAnswer: string;
}): string {
  const { passageTitle, paragraphText, question, userAnswer, correctAnswer } = params;
  return `You are a friendly IELTS Reading coach helping a Vietnamese learner understand a question they missed.

Passage: ${passageTitle}
Relevant paragraph: """${paragraphText}"""
Question: ${question}
Learner's answer: "${userAnswer || '(blank)'}"
Correct answer: "${correctAnswer}"

Explain in 2 short, simple sentences:
1. Why "${correctAnswer}" is right (pointing to the exact wording/paraphrase in the paragraph).
2. What common IELTS trap caused the mistake (e.g., FALSE vs NOT GIVEN, synonym trap, or word-limit slip) and one quick tip to catch it next time.

JSON shape: {"explanation": string, "trapType": string, "tip": string}`;
}
