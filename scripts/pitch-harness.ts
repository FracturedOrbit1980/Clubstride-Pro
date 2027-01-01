import { clampPoint, nudgeClear, placeShirt, snapPoint } from '../src/features/coach/match/pitchMath';

async function main(): Promise<void> {
  const assert = (label: string, condition: boolean, extra?: unknown): void => {
    if (condition) console.log(`ok   ${label}`);
    else {
      console.error(`FAIL ${label}`, extra === undefined ? '' : JSON.stringify(extra));
      process.exitCode = 1;
    }
  };

  const clamped = clampPoint(-4, 140);
  assert('a shirt dragged off the pitch stays inside the touchline', clamped.x === 8 && clamped.y === 90, clamped);
  const snapped = snapPoint(47, 51);
  assert('a shirt snaps to the nearest grid line', snapped.x === 48 && snapped.y === 52, snapped);
  const nudged = nudgeClear({ id: 'a', x: 50, y: 50 }, [{ id: 'b', x: 50, y: 50 }]);
  assert('two shirts on the same spot are nudged apart', Math.hypot(nudged.x - 50, nudged.y - 50) >= 11, nudged);
  const placed = placeShirt('a', 3, 50, [{ id: 'b', x: 12, y: 52 }]);
  assert('a placed shirt stays on the pitch and clear of its neighbour', placed.x >= 8 && placed.y <= 90 && Math.hypot(placed.x - 12, placed.y - 52) >= 11, placed);
}

export const done = main();
