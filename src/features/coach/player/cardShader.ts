/** Brushed foil, view-dependent holo, and a specular that follows the tilt. */
export const FOIL_SKSL = `
uniform float2 size;
uniform float tiltX;
uniform float tiltY;
uniform float time;
uniform float3 deep;
uniform float3 mid;
uniform float3 bright;
uniform float holo;

float hash(float2 p) {
  return fract(sin(dot(p, float2(127.1, 311.7))) * 43758.5453);
}

half4 main(float2 xy) {
  float2 uv = xy / size;
  float brush = hash(float2(floor(xy.y * 1.7), floor(xy.x * 0.08)));
  float grain = hash(xy * 1.8);
  float streak = mix(brush, grain, 0.18);

  float3 col = mix(deep, mid, smoothstep(0.05, 0.85, uv.y * 0.75 + uv.x * 0.25));
  col = mix(col, bright, 0.06 + streak * 0.22);
  col *= 0.88 + 0.18 * streak;

  float angle = uv.x * 9.0 + uv.y * 5.0 + tiltY * 0.28 - tiltX * 0.2 + time * 0.25;
  float3 rainbow = float3(
    0.5 + 0.5 * sin(angle),
    0.5 + 0.5 * sin(angle + 2.1),
    0.5 + 0.5 * sin(angle + 4.2)
  );
  float holoAmt = holo * (0.08 + 0.22 * clamp(abs(tiltX) + abs(tiltY), 0.0, 18.0) / 18.0);
  col = mix(col, rainbow, holoAmt);

  float2 light = float2(0.30 + tiltY * 0.018, 0.18 - tiltX * 0.018);
  float spec = pow(max(0.0, 1.0 - distance(uv, light) * 1.85), 3.2);
  col += float3(1.0) * spec * 0.55;
  col += bright * spec * 0.18;

  float rim = smoothstep(0.0, 0.06, uv.x) * smoothstep(0.0, 0.06, 1.0 - uv.x)
    * smoothstep(0.0, 0.05, uv.y) * smoothstep(0.0, 0.05, 1.0 - uv.y);
  col *= 0.72 + 0.28 * rim;
  return half4(col, 1.0);
}
`;
