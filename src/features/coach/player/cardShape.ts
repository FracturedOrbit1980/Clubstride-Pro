/** Classic shield proportions: width / height is about 0.7. */
export const CARD_ASPECT = 0.7;

/**
 * Original Clubstride shield. Flat top, a stepped shoulder on each side,
 * straight sides, and a curved taper into a point.
 * Coordinates are in a 300 by 428 box.
 */
const SHIELD = {
  shoulderX: 46,
  top: 8,
  shoulderY: 26,
  sideRight: 288,
  sideLeft: 12,
  taperY: 318,
  curveX: 268,
  curveY: 372,
  pointX: 150,
  pointY: 418,
} as const;

function mapper(width: number, height: number, inset: number) {
  const x = (value: number): number => inset + ((width - inset * 2) * value) / 300;
  const y = (value: number): number => inset + ((height - inset * 2) * value) / 428;
  return { x, y };
}

export function shieldPath(width: number, height: number, inset = 0): string {
  const { x, y } = mapper(width, height, inset);
  const leftCurve = 300 - SHIELD.curveX;
  return [
    `M ${x(SHIELD.shoulderX)} ${y(SHIELD.shoulderY)}`,
    `L ${x(SHIELD.shoulderX)} ${y(SHIELD.top)}`,
    `L ${x(300 - SHIELD.shoulderX)} ${y(SHIELD.top)}`,
    `L ${x(300 - SHIELD.shoulderX)} ${y(SHIELD.shoulderY)}`,
    `L ${x(SHIELD.sideRight)} ${y(SHIELD.shoulderY)}`,
    `L ${x(SHIELD.sideRight)} ${y(SHIELD.taperY)}`,
    `Q ${x(SHIELD.curveX)} ${y(SHIELD.curveY)} ${x(SHIELD.pointX)} ${y(SHIELD.pointY)}`,
    `Q ${x(leftCurve)} ${y(SHIELD.curveY)} ${x(SHIELD.sideLeft)} ${y(SHIELD.taperY)}`,
    `L ${x(SHIELD.sideLeft)} ${y(SHIELD.shoulderY)}`,
    'Z',
  ].join(' ');
}

export function shieldCanvasPath(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  width: number,
  height: number,
  inset = 0,
): void {
  const { x, y } = mapper(width, height, inset);
  const px = (value: number): number => x0 + x(value);
  const py = (value: number): number => y0 + y(value);
  const leftCurve = 300 - SHIELD.curveX;
  ctx.beginPath();
  ctx.moveTo(px(SHIELD.shoulderX), py(SHIELD.shoulderY));
  ctx.lineTo(px(SHIELD.shoulderX), py(SHIELD.top));
  ctx.lineTo(px(300 - SHIELD.shoulderX), py(SHIELD.top));
  ctx.lineTo(px(300 - SHIELD.shoulderX), py(SHIELD.shoulderY));
  ctx.lineTo(px(SHIELD.sideRight), py(SHIELD.shoulderY));
  ctx.lineTo(px(SHIELD.sideRight), py(SHIELD.taperY));
  ctx.quadraticCurveTo(px(SHIELD.curveX), py(SHIELD.curveY), px(SHIELD.pointX), py(SHIELD.pointY));
  ctx.quadraticCurveTo(px(leftCurve), py(SHIELD.curveY), px(SHIELD.sideLeft), py(SHIELD.taperY));
  ctx.lineTo(px(SHIELD.sideLeft), py(SHIELD.shoulderY));
  ctx.closePath();
}

/** Portrait window. The shield clip cuts anything that meets the frame. */
export const CARD_PHOTO = {
  left: 0.28,
  top: 0.012,
  width: 0.70,
  height: 0.54,
} as const;
