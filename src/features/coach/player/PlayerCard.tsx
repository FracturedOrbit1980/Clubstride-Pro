import React from 'react';
import { Image, Platform, Pressable, Text, View, type GestureResponderEvent, type PointerEvent } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { ci } from '../../shared/ci';
import { useAppLayout } from '../../shared/layout';
import { pressStyle } from '../../shared/press';
import { CardPortrait } from './CardPortrait';
import { CardSurface } from './CardSurface';
import { CARD_ASPECT, shieldPath } from './cardShape';
import { EmbossText } from './EmbossText';
import { cardOverall, cardStats, type SeasonCardStats } from './cardStats';
import { cardPalette } from './cardTier';
import { useCardTilt, useReduceMotion } from './useCardTilt';
import type { Scores } from './assessment';

const SYMBOL = require('../../../../assets/brand/l1-symbol.png');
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
  const rare = (overall ?? 0) >= 75;
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]?.toUpperCase() ?? '').join('') || '?';
  const width = layout.phone ? Math.min(layout.width - 40, 292) : layout.desktop ? 308 : 292;
  const height = Math.round(width / CARD_ASPECT);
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
      { translateX: tilt.rotateY.value * 0.45 },
      { translateY: 6 - tilt.rotateX.value * 0.2 },
    ],
  }));
  const shadowStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: -tilt.rotateY.value * 0.7 },
      { translateY: 14 + tilt.rotateX.value * 0.35 },
    ],
    opacity: 0.34 + Math.abs(tilt.rotateX.value) * 0.008,
  }));
  const point = (locationX: number, locationY: number): void => {
    tilt.tiltTo(locationX, locationY, width, height);
  };

  return (
    <View
      style={[styles.wrap, { width: width + 16 }]}
      accessible
      accessibilityRole="summary"
      accessibilityLabel={`${name}, number ${shirtNumber}, ${(position ?? 'player')}, overall ${overall ?? 'not rated'}, pace ${statByKey.PAC ?? 'not rated'}, shooting ${statByKey.SHO ?? 'not rated'}, passing ${statByKey.PAS ?? 'not rated'}, dribbling ${statByKey.DRI ?? 'not rated'}, defending ${statByKey.DEF ?? 'not rated'}, physical ${statByKey.PHY ?? 'not rated'}, ${season.appearances} appearances, ${season.goals} goals, ${palette.label}${rare ? ', rare' : ''}${showPhoto ? '' : ', no photo yet'}`}
    >
      <Text style={styles.srOnly}>
        {`${name}, shirt ${shirtNumber}, ${position ?? 'no position'}, overall ${overall ?? 'not rated'}. Pace ${statByKey.PAC ?? 'not rated'}, shooting ${statByKey.SHO ?? 'not rated'}, passing ${statByKey.PAS ?? 'not rated'}, dribbling ${statByKey.DRI ?? 'not rated'}, defending ${statByKey.DEF ?? 'not rated'}, physical ${statByKey.PHY ?? 'not rated'}.`}
      </Text>
      <View style={{ width: width + 16, height: height + 26, alignItems: 'center' }}>
        <Animated.View style={[styles.shadow, { width: width * 0.78 }, live ? shadowStyle : null]} />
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
          <Svg width={width} height={height} style={styles.edgeSvg} pointerEvents="none">
            <Path d={shieldPath(width, height)} fill={palette.deep} transform={live ? undefined : 'translate(0 5)'} />
          </Svg>
          <Animated.View style={[styles.edgeSvg, live ? edgeStyle : null]} pointerEvents="none">
            <Svg width={width} height={height}>
              <Path d={shieldPath(width, height)} fill={palette.deep} />
            </Svg>
          </Animated.View>
          <CardSurface
            width={width}
            height={height}
            palette={palette}
            rare={rare}
            tiltX={tilt.rotateX}
            tiltY={tilt.rotateY}
            clock={tilt.clock}
            live={live}
          />
          <CardPortrait
            width={width}
            height={height}
            palette={palette}
            photoUrl={photoUrl}
            showPhoto={showPhoto}
            tiltX={tilt.rotateX}
            tiltY={tilt.rotateY}
            live={live}
          />
          {showPhoto ? null : (
            <Text style={[styles.initials, { color: palette.ink, left: width * 0.52, top: height * 0.46 }]}>{initials}</Text>
          )}
          <View style={styles.stack}>
            <EmbossText
              style={[styles.overall, { color: palette.ink }]}
              highlight={palette.tier === 'special' ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.8)'}
              shade="rgba(20, 12, 4, 0.45)"
              {...(live ? { tiltX: tilt.rotateX, tiltY: tilt.rotateY } : {})}
            >
              {overall ?? '–'}
            </EmbossText>
            <Text style={[styles.pos, { color: palette.ink }]} maxFontSizeMultiplier={1.3}>{(position ?? 'Player').slice(0, 3).toUpperCase()}</Text>
            <View style={styles.flag} accessibilityLabel="Club pennant">
              <View style={[styles.flagStripe, { backgroundColor: ci.color.background }]} />
              <View style={[styles.flagStripe, { backgroundColor: ci.color.accent }]} />
              <View style={[styles.flagStripe, { backgroundColor: ci.color.primary }]} />
            </View>
            <View style={[styles.club, { borderColor: palette.ink }]}>
              <Text style={[styles.clubText, { color: palette.ink }]}>{badge}</Text>
            </View>
            <Text style={[styles.shirt, { color: palette.muted }]}>{shirtNumber}</Text>
          </View>
          <View style={styles.lower}>
            <EmbossText
              style={[styles.name, { color: palette.ink }]}
              highlight={palette.tier === 'special' ? 'rgba(255,255,255,0.4)' : 'rgba(255,255,255,0.75)'}
              shade="rgba(20, 12, 4, 0.4)"
              numberOfLines={1}
              {...(live ? { tiltX: tilt.rotateX, tiltY: tilt.rotateY } : {})}
            >
              {name.toUpperCase()}
            </EmbossText>
            <View style={[styles.rule, { backgroundColor: palette.ink }]} />
            <View style={styles.stats}>
              <View style={styles.statCol}>
                {LEFT_STATS.map(key => (
                  <View key={key} style={styles.statRow}>
                    <Text style={[styles.statValue, { color: palette.ink }]}>{statByKey[key] ?? '–'}</Text>
                    <Text style={[styles.statKey, { color: palette.ink }]}>{key}</Text>
                  </View>
                ))}
              </View>
              <View style={[styles.divider, { backgroundColor: palette.ink }]} />
              <View style={styles.statCol}>
                {RIGHT_STATS.map(key => (
                  <View key={key} style={styles.statRow}>
                    <Text style={[styles.statValue, { color: palette.ink }]}>{statByKey[key] ?? '–'}</Text>
                    <Text style={[styles.statKey, { color: palette.ink }]}>{key}</Text>
                  </View>
                ))}
              </View>
            </View>
            <Image source={SYMBOL} style={styles.mark} accessibilityLabel="Clubstride" />
          </View>
        </Animated.View>
      </View>
      {photoPending ? <Text style={styles.pending}>Photo waiting for a parent or manager</Text> : null}
      <Text style={styles.season}>
        {season.appearances} apps · {season.minutes} min · {season.goals} goals · {season.assists} assists
      </Text>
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
  wrap: { alignSelf: 'center' as const, gap: 8, paddingBottom: 8 },
  shadow: { position: 'absolute' as const, bottom: 0, height: 16, borderRadius: 40, backgroundColor: '#020814' },
  edgeSvg: { position: 'absolute' as const, left: 0, top: 0 },
  initials: { position: 'absolute' as const, fontSize: 13, fontWeight: '800' as const },
  stack: { position: 'absolute' as const, left: 22, top: 34, width: 68, gap: 2 },
  overall: { fontSize: 46, fontWeight: '800' as const, lineHeight: 48 },
  pos: { fontSize: 16, fontWeight: '800' as const, letterSpacing: 1 },
  flag: { width: 36, height: 24, borderRadius: 2, overflow: 'hidden' as const, marginTop: 4, borderWidth: 1, borderColor: 'rgba(0,0,0,0.18)' },
  flagStripe: { flex: 1 },
  club: { width: 36, height: 36, borderRadius: 18, borderWidth: 1.5, alignItems: 'center' as const, justifyContent: 'center' as const, marginTop: 4, backgroundColor: 'rgba(255,255,255,0.18)' },
  clubText: { fontSize: 11, fontWeight: '800' as const },
  shirt: { fontSize: 11, fontWeight: '800' as const, marginTop: 2 },
  lower: { position: 'absolute' as const, left: 28, right: 28, top: '57%' as const, alignItems: 'center' as const, gap: 5 },
  name: { fontSize: 20, fontWeight: '800' as const, textAlign: 'center' as const, letterSpacing: 0.8 },
  rule: { alignSelf: 'stretch' as const, height: 2, opacity: 0.85, marginTop: 2 },
  stats: { flexDirection: 'row' as const, alignItems: 'stretch' as const, justifyContent: 'center' as const, gap: 12, marginTop: 2 },
  statCol: { gap: 2 },
  statRow: { flexDirection: 'row' as const, alignItems: 'baseline' as const, gap: 6 },
  statValue: { fontSize: 18, fontWeight: '800' as const, width: 28, textAlign: 'right' as const },
  statKey: { fontSize: 14, fontWeight: '700' as const, letterSpacing: 0.4 },
  divider: { width: 1, opacity: 0.45 },
  mark: { width: 22, height: 22, marginTop: 4 },
  pending: { color: ci.color.warning, fontSize: 12, textAlign: 'center' as const },
  season: { color: ci.color.muted, fontSize: 12, textAlign: 'center' as const, fontWeight: '700' as const },
  share: { minHeight: 44, borderRadius: ci.radius.control, backgroundColor: ci.color.raised, alignItems: 'center' as const, justifyContent: 'center' as const },
  shareLabel: { color: ci.color.primary, fontSize: 13, fontWeight: '800' as const },
  hint: { color: ci.color.muted, fontSize: 12, textAlign: 'center' as const },
  srOnly: { position: 'absolute' as const, width: 1, height: 1, opacity: 0 },
};
