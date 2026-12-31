import React, { useMemo } from 'react';
import { View } from 'react-native';
import { Canvas, Fill, Group, Path, Shader, Skia } from '@shopify/react-native-skia';
import { useDerivedValue, type SharedValue } from 'react-native-reanimated';
import { FOIL_SKSL } from './cardShader';
import { shieldPath } from './cardShape';
import { hexToRgb, type CardPalette } from './cardTier';

export const CardSurface: React.FC<{
  width: number;
  height: number;
  palette: CardPalette;
  rare: boolean;
  tiltX: SharedValue<number>;
  tiltY: SharedValue<number>;
  clock: SharedValue<number>;
  live: boolean;
}> = ({ width, height, palette, rare, tiltX, tiltY, clock, live }) => {
  const effect = useMemo(() => Skia.RuntimeEffect.Make(FOIL_SKSL), []);
  const outer = useMemo(() => Skia.Path.MakeFromSVGString(shieldPath(width, height)), [height, width]);
  const inner = useMemo(() => Skia.Path.MakeFromSVGString(shieldPath(width, height, 8)), [height, width]);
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
    holo: rare ? Math.min(0.85, palette.holo + 0.22) : palette.holo,
  }), [bright, deep, height, live, mid, palette.holo, rare, width]);

  if (!outer || !inner) return null;

  const stripe = rare ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.08)';
  const lines = [];
  for (let i = -6; i < 16; i += 1) {
    const x = width * 0.28 + i * (rare ? 11 : 16);
    lines.push(
      <Path
        key={i}
        path={`M ${x} ${height * 0.08} L ${x + height * 0.42} ${height * 0.52}`}
        color={stripe}
        style="stroke"
        strokeWidth={rare ? 2 : 1.25}
      />,
    );
  }

  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width, height }}>
      <Canvas style={{ width, height }}>
        <Group clip={outer}>
          {effect ? (
            <Fill>
              <Shader source={effect} uniforms={uniforms} />
            </Fill>
          ) : (
            <Fill color={palette.mid} />
          )}
          {lines}
          <Path path={shieldPath(width, height, 0)} color="rgba(255,255,255,0.10)" style="stroke" strokeWidth={10} />
        </Group>
        <Path path={outer} color={palette.rim} style="stroke" strokeWidth={rare ? 3.5 : 2.5} />
        <Path path={inner} color={rare ? 'rgba(255,255,255,0.72)' : 'rgba(255,255,255,0.38)'} style="stroke" strokeWidth={1.4} />
      </Canvas>
    </View>
  );
};
