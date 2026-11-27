# Tonic — ear-training & music-theory learning platform: design

Date: 2026-11-10 · Status: approved by owner 2026-11-10 · Working name "Tonic" (builder's call, rename freely)

## 1. Intent

The owner wants to be able to listen to a song, recognise the notes, know what key it is in, and from there work out how to play along. Playing along is something they will do *with* the skill; it is **not** a platform feature. They are building a learning platform that teaches this skill through courses combining **ear training** and the **music theory** behind it. They are its first student.

It must be designed as a **professional product**: eventually accounts, payments, available in the browser and as an iOS/Android app, many users. Phase 1 is self-hosted on the owner's homelab, single user, but nothing in phase 1 may force a rewrite to get to the full product.

### Success
- The owner, working through the courses, can find the tonic and mode of real pop/rock songs by ear and name melody notes by scale degree, then letter.
- Adding users, payments and native apps later is *adding features*, not restructuring.
- The UI is sleek, modern and engaging — product quality, not a hobby project.

### Goals (v1)
- Courses 1–6 (below) as content, an exercise engine that runs them, progress and mastery tracking, spaced review.
- Song lab: student uploads a song they own; tap-the-tonic, drone, loop/slow-down, in-house key analyser.
- Runs on the homelab via Docker; works offline as a PWA on the web; one real user account.

### Non-goals (v1)
- Play-along features, rhythm dictation, sight-reading, notation reading.
- Payments, native app builds, course-authoring UI, admin tools, multi-tenant/teacher features — *designed for, not built*.
- Microphone pitch detection (planned v1.x, see §4.4).
- Full absolute-pitch training track (planned later, optional).

### Anti-goals (failure even if it "works")
- Producing someone who is good at drills but can't handle real songs.
- Manipulative engagement: guilt notifications, XP/loot mechanics, "you lost your streak" shaming.
- Hosting or downloading copyrighted audio (no YouTube download, no song clips on our servers).
- Learner progress lost or orphaned when content is edited.
- An app that's silent on iPhones (silent switch) or sluggish on mid-range phones.

## 2. Constraints

- **Hosting:** homelab is a Raspberry Pi with **4 GB RAM** (the owner's NAS), **ARM64**, OpenMediaVault + Docker Compose; **Caddy** already terminates HTTPS (required for mic later and for service workers). Plain-HTTP fallback ports 8100–8199 per homelab conventions (see `~/code/homelab/README.md`; add a row there).
- **Docker** is the owner's one hard stack requirement. Otherwise the stack is chosen for this product (owner explicitly did not want reuse of their previous projects' stack by default).
- **Copyright:** real-music audio only comes from files the student uploads; those never leave the device.
- **Licensing:** avoid AGPL dependencies (e.g. Essentia.js) in the product; sample libraries need attribution tracking.
- **Apple:** future iOS app must allow in-app account deletion (guideline 5.1.1(v)), Sign in with Apple if any social login is offered (4.8), and outside the US digital subscriptions sold in-app need IAP (US storefront allows external purchase links since 2025). Must not be baked out by the v1 data model.

## 3. Pedagogy

### 3.1 Position (researched; reviewed by simulated aural-skills teacher and music-cognition researcher)
- **Relative pitch is the core.** Adults rarely acquire absolute pitch (Van Hedger 2019: 1 of 6 selected adults after 32h; Wong et al. 2025: average ~7 of 12 notes at ≥90% after 8 weeks, 2 near-expert). "Recognising notes" = find the tonic → hear scale degrees → translate to letters using one reference.
- **Functional training first:** establish the key (cadence/drone), then ask the scale degree. Intervals are taught as movement between degrees; isolated interval drills are optional. (Practitioner consensus; no controlled head-to-head study exists — state it that way in course copy.)
- **Real music early:** from Course 2 every course has "try it on your music" exercises using the student's uploaded songs.
- **Pop/rock modality matters:** Mixolydian (♭7), Dorian, borrowed chords, blues ♭3 are common (Temperley & de Clercq 2013) and are taught explicitly.
- **Singing:** "hum it, then reveal" is a **core** self-graded step (sing → reveal → grade *nailed / close / missed*). No mic in v1. Self-grades count with lower weight toward mastery than auto-graded answers. Non-singing alternative exists for every hum step (tap candidates on keyboard).
- **Pitch anchors:** a core lesson for memorising 1–2 reference pitches (e.g. a familiar song's opening note, an open string) so the student can name a tonic's letter without an instrument.

### 3.2 Curriculum
Parallel strands (ear + harmony + rhythm-light) rather than strictly serial units. Each course pairs ear training with the theory behind it.

| # | Course | Ear | Theory | Real music (uploads) |
|---|---|---|---|---|
| 1 | Notes & keyboard (skippable via test-out) | higher/lower, half/whole steps | note names, accidentals, octaves | — |
| 2 | Finding home | tonic; degrees 1-3-5 then all 7 in major; bass root; I/IV/V | major scale, keys, key signatures, circle of fifths (static) | tap the tonic over a loop |
| 3 | Melody | phrase dictation by degree, 3 → 8–16 notes, non-tonic starts, pentatonic; intervals as degree motion; pitch anchors | intervals | loop-a-phrase, find notes one by one |
| 4 | Minor & modes | minor degrees early; major vs minor; Mixolydian, Dorian, Aeolian; blues ♭3 | relative/parallel keys, modes, pentatonic/blues scales | tonic + mode of own songs |
| 5 | Chords & progressions | triad quality, bass root, Roman-numeral loops (I–V–vi–IV, vi–IV–I–V…), cadences, borrowed chords (♭VII, iv) | triads, diatonic harmony, borrowed chords | identify the loop |
| 6 | Real songs | full key-finding workflow, modulation spotting, transcription | synthesis | full workflow + analyser comparison |

**Rhythm-light strand** (Courses 2–5): tap the beat, mark the downbeat, mark phrase endings. No notation.
**Dropped:** 7th-chord theory (maybe later). **Later, optional:** absolute-pitch track.

### 3.3 Learning mechanics
- **Skill nodes** are the unit of progress (e.g. `degree.5.major.piano`, `mode.mixolydian.identify`). Lessons teach; exercises exercise skills.
- **Mastery rule:** ≥90% over the last 20 graded trials of a skill, spanning ≥2 keys and ≥2 timbres; self-graded trials weighted lower (exact weight: builder's call, start 0.5). Optional response-time cap.
- **Blocked → interleaved:** new material practised in isolation until it meets threshold, then mixed with earlier material (interleaving evidence is conditional, not settled).
- **Timbre staging:** one timbre while acquiring, then widen, then lines inside a full generated arrangement.
- **Review scheduling:** per skill node, from rolling accuracy, with expanding intervals (simple, deterministic; no FSRS — it's built for discrete flashcards). Computed on device from the attempts log.
- **Random keys** for every question unless the exercise is explicitly about pitch anchors.
- **Daily session:** ~10 min, auto-assembled from due reviews + next new material.

## 4. Product & UX

### 4.1 Navigation
Three bottom tabs: **Today**, **Learn** (course map + lessons), **Song lab**. Profile (progress, settings, credits, account) from the header. Desktop: same IA, sidebar instead of tabs.

### 4.2 Screens
- **Onboarding:** theory first (owner feedback on the M1 demo, 2026-11-27): a new user meets the first lesson's short theory pages (what home is, why a cadence plays, what degrees mean, with playable examples) before any exercise, with each new degree heard in context in several keys. Then a **warm-up** of ~5 unscored questions: tapping a choice previews it in the key before committing, the first question is guided (what the cadence, Replay and Play tonic are for), and each answer gets a one-line explanation of its resolution ("5 walks down to 1: hear how it wanted to go home"). Warm-up answers do not count toward mastery. Then the first scored session, short (~10 questions). Never drop a user into exercises they have not been introduced to. Then goal/instrument → **audio check** (unlock audio, silent-switch warning, headphones, tap-latency calibration) → account created after the first session. Default notation: numbers for scale degrees, letters for note names (see §4.5 for solfège).
- **Today:** one "Start practice" button; weekly goal ("4 of 5 days"); capability statements ("You can hear degrees 1–5 in any key"); next milestone.
- **Learn:** strands with skill nodes showing mastery rings; per-course "test out".
- **Lesson:** short interactive theory pages with inline playable examples and mini-checks.
- **Exercise player:** full-screen, sparse. Answer pad shows only the degrees in the current skill set (chromatic as a second row later), big targets in the lower half. Replay and "play tonic" buttons. After answering, notes resolve to the tonic with a one-line explanation of what the resolution shows; wrong answers play yours vs correct. Replay plays the whole question (cadence, then note). Tap anywhere to continue (auto-advance optional); cadence skippable on repeats in the same key. Desktop shortcuts (1–7, space = replay).
- **Session summary:** accuracy per skill, what improved, what's due; spring celebration only on mastery.
- **Song lab:** upload ("this file never leaves your device"), waveform, A–B loop snapping to beats, slow-down preserving pitch, drone of a candidate tonic under the song, tap-the-tonic, phrase transcription over a loop. **Student answers first**, then the analyser reveal in plain language ("likely A minor; could be C major") with key timeline.
- **Profile:** mastery grid, accuracy trends, practice calendar, settings (notation, instruments, theme, reminders), credits/licences, account (incl. deletion).

### 4.3 Engagement rules
Weekly goal is the primary metric; any daily streak is repairable and never shamed. At most one opt-in reminder. No XP, leaderboards, loot. Progress described as abilities.

### 4.4 Visual direction (owner: "sleek, modern"; designer owns details, UI can evolve)
- Dark default (near-black neutrals), one accent colour; light theme supported.
- **Fixed colour per scale degree**, always paired with the number/shape (colour-blind safe), used consistently across pad, keyboard, analyser.
- Inter or Geist variable font, self-hosted; tabular numerals; large display numerals for degrees.
- Sparse player; denser Learn/Profile.
- Motion 150–250 ms, transform/opacity only; springs only on success; **visuals synced to audio** (keys/degrees light as notes sound).
- Restyled components — must not look like a stock template.
- Accessibility: WCAG 2.2 AA, colour never the only signal, screen-reader labels for music widgets, reduced motion respected.

### 4.5 Language & solfège
- **Content language: English** (UI strings still in message files for later translation).
- **Scale degrees are always numbers** (1–7 with ♭/♯). Note names are letters by default, or **fixed-do** syllables (do = C, as taught in Belgium and much of continental Europe — the owner's background) as a display option.
- **Movable-do** (do = tonic) is only an optional label on scale degrees, never the default, and never shown on the same screen as fixed-do note names. Course 2 explains the difference once.

## 5. Approaches considered (owner chose A)
- **A. Web app + own server from day one** — accounts from the start (one user), server-side progress, payments later are an addition. *Chosen.*
- B. Browser-only, no server — fastest start; accounts/sync/payments later force a data-layer rewrite; progress lost on cleared storage.
- C. Hosted BaaS (Supabase/Firebase) — ready auth/DB but heavy or impossible to self-host; vendor lock-in.
- Mobile: same web app wrapped with **Capacitor** (one codebase; audio is all Web Audio) rather than React Native.

## 6. Architecture

### 6.1 Shape
pnpm workspaces monorepo:
```
apps/web        React SPA (PWA on web; Capacitor shell later)
apps/api        HTTP API, serves built SPA in production
packages/engine music theory helpers, exercise generators, grading, audio engine, key analyser (framework-independent TS)
packages/content course/lesson/exercise/skill definitions + schemas
packages/shared API schemas/types shared by web and api
```
No Turbo/Nx yet.

### 6.2 Content as data
- Courses, lessons, exercise templates and skills are files in `packages/content`, validated against schemas in CI, interpreted by one exercise engine. Later movable to DB + authoring UI.
- **Stable IDs** (slugs) for every course, lesson, exercise template and skill — never derived from file order.
- Exercises are mostly **procedurally generated** from parameters with a seeded RNG; generators carry a version.

### 6.3 Progress data
- **Append-only attempts log is the source of truth:** client-generated UUIDv7, user id, skill id(s), exercise template id, content version, generator version, seed + parameters, answer, correct / self-grade, latency, client timestamp.
- Mastery and review schedule are **derived** and rebuildable from the log (computed on device; server can recompute).
- `user_id` on every user-owned table from day one.
- **Offline:** attempts are written to an IndexedDB outbox on the device and uploaded via an idempotent batch endpoint (dedupe by attempt id). Not TanStack Query's persisted mutations (fragile across reloads).

### 6.4 Accounts & payments
- Real account with login from v1 (the Pi is internet-reachable). Self-hosted auth library with DB adapter so auth tables live in our schema; bearer tokens for the future native app.
- **Entitlements table**, provider-neutral (`source: stripe | apple | google`, product, status, period), as the sole source of truth for access. Not built out in v1 beyond the table and an "always entitled" rule for now.

### 6.5 Audio
- Own small engine over the Web Audio API (`AudioBufferSourceNode` scheduling); sampler library optional behind the engine's interface. Plays notes, chords, cadences, drones, generated multi-instrument arrangements.
- Notes triggered by touch start **on `pointerdown`**, no React round-trip; AudioContext unlocked on first gesture; `latencyHint: 'interactive'`.
- **iOS:** `navigator.audioSession.type = 'playback'` (feature-detected) so the silent switch doesn't mute; handle `interrupted` state; native shell later sets AVAudioSession `.playback`.
- **Samples:** self-hosted, trimmed (e.g. Salamander Grand Piano CC-BY, one velocity layer, every ~3rd note, compressed, ~1–3 MB); a credits/licence manifest per sample pack, shown in the app.

### 6.6 Key analyser (in-house, no AGPL)
- Decode upload on the main thread via `OfflineAudioContext`, mono, ~11 kHz; limit ~10 min / 50 MB; accept MP3, AAC/M4A, WAV, FLAC (OGG/Opus best effort). Transfer samples to a Web Worker.
- In the worker: large-frame FFT (8192–16384) or constant-Q → log-compressed chroma; **tuning-offset estimation**; separate **bass chroma**; windowed (~10–20 s) analysis with smoothing for modulation.
- Key templates stored as data (Krumhansl–Kessler, Temperley, Albrecht–Shanahan, pop/EDM profiles); default chosen by evaluation.
- Output: **tonic and mode separately** (incl. modal/ambiguous), top-3 candidates with confidence, key timeline.
- **Accuracy expectation:** ~55–70% fully correct on pop/rock (estimate). Evaluated with MIREX weighted score on synthetic cadences in all keys + a small labelled song set; threshold in CI. Presented as an opinion to check by ear.

### 6.7 Web/app shell
- PWA (service worker, offline) **on web only**; Capacitor's iOS WebView doesn't support service workers, so native builds bundle samples. Request persistent storage on web (Safari evicts after 7 days unused).
- Safe areas (`viewport-fit=cover`, `env(safe-area-inset-*)`, `100dvh`), `touch-action` and pointer capture for multi-touch keyboard.
- UI strings in message files from day one (i18n-ready); notation is a separate setting, not a translation.
- Per-route error screens; explicit "tap to enable sound" state.
- Minimum browsers: iOS/Safari 16.4+, Chrome 111+.

### 6.8 Stack (builder's/Claude's call, reviewed by simulated architect + frontend + audio engineers)
| Concern | Choice |
|---|---|
| Language | TypeScript everywhere |
| Web | React 19 + Vite SPA, TanStack Router (code-split routes), TanStack Query (reads only), `idb`/Dexie for outbox |
| Styling | Tailwind CSS v4 + CSS-variable design tokens; shadcn/ui on Base UI (only components needed), restyled |
| Motion | Motion via `LazyMotion` (`domAnimation`); CSS transitions elsewhere |
| Icons/fonts | Lucide (per-icon imports); self-hosted Inter/Geist |
| i18n | Lingui |
| Music theory | Tonal |
| PWA | vite-plugin-pwa / Workbox (web only) |
| API | Hono + zod OpenAPI (one client approach: generated OpenAPI client *or* Hono RPC, not both) |
| DB | PostgreSQL + Drizzle (pinned; committed `drizzle-kit generate` migrations; never `push` in prod) |
| Auth | Better Auth (pinned) with Drizzle adapter |
| Logging | pino structured logs, `/healthz` |
| Tests | Vitest; fast-check property tests for generators/theory; API integration tests against real Postgres; a few Playwright E2E; audio tested at the event-list level + OfflineAudioContext render checks; analyser accuracy suite |
| Dev UI | `/dev/widgets` route (no Storybook in v1) |
| Native (later) | Capacitor; Stripe/RevenueCat later |

### 6.9 Deployment & ops
- One ARM64 image (API + built SPA) built with buildx in CI, plus a Postgres container, via Docker Compose; joins the homelab `proxy` network behind Caddy; next free port in 8100–8199; row added to homelab README.
- Postgres data on the NAS data drive (the Compose plugin's Data folder), not the SD card. Tuned for a 4 GB host shared with Caddy and Jukebox (e.g. `shared_buffers` 128 MB) with container memory limits.
- Nightly `pg_dump` to a backup folder on the NAS, keeping the last 14; restore tested once. **Known risk:** backups on the same device don't survive a disk failure — copy them off the NAS before real users arrive.
- Uptime check against `/healthz`.

### 6.10 Settled after builder review (Claude's calls)
- **Grading "try it on your music":** the student answers first, then the analyser reveal; the student then **self-grades** (same weight as other self-grades). The student can mark a song's key as **verified** (e.g. checked against a trusted source); later attempts on that song are auto-graded against it. Never auto-graded against the analyser alone. Per song, only a file fingerprint (hash), title the student types, and verified key are stored and synced — never audio.
- **Registration & login (v1):** registration **closed**; accounts created via a CLI command on the server (owner only for now). Login with email + password, plus passkeys. **No outbound mail in v1**: password reset is via the CLI. Public signup, email verification, magic links and social login (→ Sign in with Apple) come with the multi-user phase.
- **Analyser test data:** CI runs synthetic cadences/arrangements in all keys and modes. The labelled real-song set is the owner's own files, kept outside the repo, and runs as a local-only suite (`pnpm test:analyser:songs <dir>` with a labels file). Start with ~30 songs labelled by the owner.
- **Reminders:** cut from v1 (no push/mail infrastructure). The setting appears with the multi-user phase.

## 7. Release checks
Each release: real iPhone (silent switch, interruptions, PWA resume) and a mid-range Android device.

## 8. Calls made on the owner's behalf (please check)
- Working name "Tonic".
- Stack in §6.8 (owner delegated stack choice; Docker the only fixed requirement).
- Weekly goal instead of daily streak as the main metric.
- Three-tab navigation; numbers as default notation.
- Dropped ts-fsrs, Tone.js, Meyda, Zustand, Storybook from earlier drafts.
- Self-grade weight 0.5; mastery threshold 90%/20 trials/2 keys/2 timbres.
- 7th chords dropped from v1 curriculum.

## 9. Left to the builder
Exact lesson-by-lesson content within the course outlines; colour palette values; exact window sizes and smoothing for the analyser; sample selection; schema field names; CI provider.
