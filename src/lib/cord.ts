/** Distance à tirer, en pixels, pour que la lumière bascule. */
export const CLICK = 48;
const MAX = 96;

/** Le cordon suit le doigt puis résiste ; il ne remonte jamais plus haut que sa place. */
export const stretch = (dy: number): number => (dy <= 0 ? 0 : MAX * (1 - Math.exp(-dy / MAX)));
export const clicks = (pull: number): boolean => pull >= CLICK;
