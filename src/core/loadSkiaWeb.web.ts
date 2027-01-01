import { LoadSkiaWeb } from '@shopify/react-native-skia/lib/module/web';

/** Web has to fetch CanvasKit before the first card or chart can draw. */
export async function loadSkiaWeb(): Promise<void> {
  // Expo export copies canvaskit.wasm to the site root. The default loader looks beside
  // the JS bundle, which 404s on a static host and leaves the page blank.
  await LoadSkiaWeb({ locateFile: (file: string) => `/${file}` });
}
