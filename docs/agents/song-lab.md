# Song lab

The learner opens their own music and finds its key by ear, then checks it against the analyser. **Audio never goes to the
server or the service-worker cache.**

## Files on the device (`src/songs/`)

- Songs live in the per-user IndexedDB `tonic-songs-<userId>` (`store.ts`, store `songs`, keyed by `fingerprint.ts`'s SHA-256
  of the bytes, with the original file Blob).
- ≤ 50 MB, checked before reading, then fingerprinted: a file already stored is not decoded again.
- `decode.ts`: ≤ 600 s, refused by the header's length before decoding where that can be trusted (an MP3 only over 24 MB, as
  its header may be a guess). Decoded to mono at 11025 Hz in an `OfflineAudioContext`, or at 22050 Hz halved where older
  WebKit refuses 11025. `SongError` is `too-big`/`too-long`/`unreadable`. `peaks()` gives 600 min/max pairs for the waveform.
- Picking a file stores it (or finds it already stored) and opens its page. The list states the formats and limits.

## The song page (`/song-lab/$fingerprint`, `routes/song.tsx`)

- It streams the Blob through an `<audio>` element on an object URL, routed into the app's AudioContext with the engine's
  `attachMedia` (`useSongPlayer`: `preservesPitch`, so `setRate` slows down without changing pitch; `setLoop` wraps in the rAF
  tick). Leaving the page pauses, detaches and revokes the URL.
- `components/Waveform.tsx` is the seek slider (drag, arrows ±5 s, PageUp/PageDown ±30 s), with optional A/B loop handles (each
  a slider).
- Tools: a loop (Set A/B snapped to the nearest beat, "Snap to beats"), speeds 100/85/70/50% (`setRate`) and a drone
  (`components/DronePicker.tsx`), which also stops on leaving the page.
- First-use explanations: `tonic.songTools.intro`, `tonic.findKey.intro`, `tonic.findNotes.intro`. One at a time, the first not
  yet dismissed in page order (tools, key, notes), never switched by a tap, so nothing moves under a finger (checked in
  `e2e/practice.spec.ts`).
- No sound pills: any tap unlocks audio (as lesson pages do), Space unlocks then plays, and "Play my notes" waits for the
  unlock (a `gen` guard drops a stale play).
- The title is a framed field with a pencil.

## Analysis (`songs/analysis.worker.ts`)

- Request `{ id, kind: 'beats' | 'key' | 'both', samples, sr }` with the samples transferred; response
  `{ id, result: { beats } | { key } } | { id, progress } | { id, error }`. `both` sends the beats first, the key's progress
  once per percent.
- `useAnalysis` decodes with `decodeSong` once per visit and sends one request for whatever the record lacks. It keeps
  `beats`/`bpm` and `key` (the `KeyAnalysis`: top 3 and the timeline) on it (`updateSong`), terminates the worker on leaving or
  a song change, and drops replies for any other id.

## Find the key (`songs/FindKey.tsx`)

- It asks home (a C4–B4 keyboard, played on press; the pick moves a running drone) and Major / Minor / Not sure **before**
  showing anything from the analyser. The checked mode pill stays full accent with a tick.
- Mixolydian / Dorian join once `modes-which` is seen, any `mode.modal` attempt (Which mode? or a test-out; not the pair
  skills) is logged, or the verified key is modal. Until then the note names the Minor & modes course by its title, and the
  analyser's keys and timeline are folded by `foldModes` (`songAttempt.ts`): Dorian as minor, Mixolydian as major.
- After Check:
  - "Likely A minor; could be C major, its relative major: same notes, different home." The runner-up shows from 0.15. "its
    parallel major/minor: same home, different notes." for the same home, by the engine's `keyRelation`; plain "could be E
    minor" else. Or "No clear key".
  - The timeline is a strip plus a text list. It waits ("Still listening…", progress indeterminate until the worker reports)
    if it isn't done.
  - The reveal is one always-mounted `role="status"` region; Check focuses it and Try again focuses the home keyboard.
- Grading: without a verified key the learner self-grades; with one, Check is auto-graded (home must match, and the mode
  exactly unless Not sure).
- `verifiedKey` (`A:minor`) is set by "Mark … as verified" after grading, only when the song has none; null once cleared. The
  list only says "Key verified", never which.
- Each Check logs an `AttemptRecord` (`songs/songAttempt.ts`): template `song-find-key`, skill `song.tonic`, `seed: 0`,
  `key`/`answer` `A:minor` or `A:?`, `timbre: 'song'`, `params: { song: <fingerprint 16 hex>, mode, verified, verifiedKey? }`,
  never anything from the audio.
- `song.tonic` (theory) is declared in `finding-home.ts` with no template, kind or lesson, so Today, reviews and test-outs never
  ask it.

## Find notes (`songs/FindNotes.tsx`)

- The key is the verified key, else the learner's last `song-find-key` answer for the song (`A:?` as major), else it asks to
  find the key first ("Go to Find the key" focuses that heading; the intro waits for a key). An answer just checked in Find the
  key (`onCheck`, Not sure as major) is its key at once, before it is self-graded or logged.
- It works in that key's mode (major, minor, Mixolydian or Dorian: its degrees, cadence and flats).
- Its `AnswerPad` (`compact`, piano, home in G3–F♯4) plays each degree on press over the song and appends it to a slot row
  (≤ 16, the count announced).
- Controls: Backspace (a key only from the panel or the page body), Clear, Play/Pause the song, and "Play my notes", which
  pauses the song, then plays a cadence and the notes 0.5 s apart.
- The notes are kept as `notes` on the song record, never synced.

## Song sync (`src/sync/songs.ts`)

- It sends only `title`, `verifiedKey` and `updatedAt` (set on rename and verify/clear, always later than the version it
  replaces, so a slow device clock can't lose the change). A newly opened file has `NEVER`, the epoch, so it never overwrites
  another device's title or key.
- `pushSong` PUTs a record whose `updatedAt` is past its `syncedAt` after each change. `syncSongs` on Song lab open pushes every
  such record, then GETs the list. A newer server row wins (title and key together).
- Rows without a file here go to the `remote` store and show as "Saved in your account: open the file here to use it" ("Forget
  this song" deletes it on the server). Opening that file takes its title and key.
- The list's Delete (this device) first tries to push an unsent change and keeps the server row. The song page's "Remove from
  your account" deletes the server row and the file here (devices that have the file keep their copy and may push it back on
  their next change).
- One song the server rejects doesn't stop the others or the pull. A PUT answered with our own title and key adopts the
  server's stamp (a clamped clock).
- Offline, pushes wait for the next open. A 401 fires `tonic:unauthorized`, which the shell signs out on.
