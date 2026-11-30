<h1 align="center">Tonic</h1>

<p align="center">
  Ear training that teaches you to hear where "home" is in music.
</p>

<p align="center">
  <a href="https://github.com/ackervekenbm/tonic/actions/workflows/ci.yml"><img src="https://github.com/ackervekenbm/tonic/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI"></a>
  <a href="https://github.com/ackervekenbm/tonic/actions/workflows/docker.yml"><img src="https://github.com/ackervekenbm/tonic/actions/workflows/docker.yml/badge.svg?branch=main" alt="Docker image"></a>
  <a href="#license"><img src="https://img.shields.io/badge/license-all%20rights%20reserved-lightgrey" alt="License: all rights reserved"></a>
</p>

Every tune has a home note, the one that sounds finished. Tonic teaches you to
hear it, and then to hear every other note by how far it sits from home, in any
key. It starts with the basics: note names on the keyboard, higher or lower,
half and whole steps. Then it finds home: practice plays a few chords to set
the key, then a note, and asks which degree it was; the answer resolves back
home, so your ear learns the pull, not a pitch. Then it turns to melody: you
hear a phrase and write it down, degree by degree, and then to minor keys. Short lessons explain each
idea with examples you can play before any question.

It runs as one container on a home server, with Postgres, for a handful of
invited people.

## Highlights

