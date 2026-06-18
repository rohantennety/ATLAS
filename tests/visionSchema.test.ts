import { suite, test, eq, assert, doesNotThrow } from './harness';
import {
  validateVisionResponse,
  UNAVAILABLE_RESPONSE,
} from '../src/services/vision/schema';

suite('visionSchema');

test('malformed inputs never throw and return a safe object', () => {
  for (const bad of [null, undefined, 42, 'oops', [], {}, { hazards: 'no' }]) {
    doesNotThrow(() => {
      const v = validateVisionResponse(bad as unknown);
      assert(typeof v.summary === 'string', 'summary is string');
      assert(Array.isArray(v.hazards), 'hazards is array');
      assert(Array.isArray(v.landmarks), 'landmarks is array');
    }, `bad input ${JSON.stringify(bad)}`);
  }
});

test('hazards capped at 3, landmarks capped at 2', () => {
  const v = validateVisionResponse({
    frameQuality: { usable: true, issues: [], confidence: 0.9 },
    pathAssessment: { immediateObstacleDetected: false, likelyOpenDirection: 'left', confidence: 0.8 },
    hazards: Array.from({ length: 10 }, () => ({ type: 'chair' })),
    landmarks: Array.from({ length: 10 }, () => ({ type: 'door' })),
    summary: 'x',
  });
  assert(v.hazards.length <= 3, 'hazards capped');
  assert(v.landmarks.length <= 2, 'landmarks capped');
});

test('invalid enum values are replaced with safe defaults', () => {
  const v = validateVisionResponse({
    frameQuality: { usable: true, issues: ['totally_invalid'], confidence: 5 },
    pathAssessment: { immediateObstacleDetected: true, likelyOpenDirection: 'sideways', confidence: -3 },
    hazards: [{ type: 'chair', direction: 'nowhere', distanceCategory: 'teleport', severity: 'apocalyptic', confidence: 9 }],
    landmarks: [],
    summary: 123,
  });
  eq(v.frameQuality.issues.length, 0, 'invalid issue dropped');
  assert(v.frameQuality.confidence >= 0 && v.frameQuality.confidence <= 1, 'confidence clamped');
  eq(v.pathAssessment.likelyOpenDirection, null, 'invalid direction → null');
  assert(v.pathAssessment.confidence >= 0 && v.pathAssessment.confidence <= 1, 'pa confidence clamped');
  eq(v.hazards[0].direction, 'center', 'invalid hazard direction → center');
  eq(v.hazards[0].distanceCategory, 'unknown', 'invalid distance → unknown');
  eq(v.hazards[0].severity, 'medium', 'invalid severity → medium');
  assert(v.hazards[0].confidence >= 0 && v.hazards[0].confidence <= 1, 'hazard confidence clamped');
  eq(v.summary, '', 'non-string summary → empty');
});

test('UNAVAILABLE_RESPONSE is a safe, non-asserting shape', () => {
  eq(UNAVAILABLE_RESPONSE.frameQuality.usable, false);
  eq(UNAVAILABLE_RESPONSE.pathAssessment.immediateObstacleDetected, false);
  eq(UNAVAILABLE_RESPONSE.hazards.length, 0);
});
