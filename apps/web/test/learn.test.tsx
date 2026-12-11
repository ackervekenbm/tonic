// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { AttemptRecord } from '@tonic/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const log = vi.hoisted(() => ({ attempts: [] as unknown[], all: async () => log.attempts, subscribe: () => () => {} }));
const stopAll = vi.hoisted(() => vi.fn());
const play = vi.hoisted(() => vi.fn<(es: { velocity: number }[]) => unknown>(() => ({ startsAt: 0, endsAt: 1, stop() {} })));
const sound = vi.hoisted(() => ({ state: 'ready', unlock: vi.fn(async () => {}) }));
vi.mock('../src/lib/audio', () => ({
  audio: { play, currentTime: () => 0, outputLatency: () => 0, stopAll, unlock: sound.unlock },
  useAudioState: () => sound.state,
}));
const user = vi.hoisted(() => ({ id: 'u1', name: 'Bram Van Den Ackerveken' }));
vi.mock('../src/lib/auth', () => ({ useSession: () => ({ data: { user } }) }));
const sync = vi.hoisted(() => ({ pulled: true }));
vi.mock('../src/components/Shell', () => ({
  useAttemptLog: () => log, // stable identity, like the real one
  useFirstPull: () => sync.pulled,
}));

import { I18nProvider } from '@lingui/react';
import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { i18n } from '../src/i18n';
import { Route as Learn } from '../src/routes/learn';
import { Route as Lesson, playExample } from '../src/routes/lesson';
import { greeting, Route as Today } from '../src/routes/today';
import { _resetSeen, markSeen } from '../src/progress/seen';
import { courseTemplates } from '../src/progress/testOut';
import { content } from '../src/practice/usePracticeSession';
import { clearTapOffset, setTapOffset } from '../src/lib/tapOffset';

// 20 correct attempts over four keys and both timbres: mastered.
const mastered = (skillId: string, n = 20, templateId = 'deg-1-5-major'): AttemptRecord[] =>
  Array.from({ length: n }, (_, i) => ({
    id: `${skillId}-${String(i).padStart(2, '0')}`,
    skillIds: [skillId],
    templateId,
    key: ['C:major', 'G:major', 'D:major', 'A:major'][i % 4]!,
    timbre: i % 4 < 2 ? 'piano' : 'synth',
    correct: true,
    selfGrade: null,
    clientTs: new Date(1_700_000_000_000 + Math.floor(i / 7) * 86_400_000 + i * 1000).toISOString(), // over 3 days
  })) as unknown as AttemptRecord[];

// Notes & keyboard mastered, so Finding home is where the learner is.
const course1 = [
  ...mastered('notes.naturals', 20, 'name-naturals'),
  ...mastered('notes.accidentals', 20, 'name-accidentals'),
  ...mastered('pitch.direction', 20, 'compare-wide'),
  ...mastered('step.half', 20, 'step-size'),
  ...mastered('step.whole', 20, 'step-size'),
];

// A passed test-out run of Notes & keyboard: 20 right, one params.testOut.
const testedOut = mastered('notes.naturals', 20, 'name-naturals').map((a) => ({ ...a, params: { testOut: 'run-1' } })) as AttemptRecord[];

// A failed run (15 of 20) on the first lesson's template: not a lesson started.
const failedRun = mastered('notes.naturals', 20, 'name-naturals').map((a, i) => ({ ...a, correct: i < 15, params: { testOut: 'run-2' } })) as AttemptRecord[];

