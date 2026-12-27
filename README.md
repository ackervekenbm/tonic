<p align="center">
  <img src="docs/banner.png" width="860" alt="Tonic: learn to hear where home is in music, and every note from there">
</p>

<p align="center">
  <a href="https://github.com/ackervekenbm/tonic/actions/workflows/ci.yml"><img src="https://github.com/ackervekenbm/tonic/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI"></a>
  <a href="https://github.com/ackervekenbm/tonic/actions/workflows/docker.yml"><img src="https://github.com/ackervekenbm/tonic/actions/workflows/docker.yml/badge.svg?branch=main" alt="Docker image"></a>
  <a href="#license"><img src="https://img.shields.io/badge/license-all%20rights%20reserved-lightgrey" alt="License: all rights reserved"></a>
</p>

Every tune has a home note, the one that sounds finished. Tonic teaches you to
hear it, and then every other note by how far it sits from home, in any key.
Short lessons explain each idea with examples you can play, then practice
trains your ear a few minutes a day.

## Highlights

- 🏠 **Hear home.** A few chords set the key, a note plays, you name its degree.
- 📚 **Six courses.** From notes on the keyboard to finding the key of a real song.
- 🎓 **Taught before tested.** A short lesson, then practice rounds that never count, before every test.
- 🎼 **Melody by ear.** Write down phrases of four to sixteen notes.
- 🎸 **Chords and loops.** Chord qualities, the chords of a key, pop loops played by a band, key changes.
- 🎧 **Song lab.** Open a song you own to loop it, slow it down, and find its key and notes. The audio stays on your device.
- 🥁 **Rhythm.** Tap the beat and beat 1, calibrated to your device.
- 📈 **Progress per lesson.** Each lesson's ring fills as you practise, pass its test and re-test it. No streaks.
- ⏭️ **Skip ahead.** Already know a course? Get 18 of 20 questions right and it counts as done.
- 📱 **Made for the phone.** Install it to your home screen, and practise offline; it syncs when you're back.
- 🔑 **Your own password, or a passkey.** An invite link lets you pick your password; passkeys sign in with your fingerprint, face or device PIN.

<details>
<summary><strong>What the courses cover</strong></summary>

1. **Notes & keyboard.** Note names, sharps and flats, higher or lower, half and whole steps.
2. **Finding home.** 1 vs 5, the home chord, humming degrees, the major scale, all seven degrees, key signatures and
   the circle of fifths, notes in the bass, I, IV and V, and tapping the beat.
3. **Melody.** Phrase dictation from four notes to sixteen, beat 1, where phrases end, and pitch anchors: remember
   one note and name any key's home without an instrument.
4. **Minor & modes.** Major or minor, minor degrees, minor's two 7s, relative and parallel keys, minor pentatonic,
   then Aeolian, Mixolydian and Dorian, and telling all four apart.
5. **Chords & progressions.** Major, minor, diminished and augmented chords, the chords of a key, pop loops,
   cadences, chords borrowed from minor, and beat 1 over a band.
6. **Real songs.** Finding a song's key from start to finish, hearing key changes, transcribing a chorus, and when to
   trust your ear or the analyser.

Lessons end with a task to try in the Song lab on music you know.

</details>

<details>
<summary><strong>Practice and settings</strong></summary>

- **Today greets you by name** for the time of day ("Good morning, Bram.", or "Up late, Bram?" after midnight).
- **A welcome on your first visit** says what Tonic teaches and how a lesson goes, with one way into the first lesson.
- **Today** is one list: every re-test and review that's due, then the next step of the next lesson (read it, practise
  it, or take its test). Tap a row to start. It shows the days you practised this week, never a streak.
- **How a lesson goes.** Read it, then practise in rounds of 10 questions that don't count (the first round is guided).
  The lesson's page offers its test (any time), or the re-test or review that's due. When you're ready, take the test: 20 questions, 9 in 10 right to pass, and the next lesson opens. Two short re-tests
  of 10 questions follow (the next day, then three days later) and the lesson is mastered; reviews then come back after
  2 weeks, a month, two months and every two months. Failing never locks anything: practise and try again.
- **Any key, four sounds.** The key changes from question to question. Practice starts on piano (real samples);
  synth, organ and pluck join once the lesson is going well (8 of your last 10 right). Tests use every sound. Notes & keyboard stays on piano:
  it's about the keys.
- **Hum it, then reveal.** Sing the asked note, hear the answer and grade yourself. A hum-only lesson is done after one round.
- **Profile** shows every lesson by course with the same rings as Learn, a practice calendar and weekly accuracy.
- **Settings** (this device): note names, light or dark, a style (Lime, Vinyl or Midnight; a new learner can pick one on Today too), your anchor note and tap calibration. **About** shows which
  build you have, with links to the source and to report an issue.
