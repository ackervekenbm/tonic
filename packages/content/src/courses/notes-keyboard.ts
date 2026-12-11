// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import type { ContentInput } from '../schema';

export const notesKeyboard: ContentInput = {
  courses: [
    {
      id: 'notes-keyboard',
      title: 'Notes & keyboard',
      summary: 'Note names, sharps and flats, higher or lower, half and whole steps.',
      lessons: ['nk-keyboard', 'nk-accidentals', 'nk-higher-lower', 'nk-steps'],
    },
  ],
  lessons: [
    {
      id: 'nk-keyboard',
      title: 'Name the white keys',
      pages: [
        {
          type: 'text',
          paragraphs: [
            'A piano keyboard has white keys and black keys. The black keys come in groups of two and three, and that pattern repeats all the way along.',
            'The white keys are named with the letters A to G. Find a group of two black keys: the white key just left of it is C. Going right from C, the white keys are C, D, E, F, G, A, B, and then C again.',
          ],
        },
        { type: 'figure', figure: 'keyboard' },
        {
          type: 'text',
          paragraphs: [
            'Tap the keys above to hear them. Each step to the right sounds higher.',
            'From one C to the next C is an octave. A number tells the octaves apart, so C3 is one octave below C4. The keyboard here runs from C3 to B4.',
          ],
        },
        {
          type: 'text',
          paragraphs: [
            'In the exercise, one key on the keyboard has a dot. Tap the name of that key. Only the letter counts, not the octave number.',
            'Prefer do, re, mi? In Settings, on Profile, you can show note names as fixed do, where do is always C.',
          ],
        },
      ],
      exercises: ['name-naturals'],
      skills: ['notes.naturals'],
    },
    {
      id: 'nk-accidentals',
      title: 'Name the black keys',
      pages: [
        {
          type: 'text',
          paragraphs: [
            'The black keys sit between the white ones. Each one is named after a white key next to it.',
            'Sharp (♯) means one key higher. The black key just right of C is C sharp, written C♯. Flat (♭) means one key lower. That same black key is just left of D, so it is also D flat, written D♭.',
          ],
        },
        {
          type: 'text',
          paragraphs: [
            'So every black key has two names: C♯/D♭, D♯/E♭, F♯/G♭, G♯/A♭ and A♯/B♭. They are one key and one sound; the name you use depends on the music.',
            'A sharp can land on a white key too, where no black key sits between: E♯ is F, and B♯ is C. You will meet them in keys with many sharps, such as F♯ major, where each letter is used once.',
          ],
        },
        { type: 'figure', figure: 'keyboard' },
        {
          type: 'text',
          paragraphs: ['In the exercise, the dot is on a black key. Tap its name: the answers show both names together, like C♯ / D♭.'],
        },
      ],
      exercises: ['name-accidentals'],
      skills: ['notes.accidentals'],
    },
    {
      id: 'nk-higher-lower',
      title: 'Higher or lower',
      pages: [
        {
          type: 'text',
          paragraphs: [
            'Now you start listening. You will hear two notes, one after the other, and say whether the second note is higher or lower than the first.',
            'When the notes are far apart, that is easy. The closer they get, the more carefully you have to listen.',
          ],
        },
        { type: 'example', label: 'Pairs of notes, closer and closer: each second note is higher', play: { notes: [60, 72, 60, 67, 60, 64, 60, 62, 60, 61] } },
        { type: 'example', label: 'The same, with each second note lower', play: { notes: [72, 60, 72, 65, 72, 68, 72, 70, 72, 71] } },
        {
          type: 'text',
          paragraphs: [
            'Higher or Lower always means the second note compared with the first: is it a key further right on the keyboard, or further left?',
            'Some questions use notes far apart, others notes only a key or two apart.',
          ],
        },
      ],
      exercises: ['compare-wide', 'compare-close'],
      skills: ['pitch.direction'],
    },
    {
      id: 'nk-steps',
      title: 'Half steps and whole steps',
      pages: [
        {
          type: 'text',
          paragraphs: [
            'A half step is the smallest move on the keyboard: from one key to the very next key, white or black, with nothing in between.',
            'A whole step is two half steps: it skips one key. C to D is a whole step, because C♯ sits between them.',
          ],
        },
        {
          type: 'text',
          paragraphs: [
            'Two pairs of white keys have no black key between them: E and F, and B and C. They are only a half step apart. The outlined keys below show them.',
          ],
        },
        { type: 'figure', figure: 'keyboard', lit: [52, 53, 59, 60, 64, 65] },
        { type: 'example', label: 'A half step (E to F), then a whole step (F to G)', play: { notes: [64, 65, 65, 67] } },
        {
          type: 'text',
          paragraphs: ['In the exercise, two neighbouring notes play. A half step sounds very close, almost the same note; a whole step sounds like a clear step. Say which one you heard.'],
        },
      ],
      exercises: ['step-size'],
      skills: ['step.half', 'step.whole'],
    },
  ],
  templates: [
    { id: 'name-naturals', kind: 'note-name', params: { set: 'naturals', range: [48, 71] }, questionCount: 20 },
    { id: 'name-accidentals', kind: 'note-name', params: { set: 'accidentals', range: [48, 71] }, questionCount: 20 },
    // Piano only: this course is about the keyboard, so its listening is on the keys it shows.
    { id: 'compare-wide', kind: 'compare', params: { intervals: [3, 12], register: [48, 76], timbres: ['piano'] }, questionCount: 10 },
    { id: 'compare-close', kind: 'compare', params: { intervals: [1, 4], register: [48, 76], timbres: ['piano'] }, questionCount: 10 },
    { id: 'step-size', kind: 'step-size', params: { register: [48, 76], timbres: ['piano'] }, questionCount: 20 },
  ],
  skills: [
    { id: 'notes.naturals', title: 'Name the white keys', mastery: 'theory' },
    { id: 'notes.accidentals', title: 'Name the black keys', mastery: 'theory' },
    { id: 'pitch.direction', title: 'Hear whether a note goes higher or lower', mastery: 'piano' },
    { id: 'step.half', title: 'Hear a half step', mastery: 'piano' },
    { id: 'step.whole', title: 'Hear a whole step', mastery: 'piano' },
  ],
};
