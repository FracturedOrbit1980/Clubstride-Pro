import React, { useMemo, useRef, useState } from 'react';
import { PanResponder, Pressable, Text, View } from 'react-native';
import Svg, { Path, Polygon, Rect } from 'react-native-svg';
import { KitShirt } from './KitShirt';
import { ci } from '../../shared/ci';
import type { FormationSlot } from './formation';
import { DEFAULT_KIT, type KitColors } from './kit';
import { placeShirt } from './pitchMath';

const shortName = (name: string): string => {
  const parts = name.trim().split(/\s+/);
  const surname = parts[parts.length - 1] ?? name;
  return surname.length > 9 ? `${surname.slice(0, 8)}…` : surname;
};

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
  editMode?: boolean;
  height: number;
}> = ({ slots, assignments, selectedSlot, nameOf, shirtOf, detailOf, badgeOf, onSelectSlot, onMoveSlot, onSwapSlots, kit = DEFAULT_KIT, editable = false, editMode = false, height }) => {
  const [width, setWidth] = useState(342);
  const [lifted, setLifted] = useState<string | null>(null);
  const [ghost, setGhost] = useState<{ id: string; x: number; y: number } | null>(null);
  const drag = useRef<{ id: string; x: number; y: number; moved: boolean } | null>(null);
  const latest = useRef({ slots, width, height, editable: editable && editMode, selectedSlot, onMoveSlot, onSelectSlot, onSwapSlots });
  latest.current = { slots, width, height, editable: editable && editMode, selectedSlot, onMoveSlot, onSelectSlot, onSwapSlots };
  const pointer = useRef<{ id: string; x: number; y: number; lastX: number; lastY: number; originX: number; originY: number; moved: boolean } | null>(null);
  const pitchBox = useRef({ x: 0, y: 0, width: 342, height });

  const finishMove = (slotId: string, x: number, y: number) => {
    const state = latest.current;
    if (!state.editable || !state.onMoveSlot) return;
    const target = state.slots.find(other => other.id !== slotId && Math.hypot(other.x - x, other.y - y) < 10);
    if (target && state.onSwapSlots) {
      state.onSwapSlots(slotId, target.id);
      return;
    }
    const placed = placeShirt(slotId, x, y, state.slots.filter(other => other.id !== slotId));
    state.onMoveSlot(slotId, placed.x, placed.y);
  };

  const beginDrag = (slotId: string, pageX: number, pageY: number) => {
    const slot = latest.current.slots.find(item => item.id === slotId);
    if (!slot || !latest.current.editable) return;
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
    const nextX = current.originX + ((pageX - current.x) / Math.max(1, state.width)) * 100;
    const nextY = current.originY + ((pageY - current.y) / Math.max(1, state.height)) * 100;
    setGhost({ id: current.id, x: nextX, y: nextY });
  };
  const endDrag = () => {
    const current = pointer.current;
    const state = latest.current;
    pointer.current = null;
    setLifted(null);
    setGhost(null);
    if (!current) return;
    if (!current.moved) {
      state.onSelectSlot(current.id);
      return;
    }
    if (!state.editable) return;
    const nextX = current.originX + ((current.lastX - current.x) / Math.max(1, state.width)) * 100;
    const nextY = current.originY + ((current.lastY - current.y) / Math.max(1, state.height)) * 100;
    finishMove(current.id, nextX, nextY);
  };

  const responders = useMemo(() => {
    const map: Record<string, ReturnType<typeof PanResponder.create>> = {};
    for (const slot of slots) {
      map[slot.id] = PanResponder.create({
        onStartShouldSetPanResponder: () => latest.current.editable,
        onMoveShouldSetPanResponder: () => latest.current.editable,
        onPanResponderTerminationRequest: () => !latest.current.editable,
        onPanResponderGrant: () => {
          const current = latest.current.slots.find(item => item.id === slot.id) ?? slot;
          drag.current = { id: slot.id, x: current.x, y: current.y, moved: false };
        },
        onPanResponderMove: (_, gesture) => {
          const state = latest.current;
          if (!state.editable || !drag.current) return;
          if (Math.hypot(gesture.dx, gesture.dy) < 8) return;
          drag.current.moved = true;
          setLifted(slot.id);
          const origin = state.slots.find(item => item.id === slot.id) ?? slot;
          const nextX = origin.x + (gesture.dx / Math.max(1, state.width)) * 100;
          const nextY = origin.y + (gesture.dy / Math.max(1, state.height)) * 100;
          drag.current.x = nextX;
          drag.current.y = nextY;
          setGhost({ id: slot.id, x: nextX, y: nextY });
        },
        onPanResponderRelease: () => {
          const current = drag.current;
          const state = latest.current;
          setLifted(null);
          setGhost(null);
          drag.current = null;
          if (!current) return;
          if (!current.moved) {
            if (!pointer.current?.moved) state.onSelectSlot(slot.id);
            return;
          }
          finishMove(slot.id, current.x, current.y);
        },
      });
    }
    return map;
  }, [slots]);

  const shown = (slot: FormationSlot): FormationSlot => (ghost?.id === slot.id ? { ...slot, x: ghost.x, y: ghost.y } : slot);

  return (
    <View
      style={[styles.pitch, { height }, editMode ? styles.pitchEdit : null, editMode ? ({ touchAction: 'none', userSelect: 'none' } as object) : null]}
      accessibilityLabel="Formation pitch"
      onLayout={event => {
        setWidth(event.nativeEvent.layout.width);
        pitchBox.current = { ...pitchBox.current, width: event.nativeEvent.layout.width, height };
      }}
      onPointerDown={event => {
        if (!editMode) return;
        const target = event.target as unknown as { closest?: (selector: string) => Element | null };
        if (target.closest?.('[data-shirt="1"]')) return;
        const selected = latest.current.selectedSlot;
        if (!selected || !latest.current.onMoveSlot) return;
        const box = (event.currentTarget as unknown as { getBoundingClientRect?: () => DOMRect }).getBoundingClientRect?.();
        if (!box) return;
        const x = ((event.nativeEvent.pageX - box.left) / Math.max(1, box.width)) * 100;
        const y = ((event.nativeEvent.pageY - box.top) / Math.max(1, box.height)) * 100;
        finishMove(selected, x, y);
      }}
    >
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
        const placed = shown(slot);
        const playerId = assignments[slot.id];
        const shirt = playerId && shirtOf ? shirtOf(playerId) : '';
        const badge = playerId && badgeOf ? badgeOf(playerId) : null;
        const fill = slot.role === 'GK' ? kit.goalkeeper : kit.primary;
        const ink = slot.role === 'GK' ? kit.primary : kit.secondary;
        const numberInk = slot.role === 'GK' || kit.primary === '#FFFFFF' ? '#0A1630' : '#FFFFFF';
        const left = (placed.x / 100) * width - 28;
        const top = (placed.y / 100) * height - 28;
        return (
          <View
            key={slot.id}
            {...(editMode ? responders[slot.id]?.panHandlers ?? {} : {})}
            {...({ dataSet: { shirt: '1' } } as object)}
            onPointerDown={event => {
              if (!editMode) return;
              event.stopPropagation?.();
              const target = event.currentTarget as unknown as { setPointerCapture?: (id: number) => void };
              if (event.nativeEvent.pointerId != null) target.setPointerCapture?.(event.nativeEvent.pointerId);
              beginDrag(slot.id, event.nativeEvent.pageX, event.nativeEvent.pageY);
            }}
            onPointerMove={event => moveDrag(event.nativeEvent.pageX, event.nativeEvent.pageY)}
            onPointerUp={() => endDrag()}
            onPointerCancel={() => endDrag()}
            accessibilityRole="button"
            accessibilityLabel={playerId ? `${slot.label}, ${nameOf(playerId)}` : `${slot.label}, empty`}
            style={[styles.shirt, { left, top, transform: [{ scale: lifted === slot.id ? 1.08 : 1 }], zIndex: lifted === slot.id ? 4 : 1, shadowOpacity: lifted === slot.id ? 0.45 : 0 }, editMode ? ({ touchAction: 'none' } as object) : null]}
          >
            {editMode ? (
              <>
                <KitShirt primary={fill} secondary={ink} number={shirt} numberColor={numberInk} empty={!playerId} size={selectedSlot === slot.id ? 52 : 48} />
                {badge ? <View style={[styles.badge, badge === 'C' ? styles.badgeC : styles.badgeWarn]}><Text style={styles.badgeText}>{badge}</Text></View> : null}
                <Text style={styles.name} numberOfLines={1}>{playerId ? shortName(nameOf(playerId)) : slot.label}</Text>
                <Text style={styles.detail} numberOfLines={1}>{playerId ? (detailOf ? detailOf(playerId, slot) : slot.label) : '+'}</Text>
              </>
            ) : (
              <Pressable onPress={() => onSelectSlot(slot.id)} accessibilityRole="button" accessibilityLabel={playerId ? `${slot.label}, ${nameOf(playerId)}` : `${slot.label}, empty`}>
                <KitShirt primary={fill} secondary={ink} number={shirt} numberColor={numberInk} empty={!playerId} size={selectedSlot === slot.id ? 52 : 48} />
                {badge ? <View style={[styles.badge, badge === 'C' ? styles.badgeC : styles.badgeWarn]}><Text style={styles.badgeText}>{badge}</Text></View> : null}
                <Text style={styles.name} numberOfLines={1}>{playerId ? shortName(nameOf(playerId)) : slot.label}</Text>
                <Text style={styles.detail} numberOfLines={1}>{playerId ? (detailOf ? detailOf(playerId, slot) : slot.label) : '+'}</Text>
              </Pressable>
            )}
          </View>
        );
      })}
    </View>
  );
};

const styles = {
  pitch: { width: '100%' as const, borderRadius: 16, overflow: 'hidden' as const, backgroundColor: '#146338', borderWidth: 2, borderColor: 'transparent' },
  pitchEdit: { borderColor: '#C8F230' },
  lines: { position: 'absolute' as const, left: 0, top: 0 },
  shirt: { position: 'absolute' as const, width: 56, alignItems: 'center' as const, shadowColor: '#000', shadowRadius: 6, shadowOffset: { width: 0, height: 3 } },
  name: { marginTop: -2, backgroundColor: '#FFFFFF', color: '#0A1630', fontSize: 10, fontWeight: '800' as const, paddingHorizontal: 4, borderRadius: 3, maxWidth: 56 },
  detail: { color: '#F4FFF8', fontSize: 9, fontWeight: '700' as const },
  badge: { position: 'absolute' as const, top: 0, right: 2, minWidth: 14, height: 14, borderRadius: 7, alignItems: 'center' as const, justifyContent: 'center' as const },
  badgeC: { backgroundColor: ci.color.accent },
  badgeWarn: { backgroundColor: ci.color.danger },
  badgeText: { color: '#0A1630', fontSize: 9, fontWeight: '800' as const },
};
