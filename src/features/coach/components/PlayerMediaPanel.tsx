import React, { useCallback, useEffect, useState } from 'react';
import { Image, Linking, Pressable, Text, View } from 'react-native';
import { supabase } from '../../../core/supabaseClient';
import { ci } from '../../shared/ci';
import { pressStyle } from '../../shared/press';
import {
  pickLocalFile,
  readOfficialCards,
  readPlayerPhoto,
  signedMediaUrl,
  uploadOfficialCard,
  uploadPlayerPhoto,
  type OfficialCardRow,
  type PlayerPhotoRow,
} from '../player/playerMedia';

export const PlayerMediaPanel: React.FC<{
  teamId: string;
  playerId: string;
  playerName: string;
  canUploadPhoto: boolean;
  canApprovePhoto: boolean;
  canRemovePhoto: boolean;
  canEditOfficialCard: boolean;
  canViewOfficialCard: boolean;
  onChanged?: () => void;
}> = ({
  teamId, playerId, playerName, canUploadPhoto, canApprovePhoto, canRemovePhoto, canEditOfficialCard, canViewOfficialCard, onChanged,
}) => {
  const [photo, setPhoto] = useState<PlayerPhotoRow | null>(null);
  const [cards, setCards] = useState<OfficialCardRow[]>([]);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [cardUrls, setCardUrls] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState<(() => Promise<void>) | null>(null);

  const reload = useCallback(async () => {
    const nextPhoto = await readPlayerPhoto(playerId);
    setPhoto(nextPhoto);
    setPhotoUrl(nextPhoto ? await signedMediaUrl('player-photos', nextPhoto.path) : null);
    const nextCards = canViewOfficialCard ? await readOfficialCards(playerId) : [];
    setCards(nextCards);
    const urls: Record<string, string> = {};
    for (const card of nextCards) {
      const url = await signedMediaUrl('official-cards', card.path);
      if (url) urls[card.side] = url;
    }
    setCardUrls(urls);
  }, [canViewOfficialCard, playerId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const run = async (work: () => Promise<string | null>, ok: string): Promise<void> => {
    setError(null);
    setMessage(null);
    setRetry(null);
    try {
      const failure = await work();
      if (failure) {
        setError(uploadFailure(failure));
        setRetry(() => () => run(work, ok));
      } else {
        setMessage(ok);
        await reload();
        onChanged?.();
      }
    } catch (caught) {
      const text = caught instanceof Error ? caught.message : String(caught);
      setError(uploadFailure(text));
      setRetry(() => () => run(work, ok));
    }
  };

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Player photo</Text>
      {photo?.status === 'pending' ? <Text style={styles.pending}>A photo is waiting for approval. The card still shows initials.</Text> : null}
      {photoUrl && (photo?.status === 'approved' || canApprovePhoto) ? <Image source={{ uri: photoUrl }} style={styles.preview} accessibilityLabel={`${playerName} ${photo?.status === 'pending' ? 'pending' : 'approved'} photo`} /> : null}
      {canUploadPhoto ? (
        <Pressable style={state => pressStyle(styles.button, state)} onPress={() => void run(async () => {
          const file = await pickLocalFile('image/jpeg,image/png,image/webp');
          if (!file) return null;
          const result = await uploadPlayerPhoto(teamId, playerId, file);
          return result.error;
        }, 'Photo saved.')} accessibilityRole="button" accessibilityLabel={`Upload a photo for ${playerName}`}>
          <Text style={styles.buttonLabel}>Choose photo</Text>
        </Pressable>
      ) : null}
      {canApprovePhoto && photo?.status === 'pending' ? (
        <Pressable style={state => pressStyle(styles.button, state)} onPress={() => void run(async () => {
          const { error: approveError } = await supabase.rpc('approve_player_photo', { p_player: playerId });
          return approveError?.message ?? null;
        }, 'Photo approved.')} accessibilityRole="button" accessibilityLabel={`Approve ${playerName}'s photo`}>
          <Text style={styles.buttonLabel}>Approve photo</Text>
        </Pressable>
      ) : null}
      {canRemovePhoto && photo ? (
        <Pressable style={state => pressStyle(styles.button, state)} onPress={() => void run(async () => {
          const { data, error: removeError } = await supabase.rpc('remove_player_photo', { p_player: playerId });
          if (removeError) return removeError.message;
          if (typeof data === 'string') await supabase.storage.from('player-photos').remove([data]);
          return null;
        }, 'Photo removed.')} accessibilityRole="button" accessibilityLabel={`Remove ${playerName}'s photo`}>
          <Text style={styles.buttonLabel}>Remove photo</Text>
        </Pressable>
      ) : null}

      {canViewOfficialCard ? (
        <>
          <Text style={styles.title}>Official player card</Text>
          <Text style={styles.meta}>Only a coach or manager of this team can add or replace the registration card. Players and linked parents can view it.</Text>
          {(['front', 'back'] as const).map(side => {
            const card = cards.find(item => item.side === side);
            return (
              <View key={side} style={styles.side}>
                <Text style={styles.meta}>{side === 'front' ? 'Front' : 'Back'}{card ? '' : ' · not uploaded'}</Text>
                {card && cardUrls[side] && card.mimeType.startsWith('image/') ? (
                  <Image source={{ uri: cardUrls[side] }} style={styles.preview} accessibilityLabel={`${playerName} official card ${side}`} />
                ) : null}
                {card && cardUrls[side] ? (
                  <Pressable style={state => pressStyle(styles.button, state)} onPress={() => void Linking.openURL(cardUrls[side]!)} accessibilityRole="button" accessibilityLabel={`Open official card ${side}`}>
                    <Text style={styles.buttonLabel}>Open {side}</Text>
                  </Pressable>
                ) : null}
                {canEditOfficialCard ? (
                  <Pressable style={state => pressStyle(styles.button, state)} onPress={() => void run(async () => {
                    const file = await pickLocalFile('image/jpeg,image/png,image/webp,application/pdf');
                    if (!file) return null;
                    return uploadOfficialCard(teamId, playerId, side, file);
                  }, `Official card ${side} saved.`)} accessibilityRole="button" accessibilityLabel={`Upload official card ${side}`}>
                    <Text style={styles.buttonLabel}>{card ? `Replace ${side}` : `Upload ${side}`}</Text>
                  </Pressable>
                ) : null}
                {canEditOfficialCard && card ? (
                  <Pressable style={state => pressStyle(styles.button, state)} onPress={() => void run(async () => {
                    const { data, error: removeError } = await supabase.rpc('remove_official_card', { p_player: playerId, p_side: side });
                    if (removeError) return removeError.message;
                    if (typeof data === 'string') await supabase.storage.from('official-cards').remove([data]);
                    return null;
                  }, `Official card ${side} removed.`)} accessibilityRole="button" accessibilityLabel={`Delete official card ${side}`}>
                    <Text style={styles.buttonLabel}>Delete {side}</Text>
                  </Pressable>
                ) : null}
              </View>
            );
          })}
        </>
      ) : null}
      {message ? <Text style={styles.ok}>{message}</Text> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {error && retry ? (
        <Pressable style={state => pressStyle(styles.button, state)} onPress={() => void retry()} accessibilityRole="button" accessibilityLabel="Retry the upload">
          <Text style={styles.buttonLabel}>Try again</Text>
        </Pressable>
      ) : null}
    </View>
  );
};

const uploadFailure = (message: string): string => {
  if (/network|fetch|offline|failed to fetch|timeout/i.test(message)) {
    return 'The upload did not finish. It was not saved. Check the connection and try again.';
  }
  return `The upload was not saved: ${message}`;
};

const styles = {
  card: { padding: 14, borderRadius: ci.radius.card, backgroundColor: ci.color.surface, gap: 10 },
  title: { color: ci.color.text, fontSize: 16, fontWeight: '800' as const },
  meta: { color: ci.color.muted, fontSize: 13, lineHeight: 19 },
  pending: { color: ci.color.warning, fontSize: 13, lineHeight: 19 },
  preview: { width: 160, height: 180, borderRadius: 12, backgroundColor: ci.color.raised },
  button: { minHeight: 48, borderRadius: ci.radius.control, backgroundColor: ci.color.raised, alignItems: 'center' as const, justifyContent: 'center' as const, paddingHorizontal: 12 },
  buttonLabel: { color: ci.color.primary, fontSize: 14, fontWeight: '800' as const },
  side: { gap: 8 },
  ok: { color: ci.color.go, fontSize: 13 },
  error: { color: ci.color.danger, fontSize: 13 },
};
