/** Avion de ligne vu de dessus, nez vers le haut, centré sur 0,0 (environ 60 × 62). Mêmes pièces pour le lanceur et le globe. */
export const PLANE: { d: string; fill: string }[] = [
  // Réacteurs, sous les ailes
  { d: 'M9.6 -5.5q2.4 -2.4 4.8 0v8h-4.8zM-9.6 -5.5q-2.4 -2.4 -4.8 0v8h4.8z', fill: '#8E8C85' },
  // Ailes : la gauche au jour, la droite à l'ombre
  { d: 'M-3 -9L-28 10.5v4.5L-3 7.5z', fill: '#F4F3EF' },
  { d: 'M3 -9L28 10.5v4.5L3 7.5z', fill: '#CFCDC5' },
  // Bouts d'ailes et empennage, orange de l'app
  { d: 'M-24.5 7.8L-29.5 11.2v6L-24.5 14zM24.5 7.8L29.5 11.2v6L24.5 14zM-2 19L-11.5 26.5v3.5L-1.5 27.5zM2 19L11.5 26.5v3.5L1.5 27.5z', fill: '#FF4A1C' },
  // Fuselage
  { d: 'M0 -31C3 -31 4.4 -25 4.4 -20V13C4.4 21 2 29 0 31C-2 29 -4.4 21 -4.4 13V-20C-4.4 -25 -3 -31 0 -31z', fill: '#FFFFFF' },
  { d: 'M0 -31C3 -31 4.4 -25 4.4 -20V13C4.4 21 2 29 0 31C1.6 24 1.8 18 1.8 12V-20C1.8 -25 1.2 -29 0 -31z', fill: '#DAD8D1' },
  // Vitres du cockpit et dérive
  { d: 'M-3 -23.5Q0 -28 3 -23.5L2.4 -21.6Q0 -23.8 -2.4 -21.6z', fill: '#0E0E0E' },
  { d: 'M0 13L1.3 21v9.5L0 33L-1.3 30.5V21z', fill: '#FF4A1C' }
];
