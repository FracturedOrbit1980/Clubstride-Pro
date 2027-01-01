import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { ci } from '../../shared/ci';
import { pressStyle } from '../../shared/press';
import { slotBox, type FormationSlot } from './formation';

const shortName = (name: string): string => {
  const parts = name.trim().split(/\s+/);
  return parts[parts.length - 1] ?? name;
};

export const FormationPitch: React.FC<{
  slots: readonly FormationSlot[];
  assignments: Record<string, string>;
  selectedSlot: string | null;
  nameOf: (playerId: string) => string;
  shirtOf?: (playerId: string) => string;
  fitOf: (slot: FormationSlot, playerId: string) => boolean;
  onSelectSlot: (slotId: string) => void;
  height: number;
}> = ({ slots, assignments, selectedSlot, nameOf, shirtOf, fitOf, onSelectSlot, height }) => {
  const [width, setWidth] = useState(342);
  return (
    <View
      style={[styles.pitch, { height }]}
      accessibilityLabel="Formation pitch"
      onLayout={event => setWidth(event.nativeEvent.layout.width)}
    >
      <View style={styles.halfway} />
      <View style={styles.circle} />
      <View style={styles.boxTop} />
      <View style={styles.boxBottom} />
      {slots.map(slot => {
        const playerId = assignments[slot.id];
        const selected = selectedSlot === slot.id;
        const misfit = Boolean(playerId && !fitOf(slot, playerId));
        const box = slotBox(slot, width, slots, height);
        const shirt = playerId && shirtOf ? shirtOf(playerId) : '';
        return (
          <Pressable
            key={slot.id}
            onPress={() => onSelectSlot(slot.id)}
            accessibilityRole="button"
            accessibilityLabel={playerId ? `${slot.label}, ${nameOf(playerId)}` : `${slot.label}, empty`}
            style={state => pressStyle([
              styles.slot,
              { left: box.left, top: box.top, width: box.width, marginLeft: 0, marginTop: 0 },
              selected && styles.slotOn,
              misfit && styles.slotMisfit,
            ], state)}
          >
            <Text style={styles.slotLabel}>{shirt ? `${slot.label} ${shirt}` : slot.label}</Text>
            <Text style={styles.slotName} numberOfLines={1}>{playerId ? shortName(nameOf(playerId)) : 'Tap'}</Text>
          </Pressable>
        );
      })}
    </View>
  );
};

const styles = {
  pitch: {
    width: '100%' as const,
    borderRadius: 16,
    backgroundColor: '#0E3B2E',
    borderWidth: 2,
    borderColor: '#1F6B52',
    overflow: 'hidden' as const,
  },
  halfway: { position: 'absolute' as const, left: 0, right: 0, top: '50%' as const, height: 2, backgroundColor: 'rgba(255,255,255,0.35)' },
  circle: { position: 'absolute' as const, width: 72, height: 72, borderRadius: 36, borderWidth: 2, borderColor: 'rgba(255,255,255,0.35)', left: '50%' as const, top: '50%' as const, marginLeft: -36, marginTop: -36 },
  boxTop: { position: 'absolute' as const, top: 0, left: '28%' as const, width: '44%' as const, height: 36, borderWidth: 2, borderColor: 'rgba(255,255,255,0.28)', borderTopWidth: 0 },
  boxBottom: { position: 'absolute' as const, bottom: 0, left: '28%' as const, width: '44%' as const, height: 36, borderWidth: 2, borderColor: 'rgba(255,255,255,0.28)', borderBottomWidth: 0 },
  slot: {
    position: 'absolute' as const,
    minHeight: 44,
    borderRadius: 10,
    backgroundColor: ci.color.surface,
    borderWidth: 1,
    borderColor: ci.color.primary,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    paddingHorizontal: 2,
  },
  slotOn: { borderColor: ci.color.accent, borderWidth: 2, backgroundColor: ci.color.raised },
  slotMisfit: { borderColor: ci.color.warning },
  slotLabel: { color: ci.color.primary, fontSize: 10, fontWeight: '800' as const },
  slotName: { color: ci.color.text, fontSize: 11, fontWeight: '700' as const, maxWidth: '100%' as const },
};
