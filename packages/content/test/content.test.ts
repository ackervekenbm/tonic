// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { describe, expect, it } from 'vitest';
import { KIND_REGISTRY, MODULATION_MOVES, PROGRESSIONS } from '@tonic/engine';
import { contentVersion, loadContent } from '../src';

const SLUG = /^[a-z0-9]+(?:[-.][a-z0-9]+)*$/;

describe('content', () => {
  const c = loadContent();

  it('loads the courses in order, lessons in course order', () => {
    expect(c.courses.map((x) => x.id)).toEqual(['notes-keyboard', 'finding-home', 'melody', 'minor-modes', 'chords', 'real-songs']);
    expect(c.lessons.map((l) => l.id)).toEqual(c.courses.flatMap((x) => x.lessons));
  });

  it('every skill can meet its mastery rule: an ear skill is offered on 2 instruments or more, a piano one on piano only', () => {
    for (const skill of c.skills) {
      if (skill.mastery === 'theory') continue;
      const offered = new Set(
        c.templates
          .filter((t) => (KIND_REGISTRY[t.kind].skills(t.params as never) as string[]).includes(skill.id))
          .flatMap((t) => ('timbres' in t.params ? (t.params.timbres as string[]) : [])),
      );
      if (skill.mastery === 'piano') expect([...offered], skill.id).toEqual(['piano']);
      else expect(offered.size, skill.id).toBeGreaterThanOrEqual(2);
    }
  });

  it('Finding home has its 10 lessons in order, and the movable-do note', () => {
    expect(c.courses.find((x) => x.id === 'finding-home')!.lessons).toEqual([
      'home-1-vs-5', 'home-1-3-5', 'home-hum', 'home-major-scale', 'home-2-and-4', 'home-6-and-7', 'home-key-signatures', 'home-bass', 'home-i-iv-v',
      'rhythm-beat',
    ]);
    const scale = c.lessons.find((l) => l.id === 'home-major-scale')!;
    expect(scale.pages.flatMap((p) => (p.type === 'text' ? p.paragraphs : []))).toContain("Some teachers call home 'do' (movable do). In this app, do is always the note C.");
  });

  it('hum: its own lesson after 1, 3 and 5, and a second exercise for all seven degrees', () => {
    const hum = c.lessons.find((l) => l.id === 'home-hum')!;
    expect(hum.exercises).toEqual(['hum-1-3-5']);
    const text = hum.pages.flatMap((p) => (p.type === 'text' ? p.paragraphs : [])).join(' ');
    expect(text).toContain('you judge yourself, honestly');
    expect(text).toContain('Use the keyboard instead');
    expect(c.lessons.find((l) => l.id === 'home-6-and-7')!.exercises).toEqual(['deg-all-major', 'hum-all-major']);
    for (const id of ['hum-1-3-5', 'hum-all-major']) expect(c.templates.find((t) => t.id === id)).toMatchObject({ kind: 'hum', questionCount: 10 });
  });

  it('pitch anchors: Melody\'s last lesson (it blocks no other), an anchor picker, then anchor hum and tonic names', () => {
    expect(c.courses.find((x) => x.id === 'melody')!.lessons.at(-1)).toBe('mel-anchors');
    const l = c.lessons.find((x) => x.id === 'mel-anchors')!;
    expect(l.pages.some((p) => p.type === 'anchor-picker')).toBe(true);
    expect(l.exercises).toEqual(['anchor-hum', 'tonic-name-all']);
    expect(l.skills).toEqual(['anchor.recall', 'anchor.tonic-name']);
    expect(c.templates.find((t) => t.id === 'anchor-hum')).toMatchObject({ kind: 'hum', params: { anchor: true }, questionCount: 10 });
    expect(c.templates.find((t) => t.id === 'tonic-name-all')).toMatchObject({ kind: 'tonic-name', questionCount: 10 });
    expect(c.skills.find((s) => s.id === 'anchor.recall')!.mastery).toBe('theory');
  });

  it('"Try it on your music" pages end two Finding home lessons, two Melody ones, the song lessons of Minor & modes and Chords, and three Real songs lessons', () => {
    const tasks = c.lessons.flatMap((l) => l.pages.flatMap((p) => (p.type === 'song-lab' ? [[l.id, p.task, l.pages.at(-1) === p]] : [])));
    expect(tasks).toEqual([
      ['home-1-vs-5', 'find-home', true], ['home-major-scale', 'find-home', true], ['mel-first-phrases', 'find-notes', true], ['mel-longer', 'find-notes', true],
      ['minor-song-lab', 'major-or-minor', true], ['chords-song-lab', 'which-loop', true],
      ['real-workflow', 'full-workflow', true], ['real-transcribe', 'find-notes', true], ['real-analyser', 'check-analyser', true],
    ]);
  });

  it('rhythm: the beat ends Finding home (with calibration); beat 1 and phrase endings come late in Melody, 8 scored bars each', () => {
    const lessons = Object.fromEntries(c.lessons.map((l) => [l.id, l]));
    expect(lessons['rhythm-beat']).toMatchObject({ title: 'Feel the beat', exercises: ['tap-beat-70-110'], skills: ['rhythm.beat'] });
    expect(lessons['rhythm-beat']!.pages.some((p) => p.type === 'tap-calibration')).toBe(true);
    expect(lessons['rhythm-downbeat']).toMatchObject({ title: 'Find beat 1', exercises: ['tap-downbeat'], skills: ['rhythm.downbeat'] });
    expect(lessons['rhythm-phrase-ends']).toMatchObject({ title: 'Where phrases end', exercises: ['tap-phrase-end'], skills: ['rhythm.phrase-end'] });
    const tap = c.templates.filter((t) => t.kind === 'tap-beat');
    expect(tap.map((t) => [t.id, t.params.target, t.questionCount])).toEqual([
      ['tap-beat-70-110', 'beat', 10], ['tap-downbeat', 'downbeat', 10], ['tap-phrase-end', 'phrase-end', 10], ['tap-downbeat-band', 'downbeat', 10],
    ]);
    expect(tap[0]!.params.bpm).toEqual([70, 110]);
    expect(tap.map((t) => t.params.bars)).toEqual([5, 9, 9, 9]);
    const phrase = lessons['rhythm-phrase-ends']!.pages.flatMap((p) => (p.type === 'text' ? p.paragraphs : [])).join(' ');
    expect(phrase).toContain('always on home or on 5');
    for (const id of ['rhythm.beat', 'rhythm.downbeat', 'rhythm.phrase-end']) expect(c.skills.find((s) => s.id === id)!.mastery).toBe('ear');
  });

  it('Melody: its lessons in order, every dictation template generating 300 phrases inside its skill\'s band', () => {
    expect(c.courses.find((x) => x.id === 'melody')!.lessons).toEqual(['mel-first-phrases', 'mel-intervals', 'mel-pentatonic', 'mel-longer', 'mel-9-12', 'mel-long', 'rhythm-downbeat', 'rhythm-phrase-ends', 'mel-anchors']);
    const band = { 'melody.short': [4, 5], 'melody.medium': [5, 8], 'melody.long': [9, 16], 'melody.pentatonic': [3, 16], 'melody.pentatonic.minor': [3, 16] };
    const dict = c.templates.filter((t) => t.kind === 'dictation');
    expect(dict.map((t) => t.id)).toEqual(['dict-3-135', 'dict-4-all', 'dict-5-penta', 'dict-6-8', 'dict-9-12', 'dict-12-16', 'dict-5-penta-minor']);
    for (const t of dict) {
      expect(t.questionCount).toBe(10);
      const [lo, hi] = band[t.params.skill];
      const heard = new Set<string>();
      let flat = 0;
      for (let seed = 0; seed < 300; seed++) {
        const q = KIND_REGISTRY.dictation.generate(t.id, t.params as never, seed) as unknown as { notes: string[]; skillIds: string[] };
        expect(q.notes.length).toBeGreaterThanOrEqual(Math.max(lo!, t.params.length[0]));
        expect(q.notes.length).toBeLessThanOrEqual(Math.min(hi!, t.params.length[1]));
        expect(q.notes.every((d) => t.params.degrees.includes(d as never))).toBe(true);
        expect(q.skillIds).toEqual([t.params.skill]);
        q.notes.forEach((d) => heard.add(d));
        if (new Set(q.notes).size === 1) flat++;
        if (q.notes.length <= 5) expect(q.notes.at(-1)).toBe('1'); // the copy says short phrases end on home
      }
      expect([...heard].sort()).toEqual([...t.params.degrees].sort()); // every listed degree sounds
      expect(flat).toBe(0); // never one note over and over
    }
    // Each lesson's phrase examples move no further than its exercise does.
    for (const l of c.lessons.filter((x) => x.id.startsWith('mel-'))) {
      const t = c.templates.find((x) => x.id === l.exercises[0])!;
      const maxLeap = (t.params as { maxLeap: number }).maxLeap;
      for (const p of l.pages)
        if (p.type === 'example' && typeof p.play === 'object' && 'phrase' in p.play)
          p.play.phrase.forEach((d, i, ds) => {
            // In scale steps, with each note's octave (low 5 is −3, the high 1 is 7).
            const at = (j: number) => Number(ds[j]) - 1 + 7 * ((p.play as { octaves?: number[] }).octaves?.[j] ?? 0);
            if (i) expect(Math.abs(at(i) - at(i - 1))).toBeLessThanOrEqual(maxLeap);
          });
    }
    // Teach before testing: a lesson whose dictation phrases go below home, or above its octave, plays an example that does.
    for (const l of c.lessons) {
      const ts = l.exercises.map((id) => c.templates.find((x) => x.id === id)!).filter((t) => t.kind === 'dictation');
      const qs = ts.flatMap((t) => Array.from({ length: 300 }, (_, seed) => KIND_REGISTRY.dictation.generate(t.id, t.params as never, seed) as unknown as { prompt: { midi: number }[]; tonicMidi: number }));
      for (const [dir, where, leaves] of [[-1, 'below home', (m: number, t: number) => m < t], [1, 'above the octave above home', (m: number, t: number) => m >= t + 12]] as const) {
        if (!qs.some((q) => q.prompt.some((e) => leaves(e.midi, q.tonicMidi)))) continue;
        const shown = l.pages.some((p) => p.type === 'example' && typeof p.play === 'object' && 'phrase' in p.play && p.play.octaves?.includes(dir));
        expect(shown, `${l.id} plays no example ${where}`).toBe(true);
      }
    }
    const text = c.lessons.find((l) => l.id === 'mel-intervals')!.pages.flatMap((p) => (p.type === 'text' ? p.paragraphs : [])).join(' ');
    expect(text).not.toContain('practitioner consensus');
    expect(text).toContain('take words like these as hints');
  });

  it('Minor & modes: its lessons in order, minor skills of their own, every template generating 300 seeds', () => {
    const course = c.courses.find((x) => x.id === 'minor-modes')!;
    expect(course.title).toBe('Minor & modes');
    expect(course.lessons).toEqual([
      'minor-what', 'minor-1-b3-5', 'minor-all', 'minor-two-sevens', 'minor-relative-parallel', 'minor-parallel', 'minor-major-or-minor',
      'minor-pentatonic-blues', 'modes-aeolian', 'modes-mixolydian', 'modes-dorian', 'modes-which', 'minor-song-lab',
    ]);
    const lessons = Object.fromEntries(c.lessons.map((l) => [l.id, l]));
    expect(lessons['minor-what']!.exercises).toEqual(['mode-major-minor-cadence']);
    expect(lessons['minor-major-or-minor']!.exercises).toEqual(['mode-major-minor-phrase']);
    expect(lessons['minor-all']!.pages.some((p) => p.type === 'figure' && p.figure === 'minor-scale')).toBe(true);
    const templates = course.lessons.flatMap((id) => lessons[id]!.exercises).map((id) => c.templates.find((t) => t.id === id)!);
    for (const t of templates) {
      expect('mode' in t.params || t.kind === 'mode-id').toBe(true);
      const mode = (t.params as { mode?: string }).mode;
      for (let seed = 0; seed < 300; seed++) {
        const q = KIND_REGISTRY[t.kind].generate(t.id, t.params as never, seed);
        // A mode's answers count for that mode's skills only, never the major ones.
        for (const s of q.skillIds) expect(s).toMatch(t.kind === 'mode-id' ? /^mode\.(major-minor|mixolydian|dorian|modal)$/ : new RegExp(`\\.${mode}$`));
        if (q.key) expect(q.key.mode).toBe(t.kind === 'mode-id' ? q.answer : mode);
      }
    }
    const skills = Object.fromEntries(c.skills.map((s) => [s.id, s]));
    expect(skills['mode.major-minor']).toMatchObject({ title: 'Tell major from minor', mastery: 'ear' });
    expect(skills['theory.key-signatures.minor']).toMatchObject({ title: 'Name minor keys from a signature', mastery: 'theory' });
    expect(skills['melody.pentatonic.minor']).toMatchObject({ title: 'Write minor pentatonic phrases', mastery: 'ear' });
    for (const d of ['1', '2', '3', '4', '5', '6', '7']) expect(skills[`degree.${d}.minor`]!.mastery).toBe('ear');
    // Relative: same notes and signature (the old lesson id, so its seen and done state carry over); parallel: same home.
    const textOf = (id: string) => lessons[id]!.pages.flatMap((p) => (p.type === 'text' ? p.paragraphs : [])).join(' ');
    const playsOf = (id: string) => lessons[id]!.pages.flatMap((p) => (p.type === 'example' && p.play !== 'cadence' ? [p.play] : []));
    expect(lessons['minor-relative-parallel']).toMatchObject({ exercises: ['key-sig-minor'], skills: ['theory.key-signatures.minor'] });
    expect(textOf('minor-relative-parallel')).toContain('A minor is the relative minor of C major');
    expect(textOf('minor-relative-parallel')).toContain('Six flats is G♭ major: the same keys as F♯ major on the circle.');
    expect(textOf('minor-relative-parallel')).toContain('leave out G♯');
    // A relative or parallel minor scale plays natural minor's own chords, so no G♯ before "the same white keys".
    for (const id of ['minor-relative-parallel', 'minor-parallel']) for (const x of playsOf(id)) if ('degrees' in x && x.mode === 'minor') expect(x).toMatchObject({ natural: true });
    expect(lessons['minor-parallel']).toMatchObject({ exercises: [], skills: [] });
    expect(textOf('minor-parallel')).toContain('Parallel keys are the other pair: same home, different notes.');
    // By ear, from C major: its relative (A minor) and its parallel (C minor) side by side.
    expect(playsOf('minor-parallel').filter((x) => 'degrees' in x).slice(-3).map((x) => [(x as { tonic?: number }).tonic, (x as { mode?: string }).mode]))
      .toEqual([[0, undefined], [9, 'minor'], [0, 'minor']]);
    // Minor's two 7s, pages only: the cadence's raised 7, the scale's ♭7, and both over a held A minor chord.
    expect(lessons['minor-two-sevens']).toMatchObject({ title: 'Minor\'s two 7s', exercises: [], skills: [] });
    expect(playsOf('minor-two-sevens')).toContainEqual({ cadence: true, mode: 'minor' });
    expect(playsOf('minor-two-sevens')).toContainEqual({ notes: [67, 69, 68, 69], chord: [45, 48, 52] });
    // The scale's own ♭7 steps down, after chords that keep it: 1 ♭7 ♭6 5 going down.
    expect(playsOf('minor-two-sevens')).toContainEqual({ phrase: ['1', '7', '6', '5'], octaves: [0, -1, -1, -1], tonic: 9, mode: 'minor', natural: true });
    expect(textOf('minor-parallel')).toContain('darkens 3, 6 and 7');
    expect(lessons['minor-what']!.pages.flatMap((p) => (p.type === 'text' ? p.paragraphs : [])).join(' ')).toContain('are called parallel keys');
  });

  it('the modes: Aeolian pages only, then Mixolydian and Dorian each against its parent, then all four', () => {
    const lessons = Object.fromEntries(c.lessons.map((l) => [l.id, l]));
    const templates = Object.fromEntries(c.templates.map((t) => [t.id, t]));
    const plays = (id: string) => lessons[id]!.pages.flatMap((p) => (p.type === 'example' && p.play !== 'cadence' ? [p.play] : []));
    expect(lessons['modes-aeolian']).toMatchObject({ title: 'Aeolian is natural minor', exercises: [], skills: [] });
    expect(plays('modes-aeolian')).toContainEqual({ cadence: true, mode: 'minor', natural: true });
    // The close the page names, played: ♭VI, ♭VII, i.
    expect(plays('modes-aeolian')).toContainEqual(expect.objectContaining({ arrangement: expect.objectContaining({ progression: ['bVI', 'bVII', 'i', 'i'], mode: 'minor' }) }));
    expect(lessons['modes-mixolydian']).toMatchObject({
      title: 'Mixolydian: major with a ♭7', exercises: ['deg-1-5-7-mixolydian', 'mode-major-mixolydian'],
      skills: ['degree.1.mixolydian', 'degree.5.mixolydian', 'degree.7.mixolydian', 'mode.mixolydian'],
    });
    expect(lessons['modes-dorian']).toMatchObject({
      title: 'Dorian: minor with a bright 6', exercises: ['deg-1-3-6-dorian', 'mode-minor-dorian'],
      skills: ['degree.1.dorian', 'degree.3.dorian', 'degree.6.dorian', 'mode.dorian'],
    });
    expect(lessons['modes-which']).toMatchObject({ title: 'Which mode?', exercises: ['mode-which'], skills: ['mode.modal'] });
    // Each mode's own cadence, its defining degree on a fixed home next to the parent's, and both over a drone.
    for (const [id, mode, parent, tonic] of [['modes-mixolydian', 'mixolydian', undefined, 0], ['modes-dorian', 'dorian', 'minor', 2]] as const) {
      const p = plays(id);
      expect(p).toContainEqual({ cadence: true, mode });
      expect(p.filter((x) => 'degrees' in x && x.tonic === tonic).map((x) => (x as { mode?: string }).mode)).toEqual([parent, mode]);
      // D minor against D Dorian: natural minor, so ♭6 meets 6 without the borrowed C♯.
      if (parent) expect(p.find((x) => 'degrees' in x && x.tonic === tonic)).toMatchObject({ natural: true });
      expect(p.filter((x) => 'drone' in x).map((x) => (x as { mode?: string }).mode)).toEqual([parent, mode]);
    }
    expect(templates['mode-major-mixolydian']!.params).toMatchObject({ modes: ['major', 'mixolydian'], material: 'phrase' });
    expect(templates['mode-minor-dorian']!.params).toMatchObject({ modes: ['minor', 'dorian'], material: 'phrase' });
    expect(templates['mode-which']!.params).toMatchObject({ modes: ['major', 'minor', 'mixolydian', 'dorian'], material: 'phrase' });
    const skills = Object.fromEntries(c.skills.map((s) => [s.id, s]));
    expect(skills['mode.modal']).toMatchObject({ title: 'Tell the modes apart', mastery: 'ear' });
    expect(skills['mode.mixolydian']).toMatchObject({ title: 'Tell major from Mixolydian', mastery: 'ear' });
    expect(skills['mode.dorian']).toMatchObject({ title: 'Tell minor from Dorian', mastery: 'ear' });
    expect(skills['degree.7.mixolydian']!.title).toBe('Hear degree ♭7 in Mixolydian');
    expect(skills['degree.6.dorian']!.title).toBe('Hear degree 6 (the bright 6) in Dorian');
  });

  it('Chords & progressions: its lessons in order, chord skills of their own, every template generating 300 seeds', () => {
    const course = c.courses.find((x) => x.id === 'chords')!;
    expect(course.title).toBe('Chords & progressions');
    expect(course.lessons).toEqual(['chords-quality', 'chords-diatonic', 'chords-loops', 'chords-cadences', 'chords-borrowed', 'chords-rhythm', 'chords-song-lab']);
    const lessons = Object.fromEntries(c.lessons.map((l) => [l.id, l]));
    const templates = Object.fromEntries(c.templates.map((t) => [t.id, t]));
    expect(course.lessons.map((id) => [id, lessons[id]!.exercises])).toEqual([
      ['chords-quality', ['triad-major-minor', 'triad-all']], ['chords-diatonic', ['chord-i-iv-v-vi', 'chord-diatonic']],
      ['chords-loops', ['prog-loops-3', 'prog-loops-all']], ['chords-cadences', ['prog-cadences']], ['chords-borrowed', ['chord-borrowed', 'prog-borrowed']],
      ['chords-rhythm', ['tap-downbeat-band']], ['chords-song-lab', []],
    ]);
    expect(lessons['chords-diatonic']!.pages.some((p) => p.type === 'figure' && p.figure === 'diatonic-chords')).toBe(true);
    expect(templates['tap-downbeat-band']!.params).toMatchObject({ target: 'downbeat', groove: 'arrangement', bars: 9 });
    const skills = Object.fromEntries(c.skills.map((s) => [s.id, s]));
    for (const id of course.lessons.flatMap((l) => lessons[l]!.exercises)) {
      const t = templates[id]!;
      for (let seed = 0; seed < 300; seed++) {
        const q = KIND_REGISTRY[t.kind].generate(t.id, t.params as never, seed);
        for (const s of q.skillIds) expect(skills[s]?.mastery).toBe('ear');
      }
    }
    // Teach before testing: every chord, quality and progression asked is played on the lesson's pages first.
    const plays = (id: string) => lessons[id]!.pages.flatMap((p) => (p.type === 'example' && p.play !== 'cadence' ? [p.play] : []));
    for (const l of course.lessons.map((id) => lessons[id]!)) {
      const played = plays(l.id);
      for (const t of l.exercises.map((id) => templates[id]!)) {
        if (t.kind === 'triad-quality')
          for (const q of t.params.qualities) expect(played.some((p) => 'triad' in p && p.triad.quality === q)).toBe(true);
        if (t.kind === 'chord-id') for (const ch of t.params.chords) expect(played.some((p) => 'chords' in p && p.chords.includes(ch))).toBe(true);
        if (t.kind === 'progression-id')
          for (const id of t.params.choices) expect(played.some((p) => 'arrangement' in p && p.arrangement.progression.join() === PROGRESSIONS[t.params.set][id]!.join() && p.arrangement.bpm >= 80)).toBe(true);
        if (t.kind === 'tap-beat') expect(played.some((p) => 'groove' in p && p.groove.arrangement)).toBe(true);
      }
    }
    expect(skills['chord.bvii.major']!.title).toBe('Hear the borrowed ♭VII chord');
    expect(skills['triad.diminished']!.title).toBe('Hear diminished chords');
  });

  it('Real songs: last, its lessons in order, modulation skills of their own, every template generating 300 seeds', () => {
    const course = c.courses.at(-1)!;
    expect([course.id, course.title]).toEqual(['real-songs', 'Real songs']);
    expect(course.lessons).toEqual(['real-workflow', 'real-modulation', 'real-transcribe', 'real-analyser']);
    const lessons = Object.fromEntries(c.lessons.map((l) => [l.id, l]));
    const templates = Object.fromEntries(c.templates.map((t) => [t.id, t]));
    expect(course.lessons.map((id) => [id, lessons[id]!.exercises])).toEqual([
      ['real-workflow', []], ['real-modulation', ['mod-whole-relative', 'mod-all']], ['real-transcribe', []], ['real-analyser', []],
    ]);
    expect(templates['mod-whole-relative']!.params).toMatchObject({ moves: ['up-whole', 'to-relative-minor'] });
    expect(templates['mod-all']!.params).toMatchObject({ moves: [...MODULATION_MOVES] });
    const skills = Object.fromEntries(c.skills.map((s) => [s.id, s]));
    for (const id of ['mod-whole-relative', 'mod-all']) {
      const t = templates[id]!;
      for (let seed = 0; seed < 300; seed++)
        for (const s of KIND_REGISTRY[t.kind].generate(t.id, t.params as never, seed).skillIds) expect(skills[s]?.mastery).toBe('ear');
    }
    // Teach before testing: every move asked is played on the lesson's pages first.
    const played = lessons['real-modulation']!.pages.flatMap((p) => (p.type === 'example' && p.play !== 'cadence' && 'modulation' in p.play ? [p.play.modulation.move] : []));
    for (const m of MODULATION_MOVES) expect(played).toContain(m);
    // Relative and parallel, named the same way everywhere (Review Focus 3).
    const text = (id: string) => lessons[id]!.pages.flatMap((p) => (p.type === 'text' ? p.paragraphs : [])).join(' ');
    for (const id of ['real-modulation', 'real-analyser']) {
      expect(text(id)).toContain('same notes, different home');
      expect(text(id)).toContain('same home, different notes');
    }
    expect(text('real-analyser')).toContain('hum home over the drone');
    expect(skills['modulation.to-relative-minor']!.title).toBe('Hear a key change to the relative minor');
  });

  it('a tap-beat groove: click by default, an arrangement only for the beat or beat 1, at 60–140 bpm', async () => {
    const { contentSchema } = await import('../src/schema');
    const withT = (params: object) => {
      const x = structuredClone(c) as { templates: unknown[]; lessons: { exercises: string[] }[] };
      x.templates.push({ id: 'tap-x', kind: 'tap-beat', questionCount: 5, params: { target: 'downbeat', bpm: [80, 110], bars: 9, register: [48, 76], timbres: ['piano'], ...params } });
      x.lessons[0]!.exercises.push('tap-x');
      return contentSchema.safeParse(x).success;
    };
    expect(withT({})).toBe(true);
    expect(withT({ groove: 'click', target: 'phrase-end' })).toBe(true);
    expect(withT({ groove: 'arrangement', target: 'beat' })).toBe(true);
    for (const bad of [{ groove: 'arrangement', target: 'phrase-end' }, { groove: 'arrangement', bpm: [50, 100] }, { groove: 'band' }]) expect(withT(bad)).toBe(false);
  });

  it('every template generates 50 seeds without throwing', () => {
    for (const t of c.templates)
      for (let seed = 0; seed < 50; seed++) expect(() => KIND_REGISTRY[t.kind].generate(t.id, t.params as never, seed)).not.toThrow();
  });

  it('ids are unique per kind and slugs', () => {
    for (const items of [c.courses, c.lessons, c.templates, c.skills]) {
      const ids = items.map((i) => i.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const id of ids) expect(id).toMatch(SLUG);
    }
  });

  it('references resolve', () => {
    const has = (items: { id: string }[]) => new Set(items.map((i) => i.id));
    const lessons = has(c.lessons), templates = has(c.templates), skills = has(c.skills);
    for (const course of c.courses) for (const l of course.lessons) expect(lessons.has(l)).toBe(true);
    for (const l of c.lessons) {
      for (const t of l.exercises) expect(templates.has(t)).toBe(true);
      for (const s of l.skills) expect(skills.has(s)).toBe(true);
    }
  });

  it('lesson skills cover template skills', () => {
    for (const l of c.lessons) {
      for (const tid of l.exercises) {
        const t = c.templates.find((x) => x.id === tid)!;
        for (const s of KIND_REGISTRY[t.kind].skills(t.params)) expect(l.skills).toContain(s);
      }
    }
  });

  it('contentVersion is 12 hex, stable, and sensitive', () => {
    const v = contentVersion(c);
    expect(v).toMatch(/^[0-9a-f]{12}$/);
    expect(contentVersion(loadContent())).toBe(v);
    const changed = structuredClone(c);
    changed.lessons[0]!.title += '!';
    expect(contentVersion(changed)).not.toBe(v);
  });

  it('rejects invalid params', async () => {
    const { contentSchema } = await import('../src/schema');
    const bad = structuredClone(c);
    (bad.templates.find((t) => t.kind === 'degree-id')!.params as { register: number[] }).register = [60, 65];
    expect(contentSchema.safeParse(bad).success).toBe(false);
  });

  it('rejects a lesson naming a skill or template that does not exist', async () => {
    const { contentSchema } = await import('../src/schema');
    for (const field of ['skills', 'exercises'] as const) {
      const bad = structuredClone(c);
      bad.lessons[0]![field].push('no-such-id');
      const r = contentSchema.safeParse(bad);
      expect(r.success).toBe(false);
      expect(r.error?.issues[0]?.message).toMatch(/^unknown (skill|template) no-such-id$/);
    }
  });

  it('takes an optional mode on degree-id, hum and dictation, and only the four modes', async () => {
    const { contentSchema } = await import('../src/schema');
    for (const kind of ['degree-id', 'hum', 'dictation'] as const) {
      for (const [mode, ok] of [['minor', true], ['dorian', true], [undefined, true], ['lydian', false]] as const) {
        const next = structuredClone(c);
        const t = next.templates.find((x) => x.kind === kind && 'degrees' in x.params)!;
        (t.params as { mode?: string }).mode = mode;
        expect(contentSchema.safeParse(next).success).toBe(ok);
      }
    }
  });

  it('rejects template timbres without piano', async () => {
    const { contentSchema } = await import('../src/schema');
    for (const timbres of [[], ['synth', 'organ']] as const) {
      const bad = structuredClone(c);
      (bad.templates.find((t) => t.kind === 'degree-id')!.params as { timbres: string[] }).timbres = [...timbres];
      expect(contentSchema.safeParse(bad).success).toBe(false);
    }
  });

  it('an arrangement example: any numeral (`ROMANS`), 60–140 bpm, 1–8 bars, pop or ballad', async () => {
    const { contentSchema } = await import('../src/schema');
    const withPlay = (play: unknown) => {
      const x = structuredClone(c);
      (x.lessons.find((l) => l.id === 'home-1-vs-5')!.pages.find((p) => p.type === 'example') as { play: unknown }).play = play;
      return contentSchema.safeParse(x).success;
    };
    const ok = { progression: ['I', 'IV', 'V', 'I'], bpm: 90, bars: 4, style: 'pop' };
    expect(withPlay({ arrangement: ok })).toBe(true);
    expect(withPlay({ arrangement: { ...ok, style: 'ballad', keys: 2, mode: 'minor' } })).toBe(true);
    expect(withPlay({ arrangement: { ...ok, progression: ['I', 'bVII', 'IV', 'I'], mode: 'mixolydian' } })).toBe(true);
    for (const bad of [{ ...ok, bpm: 150 }, { ...ok, bpm: 50 }, { ...ok, bars: 0 }, { ...ok, style: 'rock' }, { ...ok, progression: ['II'] }, { ...ok, keys: 5 }, { ...ok, progression: ['I', 'ii'], mode: 'minor' }])
      expect(withPlay({ arrangement: bad })).toBe(false);
  });

  it('rejects example keys outside 1-4', async () => {
    const { contentSchema } = await import('../src/schema');
    for (const keys of [0, 5, 1.5]) {
      const bad = structuredClone(c);
      const ex = bad.lessons.find((l) => l.id === 'home-1-vs-5')!.pages.find((p) => p.type === 'example')!;
      (ex as { play: unknown }).play = { degrees: ['1'], keys };
      expect(contentSchema.safeParse(bad).success).toBe(false);
    }
  });
});

