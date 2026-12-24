# Exercise kinds

A template's `kind` picks its generator and grader in the engine registry (`packages/engine/src/exercises/kinds.ts`,
`KIND_REGISTRY`) and its answer UI, coach lines and optional feedback sound in the web registry
(`apps/web/src/exercises/registry.tsx`: `ANSWER_UI`, `COACH`, `SOUND`). The player, plan and progress only go through these.

## Adding a kind

1. Add it to `Kind` and register its generator.
2. Add its template to the content schema.
3. Give it an `ANSWER_UI` and a `COACH` entry.
4. Teach it first: an intro page and a guided first practice round.

## Shared rules

- degree-id, hum and dictation take an optional `mode`, none meaning major; skills `degree.<d>.<mode>`.
- `selfGraded: true` has `grade` return null. The prompt waits for `reveal()` in the hook, and test-outs, tests and re-tests
  (`testTemplates`) leave the kind out.
- `testOut: false` keeps a template out of test-outs, which ask `testOutTemplates` in `src/progress/testOut.ts`.
- Silent kinds: note-name and key-signature.

## Notes and keys

- **`note-name`**: name the marked key (silent, theory).
- **`compare`**: higher or lower.
- **`step-size`**: half or whole. Feedback names the step on neighbouring letters (`stepNames`): G to F♯, never G to G♭.
- **`key-signature`**: name the major key of a signature (silent, theory). `mode: 'minor'` names the minor key, its
  explanation naming the relative major.

## Degrees

- **`degree-id`** (`exercises/degreeId.ts`): feedback resolves 2–4 down and 5–7 up to home, but 5 falls straight to 1 while
  6 and 7 aren't among the choices. `voice: 'bass'` plays the note from a bass home in MIDI 40–51 (`bassHome`), between the
  cadence's bass and its chords, under the cadence; skills `bass.<d>.major`.
- **`hum`** (self-graded): hum the asked degree, then Reveal plays the target. The answer is the grade
  `nailed`/`close`/`missed`, logged as `correct: null` + `selfGrade`, weighing 0.5 in mastery; skills `degree.<d>.major`.
  With `anchor: true` it hums the anchor itself (no cadence, key `-`, piano; skill `anchor.recall`, theory).
- **`tonic-name`**: name home's letter after a cadence in a random key, on a silent one-octave keyboard. The answer is the
  pitch class `C`/`C#/Db`…; feedback plays home at the anchor plus the counted distance (`fromAnchor`, −5…+6), then the
  anchor; skill `anchor.tonic-name`, `testOut: false`.

The learner's anchor is `src/lib/anchor.ts` (per user `tonic.anchor.<userId>`, `{ midi, label }`, default A4 = 69), chosen on
the `anchor-picker` lesson page (`components/AnchorPicker.tsx`, also in Settings). `usePracticeSession` writes it into those
templates' params as `anchorMidi` when it builds the questions, so the log records which anchor was asked.

## Dictation

Write a 3–16 note phrase heard after the cadence by degree, in slots filled from the degree pad.

**Answer and feedback**

- The answer is the degrees joined by `-`, whatever octave each sounds in; right only when all match.
- `align()` lines the answer up with the phrase by edit distance, a missed or extra note costing two wrong notes (a tie goes
  to the place-by-place compare). So `compare()` marks each written note, and one missed note padded at the end of a long
  phrase marks only itself, while a shifted guess is compared place by place (1234567 for 4312345 is 0 of 7, not 5).
- The feedback shows a missed note as an empty slot of its own. After Check the slots go compact, 26 px on a phone in one
  full-width wrapping row, so 16 notes plus a missed one fit two rows on an iPhone SE. A phone or a short screen (a phone on
  its side) hides the disabled pad then, and the heading puts "it was" and the phrase, a span per note, on its own line.
- The phrase's low and high notes (`noteOctave`) get a dot under or over the badge (`DegreeBadge` `octave`; your right notes
  too, never your own entries while answering) and a mark in "it was …" (`OCTAVE_MARK`, read "low 5", "high 1" by `Spoken`).
- `phraseOf` plays a written answer with each degree in the octave nearest the phrase note it lines up with. The pad previews
  a degree in the octave nearest the note at the slot being filled (`AnswerPad` `near`).

**Generator** (v5, `test/fixtures/dictation-v5.json`): a weighted walk over scale positions from the 5 below home to the 3
above the high 1 (`PHRASE_RANGE`).

