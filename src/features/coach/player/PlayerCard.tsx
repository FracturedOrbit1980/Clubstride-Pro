import React from 'react';
import { Image, Platform, Pressable, Text, View, type GestureResponderEvent, type PointerEvent } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { ci } from '../../shared/ci';
import { useAppLayout } from '../../shared/layout';
import { pressStyle } from '../../shared/press';
import { CardSurface } from './CardSurface';
import { EmbossText } from './EmbossText';
import { cardOverall, cardStats, type SeasonCardStats } from './cardStats';
import { cardPalette } from './cardTier';
import { useCardTilt, useReduceMotion } from './useCardTilt';
import type { Scores } from './assessment';

const LEFT_STATS = ['PAC', 'SHO', 'PAS'] as const;
const RIGHT_STATS = ['DRI', 'DEF', 'PHY'] as const;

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
  const palette = cardPalette(overall);
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]?.toUpperCase() ?? '').join('') || '?';
  const width = layout.phone ? Math.min(layout.width - 36, 332) : layout.desktop ? 348 : 332;
  const height = Math.round(width * (photoPending ? 1.50 : 1.44));
  const badge = teamName.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]?.toUpperCase() ?? '').join('') || 'CS';
  const tilt = useCardTilt(live);
  const showPhoto = Boolean(photoUrl) && !photoPending;
  const statByKey = Object.fromEntries(stats.map(stat => [stat.key, stat.value]));

  const cardStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 980 },
      { translateY: live ? tilt.floatY.value : 0 },
      { rotateX: `${tilt.rotateX.value}deg` },
      { rotateY: `${tilt.rotateY.value}deg` },
    ],
  }));
  const edgeStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: tilt.rotateY.value * 0.55 },
      { translateY: 7 - tilt.rotateX.value * 0.25 },
    ],
    opacity: 0.9,
  }));
  const shadowStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: -tilt.rotateY.value * 0.8 },
      { translateY: 16 + tilt.rotateX.value * 0.4 },
      { scaleX: 1 + Math.abs(tilt.rotateY.value) * 0.004 },
    ],
    opacity: 0.38 + Math.abs(tilt.rotateX.value) * 0.008,
  }));
  const photoStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: tilt.rotateY.value * -0.85 },
      { translateY: tilt.rotateX.value * 0.55 },
    ],
  }));

  const point = (locationX: number, locationY: number): void => {
    tilt.tiltTo(locationX, locationY, width, height);
  };

  return (
    <View style={[styles.wrap, { width: width + 18 }]} accessibilityLabel={`${name} player card, ${palette.label}`}>
      <View style={{ width: width + 18, height: height + 28, alignItems: 'center' }}>
        <Animated.View style={[styles.shadow, { width: width * 0.86 }, live ? shadowStyle : null]} />
        <Animated.View
          style={[{ width, height }, live ? cardStyle : null]}
          onPointerMove={(event: PointerEvent) => {
            if (!live) return;
            point(event.nativeEvent.offsetX, event.nativeEvent.offsetY);
          }}
          onPointerLeave={tilt.release}
          onTouchMove={(event: GestureResponderEvent) => {
            if (!live) return;
            point(event.nativeEvent.locationX, event.nativeEvent.locationY);
          }}
          onTouchEnd={tilt.release}
          onTouchCancel={tilt.release}
        >
          <Animated.View style={[styles.edge, { width, height, backgroundColor: palette.deep }, live ? edgeStyle : null]} />
          <CardSurface
            width={width}
            height={height}
            palette={palette}
            tiltX={tilt.rotateX}
            tiltY={tilt.rotateY}
            clock={tilt.clock}
            live={live}
          />
          <View style={styles.body}>
            <View style={styles.top}>
              <View style={styles.ratingCol}>
                <EmbossText
                  style={[styles.overall, { color: palette.ink }]}
                  highlight={palette.tier === 'special' ? 'rgba(255,255,255,0.7)' : 'rgba(255,255,255,0.85)'}
                  shade="rgba(20, 12, 4, 0.55)"
                  {...(live ? { tiltX: tilt.rotateX, tiltY: tilt.rotateY } : {})}
                >
                  {overall ?? '–'}
                </EmbossText>
                <EmbossText
                  style={[styles.pos, { color: palette.ink }]}
                  highlight="rgba(255,255,255,0.45)"
                  shade="rgba(20, 12, 4, 0.45)"
                  {...(live ? { tiltX: tilt.rotateX, tiltY: tilt.rotateY } : {})}
                >
                  {(position ?? 'Player').slice(0, 3).toUpperCase()}
                </EmbossText>
                <View style={[styles.flag, { borderColor: palette.rim }]} accessibilityLabel="Club pennant">
                  <View style={[styles.flagStripe, { backgroundColor: ci.color.background }]} />
                  <View style={[styles.flagStripe, { backgroundColor: ci.color.accent }]} />
                  <View style={[styles.flagStripe, { backgroundColor: ci.color.primary }]} />
                </View>
                <View style={[styles.club, { borderColor: palette.rim, backgroundColor: palette.ribbon }]}>
                  <Text style={[styles.clubText, { color: palette.ribbonInk }]}>{badge}</Text>
                </View>
              </View>
              <Animated.View style={[styles.photoCol, live ? photoStyle : null]}>
                <View style={styles.rays} pointerEvents="none">
                  <LinearGradient colors={['rgba(255,255,255,0.0)', 'rgba(255,255,255,0.28)', 'rgba(255,255,255,0.0)']} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={styles.ray} />
                  <LinearGradient colors={['rgba(255,255,255,0.0)', 'rgba(200,242,48,0.22)', 'rgba(255,255,255,0.0)']} start={{ x: 0.8, y: 0 }} end={{ x: 0.2, y: 1 }} style={styles.ray} />
                </View>
                <View style={[styles.photoMask, { borderColor: palette.rim }]}>
                  {showPhoto && photoUrl ? (
                    <Image source={{ uri: photoUrl }} style={styles.photo} accessibilityLabel={`${name} photo`} />
                  ) : (
                    <View style={[styles.silhouette, { backgroundColor: palette.deep }]}>
                      <View style={[styles.head, { backgroundColor: palette.bright }]} />
                      <View style={[styles.shoulders, { backgroundColor: palette.mid }]} />
                      <Text style={[styles.initials, { color: palette.ink }]}>{initials}</Text>
                    </View>
                  )}
                  <LinearGradient colors={['transparent', 'rgba(0,0,0,0.28)']} style={styles.vignette} pointerEvents="none" />
                  <View style={styles.rimLight} pointerEvents="none" />
                </View>
              </Animated.View>
              <View style={[styles.shirt, { backgroundColor: palette.ribbon, borderColor: palette.rim }]}>
                <Text style={[styles.shirtText, { color: palette.ribbonInk }]}>{shirtNumber}</Text>
              </View>
            </View>
            {photoPending ? <Text style={styles.pending}>Photo waiting for a parent or manager</Text> : null}
            <View style={[styles.ribbon, { backgroundColor: palette.ribbon, borderColor: palette.rim }]}>
              <EmbossText
                style={[styles.name, { color: palette.ribbonInk }]}
                highlight="rgba(255,255,255,0.45)"
                shade="rgba(0,0,0,0.55)"
                numberOfLines={1}
                {...(live ? { tiltX: tilt.rotateX, tiltY: tilt.rotateY } : {})}
              >
                {name}
              </EmbossText>
            </View>
            <Text style={[styles.team, { color: palette.muted }]} numberOfLines={1}>{teamName}</Text>
            <View style={styles.stats}>
              <View style={styles.statCol}>
                {LEFT_STATS.map(key => (
                  <View key={key} style={styles.statRow}>
                    <EmbossText style={[styles.statValue, { color: palette.ink }]} {...(live ? { tiltX: tilt.rotateX, tiltY: tilt.rotateY } : {})}>
                      {statByKey[key] ?? '–'}
                    </EmbossText>
                    <EmbossText style={[styles.statKey, { color: palette.muted }]} mode="deboss" highlight="rgba(255,255,255,0.28)" shade="rgba(0,0,0,0.35)">
                      {key}
                    </EmbossText>
                  </View>
                ))}
              </View>
              <View style={styles.statCol}>
                {RIGHT_STATS.map(key => (
                  <View key={key} style={styles.statRow}>
                    <EmbossText style={[styles.statValue, { color: palette.ink }]} {...(live ? { tiltX: tilt.rotateX, tiltY: tilt.rotateY } : {})}>
                      {statByKey[key] ?? '–'}
                    </EmbossText>
                    <EmbossText style={[styles.statKey, { color: palette.muted }]} mode="deboss" highlight="rgba(255,255,255,0.28)" shade="rgba(0,0,0,0.35)">
                      {key}
                    </EmbossText>
                  </View>
                ))}
              </View>
            </View>
            <Text style={[styles.season, { color: palette.muted }]}>
              {season.appearances} apps · {season.minutes} min · {season.goals} goals · {season.assists} assists
            </Text>
          </View>
        </Animated.View>
      </View>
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
  shadow: { position: 'absolute' as const, bottom: 2, height: 18, borderRadius: 40, backgroundColor: '#020814' },
  edge: { position: 'absolute' as const, left: 0, top: 0, borderRadius: 22 },
  body: { flex: 1, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 12, gap: 5, justifyContent: 'space-between' as const },
  top: { flexDirection: 'row' as const, alignItems: 'flex-start' as const, minHeight: 176 },
  ratingCol: { width: 62, gap: 4 },
  overall: { fontSize: 40, fontWeight: '800' as const, lineHeight: 42 },
  pos: { fontSize: 15, fontWeight: '800' as const, letterSpacing: 1.2 },
  flag: { width: 34, height: 22, borderRadius: 3, borderWidth: 1, overflow: 'hidden' as const, marginTop: 4 },
  flagStripe: { flex: 1 },
  club: { width: 34, height: 34, borderRadius: 17, borderWidth: 1.5, alignItems: 'center' as const, justifyContent: 'center' as const, marginTop: 4 },
  clubText: { fontSize: 10, fontWeight: '800' as const },
  photoCol: { flex: 1, alignItems: 'center' as const, justifyContent: 'flex-end' as const },
  rays: { position: 'absolute' as const, top: -6, width: 170, height: 170, alignItems: 'center' as const, opacity: 0.9 },
  ray: { position: 'absolute' as const, width: 22, height: 170, borderRadius: 20 },
  photoMask: { width: 148, height: 172, borderRadius: 74, overflow: 'hidden' as const, borderWidth: 2, backgroundColor: 'rgba(0,0,0,0.18)' },
  photo: { width: 148, height: 172 },
  silhouette: { flex: 1, alignItems: 'center' as const, justifyContent: 'flex-end' as const, paddingBottom: 18 },
  head: { width: 46, height: 46, borderRadius: 23, marginBottom: 6, opacity: 0.9 },
  shoulders: { width: 92, height: 48, borderTopLeftRadius: 46, borderTopRightRadius: 46, opacity: 0.85 },
  initials: { position: 'absolute' as const, bottom: 10, fontSize: 16, fontWeight: '800' as const },
  vignette: { position: 'absolute' as const, left: 0, right: 0, bottom: 0, height: 54 },
  rimLight: { position: 'absolute' as const, top: 8, left: 10, width: 18, height: 70, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.22)' },
  shirt: { width: 36, height: 36, borderRadius: 18, borderWidth: 1.5, alignItems: 'center' as const, justifyContent: 'center' as const },
  shirtText: { fontSize: 14, fontWeight: '800' as const },
  pending: { color: ci.color.warning, fontSize: 12, textAlign: 'center' as const },
  ribbon: { borderRadius: 6, borderWidth: 1, paddingVertical: 5, paddingHorizontal: 8 },
  name: { fontSize: 20, fontWeight: '800' as const, textAlign: 'center' as const, letterSpacing: 0.4 },
  team: { fontSize: 12, textAlign: 'center' as const, fontWeight: '700' as const },
  stats: { flexDirection: 'row' as const, justifyContent: 'space-between' as const, paddingHorizontal: 10 },
  statCol: { width: '46%' as const, gap: 3 },
  statRow: { flexDirection: 'row' as const, alignItems: 'baseline' as const, gap: 8 },
  statValue: { fontSize: 18, fontWeight: '800' as const, width: 28 },
  statKey: { fontSize: 13, fontWeight: '800' as const, letterSpacing: 0.6 },
  season: { fontSize: 11, textAlign: 'center' as const, fontWeight: '700' as const },
  share: { minHeight: 44, borderRadius: ci.radius.control, backgroundColor: ci.color.raised, alignItems: 'center' as const, justifyContent: 'center' as const },
  shareLabel: { color: ci.color.primary, fontSize: 13, fontWeight: '800' as const },
  hint: { color: ci.color.muted, fontSize: 12, textAlign: 'center' as const },
};
