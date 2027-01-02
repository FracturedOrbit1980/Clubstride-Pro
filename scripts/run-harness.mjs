// Run the offline-outbox checks:  node scripts/run-harness.mjs
import * as hooks from './node-loader-hook.mjs';

const nodeModule = await import('node:module');
if (nodeModule.registerHooks) {
  nodeModule.registerHooks(hooks);
} else {
  nodeModule.register('./node-loader-hook.mjs', import.meta.url);
}

await (await import('./outbox-harness.ts')).done;
await (await import('./attendance-harness.ts')).done;
await (await import('./drills-harness.ts')).done;
await (await import('./player-harness.ts')).done;
await (await import('./parent-harness.ts')).done;
await (await import('./admin-harness.ts')).done;
await (await import('./lite-roster-harness.ts')).done;
await (await import('./lite-matches-harness.ts')).done;
await (await import('./player-queue-harness.ts')).done;
await (await import('./club-match-harness.ts')).done;
await (await import('./rotation-harness.ts')).done;
await (await import('./formation-harness.ts')).done;
await (await import('./clock-harness.ts')).done;
await (await import('./club-office-harness.ts')).done;
await (await import('./pitch-harness.ts')).done;
await (await import('./subs-harness.ts')).done;
