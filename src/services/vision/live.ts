import type { DetectionResult, Detection, AppMode } from '../../types';
import type { VisionService } from './types';
import {
  validateVisionResponse,
  UNAVAILABLE_RESPONSE,
  IN_FLIGHT_RESPONSE,
  type VisionResponse,
  type VisionHazard,
  type DistanceCategory,
} from './schema';
import {
  LIVE_REQUEST_TIMEOUT_MS,
  MIN_HAZARD_CONFIDENCE,
  MIN_FRAME_CONFIDENCE,
} from '../../constants/obstacles';
import {
  LIVE_UNAVAILABLE_PHRASE,
  FRAME_ISSUE_PHRASES,
} from '../../constants/phrases';

export interface LiveDebugCallback {
  (info: {
    latencyMs: number;
    rawResponse: VisionResponse | null;
    error: string | null;
    timestamp: number;
    skipped: boolean;
  }): void;
}

function distanceCategoryToTier(cat: DistanceCategory): DetectionResult['detections'][0]['distance'] {
  switch (cat) {
    case 'immediate': return 'very_close';
    case 'near':      return 'close';
    case 'medium':    return 'medium';
    case 'far':       return 'far';
    default:          return 'unknown';
  }
}

function buildHazardText(h: VisionHazard): string {
  const dirMap: Record<string, string> = {
    left: 'to your left', center: 'directly ahead', right: 'to your right',
  };
  const distMap: Record<string, string> = {
    immediate: 'very close',
    near:      'about three feet away',
    medium:    'ahead',
    far:       'in the distance',
    unknown:   'ahead',
  };

  // Always use hedged language for live detections
  const prefix = h.confidence < 0.65 ? 'Possible' : '';
  const label = h.type.charAt(0).toUpperCase() + h.type.slice(1);
  const direction = dirMap[h.direction] ?? 'ahead';
  const distance = distMap[h.distanceCategory] ?? 'ahead';

  let text = prefix ? `${prefix} ${h.type.toLowerCase()}` : label;
  text += ` ${direction}`;

  if (h.distanceCategory !== 'unknown' && h.distanceCategory !== 'far') {
    text += `, ${distance}`;
  }
  text += '.';

  if (h.recommendedAction) {
    // Capitalise and append
    const action =
      h.recommendedAction.charAt(0).toUpperCase() + h.recommendedAction.slice(1);
    text += ` ${action}.`;
  }

  return text;
}

/**
 * Converts a validated VisionResponse into the DetectionResult format
 * that the existing PriorityEngine and SpeechQueue consume.
 */
function toDetectionResult(response: VisionResponse): DetectionResult {
  // Frame quality gate — skip obstacle analysis if the image is not usable.
  if (!response.frameQuality.usable || response.frameQuality.confidence < MIN_FRAME_CONFIDENCE) {
    const issue = response.frameQuality.issues[0] ?? 'uncertain';
    const issueText = FRAME_ISSUE_PHRASES[issue] ?? LIVE_UNAVAILABLE_PHRASE;
    return {
      detections: [],
      openPath: 'unknown',
      confidence: 'low',
      rawDescription: response.summary,
      frameIssue: issueText,
    };
  }

  // Filter hazards below minimum confidence threshold.
  const validHazards = response.hazards.filter(
    (h) => h.confidence >= MIN_HAZARD_CONFIDENCE,
  );

  const detections: Detection[] = validHazards.map((h) => ({
    label: h.type,
    severity: h.severity,
    direction: h.direction,
    distance: distanceCategoryToTier(h.distanceCategory),
    // Override spoken text with the carefully-hedged version we build here
    _spokenText: buildHazardText(h),
  } as Detection & { _spokenText: string }));

  const openPath = response.pathAssessment.likelyOpenDirection ?? 'unknown';

  // Map numeric confidence to the three-tier enum the engine uses.
  let confidence: DetectionResult['confidence'];
  const fc = response.frameQuality.confidence;
  if (fc >= 0.7)      confidence = 'high';
  else if (fc >= 0.4) confidence = 'medium';
  else                confidence = 'low';

  // If no immediate obstacle and path is known open, use cautious language.
  // We never say "clear" — only "no immediate obstacle detected".
  const noObstacleFrameIssue =
    !response.pathAssessment.immediateObstacleDetected &&
    detections.length === 0 &&
    response.pathAssessment.confidence >= 0.7
      ? 'No immediate obstacle detected in the current camera view.'
      : undefined;

  return {
    detections,
    openPath,
    confidence,
    rawDescription: response.summary,
    // Only set frameIssue for the "no obstacle" case if confidence is high enough
    // to be meaningful — don't speak it every scan cycle via cooldown.
    frameIssue: noObstacleFrameIssue,
  };
}

export class LiveVisionService implements VisionService {
  private readonly backendUrl: string;
  private readonly onDebug: LiveDebugCallback | null;
  private requestInFlight = false;

  constructor(backendUrl: string, onDebug?: LiveDebugCallback) {
    this.backendUrl = backendUrl;
    this.onDebug = onDebug ?? null;
  }

  get isRequestInFlight(): boolean {
    return this.requestInFlight;
  }

  async analyze(imageBase64: string, _mode: AppMode): Promise<DetectionResult> {
    // Missing backend URL — fail gracefully rather than sending a request to nowhere.
    if (!this.backendUrl) {
      this.onDebug?.({
        latencyMs: 0,
        rawResponse: null,
        error: 'EXPO_PUBLIC_ATLAS_BACKEND_URL not configured',
        timestamp: Date.now(),
        skipped: true,
      });
      return this.unavailableResult();
    }

    // Don't stack requests — skip this cycle if one is already in flight.
    if (this.requestInFlight) {
      this.onDebug?.({
        latencyMs: 0, rawResponse: null, error: null,
        timestamp: Date.now(), skipped: true,
      });
      return toDetectionResult(IN_FLIGHT_RESPONSE);
    }

    this.requestInFlight = true;
    const start = Date.now();

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(
        () => controller.abort(),
        LIVE_REQUEST_TIMEOUT_MS,
      );

      const res = await fetch(`${this.backendUrl}/analyze`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: imageBase64 }),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!res.ok) {
        throw new Error(`HTTP ${res.status} ${res.statusText}`);
      }

      const raw: unknown = await res.json();
      const validated = validateVisionResponse(raw);
      const latencyMs = Date.now() - start;

      this.onDebug?.({
        latencyMs, rawResponse: validated, error: null,
        timestamp: Date.now(), skipped: false,
      });

      return toDetectionResult(validated);
    } catch (err) {
      const latencyMs = Date.now() - start;
      const error = err instanceof Error ? err.message : 'Unknown error';

      this.onDebug?.({
        latencyMs, rawResponse: null, error,
        timestamp: Date.now(), skipped: false,
      });

      return this.unavailableResult();
    } finally {
      this.requestInFlight = false;
    }
  }

  reset(): void {
    this.requestInFlight = false;
  }

  private unavailableResult(): DetectionResult {
    return toDetectionResult(UNAVAILABLE_RESPONSE);
  }
}
