import encre from '../assets/encre.png';
import { CH, crop, CW, fit, OH, OW } from './postcard';
import type { StampLook } from './stamps';

type G = CanvasRenderingContext2D;
const PAPER = '#F7F2E6', INK = '#0E0E0E', LINE = '#CFCABB', PAD = 34;
const SANS = "'Inter Tight', system-ui, sans-serif", MONO = "'IBM Plex Mono', ui-monospace, monospace", HAND = "Caveat, 'Bradley Hand', cursive";
// Encres du mode clair : la carte est toujours en papier clair, même si l'app est en mode nuit.
const INKS: Record<string, string> = { 'var(--accent)': '#FF4A1C', 'var(--partner-text)': '#2F54EB', 'var(--ink)': INK, 'var(--ok-text)': '#11663A' };
export const PHOTO_BOX = { w: CW - 2 * PAD, h: CH - 2 * PAD };

/** Le canvas ne déclenche pas lui-même le chargement des polices ; le texte dit quels alphabets charger. */
export const cardFonts = (hand: string, city: string) =>
  Promise.all([document.fonts.load('600 60px Caveat', hand || 'a'), document.fonts.load("700 60px 'Inter Tight'", city || 'a'), document.fonts.load("500 20px 'IBM Plex Mono'", '0')]).catch(() => []);

const spaced = (g: G, px: number) => { if ('letterSpacing' in g) (g as unknown as { letterSpacing: string }).letterSpacing = `${px}px`; };

async function decode(src: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.src = src;
  await img.decode();
  return img;
}

/** Télécharge la photo elle-même : une image affichée depuis un autre site bloquerait l'export du canvas. */
export async function openPhoto(url: string): Promise<HTMLImageElement> {
  const get = async (cache: RequestCache) => { const r = await fetch(url, { cache }); if (!r.ok) throw new Error('photo'); return r.blob(); };
  const blob = await get('default').catch(() => get('reload'));
  const local = URL.createObjectURL(blob);
  try { return await decode(local); } finally { URL.revokeObjectURL(local); }
}

let grain: Promise<HTMLImageElement | null> | null = null;
export const inkGrain = () => (grain ??= decode(encre).catch(() => null));

function paper(g: G) {
  g.clearRect(0, 0, CW, CH);
  g.fillStyle = PAPER; g.beginPath(); g.roundRect(0, 0, CW, CH, 34); g.fill();
}

export function drawFront(g: G, img: HTMLImageElement, city: string, at: number): void {
  paper(g);
  const { w, h } = PHOTO_BOX, c = crop(img.naturalWidth, img.naturalHeight, w, h, at);
  g.save();
  g.beginPath(); g.roundRect(PAD, PAD, w, h, 14); g.clip();
  g.drawImage(img, c.sx, c.sy, c.sw, c.sh, PAD, PAD, w, h);
  let size = 156;
  const width = () => { g.font = `700 ${size}px ${SANS}`; spaced(g, -size * 0.05); return g.measureText(city).width; };
  while (width() > w - 90 && size > 50) size -= 4;
  g.textBaseline = 'alphabetic'; g.textAlign = 'left'; g.fillStyle = '#fff';
  g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = 44; g.shadowOffsetY = 6;
  g.fillText(city, PAD + 44, CH - PAD - 48, w - 88);
  g.restore(); spaced(g, 0);
}

export type StampShape = { edge: string; inner: number; motif: string };

/** Le même tampon que dans le carnet, avec le grain de l'encre. */
function stampImage(s: StampLook, shape: StampShape, ink: HTMLImageElement | null, px: number): HTMLCanvasElement {
  const c = document.createElement('canvas'), g = c.getContext('2d')!, edge = new Path2D(shape.edge);
  c.width = c.height = px;
  g.setTransform(px / 164, 0, 0, px / 164, px / 2, px / 2);
  g.fillStyle = g.strokeStyle = INKS[s.color] ?? INK;
  g.lineJoin = 'round'; g.lineWidth = 5; g.stroke(edge);
  g.save(); g.scale(shape.inner, shape.inner); g.lineWidth = 1.6; g.stroke(edge); g.restore();
  g.save(); g.translate(0, -20); g.fill(new Path2D(shape.motif), 'evenodd'); g.restore();
  g.textAlign = 'center';
  g.font = `700 ${Math.max(9, Math.min(15, 98 / (s.label.length * 0.64)))}px ${SANS}`; g.fillText(s.label.toLocaleUpperCase('fr'), 0, 28, 112);
  g.font = `500 11px ${MONO}`; g.fillText(s.date, 0, 44);
  if (ink) {
    g.setTransform(px / 164, 0, 0, px / 164, 0, 0);
    g.globalCompositeOperation = 'destination-in';
    const tile = g.createPattern(ink, 'repeat');
    if (tile) { tile.setTransform(new DOMMatrix().scale(128 / ink.naturalWidth)); g.fillStyle = tile; g.fillRect(0, 0, 164, 164); }
  }
  return c;
}

