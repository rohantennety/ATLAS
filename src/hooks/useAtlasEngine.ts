import { useState, useRef, useCallback, useEffect } from 'react';
import * as Speech from 'expo-speech';
import * as Haptics from 'expo-haptics';

import type {
  AppStatus,
  AppMode,
  AtlasMode,
  DetectionResult,
  GuidanceEvent,
  OrientationStatus,
  LiveDebugInfo,
  Severity,
} from '../types';

import { MockVisionService } from '../services/vision/mock';
import { LiveVisionService, type LiveDebugCallback } from '../services/vision/live';
import type { VisionService } from '../services/vision/types';
import { PriorityEngine, buildOpenPathText } from '../services/guidance/priorityEngine';
import { SpeechQueue } from '../services/guidance/speechQueue';
import {
  ACTIVATION_PHRASE,
  DEACTIVATION_PHRASE,
  AUTO_FALLBACK_PHRASE,
  BACKEND_NOT_CONFIGURED_PHRASE,
  ANALYSIS_STATUS,
} from '../constants/phrases';
import { SCAN_INTERVAL_MS, MAX_CONSECUTIVE_FAILURES } from '../constants/obstacles';

const BACKEND_URL: string = (process.env['EXPO_PUBLIC_ATLAS_BACKEND_URL'] as string) ?? '';

const DEFAULT_LIVE_DEBUG: LiveDebugInfo = {
  resultSource: null,
  lastAnalysisTimestamp: null,
  lastLatencyMs: null,
  consecutiveFailures: 0,
  requestInFlight: false,
  rawVisionSummary: '',
  suppressionReason: '',
  analysisStatus: '',
};

interface AtlasEngineState {
  status: AppStatus;
  appMode: AppMode;
  lastDetection: DetectionResult | null;
  lastGuidance: GuidanceEvent | null;
  speechQueueLength: number;
  lastSpokenText: string;
  transcript: string[];
  liveDebug: LiveDebugInfo;
  consecutiveFailures: number;
}

interface AtlasEngineActions {
  start: () => void;
  stop: () => void;
  /** Enqueue text directly into the speech queue (for command responses). */
  speak: (text: string, severity?: Severity) => void;
  /**
   * Run one scan cycle immediately, bypassing the interval timer.
   * Returns the spoken text, or null if nothing could be assessed.
   * Used by "What is ahead?" and "Describe this area" commands.
   */
  analyzeNow: (queryMode?: 'quick' | 'describe') => Promise<string | null>;
}

function createVisionService(mode: AtlasMode, onDebug: LiveDebugCallback): VisionService {
  return mode === 'live'
    ? new LiveVisionService(BACKEND_URL, onDebug)
    : new MockVisionService();
}

