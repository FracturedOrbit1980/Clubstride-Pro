import React from 'react';
import { Text, View, type StyleProp, type TextStyle } from 'react-native';

/** Raised lettering: a light edge above the fill and a dark edge below it. */
export const EmbossText: React.FC<{
  children: string | number;
  style: StyleProp<TextStyle>;
  highlight?: string;
  shade?: string;
  numberOfLines?: number;
}> = ({ children, style, highlight = 'rgba(255,255,255,0.55)', shade = 'rgba(2, 8, 20, 0.78)', numberOfLines }) => (
  <View>
    <Text
      accessible={false}
      importantForAccessibility="no"
      numberOfLines={numberOfLines}
      style={[style, styles.layer, { color: shade, transform: [{ translateX: 1.1 }, { translateY: 1.5 }] }]}
    >
      {children}
    </Text>
    <Text
      accessible={false}
      importantForAccessibility="no"
      numberOfLines={numberOfLines}
      style={[style, styles.layer, { color: highlight, transform: [{ translateX: -0.7 }, { translateY: -0.9 }] }]}
    >
      {children}
    </Text>
    <Text numberOfLines={numberOfLines} style={style}>{children}</Text>
  </View>
);

const styles = {
  layer: { position: 'absolute' as const, left: 0, top: 0, right: 0 },
};
