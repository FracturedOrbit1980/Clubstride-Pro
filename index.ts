import { registerRootComponent } from 'expo';
import { loadSkiaWeb } from './src/core/loadSkiaWeb';

// Entry point named by package.json "main". supabaseClient.ts throws while App is
// evaluated if EXPO_PUBLIC_SUPABASE_URL is missing, so a misconfigured build stops here
// with a readable error instead of bundling an app whose every request fails later.
async function boot(): Promise<void> {
  await loadSkiaWeb();
  const { default: App } = await import('./App');
  registerRootComponent(App);
}

void boot();