describe('skill titles', () => {
  // Today says "You can <title, first letter lowercased>." for lesson skills that aren't degrees, so each starts with a verb.
  it('every lesson skill that is not a degree has a title starting with a verb', () => {
    const c = loadContent();
    const used = new Set(c.lessons.flatMap((l) => l.skills));
    const titles = c.skills.filter((s) => used.has(s.id) && !/^(degree|bass)\.[1-7]\./.test(s.id)).map((s) => s.title);
    expect(titles.length).toBeGreaterThan(0);
    for (const t of titles) expect(t).toMatch(/^(Hear|Tell|Name|Find|Tap|Sing|Hum|Write|Read|Know) /);
  });
});

describe('kind-aware schema', () => {
  const c = loadContent();
  const parse = async (x: unknown) => (await import('../src/schema')).contentSchema.safeParse(x);

  it('rejects an unknown template kind', async () => {
    const bad = structuredClone(c);
    (bad.templates[0] as { kind: string }).kind = 'nope';
    expect((await parse(bad)).success).toBe(false);
  });

  it('accepts a theory-only lesson', async () => {
    const ok = structuredClone(c);
    ok.lessons.push({ id: 'theory-only', title: 'T', pages: [{ type: 'figure', figure: 'keyboard' }], exercises: [], skills: [] });
    expect((await parse(ok)).success).toBe(true);
  });

  it('rejects a lesson naming a missing template or skill', async () => {
    const bad = structuredClone(c);
    bad.lessons[0]!.exercises.push('missing');
    bad.lessons[0]!.skills.push('missing');
    const r = await parse(bad);
    expect(r.success).toBe(false);
    expect(r.error!.issues.map((i) => i.path.join('.'))).toContain(`lessons.0.exercises.${bad.lessons[0]!.exercises.length - 1}`);
  });

  it('mode-id: two or more distinct modes, cadence, phrase or arrangement material', async () => {
    const withTemplate = (params: unknown) => {
      const x = structuredClone(c) as { templates: unknown[]; lessons: { exercises: string[] }[] };
      x.templates.push({ id: 'modes', kind: 'mode-id', questionCount: 5, params });
      x.lessons[0]!.exercises.push('modes');
      return x;
    };
    const ok = { modes: ['major', 'minor'], material: 'cadence', register: [48, 76], timbres: ['piano'] };
    expect((await parse(withTemplate(ok))).success).toBe(true);
    expect((await parse(withTemplate({ ...ok, material: 'phrase', modes: ['major', 'mixolydian', 'dorian'] }))).success).toBe(true);
    expect((await parse(withTemplate({ ...ok, material: 'arrangement' }))).success).toBe(true);
    for (const bad of [{ ...ok, material: 'drone' }, { ...ok, modes: ['major'] }, { ...ok, modes: ['minor', 'minor'] }, { ...ok, modes: ['major', 'lydian'] }])
      expect((await parse(withTemplate(bad))).success).toBe(false);
  });

  it('modulation: two or more distinct moves, 60–140 bpm, pop or ballad; a modulation example', async () => {
    const withTemplate = (params: unknown) => {
      const x = structuredClone(c) as { templates: unknown[]; lessons: { exercises: string[] }[] };
      x.templates.push({ id: 'mods', kind: 'modulation', questionCount: 5, params });
      x.lessons[0]!.exercises.push('mods');
      return x;
    };
    const ok = { moves: ['up-half', 'up-fourth'], bpm: [80, 100], style: 'ballad', timbres: ['piano'] };
    expect((await parse(withTemplate(ok))).success).toBe(true);
    for (const bad of [{ ...ok, moves: ['up-half'] }, { ...ok, moves: ['up-half', 'up-half'] }, { ...ok, moves: ['up-half', 'down-third'] }, { ...ok, bpm: [50, 100] }, { ...ok, style: 'rock' }])
      expect((await parse(withTemplate(bad))).success).toBe(false);
    const withExample = (modulation: unknown) => {
      const x = structuredClone(c) as { lessons: { pages: unknown[] }[] };
      x.lessons[0]!.pages.push({ type: 'example', label: 'x', play: { modulation } });
      return x;
    };
    expect((await parse(withExample({ move: 'up-whole', bpm: 90, style: 'pop' }))).success).toBe(true);
    for (const bad of [{ move: 'up-third', bpm: 90, style: 'pop' }, { move: 'up-whole', bpm: 150, style: 'pop' }]) expect((await parse(withExample(bad))).success).toBe(false);
  });

  it('accepts the compare, step-size, note-name, chord-id and key-signature kinds and the bass voice; checks their params', async () => {
    const withKinds = (templates: unknown[]) => {
      const x = structuredClone(c) as { templates: unknown[]; lessons: { exercises: string[] }[] };
      x.templates.push(...templates);
      x.lessons[0]!.exercises.push(...templates.map((t) => (t as { id: string }).id));
      return x;
    };
    const ok = [
      { id: 'cmp', kind: 'compare', questionCount: 5, params: { intervals: [1, 12], register: [48, 72], timbres: ['piano'] } },
      { id: 'step', kind: 'step-size', questionCount: 5, params: { register: [48, 72], timbres: ['piano', 'synth'] } },
      { id: 'names', kind: 'note-name', questionCount: 5, params: { set: 'accidentals', range: [48, 71] } },
      { id: 'chords', kind: 'chord-id', questionCount: 5, params: { chords: ['I', 'IV', 'V'], register: [48, 72], timbres: ['piano'] } },
      { id: 'sigs', kind: 'key-signature', questionCount: 5, params: { keys: 'all' } },
      { id: 'sigs-minor', kind: 'key-signature', questionCount: 5, params: { keys: 'all', mode: 'minor' } },
      { id: 'bass', kind: 'degree-id', questionCount: 5, params: { mode: 'major', degrees: ['1', '5'], timbres: ['piano'], register: [48, 72], voice: 'bass' } },
      { id: 'chords-all', kind: 'chord-id', questionCount: 5, params: { chords: ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°', 'bVII', 'iv', 'bVI'], register: [48, 72], timbres: ['piano'] } },
      { id: 'chords-minor', kind: 'chord-id', questionCount: 5, params: { chords: ['i', 'iv', 'V', 'bVI', 'bVII'], mode: 'minor', register: [48, 72], timbres: ['piano'] } },
      { id: 'triads', kind: 'triad-quality', questionCount: 5, params: { qualities: ['major', 'minor', 'diminished', 'augmented'], register: [48, 72], timbres: ['piano'] } },
      { id: 'loops', kind: 'progression-id', questionCount: 5, params: { set: 'loops', choices: ['axis', 'doo-wop'], bpm: [70, 110], style: 'pop', timbres: ['piano'] } },
    ];
    const withExample = withKinds(ok) as unknown as { lessons: { pages: unknown[] }[] };
    withExample.lessons[0]!.pages.push({ type: 'example', label: 'Borrowed chords', play: { chords: ['I', 'bVII', 'iv', 'bVI', 'vii°'] } });
    expect((await parse(withExample)).success).toBe(true);
    for (const bad of [
      { ...ok[0], params: { intervals: [3, 2], register: [48, 72], timbres: ['piano'] } },
      { ...ok[0], params: { intervals: [0, 2], register: [48, 72], timbres: ['piano'] } },
      { ...ok[1], params: { register: [48, 72], timbres: ['synth'] } },
      { ...ok[2], params: { set: 'sharps', range: [48, 71] } },
      { ...ok[2], params: { set: 'naturals', range: [60, 64] } },
      { ...ok[2], params: { set: 'naturals', range: [49, 72] } },
      { ...ok[3], params: { chords: ['II', 'V'], register: [48, 72], timbres: ['piano'] } },
      { ...ok[3], params: { chords: ['I'], register: [48, 72], timbres: ['piano'] } },
      { ...ok[4], params: { keys: 'some' } },
      { ...ok[4], params: { keys: 'all', mode: 'dorian' } },
      { ...ok[6], params: { ...ok[6]!.params, voice: 'tenor' } },
      { ...ok[6], params: { ...ok[6]!.params, register: [36, 60] } },
      { ...ok[3], params: { chords: ['I', 'V', 'I'], register: [48, 72], timbres: ['piano'] } },
      // Minor's I is its i: the same chord twice.
      { ...ok[8], params: { chords: ['I', 'i', 'V'], mode: 'minor', register: [48, 72], timbres: ['piano'] } },
      // ii in A minor would play B minor, not a chord of the key.
      { ...ok[8], params: { chords: ['ii', 'V'], mode: 'minor', register: [48, 72], timbres: ['piano'] } },
      { ...ok[8], params: { chords: ['I', 'iii'], mode: 'mixolydian', register: [48, 72], timbres: ['piano'] } },
      { ...ok[9], params: { qualities: ['major'], register: [48, 72], timbres: ['piano'] } },
      { ...ok[9], params: { qualities: ['major', 'sus4'], register: [48, 72], timbres: ['piano'] } },
      { ...ok[9], params: { qualities: ['major', 'major'], register: [48, 72], timbres: ['piano'] } },
      // A cadence among loops, one choice, twice the same, out of the arrangement tempo range, an unknown style.
      { ...ok[10], params: { ...ok[10]!.params, choices: ['axis', 'authentic'] } },
      { ...ok[10], params: { ...ok[10]!.params, choices: ['axis'] } },
      { ...ok[10], params: { ...ok[10]!.params, choices: ['axis', 'axis'] } },
      { ...ok[10], params: { ...ok[10]!.params, bpm: [50, 110] } },
      { ...ok[10], params: { ...ok[10]!.params, bpm: [110, 70] } },
      { ...ok[10], params: { ...ok[10]!.params, style: 'rock' } },
    ])
      expect((await parse(withKinds([bad]))).success).toBe(false);
  });

  it('dictation: accepts a phrase template; checks the length band, leap gaps and home', async () => {
    const withT = (params: object) => {
      const x = structuredClone(c) as { templates: unknown[]; lessons: { exercises: string[] }[] };
      x.templates.push({ id: 'dict', kind: 'dictation', questionCount: 5, params });
      x.lessons[0]!.exercises.push('dict');
      return x;
    };
    const ok = { length: [5, 8], degrees: ['1', '2', '3', '5'], start: 'tonic', maxLeap: 2, register: [48, 76], timbres: ['piano'], skill: 'melody.medium' };
    expect((await parse(withT(ok))).success).toBe(true);
    expect((await parse(withT({ ...ok, length: [9, 16], degrees: ['3', '4', '5'], start: 'any', skill: 'melody.long' }))).success).toBe(true);
    expect((await parse(withT({ ...ok, length: [3, 16], degrees: ['1', '2', '3', '5', '6'], skill: 'melody.pentatonic' }))).success).toBe(true);
    expect((await parse(withT({ ...ok, length: [5, 5], degrees: ['1', '3', '4', '5', '7'], skill: 'melody.pentatonic.minor', mode: 'minor' }))).success).toBe(true);
    for (const bad of [
      { ...ok, length: [3, 8] }, // outside melody.medium's 5-8
      { ...ok, length: [8, 5] },
      { ...ok, length: [9, 17], skill: 'melody.pentatonic' },
      { ...ok, maxLeap: 1 }, // 3 to 5 is two steps
      { ...ok, degrees: ['2', '3', '4'] }, // starts on 1
      { ...ok, degrees: ['2', '3', '4'], start: 'any' }, // a 5-note phrase ends on 1
      { ...ok, skill: 'melody.huge' },
      { ...ok, degrees: ['1', '2', '3', '4', '5'], skill: 'melody.pentatonic' }, // 4 is not pentatonic
      { ...ok, length: [5, 5], degrees: ['1', '3', '4', '5', '7'], skill: 'melody.pentatonic.minor' }, // minor pentatonic is in minor
      { ...ok, length: [5, 5], degrees: ['1', '2', '3', '5'], skill: 'melody.pentatonic.minor', mode: 'minor' }, // 2 is not in it
    ])
      expect((await parse(withT(bad))).success).toBe(false);
  });

  it('rejects a template no lesson uses', async () => {
    const bad = structuredClone(c);
    bad.templates.push({ ...bad.templates[0]!, id: 'orphan' });
    expect((await parse(bad)).success).toBe(false);
  });
});