export function useAtlasEngine(
  atlasMode: AtlasMode,
  orientationStatus: OrientationStatus,
  captureFrame: () => Promise<string | null>,
): AtlasEngineState & AtlasEngineActions {
  const [status, setStatus] = useState<AppStatus>('idle');
  const [lastDetection, setLastDetection] = useState<DetectionResult | null>(null);
  const [lastGuidance, setLastGuidance] = useState<GuidanceEvent | null>(null);
  const [speechQueueLength, setSpeechQueueLength] = useState(0);
  const [lastSpokenText, setLastSpokenText] = useState('');
  const [transcript, setTranscript] = useState<string[]>([]);
  const [liveDebug, setLiveDebug] = useState<LiveDebugInfo>({ ...DEFAULT_LIVE_DEBUG });

  const scanInterval   = useRef<ReturnType<typeof setInterval> | null>(null);
  const isActive       = useRef(false);
  const consecutiveFailuresRef = useRef(0);

  // Stable refs — allow interval/async callbacks to see latest values without re-creating closures.
  const atlasModeRef    = useRef<AtlasMode>(atlasMode);
  const orientationRef  = useRef<OrientationStatus>(orientationStatus);
  const captureFrameRef = useRef(captureFrame);

  useEffect(() => { atlasModeRef.current = atlasMode; }, [atlasMode]);
  useEffect(() => { orientationRef.current = orientationStatus; }, [orientationStatus]);
  useEffect(() => { captureFrameRef.current = captureFrame; }, [captureFrame]);

  const priorityEngine = useRef(new PriorityEngine());

  const handleLiveDebug: LiveDebugCallback = useCallback((info) => {
    setLiveDebug((prev) => ({
      ...prev,
      lastAnalysisTimestamp: info.timestamp,
      lastLatencyMs:         info.skipped ? prev.lastLatencyMs : info.latencyMs,
      rawVisionSummary:      info.rawResponse?.summary ?? prev.rawVisionSummary,
      requestInFlight:       false,
      consecutiveFailures:   info.error && !info.skipped
        ? consecutiveFailuresRef.current
        : prev.consecutiveFailures,
    }));
  }, []);

  const visionServiceRef = useRef<VisionService>(
    createVisionService(atlasMode, handleLiveDebug),
  );

  useEffect(() => {
    visionServiceRef.current = createVisionService(atlasMode, handleLiveDebug);
    visionServiceRef.current.reset();
    priorityEngine.current.reset();
    consecutiveFailuresRef.current = 0;
    setLiveDebug({
      ...DEFAULT_LIVE_DEBUG,
      resultSource: atlasMode === 'live' ? 'live' : 'demo',
      analysisStatus: atlasMode === 'live' && !BACKEND_URL
        ? ANALYSIS_STATUS.notConfigured : '',
    });
  }, [atlasMode, handleLiveDebug]);

  const speechQueue = useRef<SpeechQueue>(
    new SpeechQueue((speaking, qLen, currentText) => {
      setStatus((prev) => (!isActive.current ? prev : speaking ? 'speaking' : 'scanning'));
      setSpeechQueueLength(qLen);
      if (currentText) {
        setLastSpokenText(currentText);
        setTranscript((prev) => [...prev, currentText].slice(-4));
      }
    }),
  );

  // ── speak: direct entry point for command responses ──────────────────────
  const speak = useCallback((text: string, severity: Severity = 'high') => {
    speechQueue.current.enqueue(text, severity);
  }, []);

  // ── analyzeNow: single on-demand scan for "What is ahead?" commands ──────
  const analyzeNow = useCallback(
    async (queryMode: 'quick' | 'describe' = 'quick'): Promise<string | null> => {
      const currentAtlasMode  = atlasModeRef.current;
      const currentOrientation = orientationRef.current;

      let imageBase64 = '';
      if (currentAtlasMode === 'live') {
        if (!BACKEND_URL) {
          return null;
        }
        setLiveDebug((prev) => ({
          ...prev, requestInFlight: true, analysisStatus: ANALYSIS_STATUS.analyzing,
        }));
        imageBase64 = (await captureFrameRef.current()) ?? '';
      }

      const result = await visionServiceRef.current.analyze(imageBase64, 'forward_guide');

      // Stale-result guard: if Atlas was stopped while this on-demand analysis was
      // in flight, drop it silently — never speak after Stop.
      if (!isActive.current) {
        setLiveDebug((prev) => ({ ...prev, requestInFlight: false, analysisStatus: '' }));
        return null;
      }

      setLastDetection(result);
      setLiveDebug((prev) => ({ ...prev, requestInFlight: false, analysisStatus: '' }));

      // Use a fresh engine with no cooldown history — user explicitly asked.
      const onDemandEngine = new PriorityEngine();
      const guidance = onDemandEngine.evaluate(result, currentOrientation);

      let spokenText: string;

      if (result.frameIssue) {
        spokenText = result.frameIssue;
      } else if (guidance) {
        if (queryMode === 'describe') {
          const pathText =
            result.openPath !== 'unknown' && result.openPath !== 'none'
              ? buildOpenPathText(result.openPath)
              : '';
          spokenText = pathText
            ? `${guidance.text} ${pathText}`.trim()
            : guidance.text;
        } else {
          spokenText = guidance.text;
        }
      } else if (queryMode === 'describe' && result.rawDescription) {
        spokenText = result.rawDescription;
      } else if (result.openPath !== 'unknown' && result.openPath !== 'none') {
        const pathText = buildOpenPathText(result.openPath);
        spokenText = `No immediate obstacle detected. ${pathText}`.trim();
      } else {
        spokenText = 'No immediate obstacle detected in the current camera view.';
      }

      speechQueue.current.enqueue(spokenText, guidance?.severity ?? 'high');
      return spokenText;
    },
    [],
  );

  // ── Periodic scan cycle ───────────────────────────────────────────────────
  const runScanCycle = useCallback(async () => {
    if (!isActive.current) return;

    const currentAtlasMode   = atlasModeRef.current;
    const currentOrientation = orientationRef.current;

    if (currentAtlasMode === 'live' && currentOrientation !== 'ok' && currentOrientation !== 'unknown') {
      setLiveDebug((prev) => ({
        ...prev,
        suppressionReason: 'Orientation bad — frame skipped',
        analysisStatus:    ANALYSIS_STATUS.orientation,
      }));
      return;
    }

    let imageBase64 = '';
    if (currentAtlasMode === 'live') {
      if (!BACKEND_URL) {
        setLiveDebug((prev) => ({
          ...prev, analysisStatus: ANALYSIS_STATUS.notConfigured, suppressionReason: 'Backend URL not set',
        }));
        return;
      }
      setLiveDebug((prev) => ({
        ...prev, requestInFlight: true, analysisStatus: ANALYSIS_STATUS.analyzing, suppressionReason: '',
      }));
      imageBase64 = (await captureFrameRef.current()) ?? '';
    }

    const result = await visionServiceRef.current.analyze(imageBase64, 'forward_guide');

    // Stale-result guard: if Atlas was stopped (or the scan loop torn down) while
    // this analysis was in flight, drop the result — never speak guidance after Stop.
    if (!isActive.current) return;

    setLastDetection(result);

    const isFailed =
      currentAtlasMode === 'live' && result.confidence === 'low' && !!result.frameIssue;

    if (isFailed) consecutiveFailuresRef.current += 1;
    else           consecutiveFailuresRef.current = 0;

    setLiveDebug((prev) => ({
      ...prev,
      requestInFlight:     false,
      analysisStatus:      '',
      resultSource:        currentAtlasMode,
      consecutiveFailures: consecutiveFailuresRef.current,
    }));

    const guidance = priorityEngine.current.evaluate(result, currentOrientation);

    setLiveDebug((prev) => ({
      ...prev,
      suppressionReason: guidance ? '' : 'Cooldown / no change',
    }));

    if (guidance) {
      setLastGuidance(guidance);
      if (guidance.severity === 'critical') {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
      }
      speechQueue.current.enqueue(guidance.text, guidance.severity);
    }
  }, []);

  // Orientation warnings fire immediately, outside the scan interval.
  useEffect(() => {
    if (!isActive.current || orientationStatus === 'ok' || orientationStatus === 'unknown') return;
    const guidance = priorityEngine.current.evaluate(
      { detections: [], openPath: 'unknown', confidence: 'low', rawDescription: '' },
      orientationStatus,
    );
    if (guidance) {
      setLastGuidance(guidance);
      speechQueue.current.enqueue(guidance.text, guidance.severity);
    }
  }, [orientationStatus]);

  const start = useCallback(() => {
    if (isActive.current) return;
    isActive.current = true;

    visionServiceRef.current.reset();
    priorityEngine.current.reset();
    consecutiveFailuresRef.current = 0;

    setLastDetection(null);
    setLastGuidance(null);
    setTranscript([]);
    setStatus('scanning');
    setLiveDebug((prev) => ({ ...prev, suppressionReason: '', consecutiveFailures: 0 }));

    speechQueue.current.enqueue(ACTIVATION_PHRASE, 'high');
    scanInterval.current = setInterval(runScanCycle, SCAN_INTERVAL_MS);
  }, [runScanCycle]);

  const stop = useCallback(() => {
    isActive.current = false;

    if (scanInterval.current) {
      clearInterval(scanInterval.current);
      scanInterval.current = null;
    }

    speechQueue.current.stop();
    Speech.speak(DEACTIVATION_PHRASE, { rate: 0.95 });

    setStatus('idle');
    setLastSpokenText('');
    setSpeechQueueLength(0);
    setLiveDebug((prev) => ({ ...prev, requestInFlight: false, analysisStatus: '' }));
  }, []);

  // Auto-fallback after too many consecutive live failures.
  useEffect(() => {
    if (!isActive.current) return;
    if (liveDebug.consecutiveFailures >= MAX_CONSECUTIVE_FAILURES && atlasMode === 'live') {
      speechQueue.current.enqueue(AUTO_FALLBACK_PHRASE, 'high');
    }
  }, [liveDebug.consecutiveFailures, atlasMode]);

  useEffect(() => {
    if (atlasMode === 'live' && !BACKEND_URL && isActive.current) {
      speechQueue.current.enqueue(BACKEND_NOT_CONFIGURED_PHRASE, 'high');
    }
  }, [atlasMode]);

  useEffect(() => {
    return () => {
      isActive.current = false;
      if (scanInterval.current) clearInterval(scanInterval.current);
      speechQueue.current.stop();
    };
  }, []);

  return {
    status,
    appMode: 'forward_guide' as AppMode,
    lastDetection,
    lastGuidance,
    speechQueueLength,
    lastSpokenText,
    transcript,
    liveDebug,
    consecutiveFailures: liveDebug.consecutiveFailures,
    start,
    stop,
    speak,
    analyzeNow,
  };
}
