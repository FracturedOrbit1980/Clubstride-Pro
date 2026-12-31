import { Platform, Share } from 'react-native';

/**
 * Opens the system share sheet, which is where WhatsApp appears when it is installed.
 * A browser without a share sheet copies the same text instead.
 */
export async function shareText(message: string, title = 'Clubstride'): Promise<'shared' | 'copied'> {
  if (Platform.OS === 'web') {
    const nav = typeof navigator === 'undefined' ? undefined : navigator;
    if (nav && typeof nav.share === 'function') {
      await nav.share({ title, text: message });
      return 'shared';
    }
    if (nav?.clipboard?.writeText) {
      await nav.clipboard.writeText(message);
      return 'copied';
    }
    throw new Error('This browser cannot open the share sheet. Copy the code and send it yourself.');
  }
  await Share.share({ message, title });
  return 'shared';
}
