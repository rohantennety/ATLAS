import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  TouchableOpacity,
  StatusBar,
  Platform,
} from 'react-native';

import { useCamera }           from './src/hooks/useCamera';
import { usePhoneOrientation } from './src/hooks/usePhoneOrientation';
import { useAtlasEngine }      from './src/hooks/useAtlasEngine';
import { useVoiceCommands }    from './src/hooks/useVoiceCommands';
import { useTextReading }      from './src/hooks/useTextReading';
import { useFindObject }       from './src/hooks/useFindObject';

import { StatusBadge }        from './src/components/StatusBadge';
import { BigButton }          from './src/components/BigButton';
import { TranscriptArea }     from './src/components/TranscriptArea';
import { CameraPreview }      from './src/components/CameraPreview';
import { DebugPanel }         from './src/components/DebugPanel';
import { ModeSelector }       from './src/components/ModeSelector';
import { PushToTalkButton }   from './src/components/PushToTalkButton';
import { QuickCommandChips }  from './src/components/QuickCommandChips';

import type { AtlasMode }            from './src/types';
import type { AtlasCommandContext }  from './src/services/commands/commandTypes';
import { MAX_CONSECUTIVE_FAILURES }  from './src/constants/obstacles';
import { TEXT_READ_STATUS, FIND_STATUS, FIND_LOOKING_STATUS } from './src/constants/phrases';

const BACKEND_URL: string = (process.env['EXPO_PUBLIC_ATLAS_BACKEND_URL'] as string) ?? '';
const BACKEND_CONFIGURED = !!BACKEND_URL;

