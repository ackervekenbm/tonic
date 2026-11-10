# M1: Foundation + First Playable Lesson — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The owner logs in to Tonic on the NAS, practises "Finding home" scale-degree exercises (1 vs 5, then 1-3-5) with piano and synth sounds, hears every answer resolve to the tonic, and sees mastery per skill; every attempt is stored on the device and synced to Postgres.

**Architecture:** pnpm monorepo. `packages/engine` holds framework-free TS (theory, seeded generators, grading, mastery, audio engine). `packages/content` holds course data validated by zod. `packages/shared` holds API schemas. `apps/api` is Hono + Drizzle + Better Auth and serves the built SPA. `apps/web` is a React SPA that keeps an IndexedDB attempts log and syncs it.

**Tech Stack:** TypeScript 5.9.3, Node 22, pnpm 10, React 19.3, Vite 8.3, TanStack Router 1.170 / Query 5.107, Tailwind CSS 4.3, Lingui 6.12, Motion 14.12 (LazyMotion), lucide-react, idb 8, tonal 6.5, Hono 4.13 + @hono/zod-openapi 1.6 + @hono/node-server 2.1, zod 4.6, Drizzle ORM 0.45.4 + drizzle-kit 0.31.11, postgres (postgres-js) 4.1, @electric-sql/pglite 0.5 (tests/dev), better-auth 1.7.20, pino 10, Vitest 5.1, fast-check 4.10, fake-indexeddb 6, node-web-audio-api 2.2, Playwright 1.65.

**Spec:** `docs/superpowers/specs/2026-11-10-platform-design.md` (roadmap: `docs/superpowers/plans/2026-11-10-roadmap.md`)

## Global Constraints

- Pin **exact** dependency versions (no `^`/`~`) in every `package.json`; commit `pnpm-lock.yaml`.
- No AGPL dependencies. Sample packs need a credits entry (`apps/web/public/samples/CREDITS.json`) shown in the app.
- Stable IDs: every course, lesson, exercise template and skill has a hand-written slug ID; never derive IDs from file/array order.
- Every attempt records: client UUIDv7 `id`, skill IDs, template ID, content version, generator version, seed, params, key, timbre, answer, correct / self-grade, latency, client timestamp.
- `user_id` on every user-owned table. Entitlements table exists, provider-neutral: `source ∈ {stripe, apple, google}`.
- Registration closed: no public sign-up. Accounts are created and passwords reset only via the server CLI. No outbound mail.
- Mastery: ≥90% over the last 20 graded trials of a skill, spanning ≥2 keys and ≥2 timbres; self-graded trials weigh 0.5.
- Random key for every question. Scale degrees always shown as numbers; note names letters by default, fixed-do (do = C) as an option; content in English.
- Dark theme default; fixed colour per scale degree, always paired with the number. Motion 150–250 ms, transform/opacity only, `prefers-reduced-motion` respected. WCAG 2.2 AA.
- Audio: notes triggered by touch start on `pointerdown` with no React round-trip; `latencyHint: 'interactive'`; `navigator.audioSession.type = 'playback'` when available; explicit "Tap to enable sound" state.
- UI strings in Lingui message catalogs (`apps/web/src/locales/en/messages.po`). Course content strings are plain English in `packages/content`.
- Browsers: Safari/iOS 16.4+, Chrome 111+. Container image: `linux/arm64`, `ghcr.io/ackervekenbm/tonic`.
- Drizzle migrations are generated with `drizzle-kit generate` and committed; never `drizzle-kit push` against production.
- Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **Audio locked** (first visit, iOS, tab returned from background): the player shows "Tap to enable sound" and plays after the tap; it never advances silently. → Task 9 test `shows enable-sound gate when engine is locked`.
2. **Offline or API down while practising**: attempts stay in the device log, sync later, nothing lost, nothing duplicated. → Task 8 test `flush keeps attempts when post fails`.
3. **Same batch posted twice** (retry after timeout) and **attempt id already owned by another user**: no duplicate rows; the other user's row is neither overwritten nor reported as accepted. → Task 6 tests `batch is idempotent`, `does not accept another user's attempt id`.
4. **Session expired mid-practice**: sync gets 401, attempts stay queued, the user is sent to login, and practice data survives. → Task 8 test `flush stops on 401 and keeps queue`.
5. **Rapid double tap on the answer pad**: exactly one attempt recorded per question. → Task 10 test `double tap records one attempt`.

---

## File Structure

```
package.json, pnpm-workspace.yaml, tsconfig.base.json, eslint.config.js, vitest.workspace.ts, .github/workflows/{ci.yml,docker.yml}
packages/engine/src/
  rng.ts            seeded RNG
  theory.ts         keys, degrees, MIDI, note naming, cadence
  events.ts         NoteEvent type + helpers
  exercises/degreeId.ts   generator, resolution, grading
  attempts.ts       AttemptRecord type (re-exported from shared schema)
  mastery.ts        mastery rule
  audio/samples.ts  sample manifest + nearest-sample mapping
  audio/engine.ts   AudioEngine (Web Audio)
  index.ts
packages/shared/src/api.ts      zod schemas: AttemptRecord, batch request/response, list response
packages/content/src/
  schema.ts         zod schemas Course/Lesson/ExerciseTemplate/Skill
  courses/finding-home.ts
  index.ts          loadContent(), contentVersion()
apps/api/src/
  db/schema.ts, db/client.ts, db/migrate.ts   (+ apps/api/drizzle/ migrations)
  auth.ts           Better Auth instance
  cli.ts            create-user / reset-password
  app.ts            createApp()
  routes/attempts.ts
  server.ts         entry: migrate, listen, static SPA
