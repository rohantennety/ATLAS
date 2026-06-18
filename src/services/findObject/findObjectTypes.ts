/**
 * Strict contract for the Atlas "Find Object" feature.
 *
 * Separate from the navigation and text-reading contracts so each evolves
 * independently. The backend returns JSON matching FindObjectResponse; the
 * mobile app validates it before any value is spoken.
 *
 * SAFETY: The spoken sentence is always built on-device by buildSpokenFinding()
 * from validated structured fields. Low-confidence positive findings are never
 * spoken as fact, and a "not found" result is never turned into a claim that the
 * object is absent from the whole environment — only from the current view.
 */

import type { FindObjectTarget } from '../../types';

export type { FindObjectTarget };

export type FindDirection = 'left' | 'center' | 'right' | 'unknown';

export type ClockDirection =
  | 'ten_o_clock'
  | 'eleven_o_clock'
  | 'twelve_o_clock'
  | 'one_o_clock'
  | 'two_o_clock'
  | 'unknown';

export type FindDistance = 'immediate' | 'near' | 'medium' | 'far' | 'unknown';

export type FindObjectIssue =
  | 'too_dark'
  | 'too_blurry'
  | 'camera_blocked'
  | 'camera_too_low'
  | 'camera_too_high'
  | 'camera_tilted'
  | 'uncertain';

export interface FindObjectFrameQuality {
  usable: boolean;
  issues: FindObjectIssue[];
  confidence: number; // 0.0 – 1.0
}

export interface FindObjectResult {
  found: boolean;
  target: FindObjectTarget;
  direction: FindDirection;
  clockDirection: ClockDirection;
  distanceCategory: FindDistance;
  approximateDistanceFeet: number | null;
  confidence: number; // 0.0 – 1.0
  visibleInCurrentFrame: boolean;
}

export interface FindObjectResponse {
  task: 'find_object';
  target: FindObjectTarget;
  frameQuality: FindObjectFrameQuality;
  result: FindObjectResult;
  /**
   * Provider's suggested sentence. Stored for debug only — NEVER spoken directly.
   * On-device buildSpokenFinding() is the single source of truth.
   */
  spokenGuidance: string;
}

// ── Tunable safety thresholds ────────────────────────────────────────────────

/** Below this confidence, a positive finding is suppressed (not spoken as fact). */
export const MIN_FIND_CONFIDENCE = 0.5;

/** Below this, distance is too uncertain to mention at all. */
export const MIN_DISTANCE_CONFIDENCE = 0.65;

export const FIND_OBJECT_TARGETS: FindObjectTarget[] = ['door', 'chair', 'exit', 'elevator'];

const VALID_TARGETS = new Set<string>(FIND_OBJECT_TARGETS);
const VALID_DIRECTIONS = new Set<string>(['left', 'center', 'right', 'unknown']);
const VALID_CLOCK = new Set<string>([
  'ten_o_clock', 'eleven_o_clock', 'twelve_o_clock', 'one_o_clock', 'two_o_clock', 'unknown',
]);
const VALID_DISTANCES = new Set<string>(['immediate', 'near', 'medium', 'far', 'unknown']);
const VALID_ISSUES = new Set<string>([
  'too_dark', 'too_blurry', 'camera_blocked',
  'camera_too_low', 'camera_too_high', 'camera_tilted', 'uncertain',
]);

// ── Safe fallbacks ────────────────────────────────────────────────────────────

export function unavailableFindResponse(target: FindObjectTarget): FindObjectResponse {
  return {
    task: 'find_object',
    target,
    frameQuality: { usable: false, issues: ['uncertain'], confidence: 0 },
    result: {
      found: false,
      target,
      direction: 'unknown',
      clockDirection: 'unknown',
      distanceCategory: 'unknown',
      approximateDistanceFeet: null,
      confidence: 0,
      visibleInCurrentFrame: false,
    },
    spokenGuidance: '',
  };
}

function clamp01(v: unknown, fallback: number): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : fallback;
  return Math.max(0, Math.min(1, n));
}

function safeBool(v: unknown, fallback: boolean): boolean {
  return typeof v === 'boolean' ? v : fallback;
}

/**
 * Validates any value as a FindObjectResponse.
 * Never throws — always returns a complete, safe object.
 * `requestedTarget` is trusted over the provider's echoed target.
 */
