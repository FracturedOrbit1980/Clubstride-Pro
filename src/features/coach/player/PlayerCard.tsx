import React, { useId } from 'react';
import { Image, Platform, Pressable, Text, View, type GestureResponderEvent, type PointerEvent } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { useAnimatedProps, useAnimatedStyle } from 'react-native-reanimated';
import Svg, { ClipPath, Defs, G, LinearGradient as SvgGradient, Path, Rect, Stop } from 'react-native-svg';
import { ci } from '../../shared/ci';
import { useAppLayout } from '../../shared/layout';
import { pressStyle } from '../../shared/press';
import { EmbossText } from './EmbossText';
import { cardOverall, cardStats, type SeasonCardStats } from './cardStats';
import { useCardTilt, useReduceMotion } from './useCardTilt';
import type { Scores } from './assessment';

const SHIELD = 'M28 8 H292 Q312 8 312 28 V248 Q312 292 250 338 L160 392 L70 338 Q8 292 8 248 V28 Q8 8 28 8 Z';
const INNER = 'M40 22 H280 Q296 22 296 38 V244 Q296 280 242 320 L160 368 L78 320 Q24 280 24 244 V38 Q24 22 40 22 Z';
const AnimatedRect = Animated.createAnimatedComponent(Rect);

export const PlayerCard: React.FC<{
  name: string;
  shirtNumber: number;
  position: string | null;
  teamName: string;
  scores: Scores;
  season: SeasonCardStats;
  photoUrl: string | null;
  photoPending?: boolean;
  onShare?: () => void;
  /** Featured cards tilt and catch the light. Lists should pass static. */
  variant?: 'featured' | 'static';
}> = ({
  name,
  shirtNumber,
  position,
  teamName,
  scores,
  season,
  photoUrl,
  photoPending = false,
  onShare,
  variant = 'featured',
}) => {
  const layout = useAppLayout();
  const reduceMotion = useReduceMotion();
  const live = variant === 'featured' && !reduceMotion;
  const stats = cardStats(scores);
  const overall = cardOverall(stats);
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]?.toUpperCase() ?? '').join('') || '?';
  const width = layout.phone ? Math.min(layout.width - 32, 340) : layout.desktop ? 360 : 340;
  const height = Math.round(width * (photoPending ? 1.66 : 1.58));
  const badge = teamName.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]?.toUpperCase() ?? '').join('') || 'CS';
  const clipId = `card-clip-${useId().replace(/:/g, '')}`;
  const tilt = useCardTilt(live);

  const cardStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 900 },
      { rotateX: `${tilt.rotateX.value}deg` },
      { rotateY: `${tilt.rotateY.value}deg` },
    ],
  }));
  const photoStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: tilt.rotateY.value * -0.7 },
      { translateY: tilt.rotateX.value * 0.55 },
    ],
  }));
  const statsStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: tilt.rotateY.value * 0.35 },
      { translateY: tilt.rotateX.value * -0.25 },
    ],
  }));
  const sheenProps = useAnimatedProps(() => ({
    x: -50 + tilt.shine.value * 300,
  }));

  const point = (locationX: number, locationY: number): void => {
    tilt.tiltTo(locationX, locationY, width, height);
  };

  const onPointerMove = (event: PointerEvent): void => {
    if (!live) return;
    point(event.nativeEvent.offsetX, event.nativeEvent.offsetY);
  };

  const onTouchMove = (event: GestureResponderEvent): void => {
    if (!live) return;
    point(event.nativeEvent.locationX, event.nativeEvent.locationY);
  };

  return (
    <View style={[styles.wrap, { width }]} accessibilityLabel={`${name} player card`}>
      <Animated.View
        style={[{ width, height }, live ? cardStyle : null]}
        onPointerMove={onPointerMove}
        onPointerLeave={tilt.release}
        onTouchMove={onTouchMove}
        onTouchEnd={tilt.release}
        onTouchCancel={tilt.release}
      >
        <Svg width={width} height={height} viewBox="0 0 320 400" style={styles.svg}>
          <Defs>
            <SvgGradient id={`${clipId}-fill`} x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor="#2A64A8" />
              <Stop offset="0.38" stopColor="#163868" />
              <Stop offset="1" stopColor="#071226" />
            </SvgGradient>
            <SvgGradient id={`${clipId}-edge`} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#F4FFB0" />
              <Stop offset="0.45" stopColor="#C8F230" />
              <Stop offset="1" stopColor="#6E8A12" />
            </SvgGradient>
            <SvgGradient id={`${clipId}-foil`} x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor="#FFFFFF" stopOpacity="0.16" />
              <Stop offset="0.35" stopColor="#C8F230" stopOpacity="0.05" />
              <Stop offset="0.7" stopColor="#22D3EE" stopOpacity="0.10" />
              <Stop offset="1" stopColor="#FFFFFF" stopOpacity="0.02" />
            </SvgGradient>
            <SvgGradient id={`${clipId}-sheen`} x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0" stopColor="#FFFFFF" stopOpacity="0" />
              <Stop offset="0.45" stopColor="#FFFFFF" stopOpacity="0.38" />
              <Stop offset="0.7" stopColor="#C8F230" stopOpacity="0.22" />
              <Stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
            </SvgGradient>
            <ClipPath id={clipId}>
              <Path d={SHIELD} />
            </ClipPath>
          </Defs>
          <Path d={SHIELD} fill="#020814" opacity="0.42" transform="translate(0 10)" />
          <Path d={SHIELD} fill="#06101F" transform="translate(0 5)" />
          <Path d={SHIELD} fill={`url(#${clipId}-fill)`} stroke={`url(#${clipId}-edge)`} strokeWidth="5" />
          <Path d={INNER} fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth="1.5" />
          <Path d={INNER} fill="none" stroke="rgba(4, 12, 28, 0.55)" strokeWidth="3" transform="translate(0 1.5)" />
          <Path d={SHIELD} fill={`url(#${clipId}-foil)`} />
          <G clipPath={`url(#${clipId})`}>
            <AnimatedRect
              animatedProps={sheenProps}
              y={-30}
              width={78}
              height={470}
              fill={`url(#${clipId}-sheen)`}
              transform="rotate(18 160 200)"
            />
          </G>
        </Svg>
        <View style={styles.body}>
          <View style={styles.top}>
            <View>
              <EmbossText style={styles.overall}>{overall ?? '–'}</EmbossText>
              <EmbossText style={styles.pos}>{(position ?? 'Player').slice(0, 3).toUpperCase()}</EmbossText>
            </View>
            <View style={styles.club}>
              <Text style={styles.clubText}>{badge}</Text>
            </View>
            <View style={styles.badge}>
              <EmbossText style={styles.badgeText} highlight="rgba(255,255,255,0.35)" shade="rgba(6,20,43,0.45)">{shirtNumber}</EmbossText>
            </View>
          </View>
          <Animated.View style={[styles.photoWrap, live ? photoStyle : null]}>
            <LinearGradient colors={['#F4FFB0', '#C8F230', '#6E8A12']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.photoFrame}>
              {photoUrl && !photoPending ? (
                <Image source={{ uri: photoUrl }} style={styles.photo} accessibilityLabel={`${name} photo`} />
              ) : (
                <View style={styles.silhouette}>
                  <Text style={styles.initials}>{initials}</Text>
                </View>
              )}
            </LinearGradient>
          </Animated.View>
          {photoPending ? <Text style={styles.pending}>Photo waiting for a parent or manager</Text> : null}
          <View style={styles.nameWrap}>
            <EmbossText style={styles.name} numberOfLines={2}>{name}</EmbossText>
          </View>
          <Text style={styles.team} numberOfLines={1}>{teamName}</Text>
          <Animated.View style={[styles.stats, live ? statsStyle : null]}>
            {stats.map(stat => (
              <View key={stat.key} style={styles.stat}>
                <EmbossText style={styles.statValue}>{stat.value ?? '–'}</EmbossText>
                <Text style={styles.statKey}>{stat.key}</Text>
              </View>
            ))}
          </Animated.View>
          <View style={styles.season}>
            <Text style={styles.seasonItem}>{season.appearances} apps</Text>
            <Text style={styles.seasonItem}>{season.minutes} min</Text>
            <Text style={styles.seasonItem}>{season.goals} goals</Text>
            <Text style={styles.seasonItem}>{season.assists} assists</Text>
          </View>
        </View>
      </Animated.View>
      {onShare ? (
        <Pressable onPress={onShare} accessibilityRole="button" accessibilityLabel={`Share ${name}'s card`} style={state => pressStyle(styles.share, state)}>
          <Text style={styles.shareLabel}>Share card</Text>
        </Pressable>
      ) : null}
      {live && Platform.OS === 'web' ? <Text style={styles.hint}>Move the pointer across the card to tilt it</Text> : null}
    </View>
  );
};

