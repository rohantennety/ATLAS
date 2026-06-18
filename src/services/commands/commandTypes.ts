import type {
  AtlasMode,
  DetectionResult,
  OrientationStatus,
  Severity,
  FindObjectTarget,
} from '../../types';

export enum AtlasCommand {
  START          = 'start',
  STOP           = 'stop',
  PAUSE          = 'pause',
  RESUME         = 'resume',
  WHAT_IS_AHEAD  = 'what_is_ahead',
  DESCRIBE_AREA  = 'describe_area',
  CLEARER_PATH   = 'clearer_path',
  READ_TEXT      = 'read_text',
  FIND_OBJECT    = 'find_object',
  REPEAT         = 'repeat',
  MODE_DEMO      = 'mode_demo',
  MODE_LIVE      = 'mode_live',
  SHOW_DEBUG     = 'show_debug',
  HIDE_DEBUG     = 'hide_debug',
  UNKNOWN        = 'unknown',
}

export interface ParsedCommand {
  intent: AtlasCommand;
  /** Normalised text after filler-word removal. */
  normalizedText: string;
  /** Original transcript from speech recognition. */
  rawText: string;
  /** 0–1. Lower when intent was inferred loosely. */
  confidence: number;
  /** For FIND_OBJECT: the requested target, or undefined if none was named. */
  target?: FindObjectTarget;
}

/**
 * Everything executeAtlasCommand needs to carry out any command.
 * Passed in from the App layer so the command logic stays decoupled.
 */
export interface AtlasCommandContext {
  isActive: boolean;
  atlasMode: AtlasMode;
  orientationStatus: OrientationStatus;
  lastSpokenText: string;
  lastDetection: DetectionResult | null;
  start: () => void;
  stop: () => void;
  speak: (text: string, severity?: Severity) => void;
  analyzeNow: (mode?: 'quick' | 'describe') => Promise<string | null>;
  /** Single-shot "Read This" text reading. Independent of the navigation scan loop. */
  readText: () => Promise<void>;
  /** Single-shot "Find Object" search. Independent of the navigation scan loop. */
  findObject: (target: FindObjectTarget) => Promise<void>;
  setAtlasMode: (mode: AtlasMode) => void;
  setDebugVisible: (fn: (v: boolean) => boolean) => void;
}
