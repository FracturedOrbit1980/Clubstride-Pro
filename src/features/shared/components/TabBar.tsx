import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { ci } from '../ci';
import { pressStyle } from '../press';

export type ProTab = 'squad' | 'register' | 'training' | 'match' | 'club' | 'family' | 'card' | 'settings';

export interface TabOption {
  key: ProTab;
  label: string;
}

export const COACH_TABS: readonly TabOption[] = [
  { key: 'squad', label: 'Squad' },
  { key: 'register', label: 'Register' },
  { key: 'training', label: 'Training' },
  { key: 'match', label: 'Match' },
  { key: 'club', label: 'Club' },
  { key: 'settings', label: 'Settings' },
];

export const MANAGER_TABS: readonly TabOption[] = [
  { key: 'squad', label: 'Squad' },
  { key: 'register', label: 'Register' },
  { key: 'training', label: 'Training' },
  { key: 'match', label: 'Match' },
  { key: 'club', label: 'Club' },
  { key: 'settings', label: 'Settings' },
];

export const PARENT_TABS: readonly TabOption[] = [
  { key: 'family', label: 'Family' },
  { key: 'settings', label: 'Settings' },
];

export const PLAYER_TABS: readonly TabOption[] = [
  { key: 'card', label: 'Card' },
  { key: 'settings', label: 'Settings' },
];

export const TabBar: React.FC<{
  active: ProTab;
  tabs?: readonly TabOption[];
  onChange: (tab: ProTab) => void;
  rail?: boolean;
}> = ({ active, tabs = COACH_TABS, onChange, rail = false }) => {
  const items = tabs.map(tab => {
    const selected = tab.key === active;
    return (
      <Pressable
        key={tab.key}
        onPress={() => onChange(tab.key)}
        style={state => pressStyle([styles.tab, rail && styles.railTab, selected && styles.tabOn], state, { on: selected })}
        accessibilityRole="tab"
        aria-selected={selected}
        accessibilityLabel={tab.label}
      >
        <Text style={[styles.label, selected && styles.labelOn]} maxFontSizeMultiplier={1.3}>
          {tab.label}
        </Text>
      </Pressable>
    );
  });

  if (rail) return <View style={[styles.bar, styles.rail]}>{items}</View>;

  return <View style={[styles.bar, styles.dock]}>{items}</View>;
};

const styles = {
  scroller: {
    flexGrow: 0,
    backgroundColor: ci.color.background,
    borderTopWidth: 1,
    borderTopColor: ci.color.border,
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 12,
    backgroundColor: ci.color.background,
  },
  dock: {
    flexWrap: 'wrap',
    borderTopWidth: 1,
    borderTopColor: ci.color.border,
    paddingHorizontal: 8,
    gap: 4,
  },
  rail: {
    width: 168,
    flexDirection: 'column',
    alignItems: 'stretch',
    justifyContent: 'flex-start',
    borderRightWidth: 1,
    borderRightColor: ci.color.border,
    paddingTop: 16,
    paddingHorizontal: 10,
    gap: 8,
  },
  tab: {
    flexGrow: 1,
    flexBasis: 52,
    minWidth: 52,
    minHeight: 48,
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderRadius: ci.radius.control,
    borderWidth: 1,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  railTab: { flexGrow: 0, flexBasis: 'auto', width: '100%', alignItems: 'flex-start', paddingHorizontal: 12 },
  tabOn: { backgroundColor: ci.color.accent, borderColor: ci.color.accent },
  label: { color: ci.color.muted, fontSize: 12, fontWeight: '800', letterSpacing: 0.3 },
  labelOn: { color: ci.color.onAccent },
} as const;
