@AGENTS.md

# Atlas — Claude Code Project Context

**Atlas** is a voice-first situational-awareness assistant for blind and low-vision users. It uses a forward-facing phone camera, on-device sensors, concise spoken guidance, and push-to-talk voice commands to help users detect nearby obstacles and navigate more confidently.

> **Atlas is an assistive-awareness tool, not a replacement for a white cane, guide dog, human guide, mobility training, or emergency services.** It must never be presented as a safety guarantee.

---

## 1. Current Implementation Status

### Built and bundling cleanly (TypeScript passes, bundle exports without errors)

- **Demo Mode** — MockVisionService cycles 6 pre-scripted obstacle scenarios; works without any API key or backend.
- **Live Camera Mode architecture** — LiveVisionService sends resized JPEG frames to the Express backend; backend calls Claude claude-haiku-4-5-20251001 and returns a strict JSON schema; mobile never holds a private API key.
- **Rear camera preview and permissions** — `expo-camera` CameraView; permission strings declared in `app.json` for iOS `infoPlist` and Android `permissions`.
- **Orientation checks** — Accelerometer at 10 Hz via `expo-sensors`; low-pass filtered; detects too_low, too_high, too_tilted, shaky; suppresses scanning while orientation is bad.
- **Text-to-speech** — `expo-speech`; CRITICAL severity interrupts and clears queue; others are rate-limited.
- **Speech queue and per-label cooldowns** — `SpeechQueue` class enforces `MAX_QUEUE_DEPTH=2`; per-severity cooldowns (critical 2.5 s, high 6 s, medium 12 s, low 30 s); separate 15 s cooldown for frame-quality messages.
- **Structured vision contract** — `VisionResponse` schema with full `validateVisionResponse()` that never throws; malformed backend responses are replaced with safe defaults rather than crashing the app.
- **Frame-quality detection** — Backend signals when camera is too dark, blurry, blocked, or misaimed; app speaks the issue instead of uncertain obstacle guidance.
- **Auto-fallback** — After `MAX_CONSECUTIVE_FAILURES=3` consecutive live-mode errors, Atlas automatically switches to Demo Mode and announces the fallback.
- **Priority engine** — Four severity tiers; orientation warnings fire immediately; frame issues take priority over low-confidence detections; per-label cooldown tracked separately.
- **Debug panel** — Toggled via "Show Debug" button; shows mode, orientation, last analysis source/latency/failures, scene detections, speech queue, and full voice debug state.
- **Push-to-talk voice command architecture** — Full PTT state machine, echo prevention (TTS stopped before mic opens), modular command parser (intent + Find target extraction) and shared executor, `speak()` and `analyzeNow()` methods on the engine.
- **Quick-command chips** — Scrollable horizontal chips (Read This, Find Door/Chair/Exit/Elevator, What is ahead?, Describe area, Clearer path, Repeat, Start, Stop); work without speech recognition in Expo Go.
- **Expo Go fallback** — `ExpoSpeechRecognitionModule.isRecognitionAvailable()` checked at runtime; if absent, PTT button shows "Voice Requires Dev Build" and is disabled; chips remain fully functional.
- **"Read This" text-reading mode** — Single-shot (not continuous). Voice "Read this" / "What does this say?" / "Read the sign", plus a Read This chip, route through the shared command system to `useTextReading`. Demo Mode rotates 6 labeled "Demo OCR result" scenarios (Exit, Room 204, Restroom, Caution: Wet Floor, Elevator, + one blurry/unreadable). Live Mode captures one fresh frame and calls the backend `/read-text` endpoint. Strict `TextReadResponse` schema with `validateTextReadResponse()` (never throws); on-device `buildSpokenReading()` builds cautious phrasing and enforces a confidence floor (`MIN_TEXT_CONFIDENCE=0.5`) and spoken-length cap (`MAX_SPOKEN_TEXT_CHARS=240`). Raw provider text is never spoken verbatim.
- **"Find Object" mode** — Single-shot (not continuous). Targets: **door, chair, exit, elevator** only. Voice ("Find a door", "Where is the exit?", "Do you see an elevator?", "Help me locate a chair") and four Find chips route through the shared command system to `useFindObject`. The parser extracts both the `find_object` intent and the target; "Find something" (no target) prompts "Try saying find a door, chair, exit, or elevator." Demo Mode rotates labeled "Demo Object Finder result" scenarios per target (found left/right, mid-confidence, low-confidence-suppressed, and not-found). Live Mode captures one fresh frame and calls `/find-object` with the target. Strict `FindObjectResponse` schema with `validateFindObjectResponse()` (never throws); on-device `buildSpokenFinding()` uses clock/left-center-right phrasing, hedged language ("appears"/"may be"), enforces a confidence floor (`MIN_FIND_CONFIDENCE=0.5`, positives below it are suppressed), and frames negatives as current-view-only ("I do not see … in the current view"). Subtle haptics on capture begin and on a confident find.

