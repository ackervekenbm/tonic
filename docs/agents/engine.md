# Engine (`packages/engine`)

Music theory, seeded exercise generators, mastery, rhythm, band loops, the Web Audio engine and the key analyser. The
exercise kinds are in [Exercises](exercises.md).

## Theory (`theory.ts`)

- Modes: `major`, `minor`, `mixolydian`, `dorian` with `MODE_OFFSETS`, `KEYS`/`MINOR_KEYS`. `scaleOf` spells minor by
  `MINOR_SPELLING` and the modes by their parent major. `degreeLabel` gives `♭3`.
- `keyRelation(a, b)`: `'relative'` | `'parallel'` for major and minor only, null otherwise, modes included.
- One cadence per mode, voice-led (common tones held, upper voices near home, the bass on the roots): I–IV–V–I,
  i–iv–V–i, Mixolydian I–♭VII–IV–I, Dorian i–♭VII–IV–i (not i–IV–♭VII, the relative major's ii–V–I).
  `cadence(key, tonic, true)` is Aeolian's own, i–♭VII–iv–i.

### Chords

- `ROMANS` = I ii iii IV V vi vii° bVII iv bVI i. Each is an absolute shape (`ROMAN_ROOT` semitones above home in major
  terms, `ROMAN_QUALITY`) whatever the mode, except I, IV and V, which `triad` builds from the mode's scale (minor's i, iv
  and harmonic V).
- `romanLabel(r, mode?)` shows ♭VII, vii° and the case as the chord sounds in the mode.
- `QUALITY_INTERVALS`: major 4+7, minor 3+7, diminished 3+6, augmented 4+8.
- `CHORD_ROMANS[mode]`: the numerals true in each mode, which the schema holds chord-id and arrangement examples to.
  Major all; minor I IV V vii° ♭VII iv ♭VI i; Mixolydian I ii IV V vi ♭VII iv i; Dorian I ii IV V ♭VII i.

### Generator versions

A generator whose questions change gets a new version, with a fixture that pins its questions: `degree-id-v2.json`,
`dictation-v5.json`, `progression-id-v2.json`, `tap-beat-v2.json` (in `test/fixtures/`). Current versions: degree-id, hum,
chord-id, tonic-name, progression-id, modulation and tap-beat 2, mode-id 3, dictation 5.

## Mastery (`mastery.ts`)