export function drawBack(g: G, img: HTMLImageElement, words: string, to: string, stamp: StampLook, shape: StampShape, ink: HTMLImageElement | null): void {
  paper(g);
  g.textBaseline = 'alphabetic'; g.textAlign = 'left';
  const hand = (s: string, size: number) => { g.font = `600 ${size}px ${HAND}`; return g.measureText(s).width; };
  g.strokeStyle = LINE; g.lineWidth = 4;
  const rule = (x0: number, y0: number, x1: number, y1: number) => { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
  rule(716, 56, 716, CH - 56);

  g.fillStyle = INK;
  if (words.trim()) {
    const t = fit(words, 616, CH - 112, { max: 82, min: 34, lead: 1.14 }, hand);
    g.font = `600 ${t.size}px ${HAND}`;
    t.lines.forEach((l, i) => g.fillText(l, 60, 56 + t.size * (0.86 + i * 1.14)));
  }

  // Le destinataire, posé sur les lignes d'adresse.
  const rows = [530, 630, 730];
  rows.forEach((y) => rule(760, y, CW - 56, y));
  if (to.trim()) {
    const t = fit(to, CW - 56 - 768, 300, { max: 70, min: 36, lead: 1.4 }, hand);
    g.font = `600 ${t.size}px ${HAND}`;
    t.lines.slice(0, 3).forEach((l, i) => g.fillText(l, 768, rows[i] - 14));
  }

  // Le timbre : la photo, avec ses dents découpées dans le papier.
  const tw = 176, th = 216, tx = CW - 56 - tw, ty = 56, m = 16;
  g.save(); g.shadowColor = 'rgba(60,40,20,.22)'; g.shadowBlur = 10; g.shadowOffsetY = 3; g.fillStyle = '#fff'; g.fillRect(tx, ty, tw, th); g.restore();
  g.fillStyle = PAPER;
  const tooth = (x: number, y: number) => { g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill(); };
  for (let i = 0; i <= 11; i++) { tooth(tx + (tw * i) / 11, ty); tooth(tx + (tw * i) / 11, ty + th); }
  for (let i = 1; i < 13; i++) { tooth(tx, ty + (th * i) / 13); tooth(tx + tw, ty + (th * i) / 13); }
  const c = crop(img.naturalWidth, img.naturalHeight, tw - 2 * m, th - 2 * m, 0.5);
  g.drawImage(img, c.sx, c.sy, c.sw, c.sh, tx + m, ty + m, tw - 2 * m, th - 2 * m);

  const px = 300, seal = stampImage(stamp, shape, ink, px * 2);
  g.save(); g.translate(896, 252); g.rotate(((stamp.tilt - 6) * Math.PI) / 180); g.globalAlpha = 0.92;
  g.drawImage(seal, -px / 2, -px / 2, px, px);
  g.restore();
  seal.width = seal.height = 0; // mémoire des canvas limitée sur iPhone
}

/** Le recto et le verso dans une seule image : tout se voit d'un coup dans la conversation. */
export async function cardFile(front: HTMLCanvasElement, back: HTMLCanvasElement): Promise<File> {
  const c = document.createElement('canvas'), g = c.getContext('2d')!;
  c.width = OW; c.height = OH;
  g.fillStyle = INK; g.fillRect(0, 0, OW, OH);
  const put = (face: HTMLCanvasElement, y: number, deg: number) => {
    g.save(); g.translate(OW / 2, y); g.rotate((deg * Math.PI) / 180);
    g.drawImage(face, -CW / 2, -CH / 2); g.restore();
  };
  put(front, 40 + 18 + CH / 2, -1.2); put(back, OH - 40 - 18 - CH / 2, 1);
  try {
    const b = await new Promise<Blob>((res, rej) => c.toBlob((x) => (x ? res(x) : rej(new Error('image'))), 'image/jpeg', 0.9));
    return new File([b], 'carte-postale.jpg', { type: 'image/jpeg' });
  } finally { c.width = c.height = 0; }
}
