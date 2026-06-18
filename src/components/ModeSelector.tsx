import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import type { AtlasMode } from '../types';

interface Props {
  mode: AtlasMode;
  onChange: (mode: AtlasMode) => void;
  disabled?: boolean;
  backendConfigured: boolean;
}

export function ModeSelector({ mode, onChange, disabled, backendConfigured }: Props) {
  const liveDisabledReason = !backendConfigured ? 'Backend not configured' : null;

  return (
    <View style={styles.container} accessibilityRole="tablist">
      <Option
        label="Demo"
        sublabel="Simulated"
        active={mode === 'demo'}
        onPress={() => onChange('demo')}
        disabled={disabled}
        color="#2563EB"
      />
      <Option
        label="Live Camera"
        sublabel={liveDisabledReason ?? 'Real analysis'}
        active={mode === 'live'}
        onPress={() => onChange('live')}
        disabled={disabled || !!liveDisabledReason}
        color="#059669"
        dimmed={!!liveDisabledReason}
      />
    </View>
  );
}

interface OptionProps {
  label: string;
  sublabel: string;
  active: boolean;
  onPress: () => void;
  disabled?: boolean;
  color: string;
  dimmed?: boolean;
}

function Option({ label, sublabel, active, onPress, disabled, color, dimmed }: OptionProps) {
  return (
    <TouchableOpacity
      style={[
        styles.option,
        active && { backgroundColor: color, borderColor: color },
        dimmed && styles.dimmed,
      ]}
      onPress={onPress}
      disabled={disabled}
      accessible
      accessibilityRole="tab"
      accessibilityState={{ selected: active, disabled }}
      accessibilityLabel={`${label} mode${active ? ', selected' : ''}`}
      activeOpacity={0.75}
    >
      <Text style={[styles.optionLabel, active && styles.optionLabelActive]}>
        {label}
      </Text>
      <Text style={[styles.optionSublabel, active && styles.optionSublabelActive]}>
        {sublabel}
      </Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginBottom: 8,
    gap: 8,
  },
  option: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#1F2937',
    backgroundColor: '#111827',
    alignItems: 'center',
    gap: 2,
  },
  dimmed: {
    opacity: 0.45,
  },
  optionLabel: {
    color: '#9CA3AF',
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  optionLabelActive: {
    color: '#FFFFFF',
  },
  optionSublabel: {
    color: '#4B5563',
    fontSize: 11,
  },
  optionSublabelActive: {
    color: 'rgba(255,255,255,0.7)',
  },
});