export default function App() {
  const [debugVisible, setDebugVisible] = useState(false);
  const [atlasMode, setAtlasMode]       = useState<AtlasMode>('demo');

  const { cameraRef, captureFrame } = useCamera();
  const orientationStatus           = usePhoneOrientation();

  const engine = useAtlasEngine(atlasMode, orientationStatus, captureFrame);

  const isActive = engine.status !== 'idle';

  // "Read This" single-shot text reading — independent of the navigation scan loop.
  const textReading = useTextReading(
    atlasMode,
    orientationStatus,
    captureFrame,
    engine.speak,
    BACKEND_URL,
  );

  // "Find Object" single-shot search — independent of the navigation scan loop.
  const findObject = useFindObject(
    atlasMode,
    orientationStatus,
    captureFrame,
    engine.speak,
    BACKEND_URL,
  );

  // Auto-fallback: too many consecutive live failures → switch to demo.
  useEffect(() => {
    if (atlasMode === 'live' && engine.consecutiveFailures >= MAX_CONSECUTIVE_FAILURES) {
      setAtlasMode('demo');
    }
  }, [engine.consecutiveFailures, atlasMode]);

  function handleModeChange(mode: AtlasMode) {
    if (isActive) engine.stop();
    setAtlasMode(mode);
  }

  // ── Build the command context for voice commands ──────────────────────────
  // Memoised so useVoiceCommands doesn't recreate its handlers on every render.
  const commandCtx: AtlasCommandContext = useMemo(
    () => ({
      isActive,
      atlasMode,
      orientationStatus,
      lastSpokenText:  engine.lastSpokenText,
      lastDetection:   engine.lastDetection,
      start:           engine.start,
      stop:            engine.stop,
      speak:           engine.speak,
      analyzeNow:      engine.analyzeNow,
      readText:        textReading.readText,
      findObject:      findObject.findObject,
      setAtlasMode,
      setDebugVisible: (fn) => setDebugVisible(fn),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      isActive, atlasMode, orientationStatus,
      engine.lastSpokenText, engine.lastDetection,
      engine.start, engine.stop, engine.speak, engine.analyzeNow,
      textReading.readText, findObject.findObject,
    ],
  );

  const voice = useVoiceCommands(commandCtx);

  const analysisStatus = engine.liveDebug.analysisStatus;

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" backgroundColor="#0A0A0F" />
      <SafeAreaView style={styles.safeArea}>

        {/* ── Header ── */}
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <Text style={styles.appName}>ATLAS</Text>
            <Text style={styles.tagline}>Navigation Assistant</Text>
          </View>
          <StatusBadge status={engine.status} />
        </View>

        {/* ── Mode selector ── */}
        <ModeSelector
          mode={atlasMode}
          onChange={handleModeChange}
          disabled={isActive}
          backendConfigured={BACKEND_CONFIGURED}
        />

        {/* ── Camera preview ── */}
        <View style={styles.cameraWrapper}>
          <CameraPreview cameraRef={cameraRef} isActive={isActive} />

          {orientationStatus !== 'ok' && orientationStatus !== 'unknown' && isActive && (
            <View style={[styles.overlay, styles.overlayError]}>
              <Text style={styles.overlayText}>
                {orientationStatus === 'too_low'    ? '↑ Raise phone'
                 : orientationStatus === 'too_high'  ? '↓ Lower phone'
                 : orientationStatus === 'too_tilted' ? 'Tilt phone upright'
                 : 'Hold steady'}
              </Text>
            </View>
          )}

          {atlasMode === 'live' && isActive && !!analysisStatus && orientationStatus === 'ok' && (
            <View style={[styles.overlay, styles.overlayInfo]}>
              <Text style={styles.overlayText}>{analysisStatus}</Text>
            </View>
          )}

          {atlasMode === 'live' && isActive &&
            engine.liveDebug.consecutiveFailures > 0 &&
            engine.liveDebug.consecutiveFailures < MAX_CONSECUTIVE_FAILURES && (
            <View style={[styles.overlay, styles.overlayWarning, { top: undefined, bottom: 8 }]}>
              <Text style={styles.overlayText}>
                {`Live issue (${engine.liveDebug.consecutiveFailures}/${MAX_CONSECUTIVE_FAILURES})`}
              </Text>
            </View>
          )}

          {/* Voice listening overlay */}
          {voice.voiceState === 'listening' && (
            <View style={[styles.overlay, styles.overlayListening]}>
              <Text style={styles.overlayText}>
                🎙 Listening…
                {voice.voiceDebug.partialTranscript
                  ? `\n"${voice.voiceDebug.partialTranscript}"`
                  : ''}
              </Text>
            </View>
          )}

          {/* "Read This" text-reading overlay */}
          {textReading.textReadState !== 'idle' && (
            <View
              style={[
                styles.overlay,
                styles.overlayRead,
                textReading.textReadState === 'unreadable' && styles.overlayError,
                textReading.textReadState === 'done' && styles.overlayDone,
                { top: undefined, bottom: 10 },
              ]}
            >
              <Text style={styles.overlayText}>
                {TEXT_READ_STATUS[textReading.textReadState]}
              </Text>
            </View>
          )}

          {/* "Find Object" overlay */}
          {findObject.findState !== 'idle' && (
            <View
              style={[
                styles.overlay,
                styles.overlayFind,
                findObject.findState === 'found' && styles.overlayDone,
                (findObject.findState === 'not_visible'
                  || findObject.findState === 'needs_adjustment'
                  || findObject.findState === 'unavailable') && styles.overlayError,
                { top: undefined, bottom: 10 },
              ]}
            >
              <Text style={styles.overlayText}>
                {findObject.findState === 'searching' && findObject.findTarget
                  ? FIND_LOOKING_STATUS[findObject.findTarget]
                  : FIND_STATUS[findObject.findState]}
              </Text>
            </View>
          )}
        </View>

        {/* ── Transcript ── */}
        <TranscriptArea lines={engine.transcript} />

        {/* ── Start / Stop button ── */}
        <View style={styles.buttonRow}>
          {!isActive ? (
            <BigButton label="Start Atlas" variant="start" onPress={engine.start} />
          ) : (
            <BigButton label="Stop Atlas"  variant="stop"  onPress={engine.stop} />
          )}
        </View>

        {/* ── Quick-command chips ── */}
        <QuickCommandChips
          onCommand={voice.runCommand}
          disabled={voice.voiceState === 'processing'}
          isActive={isActive}
        />

        {/* ── Push-to-talk button ── */}
        <View style={styles.pttRow}>
          <PushToTalkButton
            voiceState={voice.voiceState}
            isAvailable={voice.voiceDebug.isAvailable}
            onPressIn={voice.startListening}
            onPressOut={voice.stopListening}
          />
        </View>

        {/* ── Debug toggle ── */}
        <TouchableOpacity
          style={styles.debugToggle}
          onPress={() => setDebugVisible((v) => !v)}
          accessible
          accessibilityRole="button"
          accessibilityLabel={debugVisible ? 'Hide debug panel' : 'Show debug panel'}
        >
          <Text style={styles.debugToggleText}>
            {debugVisible ? 'Hide Debug' : 'Show Debug'}
          </Text>
        </TouchableOpacity>

      </SafeAreaView>

      {/* ── Debug panel ── */}
      {debugVisible && (
        <DebugPanel
          appMode={engine.appMode}
          atlasMode={atlasMode}
          lastDetection={engine.lastDetection}
          lastGuidance={engine.lastGuidance}
          speechQueueLength={engine.speechQueueLength}
          orientationStatus={orientationStatus}
          lastSpokenText={engine.lastSpokenText}
          liveDebug={engine.liveDebug}
          voiceDebug={voice.voiceDebug}
          textDebug={textReading.textDebug}
          findDebug={findObject.findDebug}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#0A0A0F',
  },
  safeArea: {
    flex: 1,
    paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight ?? 0 : 0,
  },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 8,
  },
  headerLeft: { gap: 2 },
  appName: {
    color: '#F9FAFB',
    fontSize: 24,
    fontWeight: '900',
    letterSpacing: 4,
  },
  tagline: {
    color: '#6B7280',
    fontSize: 11,
    letterSpacing: 1.5,
    fontWeight: '500',
  },

  cameraWrapper: {
    flex: 1,
    marginHorizontal: 16,
    borderRadius: 16,
    overflow: 'hidden',
    position: 'relative',
  },
  overlay: {
    position: 'absolute',
    top: 10,
    left: 10,
    right: 10,
    borderRadius: 10,
    paddingVertical: 7,
    paddingHorizontal: 14,
    alignItems: 'center',
  },
  overlayError:     { backgroundColor: 'rgba(239,68,68,0.88)' },
  overlayWarning:   { backgroundColor: 'rgba(245,158,11,0.88)', top: undefined },
  overlayInfo:      { backgroundColor: 'rgba(30,64,175,0.82)' },
  overlayListening: { backgroundColor: 'rgba(220,38,38,0.92)', top: undefined, bottom: 10 },
  overlayRead:      { backgroundColor: 'rgba(124,58,237,0.90)' },
  overlayFind:      { backgroundColor: 'rgba(5,150,105,0.90)' },
  overlayDone:      { backgroundColor: 'rgba(16,185,129,0.90)' },
  overlayText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
  },

  buttonRow: {
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 4,
  },

  pttRow: {
    alignItems: 'center',
    paddingVertical: 8,
  },

  debugToggle: {
    alignItems: 'center',
    paddingBottom: 6,
    paddingTop: 2,
  },
  debugToggleText: {
    color: '#374151',
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.5,
  },
});
