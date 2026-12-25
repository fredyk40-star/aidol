import type { CreateLessonInput } from '@/features/lessons/lessons-service';

export const SAMPLE_LESSONS: CreateLessonInput[] = [
  {
    title: 'Present simple for habits',
    summary: 'Use the present simple to talk about routines and facts.',
    content:
      'The present simple describes habits, routines and general truths. Form: subject + base verb. For third person singular, add -s or -es. Negative: do/does not + base verb. Question: Do/Does + subject + base verb?',
    objectives: ['Form positive, negative and question sentences in the present simple.', 'Use the present simple for daily routines.'],
    examples: [
      { title: 'Positive', text: 'She works from home on Fridays.' },
      { title: 'Negative', text: 'They do not eat meat.' },
      { title: 'Question', text: 'Does he live near the station?' },
    ],
    exercises: [
      { prompt: 'Write one sentence about your morning routine using the present simple.', answer: 'I drink coffee and read the news every morning.' },
      { prompt: 'Make a question: "He plays tennis on Sundays."', answer: 'Does he play tennis on Sundays?' },
    ],
    kind: 'grammar',
    level: 'A1',
    estimatedMinutes: 15,
    position: 1,
  },
  {
    title: 'Past simple regular and irregular verbs',
    summary: 'Talk about completed actions in the past.',
    content:
      'The past simple talks about finished actions. Regular verbs take -ed. Many common verbs are irregular and must be learned (go-went, see-saw). Negative and questions use did + base verb.',
    objectives: ['Choose the correct past form of common verbs.', 'Build past simple negatives and questions.'],
    examples: [
      { title: 'Regular', text: 'We visited the museum yesterday.' },
      { title: 'Irregular', text: 'She went to London last week.' },
      { title: 'Question', text: 'Did they finish the report?' },
    ],
    exercises: [
      { prompt: 'Complete: "I ___ (see) a great film last night."', answer: 'saw' },
      { prompt: 'Write a negative sentence about something you did not do yesterday.', answer: 'I did not cook dinner yesterday.' },
    ],
    kind: 'grammar',
    level: 'A2',
    estimatedMinutes: 20,
    position: 2,
  },
  {
    title: 'Present perfect for life experiences',
    summary: 'Use have/has + past participle for experiences without a stated time.',
    content:
      'The present perfect connects past actions to the present. Use it for life experiences, recent changes and unfinished time periods. It is not used with a specific past time such as yesterday.',
    objectives: ['Form the present perfect correctly.', 'Decide when to use present perfect instead of past simple.'],
    examples: [
      { title: 'Experience', text: 'I have been to Japan twice.' },
      { title: 'Recent result', text: 'She has lost her keys, so she cannot open the door.' },
    ],
    exercises: [
      { prompt: 'Rewrite: "I visited Paris in 2019." Is present perfect possible here?', answer: 'No, because 2019 is a specific past time; use past simple.' },
      { prompt: 'Write one sentence about something you have never done.', answer: 'I have never eaten sushi.' },
    ],
    kind: 'grammar',
    level: 'B1',
    estimatedMinutes: 25,
    position: 3,
  },
  {
    title: 'Building a word map',
    summary: 'Learn new words with collocations, synonyms and example sentences.',
    content:
      'A word map records a word, its meaning, part of speech, common collocations, synonyms and an example sentence. Reviewing the map with spaced repetition improves long-term memory.',
    objectives: ['Create a complete word map for a new word.', 'Use collocations in a sentence.'],
    examples: [
      { title: 'Word', text: 'resilient (adjective): able to recover quickly from difficulties.' },
      { title: 'Collocation', text: 'a resilient community, a resilient economy' },
    ],
    exercises: [
      { prompt: 'Make a word map for the word "opportunity".', answer: 'opportunity (noun): a chance to do something; collocates: seize an opportunity, miss an opportunity.' },
    ],
    kind: 'vocabulary',
    level: 'A1',
    estimatedMinutes: 15,
    position: 4,
  },
  {
    title: 'Academic vocabulary in context',
    summary: 'Learn high-value words used in articles and exams.',
    content:
      'Academic words such as analyse, significant and nevertheless often appear in reading and writing tasks. Learn them in phrases, not in isolation, and note their tone and register.',
    objectives: ['Recognise common academic words in context.', 'Use at least three academic words in a short paragraph.'],
    examples: [
      { title: 'Phrase', text: 'The results suggest a significant improvement.' },
      { title: 'Transition', text: 'The plan is costly; nevertheless, it is necessary.' },
    ],
    exercises: [
      { prompt: 'Write two sentences using "analyse" and "significant".', answer: 'We analysed the data and found a significant difference between the groups.' },
    ],
    kind: 'vocabulary',
    level: 'B2',
    estimatedMinutes: 20,
    position: 5,
  },
  {
    title: 'Reading for main ideas',
    summary: 'Skim a text to find its overall message.',
    content:
      'Skimming means reading quickly to understand the main idea. Read the title, first and last paragraphs, and the first sentence of each paragraph. Do not stop for every unknown word.',
    objectives: ['Identify the main idea of a short text.', 'Use skimming before detailed reading.'],
    examples: [
      { title: 'Tip', text: 'Ask: "What is this text mostly about?"' },
    ],
    exercises: [
      { prompt: 'Skim a short article and write one sentence summarising it.', answer: 'The article explains how cities can reduce traffic by improving public transport.' },
    ],
    kind: 'reading',
    level: 'A2',
    estimatedMinutes: 15,
    position: 6,
  },
  {
    title: 'Infer meaning from context',
    summary: 'Guess unknown words without a dictionary.',
    content:
      'Use clues around an unknown word: examples, contrast, synonyms or the overall topic. Check whether the word is positive or negative and its part of speech.',
    objectives: ['Use context clues to guess word meaning.', 'Explain which clue helped.'],
    examples: [
      { title: 'Clue', text: '"The weather was inclement, so the picnic was cancelled." (negative context)' },
    ],
    exercises: [
      { prompt: 'Guess the meaning of "frugal" in: "She is frugal and saves every penny."', answer: 'Careful with money; not wasteful.' },
    ],
    kind: 'reading',
    level: 'B1',
    estimatedMinutes: 20,
    position: 7,
  },
  {
    title: 'Writing a clear paragraph',
    summary: 'Organise ideas with a topic sentence and supporting details.',
    content:
      'A good paragraph has a topic sentence, supporting sentences and a concluding sentence. Keep one main idea per paragraph and use linking words such as because, however and therefore.',
    objectives: ['Write a paragraph with a clear topic sentence.', 'Use linking words correctly.'],
    examples: [
      { title: 'Topic sentence', text: 'Regular exercise improves both physical and mental health.' },
    ],
    exercises: [
      { prompt: 'Write a short paragraph about your favourite way to relax.', answer: 'My favourite way to relax is walking in the park. It clears my mind and gives me energy.' },
    ],
    kind: 'writing',
    level: 'A2',
    estimatedMinutes: 20,
    position: 8,
  },
  {
    title: 'Formal email structure',
    summary: 'Write polite, well-structured emails.',
    content:
      'A formal email has a clear subject line, a polite greeting, a purpose statement, details and a closing. Use modal verbs for requests and avoid overly informal language.',
    objectives: ['Plan and write a formal email.', 'Use appropriate tone and closing.'],
    examples: [
      { title: 'Opening', text: 'I am writing to enquire about the training course starting in March.' },
    ],
    exercises: [
      { prompt: 'Draft a short email asking for information about a course.', answer: 'Dear Sir or Madam, I am writing to ask about the English course...' },
    ],
    kind: 'writing',
    level: 'B1',
    estimatedMinutes: 25,
    position: 9,
  },
  {
    title: 'Pronunciation of final -ed',
    summary: 'Say past tense endings correctly.',
    content:
      'Final -ed is pronounced /t/ after voiceless sounds (walked), /d/ after voiced sounds (played) and /ɪd/ after /t/ or /d/ (wanted). Listening for these endings improves understanding.',
    objectives: ['Pronounce -ed endings correctly.', 'Identify the sound in spoken words.'],
    examples: [
      { title: '/t/', text: 'walked, missed, stopped' },
      { title: '/d/', text: 'played, cleaned, opened' },
      { title: '/ɪd/', text: 'wanted, needed, decided' },
    ],
    exercises: [
      { prompt: 'Classify "jumped" and "arrived".', answer: 'jumped = /t/, arrived = /d/' },
    ],
    kind: 'speaking',
    level: 'A2',
    estimatedMinutes: 15,
    position: 10,
  },
  {
    title: 'Describing a process',
    summary: 'Explain steps clearly and in order.',
    content:
      'When describing a process, use sequencing language: first, then, next, after that, finally. Use the passive voice for processes and keep sentences short.',
    objectives: ['Use sequencing words.', 'Describe a simple process aloud.'],
    examples: [
      { title: 'Sequence', text: 'First, boil the water. Then add the pasta.' },
    ],
    exercises: [
      { prompt: 'Describe how to make tea in four steps.', answer: 'First, boil water. Then put a tea bag in a cup. Next, pour the water. Finally, wait two minutes.' },
    ],
    kind: 'speaking',
    level: 'B1',
    estimatedMinutes: 20,
    position: 11,
  },
  {
    title: 'Understanding main ideas in audio',
    summary: 'Listen for the overall message before details.',
    content:
      'Before listening, predict the topic from the title. During the first listen, focus on the main idea. Use the second listen for details and note taking.',
    objectives: ['Predict content before listening.', 'Take notes on main ideas.'],
    examples: [
      { title: 'Strategy', text: 'Write three keywords you expect to hear.' },
    ],
    exercises: [
      { prompt: 'Listen to a short dialogue and write the main topic.', answer: 'The dialogue is about arranging a meeting time.' },
    ],
    kind: 'listening',
    level: 'A2',
    estimatedMinutes: 15,
    position: 12,
  },
  {
    title: 'Note-taking for lectures',
    summary: 'Capture key points while listening.',
    content:
      'Use abbreviations and symbols. Write key words, not full sentences. Leave space to add details later and review notes soon after listening.',
    objectives: ['Use abbreviations in notes.', 'Identify main points in a lecture.'],
    examples: [
      { title: 'Abbreviation', text: 'gov = government, & = and, → = leads to' },
    ],
    exercises: [
      { prompt: 'Take notes on a short talk and summarise it in two sentences.', answer: 'The talk covered three study tips: plan, practise and review.' },
    ],
    kind: 'listening',
    level: 'B2',
    estimatedMinutes: 20,
    position: 13,
  },
  {
    title: 'Conditionals for real situations',
    summary: 'Use first conditional for likely future results.',
    content:
      'First conditional: If + present simple, will + base verb. It describes a real or likely future situation. The if-clause can come first or second.',
    objectives: ['Form first conditional sentences.', 'Use them in real-life planning.'],
    examples: [
      { title: 'Example', text: 'If it rains, we will stay indoors.' },
    ],
    exercises: [
      { prompt: 'Complete: "If she studies hard, she ___ (pass) the exam."', answer: 'will pass' },
    ],
    kind: 'grammar',
    level: 'B1',
    estimatedMinutes: 20,
    position: 14,
  },
  {
    title: 'Advanced collocations and register',
    summary: 'Choose words that sound natural together.',
    content:
      'Collocations are words that commonly occur together. Advanced learners should notice register: formal alternatives such as "conduct research" instead of "do research".',
    objectives: ['Identify natural collocations.', 'Adjust vocabulary to the situation.'],
    examples: [
      { title: 'Formal', text: 'conduct research, reach a conclusion, pose a question' },
    ],
    exercises: [
      { prompt: 'Rewrite "make a decision" in a more formal way.', answer: 'reach a decision' },
    ],
    kind: 'vocabulary',
    level: 'C1',
    estimatedMinutes: 20,
    position: 15,
  },
  {
    title: 'Critical reading and evaluation',
    summary: 'Judge arguments and evidence.',
    content:
      'Critical reading means asking whether the evidence supports the claim, whether sources are reliable and what assumptions exist. Summarise fairly before evaluating.',
    objectives: ['Evaluate claims and evidence.', 'Write a balanced critical response.'],
    examples: [
      { title: 'Question', text: 'What evidence supports this conclusion?' },
    ],
    exercises: [
      { prompt: 'Write one critical question about an article you read.', answer: 'The article claims X, but it does not provide data to support it.' },
    ],
    kind: 'reading',
    level: 'C1',
    estimatedMinutes: 25,
    position: 16,
  },
  {
    title: 'Writing an argumentative essay',
    summary: 'Present and support a clear position.',
    content:
      'An argumentative essay states a thesis, presents reasons and evidence, addresses counterarguments and concludes. Use hedging language and clear transitions.',
    objectives: ['Structure an argumentative essay.', 'Use evidence and counterarguments.'],
    examples: [
      { title: 'Thesis', text: 'Remote work benefits both employees and employers when managed well.' },
    ],
    exercises: [
      { prompt: 'Outline an essay on the benefits of public transport.', answer: 'Thesis; reasons: cost, environment, health; counterargument; conclusion.' },
    ],
    kind: 'writing',
    level: 'C1',
    estimatedMinutes: 30,
    position: 17,
  },
  {
    title: 'Delivering a presentation',
    summary: 'Speak clearly and engage listeners.',
    content:
      'A good presentation has a clear opening, a structured body and a strong conclusion. Use signposting language, manage pace and invite questions at the end.',
    objectives: ['Use signposting language.', 'Deliver a short presentation.'],
    examples: [
      { title: 'Signpost', text: 'Today I will cover three points. First...' },
    ],
    exercises: [
      { prompt: 'Record a one-minute introduction to a topic you know well.', answer: 'Hello, today I will talk about...' },
    ],
    kind: 'speaking',
    level: 'C2',
    estimatedMinutes: 25,
    position: 18,
  },
  {
    title: 'Understanding implied meaning',
    summary: 'Read between the lines.',
    content:
      'Implied meaning is not stated directly. Look for tone, word choice and what is left unsaid. Paraphrase the implied message in your own words.',
    objectives: ['Identify implied meaning.', 'Paraphrase implied messages.'],
    examples: [
      { title: 'Implied', text: '"It is a bit chilly in here." may imply "Please close the window."' },
    ],
    exercises: [
      { prompt: 'What is implied by: "We will consider your application."?', answer: 'A polite refusal or delay; no promise of success.' },
    ],
    kind: 'listening',
    level: 'C2',
    estimatedMinutes: 20,
    position: 19,
  },
];