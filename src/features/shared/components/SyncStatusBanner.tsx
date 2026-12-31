import React, { useEffect, useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { useSyncQueue } from '../../../core/sync';
import { ci } from '../ci';
import { onThisDevice } from '../deviceCopy';

const plural = (count: number, word: string): string => `${count} ${word}${count === 1 ? '' : 's'}`;

const useOnline = (): boolean => {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const sync = () => setOnline(window.navigator.onLine);
    sync();
    window.addEventListener('online', sync);
    window.addEventListener('offline', sync);
    return () => {
      window.removeEventListener('online', sync);
      window.removeEventListener('offline', sync);
    };
  }, []);
  return online;
};

/**
 * Offline-readiness has to be visible. A queue that silently stops draining looks identical to a
 * queue that has finished until the club asks why the match is missing, so anything the coach
 * would need to act on is shown here rather than logged.
 */
export const SyncStatusBanner: React.FC = () => {
  const { attached, flushing, pending, blocked, warning, lastFlushError, queue } = useSyncQueue();
  const online = useOnline();

  if (attached && !warning && !lastFlushError && blocked === 0 && pending === 0) return null;

  const waiting = pending > 0 && (!online || Boolean(lastFlushError));
  const headline = !attached
    ? 'Not signed in - changes are not queued for sync'
    : blocked > 0
      ? `${plural(blocked, 'change')} could not be sent`
      : warning
        ? 'Changes are held in memory only'
        : pending > 0
          ? `${plural(pending, 'change')} saved ${onThisDevice}`
          : 'Sync finished';

  const detail = warning
    ?? (waiting
      ? 'Saved. It will send when the signal returns.'
      : lastFlushError
        ?? (flushing && online ? 'Sending...' : `Still only ${onThisDevice}.`));

  return (
    <View style={styles.wrap} accessibilityLiveRegion="polite">
      <Text style={styles.headline} maxFontSizeMultiplier={ci.fontCap}>{headline}</Text>
      <Text style={styles.detail} maxFontSizeMultiplier={ci.fontCap} numberOfLines={3}>
        {detail}
      </Text>
      {blocked > 0 ? (
        <Pressable style={styles.retry} onPress={() => queue.retryBlocked()} accessibilityRole="button" accessibilityLabel="Retry sending">
          <Text style={styles.retryLabel} maxFontSizeMultiplier={ci.fontCap}>Retry now</Text>
        </Pressable>
      ) : null}
    </View>
  );
};

const styles = {
  wrap: {
    padding: 12,
    borderRadius: ci.radius.card,
    backgroundColor: ci.color.surface,
    borderWidth: 1,
    borderColor: ci.color.border,
    marginHorizontal: 12,
    marginBottom: 8,
  },
  headline: { color: ci.color.accent, fontSize: 14, fontWeight: '700' },
  detail: { color: ci.color.muted, fontSize: 12, marginTop: 4 },
  retry: { marginTop: 8, paddingVertical: 6, paddingHorizontal: 12, borderRadius: ci.radius.chip, backgroundColor: ci.color.primary, alignSelf: 'flex-start', minHeight: 44, minWidth: 44, justifyContent: 'center' },
  retryLabel: { color: ci.color.onPrimary, fontSize: 12, fontWeight: '800' },
} as const;
