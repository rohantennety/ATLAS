import type { Severity } from '../types';

// How long (ms) before the same label can be spoken again.
export const COOLDOWN_MS: Record<Severity, number> = {
  critical: 2500,
  high: 6000,
  medium: 12000,
  low: 30000,
};

export const ORIENTATION_COOLDOWN_MS = 8000;

// Frame quality / service-unavailable messages are rate-limited separately
// to avoid repeating "vision service unavailable" every 3 seconds.
export const FRAME_QUALITY_COOLDOWN_MS = 15000;

// Speech queue: max items waiting behind the currently-playing one.
export const MAX_QUEUE_DEPTH = 2;

// How frequently (ms) the engine fires a scan cycle in both modes.
export const SCAN_INTERVAL_MS = 3000;

// Live mode: after this many consecutive backend failures, auto-switch to Demo Mode.
export const MAX_CONSECUTIVE_FAILURES = 3;

// Live mode: per-request timeout before giving up.
export const LIVE_REQUEST_TIMEOUT_MS = 8000;

// Minimum confidence required to trust a hazard detection and speak it.
export const MIN_HAZARD_CONFIDENCE = 0.45;

// Minimum frame quality confidence to attempt obstacle analysis at all.
export const MIN_FRAME_CONFIDENCE = 0.35;
