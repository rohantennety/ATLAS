import { useRef, useCallback } from 'react';
import { CameraView } from 'expo-camera';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';

/**
 * Captures a single still from the rear camera, resizes it to ≤640px wide,
 * and returns base64-encoded JPEG data ready for the vision API.
 * Returns null if the camera is not ready.
 */
export function useCamera() {
  const cameraRef = useRef<CameraView>(null);

  const captureFrame = useCallback(async (): Promise<string | null> => {
    if (!cameraRef.current) return null;

    try {
      const photo = await cameraRef.current.takePictureAsync({
        base64: false,
        quality: 0.85,
        skipProcessing: false,
      });

      if (!photo?.uri) return null;

      // Resize to max 640px wide before encoding.
      // This keeps the API payload small (~40–80 KB) without losing enough
      // detail for obstacle detection.
      const compressed = await manipulateAsync(
        photo.uri,
        [{ resize: { width: 640 } }],
        { compress: 0.65, format: SaveFormat.JPEG, base64: true },
      );

      return compressed.base64 ?? null;
    } catch {
      return null;
    }
  }, []);

  return { cameraRef, captureFrame };
}
