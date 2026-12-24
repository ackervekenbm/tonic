# Content (`packages/content`)

Courses, lessons and exercise templates as data, validated by `contentSchema`; `contentVersion` hashes it.

- Courses are `courses/*.ts`: `notes-keyboard`, `finding-home`, `melody`, `minor-modes`, `chords`, `real-songs`, in that
  order in `index.ts`. `loadContent` merges them in that learning order, and `nextLesson` walks it.
- Ids are lower-case slugs, numerals too (`chord.iv.major`, `home-i-iv-v`).
- The kinds a template can ask are in [Exercises](exercises.md).

## Lesson examples

| Example | Plays |
|---------|-------|
| `'cadence'`, `{ cadence: true, mode }` | A cadence, in an optional mode |
| `{ degrees }` | Degrees after a cadence, always rising, so a 1 after 7 is home an octave up |
| `{ phrase }` | A melody after a cadence, in the order given |
| `{ chords }` | Any of `ROMANS`, each on its own after a cadence, its numeral lit as `romanLabel` |
| `{ notes }` | Fixed pitches (midi, in pairs, on piano), with an optional held `chord` |
| `{ triad: { root, quality } }` | A triad, as triad-quality plays it |
| `{ groove: { bpm, bars, arrangement? } }` | A tap-beat groove on piano, its count 1–4 lit; `arrangement: true` the band groove |
| `{ arrangement: { progression, bpm 60–140, bars 1–8, style: 'pop' \| 'ballad', keys?, mode?, tonic? } }` | The engine's band loop in `keys` random keys of `mode` or in `tonic`'s, each bar's numeral lit as it sounds in the mode (`i`, `iv`, `V` in minor) |
| `{ modulation: { move, bpm, style } }` | The modulation exercise's clip from a random major key, on piano |

- `degrees` and `phrase` take an optional `mode` (keys drawn from it, its cadence), and `tonic` (0–11) to play that one key
  instead of `keys` random ones (parallel and relative keys side by side).
- `natural: true` (on `cadence`, `degrees` and `phrase`) uses Aeolian's cadence.
- `degrees` also takes `voice: 'bass'` (from the bass home, MIDI 40–51, as degree-id plays it) and `anchor: true` (plays the
  learner's anchor after the degrees). It shows each degree once.
- `phrase` plays in the octave above home unless `octaves` (−1, 0 or 1 per note) moves a note, as dictation's low 5 or
  high 1. Its badges show the notes in play order with those dots, each lit by its place. `drone: true` plays it over a
  held low home instead of a cadence.
- A content test holds every lesson whose dictation crosses home to an example that does, its caption saying "low 5",
  "high 1".

## Pages and figures

- `keyboard`: an explorable on-screen keyboard (`lit` outlines keys; its black keys named, both spellings stacked:
  `Keyboard`'s `blackNames`).
- `major-scale`: the same with C major lit and its W-W-H-W-W-W-H steps as a caption. `minor-scale`: A minor
  (W-H-W-W-H-W-W).
- `circle-of-fifths`: the twelve keys (`components/CircleOfFifths.tsx`).
- `diatonic-chords` (`components/DiatonicChords.tsx`): C major's I ii iii IV V vi vii° with their qualities, each a button
  that plays it, listed in its caption.
- `tap-calibration`: calibrates taps, or shows the offset, with Recalibrate.
- `anchor-picker`: chooses the learner's anchor note.
- `song-lab` (`task: 'find-home' | 'find-notes' | 'major-or-minor' | 'which-loop' | 'full-workflow' | 'check-analyser'`): a
  "Try it on your music" card with the task and a link to the Song lab, not scored. It ends `home-1-vs-5`,
  `home-major-scale`, `mel-first-phrases`, `mel-longer`, `minor-song-lab`, `chords-song-lab`, `real-workflow`,
  `real-transcribe` and `real-analyser`.

## Courses

**Notes & keyboard** (`notes-keyboard.ts`): note names, sharps and flats, higher or lower, half and whole steps.

**Finding home** (`finding-home.ts`): a cadence sets the key, then a note plays and the question is which degree it was. It
ends with `rhythm-beat` (with tap calibration). It also declares the skill `song.tonic` for the Song lab.

**Melody** (`melody.ts`): dictation; `rhythm-downbeat` and `rhythm-phrase-ends` (9 bars: 8 scored) come before
`mel-anchors`, the last lesson so it blocks nothing. Its test asks only `tonic-name`, auto-graded in every key.

**Minor & modes** (`minor-modes.ts`), in order:

- mode-id major/minor on cadences, then phrases; minor degrees (`degree.<d>.minor`, ear) and a minor hum.
- `minor-two-sevens` (pages only): the cadence's raised 7 against the scale's ♭7, by ear. The ♭7 steps down, 1 ♭7 ♭6 5, as a
  natural-minor `phrase`.
- `minor-relative-parallel`: relative keys, with `key-signature` `mode: 'minor'` (skill `theory.key-signatures.minor`). It
  keeps the old id of the lesson it was split from, so seen and done carry over.
- `minor-parallel` (pages only): C major, its relative A minor and its parallel C minor side by side.
- Minor pentatonic dictation (`melody.pentatonic.minor`, degrees 1 ♭3 4 5 ♭7), the blues ♭3 taught with a `notes` example.
- `modes-aeolian` (pages only): natural minor with its own cadence, i–♭VII–iv–i, and ♭VI–♭VII–i as a minor ballad
  `arrangement`.
- `modes-mixolydian` and `modes-dorian`: degree-id 1 5 ♭7 / 1 ♭3 6 in the mode, skills `degree.<d>.mixolydian|dorian`, and a
  phrase mode-id against the parent.
- `modes-which`: phrase mode-id with all four. Then the song-lab card.

**Chords & progressions** (`chords.ts`):

- `chords-quality`: triad-quality major/minor, then all four.
- `chords-diatonic`: the `diatonic-chords` figure; chord-id I IV V vi, then with ii. iii and vii° only on the pages.
- `chords-loops`: progression-id loops, Axis, Doo-wop and Three-chord, then all five. Then `chords-cadences`.
- `chords-borrowed`: chord-id with ♭VII and iv (skills `chord.bvii.major`, `chord.iv-minor.major`), then progression-id
  borrowed. Chord skills are shared across lessons, so a borrowed iv answered IV counts against `chord.iv.major` too, as any
  wrong chord-id answer counts against the chosen chord's skill.
- `chords-rhythm`: tap-beat `downbeat` with `groove: 'arrangement'`, its own skill `rhythm.downbeat-band`. Then the
  `which-loop` card.
- A content test: every chord, quality and progression an exercise asks is played on its lesson's pages.

**Real songs** (`real-songs.ts`):

- `real-workflow`: pages (loop → drone → hum home → mode → verify) and the `full-workflow` card.
- `real-modulation`: a `modulation` example per move, then modulation up-whole vs to-relative-minor, then all four; skills
  `modulation.<move>`.
- `real-transcribe`: a checklist page and the `find-notes` card.
- `real-analyser`: when to trust the ear or the analyser. Relative = same notes, different home; parallel = same home,
  different notes; verify by humming home over the drone. The `check-analyser` card.
