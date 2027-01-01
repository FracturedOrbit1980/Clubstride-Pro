export interface PitchPoint {
  id: string;
  x: number;
  y: number;
}

const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(max, value));

/** Keep a shirt inside the pitch, with a margin so the name tag stays visible. */
export function clampPoint(x: number, y: number): { x: number; y: number } {
  return { x: clamp(x, 8, 92), y: clamp(y, 10, 90) };
}

export function snapPoint(x: number, y: number, grid = 4): { x: number; y: number } {
  const snapped = clampPoint(Math.round(x / grid) * grid, Math.round(y / grid) * grid);
  return snapped;
}

/** Move a point off any shirt that is too close, then clamp it back onto the pitch. */
export function nudgeClear(point: PitchPoint, others: readonly PitchPoint[], gap = 12): PitchPoint {
  let next = { ...point, ...clampPoint(point.x, point.y) };
  for (let pass = 0; pass < 8; pass += 1) {
    const hit = others.find(other => other.id !== point.id && Math.hypot(other.x - next.x, other.y - next.y) < gap);
    if (!hit) break;
    const dx = next.x === hit.x && next.y === hit.y ? 1 : next.x - hit.x;
    const dy = next.x === hit.x && next.y === hit.y ? 0 : next.y - hit.y;
    const length = Math.hypot(dx, dy) || 1;
    const candidates = [
      clampPoint(hit.x + (dx / length) * (gap + 1), hit.y + (dy / length) * (gap + 1)),
      clampPoint(hit.x + gap + 1, hit.y),
      clampPoint(hit.x - gap - 1, hit.y),
      clampPoint(hit.x, hit.y + gap + 1),
      clampPoint(hit.x, hit.y - gap - 1),
    ];
    const clear = candidates.find(candidate => Math.hypot(candidate.x - hit.x, candidate.y - hit.y) >= gap);
    next = { ...next, ...(clear ?? candidates[1] ?? next) };
  }
  return next;
}

export function placeShirt(id: string, x: number, y: number, others: readonly PitchPoint[]): PitchPoint {
  return nudgeClear({ id, ...snapPoint(x, y) }, others);
}
