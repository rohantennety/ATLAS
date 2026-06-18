import type { DetectionResult, AppMode } from '../../types';

export interface VisionService {
  analyze(imageBase64: string, mode: AppMode): Promise<DetectionResult>;
  /** Called when the engine starts a new session so state can be reset. */
  reset(): void;
}