async function open(path: string, attempts: AttemptRecord[] = [], pulled = true) {
  vi.stubGlobal('scrollTo', vi.fn());
  sync.pulled = pulled;
  log.attempts = attempts;
  const root = createRootRoute();
  const app = createRoute({ getParentRoute: () => root, id: '_app' });
  const r = (p: string, c: { options: { component?: unknown } }) =>
    createRoute({ getParentRoute: () => app, path: p, component: c.options.component as never });
  const router = createRouter({
    routeTree: root.addChildren([app.addChildren([r('/', Today), r('/learn', Learn), r('/learn/$lessonId', Lesson), createRoute({ getParentRoute: () => app, path: '/practice/$lessonId', component: () => null }), createRoute({ getParentRoute: () => app, path: '/song-lab', component: () => 'song lab' })])]),
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  render(
    <I18nProvider i18n={i18n}>
      <RouterProvider router={router as never} />
    </I18nProvider>,
  );
  await act(async () => {});
  return router;
}

describe('today', () => {
  beforeEach(() => {
    localStorage.clear();
    _resetSeen();
  });

  it('greets by first name for the time of day', async () => {
    const at = (h: number) => new Date(2026, 11, 3, h, 30);
    expect([0, 4, 5, 11, 12, 17, 18, 23].map((h) => greeting(at(h)))).toEqual(['night', 'night', 'morning', 'morning', 'afternoon', 'afternoon', 'evening', 'evening']);
    await open('/');
    expect(screen.getByText(/^(Good (morning|afternoon|evening), Bram\.|Up late, Bram\?)$/)).toBeInTheDocument();
    cleanup();
    user.name = '';
    await open('/');
    expect(screen.getByText(/^(Good (morning|afternoon|evening)\.|Up late\?)$/)).toBeInTheDocument();
    user.name = 'Bram Van Den Ackerveken';
  });

  it('welcomes a new learner: what Tonic teaches, how a lesson goes, one way into the first lesson', async () => {
    await open('/');
    expect(screen.getByRole('heading', { name: 'Welcome to Tonic.' })).toBeInTheDocument();
    expect(screen.getByText(/a warm-up that doesn't count/)).toBeInTheDocument();
    // An unread lesson starts on its page, named on the button.
    expect(screen.getByText('First lesson: Name the white keys')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Start the first lesson' })).toHaveAttribute('href', '/learn/nk-keyboard');
    expect(screen.queryByRole('link', { name: 'Start practice' })).toBeNull();
    // Nothing to count yet: no week, no "0 of 20 answers", no capability.
    expect(screen.queryByText(/this week/)).toBeNull();
    expect(screen.queryByText(/of 20 answers/)).toBeNull();
    expect(screen.queryByText(/You can hear/)).toBeNull();
  });

  it('a new learner who opened the first lesson continues it', async () => {
    markSeen('u1', 'nk-keyboard');
    await open('/');
    expect(screen.getByRole('link', { name: 'Continue the first lesson' })).toHaveAttribute('href', '/practice/nk-keyboard');
  });

  it('after the first answer, Today is the usual one', async () => {
    await open('/', mastered('notes.naturals', 1, 'name-naturals'));
    expect(screen.getByRole('heading', { name: 'Ready when you are.' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Start practice' })).toBeInTheDocument();
    expect(screen.queryByText(/Welcome/)).toBeNull();
  });

  it('a learner with only Finding home attempts is offered to test out of Notes & keyboard; a new user is not', async () => {
    await open('/', mastered('home.1-vs-5'));
    expect(screen.getByRole('link', { name: 'Already know Notes & keyboard? Skip ahead' })).toHaveAttribute('href', '/test-out/notes-keyboard');
    expect(screen.getByRole('link', { name: 'Already know Notes & keyboard? Skip ahead' })).toHaveClass('min-h-11'); // a 44 px target
    cleanup();
    await open('/');
    expect(screen.queryByRole('link', { name: /Skip ahead/ })).toBeNull();
  });

  it('after a failed test-out the first lesson still starts on its theory page', async () => {
    await open('/', failedRun);
    expect(screen.getByRole('link', { name: 'Start practice' })).toHaveAttribute('href', '/learn/nk-keyboard');
    cleanup();
    await open('/learn', failedRun);
    expect(screen.getByRole('link', { name: 'Name the white keys' })).toHaveAttribute('href', '/learn/nk-keyboard');
  });

  it('labels the week\'s dots with day initials', async () => {
    await open('/', mastered('notes.naturals', 1, 'name-naturals')); // one answer, long ago
    expect(screen.getByRole('img', { name: /^Practised 0 of 7 days this week$/ })).toHaveTextContent('MTWTFSS');
  });

  it('shows no start button until progress is known (the first pull from the server included)', async () => {
    await open('/', [], false);
    expect(screen.getByRole('heading', { name: 'Ready when you are.' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /^(Start|Learn)/ })).toBeNull();
  });

  it('an owner who tested out of Notes & keyboard and mastered 1, 3 and 5 is sent to the hum lesson, then the major scale', async () => {
    const before = [...testedOut, ...mastered('home.1-vs-5'), ...['1', '3', '5'].flatMap((d) => mastered(`degree.${d}.major`, 20, 'deg-1-3-5-major'))];
    await open('/', before);
    expect(screen.getByRole('link', { name: /^Next lesson: / })).toHaveAttribute('href', '/learn/home-hum');
    cleanup();
    await open('/', [...before, ...mastered('degree.1.major', 1, 'hum-1-3-5')]);
    expect(screen.getByRole('link', { name: /^Next lesson: / })).toHaveAttribute('href', '/learn/home-major-scale');
  });

  it('offers the next unseen lesson as a link beside Start practice', async () => {
    await open('/', [...course1, ...mastered('home.1-vs-5')]);
    expect(screen.getByRole('link', { name: 'Start practice' })).toHaveAttribute('href', '/session');
    expect(screen.getByRole('link', { name: /^Next lesson: / })).toHaveAttribute('href', '/learn/home-1-3-5');
    expect(screen.getByText('You can tell home from the fifth.')).toBeInTheDocument();
  });
});

describe('today names skills that are not degrees by their titles', () => {
  beforeEach(() => {
    localStorage.clear();
    _resetSeen();
  });

  it('the next skill to master: "Name the white keys", not a degree', async () => {
    await open('/', mastered('notes.naturals', 1, 'name-naturals'));
    expect(screen.getByText('Next: Name the white keys — 1 of 20 answers, 1 of 3 days')).toBeInTheDocument();
  });

  it('a mastered mode.major-minor lesson reads "You can tell major from minor."; minor key signatures read as a skill too', async () => {
    await open('/', [...mastered('mode.major-minor', 20, 'mode-major-minor-cadence'), ...mastered('theory.key-signatures.minor', 20, 'key-sig-minor')]);
    expect(screen.getByText('You can tell major from minor.')).toBeInTheDocument();
    expect(screen.getByText('You can name minor keys from a signature.')).toBeInTheDocument();
  });

  it('minor degree lessons say "in minor keys"; lessons with the same skills say it once', async () => {
    await open('/', ['1', '3', '5'].flatMap((d) => mastered(`degree.${d}.minor`, 20, 'deg-1-3-5-minor')));
    expect(screen.getByText('You can hear degrees 1, ♭3, and 5 in minor keys.')).toBeInTheDocument();
    cleanup();
    // home-1-3-5 and home-hum share degree 1, 3 and 5 in major.
    await open('/', ['1', '3', '5'].flatMap((d) => [...mastered(`degree.${d}.major`, 20, 'deg-1-3-5-major'), ...mastered(`degree.${d}.major`, 1, 'hum-1-3-5').map((a) => ({ ...a, id: `${a.id}h` }))]));
    expect(screen.getAllByText(/^You can hear degrees 1, 3, and 5 in any key\.$/)).toHaveLength(1);
    expect(screen.queryByText(/major-minor/)).toBeNull();
  });

  it('mode lessons name their degrees in the mode and their pair; telling the modes apart reads as a skill', async () => {
    await open('/', [
      ...['1', '5', '7'].flatMap((d) => mastered(`degree.${d}.mixolydian`, 20, 'deg-1-5-7-mixolydian')),
      ...mastered('mode.mixolydian', 20, 'mode-major-mixolydian'),
      ...['1', '3', '6'].flatMap((d) => mastered(`degree.${d}.dorian`, 20, 'deg-1-3-6-dorian')),
      ...mastered('mode.dorian', 20, 'mode-minor-dorian'),
      ...mastered('mode.modal', 20, 'mode-which'),
    ]);
    expect(screen.getByText('You can hear degrees 1, 5, and ♭7 in Mixolydian, and tell major from Mixolydian.')).toBeInTheDocument();
    expect(screen.getByText('You can hear degrees 1, ♭3, and 6 in Dorian, and tell minor from Dorian.')).toBeInTheDocument();
    expect(screen.getAllByText('You can tell the modes apart.')).toHaveLength(1);
  });

  it('chord lessons read as abilities: chord qualities, loops and cadences by their titles', async () => {
    await open('/', [
      ...['major', 'minor', 'diminished', 'augmented'].flatMap((q) => mastered(`triad.${q}`, 20, 'triad-all')),
      ...['authentic', 'plagal', 'half', 'deceptive'].flatMap((x) => mastered(`cadence.${x}`, 20, 'prog-cadences')),
    ]);
    expect(screen.getByText('You can hear major chords, hear minor chords, hear diminished chords, and hear augmented chords.')).toBeInTheDocument();
    expect(screen.getByText('You can hear an authentic cadence (V–I), hear a plagal cadence (IV–I), hear a half cadence (ending on V), and hear a deceptive cadence (V–vi).')).toBeInTheDocument();
  });

  it('the borrowed-chords line lists only what earlier lines did not: not I, IV and V again', async () => {
    await open('/', [
      ...['i', 'iv', 'v'].flatMap((x) => mastered(`chord.${x}.major`, 20, 'chord-i-iv-v')),
      ...['bvii', 'iv-minor'].flatMap((x) => mastered(`chord.${x}.major`, 20, 'chord-borrowed')),
      ...['mixo-vamp', 'minor-iv', 'aeolian-climb'].flatMap((x) => mastered(`progression.${x}`, 20, 'prog-borrowed')),
    ]);
    expect(screen.getByText('You can hear the I chord, hear the IV chord, and hear the V chord.')).toBeInTheDocument();
    expect(
      screen.getByText('You can hear the borrowed ♭VII chord, hear the borrowed minor iv chord, hear the I–♭VII–IV–I vamp, hear IV turn minor (I–IV–iv–I), and hear the ♭VI–♭VII climb home.'),
    ).toBeInTheDocument();
  });

  it('bass and non-degree lessons read as before', async () => {
    await open('/', [...['1', '4', '5'].flatMap((d) => mastered(`bass.${d}.major`, 20, 'bass-1-4-5')), ...mastered('mode.major-minor', 20, 'mode-major-minor-cadence')]);
    expect(screen.getByText('You can hear degrees 1, 4, and 5 in any key.')).toBeInTheDocument();
    expect(screen.getByText('You can tell major from minor.')).toBeInTheDocument();
  });
});

describe('today practice days', () => {
  beforeEach(() => {
    localStorage.clear();
    _resetSeen();
    vi.useFakeTimers({ toFake: ['Date'], now: Date.parse('2026-11-27T12:00:00') }); // a Friday, local time
  });
  afterEach(() => vi.useRealTimers());
  const onDay = (d: number, i: number): AttemptRecord =>
    ({ ...mastered('home.1-vs-5', 1)[0]!, id: `d${d}-${i}`, clientTs: new Date(2026, 10, d, 9).toISOString() }) as AttemptRecord;

  it('counts practised days this week, with a text alternative for the dots, and asks for no target', async () => {
    await open('/', [...course1, onDay(23, 0), onDay(23, 1), onDay(25, 0), onDay(27, 0), onDay(20, 0)]);
    expect(screen.getByText('Practised 3 days this week')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Practised 3 of 7 days this week' })).toBeInTheDocument();
    expect(screen.getByText(/^Next: Tell home from the fifth — 5 of 20 answers/)).toBeInTheDocument();
    expect(screen.queryByText(/days a week/)).toBeNull();
  });
});

// Every lesson card's one link, courses unfolded first.
const openAll = () => screen.getAllByRole('button', { expanded: false }).forEach((b) => fireEvent.click(b));
const lessonLinks = () => screen.getAllByRole('link').filter((a) => a.getAttribute('href')?.startsWith('/learn/'));

describe('learn', () => {
  beforeEach(() => {
    localStorage.clear();
    _resetSeen();
  });

  it('shows the courses in order, Notes & keyboard first', async () => {
    await open('/learn');
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(
      ['Notes & keyboard', 'Finding home', 'Melody', 'Minor & modes', 'Chords & progressions', 'Real songs'].map((c, i) => `${c}0 of ${[4, 10, 9, 13, 7, 4][i]} done`),
    );
  });

  it('folds every course but the next lesson\'s, which is marked; a course opens and closes', async () => {
    await open('/learn', mastered('degree.1.major'));
    const course = (name: RegExp) => screen.getByRole('button', { name });
    expect(course(/^Notes & keyboard/)).toHaveAttribute('aria-expanded', 'true'); // its first lesson is next
    expect(course(/^Finding home/)).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('link', { name: 'Home and the fifth: 1 vs 5' })).toBeNull();
    fireEvent.click(course(/^Finding home/));
    expect(screen.getByRole('heading', { level: 3, name: 'Home and the fifth: 1 vs 5' })).toBeInTheDocument();
    expect(screen.getAllByText('Up next')).toHaveLength(1);
    expect(screen.getByRole('link', { name: 'Name the white keys' }).closest('li')).toHaveTextContent(/^Up next/);
    fireEvent.click(course(/^Finding home/));
    expect(screen.queryByRole('link', { name: 'Home and the fifth: 1 vs 5' })).toBeNull();
  });

  it('with every lesson done: nothing up next and every course folded', async () => {
    // A passed test-out per course (20 right on one of its templates) marks every lesson done.
    const all = content.courses.flatMap((c) => mastered(`run-${c.id}`, 20, courseTemplates(c.id)[0]!).map((a) => ({ ...a, params: { testOut: c.id } }))) as AttemptRecord[];
    await open('/learn', all);
    expect(screen.queryByText('Up next')).toBeNull();
    expect(screen.queryAllByRole('button', { expanded: true })).toHaveLength(0);
  });

  it('lists Finding home\'s 10 lessons, then Melody\'s 9, then Minor & modes\' 13, then Chords & progressions\' 7, then Real songs\' 4, in order', async () => {
    await open('/learn');
    openAll();
    expect(lessonLinks().slice(43).map((a) => a.getAttribute('href'))).toEqual(
      ['real-workflow', 'real-modulation', 'real-transcribe', 'real-analyser'].map((id) => `/learn/${id}`),
    );
    expect(screen.getByRole('link', { name: 'Skip ahead: Real songs' })).toHaveAttribute('href', '/test-out/real-songs');
    expect(lessonLinks().slice(36, 43).map((a) => a.getAttribute('href'))).toEqual(
      ['chords-quality', 'chords-diatonic', 'chords-loops', 'chords-cadences', 'chords-borrowed', 'chords-rhythm', 'chords-song-lab'].map((id) => `/learn/${id}`),
    );
    expect(screen.getByRole('link', { name: 'Skip ahead: Chords & progressions' })).toHaveAttribute('href', '/test-out/chords');
    expect(lessonLinks().slice(23, 36).map((a) => a.getAttribute('href'))).toEqual(
      [
        'minor-what', 'minor-1-b3-5', 'minor-all', 'minor-two-sevens', 'minor-relative-parallel', 'minor-parallel', 'minor-major-or-minor',
        'minor-pentatonic-blues', 'modes-aeolian', 'modes-mixolydian', 'modes-dorian', 'modes-which', 'minor-song-lab',
      ].map((id) => `/learn/${id}`),
    );
    expect(screen.getByRole('link', { name: 'Skip ahead: Minor & modes' })).toHaveAttribute('href', '/test-out/minor-modes');
    expect(lessonLinks().slice(14, 23).map((a) => a.getAttribute('href'))).toEqual(
      ['mel-first-phrases', 'mel-intervals', 'mel-pentatonic', 'mel-longer', 'mel-9-12', 'mel-long', 'rhythm-downbeat', 'rhythm-phrase-ends', 'mel-anchors'].map((id) => `/learn/${id}`),
    );
    expect(lessonLinks().slice(4, 14).map((a) => a.getAttribute('href'))).toEqual(
      ['home-1-vs-5', 'home-1-3-5', 'home-hum', 'home-major-scale', 'home-2-and-4', 'home-6-and-7', 'home-key-signatures', 'home-bass', 'home-i-iv-v', 'rhythm-beat']
        .map((id) => `/learn/${id}`),
    );
  });

  it('Feel the beat: a groove example (its count lit along), and calibration on the page (then "Calibrated for this device", with Recalibrate)', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await open('/learn/rhythm-beat');
    fireEvent.click(screen.getAllByRole('button', { name: 'Play' })[0]!);
    const events = play.mock.calls.at(-1)![0] as { voice?: string }[];
    expect(events.filter((e) => e.voice === 'click')).toHaveLength(20);
    await act(async () => void vi.advanceTimersByTime(60_000 / 90 + 10)); // the second beat: its count is lit
    expect(screen.getByText('2')).not.toHaveClass('text-muted');
    expect(screen.getByText('1')).toHaveClass('text-muted');
    expect(screen.getByText(/Tap along to the click you hear/)).toBeInTheDocument();
    cleanup();
    setTapOffset(180);
    await open('/learn/rhythm-beat');
    expect(screen.getByText('Calibrated for this device')).toBeInTheDocument();
    expect(screen.queryByText(/180/)).toBeNull(); // no raw ms
    expect(screen.queryByText(/Tap along to the click you hear/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Recalibrate' }));
    expect(screen.getByText(/Tap along to the click you hear/)).toBeInTheDocument();
    expect(screen.queryByText('Calibrated for this device')).toBeNull(); // the calibration says its own result
    clearTapOffset();
  });

  it('Chords & progressions: a triad example, the band groove example (count-in clicks, then the band), and the which-loop card', async () => {
    await open('/learn/chords-quality');
    fireEvent.click(screen.getAllByRole('button', { name: 'Play' })[1]!); // C minor
    expect((play.mock.calls.at(-1)![0] as unknown as { midi: number }[]).slice(0, 3).map((e) => e.midi)).toEqual([60, 63, 67]);
    cleanup();
    await open('/learn/chords-rhythm');
    fireEvent.click(screen.getByRole('button', { name: 'Play' }));
    const events = play.mock.calls.at(-1)![0] as unknown as { voice?: string; part?: string }[];
    expect(events.filter((e) => e.voice === 'click')).toHaveLength(4);
    expect(events.some((e) => e.voice === 'snare')).toBe(true);
    expect(events.some((e) => e.part === 'bass')).toBe(true);
    cleanup();
    await open('/learn/chords-song-lab');
    expect(screen.getByText('Loop your chorus and listen to the bass: which loop is it?')).toBeInTheDocument();
  });

  it('Real songs: a modulation example plays eight bars, the second four in the new key; the workflow and analyser cards', async () => {
    await open('/learn/real-modulation');
    fireEvent.click(screen.getAllByRole('button', { name: 'Play' })[3]!); // to the relative minor
    const events = play.mock.calls.at(-1)![0] as unknown as { midi: number; time: number; part?: string }[];
    const bass = events.filter((e) => e.part === 'bass');
    const first = bass[0]!.midi % 12, last = bass.at(-1)!.midi % 12;
    expect((first - last + 12) % 12).toBe(3); // the new home, three half steps below the first
    expect(events.some((e) => e.part === 'melody')).toBe(false);
    cleanup();
    await open('/learn/real-workflow');
    expect(screen.getByText(/Loop its chorus, find home with the drone and hum it/)).toBeInTheDocument();
    cleanup();
    await open('/learn/real-analyser');
    expect(screen.getByText(/does the analyser agree\?/)).toBeInTheDocument();
  });

  it('offers "Skip ahead" per course until it is done; a passed run shows "Skipped ahead" instead of "Not started"', async () => {
    await open('/learn');
    openAll();
    expect(screen.getByRole('link', { name: 'Skip ahead: Notes & keyboard' })).toHaveAttribute('href', '/test-out/notes-keyboard');
    expect(screen.getByRole('link', { name: 'Skip ahead: Finding home' })).toBeInTheDocument();
    cleanup();
    await open('/learn', testedOut);
    openAll();
    expect(screen.getByText('Skipped ahead')).toBeInTheDocument();
    const black = screen.getByRole('link', { name: 'Name the black keys' }).closest('li')!; // done by the test-out: a full ring
    expect(Number(black.querySelectorAll('circle')[1]!.getAttribute('stroke-dashoffset'))).toBeCloseTo(0);
    expect(screen.queryByRole('link', { name: 'Skip ahead: Notes & keyboard' })).toBeNull();
    expect(screen.getAllByText('Not started')).toHaveLength(43); // only Finding home's, Melody's, Minor & modes', Chords & progressions' and Real songs' lessons
  });

  it('shows abilities mastered per lesson', async () => {
    await open('/learn', [...mastered('home.1-vs-5'), ...mastered('degree.1.major', 20, 'deg-1-3-5-major')]);
    openAll();
    expect(screen.getByText(/^Practised/)).toBeInTheDocument();
    expect(within(screen.getByRole('link', { name: 'The home chord: 1, 3 and 5' }).closest('li')!).getByRole('img', { name: '1 of 3 abilities mastered' })).toBeInTheDocument();
  });

  it('a lesson whose shared skills are all mastered elsewhere is "Not started" with an empty ring, never "Mastered"', async () => {
    await open('/learn', [...mastered('degree.1.major'), ...mastered('degree.3.major'), ...mastered('degree.5.major')]);
    openAll();
    const card = screen.getByRole('link', { name: 'Hum it, then reveal' }).closest('li')!;
    expect(card).toHaveTextContent('Not started');
    expect(card).not.toHaveTextContent('Mastered');
    expect(Number(card.querySelectorAll('circle')[1]!.getAttribute('stroke-dashoffset'))).toBeCloseTo(2 * Math.PI * 26);
  });

  it('a lesson passed in one sitting moves on but says "Mastered" only once answered on 3 days', async () => {
    const at = (day: number) => (a: AttemptRecord, i: number) => ({ ...a, id: `${a.id}-${day}`, clientTs: new Date(Date.UTC(2026, 11, 10 + day, 12, 0, i)).toISOString() });
    const white = mastered('notes.naturals', 20, 'name-naturals');
    await open('/learn', white.map(at(0)));
    openAll();
    let card = screen.getByRole('link', { name: 'Name the white keys' }).closest('li')!;
    expect(card).toHaveTextContent('Passed · practised on 1 of 3 days to master it · practise it today');
    expect(within(card).getByRole('img', { name: '0 of 1 abilities mastered' })).toBeInTheDocument();
    expect(Number(card.querySelectorAll('circle')[1]!.getAttribute('stroke-dashoffset'))).toBeGreaterThan(0); // not a full ring
    expect(screen.getByRole('link', { name: 'Name the black keys' }).closest('li')).toHaveTextContent('Up next');
    cleanup();
    // Answered today as well: today has counted, so the next day is tomorrow.
    await open('/learn', [...white.map(at(0)), { ...white[0]!, id: 'now', clientTs: new Date().toISOString() }]);
    openAll();
    card = screen.getByRole('link', { name: 'Name the white keys' }).closest('li')!;
    expect(card).toHaveTextContent('Passed · practised on 2 of 3 days to master it · next one tomorrow');
    cleanup();
    await open('/learn', [...white.map(at(0)), ...white.slice(0, 1).map(at(2)), ...white.slice(0, 1).map(at(5))]);
    openAll();
    card = screen.getByRole('link', { name: 'Name the white keys' }).closest('li')!;
    expect(card).toHaveTextContent('Mastered');
    expect(Number(card.querySelectorAll('circle')[1]!.getAttribute('stroke-dashoffset'))).toBeCloseTo(0);
  });

  it('names a theory-only lesson\'s ring "Not read yet" until it is read', async () => {
    await open('/learn');
    openAll();
    expect(screen.getAllByRole('img', { name: 'Not read yet' }).length).toBeGreaterThan(0);
    expect(screen.queryByRole('img', { name: /^0 of 0/ })).toBeNull();
  });

  it('says "Practised" after test-out answers alone, with the ring filled to match', async () => {
    await open('/learn', failedRun);
    openAll();
    const card = screen.getByRole('link', { name: 'Name the white keys' }).closest('li')!;
    expect(card).toHaveTextContent(/Practised · \d+% right recently/);
    expect(Number(card.querySelectorAll('circle')[1]!.getAttribute('stroke-dashoffset'))).toBeLessThan(2 * Math.PI * 26);
  });

  it('gives each lesson card one link, to its page, named by its title', async () => {
    await open('/learn', mastered('degree.1.major')); // home-1-vs-5 practised, home-1-3-5 never opened
    openAll();
    expect(screen.getByRole('link', { name: 'Home and the fifth: 1 vs 5' })).toHaveAttribute('href', '/learn/home-1-vs-5');
    expect(screen.getByRole('link', { name: 'The home chord: 1, 3 and 5' })).toHaveAttribute('href', '/learn/home-1-3-5');
    expect(screen.queryByRole('link', { name: /^(Practice|Start lesson|Learn)\b/ })).toBeNull();
    expect(lessonLinks()).toHaveLength(47);
  });

  it('fills a lesson\'s ring partway as its skills get closer to mastery', async () => {
    await open('/learn', mastered('home.1-vs-5', 10));
    openAll();
    const card = screen.getByRole('link', { name: 'Home and the fifth: 1 vs 5' }).closest('li')!;
    expect(card).toContainElement(within(card).getByRole('img', { name: '0 of 1 abilities mastered' }));
    const offset = Number(card.querySelectorAll('circle')[1]!.getAttribute('stroke-dashoffset'));
    const full = 2 * Math.PI * 26;
    expect(offset).toBeGreaterThan(0);
    expect(offset).toBeLessThan(full);
  });

  it('labels accuracy in words, and a lesson never practised is "Not started" even when it shares skills', async () => {
    await open('/learn', [...mastered('home.1-vs-5', 10), ...mastered('degree.1.major')]);
    openAll();
    expect(screen.getByText('Practised · 100% right recently')).toBeInTheDocument();
    expect(screen.getAllByText('Not started')).toHaveLength(46); // Notes & keyboard, the later Finding home lessons, Melody, Minor & modes, Chords & progressions, Real songs, and home-1-3-5 shares degree.1 but has no attempts of its own
    expect(screen.queryByText(/%/, { selector: '[role=img] *' })).toBeNull(); // no unlabelled number in the ring
  });

  it('shows no percentage until a skill has 5 answers', async () => {
    await open('/learn', mastered('degree.1.major', 4));
    openAll();
    expect(screen.getAllByText('Practised')).toHaveLength(1);
    expect(screen.queryByText(/right recently/)).toBeNull();
  });
});

describe('lesson', () => {
  it('renders pages with a way to practice', async () => {
    await open('/learn/home-1-vs-5');
    expect(screen.getByText(/Every piece of tonal music/)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Play' })).toHaveLength(2);
    expect(screen.getByRole('link', { name: 'Start practice' })).toHaveAttribute('href', '/practice/home-1-vs-5');
  });

  it('marks the lesson seen when its end button is used', async () => {
    await open('/learn/home-1-vs-5');
    fireEvent.click(screen.getByRole('link', { name: 'Start practice' }));
    expect(localStorage.getItem('tonic.seen.u1')).toBe('["home-1-vs-5"]');
  });

  it('shows no end button until progress is known', async () => {
    await open('/learn/home-1-vs-5', mastered('degree.1.major'), false);
    expect(screen.getByText(/Every piece of tonal music/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /^(Warm up|Start practice)$/ })).toBeNull();
  });

  it('draws a keyboard figure with its lit keys, and plays a notes example on piano', async () => {
    await open('/learn/nk-steps');
    expect(screen.getByRole('group', { name: 'Keyboard' })).toBeInTheDocument();
    expect(document.querySelectorAll('[data-lit]')).toHaveLength(6);
    play.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Play' }));
    expect(play.mock.calls[0]).toEqual([expect.arrayContaining([expect.objectContaining({ midi: 64 })]), 'piano']);
    expect(play.mock.calls[0]![0]).toHaveLength(4);
  });

  it('a keyboard figure stays visible with sound locked, with no sound pill: the first tap on a key unlocks audio', async () => {
    sound.state = 'locked';
    try {
      await open('/learn/nk-keyboard');
      expect(screen.getByRole('group', { name: 'Keyboard' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Tap to enable sound' })).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: 'C3' }), { detail: 1 }); // a tap: its sound was pointerdown's
      expect(sound.unlock).toHaveBeenCalled();
    } finally {
      sound.state = 'ready';
    }
  });

  it('while the sounds load, only the last Play plays, and nothing plays after leaving the page', async () => {
    sound.state = 'locked';
    let loaded!: () => void;
    const loading = new Promise<void>((r) => (loaded = r));
    sound.unlock.mockImplementation(() => loading);
    try {
      await open('/learn/home-1-vs-5');
      const [a, b] = screen.getAllByRole('button', { name: 'Play' });
      play.mockClear();
      fireEvent.click(a!);
      expect(a).toHaveAttribute('aria-busy', 'true');
      expect(a).toHaveTextContent('Loading sounds…');
      fireEvent.click(a!); // twice
      fireEvent.click(b!);
      expect(a).toHaveAttribute('aria-busy', 'false');
      await act(async () => loaded());
      expect(play).toHaveBeenCalledTimes(1);
      expect(play.mock.calls[0]![0]).toEqual(expect.arrayContaining([expect.objectContaining({ velocity: 0.8 })])); // B: its degrees
      // While it sounds, B is Stop, and stops it.
      expect(b).toHaveAccessibleName('Stop');
      stopAll.mockClear();
      fireEvent.click(b!);
      expect(stopAll).toHaveBeenCalled();
      expect(b).toHaveAccessibleName('Play');
      // Leaving mid-load: the pending Play is dropped.
      let loaded2!: () => void;
      const loading2 = new Promise<void>((r) => (loaded2 = r));
      sound.unlock.mockImplementation(() => loading2);
      fireEvent.click(a!);
      play.mockClear();
      cleanup();
      await act(async () => loaded2());
      expect(play).not.toHaveBeenCalled();
    } finally {
      sound.state = 'ready';
      sound.unlock.mockImplementation(async () => {});
    }
  });

  it('an example says Stop while it sounds and Play again once it has died away', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      await open('/learn/home-1-vs-5');
      const [a] = screen.getAllByRole('button', { name: 'Play' });
      fireEvent.click(a!);
      expect(a).toHaveAccessibleName('Stop');
      await act(async () => vi.advanceTimersByTime(1000)); // the fake play() ends at 1 s
      expect(a).toHaveAccessibleName('Play');
    } finally {
      vi.useRealTimers();
    }
  });

  it('an example card says Play even with sound locked; its tap unlocks audio, then plays', async () => {
    sound.state = 'locked';
    try {
      await open('/learn/nk-steps');
      expect(screen.queryByRole('button', { name: 'Tap to enable sound' })).toBeNull();
      play.mockClear();
      sound.unlock.mockClear();
      fireEvent.click(screen.getByRole('button', { name: 'Play' }));
      expect(sound.unlock).toHaveBeenCalled();
      await waitFor(() => expect(play).toHaveBeenCalledTimes(1));
    } finally {
      sound.state = 'ready';
    }
  });

  it('draws the major scale on the keyboard with its step pattern in words, and plays the scale up to home an octave higher', async () => {
    await open('/learn/home-major-scale');
    expect(screen.getByRole('group', { name: 'Keyboard' })).toBeInTheDocument();
    expect(document.querySelectorAll('[data-lit]')).toHaveLength(8); // C3 to C4: all seven steps
    expect(screen.getByRole('figure', { name: /whole, whole, half, whole, whole, whole, half \(W W H W W W H\)/ })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Warm up' })).toBeNull(); // nothing to practise
    play.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Play' }));
    const notes = (play.mock.calls[0]![0] as { midi: number; velocity: number }[]).filter((e) => e.velocity === 0.8).map((e) => e.midi);
    expect(notes).toHaveLength(24);
    const first = notes.slice(0, 8);
    expect(first.map((m) => m - first[0]!)).toEqual([0, 2, 4, 5, 7, 9, 11, 12]);
  });

  it('a bass example plays its degrees from the bass home (MIDI 40–51), as the bass exercise does', async () => {
    await open('/learn/home-bass');
    play.mockClear();
    fireEvent.click(screen.getAllByRole('button', { name: 'Play' })[1]!);
    const events = play.mock.calls[0]![0] as { midi: number; velocity: number }[];
    const cadenceLow = Math.min(...events.filter((e) => e.velocity === 0.7).slice(0, 4).map((e) => e.midi));
    const home = events.find((e) => e.velocity === 0.8)!.midi;
    expect(home >= 40 && home <= 51).toBe(true);
    expect([cadenceLow, cadenceLow + 12]).toContain(home); // the cadence's lowest note, or the octave above it
  });

  it('a phrase example plays its degrees in order, in the octave above home', async () => {
    await open('/learn/mel-intervals');
    play.mockClear();
    fireEvent.click(screen.getAllByRole('button', { name: 'Play' })[2]!); // A fourth: 1, 4, 1
    const notes = (play.mock.calls[0]![0] as { midi: number; velocity: number }[]).filter((e) => e.velocity === 0.8).map((e) => e.midi);
    expect(notes.slice(0, 3).map((m) => m - notes[0]!)).toEqual([0, 5, 0]);
  });

  it('a phrase example with octaves moves those notes below or past home', async () => {
    await open('/learn/mel-first-phrases');
    const buttons = screen.getAllByRole('button', { name: 'Play' });
    const notesOf = (i: number) => {
      play.mockClear();
      fireEvent.click(buttons[i]!);
      const ns = (play.mock.calls[0]![0] as { midi: number; velocity: number }[]).filter((e) => e.velocity === 0.8).map((e) => e.midi);
      return ns.slice(0, 5).map((m) => m - ns[0]!);
    };
    expect(notesOf(1)).toEqual([0, -5, 0, 4, 0]); // 1, low 5, 1, 3, 1
    expect(notesOf(2)).toEqual([0, 7, 12, 16, 12]); // 1, 5, high 1, high 3, high 1
    // Its badges in play order, repeats kept, with the octave dots.
    const badges = (label: string) => [...screen.getByText(label).parentElement!.querySelectorAll('[role="img"]')].map((b) => b.getAttribute('aria-label'));
    expect(badges('Below home: 1, low 5, 1, 3, 1')).toEqual(['Degree 1', 'Degree low 5', 'Degree 1', 'Degree 3', 'Degree 1']);
    expect(badges('Past home: 1, 5, high 1, high 3, high 1')).toEqual(['Degree 1', 'Degree 5', 'Degree high 1', 'Degree high 3', 'Degree high 1']);
  });

  it('a phrase example lights its notes by place, so a repeated degree lights once at a time', () => {
    vi.useFakeTimers();
    const lit: (string | null)[] = [];
    const timers = playExample({ phrase: ['1', '3', '5', '3', '1'] }, (d) => lit.push(d), 69);
    vi.advanceTimersByTime(10_000);
    expect(lit.filter(Boolean)).toEqual(['@0', '@1', '@2', '@3', '@4']);
    timers.forEach(clearTimeout);
    vi.useRealTimers();
  });

  it('"Try it on your music" ends a lesson with its task and a working link to the Song lab', async () => {
    const router = await open('/learn/home-1-vs-5');
    expect(screen.getByRole('heading', { name: 'Try it on your music' })).toBeInTheDocument();
    expect(screen.getByText('Open a song you know in the Song lab, loop the chorus, and find home with the drone.')).toBeInTheDocument();
    expect(screen.getByText('Open a song file you have: it stays on this device.')).toBeInTheDocument();
    await act(async () => fireEvent.click(screen.getByRole('link', { name: 'Open the Song lab' })));
    expect(router.state.location.pathname).toBe('/song-lab');
  });

  it('unknown lesson links back to Learn', async () => {
    await open('/learn/nope');
    expect(screen.getByText("We couldn't find that lesson.")).toBeInTheDocument();
  });
});

describe('lesson playback', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    stopAll.mockClear();
    play.mockClear();
  });
  const dimmed = () => document.querySelectorAll('.opacity-40').length; // a lit badge dims its siblings
  const advance = (ms: number) => act(async () => void vi.advanceTimersByTime(ms));

  it('lights a badge while its degree sounds, then clears', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await open('/learn/home-1-vs-5');
    const [, degrees] = screen.getAllByRole('button', { name: 'Play' });
    fireEvent.click(degrees!);
    expect(dimmed()).toBe(0);
    await advance(3_000);
    expect(dimmed()).toBe(1);
    await advance(10_000);
    expect(dimmed()).toBe(0);
  });

  it('starting another example silences the first one\'s lights', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await open('/learn/home-1-vs-5');
    const [cadence, degrees] = screen.getAllByRole('button', { name: 'Play' });
    fireEvent.click(degrees!);
    await advance(1_000);
    fireEvent.click(cadence!); // cadence only: no badges
    await advance(2_000); // the first example's first note would sound now
    expect(dimmed()).toBe(0);
  });

  it('a cadence-only example plays without badges', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await open('/learn/home-1-vs-5');
    fireEvent.click(screen.getAllByRole('button', { name: 'Play' })[0]!);
    await advance(10_000);
    expect(dimmed()).toBe(0);
    expect(screen.getAllByRole('img', { name: /^Degree/ })).toHaveLength(2); // only the degrees example has badges
  });

  it('unmount stops audio and leaves no timers', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await open('/learn/home-1-vs-5');
    fireEvent.click(screen.getAllByRole('button', { name: 'Play' })[1]!);
    stopAll.mockClear();
    cleanup();
    expect(stopAll).toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('navigating to another lesson stops audio and clears lights', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const router = await open('/learn/home-1-vs-5');
    fireEvent.click(screen.getAllByRole('button', { name: 'Play' })[1]!);
    stopAll.mockClear();
    await act(async () => void (await router.navigate({ to: '/learn/$lessonId', params: { lessonId: 'home-1-3-5' } })));
    expect(stopAll).toHaveBeenCalled();
    await advance(10_000);
    expect(dimmed()).toBe(0);
  });

  it('a chords example plays each chord on its own after the cadence, lighting its numeral', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await open('/learn/home-i-iv-v');
    expect(screen.getByText('I, then IV, then V, in two keys')).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: 'Play' })[1]!);
    const events = play.mock.calls[0]![0] as { midi: number; time: number; velocity: number }[];
    const chords = events.filter((e) => e.velocity === 0.8);
    expect(chords).toHaveLength(2 * 3 * 4); // two keys, three chords, four notes each
    expect(new Set(chords.map((e) => e.time)).size).toBe(6); // each chord sounds at once, on its own
    await advance(3_200); // the first key's I
    expect(dimmed()).toBe(2);
    expect(screen.getByText('I')).not.toHaveClass('opacity-40');
  });

  it('a minor degrees example plays the minor cadence (i–iv–V–i), its ♭3 a minor third up, and lights ♭3', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await open('/learn/minor-1-b3-5');
    expect(screen.getByRole('img', { name: 'Degree flat 3' })).toHaveTextContent('♭3');
    fireEvent.click(screen.getByRole('button', { name: 'Play' }));
    const events = play.mock.calls[0]![0] as { midi: number; time: number; velocity: number }[];
    const chordAt = (t: number) => events.filter((e) => e.velocity === 0.7 && Math.abs(e.time - t) < 1e-9).map((e) => e.midi).sort((a, b) => a - b);
    const i = chordAt(0), iv = chordAt(0.6), V = chordAt(1.2);
    const home = i[1]!;
    expect(i.map((m) => m - home)).toEqual([-12, 0, 3, 7]); // minor home chord
    expect(iv.map((m) => m - home)).toEqual([-7, 0, 5, 8]); // minor iv, voice-led: home held
    expect(V.map((m) => m - home)).toEqual([-5, -1, 2, 7]); // major V (harmonic minor), its raised 7 under home
    const melody = events.filter((e) => e.velocity === 0.8).slice(0, 3).map((e) => e.midi - home);
    expect(melody).toEqual([0, 3, 7]);
    await advance(2_400 + 500 + 600 + 50); // the cadence, then 1, then ♭3
    expect(screen.getByRole('img', { name: 'Degree flat 3' }).parentElement).not.toHaveClass('opacity-40');
    expect(screen.getByRole('img', { name: 'Degree 1' }).parentElement).toHaveClass('opacity-40');
  });

  it('a fixed-tonic example plays that one key: C major, then C minor (parallel keys)', async () => {
    await open('/learn/minor-what');
    const [, major, minor] = screen.getAllByRole('button', { name: 'Play' });
    for (const [button, third] of [[major!, 4], [minor!, 3]] as const) {
      play.mockClear();
      fireEvent.click(button);
      const events = play.mock.calls[0]![0] as { midi: number; velocity: number }[];
      expect(events.filter((e) => e.velocity === 0.7)).toHaveLength(16); // one cadence
      expect(events.filter((e) => e.velocity === 0.8).map((e) => e.midi)).toEqual([48, 48 + third, 55]); // C3 is home in [48, 76]
    }
  });

  it('the blues ♭3 plays above a held C major chord, an octave over the C major phrase before it', async () => {
    await open('/learn/minor-pentatonic-blues');
    const buttons = screen.getAllByRole('button', { name: 'Play' });
    play.mockClear();
    fireEvent.click(buttons.at(-2)!); // C major: 5, 3, 2, 1
    expect((play.mock.calls[0]![0] as { midi: number; velocity: number }[]).filter((e) => e.velocity === 0.8).map((e) => e.midi)).toEqual([55, 52, 50, 48]);
    play.mockClear();
    fireEvent.click(buttons.at(-1)!);
    const events = play.mock.calls[0]![0] as { midi: number; time: number; duration: number; velocity: number }[];
    expect(events.filter((e) => e.velocity === 0.8).map((e) => e.midi)).toEqual([63, 64, 62, 60]);
    const chord = events.filter((e) => e.velocity === 0.6);
    expect(chord.map((e) => e.midi)).toEqual([48, 52, 55]);
    const last = Math.max(...events.filter((e) => e.velocity === 0.8).map((e) => e.time + e.duration));
    for (const e of chord) expect([e.time, e.time + e.duration]).toEqual([0, last]); // held under every note
  });

  it('a drone example plays no cadence: a low home held under the phrase, as the mode-id exercise does', async () => {
    await open('/learn/minor-major-or-minor');
    play.mockClear();
    fireEvent.click(screen.getAllByRole('button', { name: 'Play' }).at(-1)!); // over a held low C, in minor
    const events = play.mock.calls[0]![0] as { midi: number; time: number; duration: number; velocity: number }[];
    expect(events.filter((e) => e.velocity === 0.7)).toHaveLength(0);
    const tune = events.filter((e) => e.velocity === 0.8);
    expect(tune.map((e) => e.midi)).toEqual([48, 50, 51, 50, 48]);
    const [drone] = events.filter((e) => e.velocity === 0.5);
    expect(drone).toMatchObject({ midi: 36, time: 0 });
    expect(drone!.time + drone!.duration).toBeGreaterThan(Math.max(...tune.map((e) => e.time + e.duration)));
  });

  it('the minor scale figure lights A3 to A4 with its steps in words; the song card asks major, minor or a mode', async () => {
    await open('/learn/minor-all');
    expect(document.querySelectorAll('[data-lit]')).toHaveLength(8);
    expect(screen.getByRole('figure', { name: /whole, half, whole, whole, half, whole, whole \(W H W W H W W\)\. The same white keys as C major, its relative major\./ })).toBeInTheDocument();
    cleanup();
    await open('/learn/minor-song-lab');
    expect(screen.getByText(/^Is your song major, minor or a mode\? Open it in the Song lab/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open the Song lab' })).toBeInTheDocument();
  });

  it('an arrangement example plays its full-band loop in two keys, in one play(), lighting each bar\'s numeral', () => {
    vi.useFakeTimers();
    play.mockClear();
    const lit: (string | null)[] = [];
    const timers = playExample({ arrangement: { progression: ['I', 'IV', 'V', 'I'], bpm: 120, bars: 4, style: 'pop', keys: 2 } }, (d) => lit.push(d), 69);
    expect(play).toHaveBeenCalledTimes(1);
    const events = play.mock.calls[0]![0] as unknown as { midi: number; time: number; part?: string; voice?: string; timbre?: string }[];
    const bass = events.filter((e) => e.part === 'bass');
    expect(bass).toHaveLength(2 * 4 * 2); // two keys, four bars, two notes a bar
    const roots = bass.filter((_, i) => i % 2 === 0).map((e) => e.midi);
    expect(roots.slice(0, 4).map((m) => m - roots[0]!).map((d) => (d + 12) % 12)).toEqual([0, 5, 7, 0]); // I IV V I
    expect(roots[0]).not.toBe(roots[4]); // another key
    expect(bass[8]!.time).toBeGreaterThanOrEqual(8); // after the first loop (4 bars of 2 s)
    expect(events.some((e) => e.voice === 'snare') && events.some((e) => e.voice === 'hat')).toBe(true);
    vi.advanceTimersByTime(17_000);
    expect(lit.filter(Boolean)).toEqual(['I', 'IV', 'V', 'I', 'I', 'IV', 'V', 'I']);
    expect(lit.at(-1)).toBeNull();
    timers.forEach(clearTimeout);
    vi.useRealTimers();
  });

  it('a minor arrangement example names its chords as they sound: i, iv, V', () => {
    vi.useFakeTimers();
    const lit: (string | null)[] = [];
    const timers = playExample({ arrangement: { progression: ['I', 'IV', 'V', 'I'], bpm: 120, bars: 4, style: 'ballad', mode: 'minor' } }, (d) => lit.push(d), 69);
    vi.advanceTimersByTime(9_000);
    expect(lit.filter(Boolean)).toEqual(['i', 'iv', 'V', 'i']);
    timers.forEach(clearTimeout);
    vi.useRealTimers();
  });

  it('plays a keys:3 example as three cadences in three keys', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await open('/learn/home-1-vs-5');
    expect(screen.getByText('Degree 1, then degree 5, in three different keys')).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: 'Play' })[1]!);
    expect(play).toHaveBeenCalledTimes(1);
    expect(play.mock.calls[0]![0].filter((e) => e.velocity === 0.7)).toHaveLength(3 * 16);
  });
});
