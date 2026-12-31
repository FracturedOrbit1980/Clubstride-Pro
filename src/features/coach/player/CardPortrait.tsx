import React, { useMemo } from 'react';
import { View } from 'react-native';
import {
  Canvas,
  Circle,
  Group,
  Image as SkiaImage,
  LinearGradient,
  Oval,
  Rect,
  Skia,
  useImage,
  vec,
} from '@shopify/react-native-skia';
import { useDerivedValue, type SharedValue } from 'react-native-reanimated';
import { CARD_PHOTO, shieldPath } from './cardShape';
import type { CardPalette } from './cardTier';

export const CardPortrait: React.FC<{
  width: number;
  height: number;
  palette: CardPalette;
  photoUrl: string | null;
  showPhoto: boolean;
  tiltX: SharedValue<number>;
  tiltY: SharedValue<number>;
  live: boolean;
}> = ({ width, height, palette, photoUrl, showPhoto, tiltX, tiltY, live }) => {
  const image = useImage(showPhoto && photoUrl ? photoUrl : null);
  const clip = useMemo(() => Skia.Path.MakeFromSVGString(shieldPath(width, height, 3)), [height, width]);
  const photoX = width * CARD_PHOTO.left;
  const photoY = height * CARD_PHOTO.top;
  const photoW = width * CARD_PHOTO.width;
  const photoH = height * CARD_PHOTO.height;
  const fade = palette.mid;
  const shift = useDerivedValue(() => [
    { translateX: live ? tiltY.value * -0.55 : 0 },
    { translateY: live ? tiltX.value * 0.28 : 0 },
  ], [live]);

  if (!clip) return null;

    const skin = palette.tier === 'special' ? '#D5E4FF' : '#F3E2CC';
  const kit = palette.tier === 'special' ? '#163868' : '#8C6239';

  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width, height }}>
      <Canvas style={{ width, height }}>
        <Group clip={clip}>
          <Group transform={shift}>
            {image ? (
              <SkiaImage image={image} x={photoX} y={photoY} width={photoW} height={photoH} fit="cover" />
            ) : (
              <Group>
                <Circle cx={photoX + photoW * 0.52} cy={photoY + photoH * 0.40} r={photoW * 0.15} color={skin} opacity={0.78} />
                <Oval
                  x={photoX + photoW * 0.24}
                  y={photoY + photoH * 0.54}
                  width={photoW * 0.56}
                  height={photoH * 0.36}
                  color={kit}
                  opacity={0.62}
                />
              </Group>
            )}
            {showPhoto ? (
              <>
                <Rect x={photoX} y={photoY} width={photoW * 0.20} height={photoH}>
                  <LinearGradient start={vec(photoX, photoY)} end={vec(photoX + photoW * 0.20, photoY)} colors={[fade, 'rgba(0,0,0,0)']} />
                </Rect>
                <Rect x={photoX + photoW * 0.80} y={photoY} width={photoW * 0.20} height={photoH}>
                  <LinearGradient start={vec(photoX + photoW * 0.80, photoY)} end={vec(photoX + photoW, photoY)} colors={['rgba(0,0,0,0)', fade]} />
                </Rect>
                <Rect x={photoX} y={photoY} width={photoW} height={photoH * 0.14}>
                  <LinearGradient start={vec(photoX, photoY)} end={vec(photoX, photoY + photoH * 0.14)} colors={[fade, 'rgba(0,0,0,0)']} />
                </Rect>
                <Rect x={photoX} y={photoY + photoH * 0.50} width={photoW} height={photoH * 0.50}>
                  <LinearGradient
                    start={vec(photoX, photoY + photoH * 0.50)}
                    end={vec(photoX, photoY + photoH)}
                    colors={['rgba(0,0,0,0)', fade]}
                  />
                </Rect>
              </>
            ) : null}
          </Group>
        </Group>
      </Canvas>
    </View>
  );
};
