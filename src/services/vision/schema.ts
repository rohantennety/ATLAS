/**
 * Strict contract between the Atlas backend and the mobile app.
 * The backend MUST return JSON matching this shape.
 * The mobile app MUST validate the response before using it.
 */

export type FrameIssue =
  | 'too_dark'
  | 'too_blurry'
  | 'camera_blocked'
  | 'camera_too_low'
  | 'camera_too_high'
  | 'camera_tilted'
  | 'uncertain';

export type VisionDirection = 'left' | 'center' | 'right';

export type DistanceCategory = 'immediate' | 'near' | 'medium' | 'far' | 'unknown';

export type VisionSeverity = 'critical' | 'high' | 'medium' | 'low';

export interface VisionFrameQuality {
  usable: boolean;
  issues: FrameIssue[];
  confidence: number; // 0.0 – 1.0
}

export interface VisionPathAssessment {
  immediateObstacleDetected: boolean;
  likelyOpenDirection: VisionDirection | null;
  confidence: number;
}

export interface VisionHazard {
  type: string;
  direction: VisionDirection;
  distanceCategory: DistanceCategory;
  approximateDistanceFeet: number | null;
  blocksLikelyPath: boolean;
  severity: VisionSeverity;
  confidence: number;
  recommendedAction: string;
}

export interface VisionLandmark {
  type: string;
  direction: VisionDirection;
  distanceCategory: DistanceCategory;
  confidence: number;
}

export interface VisionResponse {
  frameQuality: VisionFrameQuality;
  pathAssessment: VisionPathAssessment;
  hazards: VisionHazard[];
  landmarks: VisionLandmark[];
  summary: string;
}

// ── Safe fallback returned when the backend is unreachable or the response is malformed ──

export const UNAVAILABLE_RESPONSE: VisionResponse = {
  frameQuality: { usable: false, issues: ['uncertain'], confidence: 0 },
  pathAssessment: { immediateObstacleDetected: false, likelyOpenDirection: null, confidence: 0 },
  hazards: [],
  landmarks: [],
  summary: 'Vision service unavailable.',
};

// Returned when a request is already in flight — suppresses guidance silently.
export const IN_FLIGHT_RESPONSE: VisionResponse = {
  frameQuality: { usable: true, issues: [], confidence: 0.5 },
  pathAssessment: { immediateObstacleDetected: false, likelyOpenDirection: null, confidence: 0 },
  hazards: [],
  landmarks: [],
  summary: 'Analysis in progress.',
};

const VALID_FRAME_ISSUES = new Set<string>([
  'too_dark', 'too_blurry', 'camera_blocked',
  'camera_too_low', 'camera_too_high', 'camera_tilted', 'uncertain',
]);
const VALID_DIRECTIONS = new Set<string>(['left', 'center', 'right']);
const VALID_DISTANCES  = new Set<string>(['immediate', 'near', 'medium', 'far', 'unknown']);
const VALID_SEVERITIES = new Set<string>(['critical', 'high', 'medium', 'low']);

function clampNumber(v: unknown, fallback: number): number {
  const n = typeof v === 'number' ? v : fallback;
  return Math.max(0, Math.min(1, n));
}

function safeString(v: unknown, fallback = ''): string {
  return typeof v === 'string' ? v : fallback;
}

function safeBoolean(v: unknown, fallback: boolean): boolean {
  return typeof v === 'boolean' ? v : fallback;
}

function validateDirection(v: unknown): VisionDirection {
  return VALID_DIRECTIONS.has(v as string) ? (v as VisionDirection) : 'center';
}

function validateDistance(v: unknown): DistanceCategory {
  return VALID_DISTANCES.has(v as string) ? (v as DistanceCategory) : 'unknown';
}

function validateSeverity(v: unknown): VisionSeverity {
  return VALID_SEVERITIES.has(v as string) ? (v as VisionSeverity) : 'medium';
}

function validateHazard(raw: unknown): VisionHazard {
  const h = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    type:                  safeString(h['type'], 'obstacle'),
    direction:             validateDirection(h['direction']),
    distanceCategory:      validateDistance(h['distanceCategory']),
    approximateDistanceFeet:
      typeof h['approximateDistanceFeet'] === 'number' ? h['approximateDistanceFeet'] : null,
    blocksLikelyPath:      safeBoolean(h['blocksLikelyPath'], false),
    severity:              validateSeverity(h['severity']),
    confidence:            clampNumber(h['confidence'], 0.5),
    recommendedAction:     safeString(h['recommendedAction'], ''),
  };
}

function validateLandmark(raw: unknown): VisionLandmark {
  const l = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    type:             safeString(l['type'], 'landmark'),
    direction:        validateDirection(l['direction']),
    distanceCategory: validateDistance(l['distanceCategory']),
    confidence:       clampNumber(l['confidence'], 0.5),
  };
}

/**
 * Validates any value as a VisionResponse.
 * Never throws — always returns a complete, safe object.
 * Malformed fields are replaced with safe defaults.
 */
export function validateVisionResponse(raw: unknown): VisionResponse {
  if (!raw || typeof raw !== 'object') return { ...UNAVAILABLE_RESPONSE };

  const r = raw as Record<string, unknown>;

  // Frame quality
  const fq = (r['frameQuality'] && typeof r['frameQuality'] === 'object'
    ? r['frameQuality']
    : {}) as Record<string, unknown>;
  const rawIssues = Array.isArray(fq['issues']) ? fq['issues'] : [];
  const frameQuality: VisionFrameQuality = {
    usable:     safeBoolean(fq['usable'], false),
    issues:     rawIssues.filter((i) => VALID_FRAME_ISSUES.has(i)) as FrameIssue[],
    confidence: clampNumber(fq['confidence'], 0),
  };

  // Path assessment
  const pa = (r['pathAssessment'] && typeof r['pathAssessment'] === 'object'
    ? r['pathAssessment']
    : {}) as Record<string, unknown>;
  const rawDir = pa['likelyOpenDirection'];
  const pathAssessment: VisionPathAssessment = {
    immediateObstacleDetected: safeBoolean(pa['immediateObstacleDetected'], false),
    likelyOpenDirection:
      VALID_DIRECTIONS.has(rawDir as string) ? (rawDir as VisionDirection) : null,
    confidence: clampNumber(pa['confidence'], 0),
  };

  const hazards = (Array.isArray(r['hazards']) ? r['hazards'] : [])
    .slice(0, 3)
    .map(validateHazard);

  const landmarks = (Array.isArray(r['landmarks']) ? r['landmarks'] : [])
    .slice(0, 2)
    .map(validateLandmark);

  return {
    frameQuality,
    pathAssessment,
    hazards,
    landmarks,
    summary: safeString(r['summary'], ''),
  };
}
