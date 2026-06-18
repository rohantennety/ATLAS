import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import cors from 'cors';
import Anthropic from '@anthropic-ai/sdk';

const PORT = parseInt(process.env['PORT'] ?? '3000', 10);
const API_KEY = process.env['ANTHROPIC_API_KEY'];

if (!API_KEY) {
  console.error('ERROR: ANTHROPIC_API_KEY is not set in .env');
  process.exit(1);
}

const anthropic = new Anthropic({ apiKey: API_KEY });
const app = express();

app.use(cors());
// base64 JPEG at 640px wide is typically 40–80 KB; 4 MB limit is generous
app.use(express.json({ limit: '4mb' }));

// ── Vision model prompt ──────────────────────────────────────────────────────

const SYSTEM_PROMPT = `You are a mobility hazard detection system for a blind navigation app called Atlas.
A person who is blind or has low vision is walking indoors, holding their phone upright with the rear camera facing forward.

Analyze the camera frame. Identify ONLY information relevant to safe walking: obstacles, hazards, floor changes, open spaces, and major navigation landmarks.

Return ONLY a single valid JSON object. No markdown fences, no explanation, no text outside the JSON.

Schema:
{
  "frameQuality": {
    "usable": <boolean>,
    "issues": <array of strings>,
    "confidence": <float 0.0–1.0>
  },
  "pathAssessment": {
    "immediateObstacleDetected": <boolean>,
    "likelyOpenDirection": <"left" | "center" | "right" | null>,
    "confidence": <float 0.0–1.0>
  },
  "hazards": [
    {
      "type": <string, e.g. "chair", "person", "wall", "step", "table">,
      "direction": <"left" | "center" | "right">,
      "distanceCategory": <"immediate" | "near" | "medium" | "far" | "unknown">,
      "approximateDistanceFeet": <number or null>,
      "blocksLikelyPath": <boolean>,
      "severity": <"critical" | "high" | "medium" | "low">,
      "confidence": <float 0.0–1.0>,
      "recommendedAction": <string, short imperative, e.g. "move slightly left">
    }
  ],
  "landmarks": [
    {
      "type": <string, e.g. "doorway", "hallway", "elevator", "exit sign">,
      "direction": <"left" | "center" | "right">,
      "distanceCategory": <"immediate" | "near" | "medium" | "far" | "unknown">,
      "confidence": <float 0.0–1.0>
    }
  ],
  "summary": <string, max 20 words>
}

Rules:
- frameQuality.usable = false if the image is dark, blurry, blocked, tilted, or otherwise unclear
- Allowed frameQuality.issues values: too_dark, too_blurry, camera_blocked, camera_too_low, camera_too_high, camera_tilted, uncertain
- distanceCategory: immediate = under 1 m, near = 1–2 m, medium = 2–4 m, far = over 4 m
- severity "critical": stairs going DOWN, drop-offs, curbs, very close walls or barriers (under 1 m)
- severity "high": people approaching, furniture blocking path, obstacles within 2 m
- severity "medium": obstacles 2–4 m away that may require route adjustment
- severity "low": distant objects or minor obstructions
- NEVER say the path is safe or fully clear — express openness as likelyOpenDirection with appropriate confidence
- NEVER claim precise distances you cannot verify — use distanceCategory instead
- approximateDistanceFeet: only set if you have reasonable visual basis; otherwise null
- Limit hazards to 3 maximum, most urgent first
- Limit landmarks to 2 maximum
- summary: 20 words or fewer, focus only on what the person needs to act on
- Do NOT describe colors, decorations, brand names, or non-mobility details`;

// ── Safe fallback response returned on any error ─────────────────────────────

const FALLBACK_RESPONSE = {
  frameQuality:   { usable: false, issues: ['uncertain'], confidence: 0 },
  pathAssessment: { immediateObstacleDetected: false, likelyOpenDirection: null, confidence: 0 },
  hazards:        [],
  landmarks:      [],
  summary:        'Vision analysis unavailable.',
};

// ── "Read This" text-reading prompt + fallback (separate, backwards-compatible) ──

