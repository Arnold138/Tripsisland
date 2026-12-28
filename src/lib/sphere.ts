/** Géométrie du globe de l'accueil, sans carte ni réseau. */
export type LonLat = [number, number];
/** Vue : point du globe face à nous, centre et rayon à l'écran. */
export type View = { lon: number; lat: number; x: number; y: number; r: number };

const R = Math.PI / 180;
export const vec = ([lon, lat]: LonLat): [number, number, number] => {
  const c = Math.cos(lat * R);
  return [c * Math.cos(lon * R), c * Math.sin(lon * R), Math.sin(lat * R)];
};

/** Renvoie [x, y, profondeur] ; la profondeur est négative au dos du globe. `alt` : 1 = au sol. */
export function projector(v: View): (p: [number, number, number], alt?: number) => [number, number, number] {
  const sl = Math.sin(v.lon * R), cl = Math.cos(v.lon * R), sp = Math.sin(v.lat * R), cp = Math.cos(v.lat * R);
  return ([a, b, c], alt = 1) => {
    const front = a * cl + b * sl, side = b * cl - a * sl;
    return [v.x + v.r * alt * side, v.y - v.r * alt * (cp * c - sp * front), sp * c + cp * front];
  };
}

/** Point à la fraction `u` du plus court chemin entre deux lieux. */
export function between(a: LonLat, b: LonLat, u: number): LonLat {
  const A = vec(a), B = vec(b), om = Math.acos(Math.max(-1, Math.min(1, A[0] * B[0] + A[1] * B[1] + A[2] * B[2])));
  if (om < 1e-6) return b;
  const s = Math.sin(om) || 1e-6, p = Math.sin((1 - u) * om) / s, q = Math.sin(u * om) / s;
  const [x, y, z] = [0, 1, 2].map((i) => A[i] * p + B[i] * q);
  return [Math.atan2(y, x) / R, Math.atan2(z, Math.hypot(x, y)) / R];
}

/** Écart de longitude par le plus court côté, entre -180 et 180. */
export const turn = (from: number, to: number): number => ((((to - from + 180) % 360) + 360) % 360) - 180;

/** Regroupe les points trop proches à l'écran : le premier de chaque groupe porte les autres. */
export function clusters<T extends { x: number; y: number }>(pts: T[], gap: number): T[][] {
  const out: T[][] = [];
  for (const p of pts) {
    const near = out.find((g) => Math.hypot(g[0].x - p.x, g[0].y - p.y) < gap);
    if (near) near.push(p); else out.push([p]);
  }
  return out;
}
