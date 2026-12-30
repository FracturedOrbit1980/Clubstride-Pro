import React from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import { ci } from '../../shared/ci';
import type { DrillLibraryInfo } from './drills';

const Row: React.FC<{ label: string; value: string }> = ({ label, value }) =>
  value ? (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  ) : null;

/** The coaching sheet for a library drill: who it is for, how to run it, and where it came from. */
export const DrillLibraryCard: React.FC<{ info: DrillLibraryInfo }> = ({ info }) => (
  <View style={styles.card}>
    <Text style={styles.level}>Level {info.level}</Text>
    <Row label="Category" value={info.category} />
    <Row label="Focus" value={info.focus} />
    <Row label="Age" value={info.age} />
    <Row label="Players" value={info.players} />
    <Row label="Area" value={info.area} />
    <Row label="Equipment" value={info.equipment} />
    <Row label="Duration" value={info.duration} />
    <Row label="Work / rest" value={info.workrest} />
    <Row label="Stage" value={info.stage} />
    <Row label="Moment" value={info.moment} />

    {info.purpose ? (
      <>
        <Text style={styles.label}>Purpose</Text>
        <Text style={styles.body}>{info.purpose}</Text>
      </>
    ) : null}
    {info.setup ? (
      <>
        <Text style={styles.label}>Set-up</Text>
        <Text style={styles.body}>{info.setup}</Text>
      </>
    ) : null}
    {info.steps.length > 0 ? (
      <>
        <Text style={styles.label}>Steps</Text>
        {info.steps.map((step, index) => (
          <View key={`lib-step-${index}`} style={styles.stepRow}>
            <Text style={styles.stepNumber}>{index + 1}</Text>
            <Text style={styles.stepText}>{step}</Text>
          </View>
        ))}
      </>
    ) : null}
    {info.points.length > 0 ? (
      <>
        <Text style={styles.label}>Coaching points</Text>
        {info.points.map((point, index) => (
          <View key={`lib-point-${index}`} style={styles.stepRow}>
            <Text style={styles.bullet}>-</Text>
            <Text style={styles.stepText}>{point}</Text>
          </View>
        ))}
      </>
    ) : null}
    {info.regression ? (
      <>
        <Text style={styles.label}>Easier</Text>
        <Text style={styles.body}>{info.regression}</Text>
      </>
    ) : null}
    {info.progression ? (
      <>
        <Text style={styles.label}>Harder</Text>
        <Text style={styles.body}>{info.progression}</Text>
      </>
    ) : null}
    {info.mistakes ? (
      <>
        <Text style={styles.label}>Common mistakes</Text>
        <Text style={styles.body}>{info.mistakes}</Text>
      </>
    ) : null}
    {info.source ? (
      <>
        <Text style={styles.label}>Source</Text>
        <Text style={styles.body}>{info.source}</Text>
      </>
    ) : null}
    {info.url.startsWith('https://') ? (
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={`Open the source for this drill`}
        onPress={() => {
          void Linking.openURL(info.url).catch(() => undefined);
        }}
        style={styles.linkTap}
      >
        <Text style={styles.link}>Open source</Text>
      </Pressable>
    ) : null}
  </View>
);

const styles = {
  card: { padding: 14, borderRadius: ci.radius.card, backgroundColor: ci.color.surface, gap: 8 },
  level: { color: ci.color.accent, fontSize: 16, fontWeight: '800' },
  row: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  rowLabel: { color: ci.color.muted, fontSize: 12, fontWeight: '700', width: 92 },
  rowValue: { color: ci.color.text, fontSize: 14, lineHeight: 20, flex: 1 },
  label: { color: ci.color.muted, fontSize: 12, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.5, marginTop: 4 },
  body: { color: ci.color.text, fontSize: 14, lineHeight: 20 },
  stepRow: { flexDirection: 'row', gap: 7, alignItems: 'flex-start' },
  stepNumber: { color: ci.color.accent, fontSize: 13, fontWeight: '800', width: 16, textAlign: 'right' },
  bullet: { color: ci.color.accent, fontSize: 14, fontWeight: '800', width: 16, textAlign: 'right' },
  stepText: { color: ci.color.text, fontSize: 14, lineHeight: 20, flex: 1 },
  linkTap: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  link: { color: ci.color.primary, fontSize: 15, fontWeight: '700', textDecorationLine: 'underline' },
} as const;
