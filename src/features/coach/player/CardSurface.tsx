import React, { useMemo } from 'react';
import { View } from 'react-native';
import { Canvas, Fill, Group, RoundedRect, Shader, Skia, rect, rrect } from '@shopify/react-native-skia';
import { useDerivedValue, type SharedValue } from 'react-native-reanimated';
import { FOIL_SKSL } from './cardShader';
import { hexToRgb, type CardPalette } from './cardTier';

export const CardSurface: React.FC<{
  width: number;
  height: number;
  palette: CardPalette;
  tiltX: SharedValue<number>;
  tiltY: SharedValue<number>;
  clock: SharedValue<number>;
  live: boolean;
}> = ({ width, height, palette, tiltX, tiltY, clock, live }) => {
  const effect = useMemo(() => Skia.RuntimeEffect.Make(FOIL_SKSL), []);
  const deep = hexToRgb(palette.deep);
  const mid = hexToRgb(palette.mid);
  const bright = hexToRgb(palette.bright);
  const uniforms = useDerivedValue(() => ({
    size: [width, height],
    tiltX: live ? tiltX.value : 0,
    tiltY: live ? tiltY.value : 0,
    time: live ? clock.value : 0.4,
    deep,
    mid,
    bright,
    holo: palette.holo,
  }), [bright, deep, height, live, mid, palette.holo, width]);

  const clip = rrect(rect(0, 0, width, height), 22, 22);

  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width, height }}>
      <Canvas style={{ width, height }}>
        <Group clip={clip}>
          {effect ? (
            <Fill>
              <Shader source={effect} uniforms={uniforms} />
            </Fill>
          ) : (
            <Fill color={palette.mid} />
          )}
          <RoundedRect x={7} y={7} width={width - 14} height={height - 14} r={16} color="rgba(255,255,255,0.16)" style="stroke" strokeWidth={1.5} />
          <RoundedRect x={10} y={11} width={width - 20} height={height - 20} r={14} color="rgba(0,0,0,0.28)" style="stroke" strokeWidth={2} />
        </Group>
        <RoundedRect x={1.5} y={1.5} width={width - 3} height={height - 3} r={21} color={palette.rim} style="stroke" strokeWidth={3} />
      </Canvas>
    </View>
  );
};