- Steps are about 65% of moves in long templates and 40–58% in short ones. Few repeats (none in templates of up to 5 notes,
  unless nothing else fits), never one note throughout.
- Leaps lean to 1/3/5, 7 to the high 1 (a leading tone only, not minor's ♭7) and 4 to 3. Seldom straight back to the note
  before last (so few A-B-A-B rocks; a tendency may still resolve once after a neighbour, 1-7-1).
- A set of three degrees or fewer is heard whole when the phrase has room.
- The last note comes mostly by step (in the template's own scale, so 6 to 1 in pentatonic). A phrase leaping to it is drawn
  again 75% of the time, 40% up to 5 notes, which keep their variety.
- A leap of a fourth or more mostly steps back, and a tendency tone seldom leaps away from its lean (4 up to the high 1).
- Below `melody.long`, no tritone leap (4 and 7 in major, 2 and ♭6 in minor).
- Phrases up to 5 notes end on 1, longer ones on 1 (60%) or else 3 or 5.
- `maxLeap` counts scale steps, so 7 to the high 1 is one.
- The template picks its skill, `melody.short|medium|long|pentatonic` (short 4–5 notes). The schema checks its length band and
  that every degree is within `maxLeap` of the next.

## Chords and progressions

- **`chord-id`**: one chord of `chords`, any `ROMANS`, after the cadence of the optional `mode`. Buttons show `romanLabel`;
  feedback lights by place, the chosen chord then the right one, as `SOUND.lit` gets the chosen answer.
  - Skills are `chord.<numeral>.<mode>` from `chordSkill`: lower case, a flat as b, ° dropped (`chord.bvii.major`,
    `chord.vii.major` for vii°), and i/iv `-minor` where the mode's own I/IV is major (`chord.iv-minor.major`). So minor's I
    and i are one skill, and the schema rejects both in one template.
- **`triad-quality`** (`exercises/triadQuality.ts`): one root-position triad of `qualities` on a random root in the register,
  its root, third and fifth 0.4 s apart, then held with the bass an octave below. No key context (empty context, `tonicMidi`
  null, so no Play tonic). Buttons Major/Minor/Diminished/Augmented on M/N/D/A, skills `triad.<quality>`; feedback plays the
  chosen quality, then the right one, on the same root.
- **`progression-id`** (`exercises/progressionId.ts`): name a progression of `PROGRESSIONS[set]`, every choice four chords.
  - `loops`: `axis` I–V–vi–IV, `axis-vi`, `doo-wop`, `fifties-ii`, `three-chord`. `cadences`: I–IV then `authentic` V–I,
    `plagal` IV–I, `half` ii–V, `deceptive` V–vi. `borrowed`: `mixo-vamp`, `minor-iv`, `aeolian-climb`.
  - A random major key (home E3–D♯4, 52–75, as modulation) and a bpm from `bpm`, then the engine's `arrangement` in `style`
    with no melody (loops twice), all in the prompt with no cadence first, the drums the same whatever the answer.
  - Skills `progression.<id>`, `cadence.<type>`. Buttons show the numerals joined by en dashes (each numeral padded evenly,
    so "I–V" has even gaps) and a name, keys 1–n. In the guided round a tap plays that progression ("Play"). Feedback plays
    the chosen one then the right one, lighting each numeral by place.
- **`modulation`** (`exercises/modulation.ts`): `moves` of `up-half`, `up-whole`, `to-relative-minor`, `up-fourth`.
  - A random major key (home E3–D♯4) and a bpm from `bpm`, then four bars of I–IV–V–I in it and, a direct change with no
    pivot chord, four bars of the new key's I–IV–V7–I (its V with the ♭7 added, the new key's 4, so up a fourth is not heard
    as IV of the old key; `MODULATION_RANGE`; `modulationTarget`: +1, +2, +5 half steps major, or −3 minor, so i–iv–V–i).
    The same band, seed and length whatever the move, no melody, all in the prompt.
  - The answer is the move, skills `modulation.<move>`, in test-outs. Buttons Up a half step / Up a whole step / To the
    relative minor / Up a fourth, keys 1–n. A practice tap plays that move (its "Play" hint gone once answered, as in
    progression-id); Play tonic plays the first home.
  - Feedback names the move mid-sentence ("it was up a fourth") and both keys ("From C major to F major",
    `modulationNames`): the new key on the letter the interval reaches (F major up a whole step G major, B up a whole step C♯
    major), up to seven sharps or flats. Past that the first key takes its other name: F♯ up a whole step is "G♭ major to A♭
    major". A half step keeps to six at most, else each key keeps its usual name (B♭ to B, D♭ to D).
  - Feedback plays the first home then the chosen move's new one, and when wrong the first home and the right new one.

## Modes: `mode-id` (`exercises/modeId.ts`)

Is it major or minor, or another of `modes`: a random tonic and mode, all of it in the prompt so it always plays.

- `material: 'cadence'`: that mode's cadence, then its home chord held.
- `'phrase'`: a 5–8 note line from 1 to 1, moving at most two scale steps (6 and 7 may sit below home), holding 3 (and 7 with
  Mixolydian, 6 with Dorian in `modes`) over a low drone on home.
- `'arrangement'` (not in content yet; home in 52–75, as the other band material): a 4-bar pop loop of the mode's own move,
  I–IV–V–I (minor i–iv–V–i), Mixolydian I–♭VII–IV–I, Dorian i–IV–i–IV, all with the same timing. `triad`'s qualities, chords
  and melody on the question's timbre, the melody 1-3-5-3 4-6-4-6 5-2-5-2 3-2-7-1, Mixolydian with its own, 1-3-5-3 4-♭7-4-2
  6-4-1-4 3-2-♭7-1.
- The answer is the mode, buttons Major/Minor/Mixolydian/Dorian on M/N/X/D; feedback plays it in the chosen mode, then the
  right one. The coach cue is the ♭7 for major vs Mixolydian, the 6 for minor vs Dorian, else the third.
- `modeSkill` gives one skill per taught pair: `mode.major-minor`, `mode.mixolydian` (major vs Mixolydian), `mode.dorian`
  (minor vs Dorian), any other set `mode.modal`.

## Rhythm: `tap-beat` (`exercises/tapBeat.ts`)

- A seeded groove of `bars` bars: bar 1 a count-in of clicks, then a kick on 1 and 3, a click on every beat and a melody in
  two-bar phrases ending on 1 or 5 in a random key; in a phrase's second bar only its last note is 1 or 5. One `play()` mixes
  them, percussion by a per-event `voice`.
- Levels: kick 0.55, beat 1's click 0.6 and the others 0.375, about 4 dB under it as beat 1's cue, so the groove peaks under
  the 0.8 knee. A level change needs no new generator version.
- `groove: 'arrangement'` (none or `'click'` is the above) keeps the count-in and plays the engine's pop I–V–vi–IV
  `arrangement()` in the key (home in 52–75) from bar 2 instead: no melody, so not with `phrase-end`; 60–140 bpm; the same
  targets, skill `rhythm.<target>-band`.
- Targets `beat`, `downbeat` (beat 1 from bar 2) and `phrase-end` (each phrase's last note), skills `rhythm.<target>`;
  `testOut: false`, as timing needs a calibrated device.
- No Play tonic, coach line about home or key line: timing is the question.

**The take** (`tap-beat/TapAnswer.tsx`; context and prompt are empty)

- Calibration first when the device has no tap offset, then Start. Taps by pointerdown or Space on the audio clock; Replay
  starts over. It answers once with `"<hits>/<targets> x<extra> <median>ms"`, scored with the offset (count-in taps not
  scored). Tap-to-continue waits 1 s after a take.
- Right at ≥ 80% hits, extra taps ≤ max(1, 15% of targets) and |median| ≤ 60 ms.
- While a device calibrates (`useTapOffset` null) the guided line is about calibrating, and the calibration counts the clicks
  ("3 of 12").

**The result**

- It says which way the taps lean: "right on time" within 20 ms, "mostly a little early/late" up to 60, past that how many ms
  and which way to lean. The heading reads "Your answer: ✓ Correct".
- Past the window, a steady lean is coached in place, "steady but about 0.2 s late", with Recalibrate there (the calibration
  inline, then "Calibrated for this device"). Steady is `takeLean` in the engine: 80% of targets within almost half a beat,
  median over 120 ms, their median absolute deviation within 60 ms, so a drift isn't "steady".
- Practise again offers a practice take of the same groove (the tap area at full width), never answered, so a question keeps
  one logged answer. A scored question says so next to the button; a practice round's header already says nothing counts. Then
  "Practice take: that would pass. …" or "…: not a pass yet. …".
- While it (or a calibration) runs it marks itself `data-busy`, and the player ignores continue and hides its line
  (`group-has-[[data-busy]]/player`).
