// IELTS Listening (Sections 1–4) scripts, verified distractor/answer quotes, questions, and band estimator.
// No-import TypeScript (house style). Every answerQuote and distractorQuote is an exact substring of its transcript line.

export type ListeningSectionNum = 1 | 2 | 3 | 4;
export type ListeningQuestionType = 'gap' | 'mcq' | 'matching';
export type SpeakerAccent = 'US' | 'UK' | 'AU';

export type TranscriptLine = {
  id: string;
  speaker: string;
  accent: SpeakerAccent;
  text: string;
};

export type ListeningQuestion = {
  id: string;
  type: ListeningQuestionType;
  prompt: string;
  options?: string[];
  wordLimit?: string;
  answer: string;
  acceptedAnswers?: string[];
  answerLineId: string;
  answerQuote: string;
  distractorLineId?: string;
  distractorQuote?: string;
  distractorNote?: string;
  explanation: string;
};

export type ListeningSet = {
  id: string;
  section: ListeningSectionNum;
  topic: string;
  title: string;
  context: string;
  transcript: TranscriptLine[];
  questions: ListeningQuestion[];
};

export const IELTS_LISTENING_SETS: ListeningSet[] = [
  // ================= SECTION 1 =================
  {
    id: 's1-homestay',
    section: 1,
    topic: 'Travel Booking',
    title: 'Booking a Weekend Homestay',
    context: 'A guest calls a small mountain homestay to book a room for a weekend trip.',
    transcript: [
      { id: 'h1', speaker: 'Host', accent: 'UK', text: 'Pine Hill Homestay, Claire speaking. How can I help?' },
      { id: 'h2', speaker: 'Guest', accent: 'US', text: 'Hi Claire, I’d like to book a double room for two nights next weekend—arriving Friday the 14th.' },
      { id: 'h3', speaker: 'Host', accent: 'UK', text: 'Let me check. Oh, Friday the 14th is completely full because of the flower festival. We do have a lovely garden room free from Saturday the 15th to Monday the 17th.' },
      { id: 'h4', speaker: 'Guest', accent: 'US', text: 'Actually, Saturday to Monday works even better—I can take Monday off. How much is the garden room?' },
      { id: 'h5', speaker: 'Host', accent: 'UK', text: 'Our standard rate is 45 dollars a night, though since you’re staying two nights off-peak on Sunday, it comes down to 38 dollars per night, including breakfast.' },
      { id: 'h6', speaker: 'Guest', accent: 'US', text: 'Great! Does the price include airport pickup?' },
      { id: 'h7', speaker: 'Host', accent: 'UK', text: 'Not included, I’m afraid. A local taxi is about 18 dollars, or our shared shuttle bus is just 7 dollars per person if you reserve it by Thursday.' },
      { id: 'h8', speaker: 'Guest', accent: 'US', text: 'Let’s add the shuttle bus, please. Oh, and what time is check-in?' },
      { id: 'h9', speaker: 'Host', accent: 'UK', text: 'Normally 2:00 p.m., though you’re welcome to drop your bags off any time after 10:00 a.m. Could I take your surname for the booking?' },
      { id: 'h10', speaker: 'Guest', accent: 'US', text: 'Sure, it’s Tran—T-R-A-N. And do you need a deposit today?' },
      { id: 'h11', speaker: 'Host', accent: 'UK', text: 'No deposit needed. Just pay by card or cash when you arrive. We’re at 24 Willow Road, right opposite the old bakery.' },
    ],
    questions: [
      {
        id: 'hs-1',
        type: 'gap',
        prompt: 'Check-in date: Saturday, _________',
        wordLimit: 'ONE NUMBER',
        answer: '15',
        acceptedAnswers: ['15', '15th', 'fifteenth'],
        answerLineId: 'h3',
        answerQuote: 'free from Saturday the 15th to Monday the 17th.',
        distractorLineId: 'h2',
        distractorQuote: 'arriving Friday the 14th.',
        distractorNote: 'The guest first asks for Friday the 14th, but it is full so they switch to Saturday the 15th.',
        explanation: 'They agree on Saturday the 15th to Monday the 17th.',
      },
      {
        id: 'hs-2',
        type: 'gap',
        prompt: 'Room price agreed: $_________ per night',
        wordLimit: 'ONE NUMBER',
        answer: '38',
        acceptedAnswers: ['38', 'thirty-eight'],
        answerLineId: 'h5',
        answerQuote: 'it comes down to 38 dollars per night',
        distractorLineId: 'h5',
        distractorQuote: 'Our standard rate is 45 dollars a night',
        distractorNote: '45 dollars is the standard rate before the off-peak discount.',
        explanation: 'The discounted rate for his stay is 38 dollars per night.',
      },
      {
        id: 'hs-3',
        type: 'mcq',
        prompt: 'How will the guest get from the airport to the homestay?',
        options: ['Free hotel pickup', 'Local taxi', 'Shared shuttle bus'],
        answer: 'Shared shuttle bus',
        answerLineId: 'h8',
        answerQuote: 'Let’s add the shuttle bus, please.',
        distractorLineId: 'h7',
        distractorQuote: 'A local taxi is about 18 dollars',
        distractorNote: 'Both airport pickup and a taxi are mentioned before he chooses the 7-dollar shuttle bus.',
        explanation: 'He asks to add the shared shuttle bus.',
      },
      {
        id: 'hs-4',
        type: 'gap',
        prompt: 'Earliest time to leave luggage: _________ a.m.',
        wordLimit: 'ONE NUMBER',
        answer: '10',
        acceptedAnswers: ['10', '10:00', 'ten'],
        answerLineId: 'h9',
        answerQuote: 'drop your bags off any time after 10:00 a.m.',
        distractorLineId: 'h9',
        distractorQuote: 'Normally 2:00 p.m.',
        distractorNote: '2:00 p.m. is room check-in, whereas bags can be dropped off after 10:00 a.m.',
        explanation: 'Guests can drop off luggage after 10:00 a.m.',
      },
      {
        id: 'hs-5',
        type: 'gap',
        prompt: 'Street address: 24 _________ Road',
        wordLimit: 'ONE WORD ONLY',
        answer: 'Willow',
        acceptedAnswers: ['Willow'],
        answerLineId: 'h11',
        answerQuote: 'We’re at 24 Willow Road',
        explanation: 'The host gives the address as 24 Willow Road.',
      },
      {
        id: 'hs-6',
        type: 'mcq',
        prompt: 'When does the guest have to pay?',
        options: ['A small deposit today', 'By Thursday online', 'Upon arrival'],
        answer: 'Upon arrival',
        answerLineId: 'h11',
        answerQuote: 'No deposit needed. Just pay by card or cash when you arrive.',
        distractorLineId: 'h7',
        distractorQuote: 'if you reserve it by Thursday.',
        distractorNote: 'Thursday is the deadline for reserving the shuttle, not for paying.',
        explanation: 'No deposit is required; he pays when he arrives.',
      },
    ],
  },
  {
    id: 's1-badminton',
    section: 1,
    topic: 'Sports Club',
    title: 'Joining the Riverside Badminton Club',
    context: 'A caller asks a sports club receptionist about joining evening badminton sessions.',
    transcript: [
      { id: 'b1', speaker: 'Receptionist', accent: 'AU', text: 'Riverside Sports Club, Liam speaking.' },
      { id: 'b2', speaker: 'Caller', accent: 'US', text: 'Hi! I saw a poster for your social badminton nights and wanted to ask about joining.' },
      { id: 'b3', speaker: 'Receptionist', accent: 'AU', text: 'Sure thing. We used to run social nights on Tuesdays, though last month we moved them to Wednesdays from 7:00 to 9:00 p.m. because the hall was being repainted.' },
      { id: 'b4', speaker: 'Caller', accent: 'US', text: 'Wednesdays work for me. How much does it cost?' },
      { id: 'b5', speaker: 'Receptionist', accent: 'AU', text: 'You can pay 12 dollars per visit, or get a monthly pass for 35 dollars. Most regulars take the monthly pass since it covers shuttlecocks too.' },
      { id: 'b6', speaker: 'Caller', accent: 'US', text: 'I’ll start with a single visit first to try it out. Do I need to bring my own racket?' },
      { id: 'b7', speaker: 'Receptionist', accent: 'AU', text: 'We rent rackets at the front desk for 4 dollars, no deposit needed. Just wear non-marking indoor shoes—running shoes with black soles aren’t allowed on the wooden court.' },
      { id: 'b8', speaker: 'Caller', accent: 'US', text: 'Good to know! Is there free parking outside?' },
      { id: 'b9', speaker: 'Receptionist', accent: 'AU', text: 'The front lot is paid until 8:00 p.m., so park in the East Gate lot behind the pool—that one is completely free after 6:00 p.m.' },
      { id: 'b10', speaker: 'Caller', accent: 'US', text: 'Awesome. Who should I ask for when I arrive?' },
      { id: 'b11', speaker: 'Receptionist', accent: 'AU', text: 'Ask for Coach Hannah on Court 3. She pairs up new players so nobody sits out.' },
    ],
    questions: [
      {
        id: 'bd-1',
        type: 'gap',
        prompt: 'Social badminton now takes place on _________ evenings.',
        wordLimit: 'ONE WORD ONLY',
        answer: 'Wednesday',
        acceptedAnswers: ['Wednesday', 'Wednesdays'],
        answerLineId: 'b3',
        answerQuote: 'last month we moved them to Wednesdays',
        distractorLineId: 'b3',
        distractorQuote: 'We used to run social nights on Tuesdays',
        distractorNote: 'Tuesdays is the old schedule; they moved to Wednesdays last month.',
        explanation: 'Social nights were moved from Tuesdays to Wednesdays.',
      },
      {
        id: 'bd-2',
        type: 'gap',
        prompt: 'Cost for a single drop-in visit: $_________',
        wordLimit: 'ONE NUMBER',
        answer: '12',
        acceptedAnswers: ['12', 'twelve'],
        answerLineId: 'b5',
        answerQuote: 'You can pay 12 dollars per visit',
        distractorLineId: 'b5',
        distractorQuote: 'get a monthly pass for 35 dollars.',
        distractorNote: '35 dollars is the monthly pass, while the caller chooses a single visit first.',
        explanation: 'A single visit costs 12 dollars.',
      },
      {
        id: 'bd-3',
        type: 'gap',
        prompt: 'Racket rental fee: $_________',
        wordLimit: 'ONE NUMBER',
        answer: '4',
        acceptedAnswers: ['4', 'four'],
        answerLineId: 'b7',
        answerQuote: 'We rent rackets at the front desk for 4 dollars',
        explanation: 'Rackets can be rented at the front desk for 4 dollars.',
      },
      {
        id: 'bd-4',
        type: 'mcq',
        prompt: 'What footwear rule does the club enforce?',
        options: [
          'Only brand-new badminton shoes are allowed',
          'Shoes with black soles cannot be worn on court',
          'Players must buy shoes at reception',
        ],
        answer: 'Shoes with black soles cannot be worn on court',
        answerLineId: 'b7',
        answerQuote: 'running shoes with black soles aren’t allowed on the wooden court.',
        explanation: 'Players must wear non-marking indoor shoes; black soles are prohibited.',
      },
      {
        id: 'bd-5',
        type: 'mcq',
        prompt: 'Where can the caller park for free at 7:00 p.m.?',
        options: ['The front lot', 'The East Gate lot behind the pool', 'Along the main street'],
        answer: 'The East Gate lot behind the pool',
        answerLineId: 'b9',
        answerQuote: 'park in the East Gate lot behind the pool—that one is completely free after 6:00 p.m.',
        distractorLineId: 'b9',
        distractorQuote: 'The front lot is paid until 8:00 p.m.',
        distractorNote: 'The front lot is paid until 8:00 p.m., so it is not free when he arrives at 7:00 p.m.',
        explanation: 'The East Gate lot behind the pool is free after 6:00 p.m.',
      },
      {
        id: 'bd-6',
        type: 'gap',
        prompt: 'New players should meet Coach Hannah on Court _________.',
        wordLimit: 'ONE NUMBER',
        answer: '3',
        acceptedAnswers: ['3', 'three'],
        answerLineId: 'b11',
        answerQuote: 'Ask for Coach Hannah on Court 3.',
        explanation: 'The receptionist tells him to meet Coach Hannah on Court 3.',
      },
    ],
  },

  // ================= SECTION 2 =================
  {
    id: 's2-botanical',
    section: 2,
    topic: 'Local Attraction',
    title: 'Welcome to the City Botanical Garden',
    context: 'A tour guide briefs visitors at the entrance of a botanical garden.',
    transcript: [
      { id: 'g1', speaker: 'Guide', accent: 'UK', text: 'Good morning everyone, and welcome to the City Botanical Garden! Before we walk in, let me share a few quick updates for today.' },
      { id: 'g2', speaker: 'Guide', accent: 'UK', text: 'First, the main Glasshouse—normally our busiest spot—is closed this morning for roof cleaning, so we’ll start at the Orchid Pavilion instead. The Glasshouse reopens at 1:30 p.m. if you’d like to visit after lunch.' },
      { id: 'g3', speaker: 'Guide', accent: 'UK', text: 'Our guided walking tour lasts about 50 minutes and stays on flat paved paths. If you get thirsty, the Lake Cafe near the south pond serves cold drinks and sandwiches, though please note it only accepts card payments today.' },
      { id: 'g4', speaker: 'Guide', accent: 'UK', text: 'Photos for personal use are welcome everywhere, and tripods are fine on the lawns, just not inside the narrow Cactus House where they can knock over rare pots.' },
      { id: 'g5', speaker: 'Guide', accent: 'UK', text: 'Finally, our free electric shuttle loops around the park every 15 minutes. The pickup sign used to be by the fountain, but due to garden work it’s currently outside the Gift Shop.' },
    ],
    questions: [
      {
        id: 'bg-1',
        type: 'mcq',
        prompt: 'Where will the guided tour begin today?',
        options: ['The main Glasshouse', 'The Orchid Pavilion', 'The Cactus House'],
        answer: 'The Orchid Pavilion',
        answerLineId: 'g2',
        answerQuote: 'so we’ll start at the Orchid Pavilion instead.',
        distractorLineId: 'g2',
        distractorQuote: 'the main Glasshouse—normally our busiest spot—is closed this morning',
        distractorNote: 'The Glasshouse is mentioned first, but it is closed this morning for roof cleaning.',
        explanation: 'Because the Glasshouse is closed until 1:30 p.m., the tour starts at the Orchid Pavilion.',
      },
      {
        id: 'bg-2',
        type: 'gap',
        prompt: 'The main Glasshouse will reopen at _________ p.m.',
        wordLimit: 'A TIME',
        answer: '1:30',
        acceptedAnswers: ['1:30', '1.30', 'one thirty'],
        answerLineId: 'g2',
        answerQuote: 'The Glasshouse reopens at 1:30 p.m.',
        explanation: 'The guide announces it reopens at 1:30 p.m.',
      },
      {
        id: 'bg-3',
        type: 'gap',
        prompt: 'Length of the guided walking tour: about _________ minutes.',
        wordLimit: 'ONE NUMBER',
        answer: '50',
        acceptedAnswers: ['50', 'fifty'],
        answerLineId: 'g3',
        answerQuote: 'Our guided walking tour lasts about 50 minutes',
        explanation: 'The walking tour lasts about 50 minutes.',
      },
      {
        id: 'bg-4',
        type: 'mcq',
        prompt: 'What is special about the Lake Cafe today?',
        options: ['It is closed for repairs', 'It only takes card payments', 'Drinks are half price'],
        answer: 'It only takes card payments',
        answerLineId: 'g3',
        answerQuote: 'please note it only accepts card payments today.',
        explanation: 'The guide notes the cafe only accepts cards today.',
      },
      {
        id: 'bg-5',
        type: 'gap',
        prompt: 'Visitors may not use _________ inside the Cactus House.',
        wordLimit: 'ONE WORD ONLY',
        answer: 'tripods',
        acceptedAnswers: ['tripods', 'tripod'],
        answerLineId: 'g4',
        answerQuote: 'tripods are fine on the lawns, just not inside the narrow Cactus House',
        explanation: 'Tripods are allowed on the lawns, but banned inside the Cactus House.',
      },
      {
        id: 'bg-6',
        type: 'mcq',
        prompt: 'Where do visitors catch the free electric shuttle today?',
        options: ['By the fountain', 'Near the south pond', 'Outside the Gift Shop'],
        answer: 'Outside the Gift Shop',
        answerLineId: 'g5',
        answerQuote: 'it’s currently outside the Gift Shop.',
        distractorLineId: 'g5',
        distractorQuote: 'The pickup sign used to be by the fountain',
        distractorNote: 'The fountain was the old stop before garden work moved it.',
        explanation: 'The shuttle pickup has moved to outside the Gift Shop.',
      },
    ],
  },
  {
    id: 's2-market',
    section: 2,
    topic: 'Community Event',
    title: 'Briefing for Night Market Volunteers',
    context: 'An event coordinator briefs first-time volunteers helping at a weekend street-food market.',
    transcript: [
      { id: 'm1', speaker: 'Coordinator', accent: 'AU', text: 'Thanks for volunteering at the Riverside Night Market! The gates open to the public at 5:30 p.m., so please arrive by 4:45 p.m. to collect your lanyard and green apron.' },
      { id: 'm2', speaker: 'Coordinator', accent: 'AU', text: 'Your check-in desk is under the blue tent at Gate B—don’t go to Gate A, as that’s strictly for food trucks unloading supplies.' },
      { id: 'm3', speaker: 'Coordinator', accent: 'AU', text: 'Each shift is three hours, and every volunteer gets a 15-dollar food voucher to use during their break or after the shift. Please keep the voucher for food stalls only; it can’t be used at craft booths.' },
      { id: 'm4', speaker: 'Coordinator', accent: 'AU', text: 'If a visitor loses a child or a wallet, walk them straight to the First Aid van beside the stage rather than trying to make an announcement yourself.' },
      { id: 'm5', speaker: 'Coordinator', accent: 'AU', text: 'One last thing: if light rain starts, we stay open under the canopies. We only cancel if there’s lightning, and we’ll text all volunteers at least one hour beforehand.' },
    ],
    questions: [
      {
        id: 'mk-1',
        type: 'gap',
        prompt: 'Volunteers must arrive by _________ p.m.',
        wordLimit: 'A TIME',
        answer: '4:45',
        acceptedAnswers: ['4:45', '4.45'],
        answerLineId: 'm1',
        answerQuote: 'so please arrive by 4:45 p.m.',
        distractorLineId: 'm1',
        distractorQuote: 'The gates open to the public at 5:30 p.m.',
        distractorNote: '5:30 p.m. is when visitors enter; volunteers arrive earlier at 4:45 p.m.',
        explanation: 'Volunteers need to arrive by 4:45 p.m.',
      },
      {
        id: 'mk-2',
        type: 'mcq',
        prompt: 'Where should volunteers check in?',
        options: ['Gate A', 'The blue tent at Gate B', 'Beside the main stage'],
        answer: 'The blue tent at Gate B',
        answerLineId: 'm2',
        answerQuote: 'Your check-in desk is under the blue tent at Gate B',
        distractorLineId: 'm2',
        distractorQuote: 'don’t go to Gate A, as that’s strictly for food trucks',
        distractorNote: 'Gate A is only for delivery trucks.',
        explanation: 'Volunteer check-in is under the blue tent at Gate B.',
      },
      {
        id: 'mk-3',
        type: 'gap',
        prompt: 'Each volunteer receives a $_________ voucher for food stalls.',
        wordLimit: 'ONE NUMBER',
        answer: '15',
        acceptedAnswers: ['15', 'fifteen'],
        answerLineId: 'm3',
        answerQuote: 'every volunteer gets a 15-dollar food voucher',
        explanation: 'Volunteers receive a 15-dollar voucher.',
      },
      {
        id: 'mk-4',
        type: 'mcq',
        prompt: 'Where can the voucher NOT be spent?',
        options: ['At noodle stalls', 'After the shift ends', 'At craft booths'],
        answer: 'At craft booths',
        answerLineId: 'm3',
        answerQuote: 'it can’t be used at craft booths.',
        explanation: 'The voucher is valid for food stalls only, not craft booths.',
      },
      {
        id: 'mk-5',
        type: 'gap',
        prompt: 'Take anyone reporting a lost wallet to the _________ van.',
        wordLimit: 'TWO WORDS',
        answer: 'First Aid',
        acceptedAnswers: ['First Aid', 'first-aid'],
        answerLineId: 'm4',
        answerQuote: 'walk them straight to the First Aid van beside the stage',
        explanation: 'Lost children or wallets should be taken to the First Aid van.',
      },
      {
        id: 'mk-6',
        type: 'mcq',
        prompt: 'Under what condition is the market canceled?',
        options: ['Any light rain', 'Lightning', 'Strong evening wind'],
        answer: 'Lightning',
        answerLineId: 'm5',
        answerQuote: 'We only cancel if there’s lightning',
        distractorLineId: 'm5',
        distractorQuote: 'if light rain starts, we stay open under the canopies.',
        distractorNote: 'Light rain does not cancel the market; only lightning does.',
        explanation: 'The market stays open in light rain and only cancels for lightning.',
      },
    ],
  },

  // ================= SECTION 3 =================
  {
    id: 's3-cycling',
    section: 3,
    topic: 'Study Project',
    title: 'Planning a Presentation on City Cycling',
    context: 'Two university students, Maya and Ben, discuss their 10-minute presentation on urban cycling.',
    transcript: [
      { id: 'c1', speaker: 'Maya', accent: 'UK', text: 'Hey Ben, we need to finalize our urban cycling presentation for Thursday. I was thinking we could cover bike lanes in ten different European cities.' },
      { id: 'c2', speaker: 'Ben', accent: 'US', text: 'Ten cities in ten minutes? That’ll feel way too rushed. What if we compare just two—say Copenhagen and our own city—so we have time for real details?' },
      { id: 'c3', speaker: 'Maya', accent: 'UK', text: 'Fair point, two cities is much sharper. What about our student survey? I got 64 replies so far, though Dr. Patel said we should aim for at least 80 before we draw conclusions.' },
      { id: 'c4', speaker: 'Ben', accent: 'US', text: 'Easy—I’ll post the link in two more class groups tonight to push it past 80. How should we split the slides?' },
      { id: 'c5', speaker: 'Maya', accent: 'UK', text: 'I don’t mind designing the charts and survey graphs if you handle the policy recommendations at the end.' },
      { id: 'c6', speaker: 'Ben', accent: 'US', text: 'Deal! Let’s do a practice run on Wednesday afternoon. Wait—I have a lab until 4:00, so shall we meet in the library at 4:30?' },
      { id: 'c7', speaker: 'Maya', accent: 'UK', text: '4:30 works. And let’s keep our slides clean—mostly photos and big numbers, no long paragraphs of text.' },
    ],
    questions: [
      {
        id: 'cy-1',
        type: 'mcq',
        prompt: 'Why do Maya and Ben decide to compare only two cities?',
        options: [
          'They could not find data for other cities',
          'Ten cities would be too rushed for a 10-minute talk',
          'Dr. Patel told them to pick only two',
        ],
        answer: 'Ten cities would be too rushed for a 10-minute talk',
        answerLineId: 'c2',
        answerQuote: 'Ten cities in ten minutes? That’ll feel way too rushed.',
        distractorLineId: 'c1',
        distractorQuote: 'cover bike lanes in ten different European cities.',
        distractorNote: 'Maya first suggests ten cities, then agrees with Ben to narrow it down to two.',
        explanation: 'Ben points out ten cities would be too rushed in ten minutes.',
      },
      {
        id: 'cy-2',
        type: 'gap',
        prompt: 'Minimum number of survey replies Dr. Patel recommended: _________.',
        wordLimit: 'ONE NUMBER',
        answer: '80',
        acceptedAnswers: ['80', 'eighty'],
        answerLineId: 'c3',
        answerQuote: 'Dr. Patel said we should aim for at least 80',
        distractorLineId: 'c3',
        distractorQuote: 'I got 64 replies so far',
        distractorNote: '64 is how many they have right now, not the recommended target of 80.',
        explanation: 'Dr. Patel recommended at least 80 responses.',
      },
      {
        id: 'cy-3',
        type: 'matching',
        prompt: 'Who will prepare the survey graphs and charts?',
        options: ['Maya', 'Ben', 'Both together'],
        answer: 'Maya',
        answerLineId: 'c5',
        answerQuote: 'I don’t mind designing the charts and survey graphs',
        explanation: 'Maya volunteers to design the charts and survey graphs.',
      },
      {
        id: 'cy-4',
        type: 'matching',
        prompt: 'Who will write the policy recommendations at the end?',
        options: ['Maya', 'Ben', 'Dr. Patel'],
        answer: 'Ben',
        answerLineId: 'c5',
        answerQuote: 'if you handle the policy recommendations at the end.',
        explanation: 'Ben agrees ("Deal!") to handle the policy recommendations.',
      },
      {
        id: 'cy-5',
        type: 'gap',
        prompt: 'Practice run time on Wednesday: _________ p.m.',
        wordLimit: 'A TIME',
        answer: '4:30',
        acceptedAnswers: ['4:30', '4.30'],
        answerLineId: 'c6',
        answerQuote: 'shall we meet in the library at 4:30?',
        distractorLineId: 'c6',
        distractorQuote: 'I have a lab until 4:00',
        distractorNote: '4:00 is when Ben’s lab ends, so they meet at 4:30.',
        explanation: 'They agree to meet at 4:30 p.m. in the library.',
      },
      {
        id: 'cy-6',
        type: 'mcq',
        prompt: 'What do they agree to avoid on their slides?',
        options: ['Large numbers', 'City photographs', 'Long paragraphs of text'],
        answer: 'Long paragraphs of text',
        answerLineId: 'c7',
        answerQuote: 'mostly photos and big numbers, no long paragraphs of text.',
        explanation: 'Maya suggests keeping slides clean with no long paragraphs of text.',
      },
    ],
  },
  {
    id: 's3-sleep-study',
    section: 3,
    topic: 'Academic Research',
    title: 'Narrowing Down a Sleep & Memory Study',
    context: 'Two students, Linh and Sam, talk about their small psychology project on sleep and vocabulary learning.',
    transcript: [
      { id: 's1', speaker: 'Linh', accent: 'US', text: 'Sam, our tutor sent feedback on our sleep-and-memory proposal. She liked the idea, but said studying three different age groups is way too ambitious for a two-week project.' },
      { id: 's2', speaker: 'Sam', accent: 'AU', text: 'Makes sense. Let’s focus strictly on first-year university students—they’re easy to recruit on campus.' },
      { id: 's3', speaker: 'Linh', accent: 'US', text: 'Agreed. For the memory test, I originally picked 50 rare English words, though I’m worried people will just get frustrated and quit.' },
      { id: 's4', speaker: 'Sam', accent: 'AU', text: 'Yeah, 50 is brutal. Let’s cut it to 25 unfamiliar words—still enough to measure recall clearly after a night’s sleep versus staying awake.' },
      { id: 's5', speaker: 'Linh', accent: 'US', text: 'Smart. Should participants write their answers on paper or type them on a laptop?' },
      { id: 's6', speaker: 'Sam', accent: 'AU', text: 'Paper is better—no autocorrect accidentally helping them spell the words!' },
      { id: 's7', speaker: 'Linh', accent: 'US', text: 'Good catch! I’ll book Seminar Room 4 for Monday morning, and we’ll offer free coffee vouchers as a small thank-you.' },
    ],
    questions: [
      {
        id: 'sl-1',
        type: 'mcq',
        prompt: 'Why did the tutor ask them to narrow their participant group?',
        options: [
          'Older adults refused to join',
          'Three age groups was too ambitious for two weeks',
          'The lab only allowed 10 people',
        ],
        answer: 'Three age groups was too ambitious for two weeks',
        answerLineId: 's1',
        answerQuote: 'studying three different age groups is way too ambitious for a two-week project.',
        explanation: 'The tutor felt three age groups was too big for a two-week timeline.',
      },
      {
        id: 'sl-2',
        type: 'gap',
        prompt: 'Final number of unfamiliar words in the memory test: _________.',
        wordLimit: 'ONE NUMBER',
        answer: '25',
        acceptedAnswers: ['25', 'twenty-five'],
        answerLineId: 's4',
        answerQuote: 'Let’s cut it to 25 unfamiliar words',
        distractorLineId: 's3',
        distractorQuote: 'I originally picked 50 rare English words',
        distractorNote: '50 was Linh’s original plan, which they cut down to 25.',
        explanation: 'They reduce the list from 50 to 25 words.',
      },
      {
        id: 'sl-3',
        type: 'mcq',
        prompt: 'Why does Sam prefer paper over laptops for the test?',
        options: [
          'The seminar room has no power outlets',
          'Laptops might help participants via autocorrect',
          'Paper tests are faster to grade',
        ],
        answer: 'Laptops might help participants via autocorrect',
        answerLineId: 's6',
        answerQuote: 'Paper is better—no autocorrect accidentally helping them spell the words!',
        explanation: 'Sam wants to avoid autocorrect assisting with spelling.',
      },
      {
        id: 'sl-4',
        type: 'gap',
        prompt: 'Test location: Seminar Room _________.',
        wordLimit: 'ONE NUMBER',
        answer: '4',
        acceptedAnswers: ['4', 'four'],
        answerLineId: 's7',
        answerQuote: 'I’ll book Seminar Room 4 for Monday morning',
        explanation: 'Linh will book Seminar Room 4.',
      },
      {
        id: 'sl-5',
        type: 'gap',
        prompt: 'Thank-you reward for participants: free _________ vouchers.',
        wordLimit: 'ONE WORD ONLY',
        answer: 'coffee',
        acceptedAnswers: ['coffee'],
        answerLineId: 's7',
        answerQuote: 'we’ll offer free coffee vouchers as a small thank-you.',
        explanation: 'Participants receive free coffee vouchers.',
      },
      {
        id: 'sl-6',
        type: 'mcq',
        prompt: 'Who will they recruit for the study?',
        options: ['High school students', 'First-year university students', 'Retired teachers'],
        answer: 'First-year university students',
        answerLineId: 's2',
        answerQuote: 'Let’s focus strictly on first-year university students',
        explanation: 'They decide to recruit only first-year university students.',
      },
    ],
  },

  // ================= SECTION 4 =================
  {
    id: 's4-honeybees',
    section: 4,
    topic: 'Biology Lecture',
    title: 'How Honeybees Find Their Way Home',
    context: 'A biology lecturer explains how honeybees navigate several kilometers without getting lost.',
    transcript: [
      { id: 'hb1', speaker: 'Lecturer', accent: 'UK', text: 'Today we’re looking at one of nature’s most impressive navigators: the honeybee. A single worker bee can fly up to five kilometers from its hive in search of nectar and return straight to the exact entrance.' },
      { id: 'hb2', speaker: 'Lecturer', accent: 'UK', text: 'Its primary tool is a built-in sun compass. Because the sun shifts across the sky during the day, the bee’s internal clock automatically adjusts its flight angle—a remarkable bit of mental math for a brain the size of a sesame seed.' },
      { id: 'hb3', speaker: 'Lecturer', accent: 'UK', text: 'You might wonder what happens on cloudy days. Even when the sun is completely hidden, bees can detect patterns of polarized light through tiny patches of blue sky, allowing them to pinpoint the sun’s exact position.' },
      { id: 'hb4', speaker: 'Lecturer', accent: 'UK', text: 'Closer to home, bees switch to visual memory, recognizing familiar landmarks such as tall trees, roads, and rooftops. Finally, once back inside the dark hive, a scout bee shares the location of rich flowers using a figure-eight movement called the "waggle dance," where the angle signals direction and the duration tells other bees the distance.' },
    ],
    questions: [
      {
        id: 'hb-q1',
        type: 'gap',
        prompt: 'A worker bee can travel up to _________ kilometers from its hive to collect nectar.',
        wordLimit: 'ONE NUMBER',
        answer: '5',
        acceptedAnswers: ['5', 'five'],
        answerLineId: 'hb1',
        answerQuote: 'fly up to five kilometers from its hive in search of nectar',
        explanation: 'The lecturer states a bee can fly up to five kilometers from its hive.',
      },
      {
        id: 'hb-q2',
        type: 'gap',
        prompt: 'A bee’s brain is roughly the size of a _________ seed.',
        wordLimit: 'ONE WORD ONLY',
        answer: 'sesame',
        acceptedAnswers: ['sesame'],
        answerLineId: 'hb2',
        answerQuote: 'a brain the size of a sesame seed.',
        explanation: 'The lecturer compares its brain size to a sesame seed.',
      },
      {
        id: 'hb-q3',
        type: 'mcq',
        prompt: 'How do bees navigate when clouds hide the sun?',
        options: [
          'They follow the smell of flowers all the way home',
          'They sense polarized light patterns in small patches of sky',
          'They wait on a branch until the sky clears',
        ],
        answer: 'They sense polarized light patterns in small patches of sky',
        answerLineId: 'hb3',
        answerQuote: 'bees can detect patterns of polarized light through tiny patches of blue sky',
        explanation: 'They detect polarized light patterns to locate the sun even on cloudy days.',
      },
      {
        id: 'hb-q4',
        type: 'gap',
        prompt: 'Near the hive, bees rely on visual _________ such as tall trees and rooftops.',
        wordLimit: 'ONE WORD ONLY',
        answer: 'landmarks',
        acceptedAnswers: ['landmarks', 'landmark'],
        answerLineId: 'hb4',
        answerQuote: 'recognizing familiar landmarks such as tall trees, roads, and rooftops.',
        explanation: 'Close to home they recognize familiar visual landmarks.',
      },
      {
        id: 'hb-q5',
        type: 'gap',
        prompt: 'Scout bees share flower locations using a movement called the _________ dance.',
        wordLimit: 'ONE WORD ONLY',
        answer: 'waggle',
        acceptedAnswers: ['waggle'],
        answerLineId: 'hb4',
        answerQuote: 'a figure-eight movement called the "waggle dance,"',
        explanation: 'The figure-eight movement is called the waggle dance.',
      },
      {
        id: 'hb-q6',
        type: 'mcq',
        prompt: 'In the waggle dance, what does the duration of the movement indicate?',
        options: ['The type of flower', 'The distance to the flowers', 'The wind speed outside'],
        answer: 'The distance to the flowers',
        answerLineId: 'hb4',
        answerQuote: 'the duration tells other bees the distance.',
        distractorLineId: 'hb4',
        distractorQuote: 'where the angle signals direction',
        distractorNote: 'The angle shows direction, whereas the duration shows distance.',
        explanation: 'Angle signals direction; duration signals distance.',
      },
    ],
  },
  {
    id: 's4-roman-concrete',
    section: 4,
    topic: 'Engineering History',
    title: 'Why Ancient Roman Concrete Lasts for Centuries',
    context: 'An architecture lecturer explains why 2,000-year-old Roman harbors outlast modern concrete.',
    transcript: [
      { id: 'rc1', speaker: 'Lecturer', accent: 'US', text: 'Modern steel-reinforced concrete typically begins to crumble after 50 to 100 years, especially near saltwater. Yet ancient Roman piers and domes—like the Pantheon—have stood intact for nearly two thousand years.' },
      { id: 'rc2', speaker: 'Lecturer', accent: 'US', text: 'For decades, engineers credited one main ingredient: volcanic ash mined near Naples, which the Romans mixed with lime and seawater. Unlike modern cement, that marine mixture actually grew stronger over time as saltwater triggered new crystal growth inside the pores.' },
      { id: 'rc3', speaker: 'Lecturer', accent: 'US', text: 'Even more fascinating was a discovery made just a few years ago. Researchers noticed tiny white mineral chunks—called lime clasts—scattered through Roman walls, which everyone had previously dismissed as sloppy mixing.' },
      { id: 'rc4', speaker: 'Lecturer', accent: 'US', text: 'It turns out those chunks were intentional, created by mixing quicklime at very high heat. Whenever a tiny crack forms and rainwater seeps in, the lime dissolves and recrystallizes, automatically sealing the crack within weeks. Builders today are testing similar self-healing recipes to cut carbon emissions from frequent concrete replacement.' },
    ],
    questions: [
      {
        id: 'rc-q1',
        type: 'gap',
        prompt: 'Modern concrete near saltwater often begins breaking down after 50 to _________ years.',
        wordLimit: 'ONE NUMBER',
        answer: '100',
        acceptedAnswers: ['100', 'one hundred'],
        answerLineId: 'rc1',
        answerQuote: 'typically begins to crumble after 50 to 100 years',
        explanation: 'The lecturer says modern concrete crumbles after 50 to 100 years.',
      },
      {
        id: 'rc-q2',
        type: 'gap',
        prompt: 'Romans mixed lime and seawater with volcanic _________ from near Naples.',
        wordLimit: 'ONE WORD ONLY',
        answer: 'ash',
        acceptedAnswers: ['ash'],
        answerLineId: 'rc2',
        answerQuote: 'volcanic ash mined near Naples, which the Romans mixed with lime and seawater.',
        explanation: 'The key ingredient was volcanic ash mined near Naples.',
      },
      {
        id: 'rc-q3',
        type: 'mcq',
        prompt: 'What did researchers previously assume about the tiny white lime clasts?',
        options: [
          'They were added for decoration',
          'They were the result of careless mixing',
          'They came from seashells in the harbor',
        ],
        answer: 'They were the result of careless mixing',
        answerLineId: 'rc3',
        answerQuote: 'which everyone had previously dismissed as sloppy mixing.',
        explanation: 'They were previously dismissed as sloppy (careless) mixing.',
      },
      {
        id: 'rc-q4',
        type: 'gap',
        prompt: 'When rainwater enters a tiny _________, the lime dissolves and seals it automatically.',
        wordLimit: 'ONE WORD ONLY',
        answer: 'crack',
        acceptedAnswers: ['crack', 'cracks'],
        answerLineId: 'rc4',
        answerQuote: 'Whenever a tiny crack forms and rainwater seeps in, the lime dissolves and recrystallizes, automatically sealing the crack',
        explanation: 'Rainwater entering a tiny crack triggers the lime to dissolve and seal it.',
      },
      {
        id: 'rc-q5',
        type: 'mcq',
        prompt: 'How quickly can the self-healing reaction seal a small crack?',
        options: ['Within hours', 'Within weeks', 'Over several decades'],
        answer: 'Within weeks',
        answerLineId: 'rc4',
        answerQuote: 'automatically sealing the crack within weeks.',
        explanation: 'The lecturer says the crack seals automatically within weeks.',
      },
      {
        id: 'rc-q6',
        type: 'gap',
        prompt: 'Modern builders are testing similar formulas to lower _________ emissions.',
        wordLimit: 'ONE WORD ONLY',
        answer: 'carbon',
        acceptedAnswers: ['carbon'],
        answerLineId: 'rc4',
        answerQuote: 'to cut carbon emissions from frequent concrete replacement.',
        explanation: 'Longer-lasting concrete helps cut carbon emissions.',
      },
    ],
  },
];

