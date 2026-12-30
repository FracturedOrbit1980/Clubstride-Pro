import React from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { ci } from '../ci';
import { useAppLayout } from '../layout';

/** Centres content on tablet and desktop so a phone column is not stretched across the window. */
export const ScreenFrame: React.FC<{
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  fill?: boolean;
}> = ({ children, style, fill = true }) => {
  const layout = useAppLayout();
  return (
    <View style={[styles.outer, fill && styles.fill]}>
      <View
        style={[
          styles.inner,
          fill && styles.fill,
          { maxWidth: layout.contentMax, paddingHorizontal: layout.phone ? 0 : 8 },
          style,
        ]}
      >
        {children}
      </View>
    </View>
  );
};

const styles = {
  outer: { width: '100%', alignItems: 'center', backgroundColor: ci.color.background },
  inner: { width: '100%' },
  fill: { flex: 1 },
} as const;
