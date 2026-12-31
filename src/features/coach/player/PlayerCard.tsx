import React from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { ci } from '../../shared/ci';
import { useAppLayout } from '../../shared/layout';
import { pressStyle } from '../../shared/press';
import { cardOverall, cardStats, type SeasonCardStats } from './cardStats';
import type { Scores } from './assessment';

const SHIELD = 'M28 8 H292 Q312 8 312 28 V248 Q312 292 250 338 L160 392 L70 338 Q8 292 8 248 V28 Q8 8 28 8 Z';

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
}> = ({ name, shirtNumber, position, teamName, scores, season, photoUrl, photoPending = false, onShare }) => {
  const layout = useAppLayout();
  const stats = cardStats(scores);
  const overall = cardOverall(stats);
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]?.toUpperCase() ?? '').join('') || '?';
  const width = layout.phone ? Math.min(layout.width - 32, 340) : layout.desktop ? 360 : 340;
  const height = Math.round(width * (photoPending ? 1.62 : 1.54));
  const badge = teamName.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]?.toUpperCase() ?? '').join('') || 'CS';

  return (
    <View style={[styles.wrap, { width }]} accessibilityLabel={`${name} player card`}>
      <View style={{ width, height }}>
      <Svg width={width} height={height} viewBox="0 0 320 400" style={styles.svg}>
        <Defs>
          <LinearGradient id="cardFill" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#1B4C86" />
            <Stop offset="0.45" stopColor="#10244F" />
            <Stop offset="1" stopColor="#0A1630" />
          </LinearGradient>
        </Defs>
        <Path d={SHIELD} fill="url(#cardFill)" stroke={ci.color.accent} strokeWidth="4" />
      </Svg>
      <View style={styles.body}>
        <View style={styles.top}>
          <View>
            <Text style={styles.overall}>{overall ?? '–'}</Text>
            <Text style={styles.pos}>{(position ?? 'Player').slice(0, 3).toUpperCase()}</Text>
          </View>
          <View style={styles.club}>
            <Text style={styles.clubText}>{badge}</Text>
          </View>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{shirtNumber}</Text>
          </View>
        </View>
        <View style={styles.photoWrap}>
          {photoUrl && !photoPending ? (
            <Image source={{ uri: photoUrl }} style={styles.photo} accessibilityLabel={`${name} photo`} />
          ) : (
            <View style={styles.silhouette}>
              <Text style={styles.initials}>{initials}</Text>
            </View>
          )}
        </View>
        {photoPending ? <Text style={styles.pending}>Photo waiting for a parent or manager</Text> : null}
        <Text style={styles.name} numberOfLines={2}>{name}</Text>
        <Text style={styles.team} numberOfLines={1}>{teamName}</Text>
        <View style={styles.stats}>
          {stats.map(stat => (
            <View key={stat.key} style={styles.stat}>
              <Text style={styles.statValue}>{stat.value ?? '–'}</Text>
              <Text style={styles.statKey}>{stat.key}</Text>
            </View>
          ))}
        </View>
        <View style={styles.season}>
          <Text style={styles.seasonItem}>{season.appearances} apps</Text>
          <Text style={styles.seasonItem}>{season.minutes} min</Text>
          <Text style={styles.seasonItem}>{season.goals} goals</Text>
          <Text style={styles.seasonItem}>{season.assists} assists</Text>
        </View>
      </View>
      </View>
      {onShare ? (
        <Pressable onPress={onShare} accessibilityRole="button" accessibilityLabel={`Share ${name}'s card`} style={state => pressStyle(styles.share, state)}>
          <Text style={styles.shareLabel}>Share card</Text>
        </Pressable>
      ) : null}
    </View>
  );
};

const styles = {
  wrap: { alignSelf: 'center' as const, gap: 10 },
  svg: { position: 'absolute' as const, left: 0, top: 0 },
  body: { paddingHorizontal: 32, paddingTop: 34, paddingBottom: 48, gap: 5 },
  top: { flexDirection: 'row' as const, justifyContent: 'space-between' as const, alignItems: 'flex-start' as const },
  overall: { color: ci.color.accent, fontSize: 36, fontWeight: '800' as const, lineHeight: 38 },
  pos: { color: ci.color.primary, fontSize: 14, fontWeight: '800' as const, letterSpacing: 1 },
  club: { minWidth: 44, height: 28, paddingHorizontal: 8, borderRadius: 14, borderWidth: 1, borderColor: ci.color.accent, alignItems: 'center' as const, justifyContent: 'center' as const },
  clubText: { color: ci.color.accent, fontSize: 11, fontWeight: '800' as const },
  badge: { width: 44, height: 44, borderRadius: 22, backgroundColor: ci.color.primary, alignItems: 'center' as const, justifyContent: 'center' as const },
  badgeText: { color: ci.color.onPrimary, fontSize: 16, fontWeight: '800' as const },
  photoWrap: { alignItems: 'center' as const },
  photo: { width: 120, height: 140, borderRadius: 16, backgroundColor: ci.color.raised, borderWidth: 2, borderColor: ci.color.primary },
  silhouette: { width: 120, height: 140, borderRadius: 16, backgroundColor: ci.color.raised, alignItems: 'center' as const, justifyContent: 'center' as const, borderWidth: 2, borderColor: ci.color.primary },
  initials: { color: ci.color.text, fontSize: 40, fontWeight: '800' as const },
  pending: { color: ci.color.warning, fontSize: 12, textAlign: 'center' as const },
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
};
