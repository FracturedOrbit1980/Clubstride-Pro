import React from 'react';
import { Text, View, type StyleProp, type TextStyle } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

/** Raised lettering. Highlight sits on the lit side and the shadow falls away with the tilt. */
export const EmbossText: React.FC<{
  children: string | number;
  style: StyleProp<TextStyle>;
  highlight?: string;
  shade?: string;
  numberOfLines?: number;
  tiltX?: SharedValue<number>;
  tiltY?: SharedValue<number>;
  mode?: 'emboss' | 'deboss';
}> = ({
  children,
  style,
  highlight = 'rgba(255,255,255,0.62)',
  shade = 'rgba(2, 8, 20, 0.72)',
  numberOfLines,
  tiltX,
  tiltY,
  mode = 'emboss',
}) => {
  const lift = mode === 'deboss' ? -1 : 1;
  const shadeStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: lift * (1.1 + (tiltY?.value ?? 0) * 0.08) },
      { translateY: lift * (1.4 - (tiltX?.value ?? 0) * 0.08) },
    ],
  }));
  const lightStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: -lift * (0.7 + (tiltY?.value ?? 0) * 0.06) },
      { translateY: -lift * (0.9 - (tiltX?.value ?? 0) * 0.06) },
    ],
  }));

  return (
    <View>
      <Animated.Text
        accessible={false}
        importantForAccessibility="no"
        aria-hidden
        numberOfLines={numberOfLines}
        style={[style, styles.layer, { color: shade }, shadeStyle]}
      >
        {children}
      </Animated.Text>
      <Animated.Text
        accessible={false}
        importantForAccessibility="no"
        aria-hidden
        numberOfLines={numberOfLines}
        style={[style, styles.layer, { color: highlight }, lightStyle]}
      >
        {children}
      </Animated.Text>
      <Text numberOfLines={numberOfLines} style={style}>{children}</Text>
    </View>
  );
};

const styles = {
  layer: { position: 'absolute' as const, left: 0, top: 0, right: 0 },
};