export function validateFindObjectResponse(
  raw: unknown,
  requestedTarget: FindObjectTarget,
): FindObjectResponse {
  if (!raw || typeof raw !== 'object') return unavailableFindResponse(requestedTarget);

  const r = raw as Record<string, unknown>;

  const fqRaw = (r['frameQuality'] && typeof r['frameQuality'] === 'object'
    ? r['frameQuality'] : {}) as Record<string, unknown>;
  const issues = (Array.isArray(fqRaw['issues']) ? fqRaw['issues'] : [])
    .filter((i) => VALID_ISSUES.has(i as string)) as FindObjectIssue[];

  const frameQuality: FindObjectFrameQuality = {
    usable: safeBool(fqRaw['usable'], false),
    issues,
    confidence: clamp01(fqRaw['confidence'], 0),
  };

  const resRaw = (r['result'] && typeof r['result'] === 'object'
    ? r['result'] : {}) as Record<string, unknown>;

  const direction = VALID_DIRECTIONS.has(resRaw['direction'] as string)
    ? (resRaw['direction'] as FindDirection) : 'unknown';
  const clockDirection = VALID_CLOCK.has(resRaw['clockDirection'] as string)
    ? (resRaw['clockDirection'] as ClockDirection) : 'unknown';
  const distanceCategory = VALID_DISTANCES.has(resRaw['distanceCategory'] as string)
    ? (resRaw['distanceCategory'] as FindDistance) : 'unknown';

  // Trust the requested target unless the provider returned a valid known one.
  const echoedTarget = VALID_TARGETS.has(resRaw['target'] as string)
    ? (resRaw['target'] as FindObjectTarget) : requestedTarget;

  const result: FindObjectResult = {
    found: safeBool(resRaw['found'], false),
    target: echoedTarget,
    direction,
    clockDirection,
    distanceCategory,
    approximateDistanceFeet:
      typeof resRaw['approximateDistanceFeet'] === 'number'
        ? resRaw['approximateDistanceFeet'] : null,
    confidence: clamp01(resRaw['confidence'], 0),
    visibleInCurrentFrame: safeBool(resRaw['visibleInCurrentFrame'], false),
  };

  return {
    task: 'find_object',
    target: requestedTarget,
    frameQuality,
    result,
    spokenGuidance: typeof r['spokenGuidance'] === 'string'
      ? r['spokenGuidance'].slice(0, 300) : '',
  };
}

// ── On-device spoken-sentence builder (the only thing Atlas actually says) ─────

export interface FindObjectOutcome {
  spokenText: string;
  /** True when a confident, visible target was reported. */
  found: boolean;
  /** True when a positive finding was suppressed for low confidence. */
  suppressed: boolean;
  /** True when the frame/orientation was the limiting factor. */
  frameProblem: boolean;
}

const TARGET_LABELS: Record<FindObjectTarget, string> = {
  door:     'a door',
  chair:    'a chair',
  exit:     'an exit',
  elevator: 'an elevator',
};

const ISSUE_CORRECTIONS: Record<FindObjectIssue, string> = {
  too_dark:        'It is too dark to search reliably. Move to better lighting and try again.',
  too_blurry:      'I cannot search reliably from this view. Hold the phone more forward and steadier.',
  camera_blocked:  'The camera view is blocked. I cannot search from this view.',
  camera_too_low:  'Camera too low. Raise the phone slightly and try again.',
  camera_too_high: 'Camera too high. Lower the phone slightly and try again.',
  camera_tilted:   'Hold the phone more upright and forward, then try again.',
  uncertain:       'I cannot search reliably from this view. Hold the phone more forward and steadier.',
};

// Clock phrasing preferred; falls back to plain left/center/right.
const CLOCK_PHRASES: Record<ClockDirection, string> = {
  ten_o_clock:    'ahead and to your left',
  eleven_o_clock: 'ahead and slightly left',
  twelve_o_clock: 'directly ahead',
  one_o_clock:    'ahead and slightly right',
  two_o_clock:    'ahead and to your right',
  unknown:        '',
};

const DIRECTION_PHRASES: Record<FindDirection, string> = {
  left:    'on your left',
  center:  'ahead',
  right:   'on your right',
  unknown: '',
};

const DISTANCE_PHRASES: Record<FindDistance, string> = {
  immediate: 'very close',
  near:      'a short distance away',
  medium:    'about medium distance away',
  far:       'near the far end',
  unknown:   '',
};

/**
 * Deterministically builds the cautious spoken sentence from a validated response.
 * Pure function — enforces hedged language, the confidence floor, and the
 * "current view only" framing for negatives.
 */
export function buildSpokenFinding(response: FindObjectResponse): FindObjectOutcome {
  const fq = response.frameQuality;
  const res = response.result;
  const label = TARGET_LABELS[response.target];

  // 1. Frame/orientation problems take priority over uncertain search results.
  if (!fq.usable) {
    const issue = fq.issues[0] ?? 'uncertain';
    return { spokenText: ISSUE_CORRECTIONS[issue], found: false, suppressed: false, frameProblem: true };
  }

  // 2. Not found, or not visible in this frame → cautious, current-view-only.
  if (!res.found || !res.visibleInCurrentFrame) {
    return {
      spokenText: `I do not see ${label} in the current view. Slowly turn the phone and try again.`,
      found: false,
      suppressed: false,
      frameProblem: false,
    };
  }

  // 3. Found but low confidence → never assert it as fact.
  if (res.confidence < MIN_FIND_CONFIDENCE) {
    return {
      spokenText: `I cannot reliably locate ${label} from this view.`,
      found: false,
      suppressed: true,
      frameProblem: false,
    };
  }

  // 4. Confident, visible finding — cautious directional sentence.
  const verb = res.confidence < 0.65 ? 'may be' : 'appears';
  const directionPhrase =
    CLOCK_PHRASES[res.clockDirection] || DIRECTION_PHRASES[res.direction] || '';

  // Only mention distance when we are confident enough and it is known.
  const distancePhrase =
    res.confidence >= MIN_DISTANCE_CONFIDENCE && res.distanceCategory !== 'unknown'
      ? DISTANCE_PHRASES[res.distanceCategory]
      : '';

  // Capitalise the leading "a"/"an".
  const Label = label.charAt(0).toUpperCase() + label.slice(1);

  let sentence = `${Label} ${verb}`;
  if (directionPhrase) sentence += ` ${directionPhrase}`;
  if (distancePhrase)  sentence += `, ${distancePhrase}`;
  sentence += '.';

  return { spokenText: sentence, found: true, suppressed: false, frameProblem: false };
}
