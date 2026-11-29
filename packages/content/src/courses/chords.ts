// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import type { Roman } from '@tonic/engine';
import type { ContentInput } from '../schema';

const timbres = ['piano', 'synth', 'organ', 'pluck'] as const;
const chord = { register: [48, 76] as [number, number], timbres: [...timbres] };
const band = { bpm: [80, 110] as [number, number], style: 'pop' as const, timbres: [...timbres] };
// Each loop as the exercise plays it: a pop band, a bar a chord, in two keys.
const loop = (progression: Roman[]) => ({ arrangement: { progression, bpm: 90, bars: 4, style: 'pop' as const, keys: 2 } });

export const chords: ContentInput = {
  courses: [
    {
      id: 'chords',
      title: 'Chords & progressions',
      summary: 'Hear major, minor, diminished and augmented chords, the chords of a major key, the four-chord loops of pop songs, how phrases end, and chords borrowed from minor.',
      lessons: ['chords-quality', 'chords-diatonic', 'chords-loops', 'chords-cadences', 'chords-borrowed', 'chords-rhythm', 'chords-song-lab'],
    },
  ],
  lessons: [
    {
      id: 'chords-quality',
      title: 'Major, minor, diminished, augmented',
      pages: [
        {
          type: 'text',
          paragraphs: [
            'A chord is three or more notes sounding together. The basic chord, a triad, has three: a root, a third above it and a fifth above it, like 1, 3 and 5 of the home chord.',
            'What changes a triad\'s sound is how far apart its notes are, counted in half steps. There are four kinds, called qualities: major, minor, diminished and augmented.',
          ],
        },
        {
          type: 'text',
          paragraphs: [
            'Major: 4 half steps from the root up to the third, then 3 more to the fifth. It sounds bright and settled, like the home chord of a major key. C major is C, E and G.',
          ],
        },
        { type: 'example', label: 'C major: C, E, G (4 + 3 half steps)', play: { triad: { root: 60, quality: 'major' } } },
        {
          type: 'text',
          paragraphs: [
            'Minor: 3 half steps to the third, then 4 to the fifth. Same root, same fifth; only the third is a half step lower, as in a minor key\'s home chord. It sounds darker. C minor is C, E♭ and G.',
          ],
        },
        { type: 'example', label: 'C minor: C, E♭, G (3 + 4 half steps)', play: { triad: { root: 60, quality: 'minor' } } },
        { type: 'example', label: 'A major: A, C♯, E', play: { triad: { root: 57, quality: 'major' } } },
        { type: 'example', label: 'A minor: A, C, E', play: { triad: { root: 57, quality: 'minor' } } },
        {
          type: 'text',
          paragraphs: [
            'Diminished: 3 half steps, then 3 again. Both steps are small, so the fifth is a half step lower too. It sounds tight and tense, as if it has to move on. C diminished is C, E♭ and G♭.',
            'Augmented: 4 half steps, then 4 again. Both steps are big, so the fifth is a half step higher. It sounds wide, eerie and unfinished. C augmented is C, E and G♯.',
          ],
        },
        { type: 'example', label: 'C diminished: C, E♭, G♭ (3 + 3 half steps)', play: { triad: { root: 60, quality: 'diminished' } } },
        { type: 'example', label: 'C augmented: C, E, G♯ (4 + 4 half steps)', play: { triad: { root: 60, quality: 'augmented' } } },
        {
          type: 'text',
          paragraphs: [
            'There are two exercises. No chords set a key first: one triad plays on a random root, its notes one by one, then all together. In the first it is major or minor: bright or dark?',
            'In the second it can be any of the four. First ask if it sounds settled. Major and minor do; diminished sounds tight and dark, augmented wide and strange. After each answer you hear the chord you picked, and if that was wrong, the right one.',
          ],
        },
      ],
      exercises: ['triad-major-minor', 'triad-all'],
      skills: ['triad.major', 'triad.minor', 'triad.diminished', 'triad.augmented'],
    },
    {
      id: 'chords-diatonic',
      title: 'The chords of a major key',
      pages: [
        {
          type: 'text',
          paragraphs: [
            'Build a triad on every degree of the major scale, using only the scale\'s notes, and you get seven chords. Their qualities follow the same pattern in every major key: I, IV and V are major, ii, iii and vi are minor, and vii° is diminished.',
            'The numeral names the degree a chord stands on. A capital numeral means major, a small one minor, and the small circle diminished. Tap a chord to hear it.',
          ],
        },
        { type: 'figure', figure: 'diatonic-chords' },
        {
          type: 'text',
          paragraphs: [
            'You know I, IV and V. vi is the minor chord on degree 6. It shares two notes with I, so it sounds like home\'s darker side: it is the home chord of the relative minor.',
          ],
        },
        { type: 'example', label: 'I, then vi, in two keys', play: { chords: ['I', 'vi'], keys: 2 } },
        { type: 'example', label: 'I, IV, V and vi, in two keys', play: { chords: ['I', 'IV', 'V', 'vi'], keys: 2 } },
        {
          type: 'text',
          paragraphs: [
            'ii is the minor chord on degree 2. It often leads to V, and V home: ii, V, I. ii and vi are both minor, so listen to the lowest note: ii\'s sits low, just a step above the lowest note of I; vi\'s is much higher, just under home.',
          ],
        },
        { type: 'example', label: 'ii, V and I, in two keys', play: { chords: ['ii', 'V', 'I'], keys: 2 } },
        { type: 'example', label: 'ii, then vi, in two keys', play: { chords: ['ii', 'vi'], keys: 2 } },
        {
          type: 'text',
          paragraphs: [
            'iii and vii° are rarer in songs, and none of the loops in this course use them, so the exercises leave them out. Here they are once: iii is minor, close to both I and V; vii° is tense and leans home.',
          ],
        },
        { type: 'example', label: 'iii, then vii°', play: { chords: ['iii', 'vii°'] } },
        {
          type: 'text',
          paragraphs: [
            'There are two exercises. In both, chords set the key, then one chord plays. In the first it is I, IV, V or vi: vi is the only minor one. In the second ii joins them, so two are minor. After each answer you hear the chord you picked, and if that was wrong, the right one.',
          ],
        },
      ],
      exercises: ['chord-i-iv-v-vi', 'chord-diatonic'],
      skills: ['chord.i.major', 'chord.ii.major', 'chord.iv.major', 'chord.v.major', 'chord.vi.major'],
    },
    {
      id: 'chords-loops',
      title: 'Four-chord loops',
      pages: [
        {
          type: 'text',
          paragraphs: [
            'Many songs repeat the same four chords from start to end: a loop. A few loops carry a huge number of pop songs. In these, each chord lasts one bar, and the bass plays its root.',
            'Here are five, played by a band in two keys. Watch the numerals light up as each chord sounds.',
          ],
        },
        { type: 'text', paragraphs: ['Axis: I, V, vi, IV. Home, then V moves to the minor vi, and IV leads back round.'] },
        { type: 'example', label: 'Axis: I–V–vi–IV', play: loop(['I', 'V', 'vi', 'IV']) },
        { type: 'text', paragraphs: ['Axis from vi: the same four chords, starting on vi. Starting on the minor chord makes the loop sound darker.'] },
        { type: 'example', label: 'Axis from vi: vi–IV–I–V', play: loop(['vi', 'IV', 'I', 'V']) },
        { type: 'text', paragraphs: ['Doo-wop: I, vi, IV, V, the sound of 1950s ballads. Home goes to vi first, then IV and V.'] },
        { type: 'example', label: 'Doo-wop: I–vi–IV–V', play: loop(['I', 'vi', 'IV', 'V']) },
        { type: 'text', paragraphs: ['Fifties with ii: I, vi, ii, V. Like doo-wop, but the third chord is the minor ii instead of IV.'] },
        { type: 'example', label: 'Fifties with ii: I–vi–ii–V', play: loop(['I', 'vi', 'ii', 'V']) },
        { type: 'text', paragraphs: ['Three-chord: I, IV, V, IV. Only major chords, the sound of rock and roll and folk.'] },
        { type: 'example', label: 'Three-chord: I–IV–V–IV', play: loop(['I', 'IV', 'V', 'IV']) },
        {
          type: 'text',
          paragraphs: [
            'In the exercise no chords set the key first: the loop sets it itself. A band plays a loop twice; which one was it? The buttons show each loop\'s numerals.',
            'The first exercise has the three that differ most: Axis, Doo-wop and Three-chord. Listen to bar 2: V in Axis, the minor vi in Doo-wop, IV in Three-chord. The second has all five. Start with the first chord: is it major or minor? Then follow the bass.',
          ],
        },
      ],
      exercises: ['prog-loops-3', 'prog-loops-all'],
      skills: ['progression.axis', 'progression.axis-vi', 'progression.doo-wop', 'progression.fifties-ii', 'progression.three-chord'],
    },
    {
      id: 'chords-cadences',
      title: 'Cadences: how phrases end',
      pages: [
        {
          type: 'text',
          paragraphs: [
            'A phrase of music ends with a cadence, like a sentence ends with a full stop, a comma or a question mark. The cadence is the last two chords. There are four to know.',
            'Each example plays I and IV first, then the ending, as the exercise does.',
          ],
        },
        { type: 'text', paragraphs: ['Authentic: V goes home to I. The strongest ending, a full stop.'] },
        { type: 'example', label: 'Authentic: I–IV, then V–I', play: { arrangement: { progression: ['I', 'IV', 'V', 'I'], bpm: 90, bars: 4, style: 'pop', keys: 2 } } },
        { type: 'text', paragraphs: ['Plagal: IV goes straight home to I. A softer ending, the "amen" at the end of a hymn.'] },
        { type: 'example', label: 'Plagal: I–IV, then IV–I', play: { arrangement: { progression: ['I', 'IV', 'IV', 'I'], bpm: 90, bars: 4, style: 'pop', keys: 2 } } },
        { type: 'text', paragraphs: ['Half: the phrase stops on V, here after ii. It sounds like a comma or a question: still waiting to go home.'] },
        { type: 'example', label: 'Half: I–IV, then ii–V', play: { arrangement: { progression: ['I', 'IV', 'ii', 'V'], bpm: 90, bars: 4, style: 'pop', keys: 2 } } },
        { type: 'text', paragraphs: ['Deceptive: V sets up home, then goes to the minor vi instead. A surprise: it sounds like home\'s darker side, not the end.'] },
        { type: 'example', label: 'Deceptive: I–IV, then V–vi', play: { arrangement: { progression: ['I', 'IV', 'V', 'vi'], bpm: 90, bars: 4, style: 'pop', keys: 2 } } },
        {
          type: 'text',
          paragraphs: [
            'In the exercise a band plays I and IV, then one of the four endings, once. Which ending was it? Listen to the last chord first: home, V or vi. If it is home, was the chord before it V or IV?',
          ],
        },
      ],
      exercises: ['prog-cadences'],
      skills: ['cadence.authentic', 'cadence.plagal', 'cadence.half', 'cadence.deceptive'],
    },
    {
      id: 'chords-borrowed',
      title: 'Borrowed chords: ♭VII, iv and ♭VI',
      pages: [
        {
          type: 'text',
          paragraphs: [
            'Major songs often borrow a chord from the parallel minor key, the one with the same home. In Minor & modes you met these chords already. Three are common: ♭VII, iv and ♭VI.',
          ],
        },
        {
          type: 'text',
          paragraphs: [
            '♭VII is the major chord on ♭7, a whole step below home. You heard it in Mixolydian\'s chords, I, ♭VII and I. In a major song it sounds bold, like rock.',
          ],
        },
        { type: 'example', label: 'I, then ♭VII, in two keys', play: { chords: ['I', 'bVII'], keys: 2 } },
        { type: 'example', label: 'Mixolydian vamp: I–♭VII–IV–I', play: { arrangement: { progression: ['I', 'bVII', 'IV', 'I'], bpm: 90, bars: 4, style: 'pop', keys: 2 } } },
        {
          type: 'text',
          paragraphs: [
            'iv is IV with its third a half step lower, so it is minor: the iv of a minor key, which you hear before every minor question. Same bass as IV, a darker, wistful colour. It often comes right after IV.',
          ],
        },
        { type: 'example', label: 'IV, then iv, in two keys', play: { chords: ['IV', 'iv'], keys: 2 } },
        { type: 'example', label: 'Minor iv: I–IV–iv–I', play: { arrangement: { progression: ['I', 'IV', 'iv', 'I'], bpm: 90, bars: 4, style: 'pop', keys: 2 } } },
        {
          type: 'text',
          paragraphs: [
            '♭VI is the major chord on ♭6. With ♭VII after it, it climbs back up to home: ♭VI, ♭VII, I, the Aeolian chords from Minor & modes, here in a major song.',
          ],
        },
        { type: 'example', label: '♭VI, ♭VII and I, in two keys', play: { chords: ['bVI', 'bVII', 'I'], keys: 2 } },
        { type: 'example', label: 'Aeolian climb: I–♭VI–♭VII–I', play: { arrangement: { progression: ['I', 'bVI', 'bVII', 'I'], bpm: 90, bars: 4, style: 'pop', keys: 2 } } },
        { type: 'example', label: 'The first exercise\'s five chords: I, IV, V, ♭VII and iv', play: { chords: ['I', 'IV', 'V', 'bVII', 'iv'] } },
        {
          type: 'text',
          paragraphs: [
            'There are two exercises. In the first, chords set the key, then one chord plays: I, IV, V, ♭VII or iv. IV and iv share their bass, so listen to the third: bright or dark. ♭VII\'s bass is a whole step below home.',
            'In the second a band plays four chords, once: the Mixolydian vamp, Minor iv or the Aeolian climb. Listen for the borrowed chord: ♭VII right after home, IV turning minor, or ♭VI climbing.',
          ],
        },
      ],
      exercises: ['chord-borrowed', 'prog-borrowed'],
      skills: ['chord.i.major', 'chord.iv.major', 'chord.v.major', 'chord.bvii.major', 'chord.iv-minor.major', 'progression.mixo-vamp', 'progression.minor-iv', 'progression.aeolian-climb'],
    },
    {
      id: 'chords-rhythm',
      title: 'Beat 1 with a band',
      pages: [
        {
          type: 'text',
          paragraphs: [
            'Back to beat 1, now with a full band: drums, bass and chords playing I, V, vi and IV, one chord a bar. Bar 1 still counts you in with four clicks: 1, 2, 3, 4. Then the band starts, on beat 1.',
            'The kick drum plays on 1 and 3, the snare, the sharp crack, on 2 and 4; only beat 1 brings a new chord and a new bass note. The snare is loud, but it is not beat 1: don\'t tap it.',
          ],
        },
        { type: 'example', label: 'Count along: four clicks, then the band. A new chord on each beat 1', play: { groove: { bpm: 90, bars: 5, arrangement: true } } },
        {
          type: 'text',
          paragraphs: [
            'In the exercise, eight bars follow the count-in. Tap only on beat 1 of each bar, once every four beats: listen for the chord change and the bass.',
          ],
        },
      ],
      exercises: ['tap-downbeat-band'],
      skills: ['rhythm.downbeat-band'],
    },
    {
      id: 'chords-song-lab',
      title: 'Which loop is your chorus?',
      pages: [
        {
          type: 'text',
          paragraphs: [
            'Many choruses are one of the loops you know. Find home first, then follow the bass: does the loop start on home or on vi, and where does it go next?',
          ],
        },
        { type: 'song-lab', task: 'which-loop' },
      ],
      exercises: [],
      skills: [],
    },
  ],
  templates: [
    { id: 'triad-major-minor', kind: 'triad-quality', params: { qualities: ['major', 'minor'], ...chord }, questionCount: 20 },
    { id: 'triad-all', kind: 'triad-quality', params: { qualities: ['major', 'minor', 'diminished', 'augmented'], ...chord }, questionCount: 20 },
    { id: 'chord-i-iv-v-vi', kind: 'chord-id', params: { chords: ['I', 'IV', 'V', 'vi'], ...chord }, questionCount: 20 },
    { id: 'chord-diatonic', kind: 'chord-id', params: { chords: ['I', 'ii', 'IV', 'V', 'vi'], ...chord }, questionCount: 20 },
    { id: 'prog-loops-3', kind: 'progression-id', params: { set: 'loops', choices: ['axis', 'doo-wop', 'three-chord'], ...band }, questionCount: 10 },
    { id: 'prog-loops-all', kind: 'progression-id', params: { set: 'loops', choices: ['axis', 'axis-vi', 'doo-wop', 'fifties-ii', 'three-chord'], ...band }, questionCount: 10 },
    { id: 'prog-cadences', kind: 'progression-id', params: { set: 'cadences', choices: ['authentic', 'plagal', 'half', 'deceptive'], ...band }, questionCount: 10 },
    { id: 'chord-borrowed', kind: 'chord-id', params: { chords: ['I', 'IV', 'V', 'bVII', 'iv'], ...chord }, questionCount: 20 },
    { id: 'prog-borrowed', kind: 'progression-id', params: { set: 'borrowed', choices: ['mixo-vamp', 'minor-iv', 'aeolian-climb'], ...band }, questionCount: 10 },
    { id: 'tap-downbeat-band', kind: 'tap-beat', params: { target: 'downbeat', bpm: [80, 110], bars: 9, groove: 'arrangement', ...chord }, questionCount: 10 },
  ],
  skills: [
    { id: 'rhythm.downbeat-band', title: 'Tap beat 1 with a band' },
    { id: 'triad.major', title: 'Hear major chords' },
    { id: 'triad.minor', title: 'Hear minor chords' },
    { id: 'triad.diminished', title: 'Hear diminished chords' },
    { id: 'triad.augmented', title: 'Hear augmented chords' },
    { id: 'chord.ii.major', title: 'Hear the ii chord' },
    { id: 'chord.vi.major', title: 'Hear the vi chord' },
    { id: 'progression.axis', title: 'Hear the I–V–vi–IV loop' },
    { id: 'progression.axis-vi', title: 'Hear the vi–IV–I–V loop' },
    { id: 'progression.doo-wop', title: 'Hear the I–vi–IV–V loop' },
    { id: 'progression.fifties-ii', title: 'Hear the I–vi–ii–V loop' },
    { id: 'progression.three-chord', title: 'Hear the I–IV–V–IV loop' },
    { id: 'cadence.authentic', title: 'Hear an authentic cadence (V–I)' },
    { id: 'cadence.plagal', title: 'Hear a plagal cadence (IV–I)' },
    { id: 'cadence.half', title: 'Hear a half cadence (ending on V)' },
    { id: 'cadence.deceptive', title: 'Hear a deceptive cadence (V–vi)' },
    { id: 'chord.bvii.major', title: 'Hear the borrowed ♭VII chord' },
    { id: 'chord.iv-minor.major', title: 'Hear the borrowed minor iv chord' },
    { id: 'progression.mixo-vamp', title: 'Hear the I–♭VII–IV–I vamp' },
    { id: 'progression.minor-iv', title: 'Hear IV turn minor (I–IV–iv–I)' },
    { id: 'progression.aeolian-climb', title: 'Hear the ♭VI–♭VII climb home' },
  ],
};
