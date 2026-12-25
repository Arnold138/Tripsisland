// Notification web chiffrée (RFC 8291, aes128gcm) et signée (RFC 8292, VAPID), sans dépendance.
type Bytes = Uint8Array<ArrayBuffer>;
const enc = new TextEncoder();

export function b64url(b: ArrayBuffer | Uint8Array): string {
  return btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function fromB64url(s: string): Bytes {
  return Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
}
function concat(...parts: Uint8Array[]): Bytes {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

const ECDH = { name: 'ECDH', namedCurve: 'P-256' };
const ECDSA = { name: 'ECDSA', namedCurve: 'P-256' };

async function hkdf(salt: Bytes, ikm: Bytes, info: Uint8Array, length: number): Promise<Bytes> {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info: concat(info) }, key, length * 8));
}

export type Target = { endpoint: string; p256dh: string; auth: string };

/** Chiffre un texte pour un appareil. `fixed` ne sert qu'aux tests (exemple officiel de la RFC). */
export async function encrypt(text: string, to: Pick<Target, 'p256dh' | 'auth'>, fixed?: { keys: CryptoKeyPair; salt: Bytes }): Promise<Bytes> {
  const keys = fixed?.keys ?? (await crypto.subtle.generateKey(ECDH, true, ['deriveBits'])) as CryptoKeyPair;
  const salt = fixed?.salt ?? crypto.getRandomValues(new Uint8Array(16));
  const theirs = fromB64url(to.p256dh);
  const ours = new Uint8Array(await crypto.subtle.exportKey('raw', keys.publicKey));
  const theirKey = await crypto.subtle.importKey('raw', theirs, ECDH, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: theirKey }, keys.privateKey, 256));
  const ikm = await hkdf(fromB64url(to.auth), shared, concat(enc.encode('WebPush: info\0'), theirs, ours), 32);
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, concat(enc.encode(text), new Uint8Array([2]))));
  // En-tête : sel (16), taille d'enregistrement 4096 (4), longueur de la clé (1), clé publique (65).
  return concat(salt, new Uint8Array([0, 0, 16, 0, ours.length]), ours, body);
}

export type VapidKeys = { publicKey: string; privateJwk: JsonWebKey };

export async function newVapidKeys(): Promise<VapidKeys> {
  const k = (await crypto.subtle.generateKey(ECDSA, true, ['sign', 'verify'])) as CryptoKeyPair;
  return { publicKey: b64url(await crypto.subtle.exportKey('raw', k.publicKey)), privateJwk: await crypto.subtle.exportKey('jwk', k.privateKey) };
}

/** Jeton signé pour un service de notification, valable 12 h (24 h maximum chez Apple). */
export async function vapidHeader(endpoint: string, keys: VapidKeys, subject: string, now = Date.now()): Promise<string> {
  const part = (o: unknown) => b64url(enc.encode(JSON.stringify(o)));
  const data = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 43200, sub: subject })}`;
  const key = await crypto.subtle.importKey('jwk', keys.privateJwk, ECDSA, false, ['sign']);
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(data));
  return `vapid t=${data}.${b64url(sig)}, k=${keys.publicKey}`;
}

/** Envoie et renvoie le code HTTP (201 = accepté, 404 ou 410 = appareil désabonné, 0 = injoignable). */
export async function sendPush(to: Target, payload: unknown, keys: VapidKeys, subject: string): Promise<number> {
  const body = await encrypt(JSON.stringify(payload), to);
  const headers = {
    Authorization: await vapidHeader(to.endpoint, keys, subject),
    'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '86400', Urgency: 'high'
  };
  let status = 0;
  for (const wait of [0, 1000]) {
    if (wait) await new Promise((r) => setTimeout(r, wait));
    const r = await fetch(to.endpoint, { method: 'POST', headers, body, redirect: 'manual', signal: AbortSignal.timeout(5000) }).catch(() => null);
    status = r?.status ?? 0;
    if (r && !r.ok) console.error('push', new URL(to.endpoint).hostname, status, (await r.text()).slice(0, 200));
    if (status && status !== 429 && status < 500) break; // sinon panne passagère : un second essai
  }
  return status;
}
