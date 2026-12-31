import { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

import { DeviceMotion } from 'expo-sensors';
import { useSharedValue, withSpring, type SharedValue } from 'react-native-reanimated';

const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(max, value));

export function useReduceMotion(): boolean {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    let alive = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(value => {
      if (alive) setReduced(value);
    });
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);

    if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      const media = window.matchMedia('(prefers-reduced-motion: reduce)');
      setReduced(media.matches);
      const onChange = (): void => setReduced(media.matches);
      media.addEventListener('change', onChange);
      return () => {
        alive = false;
        subscription.remove();
        media.removeEventListener('change', onChange);
      };
    }

    return () => {
      alive = false;
      subscription.remove();
    };
  }, []);

  return reduced;
}

export function useCardTilt(enabled: boolean): {
  rotateX: SharedValue<number>;
  rotateY: SharedValue<number>;
  shine: SharedValue<number>;
  tiltTo: (locationX: number, locationY: number, width: number, height: number) => void;
  release: () => void;
} {
  const rotateX = useSharedValue(0);
  const rotateY = useSharedValue(0);
  const shine = useSharedValue(0.35);
  const dragging = useSharedValue(0);

  const release = (): void => {
    dragging.value = 0;
    rotateX.value = withSpring(0, { damping: 16, stiffness: 140 });
    rotateY.value = withSpring(0, { damping: 16, stiffness: 140 });
  };

  const tiltTo = (locationX: number, locationY: number, width: number, height: number): void => {
    if (!enabled || width <= 0 || height <= 0) return;
    dragging.value = 1;
    const nx = clamp(locationX / width, 0, 1);
    const ny = clamp(locationY / height, 0, 1);
    rotateY.value = (nx - 0.5) * 18;
    rotateX.value = (0.5 - ny) * 14;
    shine.value = nx;
  };

  useEffect(() => {
    if (!enabled) {
      rotateX.value = 0;
      rotateY.value = 0;
      shine.value = 0.42;
      return;
    }

    shine.value = 0;
    const started = Date.now();
    const tick = (): void => {
      const progress = Math.min(1, (Date.now() - started) / 1100);
      if (dragging.value === 0) shine.value = progress;
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    let frame = requestAnimationFrame(tick);

    let subscription: { remove: () => void } | null = null;
    let alive = true;
    void DeviceMotion.isAvailableAsync().then(available => {
      if (!alive || !available) return;
      if (Platform.OS !== 'web') DeviceMotion.setUpdateInterval(32);
      subscription = DeviceMotion.addListener(sample => {
        if (dragging.value === 1) return;
        const gravity = sample.accelerationIncludingGravity;
        if (!gravity) return;
        rotateY.value = clamp(gravity.x * 1.7, -12, 12);
        rotateX.value = clamp(-gravity.y * 1.15, -10, 10);
        shine.value = clamp(0.5 + gravity.x / 18, 0, 1);
      });
    }).catch(() => undefined);

    return () => {
      alive = false;
      cancelAnimationFrame(frame);
      subscription?.remove();
    };
  }, [dragging, enabled, rotateX, rotateY, shine]);

  return { rotateX, rotateY, shine, tiltTo, release };
}
