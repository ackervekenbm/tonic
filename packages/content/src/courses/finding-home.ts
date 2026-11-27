import type { ContentInput } from '../schema';

export const findingHome: ContentInput = {
  courses: [
    {
      id: 'finding-home',
      title: 'Finding home',
      summary: 'Learn to hear where "home" is, and tell the home note from the notes around it.',
      lessons: ['home-1-vs-5', 'home-1-3-5'],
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
  ],
  templates: [
    { id: 'deg-1-5-major', kind: 'degree-id', params: { mode: 'major', degrees: ['1', '5'], timbres: ['piano', 'synth', 'organ', 'pluck'], register: [48, 76] }, questionCount: 20 },
    { id: 'deg-1-3-5-major', kind: 'degree-id', params: { mode: 'major', degrees: ['1', '3', '5'], timbres: ['piano', 'synth', 'organ', 'pluck'], register: [48, 76] }, questionCount: 20 },
  ],
  skills: [
    { id: 'degree.1.major', title: 'Hear degree 1 (home) in a major key' },
    { id: 'degree.3.major', title: 'Hear degree 3 in a major key' },
    { id: 'degree.5.major', title: 'Hear degree 5 in a major key' },
  ],
};
