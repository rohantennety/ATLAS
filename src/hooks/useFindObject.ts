import { useState, useRef, useCallback, useEffect } from 'react';
import * as Haptics from 'expo-haptics';

import type {
  AtlasMode,
  OrientationStatus,
  Severity,
  FindObjectTarget,
  FindObjectState,
  FindObjectDebugInfo,
} from '../types';
import {
  buildSpokenFinding,
  type FindObjectResponse,
} from '../services/findObject/findObjectTypes';
import {
  MockFindObjectService,
  LiveFindObjectService,
  type FindObjectService,
} from '../services/findObject/findObjectService';
import {
  FIND_UNAVAILABLE_PHRASE,
  FIND_FRAME_PROBLEM_PHRASE,
  FIND_LOOKING_PHRASES,
} from '../constants/phrases';

// How long a terminal overlay state stays before returning to idle.
const RESULT_DISPLAY_MS = 4000;

const DEFAULT_FIND_DEBUG: FindObjectDebugInfo = {
  source: null,
  target: null,
  status: '',
  timestamp: null,
  latencyMs: null,
  frameUsable: null,
  frameIssues: '',
  foundInFrame: null,
  direction: '',
  clockDirection: '',
  distanceCategory: '',
  confidence: null,
  suppressed: false,
  rawResponse: '',
  spokenText: '',
  lastError: '',
};

// Compact, safe debug formatting (never raw provider output spoken to the user).
function formatRawResponse(r: FindObjectResponse): string {
  const fq = r.frameQuality;
  const res = r.result;
  const issues = fq.issues.length ? fq.issues.join('+') : 'none';
  return `target=${r.target} fq[usable=${fq.usable},conf=${fq.confidence.toFixed(2)},issues=${issues}] ` +
    `res[found=${res.found},visible=${res.visibleInCurrentFrame},dir=${res.direction},clock=${res.clockDirection},dist=${res.distanceCategory},conf=${res.confidence.toFixed(2)}]`;
}

interface UseFindObjectResult {
  findState: FindObjectState;
  findTarget: FindObjectTarget | null;
  findDebug: FindObjectDebugInfo;
  /** Single-shot search. Captures one fresh frame (live) or a demo scenario. */
  findObject: (target: FindObjectTarget) => Promise<void>;
}