- **Keyboard shortcuts** on a computer: 1–7 to answer, Space to replay, T for the tonic, Enter to go on, Esc to leave.

</details>

## Screenshots

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/today-phone.png" width="250" alt="Today on a phone: a re-test, the next lesson and the days practised this week"><br><sub>Today</sub></td>
    <td align="center"><img src="docs/screenshots/learn-phone.png" width="250" alt="Learn on a phone: the lessons of a course with their progress rings"><br><sub>Learn</sub></td>
    <td align="center"><img src="docs/screenshots/practice-phone-dark.png" width="250" alt="A practice question in dark mode: which degree was it, 1, 3 or 5"><br><sub>Practice, dark mode</sub></td>
  </tr>
</table>

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/style-vinyl.png" width="205" alt="Today on a phone in the Vinyl style"><br><sub>Vinyl</sub></td>
    <td align="center"><img src="docs/screenshots/style-vinyl-dark.png" width="205" alt="Learn on a phone in the Vinyl style in dark mode"><br><sub>Vinyl, dark</sub></td>
    <td align="center"><img src="docs/screenshots/style-midnight.png" width="205" alt="Today on a phone in the Midnight style"><br><sub>Midnight</sub></td>
    <td align="center"><img src="docs/screenshots/style-midnight-dark.png" width="205" alt="Learn on a phone in the Midnight style in dark mode"><br><sub>Midnight, dark</sub></td>
  </tr>
</table>

<p align="center">
  <img src="docs/screenshots/today-desktop.png" width="900" alt="Tonic on a desktop in dark mode: Today">
</p>

## Running it

You need [Node 22](https://nodejs.org) and [pnpm](https://pnpm.io/installation).

```bash
pnpm install && pnpm build
pnpm user:add you@example.com "Your Name"   # prints a link to set the password
pnpm start                                   # then open that link
```

There is no sign-up page: everyone who uses Tonic gets an account this way.
The link works once, for 7 days, and the person picks their own password
(12+ characters), so whoever creates the account never knows it. Forgot it?
`pnpm user:password you@example.com` signs that account out everywhere, removes
its passkeys and prints a new link. To change it, open **Profile → Account**.
Stop `pnpm start` before either `user:` command: the local database is for one
program at a time, and the command says so if it is still running.
Everything is kept in the `.data` folder; production runs on Postgres instead
(see Deployment below).

<details>
<summary><strong>Passkeys</strong></summary>

Sign in with your password, open **Profile → Account** and choose **Add a
passkey**. After that, **Sign in with a passkey** on the sign-in page uses it.
Passkeys are tied to the address in `BASE_URL`: they only work on that domain,
and moving Tonic to another domain means adding them again. Adding one needs a
sign-in from the last day; if yours is older, Profile asks you to sign in again.
`BASE_URL` must be `https://…` (plain `http://` only for `localhost`).

</details>

<details>
<summary><strong>Deployment</strong></summary>

The home-server stack (Postgres, nightly backups, Caddy in front) is in
[`docs/deploy/`](docs/deploy/README.md). The image is built for `linux/arm64` and
published privately to `ghcr.io/ackervekenbm/tonic` once CI passes on `main`.

</details>

<details>
<summary><strong>Development</strong></summary>

A pnpm monorepo on Node 22: the music engine and content in `packages/`, the
API and web app in `apps/`. See [AGENTS.md](AGENTS.md) for the
checks every change runs and the rules, with links to a file per topic in
[`docs/agents/`](docs/agents/).

**Key analyser on real songs** (local only, nothing is committed or uploaded):
put audio files and a `labels.csv` (`file,tonic,mode`, e.g. `song1.mp3,A,minor`)
in a folder and run `pnpm test:analyser:songs <folder>`. It prints each song's
guess and MIREX score, and the mean per key profile.

**Logo and banner:** the logo is `scripts/icon.svg` and this banner is
`scripts/banner.html`; `node scripts/icons.mjs` renders them to the favicon, the
app icons and `docs/banner.png`.

</details>

## Where your data lives

Accounts, sessions and your practice answers are in Postgres on your own
server; each device also keeps its answers in the browser until they sync.
Songs you open in the Song lab stay on the device you opened them on: only a
song's title and verified key go to the server, never the audio. No
telemetry, no analytics, no third-party scripts or fonts.

## Contributing

Bug reports and ideas are welcome as issues. Pull requests from outside aren't
accepted: the code is all rights reserved. Security problems:
see [SECURITY.md](SECURITY.md).

## License

Copyright © 2026 Bram Van Den Ackerveken (<https://github.com/ackervekenbm>).
All rights reserved.

The code is public so you can read it, but it isn't open source and comes with
no licence: you may not use, copy, change or redistribute it without written
permission. The piano samples (Salamander Grand Piano, CC BY 3.0) and the Inter
and Noto Music fonts (SIL OFL) keep their own licences; see `apps/web/public/samples/CREDITS.json`.
