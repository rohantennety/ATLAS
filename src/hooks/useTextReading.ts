import { useState, useRef, useCallback, useEffect } from 'react';
import * as Haptics from 'expo-haptics';

import type {
  AtlasMode,
  OrientationStatus,
  Severity,
  TextReadState,
  TextReadingDebugInfo,
} from '../types';
import {
  buildSpokenReading,
  type TextReadResponse,
} from '../services/textReading/textReadingTypes';
import {
  MockTextReadingService,
  LiveTextReadingService,
  type TextReadingService,
} from '../services/textReading/textReadingService';
import {
  TEXT_UNAVAILABLE_PHRASE,
  TEXT_ORIENTATION_PHRASE,
  TEXT_CAPTURE_FAILED_PHRASE,
} from '../constants/phrases';

// How long the terminal overlay state ("Text read"/"Text unreadable") stays
// before returning to idle.
const RESULT_DISPLAY_MS = 4000;

const DEFAULT_TEXT_DEBUG: TextReadingDebugInfo = {
  source: null,
  status: '',
  timestamp: null,
  latencyMs: null,
  frameUsable: null,
  frameIssues: '',
  readable: null,
  contentType: '',
  completeness: '',
  confidence: null,
  rawResponse: '',
  spokenText: '',
  suppressed: false,
  lastError: '',
};

// Compact, safe debug formatting of the structured response (never raw OCR spoken).
function formatRawResponse(r: TextReadResponse): string {
  const fq = r.frameQuality;
  const tr = r.textResult;
  const issues = fq.issues.length ? fq.issues.join('+') : 'none';
  const text = tr.visibleText ? `"${tr.visibleText}"` : 'null';
  return `fq[usable=${fq.usable},conf=${fq.confidence.toFixed(2)},issues=${issues}] ` +
    `text[readable=${tr.readable},type=${tr.contentType},complete=${tr.completeness},conf=${tr.confidence.toFixed(2)},val=${text}]`;
}

interface UseTextReadingResult {
  textReadState: TextReadState;
  textDebug: TextReadingDebugInfo;
  /** Single-shot text read. Captures one fresh frame (live) or a demo scenario. */
  readText: () => Promise<void>;
}

export function useTextReading(
  atlasMode: AtlasMode,
  orientationStatus: OrientationStatus,
  captureFrame: () => Promise<string | null>,
  speak: (text: string, severity?: Severity) => void,
  backendUrl: string,
): UseTextReadingResult {
  const [textReadState, setTextReadState] = useState<TextReadState>('idle');
  const [textDebug, setTextDebug] = useState<TextReadingDebugInfo>({ ...DEFAULT_TEXT_DEBUG });

  // Refs so the async readText callback always reads current values.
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

  const serviceRef = useRef<TextReadingService>(
    atlasMode === 'live' ? new LiveTextReadingService(backendUrl) : new MockTextReadingService(),
  );

  useEffect(() => {
    serviceRef.current = atlasMode === 'live'
      ? new LiveTextReadingService(backendUrl)
      : new MockTextReadingService();
  }, [atlasMode, backendUrl]);

  const scheduleReset = useCallback(() => {
    if (resetTimer.current) clearTimeout(resetTimer.current);
    resetTimer.current = setTimeout(() => setTextReadState('idle'), RESULT_DISPLAY_MS);
  }, []);

  useEffect(() => {
    return () => {
      if (resetTimer.current) clearTimeout(resetTimer.current);
    };
  }, []);

  const readText = useCallback(async () => {
    // Duplicate-prevention: ignore overlapping requests.
    if (inFlight.current) return;
    inFlight.current = true;

    if (resetTimer.current) clearTimeout(resetTimer.current);

    const mode = atlasModeRef.current;

    try {
      // Haptic confirmation that text capture has begun.
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
      setTextReadState('checking');
      setTextDebug((prev) => ({
        ...prev,
        source: mode,
        status: 'capturing frame',
        suppressed: false,
        lastError: '',
      }));

      // Live mode: require reliable orientation, capture a FRESH frame.
      let image = '';
      if (mode === 'live') {
        const orientation = orientationRef.current;
        if (orientation !== 'ok' && orientation !== 'unknown') {
          speakRef.current(TEXT_ORIENTATION_PHRASE, 'high');
          setTextReadState('unreadable');
          setTextDebug((prev) => ({
            ...prev, status: 'blocked: orientation', spokenText: TEXT_ORIENTATION_PHRASE,
            timestamp: Date.now(),
          }));
          scheduleReset();
          return;
        }

        image = (await captureFrameRef.current()) ?? '';
        if (!image) {
          speakRef.current(TEXT_CAPTURE_FAILED_PHRASE, 'high');
          setTextReadState('unreadable');
          setTextDebug((prev) => ({
            ...prev, status: 'blocked: capture failed', spokenText: TEXT_CAPTURE_FAILED_PHRASE,
            timestamp: Date.now(),
          }));
          scheduleReset();
          return;
        }
      }

      setTextReadState('reading');
      const result = await serviceRef.current.read(image);

      // Live backend unreachable / not configured.
      if (result.transportError) {
        speakRef.current(TEXT_UNAVAILABLE_PHRASE, 'high');
        setTextReadState('unreadable');
        setTextDebug((prev) => ({
          ...prev,
          source: result.source,
          status: 'backend unavailable',
          timestamp: Date.now(),
          latencyMs: result.latencyMs,
          spokenText: TEXT_UNAVAILABLE_PHRASE,
          lastError: 'transport',
        }));
        scheduleReset();
        return;
      }

      const outcome = buildSpokenReading(result.response);

      // Haptic confirmation when a readable result is received.
      if (outcome.readable) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      }

      speakRef.current(outcome.spokenText, 'high');

      const tr = result.response.textResult;
      const fq = result.response.frameQuality;
      setTextReadState(outcome.readable ? 'done' : 'unreadable');
      setTextDebug({
        source: result.source,
        status: outcome.readable ? 'text read' : (outcome.suppressed ? 'suppressed: low confidence' : 'unreadable'),
        timestamp: Date.now(),
        latencyMs: result.latencyMs,
        frameUsable: fq.usable,
        frameIssues: fq.issues.length ? fq.issues.join(', ') : 'none',
        readable: outcome.readable,
        contentType: tr.contentType,
        completeness: tr.completeness,
        confidence: tr.confidence,
        rawResponse: formatRawResponse(result.response),
        spokenText: outcome.spokenText,
        suppressed: outcome.suppressed,
        lastError: '',
      });
      scheduleReset();
    } catch (err) {
      // Defensive — readText must never crash the app.
      const msg = err instanceof Error ? err.message : 'unknown error';
      speakRef.current(TEXT_UNAVAILABLE_PHRASE, 'high');
      setTextReadState('unreadable');
      setTextDebug((prev) => ({ ...prev, status: 'error', lastError: msg, timestamp: Date.now() }));
      scheduleReset();
    } finally {
      inFlight.current = false;
    }
  }, [scheduleReset]);

  return { textReadState, textDebug, readText };
}
