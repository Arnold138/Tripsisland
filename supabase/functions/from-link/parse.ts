// Fonctions pures de « from-link » (sans réseau), testées par vitest.
export type Source = { kind: 'x' | 'link' | 'none'; url: string | null; text: string };

const TRACKING = /^(utm_.*|igsh|igshid|img_index|fbclid|ref_src|_r|_t)$/i;

/** Sépare le premier lien du texte collé, et reconnaît un post X. */
export function parseSource(raw: string): Source {
  const found = raw.match(/https?:\/\/[^\s<>"']+/i)?.[0] ?? null;
  const text = raw.replace(/https?:\/\/[^\s<>"']+/gi, ' ').replace(/\s+/g, ' ').trim().slice(0, 3000);
  if (!found) return { kind: 'none', url: null, text };
  let u: URL;
  try { u = new URL(found.replace(/[),.;!?»]+$/, '')); } catch { return { kind: 'none', url: null, text }; }
  const host = u.hostname.toLowerCase().replace(/^(www|mobile|m)\./, '');
  const post = u.pathname.match(/^\/([A-Za-z0-9_]{1,20}|i\/web|i)\/status\/(\d{1,25})/);
  if ((host === 'x.com' || host === 'twitter.com') && post) {
    return { kind: 'x', url: `https://x.com/${post[1]}/status/${post[2]}`, text };
  }
  // Même post, même lien : on retire le suivi publicitaire.
  for (const k of [...u.searchParams.keys()]) if (TRACKING.test(k)) u.searchParams.delete(k);
  u.hash = ''; u.protocol = 'https:';
  return { kind: 'link', url: u.toString().slice(0, 500), text };
}

const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', mdash: '—', ndash: '–', hellip: '…' };
/** Texte lisible du code d'intégration renvoyé par X. */
export function embedText(html: string): string {
  return html.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ' ')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
      if (e[0] !== '#') return ENT[e.toLowerCase()] ?? m;
      const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : ' ';
    })
    .replace(/[ \t]+/g, ' ').trim().slice(0, 3000);
}

/** Type réel de l'image d'après ses premiers octets (on ne croit pas le nom du fichier). */
export function imageType(b: Uint8Array): 'image/png' | 'image/jpeg' | 'image/webp' | 'heic' | null {
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  const s = (i: number) => String.fromCharCode(...b.slice(i, i + 4));
  if (b.length > 12 && s(0) === 'RIFF' && s(8) === 'WEBP') return 'image/webp';
  if (b.length > 12 && s(4) === 'ftyp' && /^(hei|hev|mif|msf)/.test(s(8))) return 'heic';
  return null;
}

export type Found = { name: string; city: string; tag: string; summary: string; query: string };
const str = (v: unknown, n: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, n) : '');

/** Valide la réponse de l'IA : 5 lieux au plus, sans doublon, textes bornés. */
export function readFound(raw: unknown): { summary: string; places: Found[] } {
  const o = (raw ?? {}) as { summary?: unknown; places?: unknown };
  const seen = new Set<string>();
  const places: Found[] = [];
  for (const p of Array.isArray(o.places) ? o.places : []) {
    const f = { name: str(p?.name, 120), city: str(p?.city, 60), tag: str(p?.tag, 20).toUpperCase(), summary: str(p?.summary, 300), query: str(p?.query, 120) };
    const id = (f.name + '|' + f.city).toLowerCase();
    if (f.name.length < 2 || seen.has(id)) continue;
    seen.add(id);
    places.push({ ...f, query: f.query || `${f.name} ${f.city}`.trim() });
    if (places.length === 5) break;
  }
  return { summary: str(o.summary, 300), places };
}