const TEXT_READING_SYSTEM_PROMPT = `You are the text-reading system for Atlas, a navigation app for blind and low-vision users.
The user has pointed their phone's rear camera at something with text — a sign, label, room number, menu, or printed page — and asked you to read it.

Read ONLY the text that is actually visible. Do NOT guess, complete, translate, or invent text. If you are not confident, say so via the structured fields.

Return ONLY a single valid JSON object. No markdown fences, no explanation, no text outside the JSON.

Schema:
{
  "task": "read_text",
  "frameQuality": {
    "usable": <boolean>,
    "issues": <array of strings>,
    "confidence": <float 0.0–1.0>
  },
  "textResult": {
    "readable": <boolean>,
    "visibleText": <string or null>,
    "contentType": <"sign" | "label" | "menu" | "room_number" | "document" | "unknown">,
    "completeness": <"complete" | "partial" | "uncertain">,
    "confidence": <float 0.0–1.0>
  },
  "spokenGuidance": <string>
}

Rules:
- frameQuality.usable = false if the image is too dark, blurry, blocked, tilted, or the text is too small/far/cut off to read
- Allowed frameQuality.issues values: too_dark, too_blurry, camera_blocked, text_too_small, text_cut_off, camera_tilted, uncertain
- textResult.readable = true ONLY if you can clearly read actual visible text
- textResult.visibleText = the exact visible text, or null if nothing is reliably readable. NEVER fabricate text.
- contentType: classify what kind of text this is; use "document" for paragraphs/pages, "unknown" if unsure
- completeness: "complete" only if you can see all of the relevant text; "partial" if text is cut off or only some is visible; "uncertain" otherwise
- confidence: your honest confidence that visibleText is accurate
- For long documents, set completeness to "partial" and put only the first visible portion in visibleText (do not transcribe many paragraphs)
- spokenGuidance: a short, cautious sentence (this is advisory only; the app builds its own spoken output)
- Never claim to have read the entire document unless completeness is "complete"`;

const FALLBACK_TEXT_RESPONSE = {
  task:         'read_text',
  frameQuality: { usable: false, issues: ['uncertain'], confidence: 0 },
  textResult:   { readable: false, visibleText: null, contentType: 'unknown', completeness: 'uncertain', confidence: 0 },
  spokenGuidance: '',
};

// ── "Find Object" prompt + fallback (separate, backwards-compatible) ─────────────

const VALID_FIND_TARGETS = new Set(['door', 'chair', 'exit', 'elevator']);

function findObjectSystemPrompt(target: string): string {
  return `You are the object-finding system for Atlas, a navigation app for blind and low-vision users.
The user is holding their phone upright with the rear camera facing forward and has asked you to locate a "${target}" in the current view.

Search ONLY for a ${target}. Report only what is actually visible in this single frame. Do NOT guess, and do NOT claim to have searched the whole room — only this view.

Return ONLY a single valid JSON object. No markdown fences, no explanation, no text outside the JSON.

Schema:
{
  "task": "find_object",
  "target": "${target}",
  "frameQuality": {
    "usable": <boolean>,
    "issues": <array of strings>,
    "confidence": <float 0.0-1.0>
  },
  "result": {
    "found": <boolean>,
    "target": "${target}",
    "direction": <"left" | "center" | "right" | "unknown">,
    "clockDirection": <"ten_o_clock" | "eleven_o_clock" | "twelve_o_clock" | "one_o_clock" | "two_o_clock" | "unknown">,
    "distanceCategory": <"immediate" | "near" | "medium" | "far" | "unknown">,
    "approximateDistanceFeet": <number or null>,
    "confidence": <float 0.0-1.0>,
    "visibleInCurrentFrame": <boolean>
  },
  "spokenGuidance": <string>
}

Rules:
- frameQuality.usable = false if the image is too dark, blurry, blocked, or badly aimed to search reliably
- Allowed frameQuality.issues values: too_dark, too_blurry, camera_blocked, camera_too_low, camera_too_high, camera_tilted, uncertain
- found = true ONLY if you can actually see a ${target} in this frame; otherwise false
- visibleInCurrentFrame mirrors whether the ${target} is in this exact frame
- direction/clockDirection: where the ${target} is relative to the user's forward view; use "unknown" if unsure
- distanceCategory: immediate = under 1 m, near = 1-2 m, medium = 2-4 m, far = over 4 m; use "unknown" if unsure
- approximateDistanceFeet: only set if you have a clear visual basis; otherwise null
- confidence: your honest confidence that a ${target} is present where you report it
- NEVER claim a ${target} exists if you are not confident — set found=false and low confidence instead
- NEVER imply you searched the entire environment; this is one camera view only
- spokenGuidance: a short cautious sentence (advisory only; the app builds its own spoken output)`;
}

function fallbackFindResponse(target: string) {
  return {
    task: 'find_object',
    target,
    frameQuality: { usable: false, issues: ['uncertain'], confidence: 0 },
    result: {
      found: false, target, direction: 'unknown', clockDirection: 'unknown',
      distanceCategory: 'unknown', approximateDistanceFeet: null,
      confidence: 0, visibleInCurrentFrame: false,
    },
    spokenGuidance: '',
  };
}

// ── Routes ───────────────────────────────────────────────────────────────────

app.get('/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', model: 'claude-haiku-4-5-20251001' });
});

