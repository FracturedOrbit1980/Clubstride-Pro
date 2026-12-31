import { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';
import { DeviceMotion } from 'expo-sensors';
import { useFrameCallback, useSharedValue, withSpring, type SharedValue } from 'react-native-reanimated';

const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(max, value));
const SPRING = { damping: 18, stiffness: 120, mass: 0.7 };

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
  clock: SharedValue<number>;
  floatY: SharedValue<number>;
  tiltTo: (locationX: number, locationY: number, width: number, height: number) => void;
  release: () => void;
} {
  const rotateX = useSharedValue(0);
  const rotateY = useSharedValue(0);
  const clock = useSharedValue(0);
  const floatY = useSharedValue(0);
  const dragging = useSharedValue(0);
  const restingX = useSharedValue(0);
  const restingY = useSharedValue(0);

  useFrameCallback(frame => {
    if (!enabled) return;
    const t = frame.timeSinceFirstFrame / 1000;
    clock.value = t;
    if (dragging.value === 0) {
      floatY.value = Math.sin(t * 1.15) * 3.2;
      if (Math.abs(restingX.value) < 0.2 && Math.abs(restingY.value) < 0.2) {
        rotateX.value = Math.sin(t * 0.7) * 1.4;
        rotateY.value = Math.cos(t * 0.55) * 1.8;
      }
    } else {
      floatY.value = 0;
    }
  }, enabled);

  const release = (): void => {
    dragging.value = 0;
    restingX.value = 0;
    restingY.value = 0;
    rotateX.value = withSpring(0, SPRING);
    rotateY.value = withSpring(0, SPRING);
  };

  const tiltTo = (locationX: number, locationY: number, width: number, height: number): void => {
    if (!enabled || width <= 0 || height <= 0) return;
    dragging.value = 1;
    const nx = clamp(locationX / width, 0, 1);
    const ny = clamp(locationY / height, 0, 1);
    rotateY.value = withSpring((nx - 0.5) * 22, SPRING);
    rotateX.value = withSpring((0.5 - ny) * 16, SPRING);
  };

  useEffect(() => {
    if (!enabled) {
      rotateX.value = 0;
      rotateY.value = 0;
      floatY.value = 0;
      clock.value = 0;
      return;
    }

    let subscription: { remove: () => void } | null = null;
    let alive = true;
    void DeviceMotion.isAvailableAsync().then(available => {
      if (!alive || !available) return;
      if (Platform.OS !== 'web') DeviceMotion.setUpdateInterval(32);
      subscription = DeviceMotion.addListener(sample => {
        if (dragging.value === 1) return;
        const gravity = sample.accelerationIncludingGravity;
        if (!gravity) return;
        const nextY = clamp(gravity.x * 1.8, -14, 14);
        const nextX = clamp(-gravity.y * 1.2, -12, 12);
        restingY.value = nextY;
        restingX.value = nextX;
        rotateY.value = withSpring(nextY, SPRING);
        rotateX.value = withSpring(nextX, SPRING);
      });
    }).catch(() => undefined);

    return () => {
      alive = false;
      subscription?.remove();
    };
  }, [clock, dragging, enabled, floatY, restingX, restingY, rotateX, rotateY]);

  return { rotateX, rotateY, clock, floatY, tiltTo, release };
}
