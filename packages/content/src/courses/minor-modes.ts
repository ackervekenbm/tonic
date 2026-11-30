// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import type { ContentInput } from '../schema';

const timbres = ['piano', 'synth', 'organ', 'pluck'] as const;
const all = ['1', '2', '3', '4', '5', '6', '7'] as const;
const minor = { mode: 'minor' as const, timbres: [...timbres], register: [48, 76] as [number, number] };
const modeId = { register: [48, 76] as [number, number], timbres: [...timbres] };
const inMode = (mode: 'mixolydian' | 'dorian') => ({ ...minor, mode });

export const minorModes: ContentInput = {
  courses: [
    {
      id: 'minor-modes',
      title: 'Minor & modes',
      summary: 'Hear minor keys and their degrees, tell major from minor, find the relative and parallel keys, and hear the modes Mixolydian and Dorian.',
      lessons: [
        'minor-what', 'minor-1-b3-5', 'minor-all', 'minor-two-sevens', 'minor-relative-parallel', 'minor-parallel', 'minor-major-or-minor',
        'minor-pentatonic-blues',
        'modes-aeolian', 'modes-mixolydian', 'modes-dorian', 'modes-which', 'minor-song-lab',
      ],
    },
  ],
  lessons: [
    {
      id: 'minor-what',
      title: 'Minor: home with a darker third',
      pages: [
        {
          type: 'text',
          paragraphs: [
            'So far every key was major. Minor keys have a home too, and the same degree numbers, but some of their notes sit a half step lower.',
            'The one you hear first is the third. In minor, degree 3 is a half step lower than in major. It is written ♭3, said "flat 3". That one note changes the mood: major sounds bright, minor sounds darker, more serious or sad.',
          ],
        },
        {
          type: 'text',
          paragraphs: [
            'Minor keys get their own chords to set the key: i, iv, V and i again. The home chord and the chord on 4 are minor; V stays major, so it still pulls home.',
          ],
        },
        { type: 'example', label: 'The chords that set a minor key: i, iv, V, i', play: { cadence: true, mode: 'minor' } },
        {
          type: 'text',
          paragraphs: [
            'Now the home chord of C major, then of C minor. Same home, same 1 and 5: only the third moves down. Two keys with the same home, like C major and C minor, are called parallel keys.',
          ],
        },
        { type: 'example', label: 'C major: 1, 3, 5', play: { degrees: ['1', '3', '5'], tonic: 0 } },
        { type: 'example', label: 'C minor: 1, ♭3, 5', play: { degrees: ['1', '3', '5'], tonic: 0, mode: 'minor' } },
        {
          type: 'text',
          paragraphs: [
            'In the exercise, chords set a key and then its home chord rings on. Was the key major or minor? Listen to the third of the home chord: a bright 3 is major, a darker ♭3 is minor.',
            'After each answer you hear the chords again in the one you picked, and if that was wrong, in the right one.',
          ],
        },
      ],
      exercises: ['mode-major-minor-cadence'],
      skills: ['mode.major-minor'],
    },
    {
      id: 'minor-1-b3-5',
      title: '1, ♭3 and 5 in minor',
      pages: [
        {
          type: 'text',
          paragraphs: [
            'Now find the degrees inside a minor key. 1 and 5 sound as they did in major: 1 at rest, 5 open.',
            '♭3 is the minor third. It is darker than major\'s 3, but it belongs to the home chord, so it still sounds stable. 1, ♭3 and 5 together are the minor home chord.',
          ],
        },
        { type: 'example', label: 'Degrees 1, ♭3 and 5, in three minor keys', play: { degrees: ['1', '3', '5'], keys: 3, mode: 'minor' } },
        {
          type: 'text',
          paragraphs: [
            'In the exercise the minor chords set the key, then one note plays: is it 1, ♭3 or 5? The ♭3 button shows its flat. After your answer, hear the note walk home.',
          ],
        },
      ],
      exercises: ['deg-1-3-5-minor'],
      skills: ['degree.1.minor', 'degree.3.minor', 'degree.5.minor'],
    },
    {
      id: 'minor-all',
      title: 'All seven in minor',
      pages: [
        {
          type: 'text',
          paragraphs: [
            'The minor scale is the major scale with three degrees lowered: ♭3, ♭6 and ♭7. 1, 2, 4 and 5 stay where they were. Musicians call it the natural minor scale.',
            'Its steps are whole, half, whole, whole, half, whole, whole. Start on A and play only white keys up to the next A, and you get exactly that pattern.',
          ],
        },
        { type: 'figure', figure: 'minor-scale' },
        { type: 'example', label: 'The minor scale, in two different minor keys', play: { degrees: [...all, '1'], keys: 2, mode: 'minor' } },
        {
          type: 'text',
          paragraphs: [
            '♭6 sounds heavy and dark. ♭7 sits a whole step below home, so it pulls up less than major\'s 7, which is only a half step away.',
            'One thing to know: the V chord before each question borrows a raised 7, a half step below home, so it pulls home as strongly as in major. The scale itself, and every answer here, uses ♭7.',
          ],
        },
        { type: 'example', label: 'Degrees 5, ♭6 and ♭7, and up to home', play: { degrees: ['5', '6', '7', '1'], keys: 2, mode: 'minor' } },
        {
          type: 'text',
          paragraphs: [
            'There are two exercises. In the first, one note plays after the chords: any of the seven degrees in minor. 2 to 4 walk down to home, 5 to ♭7 climb up to it.',
            'In the second, nothing plays after the chords: hum the degree you are asked for, then tap Reveal to hear it, and grade yourself honestly.',
          ],
        },
      ],
      exercises: ['deg-all-minor', 'hum-all-minor'],
      skills: ['degree.1.minor', 'degree.2.minor', 'degree.3.minor', 'degree.4.minor', 'degree.5.minor', 'degree.6.minor', 'degree.7.minor'],
    },
    {
      id: 'minor-two-sevens',
      title: 'Minor\'s two 7s',
      pages: [
        {
          type: 'text',
          paragraphs: [
            'Minor has two 7s. The scale\'s own is ♭7, a whole step below home. It does not need to go home: it can rest, or step down to ♭6.',
            'The chords that set a minor key borrow the other one. Their V chord raises 7 back up a half step, so it sits right under home and pulls into it, as major\'s 7 does. Musicians call that the leading tone, and minor with it harmonic minor.',
          ],
        },
        { type: 'example', label: 'i, iv, V, i: the V holds the raised 7, which steps up into home', play: { cadence: true, mode: 'minor' } },
        { type: 'example', label: 'Then the scale\'s own 7, in A minor after chords that keep it: home, ♭7, ♭6 and down to 5', play: { phrase: ['1', '7', '6', '5'], octaves: [0, -1, -1, -1], tonic: 9, mode: 'minor', natural: true } },
        {
          type: 'text',
          paragraphs: ['Now the two side by side, over a held A minor chord: G, the ♭7, a whole step below home, then G♯, the raised 7, a half step below. Both go up to A. G♯ leans in; G only touches it.'],
        },
        { type: 'example', label: 'Over an A minor chord: G to A, then G♯ to A', play: { notes: [67, 69, 68, 69], chord: [45, 48, 52] } },
        {
          type: 'text',
          paragraphs: [
            'Songs use both: ♭7 in the tune and its chords, the raised 7 mostly in a V chord just before home. In the exercises, a minor 7 you are asked about is always ♭7; the raised 7 only sounds in the V chord before the question.',
          ],
        },
      ],
      exercises: [],
      skills: [],
    },
    {
      id: 'minor-relative-parallel',
      title: 'Relative keys: same notes, new home',
      pages: [
        {
          type: 'text',
          paragraphs: [
            'Play the white keys from C and you get C major. Play the same white keys from A and you get A minor. Same notes, different home: A minor is the relative minor of C major, and C major is the relative major of A minor.',
            'Every major key has a relative minor, on its degree 6. They share their notes, so they share their key signature too.',
          ],
        },
        { type: 'example', label: 'C major: the white keys from C', play: { degrees: [...all, '1'], tonic: 0 } },
        { type: 'example', label: 'A minor: the same white keys, from A', play: { degrees: [...all, '1'], tonic: 9, mode: 'minor', natural: true } },
        {
          type: 'text',
          paragraphs: ['Even the chords before A minor keep to the white keys here: they leave out G♯, the raised 7 from the last lesson.'],
        },
        {
          type: 'text',
          paragraphs: [
            'Each minor key has the signature of its relative major. A minor has no sharps or flats, like C major. E minor has one sharp, like G major. D minor has one flat, like F major.',
            'Six flats is G♭ major: the same keys as F♯ major on the circle. Its relative minor is E♭ minor.',
            'To name the minor key of a signature, find its major key on the circle, then count three half steps down from that home: that is its 6. Three flats is E♭ major, so its relative minor is C minor.',
          ],
        },
        { type: 'figure', figure: 'circle-of-fifths' },
        {
          type: 'text',
          paragraphs: ['In the exercise there is nothing to hear. You see a key signature; tap the minor key that has it.'],
        },
      ],
      exercises: ['key-sig-minor'],
      skills: ['theory.key-signatures.minor'],
    },
    {
      id: 'minor-parallel',
      title: 'Parallel keys: same home, new notes',
      pages: [
        {
          type: 'text',
          paragraphs: [
            'Parallel keys are the other pair: same home, different notes. A major and A minor both have A as home, but A minor lowers 3, 6 and 7.',
          ],
        },
        { type: 'example', label: 'A major: the scale from A', play: { degrees: [...all, '1'], tonic: 9 } },
        { type: 'example', label: 'A minor, its parallel minor: ♭3, ♭6 and ♭7', play: { degrees: [...all, '1'], tonic: 9, mode: 'minor', natural: true } },
        {
          type: 'text',
          paragraphs: [
            'Now both pairs by ear, from C major. Its relative, A minor, keeps the notes and moves home to A. Its parallel, C minor, keeps home on C and darkens 3, 6 and 7.',
          ],
        },
        { type: 'example', label: 'C major: the white keys from C', play: { degrees: [...all, '1'], tonic: 0 } },
        { type: 'example', label: 'A minor, the relative: the same white keys, home on A', play: { degrees: [...all, '1'], tonic: 9, mode: 'minor', natural: true } },
        { type: 'example', label: 'C minor, the parallel: home on C, with ♭3, ♭6 and ♭7', play: { degrees: [...all, '1'], tonic: 0, mode: 'minor', natural: true } },
        {
          type: 'text',
          paragraphs: [
            'So relative keys share their notes and their signature, with different homes. Parallel keys share their home, with different notes. The Song lab names both when the analyser is unsure between them.',
          ],
        },
      ],
      exercises: [],
      skills: [],
    },
    {
      id: 'minor-major-or-minor',
      title: 'Major or minor?',
      pages: [
        {
          type: 'text',
          paragraphs: [
            'Songs do not start with chords that set the key. Often all you have is a tune over a low note. Can you still tell major from minor?',
            'Listen for the third again: a tune that passes through 3 sounds bright, one that passes through ♭3 sounds dark. Every tune in the exercise touches the third.',
          ],
        },
        { type: 'example', label: 'A tune in C major: 1, 2, 3, 2, 1', play: { phrase: ['1', '2', '3', '2', '1'], tonic: 0 } },
        { type: 'example', label: 'The same tune in C minor: 1, 2, ♭3, 2, 1', play: { phrase: ['1', '2', '3', '2', '1'], tonic: 0, mode: 'minor' } },
        {
          type: 'text',
          paragraphs: ['Those two started with chords. The exercise has none: a low note holds home instead. Here is the same tune that way, first in major, then in minor.'],
        },
        { type: 'example', label: 'Over a held low C: 1, 2, 3, 2, 1 in major', play: { phrase: ['1', '2', '3', '2', '1'], tonic: 0, drone: true } },
        { type: 'example', label: 'Over a held low C: 1, 2, ♭3, 2, 1 in minor', play: { phrase: ['1', '2', '3', '2', '1'], tonic: 0, mode: 'minor', drone: true } },
        {
          type: 'text',
          paragraphs: [
            'In the exercise there are no chords. A low note holds home while a short tune plays over it, in a new key each time. Was it major or minor?',
            'After each answer you hear the tune again in the one you picked, and if that was wrong, in the right one.',
          ],
        },
      ],
      exercises: ['mode-major-minor-phrase'],
      skills: ['mode.major-minor'],
    },
    {
      id: 'minor-pentatonic-blues',
      title: 'Minor pentatonic and the blues ♭3',
      pages: [
        {
          type: 'text',
          paragraphs: [
            'Take the minor scale and leave out 2 and ♭6. Five degrees are left: 1, ♭3, 4, 5 and ♭7. That is the minor pentatonic scale, the sound of countless rock, blues and soul riffs.',
            'Like the major pentatonic, it has no half steps, so its notes rarely rub against each other.',
          ],
        },
        { type: 'example', label: 'The minor pentatonic scale: 1, ♭3, 4, 5, ♭7', play: { phrase: ['1', '3', '4', '5', '7'], keys: 2, mode: 'minor' } },
        {
          type: 'text',
          paragraphs: [
            'In the exercise, minor chords set the key, then a phrase of five notes plays, from these five degrees only, with moves up to a fourth. It ends on home. Write it down degree by degree, as in Melody.',
          ],
        },
        { type: 'example', label: 'A minor pentatonic phrase: 5, ♭7, 5, ♭3, 1', play: { phrase: ['5', '7', '5', '3', '1'], keys: 2, mode: 'minor' } },
        { type: 'example', label: 'Below home: low 5, low ♭7, 1, ♭3, 1', play: { phrase: ['5', '7', '1', '3', '1'], octaves: [-1, -1, 0, 0, 0], keys: 2, mode: 'minor' } },
        { type: 'example', label: 'Past home: 5, ♭7, high 1, high ♭3, high 1', play: { phrase: ['5', '7', '1', '3', '1'], octaves: [0, 0, 1, 1, 1], keys: 2, mode: 'minor' } },
        {
          type: 'text',
          paragraphs: [
            'Blues singers and guitarists borrow ♭3 for major songs too. Over a major chord they slide ♭3 up into 3; a piano cannot slide, so players strike ♭3 and step straight up to 3. The rub between the two is the blues sound.',
            'First a plain line in C major. Then its end again, above a held C major chord, with the blues ♭3: E♭ sliding into E, then D and C.',
          ],
        },
        { type: 'example', label: 'C major: 5, 3, 2, 1', play: { phrase: ['5', '3', '2', '1'], tonic: 0 } },
        { type: 'example', label: 'Over a C major chord, the blues ♭3: E♭ into E, then D and C', play: { notes: [63, 64, 62, 60], chord: [48, 52, 55] } },
      ],
      exercises: ['dict-5-penta-minor'],
      skills: ['melody.pentatonic.minor'],
    },
    {
      id: 'modes-aeolian',
      title: 'Aeolian is natural minor',
      pages: [
        {
          type: 'text',
          paragraphs: [
            'A mode is a scale with its own home and its own pattern of whole and half steps. You already know two: major, and the natural minor scale. Natural minor has an old name too: Aeolian.',
            'So Aeolian is not new. It is the minor you have been practising: 1, 2, ♭3, 4, 5, ♭6 and ♭7.',
          ],
        },
        {
          type: 'text',
          paragraphs: [
            'What changes is the chords. So far the V chord before a minor question borrowed a raised 7 to pull home. Many songs never borrow it: the ♭7 stays. One Aeolian way home is i, ♭VII, iv and back to i: the major chord on ♭7, then the minor chord on 4, each chord the IV of the next, and the last one lands home. The best-known Aeolian close is ♭VI, ♭VII, i, the sound of lots of rock and film music.',
            'First the minor chords you know, then the Aeolian ones. Same home, same minor home chord; only the way back home changes.',
          ],
        },
        { type: 'example', label: 'Minor with the borrowed V: i, iv, V, i', play: { cadence: true, mode: 'minor' } },
        { type: 'example', label: 'Aeolian: i, ♭VII, iv, i', play: { cadence: true, mode: 'minor', natural: true } },
        { type: 'example', label: 'The Aeolian close in a band: ♭VI, ♭VII, i', play: { arrangement: { progression: ['bVI', 'bVII', 'i', 'i'], bpm: 90, bars: 4, style: 'ballad', keys: 1, mode: 'minor' } } },
        { type: 'example', label: 'The Aeolian scale after its own chords', play: { degrees: [...all, '1'], keys: 2, mode: 'minor', natural: true } },
        {
          type: 'text',
          paragraphs: [
            'There is no new exercise here: your minor exercises already use Aeolian\'s notes. Next come two modes that are new, Mixolydian and Dorian. Each is major or minor with one note moved.',
          ],
        },
      ],
      exercises: [],
      skills: [],
    },
    {
      id: 'modes-mixolydian',
      title: 'Mixolydian: major with a ♭7',
      pages: [
        {
          type: 'text',
          paragraphs: [
            'Mixolydian is the major scale with one note moved: 7 is a half step lower. It is written ♭7, said "flat 7", and sits a whole step below home. Everything else is major, the bright 3 included.',
            'Major\'s 7 is a half step below home, so it leans hard into it. ♭7 is further away and does not need to go home. It sounds relaxed and earthy: lots of rock, folk and funk riffs use ♭7.',
          ],
        },
        {
          type: 'text',
          paragraphs: ['Mixolydian has its own chords to set the key: I, ♭VII, IV and I again. ♭VII is the major chord on ♭7, with the ♭7 on top. From it each chord is the IV of the next, ♭VII to IV to I, and the last one lands home.'],
        },
        { type: 'example', label: 'The chords that set Mixolydian: I, ♭VII, IV, I', play: { cadence: true, mode: 'mixolydian' } },
        {
          type: 'text',
          paragraphs: ['Now the same home, C, in major and then in Mixolydian. Listen to the note before home: 7 leans into it, ♭7 a whole step below does not.'],
        },
        { type: 'example', label: 'C major: 5, 6, 7, 1', play: { degrees: ['5', '6', '7', '1'], tonic: 0 } },
        { type: 'example', label: 'C Mixolydian: 5, 6, ♭7, 1', play: { degrees: ['5', '6', '7', '1'], tonic: 0, mode: 'mixolydian' } },
        {
          type: 'text',
          paragraphs: ['Songs often hold home under the tune instead. Here is the same tune over a held low C, first in major, then in Mixolydian.'],
        },
        { type: 'example', label: 'Over a held low C: 3, 5, 7, 6, 5 in major', play: { phrase: ['3', '5', '7', '6', '5'], tonic: 0, drone: true } },
        { type: 'example', label: 'Over a held low C: 3, 5, ♭7, 6, 5 in Mixolydian', play: { phrase: ['3', '5', '7', '6', '5'], tonic: 0, mode: 'mixolydian', drone: true } },
        {
          type: 'text',
          paragraphs: [
            'There are two exercises. In the first, the Mixolydian chords set the key, then one note plays: is it 1, 5 or ♭7? The ♭7 button shows its flat.',
            'In the second there are no chords: a low note holds home while a short tune plays over it. Was it major or Mixolydian? Every tune touches the 7: a 7 leaning into home is major, a ♭7 is Mixolydian. After each answer you hear the tune again in the one you picked, and if that was wrong, in the right one.',
          ],
        },
      ],
      exercises: ['deg-1-5-7-mixolydian', 'mode-major-mixolydian'],
      skills: ['degree.1.mixolydian', 'degree.5.mixolydian', 'degree.7.mixolydian', 'mode.mixolydian'],
    },
    {
      id: 'modes-dorian',
      title: 'Dorian: minor with a bright 6',
      pages: [
        {
          type: 'text',
          paragraphs: [
            'Dorian is the minor scale with one note moved: 6 is a half step higher than minor\'s ♭6. That is major\'s 6, so it is written plain 6, with no flat. 1, 2, ♭3, 4, 5 and ♭7 stay minor.',
            'The bright 6 lifts the dark minor sound. Dorian still sounds minor, but cool and hopeful rather than sad: lots of funk, soul and jazz grooves are Dorian.',
          ],
        },
        {
          type: 'text',
          paragraphs: ['Dorian has its own chords to set the key: i, ♭VII, IV and i again: as in Mixolydian, each chord is the IV of the next, and the last one lands home. The home chord is minor, but the chord on 4 is major, because it holds the bright 6: listen for it on top.'],
        },
        { type: 'example', label: 'The chords that set Dorian: i, ♭VII, IV, i', play: { cadence: true, mode: 'dorian' } },
        {
          type: 'text',
          paragraphs: ['Now the same home, D, in minor and then in Dorian. Listen to the note after 5: a heavy ♭6, or a bright 6.'],
        },
        { type: 'example', label: 'D minor: 5, ♭6, ♭7, 1', play: { degrees: ['5', '6', '7', '1'], tonic: 2, mode: 'minor', natural: true } },
        { type: 'example', label: 'D Dorian: 5, 6, ♭7, 1', play: { degrees: ['5', '6', '7', '1'], tonic: 2, mode: 'dorian' } },
        {
          type: 'text',
          paragraphs: ['And the same tune over a held low D, first in minor, then in Dorian.'],
        },
        { type: 'example', label: 'Over a held low D: 1, ♭3, 5, ♭6, 5 in minor', play: { phrase: ['1', '3', '5', '6', '5'], tonic: 2, mode: 'minor', drone: true } },
        { type: 'example', label: 'Over a held low D: 1, ♭3, 5, 6, 5 in Dorian', play: { phrase: ['1', '3', '5', '6', '5'], tonic: 2, mode: 'dorian', drone: true } },
        {
          type: 'text',
          paragraphs: [
            'There are two exercises. In the first, the Dorian chords set the key, then one note plays: is it 1, ♭3 or 6?',
            'In the second, a low note holds home while a short tune plays over it. Was it minor or Dorian? Every tune touches the 6: a heavy ♭6 is minor, a bright 6 is Dorian. After each answer you hear the tune again in the one you picked, and if that was wrong, in the right one.',
          ],
        },
      ],
      exercises: ['deg-1-3-6-dorian', 'mode-minor-dorian'],
      skills: ['degree.1.dorian', 'degree.3.dorian', 'degree.6.dorian', 'mode.dorian'],
    },
    {
      id: 'modes-which',
      title: 'Which mode?',
      pages: [
        {
          type: 'text',
          paragraphs: [
            'Now all four together: major, minor, Mixolydian and Dorian. A low note holds home while a short tune plays over it. Which mode is it?',
            'Work it out in two steps. First the third: a bright 3 means major or Mixolydian, a darker ♭3 means minor or Dorian. Then the note that tells each pair apart: with a bright 3, a ♭7 means Mixolydian; with a ♭3, a bright 6 means Dorian.',
          ],
        },
        { type: 'example', label: 'Major over a held low C: 5, 6, 7, 6, 5, 3, 1', play: { phrase: ['5', '6', '7', '6', '5', '3', '1'], tonic: 0, drone: true } },
        { type: 'example', label: 'Mixolydian: 5, 6, ♭7, 6, 5, 3, 1', play: { phrase: ['5', '6', '7', '6', '5', '3', '1'], tonic: 0, mode: 'mixolydian', drone: true } },
        { type: 'example', label: 'Dorian: 5, 6, ♭7, 6, 5, ♭3, 1', play: { phrase: ['5', '6', '7', '6', '5', '3', '1'], tonic: 0, mode: 'dorian', drone: true } },
        { type: 'example', label: 'Minor: 5, ♭6, ♭7, ♭6, 5, ♭3, 1', play: { phrase: ['5', '6', '7', '6', '5', '3', '1'], tonic: 0, mode: 'minor', drone: true } },
        {
          type: 'text',
          paragraphs: [
            'In the exercise each tune is in a new key and touches the third, the 6 and the 7. Aeolian is answered as Minor. After each answer you hear the tune again in the mode you picked, and if that was wrong, in the right one.',
          ],
        },
      ],
      exercises: ['mode-which'],
      skills: ['mode.modal'],
    },
    {
      id: 'minor-song-lab',
      title: 'Major or minor in your music',
      pages: [
        {
          type: 'text',
          paragraphs: [
            'Most songs are in a major or a minor key, and some are Mixolydian or Dorian. Find home first, then listen for its third: a bright 3 or a darker ♭3. Then the 7 or the 6 tells you if it is a mode.',
          ],
        },
        { type: 'song-lab', task: 'major-or-minor' },
      ],
      exercises: [],
      skills: [],
    },
  ],
  templates: [
    { id: 'mode-major-minor-cadence', kind: 'mode-id', params: { modes: ['major', 'minor'], material: 'cadence', ...modeId }, questionCount: 20 },
    { id: 'deg-1-3-5-minor', kind: 'degree-id', params: { ...minor, degrees: ['1', '3', '5'] }, questionCount: 20 },
    { id: 'deg-all-minor', kind: 'degree-id', params: { ...minor, degrees: [...all] }, questionCount: 20 },
    { id: 'hum-all-minor', kind: 'hum', params: { ...minor, degrees: [...all] }, questionCount: 10 },
    { id: 'key-sig-minor', kind: 'key-signature', params: { keys: 'all', mode: 'minor' }, questionCount: 20 },
    { id: 'mode-major-minor-phrase', kind: 'mode-id', params: { modes: ['major', 'minor'], material: 'phrase', ...modeId }, questionCount: 20 },
    {
      id: 'dict-5-penta-minor', kind: 'dictation',
      params: { length: [5, 5], degrees: ['1', '3', '4', '5', '7'], start: 'any', maxLeap: 3, skill: 'melody.pentatonic.minor', ...minor },
      questionCount: 10,
    },
    { id: 'deg-1-5-7-mixolydian', kind: 'degree-id', params: { ...inMode('mixolydian'), degrees: ['1', '5', '7'] }, questionCount: 20 },
    { id: 'mode-major-mixolydian', kind: 'mode-id', params: { modes: ['major', 'mixolydian'], material: 'phrase', ...modeId }, questionCount: 20 },
    { id: 'deg-1-3-6-dorian', kind: 'degree-id', params: { ...inMode('dorian'), degrees: ['1', '3', '6'] }, questionCount: 20 },
    { id: 'mode-minor-dorian', kind: 'mode-id', params: { modes: ['minor', 'dorian'], material: 'phrase', ...modeId }, questionCount: 20 },
    { id: 'mode-which', kind: 'mode-id', params: { modes: ['major', 'minor', 'mixolydian', 'dorian'], material: 'phrase', ...modeId }, questionCount: 20 },
  ],
  skills: [
    { id: 'mode.major-minor', title: 'Tell major from minor', mastery: 'ear' },
    { id: 'degree.1.minor', title: 'Hear degree 1 (home) in a minor key' },
    { id: 'degree.3.minor', title: 'Hear degree ♭3 in a minor key' },
    { id: 'degree.5.minor', title: 'Hear degree 5 in a minor key' },
    { id: 'degree.2.minor', title: 'Hear degree 2 in a minor key' },
    { id: 'degree.4.minor', title: 'Hear degree 4 in a minor key' },
    { id: 'degree.6.minor', title: 'Hear degree ♭6 in a minor key' },
    { id: 'degree.7.minor', title: 'Hear degree ♭7 in a minor key' },
    { id: 'theory.key-signatures.minor', title: 'Name minor keys from a signature', mastery: 'theory' },
    { id: 'melody.pentatonic.minor', title: 'Write minor pentatonic phrases', mastery: 'ear' },
    { id: 'degree.1.mixolydian', title: 'Hear degree 1 (home) in Mixolydian' },
    { id: 'degree.5.mixolydian', title: 'Hear degree 5 in Mixolydian' },
    { id: 'degree.7.mixolydian', title: 'Hear degree ♭7 in Mixolydian' },
    { id: 'degree.1.dorian', title: 'Hear degree 1 (home) in Dorian' },
    { id: 'degree.3.dorian', title: 'Hear degree ♭3 in Dorian' },
    { id: 'degree.6.dorian', title: 'Hear degree 6 (the bright 6) in Dorian' },
    { id: 'mode.mixolydian', title: 'Tell major from Mixolydian', mastery: 'ear' },
    { id: 'mode.dorian', title: 'Tell minor from Dorian', mastery: 'ear' },
    { id: 'mode.modal', title: 'Tell the modes apart', mastery: 'ear' },
  ],
};
