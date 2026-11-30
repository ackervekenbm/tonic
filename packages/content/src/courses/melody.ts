// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import type { ContentInput } from '../schema';

const timbres = ['piano', 'synth', 'organ', 'pluck'] as const;
const all = ['1', '2', '3', '4', '5', '6', '7'] as const;
const dictation = { register: [48, 76] as [number, number], timbres: [...timbres] };

export const melody: ContentInput = {
  courses: [
    {
      id: 'melody',
      title: 'Melody',
      summary: 'Write down phrases by ear, degree by degree: from four notes around home to whole sixteen-note tunes.',
      lessons: ['mel-first-phrases', 'mel-intervals', 'mel-pentatonic', 'mel-longer', 'mel-9-12', 'mel-long', 'rhythm-downbeat', 'rhythm-phrase-ends', 'mel-anchors'],
    },
  ],
  lessons: [
    {
      id: 'mel-first-phrases',
      title: 'Short phrases',
      pages: [
        {
          type: 'text',
          paragraphs: [
            'A melody is a row of degrees. You can already hear one degree on its own; now you will hear a few in a row and write them all down. Musicians call this dictation.',
            'As before, the chords set the key first. Then a short phrase plays, note by note. These first phrases have four or five notes, use only 1, 3 and 5 (always both 3 and 5), start on home and end on home.',
            'A phrase can dip below home or climb past it: 5 may sound under home, and 1 and 3 an octave up. A degree keeps its number in any octave, so a high home is still 1.',
          ],
        },
        { type: 'example', label: 'The chords, then a phrase: 1, 3, 5, 3, 1', play: { phrase: ['1', '3', '5', '3', '1'], keys: 2 } },
        { type: 'example', label: 'Below home: 1, low 5, 1, 3, 1', play: { phrase: ['1', '5', '1', '3', '1'], octaves: [0, -1, 0, 0, 0], keys: 2 } },
        { type: 'example', label: 'Past home: 1, 5, high 1, high 3, high 1', play: { phrase: ['1', '5', '1', '3', '1'], octaves: [0, 0, 1, 1, 1], keys: 2 } },
        {
          type: 'text',
          paragraphs: [
            'Under the question there is one empty slot for each note of the phrase. Below them are the degree buttons.',
            'Tap a degree to hear it in the key; it fills the next empty slot. Got one wrong? Tap a filled slot to rewrite it, or tap Backspace to delete the last one (or the slot you picked).',
            'When every slot is full, tap Check. Each note gets a ✓ if it was right, or a ✗ with the right degree under it. Then Play yours plays what you wrote, and Play the phrase plays the real one, so you can hear where they part.',
          ],
        },
        {
          type: 'text',
          paragraphs: [
            'You do not have to remember the whole phrase at once. Replay plays it all again as often as you like, and Play tonic plays home.',
            'A good habit: sing the phrase back quietly, then find each note by how far it sits from home.',
          ],
        },
        { type: 'song-lab', task: 'find-notes' },
      ],
      exercises: ['dict-3-135'],
      skills: ['melody.short'],
    },
    {
      id: 'mel-intervals',
      title: 'Intervals are distances between degrees',
      pages: [
        {
          type: 'text',
          paragraphs: [
            'A melody moves from one degree to the next. The distance it moves is called an interval. You do not need new ears for this: an interval is just two degrees, one after the other.',
            'This app teaches degrees first and intervals second, as many teachers do.',
          ],
        },
        {
          type: 'text',
          paragraphs: ['A step moves to the neighbouring degree: 1 to 2, or 3 down to 2. Most of any melody is steps. They sound smooth, like walking.'],
        },
        { type: 'example', label: 'Steps: 1, 2, 3, 2, 1', play: { phrase: ['1', '2', '3', '2', '1'], keys: 2 } },
        {
          type: 'text',
          paragraphs: ['A skip jumps over one degree. 1 to 3 is a skip, and its distance is called a third. Skips through 1, 3 and 5 trace the home chord.'],
        },
        { type: 'example', label: 'Skips, thirds: 1, 3, 5, 3, 1', play: { phrase: ['1', '3', '5', '3', '1'], keys: 2 } },
        {
          type: 'text',
          paragraphs: ['From 1 to 4 is a fourth, and from 1 to 5 is a fifth. They are bigger leaps. To many ears the fourth lifts and wants to come back down, and the fifth sounds open; take words like these as hints, and trust what you hear.'],
        },
        { type: 'example', label: 'A fourth: 1, 4, 1', play: { phrase: ['1', '4', '1'], keys: 2 } },
        { type: 'example', label: 'A fifth: 1, 5, 1', play: { phrase: ['1', '5', '1'], keys: 2 } },
        {
          type: 'text',
          paragraphs: [
            'An octave goes from home to the next home up: the same degree, higher. It sounds like the same note in a brighter voice.',
            'In these exercises a phrase can reach from the 5 below home to the 3 above the high home, so a 1 may be the low home or the high one: write 1 either way. 7 usually steps up to the high 1, and 4 down to 3.',
          ],
        },
        { type: 'example', label: 'An octave: 1, 5, then home an octave up', play: { degrees: ['1', '5', '1'], keys: 2 } },
        { type: 'example', label: 'From below: low 5, low 6, low 7, then 1', play: { phrase: ['5', '6', '7', '1'], octaves: [-1, -1, -1, 0], keys: 2 } },
        { type: 'example', label: 'Past home: 6, 7, high 1, high 2, high 1', play: { phrase: ['6', '7', '1', '2', '1'], octaves: [0, 0, 1, 1, 1], keys: 2 } },
        {
          type: 'text',
          paragraphs: ['Now the phrases use all seven degrees and can start anywhere, with moves up to a fifth. Short phrases still end on home. Listen for the size of each move, and name where it lands.'],
        },
      ],
      exercises: ['dict-4-all'],
      skills: ['melody.short'],
    },
    {
      id: 'mel-pentatonic',
      title: 'The pentatonic scale',
      pages: [
        {
          type: 'text',
          paragraphs: [
            'Leave out 4 and 7 from the major scale and five degrees are left: 1, 2, 3, 5 and 6. That is the pentatonic scale.',
            'The major scale has only two half steps: 3 to 4, and 7 up to 1. Drop 4 and 7 and none are left: with no half steps, its notes rarely rub against each other. That is one reason so many folk songs, children\'s songs and riffs around the world use it.',
          ],
        },
        { type: 'example', label: 'The pentatonic scale: 1, 2, 3, 5, 6', play: { phrase: ['1', '2', '3', '5', '6'], keys: 2 } },
        {
          type: 'text',
          paragraphs: ['In the exercise the phrases have five notes from these five degrees, with moves up to a fourth, and they end on home.'],
        },
        { type: 'example', label: 'A pentatonic phrase: 5, 6, 3, 2, 1', play: { phrase: ['5', '6', '3', '2', '1'], keys: 2 } },
        { type: 'example', label: 'Below home: low 5, low 6, 1, 2, 1', play: { phrase: ['5', '6', '1', '2', '1'], octaves: [-1, -1, 0, 0, 0], keys: 2 } },
        { type: 'example', label: 'Past home: 5, 6, high 1, high 2, high 1', play: { phrase: ['5', '6', '1', '2', '1'], octaves: [0, 0, 1, 1, 1], keys: 2 } },
      ],
      exercises: ['dict-5-penta'],
      skills: ['melody.pentatonic'],
    },
    {
      id: 'mel-longer',
      title: 'Longer phrases',
      pages: [
        {
          type: 'text',
          paragraphs: [
            'Now the phrases have six to eight notes, from all seven degrees. Phrases this long do not have to end on home: most still do, the others end on 3 or 5, so listen to the last note too.',
            'Too much to hold at once? Split it. Listen for the first few notes, write them, then use Replay for the rest.',
          ],
        },
        { type: 'example', label: 'A longer phrase: 1, 2, 3, 5, 4, 3, 2', play: { phrase: ['1', '2', '3', '5', '4', '3', '2'], keys: 2 } },
        { type: 'example', label: 'Over the top: 5, 6, 7, high 1, high 2, high 1', play: { phrase: ['5', '6', '7', '1', '2', '1'], octaves: [0, 0, 0, 1, 1, 1], keys: 2 } },
        { type: 'example', label: 'From below: 3, 2, 1, low 7, low 6, low 5, low 7, 1', play: { phrase: ['3', '2', '1', '7', '6', '5', '7', '1'], octaves: [0, 0, 0, -1, -1, -1, -1, 0], keys: 2 } },
        { type: 'song-lab', task: 'find-notes' },
      ],
      exercises: ['dict-6-8'],
      skills: ['melody.medium'],
    },
    {
      id: 'mel-9-12',
      title: 'Nine to twelve notes',
      pages: [
        {
          type: 'text',
          paragraphs: [
            'Now the phrases have nine to twelve notes. That is more than most people can hold in one hearing, and that is fine.',
            'Listen to the whole phrase first. Write the start you are sure of, then Replay and listen for the next few notes. Each replay fills in a little more.',
          ],
        },
        { type: 'example', label: 'Ten notes: 1, 2, 3, 4, 5, 3, 4, 2, low 7, 1', play: { phrase: ['1', '2', '3', '4', '5', '3', '4', '2', '7', '1'], octaves: [0, 0, 0, 0, 0, 0, 0, 0, -1, 0], keys: 2 } },
        { type: 'example', label: 'Nine notes: 3, 5, 6, 7, high 1, high 2, high 1, 7, high 1', play: { phrase: ['3', '5', '6', '7', '1', '2', '1', '7', '1'], octaves: [0, 0, 0, 0, 1, 1, 1, 0, 1], keys: 2 } },
      ],
      exercises: ['dict-9-12'],
      skills: ['melody.long'],
    },
    {
      id: 'mel-long',
      title: 'Whole phrases',
      pages: [
        {
          type: 'text',
          paragraphs: [
            'Now the phrases have twelve to sixteen notes, as long as a whole tune.',
            'Listen to the whole phrase, write the start you are sure of, and Replay as often as you like. Long phrases are hard: expect to get part of them right at first, and more of them as your ear grows.',
          ],
        },
        {
          type: 'example',
          label: 'Fourteen notes: 1, 2, 3, 1, 3, 4, 5, 6, 7, high 1, 5, 3, 2, 1',
          play: { phrase: ['1', '2', '3', '1', '3', '4', '5', '6', '7', '1', '5', '3', '2', '1'], octaves: [0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0], keys: 2 },
        },
        {
          type: 'example',
          label: 'Twelve notes: 1, 2, 3, 2, 1, low 7, low 6, low 5, low 6, low 7, 2, 1',
          play: { phrase: ['1', '2', '3', '2', '1', '7', '6', '5', '6', '7', '2', '1'], octaves: [0, 0, 0, 0, 0, -1, -1, -1, -1, -1, 0, 0], keys: 2 },
        },
      ],
      exercises: ['dict-12-16'],
      skills: ['melody.long'],
    },
    {
      id: 'rhythm-downbeat',
      title: 'Find beat 1',
      pages: [
        {
          type: 'text',
          paragraphs: [
            'Back to the beat you tapped in Finding home. Not every beat weighs the same. Beat 1, the first of each bar, is the strongest: the bar starts there, and the kick and the tune often land on it.',
            'Count along under your breath, 1, 2, 3, 4, and feel where 1 comes round again.',
          ],
        },
        { type: 'example', label: 'Count along: 1, 2, 3, 4. The count starts over on each beat 1', play: { groove: { bpm: 90, bars: 5 } } },
        {
          type: 'text',
          paragraphs: [
            'In the exercise, eight bars follow the count-in. Tap only on beat 1 of each bar: once every four beats. The four clicks of the count-in tell you where 1 is.',
          ],
        },
      ],
      exercises: ['tap-downbeat'],
      skills: ['rhythm.downbeat'],
    },
    {
      id: 'rhythm-phrase-ends',
      title: 'Where phrases end',
      pages: [
        {
          type: 'text',
          paragraphs: [
            'A tune moves in phrases, like sentences. In these grooves each phrase lasts two bars, eight beats, and ends on a longer note followed by a short silence, always on home or on 5.',
            'Listen for the moment the tune comes to rest. Home sounds like a full stop; 5 is stable but open, like a comma. In a phrase\'s second bar, home and 5 only come at the very end, so hearing one there means the phrase is ending.',
          ],
        },
        { type: 'example', label: 'Two phrases after the count-in: hear each one come to rest', play: { groove: { bpm: 90, bars: 5 } } },
        {
          type: 'text',
          paragraphs: [
            'In the exercise, four phrases follow the count-in. Tap once for each phrase, just as its last note starts. Keep counting the beats: the ending lands on a beat too, beat 1 or 3 of the phrase\'s second bar.',
          ],
        },
      ],
      exercises: ['tap-phrase-end'],
      skills: ['rhythm.phrase-end'],
    },
    {
      id: 'mel-anchors',
      title: 'Pitch anchors',
      pages: [
        {
          type: 'text',
          paragraphs: [
            'Some people can name any note they hear with nothing to compare it with. That is called perfect pitch. Most who have it learnt music very young; adults rarely gain it, however much they practise.',
            'You do not need it. Instead, memorise one or two reference notes: your anchors. With an anchor in your head you can name the letter of home in any key, without an instrument.',
          ],
        },
        {
          type: 'text',
          paragraphs: [
            'Choose a note you already know well. A is the tuning note an orchestra plays before a concert. The low E string is the deepest note of a guitar. Middle C sits in the middle of a piano. Or take the first note of a song you know by heart, the way you always hear it.',
            'Play your anchor a few times and hum along. You can change it later in Settings, on Profile.',
          ],
        },
        { type: 'anchor-picker' },
        {
          type: 'text',
          paragraphs: [
            'To use it: hum your anchor. Then compare it with home: is home higher or lower? Count the half steps between them, as you did on the keyboard. Home two half steps above A is B.',
          ],
        },
        { type: 'example', label: 'The chords, then home, then your anchor', play: { degrees: ['1'], anchor: true } },
        {
          type: 'text',
          paragraphs: [
            'There are two exercises. In the first, nothing plays: hum your anchor from memory, then tap Reveal to hear it, and grade yourself honestly.',
            'In the second, chords set a key. Tap the letter of home on the keyboard; the keys make no sound until you answer. Then you hear home, then your anchor, so you can count the distance.',
          ],
        },
      ],
      exercises: ['anchor-hum', 'tonic-name-all'],
      // anchor.recall is self-graded at one pitch, so it is easy to master: the lesson is done only once anchor.tonic-name,
      // auto-graded in every key, is mastered too (isLessonDone needs every skill).
      skills: ['anchor.recall', 'anchor.tonic-name'],
    },
  ],
  templates: [
    { id: 'anchor-hum', kind: 'hum', params: { anchor: true }, questionCount: 10 },
    { id: 'tonic-name-all', kind: 'tonic-name', params: { register: [48, 76], timbres: [...timbres] }, questionCount: 10 },
    { id: 'dict-3-135', kind: 'dictation', params: { length: [4, 5], degrees: ['1', '3', '5'], start: 'tonic', maxLeap: 4, skill: 'melody.short', ...dictation }, questionCount: 10 },
    { id: 'dict-4-all', kind: 'dictation', params: { length: [4, 4], degrees: [...all], start: 'any', maxLeap: 4, skill: 'melody.short', ...dictation }, questionCount: 10 },
    { id: 'dict-5-penta', kind: 'dictation', params: { length: [5, 5], degrees: ['1', '2', '3', '5', '6'], start: 'any', maxLeap: 3, skill: 'melody.pentatonic', ...dictation }, questionCount: 10 },
    { id: 'dict-6-8', kind: 'dictation', params: { length: [6, 8], degrees: [...all], start: 'any', maxLeap: 4, skill: 'melody.medium', ...dictation }, questionCount: 10 },
    { id: 'tap-downbeat', kind: 'tap-beat', params: { target: 'downbeat', bpm: [80, 110], bars: 9, timbres: [...timbres], register: [48, 76] }, questionCount: 10 },
    { id: 'tap-phrase-end', kind: 'tap-beat', params: { target: 'phrase-end', bpm: [80, 100], bars: 9, timbres: [...timbres], register: [48, 76] }, questionCount: 10 },
    { id: 'dict-9-12', kind: 'dictation', params: { length: [9, 12], degrees: [...all], start: 'any', maxLeap: 4, skill: 'melody.long', ...dictation }, questionCount: 10 },
    { id: 'dict-12-16', kind: 'dictation', params: { length: [12, 16], degrees: [...all], start: 'any', maxLeap: 4, skill: 'melody.long', ...dictation }, questionCount: 10 },
  ],
  skills: [
    // Self-graded at one fixed pitch: no key or timbre spread to ask for.
    { id: 'anchor.recall', title: 'Hum your anchor note from memory', mastery: 'theory' },
    { id: 'anchor.tonic-name', title: 'Name the letter of home by ear', mastery: 'ear' },
    { id: 'melody.short', title: 'Write down a short phrase (4 or 5 notes)', mastery: 'ear' },
    { id: 'melody.pentatonic', title: 'Write down a pentatonic phrase', mastery: 'ear' },
    { id: 'melody.medium', title: 'Write down a longer phrase (6 to 8 notes)', mastery: 'ear' },
    { id: 'rhythm.downbeat', title: 'Find beat 1 of each bar', mastery: 'ear' },
    { id: 'rhythm.phrase-end', title: 'Hear where a phrase ends', mastery: 'ear' },
    { id: 'melody.long', title: 'Write down a whole phrase (9 to 16 notes)', mastery: 'ear' },
  ],
};