### Not yet verified on a physical device

- Any real-phone behavior (camera, TTS, haptics, orientation).
- Live Camera Mode end-to-end (requires backend running and `EXPO_PUBLIC_ATLAS_BACKEND_URL` set).
- Push-to-talk voice recognition (requires a development build — not available in Expo Go).
- Haptic feedback via `expo-haptics`.

### Requires backend + API key configuration before it can be tested

- Live Camera Mode (`AtlasMode = 'live'`).
- All commands that call `analyzeNow()` in live mode.
- **Live "Read This" text reading** — the `/read-text` backend route and `LiveTextReadingService` request path are implemented, but real OCR/vision results require a configured `ANTHROPIC_API_KEY` and have **not** been verified against the live provider. Demo Mode reading is fully functional and labeled as simulated.
- **Live "Find Object" search** — the `/find-object` backend route and `LiveFindObjectService` request path are implemented, but real detection results require a configured `ANTHROPIC_API_KEY` and have **not** been verified against the live provider. Demo Mode finding is fully functional and labeled as simulated.

### Intentionally not implemented yet

- Arbitrary object search (Find Object is limited to door/chair/exit/elevator), full room mapping, person tracking, facial recognition.
- Always-on wake-word listening.
- Indoor mapping, route planning, or turn-by-turn navigation.
- Full-document / multi-page OCR, handwriting recognition, and language translation (Read This is deliberately single-shot, short-text only).
- Production-grade safety guarantees.

---

## 2. Product Behavior and Safety Language Rules

These rules are **non-negotiable** and must be preserved across all future changes.

- **Never say a path is safe or guaranteed clear.** Use hedged language: "appears," "possible," "may be," "no immediate obstacle detected in the current camera view."
- **Never say "you are clear" or "the path is clear."** The server system prompt enforces this; the mobile guidance engine and command executor must also respect it.
- Image-quality and orientation warnings take priority over uncertain obstacle guidance.
- Atlas prioritizes: immediate hazards > likely path blockers > stairs/floor level changes > doorways and openings > clearer direction.
- Avoid unnecessary visual description. Speak only what is relevant to immediate navigation unless the user explicitly asked for a description.
- Never overwhelm the user with constant speech. The cooldown system and `MAX_QUEUE_DEPTH` enforce this in code.
- **Stop TTS before opening the microphone.** `useVoiceCommands` calls `Speech.stop()` and waits 180 ms before activating speech recognition. Never remove this echo-prevention step.
- Do not add always-listening wake-word behavior yet.
- Push-to-talk is the intended interaction model.
- Confidence below `MIN_HAZARD_CONFIDENCE=0.45` suppresses hazard announcements entirely.

**"Read This" text-reading rules:**
- Never invent or auto-complete text. If uncertain, say the text is unreadable and suggest a correction.
- Never read text below `MIN_TEXT_CONFIDENCE=0.5` as fact — suppress it with an honest "too unclear to read reliably" message.
- Use cautious phrasing ("The visible sign appears to say…", "I can read…", "I can only see part of the text").
- Cap spoken text at `MAX_SPOKEN_TEXT_CHARS=240`; for long documents, read only the first visible portion and flag it as partial.
- The raw provider/OCR output is **never** spoken verbatim — the on-device `buildSpokenReading()` is the single source of truth for what Atlas says.
- Read This is single-shot: capture one fresh frame per request; never start continuous OCR.

**"Find Object" rules:**
- Targets are limited to door, chair, exit, elevator. Do not add arbitrary object search.
- Never claim an object definitely exists if confidence is below `MIN_FIND_CONFIDENCE=0.5` — suppress with "I cannot reliably locate …".
- Never imply the whole environment was searched. A negative is always framed as the current view only ("I do not see … in the current view. Slowly turn the phone and try again.").
- Prefer left/center/right and clock-style directions; only mention distance category when confidence ≥ `MIN_DISTANCE_CONFIDENCE` (0.65), and never speak precise feet.
- Frame-quality / orientation problems take priority over uncertain search results.
- The raw provider output is **never** spoken verbatim — on-device `buildSpokenFinding()` is the single source of truth.
- Find Object is single-shot: one fresh frame per request; never continuously search.

---

## 3. Physical Phone-Use Assumptions

The user is expected to:

