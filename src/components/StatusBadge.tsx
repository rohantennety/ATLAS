import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Animated } from 'react-native';
import type { AppStatus } from '../types';

const STATUS_CONFIG: Record<
  AppStatus,
  { label: string; color: string; pulse: boolean }
> = {
  idle:     { label: 'READY',    color: '#6B7280', pulse: false },
  scanning: { label: 'SCANNING', color: '#F59E0B', pulse: true  },
  speaking: { label: 'SPEAKING', color: '#10B981', pulse: true  },
  paused:   { label: 'PAUSED',   color: '#6B7280', pulse: false },
};

interface Props {
  status: AppStatus;
}

export function StatusBadge({ status }: Props) {
  const config = STATUS_CONFIG[status];
  const opacity = useRef(new Animated.Value(1)).current;
  const animRef = useRef<Animated.CompositeAnimation | null>(null);

  useEffect(() => {
    if (animRef.current) {
      animRef.current.stop();
    }

    if (config.pulse) {
      animRef.current = Animated.loop(
        Animated.sequence([
          Animated.timing(opacity, { toValue: 0.3, duration: 600, useNativeDriver: true }),
          Animated.timing(opacity, { toValue: 1.0, duration: 600, useNativeDriver: true }),
        ]),
      );
      animRef.current.start();
    } else {
      opacity.setValue(1);
    }

    return () => animRef.current?.stop();
  }, [config.pulse, opacity]);

  return (
    <View
      style={styles.container}
      accessible
      accessibilityRole="text"
      accessibilityLabel={`Atlas status: ${config.label}`}
      accessibilityLiveRegion="polite"
    >
      <Animated.View
        style={[styles.dot, { backgroundColor: config.color, opacity }]}
        importantForAccessibility="no"
      />
      <Text style={[styles.label, { color: config.color }]}>{config.label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.08)',
    gap: 8,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 1.5,
  },
});
