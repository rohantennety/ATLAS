import { useState, useRef, useCallback, useEffect } from 'react';
import * as Speech from 'expo-speech';
import * as Haptics from 'expo-haptics';

import type { VoiceState, VoiceDebugInfo } from '../types';
import { parseCommand } from '../services/commands/commandParser';
import { executeAtlasCommand } from '../services/commands/executeCommand';
import type { AtlasCommandContext } from '../services/commands/commandTypes';
import { AtlasCommand } from '../services/commands/commandTypes';

// ── Runtime availability check ────────────────────────────────────────────────
//
// expo-speech-recognition requires a development build. In Expo Go the native
// module is absent and any call to it will throw. We guard every call site.
//
// We import the module statically for TypeScript types, but detect at runtime
// whether the native side is actually present.

import {
  ExpoSpeechRecognitionModule,
  useSpeechRecognitionEvent,
} from 'expo-speech-recognition';

function detectSpeechRecognitionAvailable(): boolean {
  try {
    return ExpoSpeechRecognitionModule.isRecognitionAvailable();
  } catch {
    return false;
  }
}

const DEFAULT_VOICE_DEBUG: VoiceDebugInfo = {
  isAvailable:         false,
  permissionState:     'unknown',
  isListening:         false,
  partialTranscript:   '',
  finalTranscript:     '',
  parsedIntent:        '',
  commandConfidence:   null,
  suppressionReason:   '',
  triggeredAnalysis:   false,
  lastError:           '',
};

interface UseVoiceCommandsResult {
  voiceState:    VoiceState;
  voiceDebug:    VoiceDebugInfo;
  startListening: () => Promise<void>;
  stopListening:  () => void;
  /** Call this directly from chip buttons (bypasses speech recognition). */
  runCommand:     (text: string) => Promise<void>;
}

export function useVoiceCommands(ctx: AtlasCommandContext): UseVoiceCommandsResult {
  const [voiceState, setVoiceState]   = useState<VoiceState>('idle');
  const [voiceDebug, setVoiceDebug]   = useState<VoiceDebugInfo>({ ...DEFAULT_VOICE_DEBUG });

  const isAvailableRef = useRef(false);
  const processingRef  = useRef(false);
  // Guard against duplicate results from interimResults=true
  const lastProcessedRef = useRef('');

  // Detect availability once on mount.
  useEffect(() => {
    const available = detectSpeechRecognitionAvailable();
    isAvailableRef.current = available;
    setVoiceDebug((prev) => ({ ...prev, isAvailable: available }));

    if (available) {
      ExpoSpeechRecognitionModule.getPermissionsAsync()
        .then((result: { granted: boolean; status: string }) => {
          setVoiceDebug((prev) => ({
            ...prev,
            permissionState: result.granted ? 'granted' : 'denied',
          }));
        })
        .catch(() => {});
    }
  }, []);

  // ── Speech recognition event handlers ────────────────────────────────────

  useSpeechRecognitionEvent('result', (event) => {
    const result = event.results?.[0];
    if (!result) return;

    const transcript = result.transcript ?? '';
    const isFinal    = event.isFinal ?? false;

    setVoiceDebug((prev) => ({ ...prev, partialTranscript: transcript }));

    if (isFinal && transcript.trim() && transcript !== lastProcessedRef.current) {
      lastProcessedRef.current = transcript;
      handleFinalTranscript(transcript);
    }
  });

  useSpeechRecognitionEvent('end', () => {
    // Recognition ended (timeout, silence, or explicit stop).
    setVoiceState((prev) => (prev === 'listening' ? 'processing' : prev));
  });

  useSpeechRecognitionEvent('error', (event: { error?: string; message?: string }) => {
    const errorCode = event.error ?? 'unknown';
    setVoiceDebug((prev) => ({ ...prev, lastError: errorCode }));
    setVoiceState('idle');
    processingRef.current = false;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
  });

  useSpeechRecognitionEvent('start', () => {
    setVoiceDebug((prev) => ({
      ...prev, isListening: true, partialTranscript: '', finalTranscript: '', lastError: '',
    }));
  });

  // ── Command processing ────────────────────────────────────────────────────

  const handleFinalTranscript = useCallback(
    async (transcript: string) => {
      if (processingRef.current) return;
      processingRef.current = true;

      setVoiceState('processing');
      setVoiceDebug((prev) => ({
        ...prev, finalTranscript: transcript, isListening: false,
      }));

      const parsed = parseCommand(transcript);

      setVoiceDebug((prev) => ({
        ...prev,
        parsedIntent:        parsed.intent === AtlasCommand.FIND_OBJECT && parsed.target
          ? `${parsed.intent} (${parsed.target})`
          : parsed.intent,
        commandConfidence:   parsed.confidence,
        suppressionReason:   parsed.intent === AtlasCommand.UNKNOWN
          ? 'No matching intent found'
          : '',
        triggeredAnalysis:
          parsed.intent === AtlasCommand.WHAT_IS_AHEAD ||
          parsed.intent === AtlasCommand.DESCRIBE_AREA ||
          parsed.intent === AtlasCommand.READ_TEXT ||
          parsed.intent === AtlasCommand.FIND_OBJECT,
      }));

      try {
        await executeAtlasCommand(parsed, ctx);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unknown error';
        setVoiceDebug((prev) => ({ ...prev, lastError: msg }));
      } finally {
        processingRef.current = false;
        setVoiceState('idle');
      }
    },
    [ctx],
  );

  // ── Public API ────────────────────────────────────────────────────────────

  const startListening = useCallback(async () => {
    if (!isAvailableRef.current) return;
    if (voiceState !== 'idle') return;

    // Echo prevention: stop TTS before opening the mic.
    // Without this Atlas could transcribe its own speech.
    await Speech.stop();
    // Brief settle time for the audio session to switch from playback to input.
    await new Promise<void>((resolve) => setTimeout(resolve, 180));

    const { granted } = await ExpoSpeechRecognitionModule.requestPermissionsAsync().catch(
      () => ({ granted: false }),
    );

    if (!granted) {
      setVoiceDebug((prev) => ({ ...prev, permissionState: 'denied' }));
      return;
    }

    setVoiceDebug((prev) => ({
      ...prev,
      permissionState:   'granted',
      partialTranscript: '',
      finalTranscript:   '',
      parsedIntent:      '',
      triggeredAnalysis: false,
      lastError:         '',
    }));

    lastProcessedRef.current = '';
    setVoiceState('listening');
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});

    try {
      ExpoSpeechRecognitionModule.start({
        lang:            'en-US',
        interimResults:  true,
        continuous:      false,
        maxAlternatives: 1,
        addsPunctuation: false,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'start failed';
      setVoiceDebug((prev) => ({ ...prev, lastError: msg }));
      setVoiceState('idle');
    }
  }, [voiceState]);

  const stopListening = useCallback(() => {
    if (voiceState !== 'listening') return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    try {
      ExpoSpeechRecognitionModule.stop();
    } catch {
      // No-op if module unavailable
    }
    // State transitions to 'processing' when the 'end' event fires,
    // or back to 'idle' if there was nothing to process.
    setVoiceState('processing');
  }, [voiceState]);

  /** Direct command entry from chip buttons — no microphone needed. */
  const runCommand = useCallback(
    async (text: string) => {
      if (processingRef.current) return;
      await handleFinalTranscript(text);
    },
    [handleFinalTranscript],
  );

  return { voiceState, voiceDebug, startListening, stopListening, runCommand };
}
