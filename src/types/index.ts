export type AppStatus = 'idle' | 'scanning' | 'speaking' | 'paused';

export type AppMode = 'forward_guide' | 'ask_atlas' | 'find_object' | 'read_text';

/** Whether Atlas is running the built-in simulator or the live camera+backend. */
export type AtlasMode = 'demo' | 'live';

export type Severity = 'critical' | 'high' | 'medium' | 'low';

export type Direction = 'left' | 'center' | 'right';

export type DistanceTier = 'very_close' | 'close' | 'medium' | 'far' | 'unknown';

export type OpenPath = 'left' | 'center' | 'right' | 'none' | 'unknown';

export type SceneConfidence = 'high' | 'medium' | 'low';

export type OrientationStatus =
  | 'ok'
  | 'too_low'
  | 'too_high'
  | 'too_tilted'
  | 'shaky'
  | 'unknown';

export interface Detection {
  label: string;
  severity: Severity;
  direction: Direction;
  distance: DistanceTier;
}

export interface DetectionResult {
  detections: Detection[];
  openPath: OpenPath;
  confidence: SceneConfidence;
  rawDescription: string;
  /**
   * When set, the priority engine speaks this text instead of deriving guidance
   * from detections. Used for frame-quality problems (too dark, service down, etc.)
   * where it's more important to announce the limitation than to guess at obstacles.
   */
  frameIssue?: string;
}

export interface GuidanceEvent {
  text: string;
  severity: Severity;
  label: string;
}

export interface LiveDebugInfo {
  resultSource: 'demo' | 'live' | null;
  lastAnalysisTimestamp: number | null;
  lastLatencyMs: number | null;
  consecutiveFailures: number;
  requestInFlight: boolean;
  rawVisionSummary: string;
  suppressionReason: string;
  analysisStatus: string;
}

/** Push-to-talk lifecycle state. */
export type VoiceState = 'idle' | 'listening' | 'processing';

/** "Read This" single-shot lifecycle state. */
export type TextReadState = 'idle' | 'checking' | 'reading' | 'unreadable' | 'done';

export interface TextReadingDebugInfo {
  source: 'demo' | 'live' | null;
  status: string;
  timestamp: number | null;
  latencyMs: number | null;
  frameUsable: boolean | null;
  frameIssues: string;
  readable: boolean | null;
  contentType: string;
  completeness: string;
  confidence: number | null;
  /** Safely-formatted structured response. Never raw provider text spoken to user. */
  rawResponse: string;
  /** Final sentence Atlas chose to speak. */
  spokenText: string;
  /** True when output was suppressed for low confidence. */
  suppressed: boolean;
  lastError: string;
}

export interface VoiceDebugInfo {
  isAvailable: boolean;
  permissionState: 'unknown' | 'granted' | 'denied';
  isListening: boolean;
  partialTranscript: string;
  finalTranscript: string;
  parsedIntent: string;
  commandConfidence: number | null;
  suppressionReason: string;
  triggeredAnalysis: boolean;
  lastError: string;
}

/** Canonical vision-task discriminator shared across the backend pipeline. */
export type VisionTask = 'navigation' | 'describe_scene' | 'read_text' | 'find_object';

/** The small fixed set of targets Atlas can search for. */
export type FindObjectTarget = 'door' | 'chair' | 'exit' | 'elevator';

/** "Find Object" single-shot lifecycle state. */
export type FindObjectState =
  | 'idle'
  | 'checking'
  | 'searching'
  | 'found'
  | 'not_visible'
  | 'needs_adjustment'
  | 'unavailable';

export interface FindObjectDebugInfo {
  source: 'demo' | 'live' | null;
  target: FindObjectTarget | null;
  status: string;
  timestamp: number | null;
  latencyMs: number | null;
  frameUsable: boolean | null;
  frameIssues: string;
  foundInFrame: boolean | null;
  direction: string;
  clockDirection: string;
  distanceCategory: string;
  confidence: number | null;
  /** True when a positive finding was suppressed for low confidence. */
  suppressed: boolean;
  /** Safely-formatted validated structured result. Never raw provider output spoken. */
  rawResponse: string;
  /** Final sentence Atlas chose to speak. */
  spokenText: string;
  lastError: string;
}

export interface DebugInfo {
  mode: AppMode;
  atlasMode: AtlasMode;
  voiceDebug: VoiceDebugInfo;
  textReadingDebug: TextReadingDebugInfo;
  findObjectDebug: FindObjectDebugInfo;
  lastDetection: DetectionResult | null;
  lastGuidance: GuidanceEvent | null;
  speechQueueLength: number;
  orientationStatus: OrientationStatus;
  lastSpokenText: string;
  liveDebug: LiveDebugInfo;
}
