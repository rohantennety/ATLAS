/**
 * Strict contract for the Atlas "Read This" text-reading feature.
 *
 * This is intentionally separate from the navigation VisionResponse contract so
 * the two evolve independently. The backend returns JSON matching TextReadResponse;
 * the mobile app validates it before any value is spoken.
 *
 * SAFETY: The final spoken sentence is always built on-device by buildSpokenReading()
 * from validated structured fields — the raw provider text is never spoken verbatim,
 * and uncertain/low-confidence text is never read aloud as fact.
 */

// Task discriminator for the shared backend vision pipeline.
// Canonical definition lives in src/types; re-exported here for convenience.
export type { VisionTask } from '../../types';

export type TextReadIssue =
  | 'too_dark'
  | 'too_blurry'
  | 'camera_blocked'
  | 'text_too_small'
  | 'text_cut_off'
  | 'camera_tilted'
  | 'uncertain';

export type TextContentType =
  | 'sign'
  | 'label'
  | 'menu'
  | 'room_number'
  | 'document'
  | 'unknown';

export type TextCompleteness = 'complete' | 'partial' | 'uncertain';

export interface TextReadFrameQuality {
  usable: boolean;
  issues: TextReadIssue[];
  confidence: number; // 0.0 – 1.0
}

export interface TextResult {
  readable: boolean;
  visibleText: string | null;
  contentType: TextContentType;
  completeness: TextCompleteness;
  confidence: number; // 0.0 – 1.0
}

export interface TextReadResponse {
  task: 'read_text';
  frameQuality: TextReadFrameQuality;
  textResult: TextResult;
  /**
   * Provider's suggested spoken sentence. Stored for debug only — NEVER spoken
   * directly. The on-device buildSpokenReading() is the single source of truth
   * for what Atlas actually says.
   */
  spokenGuidance: string;
}

// ── Tunable safety thresholds ────────────────────────────────────────────────

/** Below this OCR confidence, Atlas refuses to read the text as fact. */
export const MIN_TEXT_CONFIDENCE = 0.5;

/** Hard cap on how many characters Atlas will speak — prevents reading a whole page. */
export const MAX_SPOKEN_TEXT_CHARS = 240;

/** Defensive cap on stored/validated text length. */
export const MAX_VISIBLE_TEXT_STORE = 600;

const VALID_ISSUES = new Set<string>([
  'too_dark', 'too_blurry', 'camera_blocked',
  'text_too_small', 'text_cut_off', 'camera_tilted', 'uncertain',
]);
const VALID_CONTENT_TYPES = new Set<string>([
  'sign', 'label', 'menu', 'room_number', 'document', 'unknown',
]);
const VALID_COMPLETENESS = new Set<string>(['complete', 'partial', 'uncertain']);

// ── Safe fallbacks ────────────────────────────────────────────────────────────

/** Returned when the backend is unreachable, not configured, or times out. */
export const UNAVAILABLE_TEXT_RESPONSE: TextReadResponse = {
  task: 'read_text',
  frameQuality: { usable: false, issues: ['uncertain'], confidence: 0 },
  textResult: {
    readable: false,
    visibleText: null,
    contentType: 'unknown',
    completeness: 'uncertain',
    confidence: 0,
  },
  spokenGuidance: '',
};

function clamp01(v: unknown, fallback: number): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : fallback;
  return Math.max(0, Math.min(1, n));
}

function safeBool(v: unknown, fallback: boolean): boolean {
  return typeof v === 'boolean' ? v : fallback;
}

/**
 * Validates any value as a TextReadResponse.
 * Never throws — always returns a complete, safe object with capped text.
 */
export function validateTextReadResponse(raw: unknown): TextReadResponse {
  if (!raw || typeof raw !== 'object') return { ...UNAVAILABLE_TEXT_RESPONSE };

  const r = raw as Record<string, unknown>;

  const fqRaw = (r['frameQuality'] && typeof r['frameQuality'] === 'object'
    ? r['frameQuality'] : {}) as Record<string, unknown>;
  const issues = (Array.isArray(fqRaw['issues']) ? fqRaw['issues'] : [])
    .filter((i) => VALID_ISSUES.has(i as string)) as TextReadIssue[];

  const frameQuality: TextReadFrameQuality = {
    usable: safeBool(fqRaw['usable'], false),
    issues,
    confidence: clamp01(fqRaw['confidence'], 0),
  };

  const trRaw = (r['textResult'] && typeof r['textResult'] === 'object'
    ? r['textResult'] : {}) as Record<string, unknown>;

  let visibleText: string | null = null;
  if (typeof trRaw['visibleText'] === 'string') {
    const t = trRaw['visibleText'].trim();
    visibleText = t.length === 0 ? null : t.slice(0, MAX_VISIBLE_TEXT_STORE);
  }

  const contentTypeRaw = trRaw['contentType'];
  const completenessRaw = trRaw['completeness'];

  const textResult: TextResult = {
    readable: safeBool(trRaw['readable'], false),
    visibleText,
    contentType: VALID_CONTENT_TYPES.has(contentTypeRaw as string)
      ? (contentTypeRaw as TextContentType) : 'unknown',
    completeness: VALID_COMPLETENESS.has(completenessRaw as string)
      ? (completenessRaw as TextCompleteness) : 'uncertain',
    confidence: clamp01(trRaw['confidence'], 0),
  };

  return {
    task: 'read_text',
    frameQuality,
    textResult,
    spokenGuidance: typeof r['spokenGuidance'] === 'string'
      ? r['spokenGuidance'].slice(0, MAX_VISIBLE_TEXT_STORE) : '',
  };
}

