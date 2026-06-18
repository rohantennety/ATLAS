import React from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import type {
  AppMode,
  AtlasMode,
  DetectionResult,
  GuidanceEvent,
  OrientationStatus,
  LiveDebugInfo,
  VoiceDebugInfo,
  TextReadingDebugInfo,
  FindObjectDebugInfo,
} from '../types';

interface Props {
  appMode: AppMode;
  atlasMode: AtlasMode;
  lastDetection: DetectionResult | null;
  lastGuidance: GuidanceEvent | null;
  speechQueueLength: number;
  orientationStatus: OrientationStatus;
  lastSpokenText: string;
  liveDebug: LiveDebugInfo;
  voiceDebug: VoiceDebugInfo;
  textDebug: TextReadingDebugInfo;
  findDebug: FindObjectDebugInfo;
}

const SEVERITY_COLORS = {
  critical: '#EF4444',
  high:     '#F59E0B',
  medium:   '#3B82F6',
  low:      '#6B7280',
};

const APP_MODE_LABELS: Record<AppMode, string> = {
  forward_guide: 'Forward Guide',
  ask_atlas:     'Ask Atlas',
  find_object:   'Find Object',
  read_text:     'Read Text',
};

function Row({
  label,
  value,
  valueColor,
}: {
  label: string;
  value: string;
  valueColor?: string;
}) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text
        style={[styles.rowValue, valueColor ? { color: valueColor } : null]}
        numberOfLines={2}
      >
        {value}
      </Text>
    </View>
  );
}

function SectionHeader({ title }: { title: string }) {
  return <Text style={styles.sectionHeader}>{title}</Text>;
}