apps/web/src/
  main.tsx, router.tsx, styles/tokens.css, i18n.ts, locales/en/messages.po
  lib/api.ts, lib/auth.ts, lib/audio.ts (engine singleton + hook)
  sync/outbox.ts, sync/useSync.ts
  progress/useMastery.ts
  routes/{login,today,learn,lesson,practice,songlab,profile}.tsx
  components/{TabBar,AnswerPad,SoundGate,MasteryRing,DegreeBadge}.tsx
  practice/usePracticeSession.ts
deploy/compose.yml, Dockerfile, .dockerignore
```

---

### Task 1: Monorepo scaffold + seeded RNG

**Files:**
- Create: `package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`, `eslint.config.js`, `vitest.workspace.ts`, `.gitignore`, `.nvmrc` (`22`), `.github/workflows/ci.yml`
- Create: `packages/engine/{package.json,tsconfig.json,src/rng.ts,src/index.ts}`, `packages/engine/test/rng.test.ts`
- Create empty-package skeletons: `packages/shared`, `packages/content`, `apps/api`, `apps/web` (package.json + tsconfig only)

**Interfaces:**
- Produces: `createRng(seed: number): Rng` where `interface Rng { next(): number /* [0,1) */; int(min: number, maxInclusive: number): number; pick<T>(items: readonly T[]): T }`; `newSeed(): number` (uint32 from `crypto.getRandomValues`). Package names `@tonic/engine`, `@tonic/shared`, `@tonic/content`, `@tonic/api`, `@tonic/web`.
- Root scripts: `pnpm test` (vitest workspace), `pnpm lint`, `pnpm typecheck` (`tsc -b` / per package), `pnpm build`.

- [ ] **Step 1:** Install pnpm (`npm i -g pnpm@10.12.0` — pin whatever `npm view pnpm@10 version` reports as latest 10.x, set `packageManager` field). Create workspace files; `tsconfig.base.json` with `strict`, `noUncheckedIndexedAccess`, `moduleResolution: bundler`, `target: ES2022`. CI workflow: checkout, setup-node 22, pnpm, `pnpm install --frozen-lockfile`, `pnpm typecheck`, `pnpm lint`, `pnpm test`.
- [ ] **Step 2: Write the failing test** `packages/engine/test/rng.test.ts`:
  - `same seed gives same sequence`: two `createRng(42)` produce identical first 10 `next()` values.
  - `int stays in range`: fast-check — for any seed and `min<=max` in [-50,50], `int(min,max)` is integer in range.
  - `pick returns an element`: `pick(['a','b','c'])` ∈ input.
- [ ] **Step 3:** Run `pnpm --filter @tonic/engine test` → FAIL (module not found).
- [ ] **Step 4:** Implement `createRng` as mulberry32; `newSeed` via `crypto.getRandomValues(new Uint32Array(1))[0]`.
- [ ] **Step 5:** Run `pnpm test && pnpm lint && pnpm typecheck` → all PASS.
- [ ] **Step 6: Commit** `chore: scaffold monorepo and seeded rng`.

### Task 2: Music theory core

**Files:**
- Create: `packages/engine/src/theory.ts`, `packages/engine/src/events.ts`
- Test: `packages/engine/test/theory.test.ts`

**Interfaces:**
- Consumes: `tonal` (Note, Key, Interval helpers) for spelling.
- Produces:
  ```ts
  type Mode = 'major';                       // M1 only; 'minor' etc. added in M5
  type PitchClass = 0|1|2|3|4|5|6|7|8|9|10|11;
  interface Key { tonic: PitchClass; mode: Mode }
  type Degree = '1'|'2'|'3'|'4'|'5'|'6'|'7';  // chromatic degrees added in M3
  const MAJOR_KEYS: readonly Key[];          // 12 keys, tonic spelled per KEY_SPELLING
  const KEY_SPELLING: Record<PitchClass,string> // 0:'C',1:'Db',2:'D',3:'Eb',4:'E',5:'F',6:'F#',7:'G',8:'Ab',9:'A',10:'Bb',11:'B'
  function keyId(key: Key): string           // 'F#:major'
  function degreeToMidi(key: Key, degree: Degree, tonicMidi: number): number
  function tonicMidiInRange(key: Key, low: number, high: number): number // lowest tonic MIDI >= low with tonic+12 <= high
  function noteName(midi: number, key: Key, style: 'letter'|'fixed-do'): string // no octave
  interface NoteEvent { midi: number; time: number; duration: number; velocity: number } // seconds
  function cadence(key: Key, tonicMidi: number): NoteEvent[] // I–IV–V–I block chords, 4 chords × 0.6 s, root position in close voicing above tonicMidi-12 bass
  ```
- [ ] **Step 1: Write failing tests:**
  - `degreeToMidi`: C major, tonic 60: `'1'→60, '3'→64, '5'→67, '7'→71`; F# major tonic 66: `'7'→77`.
  - `noteName`: midi 77 in F# major letter → `'E#'`; midi 70 in F major letter → `'Bb'`; midi 60 fixed-do → `'do'`; midi 66 in F# major fixed-do → `'fa#'`; midi 61 in Db major fixed-do → `'reb'`.
  - `cadence`: C major tonic 60 returns 4 chords (events grouped by `time` 0, 0.6, 1.2, 1.8); chord 1 pitch classes {0,4,7}, chord 2 {5,9,0}, chord 3 {7,11,2}, chord 4 {0,4,7}; every event has `duration > 0` and `velocity` in (0,1].
  - property: for every key in `MAJOR_KEYS` and every degree, `(degreeToMidi(k,d,t) - t)` equals major-scale offset `[0,2,4,5,7,9,11]`.
- [ ] **Step 2:** Run `pnpm --filter @tonic/engine test theory` → FAIL.
- [ ] **Step 3:** Implement. Fixed-do syllables: `do re mi fa sol la si`, accidentals appended as `#`/`b` (Belgian convention, ASCII).
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** `feat(engine): music theory core`.