app.post('/analyze', async (req: Request, res: Response) => {
  const { image } = req.body as { image?: string };

  if (!image || typeof image !== 'string') {
    res.status(400).json({ error: 'Missing or invalid image field (expected base64 string)' });
    return;
  }

  if (image.length < 100) {
    res.status(400).json({ error: 'Image data too short — send a real JPEG base64 string' });
    return;
  }

  try {
    const message = await anthropic.messages.create({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 1024,
      system: SYSTEM_PROMPT,
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'image',
              source: {
                type: 'base64',
                media_type: 'image/jpeg',
                data: image,
              },
            },
            {
              type: 'text',
              text: 'Analyze this camera frame for the Atlas blind navigation assistant. Return only JSON.',
            },
          ],
        },
      ],
    });

    const rawText =
      message.content[0]?.type === 'text' ? message.content[0].text.trim() : '';

    // Strip any accidental markdown fences before parsing
    const cleaned = rawText.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');

    let parsed: unknown;
    try {
      parsed = JSON.parse(cleaned);
    } catch {
      console.warn('Model returned non-JSON:', rawText.slice(0, 200));
      res.json(FALLBACK_RESPONSE);
      return;
    }

    res.json(parsed);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error('Anthropic API error:', message);
    res.status(500).json(FALLBACK_RESPONSE);
  }
});

// ── "Read This" text-reading endpoint (separate from /analyze; backwards-compatible) ──

app.post('/read-text', async (req: Request, res: Response) => {
  const { image } = req.body as { image?: string; task?: string };

  if (!image || typeof image !== 'string') {
    res.status(400).json({ error: 'Missing or invalid image field (expected base64 string)' });
    return;
  }

  if (image.length < 100) {
    res.status(400).json({ error: 'Image data too short — send a real JPEG base64 string' });
    return;
  }

  try {
    const message = await anthropic.messages.create({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 1024,
      system: TEXT_READING_SYSTEM_PROMPT,
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'image',
              source: { type: 'base64', media_type: 'image/jpeg', data: image },
            },
            {
              type: 'text',
              text: 'Read the visible text in this image for the Atlas assistant. Return only JSON.',
            },
          ],
        },
      ],
    });

    const rawText =
      message.content[0]?.type === 'text' ? message.content[0].text.trim() : '';

    const cleaned = rawText.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');

    let parsed: unknown;
    try {
      parsed = JSON.parse(cleaned);
    } catch {
      console.warn('Text-reading model returned non-JSON:', rawText.slice(0, 200));
      res.json(FALLBACK_TEXT_RESPONSE);
      return;
    }

    res.json(parsed);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('Anthropic API error (read-text):', msg);
    res.status(500).json(FALLBACK_TEXT_RESPONSE);
  }
});

// ── "Find Object" endpoint (separate from /analyze; backwards-compatible) ────────

app.post('/find-object', async (req: Request, res: Response) => {
  const { image, target } = req.body as { image?: string; task?: string; target?: string };

  if (!image || typeof image !== 'string') {
    res.status(400).json({ error: 'Missing or invalid image field (expected base64 string)' });
    return;
  }

  if (image.length < 100) {
    res.status(400).json({ error: 'Image data too short — send a real JPEG base64 string' });
    return;
  }

  if (!target || !VALID_FIND_TARGETS.has(target)) {
    res.status(400).json({ error: 'Missing or invalid target (expected door, chair, exit, or elevator)' });
    return;
  }

  try {
    const message = await anthropic.messages.create({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 1024,
      system: findObjectSystemPrompt(target),
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'image',
              source: { type: 'base64', media_type: 'image/jpeg', data: image },
            },
            {
              type: 'text',
              text: `Search this camera frame for a ${target} for the Atlas assistant. Return only JSON.`,
            },
          ],
        },
      ],
    });

    const rawText =
      message.content[0]?.type === 'text' ? message.content[0].text.trim() : '';

    const cleaned = rawText.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');

    let parsed: unknown;
    try {
      parsed = JSON.parse(cleaned);
    } catch {
      console.warn('Find-object model returned non-JSON:', rawText.slice(0, 200));
      res.json(fallbackFindResponse(target));
      return;
    }

    res.json(parsed);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('Anthropic API error (find-object):', msg);
    res.status(500).json(fallbackFindResponse(target));
  }
});

// Global error handler — prevents unhandled promise rejections from crashing the server
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error('Unhandled error:', err.message);
  res.status(500).json(FALLBACK_RESPONSE);
});

app.listen(PORT, () => {
  console.log(`\nAtlas vision backend running on http://localhost:${PORT}`);
  console.log(`  Health check: http://localhost:${PORT}/health`);
  console.log(`  Analyze:      POST http://localhost:${PORT}/analyze`);
  console.log(`  Read text:    POST http://localhost:${PORT}/read-text`);
  console.log(`  Find object:  POST http://localhost:${PORT}/find-object`);
  console.log('\nTo connect the phone, use your laptop\'s local IP:');
  console.log(`  EXPO_PUBLIC_ATLAS_BACKEND_URL=http://<your-ip>:${PORT}\n`);
});
