import { Platform } from 'react-native';
import { supabase } from '../../../core/supabaseClient';
import { mintRowId } from '../../../core/sync';

export interface PlayerPhotoRow {
  playerId: string;
  path: string;
  status: 'pending' | 'approved';
}

export interface OfficialCardRow {
  playerId: string;
  side: 'front' | 'back';
  path: string;
  mimeType: string;
}

export interface PickedFile {
  blob: Blob;
  mime: string;
  name: string;
  uri?: string;
}

export async function signedMediaUrl(bucket: 'player-photos' | 'official-cards', path: string): Promise<string | null> {
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, 60 * 30);
  if (error || !data?.signedUrl) return null;
  return data.signedUrl;
}

export async function readPlayerPhoto(playerId: string): Promise<PlayerPhotoRow | null> {
  const { data, error } = await supabase
    .from('player_photos')
    .select('player_id, storage_path, status')
    .eq('player_id', playerId)
    .maybeSingle();
  if (error || !data) return null;
  const status = data.status === 'approved' ? 'approved' : 'pending';
  return { playerId, path: String(data.storage_path), status };
}

export async function readOfficialCards(playerId: string): Promise<OfficialCardRow[]> {
  const { data, error } = await supabase
    .from('player_official_cards')
    .select('player_id, side, storage_path, mime_type')
    .eq('player_id', playerId);
  if (error || !Array.isArray(data)) return [];
  return data.flatMap(row => {
    if (row.side !== 'front' && row.side !== 'back') return [];
    return [{ playerId, side: row.side, path: String(row.storage_path), mimeType: String(row.mime_type) }];
  });
}

/** Centre-crop to the card portrait and compress before upload. */
export async function prepareCardPhoto(file: PickedFile): Promise<Blob> {
  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    const bitmap = await createImageBitmap(file.blob);
    const targetW = 600;
    const targetH = 720;
    const scale = Math.max(targetW / bitmap.width, targetH / bitmap.height);
    const drawW = bitmap.width * scale;
    const drawH = bitmap.height * scale;
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file.blob;
    ctx.drawImage(bitmap, (targetW - drawW) / 2, (targetH - drawH) / 2, drawW, drawH);
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.78));
    return blob ?? file.blob;
  }
  if (!file.uri) return file.blob;
  const ImageManipulator = await import('expo-image-manipulator');
  const probe = await ImageManipulator.manipulateAsync(file.uri, [], { compress: 1, format: ImageManipulator.SaveFormat.JPEG });
  const targetW = 600;
  const targetH = 720;
  const scale = Math.max(targetW / probe.width, targetH / probe.height);
  const cropW = Math.round(targetW / scale);
  const cropH = Math.round(targetH / scale);
  const originX = Math.max(0, Math.round((probe.width - cropW) / 2));
  const originY = Math.max(0, Math.round((probe.height - cropH) / 2));
  const cropped = await ImageManipulator.manipulateAsync(
    file.uri,
    [
      { crop: { originX, originY, width: Math.min(cropW, probe.width), height: Math.min(cropH, probe.height) } },
      { resize: { width: targetW, height: targetH } },
    ],
    { compress: 0.78, format: ImageManipulator.SaveFormat.JPEG },
  );
  const response = await fetch(cropped.uri);
  return response.blob();
}

export async function uploadPlayerPhoto(teamId: string, playerId: string, file: PickedFile): Promise<{ error: string | null; status: string | null }> {
  const prepared = await prepareCardPhoto(file);
  const path = `${teamId}/${playerId}/${mintRowId()}.jpg`;
  const uploaded = await supabase.storage.from('player-photos').upload(path, prepared, { contentType: 'image/jpeg', upsert: false });
  if (uploaded.error) return { error: uploaded.error.message, status: null };
  const saved = await supabase.rpc('save_player_photo', { p_player: playerId, p_path: path });
  if (saved.error) return { error: saved.error.message, status: null };
  return { error: null, status: typeof saved.data === 'string' ? saved.data : null };
}

export async function uploadOfficialCard(teamId: string, playerId: string, side: 'front' | 'back', file: PickedFile): Promise<string | null> {
  const mime = file.mime || 'image/jpeg';
  const ext = mime === 'application/pdf' ? 'pdf' : mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
  const path = `${teamId}/${playerId}/${side}-${mintRowId()}.${ext}`;
  const uploaded = await supabase.storage.from('official-cards').upload(path, file.blob, { contentType: mime, upsert: false });
  if (uploaded.error) return uploaded.error.message;
  const saved = await supabase.rpc('save_official_card', { p_player: playerId, p_side: side, p_path: path, p_mime: mime });
  return saved.error?.message ?? null;
}

/**
 * System photo or file picker. On the phone this is the document picker, which does not
 * need camera or photo-library permission. The web build keeps a file input so the same
 * crop path can run in the browser.
 */
export async function pickLocalFile(accept: string): Promise<PickedFile | null> {
  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    const file = await new Promise<File | null>(resolve => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = accept;
      input.onchange = () => resolve(input.files?.[0] ?? null);
      input.click();
    });
    if (!file) return null;
    return { blob: file, mime: file.type || 'image/jpeg', name: file.name };
  }
  const DocumentPicker = await import('expo-document-picker');
  const types = accept.split(',').map(item => item.trim()).filter(Boolean);
  const result = await DocumentPicker.getDocumentAsync({
    type: types.length === 1 ? types[0]! : types,
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (result.canceled || !result.assets?.[0]) return null;
  const asset = result.assets[0];
  const response = await fetch(asset.uri);
  const blob = await response.blob();
  return { blob, mime: asset.mimeType || blob.type || 'image/jpeg', name: asset.name, uri: asset.uri };
}