- ⌨️ **Notes & keyboard.** Note names, sharps and flats, higher or lower, half and whole steps.
- 🏠 **Then, hear home.** Finding home starts from the tonic and grows outwards: 1 vs 5, the home chord 1-3-5, humming degrees yourself, the major scale and keys, then all seven degrees, key signatures and the circle of fifths, notes in the bass, the chords I, IV and V, and tapping the beat.
- 🎼 **Melody.** Write down phrases by ear, from four notes to sixteen, moving like real tunes (mostly steps, leaps that turn back, endings by step, 7 rising home, from the 5 below home to the 3 above the high one). Shorter phrases skip the hard tritone leap (4 to 7). The feedback lines your notes up with the phrase when that's fair, so one missed note only marks itself (a shifted guess still counts note by note), a dot under or over a note shows it was low or high, and the whole result fits a phone screen, sixteen notes and all; then find beat 1 and tap where phrases end.
- 🌘 **Minor & modes.** Tell major from minor (after chords, then from a tune over a held note), hear 1, ♭3 and 5 and then all seven degrees in minor, hum them, hear minor's two 7s (the scale's ♭7 and the chords' raised 7), name minor keys from a signature (relative keys share it), hear relative and parallel keys side by side, write minor pentatonic phrases, with the blues ♭3, then meet the modes: Aeolian (natural minor, with its own i–♭VII–iv–i chords), Mixolydian (major with a ♭7, set by I–♭VII–IV–I) and Dorian (minor with a bright 6, set by i–♭VII–IV–i), each with its degrees and against its parent, and finally tell all four apart.
- 🎸 **Chords & progressions.** Tell major, minor, diminished and augmented chords apart, hear the chords of a major key (I, ii, IV, V, vi; iii and vii° on the lesson's chart), name the four-chord loops of pop songs played by a band (Axis, Axis from vi, Doo-wop, Fifties with ii, Three-chord), hear how phrases end (authentic, plagal, half and deceptive cadences) and the chords borrowed from minor (♭VII, iv, ♭VI), then tap beat 1 over the band.
- 🎵 **Real songs.** The full workflow for finding a real song's key (loop, drone, hum home, the mode, verify), hearing a key change played by a band (up a half step, up a whole step, to the relative minor or up a fourth), transcribing a chorus with a checklist, and when to trust your ear and when the analyser.
- 🎤 **Hum it, then reveal.** Sing the note, hear the answer, grade yourself — or find it on the keyboard.
- 📍 **Pitch anchors.** Remember one note (the tuning A, the low E string, middle C or your own song's first note) and name any key's home without an instrument.
- 🎧 **Song lab.** Open a song you own (MP3, M4A, WAV or FLAC, up to 10 minutes and 50 MB) and its page opens: the audio stays on this device. See its waveform, play, pause (Space) and seek by dragging or with the arrow keys. Loop a phrase (Set A, Set B, or drag the handles; they snap to the beat), slow it to 85, 70 or 50% without changing the pitch, and hold a drone note under it to find home. **Find the key**: pick home and major or minor by ear first (Mixolydian and Dorian too, once you've reached Which mode? in Minor & modes; until then the analyser names a modal song by its major or minor too), then see the analyser's opinion ("Likely A minor; could be C major, its relative major: same notes, different home", or for A major "its parallel major: same home, different notes") and how the key moves through the song. Grade yourself, or mark a key you checked against sheet music as verified, and later answers are graded against it. Your song titles and verified keys sync between your devices; the audio never leaves the device it was opened on. A song opened on another device shows as saved in your account until you open its file here; "Remove from your account" on a song's page takes its title and verified key off the server. **Find notes**: once you've checked an answer for the key, tap degrees 1–7 over a looped, slowed phrase until each note matches, write the phrase down note by note, and play it back over the key's chords; in major, minor, Mixolydian or Dorian, with the lowered degrees shown as ♭3, ♭6 and ♭7; the notes stay with the song on this device.
- 🎶 **Try it on your music.** Lessons in each course end with a task for the Song lab: find home in a song you know, find a phrase's notes one by one, tell whether your song is major, minor or a mode, which loop your chorus is, find a song's key from start to finish, or check the analyser against your ear.
- 🥁 **Rhythm, lightly.** Tap the beat, find beat 1 (over clicks, then over a full band), hear where phrases end — calibrated to your device. Each result says whether your taps were right on time or a little early or late, and Practise again runs a practice take that doesn't count but says whether it would pass.
- 🎹 **Piano, synth, organ and pluck.** Each skill starts on piano; once it's going well, synth, organ and pluck join the mix. Real piano samples, with a synth fallback while they load. Before your first question with sound on a device, a quick audio check plays a chord and asks if you heard it, with tips if not; silent questions (naming keys) don't wait for it.
- ⏭️ **Test out.** Already know a course? Answer 20 questions from it; get 18 right and the whole course is marked done. If not, it shows which lessons it went wrong in.
- 🎓 **Taught before tested.** Every lesson starts with a short explanation and a warm-up that is never scored. Leave a warm-up midway and it picks up where you left off; a finished warm-up isn't repeated, and once an earlier lesson has guided you through the same kind of question you can skip it.
- 🔁 **Any key.** The key changes from question to question, so you listen to relationships, not pitches.
- 📅 **A daily session.** Due reviews and the next lesson, mixed; a weekly goal instead of a streak.
- 📈 **Progress you can read.** Learn folds each course (with how many lessons are done), marks the lesson up next and fills each ring as its skills near mastery (20 answers, 9 in 10 right, in four keys and two sounds; a pick between just two degrees counts half). After a session, each skill says how close it is to mastery, with a next step: the next lesson, Practise again or Review the lesson (the one to take first when under half the answers were right). Profile lists the skills you've practised by course, a practice calendar (up to 12 weeks) and weekly accuracy.
- 🌗 **Your way.** Note names, System / Light / Dark appearance, your anchor note and **Calibrate taps** (tap along 12 clicks so rhythm lessons know your device's delay; also asked by the first rhythm lesson, and offered right in a rhythm question when your taps are steady but late), saved on this device, all on **Settings**, a page of its own linked from Profile.
- 📱 **Made for the phone.** Full-screen practice that fits the screen, the answer buttons always in reach; keys 1–7, Space, T and R (reveal) on a keyboard, shown next to the buttons on a computer. In a warm-up, Enter or Space checks your pick; after an answer, Enter (or a click anywhere) moves on, and Esc leaves the practice as ✕ does. Lesson examples just say Play: the first tap turns the sound on.
- 📴 **Works offline.** Install it to your home screen and practise without a network; your answers stay on the device and sync when you are back online. While offline, a small chip in the header says so and how many changes wait to sync.
- 🔒 **Yours.** Invite-only accounts on your own server; practice syncs between your devices.
- 🔑 **Passkeys.** Add one on Profile, then sign in with your fingerprint, face or device PIN; your password keeps working.

## Running it

Tonic is not published as a public image. To run it on this machine:

```bash
pnpm install
pnpm build
DATABASE_URL=pglite://./.data TONIC_PASSWORD=<a password of 12+ characters> \
  node apps/api/dist/cli.js create-user --email you@example.com --name You
DATABASE_URL=pglite://./.data BETTER_AUTH_SECRET=$(openssl rand -hex 32) \
  BASE_URL=http://localhost:8080 STATIC_DIR=apps/web/dist node apps/api/dist/server.js
```

Open <http://localhost:8080> and sign in. `pglite://` keeps the database in a
local folder; production uses `postgres://…`.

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
API and web app in `apps/`. See [AGENTS.md](AGENTS.md) for the layout, the
checks every change runs and the PR workflow.

**Key analyser on real songs** (local only, nothing is committed or uploaded):
put audio files and a `labels.csv` (`file,tonic,mode`, e.g. `song1.mp3,A,minor`)
in a folder and run `pnpm test:analyser:songs <folder>`. It prints each song's
guess and MIREX score, and the mean per key profile.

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
