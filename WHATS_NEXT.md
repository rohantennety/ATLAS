# Atlas: Quick Handoff

## What Atlas is

Atlas is a voice-first situational-awareness assistant for blind and low-vision users. The user holds the phone upright at chest height with the rear camera facing forward; Atlas gives forward navigation guidance, answers "what is ahead?", reads short signs/labels, and locates a door, chair, exit, or elevator.

**Atlas is an assistive-awareness tool — not a replacement for a white cane, guide dog, human guide, mobility training, or emergency help. It never guarantees a route is safe.**

## What is already built

- **Demo Mode** — fully simulated, works with **no API key and no backend**.
- **Live Camera Mode** architecture (frames → secure backend → Claude).
- Forward navigation guidance + "What is ahead?" / "Describe this area".
- **Read This** (short signs/labels/menus, single-shot).
- **Find Door / Chair / Exit / Elevator** (single-shot).
- Text-to-speech with a bounded speech queue and cooldowns.
- Push-to-talk voice architecture (needs a dev build to actually listen).
- Quick-command chips that work in Expo Go without voice.
- Judge-facing debug panel.
- Safe fallbacks, hedged language, and confidence thresholds everywhere.

## What you should do first

1. Run Demo Mode locally.
2. Test it on a real phone via Expo Go (scan the QR code).
3. Follow `QA_CHECKLIST.md` for hands-on validation.
4. Configure the backend **only after** Demo Mode is confirmed.
5. Test Live Camera features with real camera frames.
6. Test push-to-talk via a development build.

Exact commands (from `package.json`):

```sh
npm install                 # install app deps (run in repo root)
cd server && npm install    # install backend deps
npm start                   # start Expo (alias: npx expo start)
npm test                    # 117 pure-logic / safety tests
npm run typecheck           # strict TypeScript check
cd server && npm run start  # start backend (npx tsx server.ts)
```

## Backend setup needed for real AI

- Copy `server/.env.example` → `server/.env`; set `ANTHROPIC_API_KEY` there **only**.
- Never put keys in Expo client code, `EXPO_PUBLIC_` variables, GitHub, screenshots, or chat.
- Copy `.env.example` → `.env` and set `EXPO_PUBLIC_ATLAS_BACKEND_URL` to your laptop's LAN URL (e.g. `http://<laptop-ip>:3000`).
- Phone and laptop must be on the same Wi-Fi.

## What is not yet verified

- Real phone camera behavior.
- Real text-to-speech and haptics.
- Development-build push-to-talk.
- Real Anthropic vision quality (navigation, OCR, object finding).
- Real backend latency and fallback behavior.

## Demo fallback

If Live Camera or backend setup fails, just use **Demo Mode** and the visible quick-command chips:

- What is ahead
- Read This
- Find Door
- Find Exit

## Where to look for more detail

- `CLAUDE.md` — architecture, safety rules, and coding conventions.
- `QA_CHECKLIST.md` — full hands-on testing matrix.
- `DEMO_RUNBOOK.md` — not yet created.
