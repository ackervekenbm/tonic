import type { ContentInput } from '../schema';

const timbres = ['piano', 'synth', 'organ', 'pluck'] as const;

export const findingHome: ContentInput = {
  courses: [
    {
      id: 'finding-home',
      title: 'Finding home',
      summary: 'Learn to hear where "home" is, then every degree of the major scale around it, the bass and the chords I, IV and V.',
      lessons: ['home-1-vs-5', 'home-1-3-5', 'home-hum', 'home-major-scale', 'home-2-and-4', 'home-6-and-7', 'home-key-signatures', 'home-bass', 'home-i-iv-v', 'rhythm-beat', 'rhythm-downbeat'],
    },
  ],
  lessons: [
    {
      id: 'home-1-vs-5',
      title: 'Home and the fifth: 1 vs 5',
      pages: [
        {
          type: 'text',
          paragraphs: [
            'Every piece of tonal music has a "home" note: the one that feels settled, like the end of a sentence. Musicians call it the tonic. In this app, home is always degree 1.',
            'The other notes of the scale are measured from home. You will learn to hear how far from home each note sits, and what it feels like.',
          ],
        },
        {
          type: 'text',
          paragraphs: [
            'Before every question, the app plays a short chord progression. It sets the key, so your ear knows where home is. Then you hear a single note and say which degree it is.',
            'The key changes from question to question, so you cannot memorise a pitch. You have to listen to how the note relates to home.',
          ],
        },
        { type: 'example', label: 'Listen to the chord progression that sets the key', play: 'cadence' },
        {
          type: 'text',
          paragraphs: [
            'Degrees are just numbers: 1, 2, 3 and so on up the scale. Degree 1 is home, whatever the key.',
            'If you learned fixed-do solfège, be careful here. In this app, do (when you see it) is the note C. It is a note name, not "home". In the key of G, home is degree 1, but it is not do.',
          ],
        },
        {
          type: 'text',
          paragraphs: [
            'Degree 1 sounds at rest. Nothing is pulling it anywhere, and it is where a tune feels finished.',
            'Degree 5 is a fifth above home. It sounds open and bright, as if it wants to move on, usually back to 1. Listen for settled against open.',
          ],
        },
        { type: 'example', label: 'Degree 1, then degree 5, in three different keys', play: { degrees: ['1', '5'], keys: 3 } },
      ],
      exercises: ['deg-1-5-major'],
      skills: ['degree.1.major', 'degree.5.major'],
    },
    {
      id: 'home-1-3-5',
      title: 'The home chord: 1, 3 and 5',
      pages: [
        {
          type: 'text',
          paragraphs: [
            'Degrees 1, 3 and 5 are the three notes of the home chord, the major triad built on home. Together they sound complete and stable.',
            'You already know 1 (at rest) and 5 (open). Now add 3.',
          ],
        },
        {
          type: 'text',
          paragraphs: [
            'Degree 3 sits between 1 and 5. It is what makes the chord sound major: warm and bright, but calmer than 5.',
            'When you hear a note, ask yourself: is it home, is it open like 5, or is it the sweet middle note?',
          ],
        },
        { type: 'example', label: 'Degrees 1, 3 and 5 in turn', play: { degrees: ['1', '3', '5'], keys: 3 } },
      ],
      exercises: ['deg-1-3-5-major'],
      skills: ['degree.1.major', 'degree.3.major', 'degree.5.major'],
    },
    {
      id: 'home-hum',
      title: 'Hum it, then reveal',
      pages: [
        {
          type: 'text',
          paragraphs: [
            'Hearing a degree is one half of the skill. The other half is finding it yourself: after the chords, can you sing degree 5 before you hear it?',
            'Singing is a core step, not an extra. When your voice has to find a note, your ear has to know where it is, and that sticks far better than only listening.',
          ],
        },
        {
          type: 'text',
          paragraphs: [
            'In this exercise the chords set the key, then nothing plays. You hum the degree you are asked for, out loud or quietly. Then tap Reveal: the note plays and lights up on a keyboard.',
            'Not in a place to hum? Tap "Use the keyboard instead" and look for the note on the keys first. Home is marked 1.',
          ],
        },
        {
          type: 'text',
          paragraphs: [
            'There is no microphone: you judge yourself, honestly. Nailed it if you were on the note, Close if you were near, Missed if you were somewhere else.',
            'An honest Missed teaches you more than a hopeful Nailed it. Your self-grades count towards the same skills as the listening exercises, at half the weight.',
          ],
        },
        { type: 'example', label: 'The chords, then degrees 1, 3 and 5: hum along', play: { degrees: ['1', '3', '5'], keys: 2 } },
      ],
      exercises: ['hum-1-3-5'],
      skills: ['degree.1.major', 'degree.3.major', 'degree.5.major'],
    },
    {
      id: 'home-major-scale',
      title: 'The major scale and keys',
      pages: [
        {
          type: 'text',
          paragraphs: [
            'The degrees 1 to 7 come from the major scale: seven notes climbing from home, and then home again an octave higher.',
            'What makes it major is the size of each step: whole, whole, half, whole, whole, whole, half. Start on C and play only white keys up to the next C, and you get exactly that pattern.',
          ],
        },
        { type: 'figure', figure: 'major-scale' },
        {
          type: 'text',
          paragraphs: [
            'Start the same pattern on any other key and you get that key\'s major scale. From G, the seventh step needs F♯ instead of F to keep the pattern. A key is just that: a home note and the major scale built on it.',
            'Because every key uses the same pattern, the degrees sound the same in every key. That is why this app changes key between questions: degree 2 always sounds like degree 2.',
          ],
        },
        { type: 'example', label: 'The major scale, in three different keys', play: { degrees: ['1', '2', '3', '4', '5', '6', '7', '1'], keys: 3 } },
        {
          type: 'text',
          paragraphs: ["Some teachers call home 'do' (movable do). In this app, do is always the note C."],
        },
      ],
      exercises: [],
      skills: [],
    },
    {
      id: 'home-2-and-4',
      title: 'Degrees 2 and 4',
      pages: [
        {
          type: 'text',
          paragraphs: [
            'Degree 2 is one step above home. It sounds unfinished, as if the tune stopped in the middle of a word. It wants to step down to 1.',
            'Degree 4 sits just below 5. It sounds heavy and leaning, and it wants to walk down through 3 and 2 to home.',
          ],
        },
        { type: 'example', label: 'Degrees 1 to 5, one after another', play: { degrees: ['1', '2', '3', '4', '5'], keys: 2 } },
        {
          type: 'text',
          paragraphs: [
            'In the exercise, the answer can be any of degrees 1 to 5. Listen to where the note wants to go: 2, 3 and 4 lean down towards home, 5 sounds open.',
            'After each answer you hear the note find its way home. Let that path tell you which degree it was.',
          ],
        },
      ],
      exercises: ['deg-1-to-5-major'],
      skills: ['degree.1.major', 'degree.2.major', 'degree.3.major', 'degree.4.major', 'degree.5.major'],
    },
    {
      id: 'home-6-and-7',
      title: 'Degrees 6 and 7',
      pages: [
        {
          type: 'text',
          paragraphs: [
            'Above 5 come the last two degrees. From there, home is closer going up, to the 1 an octave higher.',
            'Degree 6 sounds soft and a little wistful. It climbs through 7 up to home.',
            'Degree 7 is one half step below home, and it pulls the hardest of all. It leans straight up into home.',
          ],
        },
        { type: 'example', label: 'Degrees 5, 6 and 7, and up to home', play: { degrees: ['5', '6', '7', '1'], keys: 2 } },
        {
          type: 'text',
          paragraphs: [
            'Now the answer can be any of the seven degrees. 2 to 4 walk down to home, 5 to 7 climb up to it.',
            'If you are unsure, sing the note and let it move: does it fall to home, or rise to it, and how many steps does it take?',
          ],
        },
      ],
      exercises: ['deg-all-major', 'hum-all-major'],
      skills: ['degree.1.major', 'degree.2.major', 'degree.3.major', 'degree.4.major', 'degree.5.major', 'degree.6.major', 'degree.7.major'],
    },
    {
      id: 'home-key-signatures',
      title: 'Key signatures and the circle of fifths',
      pages: [
        {
          type: 'text',
          paragraphs: [
            'Each major key uses its own sharps or flats to keep the major scale pattern. That set is the key\'s signature. C major has none, G major has one sharp (F♯), F major has one flat (B♭).',
            'Music writes the signature once, at the start, so you know the key before you play a note.',
          ],
        },
        {
          type: 'text',
          paragraphs: [
            'The circle of fifths puts the twelve major keys in order. Each step clockwise goes up a fifth and adds a sharp: C, G, D, A, E, B, F♯.',
            'Each step the other way from C goes down a fifth and adds a flat: F, B♭, E♭, A♭, D♭. The number under each key is how many sharps or flats it has.',
          ],
        },
        { type: 'figure', figure: 'circle-of-fifths' },
        {
          type: 'text',
          paragraphs: ['In the exercise there is nothing to hear. You see how many sharps or flats a key has; tap the major key that has them. The circle above is your map.'],
        },
      ],
      exercises: ['key-sig-all'],
      skills: ['theory.key-signatures'],
    },
    {
      id: 'home-bass',
      title: 'Listen to the bass',
      pages: [
        {
          type: 'text',
          paragraphs: [
            'The bass is the lowest note you hear. In a band it is the bass guitar; on a piano, the left hand. It is the floor the music stands on.',
            'The bass tells your ear which chord is playing and where home is, so learning to hear it pays off everywhere.',
          ],
        },
        { type: 'example', label: 'The chords that set the key: listen only to the lowest notes', play: 'cadence' },
        {
          type: 'text',
          paragraphs: [
            'Those lowest notes were degrees 1, 4, 5 and 1. In the exercise, one low note plays after the chords: is it 1, 4 or 5?',
            'Low notes are harder to place. Hum along, and listen for the same feelings as before: 1 at rest, 4 heavy and leaning, 5 open.',
            'In the exercise the low note may sound an octave lower than in the example below; it is still the same degree.',
          ],
        },
        { type: 'example', label: 'Degrees 1, 4 and 5 in the bass', play: { degrees: ['1', '4', '5'], keys: 2, voice: 'bass' } },
      ],
      exercises: ['bass-1-4-5'],
      skills: ['bass.1.major', 'bass.4.major', 'bass.5.major'],
    },
    {
      id: 'home-i-iv-v',
      title: 'Three chords: I, IV and V',
      pages: [
        {
          type: 'text',
          paragraphs: [
            'A chord can be built on any degree. Built on 1 it is the home chord, called I. Built on 4 it is IV, and built on 5 it is V. The Roman numeral names the degree the chord stands on.',
            'These three chords carry a huge number of songs, and they are the chords you hear before every question: I, IV, V and back to I.',
          ],
        },
        { type: 'example', label: 'I, IV, V and I again: the chords that set the key', play: 'cadence' },
        {
          type: 'text',
          paragraphs: [
            'I sounds settled, like home. IV lifts away from home and sounds open and warm. V sounds tense: it wants to go back to I.',
            'Now hear each chord on its own, after the key is set.',
          ],
        },
        { type: 'example', label: 'I, then IV, then V, in two keys', play: { chords: ['I', 'IV', 'V'], keys: 2 } },
        {
          type: 'text',
          paragraphs: [
            'In the exercise, one of the three chords plays again after the key is set. Listen to its bass, the degree it is built on, and to how much it wants to move.',
          ],
        },
      ],
      exercises: ['chord-i-iv-v'],
      skills: ['chord.i.major', 'chord.iv.major', 'chord.v.major'],
    },
    {
      id: 'rhythm-beat',
      title: 'Feel the beat',
      pages: [
        {
          type: 'text',
          paragraphs: [
            'Music has a pulse: the beat, the steady count you nod your head or tap your foot to. Most songs count it in fours: 1, 2, 3, 4, 1, 2, 3, 4.',
            'Each group of four beats is a bar. In these grooves a light click marks every beat and a deep kick lands on 1 and 3, under a short tune.',
          ],
        },
        { type: 'example', label: 'A groove: four clicks count you in, then the kick, the clicks and a tune', play: { groove: { bpm: 90, bars: 5 } } },
        {
          type: 'text',
          paragraphs: [
            'Before you tap, the app needs to know how your device keeps time. Phones and Bluetooth headphones play sound a little late, so tap along to a click once; this device remembers the result.',
          ],
        },
        { type: 'tap-calibration' },
        {
          type: 'text',
          paragraphs: [
            'In the exercise, tap Start. Four clicks count you in: 1, 2, 3, 4. Then the groove plays: tap the big area, or press Space, on every beat until it stops.',
            'Stay with the clicks, not the tune. A little early or late is fine; most of the beats, close to the click, is the goal.',
          ],
        },
      ],
      exercises: ['tap-beat-70-110'],
      skills: ['rhythm.beat'],
    },
    {
      id: 'rhythm-downbeat',
      title: 'Find beat 1',
      pages: [
        {
          type: 'text',
          paragraphs: [
            'Not every beat weighs the same. Beat 1, the first of each bar, is the strongest: the bar starts there, and the kick and the tune often land on it.',
            'Count along under your breath, 1, 2, 3, 4, and feel where 1 comes round again.',
          ],
        },
        { type: 'example', label: 'Count along: 1, 2, 3, 4. The count starts over on each beat 1', play: { groove: { bpm: 90, bars: 5 } } },
        {
          type: 'text',
          paragraphs: [
            'In the exercise, tap only on beat 1 of each bar: once every four beats. The four clicks of the count-in tell you where 1 is.',
          ],
        },
      ],
      exercises: ['tap-downbeat'],
      skills: ['rhythm.downbeat'],
    },
  ],
  templates: [
    { id: 'deg-1-5-major', kind: 'degree-id', params: { mode: 'major', degrees: ['1', '5'], timbres: ['piano', 'synth', 'organ', 'pluck'], register: [48, 76] }, questionCount: 20 },
    { id: 'deg-1-3-5-major', kind: 'degree-id', params: { mode: 'major', degrees: ['1', '3', '5'], timbres: ['piano', 'synth', 'organ', 'pluck'], register: [48, 76] }, questionCount: 20 },
    { id: 'deg-1-to-5-major', kind: 'degree-id', params: { mode: 'major', degrees: ['1', '2', '3', '4', '5'], timbres: [...timbres], register: [48, 76] }, questionCount: 20 },
    { id: 'deg-all-major', kind: 'degree-id', params: { mode: 'major', degrees: ['1', '2', '3', '4', '5', '6', '7'], timbres: [...timbres], register: [48, 76] }, questionCount: 20 },
    { id: 'hum-1-3-5', kind: 'hum', params: { degrees: ['1', '3', '5'], timbres: [...timbres], register: [48, 76] }, questionCount: 10 },
    { id: 'hum-all-major', kind: 'hum', params: { degrees: ['1', '2', '3', '4', '5', '6', '7'], timbres: [...timbres], register: [48, 76] }, questionCount: 10 },
    { id: 'key-sig-all', kind: 'key-signature', params: { keys: 'all' }, questionCount: 20 },
    { id: 'bass-1-4-5', kind: 'degree-id', params: { mode: 'major', degrees: ['1', '4', '5'], timbres: [...timbres], register: [48, 72], voice: 'bass' }, questionCount: 20 },
    { id: 'chord-i-iv-v', kind: 'chord-id', params: { chords: ['I', 'IV', 'V'], timbres: [...timbres], register: [48, 76] }, questionCount: 20 },
    { id: 'tap-beat-70-110', kind: 'tap-beat', params: { target: 'beat', bpm: [70, 110], bars: 5, timbres: [...timbres], register: [48, 76] }, questionCount: 10 },
    { id: 'tap-downbeat', kind: 'tap-beat', params: { target: 'downbeat', bpm: [80, 110], bars: 5, timbres: [...timbres], register: [48, 76] }, questionCount: 10 },
  ],
  skills: [
    { id: 'degree.1.major', title: 'Hear degree 1 (home) in a major key' },
    { id: 'degree.3.major', title: 'Hear degree 3 in a major key' },
    { id: 'degree.5.major', title: 'Hear degree 5 in a major key' },
    { id: 'degree.2.major', title: 'Hear degree 2 in a major key' },
    { id: 'degree.4.major', title: 'Hear degree 4 in a major key' },
    { id: 'degree.6.major', title: 'Hear degree 6 in a major key' },
    { id: 'degree.7.major', title: 'Hear degree 7 in a major key' },
    { id: 'theory.key-signatures', title: 'Name a major key from its sharps or flats', mastery: 'theory' },
    { id: 'bass.1.major', title: 'Hear degree 1 in the bass' },
    { id: 'bass.4.major', title: 'Hear degree 4 in the bass' },
    { id: 'bass.5.major', title: 'Hear degree 5 in the bass' },
    { id: 'chord.i.major', title: 'Hear the I chord' },
    { id: 'chord.iv.major', title: 'Hear the IV chord' },
    { id: 'chord.v.major', title: 'Hear the V chord' },
    { id: 'rhythm.beat', title: 'Tap along with the beat' },
    { id: 'rhythm.downbeat', title: 'Find beat 1 of each bar' },
  ],
};
