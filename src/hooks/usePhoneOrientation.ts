import { useEffect, useRef, useState } from 'react';
import { Accelerometer } from 'expo-sensors';
import type { OrientationStatus } from '../types';

// Thresholds are in normalised g-units (magnitude ≈ 1 when stationary).
// When held in Atlas position (portrait, camera facing forward):
//   x ≈ 0  (not leaning sideways)
//   y ≈ -1 (gravity pulling straight down)
//   z ≈ 0  (not tilted forward or back)
const MAX_LATERAL_TILT = 0.45;   // |x| — phone leaning too far sideways
const MAX_FORWARD_TILT = 0.55;   // |z| — camera pointing too far up or down
const SHAKY_VARIANCE   = 0.08;   // variance of recent z readings
const SAMPLE_WINDOW    = 8;       // samples kept for shake detection (~800 ms at 10 Hz)

function variance(values: number[]): number {
  if (values.length < 2) return 0;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  return values.reduce((acc, v) => acc + (v - mean) ** 2, 0) / values.length;
}

export function usePhoneOrientation(): OrientationStatus {
  const [status, setStatus] = useState<OrientationStatus>('unknown');
  const zHistory = useRef<number[]>([]);

  useEffect(() => {
    Accelerometer.setUpdateInterval(100); // 10 Hz — enough for orientation, low battery

    const subscription = Accelerometer.addListener(({ x, y, z }) => {
      // Low-pass filter to smooth sensor noise
      const smoothZ = 0.8 * (zHistory.current[zHistory.current.length - 1] ?? 0) + 0.2 * z;

      zHistory.current.push(smoothZ);
      if (zHistory.current.length > SAMPLE_WINDOW) {
        zHistory.current.shift();
      }

      const shake = variance(zHistory.current);

      let next: OrientationStatus;

      if (shake > SHAKY_VARIANCE) {
        next = 'shaky';
      } else if (Math.abs(x) > MAX_LATERAL_TILT) {
        next = 'too_tilted';
      } else if (smoothZ < -MAX_FORWARD_TILT) {
        // Camera pointing too far upward (z is negative when tilted back)
        next = 'too_high';
      } else if (smoothZ > MAX_FORWARD_TILT) {
        // Camera pointing too far downward
        next = 'too_low';
      } else {
        next = 'ok';
      }

      setStatus((prev) => (prev === next ? prev : next));
    });

    return () => subscription.remove();
  }, []);

  return status;
}