export function useFindObject(
  atlasMode: AtlasMode,
  orientationStatus: OrientationStatus,
  captureFrame: () => Promise<string | null>,
  speak: (text: string, severity?: Severity) => void,
  backendUrl: string,
): UseFindObjectResult {
  const [findState, setFindState]   = useState<FindObjectState>('idle');
  const [findTarget, setFindTarget] = useState<FindObjectTarget | null>(null);
  const [findDebug, setFindDebug]   = useState<FindObjectDebugInfo>({ ...DEFAULT_FIND_DEBUG });

  const atlasModeRef    = useRef<AtlasMode>(atlasMode);
  const orientationRef  = useRef<OrientationStatus>(orientationStatus);
  const captureFrameRef = useRef(captureFrame);
  const speakRef        = useRef(speak);
  const inFlight        = useRef(false);
  const resetTimer      = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => { atlasModeRef.current = atlasMode; }, [atlasMode]);
  useEffect(() => { orientationRef.current = orientationStatus; }, [orientationStatus]);
  useEffect(() => { captureFrameRef.current = captureFrame; }, [captureFrame]);
  useEffect(() => { speakRef.current = speak; }, [speak]);

  const serviceRef = useRef<FindObjectService>(
    atlasMode === 'live' ? new LiveFindObjectService(backendUrl) : new MockFindObjectService(),
  );

  useEffect(() => {
    serviceRef.current = atlasMode === 'live'
      ? new LiveFindObjectService(backendUrl)
      : new MockFindObjectService();
  }, [atlasMode, backendUrl]);

  const scheduleReset = useCallback(() => {
    if (resetTimer.current) clearTimeout(resetTimer.current);
    resetTimer.current = setTimeout(() => setFindState('idle'), RESULT_DISPLAY_MS);
  }, []);

  useEffect(() => {
    return () => {
      if (resetTimer.current) clearTimeout(resetTimer.current);
    };
  }, []);

  const findObject = useCallback(async (target: FindObjectTarget) => {
    // Duplicate-prevention: ignore overlapping requests.
    if (inFlight.current) return;
    inFlight.current = true;

    if (resetTimer.current) clearTimeout(resetTimer.current);

    const mode = atlasModeRef.current;

    try {
      // Haptic confirmation that capture has begun.
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
      setFindTarget(target);
      setFindState('checking');
      setFindDebug((prev) => ({
        ...prev, source: mode, target, status: 'capturing frame', suppressed: false, lastError: '',
      }));

      // Short spoken confirmation that the target was heard.
      speakRef.current(FIND_LOOKING_PHRASES[target] ?? `Looking for ${target}.`, 'medium');

      // Live mode: require reliable orientation, capture a FRESH frame.
      let image = '';
      if (mode === 'live') {
        const orientation = orientationRef.current;
        if (orientation !== 'ok' && orientation !== 'unknown') {
          speakRef.current(FIND_FRAME_PROBLEM_PHRASE, 'high');
          setFindState('needs_adjustment');
          setFindDebug((prev) => ({
            ...prev, status: 'blocked: orientation', spokenText: FIND_FRAME_PROBLEM_PHRASE, timestamp: Date.now(),
          }));
          scheduleReset();
          return;
        }

        image = (await captureFrameRef.current()) ?? '';
        if (!image) {
          speakRef.current(FIND_FRAME_PROBLEM_PHRASE, 'high');
          setFindState('needs_adjustment');
          setFindDebug((prev) => ({
            ...prev, status: 'blocked: capture failed', spokenText: FIND_FRAME_PROBLEM_PHRASE, timestamp: Date.now(),
          }));
          scheduleReset();
          return;
        }
      }

      setFindState('searching');
      const result = await serviceRef.current.find(image, target);

      // Live backend unreachable / not configured.
      if (result.transportError) {
        speakRef.current(FIND_UNAVAILABLE_PHRASE, 'high');
        setFindState('unavailable');
        setFindDebug((prev) => ({
          ...prev,
          source: result.source, target, status: 'backend unavailable',
          timestamp: Date.now(), latencyMs: result.latencyMs,
          spokenText: FIND_UNAVAILABLE_PHRASE, lastError: 'transport',
        }));
        scheduleReset();
        return;
      }

      const outcome = buildSpokenFinding(result.response);

      // Haptic confirmation when a high-confidence target is found.
      if (outcome.found) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      }

      speakRef.current(outcome.spokenText, 'high');

      const res = result.response.result;
      const fq = result.response.frameQuality;
      setFindState(
        outcome.found ? 'found'
        : outcome.frameProblem ? 'needs_adjustment'
        : 'not_visible',
      );
      setFindDebug({
        source: result.source,
        target,
        status: outcome.found ? 'object found'
          : outcome.suppressed ? 'suppressed: low confidence'
          : outcome.frameProblem ? 'frame problem'
          : 'not visible in current view',
        timestamp: Date.now(),
        latencyMs: result.latencyMs,
        frameUsable: fq.usable,
        frameIssues: fq.issues.length ? fq.issues.join(', ') : 'none',
        foundInFrame: res.found && res.visibleInCurrentFrame,
        direction: res.direction,
        clockDirection: res.clockDirection,
        distanceCategory: res.distanceCategory,
        confidence: res.confidence,
        suppressed: outcome.suppressed,
        rawResponse: formatRawResponse(result.response),
        spokenText: outcome.spokenText,
        lastError: '',
      });
      scheduleReset();
    } catch (err) {
      // Defensive — findObject must never crash the app.
      const msg = err instanceof Error ? err.message : 'unknown error';
      speakRef.current(FIND_UNAVAILABLE_PHRASE, 'high');
      setFindState('unavailable');
      setFindDebug((prev) => ({ ...prev, status: 'error', lastError: msg, timestamp: Date.now() }));
      scheduleReset();
    } finally {
      inFlight.current = false;
    }
  }, [scheduleReset]);

  return { findState, findTarget, findDebug, findObject };
}