### Task 3: Degree-identification exercise generator

**Files:**
- Create: `packages/engine/src/exercises/degreeId.ts`
- Test: `packages/engine/test/degreeId.test.ts`

**Interfaces:**
- Consumes: `createRng`, `MAJOR_KEYS`, `degreeToMidi`, `tonicMidiInRange`, `cadence`, `NoteEvent`.
- Produces:
  ```ts
  type Timbre = 'piano' | 'synth';
  interface DegreeIdParams { mode: 'major'; degrees: Degree[]; timbres: Timbre[]; register: [number, number] }
  const DEGREE_ID_GENERATOR_VERSION = 1;
  interface DegreeIdQuestion {
    templateId: string; generatorVersion: number; seed: number; params: DegreeIdParams;
    key: Key; tonicMidi: number; timbre: Timbre;
    context: NoteEvent[];   // cadence
    prompt: NoteEvent[];    // single note, 1.0 s, starts 0.4 s after context ends
    choices: Degree[];      // = params.degrees, ascending
    answer: Degree;
    skillIds: string[];     // [`degree.${answer}.major`]
  }
  function generateDegreeId(templateId: string, params: DegreeIdParams, seed: number): DegreeIdQuestion
  function resolution(q: DegreeIdQuestion, degree: Degree): NoteEvent[]
  function gradeChoice(q: DegreeIdQuestion, choice: Degree): boolean
  ```
  Resolution rule: from the degree's MIDI, walk the major scale stepwise to the tonic — degrees 2,3,4 go **down** to `tonicMidi`; 5,6,7 go **up** to `tonicMidi+12`; degree 1 plays just the tonic. Notes 0.35 s apart, last note 1.0 s.
- [ ] **Step 1: Write failing tests:**
  - `deterministic`: same (templateId, params, seed) → deep-equal question.
  - `answer is one of params.degrees` and `key random`: over seeds 1..200, ≥8 distinct `keyId`s and every answer ∈ degrees (fast-check over seeds).
  - `tonic in register`: `tonicMidi >= register[0]` and `tonicMidi + 12 <= register[1]`.
  - `prompt starts after context`: `prompt[0].time === max(context end) + 0.4`.
  - `resolution`: C major tonic 60: degree `'3'` → midis `[64,62,60]`; `'5'` → `[67,69,71,72]`; `'1'` → `[60]`.
  - `gradeChoice` true only for `q.answer`.
  - `skillIds` equals `['degree.5.major']` when answer is `'5'`.
- [ ] **Step 2:** Run → FAIL.  **Step 3:** Implement (rng draws in fixed order: key, timbre, answer). **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** `feat(engine): degree identification generator`.

### Task 4: Shared attempt schema + mastery rule

**Files:**
- Create: `packages/shared/src/api.ts`, `packages/shared/src/index.ts`, `packages/engine/src/mastery.ts`
- Test: `packages/shared/test/api.test.ts`, `packages/engine/test/mastery.test.ts`

**Interfaces:**
- Produces (shared, zod 4):
  ```ts
  const AttemptRecord = z.object({
    id: z.uuid({ version: 'v7' }),
    skillIds: z.array(z.string().min(1)).min(1).max(8),
    templateId: z.string().min(1).max(100),
    contentVersion: z.string().length(12),
    generatorVersion: z.number().int().positive(),
    seed: z.number().int().min(0).max(4294967295),
    params: z.record(z.string(), z.unknown()),
    key: z.string().max(20),                 // keyId
    timbre: z.string().max(20),
    answer: z.string().max(50),
    correct: z.boolean().nullable(),          // null when self-graded
    selfGrade: z.enum(['nailed','close','missed']).nullable(),
    latencyMs: z.number().int().min(0).max(600000),
    clientTs: z.iso.datetime(),
  }).refine(a => (a.correct === null) !== (a.selfGrade === null));
  type AttemptRecord = z.infer<typeof AttemptRecord>;
  const AttemptBatchRequest = z.object({ attempts: z.array(AttemptRecord).min(1).max(500) });
  const AttemptBatchResponse = z.object({ accepted: z.array(z.uuid()) });
  const AttemptListResponse = z.object({ attempts: z.array(AttemptRecord), next: z.uuid().nullable() });
  ```
- Produces (engine): `interface Mastery { trials: number; accuracy: number; keys: number; timbres: number; mastered: boolean }`; `masteryOf(attempts: readonly AttemptRecord[], skillId: string): Mastery` — takes the last 20 attempts containing `skillId` by `clientTs`; score: `correct` → 1/0 weight 1; self-grade nailed 1, close 0.5, missed 0, weight 0.5; `accuracy = Σ w·score / Σ w`; `mastered = trials === 20 && accuracy >= 0.9 && keys >= 2 && timbres >= 2`.
- [ ] **Step 1: Write failing tests:**
  - shared: rejects record with both `correct` and `selfGrade` null; rejects `seed: -1`; accepts a valid fixture; batch of 501 rejected.
  - mastery: 20 correct across 2 keys × 2 timbres → `mastered: true, accuracy: 1`; 19 attempts → `mastered: false`; 20 correct, 1 key → false; 18 correct + 2 wrong (90%) → true; 17/3 → false; only the last 20 count (30 attempts, first 10 wrong, last 20 right → mastered); self-grades: 20 'close' → accuracy 0.5.
