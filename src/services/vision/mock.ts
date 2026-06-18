import type { DetectionResult } from '../../types';
import type { VisionService } from './types';
import type { AppMode } from '../../types';

// Each scenario maps directly to the spoken guidance it will produce.
// Scenarios are cycled in order so the demo is predictable and covers all cases.
const MOCK_SCENARIOS: DetectionResult[] = [
  {
    detections: [],
    openPath: 'right',
    confidence: 'high',
    rawDescription: 'Clear corridor. Open space to the right.',
  },
  {
    detections: [
      {
        label: 'chair',
        severity: 'high',
        direction: 'center',
        distance: 'close',
      },
    ],
    openPath: 'left',
    confidence: 'high',
    rawDescription: 'Office chair directly in the walking path, roughly three feet away.',
  },
  {
    detections: [
      {
        label: 'doorway',
        severity: 'medium',
        direction: 'left',
        distance: 'medium',
      },
    ],
    openPath: 'left',
    confidence: 'high',
    rawDescription: 'Doorway visible ahead-left, approximately eleven o\'clock.',
  },
  {
    detections: [
      {
        label: 'step',
        severity: 'critical',
        direction: 'center',
        distance: 'close',
      },
    ],
    openPath: 'unknown',
    confidence: 'high',
    rawDescription: 'Step down detected directly ahead.',
  },
  {
    detections: [
      {
        label: 'wall',
        severity: 'critical',
        direction: 'center',
        distance: 'very_close',
      },
    ],
    openPath: 'left',
    confidence: 'high',
    rawDescription: 'Wall very close ahead, path blocked.',
  },
  {
    // confidence: low triggers an orientation warning in the guidance engine
    detections: [],
    openPath: 'unknown',
    confidence: 'low',
    rawDescription: 'Camera view too low. Cannot assess path.',
  },
];

export class MockVisionService implements VisionService {
  private index = 0;

  async analyze(_imageBase64: string, _mode: AppMode): Promise<DetectionResult> {
    // Advance scenario each call. Wrap around so the demo loops indefinitely.
    const result = MOCK_SCENARIOS[this.index % MOCK_SCENARIOS.length];
    this.index += 1;
    return result;
  }

  reset(): void {
    this.index = 0;
  }
}
