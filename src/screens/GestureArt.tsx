import type { ReactNode } from 'react';
import type { Art } from '../lib/gesture';

/* Dessins des gestes, 100 x 100. Au repos, chaque dessin montre déjà le geste ; `live` l'anime (styles.css). */
const W = 'var(--ink)', O = 'var(--accent)', B = 'var(--partner)', G = 'var(--chip)';
const line = { fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
const from = (x: number, y: number) => ({ transformOrigin: `${x}px ${y}px` });

/** Une personne de profil, tournée vers la gauche, qui s'incline depuis la taille. */
const Bow = ({ x = 66, times = 1 }: { x?: number; times?: 1 | 2 }) => (
  <g>
    <path d={`M${x} 64V90`} stroke={W} strokeWidth="13" {...line} />
    <g className={times === 2 ? 'g-bow two' : 'g-bow'} style={from(x, 63)}>
      <path d={`M${x} 42V63`} stroke={W} strokeWidth="13" {...line} />
      <circle cx={x} cy="23" r="9.5" fill={W} />
    </g>
  </g>
);
const Count = ({ n }: { n: 1 | 2 }) => <g fill={O}>{n === 2 && <circle className="g-tick first" cx="80" cy="14" r="4" />}<circle className={n === 2 ? 'g-tick second' : 'g-tick'} cx="92" cy="14" r="4" /></g>;
const Stand = () => <><circle cx="62" cy="20" r="10" fill={W} /><path d="M62 42V90" stroke={W} strokeWidth="14" {...line} /></>;
const Box = () => <><path d="M8 70H40V90H8z" fill={O} /><path d="M6 68H42" stroke={O} strokeWidth="5" {...line} /><path d="M16 76V84M24 76V84M32 76V84" stroke="var(--bg)" strokeWidth="3" {...line} /></>;
const Water = ({ y = 62 }: { y?: number }) => <><path d={`M4 ${y}H96V84Q96 92 88 92H12Q4 92 4 84z`} fill={B} /><path className="g-wave" d={`M12 ${y + 10}q6-5 12 0t12 0 12 0 12 0 12 0 12 0`} stroke={W} strokeWidth="3" opacity=".7" {...line} /></>;
const Skewer = () => <><path d="M50 4V60" stroke={W} strokeWidth="3.5" {...line} /><rect x="40" y="18" width="20" height="40" rx="9" fill="#C07A30" /><path d="M46 26v8M54 38v9" stroke="#F0CB8A" strokeWidth="3" {...line} /></>;

const ART: Record<Art, ReactNode> = {
  torii: <><path d="M4 26Q27 32 50 26M9 40H45M15 32V90M39 32V90" stroke={O} strokeWidth="6" {...line} /><g transform="translate(25 23) scale(.75)"><Bow x={82} /></g></>,
  gate: <><path d="M2 36Q14 30 27 14Q40 30 52 36z" fill={O} /><path d="M11 38V88M43 38V88" stroke={O} strokeWidth="6" {...line} /><path d="M8 89H46" stroke={G} strokeWidth="6" {...line} /><g transform="translate(25 23) scale(.75)"><Bow x={84} /></g></>,
  bow2: <><Bow times={2} /><Count n={2} /></>,
  bow1: <><Bow /><Count n={1} /></>,
  clap: <><Stand /><g className="g-arm up" style={from(62, 46)}><path d="M62 46L46 54L31 44" stroke={W} strokeWidth="7" {...line} /></g><g className="g-arm down" style={from(62, 46)}><path d="M62 46L47 57L31 46" stroke={W} strokeWidth="7" {...line} /></g><path className="g-spark" d="M22 31L14 23M30 27V15M17 41H5" stroke={O} strokeWidth="4.5" {...line} /></>,
  coin: <><Stand /><path d="M62 46L48 54L38 44" stroke={W} strokeWidth="7" {...line} /><Box /><circle className="g-coin" cx="24" cy="52" r="6" fill={O} /></>,
  join: <><path d="M62 64V90" stroke={W} strokeWidth="14" {...line} /><g className="g-nod" style={from(62, 64)}><path d="M62 42V64" stroke={W} strokeWidth="14" {...line} /><circle cx="62" cy="20" r="10" fill={W} /><path d="M62 47L50 58L38 50" stroke={W} strokeWidth="7" {...line} /><path d="M38 50L35 35" stroke={W} strokeWidth="7" {...line} /></g></>,
  shoes: <><path d="M2 88H48V64H98" stroke={G} strokeWidth="5" {...line} /><path d="M54 57H76Q86 57 88 51L80 49Q74 44 68 48L64 51H54z" fill={W} /><path d="M66 47Q74 40 82 48L76 54z" fill={B} /><g className="g-shoe"><path d="M8 82V64H20Q22 72 32 73Q42 74 42 82z" fill={O} /><path d="M22 70L26 66M27 73L31 69" stroke="var(--bg)" strokeWidth="2.5" {...line} /></g><path d="M50 40Q40 28 28 44" stroke={W} strokeWidth="4" {...line} /><path d="M27 34V45H38" stroke={W} strokeWidth="4" {...line} /></>,
  // De face : la gauche de la personne est à notre droite. Le pan orange part donc de la droite du dessin et passe dessus.
  yukata: <><circle cx="50" cy="14" r="10" fill={W} /><path d="M34 30H66L92 58L79 69L70 60V94H30V60L21 69L8 58z" fill={B} /><path d="M39 30L58 58" stroke={W} strokeWidth="6" {...line} /><g className="g-flap"><path d="M61 30H66L70 38V64H34z" fill={B} /><path d="M61 30L36 64" stroke={O} strokeWidth="7" {...line} /></g><path d="M30 65H70V75H30z" fill={W} /></>,
  wash: <><circle cx="60" cy="38" r="9.5" fill={W} /><path d="M62 56V74H40V90" stroke={W} strokeWidth="11" {...line} /><path d="M56 84H74M58 84V92M72 84V92" stroke={G} strokeWidth="5" {...line} /><path d="M20 92V12H48" stroke={G} strokeWidth="5" {...line} /><path d="M42 14H60L57 20H45z" fill={O} /><g className="g-rain" stroke={B} strokeWidth="4" {...line}><path d="M40 26V32M50 25V30M60 24V27M36 42V48M74 34V40M46 44V50" /></g></>,
  towel: <><circle cx="50" cy="44" r="14" fill={W} /><path d="M30 68Q50 54 70 68" fill={W} /><g className="g-towel"><path d="M35 23H65V32H35z" fill={O} /><path d="M42 23V32" stroke="var(--bg)" strokeWidth="2.5" /></g><Water /></>,
  basket: <><g className="g-drop"><path d="M36 14L44 10Q50 16 56 10L64 14L74 26L65 32L62 28V48H38V28L35 32L26 26z" fill={B} /></g><path d="M12 54H88L80 90H20z" fill={O} /><path d="M20 66H80M23 78H77" stroke="var(--bg)" strokeWidth="3" {...line} /></>,
  dry: <><Stand /><g className="g-rub"><path d="M62 46L44 50" stroke={W} strokeWidth="7" {...line} /><path d="M32 42H46V70H32z" fill={O} /><path d="M32 63H46" stroke="var(--bg)" strokeWidth="2.5" /></g><path d="M80 40v5M86 54v5M80 68v5" stroke={B} strokeWidth="4" {...line} /></>,
  pour: <><path d="M10 78H90" stroke={G} strokeWidth="6" {...line} /><path d="M88 66H22" stroke={W} strokeWidth="3.5" {...line} /><rect x="24" y="56" width="42" height="20" rx="9" fill="#C07A30" /><g className="g-tilt" style={from(78, 26)}><path d="M84 6L96 18L76 38L64 26z" fill={O} /><path d="M69 32L62 38" stroke={O} strokeWidth="6" {...line} /></g><path className="g-pour" d="M58 42Q54 46 54 53" stroke="#8A4A22" strokeWidth="5" {...line} /><path d="M32 58q6 6 11 0t12 0" stroke="#5A2612" strokeWidth="4" {...line} /></>,
  dip: <><g className="g-dip"><Skewer /></g><path d="M18 54H82L76 90H24z" fill={G} /><path d="M20 62H80L76 86H24z" fill="#5A2612" /><path d="M18 54H82" stroke={W} strokeWidth="4" {...line} /><circle className="g-tick" cx="86" cy="18" r="4.5" fill={O} /></>,
  cabbage: <><path d="M10 80H90" stroke={G} strokeWidth="6" {...line} /><path d="M86 70H18" stroke={W} strokeWidth="3.5" {...line} /><rect x="20" y="60" width="44" height="18" rx="9" fill="#C07A30" /><g className="g-leaf"><path d="M24 34Q22 12 46 12Q74 8 78 28Q72 46 48 44Q28 46 24 34z" fill="#7DB35F" /><path d="M30 34Q48 32 70 22M48 31L44 20M58 28L56 18" stroke="#C9E3A8" strokeWidth="3" {...line} /><path d="M34 41q8 6 18 2" stroke="#5A2612" strokeWidth="6" {...line} /></g><path className="g-pour" d="M42 48V57" stroke="#5A2612" strokeWidth="5" {...line} /></>
};

export default function GestureArt({ art, live = false }: { art: Art; live?: boolean }) {
  return <svg className={live ? 'gesture-art live' : 'gesture-art'} viewBox="0 0 100 100" aria-hidden="true">{ART[art]}</svg>;
}