- Hold the phone vertically in **portrait orientation**.
- Hold it at approximately **chest height**.
- Point the **rear camera forward**, roughly parallel to the ground.
- Keep it as **steady as possible**.
- Avoid pointing it at the floor, ceiling, or sideways.

When orientation is unreliable, Atlas speaks a **concise correction** (e.g., "Camera too low. Raise the phone slightly.") and suspends obstacle analysis until orientation recovers. The cooldown for re-announcing orientation issues is `ORIENTATION_COOLDOWN_MS=8000` ms.

---

## 4. Architecture and File Map

### Expo / React Native

| What | Path |
|---|---|
| Expo SDK version | `~56.0.12` (see `package.json`) |
| React / RN versions | React 19.2.3 / RN 0.85.3 |
| Package manager | **npm** (`package-lock.json` present) |
| App entry point | `index.ts` → `App.tsx` |
| Expo config | `app.json` |
| TypeScript config | `tsconfig.json` (strict; excludes `server/`) |

### Source layout

```
src/
  types/index.ts                   — all shared TypeScript types and interfaces
  constants/
    obstacles.ts                   — timing constants, thresholds, queue limits
    phrases.ts                     — all spoken strings (activation, orientation, fallback)
  hooks/
    useCamera.ts                   — CameraView ref, takePictureAsync, resize to 640px JPEG
    usePhoneOrientation.ts         — Accelerometer, low-pass filter, shaky detection
    useAtlasEngine.ts              — main engine: scan loop, speak(), analyzeNow(), start/stop
    useVoiceCommands.ts            — PTT state machine, expo-speech-recognition, Expo Go guard
    useTextReading.ts              — "Read This" single-shot: orientation gate, fresh capture, haptics, safe fallback
    useFindObject.ts               — "Find Object" single-shot: confirmation, orientation gate, fresh capture, haptics, safe fallback
  services/
    vision/
      types.ts                     — VisionService interface
      schema.ts                    — VisionResponse schema, validateVisionResponse(), safe defaults
      mock.ts                      — MockVisionService: 6 scripted demo scenarios
      live.ts                      — LiveVisionService: HTTP to backend, AbortController timeout
    guidance/
      priorityEngine.ts            — PriorityEngine class, buildOpenPathText() (exported)
      speechQueue.ts               — SpeechQueue: CRITICAL interrupts, depth cap, status callback
    textReading/
      textReadingTypes.ts          — TextReadResponse schema, validateTextReadResponse(), buildSpokenReading(), safety constants
      textReadingService.ts        — TextReadingService iface; Mock (demo scenarios) + Live (/read-text)
    findObject/
      findObjectTypes.ts           — FindObjectResponse schema, validateFindObjectResponse(), buildSpokenFinding(), safety constants
      findObjectService.ts         — FindObjectService iface; Mock (per-target demo scenarios) + Live (/find-object)
    commands/
      commandTypes.ts              — AtlasCommand enum, ParsedCommand (incl. target), AtlasCommandContext (incl. readText, findObject)
      commandParser.ts             — normalize(), detectFindTarget(), parseCommand() (14 intent rules incl. READ_TEXT, FIND_OBJECT)
      executeCommand.ts            — executeAtlasCommand() (READ_TEXT, FIND_OBJECT + other cases)

  Note: the canonical `VisionTask` ('navigation' | 'describe_scene' | 'read_text' | 'find_object')
  and `FindObjectTarget` live in src/types/index.ts; the service modules re-export/import them.
  components/
    App.tsx (root)                 — App.tsx at repo root
    StatusBadge.tsx
    BigButton.tsx
    CameraPreview.tsx
    TranscriptArea.tsx
    ModeSelector.tsx               — Demo / Live Camera toggle
    DebugPanel.tsx                 — collapsible debug overlay
    PushToTalkButton.tsx           — Hold to Speak / Listening / Thinking / Unavailable
    QuickCommandChips.tsx          — horizontal chip bar
```

### Backend

| What | Path |
|---|---|
| Backend entry point | `server/server.ts` |
| Backend config | `server/package.json` |
| Runtime | `npx tsx server.ts` (TypeScript, no compile step) |
| Default port | `3000` (overridable via `PORT` env var) |
| Vision model used | `claude-haiku-4-5-20251001` |
| Endpoints | `GET /health`, `POST /analyze` (navigation), `POST /read-text` (Read This), `POST /find-object` (Find Object) |

### Environment variables

| Variable | Location | Notes |
|---|---|---|
| `ANTHROPIC_API_KEY` | `server/.env` | **Secret. Server-side only. Never in mobile code.** |
| `PORT` | `server/.env` | Optional; defaults to 3000 |
| `EXPO_PUBLIC_ATLAS_BACKEND_URL` | `.env` (root) | Non-secret backend URL; bundled into the app |