export function DebugPanel({
  appMode,
  atlasMode,
  lastDetection,
  lastGuidance,
  speechQueueLength,
  orientationStatus,
  lastSpokenText,
  liveDebug,
  voiceDebug,
  textDebug,
  findDebug,
}: Props) {
  const topDetection = lastDetection?.detections[0];

  const textTimestampLabel = textDebug.timestamp != null
    ? new Date(textDebug.timestamp).toLocaleTimeString()
    : '—';
  const textLatencyLabel = textDebug.latencyMs != null
    ? `${textDebug.latencyMs} ms`
    : '—';

  const findTimestampLabel = findDebug.timestamp != null
    ? new Date(findDebug.timestamp).toLocaleTimeString()
    : '—';
  const findLatencyLabel = findDebug.latencyMs != null
    ? `${findDebug.latencyMs} ms`
    : '—';

  const latencyLabel = liveDebug.lastLatencyMs != null
    ? `${liveDebug.lastLatencyMs} ms`
    : '—';

  const timestampLabel = liveDebug.lastAnalysisTimestamp != null
    ? new Date(liveDebug.lastAnalysisTimestamp).toLocaleTimeString()
    : '—';

  const failureColor = liveDebug.consecutiveFailures >= 2 ? '#EF4444'
    : liveDebug.consecutiveFailures === 1 ? '#F59E0B' : '#10B981';

  return (
    <View style={styles.panel}>
      <Text style={styles.panelTitle}>DEBUG PANEL — JUDGE VIEW</Text>
      <ScrollView showsVerticalScrollIndicator={false}>

        <SectionHeader title="MODE" />
        <Row
          label="Atlas mode"
          value={atlasMode === 'live' ? 'LIVE CAMERA' : 'DEMO (simulated)'}
          valueColor={atlasMode === 'live' ? '#10B981' : '#3B82F6'}
        />
        <Row label="App mode" value={APP_MODE_LABELS[appMode]} />

        <SectionHeader title="ORIENTATION" />
        <Row
          label="Phone orientation"
          value={orientationStatus.toUpperCase().replace(/_/g, ' ')}
          valueColor={orientationStatus === 'ok' ? '#10B981' : '#EF4444'}
        />

        <SectionHeader title="LAST ANALYSIS" />
        <Row
          label="Result source"
          value={liveDebug.resultSource?.toUpperCase() ?? '—'}
          valueColor={liveDebug.resultSource === 'live' ? '#10B981' : '#3B82F6'}
        />
        <Row label="Timestamp" value={timestampLabel} />
        <Row
          label="Vision latency"
          value={atlasMode === 'live' ? latencyLabel : '— (demo)'}
        />
        <Row
          label="Request in flight"
          value={liveDebug.requestInFlight ? 'YES' : 'No'}
          valueColor={liveDebug.requestInFlight ? '#F59E0B' : undefined}
        />
        <Row
          label="Consecutive failures"
          value={String(liveDebug.consecutiveFailures)}
          valueColor={failureColor}
        />
        <Row
          label="Analysis status"
          value={liveDebug.analysisStatus || '—'}
        />

        <SectionHeader title="SCENE" />
        <Row
          label="Frame confidence"
          value={lastDetection?.confidence.toUpperCase() ?? '—'}
          valueColor={
            lastDetection?.confidence === 'high' ? '#10B981'
            : lastDetection?.confidence === 'medium' ? '#F59E0B'
            : '#EF4444'
          }
        />
        <Row
          label="Top detection"
          value={
            topDetection
              ? `${topDetection.label} | ${topDetection.direction} | ${topDetection.distance}`
              : '— none —'
          }
        />
        <Row
          label="Severity"
          value={topDetection?.severity.toUpperCase() ?? '—'}
          valueColor={topDetection ? SEVERITY_COLORS[topDetection.severity] : undefined}
        />
        <Row
          label="Open path"
          value={lastDetection?.openPath.toUpperCase().replace(/_/g, ' ') ?? '—'}
        />
        <Row
          label="Raw description"
          value={
            atlasMode === 'live'
              ? (liveDebug.rawVisionSummary || '—')
              : (lastDetection?.rawDescription ?? '—')
          }
        />
        <Row
          label="Frame issue"
          value={lastDetection?.frameIssue ?? '—'}
        />

        <SectionHeader title="SPEECH" />
        <Row
          label="Guidance label"
          value={lastGuidance?.label ?? '—'}
        />
        <Row
          label="Suppressed because"
          value={liveDebug.suppressionReason || '—'}
          valueColor={liveDebug.suppressionReason ? '#F59E0B' : undefined}
        />
        <Row
          label="Queue depth"
          value={`${speechQueueLength} item${speechQueueLength !== 1 ? 's' : ''} pending`}
        />
        <Row label="Speaking" value={lastSpokenText || '—'} />

        <SectionHeader title="VOICE COMMANDS" />
        <Row
          label="STT available"
          value={voiceDebug.isAvailable ? 'YES (dev build)' : 'NO (Expo Go)'}
          valueColor={voiceDebug.isAvailable ? '#10B981' : '#EF4444'}
        />
        <Row
          label="Mic permission"
          value={voiceDebug.permissionState.toUpperCase()}
          valueColor={
            voiceDebug.permissionState === 'granted' ? '#10B981'
            : voiceDebug.permissionState === 'denied' ? '#EF4444' : undefined
          }
        />
        <Row
          label="Listening"
          value={voiceDebug.isListening ? 'YES' : 'No'}
          valueColor={voiceDebug.isListening ? '#F59E0B' : undefined}
        />
        <Row
          label="Partial transcript"
          value={voiceDebug.partialTranscript || '—'}
        />
        <Row
          label="Final transcript"
          value={voiceDebug.finalTranscript || '—'}
        />
        <Row
          label="Parsed intent"
          value={voiceDebug.parsedIntent || '—'}
          valueColor={
            voiceDebug.parsedIntent && voiceDebug.parsedIntent !== 'unknown'
              ? '#10B981' : undefined
          }
        />
        <Row
          label="Confidence"
          value={
            voiceDebug.commandConfidence != null
              ? `${(voiceDebug.commandConfidence * 100).toFixed(0)}%`
              : '—'
          }
        />
        <Row
          label="Suppressed because"
          value={voiceDebug.suppressionReason || '—'}
          valueColor={voiceDebug.suppressionReason ? '#F59E0B' : undefined}
        />
        <Row
          label="Triggered analysis"
          value={voiceDebug.triggeredAnalysis ? 'YES' : 'No'}
          valueColor={voiceDebug.triggeredAnalysis ? '#10B981' : undefined}
        />
        <Row
          label="STT error"
          value={voiceDebug.lastError || '—'}
          valueColor={voiceDebug.lastError ? '#EF4444' : undefined}
        />

        <SectionHeader title="TEXT READING (READ THIS)" />
        <Row
          label="Task status"
          value={textDebug.status || '—'}
          valueColor={
            textDebug.status.startsWith('text read') ? '#10B981'
            : (textDebug.status.startsWith('blocked') || textDebug.status.startsWith('backend') || textDebug.status === 'error')
              ? '#EF4444'
            : textDebug.status.startsWith('suppressed') ? '#F59E0B'
            : undefined
          }
        />
        <Row
          label="Source"
          value={
            textDebug.source === 'demo' ? 'DEMO OCR RESULT'
            : textDebug.source === 'live' ? 'LIVE CAMERA'
            : '—'
          }
          valueColor={textDebug.source === 'live' ? '#10B981' : textDebug.source === 'demo' ? '#3B82F6' : undefined}
        />
        <Row label="Timestamp" value={textTimestampLabel} />
        <Row label="Latency" value={textLatencyLabel} />
        <Row
          label="Frame usable"
          value={textDebug.frameUsable == null ? '—' : textDebug.frameUsable ? 'YES' : 'No'}
          valueColor={textDebug.frameUsable === false ? '#EF4444' : undefined}
        />
        <Row label="Frame issues" value={textDebug.frameIssues || '—'} />
        <Row
          label="Text readable"
          value={textDebug.readable == null ? '—' : textDebug.readable ? 'YES' : 'No'}
          valueColor={
            textDebug.readable === true ? '#10B981'
            : textDebug.readable === false ? '#EF4444' : undefined
          }
        />
        <Row label="Content type" value={textDebug.contentType || '—'} />
        <Row label="Completeness" value={textDebug.completeness || '—'} />
        <Row
          label="OCR confidence"
          value={
            textDebug.confidence != null
              ? `${(textDebug.confidence * 100).toFixed(0)}%`
              : '—'
          }
        />
        <Row label="Raw response" value={textDebug.rawResponse || '—'} />
        <Row label="Spoke" value={textDebug.spokenText || '—'} />
        <Row
          label="Suppressed (low conf)"
          value={textDebug.suppressed ? 'YES' : 'No'}
          valueColor={textDebug.suppressed ? '#F59E0B' : undefined}
        />
        <Row
          label="Error"
          value={textDebug.lastError || '—'}
          valueColor={textDebug.lastError ? '#EF4444' : undefined}
        />

        <SectionHeader title="OBJECT FINDER (FIND OBJECT)" />
        <Row
          label="Source"
          value={
            findDebug.source === 'demo' ? 'DEMO OBJECT FINDER RESULT'
            : findDebug.source === 'live' ? 'LIVE CAMERA'
            : '—'
          }
          valueColor={findDebug.source === 'live' ? '#10B981' : findDebug.source === 'demo' ? '#3B82F6' : undefined}
        />
        <Row label="Search target" value={findDebug.target ? findDebug.target.toUpperCase() : '—'} />
        <Row
          label="Task status"
          value={findDebug.status || '—'}
          valueColor={
            findDebug.status.startsWith('object found') ? '#10B981'
            : (findDebug.status.startsWith('blocked') || findDebug.status.startsWith('backend') || findDebug.status === 'error')
              ? '#EF4444'
            : findDebug.status.startsWith('suppressed') ? '#F59E0B'
            : undefined
          }
        />
        <Row label="Timestamp" value={findTimestampLabel} />
        <Row label="Latency" value={findLatencyLabel} />
        <Row
          label="Frame usable"
          value={findDebug.frameUsable == null ? '—' : findDebug.frameUsable ? 'YES' : 'No'}
          valueColor={findDebug.frameUsable === false ? '#EF4444' : undefined}
        />
        <Row label="Frame issues" value={findDebug.frameIssues || '—'} />
        <Row
          label="Found in frame"
          value={findDebug.foundInFrame == null ? '—' : findDebug.foundInFrame ? 'YES' : 'No'}
          valueColor={
            findDebug.foundInFrame === true ? '#10B981'
            : findDebug.foundInFrame === false ? '#EF4444' : undefined
          }
        />
        <Row label="Direction" value={findDebug.direction || '—'} />
        <Row label="Clock direction" value={findDebug.clockDirection || '—'} />
        <Row label="Distance" value={findDebug.distanceCategory || '—'} />
        <Row
          label="Confidence"
          value={
            findDebug.confidence != null
              ? `${(findDebug.confidence * 100).toFixed(0)}%`
              : '—'
          }
        />
        <Row
          label="Suppressed (low conf)"
          value={findDebug.suppressed ? 'YES' : 'No'}
          valueColor={findDebug.suppressed ? '#F59E0B' : undefined}
        />
        <Row label="Raw response" value={findDebug.rawResponse || '—'} />
        <Row label="Spoke" value={findDebug.spokenText || '—'} />
        <Row
          label="Error"
          value={findDebug.lastError || '—'}
          valueColor={findDebug.lastError ? '#EF4444' : undefined}
        />

      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    width: '100%',
    backgroundColor: '#080D17',
    borderTopWidth: 1,
    borderTopColor: '#1E293B',
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 4,
    maxHeight: 320,
  },
  panelTitle: {
    color: '#334155',
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 2,
    marginBottom: 4,
  },
  sectionHeader: {
    color: '#334155',
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1.5,
    marginTop: 6,
    marginBottom: 2,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#0F172A',
    gap: 8,
  },
  rowLabel: {
    color: '#475569',
    fontSize: 10,
    flex: 1,
  },
  rowValue: {
    color: '#94A3B8',
    fontSize: 10,
    fontWeight: '600',
    flex: 2,
    textAlign: 'right',
  },
});