const styles = {
  wrap: { alignSelf: 'center' as const, gap: 10, paddingBottom: 8 },
  svg: { position: 'absolute' as const, left: 0, top: 0 },
  body: { paddingHorizontal: 32, paddingTop: 42, paddingBottom: 52, gap: 5 },
  top: { flexDirection: 'row' as const, justifyContent: 'space-between' as const, alignItems: 'flex-start' as const },
  overall: { color: ci.color.accent, fontSize: 36, fontWeight: '800' as const, lineHeight: 38 },
  pos: { color: ci.color.primary, fontSize: 14, fontWeight: '800' as const, letterSpacing: 1 },
  club: { minWidth: 44, height: 28, paddingHorizontal: 8, borderRadius: 14, borderWidth: 1, borderColor: ci.color.accent, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: 'rgba(10, 22, 48, 0.35)' },
  clubText: { color: ci.color.accent, fontSize: 11, fontWeight: '800' as const },
  badge: { width: 44, height: 44, borderRadius: 22, backgroundColor: ci.color.primary, alignItems: 'center' as const, justifyContent: 'center' as const, borderWidth: 2, borderColor: '#E7FBFF' },
  badgeText: { color: ci.color.onPrimary, fontSize: 16, fontWeight: '800' as const },
  photoWrap: { alignItems: 'center' as const },
  photoFrame: { padding: 3, borderRadius: 18 },
  photo: { width: 120, height: 140, borderRadius: 14, backgroundColor: ci.color.raised },
  silhouette: { width: 120, height: 140, borderRadius: 14, backgroundColor: ci.color.raised, alignItems: 'center' as const, justifyContent: 'center' as const },
  initials: { color: ci.color.text, fontSize: 40, fontWeight: '800' as const },
  pending: { color: ci.color.warning, fontSize: 12, textAlign: 'center' as const },
  nameWrap: { alignSelf: 'stretch' as const },
  name: { color: ci.color.text, fontSize: 22, fontWeight: '800' as const, textAlign: 'center' as const },
  team: { color: ci.color.muted, fontSize: 13, textAlign: 'center' as const },
  stats: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, justifyContent: 'space-between' as const, gap: 4 },
  stat: { width: '30%' as const, alignItems: 'center' as const, paddingVertical: 2 },
  statValue: { color: ci.color.text, fontSize: 18, fontWeight: '800' as const },
  statKey: { color: ci.color.muted, fontSize: 11, fontWeight: '800' as const },
  season: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, justifyContent: 'center' as const, gap: 8 },
  seasonItem: { color: ci.color.primary, fontSize: 12, fontWeight: '700' as const },
  share: { minHeight: 44, borderRadius: ci.radius.control, backgroundColor: ci.color.raised, alignItems: 'center' as const, justifyContent: 'center' as const },
  shareLabel: { color: ci.color.primary, fontSize: 13, fontWeight: '800' as const },
  hint: { color: ci.color.muted, fontSize: 12, textAlign: 'center' as const },
};
