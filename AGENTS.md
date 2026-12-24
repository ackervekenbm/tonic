# tonic

An ear-training app: learn to hear the tonic ("home") and every scale degree
relative to it, in any key. Lessons teach the idea with playable examples. The
first course covers notes and the keyboard (note names, higher or lower, half
and whole steps); then Finding home plays a cadence to set the key, then a
note, and asks which degree it was. Runs on the home server for a few invited users, behind Caddy with HTTPS.

A pnpm monorepo (Node 22, TypeScript, ESM):

- `packages/shared` — zod schemas shared by API and web (`AttemptRecord`, the attempts batch).
- `packages/engine` — music theory (`theory.ts`; modes `major`, `minor`,
  `mixolydian`, `dorian` with `MODE_OFFSETS`, `KEYS`/`MINOR_KEYS`, `scaleOf`
  spelling minor by `MINOR_SPELLING` and the modes by their parent major,
  `degreeLabel` (`♭3`), a cadence per mode, voice-led (common tones held, upper voices
  near home, the bass on the roots): I–IV–V–I, i–iv–V–i, Mixolydian I–♭VII–IV–I, Dorian i–♭VII–IV–i (not i–IV–♭VII, the
  relative major's ii–V–I), generator versions bumped to the voice-led cadence (degree-id, hum, chord-id, tonic-name, mode-id 2, dictation 3, then 4 for its phrase rules; progression-id 2 for its range, and with modulation 2, mode-id 3 and
  tap-beat 2 for the band bass placed from home; fixtures
  `degree-id-v2.json`, `dictation-v5.json`, `progression-id-v2.json`, `tap-beat-v2.json`); degree-id, hum and dictation take an optional
  `mode`, none meaning major, skills `degree.<d>.<mode>`; chord numerals `ROMANS` = I ii iii IV V vi vii° bVII iv bVI i,
  each an absolute shape (`ROMAN_ROOT` semitones above home in major terms, `ROMAN_QUALITY`) whatever the mode, except
  I, IV and V, which `triad` builds from the mode's scale (minor's i, iv and harmonic V); `romanLabel(r, mode?)` shows
  ♭VII, vii° and the case as the chord sounds in the mode; `QUALITY_INTERVALS` major 4+7, minor 3+7, diminished 3+6,
  augmented 4+8; `CHORD_ROMANS[mode]` the numerals true in each mode, which the schema holds chord-id and
  arrangement examples to: major all, minor I IV V vii° ♭VII iv ♭VI i, Mixolydian I ii IV V vi ♭VII iv i, Dorian
  I ii IV V ♭VII i), the seeded RNG, exercise generators
  (`exercises/degreeId.ts`), the skill mastery measure (`mastery.ts`, `masteryOf`: the last 20 answers, 90% right, ear skills in
  `MASTERY_KEYS` = 4 keys and 2 timbres, `MasteryClass` `piano` skills (Notes & keyboard's higher or lower and steps,
  played on piano only) the keys alone, `passed`, and `mastered` also on `MASTERY_DAYS` (3) local days; self-grades weigh 0.5 in accuracy; a content test holds every skill
  to templates that can meet its rule). It is no longer a lesson's progress (see `lessonProgress.ts` in the web app):
  skills stay internal, for choosing questions and staging instruments, and for the later weak-spots view (#167). Home or fifth
  (`home-1-vs-5`) is a skill of its own, `home.1-vs-5` (`HOME_OR_FIFTH`, degree-id's optional `params.skill`: every answer counts for it, no
  `skillOf`)), the beat grid, tap scoring and tap calibration (`rhythm.ts`: `beatGrid`, `scoreTaps`, `calibrateOffset`), the week's days (`week.ts`), full-band loops
  (`arrangement.ts`: `arrangement({ key, progression, bpm, bars, style: 'pop' | 'ballad', melody?, seed, tonicMidi, timbres? })`,
  one chord a bar through `triad`, bass roots placed from home's bass (`loopBassHome`: the highest home at or below both
  home − 12 and MIDI 54, so 40–51 for homes in 52–75) at their nearest −7…+4 half steps (`BASS_SPAN`: IV, V, ♭VI, vi,
  ♭VII and vii° below, ii and iii above, so ♭VI–♭VII–i climbs and IV–V steps up in every key; roots 33–55, every one
  under the chords; no loop's bass leaps more than a sixth; `bassMidi` overrides home's bass, as modulation's new key
  moves it from the old by the change, so its bass reaches 30–56), close-voiced chords (pop on every beat, ballad struck on 1 and 3 so a piano or pluck chord doesn't fade under the drums), kick/snare/hat, an optional melody a beat
  each; events carry `part` and `timbre` (piano unless `timbres` says otherwise) or a drum `voice`; the seed only varies hat
  velocities and a last-bar pickup; levels set so the chords sit about 3–5 dB under the drums; the render test, on the real piano samples, holds chords
  within 6 dB of the drums and a full mix under the 0.8 clipper knee, pop and ballad on every timbre from homes 52, 57 and 63 and the Aeolian-close ballad example, and the tap-beat click groove under the knee) and the Web Audio
  engine (`audio/`: piano samples with a synth fallback, iOS-safe unlock; `LEVEL` sets each timbre's peak so a cadence
  measures the same RMS (about −25 dBFS) on piano, synth, organ and pluck, within 2 dB in the render test; `'click'`, `'kick'`, `'snare'` (bandpassed noise plus a 180 Hz body) and `'hat'` (high-passed noise) are percussion voices for `play()`, not content timbres; `play` uses an event's `voice`, else its `timbre`, else the call's, so one call mixes parts; every `play`/`playNow` voice goes through one limiter per context (a `DynamicsCompressor` at −3 dB, ratio 20, its makeup gain trimmed off, then a soft clipper linear to 0.8 and under 0.95), while the drone and `attachMedia` keep their own path; `audioTimeAt(event.timeStamp)` puts a tap on the audio clock via `getOutputTimestamp`, falling back to `currentTime` when it is zero or over 1 s off; `outputLatency()` shifts visuals to when a sound is heard).
  `analyser/` is the in-house key analyser (pure TS, no DOM or Web Audio types,
  so it runs in a worker or Node): `chroma.ts` (8192-point FFT at 11025 Hz,
  spectral peaks log-compressed into treble 65–2000 Hz and bass 40–260 Hz
  chroma, a ±50-cent tuning estimate), `profiles.ts` (Krumhansl, Temperley,
  Albrecht, pop; `DEFAULT_PROFILE` picked by the accuracy suite) and `key.ts`
  (`analyseKey`: 15 s windows with a 5 s hop, tonic and mode separately,
  mixolydian/dorian only when they beat their parent by 0.02 (Dorian is named only if it also beats natural minor, minor's
  profile with the larger seventh weight on ♭7 (only Temperley's minor favours 7), so a natural-minor song's ♭7 alone
  never reads as Dorian; that only relabels it minor, the ranking keeps Dorian's score), top 3 with a
  confidence, a smoothed timeline; `onProgress` spans tuning, chroma and
  windows, `signal` is checked per window, so cancel with `worker.terminate()`; `clear: false` and `best: null` under 0.35,
  for near-silence or a flat chroma; `mirexScore`). `test/analyser.accuracy.test.ts`
  renders 144 synthetic songs and holds MIREX ≥ 0.85 and exact tonic ≥ 90%;
  `pnpm test:analyser:songs <dir>` (`scripts/analyser-songs.ts`) is the local
  real-song report. `analyser/beats.ts` (`trackBeats`: spectral flux on
  1024/256 frames, an autocorrelation tempo in 60–180 bpm with a log-Gaussian
  prior at 110, Ellis dynamic programming with tightness 100, weak beats at
  either end trimmed; silence gives `{ bpm: 0, beats: [] }`).
- `packages/content` — courses, lessons and exercise templates as data
  (`courses/*.ts`: `notes-keyboard`, `finding-home`, `melody`, `minor-modes`, `chords`, `real-songs`, in that order in
  `index.ts`), validated by `contentSchema`; `contentVersion` hashes it. Lesson
  examples play `'cadence'`, `{ degrees }` (after a cadence, always rising),
  `{ phrase }` (a melody after a cadence in the order given, in the octave above
  home unless `octaves` (−1, 0 or 1 per note) moves a note, as dictation's low 5 or high 1; a content test holds every
  lesson whose dictation crosses home to an example that does, its caption saying "low 5", "high 1"; its badges show the notes in play order with those dots, each lit by its place,
  while a `degrees` example shows each degree once), `{ chords }` or `{ notes }` (fixed pitches);
  `degrees` and `phrase` take `tonic` (0–11) to play that one key instead of
  `keys` random ones (parallel and relative keys side by side); a `phrase` with
  `drone: true` plays over a held low home instead of a cadence (`natural: true`: after Aeolian's cadence, as on `degrees`), and `notes`
  take a held `chord`. `minor-modes.ts`
  (Minor & modes): mode-id major/minor on cadences then phrases, minor degrees
  (`degree.<d>.minor`, ear) and a minor hum, `minor-two-sevens` (pages only: the cadence's raised 7 against the
  scale's ♭7, by ear; the ♭7 steps down, 1 ♭7 ♭6 5, as a natural-minor `phrase`), relative keys (`minor-relative-parallel`, the old id of the lesson it was split from, so seen and
  done carry over) with `key-signature` `mode: 'minor'` (skill `theory.key-signatures.minor`), then `minor-parallel`
  (pages only: C major, its relative A minor and its parallel C minor side by side), minor
  pentatonic dictation (`melody.pentatonic.minor`, degrees 1 ♭3 4 5 ♭7, the
  blues ♭3 taught with a `notes` example), then the modes: `modes-aeolian` (pages
  only: natural minor with its own cadence, an example `{ cadence: true, mode:
  'minor', natural: true }`, also on `degrees`, plays i–♭VII–iv–i via the engine's
  `cadence(key, tonic, true)`, and ♭VI–♭VII–i as a minor ballad `arrangement`), `modes-mixolydian` and `modes-dorian` (degree-id
  1 5 ♭7 / 1 ♭3 6 in the mode, skills `degree.<d>.mixolydian|dorian`, and a
  phrase mode-id against the parent), `modes-which` (phrase mode-id with all four)
  and last the song-lab card. `modeSkill` gives one skill per taught pair:
  `mode.major-minor`, `mode.mixolydian` (major vs Mixolydian), `mode.dorian`
  (minor vs Dorian), any other set `mode.modal`.
  `chords.ts` (Chords & progressions): `chords-quality` (triad-quality major/minor,
  then all four, taught with `{ triad: { root, quality } }` examples), `chords-diatonic`
  (the `diatonic-chords` figure; chord-id I IV V vi, then with ii; iii and vii°
  only on the pages), `chords-loops` (progression-id loops: Axis, Doo-wop and
  Three-chord, then all five), `chords-cadences`, `chords-borrowed` (chord-id with
  ♭VII and iv, skills `chord.bvii.major`, `chord.iv-minor.major`, then
  progression-id borrowed; chord skills are shared across lessons, so a borrowed iv
  answered IV counts against `chord.iv.major` too, as any wrong chord-id answer counts
  against the chosen chord's skill), `chords-rhythm` (tap-beat `downbeat` with `groove:
  'arrangement'`, its own skill `rhythm.downbeat-band`) and the `which-loop` song-lab card. Every chord, quality and
  progression an exercise asks is played on its lesson's pages (a content test).
  `real-songs.ts` (Real songs, last): `real-workflow` (pages: loop → drone → hum home → mode → verify, the
  `full-workflow` card), `real-modulation` (a `{ modulation: { move, bpm, style } }` example per move, then modulation
  up-whole vs to-relative-minor, then all four; skills `modulation.<move>`), `real-transcribe` (a checklist page and the
  `find-notes` card) and `real-analyser` (when to trust the ear or the analyser, relative = same notes, different home,
  parallel = same home, different notes, verify by humming home over the drone; the `check-analyser` card).
  `loadContent` merges the course files in learning order: `notes-keyboard.ts`
  (note names, sharps and flats, higher/lower, half and whole steps), then
  `finding-home.ts`. Lesson order is the order `nextLesson` walks. Lesson
  examples play a cadence, degrees after a cadence (a rising line, so a 1 after
  7 is home an octave up; `voice: 'bass'` from the bass home, MIDI 40–51, as degree-id plays it), `chords` (any of
  `ROMANS`, each on its own after a cadence, its numeral lit as `romanLabel`), or fixed `notes`
  (midi, in pairs, on piano) or a `triad` (`{ root, quality }`, as triad-quality plays it) or a `groove` (`{ bpm, bars, arrangement? }`, a tap-beat groove
  on piano, `arrangement: true` the band groove, its count 1–4 lit) or an `arrangement` (`{ progression, bpm 60–140, bars 1–8, style: 'pop' | 'ballad',
  keys?, mode?, tonic? }`, the engine's full-band loop in `keys` random keys of `mode` or in `tonic`'s, each bar's
  numeral lit as it sounds in the mode: `i`, `iv`, `V` in minor) or a `modulation` (`{ move, bpm, style }`, the
  modulation exercise's clip from a random major key, on piano); a `tap-calibration` page calibrates taps (or shows the offset, with
  Recalibrate); a `song-lab` page (`task: 'find-home' | 'find-notes' | 'major-or-minor' | 'which-loop' | 'full-workflow' | 'check-analyser'`) is a
  "Try it on your music" card with the task and a link to the Song lab (not
  scored; it ends `home-1-vs-5`, `home-major-scale`, `mel-first-phrases`,
  `mel-longer`, `minor-song-lab`, `chords-song-lab`, `real-workflow`, `real-transcribe` and `real-analyser`); a `keyboard` figure is an explorable on-screen
  keyboard (`lit` outlines keys; its black keys named, both spellings stacked: `Keyboard`'s `blackNames`), `major-scale` the same with C major lit and
  its W-W-H-W-W-W-H steps as a caption, `minor-scale` A minor (W-H-W-W-H-W-W),
  `circle-of-fifths` the twelve keys, `diatonic-chords` (`components/DiatonicChords.tsx`)
  C major's I ii iii IV V vi vii° with their qualities, each a button that plays it, listed in its caption.
  Ids are lower-case slugs, numerals too (`chord.iv.major`, `home-i-iv-v`).
- `apps/api` — Hono server: Better Auth (email + password, **sign-up
  disabled**; users come from `src/cli.ts create-user` (locally `pnpm user:add`, with `pnpm start` and
  `pnpm user:password` in `scripts/local.mjs`; `create-user` and `reset-password` never take a password: they set a
  random one nobody knows (`unknownPassword`) and print a one-time `BASE_URL/set-password?token=…` link,
  `passwordToken` in `auth.ts`: Better Auth's own `reset-password:<token>` verification row, 7 days, only a user's
  newest one works, posted to its `/reset-password` by `routes/setpassword.tsx`, a page outside the shell like
  `/login`; `TONIC_PASSWORD` sets a known password instead, for tests and scripts; `request-password-reset` stays off,
  there is no mail; `reset-password` also signs out every device and removes the passkeys; PGlite in `.data/db`, the auth secret made once in `.data/secret`); the passkey plugin
  stores WebAuthn credentials in the `passkey` table, rpID = `BASE_URL` host,
  and only a signed-in user can add one; bodies on `/api/auth/*` ≤ 64 KB, as anyone can post there), Drizzle on Postgres
  or PGlite (`DATABASE_URL=postgres://…` or `pglite://<dir>`, for one process at a time: `<dir>.lock` holds its pid and `createDb` refuses a folder in use), the attempts
  sync routes, the songs routes (`routes/songs.ts`, table `songs`: per user and
  fingerprint only `title`, `verified_key` and `updated_at`; `GET /api/songs`,
  `PUT /api/songs/:fingerprint` with a strict `SongPut` body ≤ 1 KB that keeps
  the newer `updatedAt` and returns the stored row, a stamp over 5 min ahead
  pulled back to now; `DELETE /api/songs/:fingerprint`), and the built web app (`static.ts`: `index.html` no-cache,
  assets immutable; everything else, `sw.js` included, no-cache). Entry `src/server.ts`; env checked by `serverEnvError`
  (`BASE_URL` must be https unless its host is `localhost`/`127.0.0.1`).
  Passkeys check the `BASE_URL` origin, so to try them in dev use the built
  server (`pnpm build` + the API) or set `BASE_URL` to the Vite origin.
- `apps/web` — React + Vite, TanStack Router, Lingui (`pnpm --filter @tonic/web
  extract` after changing UI text; `--clean` drops messages no longer in the code; the catalog keeps each message's files but no line numbers, `lineNumbers: false` in
  `lingui.config.ts`, so it only changes when messages do), Tailwind tokens. Attempts are written to a
  per-user IndexedDB log first and synced to the API (`src/sync/`; records the server rejects on their own are set aside, `synced: 2`, and counted in Profile → Account); progress is
  computed on the device from that log (`src/progress/useProgress.ts`). Profile shows it from the same log (every lesson per course, folded, with Learn's ring and status line from `components/LessonStatus.tsx`; no skill rings; `src/progress/history.ts`: practice calendar (`components/PracticeCalendar.tsx`: from the week of the first answer, 4 to 12 weeks, fixed-size
  cells with month and Mon/Wed/Fri cues, each day's count its tooltip, one picture for assistive tech described by
  "Practised on n days in the last w weeks."), weekly accuracy; Sign out next to the email; Account; Credits) and links to Settings, a route of its own (`/profile/settings`, `routes/settings.tsx`, so the avatar and Profile stay active there; Account stays on Profile with the email and Sign out, as it is about who is signed in, while Settings are this device's: note names, appearance, anchor, tap calibration) with device settings in localStorage (`src/lib/theme.ts`, key `tonic.theme`, applied before first paint by `public/theme-init.js`). Profile → Account has Change password (current and new, `authClient.changePassword` with `revokeOtherSessions`, rate limited to 5 a minute) and lists, adds and removes passkeys, and `/login` offers "Sign in with a passkey" (`passkeyClient` in `src/lib/auth.ts`, both only when the browser has `PublicKeyCredential`). Before the first question with sound on a device the full `SoundGate` shows `components/AudioCheck.tsx` (a C-major chord, "Did you hear a chord?"); "Yes" sets the flag, `lib/audioCheck.ts`, key `tonic.audioChecked`. Silent kinds (`isSilent` in `usePracticeSession.ts`: note-name, key-signature) skip the gate and the check; their `answer()` (a tap or a key) unlocks sound for the feedback. Tap calibration, `components/TapCalibration.tsx` (12 clicks at 90 bpm, tap area or Space, scored from the 5th: a tap counts within −50…+400 ms of its click (of two, the one nearest it), the offset is the median, needs 6 hits), is asked only where rhythm needs it: `rhythm-beat`'s calibration page and `TapAnswer` on a device with no offset. The offset is `lib/tapOffset.ts` (`getTapOffset`/`setTapOffset`, key `tonic.tapOffsetMs`, per device), also set from Settings → Audio → Calibrate taps. Wherever an offset exists the app says "Calibrated for this device" with Recalibrate, never the raw ms (the calibration's own result names how far before or after the click). `src/progress/seen.ts` tracks lessons seen
  per user (localStorage, or the lesson has a run of its own); unseen lessons open the lesson
  page first. **A lesson's progress** (`src/progress/lessonProgress.ts`): learn (the pages) → practice → test → re-tests →
  mastered. Every answer carries `params` `run` (one id per run), `runKind` (`practice`, `test`, `retest`, `review`),
  `lesson` and `runSize`; `runsOf` groups them (a run is `complete` at its size; passed at 9 in 10 of its graded answers,
  never a practice run) and `lessonProgress` walks a lesson's runs to a `step` (`not-started`, `practising`, `passed`,
  `mastered`, `done`) with `recent`, `ready`, `retestsDone`, `due` and `nextDay`; answers without run tags count for
  nothing (progress restarted when this shipped). `useProgress()` (`progress/useProgress.ts`) gives
  `{ lessons, runs, attempts, today, loaded }`, recomputed at local midnight and when the app returns to the foreground
  (one timer and listener, `today`; `loaded` waits for the first pull). Practice (`/practice/$lessonId`, `PracticeRun`
  in `routes/practice.tsx`): rounds of `PRACTICE_SIZE` = 10 questions that never count, never a pass; the first round
  (no complete practice run yet) is guided, with coach lines and a tap that previews instead of answering, a later one
  not; its summary offers Take the test (primary once `ready`: the last 10 graded practice answers 9 in 10, and where
  the test plays other instruments, one of them among them; "Take the test anyway" before) and Practise again. Practice
  stages instruments per lesson (`runPlan`, `lessonStaged`, `restage` in `practice/plan.ts`): a round plays piano until
  the lesson's last 10 graded practice answers have 8 right, then every timbre each template offers (piano-only templates
  stay on piano), so a lesson's first round is piano only and a strong one brings the others into the next; within a
  round `restage` draws the remaining questions again from their seeds once that rule holds over the earlier answers
  and this round's together (`earlier`, fixed when the round starts). `stageTimbres`/`stagedTimbres` (per skill, from
  the whole log, and `restage` without `earlier`) are Skip ahead's staging. A round's guidance and staging, and a
  check's kind, follow the log until the run's first answer (a pull may land after `loaded`), then hold
  (`PracticeRun`'s `onAnswer`). The lesson page's actions follow `lessonProgress`: "Take the re-test" / "Take the
  review" first when `due`; before the pass "Take the test" (first with "Ready for the test? …" once `ready`, else next
  to Start practice); after the pass, or for a hum-only lesson, Start practice only. A lesson whose course was skipped
  ahead counts as seen for Practice and its checks (`isLessonSeen`). A passed test says "Next lesson open: <title>."
  and "Re-test from tomorrow."; the ✕ is named "End practice", "End test", "End re-test" or "End review". The tab bar is
  away while a run asks questions and back on its end screen (`EndNav`, also when nothing is due). A test
  (`/test/$lessonId`, `routes/check.tsx`, `runPlan` in `plan.ts`): `testSize` = 20 questions of the lesson's graded
  templates, or fewer where those ask fewer (dictation, tap-beat and cadences: 10); self-graded hum is left out; every
  instrument; keys spread (`spreadKeys`: at least 4 distinct, none twice in a row); 9 in 10 passes and opens the next
  lesson, a miss never locks anything (Practise, or Try again). Then two re-tests of `CHECK_SIZE` = 10 questions
  (`RETEST_GAPS` 1 then 3 days: from the next day, then 3 days after the first re-test's pass; 9 of 10): the lesson is
  mastered, and reviews follow at `REVIEW_GAPS` 14, 30 then every 60 days; a missed re-test or review comes back the next
  day. A passed lesson with nothing due shows "Passed. Re-test opens on <weekday>." instead of a test that wouldn't count
  (a review, weeks away, by its date; `NothingDue`). A hum-only lesson (nothing graded) is done after one complete practice round; a theory-only lesson, once
  read (seen, or the next lesson with a test passed); a course tested out marks its lessons passed that day. `isPassed` (step passed, mastered or done) is what
  opens the next lesson (`nextLesson`: the first not passed). Learn folds courses (the next lesson's open, `n of m done`), each lesson card one link
  to its page with an h3 title, the next lesson marked "Up next" (none once every lesson is passed), a ring and a status
  line from `components/LessonStatus.tsx` (`LessonRing`, `LessonStatusLine`, shared with Profile): "Not started", "Practising
  · n of your last 10 right", "Passed · re-test from tomorrow" / "· re-test due" / "· n of 2 re-tests done · next on <day>",
  "Mastered" (· review due), "Done" (hum-only); a theory-only lesson says "Read" / "Not read yet", ring and line alike. A failed test-out lists the lessons its misses came from. A course can be skipped by a test-out ("Skip ahead" in the UI: Learn's button, Today's "Already know …? Skip ahead",
  "Skipped ahead" on a passed course; code, route and `params.testOut` keep the old name)
  (route `/test-out/$courseId`, full-screen like the player, linked from Learn, and from Today once the learner practises a later course):
  20 questions whose attempts share one `params.testOut` id; `src/progress/testOut.ts` derives the
  tested-out courses (90% right) from the attempts log, and their lessons count as passed. Test-out
  answers carry no run tags, so they never start a lesson. Today opens with a greeting by first name for the time of day on the device's clock (`greeting` in `routes/today.tsx`: "Up late, Bram?" 0–5 h, then good morning 5–12 h, afternoon 12–18 h, evening 18–24 h; "Good morning." without a name), where a "Today" label used to be. Until the learner's first answer is logged (`attempts` empty), Today is a welcome instead: "Welcome to Tonic.", two lines on what Tonic teaches and how a lesson goes (explanation, practice rounds that don't count, a test), and one row, the first lesson's title over "Start the first lesson" (its page) or, once seen, "Continue the first lesson"; no week line yet. Otherwise Today is `todayList` (`lessonProgress.ts`): one list of identical rows (`Row`: the title, what it is under it, a round arrow; the whole row is the link, named "<title>, <what>"): every due re-test or review, oldest first ("Re-test · 10 questions", to `/test/$lessonId`), then the next lesson's next step, "Read" (unread), "Practise" or "Test" (once `ready`), then "Already know this? Skip ahead" under a course's title when offered; its week line says "Practised n days this week" (no weekly target: gamification, if any, comes later).
  The logo (a ringing tuning fork) is `scripts/icon.svg`; `node scripts/icons.mjs` renders it to
  `public/favicon.svg` (also the `Wordmark`'s mark), the PWA icons and `icons/apple-touch-icon.png`, and
  `scripts/banner.html` to the README's `docs/banner.png`; the outputs are committed.
  An installable PWA (`vite-plugin-pwa` in `vite.config.ts`, off in `vite dev`):
  the service worker precaches the app shell, caches `/samples/` on first play
  and never caches `/api`. `src/lib/persist.ts` asks once per device for
  persistent storage when the first run (a practice round or a check) reaches its summary.
  After a deploy, `src/lib/staleBuild.ts` reloads once when a lazy chunk of
  the running build is gone (`vite:preloadError`). Offline (the browser says so, or the last sync request failed:
  `useSync` returns `{ pulled, offline }`), the shell header shows a calm "Offline" chip with the count of unsynced
  attempts (`unsyncedCount`) and dirty songs. Offline, the
  session check fails, so `useSession` (`src/lib/auth.ts`) falls back to the
  last signed-in user kept in localStorage (id, email, name; never a token); a
  401 or a signed-out answer still signs out. A sign-out that cannot reach the server sets `tonic.signOutPending`;
  `useSession` then reports signed out (never the fallback user) and retries it once per mount when online.
  `src/songs/` is the Song lab's device-only library: songs the learner opens
  (≤ 50 MB checked before reading, then fingerprinted: a file already stored is
  not decoded again; `decode.ts`: ≤ 600 s, refused by the header's length before decoding where that can be trusted (an MP3 only over 24 MB, as its header may be a guess), decoded to mono at 11025 Hz in an
  `OfflineAudioContext`, or at 22050 Hz halved where older WebKit refuses
  11025; `SongError` `too-big`/`too-long`/`unreadable`; `peaks()` gives 600
  min/max pairs for the waveform) live in the per-user IndexedDB
  `tonic-songs-<userId>` (`store.ts`, store `songs`, keyed by `fingerprint.ts`'s
  SHA-256 of the bytes, with the original file Blob). Audio never goes to the
  server or the service-worker cache. The song page (`/song-lab/$fingerprint`,
  `routes/song.tsx`) streams the Blob through an `<audio>` element on an object
  URL, routed into the app's AudioContext with the engine's `attachMedia`
  (`useSongPlayer`: `preservesPitch`, so `setRate` slows down without
  changing pitch; `setLoop` wraps in the rAF tick); leaving the page pauses,
  detaches and revokes the URL. `components/Waveform.tsx` is the seek slider
  (drag, arrows ±5 s, PageUp/PageDown ±30 s), with optional A/B loop handles
  (each a slider). Analysis runs in `songs/analysis.worker.ts` (request
  `{ id, kind: 'beats' | 'key' | 'both', samples, sr }` with the samples
  transferred; response `{ id, result: { beats } | { key } } | { id, progress }
  | { id, error }`, `both` sending the beats first, the key's progress once
  per percent); `useAnalysis` decodes with `decodeSong` once per visit and
  sends one request for whatever the record lacks, keeps `beats`/`bpm` and
  `key` (the `KeyAnalysis`: top 3 and the timeline) on it (`updateSong`),
  terminates the worker on leaving or a song change and drops replies for any
  other id. "Find the key" (`songs/FindKey.tsx`) asks home (a C4–B4 keyboard,
  played on press; the pick moves a running drone) and Major / Minor / Not
  sure (plus Mixolydian / Dorian once `modes-which` is seen, any `mode.modal`
  attempt (Which mode? or a test-out; not the pair skills) is logged, or the verified key is modal; until then the
  note names the Minor & modes course by its title, and the analyser's keys and timeline are folded by `foldModes`
  (`songAttempt.ts`): Dorian as minor, Mixolydian as major) before showing anything from the analyser; after Check it says "Likely
  A minor; could be C major, its relative major: same notes, different home." (runner-up from 0.15; "its parallel
  major/minor: same home, different notes." for the same home, by the engine's `keyRelation(a, b)`: `'relative'` |
  `'parallel'` for major and minor only, null otherwise, modes included; plain "could be E minor" else) or "No clear key", with the
  timeline as a strip plus a text list, and waits ("Still listening…",
  progress indeterminate until the worker reports) if it isn't done. The
  reveal is one always-mounted `role="status"` region; Check focuses it and
  Try again focuses the home keyboard. Without a verified key the learner self-grades; with one
  (`verifiedKey`, `A:minor`, set by "Mark … as verified" after grading only
  when the song has none, null once cleared; the list only says "Key
  verified", never which) Check is auto-graded (home must
  match, and the mode exactly unless Not sure). Each Check logs an `AttemptRecord`
  (`songs/songAttempt.ts`): template `song-find-key`, skill `song.tonic`
  (theory, declared in `finding-home.ts`; no template, kind or lesson, so
  Today, reviews and test-outs never ask it; Profile lists it only after a
  song attempt), `seed: 0`, `key`/`answer`
  `A:minor` or `A:?`, `timbre: 'song'`, `params: { song: <fingerprint 16 hex>,
  mode, verified, verifiedKey? }`, never anything from the audio. The song page offers a loop (Set A/B snapped
  to the nearest beat, "Snap to beats"), speeds 100/85/70/50% (`setRate`), a
  first-use explanation each for the tools and Find the key
  (`tonic.songTools.intro`, `tonic.findKey.intro`; one intro at a time, the first not yet dismissed in page order (tools, key, notes), never switched by a tap, so
  nothing moves under a finger (checked in `e2e/practice.spec.ts`); the checked mode pill stays full accent with a tick) and a drone
  (`components/DronePicker.tsx`: engine `drone(pc, { gain })`, root in octave 3
  plus the fifth, 30 ms crossfade on `set`, stopped by its handle, `stopAll`
  and leaving the page). "Find notes" (`songs/FindNotes.tsx`, its own
  first-use explanation `tonic.findNotes.intro`) takes the song's key from
  the verified key, else the learner's last `song-find-key` answer for it
  (`A:?` as major), else asks to find the key first ("Go to Find the key"
  focuses that heading; the intro waits for a key), in that key's mode (major,
  minor, Mixolydian or Dorian: its degrees, cadence and flats). Its `AnswerPad` (`compact`,
  piano, home in G3–F♯4) plays each degree on press over the song and appends
  it to a slot row (≤ 16, the count announced; Backspace, a key only from the
  panel or the page body, Clear, Play/Pause the song, and "Play my notes",
  which pauses the song, then plays a cadence and the notes 0.5 s apart); the
  notes are kept as `notes` on the song record, never synced. An answer just checked in Find the key (`onCheck`, Not
  sure as major) is its key at once, before it is self-graded or logged. The song page has no sound pills: any tap on
  it unlocks audio (as lesson pages do), Space unlocks then plays, and "Play my notes" waits for the unlock (a `gen`
  guard drops a stale play). Picking a file in the Song lab stores it (or finds it already stored) and opens its
  page; the list states the formats and limits. The title is a framed field with a pencil. `AnswerPad`
  ignores keys typed into a text field (`isTyping`).
  Song sync (`src/sync/songs.ts`) sends only `title`, `verifiedKey` and
  `updatedAt` (set on rename and verify/clear; a newly opened file has
  `NEVER`, the epoch, so it never overwrites another device's title or key).
  `pushSong` PUTs a record whose `updatedAt` is past its `syncedAt` after each
  change; `syncSongs` on Song lab open pushes every such record, then GETs the
  list: a newer server row wins (title and key together), rows without a file
  here go to the `remote` store and show as "Saved in your account: open the
  file here to use it" ("Forget this song" deletes it on the server), and opening
  that file takes its title and key. The list's Delete (this device) first
  tries to push an unsent change and keeps the server row; the song page's
  "Remove from your account" deletes the server row and the file here
  (devices that have the file keep their copy and may push it back on their
  next change). One song the server rejects doesn't stop the others or the
  pull; a PUT answered with our own title and key adopts the server's
  stamp (a clamped clock). Offline, pushes wait for the next open; a 401 fires `tonic:unauthorized`, which the shell signs out on.
  `components/Keyboard.tsx` is the on-screen piano (names, degrees, lit and marked keys; a pressed key outlined in the accent for `NOW_DURATION`, the engine's `playNow` length, and a 10 ms `navigator.vibrate` where the browser has it, so not on iOS; at least 2.5rem a white key, so one octave fits a phone without scrolling; real piano colours, `--color-key-white`/`--color-key-black`, in both themes; its own stacking context, so keys never cover the tab bar; a lit white key is outlined below the black keys only; it centres the marked or `scrollTo` key by setting its own scroller's `scrollLeft`, never `scrollIntoView`, which also scrolled the player overlay, and `contain-inline-size` keeps its keys from widening a grid it sits in; read-only, the marked key is named by its place among the black keys, "Marked key: white, between the two black keys", never its letter). A keyboard wider than its column (C3–B4 on a phone) shows a small chevron chip at the edge where keys are cut off (`data-edge`, no mask; below the black keys and above
  the names, a tap scrolls that way without taking focus from a key; on its scroller
  `data-fade`, kept current on scroll, by a `ResizeObserver` and when `from`/`to` change), and `label` names its key group where a page has two (the Song lab's "Drone note" and "Home"). Lesson examples and keyboard figures need no sound pill: an example's Play unlocks audio and plays once the sounds are in (showing "Loading sounds…"; a later Play or leaving the page cancels it), then reads Stop, outlined in the accent, until the sound has died away (`playExample`'s `onEnd`), and any tap on the page unlocks it (pointerdown and click). No page keeps a sound pill: `AnchorPicker` unlocks on any tap and its Play waits for the unlock, and `TapCalibration`'s Start unlocks audio and schedules the clicks only if the engine is then `ready` ("Loading sounds…" meanwhile, Start still tappable, since `unlock()` is safe to repeat); an unlock that leaves the context interrupted, or sound leaving `ready` mid-run (which stops the run), shows "Sound paused — tap Start again". The ♭ ♮ ♯ glyphs, which Inter lacks, come from a Noto Music subset (`public/fonts/noto-music-accidentals.woff2`, OFL, `NotoMusic-OFL.txt`) by `unicode-range` in the sans stack, scaled 125%, with no weight range so bold text synthesises a bold one. The player handles Enter/Space (check), Space (Replay), T (Play tonic) and Enter in the feedback (continue) once in `Player`, ahead of the answer UIs' own keys, and `PracticeRun` takes Esc as ✕ (not from a text field, an open dialog or a key already handled); the continue line says "Tap anywhere to continue" on touch and "Click anywhere or press Enter to continue" on a fine pointer, and the feedback heading's icon is inline, so a wrapped heading keeps it by its first words. The player is a full-height column on a phone (only the prompt scrolls; Replay, the pad and Check stay in view) and a fixed-height prompt above the pad from `sm` up; feedback's badge shows the right degree, the right button gets the accent outline and a wrong pick loses its fill but keeps full-strength text ("✕ Your answer", under the icon when three buttons share a phone row), the rest fade; in the guided first practice round Check turns primary once something is selected and Enter or Space checks; keys are shown next to the controls on a fine pointer.
  Modes: a degree a mode lowers shows its flat (`degreeLabel`: ♭3, ♭6, ♭7) in
  its number's colour (`--degree-<n>`) and is said "flat 3" (`lib/degree.ts`
  `degreeName`, translated; the player renders its coach and feedback lines through `components/Spoken.tsx`, which hides the ♭ glyph from screen readers and says "flat 3"). `DegreeBadge`
  takes a `mode`; `AnswerPad` and `Keyboard` follow their key's mode, as do the
  dictation slots, coach lines and Today's lines. Lesson examples `cadence`
  (as `{ cadence: true, mode }`), `{ degrees }` and `{ phrase }` take an
  optional `mode` (keys drawn from it, its cadence).
  Each route names the tab with `useTitle` (`src/lib/title.ts`): "<page> · Tonic", translated, the lesson's title on
  its page and player, "Not found · Tonic" for a missing lesson, course or song.
  `/dev/widgets` (dev server only, no sign-in; `src/routes/devwidgets.tsx`) shows every widget in each state.
- Exercise kinds: a template's `kind` picks its generator and grader in the
  engine registry (`packages/engine/src/exercises/kinds.ts`, `KIND_REGISTRY`)
  and its answer UI, coach lines and optional feedback sound in the web
  registry (`apps/web/src/exercises/registry.tsx`: `ANSWER_UI`, `COACH`,
  `SOUND`). Kinds: `degree-id` (feedback resolves 2–4 down and 5–7 up to home, but 5 falls straight to 1 while 6 and
  7 aren't among the choices; `voice: 'bass'` plays the note from a bass home in MIDI 40–51 (`bassHome`), between the
  cadence's bass and its chords, under the
  cadence, skills `bass.<d>.major`), `compare` (higher/lower), `step-size`
  (half/whole; feedback names the step on neighbouring letters, `stepNames`: G to F♯, never G to G♭), `note-name` (name the marked key; silent, theory), `chord-id`
  (one chord of `chords`, any `ROMANS`, after the cadence of the optional `mode`; skills
  `chord.<numeral>.<mode>` from `chordSkill`: lower case, a flat as b, ° dropped (`chord.bvii.major`, `chord.vii.major`
  for vii°), and i/iv `-minor` where the mode's own I/IV is major (`chord.iv-minor.major`), so minor's I and i are one
  skill and the schema rejects both in one template; buttons show `romanLabel`; feedback lights by place, the chosen chord then the right one, as `SOUND.lit` gets the chosen answer) and `triad-quality`
  (`exercises/triadQuality.ts`: one root-position triad of `qualities` on a random root in the register, its root,
  third and fifth 0.4 s apart then held with the bass an octave below; no key context (empty context, `tonicMidi`
  null, so no Play tonic); the answer is the quality, buttons Major/Minor/Diminished/Augmented on M/N/D/A, skills
  `triad.<quality>`; feedback plays the chosen quality, then the right one, on the same root), `progression-id`
  (`exercises/progressionId.ts`: name a progression of `PROGRESSIONS[set]`, `set` `loops` (`axis` I–V–vi–IV, `axis-vi`,
  `doo-wop`, `fifties-ii`, `three-chord`), `cadences` (I–IV then `authentic` V–I, `plagal` IV–I, `half` ii–V,
  `deceptive` V–vi) or `borrowed` (`mixo-vamp`, `minor-iv`, `aeolian-climb`), every choice of a set four chords; a
  random major key (generator v2: home E3–D♯4, 52–75, as modulation) and a bpm from `bpm`, then the engine's `arrangement` in `style` with no melody (loops twice), all in
  the prompt with no cadence first, the drums the same whatever the answer; skills `progression.<id>`, `cadence.<type>`;
  buttons show the numerals joined by en dashes (each numeral padded evenly, so "I–V" has even gaps) and a name, keys 1–n, and in the guided round a tap plays that progression
  ("Play"); feedback plays the chosen one then the right one, lighting each numeral by place), `modulation`
  (`exercises/modulation.ts`: `moves` of `up-half`, `up-whole`, `to-relative-minor`, `up-fourth`; a random major key
  (home E3–D♯4) and a bpm from `bpm`, then four bars of I–IV–V–I in it and, a direct change with no pivot chord, four
  bars of the new key's I–IV–V7–I (its V with the ♭7 added, the new key's 4, so up a fourth is not heard as IV of the old key; `MODULATION_RANGE`; `modulationTarget`: +1, +2, +5 half steps major, or −3 minor, so i–iv–V–i), the
  same band, seed and length whatever the move, no melody, all in the prompt; the answer is the move, skills
  `modulation.<move>`, in test-outs; buttons Up a half step / Up a whole step / To the relative minor / Up a fourth,
  keys 1–n, a practice tap plays that move (its "Play" hint gone once answered, as in progression-id); Play tonic plays the first home; the
  feedback names the move mid-sentence ("it was up a fourth") and both keys ("From C major to F major", `modulationNames`: the new key on the letter
  the interval reaches, F major up a whole step G major, B up a whole step C♯ major, up to seven sharps or flats; past that the first key
  takes its other name, F♯ up a whole step is "G♭ major to A♭ major"; a half step keeps to six at most, else each key keeps its usual
  name, B♭ to B, D♭ to D); feedback plays the first home then the
  chosen move's new one, and when wrong the first home and the right new one), `key-signature` (name the major key of a
  signature; silent, theory; `mode: 'minor'` names the minor key, its
  explanation naming the relative major) and `hum` (self-graded: hum the asked degree, then
  Reveal plays the target; the answer is the grade `nailed`/`close`/`missed`,
  logged as `correct: null` + `selfGrade`, weighing 0.5 in mastery; skills
  `degree.<d>.major`) and `dictation` (write a 3–16 note phrase heard after the
  cadence by degree, in slots filled from the degree pad; the answer is the
  degrees joined by `-` whatever octave each sounds in, right only when all match; `align()` lines the answer up with the phrase by edit distance with a missed or extra note costing two wrong
  notes (a tie goes to the place-by-place compare), so `compare()` marks each written note and one missed note padded at the end of a
  long phrase marks only itself, while a shifted guess is compared place by place (1234567 for 4312345 is 0 of 7, not 5); the
  feedback shows a missed note as an empty slot of its own (after Check the slots go compact, 26 px on a phone in one
  full-width wrapping row, so 16 notes plus a missed one fit two rows on an iPhone SE; a phone or a short screen (a phone on its side) hides the disabled pad then, and
  the heading puts "it was" and the phrase, a span per note, on its own line), and the phrase's low and high notes (`noteOctave`) with a dot
  under or over the badge (`DegreeBadge` `octave`; your right notes too; never your own entries while answering) and in
  "it was …" (`OCTAVE_MARK`, read "low 5", "high 1" by `Spoken`); `phraseOf` plays a written answer with each degree in the octave nearest the phrase note it lines up with, and the pad previews a degree in the octave nearest the note at the slot being filled (`AnswerPad` `near`);
  generator v5 (`test/fixtures/dictation-v5.json`; v4 allowed tritone leaps everywhere; v2 and v3 had the same walk without the last three rules below) is a weighted walk over scale positions from the 5 below home to the 3 above the high 1
  (`PHRASE_RANGE`), steps about 65% of moves in long templates and 40–58% in short ones, few repeats (none in templates of up to 5 notes, unless nothing else fits), leaps
  leaning to 1/3/5, 7 to the high 1 (a leading tone only, not minor's ♭7) and 4 to 3, seldom straight back to the
  note before last (so few A-B-A-B rocks; a tendency may still resolve once after a neighbour, 1-7-1), never one note
  throughout, a set of three degrees or fewer heard whole when the phrase has room; the last note mostly by step (in the
  template's own scale, so 6 to 1 in pentatonic; a phrase leaping to it is drawn again 75% of the time, 40% up to 5 notes, which keep their variety), a leap of a
  fourth or more mostly stepping back, and a tendency tone seldom leaping away from its lean (4 up to the high 1), and below `melody.long` no tritone leap (4 and 7 in major, 2 and ♭6 in minor); phrases up to 5 notes end on 1,
  longer ones on 1 (60%) or else 3 or 5; `maxLeap` counts scale steps, so 7 to the high 1 is one; the template picks
  its skill, `melody.short|medium|long|pentatonic` (short 4–5 notes), and the schema checks its length band and that
  every degree is within `maxLeap` of the next) and `tonic-name` (name home's letter after a
  cadence in a random key, on a silent one-octave keyboard; the answer is the
  pitch class `C`/`C#/Db`…; feedback plays home at the anchor plus the counted distance (`fromAnchor`, −5…+6), then the anchor;
  skill `anchor.tonic-name`; `testOut: false` keeps it out of test-outs,
  which ask `testOutTemplates` in `src/progress/testOut.ts`; `mel-anchors` is
  Melody's last lesson so it blocks nothing) and `tap-beat` (`exercises/tapBeat.ts`:
  a seeded groove of `bars` bars, bar 1 a count-in of clicks, then a kick on 1
  and 3 (kick 0.55, beat 1's click 0.6 and the others 0.375, about 4 dB under it as beat 1's cue, so the groove peaks under the 0.8 knee; a level, unbumped), a click on every beat and a melody in two-bar phrases ending on 1 or 5
  in a random key, and in a phrase's second bar only its last note is 1 or 5; one `play()` mixes them, percussion by a per-event `voice`.
  `groove: 'arrangement'` (none or `'click'`: the above, unchanged, `test/fixtures/tap-beat-v2.json`, v1's questions) keeps the count-in
  and plays the engine's pop I–V–vi–IV `arrangement()` in the key (home in 52–75) from bar 2 instead (no melody, so not with
  `phrase-end`; 60–140 bpm), the same targets, skill `rhythm.<target>-band`.
  Its context and prompt are empty: `tap-beat/TapAnswer.tsx` owns the take
  (calibration first when the device has no tap offset, then Start; taps by
  pointerdown or Space on the audio clock; Replay starts over) and answers once
  with `"<hits>/<targets> x<extra> <median>ms"`, scored with the offset (count-in
  taps not scored); right at ≥ 80% hits, extra taps ≤ max(1, 15% of targets) and
  |median| ≤ 60 ms; tap-to-continue waits 1 s after a take. No Play tonic, coach line about home or key line: timing
  is the question. While a device calibrates (`useTapOffset` null) the guided line is about calibrating, and the
  calibration counts the clicks ("3 of 12"). The result says which way the taps lean ("right on time" within 20 ms,
  "mostly a little early/late" up to 60, past that how many ms and which way to lean) ; past the window, a steady lean (`takeLean` in the engine: 80% of targets within almost half a beat, median over 120 ms, their median absolute deviation within 60 ms, so a drift isn't "steady")
  is coached in place, "steady but about 0.2 s late", with Recalibrate there (the calibration inline, then "Calibrated for
  this device"). The heading reads "Your answer: ✓ Correct". It offers Practise again: a practice
  take of the same groove (the tap area at full width), never answered, so a question keeps one logged answer (a scored question says so next to
  the button; a practice round's header already says nothing counts), then shown as "Practice take: that would pass. …" or "…: not a pass
  yet. …". While it (or a calibration) runs it marks itself `data-busy`, and the player ignores continue and hides its line (`group-has-[[data-busy]]/player`). Targets `beat`,
  `downbeat` (beat 1 from bar 2) and `phrase-end` (each phrase's last note),
  skills `rhythm.<target>`; `testOut: false`, as timing needs a calibrated
  device. Lesson `rhythm-beat` (with calibration) ends Finding home;
  `rhythm-downbeat` and `rhythm-phrase-ends` (9 bars: 8 scored) come before `mel-anchors`; `chords-rhythm` taps beat 1 over the band) and `mode-id`
  (`exercises/modeId.ts`: is it major or minor, or another of `modes`; a random tonic and mode, `material:
  'cadence'` plays that mode's cadence then its home chord held, `'phrase'` a 5–8 note line from 1 to 1, moving at most two scale steps (6 and 7 may sit below home), holding 3
  (and 7 with Mixolydian, 6 with Dorian in `modes`) over a low drone on home, `'arrangement'` (home in 52–75, as the other band material) a 4-bar pop loop of
  the mode's own move, I–IV–V–I (minor i–iv–V–i), Mixolydian I–♭VII–IV–I, Dorian i–IV–i–IV, all with the same timing, Mixolydian with its own melody 1-3-5-3 4-♭7-4-2 6-4-1-4 3-2-♭7-1 (`triad`'s qualities, chords and melody on the question's timbre, the melody 1-3-5-3 4-6-4-6
  5-2-5-2 3-2-7-1; not in content yet), all of it in the prompt so it always
  plays; the answer is the mode, buttons Major/Minor/Mixolydian/Dorian on M/N/X/D; skill `mode.major-minor` for
  exactly those two, else `mode.modal`; feedback plays it in the chosen mode, then the right one; the coach cue is the ♭7 for major vs Mixolydian, the 6 for minor vs Dorian, else the third). A `hum` template with `anchor: true` hums the
  anchor itself (no cadence, key `-`, piano; skill `anchor.recall`, theory); `mel-anchors`' test asks only `tonic-name`, auto-graded in every key.
  The learner's anchor is `src/lib/anchor.ts` (per user `tonic.anchor.<userId>`,
  `{ midi, label }`, default A4 = 69), chosen on the `anchor-picker` lesson page
  (`components/AnchorPicker.tsx`, also in Settings);
  `usePracticeSession` writes it into those templates' params as `anchorMidi`
  when it builds the questions, so the log records which anchor was asked. An
  example `{ degrees, anchor: true }` plays the anchor after the degrees. A kind with `selfGraded: true` has `grade` return null,
  its prompt waits for `reveal()` in the hook, and test-outs, tests and re-tests
  (`testTemplates`) leave it out. `components/CircleOfFifths.tsx` draws the
  `circle-of-fifths` lesson figure. The player, plan and progress only go through these. To add a
  kind: add it to `Kind`, register its generator, add its template to the
  content schema, then give it an `ANSWER_UI` and a `COACH` entry. A lesson without
  exercises is done once seen, or once the next lesson with a test is passed (seen stays on its device, the log syncs).
- `e2e/` — Playwright against the built server: the whole flow (`practice.spec.ts`: the first lesson's pages, a guided practice round of 10, its test of 20, "Passed" and the next lesson, then sync and re-login), a Finding home degree question
  (`degree.spec.ts`: cadence, pad preview, keys outside the choices ignored, Enter checks; `sound.ts` records the
  piano notes the page starts),
  an invite link setting a password once, then Change password (`password.spec.ts`: global setup creates its user
  without `TONIC_PASSWORD` and hands the printed link on in `E2E_INVITE_LINK`; its own `X-Forwarded-For`, so its
  sign-ins don't use up the next spec's rate limit),
  offline practice through the service worker (`offline.spec.ts`) and dictation feedback with a missed and an extra
  note fitting 390×664 and 320×568 with nothing scrolled (`dictation-layout.spec.ts`, its own user; the page's
  `crypto.getRandomValues` for one Uint32 cycles through seeds whose dict-12-16 phrase has 16 notes and lines up, so the
  worst case, 17 results, every run; it reads the phrase from the piano samples the page starts).

## Build, lint, verify

```bash
pnpm install --frozen-lockfile
pnpm typecheck && pnpm lint && pnpm test    # unit tests (vitest projects)
pnpm build && pnpm e2e                      # e2e needs: pnpm exec playwright install chromium
```

**Every change runs all of the above.** Tests live in each package's `test/`
folder. CI (`.github/workflows/ci.yml`) runs `check` (typecheck, lint, test,
build, e2e) and `api-postgres` (the API suite against a real Postgres) on every
PR and push. `.github/workflows/docker.yml` runs `smoke` on every PR (build the
image, boot it, probe `/healthz`, non-root, SPA, `sw.js` precaching `index.html` and the entry script) and an `arm64` build; after
`ci` passes on `main` it pushes `ghcr.io/ackervekenbm/tonic:latest` and
`:sha-<sha7>`. The image is **private**.

## Copyright headers

Tonic is public but **all rights reserved**: there is no `LICENSE` file and every
`package.json` says `"license": "UNLICENSED"`. Never add a licence, open-source or
otherwise, without the owner. Every tracked `.ts`, `.tsx`, `.js`, `.mjs` and `.css`
file starts with

```ts
// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.
```

(a `/* … */` block in CSS, after a shebang in scripts). `pnpm lint` runs
`scripts/check-headers.mjs`, which fails on a tracked file without it; `node
scripts/check-headers.mjs --fix` adds it (files are checked once `git add`ed).

## Product rules

- **Teach before testing.** A learner meets a lesson's theory pages before its
  exercises, and is never dropped into an exercise type nobody explained. New
  exercise types come with an intro and a guided first practice round (unscored).
- Every control in the exercise player must make sense to a first-time user
  (Replay plays the whole question; Play tonic plays home).
- Progress is described per lesson (practising, passed, mastered), never as XP or streak pressure.

## Working docs stay out of the repo

Plans, specs, design mockups and screenshots are working documents: write them
locally (`docs/superpowers/` is git-ignored) or in the issue/PR, never commit
them. What outlives the work goes into the README, this file or
`docs/deploy/README.md`.

## README upkeep (MANDATORY)

`README.md` is the project's front page, so it has to match the app. Update it
in the **same PR** when you add, remove or rename a feature, a control or a
setting; change a command, port, environment variable or image tag; or change
what is stored where. Keep its style: title, tagline and badges, short emoji
highlights, detail in `<details>` sections, plain user-facing wording. If
nothing in the README is affected, strike it through in the PR checklist.
AGENTS.md (architecture) and `docs/deploy/README.md` (deployment) follow the same
rule.

## Issue-first workflow (MANDATORY)

Before starting any new work item, create a GitHub issue:

```bash
gh issue create --title "<what>" --body "..."   # → gives an issue number
```

- Name the branch `fix/...`, `feat/...` or `chore/...` (one per issue).
- Put `Fixes #<n>` on its own line in the PR body so the issue auto-closes on merge.
- One issue, one PR, branched off the latest `main`. Don't stack PRs by default.

## Git / PR conventions

- `main` is protected (ruleset `main-branch-protection`): **no direct pushes**,
  linear history, and every change lands via a pull request and a **squash
  merge** (the only merge method). Required checks: `check`, `api-postgres` and
  `smoke`, on a branch that is up to date with `main` (the PR's **Update
  branch** button, or merging `main` in).
- GitHub auto-deletes the head branch after merging; delete the local one too
  (`git checkout main && git fetch --prune && git branch -D <branch>`).
- **Never merge your own PR.** Ready PRs are handed over to the owner, who
  merges or asks for the merge.
- Every PR body follows `.github/pull_request_template.md`, also with
  `gh pr create --body`: tick what is done, tick and ~~strike through~~ what
  does not apply, and drop the "After merge" section when there is nothing to do.
- Commit messages are imperative, single-paragraph (plus context lines), and
  reference the fix: `Fixes #<n>`.

## Dependencies / Dependabot

- Every `updates:` entry in `.github/dependabot.yml` assigns its PRs to
  `ackervekenbm`. Keep it on any entry you add.
- The `typescript` major and Node majors in the Docker image are ignored, and
  `node-web-audio-api` is held below 2.3 (it needs `libpipewire`, which CI
  runners lack); everything else, majors included, arrives in the weekly groups.
- `overrides` in `pnpm-workspace.yaml` patch dev-only alerts the parents don't take yet: `workbox-build>glob` ^14
  (never minimatch 11 under its glob 11, which in Jukebox made `sw.js` precache nothing), `cross-spawn`, eslint's
  `minimatch@11`. Drop each once its parent ships the fix.
- pnpm 10 runs no dependency install scripts, and none are allowed
  (`onlyBuiltDependencies` is unset). A dependency that needs one must be
  allowed explicitly in `pnpm-workspace.yaml`.

## Deployment

See `docs/deploy/README.md` (the OMV stack, secrets, backups and restore). The
homelab wiring (Caddy route, README rows) lives in the private homelab repo;
never copy its network details here.
