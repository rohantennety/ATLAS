import React from 'react';
import { View, Text, StyleSheet } from 'react-native';

interface Props {
  lines: string[];
}

export function TranscriptArea({ lines }: Props) {
  if (lines.length === 0) {
    return (
      <View style={styles.container}>
        <Text style={styles.placeholder}>Atlas will speak guidance here</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {lines.map((line, i) => (
        <Text
          key={i}
          style={[styles.line, i === lines.length - 1 && styles.latestLine]}
          accessible
          accessibilityLabel={line}
        >
          {line}
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    minHeight: 80,
    paddingHorizontal: 20,
    paddingVertical: 12,
    justifyContent: 'flex-end',
  },
  placeholder: {
    color: '#4B5563',
    fontSize: 16,
    textAlign: 'center',
    fontStyle: 'italic',
  },
  line: {
    color: '#9CA3AF',
    fontSize: 15,
    marginBottom: 2,
    lineHeight: 22,
  },
  latestLine: {
    color: '#F3F4F6',
    fontSize: 17,
    fontWeight: '600',
  },
});
