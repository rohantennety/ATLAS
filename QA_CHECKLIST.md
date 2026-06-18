# Atlas QA & Physical-Device Readiness Checklist

This file is safe to commit. It contains **no secrets**.

Legend for each item:

- 🟢 **code-tested** — covered by automated tests / type-check / bundle export in this environment.
- 📱 **requires physical phone** — must be verified by hand on a real device.
- 🔑 **requires backend credentials** — needs a real `ANTHROPIC_API_KEY` in `server/.env`.
- 🛠️ **requires development build** — needs an EAS / `expo run:*` dev build (not Expo Go).

Automated gate (run before any device session):

```sh
npm run typecheck                 # mobile app TypeScript (strict)
npm test                          # 117 pure-logic / safety tests
cd server && npx tsc --noEmit -p tsconfig.json   # backend TypeScript
npx expo export --platform ios    # bundle/export sanity (from repo root)
```

---

## A. Demo Mode on Expo Go

| Item | How to verify | Status |
|---|---|---|
| App launches, no red screen | `npx expo start`, open in Expo Go | 📱 |
| Camera permission **allow** → preview shows | Accept the OS prompt | 📱 |
| Camera permission **deny** → in-app "Allow Camera" prompt, no crash | Deny the OS prompt | 📱 |
| Start / Stop toggles status badge (READY ↔ SCANNING/SPEAKING) | Tap Start, then Stop | 📱 |
| Simulated navigation cycles 6 scenarios with spoken guidance | Start, wait through cycles | 📱 (logic 🟢) |
| Orientation warnings spoken when phone mis-aimed | Tilt phone down/up/sideways | 📱 (logic 🟢) |
| Text-to-speech audible and not overlapping | Listen during scanning | 📱 (queue logic 🟢) |
| Haptics on critical hazard / capture / found | Feel during demo | 📱 |
| "What is ahead?" chip speaks one concise result | Tap chip while scanning | 📱 (logic 🟢) |
| "Describe area" chip | Tap chip while scanning | 📱 (logic 🟢) |
| "Read This" chip cycles 6 demo OCR scenarios (incl. blurry refusal) | Tap repeatedly | 📱 (logic 🟢) |
| Find Door / Chair / Exit / Elevator chips speak cautious result | Tap each | 📱 (logic 🟢) |
| Debug Panel shows MODE / SCENE / VOICE / TEXT / OBJECT sections; demo labelled "Demo …" | Tap Show Debug | 📱 (wiring 🟢) |
| Switching Demo ↔ Live disabled while active; stops first | Toggle mode mid-scan | 📱 (logic 🟢) |
| Rapid Start taps do not double-start; rapid chip taps do not overlap speech | Spam-tap | 📱 (guards 🟢) |
| Stop cancels queued non-critical speech immediately | Stop while speaking | 📱 (queue 🟢) |
| No "Reset" feature exists (by design) — N/A | — | 🟢 |

## B. Development build (voice / push-to-talk)

| Item | How to verify | Status |
|---|---|---|
| Microphone permission **allow** | First PTT press | 🛠️📱 |
| Microphone permission **deny** → debug shows DENIED, no crash | Deny prompt | 🛠️📱 |
| PTT press → "Listening…", partial transcript appears | Hold button, speak | 🛠️📱 |
| PTT release → "Thinking…" → command executes | Release | 🛠️📱 |
| Unclear command → "I did not understand…" | Mumble | 🛠️📱 (parser 🟢) |
| Atlas does **not** transcribe its own speech (TTS stopped before mic opens) | Speak right after a result | 🛠️📱 (code path present 🟢) |
| Atlas does **not** auto-resume listening after speaking | Observe after result | 🛠️📱 |
| Stop Atlas while listening → no crash | Edge tap | 🛠️📱 |
| In Expo Go the PTT button shows "Voice Requires Dev Build" and is disabled; chips still work | Open in Expo Go | 📱 (logic 🟢) |

## C. Live Camera backend

| Item | How to verify | Status |
|---|---|---|
| `GET /health` returns `{status:"ok", model:…}` | `curl http://<ip>:3000/health` | 🔑 |
| Server refuses to start without `ANTHROPIC_API_KEY` (exit 1, clear msg) | run server with key unset | 🟢 (verified) |
| Navigation frame analysis returns guidance | Live mode, scanning | 🔑📱 |
| "Read This" live frame → cautious reading or honest "unavailable" | Live mode | 🔑📱 |
| "Find Object" live frame → cautious finding or "unavailable" | Live mode | 🔑📱 |
| Stale result suppressed after Stop / mode-switch | Stop mid-request | 🟢 (guard added) |
| Orientation gate blocks live capture when mis-aimed | Tilt during live | 🔑📱 (logic 🟢) |
| Backend down / 500 / malformed JSON → safe fallback, no crash | Kill server mid-use | 🔑📱 (validators 🟢) |
| Slow network → 8 s timeout → safe fallback | Throttle network | 🔑📱 (timeout 🟢) |
| Auto-fallback to Demo after 3 consecutive live failures | Force failures | 🔑📱 (logic 🟢) |

### Backend endpoint manual tests (🔑 — need a running server with a key)

```sh
# health
curl -s http://localhost:3000/health
# missing image → 400, structured error, no stack trace
curl -s -X POST http://localhost:3000/analyze -H 'Content-Type: application/json' -d '{}'
# invalid target → 400
curl -s -X POST http://localhost:3000/find-object -H 'Content-Type: application/json' -d '{"image":"<base64>","target":"banana"}'
# oversized payload → handled by 4mb limit → safe error
```

Confirm responses never include: an API key, environment variables, request headers, or a raw stack trace. (Server logs errors locally only; clients receive safe fallback shapes.)

---

## Known limitations that CANNOT be verified from this environment

- All 📱 items: real camera frames, audible TTS, haptics, accelerometer behavior, OS permission prompts.
- All 🛠️ items: speech recognition (the native module is absent in Expo Go).
- All 🔑 items: real OCR / object-detection / navigation quality from the Anthropic provider.
- Real-world accuracy and safety of live model output (the app enforces hedged language and confidence floors, but cannot guarantee the model is correct).

**Atlas is an assistive-awareness aid — it supplements, and never replaces, a white cane, guide dog, human guide, mobility training, or emergency services.**