- `masteryOf`: the last 20 answers, 90% right. Ear skills also need `MASTERY_KEYS` = 4 keys and 2 timbres; `MasteryClass`
  `piano` skills (Notes & keyboard's higher or lower and steps, played on piano only) the keys alone.
- `passed`, and `mastered` also on `MASTERY_DAYS` (3) local days. Self-grades weigh 0.5 in accuracy.
- `localDay(ms)` takes the UTC offset that applied at that moment, so a clock change moves no past day. App code passes no
  offset (tests may pass a fixed one). Days follow the device's current time zone, so travel can still move one.
- It is not a lesson's progress (that is `lessonProgress.ts`, see [Web app](web.md)). Skills stay internal, for choosing
  questions and staging instruments, and for the later weak-spots view (#167).
- Home or fifth (`home-1-vs-5`) is a skill of its own, `home.1-vs-5` (`HOME_OR_FIFTH`, degree-id's optional
  `params.skill`: every answer counts for it, no `skillOf`).

## Rhythm and week

- `rhythm.ts`: the beat grid (`beatGrid`), tap scoring (`scoreTaps`) and tap calibration (`calibrateOffset`).
- `week.ts`: the week's days.

## Band loops (`arrangement.ts`)

`arrangement({ key, progression, bpm, bars, style: 'pop' | 'ballad', melody?, seed, tonicMidi, timbres? })`

- One chord a bar through `triad`; close-voiced chords (pop on every beat, ballad struck on 1 and 3 so a piano or pluck
  chord doesn't fade under the drums), kick/snare/hat, an optional melody a beat each.
- Bass roots are placed from home's bass (`loopBassHome`: the highest home at or below both home − 12 and MIDI 54, so
  40–51 for homes in 52–75) at their nearest −7…+4 half steps (`BASS_SPAN`: IV, V, ♭VI, vi, ♭VII and vii° below, ii and
  iii above). So ♭VI–♭VII–i climbs and IV–V steps up in every key; roots are 33–55, every one under the chords, and no
  loop's bass leaps more than a sixth.
- `bassMidi` overrides home's bass: modulation's new key moves it from the old by the change, so its bass reaches 30–56.
- Events carry `part` and `timbre` (piano unless `timbres` says otherwise) or a drum `voice`.
- The seed only varies hat velocities and a last-bar pickup.
- Levels are set so the chords sit about 3–5 dB under the drums. The render test, on the real piano samples, holds chords
  within 6 dB of the drums and a full mix under the 0.8 clipper knee: pop and ballad on every timbre from homes 52, 57 and
  63, the Aeolian-close ballad example, and the tap-beat click groove.

## Audio (`audio/`)

- Piano samples with a synth fallback, and an iOS-safe unlock. A failed load retries after 30, 60 and 120 s; after that the
  next `unlock()` or note starts over. Only the first load is state `loading`. The web app gives each file 60 s.
- `LEVEL` sets each timbre's peak so a cadence measures the same RMS (about −25 dBFS) on piano, synth, organ and pluck,
  within 2 dB in the render test.
- `'click'`, `'kick'`, `'snare'` (bandpassed noise plus a 180 Hz body) and `'hat'` (high-passed noise) are percussion
  voices for `play()`, not content timbres.
- `play` uses an event's `voice`, else its `timbre`, else the call's, so one call mixes parts.
- Every `play`/`playNow` voice goes through one limiter per context: a `DynamicsCompressor` at −3 dB, ratio 20, its makeup
  gain trimmed off, then a soft clipper linear to 0.8 and under 0.95. The drone and `attachMedia` keep their own path.
- `audioTimeAt(event.timeStamp)` puts a tap on the audio clock via `getOutputTimestamp`, falling back to `currentTime`
  when it is zero or over 1 s off. `outputLatency()` shifts visuals to when a sound is heard.
- `drone(pc, { gain })`: the root in octave 3 plus the fifth, 30 ms crossfade on `set`, stopped by its handle or `stopAll`.

## Key analyser (`analyser/`)

Pure TS, no DOM or Web Audio types, so it runs in a worker or Node.

- `chroma.ts`: 8192-point FFT at 11025 Hz, spectral peaks log-compressed into treble 65–2000 Hz and bass 40–260 Hz chroma,
  a ±50-cent tuning estimate.
- `profiles.ts`: Krumhansl, Temperley, Albrecht, pop; `DEFAULT_PROFILE` picked by the accuracy suite.
- `key.ts` (`analyseKey`): 15 s windows with a 5 s hop, tonic and mode separately; top 3 with a confidence, a smoothed
  timeline; `mirexScore`.
  - Mixolydian and Dorian only when they beat their parent by 0.02.
  - Dorian is named only if it also beats natural minor: minor's profile with the larger seventh weight on ♭7 (only
    Temperley's minor favours 7), so a natural-minor song's ♭7 alone never reads as Dorian. That only relabels it minor;
    the ranking keeps Dorian's score.
  - `clear: false` and `best: null` under 0.35, for near-silence or a flat chroma.
  - `onProgress` spans tuning, chroma and windows. `signal` is only checked per window, so cancel with
    `worker.terminate()`.
- `beats.ts` (`trackBeats`): spectral flux on 1024/256 frames, an autocorrelation tempo in 60–180 bpm with a log-Gaussian
  prior at 110, Ellis dynamic programming with tightness 100, weak beats at either end trimmed. Silence gives
  `{ bpm: 0, beats: [] }`.
