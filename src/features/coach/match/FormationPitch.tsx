import React, { useMemo, useRef, useState } from 'react';
import { PanResponder, Text, View } from 'react-native';
import Svg, { Path, Polygon, Rect, Text as SvgText } from 'react-native-svg';
import { ci } from '../../shared/ci';
import type { FormationSlot } from './formation';
import { DEFAULT_KIT, type KitColors } from './kit';
import { placeShirt } from './pitchMath';

const shortName = (name: string): string => {
  const parts = name.trim().split(/\s+/);
  return parts[parts.length - 1] ?? name;
};

const SHIRT = 'M18 8 L28 4 L36 10 L44 4 L54 8 L50 20 L46 18 L46 46 L18 46 L18 18 L14 20 Z';

export const FormationPitch: React.FC<{
  slots: readonly FormationSlot[];
  assignments: Record<string, string>;
  selectedSlot: string | null;
  nameOf: (playerId: string) => string;
  shirtOf?: (playerId: string) => string;
  detailOf?: (playerId: string, slot: FormationSlot) => string;
  badgeOf?: (playerId: string) => 'C' | '!' | 'S' | null;
  fitOf: (slot: FormationSlot, playerId: string) => boolean;
  onSelectSlot: (slotId: string) => void;
  onMoveSlot?: (slotId: string, x: number, y: number) => void;
  onSwapSlots?: (fromId: string, toId: string) => void;
  kit?: KitColors;
  editable?: boolean;
  height: number;
}> = ({ slots, assignments, selectedSlot, nameOf, shirtOf, detailOf, badgeOf, onSelectSlot, onMoveSlot, onSwapSlots, kit = DEFAULT_KIT, editable = false, height }) => {
  const [width, setWidth] = useState(342);
  const [lifted, setLifted] = useState<string | null>(null);
  const drag = useRef<{ id: string; x: number; y: number; moved: boolean; lifted: boolean } | null>(null);
  const hold = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef({ slots, width, height, editable, onMoveSlot, onSelectSlot, onSwapSlots });
  latest.current = { slots, width, height, editable, onMoveSlot, onSelectSlot, onSwapSlots };
  const pointer = useRef<{ id: string; x: number; y: number; lastX: number; lastY: number; originX: number; originY: number; moved: boolean } | null>(null);

  const beginDrag = (slotId: string, pageX: number, pageY: number) => {
    const slot = latest.current.slots.find(item => item.id === slotId);
    if (!slot) return;
    pointer.current = { id: slotId, x: pageX, y: pageY, lastX: pageX, lastY: pageY, originX: slot.x, originY: slot.y, moved: false };
  };
  const moveDrag = (pageX: number, pageY: number) => {
    const current = pointer.current;
    const state = latest.current;
    if (!current || !state.editable) return;
    if (Math.hypot(pageX - current.x, pageY - current.y) < 8) return;
    current.moved = true;
    current.lastX = pageX;
    current.lastY = pageY;
    setLifted(current.id);
  };
  const endDrag = () => {
    const current = pointer.current;
    const state = latest.current;
    pointer.current = null;
    setLifted(null);
    if (!current || !current.moved || !state.editable || !state.onMoveSlot) return;
    const slot = state.slots.find(item => item.id === current.id);
    if (!slot) return;
    const nextX = current.originX + ((current.lastX - current.x) / Math.max(1, state.width)) * 100;
    const nextY = current.originY + ((current.lastY - current.y) / Math.max(1, state.height)) * 100;
    const placed = placeShirt(slot.id, nextX, nextY, state.slots.filter(other => other.id !== slot.id));
    state.onMoveSlot(slot.id, placed.x, placed.y);
  };

  const responders = useMemo(() => {
    const map: Record<string, ReturnType<typeof PanResponder.create>> = {};
    for (const slot of slots) {
      map[slot.id] = PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onPanResponderGrant: () => {
          const current = latest.current.slots.find(item => item.id === slot.id) ?? slot;
          drag.current = { id: slot.id, x: current.x, y: current.y, moved: false, lifted: false };
          hold.current = setTimeout(() => {
            if (drag.current) drag.current.lifted = true;
            setLifted(slot.id);
          }, 280);
        },
        onPanResponderMove: (_, gesture) => {
          const state = latest.current;
          if (!state.editable || !drag.current) return;
          if (!drag.current.lifted && Math.hypot(gesture.dx, gesture.dy) < 8) return;
          if (hold.current) clearTimeout(hold.current);
          drag.current.lifted = true;
          drag.current.moved = true;
          setLifted(slot.id);
          const origin = state.slots.find(item => item.id === slot.id) ?? slot;
          drag.current.x = origin.x + (gesture.dx / Math.max(1, state.width)) * 100;
          drag.current.y = origin.y + (gesture.dy / Math.max(1, state.height)) * 100;
        },
        onPanResponderRelease: () => {
          if (hold.current) clearTimeout(hold.current);
          const current = drag.current;
          const state = latest.current;
          setLifted(null);
          drag.current = null;
          if (!current) return;
          if (!current.moved) {
            if (!pointer.current?.moved) state.onSelectSlot(slot.id);
            return;
          }
          if (!state.editable || !state.onMoveSlot) return;
          const target = state.slots.find(other => other.id !== slot.id && Math.hypot(other.x - current.x, other.y - current.y) < 10);
          if (target && state.onSwapSlots) {
            state.onSwapSlots(slot.id, target.id);
            return;
          }
          const placed = placeShirt(slot.id, current.x, current.y, state.slots.filter(other => other.id !== slot.id));
          state.onMoveSlot(slot.id, placed.x, placed.y);
        },
      });
    }
    return map;
  }, [slots]);

  return (
    <View style={[styles.pitch, { height }]} accessibilityLabel="Formation pitch" onLayout={event => setWidth(event.nativeEvent.layout.width)}>
      <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none" style={styles.lines}>
        <Polygon points="8,2 92,2 100,98 0,98" fill="#1E7A45" />
        {[0, 1, 2, 3, 4, 5, 6, 7].map(index => (
          <Rect key={index} x="0" y={index * 12.5} width="100" height="12.5" fill={index % 2 === 0 ? '#2A9A55' : '#1B7A42'} />
        ))}
        <Polygon points="8,2 92,2 100,98 0,98" fill="none" stroke="#F4FFF8" strokeWidth="0.6" />
        <Path d="M4 50 H96" stroke="#F4FFF8" strokeWidth="0.5" />
        <Path d="M50 42 A8 8 0 1 1 49.9 42" stroke="#F4FFF8" strokeWidth="0.5" fill="none" />
        <Rect x="32" y="2" width="36" height="12" fill="none" stroke="#F4FFF8" strokeWidth="0.5" />
        <Rect x="32" y="86" width="36" height="12" fill="none" stroke="#F4FFF8" strokeWidth="0.5" />
      </Svg>
      {slots.map(slot => {
        const playerId = assignments[slot.id];
        const shirt = playerId && shirtOf ? shirtOf(playerId) : '';
        const badge = playerId && badgeOf ? badgeOf(playerId) : null;
        const fill = !playerId ? 'transparent' : slot.role === 'GK' ? kit.goalkeeper : kit.primary;
        const ink = slot.role === 'GK' ? kit.primary : kit.secondary;
        const left = (slot.x / 100) * width - 28;
        const top = (slot.y / 100) * height - 28;
        return (
          <View
            key={slot.id}
            {...(responders[slot.id]?.panHandlers ?? {})}
            onPointerDown={event => beginDrag(slot.id, event.nativeEvent.pageX, event.nativeEvent.pageY)}
            onPointerMove={event => moveDrag(event.nativeEvent.pageX, event.nativeEvent.pageY)}
            onPointerUp={() => endDrag()}
            accessibilityRole="button"
            accessibilityLabel={playerId ? `${slot.label}, ${nameOf(playerId)}` : `${slot.label}, empty`}
            style={[styles.shirt, { left, top, transform: [{ scale: lifted === slot.id ? 1.08 : 1 }], zIndex: lifted === slot.id ? 4 : 1, shadowOpacity: lifted === slot.id ? 0.45 : 0 }]}
          >
            <Svg width="56" height="52" viewBox="0 0 64 52">
              <Path d={SHIRT} fill={fill} stroke={playerId ? ink : 'rgba(255,255,255,0.7)'} strokeWidth={selectedSlot === slot.id ? 3 : 1.5} {...(playerId ? {} : { strokeDasharray: '3 2' })} />
              {playerId ? <SvgText x="32" y="32" fill="#FFFFFF" fontSize="14" fontWeight="700" textAnchor="middle">{shirt}</SvgText> : <SvgText x="32" y="32" fill="#FFFFFF" fontSize="16" textAnchor="middle">+</SvgText>}
            </Svg>
            {badge ? <View style={[styles.badge, badge === 'C' ? styles.badgeC : styles.badgeWarn]}><Text style={styles.badgeText}>{badge}</Text></View> : null}
            <Text style={styles.name} numberOfLines={1}>{playerId ? shortName(nameOf(playerId)) : slot.label}</Text>
            <Text style={styles.detail} numberOfLines={1}>{playerId ? (detailOf ? detailOf(playerId, slot) : slot.label) : '+'}</Text>
          </View>
        );
      })}
    </View>
  );
};

const styles = {
  pitch: { width: '100%' as const, borderRadius: 16, overflow: 'hidden' as const, backgroundColor: '#146338' },
  lines: { position: 'absolute' as const, left: 0, top: 0 },
  shirt: { position: 'absolute' as const, width: 56, alignItems: 'center' as const, shadowColor: '#000', shadowRadius: 6, shadowOffset: { width: 0, height: 3 } },
  name: { marginTop: -2, backgroundColor: '#FFFFFF', color: '#0A1630', fontSize: 10, fontWeight: '800' as const, paddingHorizontal: 4, borderRadius: 3, maxWidth: 56 },
  detail: { color: '#F4FFF8', fontSize: 9, fontWeight: '700' as const },
  badge: { position: 'absolute' as const, top: 0, right: 2, minWidth: 14, height: 14, borderRadius: 7, alignItems: 'center' as const, justifyContent: 'center' as const },
  badgeC: { backgroundColor: ci.color.accent },
  badgeWarn: { backgroundColor: ci.color.danger },
  badgeText: { color: '#0A1630', fontSize: 9, fontWeight: '800' as const },
};
