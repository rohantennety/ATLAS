import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
} from 'react-native';

interface Chip {
  label:   string;
  command: string;
}

// The command string is passed to parseCommand() — same as if the user spoke it.
const CHIPS: Chip[] = [
  { label: 'What is ahead?',  command: 'What is ahead?' },
  { label: 'Describe area',   command: 'Describe this area.' },
  { label: 'Clearer path',    command: 'Where is the clearer path?' },
  { label: 'Repeat',          command: 'Repeat that.' },
];

// "Read This" is a standalone single-shot action — available even when Atlas
// is not actively scanning. Routed through the exact same command logic as voice.
const READ_TEXT_CHIP: Chip = { label: 'Read This', command: 'Read this.' };

// Find Object — standalone single-shot targets. Same shared command logic as voice.
const FIND_CHIPS: Chip[] = [
  { label: 'Find Door',     command: 'Find a door.' },
  { label: 'Find Chair',    command: 'Find a chair.' },
  { label: 'Find Exit',     command: 'Find the exit.' },
  { label: 'Find Elevator', command: 'Find the elevator.' },
];

const CONTROL_CHIPS: Chip[] = [
  { label: 'Start',           command: 'Start Atlas.' },
  { label: 'Stop',            command: 'Stop Atlas.' },
];

interface Props {
  onCommand:   (text: string) => void;
  disabled?:   boolean;
  isActive:    boolean;
}

export function QuickCommandChips({ onCommand, disabled, isActive }: Props) {
  return (
    <View style={styles.container}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
      >
        {/* Start/Stop always visible */}
        {CONTROL_CHIPS.map((chip) => {
          const isStartChip = chip.command.startsWith('Start');
          const hidden = isStartChip ? isActive : !isActive;
          if (hidden) return null;
          return (
            <Chip
              key={chip.command}
              label={chip.label}
              onPress={() => onCommand(chip.command)}
              disabled={disabled}
              accent
            />
          );
        })}

        {/* Read This — standalone single-shot, always available */}
        <Chip
          label={READ_TEXT_CHIP.label}
          onPress={() => onCommand(READ_TEXT_CHIP.command)}
          disabled={disabled}
          read
        />

        {/* Find Object — standalone single-shot, always available */}
        {FIND_CHIPS.map((chip) => (
          <Chip
            key={chip.command}
            label={chip.label}
            onPress={() => onCommand(chip.command)}
            disabled={disabled}
            find
          />
        ))}

        {/* Scene query chips — only useful when scanning */}
        {CHIPS.map((chip) => (
          <Chip
            key={chip.command}
            label={chip.label}
            onPress={() => onCommand(chip.command)}
            disabled={disabled}
          />
        ))}
      </ScrollView>
    </View>
  );
}

function Chip({
  label,
  onPress,
  disabled,
  accent,
  read,
  find,
}: {
  label:    string;
  onPress:  () => void;
  disabled?: boolean;
  accent?:   boolean;
  read?:     boolean;
  find?:     boolean;
}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      accessible
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={
        read ? 'Reads aloud any text in the camera view'
        : find ? 'Searches the current camera view for this target'
        : undefined
      }
      activeOpacity={0.7}
      style={[
        styles.chip,
        accent && styles.chipAccent,
        read && styles.chipRead,
        find && styles.chipFind,
        disabled && styles.chipDisabled,
      ]}
    >
      <Text
        style={[
          styles.chipText,
          accent && styles.chipTextAccent,
          read && styles.chipTextRead,
          find && styles.chipTextFind,
        ]}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    paddingVertical: 4,
  },
  row: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    gap: 8,
    alignItems: 'center',
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: '#1F2937',
    borderWidth: 1,
    borderColor: '#374151',
  },
  chipAccent: {
    backgroundColor: '#1E3A5F',
    borderColor: '#2563EB',
  },
  chipRead: {
    backgroundColor: '#3B1E5F',
    borderColor: '#7C3AED',
  },
  chipFind: {
    backgroundColor: '#0F3D2E',
    borderColor: '#059669',
  },
  chipDisabled: {
    opacity: 0.4,
  },
  chipText: {
    color: '#9CA3AF',
    fontSize: 13,
    fontWeight: '600',
  },
  chipTextAccent: {
    color: '#93C5FD',
  },
  chipTextRead: {
    color: '#C4B5FD',
  },
  chipTextFind: {
    color: '#6EE7B7',
  },
});