Example files: `.env.example` (root) and `server/.env.example`.

> **Secrets are gitignored.** `.gitignore` ignores `.env`, `.env.local`, `.env.*.local`, `server/.env`, and `server/.env.local`, while keeping `.env.example` and `server/.env.example` trackable (verified via `git check-ignore`).

---

## 5. How to Run and Validate

### Install dependencies

```sh
# Expo app (run from repo root)
npm install

# Backend (run from server/ directory)
cd server && npm install
```

### TypeScript check (Expo app only — run from repo root)

```sh
npx tsc --noEmit
```

The root `tsconfig.json` excludes `server/` intentionally; TypeScript for the server is checked separately if needed.

### Bundle check (no device needed)

```sh
npx expo export --platform android
npx expo export --platform ios
```

### Start Expo in Expo Go

```sh
npx expo start
```

Scan the QR code with the Expo Go app. Demo Mode works immediately. Live Camera Mode requires the backend to be running and `EXPO_PUBLIC_ATLAS_BACKEND_URL` set. Voice recognition shows "Voice Requires Dev Build" in Expo Go — chips still work.

### Start Expo for a development build (required for voice recognition)

```sh
npx expo start --dev-client
```

You must have a pre-built development build installed on the device (built via EAS or `npx expo run:android` / `npx expo run:ios`). No `eas.json` is present in the repo yet; create one before running EAS builds.

### Start the backend (required for Live Camera Mode)

```sh
# Copy and fill in server/.env first
cp server/.env.example server/.env
# Edit server/.env and set ANTHROPIC_API_KEY

cd server
npm run start        # production: npx tsx server.ts
npm run dev          # development: npx tsx --watch server.ts (auto-reloads)
```

Set `EXPO_PUBLIC_ATLAS_BACKEND_URL` in root `.env` to the machine's LAN IP:

```
EXPO_PUBLIC_ATLAS_BACKEND_URL=http://192.168.x.x:3000
```

### Tests and linting

There is **no lint script**. Validation gates:

```sh
npm run typecheck                                 # mobile app TypeScript (strict)
npm test                                          # 117 pure-logic / safety tests (tests/)
cd server && npx tsc --noEmit -p tsconfig.json    # backend TypeScript
npx expo export --platform ios                    # bundle/export sanity (repo root)
```

`npm test` runs `tests/run.ts` via the `tsx` binary bundled in `server/node_modules` —
**no Jest/Babel is added to the Expo app and no new production deps are introduced.**
Tests only import framework-free modules (parsers, validators, spoken-text builders);
they never import React Native or Expo native modules. `tests/` is excluded from the
app `tsconfig`. See `QA_CHECKLIST.md` for the hands-on device/backend test matrix.

---

## 6. Feature Matrix by Configuration

| Feature | Expo Go, no backend | Expo Go + backend | Dev build, no backend | Dev build + backend |
|---|---|---|---|---|
| Demo Mode scanning + TTS | ✅ | ✅ | ✅ | ✅ |
| Orientation checks | ✅ | ✅ | ✅ | ✅ |
| Quick-command chips | ✅ | ✅ | ✅ | ✅ |
| Read This / Find Object (Demo) | ✅ | ✅ | ✅ | ✅ |
| Live Camera Mode | ❌ | ✅ | ❌ | ✅ |
| Read This / Find Object (Live) | ❌ | ✅ | ❌ | ✅ |
| Push-to-talk voice recognition | ❌ | ❌ | ✅ | ✅ |

---

## 7. Environment and Secrets Rules

- `ANTHROPIC_API_KEY` lives **only** in `server/.env`. It must never appear in the Expo app source, `EXPO_PUBLIC_` variables, screenshots, commits, or chat.
- `EXPO_PUBLIC_ATLAS_BACKEND_URL` is intentionally non-secret (it is a local-network URL) and safe to bundle in the app.
- `.env` and `server/.env` must be gitignored. Verify this before any commit.
- The mobile app communicates with the backend only through the URL env var; it never constructs or stores an API key.
- **Never ask the user to paste an API key into chat.**

---

## 8. Known Limitations and Next Priorities

In priority order:

1. **Verify on a real phone in Demo Mode** — confirm camera, TTS, orientation, haptics, and chip commands all work before touching more code.
2. **Configure and verify the Anthropic backend + Live Camera Mode** — set `ANTHROPIC_API_KEY` in `server/.env`, run the backend, set `EXPO_PUBLIC_ATLAS_BACKEND_URL`, and test a real live analysis cycle.
3. **Verify push-to-talk in a development build** — build with `npx expo run:ios` or `npx expo run:android` (or EAS), confirm microphone permission, PTT state machine, echo prevention, and command execution.
4. **Verify live "Read This" against the real backend** — the request path and `/read-text` endpoint exist; confirm real OCR quality, frame-quality handling, and the confidence floor with a configured `ANTHROPIC_API_KEY`.
5. **Verify live "Find Object" against the real backend** — the request path and `/find-object` endpoint exist; confirm real detection quality, direction/clock accuracy, and that low-confidence positives are suppressed, with a configured `ANTHROPIC_API_KEY`.
6. **Finalize demo flow, pitch, and fallback plan** for hackathon presentation.

**Explicitly out of scope for the hackathon MVP:** arbitrary object search (beyond door/chair/exit/elevator), full room mapping, person tracking, facial recognition, indoor mapping, route planning, wake-word listening, full-document/multi-page OCR, handwriting recognition, translation, production-grade safety guarantees.

---

## 8a. QA Pass (regression + bug-fix audit)

A production-style QA pass was performed. Automated gates all green:
**app `tsc` clean · backend `tsc` clean · 117/117 tests pass · iOS bundle exports (635 modules) · backend exits cleanly with no key.** No secrets tracked; `.env`/`server/.env` confirmed gitignored.

Bugs found & fixed during this pass:

1. **Stale guidance after Stop / mode-switch** — `runScanCycle` and `analyzeNow` now re-check `isActive.current` after the `await analyze()` and drop the result, so Atlas never speaks navigation guidance after Stop or an auto-fallback mode switch. (`useAtlasEngine.ts`)
2. **SpeechQueue stale-callback corruption** — added a monotonic `generation` token; a late `onDone`/`onError` from a stopped or interrupted utterance is now ignored, preventing double-speak / mid-speech state flips. (`speechQueue.ts`)
3. **Parser false positive** — `"which way should I go?"` was misrouted to START because `go` was an over-greedy START keyword; `go` removed (clearer-path queries now route correctly). Surfaced by the test suite. (`commandParser.ts`)
4. **Malformed transcript hardening** — `parseCommand` now coerces non-string input safely (never throws). (`commandParser.ts`)
5. **Dead import** `CANNOT_ASSESS` removed from `useAtlasEngine.ts`.
6. **Accessibility/clarity** — `StatusBadge` idle label `PAUSED → READY`; badge exposes an `accessibilityLabel`/live-region so status changes are announced and color is not the only signal.

Known **unused mobile dependencies** (harmless — nothing imports them, so Metro does not bundle them; left in place to avoid lockfile churn): `@anthropic-ai/sdk` (server-only in reality), `expo-linear-gradient`, `expo-status-bar` (App uses RN `StatusBar`). Safe future cleanup: remove from the root `package.json` and run `npm install`.

Residual low risks (documented, not fixed): single-shot hooks may `setState` after unmount on a pending request (benign in React 19; timers are cleaned up); two different single-shot actions (e.g. Read This + Find) can run concurrently — output is still serialized by the speech queue with no crash.

Items that **cannot** be verified from this environment are enumerated in `QA_CHECKLIST.md` (📱 physical phone, 🛠️ dev build, 🔑 real API key / live backend).

---

## 9. Working Style for Future Claude Sessions

- **Inspect before changing.** Read the affected files before editing them.
- **Preserve all working behavior** unless explicitly asked to alter it. This includes Demo Mode, Live Camera Mode, camera permissions, orientation checks, speech queue, cooldown logic, backend integration, structured vision contract, debug panel, safety language, echo prevention, and the Expo Go fallback.
- **Do not remove Demo Mode.** It is the judge-facing fallback and the primary way to verify behavior without backend access.
- **Do not replace real functionality with fake/mock behavior** without explicitly saying so.
- **Keep implementation modular and TypeScript-first.** New features go in their own service or hook; types go in `src/types/index.ts`.
- **Run `npm run typecheck` and `npm test` after code changes** (and `npx expo export` for import-resolution sanity); fix all failures before declaring work complete.
- **Give a concise changed-file summary and exact run commands** at the end of any substantial change.
- **Never expose secrets.** Do not read, log, or echo the value of `ANTHROPIC_API_KEY`.
- **Be honest about what is implemented versus what is only planned.** If a feature has not been tested on a real device, say so.
- No multi-paragraph comment blocks. Short inline comments only where the *why* is non-obvious.
- No planning or analysis documents unless explicitly requested — work from conversation context.
