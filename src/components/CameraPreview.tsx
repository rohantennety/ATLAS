import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import type { RefObject } from 'react';

interface Props {
  cameraRef: RefObject<CameraView | null>;
  isActive: boolean;
}

export function CameraPreview({ cameraRef, isActive }: Props) {
  const [permission, requestPermission] = useCameraPermissions();

  if (!permission) {
    return <View style={styles.placeholder} />;
  }

  if (!permission.granted) {
    return (
      <View style={styles.permissionContainer}>
        <Text style={styles.permissionText}>
          Atlas needs camera access to detect obstacles.
        </Text>
        <TouchableOpacity
          style={styles.permissionButton}
          onPress={requestPermission}
          accessible
          accessibilityRole="button"
          accessibilityLabel="Grant camera permission"
        >
          <Text style={styles.permissionButtonText}>Allow Camera</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <CameraView
        ref={cameraRef}
        style={styles.camera}
        facing="back"
        // Photo mode — we take periodic stills rather than processing a video stream
        mode="picture"
      />
      {!isActive && (
        <View style={styles.pauseOverlay}>
          <Text style={styles.pauseOverlayText}>Camera ready</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    flex: 1,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#000',
  },
  camera: {
    flex: 1,
  },
  placeholder: {
    flex: 1,
    width: '100%',
    backgroundColor: '#111',
    borderRadius: 16,
  },
  permissionContainer: {
    flex: 1,
    width: '100%',
    backgroundColor: '#111827',
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 20,
  },
  permissionText: {
    color: '#D1D5DB',
    fontSize: 18,
    textAlign: 'center',
    lineHeight: 26,
  },
  permissionButton: {
    backgroundColor: '#2563EB',
    paddingHorizontal: 32,
    paddingVertical: 16,
    borderRadius: 12,
  },
  permissionButtonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '700',
  },
  pauseOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0,0,0,0.4)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pauseOverlayText: {
    color: 'rgba(255,255,255,0.5)',
    fontSize: 16,
    fontWeight: '600',
    letterSpacing: 1,
  },
});