/** Case- and punctuation-tolerant answer checker for IELTS Listening questions. */
export function checkListeningAnswer(q: ListeningQuestion, userAnswer: string): boolean {
  const norm = (s: string) =>
    s
      .toLowerCase()
      .replace(/[’']/g, "'")
      .replace(/\$|dollars?|a\.m\.|p\.m\./g, '')
      .replace(/[^a-z0-9:\- ]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  const got = norm(userAnswer);
  if (!got) return false;
  const accepted = q.acceptedAnswers && q.acceptedAnswers.length ? q.acceptedAnswers : [q.answer];
  return accepted.some((a) => norm(a) === got);
}

/** Map Listening drill accuracy to a realistic IELTS Listening band in 0.5 steps. */
export function estimateListeningBand(correct: number, total: number): number {
  if (total <= 0) return 5.0;
  const pct = correct / total;
  if (pct >= 0.95) return 8.5;
  if (pct >= 0.88) return 8.0;
  if (pct >= 0.80) return 7.5;
  if (pct >= 0.72) return 7.0;
  if (pct >= 0.62) return 6.5;
  if (pct >= 0.52) return 6.0;
  if (pct >= 0.42) return 5.5;
  if (pct >= 0.32) return 5.0;
  return 4.5;
}

/** Optional AI coach prompt if the learner taps "Why did I miss this?" on a Listening trap. */
export function ieltsListeningTrapPrompt(params: {
  title: string;
  answerLine: string;
  distractorLine?: string;
  question: string;
  userAnswer: string;
  correctAnswer: string;
}): string {
  const { title, answerLine, distractorLine, question, userAnswer, correctAnswer } = params;
  return `You are a friendly IELTS Listening coach helping a Vietnamese learner understand a question they missed.

Audio section: ${title}
Question: ${question}
Learner's answer: "${userAnswer || '(blank)'}"
Correct answer: "${correctAnswer}"
Line with answer: "${answerLine}"${distractorLine ? `\nDistractor line: "${distractorLine}"` : ''}

Explain in 2 short, simple sentences:
1. What the speaker actually meant and how to spot the signal word (e.g. "though", "actually", "used to", "instead").
2. One quick listening tip to catch this exact IELTS trap next time.

JSON shape: {"explanation": string, "signalWord": string, "tip": string}`;
}