- [ ] **Step 2:** Run → FAIL.  **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** `feat: attempt schema and mastery rule`.

### Task 5: Content package — schema + "Finding home" course

**Files:**
- Create: `packages/content/src/{schema.ts,index.ts,courses/finding-home.ts}`
- Test: `packages/content/test/content.test.ts`

**Interfaces:**
- Consumes: `DegreeIdParams` type from `@tonic/engine`.
- Produces:
  ```ts
  Skill { id: string; title: string }
  ExerciseTemplate { id: string; kind: 'degree-id'; params: DegreeIdParams; questionCount: number }
  LessonPage = { type: 'text'; paragraphs: string[] } | { type: 'example'; label: string; play: 'cadence' | { degrees: Degree[] } }
  Lesson { id: string; title: string; pages: LessonPage[]; exercises: string[] /* template ids */; skills: string[] }
  Course { id: string; title: string; summary: string; lessons: string[] }
  interface Content { courses: Course[]; lessons: Lesson[]; templates: ExerciseTemplate[]; skills: Skill[] }
  function loadContent(): Content           // validated with zod, throws on invalid
  function contentVersion(c: Content): string // first 12 hex chars of SHA-256 of canonical JSON (keys sorted)
  ```
  IDs are kebab-case slugs matching `/^[a-z0-9]+(?:[-.][a-z0-9]+)*$/`.
- Course `finding-home` ("Finding home"), lessons:
  - `home-1-vs-5` — skills `degree.1.major`, `degree.5.major`; template `deg-1-5-major`: degrees `['1','5']`, timbres `['piano','synth']`, register `[48, 76]`, `questionCount: 20`.
  - `home-1-3-5` — skills `degree.1.major`, `degree.3.major`, `degree.5.major`; template `deg-1-3-5-major`: degrees `['1','3','5']`, same timbres/register, `questionCount: 20`.
  - Pages (implementer writes the copy, plain English, 2–4 short paragraphs each): what "home"/the tonic is; why the app plays a short chord progression first; that degrees are numbers (and that fixed-do `do` = C is a note name, not a degree); examples: `'cadence'`, `{degrees:['1','5']}` / `{degrees:['1','3','5']}`.
- [ ] **Step 1: Write failing tests:** `loadContent()` succeeds; all IDs unique within kind and match slug regex; every lesson's exercise/skill IDs and every course's lesson IDs resolve; every `skillIds` a template can produce (`degree.${d}.major` for d in params.degrees) is in the lesson's `skills`; `contentVersion` is 12 hex chars and stable across two calls; changing a lesson title changes it.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** `feat(content): schema and Finding home course`.

### Task 6: API — database, health, attempts sync

**Files:**
- Create: `apps/api/src/db/{schema.ts,client.ts,migrate.ts}`, `apps/api/drizzle.config.ts`, `apps/api/drizzle/*` (generated), `apps/api/src/app.ts`, `apps/api/src/routes/attempts.ts`
- Test: `apps/api/test/attempts.test.ts`, `apps/api/test/helpers.ts`

