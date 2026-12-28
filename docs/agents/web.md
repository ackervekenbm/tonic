# Web app (`apps/web`)

React + Vite, TanStack Router, Lingui, Tailwind tokens; an installable PWA. The [Song lab](song-lab.md) and the
[exercise kinds](exercises.md) have their own files.

## Conventions

- After changing UI text run `pnpm --filter @tonic/web extract`. `--clean` drops messages no longer in the code; the catalog
  keeps each message's files but no line numbers (`lineNumbers: false` in `lingui.config.ts`), so it only changes when messages
  do.
- Each route names the tab with `useTitle` (`src/lib/title.ts`): "<page> · Tonic", translated, the lesson's title on its page
  and player, "Not found · Tonic" for a missing lesson, course or song, and for an address that matches no route
  (`router.tsx`: "We couldn't find that page." with a link to Today, signed in or out).
- `/dev/widgets` (dev server only, no sign-in; `src/routes/devwidgets.tsx`) shows every widget in each state.
- The logo (a ringing tuning fork) is `scripts/icon.svg`. `node scripts/icons.mjs` renders it to `public/favicon.svg` (also the
  `Wordmark`'s mark), the PWA icons and `icons/apple-touch-icon.png`, and `scripts/banner.html` to the README's
  `docs/banner.png`; the outputs are committed.

## Data, sessions and offline

- Attempts are written to a per-user IndexedDB log first and synced to the API (`src/sync/`). Records the server rejects on their
  own are set aside, `synced: 2`, and counted in Profile → Account.
- Progress is computed on the device from that log. `useProgress()` (`src/progress/useProgress.ts`) gives
  `{ lessons, runs, attempts, today, loaded }`, recomputed at local midnight and when the app returns to the foreground (one timer
  and listener, `today`; `loaded` waits for the first pull). Until `loaded`, a page that would be blank shows `<Loading />`;
  Learn and the lesson page show the rest of their content.
- Offline (the browser says so, or the last sync request failed: `useSync` returns `{ pulled, offline }`), the shell header shows
  a calm "Offline" chip with the count of unsynced attempts (`unsyncedCount`) and dirty songs.
- Offline the session check fails, so `useSession` (`src/lib/auth.ts`) falls back to the last signed-in user kept in localStorage
  (id, email, name; never a token). A 401 or a signed-out answer still signs out.
- A sign-out that cannot reach the server sets `tonic.signOutPending`; `useSession` then reports signed out (never the fallback
  user) and retries it once per mount when online.
- The PWA is `vite-plugin-pwa` in `vite.config.ts`, off in `vite dev`. The service worker precaches the app shell, caches
  `/samples/` on first play and never caches `/api`.
- `src/lib/persist.ts` asks once per device for persistent storage when the first run (a practice round or a check) reaches its
  summary.
- After a deploy, `src/lib/staleBuild.ts` reloads once when a lazy chunk of the running build is gone (`vite:preloadError`).

## A lesson's progress (`src/progress/lessonProgress.ts`)

learn (the pages) → practice → test → re-tests → mastered.

- Every answer carries `params` `run` (one id per run), `runKind` (`practice`, `test`, `retest`, `review`), `lesson` and
  `runSize`. Answers without run tags count for nothing.
- `runsOf` groups them: a run is `complete` at its size, and passed at 9 in 10 of its graded answers, never a practice run.
- `lessonProgress` walks a lesson's runs to a `step` (`not-started`, `practising`, `passed`, `mastered`, `done`) with `recent`,
  `ready`, `retestsDone`, `due` and `nextDay`.
- `isPassed` (step passed, mastered or done) opens the next lesson (`nextLesson`: the first not passed).
- A hum-only lesson (nothing graded) is done after one complete practice round. A theory-only lesson is done once read: seen, or
  the next lesson with a test passed (seen stays on its device, the log syncs).
- `src/progress/seen.ts` tracks lessons seen per user (localStorage, or the lesson has a run of its own). Unseen lessons open the
  lesson page first. A lesson whose course was skipped ahead counts as seen for Practice and its checks (`isLessonSeen`).

### Practice (`/practice/$lessonId`, `PracticeRun` in `routes/practice.tsx`)

- Rounds of `PRACTICE_SIZE` = 10 questions that never count, never a pass. The first round (no complete practice run yet) is
  guided, with coach lines and a tap that previews instead of answering; a later one not.
- Its summary offers Take the test (primary once `ready`: the last 10 graded practice answers 9 in 10, and where the test plays
  other instruments, one of them among them; "Take the test anyway" before) and Practise again.
- Instruments are staged per lesson (`runPlan`, `lessonStaged`, `restage` in `practice/plan.ts`). A round plays piano until the
  lesson's last 10 graded practice answers have 8 right, then every timbre each template offers (piano-only templates stay on
  piano). So a lesson's first round is piano only and a strong one brings the others into the next.
