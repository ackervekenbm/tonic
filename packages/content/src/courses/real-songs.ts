// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import type { ContentInput } from '../schema';

const timbres = ['piano', 'synth', 'organ', 'pluck'] as const;
const band = { bpm: [80, 110] as [number, number], style: 'pop' as const, timbres: [...timbres] };

export const realSongs: ContentInput = {
  courses: [
    {
      id: 'real-songs',
      title: 'Real songs',
      summary: 'Find the key of a real song from start to finish, hear when a song changes key, write down a chorus, and use the analyser as a second opinion.',
      lessons: ['real-workflow', 'real-modulation', 'real-transcribe', 'real-analyser'],
    },
  ],
  lessons: [
    {
      id: 'real-workflow',
      title: 'Finding the key of a real song: the full workflow',
      pages: [
        {
          type: 'text',
          paragraphs: [
            'You can hear home, the degrees, major and minor, the modes and the chords. A real song puts all of it together, with drums, voices and effects on top. This is the way to find its key, step by step, in the Song lab.',
          ],
        },
        {
          type: 'text',
          paragraphs: [
            '1. Loop. Pick a part that repeats, usually the chorus. Set A and B around it, snapped to the beats, so it plays again and again. Slow it down if it helps: the pitch stays the same.',
          ],
        },
        {
          type: 'text',
          paragraphs: [
            '2. Drone. Turn on the drone and try notes as home. A wrong home clashes or pulls away; the right one feels like rest under the whole loop, above all at the end of a line.',
          ],
        },
        {
          type: 'text',
          paragraphs: [
            '3. Hum home. Pause, and hum the note the music came to rest on. Play the loop again: does your note still fit when the chorus ends? If not, try the note a step or a fifth away, and check it on the drone.',
          ],
        },
        {
          type: 'text',
          paragraphs: [
            '4. Mode. With home found, listen for the third: a bright 3 is major, a darker ♭3 minor. Then the 7 or the 6: a ♭7 in a major song is Mixolydian, a bright 6 in a minor song Dorian. The chords help too: a minor home chord means minor or Dorian.',
          ],
        },
        {
          type: 'text',
          paragraphs: [
            '5. Verify. In Find the key, tap home and the mode, then Check. The analyser gives its opinion; if it agrees, good. If not, go back to the drone and compare both homes. Mark the key verified only once you\'ve checked it against a source you trust, like sheet music.',
          ],
        },
        { type: 'song-lab', task: 'full-workflow' },
      ],
      exercises: [],
      skills: [],
    },
    {
      id: 'real-modulation',
      title: 'When the key changes',
      pages: [
        {
          type: 'text',
          paragraphs: [
            'Some songs change key: the band settles on one home, then moves to a new one. Often it comes near the end, to lift the last chorus. This is called a modulation.',
            'In these examples a band plays four bars in one key, I, IV, V and I, so you hear its home. Then it moves straight to the new key and plays the same cadence there, its V with a fourth note added, a seventh, that belongs to the new key. No chord in between prepares the move: a direct change, the most common kind in pop.',
          ],
        },
        {
          type: 'text',
          paragraphs: [
            'Up a half step: the new home is the very next key up, one half step higher. A sudden lift, the classic last-chorus key change.',
          ],
        },
        { type: 'example', label: 'Up a half step: home moves one half step up', play: { modulation: { move: 'up-half', bpm: 90, style: 'pop' } } },
        {
          type: 'text',
          paragraphs: ['Up a whole step: the new home is two half steps higher. The same kind of lift, a bigger one.'],
        },
        { type: 'example', label: 'Up a whole step: home moves two half steps up', play: { modulation: { move: 'up-whole', bpm: 90, style: 'pop' } } },
        {
          type: 'text',
          paragraphs: [
            'Up a fourth: the new home is five half steps higher, on the old key\'s 4. The two keys share all their notes but one, so the move sounds smooth, as if IV became home.',
          ],
        },
        { type: 'example', label: 'Up a fourth: home moves to the old 4', play: { modulation: { move: 'up-fourth', bpm: 90, style: 'pop' } } },
        {
          type: 'text',
          paragraphs: [
            'To the relative minor: the new home is the old key\'s 6, three half steps lower, and the chords turn minor: i, iv, V and i. Relative keys have the same notes, different home (only minor\'s V raises one note to lead home). It sounds sad, not lifted.',
            'Don\'t mix it up with the parallel minor: same home, different notes. There home would stay where it was; here it moves.',
          ],
        },
        { type: 'example', label: 'To the relative minor: home moves to the old 6, and turns minor', play: { modulation: { move: 'to-relative-minor', bpm: 90, style: 'pop' } } },
        {
          type: 'text',
          paragraphs: [
            'In the exercise a band plays four bars in one key, then four in the next. How did home move? Hum the first home while it plays; when the key changes, find the new home and compare: a little higher, a lot higher, or lower and sad? Play tonic plays the first home.',
            'The first exercise has the two moves that sound most different: up a whole step and to the relative minor. The second has all four. After each answer you hear the first home, then the new one.',
          ],
        },
      ],
      exercises: ['mod-whole-relative', 'mod-all'],
      skills: ['modulation.up-whole', 'modulation.to-relative-minor', 'modulation.up-half', 'modulation.up-fourth'],
    },
    {
      id: 'real-transcribe',
      title: 'Transcribe a chorus',
      pages: [
        {
          type: 'text',
          paragraphs: [
            'To transcribe is to write down what you hear. In the Song lab, Find notes lets you write a melody by degree, as in the dictation exercises, but over the song itself.',
          ],
        },
        {
          type: 'text',
          paragraphs: [
            'A checklist, one line at a time:',
            '1. Find the key first, with the workflow from the first lesson. Find notes plays its degrees in that key.',
            '2. Loop one line of the chorus, A to B, snapped to the beats.',
            '3. Slow it to 70% or 50%. The pitch stays the same, so the notes are easier to catch.',
            '4. Sing the first note, then hum from it to home: is it home, a step away, or 3 or 5? Tap that degree.',
            '5. Go on note by note. A step up or down from the last note is most common; a leap often lands on 1, 3 or 5.',
            '6. Tap Play my notes: your line plays after a cadence. Compare it with the song, and fix the first note that differs.',
          ],
        },
        { type: 'song-lab', task: 'find-notes' },
      ],
      exercises: [],
      skills: [],
    },
    {
      id: 'real-analyser',
      title: 'Your ear and the analyser',
      pages: [
        {
          type: 'text',
          paragraphs: [
            'In Find the key you answer first. After Check, the Song lab says what its analyser heard, in plain words: "Likely A minor", or "Likely A minor; could be C major, its relative major: same notes, different home." When it can\'t tell, it says "No clear key".',
          ],
        },
        {
          type: 'text',
          paragraphs: [
            'Trust your ear when you can sing home over the song: if the note you hum feels like rest at the end of every line, that is home, whatever the analyser says.',
            'The analyser is a second opinion. It mostly counts which notes sound most, not where the music comes to rest. So it can be fooled by relative keys, same notes, different home, like A minor and C major. Modes fool it too: G Mixolydian has the same notes as C major.',
            'Parallel keys are the other pair: same home, different notes, like A minor and A major. There the analyser usually has home right; listen for the third to settle the mode.',
          ],
        },
        {
          type: 'text',
          paragraphs: [
            'To verify, hum home over the drone. Set the drone on your home and loop the chorus: does the music settle on it? Then try the analyser\'s home. The one that feels like rest wins.',
            'The analyser also shows a timeline of keys through the song. If a song changes key, the timeline shows where; check each part by ear, as in the last lesson.',
          ],
        },
        { type: 'song-lab', task: 'check-analyser' },
      ],
      exercises: [],
      skills: [],
    },
  ],
  templates: [
    { id: 'mod-whole-relative', kind: 'modulation', params: { moves: ['up-whole', 'to-relative-minor'], ...band }, questionCount: 10 },
    { id: 'mod-all', kind: 'modulation', params: { moves: ['up-half', 'up-whole', 'to-relative-minor', 'up-fourth'], ...band }, questionCount: 10 },
  ],
  skills: [
    { id: 'modulation.up-half', title: 'Hear a key change up a half step' },
    { id: 'modulation.up-whole', title: 'Hear a key change up a whole step' },
    { id: 'modulation.to-relative-minor', title: 'Hear a key change to the relative minor' },
    { id: 'modulation.up-fourth', title: 'Hear a key change up a fourth' },
  ],
};
