// Must precede supabase-js: auth-js draws its random values from crypto and silently
// falls back to Math.random() when crypto is absent.
import 'react-native-get-random-values';
import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';

export const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
export const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

/** False when this build has no club database. Demo mode still runs on the bundled sample. */
export const supabaseConfigured = Boolean(url && anonKey && !url.includes('YOUR_SUPABASE'));

// A missing database must not stop the app opening. Sign-in says so, and Try the demo
// uses the sample squad. A configured build still talks to the real project.
const clientUrl = supabaseConfigured ? url! : 'https://unavailable.supabase.co';
const clientKey = supabaseConfigured ? anonKey! : 'unconfigured';

// Untyped until the migration is applied and types are generated:
//   supabase gen types typescript --linked > src/types/database.types.ts
// then restore createClient<Database>. A hand-written stand-in would autocomplete wrong.
export const supabase = createClient(clientUrl, clientKey, {
  auth: {
    storage: AsyncStorage,
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
    // Implicit, not PKCE: reset and confirmation links are opened from a mailbox, often on a
    // different device, and a PKCE code only redeems where its verifier was stored. AuthContext
    // still redeems ?code links, so ones already sent keep working on the device that asked.
    flowType: 'implicit',
  },
});
