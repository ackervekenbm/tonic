import type { ContentInput } from '../schema';

const timbres = ['piano', 'synth', 'organ', 'pluck'] as const;
const all = ['1', '2', '3', '4', '5', '6', '7'] as const;
const minor = { mode: 'minor' as const, timbres: [...timbres], register: [48, 76] as [number, number] };
const modeId = { register: [48, 76] as [number, number], timbres: [...timbres] };

export const minorModes: ContentInput = {
  courses: [
    {
      id: 'minor-modes',
      title: 'Minor & modes',
      summary: 'Hear minor keys and their degrees, tell major from minor, and find the relative and parallel keys.',
      lessons: ['minor-what', 'minor-1-b3-5', 'minor-all', 'minor-relative-parallel', 'minor-major-or-minor', 'minor-pentatonic-blues', 'minor-song-lab'],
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
      id: 'minor-relative-parallel',
      title: 'Relative and parallel keys',
      pages: [
        {
          type: 'text',
          paragraphs: [
            'Play the white keys from C and you get C major. Play the same white keys from A and you get A minor. Same notes, different home: A minor is the relative minor of C major, and C major is the relative major of A minor.',
            'Every major key has a relative minor, on its degree 6. They share their notes, so they share their key signature too.',
          ],
        },
        { type: 'example', label: 'C major: the white keys from C', play: { degrees: [...all, '1'], tonic: 0 } },
        { type: 'example', label: 'A minor: the same white keys, from A', play: { degrees: [...all, '1'], tonic: 9, mode: 'minor' } },
        {
          type: 'text',
          paragraphs: [
            'The chords before A minor borrow G♯, as in the last lesson; the scale itself is only white keys.',
            'Parallel keys are the other pair: same home, different notes. A major and A minor both have A as home, but A minor lowers 3, 6 and 7.',
            'So relative keys share their notes and their signature, with different homes. Parallel keys share their home, with different notes.',
          ],
        },
        { type: 'example', label: 'A major: 1, 3, 5', play: { degrees: ['1', '3', '5'], tonic: 9 } },
        { type: 'example', label: 'A minor, its parallel minor: 1, ♭3, 5', play: { degrees: ['1', '3', '5'], tonic: 9, mode: 'minor' } },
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
            'Like the major pentatonic, it has no half steps, so its notes never rub against each other.',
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
        {
          type: 'text',
          paragraphs: [
            'Blues singers and guitarists borrow ♭3 for major songs too. Over a major chord they bend ♭3 up into 3. The rub between the two is the blues sound.',
            'First a plain line in C major. Then its end again, with the blues ♭3: E♭ bending up into E, then D and C.',
          ],
        },
        { type: 'example', label: 'C major: 5, 3, 2, 1', play: { phrase: ['5', '3', '2', '1'], tonic: 0 } },
        { type: 'example', label: 'Over a C major chord, the blues ♭3: E♭ into E, then D and C', play: { notes: [51, 52, 50, 48], chord: [48, 52, 55] } },
      ],
      exercises: ['dict-5-penta-minor'],
      skills: ['melody.pentatonic.minor'],
    },
    {
      id: 'minor-song-lab',
      title: 'Major or minor in your music',
      pages: [
        {
          type: 'text',
          paragraphs: [
            'Most songs are in a major or a minor key. Find home first, then listen for its third: a bright 3 or a darker ♭3.',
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
  ],
};
