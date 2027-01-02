import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { ci } from '../../shared/ci';
import { pressStyle } from '../../shared/press';

export const PitchShell: React.FC<{
  title: string;
  summary: string;
  editing: boolean;
  collapsed: boolean;
  canEdit: boolean;
  onToggleEdit: () => void;
  onToggleCollapse: () => void;
  children: React.ReactNode;
}> = ({ title, summary, editing, collapsed, canEdit, onToggleEdit, onToggleCollapse, children }) => (
  <View style={styles.wrap}>
    <View style={styles.header}>
      <Text style={styles.title}>{title}</Text>
      <View style={styles.actions}>
        {canEdit ? (
          <Pressable style={state => pressStyle(editing ? styles.done : styles.button, state)} onPress={onToggleEdit} accessibilityRole="button" accessibilityLabel={editing ? 'Done moving players' : 'Move players'}>
            <Text style={editing ? styles.doneLabel : styles.buttonLabel}>{editing ? 'Done' : 'Move'}</Text>
          </Pressable>
        ) : null}
        <Pressable style={state => pressStyle(styles.button, state)} onPress={onToggleCollapse} accessibilityRole="button" accessibilityLabel={collapsed ? 'Expand pitch' : 'Minimise pitch'}>
          <Text style={styles.buttonLabel}>{collapsed ? 'Expand' : 'Minimise'}</Text>
        </Pressable>
      </View>
    </View>
    {collapsed ? (
      <Pressable style={state => pressStyle(styles.summary, state)} onPress={onToggleCollapse} accessibilityRole="button" accessibilityLabel="Expand pitch">
        <Text style={styles.summaryText}>{summary}</Text>
      </Pressable>
    ) : children}
  </View>
);

const styles = {
  wrap: { gap: 8 },
  header: { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const, gap: 8 },
  title: { color: ci.color.text, fontSize: 16, fontWeight: '800' as const, flex: 1 },
  actions: { flexDirection: 'row' as const, gap: 8 },
  button: { minHeight: 44, paddingHorizontal: 12, borderRadius: ci.radius.control, backgroundColor: ci.color.raised, justifyContent: 'center' as const },
  buttonLabel: { color: ci.color.text, fontSize: 14, fontWeight: '800' as const },
  done: { minHeight: 44, paddingHorizontal: 12, borderRadius: ci.radius.control, backgroundColor: ci.color.accent, justifyContent: 'center' as const },
  doneLabel: { color: ci.color.onAccent, fontSize: 14, fontWeight: '800' as const },
  summary: { minHeight: 44, borderRadius: ci.radius.control, backgroundColor: ci.color.raised, justifyContent: 'center' as const, paddingHorizontal: 12 },
  summaryText: { color: ci.color.text, fontSize: 14, fontWeight: '700' as const },
};