// ── On-device spoken-sentence builder (the only thing Atlas actually says) ─────

export interface TextReadOutcome {
  /** Exact sentence Atlas will speak. */
  spokenText: string;
  /** True when we declined to read uncertain/low-confidence text as fact. */
  suppressed: boolean;
  /** True when confident, readable text was actually read aloud. */
  readable: boolean;
}

const ISSUE_CORRECTIONS: Record<TextReadIssue, string> = {
  too_dark:       'It is too dark to read the text. Move to better lighting and try again.',
  too_blurry:     'The text is too blurry for me to read reliably. Hold the phone steadier and try again.',
  camera_blocked: 'The camera view is blocked. I cannot see any text.',
  text_too_small: 'The text is too small or too far away. Move the phone closer and try again.',
  text_cut_off:   'I can only see part of the text. Move the phone back so the whole text is in view.',
  camera_tilted:  'Hold the phone more upright and parallel to the text, then try again.',
  uncertain:      'I cannot read the text clearly. Move the phone closer and hold it steadier.',
};

/**
 * Deterministically builds the cautious spoken sentence from a validated response.
 * Pure function — no side effects. Enforces hedged language, the confidence floor,
 * and the spoken-length cap.
 */
export function buildSpokenReading(response: TextReadResponse): TextReadOutcome {
  const fq = response.frameQuality;
  const tr = response.textResult;

  // 1. Frame unusable → speak a correction, read nothing.
  if (!fq.usable) {
    const issue = fq.issues[0] ?? 'uncertain';
    return { spokenText: ISSUE_CORRECTIONS[issue], suppressed: false, readable: false };
  }

  // 2. Nothing readable / empty text.
  const text = (tr.visibleText ?? '').replace(/[.\s]+$/, '').trim();
  if (!tr.readable || text.length === 0) {
    return {
      spokenText: 'I cannot find any readable text in view. Move the phone closer and hold it steadier.',
      suppressed: false,
      readable: false,
    };
  }

  // 3. Low confidence → never read uncertain text as fact.
  if (tr.confidence < MIN_TEXT_CONFIDENCE) {
    return {
      spokenText: 'The text is too unclear for me to read reliably. Move the phone closer and hold it steadier.',
      suppressed: true,
      readable: false,
    };
  }

  // 4. Confident reading — cap length so we never speak a whole page.
  let spoken = text;
  let truncated = false;
  if (spoken.length > MAX_SPOKEN_TEXT_CHARS) {
    spoken = spoken.slice(0, MAX_SPOKEN_TEXT_CHARS).replace(/\s+\S*$/, '').trim();
    truncated = true;
  }
  const partial = tr.completeness === 'partial' || truncated;

  let sentence: string;
  switch (tr.contentType) {
    case 'sign':
      sentence = `The visible sign appears to say: ${spoken}.`;
      break;
    case 'room_number':
      sentence = `The sign appears to say: ${spoken}.`;
      break;
    case 'label':
      sentence = `The label appears to say: ${spoken}.`;
      break;
    case 'menu':
      sentence = partial
        ? `I can see part of a menu. It appears to begin: ${spoken}.`
        : `The menu appears to say: ${spoken}.`;
      break;
    case 'document':
      sentence = partial
        ? `I can only see part of the text. It appears to begin: ${spoken}.`
        : `I can read: ${spoken}.`;
      break;
    default:
      sentence = `I can read: ${spoken}.`;
  }

  // For short items, append the partial caveat if needed (menu/document already say it).
  if (partial && tr.contentType !== 'menu' && tr.contentType !== 'document') {
    sentence += ' I can only see part of the text.';
  }

  return { spokenText: sentence, suppressed: false, readable: true };
}