- Within a round `restage` draws the remaining questions again from their seeds once that rule holds over the earlier answers and
  this round's together (`earlier`, fixed when the round starts).
- `stageTimbres`/`stagedTimbres` (per skill, from the whole log, and `restage` without `earlier`) are Skip ahead's staging.
- A round's guidance and staging, and a check's kind, follow the log until the run's first answer (a pull may land after
  `loaded`), then hold (`PracticeRun`'s `onAnswer`).

### Tests, re-tests and reviews (`/test/$lessonId`, `routes/check.tsx`, `runPlan` in `plan.ts`)

- A test is `testSize` = 20 questions of the lesson's graded templates, or fewer where those ask fewer (dictation, tap-beat and
  cadences: 10). Self-graded hum is left out; every instrument; keys spread (`spreadKeys`: at least 4 distinct, none twice in a
  row). 9 in 10 passes and opens the next lesson; a miss never locks anything (Practise, or Try again).
- Then two re-tests of `CHECK_SIZE` = 10 questions (`RETEST_GAPS` 1 then 3 days: from the next day, then 3 days after the first
  re-test's pass; 9 of 10): the lesson is mastered. Reviews follow at `REVIEW_GAPS` 14, 30 then every 60 days. A missed re-test or
  review comes back the next day.
- A passed lesson with nothing due shows "Passed. Re-test opens on <weekday>." (a review, weeks away, by its date; `NothingDue`)
  instead of a test that wouldn't count.
- A passed test says "Next lesson open: <title>." and "Re-test from tomorrow.".
- The ✕ is named "End practice", "End test", "End re-test" or "End review".
- The tab bar is away while a run asks questions and back on its end screen (`EndNav`, also when nothing is due).
- A run's result screen focuses its `h1` (`focusOnMount`), so it is read out. The tap that ends the run is cancelled
  (no `mousedown`, no click after a touch): otherwise it takes that focus or presses what appears under the finger.

### Skip ahead (`/test-out/$courseId`)

"Skip ahead" in the UI; code, route and `params.testOut` keep the old name, test-out.

- Full-screen like the player, linked from Learn, and from Today once the learner practises a later course. A passed course says
  "Skipped ahead".
- 20 questions whose attempts share one `params.testOut` id. `src/progress/testOut.ts` derives the tested-out courses (90% right)
  from the attempts log; their lessons count as passed that day.
- Test-out answers carry no run tags, so they never start a lesson. A failed one lists the lessons its misses came from.

## Pages

**Today** (`routes/today.tsx`) opens with a greeting by first name for the time of day on the device's clock (`greeting`: "Up late,
Bram?" 0–5 h, then good morning 5–12 h, afternoon 12–18 h, evening 18–24 h; "Good morning." without a name).

- Until the learner's first answer is logged (`attempts` empty) it is a welcome: "Welcome to Tonic.", two lines on what Tonic
  teaches and how a lesson goes (explanation, practice rounds that don't count, a test), and one row, the first lesson's title over
  "Start the first lesson" (its page) or, once seen, "Continue the first lesson". No week line yet.
- Otherwise it is `todayList` (`lessonProgress.ts`), one list of identical rows (`Row`: the title, what it is under it, a round
  arrow; the whole row is the link, named "<title>, <what>"): every due re-test or review, oldest first ("Re-test · 10 questions",
  to `/test/$lessonId`), then the next lesson's next step, "Read" (unread), "Practise" or "Test" (once `ready`), then "Already know
  this? Skip ahead" under a course's title when offered.
- Its week line says "Practised n days this week" (no weekly target: gamification, if any, comes later).

**Learn** folds courses (the next lesson's open, `n of m done`). Each lesson card is one link to its page with an h3 title, the next
lesson marked "Up next" (none once every lesson is passed), with a ring and a status line from `components/LessonStatus.tsx`
(`LessonRing`, `LessonStatusLine`, shared with Profile):

- "Not started", "Practising · n of your last 10 right", "Passed · re-test from tomorrow" / "· re-test due" / "· n of 2 re-tests done
  · next on <day>", "Mastered" (· review due), "Done" (hum-only).
- A theory-only lesson says "Read" / "Not read yet", ring and line alike.

**Lesson page** actions follow `lessonProgress`: "Take the re-test" / "Take the review" first when `due`. Before the pass "Take the
test" (first with "Ready for the test? …" once `ready`, else next to Start practice). After the pass, or for a hum-only lesson, Start
practice only.

**Profile** shows progress from the same log:

- Every lesson per course, folded, with Learn's ring and status line; no skill rings.
- `src/progress/history.ts`: weekly accuracy and the practice calendar (`components/PracticeCalendar.tsx`): from the week of the
  first answer, 4 to 12 weeks, fixed-size cells with month and Mon/Wed/Fri cues, each day's count its tooltip, one picture for
  assistive tech described by "Practised on n days in the last w weeks.". Where it doesn't fit (320 px) it scrolls sideways,
  newest week first, and is then a tab stop.
- Sign out next to the email; Credits; Account, which stays here as it is about who is signed in: Change password (current and new,
  `authClient.changePassword` with `revokeOtherSessions`, rate limited to 5 a minute), and listing, adding and removing passkeys.
- `/login` offers "Sign in with a passkey" (`passkeyClient` in `src/lib/auth.ts`). Both passkey parts show only when the browser has
  `PublicKeyCredential`. Changing the password, or adding or removing a passkey, says "Can't reach Tonic right now." when
  the server can't be reached.

**Settings** (`/profile/settings`, `routes/settings.tsx`) is a route of its own under Profile, so the avatar and Profile stay active
there. It holds this device's settings: note names, appearance, style, anchor, tap calibration. They are kept in localStorage
(`src/lib/theme.ts`, keys `tonic.theme` and `tonic.style`, applied before first paint by `public/theme-init.js`). Each style is a `:root[data-style='…']`
block with `light-dark()` colours in `src/styles/tokens.css`, listed in `theme.ts` and in `theme-init.js`; `StyleSetting` is also on Today until
the first answer. `test/styles.test.ts` checks
their contrast. The degree and key colours are the same in every style, except
`--color-key-accent`, the accent on a white key. In each style danger must stay apart from the accent, which also means "right". It ends with **About**: constants from
`vite.config.ts`, filled by the image build's `COMMIT_SHA`, `BUILD_TIME` and `GITHUB_REPOSITORY` args.

## The player

- `Player` handles the keys once, ahead of the answer UIs' own: Enter/Space (check), Space (Replay), T (Play tonic) and Enter in the
  feedback (continue). `PracticeRun` takes Esc as ✕ (not from a text field, an open dialog or a key already handled). Keys are shown
  next to the controls on a fine pointer, from `sm` up.
- The continue line says "Tap anywhere to continue" on touch and "Click anywhere or press Enter to continue" on a fine pointer.
- On a phone it is a full-height column (only the prompt scrolls; Replay, the pad and Check stay in view), and a fixed-height prompt
  above the pad from `sm` up. A low screen (600 px or less) keeps the phone's column, and there, as on a phone, the guide sits below
  the question. An overflowing prompt is a tab stop, so the keyboard can scroll it.
- Feedback: the badge shows the right degree, the right button gets the accent outline, and a wrong pick loses its fill but keeps
  full-strength text ("✕ Your answer", under the icon when three buttons share a phone row); the rest fade. The heading's icon is
  inline, so a wrapped heading keeps it by its first words.
- In the guided first practice round Check turns primary once something is selected, and Enter or Space checks.
- `AnswerPad` ignores keys typed into a text field (`isTyping`).

## Sound

- Before the first question with sound on a device the full `SoundGate` shows `components/AudioCheck.tsx` (a C-major chord, "Did you
  hear a chord?"); "Yes" sets the flag, `lib/audioCheck.ts`, key `tonic.audioChecked`.
- Silent kinds (`isSilent` in `usePracticeSession.ts`: note-name, key-signature) skip the gate and the check; their `answer()` (a tap
  or a key) unlocks sound for the feedback.
- No page keeps a sound pill. Any tap on a lesson page unlocks audio (pointerdown and click). An example's Play unlocks it and plays
  once the sounds are in (showing "Loading sounds…"; a later Play or leaving the page cancels it), then reads Stop, outlined in the
  accent, until the sound has died away (`playExample`'s `onEnd`).
- `AnchorPicker` unlocks on any tap and its Play waits for the unlock.

### Tap calibration (`components/TapCalibration.tsx`)

- 12 clicks at 90 bpm, tap area or Space, scored from the 5th: a tap counts within −50…+400 ms of its click (of two, the one nearest
  it), the offset is the median, needs 6 hits.
- Asked only where rhythm needs it: `rhythm-beat`'s calibration page and `TapAnswer` on a device with no offset. Also set from
  Settings → Audio → Calibrate taps.
- The offset is `lib/tapOffset.ts` (`getTapOffset`/`setTapOffset`, key `tonic.tapOffsetMs`, per device). Wherever one exists the app
  says "Calibrated for this device" with Recalibrate, never the raw ms (the calibration's own result names how far before or after
  the click).
- Start unlocks audio and schedules the clicks only if the engine is then `ready` ("Loading sounds…" meanwhile, Start still tappable,
  since `unlock()` is safe to repeat). An unlock that leaves the context interrupted, or sound leaving `ready` mid-run (which stops
  the run), shows "Sound paused — tap Start again".

## The on-screen keyboard (`components/Keyboard.tsx`)

- Names, degrees, lit and marked keys. A pressed key is outlined in the accent for `NOW_DURATION`, the engine's `playNow` length,
  with a 10 ms `navigator.vibrate` where the browser has it, so not on iOS.
- At least 2.5rem a white key, so one octave fits a phone without scrolling. Real piano colours, `--color-key-white`/
  `--color-key-black`, in both themes. Its own stacking context, so keys never cover the tab bar. A lit white key is outlined below
  the black keys only.
- It centres the marked or `scrollTo` key by setting its own scroller's `scrollLeft`, never `scrollIntoView`, which also scrolled the
  player overlay. `contain-inline-size` keeps its keys from widening a grid it sits in.
- Read-only, the marked key is named by its place among the black keys, "Marked key: white, between the two black keys", never its
  letter.
- Wider than its column (C3–B4 on a phone), it shows a small chevron chip at the edge where keys are cut off (`data-edge`, no mask;
  below the black keys and above the names; a tap scrolls that way without taking focus from a key). `data-fade` on its scroller is
  kept current on scroll, by a `ResizeObserver` and when `from`/`to` change. A read-only piano that scrolls is a tab stop. The
  chevron's scroll is smooth unless motion is reduced.
- `label` names its key group where a page has two (the Song lab's "Drone note" and "Home").

## Degrees and accidentals

- A degree a mode lowers shows its flat (`degreeLabel`: ♭3, ♭6, ♭7) in its number's colour (`--degree-<n>`) and is said "flat 3"
  (`lib/degree.ts` `degreeName`, translated). The player renders its coach and feedback lines through `components/Spoken.tsx`, which
  hides the ♭ glyph from screen readers.
- `DegreeBadge` takes a `mode`; `AnswerPad` and `Keyboard` follow their key's mode, as do the dictation slots and coach lines.
- The ♭ ♮ ♯ glyphs, which Inter lacks, come from a Noto Music subset (`public/fonts/noto-music-accidentals.woff2`, OFL,
  `NotoMusic-OFL.txt`) by `unicode-range` in the sans stack, scaled 125%, with no weight range so bold text synthesises a bold one.

## Screenshots

The README screenshots in `docs/screenshots/` come from `scripts/screenshots.mjs` (after `pnpm build`).
The data is made up: never put your own in them. Run it again when a screen in them changes.