**Interfaces:**
- Consumes: `AttemptRecord`, `AttemptBatchRequest/Response`, `AttemptListResponse` from `@tonic/shared`.
- Produces:
  - Tables: `attempts` (`id uuid pk`, `user_id text not null → user.id`, `skill_ids text[]`, `template_id text`, `content_version text`, `generator_version int`, `seed bigint`, `params jsonb`, `key text`, `timbre text`, `answer text`, `correct boolean null`, `self_grade text null`, `latency_ms int`, `client_ts timestamptz`, `received_at timestamptz default now()`; index `(user_id, id)`); `entitlements` (`id uuid pk`, `user_id`, `source` enum `stripe|apple|google`, `product text`, `status text`, `period_end timestamptz null`, `created_at`). Better Auth tables (`user`, `session`, `account`, `verification`) generated by `@better-auth/cli generate` into `schema.ts`.
  - `createDb(url: string): { db: Db; close(): Promise<void> }` — `postgres://…` → postgres-js; `pglite://<dir>` or `pglite://memory` → PGlite. `// shortcut: PGlite only for tests/local dev (no Docker locally); production always uses postgres://`.
  - `migrate(db: Db): Promise<void>` — runs committed migrations from `apps/api/drizzle`.
  - `createApp(deps: { db: Db; auth: AuthPort; logger: pino.Logger }): OpenAPIHono` with routes:
    - `GET /healthz` → 200 `{ ok: true }` (runs `select 1`; 503 `{ ok: false }` on failure).
    - `POST /api/attempts/batch` (auth) body `AttemptBatchRequest` → 200 `AttemptBatchResponse`: inserts with `ON CONFLICT (id) DO NOTHING`; `accepted` = request IDs whose stored row has this user's `user_id`.
    - `GET /api/attempts?after=<uuid>&limit=<1..1000, default 500>` (auth) → `AttemptListResponse`, ordered by `id` ascending (UUIDv7 = time order), only this user's rows; `next` = last id when page is full, else null.
    - Unauthenticated → 401 `{ error: 'unauthorized' }`. Invalid body → 400.
  - `createApp` depends only on this auth port: `interface AuthPort { getSession(headers: Headers): Promise<{ user: { id: string } } | null>; handler(req: Request): Promise<Response> }` (Task 7's Better Auth instance satisfies it).
  - Test helper `makeTestApp(): Promise<{ app; db; as(userId: string): Record<string,string> /* request headers */ }>` using `pglite://memory` and a fake `AuthPort` that reads header `x-test-user`. Task 7 swaps the helper to real auth.
- [ ] **Step 1: Write failing tests** (fake `AuthPort` via `as(userId)` headers):
  - `healthz ok` → 200 `{ok:true}`.
  - `rejects unauthenticated` → 401 on both attempt routes.
  - `batch is idempotent`: post 3 attempts twice → both responses `accepted` all 3; table has 3 rows.
  - `does not accept another user's attempt id`: user A posts attempt X; user B posts attempt X (same id) → B's `accepted` is `[]`; row still belongs to A; B's GET doesn't return it.
  - `list pages in id order`: 5 attempts, `limit=2` → pages of 2,2,1 with `next` chaining, last `next: null`.
  - `rejects invalid body` → 400 for 501 attempts and for a malformed attempt.
- [ ] **Step 2:** Run `pnpm --filter @tonic/api test` → FAIL.
- [ ] **Step 3:** Implement schema; run `pnpm --filter @tonic/api drizzle-kit generate`; commit generated SQL. Implement `createDb`, `migrate`, `createApp`, routes.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** `feat(api): database, health and attempts sync`.

### Task 7: API — auth (closed registration) + CLI + server entry

**Files:**
- Create: `apps/api/src/auth.ts`, `apps/api/src/cli.ts`, `apps/api/src/server.ts`, `apps/api/.env.example`
- Modify: `apps/api/src/app.ts` (mount `/api/auth/*`, real session lookup), `apps/api/test/helpers.ts` (real auth)
- Test: `apps/api/test/auth.test.ts`

**Interfaces:**
- Consumes: `createDb`, `migrate`, `createApp`.
- Produces:
  - `createAuth(db: Db, opts: { baseURL: string; secret: string }): Auth` — Better Auth with Drizzle adapter (pg), `emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: 12 }`, `bearer()` plugin (future native app). Sessions via cookie on web.
  - `createUser(auth: Auth, input: { email: string; name: string; password: string }): Promise<{ id: string }>` and `resetPassword(auth: Auth, email: string, password: string): Promise<void>` — server-side only, work despite `disableSignUp` (use Better Auth's internal adapter + its password hasher).
  - CLI: `node apps/api/dist/cli.js create-user --email <e> --name <n>` and `reset-password --email <e>`; password read from stdin without echo (or `TONIC_PASSWORD` env for scripting); exits non-zero with a message on duplicate email / unknown email.
  - `server.ts`: env `DATABASE_URL`, `BETTER_AUTH_SECRET` (required, ≥32 chars, exit 1 otherwise), `BASE_URL`, `PORT` (default 8080), `STATIC_DIR` (default `../web/dist`); runs `migrate`, serves `createApp` + static files with SPA fallback to `index.html` for non-`/api` GETs; `Cache-Control: public, max-age=31536000, immutable` for `/assets/*`, `no-cache` for `index.html`; pino JSON logs; graceful shutdown on SIGTERM.
- [ ] **Step 1: Write failing tests:**
  - `public sign-up is rejected`: `POST /api/auth/sign-up/email` → 4xx, no user row.
  - `created user can sign in`: `createUser` then `POST /api/auth/sign-in/email` → 200 + session cookie; with cookie `GET /api/attempts` → 200.
  - `reset password`: after `resetPassword`, old password fails, new one works.
  - `duplicate email rejected` by `createUser`.
  - `short password rejected` (<12 chars).
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement; switch Task 6 tests' helper to real auth (`signIn` via `createUser` + sign-in), keep all Task 6 tests passing. **Step 4:** Run full api suite → PASS.
- [ ] **Step 5:** Manual check: `DATABASE_URL=pglite://./.data BETTER_AUTH_SECRET=$(openssl rand -hex 32) BASE_URL=http://localhost:8080 pnpm --filter @tonic/api dev`; `curl localhost:8080/healthz` → `{"ok":true}`.
- [ ] **Step 6: Commit** `feat(api): closed-registration auth, CLI and server`.

### Task 8: Web — app shell, design tokens, i18n, login, device attempts log + sync

**Files:**
- Create: `apps/web/{index.html,vite.config.ts,lingui.config.ts}`, `apps/web/src/{main.tsx,router.tsx,i18n.ts}`, `src/styles/tokens.css`, `src/locales/en/messages.po`, `src/lib/{api.ts,auth.ts}`, `src/sync/{outbox.ts,useSync.ts}`, `src/components/{TabBar,DegreeBadge}.tsx`, `src/routes/{login,today,learn,songlab,profile}.tsx`, `public/fonts/` (self-hosted Inter variable, OFL — add to CREDITS)
- Test: `apps/web/test/outbox.test.ts`, `apps/web/test/login.test.tsx`

**Interfaces:**
- Consumes: `AttemptRecord`, `AttemptBatchResponse`, `AttemptListResponse`.
- Produces:
  - `openAttemptLog(name = 'tonic'): Promise<AttemptLog>`; `interface AttemptLog { add(a: AttemptRecord): Promise<void>; all(): Promise<AttemptRecord[]>; unsynced(limit: number): Promise<AttemptRecord[]>; markSynced(ids: string[]): Promise<void>; merge(remote: AttemptRecord[]): Promise<void> /* insert missing as synced */; subscribe(fn: () => void): () => void }`. Single IndexedDB store keyed by `id`, with a `synced` flag index.
  - `flushOutbox(log: AttemptLog, post: (batch: AttemptRecord[]) => Promise<Response>): Promise<{ sent: number; status: 'ok' | 'offline' | 'unauthorized' }>` — batches of 500 until empty; marks only `accepted` IDs synced; network error → `'offline'`; 401 → `'unauthorized'`, stops, keeps queue.
  - `useSync()` — flushes on app start, after each attempt (debounced 2 s), on `online` and `visibilitychange→visible`; on start also pulls `GET /api/attempts?after=<last known>` pages into `merge`. On `'unauthorized'` navigates to `/login`.
  - `authClient` (`better-auth/react` `createAuthClient`, same origin), `useSession()`; routes other than `/login` redirect to `/login` without a session.
  - Router (TanStack Router, code-based, code-split routes): `/login`, `/` (Today), `/learn`, `/learn/$lessonId`, `/practice/$lessonId`, `/song-lab`, `/profile`. Bottom `TabBar` (Today, Learn, Song lab) on mobile, sidebar ≥ 1024 px; profile via header avatar. `/song-lab` shows "Coming in a later update". `/profile` shows email, notation setting (`letter | fixed-do`, stored in `localStorage` key `tonic.notation` wrapped in try/catch), credits from `/samples/CREDITS.json` + fonts, sign-out.
  - `tokens.css` (Tailwind v4 `@theme`): near-black neutrals, one accent, light theme under `[data-theme="light"]` and `prefers-color-scheme`; `--degree-1 … --degree-7` colours (distinct in protan/deutan simulation; `DegreeBadge` always renders the number); motion `--dur-fast: 150ms; --dur-base: 200ms; --dur-slow: 250ms`; safe-area spacing tokens from `env(safe-area-inset-*)`; `viewport-fit=cover`, `100dvh` layouts.
  - All UI strings via Lingui `t`/`<Trans>` macros, catalog `en`.
- [ ] **Step 1: Write failing tests** (vitest + jsdom + fake-indexeddb):
  - `add then unsynced returns it`; `markSynced removes from unsynced but keeps in all`.
  - `flush sends and marks accepted only`: post returns `accepted` of 2 out of 3 → 1 stays unsynced.
  - `flush keeps attempts when post fails` (fetch throws) → status `'offline'`, all still unsynced.
  - `flush stops on 401 and keeps queue` → `'unauthorized'`, nothing marked.
  - `merge inserts remote attempts as synced, no duplicates`.
  - `login`: renders email/password form; submitting calls `authClient.signIn.email` with values; shows error text on failure; no "sign up" link exists.
- [ ] **Step 2:** Run `pnpm --filter @tonic/web test` → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS; `pnpm --filter @tonic/web build` succeeds; `lingui extract` leaves no missing messages.
- [ ] **Step 5: Commit** `feat(web): app shell, tokens, login and attempt sync`.

### Task 9: Audio engine (samples + synth, iOS-safe unlock)

**Files:**
- Create: `packages/engine/src/audio/{samples.ts,engine.ts}`, `scripts/fetch-piano-samples.mjs`, `apps/web/public/samples/piano/*.mp3` (fetched), `apps/web/public/samples/CREDITS.json`, `apps/web/src/lib/audio.ts`, `apps/web/src/components/SoundGate.tsx`
- Test: `packages/engine/test/samples.test.ts`, `packages/engine/test/engine.render.test.ts`, `apps/web/test/soundgate.test.tsx`

**Interfaces:**
- Consumes: `NoteEvent`, `Timbre`.
- Produces:
  - `interface SampleManifest { baseUrl: string; samples: { midi: number; file: string }[] }`; `PIANO_MANIFEST` covering A0–C8 every 3rd semitone (files `A0.mp3, C1.mp3, Ds1.mp3, Fs1.mp3, …` as fetched); `nearestSample(m: SampleManifest, midi: number): { file: string; playbackRate: number }` (`rate = 2 ** ((midi - sampleMidi)/12)`, ties → lower sample).
  - `createAudioEngine(opts: { contextFactory: () => BaseAudioContext; fetchBuffer: (url: string) => Promise<ArrayBuffer> }): AudioEngine`
    ```ts
    type EngineState = 'locked' | 'loading' | 'ready' | 'interrupted';
    interface AudioEngine {
      getState(): EngineState; subscribe(fn: () => void): () => void; // for useSyncExternalStore
      unlock(): Promise<void>;       // call inside a user gesture: sets navigator.audioSession.type='playback' if present, ctx.resume(), loads piano
      play(events: NoteEvent[], timbre: Timbre): { endsAt: number; stop(): void };
      playNow(midi: number, timbre: Timbre): void;   // for pointerdown feedback, starts at ctx.currentTime
      stopAll(): void;
    }
    ```
    Piano: `AudioBufferSourceNode` per note at `playbackRate`, gain envelope (release 0.25 s). Synth: triangle `OscillatorNode` + gain ADSR (A 0.01, D 0.15, S 0.6, R 0.25). Events scheduled at `ctx.currentTime + 0.05 + event.time`. Context created with `{ latencyHint: 'interactive' }`. Listens to `statechange`: `'interrupted'`/`'suspended'` after ready → state `'interrupted'`.
  - `fetch-piano-samples.mjs`: downloads Salamander Grand Piano subset (`https://tonejs.github.io/audio/salamander/<Note>.mp3`) into `apps/web/public/samples/piano/`; idempotent; writes `CREDITS.json` entry `{ pack: 'piano', name: 'Salamander Grand Piano V3', author: 'Alexander Holm', license: 'CC-BY 3.0', url: 'https://archive.org/details/SalamanderGrandPianoV3' }`. Samples are committed (≈ 2 MB).
  - Web: `audio` singleton in `lib/audio.ts`, `useAudioState()` hook; `<SoundGate>` renders children when `ready`, otherwise a full-area "Tap to enable sound" button whose `onPointerDown` calls `unlock()` (also "Sound paused — tap to resume" for `'interrupted'`).
- [ ] **Step 1: Write failing tests:**
  - samples: `nearestSample(PIANO_MANIFEST, 60)` → `C4.mp3`, rate 1; midi 61 → `C4.mp3`, rate `2**(1/12)`; midi 62 → `Ds4.mp3`, rate `2**(-1/12)`.
  - render (node-web-audio-api `OfflineAudioContext`, 1 s, 22050 Hz, synth timbre): `play([{midi:69,time:0,duration:0.5,velocity:0.8}], 'synth')` → rendered buffer has RMS > 0.01 in 0.05–0.5 s and dominant FFT bin within ±3 % of 440 Hz; RMS < 0.001 after 0.9 s.
  - soundgate: `shows enable-sound gate when engine is locked`; pointerdown calls `unlock`; renders children when state becomes `ready`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement; run `node scripts/fetch-piano-samples.mjs`. **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** `feat: audio engine with piano samples and synth`.

### Task 10: Exercise player + session summary

**Files:**
- Create: `apps/web/src/practice/usePracticeSession.ts`, `apps/web/src/components/AnswerPad.tsx`, `apps/web/src/routes/practice.tsx`
- Test: `apps/web/test/practice.test.tsx`, `apps/web/test/answerpad.test.tsx`

**Interfaces:**
- Consumes: `loadContent`, `contentVersion`, `generateDegreeId`, `resolution`, `gradeChoice`, `newSeed`, `AudioEngine`, `AttemptLog`, `masteryOf`, `<SoundGate>`, `DegreeBadge`.
- Produces:
  - `usePracticeSession(lessonId: string, deps: { engine: AudioEngine; log: AttemptLog; now?: () => number; seed?: () => number })` → `{ phase: 'listening'|'answering'|'feedback'|'summary'; question; index; total; replay(); playTonic(); answer(d: Degree): void; next(): void; results: { skillId: string; correct: number; total: number }[] }`. Questions: each lesson template generated `questionCount` times (interleaved round-robin across templates). `answer` is ignored unless `phase === 'answering'` (guards double taps), records one `AttemptRecord` (UUIDv7 id via `uuid` `v7()`, `latencyMs` from end of prompt playback to answer, `contentVersion` from content, `clientTs` ISO), then plays `resolution(q, answer)`; if wrong, plays the chosen degree's resolution, a 0.5 s gap, then the correct one. Cadence is skipped (prompt only) when the key equals the previous question's key.
  - `<AnswerPad choices onAnswer disabled correct?: Degree chosen?: Degree>`: one large button per choice, in the lower half of the screen, coloured `--degree-n` with the big number; `onPointerDown` calls `engine.playNow` for the degree's MIDI *and* `onAnswer` (no state round-trip before sound); keys `1`–`7` map to degrees in `choices`; Space = replay, `T` = play tonic. Feedback marks correct/wrong with icon + text, not colour only.
  - Practice screen: full-screen, sparse; header progress bar `index/total`; replay and "Play tonic" buttons; after feedback "Tap anywhere to continue"; summary lists per-skill accuracy this session and current `masteryOf` status with "Mastered" badge, plus "Back to Learn". Wrapped in `<SoundGate>`. Celebration (Motion spring) only when a skill newly becomes mastered.
- [ ] **Step 1: Write failing tests** (fake engine recording calls, in-memory `AttemptLog`, fixed seeds):
  - `plays cadence then prompt on start`; `skips cadence when key repeats`.
  - `correct answer records attempt with correct=true` and all required fields (validate with `AttemptRecord.parse`).
  - `wrong answer plays chosen then correct resolution`.
  - `double tap records one attempt`: two `answer()` calls in the same tick → log has 1 record.
  - `summary after last question` shows per-skill counts.
  - answerpad: pressing key `5` calls `onAnswer('5')` when `'5'` ∈ choices; key `7` ignored when not in choices; pointerdown calls `playNow` before `onAnswer`; buttons have accessible names "Degree 5".
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** `feat(web): exercise player and session summary`.

### Task 11: Learn, lesson pages and Today

**Files:**
- Create: `apps/web/src/progress/useMastery.ts`, `apps/web/src/components/MasteryRing.tsx`, `apps/web/src/routes/lesson.tsx`; Modify: `routes/learn.tsx`, `routes/today.tsx`
- Test: `apps/web/test/learn.test.tsx`

**Interfaces:**
- Consumes: `loadContent`, `masteryOf`, `AttemptLog.all/subscribe`, `engine.play`, `cadence`, `degreeToMidi`.
- Produces:
  - `useMastery(): Map<string /* skillId */, Mastery>` — recomputed from the device log on change.
  - Learn: each course → lessons with `MasteryRing` (fraction of the lesson's skills mastered; ring also shows recent accuracy as text, e.g. "84%"), "Learn" (lesson pages) and "Practice" buttons.
  - Lesson route: renders `text` pages and `example` pages (button plays cadence or the listed degrees in a random key via the engine, inside `<SoundGate>`), then "Start practice".
  - Today: one primary "Start practice" button → `/practice/<first lesson with an unmastered skill>` (or the last lesson when all mastered), plus a capability line per mastered skill group, e.g. "You can hear degrees 1 and 5 in any key." (Weekly goal comes in M2.)
- [ ] **Step 1: Write failing tests:** with log fixtures — no attempts → Today targets `home-1-vs-5`; `degree.1.major` and `degree.5.major` mastered → Today targets `home-1-3-5` and shows "You can hear degrees 1 and 5 in any key."; Learn shows "1/2" skills mastered for `home-1-vs-5` when only one is.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** `feat(web): learn, lessons and today`.

### Task 12: End-to-end test

**Files:**
- Create: `e2e/playwright.config.ts`, `e2e/practice.spec.ts`, root script `pnpm e2e`

**Interfaces:**
- Consumes: built web + api server (`server.ts`) with `DATABASE_URL=pglite://memory`, a user created via `createUser` in global setup.
- [ ] **Step 1: Write the test** `practice.spec.ts` (Chromium, flags `--autoplay-policy=no-user-gesture-required`): log in → Today → Start practice → tap "Tap to enable sound" → answer 3 questions via keyboard → reload page → `GET /api/attempts` (with the page's cookie) returns 3 attempts; logging out and in again shows the same Learn accuracy.
- [ ] **Step 2:** Run `pnpm e2e` → FAIL before wiring, PASS after fixing any integration gaps found.
- [ ] **Step 3:** Add `pnpm e2e` to `ci.yml` (install Playwright Chromium).
- [ ] **Step 4: Commit** `test: end-to-end practice flow`.

### Task 13: Container image, CI publish, homelab stack, backups

**Files:**
- Create: `Dockerfile`, `.dockerignore`, `.github/workflows/docker.yml`, `deploy/compose.yml`, `deploy/README.md`
- Modify (homelab repo `~/code/homelab`): add `tonic/compose.yml`, `tonic/README.md`, README "Ports" + "Apps" rows, `caddy/compose.yml` Caddyfile block

**Interfaces:**
- Image `ghcr.io/ackervekenbm/tonic:latest` (+ `sha-<short>` tag), `linux/arm64`, multi-stage on `node:22-bookworm-slim`, runs as non-root, `CMD ["node","apps/api/dist/server.js"]`, `EXPOSE 8080`, `HEALTHCHECK` curl-less (`node -e "fetch('http://localhost:8080/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"`). CLI available as `docker exec tonic node apps/api/dist/cli.js create-user …`.
- `docker.yml`: on push to `main` (and manual), QEMU + buildx, build `linux/arm64`, push to GHCR with `GITHUB_TOKEN`; on PRs build only. Smoke job (amd64 build, start with `pglite://memory`, curl `/healthz`).
- `deploy/compose.yml` (pasted into OMV as stack `tonic`; uses OMV's `CHANGE_TO_COMPOSE_DATA_PATH` placeholder):
  - `tonic`: image above; env `DATABASE_URL=postgres://tonic:${POSTGRES_PASSWORD}@db:5432/tonic`, `BETTER_AUTH_SECRET`, `BASE_URL=https://tonic.ackervekenbm.duckdns.org`; `mem_limit: 256m`; `depends_on: db (healthy)`; networks `proxy` + `default`; host port `8182:8080` (next free in 8100–8199 — confirm in homelab README); json-file logging capped like the other stacks.
  - `db`: `postgres:17-alpine`, `command: ["postgres","-c","shared_buffers=128MB","-c","max_connections=20"]`, `mem_limit: 512m`, volume `CHANGE_TO_COMPOSE_DATA_PATH/tonic/db:/var/lib/postgresql/data`, `pg_isready` healthcheck.
  - `backup`: `postgres:17-alpine` running a shell loop: at 03:30 local time `pg_dump -Fc` to `/backups/tonic-YYYYMMDD.dump`, delete all but newest 14; volume `CHANGE_TO_COMPOSE_DATA_PATH/tonic/backups:/backups`; `mem_limit: 128m`.
  - Secrets (`POSTGRES_PASSWORD`, `BETTER_AUTH_SECRET`) only in the OMV stack Environment box; `.env.example` documents them.
- Homelab: Caddy block `@tonic host tonic.ackervekenbm.duckdns.org` → `reverse_proxy tonic:8080`; `tonic/README.md` in the style of `jukebox/README.md` (addresses, data folders, update = Pull → Up, create user command, restore command `pg_restore -c -d tonic /backups/<file>`).
- [ ] **Step 1:** Write Dockerfile, workflow, compose, docs.
- [ ] **Step 2:** Create the GitHub repo (`gh repo create ackervekenbm/tonic --private --source . --push`) — **only after the owner confirmed creating the GitHub repo**. Verify: CI and docker workflows green; `ghcr.io/ackervekenbm/tonic:latest` exists for arm64 (`gh api /user/packages/container/tonic/versions` lists it); set package visibility so the NAS can pull (private + `docker login` on the NAS, or public — owner's choice, ask).
- [ ] **Step 3:** Commit homelab changes in `~/code/homelab` (separate repo).
- [ ] **Step 4 (owner on NAS, guided):** paste stack, set env, Up; `docker exec tonic node apps/api/dist/cli.js create-user --email <owner> --name <owner>`; verify `curl -fsS https://tonic.ackervekenbm.duckdns.org/healthz` → `{"ok":true}`; log in from phone; after first 03:30 run, `ls <Data>/tonic/backups` shows a dump; do one restore into a scratch DB (`createdb tonic_restore_test && pg_restore -d tonic_restore_test …`) and drop it.
- [ ] **Step 5: Commit** `feat: container image, CI publish and deployment stack`.

---

## Self-review notes

- Spec coverage for M1 scope (see roadmap): mastery rule (T4), stable IDs + content version (T5), attempts log/outbox/idempotent sync (T4, T6, T8), closed registration + CLI, no mail (T7), entitlements table (T6), audio engine/iOS session/pointerdown (T9, T10), tokens/degree colours/i18n/safe areas (T8), 3-tab IA (T8), resolve-to-tonic feedback + cadence skip + shortcuts (T10), Today capability lines (T11), Docker/ARM64/Caddy/Postgres tuning/backups (T13). Deferred per roadmap: PWA/service worker, passkeys, weekly goal, onboarding/audio check, review scheduling, Song lab, analyser, other courses.
- Timbres: M1 ships piano + synth so the ≥2-timbre mastery rule is reachable.
