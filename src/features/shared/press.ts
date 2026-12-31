import type { PressableStateCallbackType, StyleProp, ViewStyle } from 'react-native';
import { ci } from './ci';

type PressState = PressableStateCallbackType & { hovered?: boolean; focused?: boolean };

/** Hover and keyboard focus for web, without changing the phone press look. */
export function pressStyle(
  base: StyleProp<ViewStyle>,
  state: PressState,
  extra?: { on?: boolean; hover?: StyleProp<ViewStyle> },
): StyleProp<ViewStyle> {
  return [
    base,
    extra?.on ? { borderColor: ci.color.accent } : null,
    state.hovered ? extra?.hover ?? { opacity: 0.92 } : null,
    state.pressed ? { opacity: 0.86 } : null,
    state.focused ? { borderWidth: 2, borderColor: ci.color.primary } : null,
  ];
}
