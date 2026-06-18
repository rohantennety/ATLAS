import type {
  DetectionResult,
  Detection,
  GuidanceEvent,
  OpenPath,
  OrientationStatus,
  Severity,
} from '../../types';
import {
  COOLDOWN_MS,
  ORIENTATION_COOLDOWN_MS,
  FRAME_QUALITY_COOLDOWN_MS,
} from '../../constants/obstacles';
import { ORIENTATION_PHRASES } from '../../constants/phrases';

// Live vision detections optionally carry pre-built hedged text so we
// don't need to re-derive cautious language from the label alone.
type DetectionWithText = Detection & { _spokenText?: string };

function buildDetectionText(d: DetectionWithText): string {
  // Live vision service attaches pre-hedged text — use it directly if available.
  if (d._spokenText) return d._spokenText;

  const directionPhrases: Record<string, string> = {
    left: 'to your left', center: 'directly ahead', right: 'to your right',
  };
  const distancePhrases: Record<string, string> = {
    very_close: 'very close',
    close:      'about three feet away',
    medium:     'ahead',
    far:        'in the distance',
    unknown:    'ahead',
  };
  const labelPhrases: Record<string, string> = {
    chair:   'Chair',
    step:    'Step',
    stairs:  'Stairs',
    wall:    'Wall',
    doorway: 'Doorway',
    door:    'Door',
    person:  'Person',
    table:   'Table',
    pole:    'Pole',
    curb:    'Curb',
  };

  // Demo-mode special cases with their own sentences
  if (d.label === 'step' || d.label === 'stairs') {
    return 'Step down ahead. Slow down.';
  }
  if (d.label === 'doorway') {
    return "Doorway ahead at eleven o'clock.";
  }

  const labelText = labelPhrases[d.label] ?? (d.label.charAt(0).toUpperCase() + d.label.slice(1));
  const dirText   = directionPhrases[d.direction];
  const distText  = distancePhrases[d.distance];

  let sentence = `${labelText} ${dirText}`;
  if (d.distance !== 'unknown' && d.distance !== 'far') {
    sentence += `, ${distText}`;
  }
  sentence += '.';

  if (d.direction === 'center' && d.label === 'wall') {
    sentence += ' Turn left.';
  } else if (d.direction === 'center' && d.label !== 'doorway') {
    sentence += ' Move slightly left.';
  }

  return sentence;
}

export function buildOpenPathText(path: OpenPath): string {
  if (path === 'right')  return 'Clearer path slightly right.';
  if (path === 'left')   return 'Clearer path slightly left.';
  if (path === 'center') return 'Path ahead appears clear.';
  return '';
}

export class PriorityEngine {
  private lastSpoken = new Map<string, number>();
  private lastOpenPath: OpenPath = 'unknown';

  /**
   * Returns a GuidanceEvent to speak, or null if nothing new warrants speech.
   * orientationStatus from live sensors takes priority over scene analysis.
   */
  evaluate(
    result: DetectionResult,
    orientationStatus: OrientationStatus,
  ): GuidanceEvent | null {
    // 1. Live sensor orientation problem — image is unreliable.
    if (orientationStatus !== 'ok' && orientationStatus !== 'unknown') {
      const text = ORIENTATION_PHRASES[orientationStatus];
      return this.withCooldown('__orientation__', 'critical', text, ORIENTATION_COOLDOWN_MS);
    }

    // 2. Frame quality / service-level issue from the vision layer.
    //    This is used both for poor-image warnings (live mode) and
    //    mock scenario 6 (confidence: low → too_low phrase).
    if (result.frameIssue) {
      return this.withCooldown(
        '__frameQuality__', 'high', result.frameIssue, FRAME_QUALITY_COOLDOWN_MS,
      );
    }
    if (result.confidence === 'low') {
      const text = ORIENTATION_PHRASES['too_low'];
      return this.withCooldown('__orientation__', 'critical', text, ORIENTATION_COOLDOWN_MS);
    }

    // 3. Critical detections — speak immediately, can interrupt queued speech.
    for (const d of result.detections.filter((x) => x.severity === 'critical')) {
      const event = this.withCooldown(
        d.label, 'critical', buildDetectionText(d as DetectionWithText),
      );
      if (event) return event;
    }

    // 4. High-severity detections.
    for (const d of result.detections.filter((x) => x.severity === 'high')) {
      const event = this.withCooldown(
        d.label, 'high', buildDetectionText(d as DetectionWithText),
      );
      if (event) return event;
    }

    // 5. Open path changed — only speak if it's a meaningful, new direction.
    if (
      result.openPath !== 'unknown' &&
      result.openPath !== 'none' &&
      result.openPath !== this.lastOpenPath
    ) {
      this.lastOpenPath = result.openPath;
      const text = buildOpenPathText(result.openPath);
      if (text) return this.withCooldown('__openPath__', 'medium', text);
    }

    // 6. Medium detections — only if nothing higher-priority fired.
    for (const d of result.detections.filter((x) => x.severity === 'medium')) {
      const event = this.withCooldown(
        d.label, 'medium', buildDetectionText(d as DetectionWithText),
      );
      if (event) return event;
    }

    return null;
  }

  reset(): void {
    this.lastSpoken.clear();
    this.lastOpenPath = 'unknown';
  }

  private withCooldown(
    label: string,
    severity: Severity,
    text: string,
    overrideCooldown?: number,
  ): GuidanceEvent | null {
    const now = Date.now();
    const cooldown = overrideCooldown ?? COOLDOWN_MS[severity];
    const last = this.lastSpoken.get(label) ?? 0;

    if (now - last < cooldown) return null;

    this.lastSpoken.set(label, now);
    return { text, severity, label };
  }
}
