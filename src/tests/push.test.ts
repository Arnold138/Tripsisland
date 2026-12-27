import { describe, expect, it } from 'vitest';
import { b64url, encrypt, fromB64url, newVapidKeys, vapidHeader } from '../../supabase/functions/push/webpush';
import { matchNotice, messageNotice } from '../../supabase/functions/push/text';
import { parseOpen } from '../lib/push';

describe('chiffrement des notifications', () => {
  it('donne exactement le résultat de l’exemple officiel (RFC 8291, annexe A)', async () => {
    const pub = 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8';
    const raw = fromB64url(pub), algo = { name: 'ECDH', namedCurve: 'P-256' };
    const jwk = { kty: 'EC', crv: 'P-256', x: b64url(raw.slice(1, 33)), y: b64url(raw.slice(33)), d: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw' };
    const keys = {
      publicKey: await crypto.subtle.importKey('raw', raw, algo, true, []),
      privateKey: await crypto.subtle.importKey('jwk', jwk, algo, true, ['deriveBits'])
    };
    const out = await encrypt('When I grow up, I want to be a watermelon', {
      p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg'
    }, { keys, salt: fromB64url('DGv6ra1nlYgDCS1FRnbzlw') });
    expect(b64url(out)).toBe('DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');
  });
  it('signe un jeton vérifiable, au nom du bon service', async () => {
    const k = await newVapidKeys();
    const h = await vapidHeader('https://web.push.apple.com/abc', k, 'https://exemple.fr', 0);
    const [, head, body, sig] = h.match(/^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=/)!;
    const key = await crypto.subtle.importKey('raw', fromB64url(k.publicKey), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    expect(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, fromB64url(sig), new TextEncoder().encode(`${head}.${body}`))).toBe(true);
    expect(JSON.parse(atob(body))).toEqual({ aud: 'https://web.push.apple.com', exp: 43200, sub: 'https://exemple.fr' });
  });
});

describe('texte des notifications', () => {
  it('montre le prénom et raccourcit un long message', () => {
    const n = messageNotice('Léa Martin', 'a'.repeat(500), 't');
    expect(n.title).toBe('Léa');
    expect([...n.body]).toHaveLength(200);
    expect(messageNotice(null, 'coucou', 't').title).toBe('Nouveau message');
  });
  it('dit où l’idée a été rangée', () => {
    expect(matchNotice({ title: 'teamLab', day: '2027-02-27' }, 't').body).toContain('samedi 27 février');
    expect(matchNotice({ title: 'teamLab', day: null }, 't').body).toContain('« À placer »');
  });
});

describe('ouverture depuis une notification', () => {
  const id = '0f8fad5b-d9cb-469f-a165-70867728950e';
  it('accepte un voyage, un onglet et un jour', () => {
    expect(parseOpen(id, 'days', '2027-02-27')).toEqual({ trip: id, tab: 'days', day: '2027-02-27' });
  });
  it('accepte les écrans des nouveautés', () => {
    expect(parseOpen(id, 'expenses', '2027-02-24')).toEqual({ trip: id, tab: 'expenses', day: '2027-02-24' });
    expect(parseOpen(id, 'stamps', null)?.tab).toBe('stamps');
  });
  it('écarte ce qui n’a pas la bonne forme', () => {
    expect(parseOpen('x', 'us', null)).toBeNull();
    expect(parseOpen(id, 'admin', 'demain')).toEqual({ trip: id, tab: undefined, day: undefined });
  });
});
