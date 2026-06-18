import React, { useRef } from 'react';
import {
  TouchableOpacity,
  Text,
  StyleSheet,
  View,
  ActivityIndicator,
} from 'react-native';
import type { VoiceState } from '../types';

interface Props {
  voiceState: VoiceState;
  isAvailable: boolean;
  onPressIn:  () => void;
  onPressOut: () => void;
}

type ButtonConfig = {
  label:      string;
  sublabel:   string;
  color:      string;
  textColor:  string;
  disabled:   boolean;
  loading:    boolean;
};

function getConfig(voiceState: VoiceState, isAvailable: boolean): ButtonConfig {
  if (!isAvailable) {
    return {
      label:     'Voice Requires Dev Build',
      sublabel:  'Tap chips below to send commands',
      color:     '#1F2937',
      textColor: '#6B7280',
      disabled:  true,
      loading:   false,
    };
  }
  switch (voiceState) {
    case 'listening':
      return {
        label:     'Listening…',
        sublabel:  'Release to send',
        color:     '#DC2626',
        textColor: '#FFFFFF',
        disabled:  false,
        loading:   false,
      };
    case 'processing':
      return {
        label:     'Thinking…',
        sublabel:  '',
        color:     '#78350F',
        textColor: '#FDE68A',
        disabled:  true,
        loading:   true,
      };
    default:
      return {
        label:     'Hold to Speak',
        sublabel:  'Press and hold to give a command',
        color:     '#1E3A5F',
        textColor: '#93C5FD',
        disabled:  false,
        loading:   false,
      };
  }
}

export function PushToTalkButton({ voiceState, isAvailable, onPressIn, onPressOut }: Props) {
  const config = getConfig(voiceState, isAvailable);
  // Track whether the press-in happened so spurious press-out events are ignored.
  const pressed = useRef(false);

  return (
    <TouchableOpacity
      onPressIn={() => {
        if (config.disabled) return;
        pressed.current = true;
        onPressIn();
      }}
      onPressOut={() => {
        if (!pressed.current) return;
        pressed.current = false;
        onPressOut();
      }}
      disabled={config.disabled}
      activeOpacity={0.8}
      accessible
      accessibilityRole="button"
      accessibilityLabel={config.label}
      accessibilityHint={
        isAvailable
          ? 'Hold this button and speak a command'
          : 'Voice recognition requires the Atlas development build'
      }
      accessibilityState={{ busy: voiceState === 'processing' }}
      style={[styles.button, { backgroundColor: config.color }]}
    >
      <View style={styles.inner}>
        {config.loading ? (
          <ActivityIndicator color={config.textColor} size="large" />
        ) : (
          <>
            <Text style={[styles.label, { color: config.textColor }]}>{config.label}</Text>
            {!!config.sublabel && (
              <Text style={[styles.sublabel, { color: config.textColor + 'AA' }]}>
                {config.sublabel}
              </Text>
            )}
          </>
        )}
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: {
    width: '88%',
    borderRadius: 18,
    overflow: 'hidden',
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.4,
    shadowRadius: 6,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  inner: {
    paddingVertical: 22,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 80,
    gap: 4,
  },
  label: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: 0.3,
    textAlign: 'center',
  },
  sublabel: {
    fontSize: 12,
    fontWeight: '500',
    textAlign: 'center',
  },
});
