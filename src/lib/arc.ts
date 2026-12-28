/** Point de départ des arcs : le centre de la France. */
export const HOME = { lat: 46.6, lon: 2.3 };

// Arc (grand cercle) entre la maison et la destination.
export function arc(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const R = Math.PI / 180;
  const v = (p: { lat: number; lon: number }) => [Math.cos(p.lat * R) * Math.cos(p.lon * R), Math.cos(p.lat * R) * Math.sin(p.lon * R), Math.sin(p.lat * R)];
  const A = v(a), B = v(b);
  const om = Math.acos(Math.max(-1, Math.min(1, A[0] * B[0] + A[1] * B[1] + A[2] * B[2])));
  if (om < 0.01) return [];
  const out: [number, number][] = [];
  for (let i = 0; i <= 64; i++) {
    const t = i / 64, s1 = Math.sin((1 - t) * om) / Math.sin(om), s2 = Math.sin(t * om) / Math.sin(om);
    const x = A[0] * s1 + B[0] * s2, y = A[1] * s1 + B[1] * s2, z = A[2] * s1 + B[2] * s2;
    out.push([Math.atan2(y, x) / R, Math.asin(z) / R]);
  }
  // Évite le saut à ±180° (traversée du Pacifique).
  for (let i = 1; i < out.length; i++) while (out[i][0] - out[i - 1][0] > 180) out[i][0] -= 360;
  for (let i = 1; i < out.length; i++) while (out[i - 1][0] - out[i][0] > 180) out[i][0] += 360;
  return out;
}
