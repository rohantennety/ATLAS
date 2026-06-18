import React from 'react';
import {
  TouchableOpacity,
  Text,
  StyleSheet,
  View,
  ActivityIndicator,
} from 'react-native';

interface Props {
  label: string;
  onPress: () => void;
  variant: 'start' | 'stop';
  disabled?: boolean;
  loading?: boolean;
}

export function BigButton({ label, onPress, variant, disabled, loading }: Props) {
  const isStart = variant === 'start';

  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled || loading}
      activeOpacity={0.75}
      accessible
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={isStart ? 'Activates Atlas navigation' : 'Stops Atlas navigation'}
      style={[
        styles.button,
        isStart ? styles.startButton : styles.stopButton,
        (disabled || loading) && styles.disabled,
      ]}
    >
      <View style={styles.inner}>
        {loading ? (
          <ActivityIndicator color="#fff" size="large" />
        ) : (
          <Text style={styles.label}>{label}</Text>
        )}
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: {
    width: '80%',
    borderRadius: 20,
    overflow: 'hidden',
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
  },
  startButton: {
    backgroundColor: '#2563EB',
  },
  stopButton: {
    backgroundColor: '#DC2626',
  },
  disabled: {
    opacity: 0.5,
  },
  inner: {
    paddingVertical: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    color: '#FFFFFF',
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
});
