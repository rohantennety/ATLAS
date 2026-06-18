export const ACTIVATION_PHRASE =
  'Atlas is active. Hold your phone upright at chest height with the camera facing forward.';

export const DEACTIVATION_PHRASE = 'Atlas stopped.';

export const CANNOT_ASSESS = 'I cannot reliably assess the path.';

export const ORIENTATION_PHRASES: Record<string, string> = {
  too_low: 'Camera too low. Raise the phone slightly.',
  too_high: 'Camera too high. Lower the phone slightly.',
  too_tilted: 'Hold the phone more upright.',
  shaky: 'Hold the phone steadier.',
  unknown: 'I cannot see the path clearly.',
};

// Frame quality issues reported by the vision backend.
export const FRAME_ISSUE_PHRASES: Record<string, string> = {
  too_dark:        'Camera view is too dark. I cannot assess the path reliably.',
  too_blurry:      'Camera view is blurry. Hold the phone steadier.',
  camera_blocked:  'Camera view is blocked. I cannot see the path.',
  camera_too_low:  'Camera too low. Raise the phone slightly.',
  camera_too_high: 'Camera too high. Lower the phone slightly.',
  camera_tilted:   'Hold the phone more upright.',
  uncertain:       'I cannot assess the path clearly in the current view.',
};

export const LIVE_UNAVAILABLE_PHRASE =
  'Vision service unavailable. Using caution.';

export const AUTO_FALLBACK_PHRASE =
  'Live camera unavailable after repeated failures. Switching to demo mode.';

export const BACKEND_NOT_CONFIGURED_PHRASE =
  'Backend URL not configured. Switching to demo mode.';

// Shown as overlay text on the camera preview (not spoken).
export const ANALYSIS_STATUS = {
  idle:         '',
  analyzing:    'Analyzing current view…',
  unavailable:  'Vision service unavailable',
  notConfigured: 'Backend not configured',
  orientation:  'Camera orientation needs adjustment',
} as const;

// ── "Read This" text-reading mode ──────────────────────────────────────────────

// Spoken when the live backend cannot be reached for a text read.
export const TEXT_UNAVAILABLE_PHRASE =
  'Text reading is unavailable right now. Please check the Atlas connection or use Demo Mode.';

// Spoken when orientation is unreliable before a live text read.
export const TEXT_ORIENTATION_PHRASE =
  'Hold the phone upright and parallel to the text, then try again.';

// Spoken when a fresh frame could not be captured.
export const TEXT_CAPTURE_FAILED_PHRASE =
  'I could not capture a clear image. Move the phone closer and hold it steadier, then try again.';

// On-screen status text for the text-reading overlay (not spoken).
export const TEXT_READ_STATUS = {
  idle:       '',
  checking:   'Checking text visibility…',
  reading:    'Reading text…',
  unreadable: 'Text unreadable',
  done:       'Text read',
} as const;

// ── "Find Object" mode ──────────────────────────────────────────────────────────

// Spoken when the live backend cannot be reached for an object search.
export const FIND_UNAVAILABLE_PHRASE =
  'Object finding is unavailable right now. Please check the Atlas connection or use Demo Mode.';

// Spoken when orientation is unreliable / a fresh frame could not be captured.
export const FIND_FRAME_PROBLEM_PHRASE =
  'I cannot search reliably from this view. Hold the phone more forward and steadier.';

// Spoken when the user asked to "find" without naming a supported target.
export const FIND_NO_TARGET_PHRASE =
  'Try saying find a door, chair, exit, or elevator.';

// Short spoken confirmation that the target was heard (built per-target at runtime).
export const FIND_LOOKING_PHRASES: Record<string, string> = {
  door:     'Looking for a door.',
  chair:    'Looking for a chair.',
  exit:     'Looking for an exit.',
  elevator: 'Looking for an elevator.',
};

// On-screen status text for the find-object overlay (not spoken).
// `searching` is normally rendered via FIND_LOOKING_STATUS with the target name;
// this generic label is the fallback when the target is somehow unknown.
export const FIND_STATUS = {
  idle:             '',
  checking:         'Checking current view…',
  searching:        'Searching…',
  found:            'Object found',
  not_visible:      'Object not visible',
  needs_adjustment: 'Camera view needs adjustment',
  unavailable:      'Object finding unavailable',
} as const;

// On-screen "Looking for a …" labels per target (not spoken).
export const FIND_LOOKING_STATUS: Record<string, string> = {
  door:     'Looking for a door…',
  chair:    'Looking for a chair…',
  exit:     'Looking for an exit…',
  elevator: 'Looking for an elevator…',
};
